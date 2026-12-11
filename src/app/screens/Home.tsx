import { useEffect, useState } from 'preact/hooks';
import { defaultTheme } from '../../engine/defaultTheme';
import { dailyDifficulty, localDate } from '../../engine/daily';
import { DIFFICULTIES } from '../../engine/types';
import { lt, t } from '../../i18n';
import { cachedDaily, currentRandom, dailyStreak, loadExtraStats } from '../../storage/extra';
import { loadGame, loadProgress } from '../../storage/progress';
import { NavButton, Screen } from '../components/Screen';
import { entry, puzzleIndex } from '../data';
import { getDaily } from '../extra/extra';
import { formatDay, formatTime } from '../format';
import { navigate } from '../router';
import { Icon } from '../ui/icons';

export function Home() {
  const theme = defaultTheme();
  const progress = loadProgress();
  const list = puzzleIndex.puzzles;
  const total = list.length;
  const solved = list.filter((p) => progress.completed[p.id]).length;
  const last = progress.lastPlayed ? entry(progress.lastPlayed) : undefined;
  const lastGame = last ? loadGame(last.id) : null;
  const resume = last && lastGame && !lastGame.finished && lastGame.introSeen ? last : undefined;
  const nextUp = resume ?? list.find((p) => !progress.completed[p.id]);
  const num = (id: string) => list.findIndex((p) => p.id === id) + 1;
  const locEmoji = (ids: string[]) => theme.locations.get(ids[0])?.emoji ?? '🔥';

  // Case of the day and endless cases (generated on the device)
  const today = localDate();
  const extraStats = loadExtraStats();
  const dailyDone = extraStats.daily[today];
  const dailyPuzzle = cachedDaily(today);
  const dailyGame = dailyPuzzle && !dailyDone ? loadGame(dailyPuzzle.id) : null;
  const dailyGoing = !!dailyGame && (dailyGame.elapsedMs > 0 || Object.keys(dailyGame.board.placements).length > 0);
  const streak = dailyStreak(today, extraStats);
  // Make today's case in the background so the tap is instant; show its size when ready.
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!dailyPuzzle) getDaily(today).then(() => refresh((n) => n + 1), () => {});
  }, []);

  return (
    <Screen
      title="Polvoku"
      large
      tabbed
      scrollKey="home"
      actions={<NavButton icon="help" label={t('nav.howto')} onClick={() => navigate('como-jugar')} />}
      largeExtra={<p class="large-sub">{t('app.tagline')}</p>}
      className="home brand"
    >
      {nextUp && (
        <button class="hero-card" onClick={() => navigate(`play/${nextUp.id}`)}>
          <div class="hero-kicker">{resume ? t('home.resume') : solved ? t('home.nextCase') : t('home.firstCase')}</div>
          <div class="hero-title">
            {num(nextUp.id)}. {lt(nextUp.title)}
          </div>
          <div class="hero-meta">
            {nextUp.timeOfDay === 'noche' ? '🌙' : '☀️'} {t(`diff.${nextUp.difficulty}`)} · {nextUp.size}×{nextUp.size}
            {resume && lastGame ? ` · ⏱ ${formatTime(lastGame.elapsedMs)}` : ''}
          </div>
          <span class="hero-cta">
            {resume ? t('home.continueShort') : t('home.play')} <Icon name="forward" size={16} stroke={2.8} />
          </span>
          <span class="hero-emoji emoji" aria-hidden="true">{locEmoji(nextUp.locations)}</span>
        </button>
      )}
      <section class="extra-section">
        <button class={`daily-card ${dailyDone ? 'is-done' : ''}`} onClick={() => navigate('hoy')}>
          <span class="daily-cal" aria-hidden="true">
            <span class="daily-wd">{formatDay(today, { weekday: 'short' })}</span>
            <span class="daily-d">{Number(today.slice(8))}</span>
          </span>
          <span class="daily-body">
            <span class="daily-title">{t('daily.title')}</span>
            <span class="daily-meta">
              {t(`diff.${dailyDifficulty(today)}`)}
              {dailyPuzzle ? ` · ${dailyPuzzle.size}×${dailyPuzzle.size}` : ''} ·{' '}
              {dailyDone ? <b class="ok">✓ {formatTime(dailyDone.ms)}</b> : dailyGoing ? t('home.inProgress') : t('daily.new')}
            </span>
          </span>
          {streak > 0 && (
            <span class="daily-streak" aria-label={t('daily.streakN', { n: streak })}>
              🔥 {streak}
            </span>
          )}
          <Icon name="forward" size={18} stroke={2.6} class="daily-chev" />
        </button>
        <div class="endless">
          <div class="endless-head">
            <span>♾️ {t('extra.endless')}</span>
            <span class="muted">{t('extra.endlessHint')}</span>
          </div>
          <div class="endless-row">
            {DIFFICULTIES.map((d) => {
              const cur = currentRandom(d);
              const g = cur ? loadGame(cur.id) : null;
              const going = !!g && !g.finished && (g.elapsedMs > 0 || Object.keys(g.board.placements).length > 0);
              return (
                <button key={d} class={`endless-chip level-${d}`} onClick={() => navigate(`sinfin/${d}`)}>
                  <span class="endless-label">{t(`diff.${d}`)}</span>
                  <span class="endless-count">{going ? t('home.inProgress') : t('extra.solvedN', { n: extraStats.endless[d]?.solved ?? 0 })}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
      {total === 0 && <p class="muted center">{t('home.empty')}</p>}
      {total > 0 && (
        <div class="home-progress">
          <div class="progress" role="progressbar" aria-valuenow={solved} aria-valuemax={total}>
            <span style={{ width: `${(solved / total) * 100}%` }} />
          </div>
          <span>{t('home.solved', { n: solved, total })}</span>
        </div>
      )}
      {DIFFICULTIES.map((d) => {
        const group = list.filter((p) => p.difficulty === d);
        if (!group.length) return null;
        const done = group.filter((p) => progress.completed[p.id]).length;
        return (
          <section key={d} class={`level-group level-${d}`}>
            <div class="level-head">
              <h2>{t(`diff.${d}`)}</h2>
              <span class="level-count">
                {done}/{group.length}
              </span>
            </div>
            <div class="level-grid">
              {group.map((p) => {
                const c = progress.completed[p.id];
                const g = !c ? loadGame(p.id) : null;
                const going = !!g && (g.elapsedMs > 0 || Object.keys(g.board.placements).length > 0);
                return (
                  <button key={p.id} class={`level ${c ? 'level-done' : ''} level-${p.timeOfDay}`} onClick={() => navigate(`play/${p.id}`)}>
                    <span class="level-top">
                      <span class="level-num">{num(p.id)}</span>
                      {c ? (
                        <span class="level-state done" aria-label={t('home.solvedOne')}>
                          {c.clean ? '★ ' : ''}
                          {formatTime(c.bestMs)}
                        </span>
                      ) : going ? (
                        <span class="level-state going">{t('home.inProgress')}</span>
                      ) : null}
                    </span>
                    <span class="level-title">{lt(p.title)}</span>
                    <span class="level-meta">
                      {p.timeOfDay === 'noche' ? '🌙' : '☀️'} {p.size}×{p.size} · {locEmoji(p.locations)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      <p class="home-foot">{t('home.foot')}</p>
    </Screen>
  );
}
