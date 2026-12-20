/* More of the news's own pictures for a Reel.
 *
 * The owner, 2026-12-20: "the pictures should be part of the news you can
 * always collect more pictures am i right make sure it matches the news".
 * Of the 21 pictures in that afternoon's eight Reels, 11 were the
 * newsrooms' photographs of the event; the other ten were file pictures —
 * a stepwell for "Gujarat" in the Surat fire, the Gateway of India for
 * "Maharashtra" in a derailment, Mbappé in a France shirt for a LaLiga
 * match he was not in. Most stories had two to four newsrooms, and their
 * photographs were not reached: three of the Bangladesh story's four came
 * through an aggregator's address, which opens no article, so nothing in
 * them was looked at.
 *
 * So a Reel's pictures are now the news's own, from three places, in turn:
 *   1. the story's newsrooms, each article opened — through the aggregator
 *      too (lib/roundabout.mjs), as the cards already do;
 *   2. the other newsrooms reporting the same event, found by asking Google
 *      News for it (lib/findstory.mjs, searchFeeds) — a report counts only
 *      when its headline names the same things: four of our words, two of
 *      them names, within two days of ours;
 *   3. a file picture only of the person the story is about — named in its
 *      headline or our own line — and never of a place: a city's skyline is
 *      not the news. The place is still said on the first shot, in words.
 *
 * Pure, but for the asking, which motion.mjs does.
 */

import { keyWords } from './select.mjs';
import { namingWords, postWords } from './findstory.mjs';

export const MORE_REPORTS = 6;            // other newsrooms' reports looked at, at most
export const REPORT_HOURS = 48;           // how far from ours a report of the same event may be

/* What to ask for the same event. A post's words are not a headline's:
   asked as a post, the Surat fire was "Textile Ichhapore Gujarat Sunday" —
   our line's capitals, a weekday among them — which no newsroom's headline
   holds all of. Asked instead: the headline's names with its two longest
   other words ("furniture warehouse Surat"), and the names of the headline
   and our line together, with the headline's longest word. Each ask two to
   five words; a search with more finds nothing. */
const NOT_A_NAME = /^(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|police|government|court|nine|seven|three|four|five|six|eight|ten|two)$/i;
/* A name is what our own line — written in sentence case, unlike a Title
   Case headline ("Man Arrested For Smashing CCTV") — writes with a capital
   where no sentence starts, or a headline's acronym. */
export function coverageAsks(story) {
  const head = String(story?.display || story?.headline || '');
  const ours = String(story?.line ?? story?.ours ?? '');
  const clean = w => w.raw.replace(/['’]s$/i, '');
  const ok = w => /^[\p{L}][\p{L}'’.-]{2,}$/u.test(w.raw) && !NOT_A_NAME.test(clean(w));
  const ow = postWords(ours).filter(ok);
  const named = new Set(ow.filter(w => w.score === 3).map(w => w.word));
  const theirs = keyWords(ours);
  const hw = postWords(head).filter(ok).map((w, i) => ({ ...w, i, name: named.has(w.word) || /^[A-Z]{2,5}$/.test(w.raw) }));
  const seen = new Set(), uniq = list => list.filter(w => { const k = clean(w).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  const inOrder = list => [...list].sort((a, b) => a.i - b.i).map(clean).join(' ');
  // ask 1: the headline's names, and its two longest other words that our line has too
  const hNames = hw.filter(w => w.name).slice(0, 2);
  const events = hw.filter(w => !w.name && theirs.has(w.word)).sort((a, b) => b.raw.length - a.raw.length || a.i - b.i).slice(0, 2);
  seen.clear();
  const asks = [inOrder(uniq([...hNames, ...events]))];
  // ask 2: the names, the headline's first, then our line's, three at most
  seen.clear();
  const names = uniq([...hw.filter(w => w.name), ...ow.filter(w => w.score === 3)]).slice(0, 3);
  if (names.length >= 2) asks.push(names.map(clean).join(' '));
  return [...new Set(asks)].filter(q => { const n = q.split(' ').length; return n >= 2 && n <= 5; });
}

/* Those asks as feeds: Google News, in India, over three days. */
export function coverageFeeds(story) {
  return coverageAsks(story).map((q, i) => ({
    id: `reel-pictures-${i + 1}`, name: 'Google News', topic: 'india', weight: 1, aggregator: true,
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(q).replace(/%20/g, '+')}+when:3d&hl=en-IN&gl=IN&ceid=IN:en`,
  }));
}

const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const named = s => String(s || '').trim().toLowerCase();

/* Is this report of the same event as the story? Four of the words of our
   headline and line in its headline, one of them a word that names
   something, and published within REPORT_HOURS of ours. "Fire at Surat
   textile market" shares three — and is another fire. */
export function sameEvent(story, item, { hours = REPORT_HOURS } = {}) {
  const text = `${story?.display || story?.headline || ''}. ${story?.ours || ''}`;
  const mine = keyWords(text), names = namingWords(text);
  let shared = 0, byName = 0;
  for (const w of keyWords(item?.title || '')) if (mine.has(w)) { shared++; if (names.has(w)) byName++; }
  const enough = shared >= 4 && byName >= 1;
  const ours = Date.parse(story?.published || '') || 0, theirs = Number(item?.published) || 0;
  const near = !ours || !theirs || Math.abs(theirs - ours) <= hours * 3600_000;
  return { same: enough && near, shared, byName };
}

/* The other newsrooms' reports of the story, one each, the closest first —
   none from a newsroom already among its own, nor at an address it has. */
export function otherReports(story, items, { most = MORE_REPORTS } = {}) {
  const have = new Set((story?.sources || []).map(c => named(c.source)).filter(Boolean));
  if (story?.source) have.add(named(story.source));
  const links = new Set((story?.sources || []).flatMap(c => [c.link, c.article]).filter(Boolean));
  const out = [], took = new Set();
  for (const it of items || []) {
    const who = named(it?.source);
    if (!it?.link || !who || have.has(who) || took.has(who) || links.has(it.link)) continue;
    const m = sameEvent(story, it);
    if (!m.same) continue;
    took.add(who);
    out.push({ ...it, shared: m.shared });
  }
  return out.sort((a, b) => b.shared - a.shared).slice(0, most);
}

/* A picture a stock library sold, or one a newsroom says stands for the
   story rather than shows it, by its address. ("Representational image"
   is how Indian newsrooms caption a stock fire or a stock police car.) */
export const STOCKISH = /istock|gettyimages|getty-images|shutterstock|depositphotos|dreamstime|123rf|alamy|adobestock|stock-?photo|pexels|unsplash|freepik|pixabay|representa(?:tive|tional)|file-?photo|symbolic/i;
export const isStockish = url => STOCKISH.test(String(url || ''));

/* Who a file picture may be of: someone the story is about — named in its
   headline or our own line, by the name the page goes by or its last word —
   and never a place. */
export function fileWanted(f, story) {
  if (!f || f.place) return false;
  const text = `${story?.display || story?.headline || ''} ${story?.line ?? story?.ours ?? ''}`.toLowerCase();
  const name = String(f.name || f.title || '').toLowerCase().replace(/\s*\(.*\)\s*$/, '').trim();
  if (!name) return false;
  if (text.includes(name)) return true;
  const last = name.split(/\s+/).filter(w => w.length >= 4).pop();
  return !!last && new RegExp(`\\b${last.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text);
}

export { hostOf };
