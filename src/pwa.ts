// Installing the app on a phone or computer. The service worker is public/sw.js.
import { useSyncExternalStore } from 'react';

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

let installPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setInstallPrompt(next: InstallPromptEvent | null): void {
  installPrompt = next;
  listeners.forEach((notify) => notify());
}

/** Call once at startup: browsers offer the install prompt before React has mounted. */
export function setupPwa(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    setInstallPrompt(event as InstallPromptEvent);
  });
  window.addEventListener('appinstalled', () => setInstallPrompt(null));

  // Not in dev, where cached files would fight hot reload. Missing on plain http.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

export type InstallOption =
  /** The browser can install right now. */
  | { kind: 'prompt'; install(): void }
  /** iPhone and iPad have no prompt, only the Share menu. */
  | { kind: 'ios' }
  /** Android browsers only install over https. */
  | { kind: 'needs-https' }
  /** Already installed, or this browser can't. */
  | { kind: 'none' };

const NONE: InstallOption = { kind: 'none' };

export function useInstallOption(): InstallOption {
  const prompt = useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => installPrompt,
  );
  if (window.matchMedia('(display-mode: standalone)').matches) return NONE;
  if (prompt) {
    return {
      kind: 'prompt',
      install() {
        // A prompt can only be used once.
        setInstallPrompt(null);
        prompt.prompt().catch(() => {});
      },
    };
  }
  const { userAgent, maxTouchPoints } = navigator;
  // iPads call themselves Macs, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return { kind: 'ios' };
  if (/Android/.test(userAgent) && !window.isSecureContext) return { kind: 'needs-https' };
  return NONE;
}
