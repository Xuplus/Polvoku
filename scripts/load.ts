import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Puzzle, PuzzleIndex, ThemeData } from '../src/engine/types';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PUZZLE_DIR = join(ROOT, 'puzzles');
export const THEME_DIR = join(ROOT, 'theme');

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

/** Reads theme/*.json from disk (so scripts always see the CURRENT config). */
export function loadThemeData(): ThemeData {
  return {
    cast: readJson(join(THEME_DIR, 'cast.json')),
    victims: readJson(join(THEME_DIR, 'victims.json')),
    companions: readJson(join(THEME_DIR, 'companions.json')),
    locations: readJson(join(THEME_DIR, 'locations.json')),
    objects: readJson(join(THEME_DIR, 'objects.json')),
  };
}

export function loadIndex(): PuzzleIndex {
  const path = join(PUZZLE_DIR, 'index.json');
  if (!existsSync(path)) return { version: 1, puzzles: [] };
  return readJson<PuzzleIndex>(path);
}

export function loadPuzzles(): Puzzle[] {
  if (!existsSync(PUZZLE_DIR)) return [];
  return readdirSync(PUZZLE_DIR)
    .filter((f) => /^p\d+\.json$/.test(f))
    .sort()
    .map((f) => readJson<Puzzle>(join(PUZZLE_DIR, f)));
}
