import type { Lang } from '../engine/types';
import { read, remove, write } from './storage';

// ------------------------------------------------------------------ settings

export interface Settings {
  lang: Lang;
  /** Highlight wrong placements while playing. */
  checkMistakes: boolean;
  /** Cross out the row and column of placed people (and tidy their notes). */
  autoCross: boolean;
  /** Warn when the placements break a clue or a personal rule. */
  checkClues: boolean;
  /** Show the short formal version under each clue. */
  showFormal: boolean;
  /** Vibrate on long press. */
  haptics: boolean;
  /** Show the running time in the play screen. */
  showTimer: boolean;
  /** Keep the screen on while a case is being played. */
  keepAwake: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  lang: 'es',
  checkMistakes: false,
  autoCross: true,
  checkClues: true,
  showFormal: true,
  haptics: true,
  showTimer: true,
  keepAwake: true,
};

export function loadSettings(): Settings {
  const stored = read<Partial<Settings> & { autoShade?: boolean }>('settings', {});
  // 0.2.x had "shade the row and column"; "cross them out" took its place.
  const { autoShade, ...rest } = stored;
  return { ...DEFAULT_SETTINGS, ...(autoShade !== undefined && rest.autoCross === undefined ? { autoCross: autoShade } : {}), ...rest };
}
export function saveSettings(s: Settings) {
  write('settings', s);
}

// ------------------------------------------------------------------ boards

export interface BoardState {
  /** person id → cell index */
  placements: Record<string, number>;
  /** cell index → true when crossed out */
  marks: Record<number, true>;
  /** cell index → person ids pencilled in */
  notes: Record<number, string[]>;
  /** clue indices the player struck out */
  struck: number[];
}

export const emptyBoard = (): BoardState => ({ placements: {}, marks: {}, notes: {}, struck: [] });

export interface SavedGame {
  board: BoardState;
  elapsedMs: number;
  hintsUsed: number;
  wrongAccusations: number;
  startedAt: number;
  finished?: boolean;
  /** Intro/banners already shown for this attempt. */
  introSeen?: boolean;
}

const boardKey = (puzzleKey: string) => `board:${puzzleKey}`;

export function loadGame(puzzleKey: string): SavedGame | null {
  return read<SavedGame | null>(boardKey(puzzleKey), null);
}
export function saveGame(puzzleKey: string, g: SavedGame) {
  write(boardKey(puzzleKey), g);
}
export function clearGame(puzzleKey: string) {
  remove(boardKey(puzzleKey));
}

// ------------------------------------------------------------------ completions

export interface Completion {
  bestMs: number;
  lastMs: number;
  completedAt: number;
  plays: number;
  bestHints: number;
  /** Ever solved without hints and without wrong accusations. */
  clean: boolean;
}

export interface Progress {
  completed: Record<string, Completion>;
  wins: number;
  wrongAccusations: number;
  hintsUsed: number;
  lastPlayed?: string;
}

export const emptyProgress = (): Progress => ({ completed: {}, wins: 0, wrongAccusations: 0, hintsUsed: 0 });

export function loadProgress(): Progress {
  return { ...emptyProgress(), ...read<Partial<Progress>>('progress', {}) };
}
export function saveProgress(p: Progress) {
  write('progress', p);
}

export function recordWin(puzzleId: string, ms: number, hints: number, wrong: number): { progress: Progress; newBest: boolean } {
  const p = loadProgress();
  const prev = p.completed[puzzleId];
  const clean = hints === 0 && wrong === 0;
  const newBest = !prev || ms < prev.bestMs;
  p.completed[puzzleId] = {
    bestMs: prev ? Math.min(prev.bestMs, ms) : ms,
    lastMs: ms,
    completedAt: Date.now(),
    plays: (prev?.plays ?? 0) + 1,
    bestHints: prev ? Math.min(prev.bestHints, hints) : hints,
    clean: (prev?.clean ?? false) || clean,
  };
  p.wins++;
  saveProgress(p);
  return { progress: p, newBest };
}

// ------------------------------------------------------------------ fichas, achievements, legendary

export function loadSeenFichas(): string[] {
  return read<string[]>('fichas', []);
}
export function markFichasSeen(ids: string[]) {
  const seen = new Set(loadSeenFichas());
  ids.forEach((i) => seen.add(i));
  write('fichas', [...seen]);
}

export function loadAchievements(): Record<string, number> {
  return read<Record<string, number>>('achievements', {});
}
/** Unlocks achievements; returns the ids that were new. */
export function unlockAchievements(ids: string[]): string[] {
  const a = loadAchievements();
  const fresh = ids.filter((id) => !a[id]);
  for (const id of fresh) a[id] = Date.now();
  if (fresh.length) write('achievements', a);
  return fresh;
}

export interface LegendaryLog {
  /** Times the sighting banner was shown. */
  sightings: number;
  firstSeenAt?: number;
  /** Puzzles with a legendary appearance that were solved. */
  solved: string[];
}

export function loadLegendary(id: string): LegendaryLog {
  return { sightings: 0, solved: [], ...read<Partial<LegendaryLog>>(`legendary:${id}`, {}) };
}
export function saveLegendary(id: string, log: LegendaryLog) {
  write(`legendary:${id}`, log);
}
