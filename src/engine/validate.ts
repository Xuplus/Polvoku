import { clueHolds, cluePeople } from './clues';
import { compile } from './constraints';
import { buildModel, type Model } from './model';
import { activeRules, ruleHolds, ruleSatisfiable } from './rules';
import { culpritsOf, recordToPlacement, solve } from './solver';
import type { Theme } from './theme';
import type { Puzzle } from './types';

export interface Issue {
  level: 'error' | 'warning';
  code: string;
  message: string;
}

const err = (code: string, message: string): Issue => ({ level: 'error', code, message });
const warn = (code: string, message: string): Issue => ({ level: 'warning', code, message });

export function nightclubsIn(puzzle: Puzzle, theme: Theme): string[] {
  const ids = new Set<string>();
  for (const r of puzzle.regions) if (theme.locations.get(r.location)?.type === 'nightclub') ids.add(r.location);
  return [...ids];
}

/** Structural checks that don't need the solver. */
export function validateStructure(puzzle: Puzzle, theme: Theme): Issue[] {
  const issues: Issue[] = [];
  const N = puzzle.size;
  if (!Number.isInteger(N) || N < 4 || N > 9) {
    issues.push(err('size', `El tamaño debe estar entre 4 y 9 (es ${N}).`));
    return issues;
  }
  if (puzzle.timeOfDay !== 'dia' && puzzle.timeOfDay !== 'noche') issues.push(err('time', 'timeOfDay debe ser "dia" o "noche".'));
  // regions
  const regionIds = new Set<string>();
  for (const r of puzzle.regions) {
    if (r.id.length !== 1) issues.push(err('region-id', `El id de región "${r.id}" debe ser un único carácter.`));
    if (regionIds.has(r.id)) issues.push(err('region-dup', `Región repetida "${r.id}".`));
    regionIds.add(r.id);
    const loc = theme.locations.get(r.location);
    if (!loc) {
      issues.push(err('region-loc', `La región ${r.id} usa un lugar desconocido "${r.location}".`));
      continue;
    }
    if (r.zone && !loc.zones.some((z) => z.id === r.zone))
      issues.push(err('region-zone', `La región ${r.id} usa una zona desconocida "${r.location}/${r.zone}".`));
    if (!loc.times.includes(puzzle.timeOfDay))
      issues.push(err('time-loc', `${loc.name} no abre de ${puzzle.timeOfDay === 'dia' ? 'día' : 'noche'}.`));
    if (puzzle.scale === 'venue' && !r.zone) issues.push(err('scale', `Escala local: la región ${r.id} necesita una zona.`));
    if (puzzle.scale === 'town' && r.zone) issues.push(warn('scale', `Escala pueblo: la región ${r.id} no debería tener zona.`));
  }
  if (puzzle.scale === 'venue' && new Set(puzzle.regions.map((r) => r.location)).size > 1)
    issues.push(err('scale', 'Escala local: todas las regiones deben ser del mismo sitio.'));
  const regionLocs = new Set(puzzle.regions.map((r) => r.location));
  for (const l of puzzle.locations ?? []) if (!regionLocs.has(l)) issues.push(warn('locations', `"${l}" está en locations pero no en ninguna región.`));
  for (const l of regionLocs) if (!(puzzle.locations ?? []).includes(l)) issues.push(warn('locations', `Falta "${l}" en locations.`));
  const clubs = nightclubsIn(puzzle, theme);
  if (clubs.length > 1) issues.push(err('nightclubs', `Solo puede haber una discoteca por puzzle (hay ${clubs.length}).`));
  if (clubs.length && puzzle.timeOfDay !== 'noche') issues.push(err('nightclub-day', 'Las discotecas solo aparecen de noche.'));
  // grid
  if (!Array.isArray(puzzle.regionGrid) || puzzle.regionGrid.length !== N) {
    issues.push(err('grid', `regionGrid debe tener ${N} filas.`));
    return issues;
  }
  const used = new Set<string>();
  puzzle.regionGrid.forEach((row, r) => {
    if ([...row].length !== N) issues.push(err('grid', `La fila ${r + 1} de regionGrid debe tener ${N} celdas.`));
    for (const ch of row) {
      if (!regionIds.has(ch)) issues.push(err('grid', `La celda con "${ch}" en la fila ${r + 1} no tiene región.`));
      used.add(ch);
    }
  });
  for (const id of regionIds) if (!used.has(id)) issues.push(warn('region-unused', `La región ${id} no tiene celdas.`));
  if (issues.some((i) => i.level === 'error')) return issues;
  // contiguity
  for (const id of regionIds) {
    const cells: number[] = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (puzzle.regionGrid[r][c] === id) cells.push(r * N + c);
    if (!cells.length) continue;
    const seen = new Set([cells[0]]);
    const stack = [cells[0]];
    while (stack.length) {
      const x = stack.pop()!;
      const r = Math.floor(x / N), c = x % N;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue;
        const y = rr * N + cc;
        if (!seen.has(y) && puzzle.regionGrid[rr][cc] === id) { seen.add(y); stack.push(y); }
      }
    }
    if (seen.size !== cells.length) issues.push(warn('region-split', `La región ${id} está partida en trozos.`));
  }
  // objects
  const occupied = new Map<number, number>();
  puzzle.objects.forEach((o, i) => {
    if (!theme.objects.has(o.type)) issues.push(err('object', `Objeto desconocido "${o.type}".`));
    if (!o.cells.length) issues.push(err('object', `El objeto ${o.type} no ocupa ninguna celda.`));
    const regs = new Set<string>();
    for (const [r, c] of o.cells) {
      if (r < 0 || c < 0 || r >= N || c >= N) { issues.push(err('object', `${o.type} se sale del plano.`)); continue; }
      const cell = r * N + c;
      if (occupied.has(cell)) issues.push(err('object-overlap', `Dos objetos en la misma celda (${o.type}).`));
      occupied.set(cell, i);
      regs.add(puzzle.regionGrid[r][c]);
    }
    if (regs.size > 1) issues.push(err('object-region', `${o.type} ocupa varias regiones.`));
  });
  // companions
  const compCells = new Set<number>();
  for (const comp of puzzle.companions) {
    if (!theme.companions.has(comp.id)) { issues.push(err('companion', `Compañero desconocido "${comp.id}".`)); continue; }
    const [r, c] = comp.cell;
    if (r < 0 || c < 0 || r >= N || c >= N) { issues.push(err('companion', `${comp.id} se sale del plano.`)); continue; }
    const cell = r * N + c;
    if (compCells.has(cell)) issues.push(err('companion', 'Dos compañeros en la misma celda.'));
    compCells.add(cell);
    const oi = occupied.get(cell);
    if (oi !== undefined && !theme.objects.get(puzzle.objects[oi].type)?.occupiable)
      issues.push(err('companion', `${comp.id} está encima de un objeto bloqueante.`));
  }
  // people
  if (!theme.isVictim(puzzle.victim)) issues.push(err('victim', `"${puzzle.victim}" no está en victims.json.`));
  const friendSet = new Set(puzzle.friends);
  if (friendSet.size !== puzzle.friends.length) issues.push(err('friends', 'Hay amigos repetidos.'));
  for (const f of puzzle.friends) if (!theme.castIds.includes(f)) issues.push(err('friends', `"${f}" no está en cast.json.`));
  if (puzzle.friends.length !== N - 1) issues.push(err('friends', `Hacen falta ${N - 1} amigos (hay ${puzzle.friends.length}).`));
  for (const f of puzzle.friends)
    for (const comp of theme.companionsOf(f))
      if (!puzzle.companions.some((c) => c.id === comp.id)) issues.push(warn('companion-missing', `${comp.name} debería estar en el plano porque sale su dueño.`));
  // clues
  const people = new Set([puzzle.victim, ...puzzle.friends]);
  puzzle.clues.forEach((clue, i) => {
    for (const p of cluePeople(clue)) if (!people.has(p)) issues.push(err('clue', `La pista ${i + 1} menciona a "${p}", que no está.`));
    if ((clue.type === 'inRegion' || clue.type === 'notInRegion' || clue.type === 'regionCount') && !regionIds.has(clue.region))
      issues.push(err('clue', `La pista ${i + 1} usa una región desconocida.`));
    if ('object' in clue && clue.object && !theme.objects.has(clue.object)) issues.push(err('clue', `La pista ${i + 1} usa un objeto desconocido.`));
    if ('category' in clue && clue.category && !theme.categories.has(clue.category)) issues.push(err('clue', `La pista ${i + 1} usa una categoría desconocida.`));
    if ((clue.type === 'row' || clue.type === 'col') && (clue.index < 0 || clue.index >= N)) issues.push(err('clue', `La pista ${i + 1} usa una fila/columna fuera del plano.`));
  });
  return issues;
}

/** Personal-rule satisfiability warnings (rules that can't hold in this layout). */
export function ruleIssues(m: Model): Issue[] {
  const issues: Issue[] = [];
  m.people.forEach((id) => {
    for (const { rule } of activeRules(m.theme, id, m.time)) {
      if (!ruleSatisfiable(m, rule)) {
        const name = m.theme.characters.get(id)?.name ?? id;
        issues.push(err('rule-unsat', `La regla de ${name} (${rule.type}) no se puede cumplir aquí.`));
      }
    }
  });
  return issues;
}

export interface VerifyResult {
  issues: Issue[];
  model?: Model;
  solutionCount?: number;
  culprits?: string[];
}

/** Full verification used by CI: unique solution, true clues, rules, single culprit. */
export function verifyPuzzle(puzzle: Puzzle, theme: Theme): VerifyResult {
  const issues = validateStructure(puzzle, theme);
  if (issues.some((i) => i.level === 'error')) return { issues };
  let m: Model;
  try {
    m = buildModel(puzzle, theme);
  } catch (e) {
    issues.push(err('model', (e as Error).message));
    return { issues };
  }
  issues.push(...ruleIssues(m));
  const cs = compile(m);
  const res = solve(m, cs, { limit: 2 });
  if (res.count !== 1) issues.push(err('solutions', `El puzzle tiene ${res.count === 0 ? '0' : '2 o más'} soluciones (debe tener 1).`));
  const pos = recordToPlacement(m, puzzle.solution ?? {});
  if ([...pos].some((c) => c < 0)) {
    issues.push(err('solution-missing', 'La solución guardada está incompleta.'));
    return { issues, model: m, solutionCount: res.count };
  }
  if (res.count === 1 && [...res.solutions[0]].some((c, i) => c !== pos[i]))
    issues.push(err('solution-mismatch', 'La solución guardada no coincide con la única solución.'));
  const N = m.N;
  const rows = new Set([...pos].map((c) => Math.floor(c / N)));
  const cols = new Set([...pos].map((c) => c % N));
  if (rows.size !== m.people.length || cols.size !== m.people.length) issues.push(err('solution-perm', 'La solución repite fila o columna.'));
  for (let p = 0; p < m.people.length; p++) if (m.blocked[pos[p]]) issues.push(err('solution-blocked', `${m.people[p]} está en una celda bloqueada.`));
  puzzle.clues.forEach((clue, i) => {
    if (!clueHolds(m, clue, pos)) issues.push(err('clue-false', `La pista ${i + 1} (${clue.type}) es falsa en la solución.`));
  });
  m.people.forEach((id, p) => {
    for (const { rule } of activeRules(theme, id, m.time))
      if (!ruleHolds(m, rule, p, pos)) issues.push(err('rule-violated', `La solución viola la regla de ${id} (${rule.type}).`));
  });
  const culprits = culpritsOf(m, pos);
  if (culprits.length !== 1) issues.push(err('culprit', `Hay ${culprits.length} amigos con la víctima (debe haber 1).`));
  else if (puzzle.culprit && culprits[0] !== puzzle.culprit) issues.push(err('culprit', `El culpable guardado (${puzzle.culprit}) no coincide (${culprits[0]}).`));
  return { issues, model: m, solutionCount: res.count, culprits };
}
