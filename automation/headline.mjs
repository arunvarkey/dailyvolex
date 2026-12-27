#!/usr/bin/env node
/* Our own headline on a story's cards, its caption and its Reel.
 *
 *   node automation/headline.mjs --edition <id> --post india-3 --say "Fog pile-up in Greater Noida leaves several injured"
 *   node automation/headline.mjs --edition <id> --post india-3 --clear      the newsroom's again
 *   node automation/headline.mjs --edition <id> --post india-3 --leave "words of a line;;…"   that line is left off the cards (with --say or without)
 *   … --with "The UN says at least eight civilians were killed." --from "https://…,https://…"   a fact looked up, on the cards: two newsrooms, as told.mjs --fact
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
import { whyNotHeadline, whyNotLooked } from './lib/ours.mjs';
import { detailLinesOf } from './lib/compose.mjs';
import { readJson } from './lib/store.mjs';
import { reelOut } from './lib/better.mjs';
import { toldAlready } from './lib/select.mjs';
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
  const all = story.details || [], lead = all.find(l => detailLinesOf({ ...story, details: [l], summary: l }).length);
  if (!lead) return all.length ? null : [];
  /* Only the first has to stand by itself. "Infosys went from 8,886 names to 759." and "It came after America put a fee on…" cannot open a
     card, and each was asked to: two of the three lines looked up for the visa post were gone, and nothing said so (2026-12-27). */
  return [lead, ...all.filter(l => l !== lead && detailLinesOf({ ...story, details: [lead, l], summary: lead }).includes(l))];
}

/* A line that is wrong, or one side's, is left off the cards ("at least 19 people", which was Pakistan's count of
   militants given as the dead, 2026-12-23). Named by some of its own words. Pure but for the story. */
export function leaveOff(story, parts) {
  // The later cards too: a chief minister's three lines stood on the third card and could not be taken off (2026-12-24).
  const said = l => String(l).toLowerCase(), later = (story.more || []).flat(), all = [...new Set([...(story.details || []), ...later])];
  for (const p of parts) if (p.length < 8 || all.filter(l => said(l).includes(said(p))).length !== 1) throw new Error(`“${p}” is not in one line of the cards, and only one`);
  const stays = l => !parts.some(p => said(l).includes(said(p))), first = (story.details || []).filter(stays);
  if (!first.length) throw new Error('that would leave no line on the cards: withdraw it instead');
  const kept = all.filter(stays);
  story.details = first; story.summary = first[0];
  if (story.more) { story.more = story.more.map(c => c.filter(stays)).filter(c => c.length); if (!story.more.length) delete story.more; }
  return all.length - kept.length;
}

async function main() {
  const id = arg('edition'), postId = arg('post'), say = arg('say'), clear = process.argv.includes('--clear'), leave = arg('leave'), put = arg('with'), from = String(arg('from') || '').split(',').map(x => x.trim()).filter(Boolean);
  if (!id || !postId || (!say && !clear && !leave && !put)) throw new Error('usage: headline.mjs --edition <id> --post <id> (--say "…" | --clear | --leave "words of a line" | --with "a fact" --from "url,url")');
  const edition = await load(ROOT, id);
  const held = (await readJson(join(ROOT, 'data/held.json'), { held: [] })).held || [];
  const posted = (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];
  const no = whyNot(edition, postId, { held, posted });
  if (no) throw new Error(no);
  const { section, post, story, n } = find(edition, postId);
  if (put) {
    const why = whyNotLooked(put, from);
    if (why.length) throw new Error(`not put on ${postId}: ${why.join('; ')}`);
    story.looked = [...(story.looked || []).filter(l => l.say !== put.trim()), { say: put.trim(), from }];
    story.details = [...(story.details || []).filter(l => l !== put.trim()), put.trim()];
  }
  if (leave) leaveOff(story, leave.split(';;').map(x => x.trim()).filter(Boolean));
  const line = clear ? null : (say || story.display || story.headline).replace(/\s+/g, ' ').replace(/(\w)'(?=\w)/g, '$1’').trim();
  if (line && say) {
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
  const now0 = story.display || story.headline, { was, now } = say || clear ? retitle(section, story, line) : { was: now0, now: now0 };
  const lines = linesUnder(story);
  if (!lines) throw new Error(`not set on ${postId}: every line of its second card says this headline again; say another part of the story`);
  for (const l of (story.details || []).filter(x => !lines.includes(x))) console.log(`🟠 ${postId}: left off, it says again what is said: “${l}”`);
  if (lines.length) { story.details = lines; story.summary = lines[0]; }
  stamp(edition, story);
  const { server, port } = await serve(ROOT);
  try { await drawPost(edition, section, story, n, { port, opts: renderOptions() }); } finally { server.close(); }
  await saveInPlace(ROOT, edition);
  execFileSync(process.execPath, [join(ROOT, 'automation/caption.mjs'), '--all', '--edition', id, '--in-place'], { stdio: 'ignore' });
  const wrong = validate(await load(ROOT, id));
  if (wrong.length) throw new Error(`the list is not fit to offer after the change: ${wrong.join('; ')}`);
  console.log(`${postId}: “${now}”\n   was “${was}”`);
  // Its new words may be those of a Reel already out: then no Reel is made of it, and nobody said so for fifty minutes (the mine, 2026-12-24).
  const before = reelOut(story, posted, toldAlready);
  if (before) console.log(`🔴 ${postId}: it now reads as “${before.title}”, a Reel that is out (${String(before.posted).slice(0, 16)}): no Reel is made of it. If this is new news, say in the headline what is new.`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(e => { console.error(`headline: ${e.message}`); process.exit(1); });
