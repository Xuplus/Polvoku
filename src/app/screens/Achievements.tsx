import { t } from '../../i18n';
import { loadAchievements } from '../../storage/progress';
import { ACHIEVEMENTS } from '../achievements';
import { back } from '../router';

export function Achievements() {
  const got = loadAchievements();
  const n = ACHIEVEMENTS.filter((a) => got[a.id]).length;
  return (
    <div class="screen">
      <header class="topbar">
        <button class="icon-btn" onClick={() => back()} aria-label={t('nav.back')}>←</button>
        <div class="topbar-title"><div class="title-line">{t('ach.title')} · {n}/{ACHIEVEMENTS.length}</div></div>
      </header>
      <div class="ach-list pad">
        {ACHIEVEMENTS.map((a) => {
          const unlocked = !!got[a.id];
          const hidden = a.secret && !unlocked;
          return (
            <div key={a.id} class={`ach ${unlocked ? 'ach-on' : 'ach-off'}`}>
              <span class="ach-icon">{hidden ? '🔒' : a.icon}</span>
              <div>
                <div class="ach-title">{hidden ? t('ach.hidden') : a.title}</div>
                <div class="muted small">
                  {hidden ? '???' : a.desc}
                  {unlocked ? ` · ${new Date(got[a.id]).toLocaleDateString()}` : ''}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
