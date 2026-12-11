/** Service worker registration with an "update available" signal. */
type Listener = (apply: () => void) => void;
const listeners = new Set<Listener>();
let pendingApply: (() => void) | null = null;
// Only reload when the user asked for the update (not on the first install's clients.claim()).
let updateRequested = false;

export function onUpdateAvailable(fn: Listener): () => void {
  listeners.add(fn);
  if (pendingApply) fn(pendingApply);
  return () => listeners.delete(fn);
}

export function registerServiceWorker() {
  // Not in dev, and not in the Android app build (its files are already local).
  if (!import.meta.env.PROD || import.meta.env.MODE === 'android' || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        const notify = (worker: ServiceWorker) => {
          pendingApply = () => {
            updateRequested = true;
            worker.postMessage('skipWaiting');
          };
          listeners.forEach((l) => l(pendingApply!));
        };
        if (reg.waiting && navigator.serviceWorker.controller) notify(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw?.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) notify(nw);
          });
        });
      })
      .catch(() => {});
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading || !updateRequested) return;
      reloading = true;
      location.reload();
    });
  });
}
