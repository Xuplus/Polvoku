import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { DEFAULT_SETTINGS, type Settings } from '../storage/progress';
import type { AlertOptions } from './components/Modal';

export interface AppContextValue {
  settings: Settings;
  setSettings: (s: Settings) => void;
  toast: (msg: string) => void;
  /** In-app confirmation alert. Resolves true when confirmed. */
  confirm: (opts: AlertOptions) => Promise<boolean>;
}

export const AppContext = createContext<AppContextValue>({
  settings: DEFAULT_SETTINGS,
  setSettings: () => {},
  toast: () => {},
  confirm: async () => false,
});

export const useApp = () => useContext(AppContext);
