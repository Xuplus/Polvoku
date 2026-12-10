/// <reference lib="webworker" />
import { greedyClues } from '../engine/author';
import { clueKey } from '../engine/clues';
import { defaultTheme } from '../engine/defaultTheme';
import { buildModel, cellAt } from '../engine/model';
import type { Puzzle } from '../engine/types';
import { mulberry32 } from '../engine/random';
import { analyzeDraft, emptyAnalysis } from './analysis';

export type WorkerRequest =
  | { kind: 'analyze'; id: number; puzzle: Puzzle }
  | { kind: 'autoclues'; id: number; puzzle: Puzzle; seed: number };

export type WorkerResponse =
  | { kind: 'analyze'; id: number; analysis: ReturnType<typeof analyzeDraft> }
  | { kind: 'autoclues'; id: number; clues: Puzzle['clues'] | null; error?: string };

const theme = defaultTheme();
const post = (msg: WorkerResponse) => (self as unknown as Worker).postMessage(msg);

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const req = e.data;
  try {
    if (req.kind === 'analyze') {
      const analysis = analyzeDraft(req.puzzle, theme);
      post({ kind: 'analyze', id: req.id, analysis });
    } else {
      const m = buildModel(req.puzzle, theme);
      const pos = m.people.map((id) => {
        const cell = req.puzzle.solution[id];
        return cell ? cellAt(m.N, cell[0], cell[1]) : -1;
      });
      if (pos.includes(-1)) throw new Error('incomplete');
      const mine = new Set(req.puzzle.clues.map(clueKey));
      const clues = greedyClues(m, pos, { rng: mulberry32(req.seed), initial: req.puzzle.clues, keep: (c) => mine.has(clueKey(c)) });
      post({ kind: 'autoclues', id: req.id, clues });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (req.kind === 'analyze')
      post({ kind: 'analyze', id: req.id, analysis: emptyAnalysis([{ level: 'error', code: 'crash', message: msg }]) });
    else post({ kind: 'autoclues', id: req.id, clues: null, error: msg });
  }
};
