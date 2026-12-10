import type { ComponentType } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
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
import { useRoute } from './router';
import { onUpdateAvailable } from './sw';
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
  if (state.puzzle === undefined) return <div class="screen center pad">{t('play.loading')}</div>;
  if (state.puzzle === null) return <div class="screen center pad">{t('play.notFound')} <a href="#/">{t('nav.home')}</a></div>;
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
  if ('error' in result) return <div class="screen center pad">{result.error} <a href="#/">{t('nav.home')}</a></div>;
  return <Play key={code} puzzle={result.puzzle!} puzzleKey={`custom-${hash(code).toString(36)}`} isCustom warning={result.warning} />;
}

function EditorRoute() {
  const [Comp, setComp] = useState<ComponentType | null>(null);
  useEffect(() => {
    import('../editor/Editor').then((m) => setComp(() => m.Editor));
  }, []);
  return Comp ? <Comp /> : <div class="screen center pad">{t('play.loading')}</div>;
}

export function App() {
  const route = useRoute();
  const [settings, setSettingsState] = useState<SettingsT>(loadSettings);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const setSettings = (s: SettingsT) => {
    setLang(s.lang);
    saveSettings(s);
    setSettingsState(s);
  };
  useEffect(() => {
    if (!toastMsg) return;
    const id = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(id);
  }, [toastMsg]);
  useEffect(() => window.scrollTo(0, 0), [route[0], route[1]]);
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null);
  useEffect(() => onUpdateAvailable((apply) => setApplyUpdate(() => apply)), []);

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
    default:
      screen = <Home />;
  }
  return (
    <AppContext.Provider value={{ settings, setSettings, toast: setToastMsg }}>
      {screen}
      {toastMsg && <div class="toast" role="status">{toastMsg}</div>}
      {applyUpdate && (
        <button class="update-banner" onClick={() => applyUpdate()}>
          ✨ {t('settings.update')}
        </button>
      )}
    </AppContext.Provider>
  );
}
