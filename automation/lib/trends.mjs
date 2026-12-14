/* What India is talking about — as leads, never as reports.
 *
 * The owner, 2026-12-11: "can we go with the trending in x app as well …
 * i want the best". Two lists are read each time an edition is built:
 * what is trending on X in India (getdaytrends.com/india, which publishes
 * X's list; trends24 refuses this reader) and what India is searching for
 * on Google (Google Trends' own feed). Each trend is held against the
 * headlines the newsrooms published and the stories on offer, and the owner
 * is shown, privately, which trends are on offer, which the newsrooms have
 * but are not offered, and which no newsroom has reported at all.
 *
 * A trend is never a report. The hour they were first read, most of India's
 * X trends were party hashtag campaigns, of every side: a trend can be
 * bought, or pushed by a network of accounts. Nothing here can put a story
 * on offer that the rules would not. What is printed stays what newsrooms
 * published, with two of them behind it (docs/ARCHITECTURE.md item 25).
 *
 * What a trend can do (2026-12-12, the owner: "make the news better with
 * trending stories") is give a story that cleared every bar one of the
 * places a desk keeps for what people pass on (lib/sections.mjs,
 * trendPlaces) — so a story India is talking about is not left below the
 * cut. Not every trend may: see liftingTrends.
 */

import { keyWords, aLeaderAtHome } from './select.mjs';
import { canonicalSource, isRepublisher } from './outlets.mjs';

export const TRENDS = {
  x: { url: 'https://getdaytrends.com/india/', label: 'X' },
  google: { url: 'https://trends.google.com/trending/rss?geo=IN', label: 'Google' },
  top: 20,            // of each list: the rest of a list is the long tail
};

const decode = s => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .trim();

/* "#CMKamalYojana" → "CM Kamal Yojana"; "#NitinNabinInUttarakhand" →
   "Nitin Nabin In Uttarakhand"; "#PDA_40हजार_सालाना" → "PDA 40हजार सालाना". */
export function wordsOfTrend(name) {
  return String(name || '').replace(/^#/, '').replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .replace(/\s+/g, ' ').trim();
}

/* X's list for India, as getdaytrends prints it: a link to each trend's own
   page. The page shows several hours, newest first, so the first ones are
   now. */
export function parseXTrends(html, top = TRENDS.top) {
  const out = [];
  for (const m of String(html || '').matchAll(/<a[^>]+href="[^"]*\/trend\/[^"]*"[^>]*>([^<]{2,80})<\/a>/g)) {
    const name = decode(m[1]);
    if (name && !out.includes(name)) out.push(name);
    if (out.length >= top) break;
  }
  return out.map((name, i) => ({ name, rank: i + 1, on: 'X' }));
}

/* Google Trends' feed for India: each search, roughly how many searched,
   and the headlines Google put beside it. */
export function parseGoogleTrends(xml, top = TRENDS.top) {
  const out = [];
  for (const block of String(xml || '').match(/<item\b[\s\S]*?<\/item>/gi) || []) {
    const name = decode((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]);
    if (!name || out.some(t => t.name === name)) continue;
    const traffic = decode((block.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/i) || [])[1]) || null;
    const news = [...block.matchAll(/<ht:news_item_title>([\s\S]*?)<\/ht:news_item_title>/gi)].map(m => decode(m[1]));
    out.push({ name, rank: out.length + 1, on: 'Google', traffic, news });
    if (out.length >= top) break;
  }
  return out;
}

/* The words a headline must have for a trend to be about it. A trend in a
   script the headlines are not written in has none, and is shown as one
   nobody can match rather than guessed at. A single word must be a name
   (capitalised, four letters or more): "punch" trending matches every
   headline with a punch in it. */
export function trendWords(name, { searched = false } = {}) {
  const shown = wordsOfTrend(name);
  if (/[^\x00-\x7F‘’“”–—]/.test(shown)) return null;
  const words = [...keyWords(shown)];
  if (!words.length) return null;
  if (words.length === 1) {
    // "UP Congress" is not "Congress": a trend that loses words on the way
    // to one is too broad to hold against a headline.
    if (shown.split(/\s+/).length > 1) return null;
    // What people search for is typed in lower case ("bitcoin"), so a
    // search may be a lower-case word; a trend on X must be a name.
    if (words[0].length < 4 || (!searched && !/^[A-Z]/.test(shown))) return null;
  }
  return words;
}

/* Two headlines about one thing: three key words in common, or all of the
   shorter one's. Used for the headlines Google puts beside a search. */
function sameStory(a, b) {
  const A = keyWords(a), B = keyWords(b);
  let shared = 0; for (const w of A) if (B.has(w)) shared++;
  return shared >= 3 || (shared >= 2 && shared === Math.min(A.size, B.size));
}

/* Is a headline about a trend? Every word of a short trend, or all but one
   of a long one. */
export function about(headline, words) {
  if (!words || !words.length) return false;
  const have = keyWords(headline);
  const hits = words.filter(w => have.has(w)).length;
  return words.length <= 2 ? hits === words.length : hits >= words.length - 1;
}

/* Each trend, against what the newsrooms published (feed items: {title,
   source|publisher}) and what is on offer ({edition, post, headline,
   titles: [every newsroom's headline for it]}). */
export function matchTrends(trends, { items = [], offered = [] } = {}) {
  return trends.map(t => {
    const words = trendWords(t.name, { searched: t.on === 'Google' });
    const news = t.news || [];
    const fits = h => (words && about(h, words)) || news.some(n => sameStory(h, n));
    const newsrooms = new Set();
    for (const it of items) {
      // An aggregator, a platform or Google's own list is not a newsroom.
      const pub = it.publisher || it.source || '';
      if (!pub || isRepublisher(pub) || /^google/i.test(pub)) continue;
      if (fits(it.title)) newsrooms.add(canonicalSource(pub));
    }
    newsrooms.delete('');
    const onOffer = offered.filter(o => [o.headline, ...(o.titles || [])].some(fits))
      .map(o => ({ edition: o.edition, post: o.post, headline: o.headline }));
    const state = onOffer.length ? 'on offer' : newsrooms.size ? 'reported'
      : !words && !news.length ? 'unmatched' : 'not reported';
    return { name: t.name, on: t.on, rank: t.rank, ...(t.traffic ? { traffic: t.traffic } : {}),
             state, newsrooms: newsrooms.size, onOffer };
  });
}

/* The trends that may give a story a place, each with what a headline must
 * have to be about it. Measured on the first ten reads (171 trends,
 * 2026-12-11/12) before this was written:
 *
 *  - A hashtag on X is a campaign — a party's ("#CongressLovesJINNAH",
 *    "#BiharThanksAmitShahji", "#PMModiInCanada"), a fan club's
 *    ("#Suriya49"), a birthday ("#HBDSuperstarRajinikanth"). None may.
 *  - A phrase in capitals is a fan club's too: "MUKESH GOWDA FOR BB10
 *    TITLE", "FAMILY IS A BOND", "JOONG DUNK OUR MELODY". None may.
 *  - A name may — "Milwaukee", "Serbia", "Ishan Kishan", "Netanyahu" —
 *    but not one with nothing of four letters in it: "No. 4" was held
 *    against five newsrooms' headlines and was about none of them.
 *  - What India searches on Google may when it is two words or more
 *    ("madras high court", "deloitte payroll data breach"). One word
 *    ("cow", "airport", "snow") is in too many headlines to say which —
 *    there, only the headlines Google itself put beside the search count.
 *
 * And whatever the trend, a story about somebody who governs here is given
 * no place by it (select.mjs, aLeaderAtHome). */
const CAPITALS_PHRASE = s => /^[^a-z]*$/.test(s) && /[A-Z]{2}/.test(s) && s.trim().split(/\s+/).length >= 3;
export function liftingTrends({ x = [], google = [] } = {}) {
  const out = [];
  for (const t of x || []) {
    const name = String(t?.name || '').trim();
    if (!name || name.startsWith('#') || CAPITALS_PHRASE(name)) continue;
    const words = trendWords(name);
    if (!words || !words.some(w => w.replace(/[^a-z]/g, '').length >= 4)) continue;
    out.push({ name, on: 'X', words, news: [] });
  }
  for (const t of google || []) {
    const name = String(t?.name || '').trim();
    if (!name) continue;
    const words = trendWords(name, { searched: true });
    const usable = words && words.length >= 2 && words.some(w => w.replace(/[^a-z]/g, '').length >= 4) ? words : null;
    const news = (t.news || []).filter(Boolean);
    if (!usable && !news.length) continue;
    out.push({ name, on: 'Google', words: usable, news });
  }
  return out;
}

/* A headline is the one Google put beside a search when it shares four of
   its key words with it, or three that are most of the shorter one. Looser
   (sameStory) is enough to say what was reported; to give a story a place
   it is not: in the trial of 2026-12-12 a search for Ishan Kishan, whose
   headlines were about India and Sri Lanka at cricket, was held to be
   "India, Sri Lanka, their Air Forces share enduring friendship". */
function closeStory(a, b) {
  const A = keyWords(a), B = keyWords(b);
  let shared = 0; for (const w of A) if (B.has(w)) shared++;
  return shared >= 4 || (shared >= 3 && shared >= 0.6 * Math.min(A.size, B.size));
}
const fitsTrend = (t, h) => (t.words && about(h, t.words)) || (t.news || []).some(n => closeStory(h, n));
const titlesOf = c => [c?.lead?.title, ...(c?.items || []).map(i => i?.title)].filter(Boolean);

/* The trends to ask the news about: those that may give a story a place
   (liftingTrends) and that no newsroom read this hour has a headline about
   — the owner, 2026-12-14: "you are not getting the trending news". At
   12:03 that day four of India's twenty trends on X and Google ("Horner",
   "WhatsApp", "voter id", Air India in Hindi) were in none of the 64
   newsrooms' feeds, so nothing about them could be offered whatever it
   was. Each is searched on Google News in India over a day
   (trendSearchFeed), and what comes back is weighed as any feed's items
   are: two newsrooms, and every rule. TREND_SEARCHES at most a build. */
export const TREND_SEARCHES = 4;
export function trendsToSearch(lifting = [], items = [], most = TREND_SEARCHES) {
  const newsroom = it => { const pub = it?.publisher || it?.source || ''; return pub && !isRepublisher(pub) && !/^google/i.test(pub); };
  return (lifting || []).filter(t => t?.words && !(items || []).some(it => newsroom(it) && fitsTrend(t, it.title || '')))
    .slice(0, Math.max(0, most));
}
export function trendSearchFeed(t, i = 0) {
  const q = wordsOfTrend(t.name).trim();
  return { id: `trend-search-${i + 1}`, name: 'Google News', topic: 'india', weight: 1.2, aggregator: true,
           url: `https://news.google.com/rss/search?q=${encodeURIComponent(q).replace(/%20/g, '+')}+when:1d&hl=en-IN&gl=IN&ceid=IN:en` };
}

/* A story → the trends it is about, by any of its newsrooms' headlines:
   [{ name, on }]. Given to the desks (sections.mjs, sortIntoDesks). */
export function trendingOf(lifting = []) {
  return c => {
    const lead = c?.lead?.title || '';
    if (!lead || aLeaderAtHome(lead)) return [];
    const titles = titlesOf(c);
    const seen = new Set(), out = [];
    for (const t of lifting) {
      const hit = titles.some(h => fitsTrend(t, h));
      if (hit && !seen.has(t.on + '|' + t.name)) { seen.add(t.on + '|' + t.name); out.push({ name: t.name, on: t.on }); }
    }
    return out;
  };
}

/* Each trend that may lift and is not on offer, and why not — so what is
   being missed can be measured rather than guessed at: the rules refused
   it (which rule), one newsroom had it, it is about somebody who governs
   here, it cleared every bar and the desk had no place left (or it was
   offered before), or no headline read is about it at all. `ranked` is
   what cleared the editorial rules (select.mjs, rankEligible), `rejected`
   what they refused, `stories` what was offered. */
export function whyNotOffered(lifting = [], { ranked = [], rejected = [], stories = [] } = {}) {
  const out = [];
  for (const t of lifting) {
    if (stories.some(st => (st.trending || []).some(x => x.name === t.name && x.on === t.on))) continue;
    const c = ranked.find(cl => titlesOf(cl).some(h => fitsTrend(t, h)));
    const r = c ? null : rejected.find(x => x?.title && fitsTrend(t, x.title));
    const why = c ? (aLeaderAtHome(c.lead.title) ? 'about somebody who governs here: a trend gives it no place'
                     : (c.sources || 0) < 2 ? 'one newsroom only'
                     : 'cleared every bar; no place left on its desk, or offered before')
      : r ? `refused: ${r.reason}` : 'no headline read is about it';
    out.push({ name: t.name, on: t.on, why, title: c?.lead?.title || r?.title || null });
  }
  return out;
}

/* Read both lists. Either may fail; neither may stop a build. */
export async function readTrends({ fetchImpl = fetch, agent, timeoutMs = 15000 } = {}) {
  const get = async url => {
    const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, { signal: ctrl.signal, headers: { 'user-agent': agent || 'DailyVolex/1.0' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } finally { clearTimeout(timer); }
  };
  const errors = [];
  let x = [], google = [];
  try { x = parseXTrends(await get(TRENDS.x.url)); } catch (e) { errors.push(`X trends: ${e.name === 'AbortError' ? 'timed out' : e.message}`); }
  try { google = parseGoogleTrends(await get(TRENDS.google.url)); } catch (e) { errors.push(`Google Trends: ${e.name === 'AbortError' ? 'timed out' : e.message}`); }
  return { x, google, errors };
}
