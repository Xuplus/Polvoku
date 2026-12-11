import { popBack } from './backstack';
import { back, isRootRoute, navigate, parseHash } from '../router';

/**
 * Makes the page behave like an app instead of a document: no pinch or double-tap
 * zoom, no text selection or long-press callouts outside inputs, no rubber-band
 * page scroll, and a single back handler for the Android app and the Escape key.
 */
export function installAppShell() {
  const isEditable = (t: EventTarget | null) =>
    t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

  // iOS Safari ignores user-scalable=no: block its proprietary gesture events.
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }
  // Two-finger pinch on any browser.
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1) e.preventDefault();
    },
    { passive: false },
  );
  // Trackpad pinch on desktop arrives as ctrl+wheel.
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) e.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener('dblclick', (e) => {
    if (!isEditable(e.target)) e.preventDefault();
  });
  document.addEventListener('contextmenu', (e) => {
    if (!isEditable(e.target)) e.preventDefault();
  });
  document.addEventListener('dragstart', (e) => e.preventDefault());
  document.addEventListener('selectstart', (e) => {
    if (!isEditable(e.target)) e.preventDefault();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && popBack()) e.preventDefault();
    if (/^(Arrow|Tab)/.test(e.key)) document.documentElement.classList.add('using-keyboard');
  });
  document.addEventListener('pointerdown', () => document.documentElement.classList.remove('using-keyboard'), true);

  installFastTap();

  // Called by the Android app on the system back button; true = handled here.
  window.__polvokuBack = () => {
    if (popBack()) return true;
    const route = parseHash(location.hash);
    if (!isRootRoute(route)) {
      back(route[0] === 'editor' ? 'ajustes' : '');
      return true;
    }
    if (route[0]) {
      navigate('');
      return true;
    }
    return false;
  };
}

/**
 * Instant taps for touch: a short, still tap on a button or label fires its click on
 * finger-up instead of waiting for the browser, which also drops the second tap of a
 * quick double tap (tapping Undo twice). The browser's own click that may follow is
 * swallowed by position, so it can't land on whatever appeared under the finger
 * (the next dialog's button, the board behind a closed sheet…).
 */
function installFastTap() {
  const TAPPABLE = 'button, label, [role="button"], input[type="checkbox"], input[type="radio"]';
  let down: { el: HTMLElement; x: number; y: number; t: number; id: number } | null = null;
  let synth: { x: number; y: number; t: number } | null = null;
  document.addEventListener(
    'pointerdown',
    (e) => {
      down = null;
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      const el = (e.target as Element | null)?.closest?.(TAPPABLE) as HTMLElement | null;
      if (!el || (el as HTMLButtonElement).disabled || el.closest('[data-native-tap]')) return;
      down = { el, x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
    },
    true,
  );
  document.addEventListener('pointercancel', () => (down = null), true);
  document.addEventListener(
    'pointerup',
    (e) => {
      const d = down;
      down = null;
      if (!d || e.pointerId !== d.id || !d.el.isConnected || (d.el as HTMLButtonElement).disabled) return;
      if (e.timeStamp - d.t > 450 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
      const r = d.el.getBoundingClientRect();
      if (e.clientX < r.left - 8 || e.clientX > r.right + 8 || e.clientY < r.top - 8 || e.clientY > r.bottom + 8) return;
      synth = { x: e.clientX, y: e.clientY, t: performance.now() };
      d.el.click();
    },
    true,
  );
  document.addEventListener(
    'click',
    (e) => {
      if (!e.isTrusted || !synth) return;
      if (performance.now() - synth.t > 750) {
        synth = null;
        return;
      }
      if (Math.hypot(e.clientX - synth.x, e.clientY - synth.y) < 30) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        synth = null;
      }
    },
    true,
  );
}

declare global {
  interface Window {
    __polvokuBack?: () => boolean;
  }
}
