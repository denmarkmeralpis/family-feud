// OWNER: infra agent (PLAN.md §9, package F). Transport between host and board windows.
import { isGameState } from '../data/gameStorage';
import type { GameState } from '../game/types';

export const CHANNEL_NAME = 'family-feud';

export type SyncMessage =
  | { type: 'state'; state: GameState | null }
  | { type: 'board-hello' }
  | { type: 'board-ping' }
  | { type: 'board-bye' };

export interface Channel {
  post(message: SyncMessage): void;
  close(): void;
}

export function isSyncMessage(data: unknown): data is SyncMessage {
  if (typeof data !== 'object' || data === null) return false;
  const message = data as { type?: unknown; state?: unknown };
  switch (message.type) {
    case 'state':
      return message.state === null || isGameState(message.state);
    case 'board-hello':
    case 'board-ping':
    case 'board-bye':
      return true;
    default:
      return false;
  }
}

const NOOP_CHANNEL: Channel = { post() {}, close() {} };

/** Opens the shared channel. Degrades to a no-op channel when BroadcastChannel is unavailable. */
export function openChannel(onMessage: (message: SyncMessage) => void): Channel {
  if (typeof BroadcastChannel === 'undefined') return NOOP_CHANNEL;
  let channel: BroadcastChannel;
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
  } catch {
    return NOOP_CHANNEL;
  }
  let closed = false;
  channel.onmessage = (event: MessageEvent) => {
    if (!closed && isSyncMessage(event.data)) onMessage(event.data);
  };
  return {
    post(message) {
      if (closed) return;
      try {
        channel.postMessage(message);
      } catch {
        // DataCloneError or a channel closed underneath us; nothing useful to do.
      }
    },
    close() {
      if (closed) return;
      closed = true;
      channel.onmessage = null;
      channel.close();
    },
  };
}
