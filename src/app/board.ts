import type { Model } from '../engine/model';
import type { BoardState } from '../storage/progress';

/** Pure board operations. Every function returns a new BoardState. */

export function personAt(board: BoardState, cell: number): string | null {
  for (const [id, c] of Object.entries(board.placements)) if (c === cell) return id;
  return null;
}

export interface PlaceOptions {
  /**
   * Board size. When given, pencil notes that no longer make sense are tidied up too:
   * everything in the placed person's row and column, and that person's notes anywhere else.
   */
  tidyN?: number;
}

export function place(board: BoardState, person: string, cell: number, opts: PlaceOptions = {}): BoardState {
  const placements = { ...board.placements };
  for (const [id, c] of Object.entries(placements)) if (c === cell) delete placements[id];
  placements[person] = cell;
  const marks = { ...board.marks };
  delete marks[cell];
  const N = opts.tidyN;
  const notes: BoardState['notes'] = {};
  for (const [k, ids] of Object.entries(board.notes)) {
    const c = Number(k);
    if (c === cell) continue;
    if (N && (Math.floor(c / N) === Math.floor(cell / N) || c % N === cell % N)) continue;
    const keep = N ? ids.filter((id) => id !== person) : ids;
    if (keep.length) notes[c] = keep;
  }
  return { ...board, placements, marks, notes };
}

export function unplace(board: BoardState, person: string): BoardState {
  const placements = { ...board.placements };
  delete placements[person];
  return { ...board, placements };
}

export function clearCell(board: BoardState, cell: number): BoardState {
  const placements = { ...board.placements };
  for (const [id, c] of Object.entries(placements)) if (c === cell) delete placements[id];
  const marks = { ...board.marks };
  delete marks[cell];
  const notes = { ...board.notes };
  delete notes[cell];
  return { ...board, placements, marks, notes };
}

/** Notes without the given cells (a crossed-out cell keeps no notes). */
function dropNotes(notes: BoardState['notes'], cells: number[]): BoardState['notes'] {
  if (!cells.some((c) => notes[c])) return notes;
  const out = { ...notes };
  for (const c of cells) delete out[c];
  return out;
}

export function toggleMark(board: BoardState, cell: number): BoardState {
  if (personAt(board, cell)) return board;
  return setMark(board, cell, !board.marks[cell]);
}

/** Sets or clears ✕ on one empty cell (used while dragging across cells). Crossing a cell wipes its notes. */
export function setMark(board: BoardState, cell: number, on: boolean): BoardState {
  if (personAt(board, cell) || !!board.marks[cell] === on) return board;
  const marks = { ...board.marks };
  if (on) marks[cell] = true;
  else delete marks[cell];
  return { ...board, marks, notes: on ? dropNotes(board.notes, [cell]) : board.notes };
}

export function setMarks(board: BoardState, cells: number[]): BoardState {
  const marks = { ...board.marks };
  const crossed = cells.filter((c) => !personAt(board, c));
  for (const c of crossed) marks[c] = true;
  return { ...board, marks, notes: dropNotes(board.notes, crossed) };
}

/** Removes every ✕ (one undo step). */
export function clearMarks(board: BoardState): BoardState {
  return Object.keys(board.marks).length ? { ...board, marks: {} } : board;
}

/** Removes every pencil note (one undo step). */
export function clearNotes(board: BoardState): BoardState {
  return Object.keys(board.notes).length ? { ...board, notes: {} } : board;
}

/**
 * Cells crossed out automatically: every open, empty cell in the row or column of someone
 * on the board. Derived from the placements, so it follows people around and is never saved.
 * `except` leaves one person out (the one being dragged).
 */
export function autoCrossed(model: Model, board: BoardState, except?: string | null): Set<number> {
  const N = model.N;
  const rows = new Set<number>(),
    cols = new Set<number>(),
    taken = new Set<number>();
  for (const [id, c] of Object.entries(board.placements)) {
    taken.add(c);
    if (id === except) continue;
    rows.add(Math.floor(c / N));
    cols.add(c % N);
  }
  const out = new Set<number>();
  for (let c = 0; c < model.C; c++)
    if (!model.blocked[c] && !taken.has(c) && (rows.has(Math.floor(c / N)) || cols.has(c % N))) out.add(c);
  return out;
}

/** Who closes this cell's row or column (row first), for explaining an automatic ✕. */
export function crossedBy(model: Model, board: BoardState, cell: number): { person: string; line: 'row' | 'col' } | null {
  const N = model.N;
  let col: string | null = null;
  for (const [id, c] of Object.entries(board.placements)) {
    if (c === cell) continue;
    if (Math.floor(c / N) === Math.floor(cell / N)) return { person: id, line: 'row' };
    if (c % N === cell % N) col ??= id;
  }
  return col ? { person: col, line: 'col' } : null;
}

/** Pencils a person in or out of a cell. Pencilling someone into a crossed cell lifts the ✕. */
export function toggleNote(board: BoardState, cell: number, person: string): BoardState {
  const notes = { ...board.notes };
  const cur = new Set(notes[cell] ?? []);
  const adding = !cur.has(person);
  if (adding) cur.add(person);
  else cur.delete(person);
  if (cur.size) notes[cell] = [...cur];
  else delete notes[cell];
  let marks = board.marks;
  if (adding && marks[cell]) {
    marks = { ...marks };
    delete marks[cell];
  }
  return { ...board, notes, marks };
}

export function toggleStruck(board: BoardState, clue: number): BoardState {
  const struck = board.struck.includes(clue) ? board.struck.filter((c) => c !== clue) : [...board.struck, clue];
  return { ...board, struck };
}

export function isFull(model: Model, board: BoardState): boolean {
  return model.people.every((p) => board.placements[p] !== undefined);
}

/** Placement as positions indexed like model.people (-1 = missing). */
export function boardPositions(model: Model, board: BoardState): Int16Array {
  const pos = new Int16Array(model.people.length).fill(-1);
  model.people.forEach((id, i) => {
    const c = board.placements[id];
    if (c !== undefined) pos[i] = c;
  });
  return pos;
}

export function boardMatches(model: Model, board: BoardState, solution: ArrayLike<number>): boolean {
  return model.people.every((id, i) => board.placements[id] === solution[i]);
}

/** Cells whose current occupant is wrong (for "check mistakes"). */
export function wrongCells(model: Model, board: BoardState, solution: ArrayLike<number>): Set<number> {
  const out = new Set<number>();
  model.people.forEach((id, i) => {
    const c = board.placements[id];
    if (c !== undefined && c !== solution[i]) out.add(c);
  });
  return out;
}

/** Cells whose occupants break "one person per row and column". */
export function conflictCells(model: Model, board: BoardState): Set<number> {
  const out = new Set<number>();
  const cells = Object.values(board.placements);
  for (const a of cells)
    for (const b of cells)
      if (a !== b && (Math.floor(a / model.N) === Math.floor(b / model.N) || a % model.N === b % model.N)) out.add(a);
  return out;
}
