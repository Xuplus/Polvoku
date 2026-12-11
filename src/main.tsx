import { render } from 'preact';
import { App } from './app/App';
import { registerServiceWorker } from './app/sw';
import { installAppShell } from './app/ui/shell';
import { setLang } from './i18n';
import { loadSettings } from './storage/progress';
import { migrateStorage } from './storage/storage';
import './app/styles.css';

migrateStorage();
const settings = loadSettings();
setLang(settings.lang);
document.documentElement.lang = settings.lang;

installAppShell();
render(<App />, document.getElementById('app')!);

registerServiceWorker();
