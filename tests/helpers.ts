import { clueHolds } from '../src/engine/clues';
import { buildModel, type Model } from '../src/engine/model';
import { activeRules, ruleHolds } from '../src/engine/rules';
import { culpritsOf } from '../src/engine/solver';
import type { Theme } from '../src/engine/theme';
import type { Clue, Puzzle } from '../src/engine/types';

export function basePuzzle(over: Partial<Puzzle> = {}): Puzzle {
  return {
    id: 'test',
    schema: 1,
    title: 'Test',
    intro: '',
    difficulty: 'easy',
    timeOfDay: 'noche',
    scale: 'venue',
    locations: ['elnuevos'],
    size: 4,
    regions: [
      { id: 'A', location: 'elnuevos', zone: 'cocina' },
      { id: 'B', location: 'elnuevos', zone: 'barra' },
      { id: 'C', location: 'elnuevos', zone: 'bano' },
      { id: 'D', location: 'elnuevos', zone: 'salon' },
    ],
    regionGrid: ['AABB', 'AABB', 'CCDD', 'CCDD'],
    objects: [],
    companions: [],
    victim: 'wifi',
    friends: ['morci', 'frank', 'xoxe'],
    clues: [],
    solution: {},
    culprit: '',
    ...over,
  };
}

function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (const p of permutations(n - 1)) for (let i = 0; i <= p.length; i++) out.push([...p.slice(0, i), n - 1, ...p.slice(i)]);
  return out;
}

/** Brute force over every placement (only for N ≤ 5). Returns all valid placements. */
export function bruteForce(m: Model, clues: Clue[], opts: { rules?: boolean; culprit?: boolean } = {}): number[][] {
  const N = m.N;
  const P = m.people.length;
  const perms = permutations(N);
  const out: number[][] = [];
  for (const colPerm of perms) {
    // cells of a permutation matrix: row r → col colPerm[r]
    const cells = colPerm.map((c, r) => r * N + c);
    if (cells.some((c) => m.blocked[c])) continue;
    for (const label of permutations(P)) {
      // person p sits on cells[label[p]]
      const pos = label.map((i) => cells[i]);
      if (!clues.every((cl) => clueHolds(m, cl, pos))) continue;
      if (opts.rules !== false) {
        let ok = true;
        m.people.forEach((id, p) => {
          for (const { rule } of activeRules(m.theme, id, m.time)) if (!ruleHolds(m, rule, p, pos)) ok = false;
        });
        if (!ok) continue;
      }
      if (opts.culprit !== false && culpritsOf(m, pos).length !== 1) continue;
      out.push(pos);
    }
  }
  return out;
}

export function model(theme: Theme, p: Puzzle): Model {
  return buildModel(p, theme);
}

/** Deterministic PRNG for tests. */
export function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
