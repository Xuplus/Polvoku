import { useRef } from 'preact/hooks';
import type { Lang } from '../../engine/types';
import { LANGS, t } from '../../i18n';
import { exportProgress, importProgress, resetProgress } from '../../storage/storage';
import type { Settings as SettingsT } from '../../storage/progress';
import { useApp } from '../context';
import { back } from '../router';

const LANG_NAMES: Record<Lang, string> = { es: 'Español', en: 'English (parcial)' };

export function Settings() {
  const { settings, setSettings, toast } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const toggle = (key: keyof SettingsT) => (e: Event) =>
    setSettings({ ...settings, [key]: (e.target as HTMLInputElement).checked });

  const doExport = () => {
    const blob = new Blob([JSON.stringify(exportProgress(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `polvoku-progreso-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const doImport = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const res = importProgress(JSON.parse(await file.text()));
      toast(t('settings.imported', { n: res.keys }));
      setTimeout(() => location.reload(), 600);
    } catch (err) {
      toast((err as Error).message);
    }
  };
  const doReset = () => {
    if (!confirm(t('settings.resetConfirm'))) return;
    resetProgress();
    toast(t('settings.resetDone'));
    setTimeout(() => location.reload(), 600);
  };

  return (
    <div class="screen">
      <header class="topbar">
        <button class="icon-btn" onClick={() => back()} aria-label={t('nav.back')}>←</button>
        <div class="topbar-title"><div class="title-line">{t('settings.title')}</div></div>
      </header>
      <div class="settings pad">
        <label class="field">
          <span>{t('settings.lang')}</span>
          <select
            value={settings.lang}
            onChange={(e) => setSettings({ ...settings, lang: (e.target as HTMLSelectElement).value as Lang })}
          >
            {LANGS.map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}
          </select>
        </label>
        <label class="toggle"><input type="checkbox" checked={settings.checkMistakes} onChange={toggle('checkMistakes')} />{t('settings.checkMistakes')}</label>
        <label class="toggle"><input type="checkbox" checked={settings.autoShade} onChange={toggle('autoShade')} />{t('settings.autoShade')}</label>
        <label class="toggle"><input type="checkbox" checked={settings.showFormal} onChange={toggle('showFormal')} />{t('settings.showFormal')}</label>
        <label class="toggle"><input type="checkbox" checked={settings.haptics} onChange={toggle('haptics')} />{t('settings.haptics')}</label>
        <h2>{t('settings.progress')}</h2>
        <div class="col-btns">
          <button class="btn" onClick={doExport}>⬇️ {t('settings.export')}</button>
          <button class="btn" onClick={() => fileRef.current?.click()}>⬆️ {t('settings.import')}</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={doImport} />
          <button class="btn btn-danger" onClick={doReset}>🗑️ {t('settings.reset')}</button>
        </div>
        <p class="muted small">{t('settings.version', { v: __APP_VERSION__ })}</p>
      </div>
    </div>
  );
}
