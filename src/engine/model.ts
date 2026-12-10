import type { Theme } from './theme';
import type { LocationDef, ObjectType, Puzzle, ThingRef, TimeOfDay, Zone } from './types';

export interface RegionInfo {
  index: number;
  id: string;
  location: LocationDef;
  zone?: Zone;
  cells: number[];
  objectTypes: Set<string>;
  categories: Set<string>;
  companions: Set<string>;
}

/** Puzzle compiled against a theme into flat, index-based structures. */
export interface Model {
  puzzle: Puzzle;
  theme: Theme;
  N: number;
  C: number;
  time: TimeOfDay;
  regionOf: Int16Array;
  regions: RegionInfo[];
  regionIndex: Map<string, number>;
  objectAt: (ObjectType | null)[];
  objectInstanceAt: Int16Array;
  companionAt: (string | null)[];
  companionCell: Map<string, number>;
  /** 1 if no person can stand on the cell (blocking object or companion). */
  blocked: Uint8Array;
  /** people[0] is always the victim. */
  people: string[];
  personIndex: Map<string, number>;
  /** Object types present anywhere in the puzzle. */
  objectTypes: Set<string>;
  categories: Set<string>;
}

export const rowOf = (N: number, cell: number) => Math.floor(cell / N);
export const colOf = (N: number, cell: number) => cell % N;
export const cellAt = (N: number, r: number, c: number) => r * N + c;

export function neighbors(N: number, cell: number): number[] {
  const r = rowOf(N, cell);
  const c = colOf(N, cell);
  const out: number[] = [];
  if (r > 0) out.push(cell - N);
  if (r < N - 1) out.push(cell + N);
  if (c > 0) out.push(cell - 1);
  if (c < N - 1) out.push(cell + 1);
  return out;
}

export function buildModel(puzzle: Puzzle, theme: Theme): Model {
  const N = puzzle.size;
  const C = N * N;
  const regionIndex = new Map<string, number>();
  const regions: RegionInfo[] = puzzle.regions.map((r, index) => {
    regionIndex.set(r.id, index);
    const location = theme.location(r.location);
    const zone = r.zone ? theme.zone(r.location, r.zone) : undefined;
    return {
      index,
      id: r.id,
      location,
      zone,
      cells: [],
      objectTypes: new Set(),
      categories: new Set(),
      companions: new Set(),
    };
  });
  const regionOf = new Int16Array(C).fill(-1);
  for (let r = 0; r < N; r++) {
    const row = puzzle.regionGrid[r] ?? '';
    for (let c = 0; c < N; c++) {
      const ch = row[c];
      const idx = ch !== undefined ? regionIndex.get(ch) : undefined;
      if (idx === undefined) throw new Error(`Celda ${r},${c} sin región válida`);
      regionOf[r * N + c] = idx;
      regions[idx].cells.push(r * N + c);
    }
  }

  const objectAt: (ObjectType | null)[] = new Array(C).fill(null);
  const objectInstanceAt = new Int16Array(C).fill(-1);
  const blocked = new Uint8Array(C);
  const objectTypes = new Set<string>();
  const categories = new Set<string>();
  puzzle.objects.forEach((o, i) => {
    const type = theme.object(o.type);
    objectTypes.add(type.id);
    for (const cat of type.categories ?? []) categories.add(cat);
    for (const [r, c] of o.cells) {
      const cell = r * N + c;
      objectAt[cell] = type;
      objectInstanceAt[cell] = i;
      if (!type.occupiable) blocked[cell] = 1;
      const reg = regions[regionOf[cell]];
      reg.objectTypes.add(type.id);
      for (const cat of type.categories ?? []) reg.categories.add(cat);
    }
  });

  const companionAt: (string | null)[] = new Array(C).fill(null);
  const companionCell = new Map<string, number>();
  for (const comp of puzzle.companions) {
    const cell = comp.cell[0] * N + comp.cell[1];
    companionAt[cell] = comp.id;
    companionCell.set(comp.id, cell);
    blocked[cell] = 1;
    regions[regionOf[cell]].companions.add(comp.id);
  }

  const people = [puzzle.victim, ...puzzle.friends];
  const personIndex = new Map<string, number>();
  people.forEach((p, i) => personIndex.set(p, i));

  return {
    puzzle,
    theme,
    N,
    C,
    time: puzzle.timeOfDay,
    regionOf,
    regions,
    regionIndex,
    objectAt,
    objectInstanceAt,
    companionAt,
    companionCell,
    blocked,
    people,
    personIndex,
    objectTypes,
    categories,
  };
}

/** Does the cell itself contain the thing ("on X")? */
export function cellHas(m: Model, cell: number, ref: ThingRef): boolean {
  if (ref.companion) return m.companionAt[cell] === ref.companion;
  const o = m.objectAt[cell];
  if (!o) return false;
  if (ref.object) return o.id === ref.object;
  if (ref.category) return (o.categories ?? []).includes(ref.category);
  return false;
}

/** "Beside X": an orthogonal neighbour in the same region contains X. */
export function besideThing(m: Model, cell: number, ref: ThingRef): boolean {
  const reg = m.regionOf[cell];
  for (const n of neighbors(m.N, cell)) {
    if (m.regionOf[n] === reg && cellHas(m, n, ref)) return true;
  }
  return false;
}

/** Is the referenced thing present somewhere in the puzzle? */
export function thingPresent(m: Model, ref: ThingRef): boolean {
  if (ref.companion) return m.companionCell.has(ref.companion);
  if (ref.object) return m.objectTypes.has(ref.object);
  if (ref.category) return m.categories.has(ref.category);
  return false;
}

export function cellLabel(N: number, cell: number): string {
  return `${String.fromCharCode(65 + colOf(N, cell))}${rowOf(N, cell) + 1}`;
}
