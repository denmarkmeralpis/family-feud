// Lets the installed app open when the server is unreachable. Pages always come
// from the network when it's there, so a new release shows up on the next load.
const CACHE = 'family-feud-v1';
const SHELL = self.registration.scope;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(fetch(SHELL, { cache: 'no-cache' }).then(save));
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') event.respondWith(page(event));
  else if (url.pathname.includes('/assets/')) {
    // Asset names contain a content hash, so a cached copy is never outdated.
    event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request)));
  }
});

async function page(event) {
  let response;
  try {
    response = await fetch(event.request);
    if (response.status < 500) {
      event.waitUntil(save(response.clone()).catch(() => {}));
      return response;
    }
  } catch {
    // Offline: fall through to the saved copy.
  }
  return (await caches.match(SHELL)) ?? response ?? Response.error();
}

/** Stores the page with exactly the assets it uses, and drops those of older releases. */
async function save(response) {
  if (!response.ok || response.redirected) return;
  const html = await response.clone().text();
  const assets = [...html.matchAll(/"\.\/(assets\/[^"]+)"/g)].map((match) => new URL(match[1], SHELL).href);
  // Some proxies and Wi-Fi login pages answer with their own HTML. Keep the real app.
  if (assets.length === 0) return;

  const cache = await caches.open(CACHE);
  const stored = (await cache.keys()).map((request) => request.url);
  await cache.addAll(assets.filter((url) => !stored.includes(url)));
  await cache.put(SHELL, response);
  await Promise.all(stored.filter((url) => url !== SHELL && !assets.includes(url)).map((url) => cache.delete(url)));
}
