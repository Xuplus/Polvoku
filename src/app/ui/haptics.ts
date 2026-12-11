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
  try {
    navigator.vibrate?.(PATTERNS[kind]);
  } catch {
    /* not allowed before a user gesture */
  }
}
