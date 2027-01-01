// Keeps a copy of the game on the phone, so that it starts without internet. Built into sw.js by vite.config.ts, which
// fills in the two lines below. Plain JavaScript, because it runs outside of the page.
//
// With internet the page always comes from the net, so a new version is there at the next start and a broken one can be
// replaced at any time. The copy is only for when the net doesn't answer. A running game is never touched.
const FILES = /* files */ [];
const VERSION = /* version */ '';

const OURS = 'paddlechamps-',
  NAME = OURS + VERSION,
  HOME = new URL('./', self.location.href).href;
/** So long the net may take for the page while there is a copy, in milliseconds. */
const PATIENCE = 3000;

/** All or nothing. Right after publishing, the net may still hand out the old page: then the next start tries again. */
async function fill() {
  const fresh = await Promise.all(
    FILES.map(async f => {
      const r = await fetch(new Request(HOME + f, f.startsWith('assets/') ? {} : { cache: 'reload' }));
      if (!r.ok) throw new Error(`${f}: ${r.status}`);
      return [f, r];
    }),
  );
  const page = await fresh
    .find(([f]) => f === '')[1]
    .clone()
    .text();
  if (!FILES.filter(f => /^assets\/index-.*\.(js|css)$/.test(f)).every(f => page.includes(f)))
    throw new Error('the page is from another version');
  const c = await caches.open(NAME);
  await Promise.all(fresh.map(([f, r]) => c.put(HOME + f, r)));
}
/** The version before stays: a page from just before the update may still ask for its files. Other games at this address have their own copies. */
async function sweep() {
  const old = (await caches.keys()).filter(k => k.startsWith(OURS) && k !== NAME);
  await Promise.all(old.slice(0, -1).map(k => caches.delete(k)));
}

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(fill());
});
self.addEventListener('activate', e => e.waitUntil(sweep().then(() => self.clients.claim())));

/** From our copies only, the newest first. */
async function kept(url) {
  for (const k of (await caches.keys()).filter(k => k.startsWith(OURS)).sort((a, b) => (b === NAME) - (a === NAME))) {
    const r = await (await caches.open(k)).match(url);
    if (r) return r;
  }
}

async function answer(req, url) {
  const copy = await kept(url);
  if (!copy) return fetch(req);
  if (url.startsWith(HOME + 'assets/')) return copy; // the name changes with the content
  // Given up for good after that: a request that hangs would hold up the next start as well.
  const stop = new AbortController(),
    late = setTimeout(() => stop.abort(), PATIENCE);
  try {
    const r = await fetch(req, { signal: stop.signal });
    return r.ok ? r : copy;
  } catch {
    return copy;
  } finally {
    clearTimeout(late);
  }
}
self.addEventListener('fetch', e => {
  const url = e.request.url.replace(/[?#].*$/, '').replace(/\/index\.html$/, '/');
  if (e.request.method === 'GET' && url.startsWith(HOME) && !url.endsWith('/sw.js')) e.respondWith(answer(e.request, url));
});
