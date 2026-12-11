import type { Theme } from '../../engine/theme';
import { ruleFormal, ruleTexts } from '../../engine/text';
import { t } from '../../i18n';

interface Props {
  theme: Theme;
  id: string;
  hidden?: boolean;
  stats?: string[];
  isNew?: boolean;
  compact?: boolean;
}

/** Character card ("Ficha") with cheeky rule text and the formal rule. */
export function FichaCard({ theme, id, hidden, stats, isNew, compact }: Props) {
  const ch = theme.characters.get(id);
  if (!ch) return null;
  const legendary = ch.rarity === 'legendary';
  if (hidden) {
    return (
      <div class="ficha ficha-hidden">
        <div class="ficha-emoji">❔</div>
        <div class="ficha-body">
          <div class="ficha-name">{t('fichas.unknown')}</div>
          <p class="ficha-rule muted">{t('fichas.unknownHelp')}</p>
        </div>
      </div>
    );
  }
  const rules = theme.rulesOf(id);
  const texts = ruleTexts(theme, id);
  return (
    <div class={`ficha ${legendary ? 'ficha-legendary' : ''} ${compact ? 'ficha-compact' : ''}`}>
      <div class="ficha-emoji">{ch.emoji}</div>
      <div class="ficha-body">
        <div class="ficha-name">
          {ch.name}
          {legendary && <span class="badge badge-legendary">{t('fichas.legendary')}</span>}
          {isNew && <span class="badge">{t('fichas.new')}</span>}
        </div>
        {texts.map((txt) => (
          <p class="ficha-quote" key={txt}>“{txt}”</p>
        ))}
        {rules.length > 0 ? (
          <ul class="ficha-rules">
            {rules.map((r, i) => (
              <li key={i}>{ruleFormal(theme, r)}</li>
            ))}
          </ul>
        ) : (
          !theme.isVictim(id) && !legendary && <p class="ficha-rule muted">{t('fichas.noRules')}</p>
        )}
        {!compact && (ch.lore ?? []).filter((l) => !texts.some((x) => x.includes(l))).map((l) => <p class="ficha-lore" key={l}>{l}</p>)}
        {stats?.map((s) => (
          <p class="ficha-stat" key={s}>{s}</p>
        ))}
      </div>
    </div>
  );
}

/** "Avistado 1 vez" / "Avistado N veces". */
export const sightingsText = (n: number) => (n === 1 ? t('fichas.sightings1') : t('fichas.sightings', { n }));
