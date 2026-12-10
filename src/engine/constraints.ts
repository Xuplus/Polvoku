import { binaryClueAllows, unaryClueAllows } from './clues';
import type { Model } from './model';
import { activeRules, ruleAllowsCell, ruleAllowsPair, ruleShape } from './rules';
import type { Clue, PersonalRule } from './types';

export type Source =
  | { kind: 'clue'; index: number }
  | { kind: 'rule'; person: number; rule: number }
  | { kind: 'game'; what: 'culprit' };

export interface UnaryConstraint {
  person: number;
  /** allowed[cell] = 1 when the person may stand there. */
  allowed: Uint8Array;
  source: Source;
}

export interface BinaryConstraint {
  a: number;
  b: number;
  test: (ca: number, cb: number) => boolean;
  /** True when the relation only depends on regions (sameRegion & co). */
  regional: boolean;
  source: Source;
}

/**
 * "Between min and max of `persons` share a region with `anchor`" (anchor >= 0),
 * or "between min and max of `persons` are in `region`" (anchor = -1).
 */
export interface CountConstraint {
  anchor: number;
  region: number;
  persons: number[];
  min: number;
  max: number;
  source: Source;
}

export interface ConstraintSet {
  unary: UnaryConstraint[];
  binary: BinaryConstraint[];
  counts: CountConstraint[];
  /** Rules/clues that can never hold in this layout. */
  impossible: Source[];
}

export interface CompileOptions {
  clues?: Clue[];
  /** Include personal rules (default true). */
  rules?: boolean;
  /** Include the culprit rule: exactly one friend shares the victim's region (default true). */
  culpritRule?: boolean;
}

function unaryMask(m: Model, test: (cell: number) => boolean): Uint8Array {
  const mask = new Uint8Array(m.C);
  for (let cell = 0; cell < m.C; cell++) if (!m.blocked[cell] && test(cell)) mask[cell] = 1;
  return mask;
}

function maskEmpty(mask: Uint8Array): boolean {
  for (let i = 0; i < mask.length; i++) if (mask[i]) return false;
  return true;
}

export function compileRule(m: Model, person: number, rule: PersonalRule, ruleIndex: number, out: ConstraintSet) {
  const source: Source = { kind: 'rule', person, rule: ruleIndex };
  const { shape, other } = ruleShape(m, rule);
  if (shape === 'vacuous') return;
  if (shape === 'binary') {
    out.binary.push({
      a: person,
      b: other!,
      test: (ca, cb) => ruleAllowsPair(m, rule, ca, cb),
      regional: rule.type !== 'neverBeside',
      source,
    });
    return;
  }
  const allowed = unaryMask(m, (cell) => ruleAllowsCell(m, rule, cell));
  if (maskEmpty(allowed)) out.impossible.push(source);
  out.unary.push({ person, allowed, source });
}

export function compileClue(m: Model, clue: Clue, index: number, out: ConstraintSet) {
  const source: Source = { kind: 'clue', index };
  const pi = (id: string) => {
    const i = m.personIndex.get(id);
    if (i === undefined) throw new Error(`La pista ${index + 1} menciona a alguien que no está: ${id}`);
    return i;
  };
  switch (clue.type) {
    case 'sameRegion':
    case 'notSameRegion':
    case 'direction':
      out.binary.push({
        a: pi(clue.a),
        b: pi(clue.b),
        test: (ca, cb) => binaryClueAllows(m, clue, ca, cb),
        regional: clue.type !== 'direction',
        source,
      });
      return;
    case 'alone': {
      const p = pi(clue.person);
      out.counts.push({
        anchor: p,
        region: -1,
        persons: m.people.map((_, i) => i).filter((i) => i !== p),
        min: 0,
        max: 0,
        source,
      });
      return;
    }
    case 'regionCount': {
      const region = m.regionIndex.get(clue.region);
      if (region === undefined) throw new Error(`Región desconocida en la pista ${index + 1}: ${clue.region}`);
      out.counts.push({
        anchor: -1,
        region,
        persons: m.people.map((_, i) => i),
        min: clue.count,
        max: clue.count,
        source,
      });
      return;
    }
    default: {
      const person = pi(clue.person);
      const allowed = unaryMask(m, (cell) => unaryClueAllows(m, clue, cell));
      if (maskEmpty(allowed)) out.impossible.push(source);
      out.unary.push({ person, allowed, source });
    }
  }
}

/** Compiles personal rules, clues and the culprit rule into solver constraints. */
export function compile(m: Model, opts: CompileOptions = {}): ConstraintSet {
  const out: ConstraintSet = { unary: [], binary: [], counts: [], impossible: [] };
  if (opts.rules !== false) {
    m.people.forEach((id, person) => {
      for (const { rule, index } of activeRules(m.theme, id, m.time)) compileRule(m, person, rule, index, out);
    });
  }
  (opts.clues ?? m.puzzle.clues).forEach((clue, i) => compileClue(m, clue, i, out));
  if (opts.culpritRule !== false && m.people.length > 1) {
    out.counts.push({
      anchor: 0,
      region: -1,
      persons: m.people.map((_, i) => i).filter((i) => i !== 0),
      min: 1,
      max: 1,
      source: { kind: 'game', what: 'culprit' },
    });
  }
  return out;
}
