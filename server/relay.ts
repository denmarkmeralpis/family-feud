// Forwards messages between one host and the boards that joined with its code.
// It never stores or reads game state: the host answers each board's hello.
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import { BEAT_MS, RELAY_PATH, isJoinMessage, type JoinMessage, type RelayMessage } from './protocol.ts';

const MAX_MESSAGE_BYTES = 256 * 1024;
const POLICY_VIOLATION = 1008;

interface Room {
  /** Set by the first host. The code stays reserved for it while anyone is in the room. */
  key: string | null;
  hosts: Set<WebSocket>;
  boards: Set<WebSocket>;
}

interface Seat {
  code: string;
  room: Room;
  role: JoinMessage['role'];
}

export interface Relay {
  /** Handles an HTTP upgrade. Returns false, leaving the socket alone, if it isn't for the relay. */
  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): boolean;
  close(): void;
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function createRelay(beatMs = BEAT_MS): Relay {
  const rooms = new Map<string, Room>();
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  /** Sockets that proved they're there since the last beat. */
  const alive = new WeakSet<WebSocket>();

  const send = (socket: WebSocket, message: RelayMessage) => socket.send(JSON.stringify(message));

  function announceHost(room: Room): void {
    for (const board of room.boards) send(board, { type: 'relay-host', online: room.hosts.size > 0 });
  }

  function join(socket: WebSocket, message: JoinMessage): Seat | null {
    const { code, role } = message;
    const room = rooms.get(code) ?? { key: null, hosts: new Set(), boards: new Set() };
    if (role === 'host') {
      if (room.key !== null && room.key !== message.key) {
        send(socket, { type: 'relay-code-taken' });
        return null;
      }
      room.key = message.key;
      room.hosts.add(socket);
      send(socket, { type: 'relay-joined' });
      if (room.hosts.size === 1) announceHost(room);
    } else {
      room.boards.add(socket);
      send(socket, { type: 'relay-host', online: room.hosts.size > 0 });
    }
    rooms.set(code, room);
    return { code, room, role };
  }

  function leave(socket: WebSocket, { code, room, role }: Seat): void {
    if (role === 'host') {
      room.hosts.delete(socket);
      if (room.hosts.size === 0) announceHost(room);
    } else {
      room.boards.delete(socket);
    }
    if (room.hosts.size === 0 && room.boards.size === 0) rooms.delete(code);
  }

  wss.on('connection', (socket: WebSocket) => {
    let seat: Seat | null = null;
    alive.add(socket);

    socket.on('message', (data: RawData, isBinary: boolean) => {
      const text = isBinary ? '' : data.toString();
      if (seat) {
        if (isBinary) return;
        // Hosts only reach boards and boards only reach hosts, so a display can't pose as the host.
        for (const peer of seat.role === 'host' ? seat.room.boards : seat.room.hosts) peer.send(text);
        return;
      }
      const message = parse(text);
      seat = isJoinMessage(message) ? join(socket, message) : null;
      if (!seat) socket.close(POLICY_VIOLATION);
    });
    // Connections that never join don't count as alive, so the next beats drop them.
    socket.on('pong', () => {
      if (seat) alive.add(socket);
    });
    socket.on('close', () => {
      if (seat) leave(socket, seat);
    });
    // 'close' always follows, but an unhandled 'error' would take the server down.
    socket.on('error', () => {});
  });

  const beat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!alive.has(socket)) {
        socket.terminate();
        continue;
      }
      alive.delete(socket);
      socket.ping();
      send(socket, { type: 'relay-beat' });
    }
  }, beatMs);
  beat.unref();

  return {
    handleUpgrade(req, socket, head) {
      // endsWith, because a proxy may serve the app from a sub-path.
      const path = (req.url ?? '').split('?')[0];
      if (!path.endsWith(`/${RELAY_PATH}`)) return false;
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
      return true;
    },
    close() {
      clearInterval(beat);
      for (const socket of wss.clients) socket.terminate();
      wss.close();
    },
  };
}
