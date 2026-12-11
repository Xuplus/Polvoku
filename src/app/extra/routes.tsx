import { useEffect, useMemo, useState } from 'preact/hooks';
import { localDate } from '../../engine/daily';
import { DIFFICULTIES } from '../../engine/types';
import type { Difficulty, Puzzle } from '../../engine/types';
import { t, tlist } from '../../i18n';
import { cachedDaily, currentRandom } from '../../storage/extra';
import { clearGame, loadGame } from '../../storage/progress';
import { Play } from '../play/Play';
import { back } from '../router';
import { Icon } from '../ui/icons';
import { getDaily, getRandom, prefetchRandom } from './extra';

/** While a case is being made: a nav bar to leave, and some gossip to read. */
function Making({ title, failed, onRetry }: { title: string; failed: boolean; onRetry: () => void }) {
  const lines = tlist('extra.loading');
  const [i, setI] = useState(0);
  useEffect(() => {
    if (failed) return;
    const id = setInterval(() => setI((n) => n + 1), 1500);
    return () => clearInterval(id);
  }, [failed]);
  return (
    <div class="screen">
      <header class="navbar">
        <div class="navbar-side">
          <button class="nav-back" onClick={() => back()} aria-label={t('nav.back')}>
            <Icon name="back" size={26} stroke={2.4} />
            <span class="nav-back-label">{t('nav.cases')}</span>
          </button>
        </div>
        <div class="navbar-title">{title}</div>
        <div class="navbar-side" />
      </header>
      <div class="making">
        {failed ? (
          <>
            <span class="making-icon emoji">🤷</span>
            <p>{t('extra.failed')}</p>
            <button class="btn btn-primary" onClick={onRetry}>
              <Icon name="restart" size={18} /> {t('extra.retry')}
            </button>
          </>
        ) : (
          <>
            <span class="making-icon emoji" aria-hidden="true">🕵️</span>
            <p class="making-line" key={i} aria-live="polite">
              {lines[i % lines.length]}
            </p>
            <span class="making-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </>
        )}
      </div>
    </div>
  );
}

export function DailyRoute() {
  const date = useMemo(() => localDate(), []);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(() => cachedDaily(date));
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    getDaily(date).then(setPuzzle, () => setFailed(true));
  };
  useEffect(() => {
    if (!puzzle) load();
  }, []);
  if (!puzzle) return <Making title={t('daily.title')} failed={failed} onRetry={load} />;
  return <Play key={puzzle.id} puzzle={puzzle} puzzleKey={puzzle.id} extra={{ kind: 'daily', date }} />;
}

export function EndlessRoute({ difficulty }: { difficulty: string }) {
  const d = (DIFFICULTIES as string[]).includes(difficulty) ? (difficulty as Difficulty) : 'easy';
  // A finished endless case makes way for a new one.
  const [puzzle, setPuzzle] = useState<Puzzle | null>(() => {
    const cur = currentRandom(d);
    return cur && !loadGame(cur.id)?.finished ? cur : null;
  });
  const [failed, setFailed] = useState(false);
  const make = (fresh: boolean) => {
    setFailed(false);
    getRandom(d, fresh).then(setPuzzle, () => setFailed(true));
  };
  useEffect(() => {
    if (!puzzle) make(true);
  }, []);
  // Once this case is on screen, quietly make the next one.
  useEffect(() => {
    if (!puzzle) return;
    const id = setTimeout(() => prefetchRandom(d), 1500);
    return () => clearTimeout(id);
  }, [puzzle?.id]);
  const another = () => {
    if (puzzle) clearGame(puzzle.id);
    setPuzzle(null);
    make(true);
  };
  const title = `${t('extra.endless')} · ${t(`diff.${d}`)}`;
  if (!puzzle) return <Making title={title} failed={failed} onRetry={() => make(true)} />;
  return <Play key={puzzle.id} puzzle={puzzle} puzzleKey={puzzle.id} extra={{ kind: 'random', difficulty: d, onAnother: another }} />;
}
