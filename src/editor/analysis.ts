/**
 * Live analysis of an editor draft. Pure (no DOM): runs inside a worker,
 * and tests can call it directly.
 */
import { suggestClues } from '../engine/author';
import { clueHolds } from '../engine/clues';
import { compile } from '../engine/constraints';
import { difficultyForTier, rate, type Rating } from '../engine/logic';
import { buildModel, cellAt } from '../engine/model';
import { activeRules, ruleHolds } from '../engine/rules';
import { culpritsOf, placementToRecord, solve } from '../engine/solver';
import type { Theme } from '../engine/theme';
import type { Cell, Clue, Puzzle } from '../engine/types';
import { ruleIssues, validateStructure, type Issue } from '../engine/validate';

/** Most solutions we enumerate to show ambiguity. */
export const SOLUTION_CAP = 400;

export interface IntendedCheck {
  /** Everyone has a cell. */
  complete: boolean;
  /** Indexes of clues that are false for the intended placement. */
  falseClues: number[];
  /** Person ids whose personal rules are broken. */
  brokenRules: string[];
  /** Number of friends sharing a region with the victim (must be 1). */
  culprits: number;
  /** Two people share a row, column or cell, or someone stands on a blocked cell. */
  conflicts: boolean;
  /** The intended placement is among the solutions. */
  valid: boolean;
}

export interface Analysis {
  issues: Issue[];
  /** False when structural errors stop the solver from running. */
  solved: boolean;
  count: number;
  /** True when the solver hit SOLUTION_CAP or its node budget. */
  capped: boolean;
  /** Friend ids that are the culprit in at least one found solution. */
  culprits: string[];
  solution?: Record<string, Cell>;
  culprit?: string;
  /** First solution found (lets the author start from a valid placement). */
  example?: Record<string, Cell>;
  /** person id → cells they occupy across the found solutions. */
  candidates: Record<string, number[]>;
  /** Cells occupied in some found solutions but not all. */
  ambiguous: number[];
  rating?: Rating;
  difficulty?: ReturnType<typeof difficultyForTier>;
  intended?: IntendedCheck;
  /** Suggested clues, true for the reference placement. */
  suggestions: { clue: Clue; eliminates: number }[];
  /** Number of rival solutions the suggestions were scored against. */
  rivals: number;
  /** Suggestions are based on the intended placement (true) or the first solution found. */
  suggestionsFromIntended: boolean;
  ms: number;
}

export function emptyAnalysis(issues: Issue[] = []): Analysis {
  return {
    issues,
    solved: false,
    count: 0,
    capped: false,
    culprits: [],
    candidates: {},
    ambiguous: [],
    suggestions: [],
    rivals: 0,
    suggestionsFromIntended: false,
    ms: 0,
  };
}

export function analyzeDraft(puzzle: Puzzle, theme: Theme, opts: { maxNodes?: number; suggestions?: number } = {}): Analysis {
  const t0 = Date.now();
  const issues = validateStructure(puzzle, theme);
  if (issues.some((i) => i.level === 'error')) return { ...emptyAnalysis(issues), ms: Date.now() - t0 };
  const m = buildModel(puzzle, theme);
  issues.push(...ruleIssues(m));
  const cs = compile(m);
  const res = solve(m, cs, { limit: SOLUTION_CAP, maxNodes: opts.maxNodes ?? 3_000_000 });
  const a = emptyAnalysis(issues);
  a.solved = true;
  a.count = res.count;
  a.capped = !res.complete || res.count >= SOLUTION_CAP;

  const P = m.people.length;
  const cand: Set<number>[] = m.people.map(() => new Set());
  const occCount = new Map<number, number>();
  const culprits = new Set<string>();
  for (const s of res.solutions) {
    for (let p = 0; p < P; p++) cand[p].add(s[p]);
    for (let p = 0; p < P; p++) occCount.set(s[p], (occCount.get(s[p]) ?? 0) + 1);
    for (const c of culpritsOf(m, s)) culprits.add(c);
  }
  m.people.forEach((id, p) => (a.candidates[id] = [...cand[p]].sort((x, y) => x - y)));
  a.ambiguous = [...occCount].filter(([, n]) => n < res.solutions.length).map(([c]) => c).sort((x, y) => x - y);
  a.culprits = [...culprits];
  if (res.solutions.length) a.example = placementToRecord(m, res.solutions[0]);

  if (res.count === 1 && res.complete) {
    a.solution = placementToRecord(m, res.solutions[0]);
    a.culprit = culpritsOf(m, res.solutions[0])[0];
    a.rating = rate(m);
    a.difficulty = difficultyForTier(a.rating.tier);
  }

  // intended placement (the author's "solución prevista")
  const placed = Object.entries(puzzle.solution ?? {}).filter(([id]) => m.personIndex.has(id));
  let reference: Int16Array | null = null;
  if (placed.length) {
    const pos = new Int16Array(P).fill(-1);
    for (const [id, [r, c]] of placed) pos[m.personIndex.get(id)!] = cellAt(m.N, r, c);
    const complete = placed.length === P;
    const check: IntendedCheck = { complete, falseClues: [], brokenRules: [], culprits: 0, conflicts: false, valid: false };
    if (complete) {
      const rows = new Set<number>(), cols = new Set<number>();
      for (let p = 0; p < P; p++) {
        const c = pos[p];
        if (m.blocked[c]) check.conflicts = true;
        rows.add(Math.floor(c / m.N));
        cols.add(c % m.N);
      }
      if (rows.size !== P || cols.size !== P) check.conflicts = true;
      puzzle.clues.forEach((clue, i) => {
        if (!clueHolds(m, clue, pos)) check.falseClues.push(i);
      });
      m.people.forEach((id, p) => {
        if (activeRules(theme, id, m.time).some(({ rule }) => !ruleHolds(m, rule, p, pos))) check.brokenRules.push(id);
      });
      check.culprits = culpritsOf(m, pos).length;
      check.valid = res.solutions.some((s) => s.every((c, i) => c === pos[i]));
      if (!check.valid && !check.conflicts && !check.falseClues.length && !check.brokenRules.length && check.culprits === 1)
        check.valid = true; // valid but beyond the enumeration cap
      if (check.valid) reference = pos;
    }
    a.intended = check;
  }
  a.suggestionsFromIntended = reference !== null;
  if (!reference && res.solutions.length) reference = res.solutions[0];
  if (reference && res.count !== 1) {
    const rivals = res.solutions.slice(0, 200);
    a.rivals = rivals.filter((s) => !s.every((c, i) => c === reference![i])).length;
    a.suggestions = suggestClues(m, reference, rivals, puzzle.clues, { limit: opts.suggestions ?? 12 })
      .filter((s) => s.eliminates > 0)
      .map(({ clue, eliminates }) => ({ clue, eliminates }));
  }
  a.ms = Date.now() - t0;
  return a;
}
