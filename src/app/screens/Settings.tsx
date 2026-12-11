import { useRef } from 'preact/hooks';
import type { Lang } from '../../engine/types';
import { LANGS, t } from '../../i18n';
import { exportProgress, importProgress, resetProgress } from '../../storage/storage';
import type { Settings as SettingsT } from '../../storage/progress';
import { Screen } from '../components/Screen';
import { useApp } from '../context';
import { saveTextFile } from '../platform';
import { navigate } from '../router';
import { resetOnboarding } from '../ui/Onboarding';
import { Icon, type IconName } from '../ui/icons';

const LANG_NAMES: Record<Lang, string> = { es: 'Español', en: 'English' };

function SwitchRow({ icon, color, label, hint, checked, onChange }: { icon: IconName; color: string; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label class="list-row">
      <Icon name={icon} class={`list-icon ${color}`} />
      <span class="list-label">
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" class="switch" checked={checked} onChange={(e) => onChange((e.target as HTMLInputElement).checked)} />
    </label>
  );
}

function LinkRow({ icon, color, label, onClick, destructive, value }: { icon: IconName; color: string; label: string; onClick: () => void; destructive?: boolean; value?: string }) {
  return (
    <button class={`list-row ${destructive ? 'list-destructive' : ''}`} onClick={onClick}>
      <Icon name={icon} class={`list-icon ${color}`} />
      <span class="list-label">{label}</span>
      {value && <span class="list-value">{value}</span>}
      {!destructive && <Icon name="forward" size={18} class="list-chevron" />}
    </button>
  );
}

export function Settings() {
  const { settings, setSettings, toast, confirm } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (key: keyof SettingsT) => (v: boolean) => setSettings({ ...settings, [key]: v });

  const doExport = async () => {
    const name = `polvoku-progreso-${new Date().toISOString().slice(0, 10)}.json`;
    if (await saveTextFile(name, JSON.stringify(exportProgress(), null, 2))) toast(t('toast.saved'));
  };
  const doImport = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const res = importProgress(JSON.parse(await file.text()));
      toast(t('settings.imported', { n: res.keys }));
      setTimeout(() => location.reload(), 700);
    } catch (err) {
      toast((err as Error).message);
    }
  };
  const doReset = async () => {
    const ok = await confirm({
      title: t('settings.resetTitle'),
      message: t('settings.resetConfirm'),
      confirm: t('settings.resetShort'),
      cancel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    resetProgress();
    toast(t('settings.resetDone'));
    setTimeout(() => location.reload(), 700);
  };

  return (
    <Screen title={t('settings.title')} large tabbed scrollKey="settings">
      <div class="content">
        <h3 class="list-header">{t('settings.game')}</h3>
        <div class="list-group">
          <SwitchRow icon="grid" color="ic-violet" label={t('settings.autoCross')} hint={t('settings.autoCrossHint')} checked={settings.autoCross} onChange={set('autoCross')} />
          <SwitchRow icon="warn" color="ic-orange" label={t('settings.checkClues')} hint={t('settings.checkCluesHint')} checked={settings.checkClues} onChange={set('checkClues')} />
          <SwitchRow icon="eye" color="ic-red" label={t('settings.checkMistakes')} hint={t('settings.checkMistakesHint')} checked={settings.checkMistakes} onChange={set('checkMistakes')} />
          <SwitchRow icon="book" color="ic-blue" label={t('settings.showFormal')} checked={settings.showFormal} onChange={set('showFormal')} />
        </div>
        <p class="list-footer">{t('settings.helpersHint')}</p>

        <h3 class="list-header">{t('settings.device')}</h3>
        <div class="list-group">
          <SwitchRow icon="timer" color="ic-gray" label={t('settings.showTimer')} checked={settings.showTimer} onChange={set('showTimer')} />
          <SwitchRow icon="sun" color="ic-gold" label={t('settings.keepAwake')} hint={t('settings.keepAwakeHint')} checked={settings.keepAwake} onChange={set('keepAwake')} />
          <SwitchRow icon="sparkles" color="ic-pink" label={t('settings.haptics')} checked={settings.haptics} onChange={set('haptics')} />
        </div>

        <h3 class="list-header">{t('settings.lang')}</h3>
        <div class="list-group">
          <div class="list-row no-icon">
            <div class="segmented" style={{ flex: 1 }} role="radiogroup" aria-label={t('settings.lang')}>
              {LANGS.map((l) => (
                <button
                  key={l}
                  role="radio"
                  aria-checked={settings.lang === l}
                  class={settings.lang === l ? 'is-on' : ''}
                  onClick={() => {
                    setSettings({ ...settings, lang: l });
                    document.documentElement.lang = l;
                  }}
                >
                  {LANG_NAMES[l]}
                </button>
              ))}
            </div>
          </div>
        </div>
        {settings.lang === 'en' && <p class="list-footer">{t('settings.langPartial')}</p>}

        <h3 class="list-header">{t('settings.help')}</h3>
        <div class="list-group">
          <LinkRow icon="help" color="ic-green" label={t('nav.howto')} onClick={() => navigate('como-jugar')} />
          <LinkRow
            icon="sparkles"
            color="ic-gold"
            label={t('settings.tutorial')}
            onClick={() => {
              resetOnboarding();
              navigate('', { replace: true });
            }}
          />
        </div>

        <h3 class="list-header">{t('settings.progress')}</h3>
        <div class="list-group">
          <LinkRow icon="download" color="ic-blue" label={t('settings.export')} onClick={doExport} />
          <LinkRow icon="upload" color="ic-blue" label={t('settings.import')} onClick={() => fileRef.current?.click()} />
          <LinkRow icon="trash" color="ic-red" label={t('settings.reset')} onClick={doReset} destructive />
        </div>
        <p class="list-footer">{t('settings.progressHint')}</p>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={doImport} />

        <h3 class="list-header">{t('settings.create')}</h3>
        <div class="list-group">
          <LinkRow icon="ruler" color="ic-gray" label={t('nav.editor')} onClick={() => navigate('editor')} />
        </div>
        <p class="list-footer">{t('settings.editorHint')}</p>

        <p class="home-foot">
          Polvoku · {t('settings.version', { v: __APP_VERSION__ })}
        </p>
      </div>
    </Screen>
  );
}
