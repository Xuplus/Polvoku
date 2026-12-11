import type { ConstraintSet, Source } from './constraints';
import type { Model } from './model';

/** A clue, personal rule or the culprit rule that the current placements already break. */
export interface Broken {
  source: Source;
  /** People whose positions break it (to mark their tokens). */
  people: number[];
}

/** Stable key per source: `c<clue>`, `r<personId>:<rule>` or `culprit`. */
export function sourceKey(m: Model, s: Source): string {
  if (s.kind === 'clue') return `c${s.index}`;
  if (s.kind === 'rule') return `r${m.people[s.person]}:${s.rule}`;
  return 'culprit';
}

/**
 * Constraints that the placed people already break, whatever happens with the rest.
 * `pos[p]` is person p's cell, or -1 when not on the board. Says nothing about whether
 * the placements are right: only whether they contradict something written down.
 */
export function brokenConstraints(m: Model, cs: ConstraintSet, pos: ArrayLike<number>): Broken[] {
  const out = new Map<string, Broken>();
  const add = (source: Source, people: number[]) => {
    const k = sourceKey(m, source);
    const prev = out.get(k);
    if (prev) prev.people = [...new Set([...prev.people, ...people])];
    else out.set(k, { source, people });
  };
  for (const u of cs.unary) {
    const c = pos[u.person];
    if (c >= 0 && !u.allowed[c]) add(u.source, [u.person]);
  }
  for (const b of cs.binary) {
    const ca = pos[b.a],
      cb = pos[b.b];
    if (ca >= 0 && cb >= 0 && !b.test(ca, cb)) add(b.source, [b.a, b.b]);
  }
  for (const k of cs.counts) {
    let region = k.region;
    if (k.anchor >= 0) {
      const ca = pos[k.anchor];
      if (ca < 0) continue;
      region = m.regionOf[ca];
    }
    const inside: number[] = [];
    let unknown = 0;
    for (const p of k.persons) {
      const c = pos[p];
      if (c < 0) unknown++;
      else if (m.regionOf[c] === region) inside.push(p);
    }
    if (inside.length > k.max) add(k.source, k.anchor >= 0 ? [k.anchor, ...inside] : inside);
    else if (inside.length + unknown < k.min) add(k.source, k.anchor >= 0 ? [k.anchor] : []);
  }
  return [...out.values()];
}
