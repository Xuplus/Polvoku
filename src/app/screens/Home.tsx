import { defaultTheme } from '../../engine/defaultTheme';
import { DIFFICULTIES } from '../../engine/types';
import { lt, t } from '../../i18n';
import { loadGame, loadProgress } from '../../storage/progress';
import { NavButton, Screen } from '../components/Screen';
import { entry, puzzleIndex } from '../data';
import { formatTime } from '../format';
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
