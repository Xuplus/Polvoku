import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { defaultTheme } from '../../engine/defaultTheme';
import { buildModel, cellLabel } from '../../engine/model';
import { recordToPlacement } from '../../engine/solver';
import { clueFormal, clueText, personName, regionPhrases, storyText, thingPhrases } from '../../engine/text';
import { CLUE_TYPES, type ClueType, type Puzzle } from '../../engine/types';
import { en } from '../../i18n/grammar';
import { getLang, hash, lt, t, tv } from '../../i18n';
import {
  clearGame,
  emptyBoard,
  loadGame,
  loadLegendary,
  loadSeenFichas,
  markFichasSeen,
  recordWin,
  loadProgress,
  saveProgress,
  saveGame,
  saveLegendary,
  unlockAchievements,
  type BoardState,
  type SavedGame,
} from '../../storage/progress';
import { ACHIEVEMENTS, achievementsForWin, fichasAchievement } from '../achievements';
import {
  boardMatches,
  clearCell,
  isFull,
  personAt,
  place,
  setMarks,
  toggleMark,
  toggleNote,
  toggleStruck,
  wrongCells,
} from '../board';
import { useApp } from '../context';
import { nextPuzzleId } from '../data';
import { computeHint, type Hint } from '../hint';
import { navigate } from '../router';
import { FichaCard, sightingsText } from '../components/FichaCard';
import { shareText } from '../platform';
import { Grid } from '../components/Grid';
import { Modal } from '../components/Modal';

type Overlay =
  | { kind: 'legendary'; id: string }
  | { kind: 'intro' }
  | { kind: 'newFichas'; ids: string[] }
  | { kind: 'picker'; cell: number }
  | { kind: 'hint'; hint: Hint }
  | { kind: 'accuse'; message?: string; wrong?: boolean }
  | { kind: 'result'; ms: number; best: number; newBest: boolean; achievements: string[] }
  | { kind: 'ficha'; id: string }
  | { kind: 'menu' };

export function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

const freshGame = (): SavedGame => ({
  board: emptyBoard(),
  elapsedMs: 0,
  hintsUsed: 0,
  wrongAccusations: 0,
  startedAt: Date.now(),
});

interface Props {
  puzzle: Puzzle;
  /** Storage key (puzzle id, or custom-<hash>). */
  puzzleKey: string;
  isCustom?: boolean;
  warning?: string;
}

export function Play({ puzzle, puzzleKey, isCustom, warning }: Props) {
  const { settings, setSettings, toast } = useApp();
  const theme = defaultTheme();
  const model = useMemo(() => buildModel(puzzle, theme), [puzzle]);
  const solution = useMemo(() => recordToPlacement(model, puzzle.solution), [model]);
  const legendary = useMemo(() => new Set(puzzle.friends.filter((f) => theme.isLegendary(f))), [puzzle]);
  const people = model.people;

  const [game, setGameState] = useState<SavedGame>(() => loadGame(puzzleKey) ?? freshGame());
  const gameRef = useRef(game);
  gameRef.current = game;
  const setGame = (g: SavedGame) => {
    setGameState(g);
    saveGame(puzzleKey, g);
  };
  const [past, setPast] = useState<BoardState[]>([]);
  const [future, setFuture] = useState<BoardState[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [queue, setQueue] = useState<Overlay[]>([]);
  const [overlay, setOverlay] = useState<Overlay | null>(null);

  // ---------------------------------------------------------------- intro sequence
  useEffect(() => {
    if (!isCustom) {
      const p = loadProgress();
      p.lastPlayed = puzzle.id;
      saveProgress(p);
    }
  }, [puzzle.id]);
  useEffect(() => {
    if (game.introSeen) return;
    const seq: Overlay[] = [];
    for (const id of legendary) seq.push({ kind: 'legendary', id });
    seq.push({ kind: 'intro' });
    const seen = new Set(loadSeenFichas());
    const fresh = people.filter((id) => !seen.has(id) && (theme.rulesOf(id).length > 0 || theme.isLegendary(id)));
    if (fresh.length) seq.push({ kind: 'newFichas', ids: fresh });
    setOverlay(seq[0]);
    setQueue(seq.slice(1));
  }, []);

  useEffect(() => {
    if (overlay?.kind !== 'legendary') return;
    const log = loadLegendary(overlay.id);
    log.sightings++;
    log.firstSeenAt ??= Date.now();
    saveLegendary(overlay.id, log);
    markFichasSeen([overlay.id]);
    const fresh = unlockAchievements(['alberto']);
    if (fresh.length) toast(`🏅 ${ACHIEVEMENTS.find((a) => a.id === 'alberto')!.title}`);
  }, [overlay]);

  const nextInQueue = () => {
    if (overlay?.kind === 'newFichas') markFichasSeen(overlay.ids);
    if (queue.length) {
      setOverlay(queue[0]);
      setQueue(queue.slice(1));
    } else {
      setOverlay(null);
      if (!game.introSeen) {
        markFichasSeen(people);
        unlockAchievements(fichasAchievement(theme));
        setGame({ ...gameRef.current, introSeen: true });
      }
    }
  };

  // ---------------------------------------------------------------- timer
  const introActive = !game.introSeen;
  useEffect(() => {
    if (game.finished || introActive) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setGameState((g) => ({ ...g, elapsedMs: g.elapsedMs + 1000 }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [game.finished, introActive]);
  useEffect(() => {
    const save = () => saveGame(puzzleKey, gameRef.current);
    const id = window.setInterval(save, 5000);
    document.addEventListener('visibilitychange', save);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', save);
      save();
    };
  }, [puzzleKey]);

  // ---------------------------------------------------------------- board ops
  const board = game.board;
  const update = (fn: (b: BoardState) => BoardState) => {
    const nb = fn(board);
    if (nb === board) return;
    setPast([...past.slice(-200), board]);
    setFuture([]);
    setGame({ ...game, board: nb });
  };
  const undo = () => {
    if (!past.length) return;
    setFuture([board, ...future]);
    setGame({ ...game, board: past[past.length - 1] });
    setPast(past.slice(0, -1));
  };
  const redo = () => {
    if (!future.length) return;
    setPast([...past, board]);
    setGame({ ...game, board: future[0] });
    setFuture(future.slice(1));
  };

  const onTap = (cell: number) => {
    if (game.finished) return;
    setSelected(cell);
    setOverlay({ kind: 'picker', cell });
  };
  const onLongPress = (cell: number) => {
    if (game.finished || model.blocked[cell] || personAt(board, cell)) return;
    if (settings.haptics) navigator.vibrate?.(15);
    setSelected(cell);
    update((b) => toggleMark(b, cell));
  };

  const full = isFull(model, board);
  const wrong = settings.checkMistakes ? wrongCells(model, board, solution) : undefined;

  // ---------------------------------------------------------------- hint
  const askHint = () => {
    const h = computeHint(model, board, solution);
    if (h.kind === 'step' || h.kind === 'mistake') setGame({ ...game, hintsUsed: game.hintsUsed + 1 });
    setOverlay({ kind: 'hint', hint: h });
  };
  const applyHint = (h: Hint) => {
    update((b) => {
      let nb = b;
      if (h.place) nb = place(nb, h.place.person, h.place.cell);
      if (h.emptyCells.length) nb = setMarks(nb, h.emptyCells);
      return nb;
    });
    setOverlay(null);
  };

  // ---------------------------------------------------------------- accusation
  const victimRegion = model.regionOf[solution[0]];
  const enRegion = en(getLang(), regionPhrases(theme, puzzle.regions[victimRegion]).def);
  const accuse = (friend: string) => {
    if (!boardMatches(model, board, solution)) {
      setOverlay({ kind: 'accuse', message: t('wrong.board'), wrong: true });
      return;
    }
    if (friend !== puzzle.culprit) {
      const g = { ...game, wrongAccusations: game.wrongAccusations + 1, elapsedMs: game.elapsedMs + 30_000 };
      setGame(g);
      const fresh = unlockAchievements(['slander']);
      if (fresh.length) toast(`🏅 ${ACHIEVEMENTS.find((a) => a.id === 'slander')!.title}`);
      const msg = tv('wrong', Math.floor(Math.random() * 1000), { accused: personName(theme, friend) });
      setOverlay({ kind: 'accuse', message: msg, wrong: true });
      return;
    }
    const ms = game.elapsedMs;
    const g: SavedGame = { ...game, finished: true };
    setGame(g);
    let best = ms;
    let newBest = false;
    if (!isCustom) {
      const r = recordWin(puzzle.id, ms, game.hintsUsed, game.wrongAccusations);
      best = r.progress.completed[puzzle.id].bestMs;
      newBest = r.newBest;
    }
    for (const id of legendary) {
      const log = loadLegendary(id);
      if (!log.solved.includes(puzzleKey)) log.solved.push(puzzleKey);
      saveLegendary(id, log);
    }
    const achievements = unlockAchievements(
      achievementsForWin({ puzzle, theme, ms, hints: game.hintsUsed, wrong: game.wrongAccusations, isCustom: !!isCustom }),
    );
    setOverlay({ kind: 'result', ms, best, newBest, achievements });
  };

  const restart = () => {
    if (!confirm(t('play.restartConfirm'))) return;
    clearGame(puzzleKey);
    const g = { ...freshGame(), introSeen: true };
    setPast([]);
    setFuture([]);
    setGame(g);
    setOverlay(null);
  };

  // ---------------------------------------------------------------- render helpers
  const title = lt(puzzle.title);
  const locNames = puzzle.locations.map((l) => theme.locations.get(l)).filter(Boolean).map((l) => `${l!.emoji} ${l!.name}`);
  const introduces = puzzle.introduces
    ? CLUE_TYPES.includes(puzzle.introduces as ClueType)
      ? t('play.introduces.clue', { what: t(`clueName.${puzzle.introduces}`) })
      : t('play.introduces.character', { what: personName(theme, puzzle.introduces) })
    : null;
  const highlight =
    overlay?.kind === 'hint'
      ? { empty: overlay.hint.emptyCells, place: overlay.hint.place?.cell, mistakes: overlay.hint.mistakeCells }
      : null;
  const next = isCustom ? null : nextPuzzleId(puzzle.id);

  return (
    <div class={`screen play ${model.time === 'noche' ? 'is-night' : 'is-day'}`}>
      <header class="topbar">
        <button class="icon-btn" onClick={() => navigate('')} aria-label={t('nav.back')}>←</button>
        <div class="topbar-title">
          <div class="title-line">{title}</div>
          <div class="sub-line">
            <span class={`pill pill-${model.time}`}>{model.time === 'noche' ? '🌙' : '☀️'} {t(`time.${model.time}`)}</span>
            <span class="muted">{t(`diff.${puzzle.difficulty}`)} · {puzzle.size}×{puzzle.size}</span>
          </div>
        </div>
        <div class="timer" aria-label={t('play.timer')}>⏱ {formatTime(game.elapsedMs)}</div>
        <button class="icon-btn" onClick={() => setOverlay({ kind: 'menu' })} aria-label={t('play.menu')}>⋮</button>
      </header>

      {warning && <div class="banner banner-warn">{warning}</div>}

      <div class="play-layout">
        <div class="play-board">
          <div class="locs muted">{locNames.join(' · ')}</div>
          <Grid
            model={model}
            board={board}
            selected={selected}
            autoShade={settings.autoShade}
            wrong={wrong}
            highlight={highlight}
            legendary={legendary}
            onTap={onTap}
            onLongPress={onLongPress}
          />
          <div class="people-bar">
            {people.map((id) => {
              const ch = theme.characters.get(id);
              const c = board.placements[id];
              return (
                <button
                  key={id}
                  class={`chip ${id === puzzle.victim ? 'chip-victim' : ''} ${c !== undefined ? 'chip-placed' : ''} ${legendary.has(id) ? 'chip-shiny' : ''}`}
                  onClick={() => setOverlay({ kind: 'ficha', id })}
                >
                  <span class="emoji">{ch?.emoji}</span> {ch?.name}
                  {c !== undefined && <span class="chip-pos">{cellLabel(model.N, c)}</span>}
                  {theme.rulesOf(id).length > 0 && <span class="chip-rule" title="Ficha con regla">📜</span>}
                </button>
              );
            })}
          </div>
          <div class="toolbar">
            <button class="tool" onClick={undo} disabled={!past.length || game.finished}>↶<span>{t('play.undo')}</span></button>
            <button class="tool" onClick={redo} disabled={!future.length || game.finished}>↷<span>{t('play.redo')}</span></button>
            <button class="tool" onClick={askHint} disabled={game.finished}>🕵️<span>{t('play.hint')}</span></button>
            <button
              class="tool tool-accuse"
              onClick={() => (full ? setOverlay({ kind: 'accuse' }) : toast(t('play.accuseHelp')))}
              disabled={game.finished}
              aria-disabled={!full}
            >
              🔥<span>{t('play.accuse')}</span>
            </button>
          </div>
          {game.finished && (
            <div class="banner banner-ok">
              ✅ {t('play.solved')} · {formatTime(game.elapsedMs)}
              <button class="link" onClick={restart}>{t('play.playAgain')}</button>
            </div>
          )}
        </div>

        <section class="clues">
          <h2>{t('play.clues')}</h2>
          <ol>
            {puzzle.clues.map((c, i) => (
              <li
                key={i}
                class={board.struck.includes(i) ? 'struck' : ''}
                onClick={() => update((b) => toggleStruck(b, i))}
              >
                <span class="clue-text">{clueText(theme, puzzle, c, i)}</span>
                {settings.showFormal && <span class="clue-formal">{clueFormal(theme, puzzle, c)}</span>}
              </li>
            ))}
          </ol>
          <p class="muted small">{t('accuse.help')}</p>
        </section>
      </div>

      {overlay?.kind === 'legendary' && (
        <Modal variant="center" className="legendary-modal" onClose={nextInQueue}>
          <div class="sparkles" aria-hidden="true">✨🦄✨</div>
          <h2 class="legendary-title">{t('alberto.banner').replace('Alberto', personName(theme, overlay.id))}</h2>
          <div class="legendary-token">{theme.characters.get(overlay.id)?.emoji}</div>
          <p class="legendary-reaction">{tv('alberto.reactions', hash(puzzle.id))}</p>
          <p class="muted small">{sightingsText(loadLegendary(overlay.id).sightings)}</p>
          <button class="btn btn-primary" onClick={nextInQueue}>{t('play.gotIt')}</button>
        </Modal>
      )}

      {overlay?.kind === 'intro' && (
        <Modal variant="center" className="intro-modal" onClose={nextInQueue}>
          <div class="chat-head">
            <span class="chat-avatar">💬</span>
            <div>
              <div class="chat-name">{t('play.groupChat')}</div>
              <div class="muted small">{t(`time.${model.time}`)} · {locNames.join(' · ')}</div>
            </div>
          </div>
          <div class="chat-bubble">
            <div class="chat-sender">{t('play.groupSender')}</div>
            <h3>{title}</h3>
            {storyText(theme, puzzle, lt(puzzle.intro) || t('intro.default'))
              .split('\n')
              .map((line, i) => <p key={i}>{line}</p>)}
          </div>
          {introduces && <p class="tip">{introduces}</p>}
          <button class="btn btn-primary" onClick={nextInQueue}>{t('play.start')}</button>
        </Modal>
      )}

      {overlay?.kind === 'newFichas' && (
        <Modal variant="center" onClose={nextInQueue}>
          <h2>{t('play.newFichas')}</h2>
          <p class="muted">{t('play.newFichasHelp')}</p>
          <div class="ficha-list">
            {overlay.ids.map((id) => <FichaCard key={id} theme={theme} id={id} isNew compact />)}
          </div>
          <button class="btn btn-primary" onClick={nextInQueue}>{t('play.gotIt')}</button>
        </Modal>
      )}

      {overlay?.kind === 'picker' && (
        <Picker
          cell={overlay.cell}
          notesMode={notesMode}
          setNotesMode={setNotesMode}
          onClose={() => { setOverlay(null); setSelected(null); }}
          onPlace={(id) => {
            if (notesMode) update((b) => toggleNote(b, overlay.cell, id));
            else { update((b) => place(b, id, overlay.cell)); setOverlay(null); }
          }}
          onMark={() => { update((b) => toggleMark(b, overlay.cell)); setOverlay(null); }}
          onClear={() => { update((b) => clearCell(b, overlay.cell)); setOverlay(null); }}
          board={board}
          model={model}
        />
      )}

      {overlay?.kind === 'hint' && (
        <Modal variant="sheet" className="hint-sheet" dim={false} onClose={() => setOverlay(null)}>
          <h3>{t('hint.title')}</h3>
          {overlay.hint.context.length > 0 && (
            <details class="hint-context">
              <summary>{t('hint.why')}</summary>
              <ol>{overlay.hint.context.map((c, i) => <li key={i}>{c}</li>)}</ol>
            </details>
          )}
          <p class="hint-text">{overlay.hint.text}</p>
          {overlay.hint.consequence && <p class="hint-consequence">{overlay.hint.consequence}</p>}
          <p class="muted small">{t('hint.count', { n: game.hintsUsed })}</p>
          <div class="row-btns">
            {overlay.hint.kind === 'step' && (
              <button class="btn btn-primary" onClick={() => applyHint(overlay.hint)}>{t('hint.apply')}</button>
            )}
            <button class="btn" onClick={() => setOverlay(null)}>{t('hint.close')}</button>
          </div>
        </Modal>
      )}

      {overlay?.kind === 'accuse' && (
        <Modal variant="center" className="accuse-modal" onClose={() => setOverlay(null)}>
          <h2>{t('accuse.title', { victim: personName(theme, puzzle.victim) })}</h2>
          {overlay.message ? (
            <>
              <p class={`roast ${overlay.wrong ? 'roast-bad' : ''}`}>{overlay.message}</p>
              {overlay.message !== t('wrong.board') && <p class="muted small">{t('accuse.penalty')}</p>}
              <button class="btn btn-primary" onClick={() => setOverlay(overlay.message === t('wrong.board') ? null : { kind: 'accuse' })}>
                {t('accuse.retry')}
              </button>
            </>
          ) : (
            <>
              <p class="muted">{t('accuse.help')}</p>
              <div class="accuse-grid">
                {puzzle.friends.map((id) => (
                  <button key={id} class="accuse-btn" onClick={() => accuse(id)}>
                    <span class="emoji big">{theme.characters.get(id)?.emoji}</span>
                    <span>{personName(theme, id)}</span>
                  </button>
                ))}
              </div>
              <button class="btn" onClick={() => setOverlay(null)}>{t('accuse.cancel')}</button>
            </>
          )}
        </Modal>
      )}

      {overlay?.kind === 'result' && (
        <Modal variant="center" className="result-modal">
          <div class="confetti" aria-hidden="true">🔥💋🍻✨🔥</div>
          <h2>{t('result.title')}</h2>
          <p class="win-text">
            {tv(theme.isLegendary(puzzle.culprit) ? 'win.legendary' : 'win', hash(puzzle.id), {
              culprit: personName(theme, puzzle.culprit),
              victim: personName(theme, puzzle.victim),
              enRegion,
            })}
          </p>
          <div class="stats">
            <div><span>{t('result.time')}</span><b>{formatTime(overlay.ms)}</b></div>
            {!isCustom && <div><span>{t('result.best')}</span><b>{formatTime(overlay.best)}</b></div>}
            <div><span>{t('result.hints')}</span><b>{game.hintsUsed}</b></div>
            <div><span>{t('result.wrong')}</span><b>{game.wrongAccusations}</b></div>
          </div>
          {overlay.newBest && <p class="tip">🏆 {t('result.newBest')}</p>}
          {overlay.achievements.length > 0 && (
            <div class="ach-unlocked">
              <h4>{t('result.achievements')}</h4>
              {overlay.achievements.map((id) => {
                const a = ACHIEVEMENTS.find((x) => x.id === id);
                return a ? <div key={id} class="ach-row"><span class="emoji">{a.icon}</span> <b>{a.title}</b> <span class="muted">{a.desc}</span></div> : null;
              })}
            </div>
          )}
          <div class="col-btns">
            {next && <button class="btn btn-primary" onClick={() => navigate(`play/${next}`)}>{t('result.next')}</button>}
            <button
              class="btn"
              onClick={() => {
                const txt = t('result.shareText', { victim: personName(theme, puzzle.victim), title, time: formatTime(overlay.ms) });
                shareText(txt).then((r) => r === 'copied' && toast(t('result.copied')));
              }}
            >
              {t('result.share')}
            </button>
            <button class="btn" onClick={() => setOverlay(null)}>{t('result.view')}</button>
            <button class="btn" onClick={() => navigate('')}>{t('result.home')}</button>
          </div>
        </Modal>
      )}

      {overlay?.kind === 'ficha' && (
        <Modal variant="sheet" onClose={() => setOverlay(null)}>
          <FichaCard theme={theme} id={overlay.id} />
          {theme.companionsOf(overlay.id).map((c) => (
            <p key={c.id} class="muted">{c.emoji} {c.name}: {t('fichas.companionOf', { owner: personName(theme, overlay.id) })}</p>
          ))}
          <button class="btn" onClick={() => setOverlay(null)}>{t('common.close')}</button>
        </Modal>
      )}

      {overlay?.kind === 'menu' && (
        <Modal variant="sheet" onClose={() => setOverlay(null)}>
          <div class="col-btns">
            <button class="btn" onClick={() => { setOverlay({ kind: 'intro' }); }}>{t('play.showIntro')}</button>
            <label class="toggle">
              <input
                type="checkbox"
                checked={settings.checkMistakes}
                onChange={(e) => setSettings({ ...settings, checkMistakes: (e.target as HTMLInputElement).checked })}
              />
              {t('play.checkMistakes')}
            </label>
            <button class="btn" onClick={() => navigate('como-jugar')}>{t('play.rules')}</button>
            <button class="btn" onClick={() => navigate('fichas')}>{t('nav.fichas')}</button>
            <button class="btn btn-danger" onClick={restart}>{t('play.restart')}</button>
            <button class="btn" onClick={() => setOverlay(null)}>{t('common.close')}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

interface PickerProps {
  cell: number;
  model: ReturnType<typeof buildModel>;
  board: BoardState;
  notesMode: boolean;
  setNotesMode: (v: boolean) => void;
  onClose: () => void;
  onPlace: (id: string) => void;
  onMark: () => void;
  onClear: () => void;
}

function Picker({ cell, model: m, board, notesMode, setNotesMode, onClose, onPlace, onMark, onClear }: PickerProps) {
  const theme = m.theme;
  const region = regionPhrases(theme, m.puzzle.regions[m.regionOf[cell]]).name;
  const obj = m.objectAt[cell];
  const comp = m.companionAt[cell];
  const notes = new Set(board.notes[cell] ?? []);
  return (
    <Modal variant="sheet" className="picker" onClose={onClose}>
      <h3>{t('picker.title', { cell: cellLabel(m.N, cell), region })}</h3>
      {comp ? (
        <p class="muted">{t('picker.companion', { what: `${theme.companions.get(comp)?.emoji} ${theme.companions.get(comp)?.name}` })}</p>
      ) : m.blocked[cell] ? (
        <p class="muted">{t('picker.blocked', { what: `${obj?.emoji} ${thingPhrases(theme, m.puzzle, { object: obj!.id }).thing}` })}</p>
      ) : (
        <>
          {obj && <p class="muted small">{t('picker.on', { what: `${obj.emoji} ${thingPhrases(theme, m.puzzle, { object: obj.id }).thing}` })}</p>}
          <div class="picker-grid">
            {m.people.map((id) => {
              const ch = theme.characters.get(id);
              const at = board.placements[id];
              const active = notesMode ? notes.has(id) : at === cell;
              return (
                <button
                  key={id}
                  class={`pick ${id === m.puzzle.victim ? 'pick-victim' : ''} ${active ? 'pick-active' : ''} ${at !== undefined && at !== cell && !notesMode ? 'pick-placed' : ''}`}
                  onClick={() => onPlace(id)}
                >
                  <span class="emoji big">{ch?.emoji}</span>
                  <span class="pick-name">{ch?.name}</span>
                  {id === m.puzzle.victim && <span class="pick-tag">{t('picker.victim')}</span>}
                  {at !== undefined && at !== cell && <span class="pick-tag">{t('picker.placedAt', { cell: cellLabel(m.N, at) })}</span>}
                </button>
              );
            })}
          </div>
          <div class="row-btns">
            <button class={`btn ${notesMode ? 'btn-on' : ''}`} onClick={() => setNotesMode(!notesMode)}>
              {notesMode ? t('picker.notesOn') : t('picker.notes')}
            </button>
            <button class="btn" onClick={onMark}>{board.marks[cell] ? t('picker.unmark') : t('picker.mark')}</button>
            <button class="btn" onClick={onClear}>{t('picker.clear')}</button>
          </div>
        </>
      )}
    </Modal>
  );
}
