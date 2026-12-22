#!/usr/bin/env node
/* Our own headline on a story's cards, its caption and its Reel.
 *
 *   node automation/headline.mjs --edition <id> --post india-3 --say "Fog pile-up in Greater Noida leaves several injured"
 *   node automation/headline.mjs --edition <id> --post india-3 --clear      the newsroom's again
 *
 * The owner, 2026-12-22: "yes switch to six posts a day and write our own
 * headlines". Written when the story is read, held to what the newsrooms
 * reported (lib/ours.mjs, whyNotHeadline), and drawn on the first card; the
 * newsroom's own is kept in the record (story.original), by which a repeat is
 * known. A post that has gone out, or is approved and lined up, is not
 * changed. The Moving Reels job makes a Reel again whose headline changed.
 * Whoever runs it commits and pushes.
 */
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { load, saveInPlace, validate } from './lib/edition.mjs';
import { find, whyNot, stamp } from './lib/revise.mjs';
import { whyNotHeadline } from './lib/ours.mjs';
import { detailLinesOf } from './lib/compose.mjs';
import { readJson } from './lib/store.mjs';
import { serve, drawPost, renderOptions } from './render.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = name => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : null; };

/* Give the story its headline. The posts of a story are known by it, so its
   cards and its Reels are given the same one. Pure but for its arguments. */
export function retitle(section, story, line) {
  const was = story.display || story.headline;
  if (line) {
    if (!story.ownHeadline) story.theirHeadline = was;
    story.display = line; story.ownHeadline = true; story.truncated = false;
  } else if (story.ownHeadline) {
    story.display = story.theirHeadline || story.headline;
    delete story.ownHeadline; delete story.theirHeadline;
  }
  const now = story.display || story.headline;
  for (const p of section.posts || []) if (p.story === was) p.story = now;
  return { was, now };
}

/* The second card's lines under the new headline: those that say it again go,
   and the first that does not leads. Left as they were, a first line that
   repeats the headline takes the whole second card with it, and those after
   it (2026-12-22: Aston Villa's five cards became two). Null when none is
   left: another headline is wanted. */
export function linesUnder(story) {
  const lines = (story.details || []).filter(l => detailLinesOf({ ...story, details: [l], summary: l }).length);
  return (story.details || []).length && !lines.length ? null : lines;
}

async function main() {
  const id = arg('edition'), postId = arg('post'), say = arg('say'), clear = process.argv.includes('--clear');
  if (!id || !postId || (!say && !clear)) throw new Error('usage: headline.mjs --edition <id> --post <id> (--say "…" | --clear)');
  const edition = await load(ROOT, id);
  const held = (await readJson(join(ROOT, 'data/held.json'), { held: [] })).held || [];
  const posted = (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];
  const no = whyNot(edition, postId, { held, posted });
  if (no) throw new Error(no);
  const { section, post, story, n } = find(edition, postId);
  const line = clear ? null : say.replace(/\s+/g, ' ').replace(/(\w)'(?=\w)/g, '$1’').trim();
  if (line) {
    const why = whyNotHeadline(line, story);
    if (why.length) throw new Error(`not set on ${postId}: ${why.join('; ')}`);
    if (edition.sections.some(s => (s.stories || []).some(x => x !== story && (x.display || x.headline) === line))) throw new Error('another story in this list has that headline');
  }
  // The picture is on the first card already: taken from it, not looked for again.
  const lead = join(ROOT, post.files?.[0] || '');
  if (story.photo && post.files?.[0] && existsSync(lead)) {
    const path = `work/photos/${section.id}/own-${id}-${postId}.jpg`;
    mkdirSync(join(ROOT, 'work/photos', section.id), { recursive: true });
    execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', lead, '-vf', 'crop=1080:756:0:0', '-q:v', '2', join(ROOT, path)]);
    story.photo = { ...story.photo, path };
  }
  const { was, now } = retitle(section, story, line);
  const lines = linesUnder(story);
  if (!lines) throw new Error(`not set on ${postId}: every line of its second card says this headline again; say another part of the story`);
  if (lines.length) { story.details = lines; story.summary = lines[0]; }
  stamp(edition, story);
  const { server, port } = await serve(ROOT);
  try { await drawPost(edition, section, story, n, { port, opts: renderOptions() }); } finally { server.close(); }
  await saveInPlace(ROOT, edition);
  execFileSync(process.execPath, [join(ROOT, 'automation/caption.mjs'), '--all', '--edition', id, '--in-place'], { stdio: 'ignore' });
  const wrong = validate(await load(ROOT, id));
  if (wrong.length) throw new Error(`the list is not fit to offer after the change: ${wrong.join('; ')}`);
  console.log(`${postId}: “${now}”\n   was “${was}”`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(e => { console.error(`headline: ${e.message}`); process.exit(1); });
