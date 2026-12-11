/**
 * Small platform layer: inside the Android app (android/, a WebView) a native bridge
 * `PolvokuAndroid` handles what a WebView can't do on its own (saving files, the share sheet).
 * In a normal browser everything falls back to web APIs.
 */
interface AndroidBridge {
  saveFile(name: string, mime: string, content: string): void;
  share(text: string): void;
  /** System haptic feedback (newer app builds only). */
  haptic?(kind: string): void;
}

declare global {
  interface Window {
    PolvokuAndroid?: AndroidBridge;
    /** Called by the Android app when a save dialog finishes. */
    __polvokuSaved?: (ok: boolean) => void;
  }
}

export const androidBridge = (): AndroidBridge | undefined => (typeof window !== 'undefined' ? window.PolvokuAndroid : undefined);
export const isAndroidApp = () => !!androidBridge();

/**
 * Saves a text file: system "save as" dialog in the Android app, a download in the browser.
 * Resolves true when saved (in the browser the download is assumed to work).
 */
export function saveTextFile(name: string, content: string, mime = 'application/json'): Promise<boolean> {
  const bridge = androidBridge();
  if (bridge) {
    return new Promise((resolve) => {
      window.__polvokuSaved = (ok) => {
        window.__polvokuSaved = undefined;
        resolve(ok);
      };
      bridge.saveFile(name, mime, content);
    });
  }
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return Promise.resolve(true);
}

/**
 * Shares text: Android share sheet in the app, Web Share where available, else the clipboard.
 * Resolves 'shared', 'copied' or 'failed'.
 */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'failed'> {
  const bridge = androidBridge();
  if (bridge) {
    bridge.share(text);
    return 'shared';
  }
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'shared';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
