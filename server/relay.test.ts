import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createRelay, type Relay } from './relay';

const KEY_A = 'a'.repeat(32);
const KEY_B = 'b'.repeat(32);

let server: Server;
let relay: Relay;
let base: string;

async function start(beatMs?: number) {
  relay = createRelay(beatMs);
  server = createServer();
  server.on('upgrade', (req, socket, head) => {
    if (!relay.handleUpgrade(req, socket, head)) socket.destroy();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `ws://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

beforeEach(() => start());
afterEach(() => {
  relay.close();
  server.close();
});

/** A client that queues what it receives, so tests can await messages in order. */
class Client {
  readonly socket: WebSocket;
  readonly closed: Promise<number>;
  private readonly queue: unknown[] = [];
  private readonly waiting: ((message: unknown) => void)[] = [];

  constructor(first?: unknown, path = '/relay') {
    this.socket = new WebSocket(base + path);
    this.closed = new Promise((resolve) => this.socket.on('close', resolve));
    this.socket.on('error', () => {});
    this.socket.on('open', () => first !== undefined && this.send(first));
    this.socket.on('message', (data) => {
      const message: unknown = JSON.parse(data.toString());
      const next = this.waiting.shift();
      if (next) next(message);
      else this.queue.push(message);
    });
  }

  send(message: unknown) {
    this.socket.send(typeof message === 'string' ? message : JSON.stringify(message));
  }

  next(): Promise<unknown> {
    return this.queue.length > 0
      ? Promise.resolve(this.queue.shift())
      : new Promise((resolve) => this.waiting.push(resolve));
  }

  close() {
    this.socket.close();
    return this.closed;
  }
}

const host = (code: string, key = KEY_A) => new Client({ type: 'join', role: 'host', code, key });
const board = (code: string) => new Client({ type: 'join', role: 'board', code });
const JOINED = { type: 'relay-joined' };
const TAKEN = { type: 'relay-code-taken' };
const hostIs = (online: boolean) => ({ type: 'relay-host', online });

describe('relay', () => {
  it('forwards host messages to every board with the code, and board messages back', async () => {
    const h = host('BKTR');
    expect(await h.next()).toEqual(JOINED);
    const boards = [board('BKTR'), board('BKTR')];
    for (const b of boards) expect(await b.next()).toEqual(hostIs(true));

    h.send({ type: 'state', n: 1 });
    for (const b of boards) expect(await b.next()).toEqual({ type: 'state', n: 1 });

    boards[1].send({ type: 'board-ping' });
    expect(await h.next()).toEqual({ type: 'board-ping' });
  });

  it('keeps sessions with different codes apart', async () => {
    const [h1, h2] = [host('BKTR', KEY_A), host('WXYZ', KEY_B)];
    await Promise.all([h1.next(), h2.next()]);
    const [b1, b2] = [board('BKTR'), board('WXYZ')];
    await Promise.all([b1.next(), b2.next()]);

    h1.send({ game: 1 });
    h2.send({ game: 2 });
    // If anything leaked across, it would be first in the other board's queue.
    expect(await b1.next()).toEqual({ game: 1 });
    expect(await b2.next()).toEqual({ game: 2 });
  });

  it('never forwards a board message to other boards', async () => {
    const h = host('BKTR');
    await h.next();
    const [fake, b] = [board('BKTR'), board('BKTR')];
    await Promise.all([fake.next(), b.next()]);

    fake.send({ type: 'state', forged: true });
    await h.next();
    h.send({ type: 'state', forged: false });
    expect(await b.next()).toEqual({ type: 'state', forged: false });
  });

  it('refuses a second host with another key, and lets the owner back in', async () => {
    const h = host('BKTR', KEY_A);
    await h.next();
    const thief = host('BKTR', KEY_B);
    expect(await thief.next()).toEqual(TAKEN);
    expect(await thief.closed).toBe(1008);

    const again = host('BKTR', KEY_A);
    expect(await again.next()).toEqual(JOINED);
  });

  it('holds the code for an absent host while a board waits, and tells the board', async () => {
    const h = host('BKTR', KEY_A);
    await h.next();
    const b = board('BKTR');
    expect(await b.next()).toEqual(hostIs(true));

    await h.close();
    expect(await b.next()).toEqual(hostIs(false));
    expect(await host('BKTR', KEY_B).next()).toEqual(TAKEN);
    expect(await host('BKTR', KEY_A).next()).toEqual(JOINED);
    expect(await b.next()).toEqual(hostIs(true));
  });

  it('lets a board join before its host', async () => {
    const b = board('BKTR');
    expect(await b.next()).toEqual(hostIs(false));
    host('BKTR');
    expect(await b.next()).toEqual(hostIs(true));
  });

  it('frees the code once everyone has left', async () => {
    const h = host('BKTR', KEY_A);
    await h.next();
    await h.close();
    // The server may see the close a moment after the client does.
    await expect
      .poll(async () => {
        const next = host('BKTR', KEY_B);
        const reply = await next.next();
        await next.close();
        return reply;
      })
      .toEqual(JOINED);
  });

  it.each([['not json'], [{ type: 'state' }], [{ type: 'join', role: 'board', code: 'nope' }]])(
    'closes a connection that opens with %j',
    async (first) => {
      expect(await new Client(first).closed).toBe(1008);
    },
  );

  it('answers under a sub-path and leaves other upgrades alone', async () => {
    const b = new Client({ type: 'join', role: 'board', code: 'BKTR' }, '/games/feud/relay?x=1');
    expect(await b.next()).toEqual(hostIs(false));
    expect(await new Client(undefined, '/other').closed).toBe(1006);
  });
});

describe('heartbeat', () => {
  beforeEach(async () => {
    relay.close();
    server.close();
    await start(40);
  });

  it('beats for clients that answer and drops ones that never join', async () => {
    const silent = new Client();
    const b = board('BKTR');
    expect(await b.next()).toEqual(hostIs(false));
    expect(await silent.closed).toBe(1006);
    for (let i = 0; i < 4; i++) expect(await b.next()).toEqual({ type: 'relay-beat' });
    expect(b.socket.readyState).toBe(WebSocket.OPEN);
  });
});
