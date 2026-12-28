// Production server: the built app plus the relay, on one port.
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import sirv from 'sirv';
import { createRelay } from './relay.ts';

const port = Number(process.env.PORT) || 8080;

const assets = sirv(fileURLToPath(new URL('../dist', import.meta.url)), {
  etag: true,
  setHeaders(res, pathname) {
    // Vite puts a content hash in every file name under assets/.
    const hashed = pathname.startsWith('/assets/');
    res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
  },
});

const relay = createRelay();
const server = createServer((req, res) => {
  assets(req, res, () => {
    res.statusCode = 404;
    res.end('Not found');
  });
});
server.on('upgrade', (req, socket, head) => {
  if (!relay.handleUpgrade(req, socket, head)) socket.destroy();
});

server.listen(port, () => {
  const lan = Object.values(networkInterfaces())
    .flat()
    .filter((address) => address?.family === 'IPv4' && !address.internal)
    .map((address) => `http://${address?.address}:${port}`);
  console.log(['Family Feud is running at:', `http://localhost:${port}`, ...lan].join('\n  '));
});

// Without a handler, Node ignores these as a container's main process and stopping takes 10 s.
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => process.exit(0));
