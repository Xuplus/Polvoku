import { cellLabel, type Model } from '../../engine/model';
import { t } from '../../i18n';
import type { BoardState } from '../../storage/progress';

interface Props {
  model: Model;
  board: BoardState;
  armed: string | null;
  lifted: string | null;
  legendary: Set<string>;
  focusPeople: Set<string>;
  /** People whose position breaks a clue or a rule. */
  warnPeople?: Set<string>;
  handlers: (person: string) => Record<string, unknown>;
}

/** The people of the case. Tap to pick someone up, drag onto the board, long-press for their ficha. */
export function Tray({ model: m, board, armed, lifted, legendary, focusPeople, warnPeople, handlers }: Props) {
  const theme = m.theme;
  return (
    <div class={`tray ${m.people.length > 6 ? 'tray-many' : ''}`} role="toolbar" aria-label={t('play.people')}>
      {m.people.map((id) => {
        const ch = theme.characters.get(id);
        const at = board.placements[id];
        const placed = at !== undefined;
        const victim = id === m.puzzle.victim;
        const cls = [
          'tray-token',
          placed && 'is-placed',
          armed === id && 'is-armed',
          lifted === id && 'is-lifted',
          victim && 'is-victim',
          legendary.has(id) && 'is-shiny',
          focusPeople.has(id) && 'is-focus',
          placed && warnPeople?.has(id) && 'is-warn',
        ]
          .filter(Boolean)
          .join(' ');
        const label = `${ch?.name ?? id}${victim ? `, ${t('picker.victim')}` : ''}${placed ? `, ${cellLabel(m.N, at)}` : ''}`;
        return (
          <button key={id} class={cls} aria-pressed={armed === id} aria-label={label} {...handlers(id)}>
            <span class="tray-avatar">
              <span class="emoji">{ch?.emoji}</span>
              {placed && <span class="tray-pos">{cellLabel(m.N, at)}</span>}
              {victim && <span class="tray-victim" aria-hidden="true">💋</span>}
              {theme.rulesOf(id).length > 0 && <span class="tray-rule" aria-hidden="true" />}
            </span>
            <span class="tray-name">{ch?.name}</span>
          </button>
        );
      })}
    </div>
  );
}
