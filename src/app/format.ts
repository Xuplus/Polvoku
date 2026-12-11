import { getLang } from '../i18n';
/** 75_000 → "1:15", 3_725_000 → "1:02:05". */
export function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** "jue 11 dic" from YYYY-MM-DD, in the UI language. */
export function formatDay(date: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }): string {
  const [y, m, d] = date.split('-').map(Number);
  try {
    return new Date(y, m - 1, d).toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'es-ES', opts).replace(/\./g, '');
  } catch {
    return date;
  }
}
