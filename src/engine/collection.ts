import type { Theme } from './theme';
import type { Puzzle, PuzzleIndex } from './types';
import { verifyPuzzle, type Issue } from './validate';

export const LEGENDARY_RULES = {
  /** Minimum and maximum puzzles a legendary character appears in. */
  minAppearances: 2,
  maxAppearances: 3,
  /** Never within the first N puzzles of the index. */
  notBefore: 10,
  /** Maximum times a legendary character can be the culprit. */
  maxCulprit: 1,
};

export interface CollectionReport {
  perPuzzle: Map<string, Issue[]>;
  global: Issue[];
}

/** Validates every puzzle plus collection-wide rules (legendary limits, index consistency). */
export function verifyCollection(index: PuzzleIndex, puzzles: Puzzle[], theme: Theme): CollectionReport {
  const perPuzzle = new Map<string, Issue[]>();
  const global: Issue[] = [];
  const byId = new Map(puzzles.map((p) => [p.id, p]));
  const seen = new Set<string>();
  for (const e of index.puzzles) {
    if (seen.has(e.id)) global.push({ level: 'error', code: 'index-dup', message: `Id repetido en index.json: ${e.id}` });
    seen.add(e.id);
    const p = byId.get(e.id);
    if (!p) {
      global.push({ level: 'error', code: 'index-missing', message: `index.json apunta a ${e.id} pero no existe el fichero.` });
      continue;
    }
    if (p.difficulty !== e.difficulty || p.size !== e.size)
      global.push({ level: 'error', code: 'index-stale', message: `index.json no coincide con ${e.id} (dificultad/tamaño).` });
    perPuzzle.set(p.id, verifyPuzzle(p, theme).issues);
  }
  for (const p of puzzles)
    if (!seen.has(p.id)) global.push({ level: 'warning', code: 'index-orphan', message: `${p.id} no está en index.json.` });

  const legendary = theme.data.cast.filter((c) => c.rarity === 'legendary').map((c) => c.id);
  for (const id of legendary) {
    const appearances: number[] = [];
    let culprit = 0;
    index.puzzles.forEach((e, i) => {
      const p = byId.get(e.id);
      if (!p) return;
      if (p.friends.includes(id)) appearances.push(i);
      if (p.culprit === id) culprit++;
    });
    const name = theme.characters.get(id)?.name ?? id;
    const L = LEGENDARY_RULES;
    if (appearances.length < L.minAppearances || appearances.length > L.maxAppearances)
      global.push({
        level: 'error',
        code: 'legendary-count',
        message: `${name} aparece en ${appearances.length} casos (debe estar entre ${L.minAppearances} y ${L.maxAppearances}).`,
      });
    const early = appearances.filter((i) => i < L.notBefore);
    if (early.length)
      global.push({ level: 'error', code: 'legendary-early', message: `${name} no puede salir en los ${L.notBefore} primeros casos (sale en el ${early[0] + 1}).` });
    if (culprit > L.maxCulprit)
      global.push({ level: 'error', code: 'legendary-culprit', message: `${name} es culpable ${culprit} veces (máximo ${L.maxCulprit}).` });
  }
  return { perPuzzle, global };
}

export function reportHasErrors(r: CollectionReport): boolean {
  if (r.global.some((i) => i.level === 'error')) return true;
  for (const issues of r.perPuzzle.values()) if (issues.some((i) => i.level === 'error')) return true;
  return false;
}
