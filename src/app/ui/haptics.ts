import { androidBridge } from '../platform';

/** Haptic feedback kinds, named after the iOS feedback generators. */
export type HapticKind = 'selection' | 'light' | 'medium' | 'success' | 'warning' | 'error';

let enabled = true;
export const setHapticsEnabled = (v: boolean) => {
  enabled = v;
};

const PATTERNS: Record<HapticKind, number | number[]> = {
  selection: 6,
  light: 10,
  medium: 18,
  success: [12, 70, 22],
  warning: [22, 60, 22],
  error: [30, 45, 30, 45, 30],
};

/** Native haptics in the Android app (system feedback constants), Vibration API elsewhere. */
export function haptic(kind: HapticKind = 'light') {
  if (!enabled) return;
  const bridge = androidBridge();
  if (bridge?.haptic) {
    try {
      bridge.haptic(kind);
      return;
    } catch {
      /* older app build: fall through */
    }
  }
  if (typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(PATTERNS[kind]);
    } catch {
      /* not allowed before a user gesture */
    }
    return;
  }
  if (isIOS()) {
    iosTick();
    if (kind === 'warning' || kind === 'error') setTimeout(iosTick, 110);
  }
}

// iOS Safari has no Vibration API, but since iOS 18 toggling a native switch gives a
// system haptic tick. A hidden one, toggled through its label, stands in for it.
let iosSwitch: HTMLLabelElement | null = null;
const isIOS = () =>
  /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function iosTick() {
  try {
    if (!iosSwitch) {
      iosSwitch = document.createElement('label');
      iosSwitch.setAttribute('aria-hidden', 'true');
      iosSwitch.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.tabIndex = -1;
      input.setAttribute('switch', '');
      iosSwitch.appendChild(input);
      document.body.appendChild(iosSwitch);
    }
    iosSwitch.click();
  } catch {
    /* no haptics then */
  }
}
