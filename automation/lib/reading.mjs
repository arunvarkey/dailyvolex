/* Reading the articles of the stories that were chosen.
 *
 * lib/pages.mjs fetches a page and lib/articletext.mjs finds the article in
 * it. This is the part between: for each story, whose article to open, what
 * to do when that newsroom will not be read, and how to do it for forty
 * stories without it becoming the slowest thing in the run — or the reason
 * a run has no edition.
 *
 * A story has several newsrooms' reports behind it by design, so there is
 * usually somebody else to ask. Two are asked at most. Six pages are open at
 * once, across different sites; one site is never asked for two at once.
 * And there is a clock on the whole of it: what has not been read by then
 * goes out as it would have yesterday, with the line its feed gave it.
 *
 * Never throws. Reading is an addition to a card — its failure is a card
 * with less on it, not a failure.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fetchPage, isRoundabout } from './pages.mjs';
import { articleFrom } from './articletext.mjs';
import { clipsIn } from './footage.mjs';
import { willNotBeRead } from './roundabout.mjs';

/* Four, not two: "more details of each story" is only possible for a story
   whose article was read, and a second card was all that two tries had to
   pay for. A story has several newsrooms behind it; more of them are asked
   before it is given up. */
export const MOST_TRIES = 4;

const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

/* One story. `tries` is who to ask, best first: { link, title, source }.
 * Returns { article, tried }:
 *   article  { paragraphs, description, whole, from, link, source } or null
 *   tried    [{ source, link, why }] — every one that gave nothing, and why
 */
export async function readStory(tries, { fetchImpl, cacheDir = null, timeoutMs = 8000, most = MOST_TRIES,
                                         busy = new Map(), trace = false, find = null } = {}) {
  const tried = [];
  const asked = new Set();
  // The articles found behind aggregators' addresses (lib/roundabout.mjs):
  // [aggregator's address, the article's own]. The picture is on that page too.
  const found = [];
  // The posts set into the pages that were opened, whether or not a page
  // gave an article: lib/footage.mjs. For the owner's eye only.
  const clips = [];
  const seenClip = c => clips.some(x => x.url === c.url);
  for (const t of tries || []) {
    if (asked.size >= most) break;
    if (!t?.link || asked.has(t.link)) continue;
    // An aggregator's link is to a page that sends a browser on to the
    // article. There is no article on it to read.
    // …unless the article behind it can be found (`find`), and its
    // newsroom is one that lets an article be read.
    let at = t.link;
    if (isRoundabout(t.link)) {
      if (!find) { tried.push({ source: t.source, link: t.link, why: 'an aggregator’s link, not the article' }); continue; }
      if (willNotBeRead(t.source)) { tried.push({ source: t.source, link: t.link, why: 'a newsroom that does not let its articles be read' }); continue; }
      let where;
      try { where = await find(t.link); } catch (err) { where = { url: null, why: String(err?.message || err) }; }
      if (!where?.url || isRoundabout(where.url)) {
        tried.push({ source: t.source, link: t.link, why: `an aggregator’s link, and the article behind it was not found (${where?.why || 'no answer'})` });
        continue;
      }
      at = where.url;
      found.push([t.link, at]);
    }
    asked.add(t.link);
    // One page at a time from any one site.
    const host = hostOf(at);
    const before = busy.get(host) || Promise.resolve();
    let done;
    busy.set(host, new Promise(r => { done = r; }));
    await before;
    let page;
    try { page = await fetchPage(at, { ...(fetchImpl ? { fetchImpl } : {}), cacheDir, timeoutMs }); }
    catch (err) { page = { ok: false, html: '', url: at, error: String(err?.message || err) }; }
    finally { done(); }
    if (!page.ok) { tried.push({ source: t.source, link: t.link, why: page.error || 'not read' }); continue; }
    if (isRoundabout(page.url)) { tried.push({ source: t.source, link: t.link, why: 'sent on to a page that is not the article' }); continue; }
    for (const c of clipsIn(page.html)) if (!seenClip(c)) clips.push({ ...c, page: t.source || hostOf(t.link) });
    const got = articleFrom(page.html, { title: t.title, url: page.url, trace });
    if (!got.paragraphs.length) { tried.push({ source: t.source, link: t.link, why: got.why || 'no article found' }); continue; }
    return { article: { ...got, link: t.link, source: t.source || null, ...(at !== t.link ? { at } : {}) }, tried, clips, found };
  }
  return { article: null, tried, clips, found };
}

/* Every story. `jobs` is [{ key, tries }]; the answer is a Map from key to
   what readStory returned. A story not reached before the clock ran out is
   in the Map with `late: true` and no article. */
export async function readStories(jobs, { fetchImpl, cacheDir = null, timeoutMs = 8000, concurrency = 6,
                                          budgetMs = 90_000, now = () => Date.now(), trace = false, find = null } = {}) {
  const out = new Map();
  const queue = [...(jobs || [])];
  const until = now() + budgetMs;
  const busy = new Map();
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      if (now() >= until) { out.set(job.key, { article: null, tried: [], late: true }); continue; }
      try { out.set(job.key, await readStory(job.tries, { fetchImpl, cacheDir, timeoutMs, busy, trace, find })); }
      catch (err) { out.set(job.key, { article: null, tried: [{ why: String(err?.message || err) }] }); }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, queue.length)) }, worker));
  return out;
}

/* The videos set into the other newsrooms' reports of each story.
 *
 * A story is read from the first of its newsrooms' reports that opens, and
 * the posts set into the pages opened on the way are kept (readStory). The
 * others' reports were not opened — and the video a Reel is made of is in
 * whichever newsroom thought to set it in (the owner, 2026-12-14: "go for
 * 1"). So, after the reading and on a budget of its own, each story's
 * other newsrooms' own pages are opened — not an aggregator's, which would
 * cost a search for the article behind it — up to `most` a story, for the
 * posts set into them. Nothing else is taken from them. Returns key → the
 * posts found that the reading had not, each with the newsroom it was in. */
export const MORE_PAGES = 2;
export async function clipsOfTheOthers(jobs, results, { fetchImpl, cacheDir = null, timeoutMs = 8000, concurrency = 6,
                                                        budgetMs = 40_000, most = MORE_PAGES, now = () => Date.now() } = {}) {
  const out = new Map();
  const until = now() + budgetMs;
  const busy = new Map();
  const queue = [];
  for (const job of jobs || []) {
    const r = results?.get?.(job.key) || {};
    const opened = new Set([r.article?.link, ...(r.tried || []).map(t => t.link)].filter(Boolean));
    const rest = (job.tries || []).filter(t => t?.link && !opened.has(t.link) && !isRoundabout(t.link)).slice(0, most);
    for (const t of rest) queue.push({ key: job.key, t, have: new Set((r.clips || []).map(c => c.url)) });
  }
  const worker = async () => {
    for (let q = queue.shift(); q; q = queue.shift()) {
      if (now() >= until) continue;
      const host = hostOf(q.t.link);
      const before = busy.get(host) || Promise.resolve();
      let done;
      busy.set(host, new Promise(r => { done = r; }));
      await before;
      let page;
      try { page = await fetchPage(q.t.link, { ...(fetchImpl ? { fetchImpl } : {}), cacheDir, timeoutMs }); }
      catch { page = { ok: false }; }
      finally { done(); }
      if (!page?.ok || isRoundabout(page.url)) continue;
      const got = out.get(q.key) || [];
      for (const c of clipsIn(page.html)) {
        if (q.have.has(c.url) || got.some(x => x.url === c.url)) continue;
        got.push({ ...c, page: q.t.source || hostOf(q.t.link) });
      }
      if (got.length) out.set(q.key, got);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, queue.length)) }, worker));
  return out;
}

/* What the run says about it afterwards: one line, and the reasons. */
export function readingReport(results) {
  const all = [...(results?.values?.() || [])];
  const read = all.filter(r => r.article).length;
  const why = {};
  for (const r of all) {
    if (r.article) continue;
    const reasons = r.late ? ['ran out of time'] : r.tried.length ? r.tried.map(t => t.why) : ['nobody to ask'];
    for (const w of new Set(reasons)) why[w] = (why[w] || 0) + 1;
  }
  return { stories: all.length, read,
           reasons: Object.entries(why).sort((a, b) => b[1] - a[1]).map(([w, n]) => `${n} × ${w}`) };
}

/* Pages from a folder, for a build with no network.
 *
 * The sample build and the tests run where no newsroom can be reached, and
 * have to come out the same every time. `dir`/index.json says what each
 * address answers: a file in the folder, or a refusal —
 *
 *     { "https://example.org/a": "a.html", "https://example.org/b": { "status": 403 } }
 *
 * — and an address that is not in it answers 404. What is returned stands in
 * for fetch.
 */
export async function pagesFromFixtures(dir) {
  let index = {};
  try { index = JSON.parse(await readFile(join(dir, 'index.json'), 'utf8')); } catch { index = {}; }
  return async link => {
    const entry = index[String(link)];
    const answer = (status, body = '', url = String(link)) =>
      ({ ok: status >= 200 && status < 300, status, url, text: async () => body });
    if (!entry) return answer(404);
    if (typeof entry === 'object') return answer(entry.status || 404, '', entry.url || String(link));
    try { return answer(200, await readFile(join(dir, entry), 'utf8')); }
    catch { return answer(404); }
  };
}
