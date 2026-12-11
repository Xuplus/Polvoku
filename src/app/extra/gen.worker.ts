/// <reference lib="webworker" />
/** Builds generated cases off the main thread (a 9×9 can take a few seconds on a phone). */
import { defaultTheme } from '../../engine/defaultTheme';
import { buildExtra, type ExtraKind } from '../../engine/extra';
import type { Difficulty } from '../../engine/types';

export interface GenRequest {
  kind: ExtraKind;
  id: string;
  difficulty: Difficulty;
  seed: number;
}

self.onmessage = (e: MessageEvent<GenRequest>) => {
  const { kind, id, difficulty, seed } = e.data;
  try {
    const res = buildExtra(defaultTheme(), kind, id, difficulty, seed);
    self.postMessage(res ? { ok: true, puzzle: res.puzzle } : { ok: false });
  } catch (err) {
    self.postMessage({ ok: false, error: String(err) });
  }
};
