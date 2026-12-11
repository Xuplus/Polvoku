import { useEffect, useState } from 'preact/hooks';

/** Hash routes: "#/play/p01" → ["play", "p01"]. Works at any sub-path. */
export function parseHash(hash: string): string[] {
  const path = hash.replace(/^#\/?/, '');
  return path ? path.split('/').map((s) => decodeURIComponent(s)) : [];
}

// Route changes seen since the page loaded: history.back() is only safe when > 0,
// otherwise it could leave the app (deep link, reload).
let changes = 0;
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => changes++);

/** Tab-bar screens. Everything else is pushed on top of them. */
export const TABS = ['', 'fichas', 'logros', 'ajustes'] as const;
export type Tab = (typeof TABS)[number];

export const isRootRoute = (route: string[]) => (TABS as readonly string[]).includes(route[0] ?? '');

export function useRoute(): string[] {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function navigate(path: string, opts: { replace?: boolean } = {}) {
  const target = `#/${path.replace(/^\/+/, '')}`;
  if (location.hash === target) return;
  if (opts.replace) {
    history.replaceState(history.state, '', target);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    changes--; // a replacement adds no history entry
  } else location.hash = target;
}

/** Back to wherever the user came from inside the app, or to `fallback`. */
export function back(fallback = '') {
  if (changes > 0) history.back();
  else navigate(fallback, { replace: true });
}
