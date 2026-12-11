/**
 * Generates the published cases from scripts/plan.ts (seeded and reproducible).
 *
 *   npm run generate                      # all 40
 *   npm run generate -- --only-invalid    # only cases that fail with the current theme/
 *   npm run generate -- --only p07,p12    # specific cases
 *   npm run generate -- --seed 42         # another base seed (changes every case)
 *
 * Writes puzzles/pNN.json, puzzles/index.json and puzzles/distribution.md.
 * Never writes a case that fails verifyPuzzle.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { reportHasErrors, verifyCollection } from '../src/engine/collection';
import { difficultyForTier } from '../src/engine/logic';
import { mulberry32 } from '../src/engine/random';
import { Theme, validateTheme } from '../src/engine/theme';
import type { ClueType, Puzzle, PuzzleIndex } from '../src/engine/types';
import { CLUE_TYPES } from '../src/engine/types';
import { verifyPuzzle } from '../src/engine/validate';
import { hash } from '../src/i18n';
import { castFits, generateCase, type CaseSpec, type GenContext } from '../src/engine/genlib';
import { loadPuzzles, loadThemeData, PUZZLE_DIR } from './load';
import { BASE_TYPES, PLAN } from './plan';

const DEFAULT_SEED = 1717;

function args() {
  const a = process.argv.slice(2);
  const get = (name: string) => {
    const i = a.indexOf(name);
    return i >= 0 ? a[i + 1] : undefined;
  };
  return {
    onlyInvalid: a.includes('--only-invalid'),
    only: get('--only')?.split(',').map((s) => s.trim()),
    seed: Number(get('--seed') ?? DEFAULT_SEED),
    attempts: Number(get('--attempts') ?? 600),
  };
}

/** Compact JSON: 2-space indent but [r, c] cells and short arrays on one line. */
export function formatJson(value: unknown): string {
  return (
    JSON.stringify(value, null, 2)
      .replace(/\[\s+(-?\d+),\s+(-?\d+)\s+\]/g, '[$1, $2]')
      .replace(/\[\s+((?:\[-?\d+, -?\d+\],?\s*)+)\]/g, (_, inner: string) => `[${inner.replace(/\s+/g, ' ').trim()}]`) + '\n'
  );
}

/** Keeps the plan working when theme/ changes: swaps ids that no longer exist. */
function resolveSpec(spec: CaseSpec, theme: Theme, used: Map<string, number>): CaseSpec {
  const has = (id: string) => theme.castIds.includes(id);
  let culprit = spec.culprit;
  if (!has(culprit)) {
    const options = theme.castIds
      .filter((id) => !theme.isLegendary(id) && castFits(theme, id, spec))
      .sort((a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0));
    culprit = options[0];
  }
  const victim = theme.isVictim(spec.victim) ? spec.victim : theme.victimIds[hash(spec.id) % theme.victimIds.length];
  const featuring = (spec.featuring ?? []).filter(has);
  const locations = spec.locations.filter((l) => theme.locations.has(l));
  return { ...spec, culprit, victim, featuring, locations };
}

function main() {
  const opt = args();
  const data = loadThemeData();
  const themeErrors = validateTheme(data);
  if (themeErrors.length) {
    console.error('❌ theme/ tiene errores:\n' + themeErrors.map((e) => '  - ' + e).join('\n'));
    process.exit(1);
  }
  const theme = new Theme(data);
  if (!existsSync(PUZZLE_DIR)) mkdirSync(PUZZLE_DIR, { recursive: true });
  const existing = new Map(loadPuzzles().map((p) => [p.id, p]));

  // when each character / clue type first shows up in the plan
  const introducedAt = new Map<string, number>();
  PLAN.forEach((s, i) => s.introduces && !introducedAt.has(s.introduces) && introducedAt.set(s.introduces, i));

  const appearances = new Map<string, number>();
  const culpritCount = new Map<string, number>();
  const out: Puzzle[] = [];
  const log: string[] = [];
  let failed = 0;

  PLAN.forEach((raw, i) => {
    const spec = resolveSpec(raw, theme, culpritCount);
    const types: ClueType[] = CLUE_TYPES.filter(
      (t) => BASE_TYPES.includes(t) || (introducedAt.has(t) && introducedAt.get(t)! <= i),
    );
    const pool = theme.castIds.filter((id) => !introducedAt.has(id) || introducedAt.get(id)! <= i);

    const prev = existing.get(spec.id);
    let keep = false;
    if (prev && !opt.only?.length && opt.onlyInvalid)
      keep = !verifyPuzzle(prev, theme).issues.some((x) => x.level === 'error');
    if (prev && opt.only?.length && !opt.only.includes(spec.id)) keep = true;

    let puzzle: Puzzle | null = keep ? prev! : null;
    if (!puzzle) {
      const ctx: GenContext = { theme, types, pool, appearances };
      const t0 = Date.now();
      const res = generateCase(ctx, spec, (n) => mulberry32(hash(`${opt.seed}:${spec.id}:${n}`)), opt.attempts);
      if (!res) {
        console.error(`❌ ${spec.id}: no he podido generarlo.`);
        failed++;
        if (prev) puzzle = prev;
      } else {
        const issues = verifyPuzzle(res.puzzle, theme).issues.filter((x) => x.level === 'error');
        if (issues.length) {
          console.error(`❌ ${spec.id}: generado pero no pasa la verificación: ${issues.map((x) => x.message).join('; ')}`);
          failed++;
        } else {
          puzzle = res.puzzle;
          const rated = difficultyForTier(res.rating.tier);
          const note = res.exact ? '' : ` ⚠️ nivel ${res.rating.tier} (${rated}) fuera del objetivo`;
          console.log(`✅ ${spec.id} ${spec.difficulty} ${spec.size}×${spec.size} · ${res.puzzle.clues.length} pistas · nivel ${res.rating.tier} · ${res.attempts} intentos · ${Date.now() - t0} ms${note}`);
          if (!res.exact) log.push(`${spec.id}: nivel ${res.rating.tier} (objetivo ${spec.difficulty})`);
          writeFileSync(join(PUZZLE_DIR, `${spec.id}.json`), formatJson(puzzle));
        }
      }
    } else console.log(`·  ${spec.id} se mantiene`);
    if (puzzle) {
      out.push(puzzle);
      for (const f of puzzle.friends) appearances.set(f, (appearances.get(f) ?? 0) + 1);
      culpritCount.set(puzzle.culprit, (culpritCount.get(puzzle.culprit) ?? 0) + 1);
    }
  });

  const index: PuzzleIndex = {
    version: 1,
    puzzles: out.map((p) => ({
      id: p.id,
      file: `${p.id}.json`,
      title: p.title,
      difficulty: p.difficulty,
      size: p.size,
      timeOfDay: p.timeOfDay,
      scale: p.scale,
      locations: p.locations,
      ...(p.friends.some((f) => theme.isLegendary(f)) ? { legendary: true } : {}),
    })),
  };
  writeFileSync(join(PUZZLE_DIR, 'index.json'), formatJson(index));
  writeFileSync(join(PUZZLE_DIR, 'distribution.md'), distribution(out, theme, log));

  const report = verifyCollection(index, out, theme);
  for (const g of report.global) console.error(`${g.level === 'error' ? '❌' : '⚠️'} ${g.message}`);
  if (failed || reportHasErrors(report)) process.exit(1);
  console.log(`\n${out.length} casos listos. Reparto en puzzles/distribution.md`);
}

function distribution(puzzles: Puzzle[], theme: Theme, log: string[]): string {
  const name = (id: string) => theme.characters.get(id)?.name ?? id;
  const lines: string[] = [];
  lines.push('# Reparto de los casos', '', '_Generado por `npm run generate`. No editar a mano._', '');
  lines.push('| Caso | Título | Dificultad | Nivel | Tamaño | Hora | Escala | Sitios | Víctima | Culpable | Pistas |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const p of puzzles) {
    const title = typeof p.title === 'string' ? p.title : p.title.es ?? '';
    lines.push(
      `| ${p.id} | ${title} | ${p.difficulty} | ${p.rating?.tier ?? '?'} | ${p.size}×${p.size} | ${p.timeOfDay} | ${p.scale} | ${p.locations.map((l) => theme.locations.get(l)?.name ?? l).join(', ')} | ${name(p.victim)} | ${name(p.culprit)} | ${p.clues.length} |`,
    );
  }
  const count = (f: (p: Puzzle) => string[]) => {
    const m = new Map<string, number>();
    for (const p of puzzles) for (const k of f(p)) m.set(k, (m.get(k) ?? 0) + 1);
    return m;
  };
  const appear = count((p) => p.friends);
  const culprit = count((p) => [p.culprit]);
  const victims = count((p) => [p.victim]);
  const locs = count((p) => p.locations);
  const diffs = count((p) => [p.difficulty]);
  lines.push('', '## Amigos', '', '| Amigo | Sale en | Culpable |', '|---|---|---|');
  const warnings: string[] = [];
  for (const c of theme.data.cast) {
    const a = appear.get(c.id) ?? 0, k = culprit.get(c.id) ?? 0;
    lines.push(`| ${c.emoji} ${c.name}${c.rarity === 'legendary' ? ' (legendario)' : ''} | ${a} | ${k} |`);
    if (c.rarity !== 'legendary' && k < 2) warnings.push(`${c.name} es culpable solo ${k} veces (mínimo 2).`);
  }
  lines.push('', '## Víctimas', '', '| Víctima | Casos |', '|---|---|');
  for (const v of theme.data.victims) lines.push(`| ${v.emoji} ${v.name} | ${victims.get(v.id) ?? 0} |`);
  lines.push('', '## Sitios', '', '| Sitio | Casos |', '|---|---|');
  for (const l of theme.data.locations) lines.push(`| ${l.emoji} ${l.name} | ${locs.get(l.id) ?? 0} |`);
  lines.push('', '## Dificultad', '');
  for (const d of ['easy', 'medium', 'hard', 'expert']) lines.push(`- ${d}: ${diffs.get(d) ?? 0}`);
  const legendary = theme.data.cast.filter((c) => c.rarity === 'legendary');
  if (legendary.length) {
    lines.push('', '## Legendarios', '');
    for (const c of legendary)
      lines.push(`- ${c.name}: ${puzzles.filter((p) => p.friends.includes(c.id)).map((p) => p.id + (p.culprit === c.id ? ' (culpable)' : '')).join(', ') || '—'}`);
  }
  if (warnings.length || log.length) {
    lines.push('', '## Avisos', '');
    for (const w of [...warnings, ...log]) lines.push(`- ${w}`);
  }
  return lines.join('\n') + '\n';
}

main();
