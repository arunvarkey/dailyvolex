#!/usr/bin/env node
/* What does one post on X say — and have the newsrooms reported it?
 *
 * The owner sent the address of a post and asked for news to be made of it.
 * Nothing here can open X; a machine on GitHub can ask X's own embed what
 * one post holds (lib/embed.mjs asks the same of the posts a newsroom sets
 * into its article). And a post is not a report: what this channel prints
 * is what newsrooms published, so the second half of the answer is whether
 * any of them has the story — the feeds are read as a build reads them and
 * the headlines that share the post's words are listed, with how many
 * newsrooms carry each.
 *
 * It writes nothing, offers nothing and takes no video. The last line of
 * .github/probe-post-now names the post:
 *   "… post: https://x.com/someone/status/123"
 *
 *   node automation/probe-post.mjs [--post <url>] [--hours 36]
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { fetchAll } from './lib/rss.mjs';
import { rankEligible, keyWords } from './lib/select.mjs';
import { embedToken, whoseIs } from './lib/footage.mjs';
import { postNumber } from './lib/clip.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const HOURS = Math.max(1, parseFloat(arg('hours', '36')) || 36);
const flat = s => String(s || '').replace(/\s+/g, ' ').trim();

let url = arg('post', '');
if (!url) {
  const lines = (await readFile(join(ROOT, '.github', 'probe-post-now'), 'utf8').catch(() => '')).trim().split(/\r?\n/);
  url = /post:\s*(\S+)/.exec(lines[lines.length - 1] || '')?.[1] || '';
}
// Only ever a post on X, named by its number: nothing else is asked for.
const id = /^https:\/\/(?:x|twitter)\.com\//.test(url) ? postNumber(url) : null;
if (!id) { console.log('no post on X is named — the last line of .github/probe-post-now should end "post: https://x.com/…/status/…"'); process.exit(0); }

console.log(`the post: ${url.split('?')[0]}`);
let j = null;
try {
  const res = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${embedToken(id)}&lang=en`,
    { headers: { 'user-agent': 'Mozilla/5.0 (compatible; newsreader)', accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  if (res.ok) j = await res.json(); else console.log(`X did not answer for it: status ${res.status}`);
} catch (e) { console.log(`X did not answer for it: ${String(e.message || e).slice(0, 80)}`); }

let said = '';
if (j && (j.text || j.user)) {
  const media = Array.isArray(j.mediaDetails) ? j.mediaDetails : [];
  const video = media.find(m => m.type === 'video' || m.type === 'animated_gif');
  const ms = video?.video_info?.duration_millis;
  said = flat(j.text);
  console.log(`\nby: ${flat(j.user?.name)} (@${j.user?.screen_name || '?'})${j.user?.is_blue_verified || j.user?.verified ? ' · verified' : ''} — ${whoseIs(j.user?.screen_name || '')}`);
  console.log(`at: ${j.created_at || '?'} · likes ${j.favorite_count ?? '?'} · replies ${j.conversation_count ?? '?'}`);
  console.log(`says: ${said}`);
  console.log(`holds: ${video ? `a video${Number.isFinite(ms) ? ` of ${Math.round(ms / 1000)} seconds` : ''}` : 'no video'}, ${media.filter(m => m.type === 'photo').length} photograph(s)`);
  for (const u of j.entities?.urls || []) console.log(`links to: ${u.expanded_url || u.url}`);
  if (j.card?.binding_values?.title?.string_value) console.log(`card: ${flat(j.card.binding_values.title.string_value)}`);
  if (j.quoted_tweet) console.log(`quotes @${j.quoted_tweet.user?.screen_name || '?'}: ${flat(j.quoted_tweet.text).slice(0, 400)}`);
  if (j.in_reply_to_screen_name) console.log(`in reply to @${j.in_reply_to_screen_name}`);
} else if (j) console.log('X answered with nothing in it — the post may have been taken down');

/* Have the newsrooms got it? The post's own words against the day's
   headlines: every headline sharing two or more of the words that matter,
   the most shared first, and how many newsrooms carry that story. */
const { feeds } = JSON.parse(await readFile(join(HERE, 'feeds.json'), 'utf8'));
const items = (await fetchAll(feeds)).flatMap(r => r.items);
console.log(`\nread ${items.length} items from ${feeds.length} feeds`);
if (!said) { console.log('nothing to look for: the post’s words are not known'); process.exit(0); }
const want = keyWords(said.replace(/https?:\/\/\S+/g, ' ').replace(/[#@]/g, ' '));
console.log(`looking for: ${[...want].slice(0, 30).join(' ')}`);
const clusters = rankEligible(items, { now: Date.now(), maxAgeHours: HOURS, minSources: 1 });
const hits = [];
for (const c of clusters) {
  let best = 0, shared = [];
  for (const it of c.items || [c.lead]) {
    const got = [...keyWords(it.title)].filter(w => want.has(w));
    if (got.length > best) { best = got.length; shared = got; }
  }
  if (best >= 2) hits.push({ best, shared, c });
}
hits.sort((a, b) => b.best - a.best || (b.c.sources || 0) - (a.c.sources || 0));
console.log(`\n${hits.length} stor${hits.length === 1 ? 'y' : 'ies'} in the feeds share two or more of its words (of ${clusters.length} read):`);
for (const { best, shared, c } of hits.slice(0, 25)) {
  console.log(`\n· [${best}: ${shared.join(' ')}] ${c.sources || 1} newsroom(s) — ${flat(c.lead.title)}`);
  for (const it of (c.items || [c.lead]).slice(0, 6)) console.log(`      ${flat(it.source)} — ${flat(it.title).slice(0, 150)} (${String(it.published || it.date || '').slice(0, 16)})`);
}
