/* The public page — where somebody who wants the rest of a story goes.
 *
 * A post is a headline and a line. A reader who wants more had nowhere to
 * go: Instagram does not make a link in a caption a link, and the channel
 * had no page of its own. So it has one now — read/index.html, whose address
 * goes in the account's bio — and this file decides what is on it.
 *
 * ONLY WHAT WENT OUT. The page is built from the record of what was posted
 * and from nothing else. A story the owner was offered and did not approve
 * is not on it: putting it there would be publishing it under the channel's
 * name without the owner, which is the one thing nothing in this repository
 * may do. So the page needs no approval of its own — everything on it has
 * had one.
 *
 * WHAT IT SAYS ABOUT A STORY. The headline as it was published, the line
 * the post's second card carried, when it went out, and two ways on: to the
 * article itself, wherever it was reported, and to the channel's own post.
 * It prints no outlet's name — the owner's rule for everything published —
 * and no photograph. Where the link goes is the reader's to see when they
 * follow it; the owner agreed to that when this was built.
 *
 * WHAT IT LEAVES OUT. The evening round-up, which is the day's stories again
 * and has nowhere to send anybody. And everything in the record that is the
 * owner's business and not a reader's: which issue approved a post, what
 * Instagram calls it, how far it reached. The page reads a file made here —
 * data/read.json — rather than the record itself, so none of that is in
 * what a visitor's browser is handed.
 *
 * Pure. The record in, the feed out.
 */

export const READ_DAYS = 7;       // a week of stories
export const READ_MOST = 200;     // and never more than this many
export const FEED = 'data/read.json';
export const PAGE = 'read/';      // beside the app, on the same site

/* Is the page's address in the account's bio?
 *
 * Only the owner can put it there, and only the owner knows when they have.
 * Until then a caption must not send anybody to look for a link that is not
 * there — so the line below is written under a post only once this is true.
 * It is the one thing here that is switched by hand. */
export const IN_BIO = false;
export const IN_BIO_LINE = 'Want the full story? The link is in our bio.';

/* Is this an address a reader can be sent to? */
const web = u => /^https?:\/\/[^\s/]+\.[^\s/]+/i.test(String(u || ''));
/* An aggregator's address for somebody else's article. It gets there — by
   way of a page that is not the article — so a direct one is better. */
const roundabout = u => /^https?:\/\/(news\.google\.com|www\.msn\.com|news\.yahoo\.com)\//i.test(String(u || ''));

/* Where "read the full story" should go: the article itself, at whichever
   newsroom carried it — the direct address if any of them has one. */
export function bestLink(story) {
  const all = [story?.link, ...(story?.sources || []).map(s => s?.link)].filter(web);
  return all.find(u => !roundabout(u)) || all[0] || null;
}

/* A name for a story on the page, so that it can be linked to and sent on:
   the edition and the post it went out as. Letters, figures and hyphens. */
export function idOf(row) {
  const raw = row?.edition && row?.post ? `${row.edition}-${row.post}`
    : String(row?.mediaId || row?.posted || row?.title || '');
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

const DESK_NAMES = { india: 'India', world: 'World', business: 'Business', tech: 'Technology',
  sports: 'Sport', entertainment: 'Entertainment', science: 'Science & health' };

/* The feed the page reads.
 *
 * `rows` is the record — data/ledger.json's `posted`. Each story on the
 * page is one row of it, and carries only what a reader is shown.
 */
export function readFeed(rows = [], { now = Date.now(), days = READ_DAYS, most = READ_MOST } = {}) {
  const from = new Date(now).getTime() - days * 86400000;
  const stories = [];
  const seen = new Set();
  for (const r of [...(rows || [])].sort((a, b) => Date.parse(b?.posted || 0) - Date.parse(a?.posted || 0))) {
    if (!r || !r.title || !r.posted) continue;
    const at = Date.parse(r.posted);
    if (!Number.isFinite(at) || at < from) continue;
    // The round-up: the day's stories again, with nowhere to send anybody.
    if (r.as === 'story') continue;
    const correction = r.kind === 'correction';
    const url = [r.more, r.link].find(web) || null;
    // A story with nowhere to read the rest of it has no business on a page
    // whose whole purpose is that. A correction is the exception: it is
    // owed to a reader whether or not there is anything more to read.
    if (!url && !correction) continue;
    const id = idOf(r);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const post = /^https:\/\/(www\.)?instagram\.com\//i.test(r.permalink || '') ? r.permalink : null;
    stories.push({
      id,
      headline: String(r.title).trim(),
      label: correction ? 'CORRECTION' : String(r.category || DESK_NAMES[r.section] || 'NEWS').toUpperCase(),
      desk: DESK_NAMES[r.section] ? r.section : null,
      ...(r.line ? { line: String(r.line) } : {}),
      ...(url ? { url } : {}),
      ...(post ? { post } : {}),
      at: new Date(at).toISOString(),
      ...(correction ? { correction: true } : {}),
      // A post that was later corrected says so wherever it is shown.
      ...(r.corrected ? { corrected: true } : {}),
    });
    if (stories.length >= most) break;
  }
  const desks = Object.keys(DESK_NAMES).filter(d => stories.some(s => s.desk === d))
    .map(d => ({ id: d, name: DESK_NAMES[d] }));
  return {
    // When the newest of them went out — not when this file was written, so
    // that making it again from the same record makes the same file.
    updated: stories[0]?.at || null,
    desks,
    stories,
  };
}

/* The line and the link a row should carry, for rows written before the
   record kept them — worked out from the edition, if it is still there.
   Returns how many rows it filled in; changes `rows` in place. */
export function fillIn(rows = [], editionsById = new Map(), { secondLine = () => '' } = {}) {
  let n = 0;
  for (const r of rows || []) {
    if (!r || r.as === 'story' || r.kind === 'correction') continue;
    if (r.line !== undefined && r.more !== undefined) continue;
    const ed = editionsById.get(r.edition);
    if (!ed) continue;
    const section = (ed.sections || []).find(s => s.id === r.section);
    const post = (section?.posts || []).find(p => p.id === r.post);
    const story = (section?.stories || []).find(s => (s.display || s.headline) === post?.story
      || s.original === r.title || (r.link && s.link === r.link));
    if (!story) continue;
    if (r.line === undefined) r.line = secondLine(story) || '';
    if (r.more === undefined) r.more = bestLink(story) || '';
    n++;
  }
  return n;
}
