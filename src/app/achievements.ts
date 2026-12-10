import type { Puzzle } from '../engine/types';
import type { Theme } from '../engine/theme';
import { loadProgress, loadSeenFichas } from '../storage/progress';
import { puzzleIndex } from './data';

export interface AchievementDef {
  id: string;
  icon: string;
  title: string;
  desc: string;
  /** Hidden until unlocked. */
  secret?: boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first', icon: '🔥', title: 'Primer pillado', desc: 'Resuelve tu primer caso.' },
  { id: 'clean', icon: '🧠', title: 'Sin chivatos', desc: 'Resuelve un caso sin pistas ni acusaciones falsas.' },
  { id: 'fast', icon: '⚡', title: 'Rápido y sin preliminares', desc: 'Resuelve un caso en menos de 2 minutos.' },
  { id: 'night5', icon: '🌙', title: 'Fauna nocturna', desc: 'Resuelve 5 casos de noche.' },
  { id: 'day5', icon: '☀️', title: 'Vermú detectivesco', desc: 'Resuelve 5 casos de día.' },
  { id: 'wins10', icon: '🕵️', title: 'Fiscal del grupo', desc: 'Resuelve 10 casos.' },
  { id: 'wins25', icon: '📸', title: 'Paparazzi oficial', desc: 'Resuelve 25 casos.' },
  { id: 'hardclean', icon: '💎', title: 'Ni una duda', desc: 'Resuelve un caso difícil o experto sin ayudas.' },
  { id: 'expert', icon: '🏆', title: 'Doctorado en cotilleo', desc: 'Resuelve un caso experto.' },
  { id: 'all', icon: '👑', title: 'Lo sabes todo', desc: 'Resuelve todos los casos.' },
  { id: 'slander', icon: '🙊', title: 'Difamación', desc: 'Acusa a un inocente.' },
  { id: 'tokyo', icon: '🐕', title: 'Amigo de Tokyo', desc: 'Resuelve un caso en el que sale Tokyo.' },
  { id: 'fichas', icon: '🗂️', title: 'Todo el grupo fichado', desc: 'Conoce a todos los personajes.' },
  { id: 'alberto', icon: '🦄', title: 'Avistamiento confirmado', desc: 'Encuentra a Alberto.', secret: true },
  { id: 'alberto_culprit', icon: '🌈', title: 'Lo nunca visto', desc: 'Pilla a Alberto in fraganti.', secret: true },
];

export interface WinContext {
  puzzle: Puzzle;
  theme: Theme;
  ms: number;
  hints: number;
  wrong: number;
  isCustom: boolean;
}

/** Achievements earned by a win (call after the win has been recorded). */
export function achievementsForWin(w: WinContext): string[] {
  const out = ['first'];
  const progress = loadProgress();
  const clean = w.hints === 0 && w.wrong === 0;
  if (clean) out.push('clean');
  if (w.ms < 120_000) out.push('fast');
  if (w.puzzle.companions.some((c) => c.id === 'tokyo')) out.push('tokyo');
  if (w.theme.isLegendary(w.puzzle.culprit)) out.push('alberto_culprit');
  if (!w.isCustom) {
    if (clean && (w.puzzle.difficulty === 'hard' || w.puzzle.difficulty === 'expert')) out.push('hardclean');
    if (w.puzzle.difficulty === 'expert') out.push('expert');
  }
  const solvedIds = Object.keys(progress.completed);
  const entries = puzzleIndex.puzzles.filter((e) => solvedIds.includes(e.id));
  if (entries.filter((e) => e.timeOfDay === 'noche').length >= 5) out.push('night5');
  if (entries.filter((e) => e.timeOfDay === 'dia').length >= 5) out.push('day5');
  if (entries.length >= 10) out.push('wins10');
  if (entries.length >= 25) out.push('wins25');
  if (puzzleIndex.puzzles.length && entries.length === puzzleIndex.puzzles.length) out.push('all');
  return out;
}

export function fichasAchievement(theme: Theme): string[] {
  const seen = new Set(loadSeenFichas());
  return theme.castIds.every((id) => seen.has(id)) ? ['fichas'] : [];
}
