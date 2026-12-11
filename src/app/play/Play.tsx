import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { defaultTheme } from '../../engine/defaultTheme';
import { buildModel, cellLabel, colOf, rowOf } from '../../engine/model';
import { brokenConstraints, sourceKey } from '../../engine/check';
import { compile } from '../../engine/constraints';
import { activeRules } from '../../engine/rules';
import { recordToPlacement } from '../../engine/solver';
import { personName, regionPhrases, thingPhrases } from '../../engine/text';
import { CLUE_TYPES, type ClueType, type Difficulty, type Puzzle } from '../../engine/types';
import { en } from '../../i18n/grammar';
import { getLang, lt, t, tv } from '../../i18n';
import {
  clearGame,
  emptyBoard,
  loadGame,
  loadLegendary,
  loadProgress,
  loadSeenFichas,
  markFichasSeen,
  recordWin,
  saveGame,
  saveLegendary,
  saveProgress,
  unlockAchievements,
  type BoardState,
  type SavedGame,
} from '../../storage/progress';
import { dailyStreak, recordDaily, recordEndless } from '../../storage/extra';
import { ACHIEVEMENTS, achievementsForWin, fichasAchievement } from '../achievements';
import {
  autoCrossed,
  boardMatches,
  boardPositions,
  clearCell,
  clearMarks,
  clearNotes,
  conflictCells,
  crossedBy,
  isFull,
  personAt,
  place,
  setMark,
  setMarks,
  toggleMark,
  toggleNote,
  toggleStruck,
  unplace,
  wrongCells,
} from '../board';
import { Grid } from '../components/Grid';
import { useApp } from '../context';
import { nextPuzzleId } from '../data';
import { formatDay, formatTime } from '../format';
import { computeHint, type Hint } from '../hint';
import { keepScreenOn, shareText } from '../platform';
import { back, navigate } from '../router';
import { pushBack } from '../ui/backstack';
import { haptic } from '../ui/haptics';
import { Icon } from '../ui/icons';
import { CluePanel, type FocusKey } from './CluePanel';
import { clueFocus, ruleFocus, type Focus } from './focus';
import { useGestures } from './gestures';
import {
  AccuseSheet,
  CellSheet,
  FichaSheet,
  HintSheet,
  IntroDialog,
  LegendaryDialog,
  MenuSheet,
  NewFichasDialog,
  ResultDialog,
} from './sheets';
import { Tray } from './Tray';

type Overlay =
  | { kind: 'legendary'; id: string }
  | { kind: 'intro' }
  | { kind: 'newFichas'; ids: string[] }
  | { kind: 'cell'; cell: number }
  | { kind: 'hint'; hint: Hint }
  | { kind: 'accuse'; message?: string; boardWrong?: boolean }
  | { kind: 'result'; ms: number; best: number; newBest: boolean; achievements: string[] }
  | { kind: 'ficha'; id: string }
  | { kind: 'menu' };

/** Screen may sleep again after this long without a touch. */
const IDLE_MS = 5 * 60_000;

const freshGame = (): SavedGame => ({
  board: emptyBoard(),
  elapsedMs: 0,
  hintsUsed: 0,
  wrongAccusations: 0,
  startedAt: Date.now(),
});

/** Generated cases: the case of the day, or an endless case of some difficulty. */
export type ExtraInfo = { kind: 'daily'; date: string } | { kind: 'random'; difficulty: Difficulty; onAnother: () => void };

interface Props {
  puzzle: Puzzle;
  /** Storage key (puzzle id, or custom-<hash>). */
  puzzleKey: string;
  isCustom?: boolean;
  extra?: ExtraInfo;
  warning?: string;
}

export function Play({ puzzle, puzzleKey, isCustom, extra, warning }: Props) {
  /** One of the 40 story cases (progress, "next case", last played). */
  const isStory = !isCustom && !extra;
  const { settings, setSettings, toast, confirm } = useApp();
  const theme = defaultTheme();
  const model = useMemo(() => buildModel(puzzle, theme), [puzzle]);
  const solution = useMemo(() => recordToPlacement(model, puzzle.solution), [model]);
  const legendary = useMemo(() => new Set(puzzle.friends.filter((f) => theme.isLegendary(f))), [puzzle]);
  const people = model.people;
  const N = model.N;

  // ---------------------------------------------------------------- game state
  const [game, setGameState] = useState<SavedGame>(() => loadGame(puzzleKey) ?? freshGame());
  const gameRef = useRef(game);
  gameRef.current = game;
  const writeGame = (g: SavedGame) => {
    gameRef.current = g;
    setGameState(g);
    saveGame(puzzleKey, g);
  };
  const [hist, setHist] = useState<{ past: BoardState[]; future: BoardState[] }>({ past: [], future: [] });
  const histRef = useRef(hist);
  const writeHist = (h: typeof hist) => {
    histRef.current = h;
    setHist(h);
  };
  const remember = (b: BoardState) => writeHist({ past: [...histRef.current.past.slice(-300), b], future: [] });
  /** Applies a board change; record=false for the middle of a drag (already remembered). */
  const update = (fn: (b: BoardState) => BoardState, record = true) => {
    const g = gameRef.current;
    const nb = fn(g.board);
    if (nb === g.board) return false;
    if (record) remember(g.board);
    writeGame({ ...g, board: nb });
    return true;
  };
  const undo = () => {
    const h = histRef.current;
    if (!h.past.length || gameRef.current.finished) return;
    const g = gameRef.current;
    writeHist({ past: h.past.slice(0, -1), future: [g.board, ...h.future] });
    writeGame({ ...g, board: h.past[h.past.length - 1] });
    haptic('selection');
  };
  const redo = () => {
    const h = histRef.current;
    if (!h.future.length || gameRef.current.finished) return;
    const g = gameRef.current;
    writeHist({ past: [...h.past, g.board], future: h.future.slice(1) });
    writeGame({ ...g, board: h.future[0] });
    haptic('selection');
  };

  // ---------------------------------------------------------------- UI state
  const [armed, setArmed] = useState<string | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [cursor, setCursor] = useState<number | null>(null);
  const [focusKey, setFocusKey] = useState<FocusKey | null>(null);
  const [cluesExpanded, setCluesExpanded] = useState(false);
  const [flash, setFlash] = useState<{ cell: number; key: number } | null>(null);
  const [status, setStatus] = useState<{ text: string; key: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [queue, setQueue] = useState<Overlay[]>([]);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const svgWrap = useRef<HTMLDivElement>(null);
  const svg = () => svgWrap.current?.querySelector('svg') ?? null;

  const say = (text: string) => setStatus({ text, key: Date.now() });
  useEffect(() => {
    if (!status) return;
    const id = window.setTimeout(() => setStatus(null), 2400);
    return () => window.clearTimeout(id);
  }, [status]);

  // Back button / Escape: drop the picked-up person first, then collapse the clues.
  useEffect(() => (armed ? pushBack(() => setArmed(null)) : undefined), [armed]);
  useEffect(() => (cluesExpanded ? pushBack(() => setCluesExpanded(false)) : undefined), [cluesExpanded]);
  useEffect(() => (focusKey ? pushBack(() => setFocusKey(null)) : undefined), [focusKey]);

  // ---------------------------------------------------------------- intro sequence
  useEffect(() => {
    if (isStory) {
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
    haptic('success');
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
      if (!gameRef.current.introSeen) {
        markFichasSeen(people);
        unlockAchievements(fichasAchievement(theme));
        writeGame({ ...gameRef.current, introSeen: true });
      }
    }
  };

  // ---------------------------------------------------------------- timer
  const introActive = !game.introSeen;
  useEffect(() => {
    if (game.finished || introActive || paused) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setGameState((g) => {
        const ng = { ...g, elapsedMs: g.elapsedMs + 1000 };
        gameRef.current = ng;
        return ng;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [game.finished, introActive, paused]);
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
  useEffect(() => (paused ? pushBack(() => setPaused(false)) : undefined), [paused]);

  // ---------------------------------------------------------------- keep the screen on
  // While playing, the screen stays on (thinking without touching it is the whole game),
  // but not forever: after a few idle minutes it may sleep again until the next touch.
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let last = Date.now();
    const poke = () => {
      last = Date.now();
      setIdle(false);
    };
    const id = window.setInterval(() => Date.now() - last > IDLE_MS && setIdle(true), 15_000);
    window.addEventListener('pointerdown', poke, true);
    window.addEventListener('keydown', poke, true);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('pointerdown', poke, true);
      window.removeEventListener('keydown', poke, true);
    };
  }, []);
  const awake = settings.keepAwake && !game.finished && !introActive && !paused && !idle;
  useEffect(() => keepScreenOn(awake), [awake]);
  useEffect(() => () => keepScreenOn(false), []);

  // ---------------------------------------------------------------- board actions
  const board = game.board;
  const finished = !!game.finished;
  const name = (id: string) => personName(theme, id);
  const emoji = (id: string) => theme.characters.get(id)?.emoji ?? '';

  const blockedReason = (cell: number): string | null => {
    const comp = model.companionAt[cell];
    if (comp) {
      const c = theme.companions.get(comp);
      return t('play.blockedCompanion', { what: `${c?.emoji ?? ''} ${c?.name ?? comp}` });
    }
    if (model.blocked[cell]) {
      const o = model.objectAt[cell]!;
      return t('play.blockedObject', { what: `${o.emoji} ${thingPhrases(theme, puzzle, { object: o.id }).thing}` });
    }
    return null;
  };
  const rejectCell = (cell: number) => {
    setFlash({ cell, key: Date.now() });
    haptic('error');
    say(blockedReason(cell) ?? '');
  };
  const clearFocus = () => focusKey && setFocusKey(null);

  /** Placing tidies the notes in that row and column when automatic ✕ are on. */
  const placeOpts = () => ({ tidyN: settings.autoCross ? N : undefined });
  const placePerson = (id: string, cell: number) => {
    const prev = personAt(gameRef.current.board, cell);
    if (update((b) => place(b, id, cell, placeOpts()))) {
      haptic('light');
      if (prev && prev !== id) say(t('play.status.replaced', { name: `${emoji(prev)} ${name(prev)}` }));
    }
  };

  /** Is this cell crossed out automatically right now (row/column of someone placed)? */
  const autoCrossedNow = (cell: number) => settings.autoCross && autoCrossed(model, gameRef.current.board).has(cell);
  /** Says who closes the row or column of an automatically crossed cell. */
  const explainCross = (cell: number) => {
    const by = crossedBy(model, gameRef.current.board, cell);
    if (!by) return;
    haptic('selection');
    say(t(by.line === 'row' ? 'play.status.crossRow' : 'play.status.crossCol', { name: `${emoji(by.person)} ${name(by.person)}` }));
  };

  const tapCell = (cell: number) => {
    if (finished) return;
    setCursor(cell);
    clearFocus();
    const b = gameRef.current.board;
    if (model.blocked[cell]) return rejectCell(cell);
    const occ = personAt(b, cell);
    if (armed) {
      if (notesMode) {
        if (occ) return rejectCell(cell);
        if (autoCrossedNow(cell)) return explainCross(cell);
        update((bb) => toggleNote(bb, cell, armed));
        haptic('selection');
        return;
      }
      if (b.placements[armed] === cell) {
        update((bb) => unplace(bb, armed));
        haptic('selection');
      } else placePerson(armed, cell);
      setArmed(null);
      return;
    }
    if (occ) {
      setArmed(occ);
      haptic('selection');
      return;
    }
    if (notesMode) {
      // Notes with nobody picked: open the cell to pencil in several people at once.
      haptic('medium');
      setOverlay({ kind: 'cell', cell });
      return;
    }
    if (autoCrossedNow(cell) && !b.marks[cell]) return explainCross(cell);
    update((bb) => toggleMark(bb, cell));
    haptic('selection');
  };

  const tapPerson = (id: string) => {
    if (finished) return;
    clearFocus();
    setArmed(armed === id ? null : id);
    haptic('selection');
  };

  const gestures = useGestures({
    svg,
    N,
    enabled: () => !finished,
    occupantAt: (c) => personAt(gameRef.current.board, c),
    canPaint: (c) => !armed && !model.blocked[c] && !personAt(gameRef.current.board, c),
    markedAt: (c) => !!gameRef.current.board.marks[c] || autoCrossedNow(c),
    onTapCell: tapCell,
    onLongPressCell: (cell) => {
      if (finished) return;
      setCursor(cell);
      haptic('medium');
      setOverlay({ kind: 'cell', cell });
    },
    onTapPerson: tapPerson,
    onLongPressPerson: (id) => {
      haptic('medium');
      setOverlay({ kind: 'ficha', id });
    },
    onPaintStart: (cell, mark) => {
      clearFocus();
      remember(gameRef.current.board);
      update((b) => setMark(b, cell, mark), false);
      haptic('selection');
    },
    onPaintCell: (cell, mark) => {
      // Cells already crossed automatically don't get a manual ✕ on top.
      if (model.blocked[cell] || (mark && autoCrossedNow(cell))) return;
      if (update((b) => setMark(b, cell, mark), false)) haptic('selection');
    },
    onPaintEnd: () => {},
    onDragStart: () => {
      clearFocus();
      setArmed(null);
      haptic('light');
    },
    onDrop: (id, to) => {
      const from = gameRef.current.board.placements[id];
      if (to === null) {
        if (from !== undefined) {
          update((b) => unplace(b, id));
          haptic('selection');
          say(t('play.status.removed', { name: `${emoji(id)} ${name(id)}` }));
        }
        return;
      }
      if (to === from) return;
      if (model.blocked[to]) return rejectCell(to);
      setCursor(to);
      placePerson(id, to);
    },
  });

  // ---------------------------------------------------------------- derived
  const lifted = gestures.ghost?.person ?? null;
  const full = isFull(model, board);
  const wrong = settings.checkMistakes ? wrongCells(model, board, solution) : undefined;
  const conflicts = conflictCells(model, board);
  /** Automatic ✕; while dragging someone, their own row and column open up again. */
  const crossed = useMemo(
    () => (settings.autoCross && !finished ? autoCrossed(model, board, lifted) : null),
    [board, settings.autoCross, lifted, finished],
  );
  /** Picked-up person: cells they can't go to (crossed, taken or closed by someone else). */
  const unavailable = useMemo(() => {
    if (!armed || finished) return null;
    const closed = settings.autoCross ? autoCrossed(model, board, armed) : new Set<number>();
    const out = new Set<number>();
    for (let c = 0; c < model.C; c++) {
      const occ = personAt(board, c);
      if (model.blocked[c] || board.marks[c] || closed.has(c) || (occ && occ !== armed)) out.add(c);
    }
    return out;
  }, [armed, board, settings.autoCross, finished]);
  /** Clues and personal rules the placements already contradict. */
  const constraints = useMemo(() => compile(model), [model]);
  const broken = useMemo(
    () => (settings.checkClues && !finished ? brokenConstraints(model, constraints, boardPositions(model, board)) : []),
    [board.placements, settings.checkClues, finished, constraints],
  );
  const brokenKeys = useMemo(() => new Set(broken.map((b) => sourceKey(model, b.source))), [broken]);
  const warnPeople = useMemo(() => new Set(broken.flatMap((b) => b.people.map((p) => people[p]))), [broken]);
  const prevBroken = useRef<Set<string>>(brokenKeys);
  useEffect(() => {
    const fresh = broken.find((b) => !prevBroken.current.has(sourceKey(model, b.source)));
    prevBroken.current = brokenKeys;
    if (!fresh) return;
    const src = fresh.source;
    haptic('warning');
    if (src.kind === 'clue') say(t('play.status.brokenClue', { n: src.index + 1 }));
    else if (src.kind === 'rule') say(t('play.status.brokenRule', { name: `${emoji(people[src.person])} ${name(people[src.person])}` }));
    else say(t('play.status.brokenCulprit'));
  }, [brokenKeys]);
  const focus: Focus | null = useMemo(() => {
    if (!focusKey) return null;
    if (focusKey.startsWith('c')) {
      const clue = puzzle.clues[Number(focusKey.slice(1))];
      return clue ? clueFocus(model, clue) : null;
    }
    const [id, idx] = focusKey.slice(1).split(':');
    const rule = activeRules(theme, id, model.time).find((r) => r.index === Number(idx))?.rule;
    return rule ? ruleFocus(model, id, rule) : null;
  }, [focusKey, model]);
  const prevConflicts = useRef(0);
  useEffect(() => {
    if (conflicts.size > prevConflicts.current) {
      haptic('warning');
      say(t('play.status.conflict'));
    }
    prevConflicts.current = conflicts.size;
  }, [conflicts.size]);
  const prevFull = useRef(full);
  useEffect(() => {
    if (full && !prevFull.current && !finished) haptic('success');
    prevFull.current = full;
  }, [full]);

  // ---------------------------------------------------------------- hint
  const askHint = () => {
    if (finished) return;
    setArmed(null);
    setFocusKey(null);
    setCluesExpanded(false);
    const h = computeHint(model, gameRef.current.board, solution);
    if (h.kind === 'step' || h.kind === 'mistake') writeGame({ ...gameRef.current, hintsUsed: gameRef.current.hintsUsed + 1 });
    haptic('light');
    setOverlay({ kind: 'hint', hint: h });
  };
  const applyHint = (h: Hint) => {
    update((b) => {
      let nb = b;
      if (h.place) nb = place(nb, h.place.person, h.place.cell, placeOpts());
      if (h.emptyCells.length) nb = setMarks(nb, h.emptyCells);
      return nb;
    });
    haptic('light');
    setOverlay(null);
  };

  // ---------------------------------------------------------------- accusation
  const victimRegion = model.regionOf[solution[0]];
  const enRegion = en(getLang(), regionPhrases(theme, puzzle.regions[victimRegion]).def);
  const openAccuse = () => {
    if (finished) return;
    if (!full) {
      haptic('warning');
      say(t('play.accuseHelp'));
      return;
    }
    setArmed(null);
    setOverlay({ kind: 'accuse' });
  };
  const accuse = (friend: string) => {
    const g = gameRef.current;
    if (!boardMatches(model, g.board, solution)) {
      haptic('warning');
      setOverlay({ kind: 'accuse', message: t('wrong.board'), boardWrong: true });
      return;
    }
    if (friend !== puzzle.culprit) {
      writeGame({ ...g, wrongAccusations: g.wrongAccusations + 1, elapsedMs: g.elapsedMs + 30_000 });
      haptic('error');
      const fresh = unlockAchievements(['slander']);
      if (fresh.length) toast(`🏅 ${ACHIEVEMENTS.find((a) => a.id === 'slander')!.title}`);
      const msg = tv('wrong', Math.floor(Math.random() * 1000), { accused: name(friend) });
      setOverlay({ kind: 'accuse', message: msg });
      return;
    }
    const ms = g.elapsedMs;
    writeGame({ ...g, finished: true });
    haptic('success');
    let best = ms;
    let newBest = false;
    if (isStory) {
      const r = recordWin(puzzle.id, ms, g.hintsUsed, g.wrongAccusations);
      best = r.progress.completed[puzzle.id].bestMs;
      newBest = r.newBest;
    } else if (extra?.kind === 'daily') {
      best = recordDaily(extra.date, { ms, hints: g.hintsUsed, wrong: g.wrongAccusations }).ms;
    } else if (extra?.kind === 'random') {
      const st = recordEndless(extra.difficulty, ms, g.hintsUsed === 0 && g.wrongAccusations === 0);
      best = st.bestMs ?? ms;
      newBest = st.solved > 1 && best === ms;
    }
    for (const id of legendary) {
      const log = loadLegendary(id);
      if (!log.solved.includes(puzzleKey)) log.solved.push(puzzleKey);
      saveLegendary(id, log);
    }
    const achievements = unlockAchievements(
      achievementsForWin({ puzzle, theme, ms, hints: g.hintsUsed, wrong: g.wrongAccusations, isCustom: !!isCustom, extra: extra?.kind }),
    );
    setOverlay({ kind: 'result', ms, best, newBest, achievements });
  };

  const restart = async () => {
    setOverlay(null);
    const ok = await confirm({
      title: t('play.restartTitle'),
      message: t('play.restartConfirm'),
      confirm: t('play.restart'),
      cancel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    clearGame(puzzleKey);
    writeHist({ past: [], future: [] });
    writeGame({ ...freshGame(), introSeen: true });
    setArmed(null);
    setPaused(false);
  };

  // ---------------------------------------------------------------- keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (overlay || paused || e.altKey) return;
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && k === 'z') return e.preventDefault(), e.shiftKey ? redo() : undo();
      if (mod && k === 'y') return e.preventDefault(), redo();
      if (mod) return;
      const c = cursor ?? 0;
      const moves: Record<string, number> = { arrowup: -N, arrowdown: N, arrowleft: -1, arrowright: 1 };
      if (k in moves) {
        e.preventDefault();
        const r = rowOf(N, c) + (moves[k] === -N ? -1 : moves[k] === N ? 1 : 0);
        const col = colOf(N, c) + (moves[k] === -1 ? -1 : moves[k] === 1 ? 1 : 0);
        if (r >= 0 && r < N && col >= 0 && col < N) setCursor(r * N + col);
        else if (cursor === null) setCursor(0);
        return;
      }
      if (/^[1-9]$/.test(k) && Number(k) <= people.length) return tapPerson(people[Number(k) - 1]);
      if ((k === 'enter' || k === ' ') && cursor !== null) return e.preventDefault(), tapCell(cursor);
      if (k === 'x' && cursor !== null && !personAt(board, cursor) && !model.blocked[cursor]) return update((b) => toggleMark(b, cursor));
      if ((k === 'backspace' || k === 'delete') && cursor !== null) return update((b) => clearCell(b, cursor));
      if (k === 'n') return setNotesMode(!notesMode);
      if (k === 'u') return undo();
      if (k === 'h') return askHint();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---------------------------------------------------------------- render
  const title = lt(puzzle.title);
  const locNames = puzzle.locations
    .map((l) => theme.locations.get(l))
    .filter(Boolean)
    .map((l) => `${l!.emoji} ${l!.name}`);
  const introduces = extra
    ? extra.kind === 'daily'
      ? `🗞️ ${t('daily.title')} · ${formatDay(extra.date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${t(`diff.${puzzle.difficulty}`)}`
      : `♾️ ${t('extra.endless')} · ${t(`diff.${puzzle.difficulty}`)}`
    : puzzle.introduces
    ? CLUE_TYPES.includes(puzzle.introduces as ClueType)
      ? t('play.introduces.clue', { what: t(`clueName.${puzzle.introduces}`) })
      : t('play.introduces.character', { what: personName(theme, puzzle.introduces) })
    : null;
  const highlight =
    overlay?.kind === 'hint'
      ? { empty: overlay.hint.emptyCells, place: overlay.hint.place?.cell, mistakes: overlay.hint.mistakeCells }
      : null;
  const next = isStory ? nextPuzzleId(puzzle.id) : null;

  // Status line: what a tap will do right now.
  let statusLine;
  if (finished) {
    statusLine = (
      <>
        <span class="status-text status-ok">✅ {t('play.solvedIn', { time: formatTime(game.elapsedMs) })}</span>
        <button class="status-btn" onClick={restart}>{t('play.playAgain')}</button>
      </>
    );
  } else if (status) {
    statusLine = <span class="status-text status-flash" key={status.key}>{status.text}</span>;
  } else if (armed) {
    const at = board.placements[armed];
    statusLine = (
      <>
        <span class="status-text">
          <span class="emoji">{emoji(armed)}</span>{' '}
          {notesMode
            ? t('play.status.armedNotes', { name: name(armed) })
            : at !== undefined
              ? t('play.status.armedPlaced', { name: name(armed), cell: cellLabel(N, at) })
              : t('play.status.armed', { name: name(armed) })}
        </span>
        {at !== undefined && !notesMode && (
          <button
            class="status-btn"
            onClick={() => {
              update((b) => unplace(b, armed));
              setArmed(null);
              haptic('selection');
            }}
          >
            {t('play.remove')}
          </button>
        )}
        <button class="status-icon" onClick={() => setOverlay({ kind: 'ficha', id: armed })} aria-label={t('nav.fichas')}>
          <Icon name="info" size={20} />
        </button>
      </>
    );
  } else if (full) {
    statusLine = <span class="status-text status-ready">🔥 {t('play.status.full')}</span>;
  } else {
    // Teach one thing at a time: placing first, then ✕ marks, then the long-press sheet.
    const key = notesMode
      ? 'play.status.notes'
      : Object.keys(board.placements).length === 0
        ? 'play.status.idle'
        : Object.keys(board.marks).length === 0
          ? 'play.status.idleMark'
          : 'play.status.idleHold';
    statusLine = <span class="status-text muted">{t(key)}</span>;
  }

  return (
    <div class={`screen play ${model.time === 'noche' ? 'is-night' : 'is-day'} ${cluesExpanded ? 'clues-open' : ''}`}>
      <header class="navbar play-nav">
        <div class="navbar-side">
          <button class="nav-back" onClick={() => back()} aria-label={t('nav.back')}>
            <Icon name="back" size={26} stroke={2.4} />
            <span class="nav-back-label">{t('nav.cases')}</span>
          </button>
        </div>
        <div class="navbar-title play-title">
          <div class="play-title-main">{title}</div>
          <div class="play-title-sub">
            {extra?.kind === 'daily' ? `🗞️ ${t('daily.short')} · ` : extra ? '♾️ ' : model.time === 'noche' ? '🌙 ' : '☀️ '}
            {t(`diff.${puzzle.difficulty}`)} · {N}×{N}
          </div>
        </div>
        <div class="navbar-side navbar-actions">
          <button
            class={`timer-btn ${paused ? 'is-paused' : ''}`}
            onClick={() => !finished && setPaused(!paused)}
            aria-label={paused ? t('play.resume') : t('play.pause')}
          >
            <Icon name={paused ? 'play' : 'pause'} size={13} stroke={3} filled={paused} />
            {settings.showTimer && <span>{formatTime(game.elapsedMs)}</span>}
          </button>
          <button class="nav-btn" onClick={() => setOverlay({ kind: 'menu' })} aria-label={t('play.menu')}>
            <Icon name="more" size={24} />
          </button>
        </div>
      </header>

      {warning && <div class="banner banner-warn">{warning}</div>}

      <main class="play-main">
        <div class="play-board">
          <div class="board-wrap" ref={svgWrap} {...gestures.boardHandlers}>
            <Grid
              model={model}
              board={board}
              selected={cursor}
              autoCross={crossed}
              unavailable={unavailable}
              wrong={wrong}
              warnPeople={warnPeople}
              conflicts={conflicts}
              highlight={highlight}
              legendary={legendary}
              armed={armed}
              lifted={lifted}
              dropTarget={gestures.ghost ? gestures.dropTarget : null}
              pressed={gestures.pressed}
              focus={focus}
              flash={flash}
            />
          </div>
        </div>
        <div class="play-side">
          <div class={`status-line ${armed ? 'is-armed' : ''}`} role="status" aria-live="polite">
            {statusLine}
          </div>
          <Tray
            model={model}
            board={board}
            armed={armed}
            lifted={lifted}
            legendary={legendary}
            focusPeople={new Set(focus?.people ?? [])}
            warnPeople={warnPeople}
            handlers={gestures.trayHandlers}
          />
        <CluePanel
          model={model}
          board={board}
          showFormal={settings.showFormal}
          expanded={cluesExpanded}
          focusKey={focusKey}
          armed={armed}
          broken={brokenKeys}
          onToggleExpanded={() => setCluesExpanded(!cluesExpanded)}
          onToggleStruck={(i) => {
            update((b) => toggleStruck(b, i));
            haptic('selection');
          }}
          onFocus={(key) => {
            haptic('selection');
            setFocusKey(focusKey === key ? null : key);
            setCluesExpanded(false);
          }}
        />
        </div>
        {paused && (
          <div class="pause-cover">
            <div class="pause-card">
              <Icon name="pause" size={34} stroke={2.6} />
              <h2>{t('play.paused')}</h2>
              <p class="muted">{formatTime(game.elapsedMs)}</p>
              <button class="btn btn-primary btn-large" onClick={() => setPaused(false)}>
                {t('play.resume')}
              </button>
            </div>
          </div>
        )}
      </main>

      <nav class="toolbar" aria-label={t('play.tools')}>
        <button class="tool" onClick={undo} disabled={!hist.past.length || finished}>
          <Icon name="undo" />
          <span>{t('play.undo')}</span>
        </button>
        <button class="tool" onClick={redo} disabled={!hist.future.length || finished}>
          <Icon name="redo" />
          <span>{t('play.redo')}</span>
        </button>
        <button
          class={`tool ${notesMode ? 'is-on' : ''}`}
          onClick={() => {
            setNotesMode(!notesMode);
            haptic('selection');
          }}
          aria-pressed={notesMode}
          disabled={finished}
        >
          <Icon name="pencil" />
          <span>{t('play.notes')}</span>
        </button>
        <button class="tool" onClick={askHint} disabled={finished}>
          <Icon name="bulb" />
          <span>{t('play.hint')}</span>
        </button>
        <button class={`tool tool-accuse ${full && !finished ? 'is-ready' : ''}`} onClick={openAccuse} disabled={finished}>
          <Icon name="flame" filled={full && !finished} />
          <span>{t('play.accuse')}</span>
        </button>
      </nav>

      {gestures.ghost && (
        <div class="drag-ghost" ref={gestures.ghostRef} aria-hidden="true">
          <span class="emoji">{emoji(gestures.ghost.person)}</span>
        </div>
      )}

      {overlay?.kind === 'legendary' && <LegendaryDialog id={overlay.id} model={model} puzzleId={puzzle.id} onClose={nextInQueue} />}
      {overlay?.kind === 'intro' && (
        <IntroDialog
          puzzle={puzzle}
          model={model}
          introduces={introduces}
          locNames={locNames}
          onClose={game.introSeen ? () => setOverlay(null) : nextInQueue}
        />
      )}
      {overlay?.kind === 'newFichas' && <NewFichasDialog ids={overlay.ids} model={model} onClose={nextInQueue} />}
      {overlay?.kind === 'cell' && (
        <CellSheet
          cell={overlay.cell}
          model={model}
          board={board}
          onClose={() => setOverlay(null)}
          crossNote={(() => {
            if (!crossed?.has(overlay.cell)) return null;
            const by = crossedBy(model, board, overlay.cell);
            return by ? t(by.line === 'row' ? 'picker.crossRow' : 'picker.crossCol', { name: `${emoji(by.person)} ${name(by.person)}` }) : null;
          })()}
          onPlace={(id) => {
            placePerson(id, overlay.cell);
            setOverlay(null);
          }}
          onToggleNote={(id) => {
            update((b) => toggleNote(b, overlay.cell, id));
            haptic('selection');
          }}
          onToggleMark={() => {
            update((b) => toggleMark(b, overlay.cell));
            setOverlay(null);
          }}
          onClear={() => {
            update((b) => clearCell(b, overlay.cell));
            setOverlay(null);
          }}
        />
      )}
      {overlay?.kind === 'hint' && (
        <HintSheet hint={overlay.hint} used={game.hintsUsed} onApply={() => applyHint(overlay.hint)} onClose={() => setOverlay(null)} />
      )}
      {overlay?.kind === 'accuse' && (
        <AccuseSheet
          puzzle={puzzle}
          model={model}
          board={board}
          message={overlay.message}
          boardWrong={overlay.boardWrong}
          onAccuse={accuse}
          onRetry={() => setOverlay({ kind: 'accuse' })}
          onClose={() => setOverlay(null)}
        />
      )}
      {overlay?.kind === 'result' && (
        <ResultDialog
          puzzle={puzzle}
          model={model}
          ms={overlay.ms}
          best={overlay.best}
          newBest={overlay.newBest}
          hints={game.hintsUsed}
          wrong={game.wrongAccusations}
          achievements={overlay.achievements}
          isCustom={isCustom}
          extra={extra?.kind}
          streak={extra?.kind === 'daily' ? dailyStreak(extra.date) : undefined}
          enRegion={enRegion}
          hasNext={!!next || extra?.kind === 'random'}
          nextLabel={extra?.kind === 'random' ? t('extra.another') : undefined}
          onNext={() => {
            if (extra?.kind === 'random') extra.onAnother();
            else if (next) navigate(`play/${next}`, { replace: true });
          }}
          onShare={() => {
            const txt =
              extra?.kind === 'daily'
                ? t('daily.shareText', {
                    date: formatDay(extra.date),
                    diff: t(`diff.${puzzle.difficulty}`),
                    time: formatTime(overlay.ms),
                    hints: game.hintsUsed,
                    wrong: game.wrongAccusations,
                    streak: dailyStreak(extra.date),
                  })
                : t('result.shareText', { victim: name(puzzle.victim), title, time: formatTime(overlay.ms) });
            shareText(txt).then((r) => r === 'copied' && toast(t('result.copied')));
          }}
          onView={() => setOverlay(null)}
          onHome={() => back()}
        />
      )}
      {overlay?.kind === 'ficha' && <FichaSheet id={overlay.id} model={model} onClose={() => setOverlay(null)} />}
      {overlay?.kind === 'menu' && (
        <MenuSheet
          checkMistakes={settings.checkMistakes}
          onCheckMistakes={(v) => setSettings({ ...settings, checkMistakes: v })}
          checkClues={settings.checkClues}
          onCheckClues={(v) => setSettings({ ...settings, checkClues: v })}
          marks={Object.keys(board.marks).length}
          notes={Object.keys(board.notes).length}
          onClearMarks={() => {
            const n = Object.keys(gameRef.current.board.marks).length;
            update(clearMarks);
            setOverlay(null);
            haptic('light');
            say(t('play.status.clearedMarks', { n }));
          }}
          onClearNotes={() => {
            const n = Object.keys(gameRef.current.board.notes).length;
            update(clearNotes);
            setOverlay(null);
            haptic('light');
            say(t('play.status.clearedNotes', { n }));
          }}
          onIntro={() => setOverlay({ kind: 'intro' })}
          onRules={() => navigate('como-jugar')}
          onFichas={() => navigate('fichas')}
          onRestart={restart}
          onClose={() => setOverlay(null)}
        />
      )}
    </div>
  );
}
