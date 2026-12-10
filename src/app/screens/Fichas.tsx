import { useEffect, useState } from 'preact/hooks';
import { defaultTheme } from '../../engine/defaultTheme';
import type { Puzzle } from '../../engine/types';
import { t } from '../../i18n';
import { loadLegendary, loadProgress, loadSeenFichas } from '../../storage/progress';
import { FichaCard, sightingsText } from '../components/FichaCard';
import { loadAllPuzzles } from '../data';
import { back } from '../router';

export function Fichas() {
  const theme = defaultTheme();
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);
  useEffect(() => {
    loadAllPuzzles().then(setPuzzles);
  }, []);
  const progress = loadProgress();
  const solved = puzzles.filter((p) => progress.completed[p.id]);
  const seen = new Set(loadSeenFichas());
  const stats = (id: string): string[] => {
    const out: string[] = [];
    const appeared = solved.filter((p) => p.victim === id || p.friends.includes(id)).length;
    const caught = solved.filter((p) => p.culprit === id).length;
    if (theme.isLegendary(id)) out.push(sightingsText(loadLegendary(id).sightings));
    if (appeared) out.push(t('fichas.appeared', { n: appeared }));
    if (caught) out.push(t('fichas.caught', { n: caught }));
    return out;
  };
  return (
    <div class="screen">
      <header class="topbar">
        <button class="icon-btn" onClick={() => back()} aria-label={t('nav.back')}>←</button>
        <div class="topbar-title"><div class="title-line">{t('fichas.title')}</div></div>
      </header>
      <p class="muted pad">{t('fichas.help')}</p>
      <h2 class="pad">{t('fichas.friends')}</h2>
      <div class="ficha-list pad">
        {theme.data.cast.map((c) => (
          <FichaCard
            key={c.id}
            theme={theme}
            id={c.id}
            hidden={c.rarity === 'legendary' && !seen.has(c.id) && loadLegendary(c.id).sightings === 0}
            stats={stats(c.id)}
          />
        ))}
      </div>
      <h2 class="pad">{t('fichas.victims')}</h2>
      <div class="ficha-list pad">
        {theme.data.victims.map((v) => <FichaCard key={v.id} theme={theme} id={v.id} stats={stats(v.id)} />)}
      </div>
      <h2 class="pad">{t('fichas.companions')}</h2>
      <div class="ficha-list pad">
        {theme.data.companions.map((c) => (
          <div class="ficha" key={c.id}>
            <div class="ficha-emoji">{c.emoji}</div>
            <div class="ficha-body">
              <div class="ficha-name">{c.name}</div>
              {c.owner && <p class="ficha-rule">{t('fichas.companionOf', { owner: theme.characters.get(c.owner)?.name ?? c.owner })}</p>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
