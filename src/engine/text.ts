/**
 * Renders clue, rule and hint text from structured data via per-language templates.
 * Text is derived from the same structures the solver uses, so they never disagree.
 */
import { a as aPrep, capitalize, de, definite, en, indefinite, joinList } from '../i18n/grammar';
import { fill, getLang, hash, lt, t, tv } from '../i18n';
import type { Source } from './constraints';
import type { LogicStep } from './logic';
import { cellLabel, type Model } from './model';
import type { Theme } from './theme';
import type { Clue, Lang, PersonalRule, Puzzle, PuzzleRegion, ThingRef } from './types';

/** Spanish contractions after template filling: "de el" → "del", "a el" → "al". */
function contract(lang: Lang, s: string): string {
  if (lang !== 'es') return s;
  return s.replace(/\bde el\b/g, 'del').replace(/\ba el\b/g, 'al');
}

export function personName(theme: Theme, id: string): string {
  return theme.characters.get(id)?.name ?? id;
}

export interface RegionPhrases {
  /** Short label, e.g. "Cocina" or "Pam's". */
  name: string;
  /** Definite phrase, e.g. "la cocina", "Pam's". */
  def: string;
}

export function regionPhrases(theme: Theme, region: PuzzleRegion, lang: Lang = getLang()): RegionPhrases {
  const loc = theme.locations.get(region.location);
  if (region.label) {
    const label = lt(region.label, lang);
    return { name: label, def: label };
  }
  if (region.zone && loc) {
    const zone = loc.zones.find((z) => z.id === region.zone);
    if (zone) {
      const zn = lt(zone.name, lang);
      return { name: capitalize(zn), def: zone.def ? lt(zone.def, lang) : definite(lang, zn, zone.g) };
    }
  }
  if (!loc) return { name: region.location, def: region.location };
  return { name: loc.name, def: loc.def ? lt(loc.def, lang) : loc.name };
}

export function locationDef(theme: Theme, id: string, lang: Lang = getLang()): string {
  const loc = theme.locations.get(id);
  if (!loc) return id;
  return loc.def ? lt(loc.def, lang) : loc.name;
}

export interface ThingPhrases {
  name: string;
  thing: string;
  de: string;
  a: string;
  on: string;
}

/** Phrases for an object type, category or companion inside a puzzle. */
export function thingPhrases(theme: Theme, puzzle: Puzzle | null, ref: ThingRef, lang: Lang = getLang()): ThingPhrases {
  if (ref.companion) {
    const n = theme.companions.get(ref.companion)?.name ?? ref.companion;
    return { name: n, thing: n, de: de(lang, n), a: aPrep(lang, n), on: en(lang, n) };
  }
  if (ref.category) {
    const cat = theme.categories.get(ref.category);
    const n = cat ? lt(cat.name, lang) : ref.category;
    const on = cat?.on ? lt(cat.on, lang) : en(lang, n);
    return { name: n, thing: n, de: de(lang, n), a: aPrep(lang, n), on };
  }
  const obj = theme.objects.get(ref.object!);
  const n = obj ? lt(obj.name, lang) : ref.object!;
  const count = puzzle ? puzzle.objects.filter((o) => o.type === ref.object).length : 1;
  const thing = count === 1 ? definite(lang, n, obj?.g) : indefinite(lang, n, obj?.g);
  const on = obj?.on ? contract(lang, fill(lt(obj.on, lang), { x: thing })) : en(lang, thing);
  return { name: n, thing, de: de(lang, thing), a: aPrep(lang, thing), on };
}

function regionById(puzzle: Puzzle, id: string): PuzzleRegion {
  return puzzle.regions.find((r) => r.id === id) ?? { id, location: id };
}

function rowPhrase(N: number, index: number, lang: Lang) {
  if (index === 0) return t('row.first', {}, lang);
  if (index === N - 1) return t('row.last', {}, lang);
  return t('row.n', { n: index + 1 }, lang);
}

function colPhrase(N: number, index: number, lang: Lang) {
  if (index === 0) return t('col.first', {}, lang);
  if (index === N - 1) return t('col.last', {}, lang);
  return t('col.n', { n: String.fromCharCode(65 + index) }, lang);
}

/** Template key and parameters for a clue (shared by cheeky and formal text). */
function clueParams(theme: Theme, puzzle: Puzzle, clue: Clue, lang: Lang) {
  const name = (id: string) => personName(theme, id);
  const params: Record<string, string | number> = {};
  let key: string = `clue.${clue.type}`;
  let formalKey: string = `formal.${clue.type}`;
  switch (clue.type) {
    case 'inRegion':
    case 'notInRegion': {
      const rp = regionPhrases(theme, regionById(puzzle, clue.region), lang);
      Object.assign(params, {
        p: name(clue.person),
        region: rp.def,
        regionName: rp.name,
        enRegion: en(lang, rp.def),
        deRegion: de(lang, rp.def),
      });
      break;
    }
    case 'on':
    case 'notOn':
    case 'beside':
    case 'notBeside': {
      const tp = thingPhrases(theme, puzzle, clue, lang);
      Object.assign(params, { p: name(clue.person), thing: tp.thing, thingName: tp.name, deThing: tp.de, aThing: tp.a, onThing: tp.on });
      break;
    }
    case 'row':
      Object.assign(params, { p: name(clue.person), row: rowPhrase(puzzle.size, clue.index, lang), n: clue.index + 1 });
      break;
    case 'col':
      Object.assign(params, {
        p: name(clue.person),
        col: colPhrase(puzzle.size, clue.index, lang),
        n: String.fromCharCode(65 + clue.index),
      });
      break;
    case 'sameRegion':
    case 'notSameRegion':
      Object.assign(params, { a: name(clue.a), b: name(clue.b) });
      break;
    case 'direction': {
      const vertical = clue.dir === 'N' || clue.dir === 'S';
      const unitKey = vertical ? 'row' : 'col';
      Object.assign(params, {
        a: name(clue.a),
        b: name(clue.b),
        dir: t(`dir.${clue.dir}`, {}, lang),
        dirAdj: t(`dirAdj.${clue.dir}`, {}, lang),
        arrow: t(`arrow.${clue.dir}`, {}, lang),
        unit: t(`unit.${unitKey}`, {}, lang),
      });
      if (clue.distance) {
        params.dist =
          clue.distance === 1
            ? t(`dist.one.${unitKey}`, {}, lang)
            : t(`dist.many.${unitKey}`, { n: clue.distance }, lang);
        key = clue.distance === 1 ? 'clue.directionAdjacent' : 'clue.directionDistance';
        formalKey = 'formal.directionDistance';
      }
      break;
    }
    case 'alone':
      params.p = name(clue.person);
      break;
    case 'regionCount': {
      const rp = regionPhrases(theme, regionById(puzzle, clue.region), lang);
      Object.assign(params, {
        region: rp.def,
        regionName: rp.name,
        enRegion: en(lang, rp.def),
        EnRegion: capitalize(en(lang, rp.def)),
        n: clue.count,
      });
      key = clue.count === 0 ? 'clue.regionCount0' : clue.count === 1 ? 'clue.regionCount1' : 'clue.regionCountN';
      break;
    }
  }
  return { key, formalKey, params };
}

/** Cheeky clue sentence; the variant is stable per puzzle and clue position. */
export function clueText(theme: Theme, puzzle: Puzzle, clue: Clue, index: number, lang: Lang = getLang()): string {
  const { key, params } = clueParams(theme, puzzle, clue, lang);
  return contract(lang, tv(key, hash(`${puzzle.id}:${index}:${clue.type}`), params, lang));
}

/** Short unambiguous version of a clue. */
export function clueFormal(theme: Theme, puzzle: Puzzle, clue: Clue, lang: Lang = getLang()): string {
  const { formalKey, params } = clueParams(theme, puzzle, clue, lang);
  return contract(lang, t(formalKey, params, lang));
}

/** Formal description of a personal rule ("🌙 De noche: siempre en una discoteca"). */
export function ruleFormal(theme: Theme, rule: PersonalRule, lang: Lang = getLang()): string {
  const prefix = rule.when?.time ? t(`rule.when.${rule.when.time}`, {}, lang) : '';
  const params: Record<string, string> = {};
  switch (rule.type) {
    case 'alwaysInType':
      params.locType = t(`locType.${rule.locationType}`, {}, lang);
      break;
    case 'alwaysIn':
    case 'neverIn':
      params.loc = locationDef(theme, rule.location, lang);
      break;
    case 'sameRegionAs':
    case 'neverSameRegionAs':
      params.target =
        'companion' in rule && rule.companion
          ? theme.companions.get(rule.companion)?.name ?? rule.companion
          : personName(theme, (rule as { person: string }).person);
      break;
    case 'regionContainsCategory':
      params.category = thingPhrases(theme, null, { category: rule.category }, lang).thing;
      break;
    case 'alwaysOn':
    case 'alwaysBeside':
    case 'neverBeside': {
      if (rule.type === 'neverBeside' && rule.person) {
        const n = personName(theme, rule.person);
        params.deThing = de(lang, n);
        break;
      }
      const tp = thingPhrases(theme, null, rule, lang);
      params.onThing = tp.on;
      params.deThing = tp.de;
      break;
    }
  }
  const body = t(`rule.${rule.type}`, params, lang);
  return contract(lang, prefix ? prefix + body : capitalize(body));
}

/** Cheeky texts of a character's rules, de-duplicated. */
export function ruleTexts(theme: Theme, personId: string, lang: Lang = getLang()): string[] {
  const out: string[] = [];
  for (const r of theme.rulesOf(personId)) {
    const txt = lt(r.text, lang);
    if (txt && !out.includes(txt)) out.push(txt);
  }
  return out;
}

/** Replaces {victim}, {name:id} and {loc:id} placeholders in story text. */
export function storyText(theme: Theme, puzzle: Puzzle | null, text: string): string {
  return text
    .replace(/\{victim\}/g, puzzle ? personName(theme, puzzle.victim) : '')
    .replace(/\{name:([a-z0-9_]+)\}/g, (_, id) => personName(theme, id))
    .replace(/\{loc:([a-z0-9_]+)\}/g, (_, id) => locationDef(theme, id));
}

// ------------------------------------------------------------------ hint steps

function sourceText(m: Model, source: Source | undefined, lang: Lang): string {
  if (!source) return '';
  if (source.kind === 'game') return t('source.culprit', {}, lang);
  if (source.kind === 'clue') return t('source.clue', { n: source.index + 1 }, lang);
  return t('source.rule', { p: personName(m.theme, m.people[source.person]) }, lang);
}

function lineText(axis: 'row' | 'col', line: number, lang: Lang) {
  return t(`line.${axis}`, { n: axis === 'row' ? line + 1 : String.fromCharCode(65 + line) }, lang);
}

function linesText(axis: 'row' | 'col', lines: number[], lang: Lang) {
  const labels = lines.map((l) => (axis === 'row' ? String(l + 1) : String.fromCharCode(65 + l)));
  return t(`lines.${axis}`, { list: joinList(lang, labels) }, lang);
}

export function cellsText(m: Model, cells: number[], lang: Lang = getLang()): string {
  const uniq = [...new Set(cells)].sort((x, y) => x - y).map((c) => cellLabel(m.N, c));
  if (uniq.length <= 5) return joinList(lang, uniq);
  return joinList(lang, [...uniq.slice(0, 4), lang === 'es' ? `${uniq.length - 4} más` : `${uniq.length - 4} more`]);
}

/** Human explanation of a logic step. */
export function stepText(m: Model, step: LogicStep, lang: Lang = getLang()): string {
  const name = (p: number | undefined) => (p === undefined ? '' : personName(m.theme, m.people[p]));
  const regionDef = (r: number | undefined) =>
    r === undefined ? '' : regionPhrases(m.theme, m.puzzle.regions[r], lang).def;
  const elimCells = step.elim.map(([, c]) => c);
  switch (step.kind) {
    case 'unary': {
      const src = step.source!;
      const head =
        src.kind === 'clue'
          ? t('step.unary.clue', { n: src.index + 1, text: clueText(m.theme, m.puzzle, m.puzzle.clues[src.index], src.index, lang) }, lang)
          : src.kind === 'rule'
            ? t('step.unary.rule', {
                p: name(src.person),
                text: ruleFormal(m.theme, m.theme.rulesOf(m.people[src.person])[src.rule], lang),
              }, lang)
            : '';
      return `${head} ${t('step.unary.tail', { count: step.elim.length, p: name(step.person) }, lang)}`;
    }
    case 'place':
      return t('step.place', {
        p: name(step.person),
        cell: cellLabel(m.N, step.cell!),
        region: regionPhrases(m.theme, m.puzzle.regions[m.regionOf[step.cell!]], lang).name,
      }, lang);
    case 'lineSingle':
      return t('step.lineSingle', { p: name(step.person), line: lineText(step.axis!, step.line!, lang) }, lang);
    case 'lineCell': {
      const other = step.axis === 'row' ? 'col' : 'row';
      const ol = other === 'row' ? Math.floor(step.cell! / m.N) : step.cell! % m.N;
      return t('step.lineCell', {
        Line: capitalize(lineText(step.axis!, step.line!, lang)),
        cell: cellLabel(m.N, step.cell!),
        otherLine: lineText(other, ol, lang),
      }, lang);
    }
    case 'confined':
      return t('step.confined', { p: name(step.person), line: lineText(step.axis!, step.line!, lang) }, lang);
    case 'binary': {
      const other = step.persons?.find((p) => p !== step.person);
      return capitalize(
        t('step.binary', {
          source: sourceText(m, step.source, lang),
          other: name(other),
          p: name(step.person),
          cells: cellsText(m, elimCells, lang),
        }, lang),
      );
    }
    case 'count': {
      const enRegion = en(lang, regionDef(step.region));
      if (step.source?.kind === 'game') {
        const persons = joinList(lang, (step.persons ?? []).map((p) => name(p)));
        const elimPersons = new Set(step.elim.map(([p]) => p));
        if (elimPersons.size === 1 && elimPersons.has(0) && step.person === 0)
          return t('step.count.culprit.anchor', { enRegion }, lang);
        if (step.persons && step.persons.length) return t('step.count.culprit.full', { persons, enRegion }, lang);
        const only = joinList(lang, [...elimPersons].map((p) => name(p)));
        return t('step.count.culprit.only', { persons: only, enRegion }, lang);
      }
      const elimPersons = new Set(step.elim.map(([p]) => p));
      if (step.person !== undefined && elimPersons.size === 1 && elimPersons.has(step.person))
        return capitalize(t('step.count.anchor', { source: sourceText(m, step.source, lang), p: name(step.person), enRegion }, lang));
      return capitalize(t('step.count.generic', { source: sourceText(m, step.source, lang), enRegion, cells: cellsText(m, elimCells, lang) }, lang));
    }
    case 'hall':
      return t('step.hall', {
        persons: joinList(lang, (step.persons ?? []).map((p) => name(p))),
        lines: linesText(step.axis!, step.lines!, lang),
      }, lang);
    case 'fish': {
      const other = step.axis === 'row' ? 'col' : 'row';
      const ol = linesText(other, step.persons ?? [], lang);
      return t('step.fish', {
        Lines: capitalize(linesText(step.axis!, step.lines!, lang)),
        otherLines: ol,
        otherLinesDef: ol,
      }, lang);
    }
    case 'hypothesis': {
      const r = step.reason!;
      let reason = '';
      if (r.kind === 'empty') reason = t('reason.empty', { q: name(r.person) }, lang);
      else if (r.kind === 'line') reason = t('reason.line', { line: lineText(r.axis!, r.line!, lang) }, lang);
      else if (r.kind === 'count') reason = t('reason.count', { source: sourceText(m, r.source, lang) }, lang);
      else if (r.kind === 'binary') reason = t('reason.binary', { source: sourceText(m, r.source, lang) }, lang);
      else reason = t('reason.hall', {}, lang);
      return t('step.hypothesis', { p: name(step.person), cell: cellLabel(m.N, step.cell!), reason }, lang);
    }
  }
}
