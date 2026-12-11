/**
 * Generated cases (caso del día, sin fin): the puzzles themselves, so a case survives a
 * reload and plays offline, and their results, kept apart from the story's progress.
 */
import type { Difficulty, Puzzle } from '../engine/types';
import { read, write } from './storage';

interface ExtraCases {
  /** By local date (YYYY-MM-DD); only the last few days are kept. */
  daily: Record<string, Puzzle>;
  /** The case in progress for each difficulty. */
  random: Partial<Record<Difficulty, Puzzle>>;
  /** Made ahead in the background, so «Otro caso» is instant. */
  next?: Partial<Record<Difficulty, Puzzle>>;
}

export interface DailyResult {
  ms: number;
  hints: number;
  wrong: number;
  at: number;
}

export interface EndlessStats {
  solved: number;
  clean: number;
  bestMs?: number;
}

export interface ExtraStats {
  daily: Record<string, DailyResult>;
  endless: Partial<Record<Difficulty, EndlessStats>>;
}

const KEEP_DAYS = 7;

const loadCases = (): ExtraCases => ({ daily: {}, random: {}, ...read<Partial<ExtraCases>>('extraCases', {}) });
const saveCases = (c: ExtraCases) => write('extraCases', c);

export function cachedDaily(date: string): Puzzle | null {
  return loadCases().daily[date] ?? null;
}
export function storeDaily(date: string, puzzle: Puzzle) {
  const c = loadCases();
  c.daily[date] = puzzle;
  const keep = Object.keys(c.daily).sort().slice(-KEEP_DAYS);
  c.daily = Object.fromEntries(keep.map((d) => [d, c.daily[d]]));
  saveCases(c);
}

export function currentRandom(difficulty: Difficulty): Puzzle | null {
  return loadCases().random[difficulty] ?? null;
}
export function storeRandom(difficulty: Difficulty, puzzle: Puzzle) {
  const c = loadCases();
  c.random[difficulty] = puzzle;
  saveCases(c);
}

export function nextRandom(difficulty: Difficulty): Puzzle | null {
  return loadCases().next?.[difficulty] ?? null;
}
export function storeNextRandom(difficulty: Difficulty, puzzle: Puzzle | null) {
  const c = loadCases();
  c.next = { ...c.next };
  if (puzzle) c.next[difficulty] = puzzle;
  else delete c.next[difficulty];
  saveCases(c);
}

export const loadExtraStats = (): ExtraStats => ({ daily: {}, endless: {}, ...read<Partial<ExtraStats>>('extraStats', {}) });
const saveExtraStats = (s: ExtraStats) => write('extraStats', s);

/** First win of the day counts; replays don't change it. */
export function recordDaily(date: string, r: Omit<DailyResult, 'at'>): DailyResult {
  const s = loadExtraStats();
  if (!s.daily[date]) s.daily[date] = { ...r, at: Date.now() };
  saveExtraStats(s);
  return s.daily[date];
}

export function recordEndless(difficulty: Difficulty, ms: number, clean: boolean): EndlessStats {
  const s = loadExtraStats();
  const prev = s.endless[difficulty] ?? { solved: 0, clean: 0 };
  const next: EndlessStats = {
    solved: prev.solved + 1,
    clean: prev.clean + (clean ? 1 : 0),
    bestMs: prev.bestMs === undefined ? ms : Math.min(prev.bestMs, ms),
  };
  s.endless[difficulty] = next;
  saveExtraStats(s);
  return next;
}

const shift = (date: string, days: number) => {
  const [y, m, d] = date.split('-').map(Number);
  const x = new Date(y, m - 1, d + days);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
};

/** Days in a row with the daily case solved, counting today, or up to yesterday if today is still open. */
export function dailyStreak(today: string, stats = loadExtraStats()): number {
  let day = stats.daily[today] ? today : shift(today, -1);
  let n = 0;
  while (stats.daily[day]) {
    n++;
    day = shift(day, -1);
  }
  return n;
}

export function bestDailyStreak(stats = loadExtraStats()): number {
  const days = Object.keys(stats.daily).sort();
  let best = 0, run = 0, prev = '';
  for (const d of days) {
    run = prev && shift(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}
