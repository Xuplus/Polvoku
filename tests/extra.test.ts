import { beforeEach, describe, expect, it } from 'vitest';
import { defaultTheme } from '../src/engine/defaultTheme';
import { buildExtra, dailyDifficulty, dailyId, extraSpec, localDate, randomId } from '../src/engine/extra';
import { buildModel } from '../src/engine/model';
import { personName } from '../src/engine/text';
import { verifyPuzzle } from '../src/engine/validate';
import { bestDailyStreak, cachedDaily, dailyStreak, loadExtraStats, recordDaily, recordEndless, storeDaily } from '../src/storage/extra';
import { MemoryKV, setBackend } from '../src/storage/storage';
import { lt } from '../src/i18n';

const theme = defaultTheme();

describe('generated cases', () => {
  it('maps weekdays to difficulty (Mon/Tue easy … Sun expert)', () => {
    expect(dailyDifficulty('2026-12-07')).toBe('easy'); // Monday
    expect(dailyDifficulty('2026-12-09')).toBe('medium'); // Wednesday
    expect(dailyDifficulty('2026-12-11')).toBe('hard'); // Friday
    expect(dailyDifficulty('2026-12-13')).toBe('expert'); // Sunday
    expect(dailyId('2026-12-11')).toBe('d20261211');
    expect(localDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('is reproducible: same seed, same case (the daily is the same for everyone)', () => {
    const a = buildExtra(theme, 'daily', 'd1', 'medium', 12345);
    const b = buildExtra(theme, 'daily', 'd1', 'medium', 12345);
    expect(a).not.toBeNull();
    expect(JSON.stringify(a!.puzzle)).toBe(JSON.stringify(b!.puzzle));
  });

  it.each(['easy', 'medium', 'hard'] as const)('builds valid %s cases that follow the game rules', (d) => {
    for (const seed of [1, 2, 3]) {
      const res = buildExtra(theme, 'random', randomId(d, seed), d, seed);
      expect(res, `${d} seed ${seed}`).not.toBeNull();
      const p = res!.puzzle;
      expect(p.difficulty).toBe(d);
      const errors = verifyPuzzle(p, theme).issues.filter((i) => i.level === 'error');
      expect(errors, errors.map((e) => e.message).join('; ')).toEqual([]);
      expect(p.friends.some((f) => theme.isLegendary(f))).toBe(false);
      // intros never name the culprit
      const m = buildModel(p, theme);
      const intro = lt(p.intro, 'es');
      expect(intro).not.toContain(personName(m.theme, p.culprit));
      expect(intro).not.toContain(`{name:${p.culprit}}`);
    }
  }, 60_000);

  it('plans keep nightclubs to one, at night only', () => {
    for (let seed = 0; seed < 200; seed++) {
      const spec = extraSpec(theme, 'x', 'hard', seed);
      if (!spec) continue;
      const clubs = spec.locations.filter((l) => theme.location(l).type === 'nightclub');
      expect(clubs.length).toBeLessThanOrEqual(1);
      if (clubs.length) expect(spec.time).toBe('noche');
      for (const l of spec.locations) expect(theme.location(l).times).toContain(spec.time);
    }
  });
});

describe('generated cases storage', () => {
  beforeEach(() => setBackend(new MemoryKV()));

  it('keeps only the last week of daily cases', () => {
    const p = buildExtra(theme, 'daily', 'd', 'easy', 7)!.puzzle;
    for (let d = 1; d <= 10; d++) storeDaily(`2026-12-${String(d).padStart(2, '0')}`, p);
    expect(cachedDaily('2026-12-01')).toBeNull();
    expect(cachedDaily('2026-12-10')).not.toBeNull();
    expect(cachedDaily('2026-12-04')).not.toBeNull();
  });

  it('counts daily streaks across month ends and ignores replays', () => {
    recordDaily('2026-11-29', { ms: 1, hints: 0, wrong: 0 });
    recordDaily('2026-11-30', { ms: 1, hints: 0, wrong: 0 });
    recordDaily('2026-12-01', { ms: 5, hints: 0, wrong: 0 });
    recordDaily('2026-12-01', { ms: 2, hints: 0, wrong: 0 }); // replay: first result stays
    expect(loadExtraStats().daily['2026-12-01'].ms).toBe(5);
    expect(dailyStreak('2026-12-01')).toBe(3);
    expect(dailyStreak('2026-12-02')).toBe(3); // today still open
    expect(dailyStreak('2026-12-03')).toBe(0); // missed yesterday
    recordDaily('2026-12-05', { ms: 1, hints: 0, wrong: 0 });
    expect(bestDailyStreak()).toBe(3);
  });

  it('tracks endless results per difficulty', () => {
    recordEndless('hard', 90_000, true);
    const s = recordEndless('hard', 60_000, false);
    expect(s).toEqual({ solved: 2, clean: 1, bestMs: 60_000 });
  });
});
