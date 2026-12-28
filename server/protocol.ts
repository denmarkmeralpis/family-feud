// Wire contract between the relay and the browser. Imported by both sides, so
// keep it free of Node and DOM APIs.

/** Path the relay listens on, relative to wherever the app is hosted. */
export const RELAY_PATH = 'relay';

// No vowels, so codes never spell words, and no L or I, which look alike on a TV.
const CODE_ALPHABET = 'BCDFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 4;

const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

export function isCode(value: unknown): value is string {
  return typeof value === 'string' && CODE_PATTERN.test(value);
}

/** Forgives lower case, spaces and dashes in a typed code. */
export function normalizeCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);
}

export function randomCode(): string {
  // 240 is the largest multiple of 20 in a byte; skipping the rest avoids bias.
  const limit = 256 - (256 % CODE_ALPHABET.length);
  let code = '';
  while (code.length < CODE_LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    if (byte < limit) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }
  return code;
}

/** First message on every connection. After it, the relay forwards messages untouched. */
export type JoinMessage =
  | { type: 'join'; role: 'board'; code: string }
  /** The key proves a reconnecting host is the one that claimed the code. */
  | { type: 'join'; role: 'host'; code: string; key: string };

/** Messages the relay itself sends. Everything else comes from the other side. */
export type RelayMessage =
  /** Keeps proxies from closing idle connections and lets clients spot dead ones. */
  | { type: 'relay-beat' }
  /** To a host: the code is yours. */
  | { type: 'relay-joined' }
  /** To a host: another host owns this code. The relay closes the connection. */
  | { type: 'relay-code-taken' }
  /** To a board: sent on join and whenever the host comes or goes. */
  | { type: 'relay-host'; online: boolean };

export const BEAT_MS = 10_000;

export function isJoinMessage(value: unknown): value is JoinMessage {
  if (typeof value !== 'object' || value === null) return false;
  const { type, role, code, key } = value as Record<string, unknown>;
  if (type !== 'join' || !isCode(code)) return false;
  return role === 'board' || (role === 'host' && typeof key === 'string' && key.length >= 16 && key.length <= 64);
}
