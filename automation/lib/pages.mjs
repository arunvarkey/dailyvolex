/* A page, fetched once.
 *
 * An article's page is opened for two things now: the photograph it
 * declares (lib/articleimage.mjs) and what it says (lib/articletext.mjs).
 * They are asked for by different stages a few seconds apart, and asking a
 * newsroom for the same page twice is twice the reason to be refused the
 * second time — which is the photograph, the one the channel can least do
 * without. So the page is kept for the length of a run, under work/, which
 * is never committed.
 *
 * The same request as before, and nothing added to it: a browser's headers
 * (lib/agent.mjs says why, and what it will not become), one try, no
 * cookies, nothing that gets round a wall. A page that refuses is a page
 * that is not read.
 *
 * Never throws.
 */

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { browserHeaders } from './agent.mjs';

/* As much of a page as is ever read. The article's text can sit a long way
   down a page that opens with a megabyte of script. */
export const MOST_BYTES = 1_500_000;

const fileFor = (dir, link) => join(dir, createHash('sha1').update(String(link)).digest('hex') + '.json');

/* An aggregator's address for somebody else's article: what comes back is a
   page that sends a browser on, not the article. */
export const isRoundabout = u =>
  /^https?:\/\/(news\.google\.com|www\.msn\.com|news\.yahoo\.com|consent\.[^/]+)\//i.test(String(u || ''));

/* Returns { ok, html, url, status, error, kept }.
 *   url   where the page was in the end, after redirects
 *   kept  true when this is the copy from earlier in the run
 */
export async function fetchPage(link, { fetchImpl = fetch, timeoutMs = 8000, cacheDir = null,
                                        most = MOST_BYTES } = {}) {
  if (!link || !/^https?:/i.test(link)) return { ok: false, html: '', url: link || '', status: 0, error: 'no link to read' };

  if (cacheDir) {
    try {
      const kept = JSON.parse(await readFile(fileFor(cacheDir, link), 'utf8'));
      if (kept && kept.link === link) return { ...kept, kept: true };
    } catch { /* not kept: fetch it */ }
  }

  const keep = async page => {
    if (cacheDir) {
      try {
        await mkdir(cacheDir, { recursive: true });
        await writeFile(fileFor(cacheDir, link), JSON.stringify({ link, ...page }));
      } catch { /* a run that cannot keep a page still has it */ }
    }
    return page;
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(link, { signal: ctrl.signal, redirect: 'follow', headers: browserHeaders() });
    const url = res.url || link;
    // A refusal is an answer, and the same one would come a second time.
    if (!res.ok) return keep({ ok: false, html: '', url, status: res.status, error: `HTTP ${res.status}` });
    const html = (await res.text()).slice(0, most);
    return keep({ ok: true, html, url, status: res.status, error: null });
  } catch (err) {
    // Not kept: slow once is not slow twice.
    return { ok: false, html: '', url: link, status: 0,
             error: err?.name === 'AbortError' ? 'timed out' : String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}
