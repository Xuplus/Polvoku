/**
 * Puzzle generator internals (solution-first). Pure functions over the theme:
 * layout → objects/companions → cast check → placement with the planned culprit
 * → greedy true clues until unique → prune → rate.
 */
import { clueWeight, greedyClues, isUnique, suggestClues } from '../src/engine/author';
import { clueKey } from '../src/engine/clues';
import { compile } from '../src/engine/constraints';
import { enumerateTrueClues } from '../src/engine/enumerate';
import { difficultyForTier, rate, type Rating } from '../src/engine/logic';
import { buildModel, neighbors, type Model } from '../src/engine/model';
import { pick, randInt } from '../src/engine/random';
import { activeRules, ruleSatisfiable } from '../src/engine/rules';
import { culpritsOf, placementToRecord, shuffle, solve } from '../src/engine/solver';
import type { Theme } from '../src/engine/theme';
import type {
  Cell,
  Clue,
  ClueType,
  Difficulty,
  Puzzle,
  PuzzleCompanion,
  PuzzleObject,
  PuzzleRegion,
  Scale,
  TimeOfDay,
} from '../src/engine/types';

export interface CaseSpec {
  id: string;
  difficulty: Difficulty;
  size: number;
  time: TimeOfDay;
  scale: Scale;
  /** Venue: one location. Town: one region per location. */
  locations: string[];
  occasion?: string;
  victim: string;
  culprit: string;
  /** Friends that must appear besides the culprit. */
  featuring?: string[];
  /** Clue type or character id this case introduces (shown as a tip). */
  introduces?: string;
  title: string;
  /** Morning-after message. Placeholders: {victim}, {name:id}, {loc:id}. */
  intro: string;
}

export interface GenContext {
  theme: Theme;
  /** Clue types allowed in this case. */
  types: ClueType[];
  /** Friends who may appear (introduced characters only). */
  pool: string[];
  /** Appearances so far, to keep the cast balanced. */
  appearances: Map<string, number>;
}

export interface GenResult {
  puzzle: Puzzle;
  rating: Rating;
  attempts: number;
  exact: boolean;
}

const REGION_IDS = 'abcdefghijklmnopqrstuvwxyz';

// ---------- layouts ----------

function contiguous(N: number, grid: number[], region: number, without = -1): boolean {
  const cells = grid.map((g, i) => (g === region && i !== without ? i : -1)).filter((i) => i >= 0);
  if (!cells.length) return false;
  const seen = new Set([cells[0]]);
  const stack = [cells[0]];
  while (stack.length) {
    const x = stack.pop()!;
    for (const n of neighbors(N, x)) if (n !== without && grid[n] === region && !seen.has(n)) (seen.add(n), stack.push(n));
  }
  return seen.size === cells.length;
}

/** Rooms: recursive splits into k rectangles, then a few boundary nudges for L-shapes. */
export function bspLayout(N: number, k: number, rng: () => number): number[] | null {
  type R = { r: number; c: number; h: number; w: number };
  const rects: R[] = [{ r: 0, c: 0, h: N, w: N }];
  let guard = 0;
  while (rects.length < k && guard++ < 200) {
    rects.sort((a, b) => b.h * b.w - a.h * a.w + (rng() - 0.5) * 3);
    const i = rects.findIndex((x) => x.h * x.w >= 4);
    if (i < 0) return null;
    const x = rects[i];
    const vertical = x.w > x.h || (x.w === x.h && rng() < 0.5);
    const len = vertical ? x.w : x.h;
    if (len < 2) continue;
    const cut = randInt(rng, 1, len - 1);
    rects.splice(i, 1);
    if (vertical) rects.push({ ...x, w: cut }, { ...x, c: x.c + cut, w: x.w - cut });
    else rects.push({ ...x, h: cut }, { ...x, r: x.r + cut, h: x.h - cut });
  }
  if (rects.length !== k) return null;
  const grid = new Array(N * N).fill(0);
  shuffle(rects, rng).forEach((x, idx) => {
    for (let r = x.r; r < x.r + x.h; r++) for (let c = x.c; c < x.c + x.w; c++) grid[r * N + c] = idx;
  });
  nudge(N, grid, k, rng, Math.floor(N * 0.8));
  return grid;
}

/** Town: k blobs grown from spread-out seeds, smaller blobs grow first. */
export function growthLayout(N: number, k: number, rng: () => number): number[] | null {
  const C = N * N;
  const grid = new Array(C).fill(-1);
  const seeds: number[] = [randInt(rng, 0, C - 1)];
  const dist = (a: number, b: number) => Math.abs(Math.floor(a / N) - Math.floor(b / N)) + Math.abs((a % N) - (b % N));
  while (seeds.length < k) {
    let best = -1, bestD = -1;
    for (let t = 0; t < 12; t++) {
      const c = randInt(rng, 0, C - 1);
      const d = Math.min(...seeds.map((s) => dist(s, c)));
      if (d > bestD) (bestD = d), (best = c);
    }
    if (seeds.includes(best)) return null;
    seeds.push(best);
  }
  seeds.forEach((s, i) => (grid[s] = i));
  const size = new Array(k).fill(1);
  let left = C - k;
  while (left > 0) {
    // smallest region with a free neighbour grows (with some noise)
    const order = shuffle([...Array(k).keys()], rng).sort((a, b) => size[a] - size[b] + (rng() - 0.5) * 2.5);
    let grown = false;
    for (const reg of order) {
      const frontier: number[] = [];
      for (let c = 0; c < C; c++) if (grid[c] === reg) for (const n of neighbors(N, c)) if (grid[n] === -1) frontier.push(n);
      if (!frontier.length) continue;
      grid[pick(rng, frontier)] = reg;
      size[reg]++;
      left--;
      grown = true;
      break;
    }
    if (!grown) return null;
  }
  return grid;
}

function nudge(N: number, grid: number[], k: number, rng: () => number, times: number) {
  for (let t = 0; t < times * 6 && times > 0; t++) {
    const c = randInt(rng, 0, N * N - 1);
    const others = neighbors(N, c).map((n) => grid[n]).filter((g) => g !== grid[c]);
    if (!others.length) continue;
    const from = grid[c], to = pick(rng, others);
    const sizeFrom = grid.filter((g) => g === from).length;
    if (sizeFrom <= 3 || !contiguous(N, grid, from, c)) continue;
    grid[c] = to;
    times--;
  }
  void k;
}

// ---------- objects & companions ----------

function cellsOfRegion(grid: number[], reg: number): number[] {
  return grid.map((g, i) => (g === reg ? i : -1)).filter((i) => i >= 0);
}

export interface Layout {
  regions: PuzzleRegion[];
  grid: number[];
  objects: PuzzleObject[];
  companions: PuzzleCompanion[];
}

/** Every row and column still needs a free cell for its one person. */
function linesOk(N: number, blocked: Set<number>, extra: number[]): boolean {
  const b = new Set([...blocked, ...extra]);
  for (let i = 0; i < N; i++) {
    let row = false, col = false;
    for (let j = 0; j < N; j++) {
      if (!b.has(i * N + j)) row = true;
      if (!b.has(j * N + i)) col = true;
    }
    if (!row || !col) return false;
  }
  return true;
}

export function makeLayout(theme: Theme, spec: CaseSpec, cast: string[], rng: () => number): Layout | null {
  const N = spec.size;
  let regions: PuzzleRegion[];
  if (spec.scale === 'venue') {
    const loc = theme.location(spec.locations[0]);
    regions = loc.zones.map((z, i) => ({ id: REGION_IDS[i], location: loc.id, zone: z.id }));
  } else regions = spec.locations.map((l, i) => ({ id: REGION_IDS[i], location: l }));
  const k = regions.length;
  const grid = spec.scale === 'venue' ? bspLayout(N, k, rng) : growthLayout(N, k, rng);
  if (!grid) return null;
  for (let r = 0; r < k; r++) if (cellsOfRegion(grid, r).length < 2) return null;

  const objects: PuzzleObject[] = [];
  const taken = new Set<number>();
  const blocked = new Set<number>();
  const needTech = cast.includes('anton');
  const typesFor = (reg: PuzzleRegion) => {
    const loc = theme.location(reg.location);
    const list = reg.zone ? loc.zones.find((z) => z.id === reg.zone)?.objects : loc.objects;
    return (list ?? []).filter((id) => theme.objects.has(id));
  };
  const tryPlace = (regIdx: number, type: string): boolean => {
    const t = theme.object(type);
    const spans = shuffle([...(t.spans ?? [[1, 1]])], rng).sort((a, b) => a[0] * a[1] - b[0] * b[1] + (rng() < 0.35 ? 1 : 0));
    const cells = shuffle(cellsOfRegion(grid, regIdx), rng);
    for (const [h, w] of spans) {
      for (const start of cells) {
        const r0 = Math.floor(start / N), c0 = start % N;
        if (r0 + h > N || c0 + w > N) continue;
        const rect: number[] = [];
        for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) rect.push(r * N + c);
        if (rect.some((c) => grid[c] !== regIdx || taken.has(c))) continue;
        if (!t.occupiable) {
          const free = cellsOfRegion(grid, regIdx).filter((c) => !blocked.has(c) && !rect.includes(c)).length;
          if (free < 2 || !linesOk(N, blocked, rect)) continue;
        }
        rect.forEach((c) => taken.add(c));
        if (!t.occupiable) rect.forEach((c) => blocked.add(c));
        objects.push({ type, cells: rect.map((c) => [Math.floor(c / N), c % N] as Cell) });
        return true;
      }
    }
    return false;
  };
  regions.forEach((reg, i) => {
    const size = cellsOfRegion(grid, i).length;
    const types = typesFor(reg);
    if (!types.length || size < 2) return;
    const target = Math.min(types.length + 1, Math.max(size >= 3 ? 1 : 0, Math.round(size * (0.14 + rng() * 0.14))));
    const order = shuffle([...types], rng);
    for (let n = 0, tries = 0; n < target && tries < target * 4; tries++) {
      if (tryPlace(i, order[tries % order.length])) n++;
    }
  });
  if (needTech && !objects.some((o) => theme.object(o.type).categories?.includes('tech'))) {
    const techTypes = ['portatil', 'consola', 'tv', 'ordenador'];
    const regs = shuffle([...regions.keys()], rng);
    let ok = false;
    for (const ri of regs) {
      const local = typesFor(regions[ri]).filter((tp) => theme.object(tp).categories?.includes('tech'));
      for (const tp of [...local, ...techTypes]) if (tryPlace(ri, tp)) { ok = true; break; }
      if (ok) break;
    }
    if (!ok) return null;
  }
  const companions: PuzzleCompanion[] = [];
  for (const f of cast)
    for (const comp of theme.companionsOf(f)) {
      const free = shuffle([...Array(N * N).keys()].filter((c) => !taken.has(c) && !companions.some((k) => k.cell[0] * N + k.cell[1] === c)), rng);
      // the companion's cell can't hold a person: keep lines and region space intact
      const ok = free.find((c) => linesOk(N, blocked, [c]) && cellsOfRegion(grid, grid[c]).filter((x) => !blocked.has(x) && x !== c).length >= 2);
      if (ok === undefined) return null;
      blocked.add(ok);
      companions.push({ id: comp.id, cell: [Math.floor(ok / N), ok % N] });
    }
  return { regions, grid, objects, companions };
}

// ---------- cast ----------

/** Characters whose personal rules can't possibly hold in a case of this time/locations. */
export function castFits(theme: Theme, id: string, spec: CaseSpec): boolean {
  for (const { rule } of activeRules(theme, id, spec.time)) {
    if (rule.type === 'alwaysInType' && !spec.locations.some((l) => theme.location(l).type === rule.locationType)) return false;
    if (rule.type === 'alwaysIn' && !spec.locations.includes(rule.location)) return false;
  }
  return true;
}

export function chooseCast(ctx: GenContext, spec: CaseSpec, rng: () => number): string[] {
  const { theme } = ctx;
  const need = spec.size - 1;
  const chosen = [spec.culprit, ...(spec.featuring ?? []).filter((f) => f !== spec.culprit)];
  const candidates = shuffle(
    ctx.pool.filter((id) => !chosen.includes(id) && !theme.isLegendary(id) && castFits(theme, id, spec)),
    rng,
  ).sort((a, b) => (ctx.appearances.get(a) ?? 0) - (ctx.appearances.get(b) ?? 0));
  for (const id of candidates) {
    if (chosen.length >= need) break;
    chosen.push(id);
  }
  return chosen.slice(0, need);
}

// ---------- clues & difficulty ----------

const HARD_WEIGHTS: Partial<Record<ClueType, number>> = {
  inRegion: 2.3,
  on: 2.1,
  row: 4,
  col: 4,
  beside: 1.5,
  notInRegion: 0.9,
  notOn: 1,
  notBeside: 1,
  notSameRegion: 1,
  sameRegion: 1.2,
  direction: 1.2,
  alone: 1.1,
  regionCount: 1.1,
};

export function weightFor(difficulty: Difficulty, bias: number): (c: Clue) => number {
  if (difficulty === 'easy') return clueWeight;
  const mix = difficulty === 'medium' ? 0.45 : difficulty === 'hard' ? 0.85 : 1;
  return (c) => {
    let w = clueWeight(c) * (1 - mix * bias) + (HARD_WEIGHTS[c.type] ?? clueWeight(c)) * mix * bias;
    if (c.type === 'direction' && c.distance !== undefined && difficulty !== 'medium') w += 0.5;
    return w;
  };
}

/** Clues that would just give the answer away. */
export function giveaway(spec: CaseSpec) {
  return (c: Clue) => {
    if ((c.type === 'sameRegion' || c.type === 'notSameRegion') && [c.a, c.b].includes(spec.victim) && [c.a, c.b].includes(spec.culprit))
      return true;
    return false;
  };
}

export const TARGET_TIER: Record<Difficulty, [number, number]> = {
  easy: [1, 2],
  medium: [3, 3],
  hard: [4, 4],
  expert: [5, 5],
};

/**
 * Adds true clues that lower the logical tier (used when a case comes out too hard).
 * Prefers the clue that lands closest to `maxTier` from below, so "hard" stays hard.
 */
export function easeTo(m: Model, pos: ArrayLike<number>, clues: Clue[], maxTier: number, types: ClueType[], filter: (c: Clue) => boolean, rng: () => number): Clue[] | null {
  let current = clues;
  for (let round = 0; round < 4; round++) {
    if (rate(m, current).tier <= maxTier) return current;
    const have = new Set(current.map(clueKey));
    const cands = shuffle(enumerateTrueClues(m, pos, types).filter((c) => !have.has(clueKey(c)) && filter(c)), rng).slice(0, 60);
    let best: { clue: Clue; tier: number; score: number } | null = null;
    const better = (a: { tier: number; score: number }, b: { tier: number; score: number }) => {
      const aIn = a.tier <= maxTier, bIn = b.tier <= maxTier;
      if (aIn !== bIn) return aIn;
      if (aIn) return a.tier > b.tier || (a.tier === b.tier && a.score > b.score);
      return a.tier < b.tier || (a.tier === b.tier && a.score < b.score);
    };
    for (const clue of cands) {
      const rr = rate(m, [...current, clue]);
      const cand = { clue, tier: rr.tier, score: rr.score };
      if (!best || better(cand, best)) best = cand;
    }
    if (!best) return null;
    current = [...current, best.clue];
  }
  return rate(m, current).tier <= maxTier ? current : null;
}

/** First clue of the introduced type: true, not a giveaway, and as useful as possible. */
function introClue(m: Model, pos: ArrayLike<number>, type: ClueType, filter: (c: Clue) => boolean, rng: () => number): Clue | null {
  const res = solve(m, compile(m, { clues: [] }), { limit: 30, rng });
  const scored = suggestClues(m, pos, res.solutions, [], { types: [type], filter });
  if (!scored.length) return null;
  const top = scored.filter((s) => s.eliminates >= scored[0].eliminates * 0.6);
  return pick(rng, top.length ? top : scored).clue;
}

export interface AttemptResult {
  puzzle: Puzzle;
  rating: Rating;
}

export function attempt(ctx: GenContext, spec: CaseSpec, rng: () => number): AttemptResult | null {
  const { theme } = ctx;
  const cast = chooseCast(ctx, spec, rng);
  if (cast.length !== spec.size - 1) return null;
  const layout = makeLayout(theme, spec, cast, rng);
  if (!layout) return null;
  const N = spec.size;
  const regionGrid = Array.from({ length: N }, (_, r) =>
    Array.from({ length: N }, (_, c) => layout.regions[layout.grid[r * N + c]].id).join(''),
  );
  const base: Puzzle = {
    id: spec.id,
    schema: 1,
    title: { es: spec.title },
    intro: { es: spec.intro },
    difficulty: spec.difficulty,
    timeOfDay: spec.time,
    ...(spec.occasion ? { occasion: spec.occasion } : {}),
    scale: spec.scale,
    locations: [...new Set(layout.regions.map((r) => r.location))],
    size: N,
    regions: layout.regions,
    regionGrid,
    objects: layout.objects,
    companions: layout.companions,
    victim: spec.victim,
    friends: shuffle([...cast], rng),
    clues: [],
    solution: {},
    culprit: spec.culprit,
    ...(spec.introduces ? { introduces: spec.introduces } : {}),
  };
  const m = buildModel(base, theme);
  for (const id of m.people) for (const { rule } of activeRules(theme, id, m.time)) if (!ruleSatisfiable(m, rule)) return null;

  // placement with exactly the planned culprit
  const forced: Clue = { type: 'sameRegion', a: spec.victim, b: spec.culprit };
  const placed = solve(m, compile(m, { clues: [forced] }), { limit: 1, rng, maxNodes: 500_000 });
  if (!placed.solutions.length) return null;
  const pos = placed.solutions[0];
  const culprits = culpritsOf(m, pos);
  if (culprits.length !== 1 || culprits[0] !== spec.culprit) return null;

  const filter = (c: Clue) => !giveaway(spec)(c);
  const initial: Clue[] = [];
  if (spec.introduces && ctx.types.includes(spec.introduces as ClueType)) {
    const c = introClue(m, pos, spec.introduces as ClueType, filter, rng);
    if (!c) return null;
    initial.push(c);
  }
  const keepKeys = new Set(initial.map(clueKey));
  const bias = 0.6 + rng() * 0.4;
  let clues = greedyClues(m, pos, {
    rng,
    types: ctx.types,
    initial,
    filter,
    keep: (c) => keepKeys.has(clueKey(c)),
    weight: weightFor(spec.difficulty, bias),
    sample: 30,
  });
  if (!clues) return null;
  const [lo, hi] = TARGET_TIER[spec.difficulty];
  let rating = rate(m, clues);
  if (rating.tier > hi) {
    const eased = easeTo(m, pos, clues, hi, ctx.types, filter, rng);
    if (!eased) return null;
    clues = eased;
    rating = rate(m, clues);
  }
  if (!isUnique(m, clues)) return null;
  void lo;
  const puzzle: Puzzle = {
    ...base,
    clues: shuffle([...clues], rng),
    solution: placementToRecord(m, pos),
    rating: { tier: rating.tier, steps: rating.steps, score: rating.score },
  };
  return { puzzle, rating };
}

/** Tries seeds until the rating lands in the target band; keeps the closest otherwise. */
export function generateCase(ctx: GenContext, spec: CaseSpec, seedOf: (attempt: number) => () => number, maxAttempts = 400): GenResult | null {
  const [lo, hi] = TARGET_TIER[spec.difficulty];
  let best: { r: AttemptResult; dist: number; n: number } | null = null;
  for (let n = 0; n < maxAttempts; n++) {
    const r = attempt(ctx, spec, seedOf(n));
    if (!r) continue;
    const tier = r.rating.tier;
    const dist = tier < lo ? lo - tier : tier > hi ? tier - hi : 0;
    if (dist === 0) return { puzzle: r.puzzle, rating: r.rating, attempts: n + 1, exact: true };
    if (!best || dist < best.dist) best = { r, dist, n };
  }
  if (!best) return null;
  return { puzzle: best.r.puzzle, rating: best.r.rating, attempts: maxAttempts, exact: false };
}

export { difficultyForTier };
