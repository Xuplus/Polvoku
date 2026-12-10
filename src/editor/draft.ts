/** Editor drafts: a Puzzle being built, plus helpers to reshape it safely. */
import type { Analysis } from './analysis';
import type { Theme } from '../engine/theme';
import type { Cell, Clue, Puzzle, PuzzleRegion, Scale, TimeOfDay } from '../engine/types';
import { lt, t } from '../i18n';
import { read, remove, write } from '../storage/storage';

const REGION_IDS = 'abcdefghijklmnopqrstuvwxyz';

export function newId(): string {
  return `custom-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

/** Regions for a venue (one per zone) or a town (one per location). */
export function regionsFor(theme: Theme, scale: Scale, locations: string[]): PuzzleRegion[] {
  if (scale === 'venue') {
    const loc = theme.locations.get(locations[0]);
    return (loc?.zones ?? []).map((z, i) => ({ id: REGION_IDS[i], location: loc!.id, zone: z.id }));
  }
  return locations.map((l, i) => ({ id: REGION_IDS[i], location: l }));
}

/** Column bands, so a fresh draft already has every region on the board. */
function bands(N: number, regions: PuzzleRegion[]): string[] {
  const k = Math.max(1, Math.min(regions.length, N));
  return Array.from({ length: N }, () =>
    Array.from({ length: N }, (_, c) => regions[Math.min(k - 1, Math.floor((c * k) / N))]?.id ?? 'a').join(''),
  );
}

export function newDraft(theme: Theme): Puzzle {
  const N = 5;
  const locations = ['elnuevos'];
  const regions = regionsFor(theme, 'venue', locations);
  const friends = theme.data.cast
    .filter((c) => c.rarity !== 'legendary' && !(c.rules ?? []).length)
    .slice(0, N - 1)
    .map((c) => c.id);
  return {
    id: newId(),
    schema: 1,
    title: { es: t('editor.newTitle') },
    intro: { es: t('intro.default') },
    difficulty: 'easy',
    timeOfDay: 'dia',
    scale: 'venue',
    locations,
    size: N,
    regions,
    regionGrid: bands(N, regions),
    objects: [],
    companions: [],
    victim: theme.data.victims[0].id,
    friends,
    clues: [],
    solution: {},
    culprit: '',
  };
}

const inside = (N: number, [r, c]: Cell) => r >= 0 && c >= 0 && r < N && c < N;

/** Changes the board size, keeping everything that still fits. */
export function resize(p: Puzzle, N: number): Puzzle {
  const old = p.size;
  const clamp = (x: number) => Math.min(old - 1, x);
  const regionGrid = Array.from({ length: N }, (_, r) =>
    Array.from({ length: N }, (_, c) => p.regionGrid[clamp(r)]?.[clamp(c)] ?? p.regions[0]?.id ?? 'a').join(''),
  );
  return {
    ...p,
    size: N,
    regionGrid,
    objects: p.objects.filter((o) => o.cells.every((cell) => inside(N, cell))),
    companions: p.companions.filter((k) => inside(N, k.cell)),
    solution: Object.fromEntries(Object.entries(p.solution).filter(([, cell]) => inside(N, cell))),
    clues: p.clues.filter((c) => !((c.type === 'row' || c.type === 'col') && c.index >= N)),
    friends: p.friends.slice(0, N - 1),
  };
}

/** Drops clues that mention people, regions or things no longer in the draft. */
function cleanClues(p: Puzzle): Clue[] {
  const people = new Set([p.victim, ...p.friends]);
  const regions = new Set(p.regions.map((r) => r.id));
  return p.clues.filter((c) => {
    const ids = 'person' in c ? [c.person] : 'a' in c ? [c.a, c.b] : [];
    if (ids.some((id) => !people.has(id))) return false;
    if ('region' in c && !regions.has(c.region)) return false;
    return true;
  });
}

/** Switches time, scale or locations; resets the regions when the set of places changes. */
export function setPlaces(theme: Theme, p: Puzzle, scale: Scale, locations: string[], time: TimeOfDay = p.timeOfDay): Puzzle {
  const same = scale === p.scale && locations.join() === p.locations.join();
  if (same) return { ...p, timeOfDay: time };
  let regions = regionsFor(theme, scale, locations);
  let regionGrid: string[];
  if (scale === 'town' && p.scale === 'town') {
    // keep painted cells of locations that stay; reuse their ids
    const keep = new Map(p.regions.map((r) => [r.location, r.id]));
    const free = [...REGION_IDS].filter((ch) => ![...keep.values()].includes(ch));
    regions = locations.map((l) => ({ id: keep.get(l) ?? free.shift()!, location: l }));
    const valid = new Set(regions.map((r) => r.id));
    const fallback = regions[0]?.id ?? 'a';
    regionGrid = p.regionGrid.map((row) => [...row].map((ch) => (valid.has(ch) ? ch : fallback)).join(''));
  } else {
    regionGrid = bands(p.size, regions);
  }
  const next: Puzzle = { ...p, timeOfDay: time, scale, locations, regions, regionGrid };
  return { ...next, clues: cleanClues(next) };
}

export function setPeople(p: Puzzle, victim: string, friends: string[]): Puzzle {
  const keep = new Set([victim, ...friends]);
  const next: Puzzle = {
    ...p,
    victim,
    friends,
    solution: Object.fromEntries(Object.entries(p.solution).filter(([id]) => keep.has(id))),
  };
  return { ...next, clues: cleanClues(next) };
}

export function paint(p: Puzzle, cell: Cell, region: string): Puzzle {
  const [r, c] = cell;
  if (p.regionGrid[r][c] === region) return p;
  const regionGrid = p.regionGrid.map((row, i) => (i === r ? row.slice(0, c) + region + row.slice(c + 1) : row));
  return { ...p, regionGrid };
}

/** Only the regions that have cells, and locations in region order: what gets analysed and exported. */
export function normalize(p: Puzzle): Puzzle {
  const used = new Set(p.regionGrid.join(''));
  const regions = p.regions.filter((r) => used.has(r.id));
  const locations = [...new Set(regions.map((r) => r.location))];
  return { ...p, regions, locations };
}

/** The publishable puzzle: normalized, with the unique solution, culprit and rating filled in. */
export function finalize(p: Puzzle, a: Analysis): Puzzle | null {
  if (!a.solution || !a.culprit || a.issues.some((i) => i.level === 'error')) return null;
  const n = normalize(p);
  const difficulty = a.difficulty && a.difficulty !== 'unsolvable' ? a.difficulty : 'expert';
  return {
    ...n,
    solution: a.solution,
    culprit: a.culprit,
    difficulty,
    rating: a.rating ? { tier: a.rating.tier, steps: a.rating.steps, score: a.rating.score } : undefined,
  };
}

/** Light shape check for imported JSON (deep checks come from validateStructure). */
export function parseDraft(json: unknown): Puzzle {
  const p = json as Puzzle;
  if (!p || typeof p !== 'object' || !Array.isArray(p.regionGrid) || !Array.isArray(p.regions) || typeof p.size !== 'number')
    throw new Error(t('editor.badJson'));
  return {
    ...p,
    schema: 1,
    title: p.title ?? { es: t('editor.newTitle') },
    intro: p.intro ?? { es: t('intro.default') },
    objects: p.objects ?? [],
    companions: p.companions ?? [],
    friends: p.friends ?? [],
    clues: p.clues ?? [],
    solution: p.solution ?? {},
    culprit: p.culprit ?? '',
    locations: p.locations ?? [...new Set(p.regions.map((r) => r.location))],
  };
}

// --- drafts in localStorage (polvoku:v1:editor:*) ---

export interface DraftMeta {
  id: string;
  title: string;
  updatedAt: number;
}

const DRAFTS = 'editor:drafts';
const CURRENT = 'editor:current';
const draftKey = (id: string) => `editor:draft:${id}`;

export function listDrafts(): DraftMeta[] {
  return read<DraftMeta[]>(DRAFTS, []).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveDraft(p: Puzzle) {
  write(draftKey(p.id), p);
  const metas = listDrafts().filter((d) => d.id !== p.id);
  metas.push({ id: p.id, title: lt(p.title) || p.id, updatedAt: Date.now() });
  write(DRAFTS, metas);
  write(CURRENT, p.id);
}

export function loadDraft(id: string): Puzzle | null {
  const p = read<Puzzle | null>(draftKey(id), null);
  return p ? parseDraft(p) : null;
}

export function deleteDraft(id: string) {
  remove(draftKey(id));
  write(DRAFTS, listDrafts().filter((d) => d.id !== id));
  if (read<string | null>(CURRENT, null) === id) remove(CURRENT);
}

export function currentDraft(): Puzzle | null {
  const id = read<string | null>(CURRENT, null);
  return id ? loadDraft(id) : null;
}
