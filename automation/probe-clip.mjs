#!/usr/bin/env node
/* A Reel from a real clip, as a trial: made, kept where it can be watched,
 * and neither offered nor postable.
 *
 * automation/test-clip.mjs makes a Reel from a film made on the spot. What
 * it cannot show is the real thing: a clip that is going round, fetched
 * from X, in the frame. The owner asked to see one, and on the day the
 * Reel was built no story on offer had a clip that could be used — the
 * only films in the newsrooms' reports were a wire's.
 *
 * So this looks wider than a build does — every story two newsrooms carry,
 * a day back — for a post on X with a video in it that is not a wire's and
 * not a newsroom's own, takes the most liked, and makes the Reel with that
 * story's headline (automation/clip.mjs, the same making as the real one).
 * It is written to trial/ — the film, its still, and a note of what it is.
 *
 * NOT ON OFFER. No edition is touched and no post is made: there is nothing
 * for an approval to name. It is a film in a folder.
 *
 * The last line of .github/probe-clip-now may name the post instead:
 *   "… post: https://x.com/someone/status/123 | headline: The words to set under it"
 *
 *   node automation/probe-clip.mjs [--most 100] [--hours 24] [--post <url>] [--headline "<words>"]
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { fetchAll } from './lib/rss.mjs';
import { rankEligible } from './lib/select.mjs';
import { makeHeadline } from './lib/headline.mjs';
import { whoToRead } from './lib/secondcard.mjs';
import { fetchPage, isRoundabout } from './lib/pages.mjs';
import { deskOfCluster, sectionLabel } from './lib/sections.mjs';
import { clipsIn, whoseIs } from './lib/footage.mjs';
import { askX } from './lib/embed.mjs';
import { postNumber, whyNotThisClip, CLIP_MIN, CLIP_MAX } from './lib/clip.mjs';
import { buildReel } from './clip.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const MOST = Math.max(1, parseInt(arg('most', '100'), 10) || 100);
const HOURS = Math.max(1, parseFloat(arg('hours', '24')) || 24);
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return '?'; } };
const OUT = 'trial/reel.mp4', COVER = 'trial/reel-cover.jpg', NOTE = 'trial/README.txt';

async function note(lines) {
  await mkdir(join(ROOT, 'trial'), { recursive: true });
  await writeFile(join(ROOT, NOTE), lines.join('\n') + '\n', 'utf8');
}

let chosen = null;      // { url, by, seconds, likes, headline, kicker, page }
const named = arg('post', '');
if (named) {
  chosen = { url: named, by: '', headline: arg('headline', 'A trial of the Reel'), kicker: 'TRIAL', page: 'named by hand' };
} else {
  const { feeds } = JSON.parse(await readFile(join(HERE, 'feeds.json'), 'utf8'));
  const items = (await fetchAll(feeds)).flatMap(r => r.items);
  const clusters = rankEligible(items, { now: Date.now(), maxAgeHours: HOURS })
    .filter(c => (c.sources || 0) >= 2 && c.lead?.title).slice(0, MOST);
  console.log(`${items.length} items · ${clusters.length} stories carried by two newsrooms or more in the last ${HOURS} hours`);

  const until = Date.now() + 5.5 * 60000;
  const found = [];
  let pages = 0, posts = 0, asked = 0;
  // Several stories at a time: the pages are on different sites.
  const queue = [...clusters];
  const worker = async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      if (Date.now() > until) return;
      const tries = whoToRead(c).filter(t => !isRoundabout(t.link)).slice(0, 2);
      const seen = new Set();
      for (const t of tries) {
        const page = await fetchPage(t.link);
        if (!page.ok) continue;
        pages++;
        for (const clip of clipsIn(page.html)) {
          if (clip.on !== 'x' || seen.has(clip.id) || whoseIs(clip.by) !== 'other') continue;
          seen.add(clip.id); posts++;
          if (seen.size > 4) break;
          asked++;
          const a = await askX(clip.id, { timeoutMs: 6000 });
          if (!a.answered || !a.video) continue;
          const by = a.by || clip.by;
          const why = whyNotThisClip({ on: 'x', by, whose: whoseIs(by), video: true, seconds: a.seconds });
          console.log(`  ${why ? '✗' : '✓'} ${clip.url} · ${a.seconds ?? '?'}s · @${by} · ${a.likes ?? '?'} likes · in ${hostOf(page.url || t.link)}`
            + `\n      under: ${makeHeadline(c.lead.title).display}${why ? `\n      not usable: ${why}` : ''}`);
          if (why) continue;
          found.push({ url: clip.url, by, seconds: a.seconds, likes: a.likes || 0, page: hostOf(page.url || t.link),
            headline: makeHeadline(c.lead.title).display, kicker: sectionLabel(deskOfCluster(c)), text: a.text });
        }
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  console.log(`\n${pages} pages opened · ${posts} posts on X that are not a wire's or a newsroom's · ${asked} asked about · ${found.length} with a film that could be a Reel`);
  chosen = found.sort((a, b) => b.likes - a.likes)[0] || null;
}

if (!chosen) {
  await note(['A trial of the Reel was asked for, and no clip was found to make it from.',
    `Looked at: every story two newsrooms carried in the last ${HOURS} hours (${new Date().toISOString()}).`,
    'What was wanted: a post on X with a video in it, set into a newsroom\'s report, that is not a wire\'s and not a newsroom\'s own.',
    'Nothing was made. Nothing is on offer.']);
  console.log('\nno clip that could be a Reel was found — nothing was made');
  console.log('::notice::Trial Reel: no usable clip found in today\'s stories');
  process.exit(0);
}

console.log(`\nthe clip: ${chosen.url}\n  under: ${chosen.headline}`);
const built = await buildReel(ROOT, {
  number: postNumber(chosen.url), by: chosen.by, name: 'trial', headline: chosen.headline, kicker: chosen.kicker, out: OUT, cover: COVER,
  check: ({ by, video, seconds }) => (video === false ? 'that post has no video in it'
    : seconds > CLIP_MAX ? `it runs ${seconds} seconds` : seconds < CLIP_MIN ? `it runs ${seconds} seconds` : null),
});
if (built.why) {
  await note(['A trial of the Reel was asked for, and it could not be made.', `The clip: ${chosen.url}`, `Why: ${built.why}`, 'Nothing is on offer.']);
  console.log(`not made: ${built.why}`);
  console.log(`::notice::Trial Reel: not made — ${built.why}`);
  process.exit(0);
}
await note([
  'A TRIAL of a Reel made from a clip that is going round. It is not on offer and cannot be posted:',
  'no edition has it, and there is nothing for an approval to name.',
  '',
  `Made: ${new Date().toISOString()}`,
  `The clip: ${chosen.url}`,
  `Whose: @${built.by}${chosen.likes ? ` · ${chosen.likes} likes` : ''}`,
  `Found in: ${chosen.page}`,
  `Under the headline: ${chosen.headline}`,
  `The film: ${OUT} — ${Math.round(built.seconds)} seconds, ${(built.bytes / 1048576).toFixed(1)} MB, from a clip ${built.clip.w}×${built.clip.h}${built.clip.sound ? ' with sound' : ', silent'}`,
  `Its still: ${COVER}`,
]);
console.log(`made: ${OUT} — ${Math.round(built.seconds)}s, ${(built.bytes / 1048576).toFixed(1)} MB, by @${built.by}`);
console.log(`::notice::Trial Reel made from ${chosen.url} — ${Math.round(built.seconds)}s`);
