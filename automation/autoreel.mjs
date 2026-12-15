#!/usr/bin/env node
/* Reels made without being asked for, ready to watch and approve.
 *
 * The owner, 2026-12-14: "can you go to twitter and amke reels … after
 * getting the videso of trening news". After each build (daily.yml), the
 * stories on offer are looked at for a video to make a Reel of:
 *
 *   1. one a newsroom set into its report of the story (story.footage,
 *      lib/footage.mjs) — the newsroom has put it with the story; and,
 *   2. for a story India is talking about (story.trending) that has none,
 *      one found by searching X with the story's words (lib/xsearch.mjs) —
 *      only when the owner's X key is there, and once a story.
 *
 * Each is made exactly as the owner's own request makes one (clip.mjs,
 * makeClip): the full-screen look, the story's facts one at a time, our
 * signature. A wire's or a newsroom's own footage is refused there as
 * everywhere. Nothing is posted: the Reel is in the list, to be watched with
 * the sound on and approved by name. At most MOST_PER_RUN a run, so a build
 * is not held up; each story is tried once (story.autoReel says how it went).
 *
 *   node automation/autoreel.mjs [--edition <id>] [--clip-file <film>]
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';
import { load, saveInPlace } from './lib/edition.mjs';
import { whyNotThisClip } from './lib/clip.mjs';
import { searchVideos, aboutTheStory } from './lib/xsearch.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
export const MOST_PER_RUN = 2;
export const MOST_SEARCHES = 2;
const TIER = { lead: 0, significant: 1, notable: 2, minor: 3 };

const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
};
const readJson = async (p, fallback) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return fallback; } };

/* The posts a Reel could be made for, best first: trending stories, then by
   how much the story matters, then by how far its clip has gone. A post
   that has its Reel, or has been tried, or whose story was taken off, is
   not among them. Each says whether its clip is the story's own (`clip`)
   or is to be searched for (`search`). Pure. */
export function candidates(edition, { searching = false } = {}) {
  const out = [];
  for (const sec of edition?.sections || []) {
    for (const post of sec.posts || []) {
      if (post.kind !== 'carousel') continue;
      const story = (sec.stories || []).find(st => (st.display || st.headline) === post.story);
      if (!story || story.withdrawn || story.autoReel) continue;
      // A Reel of it already, of any clip: one made unasked is enough.
      if ((sec.posts || []).some(p => p.kind === 'video' && p.of === post.id)) continue;
      /* A clip set into a report is not always of the story: on 2026-12-14
         NPR's report of the G20 carried Zelenskyy's video of Russia's
         attacks, and a Reel went under the summit's headline. Made without
         being asked, a clip's own words must be about the story too
         (lib/xsearch.mjs, aboutTheStory) — measured on every usable clip of
         five days: four were, all of the story; three were not, none of it. */
      const headline = story.display || story.headline || '';
      const clip = (story.footage || []).find(f => !whyNotThisClip(f) && aboutTheStory(f.text, headline));
      const trending = !!story.trending?.length;
      if (clip) out.push({ section: sec.id, post: post.id, story, clip, trending });
      else if (searching && trending) out.push({ section: sec.id, post: post.id, story, search: true, trending });
    }
  }
  return out.sort((a, b) => (b.trending - a.trending)
    || ((TIER[a.story.tier] ?? 4) - (TIER[b.story.tier] ?? 4))
    || ((b.clip?.likes || 0) - (a.clip?.likes || 0)));
}

export async function main() {
  const { makeClip } = await import('./clip.mjs');
  const edition = await load(ROOT, arg('edition'));
  if (edition.kind === 'roundup' || edition.kind === 'correction') { console.log('nothing to do: not an edition of stories'); return; }
  const held = (await readJson(join(ROOT, 'data/held.json'), { held: [] })).held || [];
  const posted = (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];
  const token = process.env.X_BEARER_TOKEN || '';
  const clipFile = arg('clip-file');
  const list = candidates(edition, { searching: !!token });
  console.log(`${list.length} post(s) could have a Reel made${token ? '' : ' (X is not searched: no key)'}`);

  let made = 0, searched = 0;
  const now = () => new Date().toISOString();
  for (const c of list) {
    if (made >= MOST_PER_RUN) break;
    const story = c.story;
    let tries = c.clip ? [c.clip] : [];
    if (c.search) {
      if (searched >= MOST_SEARCHES) continue;
      searched++;
      const got = await searchVideos(story.display || story.headline, { token });
      console.log(`  searched X for ${c.post}: ${got.why || `${got.videos.length} video(s) of ${got.read} post(s)`} — “${got.query || ''}”`);
      tries = got.videos.slice(0, 3);
      if (!tries.length) { story.autoReel = { at: now(), why: got.why || 'no video on X was about it' }; continue; }
    }
    let done = null;
    for (const clip of tries) {
      done = await makeClip(ROOT, edition, { what: 'clip', post: c.post, clip, mark: true }, { held, posted, clipFile });
      if (done.changed) break;
      console.log(`  ${c.post}: ${done.said}`);
    }
    story.autoReel = done?.changed ? { at: now(), made: done.clip, ...(c.search ? { found: 'search' } : {}) }
                                   : { at: now(), why: done?.said || 'no clip could be made' };
    if (done?.changed) { made++; console.log(`  ${c.post}: ${done.said}`); }
  }
  await saveInPlace(ROOT, edition);
  console.log(`${made} Reel(s) made`);
  if (made) console.log(`::notice::${made} Reel(s) made of the videos going round, ready to watch and approve`);
}

if (process.argv[1] && basename(process.argv[1]) === 'autoreel.mjs')
  main().catch(err => { console.error('autoreel failed:', err.message); process.exit(1); });
