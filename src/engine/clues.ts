import { besideThing, cellHas, colOf, rowOf, type Model } from './model';
import type { Clue, ClueType, Direction, ThingRef } from './types';

export const UNARY_CLUES: ClueType[] = ['inRegion', 'notInRegion', 'on', 'notOn', 'beside', 'notBeside', 'row', 'col'];
export const BINARY_CLUES: ClueType[] = ['sameRegion', 'notSameRegion', 'direction'];
export const COUNT_CLUES: ClueType[] = ['alone', 'regionCount'];

export function thingOf(c: ThingRef): ThingRef {
  if (c.companion) return { companion: c.companion };
  if (c.object) return { object: c.object };
  return { category: c.category };
}

/** People ids mentioned by the clue. */
export function cluePeople(clue: Clue): string[] {
  switch (clue.type) {
    case 'sameRegion':
    case 'notSameRegion':
    case 'direction':
      return [clue.a, clue.b];
    case 'regionCount':
      return [];
    default:
      return [clue.person];
  }
}

/** Unary clue test for a person standing on `cell`. */
export function unaryClueAllows(m: Model, clue: Clue, cell: number): boolean {
  switch (clue.type) {
    case 'inRegion':
      return m.regions[m.regionOf[cell]].id === clue.region;
    case 'notInRegion':
      return m.regions[m.regionOf[cell]].id !== clue.region;
    case 'on':
      return cellHas(m, cell, clue);
    case 'notOn':
      return !cellHas(m, cell, clue);
    case 'beside':
      return besideThing(m, cell, clue);
    case 'notBeside':
      return !besideThing(m, cell, clue);
    case 'row':
      return rowOf(m.N, cell) === clue.index;
    case 'col':
      return colOf(m.N, cell) === clue.index;
    default:
      throw new Error(`No es una pista unaria: ${clue.type}`);
  }
}

export function directionHolds(N: number, dir: Direction, distance: number | undefined, ca: number, cb: number): boolean {
  const ra = rowOf(N, ca), rb = rowOf(N, cb), ka = colOf(N, ca), kb = colOf(N, cb);
  let d: number;
  switch (dir) {
    case 'N': d = rb - ra; break;
    case 'S': d = ra - rb; break;
    case 'E': d = ka - kb; break;
    case 'W': d = kb - ka; break;
  }
  return distance ? d === distance : d > 0;
}

/** Binary clue test for a at cell ca and b at cell cb. */
export function binaryClueAllows(m: Model, clue: Clue, ca: number, cb: number): boolean {
  switch (clue.type) {
    case 'sameRegion':
      return m.regionOf[ca] === m.regionOf[cb];
    case 'notSameRegion':
      return m.regionOf[ca] !== m.regionOf[cb];
    case 'direction':
      return directionHolds(m.N, clue.dir, clue.distance, ca, cb);
    default:
      throw new Error(`No es una pista binaria: ${clue.type}`);
  }
}

/** Evaluates a clue on a complete placement (positions indexed like model.people). */
export function clueHolds(m: Model, clue: Clue, positions: ArrayLike<number>): boolean {
  const pos = (id: string) => {
    const i = m.personIndex.get(id);
    if (i === undefined) throw new Error(`La pista menciona a alguien que no está: ${id}`);
    return positions[i];
  };
  switch (clue.type) {
    case 'sameRegion':
    case 'notSameRegion':
    case 'direction':
      return binaryClueAllows(m, clue, pos(clue.a), pos(clue.b));
    case 'alone': {
      const p = m.personIndex.get(clue.person)!;
      const reg = m.regionOf[positions[p]];
      for (let i = 0; i < m.people.length; i++) if (i !== p && m.regionOf[positions[i]] === reg) return false;
      return true;
    }
    case 'regionCount': {
      const reg = m.regionIndex.get(clue.region);
      let n = 0;
      for (let i = 0; i < m.people.length; i++) if (m.regionOf[positions[i]] === reg) n++;
      return n === clue.count;
    }
    default:
      return unaryClueAllows(m, clue, pos(clue.person));
  }
}

/** Stable key for de-duplicating clues. */
export function clueKey(c: Clue): string {
  const t = (r: ThingRef) => (r.object ? `o:${r.object}` : r.category ? `c:${r.category}` : `k:${r.companion}`);
  switch (c.type) {
    case 'inRegion':
    case 'notInRegion':
      return `${c.type}|${c.person}|${c.region}`;
    case 'on':
    case 'notOn':
    case 'beside':
    case 'notBeside':
      return `${c.type}|${c.person}|${t(c)}`;
    case 'row':
    case 'col':
      return `${c.type}|${c.person}|${c.index}`;
    case 'sameRegion':
    case 'notSameRegion': {
      const [x, y] = [c.a, c.b].sort();
      return `${c.type}|${x}|${y}`;
    }
    case 'direction':
      return `${c.type}|${c.a}|${c.b}|${c.dir}|${c.distance ?? 0}`;
    case 'alone':
      return `alone|${c.person}`;
    case 'regionCount':
      return `regionCount|${c.region}|${c.count}`;
  }
}
