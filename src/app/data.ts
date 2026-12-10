import indexJson from '../../puzzles/index.json';
import type { Puzzle, PuzzleIndex, PuzzleIndexEntry } from '../engine/types';

export const puzzleIndex = indexJson as PuzzleIndex;

const loaders = import.meta.glob<{ default: Puzzle }>('../../puzzles/p*.json');
const cache = new Map<string, Puzzle>();

export function entry(id: string): PuzzleIndexEntry | undefined {
  return puzzleIndex.puzzles.find((p) => p.id === id);
}

export async function loadPuzzle(id: string): Promise<Puzzle | null> {
  if (cache.has(id)) return cache.get(id)!;
  const e = entry(id);
  if (!e) return null;
  const loader = loaders[`../../puzzles/${e.file}`];
  if (!loader) return null;
  const mod = await loader();
  cache.set(id, mod.default);
  return mod.default;
}

export function nextPuzzleId(id: string): string | null {
  const i = puzzleIndex.puzzles.findIndex((p) => p.id === id);
  return i >= 0 && i + 1 < puzzleIndex.puzzles.length ? puzzleIndex.puzzles[i + 1].id : null;
}

/** Preloads every puzzle (used to compute character stats on the Fichas screen). */
export async function loadAllPuzzles(): Promise<Puzzle[]> {
  const all = await Promise.all(puzzleIndex.puzzles.map((p) => loadPuzzle(p.id)));
  return all.filter((p): p is Puzzle => !!p);
}
