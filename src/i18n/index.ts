import type { Lang, LocalizedText } from '../engine/types';
import en from './en';
import es from './es';

const dicts: Record<Lang, Record<string, string | string[]>> = { es, en };
export const LANGS: Lang[] = ['es', 'en'];

let current: Lang = 'es';

export function setLang(lang: Lang) {
  current = dicts[lang] ? lang : 'es';
}
export function getLang(): Lang {
  return current;
}

export type Params = Record<string, string | number | undefined>;

/** Replace {name} placeholders. Unknown placeholders are kept as-is. */
export function fill(template: string, params: Params = {}): string {
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (m, k) => (params[k] !== undefined ? String(params[k]) : m));
}

function raw(key: string, lang: Lang = current): string | string[] | undefined {
  return dicts[lang][key] ?? dicts.es[key];
}

/** Translate a key. For variant arrays, returns the first variant. */
export function t(key: string, params?: Params, lang: Lang = current): string {
  const v = raw(key, lang);
  if (v === undefined) return key;
  return fill(Array.isArray(v) ? v[0] : v, params);
}

/** Number of variants for a key. */
export function variants(key: string, lang: Lang = current): number {
  const v = raw(key, lang);
  return Array.isArray(v) ? v.length : v === undefined ? 0 : 1;
}

/** Translate picking a deterministic variant from `seed`. */
export function tv(key: string, seed: number, params?: Params, lang: Lang = current): string {
  const v = raw(key, lang);
  if (v === undefined) return key;
  const s = Array.isArray(v) ? v[Math.abs(seed) % v.length] : v;
  return fill(s, params);
}

/** Pick the current language from a LocalizedText. */
export function lt(text: LocalizedText | undefined, lang: Lang = current): string {
  if (text === undefined) return '';
  if (typeof text === 'string') return text;
  return text[lang] ?? text.es ?? Object.values(text)[0] ?? '';
}

/** Small stable string hash (for picking template variants). */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** All variants of a key (for multi-paragraph texts). */
export function tlist(key: string, lang: Lang = current): string[] {
  const v = raw(key, lang);
  if (v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}
