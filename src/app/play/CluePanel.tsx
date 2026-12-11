import type { Model } from '../../engine/model';
import { activeRules } from '../../engine/rules';
import { clueFormal, clueText, ruleFormal } from '../../engine/text';
import { t } from '../../i18n';
import type { BoardState } from '../../storage/progress';
import { Icon } from '../ui/icons';
import { useEffect, useRef } from 'preact/hooks';
import { clueFocus, ruleFocus } from './focus';

export type FocusKey = `c${number}` | `r${string}:${number}`;

interface Props {
  model: Model;
  board: BoardState;
  showFormal: boolean;
  expanded: boolean;
  focusKey: FocusKey | null;
  /** Picked-up person: their clues and rules stand out, the rest step back. */
  armed?: string | null;
  /** Keys (`c3`, `rPepe:0`) of clues and rules the board already contradicts. */
  broken?: Set<string>;
  onToggleExpanded: () => void;
  onToggleStruck: (clue: number) => void;
  onFocus: (key: FocusKey) => void;
}

/**
 * Clues as a checklist: the numbered circle ticks a clue off, tapping the text lights up
 * what it talks about on the board. Below, the fichas rules that apply in this case.
 */
export function CluePanel({ model: m, board, showFormal, expanded, focusKey, armed, broken, onToggleExpanded, onToggleStruck, onFocus }: Props) {
  const theme = m.theme;
  const clues = m.puzzle.clues;
  const done = board.struck.length;
  const rules = m.people.flatMap((id) => activeRules(theme, id, m.time).map(({ rule, index }) => ({ id, rule, index })));
  const clueMentions = (i: number) => !!armed && clueFocus(m, clues[i]).people.includes(armed);
  const ruleMentions = (id: string, rule: (typeof rules)[number]['rule']) => !!armed && (id === armed || ruleFocus(m, id, rule).people.includes(armed));
  const nBroken = broken?.size ? [...broken].filter((k) => k !== 'culprit').length : 0;
  const rel = (yes: boolean) => (armed ? (yes ? 'is-related' : 'is-unrelated') : '');

  // Picking someone up scrolls their first clue into view (inside the panel only).
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scroller.current;
    if (!armed || !box) return;
    const el = box.querySelector<HTMLElement>('.is-related');
    if (!el) return;
    const top = el.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTo({ top: Math.max(0, top - 6), behavior: 'smooth' });
  }, [armed]);

  return (
    <section class={`clue-panel ${expanded ? 'is-expanded' : ''} ${armed ? 'has-armed' : ''}`} aria-label={t('play.clues')}>
      <button class="clue-head" onClick={onToggleExpanded} aria-expanded={expanded}>
        <span class="clue-head-title">{t('play.clues')}</span>
        {nBroken > 0 && <span class="clue-broken-badge">⚠️ {nBroken}</span>}
        <span class="clue-count">{t('play.cluesDone', { n: done, total: clues.length })}</span>
        <Icon name={expanded ? 'chevronDown' : 'chevronUp'} size={20} class="clue-chevron" />
      </button>
      <div class="clue-scroll" ref={scroller}>
        <ul class="clue-list">
          {clues.map((c, i) => {
            const struck = board.struck.includes(i);
            const key: FocusKey = `c${i}`;
            const bad = !!broken?.has(key);
            return (
              <li key={i} class={`clue ${struck ? 'is-done' : ''} ${focusKey === key ? 'is-focus' : ''} ${bad ? 'is-broken' : ''} ${rel(clueMentions(i))}`}>
                <button
                  class="clue-check"
                  aria-pressed={struck}
                  aria-label={t(struck ? 'play.clueUndone' : 'play.clueDone', { n: i + 1 })}
                  onClick={() => onToggleStruck(i)}
                >
                  {struck ? <Icon name="check" size={16} stroke={3} /> : i + 1}
                </button>
                <button class="clue-body" onClick={() => onFocus(key)}>
                  {bad && <span class="clue-warn">{t('play.clueBroken')}</span>}
                  <span class="clue-text">{clueText(theme, m.puzzle, c, i)}</span>
                  {showFormal && <span class="clue-formal">{clueFormal(theme, m.puzzle, c)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {rules.length > 0 && (
          <>
            <h3 class="clue-sub">{t('play.houseRules')}</h3>
            <ul class="clue-list">
              {rules.map(({ id, rule, index }) => {
                const key: FocusKey = `r${id}:${index}`;
                const bad = !!broken?.has(key);
                return (
                  <li key={key} class={`clue clue-rule ${focusKey === key ? 'is-focus' : ''} ${bad ? 'is-broken' : ''} ${rel(ruleMentions(id, rule))}`}>
                    <span class="clue-avatar emoji" aria-hidden="true">{theme.characters.get(id)?.emoji}</span>
                    <button class="clue-body" onClick={() => onFocus(key)}>
                      {bad && <span class="clue-warn">{t('play.ruleBroken')}</span>}
                      <span class="clue-text">
                        <b>{theme.characters.get(id)?.name}</b> · {ruleFormal(theme, rule)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <p class="clue-foot">
          <Icon name="info" size={16} /> {t('accuse.help')}
        </p>
      </div>
    </section>
  );
}
