/* The article behind an aggregator's address.
 *
 * A third of the feeds are searches of an aggregator, because the newsrooms
 * behind them publish no feed of their own. Its items carry the newsroom's
 * headline and name — and the aggregator's own address for the article,
 * which opens a page that sends a browser on and holds nothing to read
 * (lib/pages.mjs, isRoundabout). So a story told only through those feeds
 * could not be read: no second card, no picture from the article, no
 * footage. On 2026-12-08, eight of the eleven posts on offer without
 * details were exactly these, and the owner said so: "some news still
 * don't have details".
 *
 * The address does lead to the article, two ways:
 *
 *   1. Older addresses hold the article's address inside their own name,
 *      encoded. Nothing is asked of anybody (`inTheName`).
 *   2. Newer ones hold a reference instead. The aggregator's page for the
 *      address carries a time and a signature, and its own page asks its
 *      own server "where does this go" with those two. This asks the same
 *      question the same way (`askWhere`). Two requests to the aggregator
 *      for each article — so it is done only for a story that could not be
 *      read otherwise, a few at a time, with a limit on the whole of it.
 *
 * It is the aggregator's own machinery and can change without notice. So
 * everything here fails to "not found" and never throws: a story whose
 * article is not found is the story it was yesterday — told with the line
 * its feed gave it, or none.
 */

const AGGREGATOR = /^https?:\/\/news\.google\.com\/(?:rss\/)?(?:articles|read)\/([A-Za-z0-9_-]+)/i;

/* The name an aggregator's address gives the article, or null. */
export const nameIn = link => AGGREGATOR.exec(String(link || ''))?.[1] || null;

const fromBase64Url = s => {
  try { return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64'); } catch { return Buffer.alloc(0); }
};

/* 1. The address inside the name. The name is a small packed record; where
   the article's address is in it, it is there as plain letters beginning
   "http". A newer name holds a reference ("AU_yqL…") and no address. */
export function inTheName(link) {
  const name = nameIn(link);
  if (!name) return null;
  const text = fromBase64Url(name).toString('latin1');
  const m = /https?:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}[\x21-\x7e]*/.exec(text);
  if (!m) return null;
  // What follows the address in the record is not part of it.
  const url = m[0].replace(/[\x00-\x20\x7f-\xff].*$/, '');
  try { const u = new URL(url); return /news\.google\.com$/i.test(u.hostname) ? null : u.href; } catch { return null; }
}

/* 2a. What the aggregator's page for the address carries: the two values
   its own request is signed with. */
export function signedBy(html) {
  const sg = /data-n-a-sg="([^"]+)"/.exec(String(html || ''))?.[1] || null;
  const ts = /data-n-a-ts="(\d+)"/.exec(String(html || ''))?.[1] || null;
  return sg && ts ? { sg, ts } : null;
}

/* 2b. The question its page asks. */
export const WHERE = 'https://news.google.com/_/DotsSplashUi/data/batchexecute';
export function questionFor(name, { sg, ts }) {
  const inner = ['garturlreq', [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1],
    'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], name, Number(ts), sg];
  return 'f.req=' + encodeURIComponent(JSON.stringify([[['Fbv4je', JSON.stringify(inner), null, 'generic']]]));
}

/* 2c. The address in its answer, or null. */
export function answerIn(text) {
  const t = String(text || '');
  // The answer is lines of JSON after a guard; the one wanted names the
  // question it answers and carries the address as a string inside a string.
  for (const line of t.split('\n')) {
    if (!line.includes('Fbv4je')) continue;
    try {
      for (const row of JSON.parse(line)) {
        if (!Array.isArray(row) || row[1] !== 'Fbv4je' || typeof row[2] !== 'string') continue;
        const got = JSON.parse(row[2]);
        const url = Array.isArray(got) ? got.find(x => typeof x === 'string' && /^https?:\/\//.test(x)) : null;
        if (url && !/^https?:\/\/news\.google\.com\//i.test(url)) return url;
      }
    } catch { /* not that line */ }
  }
  const m = /\[\\"garturlres\\",\\"(https?:[^"\\]+)\\"/.exec(t);
  return m ? m[1] : null;
}

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

async function askWhere(name, { fetchImpl, timeoutMs }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const page = await fetchImpl(`https://news.google.com/rss/articles/${name}`, {
      signal: ctrl.signal, redirect: 'follow', headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9' } });
    // Sometimes the address simply redirects, and that is the answer.
    if (page.url && !/^https?:\/\/(news|consent)\.google\.com\//i.test(page.url)) return { url: page.url, how: 'it sent us on' };
    if (!page.ok) return { url: null, why: `its page said ${page.status}` };
    const signed = signedBy(await page.text());
    if (!signed) return { url: null, why: 'its page carried no signature' };
    const reply = await fetchImpl(WHERE, { method: 'POST', signal: ctrl.signal,
      headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: questionFor(name, signed) });
    if (!reply.ok) return { url: null, why: `its answer was ${reply.status}` };
    const url = answerIn(await reply.text());
    return url ? { url, how: 'asked' } : { url: null, why: 'its answer held no address' };
  } catch (err) {
    return { url: null, why: err?.name === 'AbortError' ? 'it did not answer in time' : String(err?.message || err).slice(0, 80) };
  } finally { clearTimeout(timer); }
}

/* The article's own address for an aggregator's, or why not.
 * Returns { url, how } or { url: null, why }. Never throws. */
export async function articleBehind(link, { fetchImpl = fetch, timeoutMs = 6000 } = {}) {
  const name = nameIn(link);
  if (!name) return { url: null, why: 'not an aggregator’s address' };
  const inside = inTheName(link);
  if (inside) return { url: inside, how: 'in the name' };
  return askWhere(name, { fetchImpl, timeoutMs });
}

/* Newsrooms that answer a machine's request for an article with a refusal
   (asked from a runner on 2026-12-08: 401 and 403), or keep their articles
   behind a wall. Finding the address of an article that will not be opened
   is two requests to the aggregator for nothing. */
const WILL_NOT_BE_READ = /^(?:reuters|ap news|ap|associated press|bloomberg|bloomberg\.com|wsj|the wall street journal|wall street journal|financial times|ft)$/i;
export const willNotBeRead = source => WILL_NOT_BE_READ.test(String(source || '').trim());

/* One finder for a whole run: asks one at a time with a pause between, at
   most `most` times, remembers what it was told, and stops asking for the
   rest of the run once the aggregator has refused three times running —
   after which every answer is "not found", and the run goes on as it
   always has. Returns an async link → { url, how } | { url: null, why }. */
export function finder({ fetchImpl = fetch, most = 40, gapMs = 250, timeoutMs = 6000, retryMs = 1500,
                         wait = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const told = new Map();
  let line = Promise.resolve(), asked = 0, refusals = 0;
  const find = link => {
    if (told.has(link)) return told.get(link);
    const answer = (async () => {
      const inside = inTheName(link);
      if (inside) return { url: inside, how: 'in the name' };
      if (!nameIn(link)) return { url: null, why: 'not an aggregator’s address' };
      // Its turn in the line, whatever happened to the one before.
      const turn = line.then(async () => {
        if (refusals >= 3) return { url: null, why: 'the aggregator is refusing, and is not asked again this run' };
        if (asked >= most) return { url: null, why: 'enough has been asked of the aggregator for one run' };
        if (asked) await wait(gapMs);
        asked++;
        let got = await articleBehind(link, { fetchImpl, timeoutMs });
        // "Too many requests" is "not so fast", not "no": two of six were
        // answered so in the first build that asked (2026-12-09). Once more,
        // after a longer pause — and if it says so again, that counts.
        if (!got.url && /(?:said|was) 429/.test(got.why || '')) { await wait(retryMs); got = await articleBehind(link, { fetchImpl, timeoutMs }); }
        refusals = got.url ? 0 : /said (?:429|403|5\d\d)|was (?:429|403|5\d\d)/.test(got.why || '') ? refusals + 1 : refusals;
        return got;
      });
      line = turn.catch(() => null);
      return turn;
    })().catch(err => ({ url: null, why: String(err?.message || err).slice(0, 80) }));
    told.set(link, answer);
    return answer;
  };
  find.count = () => asked;
  return find;
}
