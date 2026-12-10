import type { Lang, NounGender } from '../engine/types';

/** Spanish/English article helpers. Only used for nouns (places, objects), never for people. */
export function definite(lang: Lang, name: string, g: NounGender = 'm'): string {
  if (lang === 'en') return `the ${name}`;
  const art = { m: 'el', f: 'la', mp: 'los', fp: 'las' }[g];
  return `${art} ${name}`;
}

export function indefinite(lang: Lang, name: string, g: NounGender = 'm'): string {
  if (lang === 'en') return /^[aeiou]/i.test(name) ? `an ${name}` : `a ${name}`;
  const art = { m: 'un', f: 'una', mp: 'unos', fp: 'unas' }[g];
  return `${art} ${name}`;
}

/** "de" + phrase with Spanish contraction (de el → del). */
export function de(lang: Lang, phrase: string): string {
  if (lang === 'en') return `of ${phrase}`;
  return /^el /.test(phrase) ? `del ${phrase.slice(3)}` : `de ${phrase}`;
}

/** "a" + phrase with Spanish contraction (a el → al). */
export function a(lang: Lang, phrase: string): string {
  if (lang === 'en') return `to ${phrase}`;
  return /^el /.test(phrase) ? `al ${phrase.slice(3)}` : `a ${phrase}`;
}

export function en(lang: Lang, phrase: string): string {
  return lang === 'en' ? `in ${phrase}` : `en ${phrase}`;
}

export function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** "A, B y C" */
export function joinList(lang: Lang, items: string[]): string {
  if (items.length <= 1) return items.join('');
  const and = lang === 'en' ? 'and' : 'y';
  return `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`;
}
