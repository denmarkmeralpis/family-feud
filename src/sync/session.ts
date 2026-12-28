// The code this browser hosts under. It outlives refreshes and new games, so
// displays stay connected through a whole game night.
import { isCode, randomCode } from '../../server/protocol';

export const SESSION_STORAGE_KEY = 'ff.session.v1';

export interface HostSession {
  code: string;
  /** Secret that lets only this browser reclaim the code after a disconnect. */
  key: string;
}

export function createSession(): HostSession {
  // Not randomUUID: browsers hide it on plain http, which is how a LAN game is served.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return { code: randomCode(), key: Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('') };
}

export function loadSession(): HostSession | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { code, key } = parsed as Record<string, unknown>;
    return isCode(code) && typeof key === 'string' && /^[0-9a-f]{32}$/.test(key) ? { code, key } : null;
  } catch {
    return null;
  }
}

export function saveSession(session: HostSession): void {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage blocked: the code lasts until the page is reloaded.
  }
}
