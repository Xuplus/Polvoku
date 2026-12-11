/** Date and id helpers for generated cases (kept apart so screens don't load the generator). */
import type { Difficulty } from './types';

/** Monday is gentle, the weekend bites (like newspaper crosswords). */
export function dailyDifficulty(date: string): Difficulty {
  const [y, m, d] = date.split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay(); // 0 = Sunday
  return day === 0 ? 'expert' : day <= 2 ? 'easy' : day <= 4 ? 'medium' : 'hard';
}

/** Local calendar date as YYYY-MM-DD. */
export function localDate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const dailyId = (date: string) => `d${date.replace(/-/g, '')}`;
export const randomId = (difficulty: Difficulty, seed: number) => `r${difficulty[0]}${(seed >>> 0).toString(36)}`;
