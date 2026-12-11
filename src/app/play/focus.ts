import { besideThing, cellHas, colOf, rowOf, type Model } from '../../engine/model';
import { ruleShape } from '../../engine/rules';
import type { Clue, PersonalRule, ThingRef } from '../../engine/types';

/**
 * What a clue or rule talks about, to spotlight it on the board: the area it refers
 * to (a zone, a row, the cells with or beside a thing) and the people it names.
 * It shows the *referenced* area, never the deduction (allowed cells).
 */
export interface Focus {
  /** Cells to keep lit; null = the clue names no area (only people). */
  cells: number[] | null;
  people: string[];
}

const allCells = (m: Model) => Array.from({ length: m.C }, (_, c) => c);

function regionCells(m: Model, regionId: string): number[] {
  const i = m.regionIndex.get(regionId);
  return i === undefined ? [] : [...m.regions[i].cells];
}

function thingCells(m: Model, ref: ThingRef, beside: boolean): number[] {
  return allCells(m).filter((c) => cellHas(m, c, ref) || (beside && !m.blocked[c] && besideThing(m, c, ref)));
}

function regionsWhere(m: Model, test: (r: Model['regions'][number]) => boolean): number[] {
  return m.regions.filter(test).flatMap((r) => r.cells);
}

export function clueFocus(m: Model, clue: Clue): Focus {
  switch (clue.type) {
    case 'inRegion':
    case 'notInRegion':
      return { cells: regionCells(m, clue.region), people: [clue.person] };
    case 'regionCount':
      return { cells: regionCells(m, clue.region), people: [] };
    case 'on':
    case 'notOn':
      return { cells: thingCells(m, clue, false), people: [clue.person] };
    case 'beside':
    case 'notBeside':
      return { cells: thingCells(m, clue, true), people: [clue.person] };
    case 'row':
      return { cells: allCells(m).filter((c) => rowOf(m.N, c) === clue.index), people: [clue.person] };
    case 'col':
      return { cells: allCells(m).filter((c) => colOf(m.N, c) === clue.index), people: [clue.person] };
    case 'sameRegion':
    case 'notSameRegion':
    case 'direction':
      return { cells: null, people: [clue.a, clue.b] };
    case 'alone':
      return { cells: null, people: [clue.person] };
  }
}

export function ruleFocus(m: Model, person: string, rule: PersonalRule): Focus {
  const { shape } = ruleShape(m, rule);
  const other = 'person' in rule && rule.person ? [rule.person] : [];
  if (shape !== 'unary') return { cells: null, people: [person, ...other] };
  switch (rule.type) {
    case 'alwaysInType':
      return { cells: regionsWhere(m, (r) => r.location.type === rule.locationType), people: [person] };
    case 'alwaysIn':
    case 'neverIn':
      return { cells: regionsWhere(m, (r) => r.location.id === rule.location), people: [person] };
    case 'sameRegionAs': {
      const cc = rule.companion ? m.companionCell.get(rule.companion) : undefined;
      return { cells: cc === undefined ? [] : [...m.regions[m.regionOf[cc]].cells], people: [person] };
    }
    case 'regionContainsCategory':
      return { cells: regionsWhere(m, (r) => r.categories.has(rule.category)), people: [person] };
    case 'alwaysOn':
      return { cells: thingCells(m, rule, false), people: [person] };
    case 'alwaysBeside':
    case 'neverBeside':
      return { cells: thingCells(m, rule, true), people: [person] };
    default:
      return { cells: null, people: [person] };
  }
}
