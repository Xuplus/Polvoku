import { cellLabel, type Model } from '../../engine/model';
import { personName, regionPhrases, storyText, thingPhrases } from '../../engine/text';
import type { Puzzle } from '../../engine/types';
import { hash, lt, t, tv } from '../../i18n';
import { loadLegendary, type BoardState } from '../../storage/progress';
import { ACHIEVEMENTS } from '../achievements';
import { FichaCard, sightingsText } from '../components/FichaCard';
import { Modal } from '../components/Modal';
import { formatTime } from '../format';
import type { Hint } from '../hint';
import { Icon } from '../ui/icons';

// ------------------------------------------------------------------ cell sheet (long-press)

interface CellSheetProps {
  cell: number;
  model: Model;
  board: BoardState;
  /** Why the cell is crossed out automatically, if it is. */
  crossNote?: string | null;
  onClose: () => void;
  onPlace: (id: string) => void;
  onToggleNote: (id: string) => void;
  onToggleMark: () => void;
  onClear: () => void;
}

export function CellSheet({ cell, model: m, board, crossNote, onClose, onPlace, onToggleNote, onToggleMark, onClear }: CellSheetProps) {
  const theme = m.theme;
  const region = regionPhrases(theme, m.puzzle.regions[m.regionOf[cell]]).name;
  const obj = m.objectAt[cell];
  const comp = m.companionAt[cell];
  const notes = new Set(board.notes[cell] ?? []);
  const occupant = Object.entries(board.placements).find(([, c]) => c === cell)?.[0];
  const title = (
    <>
      <span class="sheet-kicker">{cellLabel(m.N, cell)}</span> {region}
    </>
  );
  return (
    <Modal variant="sheet" className="cell-sheet" onClose={onClose} title={title} label={`${cellLabel(m.N, cell)} · ${region}`}>
      {comp ? (
        <p class="sheet-note">{t('picker.companion', { what: `${theme.companions.get(comp)?.emoji} ${theme.companions.get(comp)?.name}` })}</p>
      ) : m.blocked[cell] ? (
        <p class="sheet-note">{t('picker.blocked', { what: `${obj?.emoji} ${thingPhrases(theme, m.puzzle, { object: obj!.id }).thing}` })}</p>
      ) : (
        <>
          {obj && <p class="sheet-note">{t('picker.on', { what: `${obj.emoji} ${thingPhrases(theme, m.puzzle, { object: obj.id }).thing}` })}</p>}
          {crossNote && !occupant && <p class="sheet-note sheet-note-cross">✕ {crossNote}</p>}
          <h4 class="sheet-section">{t('picker.place')}</h4>
          <div class="pick-grid">
            {m.people.map((id) => {
              const ch = theme.characters.get(id);
              const at = board.placements[id];
              return (
                <button
                  key={id}
                  class={`pick ${id === m.puzzle.victim ? 'is-victim' : ''} ${at === cell ? 'is-on' : ''} ${at !== undefined && at !== cell ? 'is-placed' : ''}`}
                  onClick={() => onPlace(id)}
                >
                  <span class="emoji pick-emoji">{ch?.emoji}</span>
                  <span class="pick-name">{ch?.name}</span>
                  {at !== undefined && at !== cell && <span class="pick-tag">{cellLabel(m.N, at)}</span>}
                </button>
              );
            })}
          </div>
          {!occupant && !crossNote && !board.marks[cell] && (
            <>
              <h4 class="sheet-section">{t('picker.notesTitle')}</h4>
              <div class="note-chips">
                {m.people.map((id) => (
                  <button key={id} class={`note-chip ${notes.has(id) ? 'is-on' : ''}`} aria-pressed={notes.has(id)} onClick={() => onToggleNote(id)}>
                    <span class="emoji">{theme.characters.get(id)?.emoji}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          <div class="sheet-actions">
            {!occupant && (!crossNote || board.marks[cell]) && (
              <button class="btn" onClick={onToggleMark}>
                <Icon name="cross" size={18} /> {board.marks[cell] ? t('picker.unmark') : t('picker.mark')}
              </button>
            )}
            <button class="btn" onClick={onClear}>
              <Icon name="trash" size={18} /> {t('picker.clear')}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ hint

export function HintSheet({ hint, used, onApply, onClose }: { hint: Hint; used: number; onApply: () => void; onClose: () => void }) {
  return (
    <Modal
      variant="sheet"
      className="hint-sheet"
      dim={false}
      onClose={onClose}
      title={
        <>
          <span class="emoji">🕵️</span> {t('hint.titleShort')}
        </>
      }
    >
      {hint.context.length > 0 && (
        <details class="hint-context">
          <summary>{t('hint.why')}</summary>
          <ol>{hint.context.map((c, i) => <li key={i}>{c}</li>)}</ol>
        </details>
      )}
      <p class="hint-text">{hint.text}</p>
      {hint.consequence && <p class="hint-consequence">{hint.consequence}</p>}
      <p class="sheet-foot">{t('hint.count', { n: used })}</p>
      <div class="sheet-actions">
        <button class="btn" onClick={onClose}>{t('hint.close')}</button>
        {hint.kind === 'step' && <button class="btn btn-primary" onClick={onApply}>{t('hint.apply')}</button>}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ accusation

interface AccuseProps {
  puzzle: Puzzle;
  model: Model;
  /** The player's board: friends it puts in the victim's zone get a tag. */
  board?: BoardState;
  message?: string;
  wrong?: boolean;
  boardWrong?: boolean;
  onAccuse: (id: string) => void;
  onRetry: () => void;
  onClose: () => void;
}

export function AccuseSheet({ puzzle, model: m, board, message, boardWrong, onAccuse, onRetry, onClose }: AccuseProps) {
  const theme = m.theme;
  const victim = theme.characters.get(puzzle.victim);
  // Read off the player's own board (not the solution): who shares the victim's zone there.
  const vCell = board?.placements[puzzle.victim];
  const withVictim = (id: string) =>
    vCell !== undefined && board!.placements[id] !== undefined && m.regionOf[board!.placements[id]] === m.regionOf[vCell];
  return (
    <Modal variant="sheet" className="accuse-sheet" onClose={onClose} title={t('accuse.title', { victim: personName(theme, puzzle.victim) })}>
      {message ? (
        <>
          <div class={`roast ${boardWrong ? '' : 'roast-bad'}`}>
            <span class="roast-emoji emoji">{boardWrong ? '🤔' : '🙊'}</span>
            <p>{message}</p>
          </div>
          {!boardWrong && <p class="sheet-foot">{t('accuse.penalty')}</p>}
          <div class="sheet-actions">
            <button class="btn btn-primary" onClick={boardWrong ? onClose : onRetry}>{boardWrong ? t('accuse.review') : t('accuse.retry')}</button>
          </div>
        </>
      ) : (
        <>
          <div class="accuse-victim">
            <span class="emoji">{victim?.emoji}</span>
            <span>{t('accuse.help')}</span>
          </div>
          <div class="accuse-grid">
            {puzzle.friends.map((id) => (
              <button key={id} class={`accuse-btn ${withVictim(id) ? 'is-with' : ''}`} onClick={() => onAccuse(id)}>
                <span class="emoji accuse-emoji">{theme.characters.get(id)?.emoji}</span>
                <span class="accuse-name">{personName(theme, id)}</span>
                {withVictim(id) && <span class="accuse-tag">{t('accuse.withVictim', { victim: victim?.emoji ?? '💋' })}</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ result

interface ResultProps {
  puzzle: Puzzle;
  model: Model;
  ms: number;
  best: number;
  newBest: boolean;
  hints: number;
  wrong: number;
  achievements: string[];
  isCustom?: boolean;
  /** Generated case: the daily shows the streak instead of a best time. */
  extra?: 'daily' | 'random';
  streak?: number;
  enRegion: string;
  hasNext: boolean;
  nextLabel?: string;
  onNext: () => void;
  onShare: () => void;
  onView: () => void;
  onHome: () => void;
}

const CONFETTI = ['🔥', '💋', '🍻', '✨', '💘', '🍸', '🎉'];

export function ResultDialog(p: ResultProps) {
  const theme = p.model.theme;
  const culprit = theme.characters.get(p.puzzle.culprit);
  const victim = theme.characters.get(p.puzzle.victim);
  return (
    <Modal variant="center" className="result-modal" label={t('result.title')}>
      <div class="confetti-burst" aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => (
          <span key={i} class="confetti-bit emoji" style={{ '--i': i, '--x': `${((i * 37) % 100) - 50}`, '--d': `${(i % 5) * 60}ms` } as Record<string, string | number>}>
            {CONFETTI[i % CONFETTI.length]}
          </span>
        ))}
      </div>
      <div class="result-pair" aria-hidden="true">
        <span class="emoji">{culprit?.emoji}</span>
        <span class="result-heart emoji">💘</span>
        <span class="emoji">{victim?.emoji}</span>
      </div>
      <h2 class="result-title">{t('result.title')}</h2>
      <p class="win-text">
        {tv(theme.isLegendary(p.puzzle.culprit) ? 'win.legendary' : 'win', hash(p.puzzle.id), {
          culprit: personName(theme, p.puzzle.culprit),
          victim: personName(theme, p.puzzle.victim),
          enRegion: p.enRegion,
        })}
      </p>
      <div class="stats">
        <div>
          <span>{t('result.time')}</span>
          <b>{formatTime(p.ms)}</b>
        </div>
        {p.extra === 'daily' ? (
          <div>
            <span>{t('daily.streak')}</span>
            <b>🔥 {p.streak ?? 1}</b>
          </div>
        ) : (
          !p.isCustom && (
            <div>
              <span>{t('result.best')}</span>
              <b>{formatTime(p.best)}</b>
            </div>
          )
        )}
        <div>
          <span>{t('result.hints')}</span>
          <b>{p.hints}</b>
        </div>
        <div>
          <span>{t('result.wrong')}</span>
          <b>{p.wrong}</b>
        </div>
      </div>
      {p.newBest && <p class="tip">🏆 {t('result.newBest')}</p>}
      {p.achievements.length > 0 && (
        <div class="ach-unlocked">
          <h4>{t('result.achievements')}</h4>
          {p.achievements.map((id) => {
            const a = ACHIEVEMENTS.find((x) => x.id === id);
            return a ? (
              <div key={id} class="ach-row">
                <span class="emoji">{a.icon}</span>
                <div>
                  <b>{a.title}</b>
                  <div class="muted small">{a.desc}</div>
                </div>
              </div>
            ) : null;
          })}
        </div>
      )}
      <div class="col-btns">
        {p.hasNext && (
          <button class="btn btn-primary btn-large" onClick={p.onNext}>
            {p.nextLabel ?? t('result.next')} <Icon name="forward" size={18} stroke={2.6} />
          </button>
        )}
        <button class="btn" onClick={p.onShare}>
          <Icon name="share" size={18} /> {t('result.share')}
        </button>
        <div class="row-btns">
          <button class="btn btn-plain" onClick={p.onView}>{t('result.view')}</button>
          <button class="btn btn-plain" onClick={p.onHome}>{t('result.home')}</button>
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ menu

interface MenuProps {
  checkMistakes: boolean;
  onCheckMistakes: (v: boolean) => void;
  checkClues: boolean;
  onCheckClues: (v: boolean) => void;
  /** How many ✕ and noted cells there are (to offer clearing them). */
  marks: number;
  notes: number;
  onClearMarks: () => void;
  onClearNotes: () => void;
  onIntro: () => void;
  onRules: () => void;
  onFichas: () => void;
  onRestart: () => void;
  onClose: () => void;
}

export function MenuSheet(p: MenuProps) {
  return (
    <Modal variant="sheet" onClose={p.onClose} title={t('play.menu')}>
      <div class="list-group">
        <button class="list-row" onClick={p.onIntro}>
          <Icon name="chat" class="list-icon" /> <span class="list-label">{t('play.showIntro')}</span>
        </button>
        <label class="list-row">
          <Icon name="warn" class="list-icon" /> <span class="list-label">{t('play.checkClues')}</span>
          <input type="checkbox" class="switch" checked={p.checkClues} onChange={(e) => p.onCheckClues((e.target as HTMLInputElement).checked)} />
        </label>
        <label class="list-row">
          <Icon name="eye" class="list-icon" /> <span class="list-label">{t('play.checkMistakes')}</span>
          <input type="checkbox" class="switch" checked={p.checkMistakes} onChange={(e) => p.onCheckMistakes((e.target as HTMLInputElement).checked)} />
        </label>
        <button class="list-row" onClick={p.onRules}>
          <Icon name="book" class="list-icon" /> <span class="list-label">{t('play.rules')}</span>
          <Icon name="forward" size={18} class="list-chevron" />
        </button>
        <button class="list-row" onClick={p.onFichas}>
          <Icon name="card" class="list-icon" /> <span class="list-label">{t('nav.fichas')}</span>
          <Icon name="forward" size={18} class="list-chevron" />
        </button>
      </div>
      <div class="list-group">
        <button class="list-row" onClick={p.onClearMarks} disabled={!p.marks}>
          <Icon name="cross" class="list-icon" /> <span class="list-label">{t('play.clearMarks')}</span>
          {p.marks > 0 && <span class="list-value">{p.marks}</span>}
        </button>
        <button class="list-row" onClick={p.onClearNotes} disabled={!p.notes}>
          <Icon name="eraser" class="list-icon" /> <span class="list-label">{t('play.clearNotes')}</span>
          {p.notes > 0 && <span class="list-value">{p.notes}</span>}
        </button>
      </div>
      <p class="list-footer">{t('play.clearHint')}</p>
      <div class="list-group">
        <button class="list-row list-destructive" onClick={p.onRestart}>
          <Icon name="restart" class="list-icon" /> <span class="list-label">{t('play.restart')}</span>
        </button>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ intro sequence

export function IntroDialog({ puzzle, model: m, introduces, locNames, onClose }: { puzzle: Puzzle; model: Model; introduces: string | null; locNames: string[]; onClose: () => void }) {
  const title = lt(puzzle.title);
  return (
    <Modal variant="center" className="intro-modal" onClose={onClose} label={title}>
      <div class="chat-head">
        <span class="chat-avatar">🔥</span>
        <div>
          <div class="chat-name">{t('play.groupChat')}</div>
          <div class="chat-meta">
            {t(`time.${m.time}`)} · {locNames.join(' · ')}
          </div>
        </div>
      </div>
      <div class="chat-thread">
        <div class="chat-bubble">
          <div class="chat-sender">{t('play.groupSender')}</div>
          <h3>{title}</h3>
          {storyText(m.theme, puzzle, lt(puzzle.intro) || t('intro.default'))
            .split('\n')
            .map((line, i) => (
              <p key={i}>{line}</p>
            ))}
        </div>
      </div>
      {introduces && <p class="tip">{introduces}</p>}
      <button class="btn btn-primary btn-large" onClick={onClose}>{t('play.start')}</button>
    </Modal>
  );
}

export function LegendaryDialog({ id, model: m, puzzleId, onClose }: { id: string; model: Model; puzzleId: string; onClose: () => void }) {
  const theme = m.theme;
  return (
    <Modal variant="center" className="legendary-modal" onClose={onClose}>
      <div class="sparkles" aria-hidden="true">✨🦄✨</div>
      <h2 class="legendary-title">{t('alberto.banner').replace('Alberto', personName(theme, id))}</h2>
      <div class="legendary-token">{theme.characters.get(id)?.emoji}</div>
      <p class="legendary-reaction">{tv('alberto.reactions', hash(puzzleId))}</p>
      <p class="muted small">{sightingsText(loadLegendary(id).sightings)}</p>
      <button class="btn btn-primary btn-large" onClick={onClose}>{t('play.gotIt')}</button>
    </Modal>
  );
}

export function NewFichasDialog({ ids, model: m, onClose }: { ids: string[]; model: Model; onClose: () => void }) {
  return (
    <Modal variant="center" onClose={onClose} label={t('play.newFichas')}>
      <h2>{t('play.newFichas')}</h2>
      <p class="muted">{t('play.newFichasHelp')}</p>
      <div class="ficha-list">
        {ids.map((id) => (
          <FichaCard key={id} theme={m.theme} id={id} isNew compact />
        ))}
      </div>
      <button class="btn btn-primary btn-large" onClick={onClose}>{t('play.gotIt')}</button>
    </Modal>
  );
}

export function FichaSheet({ id, model: m, onClose }: { id: string; model: Model; onClose: () => void }) {
  const theme = m.theme;
  return (
    <Modal variant="sheet" onClose={onClose} label={personName(theme, id)}>
      <FichaCard theme={theme} id={id} />
      {theme.companionsOf(id).map((c) => (
        <p key={c.id} class="muted">
          {c.emoji} {c.name}: {t('fichas.companionOf', { owner: personName(theme, id) })}
        </p>
      ))}
    </Modal>
  );
}
