import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  autoCrossed,
  boardPositions,
  clearMarks,
  clearNotes,
  crossedBy,
  place,
  setMark,
  setMarks,
  toggleMark,
  toggleNote,
} from '../src/app/board';
import { computeHint } from '../src/app/hint';
import { brokenConstraints, sourceKey } from '../src/engine/check';
import { compile } from '../src/engine/constraints';
import { defaultTheme } from '../src/engine/defaultTheme';
import { buildModel } from '../src/engine/model';
import { recordToPlacement } from '../src/engine/solver';
import type { Puzzle } from '../src/engine/types';
import { emptyBoard, loadSettings, DEFAULT_SETTINGS } from '../src/storage/progress';
import { MemoryKV, setBackend, write } from '../src/storage/storage';
import { basePuzzle } from './helpers';

const theme = defaultTheme();
const m4 = buildModel(basePuzzle(), theme); // 4×4, nothing blocked
const loadCase = (id: string) => {
  const puzzle = JSON.parse(readFileSync(join(__dirname, '..', 'puzzles', `${id}.json`), 'utf8')) as Puzzle;
  return { puzzle, m: buildModel(puzzle, theme) };
};

describe('board: crossing out and notes', () => {
  it('crossing a cell wipes its notes', () => {
    let b = toggleNote(emptyBoard(), 5, 'morci');
    b = toggleNote(b, 5, 'frank');
    expect(b.notes[5]).toEqual(['morci', 'frank']);
    expect(toggleMark(b, 5).notes[5]).toBeUndefined();
    expect(setMark(b, 5, true).notes[5]).toBeUndefined();
    expect(setMarks(b, [5, 6]).notes[5]).toBeUndefined();
    // clearing a ✕ doesn't touch other cells' notes
    const other = toggleNote(b, 9, 'xoxe');
    expect(setMark(other, 5, true).notes[9]).toEqual(['xoxe']);
  });

  it('pencilling someone into a crossed cell lifts the ✕', () => {
    const b = toggleNote(toggleMark(emptyBoard(), 3), 3, 'wifi');
    expect(b.marks[3]).toBeUndefined();
    expect(b.notes[3]).toEqual(['wifi']);
  });

  it('placing tidies the row, the column and the person’s other notes', () => {
    let b = emptyBoard();
    b = toggleNote(b, 1, 'frank'); // row 0
    b = toggleNote(b, 4, 'frank'); // column 0
    b = toggleNote(b, 10, 'morci'); // elsewhere, morci
    b = toggleNote(b, 10, 'frank'); // elsewhere, frank
    b = toggleNote(b, 15, 'frank'); // elsewhere, frank only
    b = toggleNote(b, 0, 'xoxe'); // the target cell
    const tidy = place(b, 'morci', 0, { tidyN: 4 });
    expect(tidy.placements.morci).toBe(0);
    expect(tidy.notes).toEqual({ 10: ['frank'], 15: ['frank'] });
    // without tidying only the target cell's notes go
    const plain = place(b, 'morci', 0);
    expect(Object.keys(plain.notes).map(Number).sort((a, z) => a - z)).toEqual([1, 4, 10, 15]);
  });

  it('clears all marks or all notes in one go', () => {
    let b = setMarks(emptyBoard(), [1, 2, 3]);
    b = toggleNote(b, 9, 'wifi');
    expect(clearMarks(b).marks).toEqual({});
    expect(clearMarks(b).notes).toEqual(b.notes);
    expect(clearNotes(b).notes).toEqual({});
    const noNotes = clearNotes(b);
    expect(clearNotes(noNotes)).toBe(noNotes); // nothing to clear: same board, no undo step
    const empty = emptyBoard();
    expect(clearMarks(empty)).toBe(empty);
  });

  it('automatic ✕ cover the row and column of everyone placed', () => {
    let b = place(emptyBoard(), 'wifi', 5); // row 1, col 1
    expect([...autoCrossed(m4, b)].sort((a, z) => a - z)).toEqual([1, 4, 6, 7, 9, 13]);
    b = place(b, 'morci', 15); // row 3, col 3
    const crossed = autoCrossed(m4, b);
    expect(crossed.has(5) || crossed.has(15)).toBe(false); // occupied cells aren't crossed
    expect(crossed.has(12)).toBe(true);
    expect(crossed.has(0)).toBe(false);
    // leaving someone out (while dragging them) opens their lines again
    expect([...autoCrossed(m4, b, 'morci')].sort((a, z) => a - z)).toEqual([1, 4, 6, 7, 9, 13]);
    expect(crossedBy(m4, b, 7)).toEqual({ person: 'wifi', line: 'row' });
    expect(crossedBy(m4, b, 3)).toEqual({ person: 'morci', line: 'col' });
    expect(crossedBy(m4, b, 0)).toBeNull();
  });

  it('automatic ✕ skip blocked cells', () => {
    const { m, puzzle } = loadCase('p12');
    const sol = recordToPlacement(m, puzzle.solution);
    const b = place(emptyBoard(), puzzle.victim, sol[0]);
    for (const c of autoCrossed(m, b)) expect(m.blocked[c]).toBe(0);
  });

  it('hints never suggest crossing a cell already crossed automatically', () => {
    const { m, puzzle } = loadCase('p05');
    const sol = recordToPlacement(m, puzzle.solution);
    let b = place(emptyBoard(), m.people[0], sol[0], { tidyN: m.N });
    for (let i = 0; i < 60; i++) {
      const h = computeHint(m, b, sol);
      if (h.kind !== 'step') break;
      const auto = autoCrossed(m, b);
      for (const c of h.emptyCells) expect(auto.has(c)).toBe(false);
      if (h.place) b = place(b, h.place.person, h.place.cell, { tidyN: m.N });
      if (h.emptyCells.length) b = setMarks(b, h.emptyCells);
    }
  });
});

describe('clue check on a partial board', () => {
  it('the solution breaks nothing, and nor does any part of it', () => {
    for (const id of ['p01', 'p10', 'p20', 'p33', 'p40']) {
      const { m, puzzle } = loadCase(id);
      const cs = compile(m);
      const sol = recordToPlacement(m, puzzle.solution);
      expect(brokenConstraints(m, cs, sol)).toEqual([]);
      for (let k = 0; k < m.people.length; k++) {
        const partial = Array.from(sol, (c, p) => (p <= k ? c : -1));
        expect(brokenConstraints(m, cs, partial)).toEqual([]);
      }
      expect(brokenConstraints(m, cs, boardPositions(m, emptyBoard()))).toEqual([]);
    }
  });

  it('flags a clue the moment the placements contradict it', () => {
    const m = buildModel(basePuzzle({ clues: [{ type: 'inRegion', person: 'morci', region: 'A' }] }), theme);
    const cs = compile(m, { culpritRule: false, rules: false });
    const pos = boardPositions(m, place(emptyBoard(), 'morci', 15)); // region D
    const broken = brokenConstraints(m, cs, pos);
    expect(broken.map((b) => sourceKey(m, b.source))).toEqual(['c0']);
    expect(broken[0].people).toEqual([m.personIndex.get('morci')]);
    expect(brokenConstraints(m, cs, boardPositions(m, place(emptyBoard(), 'morci', 0)))).toEqual([]);
  });

  it('two-person clues wait until both are placed', () => {
    const m = buildModel(basePuzzle({ clues: [{ type: 'sameRegion', a: 'morci', b: 'frank' }] }), theme);
    const cs = compile(m, { culpritRule: false, rules: false });
    let b = place(emptyBoard(), 'morci', 0);
    expect(brokenConstraints(m, cs, boardPositions(m, b))).toEqual([]);
    b = place(b, 'frank', 15);
    expect(brokenConstraints(m, cs, boardPositions(m, b)).map((x) => sourceKey(m, x.source))).toEqual(['c0']);
  });

  it('counts: too many is broken at once, too few only when nobody is left', () => {
    const m = buildModel(basePuzzle({ clues: [{ type: 'regionCount', region: 'A', count: 1 }] }), theme);
    const cs = compile(m, { culpritRule: false, rules: false });
    const key = (b: ReturnType<typeof emptyBoard>) => brokenConstraints(m, cs, boardPositions(m, b)).map((x) => sourceKey(m, x.source));
    let b = place(emptyBoard(), 'morci', 0);
    expect(key(b)).toEqual([]);
    expect(key(place(b, 'frank', 5))).toEqual(['c0']); // two in A
    b = place(place(place(emptyBoard(), 'wifi', 2), 'morci', 7), 'frank', 8);
    expect(key(b)).toEqual([]); // xoxe could still go to A
    expect(key(place(b, 'xoxe', 13))).toEqual(['c0']);
  });

  it('the culprit rule: two friends with the victim is broken', () => {
    const m = buildModel(basePuzzle(), theme);
    const cs = compile(m, { rules: false });
    const b = place(place(place(emptyBoard(), 'wifi', 0), 'morci', 5), 'frank', 15);
    expect(brokenConstraints(m, cs, boardPositions(m, b))).toEqual([]);
    const two = place(place(place(emptyBoard(), 'wifi', 0), 'morci', 5), 'frank', 1);
    expect(brokenConstraints(m, cs, boardPositions(m, two)).map((x) => sourceKey(m, x.source))).toEqual(['culprit']);
  });
});

describe('settings migration', () => {
  it('the old "shade rows" switch carries over to automatic ✕', () => {
    setBackend(new MemoryKV());
    write('settings', { autoShade: false });
    const s = loadSettings();
    expect(s.autoCross).toBe(false);
    expect('autoShade' in s).toBe(false);
    expect(s.checkClues).toBe(DEFAULT_SETTINGS.checkClues);
    write('settings', { autoShade: false, autoCross: true });
    expect(loadSettings().autoCross).toBe(true);
  });
});
