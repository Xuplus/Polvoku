/**
 * Validates theme config and every puzzle against the CURRENT config.
 * Usage: npm run validate
 */
import { reportHasErrors, verifyCollection } from '../src/engine/collection';
import { Theme, validateTheme } from '../src/engine/theme';
import { loadIndex, loadPuzzles, loadThemeData } from './load';

const data = loadThemeData();
const themeErrors = validateTheme(data);
if (themeErrors.length) {
  console.error('❌ Errores en theme/*.json:');
  for (const e of themeErrors) console.error('  -', e);
  process.exit(1);
}
const theme = new Theme(data);
const index = loadIndex();
const puzzles = loadPuzzles();
const report = verifyCollection(index, puzzles, theme);
let warnings = 0;
for (const [id, issues] of report.perPuzzle) {
  const errs = issues.filter((i) => i.level === 'error');
  warnings += issues.length - errs.length;
  if (errs.length) {
    console.error(`❌ ${id}`);
    for (const e of errs) console.error(`   - ${e.message}`);
  }
}
for (const g of report.global) (g.level === 'error' ? console.error : console.warn)(`${g.level === 'error' ? '❌' : '⚠️'} ${g.message}`);
if (reportHasErrors(report)) {
  console.error('\nHay casos inválidos con la config actual. Regenera con: npm run generate -- --only-invalid');
  process.exit(1);
}
console.log(`✅ ${report.perPuzzle.size} casos válidos (${warnings} avisos).`);
