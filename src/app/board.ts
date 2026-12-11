import type { Model } from '../engine/model';
import type { BoardState } from '../storage/progress';

/** Pure board operations. Every function returns a new BoardState. */

export function personAt(board: BoardState, cell: number): string | null {
  for (const [id, c] of Object.entries(board.placements)) if (c === cell) return id;
  return null;
}

export function place(board: BoardState, person: string, cell: number): BoardState {
  const placements = { ...board.placements };
  for (const [id, c] of Object.entries(placements)) if (c === cell) delete placements[id];
  placements[person] = cell;
  const marks = { ...board.marks };
  delete marks[cell];
  return { ...board, placements, marks };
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

export function toggleMark(board: BoardState, cell: number): BoardState {
  if (personAt(board, cell)) return board;
  const marks = { ...board.marks };
  if (marks[cell]) delete marks[cell];
  else marks[cell] = true;
  return { ...board, marks };
}

/** Sets or clears ✕ on one empty cell (used while dragging across cells). */
export function setMark(board: BoardState, cell: number, on: boolean): BoardState {
  if (personAt(board, cell) || !!board.marks[cell] === on) return board;
  const marks = { ...board.marks };
  if (on) marks[cell] = true;
  else delete marks[cell];
  return { ...board, marks };
}

export function setMarks(board: BoardState, cells: number[]): BoardState {
  const marks = { ...board.marks };
  for (const c of cells) if (!personAt(board, c)) marks[c] = true;
  return { ...board, marks };
}

export function toggleNote(board: BoardState, cell: number, person: string): BoardState {
  const notes = { ...board.notes };
  const cur = new Set(notes[cell] ?? []);
  if (cur.has(person)) cur.delete(person);
  else cur.add(person);
  if (cur.size) notes[cell] = [...cur];
  else delete notes[cell];
  return { ...board, notes };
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
