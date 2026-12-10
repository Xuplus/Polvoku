import { besideThing, cellHas, neighbors, thingPresent, type Model } from './model';
import type { Theme } from './theme';
import type { PersonalRule, TimeOfDay } from './types';

/** Does the rule apply at this time of day? */
export function ruleApplies(rule: PersonalRule, time: TimeOfDay): boolean {
  return !rule.when?.time || rule.when.time === time;
}

/** Rules of a person that are active at the given time, with their original index. */
export function activeRules(theme: Theme, personId: string, time: TimeOfDay): { rule: PersonalRule; index: number }[] {
  return theme
    .rulesOf(personId)
    .map((rule, index) => ({ rule, index }))
    .filter(({ rule }) => ruleApplies(rule, time));
}

export type RuleShape = 'unary' | 'binary' | 'vacuous';

/**
 * Classifies a rule inside a model: unary (depends only on the person's cell),
 * binary (depends on another person) or vacuous (always true here).
 */
export function ruleShape(m: Model, rule: PersonalRule): { shape: RuleShape; other?: number } {
  switch (rule.type) {
    case 'sameRegionAs':
      if (rule.person) {
        const other = m.personIndex.get(rule.person);
        return other === undefined ? { shape: 'unary' } : { shape: 'binary', other };
      }
      return { shape: 'unary' };
    case 'neverSameRegionAs': {
      const other = m.personIndex.get(rule.person);
      return other === undefined ? { shape: 'vacuous' } : { shape: 'binary', other };
    }
    case 'neverBeside':
      if (rule.person) {
        const other = m.personIndex.get(rule.person);
        return other === undefined ? { shape: 'vacuous' } : { shape: 'binary', other };
      }
      return { shape: 'unary' };
    default:
      return { shape: 'unary' };
  }
}

/** Unary rule test: may this person stand on `cell`? */
export function ruleAllowsCell(m: Model, rule: PersonalRule, cell: number): boolean {
  const reg = m.regions[m.regionOf[cell]];
  switch (rule.type) {
    case 'alwaysInType':
      return reg.location.type === rule.locationType;
    case 'alwaysIn':
      return reg.location.id === rule.location;
    case 'neverIn':
      return reg.location.id !== rule.location;
    case 'sameRegionAs': {
      if (rule.companion) {
        const cc = m.companionCell.get(rule.companion);
        return cc !== undefined && m.regionOf[cc] === m.regionOf[cell];
      }
      return false; // person target absent → unsatisfiable
    }
    case 'regionContainsCategory':
      return reg.categories.has(rule.category);
    case 'alwaysOn':
      return thingPresent(m, rule) && cellHas(m, cell, rule);
    case 'alwaysBeside':
      return thingPresent(m, rule) && besideThing(m, cell, rule);
    case 'neverBeside':
      return !besideThing(m, cell, rule);
    case 'neverSameRegionAs':
      return true;
  }
}

/** Binary rule test between the rule owner's cell and the other person's cell. */
export function ruleAllowsPair(m: Model, rule: PersonalRule, ownCell: number, otherCell: number): boolean {
  switch (rule.type) {
    case 'sameRegionAs':
      return m.regionOf[ownCell] === m.regionOf[otherCell];
    case 'neverSameRegionAs':
      return m.regionOf[ownCell] !== m.regionOf[otherCell];
    case 'neverBeside':
      return !(m.regionOf[ownCell] === m.regionOf[otherCell] && neighbors(m.N, ownCell).includes(otherCell));
    default:
      return true;
  }
}

/** Evaluates a rule on a complete placement (positions indexed like model.people). */
export function ruleHolds(m: Model, rule: PersonalRule, person: number, positions: ArrayLike<number>): boolean {
  const { shape, other } = ruleShape(m, rule);
  if (shape === 'vacuous') return true;
  if (shape === 'binary') return ruleAllowsPair(m, rule, positions[person], positions[other!]);
  return ruleAllowsCell(m, rule, positions[person]);
}

/**
 * Can the rule be satisfied at all in this layout (ignoring other people)?
 * Used by the generator and the editor warnings.
 */
export function ruleSatisfiable(m: Model, rule: PersonalRule): boolean {
  const { shape } = ruleShape(m, rule);
  if (shape !== 'unary') return true;
  for (let cell = 0; cell < m.C; cell++) {
    if (!m.blocked[cell] && ruleAllowsCell(m, rule, cell)) return true;
  }
  return false;
}
