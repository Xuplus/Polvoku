import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import type { Puzzle } from './types';

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Puzzle → compressed base64url string for the URL hash (#/p/<code>). */
export function encodePuzzle(puzzle: Puzzle): string {
  const json = JSON.stringify(puzzle);
  return toBase64Url(deflateSync(strToU8(json), { level: 9 }));
}

export function decodePuzzle(code: string): Puzzle {
  const json = strFromU8(inflateSync(fromBase64Url(code.trim())));
  const p = JSON.parse(json) as Puzzle;
  if (!p || typeof p !== 'object' || !Array.isArray(p.regionGrid) || typeof p.size !== 'number')
    throw new Error('Código de puzzle no válido');
  return p;
}
