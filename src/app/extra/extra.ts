/**
 * Generated cases for the app: the case of the day and endless cases. Each is generated
 * once in a worker and stored, so it resumes after a reload and plays offline.
 */
import { dailyDifficulty, dailyId, localDate, randomId } from '../../engine/daily';
import type { Difficulty, Puzzle } from '../../engine/types';
import { hash } from '../../i18n';
import { cachedDaily, currentRandom, nextRandom, storeDaily, storeNextRandom, storeRandom } from '../../storage/extra';
import type { GenRequest } from './gen.worker';

const inflight = new Map<string, Promise<Puzzle>>();

function generate(req: GenRequest): Promise<Puzzle> {
  const running = inflight.get(req.id);
  if (running) return running;
  const job = new Promise<Puzzle>((resolve, reject) => {
    const w = new Worker(new URL('./gen.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ ok: boolean; puzzle?: Puzzle; error?: string }>) => {
      w.terminate();
      e.data.ok && e.data.puzzle ? resolve(e.data.puzzle) : reject(new Error(e.data.error ?? 'generation failed'));
    };
    w.onerror = (e) => {
      w.terminate();
      reject(new Error(e.message));
    };
    w.postMessage(req);
  }).finally(() => inflight.delete(req.id));
  inflight.set(req.id, job);
  return job;
}

export { localDate, dailyDifficulty };

/** Today's case: the same one for everyone (seeded by the date), made once per device. */
export async function getDaily(date = localDate()): Promise<Puzzle> {
  const cached = cachedDaily(date);
  if (cached) return cached;
  const puzzle = await generate({ kind: 'daily', id: dailyId(date), difficulty: dailyDifficulty(date), seed: hash(`polvoku-daily:${date}`) });
  storeDaily(date, puzzle);
  return puzzle;
}

/** Starts making today's case in the background (Home calls it so the tap is instant). */
export function warmDaily() {
  if (!cachedDaily(localDate())) getDaily().catch(() => {});
}

export const hasDaily = (date = localDate()) => !!cachedDaily(date);

function randomSeed(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
}

const prefetching = new Map<Difficulty, Promise<void>>();

function makeRandom(difficulty: Difficulty): Promise<Puzzle> {
  const seed = randomSeed();
  return generate({ kind: 'random', id: randomId(difficulty, seed), difficulty, seed });
}

/** The endless case in progress for a difficulty, or a fresh one (the prefetched one if ready). */
export async function getRandom(difficulty: Difficulty, fresh = false): Promise<Puzzle> {
  const current = currentRandom(difficulty);
  if (current && !fresh) return current;
  let ahead = nextRandom(difficulty);
  if (!ahead && prefetching.has(difficulty)) {
    await prefetching.get(difficulty); // the next one is nearly done: wait for it instead of starting over
    ahead = nextRandom(difficulty);
  }
  const puzzle = ahead ?? (await makeRandom(difficulty));
  if (ahead) storeNextRandom(difficulty, null);
  storeRandom(difficulty, puzzle);
  return puzzle;
}

/** Makes the following endless case while this one is played. */
export function prefetchRandom(difficulty: Difficulty) {
  if (nextRandom(difficulty) || prefetching.has(difficulty)) return;
  const job = makeRandom(difficulty)
    .then((p) => storeNextRandom(difficulty, p))
    .catch(() => {})
    .finally(() => prefetching.delete(difficulty));
  prefetching.set(difficulty, job);
}

export const hasRandom = (difficulty: Difficulty) => !!currentRandom(difficulty);
