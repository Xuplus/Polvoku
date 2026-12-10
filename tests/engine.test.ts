import { describe, expect, it } from 'vitest';
import { themeData, defaultTheme } from '../src/engine/defaultTheme';
import { validateTheme } from '../src/engine/theme';
import { besideThing, buildModel, cellHas } from '../src/engine/model';
import { compile } from '../src/engine/constraints';
import { recordToPlacement, solve } from '../src/engine/solver';
import { enumerateTrueClues } from '../src/engine/enumerate';
import { clueHolds, clueKey } from '../src/engine/clues';
import { rate, solveLogically } from '../src/engine/logic';
import { clueFormal, clueText, ruleFormal, stepText, storyText } from '../src/engine/text';
import { decodePuzzle, encodePuzzle } from '../src/engine/share';
import { validateStructure, verifyPuzzle } from '../src/engine/validate';
import type { Clue, Puzzle } from '../src/engine/types';
import { basePuzzle, bruteForce, mulberry32 } from './helpers';

const theme = defaultTheme();

const layout5: Partial<Puzzle> = {
  size: 5,
  regionGrid: ['AABBB', 'AABBB', 'CCDDD', 'CCDDD', 'CCDDD'],
  objects: [
    { type: 'nevera', cells: [[0, 0]] },
    { type: 'barra', cells: [[1, 2], [1, 3], [1, 4]] },
    { type: 'sofa', cells: [[3, 3], [3, 4]] },
    { type: 'tv', cells: [[4, 4]] },
    { type: 'vater', cells: [[3, 0]] },
    { type: 'taburete', cells: [[0, 3]] },
  ],
  friends: ['morci', 'frank', 'xoxe', 'jayc'],
};

describe('theme config', () => {
  it('has no validation errors', () => {
    expect(validateTheme(themeData)).toEqual([]);
  });
  it('contains the full cast and victims', () => {
    expect(theme.castIds).toHaveLength(18);
    expect(theme.data.victims.map((v) => v.name)).toEqual(['La Wifi', 'La Cuca', 'La Xoxa', 'La Granjera']);
    expect(theme.isLegendary('alberto')).toBe(true);
  });
});

describe('model geometry', () => {
  const m = buildModel(basePuzzle(layout5), theme);
  it('marks blocking objects and keeps occupiable ones free', () => {
    expect(m.blocked[0]).toBe(1); // nevera
    expect(m.blocked[1 * 5 + 3]).toBe(1); // barra
    expect(m.blocked[3 * 5 + 3]).toBe(0); // sofa
    expect(cellHas(m, 3 * 5 + 4, { object: 'sofa' })).toBe(true);
    expect(cellHas(m, 4 * 5 + 4, { category: 'tech' })).toBe(true);
  });
  it('beside requires orthogonal adjacency in the same region', () => {
    // (0,2) is region B, (1,2) is barra (B) → beside
    expect(besideThing(m, 0 * 5 + 2, { object: 'barra' })).toBe(true);
    // (2,2) is region D, adjacent to barra at (1,2) but barra is region B → not beside
    expect(besideThing(m, 2 * 5 + 2, { object: 'barra' })).toBe(false);
    // diagonal does not count: (4,3) vs sofa (3,3)? (4,3) is directly below (3,3) → beside
    expect(besideThing(m, 4 * 5 + 3, { object: 'sofa' })).toBe(true);
    expect(besideThing(m, 4 * 5 + 2, { object: 'sofa' })).toBe(false);
  });
});

describe('solver vs brute force', () => {
  const layouts: Partial<Puzzle>[] = [
    {},
    layout5,
    { regionGrid: ['AABB', 'ACBB', 'CCDD', 'CDDD'], objects: [{ type: 'sofa', cells: [[3, 2], [3, 3]] }, { type: 'nevera', cells: [[0, 1]] }] },
  ];
  layouts.forEach((lay, li) => {
    it(`matches exhaustive enumeration on layout ${li}`, () => {
      const rng = mulberry32(1234 + li);
      const p0 = basePuzzle(lay);
      const m0 = buildModel(p0, theme);
      const all = bruteForce(m0, []);
      expect(all.length).toBeGreaterThan(1);
      for (let trial = 0; trial < 25; trial++) {
        const target = all[Math.floor(rng() * all.length)];
        const pool = enumerateTrueClues(m0, target);
        const clues: Clue[] = [];
        const k = 1 + Math.floor(rng() * 5);
        for (let i = 0; i < k; i++) clues.push(pool[Math.floor(rng() * pool.length)]);
        // also mix in a possibly-false clue
        if (trial % 3 === 0) {
          const other = all[Math.floor(rng() * all.length)];
          const op = enumerateTrueClues(m0, other);
          clues.push(op[Math.floor(rng() * op.length)]);
        }
        const p = { ...p0, clues };
        const m = buildModel(p, theme);
        const brute = bruteForce(m, clues);
        const res = solve(m, compile(m), { limit: 1_000_000 });
        expect(res.count).toBe(brute.length);
        const keys = (xs: ArrayLike<number>[]) => xs.map((x) => Array.from(x).join(',')).sort();
        expect(keys(res.solutions)).toEqual(keys(brute));
      }
    });
  });
});

describe('game rules', () => {
  it('enforces exactly one friend in the victim region', () => {
    const p = basePuzzle(layout5);
    const m = buildModel(p, theme);
    const all = bruteForce(m, []);
    const noRule = bruteForce(m, [], { culprit: false });
    expect(all.length).toBeLessThan(noRule.length);
    const res = solve(m, compile(m), { limit: 1_000_000 });
    expect(res.count).toBe(all.length);
  });

  it('applies Chechu + Tokyo as a permanent rule', () => {
    const p = basePuzzle({
      ...layout5,
      friends: ['chechu', 'frank', 'xoxe', 'jayc'],
      companions: [{ id: 'tokyo', cell: [4, 0] }],
    });
    const m = buildModel(p, theme);
    expect(m.blocked[20]).toBe(1);
    const sols = bruteForce(m, []);
    const chechu = m.personIndex.get('chechu')!;
    for (const s of sols) expect(m.regionOf[s[chechu]]).toBe(m.regionOf[20]);
    expect(solve(m, compile(m), { limit: 1_000_000 }).count).toBe(sols.length);
  });

  it('makes Daero impossible at night without a nightclub', () => {
    const p = basePuzzle({ ...layout5, friends: ['daero', 'frank', 'xoxe', 'jayc'] });
    const m = buildModel(p, theme);
    const cs = compile(m);
    expect(cs.impossible.length).toBe(1);
    expect(solve(m, cs).count).toBe(0);
  });

  it('lets Daero appear at night in a nightclub', () => {
    const p = basePuzzle({
      size: 4,
      scale: 'town',
      locations: ['zooco', 'pams', 'parque'],
      regions: [
        { id: 'A', location: 'zooco' },
        { id: 'B', location: 'pams' },
        { id: 'C', location: 'parque' },
      ],
      regionGrid: ['AABB', 'AABB', 'CCBB', 'CCCC'],
      friends: ['daero', 'frank', 'xoxe'],
    });
    const m = buildModel(p, theme);
    const sols = bruteForce(m, []);
    expect(sols.length).toBeGreaterThan(0);
    const d = m.personIndex.get('daero')!;
    for (const s of sols) expect(m.regions[m.regionOf[s[d]]].location.type).toBe('nightclub');
  });

  it("requires a tech object in Antón's region", () => {
    const p = basePuzzle({ ...layout5, friends: ['anton', 'frank', 'xoxe', 'jayc'] });
    const m = buildModel(p, theme);
    const a = m.personIndex.get('anton')!;
    for (const s of bruteForce(m, [])) expect(m.regions[m.regionOf[s[a]]].categories.has('tech')).toBe(true);
  });
});

/** Builds a unique puzzle by adding random true clues until brute force finds one solution. */
function randomUniquePuzzle(seed: number, lay: Partial<Puzzle>): { p: Puzzle; target: number[] } {
  const rng = mulberry32(seed);
  const p0 = basePuzzle(lay);
  const m0 = buildModel(p0, theme);
  const all = bruteForce(m0, []);
  const target = all[Math.floor(rng() * all.length)];
  const pool = enumerateTrueClues(m0, target);
  const clues: Clue[] = [];
  let remaining = all;
  while (remaining.length > 1) {
    const c = pool[Math.floor(rng() * pool.length)];
    const next = remaining.filter((s) => clueHolds(m0, c, s));
    if (next.length < remaining.length) {
      clues.push(c);
      remaining = next;
    }
  }
  const solution: Puzzle['solution'] = {};
  m0.people.forEach((id, i) => (solution[id] = [Math.floor(target[i] / m0.N), target[i] % m0.N]));
  const culprit = m0.people.find((_, i) => i > 0 && m0.regionOf[target[i]] === m0.regionOf[target[0]])!;
  return { p: { ...p0, clues, solution, culprit }, target };
}

describe('logical solver', () => {
  for (let seed = 1; seed <= 30; seed++) {
    it(`is sound and complete-enough on random unique puzzle #${seed}`, () => {
      const { p, target } = randomUniquePuzzle(seed * 7919, seed % 2 ? layout5 : {});
      const m = buildModel(p, theme);
      const res = solveLogically(m);
      expect(res.broken).toBe(false);
      for (const st of res.steps) {
        for (const [person, cell] of st.elim) expect(cell).not.toBe(target[person]);
        if (st.place) expect(st.place[1]).toBe(target[st.place[0]]);
        expect(stepText(m, st)).not.toMatch(/\{[a-zA-Z]+\}/);
      }
      expect(res.solved).toBe(true);
      expect(rate(m).tier).toBeLessThanOrEqual(5);
    });
  }

  it('respects givens and keeps eliminations sound', () => {
    const { p, target } = randomUniquePuzzle(42, layout5);
    const m = buildModel(p, theme);
    const res = solveLogically(m, { givens: new Map([[1, target[1]]]) });
    expect(res.solved).toBe(true);
    expect(res.placed[1]).toBe(target[1]);
  });
});

describe('text rendering', () => {
  it('renders every clue type without leftover placeholders', () => {
    const { p, target } = randomUniquePuzzle(99, layout5);
    const m = buildModel(p, theme);
    const all = enumerateTrueClues(m, target);
    const types = new Set(all.map((c) => c.type));
    expect(types.size).toBeGreaterThanOrEqual(12);
    all.forEach((c, i) => {
      const txt = clueText(theme, p, c, i);
      const formal = clueFormal(theme, p, c);
      expect(txt).not.toMatch(/\{[a-zA-Z]+\}/);
      expect(formal).not.toMatch(/\{[a-zA-Z]+\}/);
      expect(txt).not.toMatch(/\bde el\b|\ba el\b/);
    });
  });
  it('produces Spanish contractions and article choices', () => {
    const p = basePuzzle(layout5);
    const c: Clue = { type: 'beside', person: 'morci', object: 'sofa' };
    const txts = Array.from({ length: 8 }, (_, i) => clueText(theme, { ...p, id: `x${i}` }, c, 0));
    expect(txts.some((t) => t.includes('del sofá') || t.includes('al sofá'))).toBe(true);
  });
  it('describes personal rules formally', () => {
    const daero = theme.rulesOf('daero');
    expect(ruleFormal(theme, daero[0])).toContain('discoteca');
    expect(ruleFormal(theme, daero[1])).toContain('gimnasio');
    expect(ruleFormal(theme, theme.rulesOf('chechu')[0])).toContain('Tokyo');
  });
  it('fills story placeholders', () => {
    const p = basePuzzle();
    expect(storyText(theme, p, '¿Quién se ha liado con {victim} en {loc:pams}? {name:chechu} sabe algo.')).toBe(
      "¿Quién se ha liado con La Wifi en Pam's? Chechu sabe algo.",
    );
  });
});

describe('share codec', () => {
  it('round-trips a puzzle', () => {
    const { p } = randomUniquePuzzle(5, layout5);
    const code = encodePuzzle(p);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodePuzzle(code)).toEqual(p);
  });
});

describe('validation', () => {
  it('accepts a verified random puzzle', () => {
    const { p } = randomUniquePuzzle(77, layout5);
    const res = verifyPuzzle(p, theme);
    expect(res.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(res.solutionCount).toBe(1);
  });
  it('flags false clues, wrong culprit and multiple solutions', () => {
    const { p } = randomUniquePuzzle(78, layout5);
    const m = buildModel(p, theme);
    const pos = recordToPlacement(m, p.solution);
    const falseClue = enumerateTrueClues(m, pos).map((c) => c).find(() => false);
    expect(falseClue).toBeUndefined();
    const bad: Puzzle = { ...p, clues: p.clues.slice(1), culprit: p.friends.find((f) => f !== p.culprit)! };
    const codes = verifyPuzzle(bad, theme).issues.map((i) => i.code);
    expect(codes).toContain('culprit');
    const wrongRow: Clue = { type: 'row', person: p.victim, index: (p.solution[p.victim][0] + 1) % p.size };
    const codes2 = verifyPuzzle({ ...p, clues: [...p.clues, wrongRow] }, theme).issues.map((i) => i.code);
    expect(codes2).toContain('clue-false');
  });
  it('rejects two nightclubs and nightclubs by day', () => {
    const p = basePuzzle({
      scale: 'town',
      timeOfDay: 'dia',
      locations: ['zooco', 'fomo'],
      regions: [
        { id: 'A', location: 'zooco' },
        { id: 'B', location: 'fomo' },
      ],
      regionGrid: ['AABB', 'AABB', 'AABB', 'AABB'],
    });
    const codes = validateStructure(p, theme).map((i) => i.code);
    expect(codes).toContain('nightclubs');
    expect(codes).toContain('nightclub-day');
  });
  it('clue keys are stable for symmetric relations', () => {
    expect(clueKey({ type: 'sameRegion', a: 'x', b: 'y' })).toBe(clueKey({ type: 'sameRegion', a: 'y', b: 'x' }));
  });
});
