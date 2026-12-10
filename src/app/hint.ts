import { t } from '../i18n';
import { solveLogically, type LogicStep } from '../engine/logic';
import { cellLabel, type Model } from '../engine/model';
import { cellsText, personName, stepText } from '../engine/text';
import type { BoardState } from '../storage/progress';
import { personAt } from './board';

export interface Hint {
  kind: 'mistake' | 'step' | 'done' | 'none';
  text: string;
  /** Extra line describing the visible consequence. */
  consequence?: string;
  /** Earlier (invisible) steps that led here, oldest first. */
  context: string[];
  step?: LogicStep;
  /** Cells to highlight as "nobody here". */
  emptyCells: number[];
  /** Placement suggested by the hint. */
  place?: { person: string; cell: number };
  /** Cells involved in a mistake. */
  mistakeCells: number[];
}

/**
 * El Chivato: finds the next step that reveals something not yet on the board.
 * 1. Flags wrong placements and wrong ✕ marks first.
 * 2. Otherwise replays the logical solver (with the player's correct placements as
 *    givens) and returns the first step that yields a new placement or a newly
 *    empty cell the player hasn't crossed out.
 */
export function computeHint(m: Model, board: BoardState, solution: ArrayLike<number>): Hint {
  const base: Hint = { kind: 'none', text: t('hint.nothing'), emptyCells: [], mistakeCells: [], context: [] };
  const name = (p: number) => personName(m.theme, m.people[p]);
  // 1. mistakes
  for (let p = 0; p < m.people.length; p++) {
    const c = board.placements[m.people[p]];
    if (c !== undefined && c !== solution[p])
      return { ...base, kind: 'mistake', text: t('hint.mistake', { p: name(p) }), mistakeCells: [c] };
  }
  const occupied = new Set(Array.from(solution));
  for (const k of Object.keys(board.marks)) {
    const c = Number(k);
    if (occupied.has(c)) return { ...base, kind: 'mistake', text: t('hint.wrongMark', { cell: cellLabel(m.N, c) }), mistakeCells: [c] };
  }
  if (m.people.every((id) => board.placements[id] !== undefined)) return { ...base, kind: 'done', text: t('hint.allDone') };

  // 2. replay the logical solver
  const givens = new Map<number, number>();
  m.people.forEach((id, p) => {
    const c = board.placements[id];
    if (c !== undefined) givens.set(p, c);
  });
  const res = solveLogically(m, { givens });
  const P = m.people.length, C = m.C;
  const cand = new Uint8Array(P * C);
  for (let p = 0; p < P; p++)
    for (let c = 0; c < C; c++) cand[p * C + c] = m.blocked[c] ? 0 : givens.has(p) ? (givens.get(p) === c ? 1 : 0) : 1;
  const placed = new Int16Array(P).fill(-1);
  // Rows/columns of people already on the board are obviously closed: not news.
  const closedRows = new Set<number>(), closedCols = new Set<number>();
  for (const c of Object.values(board.placements)) {
    closedRows.add(Math.floor(c / m.N));
    closedCols.add(c % m.N);
  }
  const deadVisible = (c: number) => {
    if (m.blocked[c] || board.marks[c] || personAt(board, c)) return false;
    if (closedRows.has(Math.floor(c / m.N)) || closedCols.has(c % m.N)) return false;
    for (let p = 0; p < P; p++) if (cand[p * C + c]) return false;
    return true;
  };
  const pending: LogicStep[] = [];
  for (const step of res.steps) {
    const before = new Set<number>();
    for (let c = 0; c < C; c++) if (deadVisible(c)) before.add(c);
    for (const [p, c] of step.elim) cand[p * C + c] = 0;
    if (step.place) placed[step.place[0]] = step.place[1];
    const newlyEmpty: number[] = [];
    for (let c = 0; c < C; c++) if (!before.has(c) && deadVisible(c)) newlyEmpty.push(c);
    const placeNew = step.place && board.placements[m.people[step.place[0]]] !== step.place[1] ? step.place : null;
    if (!placeNew && !newlyEmpty.length) {
      pending.push(step);
      continue;
    }
    // earlier steps about the same people explain why this one works
    const focus = new Set<number>([...(step.persons ?? []), ...(step.person !== undefined ? [step.person] : [])]);
    if (!focus.size) step.elim.forEach(([p]) => focus.add(p));
    const context = pending
      .filter((st) => st.kind !== 'place' && st.elim.some(([p]) => focus.has(p)))
      .slice(-3)
      .map((st) => stepText(m, st));
    const consequence = placeNew
      ? t('hint.consequencePlace', { p: name(placeNew[0]), cell: cellLabel(m.N, placeNew[1]) })
      : t('hint.consequenceEmpty', { cells: cellsText(m, newlyEmpty) });
    return {
      kind: 'step',
      text: stepText(m, step),
      consequence,
      context,
      step,
      emptyCells: newlyEmpty,
      place: placeNew ? { person: m.people[placeNew[0]], cell: placeNew[1] } : undefined,
      mistakeCells: [],
    };
  }
  return base;
}
