import { useEffect, useRef, useState } from 'preact/hooks';
import type { Clue, Puzzle } from '../engine/types';
import type { Analysis } from './analysis';
import type { WorkerRequest, WorkerResponse } from './analysis.worker';
import { normalize } from './draft';

function spawn(): Worker {
  return new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
}

/**
 * Runs the analysis in a worker, debounced. A request that is still running when the
 * draft changes again is abandoned by restarting the worker, so the UI never waits on stale work.
 */
export function useAnalysis(draft: Puzzle) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(false);
  const worker = useRef<Worker | null>(null);
  const seq = useRef(0);
  const pending = useRef<number | null>(null);

  const ensure = () => {
    if (!worker.current) {
      const w = spawn();
      w.onmessage = (e: MessageEvent<WorkerResponse>) => {
        const msg = e.data;
        if (msg.kind !== 'analyze' || msg.id !== seq.current) return;
        pending.current = null;
        setAnalysis(msg.analysis);
        setBusy(false);
      };
      worker.current = w;
    }
    return worker.current;
  };

  const restart = () => {
    worker.current?.terminate();
    worker.current = null;
  };

  useEffect(() => {
    const id = ++seq.current;
    setBusy(true);
    const timer = window.setTimeout(() => {
      if (pending.current !== null) restart();
      pending.current = id;
      const req: WorkerRequest = { kind: 'analyze', id, puzzle: normalize(draft) };
      ensure().postMessage(req);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draft]);

  useEffect(() => () => worker.current?.terminate(), []);

  /** Greedy clue completion for the intended placement (runs in its own worker). */
  const autoClues = (seed: number): Promise<Clue[] | null> =>
    new Promise((resolve) => {
      const w = spawn();
      w.onmessage = (e: MessageEvent<WorkerResponse>) => {
        if (e.data.kind === 'autoclues') resolve(e.data.clues);
        w.terminate();
      };
      w.onerror = () => {
        resolve(null);
        w.terminate();
      };
      const req: WorkerRequest = { kind: 'autoclues', id: 0, puzzle: normalize(draft), seed };
      w.postMessage(req);
    });

  return { analysis, busy, autoClues };
}
