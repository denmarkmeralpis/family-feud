// OWNER: infra agent (PLAN.md §9, package F). Transport between the host and its displays.
import { BEAT_MS, RELAY_PATH, type JoinMessage, type RelayMessage } from '../../server/protocol';
import { isGameState } from '../data/gameStorage';
import type { GameState } from '../game/types';

export type SyncMessage =
  /** `sentAt` is the host's clock, so a display can correct for its own being off. */
  | { type: 'state'; state: GameState | null; sentAt: number }
  /** `board` identifies the display, so the host can count them. */
  | { type: 'board-hello' | 'board-ping' | 'board-bye'; board: string };

/**
 * Connection to the relay. 'connecting' also covers retrying after a drop.
 * Hosts then get 'joined' or 'code-taken'; boards get 'host-online' or
 * 'host-offline'.
 */
export type RelayLink = 'connecting' | 'joined' | 'code-taken' | 'host-online' | 'host-offline';

export interface Channel {
  post(message: SyncMessage): void;
  close(): void;
}

export interface ChannelOptions {
  code: string;
  /** Hosts pass their session key; boards leave it out. */
  hostKey?: string;
  /** `direct` is true when the sender is in this same browser. */
  onMessage(message: SyncMessage, direct: boolean): void;
  onLink(link: RelayLink): void;
}

const RETRY_MIN_MS = 500;
const RETRY_MAX_MS = 5000;
/** The relay beats every BEAT_MS, so this much silence means the connection is dead. */
const SILENCE_MS = BEAT_MS * 2.5;

export function isSyncMessage(data: unknown): data is SyncMessage {
  if (typeof data !== 'object' || data === null) return false;
  const message = data as { type?: unknown; state?: unknown; sentAt?: unknown; board?: unknown };
  switch (message.type) {
    case 'state':
      return typeof message.sentAt === 'number' && (message.state === null || isGameState(message.state));
    case 'board-hello':
    case 'board-ping':
    case 'board-bye':
      return typeof message.board === 'string';
    default:
      return false;
  }
}

/**
 * Opens the channel for one session code. Messages go two ways at once:
 * BroadcastChannel reaches a board window in this browser even with no relay
 * (static hosting, no network), and the relay reaches every other device.
 */
export function openChannel({ code, hostKey, onMessage, onLink }: ChannelOptions): Channel {
  // A board that hears the host directly gets each state twice. The relayed
  // copy can arrive after a newer direct one and roll the board back.
  let heardDirectly = false;
  const direct = openBroadcast(`family-feud:${code}`, (message) => {
    if (message.type === 'state') heardDirectly = true;
    onMessage(message, true);
  });
  const relayed = openRelay(
    hostKey === undefined ? { type: 'join', role: 'board', code } : { type: 'join', role: 'host', code, key: hostKey },
    (message) => {
      if (message.type !== 'state' || !heardDirectly) onMessage(message, false);
    },
    onLink,
  );
  return {
    post(message) {
      direct.post(message);
      relayed.post(message);
    },
    close() {
      direct.close();
      relayed.close();
    },
  };
}

const NOOP_CHANNEL: Channel = { post() {}, close() {} };

function openBroadcast(name: string, onMessage: (message: SyncMessage) => void): Channel {
  if (typeof BroadcastChannel === 'undefined') return NOOP_CHANNEL;
  let channel: BroadcastChannel;
  try {
    channel = new BroadcastChannel(name);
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

function relayUrl(): string {
  const url = new URL(RELAY_PATH, window.location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.href;
}

function parse(data: unknown): unknown {
  try {
    return typeof data === 'string' ? JSON.parse(data) : null;
  } catch {
    return null;
  }
}

/** Reconnects forever. Messages posted while disconnected are dropped: both sides resync on join. */
function openRelay(
  join: JoinMessage,
  onMessage: (message: SyncMessage) => void,
  onLink: (link: RelayLink) => void,
): Channel {
  let socket: WebSocket | null = null;
  let retryMs = RETRY_MIN_MS;
  let retry = 0;
  let watchdog = 0;
  let heardAt = 0;

  /** Forgets the current socket right away. Its own close event can take long on a dead network. */
  const drop = () => {
    window.clearTimeout(retry);
    window.clearTimeout(watchdog);
    const old = socket;
    socket = null;
    old?.close();
  };

  const close = () => {
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('online', wake);
    drop();
  };

  const lost = () => {
    drop();
    onLink('connecting');
    retry = window.setTimeout(connect, retryMs);
    retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
  };

  /** Phones freeze hidden pages, timers included, so check the connection as soon as the user is back. */
  const wake = () => {
    if (document.visibilityState !== 'visible') return;
    if (socket === null || Date.now() - heardAt > BEAT_MS * 1.5) connect();
  };

  const onRelay = (message: RelayMessage) => {
    switch (message.type) {
      case 'relay-joined':
        onLink('joined');
        break;
      case 'relay-host':
        onLink(message.online ? 'host-online' : 'host-offline');
        break;
      case 'relay-code-taken':
        close();
        onLink('code-taken');
        break;
    }
  };

  const connect = () => {
    drop();
    let ws: WebSocket;
    try {
      ws = new WebSocket(relayUrl());
    } catch {
      return;
    }
    socket = ws;
    const heard = () => {
      heardAt = Date.now();
      window.clearTimeout(watchdog);
      watchdog = window.setTimeout(lost, SILENCE_MS);
    };
    heard();
    ws.onopen = () => ws.send(JSON.stringify(join));
    ws.onmessage = (event: MessageEvent) => {
      if (socket !== ws) return;
      heard();
      retryMs = RETRY_MIN_MS;
      const message = parse(event.data);
      if (isSyncMessage(message)) onMessage(message);
      else if (typeof message === 'object' && message !== null) onRelay(message as RelayMessage);
    };
    ws.onclose = () => {
      if (socket === ws) lost();
    };
  };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  // Deferred so StrictMode's mount-unmount-mount doesn't open a connection just to abort it.
  retry = window.setTimeout(connect, 0);

  return {
    post(message) {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    },
    close,
  };
}
