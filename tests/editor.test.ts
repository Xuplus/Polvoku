import { describe, expect, it } from 'vitest';
import { defaultTheme } from '../src/engine/defaultTheme';
import { greedyClues, isUnique, suggestClues } from '../src/engine/author';
import { buildModel, cellAt } from '../src/engine/model';
import { compile } from '../src/engine/constraints';
import { solve } from '../src/engine/solver';
import { mulberry32 } from '../src/engine/random';
import { verifyPuzzle } from '../src/engine/validate';
import { analyzeDraft } from '../src/editor/analysis';
import { finalize, newDraft, normalize, paint, parseDraft, resize, setPeople, setPlaces } from '../src/editor/draft';
import type { Puzzle } from '../src/engine/types';
import { basePuzzle } from './helpers';

const theme = defaultTheme();

function withIntended(p: Puzzle): Puzzle {
  const a = analyzeDraft(normalize(p), theme);
  expect(a.example).toBeTruthy();
  return { ...p, solution: a.example! };
}

describe('editor drafts', () => {
  it('a fresh draft is structurally valid and has solutions', () => {
    const d = newDraft(theme);
    const a = analyzeDraft(normalize(d), theme);
    expect(a.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(a.solved).toBe(true);
    expect(a.count).toBeGreaterThan(1);
    expect(a.suggestions.length).toBeGreaterThan(0);
  });

  it('resize keeps only what fits', () => {
    let d = newDraft(theme);
    d = { ...d, objects: [{ type: 'sofa', cells: [[4, 3], [4, 4]] }], companions: [{ id: 'tokyo', cell: [0, 0] }] };
    const small = resize(d, 4);
    expect(small.regionGrid).toHaveLength(4);
    expect(small.regionGrid.every((r) => r.length === 4)).toBe(true);
    expect(small.objects).toEqual([]);
    expect(small.companions).toHaveLength(1);
    expect(small.friends).toHaveLength(3);
    const big = resize(small, 7);
    expect(big.regionGrid.every((r) => r.length === 7)).toBe(true);
  });

  it('town scale keeps painted cells of locations that stay', () => {
    let d = setPlaces(theme, newDraft(theme), 'town', ['plazamayor', 'pams']);
    const pams = d.regions.find((r) => r.location === 'pams')!.id;
    d = paint(d, [0, 0], pams);
    const more = setPlaces(theme, d, 'town', ['plazamayor', 'pams', 'parque']);
    expect(more.regionGrid[0][0]).toBe(pams);
    const fewer = setPlaces(theme, more, 'town', ['pams']);
    expect(fewer.regions).toHaveLength(1);
    expect(new Set(fewer.regionGrid.join(''))).toEqual(new Set([pams]));
  });

  it('dropping a person drops their clues and placement', () => {
    const d = { ...newDraft(theme), clues: [{ type: 'alone' as const, person: 'morci' }], solution: { morci: [0, 0] as [number, number] } };
    const next = setPeople(d, d.victim, d.friends.filter((f) => f !== 'morci'));
    expect(next.clues).toEqual([]);
    expect(next.solution).toEqual({});
  });

  it('flags a broken intended placement', () => {
    const d = { ...withIntended(newDraft(theme)) };
    const ids = Object.keys(d.solution);
    const broken = { ...d, solution: { ...d.solution, [ids[0]]: d.solution[ids[1]] } };
    const a = analyzeDraft(normalize(broken), theme);
    expect(a.intended?.valid).toBe(false);
    expect(a.intended?.conflicts).toBe(true);
  });

  it('parseDraft rejects junk', () => {
    expect(() => parseDraft({ hello: 1 })).toThrow();
  });
});

describe('authoring helpers', () => {
  it('greedy clues make an editor draft unique and publishable', () => {
    for (const seed of [1, 2, 3]) {
      const d = withIntended(newDraft(theme));
      const p = normalize(d);
      const m = buildModel(p, theme);
      const pos = m.people.map((id) => cellAt(m.N, d.solution[id][0], d.solution[id][1]));
      const clues = greedyClues(m, pos, { rng: mulberry32(seed) });
      expect(clues).not.toBeNull();
      expect(isUnique(m, clues!)).toBe(true);
      const a = analyzeDraft({ ...p, clues: clues! }, theme);
      expect(a.count).toBe(1);
      expect(a.culprit).toBeTruthy();
      const final = finalize({ ...d, clues: clues! }, a)!;
      expect(final).not.toBeNull();
      const v = verifyPuzzle(final, theme);
      expect(v.issues.filter((i) => i.level === 'error')).toEqual([]);
    }
  });

  it('suggestions are true for the reference and rule out rivals', () => {
    const p = basePuzzle();
    const m = buildModel(p, theme);
    const res = solve(m, compile(m), { limit: 50 });
    const [ref, ...rivals] = res.solutions;
    const sug = suggestClues(m, ref, rivals, [], { limit: 5 });
    expect(sug.length).toBeGreaterThan(0);
    expect(sug[0].eliminates).toBeGreaterThan(0);
    for (let i = 1; i < sug.length; i++) expect(sug[i - 1].score).toBeGreaterThanOrEqual(sug[i].score);
  });

  it('pruning keeps clues the author asked to keep', () => {
    const d = withIntended(newDraft(theme));
    const p = normalize(d);
    const m = buildModel(p, theme);
    const pos = m.people.map((id) => cellAt(m.N, d.solution[id][0], d.solution[id][1]));
    const victim = p.victim;
    const mine = { type: 'col' as const, person: victim, index: d.solution[victim][1] };
    const clues = greedyClues(m, pos, { rng: mulberry32(9), initial: [mine], keep: (c) => c === mine })!;
    expect(clues).toContain(mine);
  });
});
