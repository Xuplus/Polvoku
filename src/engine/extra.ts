/**
 * Cases made on the device, after the 40 of the story: the case of the day (same seed,
 * so the same case, for everyone on the same day) and endless cases per difficulty.
 * Pure and seeded: the app runs it in a worker (src/app/extra/gen.worker.ts).
 */
import { hash, tv } from '../i18n';
import { castFits, generateCase, type CaseSpec, type GenContext } from './genlib';
import { mulberry32, pick } from './random';
import { shuffle } from './solver';
import type { Theme } from './theme';
import { CLUE_TYPES, type ClueType, type Difficulty, type Puzzle, type TimeOfDay } from './types';
export { DIFFICULTIES } from './types';
export { dailyDifficulty, dailyId, localDate, randomId } from './daily';
import { verifyPuzzle } from './validate';

export type ExtraKind = 'daily' | 'random';

const SIZES: Record<Difficulty, number[]> = {
  easy: [5, 5, 6],
  medium: [6, 6, 7],
  hard: [7, 7, 8],
  expert: [8, 9, 9],
};

/** Easy cases keep to the clue types the first story cases teach. */
const EASY_TYPES: ClueType[] = ['inRegion', 'notInRegion', 'on', 'notOn', 'beside', 'row', 'col', 'sameRegion'];

function listOf(ids: string[]): string {
  const parts = ids.map((id) => `{loc:${id}}`);
  return parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
}

/** One concrete case plan from a seed: when, where, who, and the morning-after message. */
export function extraSpec(theme: Theme, id: string, difficulty: Difficulty, seed: number): CaseSpec | null {
  const rng = mulberry32(seed);
  const size = pick(rng, SIZES[difficulty]);
  const time: TimeOfDay = rng() < 0.55 ? 'noche' : 'dia';
  const open = [...theme.locations.values()].filter((l) => l.times.includes(time));
  const minZones = Math.max(2, Math.ceil(size / 2) - 1);
  const venues = open.filter((l) => (l.zones?.length ?? 0) >= minZones && (l.zones?.length ?? 0) <= size);
  const scale = venues.length && rng() < 0.5 ? 'venue' : 'town';

  let locations: string[];
  if (scale === 'venue') locations = [pick(rng, venues).id];
  else {
    const k = size <= 6 ? 4 : size === 7 ? pick(rng, [4, 5]) : size === 8 ? 5 : 6;
    const clubs = shuffle(open.filter((l) => l.type === 'nightclub'), rng);
    const rest = shuffle(open.filter((l) => l.type !== 'nightclub'), rng);
    // at most one nightclub, and only at night (open[] already has only what's open now)
    const withClub = clubs.length && rng() < 0.4 ? [clubs[0], ...rest] : rest;
    if (withClub.length < k) return null;
    locations = withClub.slice(0, k).map((l) => l.id);
  }

  const victim = pick(rng, theme.victimIds);
  const draft: CaseSpec = { id, difficulty, size, time, scale, locations, victim, culprit: '', title: '', intro: '' };
  const culprits = theme.castIds.filter((c) => !theme.isLegendary(c) && castFits(theme, c, draft));
  if (!culprits.length) return null;
  const culprit = pick(rng, culprits);

  const textSeed = Math.floor(rng() * 1e9);
  const where = scale === 'venue' ? locations : shuffle([...locations], rng).slice(0, 3);
  const title = tv(`extra.title.${scale}.${time}`, textSeed, { loc: theme.location(locations[0]).name }, 'es');
  const intro = tv(`extra.intro.${time}`, textSeed >> 3, { where: listOf(where) }, 'es');
  return { ...draft, culprit, title, intro };
}

export interface ExtraResult {
  puzzle: Puzzle;
  tries: number;
}

/**
 * Builds a full, verified case from a seed. Plans that don't work out (a layout with no room,
 * a rule that can't hold) move to the next sub-seed, so the result is still reproducible.
 */
export function buildExtra(theme: Theme, kind: ExtraKind, id: string, difficulty: Difficulty, seed: number, attempts = 160): ExtraResult | null {
  const types = difficulty === 'easy' ? EASY_TYPES : CLUE_TYPES;
  const pool = theme.castIds.filter((c) => !theme.isLegendary(c));
  for (let k = 0; k < 12; k++) {
    const sub = hash(`${kind}:${difficulty}:${seed}:${k}`);
    const spec = extraSpec(theme, id, difficulty, sub);
    if (!spec) continue;
    const ctx: GenContext = { theme, types, pool, appearances: new Map() };
    const res = generateCase(ctx, spec, (n) => mulberry32(hash(`${sub}:${n}`)), attempts);
    if (!res) continue;
    if (verifyPuzzle(res.puzzle, theme).issues.some((i) => i.level === 'error')) continue;
    return { puzzle: res.puzzle, tries: k + 1 };
  }
  return null;
}
