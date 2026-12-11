import { useEffect, useState } from 'preact/hooks';
import { defaultTheme } from '../../engine/defaultTheme';
import type { Puzzle } from '../../engine/types';
import { t } from '../../i18n';
import { loadLegendary, loadProgress, loadSeenFichas } from '../../storage/progress';
import { FichaCard, sightingsText } from '../components/FichaCard';
import { Modal } from '../components/Modal';
import { Screen } from '../components/Screen';
import { loadAllPuzzles } from '../data';
import { haptic } from '../ui/haptics';

export function Fichas() {
  const theme = defaultTheme();
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    loadAllPuzzles().then(setPuzzles);
  }, []);
  const progress = loadProgress();
  const solved = puzzles.filter((p) => progress.completed[p.id]);
  const seen = new Set(loadSeenFichas());
  const isHidden = (id: string) => theme.isLegendary(id) && !seen.has(id) && loadLegendary(id).sightings === 0;
  const stats = (id: string): string[] => {
    const out: string[] = [];
    const appeared = solved.filter((p) => p.victim === id || p.friends.includes(id)).length;
    const caught = solved.filter((p) => p.culprit === id).length;
    if (theme.isLegendary(id)) out.push(sightingsText(loadLegendary(id).sightings));
    if (appeared) out.push(t('fichas.appeared', { n: appeared }));
    if (caught) out.push(t('fichas.caught', { n: caught }));
    return out;
  };
  const tile = (id: string, emoji: string, name: string, sub?: string) => {
    const hidden = isHidden(id);
    const legendary = theme.isLegendary(id);
    const hasRules = theme.rulesOf(id).length > 0;
    return (
      <button
        key={id}
        class={`ficha-tile ${legendary && !hidden ? 'is-legendary' : ''} ${hidden ? 'is-hidden' : ''}`}
        onClick={() => {
          haptic('selection');
          setOpen(id);
        }}
      >
        {hasRules && !hidden && <span class="rule-dot" aria-label={t('fichas.hasRules')} />}
        <span class="emoji">{hidden ? '❔' : emoji}</span>
        <span class="ficha-tile-name">{hidden ? t('fichas.unknown') : name}</span>
        {sub && <span class="ficha-tile-sub">{sub}</span>}
      </button>
    );
  };
  const caughtCount = (id: string) => solved.filter((p) => p.culprit === id).length;
  return (
    <Screen title={t('fichas.title')} large tabbed scrollKey="fichas" largeExtra={<p class="large-sub">{t('fichas.help')}</p>}>
      <div class="content">
        <h2 class="section-title">{t('fichas.friends')}</h2>
        <div class="ficha-grid">
          {theme.data.cast.map((c) => {
            const n = caughtCount(c.id);
            return tile(c.id, c.emoji, c.name, n ? t('fichas.caughtShort', { n }) : undefined);
          })}
        </div>
        <h2 class="section-title">{t('fichas.victims')}</h2>
        <div class="ficha-grid">{theme.data.victims.map((v) => tile(v.id, v.emoji, v.name))}</div>
        <h2 class="section-title">{t('fichas.companions')}</h2>
        <div class="ficha-grid">
          {theme.data.companions.map((c) => (
            <button key={c.id} class="ficha-tile" onClick={() => setOpen(`companion:${c.id}`)}>
              <span class="emoji">{c.emoji}</span>
              <span class="ficha-tile-name">{c.name}</span>
            </button>
          ))}
        </div>
      </div>
      {open && (
        <Modal variant="sheet" onClose={() => setOpen(null)} label={open}>
          {open.startsWith('companion:') ? (
            (() => {
              const c = theme.companions.get(open.slice(10));
              return c ? (
                <div class="ficha">
                  <div class="ficha-emoji">{c.emoji}</div>
                  <div class="ficha-body">
                    <div class="ficha-name">{c.name}</div>
                    {c.owner && <p class="ficha-rule">{t('fichas.companionOf', { owner: theme.characters.get(c.owner)?.name ?? c.owner })}</p>}
                    {(c.lore ?? []).map((l) => (
                      <p class="ficha-lore" key={l}>{l}</p>
                    ))}
                  </div>
                </div>
              ) : null;
            })()
          ) : (
            <FichaCard theme={theme} id={open} hidden={isHidden(open)} stats={stats(open)} />
          )}
        </Modal>
      )}
    </Screen>
  );
}
