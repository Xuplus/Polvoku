import { localDate } from '../../engine/daily';
import { t } from '../../i18n';
import { bestDailyStreak, dailyStreak, loadExtraStats } from '../../storage/extra';
import { loadAchievements, loadProgress } from '../../storage/progress';
import { ACHIEVEMENTS } from '../achievements';
import { Screen } from '../components/Screen';
import { puzzleIndex } from '../data';
import { formatDay, formatTime } from '../format';

/** The last seven days, oldest first, as YYYY-MM-DD. */
function lastWeek(today: string): string[] {
  const [y, m, d] = today.split('-').map(Number);
  return Array.from({ length: 7 }, (_, i) => localDate(new Date(y, m - 1, d - 6 + i)));
}

export function Achievements() {
  const got = loadAchievements();
  const progress = loadProgress();
  const n = ACHIEVEMENTS.filter((a) => got[a.id]).length;
  const pct = Math.round((n / ACHIEVEMENTS.length) * 100);
  const done = Object.values(progress.completed);
  const clean = done.filter((c) => c.clean).length;
  const best = done.length ? Math.min(...done.map((c) => c.bestMs)) : null;
  const avg = done.length ? done.reduce((s, c) => s + c.bestMs, 0) / done.length : null;
  // newest unlocks first, then locked ones in definition order
  const extra = loadExtraStats();
  const today = localDate();
  const streak = dailyStreak(today, extra);
  const bestStreak = bestDailyStreak(extra);
  const dailyDays = Object.keys(extra.daily).length;
  const endless = Object.values(extra.endless).reduce((n, e) => n + (e?.solved ?? 0), 0);
  const sorted = [...ACHIEVEMENTS].sort((a, b) => (got[b.id] ?? 0) - (got[a.id] ?? 0));
  return (
    <Screen title={t('ach.title')} large tabbed scrollKey="logros">
      <div class="content">
        <div class="ach-summary">
          <div class="ach-ring" style={{ '--p': pct } as Record<string, number>}>
            <span>{n}</span>
          </div>
          <div class="ach-summary-text">
            <b>{t('ach.summary', { n, total: ACHIEVEMENTS.length })}</b>
            <span>{n === ACHIEVEMENTS.length ? t('ach.allDone') : t('ach.keepGoing')}</span>
          </div>
        </div>

        <h3 class="list-header">{t('stats.title')}</h3>
        <div class="stats-grid">
          <div class="stat-tile">
            <b>
              {done.length}/{puzzleIndex.puzzles.length}
            </b>
            <span>{t('stats.solved')}</span>
          </div>
          <div class="stat-tile">
            <b>{clean}</b>
            <span>{t('stats.clean')}</span>
          </div>
          <div class="stat-tile">
            <b>{best !== null ? formatTime(best) : '—'}</b>
            <span>{t('stats.best')}</span>
          </div>
          <div class="stat-tile">
            <b>{avg !== null ? formatTime(avg) : '—'}</b>
            <span>{t('stats.avg')}</span>
          </div>
          <div class="stat-tile">
            <b>{progress.hintsUsed}</b>
            <span>{t('stats.hints')}</span>
          </div>
          <div class="stat-tile">
            <b>{progress.wrongAccusations}</b>
            <span>{t('stats.wrong')}</span>
          </div>
        </div>

        <h3 class="list-header">{t('daily.title')}</h3>
        <div class="week-card">
          <div class="week-strip">
            {lastWeek(today).map((d) => (
              <div key={d} class={`week-day ${extra.daily[d] ? 'is-done' : ''} ${d === today ? 'is-today' : ''}`}>
                <span class="week-label">{formatDay(d, { weekday: 'narrow' })}</span>
                <span class="week-dot">{extra.daily[d] ? '🔥' : ''}</span>
              </div>
            ))}
          </div>
          <div class="stats-grid">
            <div class="stat-tile">
              <b>{streak}</b>
              <span>{t('stats.streak')}</span>
            </div>
            <div class="stat-tile">
              <b>{bestStreak}</b>
              <span>{t('stats.bestStreak')}</span>
            </div>
            <div class="stat-tile">
              <b>{dailyDays}</b>
              <span>{t('stats.dailyDays')}</span>
            </div>
            <div class="stat-tile">
              <b>{endless}</b>
              <span>{t('stats.endless')}</span>
            </div>
          </div>
        </div>

        <h3 class="list-header">{t('ach.title')}</h3>
        <div class="list-group">
          {sorted.map((a) => {
            const unlocked = !!got[a.id];
            const hidden = a.secret && !unlocked;
            return (
              <div key={a.id} class={`list-row ${unlocked ? 'ach-on' : 'ach-off'}`}>
                <span class="ach-icon emoji">{hidden ? '🔒' : a.icon}</span>
                <span class="list-label">
                  {hidden ? t('ach.hidden') : a.title}
                  <small>{hidden ? '???' : a.desc}</small>
                </span>
                {unlocked && <span class="ach-date">{new Date(got[a.id]).toLocaleDateString()}</span>}
              </div>
            );
          })}
        </div>
      </div>
    </Screen>
  );
}
