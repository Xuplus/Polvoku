import { useEffect, useState } from 'preact/hooks';

/** Hash routes: "#/play/p01" → ["play", "p01"]. Works at any sub-path. */
export function parseHash(hash: string): string[] {
  const path = hash.replace(/^#\/?/, '');
  return path ? path.split('/').map((s) => decodeURIComponent(s)) : [];
}

export function useRoute(): string[] {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function navigate(path: string) {
  const target = `#/${path.replace(/^\/+/, '')}`;
  if (location.hash !== target) location.hash = target;
}

export function back(fallback = '') {
  if (history.length > 1) history.back();
  else navigate(fallback);
}
