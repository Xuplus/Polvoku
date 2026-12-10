import { DIFFICULTIES } from '../../engine/types';
import { lt, t } from '../../i18n';
import { loadGame, loadProgress } from '../../storage/progress';
import { entry, puzzleIndex } from '../data';
import { navigate } from '../router';
import { formatTime } from './Play';

export function Home() {
  const progress = loadProgress();
  const last = progress.lastPlayed ? entry(progress.lastPlayed) : undefined;
  const lastGame = last ? loadGame(last.id) : null;
  const total = puzzleIndex.puzzles.length;
  const solved = puzzleIndex.puzzles.filter((p) => progress.completed[p.id]).length;
  return (
    <div class="screen home">
      <header class="hero">
        <h1 class="logo">
          Polvoku<span class="logo-flame">🔥</span>
        </h1>
        <p class="tagline">{t('app.tagline')}</p>
        <nav class="home-nav">
          <button class="btn" onClick={() => navigate('fichas')}>🗂️ {t('nav.fichas')}</button>
          <button class="btn" onClick={() => navigate('logros')}>🏅 {t('nav.achievements')}</button>
          <button class="btn" onClick={() => navigate('como-jugar')}>❓ {t('nav.howto')}</button>
          <button class="btn" onClick={() => navigate('ajustes')}>⚙️ {t('nav.settings')}</button>
        </nav>
        {last && lastGame && !lastGame.finished && (
          <button class="btn btn-primary continue" onClick={() => navigate(`play/${last.id}`)}>
            ▶ {t('home.continue', { title: lt(last.title) })}
          </button>
        )}
      </header>
      {total === 0 && <p class="muted center">{t('home.empty')}</p>}
      {total > 0 && <p class="muted center">{t('home.solved', { n: solved, total })}</p>}
      {DIFFICULTIES.map((d) => {
        const list = puzzleIndex.puzzles.filter((p) => p.difficulty === d);
        if (!list.length) return null;
        const done = list.filter((p) => progress.completed[p.id]).length;
        return (
          <section key={d} class={`level-group level-${d}`}>
            <h2>
              {t(`diff.${d}`)} <span class="muted small">{done}/{list.length}</span>
            </h2>
            <div class="level-grid">
              {list.map((p) => {
                const n = puzzleIndex.puzzles.indexOf(p) + 1;
                const c = progress.completed[p.id];
                const inProgress = !c && loadGame(p.id);
                return (
                  <button key={p.id} class={`level ${c ? 'level-done' : ''} level-${p.timeOfDay}`} onClick={() => navigate(`play/${p.id}`)}>
                    <span class="level-num">{n}</span>
                    <span class="level-title">{lt(p.title)}</span>
                    <span class="level-meta">
                      {p.timeOfDay === 'noche' ? '🌙' : '☀️'} {p.size}×{p.size}
                      {c ? ` · ✅ ${formatTime(c.bestMs)}` : inProgress ? ' · ⏳' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      <footer class="footer muted small">
        <a href="#/editor">✏️ {t('nav.editor')}</a>
      </footer>
    </div>
  );
}
