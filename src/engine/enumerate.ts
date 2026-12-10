import { besideThing, cellHas, colOf, rowOf, type Model } from './model';
import type { Clue, ClueType, ThingRef } from './types';

/**
 * Lists every clue that is true for the placement `pos` (indexed like model.people).
 * Used by the generator and by the editor's suggestions.
 */
export function enumerateTrueClues(m: Model, pos: ArrayLike<number>, types?: ClueType[]): Clue[] {
  const allow = (t: ClueType) => !types || types.includes(t);
  const out: Clue[] = [];
  const P = m.people.length;
  const N = m.N;
  const things: ThingRef[] = [
    ...[...m.objectTypes].map((object) => ({ object })),
    ...[...m.categories].map((category) => ({ category })),
    ...[...m.companionCell.keys()].map((companion) => ({ companion })),
  ];
  const occupiableThing = (ref: ThingRef) => {
    for (let c = 0; c < m.C; c++) if (!m.blocked[c] && cellHas(m, c, ref)) return true;
    return false;
  };
  for (let p = 0; p < P; p++) {
    const person = m.people[p];
    const cell = pos[p];
    const reg = m.regionOf[cell];
    if (allow('inRegion')) out.push({ type: 'inRegion', person, region: m.regions[reg].id });
    if (allow('notInRegion'))
      for (const r of m.regions) if (r.index !== reg) out.push({ type: 'notInRegion', person, region: r.id });
    if (allow('row')) out.push({ type: 'row', person, index: rowOf(N, cell) });
    if (allow('col')) out.push({ type: 'col', person, index: colOf(N, cell) });
    for (const ref of things) {
      if (ref.companion === undefined && cellHas(m, cell, ref)) {
        if (allow('on')) out.push({ type: 'on', person, ...ref });
      } else if (allow('notOn') && ref.companion === undefined && occupiableThing(ref)) {
        out.push({ type: 'notOn', person, ...ref });
      }
      if (besideThing(m, cell, ref)) {
        if (allow('beside')) out.push({ type: 'beside', person, ...ref });
      } else if (allow('notBeside')) {
        out.push({ type: 'notBeside', person, ...ref });
      }
    }
    if (allow('alone')) {
      let alone = true;
      for (let q = 0; q < P; q++) if (q !== p && m.regionOf[pos[q]] === reg) alone = false;
      if (alone) out.push({ type: 'alone', person });
    }
  }
  for (let a = 0; a < P; a++) {
    for (let b = 0; b < P; b++) {
      if (a === b) continue;
      const A = m.people[a], B = m.people[b];
      if (a < b) {
        const same = m.regionOf[pos[a]] === m.regionOf[pos[b]];
        if (same && allow('sameRegion')) out.push({ type: 'sameRegion', a: A, b: B });
        if (!same && allow('notSameRegion')) out.push({ type: 'notSameRegion', a: A, b: B });
      }
      if (!allow('direction')) continue;
      const dr = rowOf(N, pos[b]) - rowOf(N, pos[a]);
      const dc = colOf(N, pos[a]) - colOf(N, pos[b]);
      if (dr > 0) {
        out.push({ type: 'direction', a: A, b: B, dir: 'N' });
        out.push({ type: 'direction', a: A, b: B, dir: 'N', distance: dr });
      } else {
        out.push({ type: 'direction', a: A, b: B, dir: 'S' });
        out.push({ type: 'direction', a: A, b: B, dir: 'S', distance: -dr });
      }
      if (dc > 0) {
        out.push({ type: 'direction', a: A, b: B, dir: 'E' });
        out.push({ type: 'direction', a: A, b: B, dir: 'E', distance: dc });
      } else {
        out.push({ type: 'direction', a: A, b: B, dir: 'W' });
        out.push({ type: 'direction', a: A, b: B, dir: 'W', distance: -dc });
      }
    }
  }
  if (allow('regionCount')) {
    for (const r of m.regions) {
      let n = 0;
      for (let p = 0; p < P; p++) if (m.regionOf[pos[p]] === r.index) n++;
      out.push({ type: 'regionCount', region: r.id, count: n });
    }
  }
  return out;
}
