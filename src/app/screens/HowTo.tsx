import { t, tlist } from '../../i18n';
import { back } from '../router';

export function HowTo() {
  return (
    <div class="screen">
      <header class="topbar">
        <button class="icon-btn" onClick={() => back()} aria-label={t('nav.back')}>←</button>
        <div class="topbar-title"><div class="title-line">{t('howto.title')}</div></div>
      </header>
      <ol class="howto pad">
        {tlist('howto.body').map((p, i) => <li key={i}>{p}</li>)}
      </ol>
    </div>
  );
}
