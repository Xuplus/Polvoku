import type { BinaryConstraint, ConstraintSet } from './constraints';
import type { Model } from './model';
import type { Cell } from './types';

export interface SolveOptions {
  /** Stop after this many solutions (default 2). */
  limit?: number;
  /** Randomise value order (for the generator). */
  rng?: () => number;
  /** Abort after this many search nodes (result.complete = false). */
  maxNodes?: number;
  /** Extra initial domain restriction per person (P*C flags). */
  domain?: Uint8Array;
}

export interface SolveResult {
  count: number;
  solutions: Int16Array[];
  /** False when maxNodes stopped the search before it finished. */
  complete: boolean;
  nodes: number;
}

interface BinLink {
  other: number;
  /** test(myCell, otherCell) */
  test: (mine: number, theirs: number) => boolean;
}

export interface Prepared {
  m: Model;
  cs: ConstraintSet;
  P: number;
  C: number;
  N: number;
  links: BinLink[][];
  initial: Uint8Array;
}

export function prepare(m: Model, cs: ConstraintSet): Prepared {
  const P = m.people.length;
  const C = m.C;
  const links: BinLink[][] = Array.from({ length: P }, () => []);
  const addLink = (b: BinaryConstraint) => {
    links[b.a].push({ other: b.b, test: (x, y) => b.test(x, y) });
    links[b.b].push({ other: b.a, test: (x, y) => b.test(y, x) });
  };
  cs.binary.forEach(addLink);
  const initial = new Uint8Array(P * C);
  for (let p = 0; p < P; p++) for (let c = 0; c < C; c++) initial[p * C + c] = m.blocked[c] ? 0 : 1;
  for (const u of cs.unary) {
    const base = u.person * C;
    for (let c = 0; c < C; c++) if (!u.allowed[c]) initial[base + c] = 0;
  }
  return { m, cs, P, C, N: m.N, links, initial };
}

/**
 * Runs constraint propagation to a fixpoint on (dom, pos). Returns false on contradiction.
 * dom: P*C candidate flags. pos: assigned cell per person or -1.
 */
export function propagate(pr: Prepared, dom: Uint8Array, pos: Int16Array): boolean {
  const { P, C, N, links, m, cs } = pr;
  let changed = true;
  while (changed) {
    changed = false;
    // 1. naked singles / assignment consequences
    for (let p = 0; p < P; p++) {
      if (pos[p] >= 0) continue;
      const base = p * C;
      let n = 0, last = -1;
      for (let c = 0; c < C; c++) if (dom[base + c]) { n++; last = c; if (n > 1) break; }
      if (n === 0) return false;
      if (n > 1) continue;
      pos[p] = last;
      changed = true;
      const r = Math.floor(last / N), k = last % N;
      for (let q = 0; q < P; q++) {
        if (q === p) continue;
        const qb = q * C;
        if (pos[q] >= 0) {
          const qc = pos[q];
          if (Math.floor(qc / N) === r || qc % N === k) return false;
          continue;
        }
        for (let i = 0; i < N; i++) {
          dom[qb + r * N + i] = 0;
          dom[qb + i * N + k] = 0;
        }
      }
      for (const l of links[p]) {
        if (pos[l.other] >= 0) {
          if (!l.test(last, pos[l.other])) return false;
          continue;
        }
        const ob = l.other * C;
        for (let c = 0; c < C; c++) if (dom[ob + c] && !l.test(last, c)) dom[ob + c] = 0;
      }
    }
    // 2. every free row / column needs someone; a lone candidate is confined there
    for (let axis = 0; axis < 2; axis++) {
      for (let line = 0; line < N; line++) {
        let taken = false;
        for (let p = 0; p < P; p++) {
          if (pos[p] < 0) continue;
          const v = axis === 0 ? Math.floor(pos[p] / N) : pos[p] % N;
          if (v === line) { taken = true; break; }
        }
        if (taken) continue;
        let who = -1, count = 0;
        for (let p = 0; p < P && count < 2; p++) {
          if (pos[p] >= 0) continue;
          const base = p * C;
          for (let i = 0; i < N; i++) {
            const c = axis === 0 ? line * N + i : i * N + line;
            if (dom[base + c]) { count++; who = p; break; }
          }
        }
        if (count === 0) return false;
        if (count === 1) {
          const base = who * C;
          for (let c = 0; c < C; c++) {
            const v = axis === 0 ? Math.floor(c / N) : c % N;
            if (v !== line && dom[base + c]) { dom[base + c] = 0; changed = true; }
          }
        }
      }
    }
    // 3. region counts
    for (const k of cs.counts) {
      if (k.anchor >= 0 && pos[k.anchor] < 0) {
        // prune anchor regions that cannot satisfy the count
        const ab = k.anchor * C;
        for (const reg of m.regions) {
          let has = false;
          for (const c of reg.cells) if (dom[ab + c]) { has = true; break; }
          if (!has) continue;
          const [placed, possible] = countIn(pr, dom, pos, k.persons, reg.index);
          if (placed > k.max || placed + possible < k.min) {
            for (const c of reg.cells) if (dom[ab + c]) { dom[ab + c] = 0; changed = true; }
          }
        }
        continue;
      }
      const region = k.anchor >= 0 ? m.regionOf[pos[k.anchor]] : k.region;
      const [placed, possible] = countIn(pr, dom, pos, k.persons, region);
      if (placed > k.max || placed + possible < k.min) return false;
      if (possible === 0) continue;
      const cells = m.regions[region].cells;
      if (placed === k.max) {
        for (const p of k.persons) {
          if (pos[p] >= 0) continue;
          const base = p * C;
          for (const c of cells) if (dom[base + c]) { dom[base + c] = 0; changed = true; }
        }
      } else if (placed + possible === k.min) {
        for (const p of k.persons) {
          if (pos[p] >= 0) continue;
          const base = p * C;
          let inside = false;
          for (const c of cells) if (dom[base + c]) { inside = true; break; }
          if (!inside) continue;
          for (let c = 0; c < C; c++) {
            if (dom[base + c] && m.regionOf[c] !== region) { dom[base + c] = 0; changed = true; }
          }
        }
      }
    }
  }
  return true;
}

function countIn(pr: Prepared, dom: Uint8Array, pos: Int16Array, persons: number[], region: number): [number, number] {
  const { C, m } = pr;
  let placed = 0, possible = 0;
  const cells = m.regions[region].cells;
  for (const p of persons) {
    if (pos[p] >= 0) {
      if (m.regionOf[pos[p]] === region) placed++;
      continue;
    }
    const base = p * C;
    for (const c of cells) if (dom[base + c]) { possible++; break; }
  }
  return [placed, possible];
}

/** Checks every constraint on a complete placement. */
export function verifyPlacement(pr: Prepared, pos: ArrayLike<number>): boolean {
  const { P, N, m, cs } = pr;
  const rows = new Set<number>(), cols = new Set<number>();
  for (let p = 0; p < P; p++) {
    const c = pos[p];
    if (c < 0 || m.blocked[c]) return false;
    rows.add(Math.floor(c / N));
    cols.add(c % N);
  }
  if (rows.size !== P || cols.size !== P) return false;
  for (const u of cs.unary) if (!u.allowed[pos[u.person]]) return false;
  for (const b of cs.binary) if (!b.test(pos[b.a], pos[b.b])) return false;
  for (const k of cs.counts) {
    const region = k.anchor >= 0 ? m.regionOf[pos[k.anchor]] : k.region;
    let n = 0;
    for (const p of k.persons) if (m.regionOf[pos[p]] === region) n++;
    if (n < k.min || n > k.max) return false;
  }
  return true;
}

/** Backtracking search with propagation. Counts solutions up to `limit`. */
export function solve(m: Model, cs: ConstraintSet, opts: SolveOptions = {}): SolveResult {
  const pr = prepare(m, cs);
  return solvePrepared(pr, opts);
}

export function solvePrepared(pr: Prepared, opts: SolveOptions = {}): SolveResult {
  const limit = opts.limit ?? 2;
  const maxNodes = opts.maxNodes ?? Infinity;
  const { P, C } = pr;
  const result: SolveResult = { count: 0, solutions: [], complete: true, nodes: 0 };
  if (pr.cs.impossible.length) return result;
  const dom = pr.initial.slice();
  if (opts.domain) for (let i = 0; i < dom.length; i++) dom[i] &= opts.domain[i];
  const pos = new Int16Array(P).fill(-1);

  const dfs = (dom: Uint8Array, pos: Int16Array): boolean => {
    if (result.nodes++ >= maxNodes) { result.complete = false; return true; }
    if (!propagate(pr, dom, pos)) return false;
    let best = -1, bestSize = Infinity;
    for (let p = 0; p < P; p++) {
      if (pos[p] >= 0) continue;
      let n = 0;
      const base = p * C;
      for (let c = 0; c < C; c++) n += dom[base + c];
      if (n < bestSize) { bestSize = n; best = p; }
    }
    if (best < 0) {
      if (verifyPlacement(pr, pos)) {
        result.count++;
        result.solutions.push(pos.slice());
        return result.count >= limit;
      }
      return false;
    }
    const cand: number[] = [];
    const base = best * C;
    for (let c = 0; c < C; c++) if (dom[base + c]) cand.push(c);
    if (opts.rng) shuffle(cand, opts.rng);
    for (const c of cand) {
      const d2 = dom.slice();
      const p2 = pos.slice();
      for (let i = 0; i < C; i++) d2[base + i] = 0;
      d2[base + c] = 1;
      if (dfs(d2, p2)) return true;
    }
    return false;
  };
  dfs(dom, pos);
  return result;
}

export function shuffle<T>(a: T[], rng: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Friends sharing the victim's region in a complete placement. */
export function culpritsOf(m: Model, pos: ArrayLike<number>): string[] {
  const vr = m.regionOf[pos[0]];
  const out: string[] = [];
  for (let p = 1; p < m.people.length; p++) if (m.regionOf[pos[p]] === vr) out.push(m.people[p]);
  return out;
}

export function placementToRecord(m: Model, pos: ArrayLike<number>): Record<string, Cell> {
  const rec: Record<string, Cell> = {};
  m.people.forEach((id, p) => {
    rec[id] = [Math.floor(pos[p] / m.N), pos[p] % m.N];
  });
  return rec;
}

export function recordToPlacement(m: Model, rec: Record<string, Cell>): Int16Array {
  const pos = new Int16Array(m.people.length).fill(-1);
  m.people.forEach((id, p) => {
    const cell = rec[id];
    if (cell) pos[p] = cell[0] * m.N + cell[1];
  });
  return pos;
}
