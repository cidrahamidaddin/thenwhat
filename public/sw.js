/*
  The service worker: a small script the browser keeps running in the
  background, between the app and the internet. Every request the app makes
  passes through the "fetch" handler below, which decides whether to answer
  from the saved copy (the cache) or from the internet. That's what lets the
  app open with no connection.

  Two rules:
   - The page itself (index.html): internet first, so you always get the
     newest version; the saved copy only when you're offline.
   - Files in /assets/ (code, styles, fonts): saved copy first. Vite puts a
     fingerprint in their names (index-3fa9c1.js), so a new version always has
     a new name and a saved file is never out of date.

  Your goals aren't handled here: Firestore keeps its own offline copy.
*/
const CACHE = 'thenwhat-v1';
const SHELL = ['/', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png', '/apple-touch-icon.png'];

// Installing: save the page and icons, plus the code and styles it links to.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    const html = await (await cache.match('/')).text();
    const assets = [...html.matchAll(/\/assets\/[^"' )]+/g)].map((m) => m[0]);
    await cache.addAll([...new Set(assets)]);
    await self.skipWaiting(); // take over straight away, don't wait for old tabs to close
  })());
});

// Activating: delete caches from older versions of this file, and start
// handling the pages that are already open.
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

// The page sends the list of files it has loaded so far (fonts, the letter's
// code...) so those get saved too. See registerServiceWorker() in main.js.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'cache') return;
  const urls = event.data.urls.filter((u) => new URL(u).pathname.startsWith('/assets/'));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(urls)).catch(() => {}));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Leave alone: anything that isn't a plain download, other websites
  // (Google sign-in, Firestore), and Firebase's own /__/ pages (sign-in).
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/__/')) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        // cache: 'no-cache' = ask the server even if the browser has a copy,
        // so a new version shows up on the next open.
        const fresh = await fetch(request, { cache: 'no-cache' });
        if (fresh.ok) (await caches.open(CACHE)).put('/', fresh.clone());
        return fresh;
      } catch {
        return (await caches.match('/')) || Response.error(); // offline
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const saved = await caches.match(request);
    if (saved) return saved;
    const fresh = await fetch(request);
    if (fresh.ok && url.pathname.startsWith('/assets/')) (await caches.open(CACHE)).put(request, fresh.clone());
    return fresh;
  })());
});
