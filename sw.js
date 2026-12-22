/* Offline support.
 *
 * Opening the app on a phone with no signal used to show the browser's error
 * page. The shell and the latest post are cached, so it opens instantly and
 * still shows this morning's post on the Underground.
 *
 * Deliberately network-first for everything that can change: a cache-first
 * app serves yesterday's post and a stale build, and "turn it off and on
 * again" is not a workflow.
 */

const VERSION = 'dv-7';
const SHELL = `shell-${VERSION}`;
const DATA  = `data-${VERSION}`;

const SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './vendor/mp4box.min.js',
  './vendor/mp4-muxer.js',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL)
      // One missing file must not fail the whole install, or the app simply
      // never goes offline-capable and nothing says why.
      .then(cache => Promise.allSettled(SHELL_FILES.map(f => cache.add(f))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== SHELL && k !== DATA).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

/* ONE copy of a file, whatever was asked for after its "?".
 *
 * The app asks for its data by the clock ("ledger.json?t=1797…") and for a
 * picture by its version ("slide-1.jpg?v=…"). Each was kept under its whole
 * address, so each was kept again every time and never let go: 9 files and
 * three quarters of a megabyte at every return to the app, for ever. The
 * owner, 2026-12-22: "its getting slow each day". Kept by its path, a new
 * copy takes the place of the old; what it was asked for by is written on it.
 */
const ASKED = 'x-dv-asked';
const keyOf = url => url.origin + url.pathname;

async function keep(cache, url, response) {
  if (response.status !== 200) return;
  // The same file again (its tag says so) is not written again.
  const tag = response.headers.get('etag'), kept = tag && await cache.match(keyOf(url));
  if (kept && kept.headers.get('etag') === tag && kept.headers.get(ASKED) === url.search) return;
  const headers = new Headers(response.headers);
  // The body is kept already unpacked, so these no longer describe it.
  headers.delete('content-encoding'); headers.delete('content-length');
  headers.set(ASKED, url.search);
  await cache.put(keyOf(url), new Response(await response.blob(), { status: 200, headers }));
}

async function networkFirst(event, url, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const fresh = await fetch(event.request);
    if (fresh.ok) event.waitUntil(keep(cache, url, fresh.clone()).catch(() => {}));
    return fresh;
  } catch (err) {
    const cached = await cache.match(keyOf(url));
    if (cached) return cached;
    throw err;
  }
}

/* A picture asked for by its version does not change: the copy kept of that
   version is the picture, and nothing is fetched. */
async function picture(event, url) {
  const cache = await caches.open(DATA);
  const kept = await cache.match(keyOf(url));
  if (kept && kept.headers.get(ASKED) === url.search) return kept;
  return networkFirst(event, url, DATA);
}

/* Lists from before yesterday are not looked at again: their pictures go. */
const KEEP_DAYS = 2;
async function tidy(now = Date.now()) {
  const oldest = new Date(now - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
  const cache = await caches.open(DATA);
  for (const request of await cache.keys()) {
    const day = (/\/data\/editions\/(\d{4}-\d{2}-\d{2})/.exec(request.url) || [])[1];
    if (day && day < oldest) await cache.delete(request);
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;   // never touch Google Fonts etc.

  // A video is asked for a piece at a time, and a piece cannot be kept in
  // this cache. Left to the browser, which knows how to play one.
  if (url.pathname.endsWith('.mp4')) return;

  // Today's post and its images: fresh when there is a connection, last
  // known good when there is not.
  if (url.pathname.includes('/data/')) {
    if (/\.(?:jpe?g|png|webp)$/.test(url.pathname) && url.searchParams.has('v')) {
      event.respondWith(picture(event, url));
      return;
    }
    if (url.pathname.endsWith('/data/today.json')) event.waitUntil(tidy().catch(() => {}));
    event.respondWith(networkFirst(event, url, DATA));
    return;
  }

  // The app itself: also network-first, so a new build is picked up the next
  // time the phone has a signal rather than after clearing site data.
  event.respondWith(
    networkFirst(event, url, SHELL).catch(() => caches.match('./index.html'))
  );
});
