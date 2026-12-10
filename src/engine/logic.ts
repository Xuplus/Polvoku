/**
 * Step-wise logical solver with human-style deduction tiers.
 * Used for hints ("El Chivato") and to rate difficulty by the hardest tier needed.
 *
 * Tier 1: apply a clue/personal rule; a person with a single cell is placed.
 * Tier 2: line singles, single live cell in a line, person confined to a line,
 *         binary relations with one side placed, obvious region counts.
 * Tier 3: binary relations with both sides free (arc consistency), region
 *         counts using confined people and the victim's possible regions.
 * Tier 4: Hall subsets (k people share k rows/cols) and fish (k rows' gaps in k cols).
 * Tier 5: hypothesis — assume a cell, propagate tiers 1-4, discard on contradiction.
 */
import { compile, type ConstraintSet, type CountConstraint, type Source } from './constraints';
import type { Model } from './model';
import type { Clue } from './types';

export type StepKind =
  | 'unary'
  | 'place'
  | 'lineSingle'
  | 'lineCell'
  | 'confined'
  | 'binary'
  | 'count'
  | 'hall'
  | 'fish'
  | 'hypothesis';

export type Axis = 'row' | 'col';

export interface LogicStep {
  tier: number;
  kind: StepKind;
  elim: [number, number][];
  place?: [number, number];
  source?: Source;
  person?: number;
  persons?: number[];
  axis?: Axis;
  line?: number;
  lines?: number[];
  cell?: number;
  region?: number;
  /** For hypothesis steps: what broke. */
  reason?: { kind: 'empty' | 'line' | 'count' | 'hall' | 'binary'; person?: number; axis?: Axis; line?: number; source?: Source };
}

export interface LogicResult {
  solved: boolean;
  /** Contradiction reached (inconsistent clues or bad givens). */
  broken: boolean;
  steps: LogicStep[];
  maxTier: number;
  cand: Uint8Array;
  placed: Int16Array;
}

export const MAX_TIER = 5;

interface Ctx {
  m: Model;
  cs: ConstraintSet;
  P: number;
  C: number;
  N: number;
}

interface State {
  cand: Uint8Array;
  placed: Int16Array;
  /** Unary constraints already applied (index into cs.unary). */
  applied: Uint8Array;
  broken: LogicStep['reason'] | null;
}

const lineOf = (N: number, axis: Axis, cell: number) => (axis === 'row' ? Math.floor(cell / N) : cell % N);
const lineCells = (N: number, axis: Axis, line: number) =>
  Array.from({ length: N }, (_, i) => (axis === 'row' ? line * N + i : i * N + line));

function cloneState(s: State): State {
  return { cand: s.cand.slice(), placed: s.placed.slice(), applied: s.applied.slice(), broken: s.broken };
}

function candCount(ctx: Ctx, s: State, p: number): number {
  let n = 0;
  const base = p * ctx.C;
  for (let c = 0; c < ctx.C; c++) n += s.cand[base + c];
  return n;
}

function candCells(ctx: Ctx, s: State, p: number): number[] {
  const out: number[] = [];
  const base = p * ctx.C;
  for (let c = 0; c < ctx.C; c++) if (s.cand[base + c]) out.push(c);
  return out;
}

function lineTaken(ctx: Ctx, s: State, axis: Axis, line: number): boolean {
  for (let p = 0; p < ctx.P; p++) if (s.placed[p] >= 0 && lineOf(ctx.N, axis, s.placed[p]) === line) return true;
  return false;
}

function applyStep(ctx: Ctx, s: State, step: LogicStep) {
  for (const [p, c] of step.elim) s.cand[p * ctx.C + c] = 0;
  if (step.place) s.placed[step.place[0]] = step.place[1];
}

// ------------------------------------------------------------------ tier 1

function findUnary(ctx: Ctx, s: State): LogicStep | null {
  const { cs, C } = ctx;
  for (let i = 0; i < cs.unary.length; i++) {
    if (s.applied[i]) continue;
    s.applied[i] = 1;
    const u = cs.unary[i];
    const elim: [number, number][] = [];
    const base = u.person * C;
    for (let c = 0; c < C; c++) if (s.cand[base + c] && !u.allowed[c]) elim.push([u.person, c]);
    if (elim.length) return { tier: 1, kind: 'unary', elim, source: u.source, person: u.person };
  }
  return null;
}

function findPlace(ctx: Ctx, s: State): LogicStep | null {
  const { P, N } = ctx;
  for (let p = 0; p < P; p++) {
    if (s.placed[p] >= 0) continue;
    const cells = candCells(ctx, s, p);
    if (cells.length === 0) {
      s.broken = { kind: 'empty', person: p };
      return null;
    }
    if (cells.length !== 1) continue;
    const cell = cells[0];
    for (const b of ctx.cs.binary) {
      if (b.a !== p && b.b !== p) continue;
      const other = b.a === p ? b.b : b.a;
      if (s.placed[other] < 0) continue;
      const ok = b.a === p ? b.test(cell, s.placed[other]) : b.test(s.placed[other], cell);
      if (!ok) {
        s.broken = { kind: 'binary', person: p, source: b.source };
        return null;
      }
    }
    const r = Math.floor(cell / N), k = cell % N;
    const elim: [number, number][] = [];
    for (let q = 0; q < P; q++) {
      if (q === p) continue;
      for (let i = 0; i < N; i++) {
        const a = r * N + i, b = i * N + k;
        if (s.cand[q * ctx.C + a]) elim.push([q, a]);
        if (b !== a && s.cand[q * ctx.C + b]) elim.push([q, b]);
      }
    }
    return { tier: 1, kind: 'place', elim, place: [p, cell], person: p, cell };
  }
  return null;
}

// ------------------------------------------------------------------ tier 2

function findLineSingle(ctx: Ctx, s: State): LogicStep | null {
  const { P, N, C } = ctx;
  for (const axis of ['row', 'col'] as Axis[]) {
    for (let line = 0; line < N; line++) {
      if (lineTaken(ctx, s, axis, line)) continue;
      const cells = lineCells(N, axis, line);
      const who: number[] = [];
      for (let p = 0; p < P; p++) {
        if (s.placed[p] >= 0) continue;
        if (cells.some((c) => s.cand[p * C + c])) who.push(p);
      }
      if (who.length === 0) {
        s.broken = { kind: 'line', axis, line };
        return null;
      }
      if (who.length !== 1) continue;
      const p = who[0];
      const elim: [number, number][] = [];
      for (let c = 0; c < C; c++) if (s.cand[p * C + c] && lineOf(N, axis, c) !== line) elim.push([p, c]);
      if (elim.length) return { tier: 2, kind: 'lineSingle', elim, person: p, axis, line };
    }
  }
  return null;
}

function liveCell(ctx: Ctx, s: State, c: number): boolean {
  for (let p = 0; p < ctx.P; p++) if (s.placed[p] < 0 && s.cand[p * ctx.C + c]) return true;
  return false;
}

function findLineCell(ctx: Ctx, s: State): LogicStep | null {
  const { P, N, C } = ctx;
  for (const axis of ['row', 'col'] as Axis[]) {
    for (let line = 0; line < N; line++) {
      if (lineTaken(ctx, s, axis, line)) continue;
      const live = lineCells(N, axis, line).filter((c) => liveCell(ctx, s, c));
      if (live.length === 0) {
        s.broken = { kind: 'line', axis, line };
        return null;
      }
      if (live.length !== 1) continue;
      const cell = live[0];
      const other: Axis = axis === 'row' ? 'col' : 'row';
      const elim: [number, number][] = [];
      for (const c of lineCells(N, other, lineOf(N, other, cell))) {
        if (c === cell) continue;
        for (let p = 0; p < P; p++) if (s.placed[p] < 0 && s.cand[p * C + c]) elim.push([p, c]);
      }
      if (elim.length) return { tier: 2, kind: 'lineCell', elim, axis, line, cell };
    }
  }
  return null;
}

function findConfined(ctx: Ctx, s: State): LogicStep | null {
  const { P, N, C } = ctx;
  for (let p = 0; p < P; p++) {
    if (s.placed[p] >= 0) continue;
    const cells = candCells(ctx, s, p);
    if (cells.length < 2) continue;
    for (const axis of ['row', 'col'] as Axis[]) {
      const line = lineOf(N, axis, cells[0]);
      if (!cells.every((c) => lineOf(N, axis, c) === line)) continue;
      const elim: [number, number][] = [];
      for (const c of lineCells(N, axis, line))
        for (let q = 0; q < P; q++) if (q !== p && s.placed[q] < 0 && s.cand[q * C + c]) elim.push([q, c]);
      if (elim.length) return { tier: 2, kind: 'confined', elim, person: p, axis, line };
    }
  }
  return null;
}

/** Binary relations. tier 2: one side placed. tier 3: arc consistency with both free. */
function findBinary(ctx: Ctx, s: State, tier: 2 | 3): LogicStep | null {
  const { cs, C, N } = ctx;
  for (const b of cs.binary) {
    for (const [me, other, test] of [
      [b.a, b.b, (x: number, y: number) => b.test(x, y)],
      [b.b, b.a, (x: number, y: number) => b.test(y, x)],
    ] as [number, number, (x: number, y: number) => boolean][]) {
      if (s.placed[me] >= 0) continue;
      const otherPlaced = s.placed[other] >= 0;
      if (tier === 2 && !otherPlaced) continue;
      if (tier === 3 && otherPlaced) continue;
      const theirs = otherPlaced ? [s.placed[other]] : candCells(ctx, s, other);
      const elim: [number, number][] = [];
      for (let c = 0; c < C; c++) {
        if (!s.cand[me * C + c]) continue;
        const r = Math.floor(c / N), k = c % N;
        const ok = theirs.some((y) => Math.floor(y / N) !== r && y % N !== k && test(c, y));
        if (!ok) elim.push([me, c]);
      }
      if (elim.length) return { tier, kind: 'binary', elim, source: b.source, person: me, persons: [me, other] };
    }
  }
  return null;
}

/** Region counts: culprit rule, alone, regionCount. */
function findCount(ctx: Ctx, s: State, tier: 2 | 3): LogicStep | null {
  const { cs, m, C } = ctx;
  const inRegion = (p: number, region: number) => {
    if (s.placed[p] >= 0) return m.regionOf[s.placed[p]] === region;
    return false;
  };
  const confinedTo = (p: number, region: number) => {
    if (s.placed[p] >= 0) return m.regionOf[s.placed[p]] === region;
    const cells = candCells(ctx, s, p);
    return cells.length > 0 && cells.every((c) => m.regionOf[c] === region);
  };
  const canBeIn = (p: number, region: number) => {
    if (s.placed[p] >= 0) return m.regionOf[s.placed[p]] === region;
    for (const c of m.regions[region].cells) if (s.cand[p * C + c]) return true;
    return false;
  };
  const analyse = (k: CountConstraint, region: number): LogicStep | null => {
    const sure = k.persons.filter((p) => (tier === 2 ? inRegion(p, region) : confinedTo(p, region)));
    const possible = k.persons.filter((p) => canBeIn(p, region));
    if (sure.length > k.max || possible.length < k.min) {
      s.broken = { kind: 'count', source: k.source };
      return null;
    }
    const cells = m.regions[region].cells;
    const elim: [number, number][] = [];
    if (sure.length === k.max) {
      for (const p of possible) {
        if (sure.includes(p) || s.placed[p] >= 0) continue;
        for (const c of cells) if (s.cand[p * C + c]) elim.push([p, c]);
      }
    } else if (possible.length === k.min) {
      for (const p of possible) {
        if (s.placed[p] >= 0) continue;
        for (let c = 0; c < C; c++) if (s.cand[p * C + c] && m.regionOf[c] !== region) elim.push([p, c]);
      }
    }
    if (!elim.length) return null;
    return { tier, kind: 'count', elim, source: k.source, region, persons: sure, person: k.anchor >= 0 ? k.anchor : undefined };
  };
  for (const k of cs.counts) {
    if (k.anchor < 0) {
      const st = analyse(k, k.region);
      if (st || s.broken) return st;
      continue;
    }
    if (s.placed[k.anchor] >= 0) {
      const st = analyse(k, m.regionOf[s.placed[k.anchor]]);
      if (st || s.broken) return st;
      continue;
    }
    if (tier === 2) continue;
    // anchor not placed: confined to one region → analyse it; otherwise prune impossible regions
    const anchorCells = candCells(ctx, s, k.anchor);
    const regions = [...new Set(anchorCells.map((c) => m.regionOf[c]))];
    if (regions.length === 1) {
      const st = analyse(k, regions[0]);
      if (st || s.broken) return st;
      continue;
    }
    for (const region of regions) {
      const others = k.persons.filter((p) => p !== k.anchor);
      const sure = others.filter((p) => confinedTo(p, region)).length;
      const possible = others.filter((p) => canBeIn(p, region)).length;
      if (sure > k.max || possible < k.min) {
        const elim = anchorCells.filter((c) => m.regionOf[c] === region).map((c) => [k.anchor, c] as [number, number]);
        return { tier: 3, kind: 'count', elim, source: k.source, region, person: k.anchor };
      }
    }
  }
  return null;
}

// ------------------------------------------------------------------ tier 4

function findHall(ctx: Ctx, s: State): LogicStep | null {
  const { P, N, C } = ctx;
  const free = Array.from({ length: P }, (_, p) => p).filter((p) => s.placed[p] < 0);
  const n = free.length;
  if (n < 3) return null;
  for (const axis of ['row', 'col'] as Axis[]) {
    const masks = free.map((p) => {
      let mask = 0;
      for (let c = 0; c < C; c++) if (s.cand[p * C + c]) mask |= 1 << lineOf(N, axis, c);
      return mask;
    });
    for (let sub = 1; sub < 1 << n; sub++) {
      const k = popcount(sub);
      if (k < 2 || k >= n) continue;
      let union = 0;
      for (let i = 0; i < n; i++) if (sub & (1 << i)) union |= masks[i];
      const u = popcount(union);
      if (u < k) {
        s.broken = { kind: 'hall', axis };
        return null;
      }
      if (u !== k) continue;
      const elim: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        if (sub & (1 << i)) continue;
        const p = free[i];
        for (let c = 0; c < C; c++) if (s.cand[p * C + c] && union & (1 << lineOf(N, axis, c))) elim.push([p, c]);
      }
      if (elim.length) {
        const persons = free.filter((_, i) => sub & (1 << i));
        const lines = bits(union);
        return { tier: 4, kind: 'hall', elim, persons, axis, lines };
      }
    }
  }
  return null;
}

function findFish(ctx: Ctx, s: State): LogicStep | null {
  const { P, N, C } = ctx;
  for (const axis of ['row', 'col'] as Axis[]) {
    const other: Axis = axis === 'row' ? 'col' : 'row';
    const freeLines = Array.from({ length: N }, (_, l) => l).filter((l) => !lineTaken(ctx, s, axis, l));
    const n = freeLines.length;
    if (n < 3) continue;
    const masks = freeLines.map((l) => {
      let mask = 0;
      for (const c of lineCells(N, axis, l)) if (liveCell(ctx, s, c)) mask |= 1 << lineOf(N, other, c);
      return mask;
    });
    for (let sub = 1; sub < 1 << n; sub++) {
      const k = popcount(sub);
      if (k < 2 || k >= n) continue;
      let union = 0;
      for (let i = 0; i < n; i++) if (sub & (1 << i)) union |= masks[i];
      if (popcount(union) !== k) continue;
      const chosen = new Set(freeLines.filter((_, i) => sub & (1 << i)));
      const elim: [number, number][] = [];
      for (const ol of bits(union)) {
        for (const c of lineCells(N, other, ol)) {
          if (chosen.has(lineOf(N, axis, c))) continue;
          for (let p = 0; p < P; p++) if (s.placed[p] < 0 && s.cand[p * C + c]) elim.push([p, c]);
        }
      }
      if (elim.length) return { tier: 4, kind: 'fish', elim, axis, lines: [...chosen], persons: bits(union) };
    }
  }
  return null;
}

// ------------------------------------------------------------------ tier 5

function findHypothesis(ctx: Ctx, s: State): LogicStep | null {
  const { P, C } = ctx;
  const order = Array.from({ length: P }, (_, p) => p)
    .filter((p) => s.placed[p] < 0)
    .sort((a, b) => candCount(ctx, s, a) - candCount(ctx, s, b));
  for (const p of order) {
    for (const c of candCells(ctx, s, p)) {
      const t = cloneState(s);
      for (let i = 0; i < C; i++) t.cand[p * C + i] = 0;
      t.cand[p * C + c] = 1;
      runFixpoint(ctx, t, 4);
      if (t.broken) {
        return { tier: 5, kind: 'hypothesis', elim: [[p, c]], person: p, cell: c, reason: t.broken };
      }
    }
  }
  return null;
}

// ------------------------------------------------------------------ driver

type Finder = (ctx: Ctx, s: State) => LogicStep | null;

const TIERS: Finder[][] = [
  [],
  [findUnary, findPlace],
  [findLineSingle, findLineCell, findConfined, (c, s) => findBinary(c, s, 2), (c, s) => findCount(c, s, 2)],
  [(c, s) => findBinary(c, s, 3), (c, s) => findCount(c, s, 3)],
  [findHall, findFish],
  [findHypothesis],
];

function nextStep(ctx: Ctx, s: State, maxTier: number): LogicStep | null {
  for (let tier = 1; tier <= maxTier; tier++) {
    for (const f of TIERS[tier]) {
      const step = f(ctx, s);
      if (s.broken) return null;
      if (step) return step;
    }
  }
  return null;
}

function allPlaced(s: State): boolean {
  for (let i = 0; i < s.placed.length; i++) if (s.placed[i] < 0) return false;
  return true;
}

/** Marks the state broken if a complete placement violates a constraint. */
function checkComplete(ctx: Ctx, s: State) {
  const { cs, m } = ctx;
  for (const u of cs.unary) {
    if (!u.allowed[s.placed[u.person]]) { s.broken = { kind: 'empty', person: u.person }; return; }
  }
  for (const b of cs.binary) {
    if (!b.test(s.placed[b.a], s.placed[b.b])) { s.broken = { kind: 'binary', person: b.a, source: b.source }; return; }
  }
  for (const k of cs.counts) {
    const region = k.anchor >= 0 ? m.regionOf[s.placed[k.anchor]] : k.region;
    let n = 0;
    for (const p of k.persons) if (m.regionOf[s.placed[p]] === region) n++;
    if (n < k.min || n > k.max) { s.broken = { kind: 'count', source: k.source }; return; }
  }
}

function runFixpoint(ctx: Ctx, s: State, maxTier: number) {
  for (let guard = 0; guard < 10000; guard++) {
    if (allPlaced(s)) {
      checkComplete(ctx, s);
      return;
    }
    const step = nextStep(ctx, s, maxTier);
    if (!step) return;
    applyStep(ctx, s, step);
    if (s.broken) return;
  }
}

export interface LogicOptions {
  maxTier?: number;
  clues?: Clue[];
  /** Pre-placed people (e.g. the player's correct placements): person index → cell. */
  givens?: Map<number, number>;
  /** Stop after this many steps. */
  maxSteps?: number;
  constraints?: ConstraintSet;
}

function initialState(ctx: Ctx, givens?: Map<number, number>): State {
  const { P, C, m, cs } = ctx;
  const cand = new Uint8Array(P * C);
  for (let p = 0; p < P; p++) for (let c = 0; c < C; c++) cand[p * C + c] = m.blocked[c] ? 0 : 1;
  if (givens) {
    for (const [p, cell] of givens) {
      for (let c = 0; c < C; c++) cand[p * C + c] = 0;
      cand[p * C + cell] = 1;
    }
  }
  return {
    cand,
    placed: new Int16Array(P).fill(-1),
    applied: new Uint8Array(cs.unary.length),
    broken: null,
  };
}

export function solveLogically(m: Model, opts: LogicOptions = {}): LogicResult {
  const cs = opts.constraints ?? compile(m, { clues: opts.clues });
  const ctx: Ctx = { m, cs, P: m.people.length, C: m.C, N: m.N };
  const s = initialState(ctx, opts.givens);
  const maxTier = opts.maxTier ?? MAX_TIER;
  const steps: LogicStep[] = [];
  let top = 0;
  const maxSteps = opts.maxSteps ?? Infinity;
  while (!allPlaced(s) && steps.length < maxSteps) {
    const step = nextStep(ctx, s, maxTier);
    if (!step) break;
    applyStep(ctx, s, step);
    steps.push(step);
    top = Math.max(top, step.tier);
  }
  return {
    solved: allPlaced(s) && !s.broken,
    broken: !!s.broken,
    steps,
    maxTier: top,
    cand: s.cand,
    placed: s.placed,
  };
}

export interface Rating {
  tier: number;
  steps: number;
  score: number;
  solved: boolean;
}

/** Difficulty rating: highest tier needed (6 = needs guessing). */
export function rate(m: Model, clues?: Clue[]): Rating {
  const res = solveLogically(m, { clues });
  const score = res.steps.reduce((acc, st) => acc + st.tier * st.tier, 0);
  return { tier: res.solved ? res.maxTier : 6, steps: res.steps.length, score, solved: res.solved };
}

export function difficultyForTier(tier: number): 'easy' | 'medium' | 'hard' | 'expert' | 'unsolvable' {
  if (tier <= 2) return 'easy';
  if (tier === 3) return 'medium';
  if (tier === 4) return 'hard';
  if (tier === 5) return 'expert';
  return 'unsolvable';
}

function popcount(x: number): number {
  let n = 0;
  while (x) { x &= x - 1; n++; }
  return n;
}

function bits(x: number): number[] {
  const out: number[] = [];
  for (let i = 0; x; i++, x >>= 1) if (x & 1) out.push(i);
  return out;
}
