#!/usr/bin/env node
/* Which new sources can the channel actually read? (asked 2026-12-11)
 *
 * The owner: "the media are biased … can we go with the trending in x app
 * as well". Two kinds of source are tried here, from where the channel
 * really runs, before anything is built on them:
 *
 *   - newsrooms that are not owned by a conglomerate or a government,
 *     read directly (today most reach the channel only through one Google
 *     News search, all counted as one feed);
 *   - lists of what people in India are talking about: what is trending on
 *     X, and what is being searched on Google. These are LEADS, never
 *     reports — a trend can be bought or pushed by a network of accounts.
 *     What is printed stays what newsrooms published.
 *
 * It reads, as the channel reads feeds (saying who it is), and prints what
 * came back. It writes nothing, offers nothing and is given no secret.
 *
 * Touch .github/probe-sources-now and push.
 */

import { fetchAll } from './lib/rss.mjs';
import { BOT_AGENT } from './lib/agent.mjs';

const gnews = site => `https://news.google.com/rss/search?q=site:${site}+when:24h&hl=en-IN&gl=IN&ceid=IN:en`;

const FEEDS = [
  ['the-wire',        'The Wire',        'https://thewire.in/rss'],
  ['the-wire-2',      'The Wire',        'https://thewire.in/feed'],
  ['scroll',          'Scroll',          'https://feeds.feedburner.com/ScrollinArticles.rss'],
  ['scroll-2',        'Scroll',          'https://scroll.in/feed'],
  ['newsminute',      'The News Minute', 'https://www.thenewsminute.com/rss'],
  ['newsminute-2',    'The News Minute', 'https://www.thenewsminute.com/feed'],
  ['newslaundry',     'Newslaundry',     'https://www.newslaundry.com/feed'],
  ['newslaundry-2',   'Newslaundry',     'https://www.newslaundry.com/stories.rss'],
  ['article14',       'Article 14',      'https://article-14.com/rss'],
  ['article14-2',     'Article 14',      'https://article-14.com/feed'],
  ['indiaspend',      'IndiaSpend',      'https://www.indiaspend.com/feed'],
  ['indiaspend-2',    'IndiaSpend',      'https://www.indiaspend.com/rss'],
  ['livelaw',         'LiveLaw',         'https://www.livelaw.in/google_feeds.xml'],
  ['livelaw-2',       'LiveLaw',         'https://www.livelaw.in/feed'],
  ['barandbench',     'Bar & Bench',     'https://www.barandbench.com/feed'],
  ['barandbench-2',   'Bar & Bench',     'https://www.barandbench.com/stories.rss'],
  ['downtoearth',     'Down To Earth',   'https://www.downtoearth.org.in/rss'],
  ['mongabay-india',  'Mongabay India',  'https://india.mongabay.com/feed/'],
  ['deccanherald',    'Deccan Herald',   'https://www.deccanherald.com/india/rss'],
  ['deccanherald-2',  'Deccan Herald',   'https://www.deccanherald.com/rss/india.rss'],
  ['telegraph',       'The Telegraph',   'https://www.telegraphindia.com/feeds/rss.jsp?id=3'],
  ['tribune',         'The Tribune',     'https://www.tribuneindia.com/rss/feed?catId=42'],
  ['altnews',         'Alt News',        'https://www.altnews.in/feed/'],
  ['boom',            'BOOM',            'https://www.boomlive.in/feed'],
  ['boom-2',          'BOOM',            'https://www.boomlive.in/rss'],
  ['frontline',       'Frontline',       'https://frontline.thehindu.com/feeder/default.rss'],
  // The same newsrooms through Google News, one search each — the fallback
  // where a newsroom publishes no feed of its own or refuses this reader.
  ['g-wire',          'Google News',     gnews('thewire.in')],
  ['g-scroll',        'Google News',     gnews('scroll.in')],
  ['g-newsminute',    'Google News',     gnews('thenewsminute.com')],
  ['g-newslaundry',   'Google News',     gnews('newslaundry.com')],
  ['g-article14',     'Google News',     gnews('article-14.com')],
  ['g-livelaw',       'Google News',     gnews('livelaw.in')],
  ['g-barandbench',   'Google News',     gnews('barandbench.com')],
  ['g-altnews',       'Google News',     gnews('altnews.in')],
  ['g-boom',          'Google News',     gnews('boomlive.in')],
  ['g-indiaspend',    'Google News',     gnews('indiaspend.com')],
  // What India is searching for on Google — a published feed.
  ['google-trends-in','Google Trends',   'https://trends.google.com/trending/rss?geo=IN'],
].map(([id, name, url]) => ({ id, name, url, topic: 'india' }));

const PAGES = [
  ['X trends (trends24)',    'https://trends24.in/india/'],
  ['X trends (getdaytrends)', 'https://getdaytrends.com/india/'],
];

const ageH = t => t ? ((Date.now() - t) / 3.6e6).toFixed(1) + ' h' : '?';

console.log(`Feeds (${FEEDS.length}), read as the channel reads them:\n`);
const results = await fetchAll(FEEDS);
for (const r of results) {
  const items = r.items || [];
  const newest = Math.max(0, ...items.map(i => i.published || 0));
  console.log(`${r.error ? 'NO ' : 'OK '} ${r.feed.id.padEnd(17)} ${r.error || `${items.length} items, newest ${ageH(newest)} old`}`);
  for (const i of items.slice(0, 3)) console.log(`      · ${(i.title || '').slice(0, 110)}`);
}

console.log('\nTrend pages:\n');
for (const [name, url] of PAGES) {
  try {
    const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 20000);
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'user-agent': BOT_AGENT, accept: 'text/html' } });
    clearTimeout(timer);
    const html = await res.text();
    const names = [...html.matchAll(/<a[^>]+href="[^"]*(?:search\?q=|\/trend\/)[^"]*"[^>]*>([^<]{2,80})<\/a>/g)]
      .map(m => m[1].trim()).filter(Boolean);
    const uniq = [...new Set(names)];
    console.log(`${res.ok ? 'OK ' : 'NO '} ${name}: HTTP ${res.status}, ${html.length} bytes, ${uniq.length} trend names`);
    console.log(`      ${uniq.slice(0, 25).join(' · ')}`);
  } catch (e) {
    console.log(`NO  ${name}: ${e.name === 'AbortError' ? 'timed out' : e.message}`);
  }
}
