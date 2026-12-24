import { useEffect } from 'react';

/** Keeps the screen on while mounted. Does nothing on plain http, where browsers don't allow it. */
export function useWakeLock(): void {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let released = false;
    // Browsers drop the lock whenever the page is hidden, so ask again on return.
    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (released) await next.release();
        else lock = next;
      } catch {
        // Refused, for example in battery saver mode.
      }
    };
    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      released = true;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release().catch(() => {});
    };
  }, []);
}
