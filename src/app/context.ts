import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { DEFAULT_SETTINGS, type Settings } from '../storage/progress';

export interface AppContextValue {
  settings: Settings;
  setSettings: (s: Settings) => void;
  toast: (msg: string) => void;
}

export const AppContext = createContext<AppContextValue>({
  settings: DEFAULT_SETTINGS,
  setSettings: () => {},
  toast: () => {},
});

export const useApp = () => useContext(AppContext);
