#!/usr/bin/env node
/* Are the clips that are going round in the articles this channel reads?
 *
 * lib/footage.mjs says they should be: a newsroom sets the post into its
 * report. Whether they are — how many of today's stories have one, on
 * which newsrooms' pages, and whether the post holds a video — is only
 * known on the day, from a machine that can ask.
 *
 * This asks. It reads the feeds as a build does, takes the stories two
 * newsrooms or more are carrying, opens their articles, and lists the posts
 * set into each. For a post on X it asks X's own embed — what a newsroom's
 * page asks when it shows the tweet — whether there is a video in it, how
 * long, and how large. It takes no video: it asks whether one is there.
 *
 * It writes nothing and offers nothing. Touch .github/probe-footage-now
 * and push.
 *
 *   node automation/probe-footage.mjs [--most 40] [--hours 12]
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { fetchAll } from './lib/rss.mjs';
import { rankEligible } from './lib/select.mjs';
import { makeHeadline } from './lib/headline.mjs';
import { whoToRead } from './lib/secondcard.mjs';
import { fetchPage, isRoundabout } from './lib/pages.mjs';
import { clipsIn, saysFootage, embedToken, whoseIs } from './lib/footage.mjs';
import { aboutTheStory } from './lib/xsearch.mjs';
import { CLIP_MIN, CLIP_MAX } from './lib/clip.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const MOST = Math.max(1, parseInt(arg('most', '40'), 10) || 40);
const HOURS = Math.max(1, parseFloat(arg('hours', '12')) || 12);
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return '?'; } };

async function reaches(url) {
  try {
    const res = await fetch(url, { headers: { range: 'bytes=0-1023', 'user-agent': 'Mozilla/5.0 (compatible; newsreader)' } });
    await res.arrayBuffer();
    return `${res.status} ${res.headers.get('content-type') || '?'} ${res.headers.get('content-range') || ''}`.trim();
  } catch (e) { return `not reached: ${String(e.message || e).slice(0, 60)}`; }
}

/* What X's embed says of one post: is there a video in it? */
async function asked(id) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${embedToken(id)}&lang=en`,
      { signal: ctrl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; newsreader)', accept: 'application/json' } });
    if (!res.ok) return { answered: false, why: `status ${res.status}` };
    const j = await res.json();
    const media = j.mediaDetails || [];
    const video = media.find(m => m.type === 'video' || m.type === 'animated_gif');
    const files = (video?.video_info?.variants || []).filter(v => v.content_type === 'video/mp4');
    const best = files.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
    return {
      answered: true, by: j.user?.screen_name || '', verified: !!(j.user?.is_blue_verified || j.user?.verified),
      text: String(j.text || '').replace(/\s+/g, ' ').slice(0, 140), at: j.created_at || '',
      likes: j.favorite_count ?? null, photos: media.filter(m => m.type === 'photo').length,
      video: !!video, seconds: video?.video_info?.duration_millis ? Math.round(video.video_info.duration_millis / 1000) : null,
      size: best ? (/\/(\d+x\d+)\//.exec(best.url)?.[1] || '?') : null, fileHost: best ? hostOf(best.url) : null,
      // Whether the film itself can be reached from here — its first
      // thousand bytes are asked for and thrown away; it is not taken.
      reach: best ? await reaches(best.url) : null,
    };
  } catch (e) {
    return { answered: false, why: e.name === 'AbortError' ? 'timed out' : String(e.message || e).slice(0, 80) };
  } finally { clearTimeout(timer); }
}

const { feeds } = JSON.parse(await readFile(join(HERE, 'feeds.json'), 'utf8'));
const items = (await fetchAll(feeds)).flatMap(r => r.items);
console.log(`read ${items.length} items from ${feeds.length} feeds`);

const clusters = rankEligible(items, { now: Date.now(), maxAgeHours: HOURS })
  .filter(c => (c.sources || 0) >= 2 && c.lead?.title).slice(0, MOST);
console.log(`${clusters.length} stories carried by two newsrooms or more in the last ${HOURS} hours\n`);

let withClip = 0, withVideo = 0, said = 0, saidAndFound = 0, pagesRead = 0, pagesTried = 0;
/* 2026-12-14: a build reads one newsroom's report of a story — the first
   that opens — and takes the videos set into it. Would reading every
   newsroom's report find more a Reel could be made of? Counted both ways:
   ready from the first report alone, and from any of them. "Ready" is what
   a Reel made without being asked needs (autoreel.mjs): a video on X, not a
   wire's or a newsroom's own, of a Reel's length, its own words about the
   story. */
let readyFirst = 0, readyAny = 0;
const readyList = [];
const byPlace = {}, byHost = {}, embedAnswers = { yes: 0, no: 0 };
const refused = {};

for (const [n, c] of clusters.entries()) {
  const headline = makeHeadline(c.lead.title).display;
  const tries = whoToRead(c).filter(t => !isRoundabout(t.link)).slice(0, 3);
  const found = [];
  let opened = 0;
  for (const t of tries) {
    pagesTried++;
    const page = await fetchPage(t.link);
    if (!page.ok) { refused[`${hostOf(t.link)} — ${page.error}`] = (refused[`${hostOf(t.link)} — ${page.error}`] || 0) + 1; continue; }
    pagesRead++;
    opened++;
    for (const clip of clipsIn(page.html)) {
      if (found.some(f => f.url === clip.url)) continue;
      // Which report it was in: the first that opened, or another.
      found.push({ ...clip, page: hostOf(page.url || t.link), first: opened === 1 });
    }
  }
  const footage = saysFootage(c.lead.title) || (c.items || []).some(i => saysFootage(i.title));
  if (footage) said++;
  console.log(`${String(n + 1).padStart(2)}. ${headline}`);
  console.log(`    ${c.sources} newsrooms · pages opened: ${tries.map(t => hostOf(t.link)).join(', ') || 'none (aggregator links only)'}${footage ? ' · a headline says there is something to watch' : ''}`);
  if (!found.length) { console.log('    no post set into them\n'); continue; }
  withClip++;
  if (footage) saidAndFound++;
  let any = false, rFirst = false, rAny = false;
  for (const clip of found.slice(0, 8)) {
    byPlace[clip.on] = (byPlace[clip.on] || 0) + 1;
    byHost[clip.page] = (byHost[clip.page] || 0) + 1;
    let more = '';
    if (clip.on === 'x') {
      const a = await asked(clip.id);
      if (a.answered) {
        embedAnswers.yes++;
        more = a.video ? ` · VIDEO ${a.seconds ?? '?'}s ${a.size} (${a.fileHost}; the file: ${a.reach})` : (a.photos ? ` · ${a.photos} photo(s)` : ' · words only');
        more += ` · @${a.by}${a.verified ? ' ✓' : ''} · ${a.likes ?? '?'} likes · ${a.at.slice(0, 16)}\n         “${a.text}”`;
        if (a.video) any = true;
        const ready = a.video && whoseIs(a.by) === 'other' && Number.isFinite(a.seconds)
          && a.seconds >= CLIP_MIN && a.seconds <= CLIP_MAX && aboutTheStory(a.text, headline);
        if (ready) {
          more += '  ← a Reel could be made of it';
          rAny = true; if (clip.first) rFirst = true;
          readyList.push(`${headline.slice(0, 70)} — @${a.by}, ${a.seconds}s, in ${clip.page}${clip.first ? '' : ' (not the first report)'}`);
        }
      } else { embedAnswers.no++; more = ` · the embed did not answer (${a.why})`; }
    }
    console.log(`    ${clip.on.padEnd(9)} ${clip.url}  [in ${clip.page}]${more}`);
  }
  if (found.length > 8) console.log(`    … and ${found.length - 8} more`);
  if (any) withVideo++;
  if (rFirst) readyFirst++;
  if (rAny) readyAny++;
  console.log('');
}

console.log('── a Reel could be made of ──');
for (const l of readyList) console.log(`  ${l}`);
console.log(`stories with a video ready for a Reel: ${readyFirst} from the first report read, ${readyAny} from any of up to three newsrooms' reports`);
console.log('');
console.log('── totals ──');
console.log(`stories: ${clusters.length} · with a post set into an article: ${withClip} · with a video on X among them: ${withVideo}`);
console.log(`headlines that say there is something to watch: ${said} · of those, a post found: ${saidAndFound}`);
console.log(`pages: ${pagesRead} read of ${pagesTried} tried`);
console.log(`posts by place: ${JSON.stringify(byPlace)}`);
console.log(`posts by newsroom page: ${JSON.stringify(byHost)}`);
console.log(`X's embed answered ${embedAnswers.yes} times, did not ${embedAnswers.no}`);
if (Object.keys(refused).length) console.log(`not read: ${JSON.stringify(refused)}`);
