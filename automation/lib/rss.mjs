/* A small RSS/Atom reader.
 *
 * Deliberately dependency-free: this runs unattended on a schedule, and every
 * package added here is one more thing that can break a morning's posts or go
 * bad in a way nobody notices. Feeds are simple enough not to need a parser.
 *
 * Feed content is untrusted — it is whatever a publisher put in their XML — so
 * everything is treated as text, never as markup, and lengths are capped.
 */

import { BOT_AGENT } from './agent.mjs';

const MAX_ITEMS_PER_FEED = 40;
const MAX_FIELD = 400;
/* An address is not prose and is not cut like it. An aggregator's address
   for an article runs to 400 letters and more, and cut at 400 it is the
   address of nothing: on 2026-12-08 five of fourteen that were asked about
   answered "400 Bad Request" for exactly that reason — and those were the
   newsrooms whose articles can be read (lib/roundabout.mjs). */
const MAX_LINK = 2000;

/* Decode the handful of entities that actually appear in feed titles. */
function decodeEntities(str) {
  return str
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => safeChar(parseInt(d, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeChar(parseInt(h, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');          // last, so &amp;lt; does not become <
}

function safeChar(code) {
  if (!Number.isFinite(code) || code < 0x20 || code > 0x10ffff) return '';
  try { return String.fromCodePoint(code); } catch { return ''; }
}

/* Strip tags, collapse whitespace, cap length.
   Tags are stripped on both sides of decoding: a title carrying &lt;b&gt;
   decodes INTO markup, and stripping only beforehand leaves it in the text. */
function clean(str, most = MAX_FIELD) {
  if (!str) return '';
  const once = String(str).replace(/<[^>]*>/g, ' ');
  return decodeEntities(once)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, most);
}

function tag(block, name, most = MAX_FIELD) {
  // CDATA first: titles routinely wrap markup in it.
  const cdata = new RegExp(`<${name}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>`, 'i').exec(block);
  if (cdata) return clean(cdata[1], most);
  const plain = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i').exec(block);
  return plain ? clean(plain[1], most) : '';
}

/* Atom puts the link in an attribute rather than in the element body. */
function atomLink(block) {
  const m = /<link[^>]*href=["']([^"']+)["']/i.exec(block);
  return m ? clean(m[1], MAX_LINK) : '';
}

/* Google News titles always end "— Real Publisher". Without pulling that out,
   an aggregator counts as an outlet in its own right, so a single CoinDesk
   story syndicated through Google News scores as TWO independent sources. That
   quietly inflates the corroboration count the whole selection rests on. */
const PUBLISHER_SUFFIX = /\s[-\u2013\u2014]\s([^-\u2013\u2014]{2,40})\s*$/;

function splitPublisher(title) {
  const m = PUBLISHER_SUFFIX.exec(title);
  if (!m) return { title, publisher: null };
  const publisher = m[1].trim();
  // A trailing clause is not a publisher: real ones are short and have no
  // sentence punctuation.
  if (/[.,;:!?]$/.test(publisher) || publisher.split(/\s+/).length > 5)
    return { title, publisher: null };
  return { title: title.slice(0, m.index).trim(), publisher };
}

/* What an outlet adds to a headline for a search engine, and a reader never
 * asked for: "… | World News", "… | Kerala Explosion | News18",
 * "… | Hindustan Times". The first edition built on two desks printed all
 * three on cards — a section name, a search phrase and, twice, the name of
 * an outlet, which is the one thing the owner said must never be on one.
 *
 * A headline does not have a bar in it; what follows the first one is the
 * outlet talking about itself. It is cut — when what is left is a headline
 * (four words or more), so "LIVE | India v Australia" is left alone. The
 * same for a dash and the feed's own name: "… - Hindustan Times".
 */
export function stripTail(title, ownName = '') {
  let t = String(title || '').trim();
  const bar = t.search(/\s+[|\u2502\uFF5C]\s+/);
  if (bar > 0 && t.slice(0, bar).trim().split(/\s+/).length >= 4) t = t.slice(0, bar).trim();
  const name = String(ownName || '').trim();
  if (name) {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const cut = t.replace(new RegExp(`\\s+[-\u2013\u2014:]\\s+(?:the\\s+)?${esc}\\s*$`, 'i'), '').trim();
    if (cut.split(/\s+/).length >= 4) t = cut;
  }
  return t;
}

/* The picture the feed itself carries.
 *
 * Most news feeds name the story's photograph inline — <media:content>,
 * <media:thumbnail> or an <enclosure>. Reading it here costs nothing: the
 * feed has already been fetched, so there is no second request, and nothing
 * to be blocked. NDTV answers 403 to a request for its article page and
 * hands over the same photograph in its RSS without being asked.
 */
export function imageIn(block) {
  const patterns = [
    /<media:content[^>]+url=["']([^"']+)["']/i,
    /<media:thumbnail[^>]+url=["']([^"']+)["']/i,
    /<enclosure[^>]+url=["']([^"']+)["'][^>]*type=["']image\//i,
    /<enclosure[^>]+type=["']image\/[^"']*["'][^>]*url=["']([^"']+)["']/i,
    // Some feeds put the picture in the description's HTML and nowhere else.
    /<img[^>]+src=["']([^"']+\.(?:jpe?g|png|webp)[^"']*)["']/i,
  ];
  for (const re of patterns) {
    const m = String(block || '').match(re);
    if (!m) continue;
    const url = m[1].trim().replace(/&amp;/g, '&');
    if (/^https?:\/\//i.test(url)) return url;
  }
  return null;
}

export function parseFeed(xml, feed) {
  if (!xml || typeof xml !== 'string') return [];
  const out = [];
  const blocks = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];

  for (const block of blocks.slice(0, MAX_ITEMS_PER_FEED)) {
    // A mark set before the headline is the site's own signal, not a word
    // of it: "🔴 France's Macron asks for 'consultations'…" was a card's
    // headline on 2026-12-09, red dot and all.
    let title = tag(block, 'title').replace(/^(?:[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\uFE0F\u200D]\s*)+/u, '');
    if (!title) continue;

    // For an aggregator, the publisher in the title is the real source.
    let source = feed.name;
    if (feed.aggregator) {
      const split = splitPublisher(title);
      if (split.publisher) { title = split.title; source = split.publisher; }
    }
    title = stripTail(title, source);

    const link = tag(block, 'link', MAX_LINK) || atomLink(block);
    const dateStr = tag(block, 'pubDate') || tag(block, 'published')
                 || tag(block, 'updated') || tag(block, 'dc:date');
    const published = Date.parse(dateStr);

    const filed = filedUnder(link, feed);
    out.push({
      title,
      link,
      /* An aggregator's "description" is not the story's standfirst. It is
         the headline again as a link, then the outlet's name — or a list of
         other outlets' headlines on the same event. Nothing in it is a
         sentence any newsroom wrote about the story, and one of the things
         in it is a newsroom's name. */
      summary: feed.aggregator ? '' : (tag(block, 'description') || tag(block, 'summary')),
      // An unparseable date must not read as "right now" — that would let a
      // stale item win the freshness ranking. Treat it as old instead.
      published: Number.isFinite(published) ? published : 0,
      source,
      // The photograph the feed named, if it named one. Free: the feed is
      // already in hand, so there is no second request to be refused.
      feedImage: imageIn(block),
      feedId: feed.id,
      // The feed's subject — unless the story's own address says the outlet
      // filed it somewhere else (see filedUnder).
      topic: filed.topic || feed.topic,
      requireTopical: !!feed.requireTopical,
      /* Which desk the feed itself says its stories belong on.
         `national` is an outlet's own India section — its editors filed the
         story as home news and that is taken as decided. `leans` is weaker:
         an Indian outlet's business page, say, where a headline that names
         no place is taken to be about here. lib/sections.mjs reads both. */
      national: filed.topic ? false : (!!feed.national || !!filed.national),
      leans: feed.leans || null,
      weight: typeof feed.weight === 'number' ? feed.weight : 1,
    });
  }
  return out;
}

/* Where the outlet itself filed a story, read off its address.
 *
 * A "top stories" feed is everything an outlet thinks matters, and this
 * channel read all of it as the feed's one subject: a court filing in New
 * York that the Times of India published under /world/us/ was on the India
 * desk, labelled INDIA, on 2026-12-06 — and a cricket trade under
 * /sports/cricket/ beside it. The outlet's editors had already said where
 * each belonged. Their address says it.
 *
 * Only for a feed of general news, where the subject is a guess; a feed
 * that is all sport is not second-guessed. And only from the outlet's own
 * address: an aggregator's says nothing.
 */
const SECTIONS_IN_AN_ADDRESS = [
  [/^(?:world|world-news|international|us|uk|europe|americas|asia|africa|middle-east|rest-of-world)$/, 'world'],
  [/^(?:sports?|cricket|football|tennis|hockey|ipl)$/, 'sports'],
  [/^(?:business|markets|economy|money|companies|industry)$/, 'business'],
  [/^(?:entertainment|movies|etimes|bollywood|web-series|tv|lifestyle)$/, 'entertainment'],
  [/^(?:technology|tech|gadgets|gadgets-news)$/, 'tech'],
  [/^(?:science)$/, 'science'],
  [/^(?:health|health-fitness)$/, 'health'],
];
const GENERAL = new Set(['india', 'top', 'world']);
export function filedUnder(link, feed = {}) {
  /* A science-and-technology feed is two subjects. "Keralam's orchids
     endure from highway trees to salt-sprayed shores", filed by its paper
     under /sci-tech/science/, was offered as TECHNOLOGY. */
  if (feed.topic === 'tech' && !feed.aggregator) {
    let under = [];
    try { under = new URL(link).pathname.toLowerCase().split('/').filter(Boolean).slice(0, 3); } catch { return {}; }
    if (under.some(p => /^(?:science|energy-and-environment|environment|agriculture|space)$/.test(p))) return { topic: 'science' };
    if (under.some(p => /^(?:health|medicine)$/.test(p))) return { topic: 'health' };
    return {};
  }
  if (!GENERAL.has(feed.topic) || feed.aggregator) return {};
  let parts;
  try { parts = new URL(link).pathname.toLowerCase().split('/').filter(Boolean).slice(0, 3); }
  catch { return {}; }
  // "news" and the like come first in many addresses and say nothing.
  const path = parts.filter(p => !/^(?:news|article|articles|story|stories|en|english)$/.test(p));
  if (!path.length) return {};
  if (/^(?:india|india-news|national|nation|cities|city|states)$/.test(path[0])) return { national: true };
  for (const [re, topic] of SECTIONS_IN_AN_ADDRESS)
    if (re.test(path[0])) return topic === feed.topic ? {} : { topic };
  return {};
}

export async function fetchFeed(feed, { timeoutMs = 15000, fetchImpl = fetch } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(feed.url, {
      signal: ctrl.signal,
      /* Identified, and staying that way — this one was measured.
       *
       * A run reported "indian-express: HTTP 403" on the feed, so the next
       * commit sent a browser's headers here too, on the reasoning that the
       * same edge rules guard the feed as the article pages. The run after
       * that reported "guardian-world: HTTP 403; indian-express: HTTP 403;
       * guardian-business: HTTP 403". It did not win back the outlet it was
       * for, and it cost two feeds that had been working.
       *
       * Which makes sense in hindsight: a feed is published for machines, and
       * a client claiming to be Chrome asking for application/rss+xml is a
       * stranger shape than a client that says what it is. */
      headers: {
        'user-agent': BOT_AGENT,
        'accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
      },
    });
    if (!res.ok) return { feed, items: [], error: `HTTP ${res.status}` };
    return { feed, items: parseFeed(await res.text(), feed), error: null };
  } catch (err) {
    // One dead feed must never take the run down with it.
    return { feed, items: [], error: err && err.name === 'AbortError' ? 'timed out' : String(err && err.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

/* Read every feed: different sites at once, one site's feeds in turn.
 *
 * All of them used to go out in a single burst. Twelve of the feeds are
 * searches of one aggregator, and twelve requests to one host inside the
 * same hundred milliseconds is the shape a rate limiter is built to refuse —
 * an afternoon of repeated runs ended with that host answering 429 and 503
 * and the edition losing half its stories. So requests are grouped by host:
 * the hosts run side by side, and within a host each waits for the one
 * before it, with a pause between. One retry, after a longer pause, for the
 * two answers that mean "slow down" rather than "no".
 *
 * `sleep` and `fetchOne` are injected so this can be tested without a clock
 * or a network.
 */
export async function fetchAll(feeds, {
  gapMs = 400, retryMs = 4000,
  fetchOne = fetchFeed,
  sleep = ms => new Promise(r => setTimeout(r, ms)),
} = {}) {
  const hostOf = f => { try { return new URL(f.url).hostname; } catch { return String(f.url); } };
  const byHost = new Map();
  for (const f of feeds) {
    const h = hostOf(f);
    if (!byHost.has(h)) byHost.set(h, []);
    byHost.get(h).push(f);
  }

  const results = new Map();
  await Promise.all([...byHost.values()].map(async group => {
    for (const [i, feed] of group.entries()) {
      if (i) await sleep(gapMs);
      let r = await fetchOne(feed);
      if (/^HTTP (429|503)$/.test(r.error || '')) {
        await sleep(retryMs);
        r = await fetchOne(feed);
      }
      results.set(feed, r);
    }
  }));
  // In the order the feeds are listed, whatever order they answered in.
  return feeds.map(f => results.get(f));
}
