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

/* ── What is new, before the site has it ──────────────────────────
 *
 * The site is built again after every push, all of it, in about three
 * minutes, and a push while it is being built starts it again. On the
 * evening of 2026-12-23 thirty builds in a row were cut off that way: Reels
 * made, passed and posted were not in the app for up to twenty minutes ("I
 * cant find the reel in dv"). So a list, what is posted and what is lined up
 * are read from the repository as it stands this minute: which commit is
 * the newest is asked at most every 75 seconds (an address may ask 60 times
 * an hour), and a file read at a commit is never an old copy. With no answer
 * from there, the site's copy, as it always was.
 *
 * A list the site has not caught up with is marked with that commit
 * (x-dv-at). The page puts it into its pictures' and films' versions
 * ("?v=…~<commit>"), and those come from there too: a film made again keeps
 * its name, and the site still has the one before it. */
const SITE = (self.location.hostname || '').match(/^([\w-]+)\.github\.io$/i);
const ROOT = (self.location.pathname || '/').replace(/[^/]*$/, '');
const REPO = SITE && ROOT.length > 2 ? `${SITE[1]}/${ROOT.split('/')[1]}` : null;
const AT = 'x-dv-at', ASK_EVERY = 75000;
const KIND = { json: 'application/json', txt: 'text/plain; charset=utf-8', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4' };
const within = ms => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);
let head = { sha: null, at: 0 }, asking = null;
function newest() {
  if (!REPO) return Promise.resolve(null);
  if (Date.now() - head.at < ASK_EVERY) return Promise.resolve(head.sha);
  if (!asking) {
    asking = fetch(`https://api.github.com/repos/${REPO}/commits/main`, { headers: { accept: 'application/vnd.github.sha' }, cache: 'no-store', signal: within(4000) })
      .then(async r => (r.ok ? (await r.text()).trim() : ''), () => '')
      .then(t => { head = { sha: /^[0-9a-f]{40}$/.test(t) ? t : null, at: Date.now() }; asking = null; return head.sha; });
  }
  return asking;
}
async function straight(url, sha) {
  if (!REPO || !sha) return null;
  const path = url.pathname.slice(ROOT.length), kind = KIND[(/\.(\w+)$/.exec(path) || [])[1]];
  if (!kind) return null;
  try {
    const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${sha}/${path}`, { signal: within(kind === 'video/mp4' ? 60000 : 8000) });
    return r.ok ? new Response(await r.blob(), { status: 200, headers: { 'content-type': kind } }) : null;
  } catch (e) { return null; }
}
// A list, with the commit it was read at when the site's own copy is another.
async function newestCopy(event, url) {
  const sha = await newest(); if (!sha) return null;
  if (!url.pathname.endsWith('/edition.json')) return straight(url, sha);
  const [ours, site] = await Promise.all([straight(url, sha), fetch(url.origin + url.pathname, { cache: 'no-cache' }).then(r => (r.ok ? r.text() : null), () => null)]);
  if (!ours) return null;
  const text = await ours.text();
  return new Response(text, { status: 200, headers: { 'content-type': KIND.json, ...(text === site ? {} : { [AT]: sha }) } });
}
// Asked only whether a list has changed (HEAD): answered from what is in it.
const marks = new Map();
async function mark(event, url) {
  const sha = await newest(), key = sha + url.pathname;
  if (sha && !marks.has(key)) {
    const r = await straight(url, sha);
    if (r) {
      const t = await r.text(); let h = 5381;
      for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) | 0;
      if (marks.size > 24) marks.clear();
      marks.set(key, `"${h}-${t.length}"`);
    }
  }
  return marks.has(key) ? new Response(null, { status: 200, headers: { etag: marks.get(key) } }) : fetch(event.request);
}
/* A film the site has not got yet. A phone asks for a film a piece at a
   time and plays nothing it is not answered in pieces; so it is fetched
   whole, once, and handed over as it is asked for. */
const films = new Map();
async function film(event, url, sha) {
  const key = sha + url.pathname;
  if (!films.has(key)) { if (films.size > 1) films.delete(films.keys().next().value); films.set(key, straight(url, sha).then(r => r && r.blob())); }
  const whole = await films.get(key);
  if (!whole) { films.delete(key); return fetch(event.request); }
  const asked = /^bytes=(\d*)-(\d*)$/.exec((event.request.headers && event.request.headers.get('range')) || ''), size = whole.size;
  if (!asked || (!asked[1] && !asked[2])) return new Response(whole, { status: 200, headers: { 'content-type': KIND.mp4, 'accept-ranges': 'bytes', 'content-length': String(size) } });
  const from = asked[1] ? Number(asked[1]) : Math.max(0, size - Number(asked[2])), to = asked[1] && asked[2] ? Math.min(size - 1, Number(asked[2])) : size - 1;
  if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  return new Response(whole.slice(from, to + 1, KIND.mp4), { status: 206, headers: { 'content-type': KIND.mp4, 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${size}`, 'content-length': String(to + 1 - from) } });
}
const marked = url => (/~([0-9a-f]{40})$/.exec(url.searchParams.get('v') || '') || [])[1] || null;

async function networkFirst(event, url, cacheName, instead = null) {
  const cache = await caches.open(cacheName);
  try {
    const fresh = (instead && await instead().catch(() => null)) || await fetch(event.request);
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
  return networkFirst(event, url, DATA, marked(url) ? () => straight(url, marked(url)) : null);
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
  if (request.method !== 'GET' && request.method !== 'HEAD') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;   // never touch Google Fonts etc.
  if (request.method === 'HEAD') {
    if (REPO && /\/data\/editions\/[^/]+\/edition\.json$/.test(url.pathname)) event.respondWith(mark(event, url));
    return;
  }

  // A video is asked for a piece at a time, and a piece cannot be kept in
  // this cache. Left to the browser, which knows how to play one — but for
  // one the site has not got yet.
  if (url.pathname.endsWith('.mp4')) {
    if (REPO && marked(url)) event.respondWith(film(event, url, marked(url)));
    return;
  }

  // Today's post and its images: fresh when there is a connection, last
  // known good when there is not.
  if (url.pathname.includes('/data/')) {
    if (/\.(?:jpe?g|png|webp)$/.test(url.pathname) && url.searchParams.has('v')) {
      event.respondWith(picture(event, url));
      return;
    }
    if (url.pathname.endsWith('/data/today.json')) event.waitUntil(tidy().catch(() => {}));
    event.respondWith(networkFirst(event, url, DATA, () => newestCopy(event, url)));
    return;
  }

  // The app itself: also network-first, so a new build is picked up the next
  // time the phone has a signal rather than after clearing site data.
  event.respondWith(
    networkFirst(event, url, SHELL).catch(() => caches.match('./index.html'))
  );
});
