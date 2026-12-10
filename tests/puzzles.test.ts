/**
 * CI gate for the published cases, checked against the CURRENT theme/ on disk.
 * Fails on: ≠1 solution, ≠1 culprit, a false clue, a broken personal rule,
 * more than one nightclub, broken legendary limits, or leftover text placeholders.
 * If it fails after editing theme/: npm run generate -- --only-invalid
 */
import { describe, expect, it } from 'vitest';
import { verifyCollection } from '../src/engine/collection';
import { buildModel } from '../src/engine/model';
import { Theme } from '../src/engine/theme';
import { clueText, storyText } from '../src/engine/text';
import { nightclubsIn } from '../src/engine/validate';
import { lt } from '../src/i18n';
import { loadIndex, loadPuzzles, loadThemeData } from '../scripts/load';

const theme = new Theme(loadThemeData());
const index = loadIndex();
const puzzles = loadPuzzles();
const report = verifyCollection(index, puzzles, theme);

describe('published cases', () => {
  it('the collection is consistent (index, legendary limits)', () => {
    expect(report.global.filter((i) => i.level === 'error').map((i) => i.message)).toEqual([]);
  });

  for (const p of puzzles) {
    describe(p.id, () => {
      it('is valid with the current config', () => {
        const errors = (report.perPuzzle.get(p.id) ?? []).filter((i) => i.level === 'error').map((i) => i.message);
        expect(errors).toEqual([]);
      });

      it('respects the nightclub rule', () => {
        const clubs = nightclubsIn(p, theme);
        expect(clubs.length).toBeLessThanOrEqual(1);
        if (clubs.length) expect(p.timeOfDay).toBe('noche');
      });

      it('renders all its text', () => {
        buildModel(p, theme);
        const texts = [lt(p.title), storyText(theme, p, lt(p.intro)), ...p.clues.map((c, i) => clueText(theme, p, c, i))];
        for (const s of texts) {
          expect(s.length).toBeGreaterThan(0);
          expect(s).not.toMatch(/\{[a-zA-Z:]+\}/);
        }
      });

      it('does not spoil the culprit in the intro', () => {
        if (theme.isLegendary(p.culprit)) return; // legendary endings are allowed to tease
        expect(lt(p.intro)).not.toContain(`{name:${p.culprit}}`);
        expect(storyText(theme, p, lt(p.intro))).not.toContain(theme.character(p.culprit).name);
      });
    });
  }
});
