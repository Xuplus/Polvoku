import type { ComponentType } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { defaultTheme } from '../engine/defaultTheme';
import { compile } from '../engine/constraints';
import { buildModel } from '../engine/model';
import { decodePuzzle } from '../engine/share';
import { solve } from '../engine/solver';
import type { Puzzle } from '../engine/types';
import { validateStructure } from '../engine/validate';
import { hash, setLang, t } from '../i18n';
import { saveSettings, loadSettings, type Settings as SettingsT } from '../storage/progress';
import { AppContext } from './context';
import { loadPuzzle } from './data';
import { isRootRoute, navigate, useRoute } from './router';
import { useAlerts } from './components/Modal';
import { TabBar } from './components/Screen';
import { setHapticsEnabled } from './ui/haptics';
import { needsOnboarding, Onboarding, onOnboardingReset } from './ui/Onboarding';
import { onUpdateAvailable } from './sw';
import { DailyRoute, EndlessRoute } from './extra/routes';
import { Achievements } from './screens/Achievements';
import { Fichas } from './screens/Fichas';
import { Home } from './screens/Home';
import { HowTo } from './screens/HowTo';
import { Play } from './screens/Play';
import { Settings } from './screens/Settings';

function PuzzleRoute({ id }: { id: string }) {
  const [state, setState] = useState<{ puzzle?: Puzzle | null }>({});
  useEffect(() => {
    setState({});
    loadPuzzle(id).then((puzzle) => setState({ puzzle }));
  }, [id]);
  if (state.puzzle === undefined) return <div class="screen screen-message" />;
  if (state.puzzle === null) return <Message text={t('play.notFound')} />;
  return <Play key={id} puzzle={state.puzzle} puzzleKey={id} />;
}

function CustomRoute({ code }: { code: string }) {
  const result = useMemo(() => {
    try {
      const puzzle = decodePuzzle(code);
      const theme = defaultTheme();
      const errors = validateStructure(puzzle, theme).filter((i) => i.level === 'error');
      if (errors.length) return { error: errors[0].message };
      const m = buildModel(puzzle, theme);
      const res = solve(m, compile(m), { limit: 2, maxNodes: 200_000 });
      const warning = res.count === 1 ? undefined : t('play.customWarn', { count: res.count === 0 ? '0' : '2+' });
      return { puzzle, warning };
    } catch {
      return { error: t('play.badCode') };
    }
  }, [code]);
  if ('error' in result) return <Message text={result.error!} />;
  return <Play key={code} puzzle={result.puzzle!} puzzleKey={`custom-${hash(code).toString(36)}`} isCustom warning={result.warning} />;
}

function EditorRoute() {
  const [Comp, setComp] = useState<ComponentType | null>(null);
  useEffect(() => {
    import('../editor/Editor').then((m) => setComp(() => m.Editor));
  }, []);
  return Comp ? <Comp /> : <div class="screen screen-message" />;
}

function Message({ text }: { text: string }) {
  return (
    <div class="screen screen-message">
      <p>{text}</p>
      <button class="btn" onClick={() => navigate('', { replace: true })}>{t('nav.home')}</button>
    </div>
  );
}

const depth = (route: string[]) => (isRootRoute(route) ? 0 : 1);

export function App() {
  const route = useRoute();
  const [settings, setSettingsState] = useState<SettingsT>(loadSettings);
  const [toastMsg, setToastMsg] = useState<{ text: string; key: number } | null>(null);
  const [alerts, confirm] = useAlerts();
  const setSettings = (s: SettingsT) => {
    setLang(s.lang);
    setHapticsEnabled(s.haptics);
    saveSettings(s);
    setSettingsState(s);
  };
  useEffect(() => setHapticsEnabled(settings.haptics), []);
  useEffect(() => {
    if (!toastMsg) return;
    const id = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(id);
  }, [toastMsg]);
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null);
  useEffect(() => onUpdateAvailable((apply) => setApplyUpdate(() => apply)), []);
  const [onboard, setOnboard] = useState(needsOnboarding);
  useEffect(() => onOnboardingReset(() => setOnboard(true)), []);

  // Push / pop / tab-switch transition, decided from the previous route.
  const prev = useRef(route);
  const routeKey = route.join('/');
  const transition = useMemo(() => {
    const a = depth(prev.current), b = depth(route);
    const same = prev.current.join('/') === routeKey;
    prev.current = route;
    if (same) return '';
    return b > a ? 'route-push' : b < a ? 'route-pop' : a === 0 ? 'route-fade' : 'route-push';
  }, [routeKey]);

  let screen;
  switch (route[0]) {
    case 'play':
      screen = <PuzzleRoute id={route[1] ?? ''} />;
      break;
    case 'p':
      screen = <CustomRoute code={route.slice(1).join('/')} />;
      break;
    case 'fichas':
      screen = <Fichas />;
      break;
    case 'logros':
      screen = <Achievements />;
      break;
    case 'ajustes':
      screen = <Settings />;
      break;
    case 'como-jugar':
      screen = <HowTo />;
      break;
    case 'editor':
      screen = <EditorRoute />;
      break;
    case 'hoy':
      screen = <DailyRoute />;
      break;
    case 'sinfin':
      screen = <EndlessRoute difficulty={route[1] ?? 'easy'} />;
      break;
    default:
      screen = <Home />;
  }
  const tabbed = isRootRoute(route);
  return (
    <AppContext.Provider value={{ settings, setSettings, toast: (text) => setToastMsg({ text, key: Date.now() }), confirm }}>
      <div class={`app ${tabbed ? 'app-tabbed' : ''}`}>
        <div class={`route ${transition}`} key={routeKey}>
          {screen}
        </div>
        {tabbed && <TabBar current={route[0] ?? ''} />}
      </div>
      {toastMsg && (
        <div class="toast" role="status" key={toastMsg.key}>
          {toastMsg.text}
        </div>
      )}
      {alerts}
      {onboard && <Onboarding onDone={() => setOnboard(false)} />}
      {applyUpdate && (
        <button class="update-banner" onClick={() => applyUpdate()}>
          ✨ {t('settings.update')}
        </button>
      )}
    </AppContext.Provider>
  );
}
