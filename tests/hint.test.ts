import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultTheme } from '../src/engine/defaultTheme';
import { buildModel } from '../src/engine/model';
import { recordToPlacement } from '../src/engine/solver';
import type { Puzzle } from '../src/engine/types';
import { boardMatches, place, setMarks } from '../src/app/board';
import { computeHint } from '../src/app/hint';
import { emptyBoard } from '../src/storage/progress';

const dir = join(__dirname, '..', 'puzzles');
const files = readdirSync(dir).filter((f) => /^p\d+\.json$/.test(f)).slice(0, 12);

describe('El Chivato', () => {
  for (const f of files) {
    it(`solves ${f} just by following hints`, () => {
      const puzzle = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Puzzle;
      const m = buildModel(puzzle, defaultTheme());
      const sol = recordToPlacement(m, puzzle.solution);
      let board = emptyBoard();
      for (let i = 0; i < 400; i++) {
        const h = computeHint(m, board, sol);
        if (h.kind === 'done') break;
        expect(h.kind).toBe('step');
        expect(h.text).not.toMatch(/\{[a-zA-Z]+\}/);
        if (h.place) board = place(board, h.place.person, h.place.cell);
        if (h.emptyCells.length) board = setMarks(board, h.emptyCells);
      }
      expect(boardMatches(m, board, sol)).toBe(true);
    });
  }

  it('flags a misplaced person first', () => {
    const puzzle = JSON.parse(readFileSync(join(dir, files[0]), 'utf8')) as Puzzle;
    const m = buildModel(puzzle, defaultTheme());
    const sol = recordToPlacement(m, puzzle.solution);
    const wrongCell = [...Array(m.C).keys()].find((c) => !m.blocked[c] && c !== sol[0])!;
    const h = computeHint(m, place(emptyBoard(), puzzle.victim, wrongCell), sol);
    expect(h.kind).toBe('mistake');
    expect(h.mistakeCells).toEqual([wrongCell]);
  });
});
