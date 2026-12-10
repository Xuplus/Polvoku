/**
 * Authoring helpers shared by the editor and the generator:
 * clue suggestions (which true clue rules out the most rival solutions)
 * and a counterexample-guided greedy clue picker with pruning.
 */
import { clueHolds, clueKey } from './clues';
import { compile } from './constraints';
import { enumerateTrueClues } from './enumerate';
import type { Model } from './model';
import { shuffle, solve } from './solver';
import type { Clue, ClueType } from './types';

/** Relative "cost" of a clue type: blunt or awkward clues cost more, so ties go to nicer ones. */
export const CLUE_WEIGHT: Record<ClueType, number> = {
  inRegion: 1,
  on: 1,
  beside: 1.15,
  notInRegion: 1.4,
  notOn: 1.5,
  notBeside: 1.6,
  sameRegion: 1.3,
  notSameRegion: 1.8,
  direction: 1.6,
  alone: 1.5,
  regionCount: 1.7,
  row: 2.4,
  col: 2.4,
};

export function clueWeight(c: Clue): number {
  let w = CLUE_WEIGHT[c.type];
  if (c.type === 'direction' && c.distance !== undefined) w -= 0.15;
  return w;
}

export interface ScoredClue {
  clue: Clue;
  /** How many of the rival solutions this clue rules out. */
  eliminates: number;
  score: number;
}

function samePlacement(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Clues that are true for `pos` and false for as many `rivals` as possible.
 * Clues already in `existing` (by key) are skipped.
 */
export function suggestClues(
  m: Model,
  pos: ArrayLike<number>,
  rivals: ArrayLike<number>[],
  existing: Clue[] = [],
  opts: { types?: ClueType[]; limit?: number; weight?: (c: Clue) => number; filter?: (c: Clue) => boolean } = {},
): ScoredClue[] {
  const have = new Set(existing.map(clueKey));
  const others = rivals.filter((r) => !samePlacement(r, pos));
  const weight = opts.weight ?? clueWeight;
  const out: ScoredClue[] = [];
  for (const clue of enumerateTrueClues(m, pos, opts.types)) {
    if (have.has(clueKey(clue)) || (opts.filter && !opts.filter(clue))) continue;
    let eliminates = 0;
    for (const r of others) if (!clueHolds(m, clue, r)) eliminates++;
    out.push({ clue, eliminates, score: eliminates / weight(clue) });
  }
  out.sort((a, b) => b.score - a.score || b.eliminates - a.eliminates);
  return opts.limit ? out.slice(0, opts.limit) : out;
}

export interface GreedyOptions {
  rng: () => number;
  /** Allowed clue types (default: all). */
  types?: ClueType[];
  /** Clues to start from (kept unless pruning removes them). */
  initial?: Clue[];
  /** Rival solutions sampled per round. */
  sample?: number;
  maxClues?: number;
  weight?: (c: Clue) => number;
  /** Clues that pruning must never remove. */
  keep?: (c: Clue) => boolean;
  /** Only clues passing this test are considered (e.g. no giveaways). */
  filter?: (c: Clue) => boolean;
  maxNodes?: number;
  /** Each clue of a type already used costs this much more (keeps the mix varied). Default 0.6. */
  diversity?: number;
}

/** True when `clues` (+ rules + culprit rule) pin down exactly one placement. */
export function isUnique(m: Model, clues: Clue[], maxNodes = 2_000_000): boolean {
  const res = solve(m, compile(m, { clues }), { limit: 2, maxNodes });
  return res.complete && res.count === 1;
}

/**
 * Adds true clues until `pos` is the only solution, then prunes clues that turned out
 * to be redundant. Returns null if the allowed clue types can't make it unique.
 */
export function greedyClues(m: Model, pos: ArrayLike<number>, opts: GreedyOptions): Clue[] | null {
  const { rng } = opts;
  const sample = opts.sample ?? 30;
  const maxClues = opts.maxClues ?? 40;
  const weight = opts.weight ?? clueWeight;
  const clues = [...(opts.initial ?? [])];
  const diversity = opts.diversity ?? 0.6;
  const used = (t: ClueType) => clues.filter((c) => c.type === t).length;
  for (let round = 0; round < maxClues; round++) {
    const res = solve(m, compile(m, { clues }), { limit: sample, rng, maxNodes: opts.maxNodes ?? 2_000_000 });
    if (!res.complete && res.count === 0) return null;
    const rivals = res.solutions.filter((s) => !samePlacement(s, pos));
    if (res.count === 1 && !rivals.length && res.complete) break;
    if (!rivals.length) return null; // pos itself is not a solution: should not happen
    const scored = suggestClues(m, pos, rivals, clues, {
      types: opts.types,
      filter: opts.filter,
      weight: (c) => weight(c) * (1 + diversity * used(c.type)) * (0.85 + rng() * 0.3),
    });
    const best = scored[0];
    if (!best || best.eliminates === 0) return null;
    clues.push(best.clue);
  }
  if (!isUnique(m, clues)) return null;
  return pruneClues(m, clues, rng, opts.keep);
}

/** Removes clues (in random order) while the solution stays unique. */
export function pruneClues(m: Model, clues: Clue[], rng: () => number, keep?: (c: Clue) => boolean): Clue[] {
  const removed = new Set<number>();
  for (const i of shuffle(clues.map((_, j) => j), rng)) {
    if (keep?.(clues[i])) continue;
    const trial = clues.filter((_, j) => j !== i && !removed.has(j));
    if (isUnique(m, trial)) removed.add(i);
  }
  return clues.filter((_, j) => !removed.has(j));
}
