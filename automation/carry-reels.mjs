#!/usr/bin/env node
/* This morning's moving Reels, carried into the list the app shows.
 *
 * When the next list of the day is built, the offer of the one before is
 * closed, and the moving Reels in it with it (lib/motion.mjs, reelsToCarry,
 * says why). Each one still to offer is carried here: its story into the
 * new list (lib/edition.mjs, carryInto — withdrawn from the old, saying
 * where it went, so never offered twice), its cards drawn again from its
 * own first card, and its film moved with what it was made from, so the
 * Moving Reels job sees it made and does not make it again.
 *
 *   node automation/carry-reels.mjs            into data/latest.json's list
 *   node automation/carry-reels.mjs --to <id>
 *   node automation/carry-reels.mjs --from <id> --post <id>   one story, by hand, with or without a Reel: a good one of the
 *                                                              morning's not read until the next list was up (2026-12-23)
 *
 * Never fails a build: a Reel that cannot be carried is said and left.
 */

import { existsSync, readdirSync } from 'node:fs';
import { mkdir, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, saveInPlace, validate, carryInto } from './lib/edition.mjs';
import { find, stamp, whyNot } from './lib/revise.mjs';
import { reelsToCarry, movingIdOf } from './lib/motion.mjs';
import { fiveIdOf } from './lib/explain.mjs';
import { readJson } from './lib/store.mjs';
import { reelOut } from './lib/better.mjs';
import { toldAlready } from './lib/select.mjs';
import { serve, drawPost, renderOptions } from './render.mjs';
import { smallCover } from './lib/small.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = name => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? null : process.argv[i + 1]; };

async function carry(fromId, postId, toId, port) {
  const from = await load(ROOT, fromId), to = await load(ROOT, toId);
  const was = find(from, postId);
  const film = was.section.posts.find(p => p.kind === 'video' && p.of === postId && p.motion);
  // …and its 5 Ws, carried the same way (2026-12-22: the Chinakuri families' was left behind and made again).
  const five = was.section.posts.find(p => p.kind === 'video' && p.of === postId && p.explain);
  const c = carryInto(to, from, postId);
  const section = c.edition.sections.find(s => s.id === c.section);
  const story = c.story;
  const lead = was.post.files?.[0] ? join(ROOT, was.post.files[0]) : null;
  if (story.photo && lead && existsSync(lead)) {
    const path = `work/photos/${c.section}/carried-${fromId}-${postId}.jpg`;
    await mkdir(join(ROOT, 'work/photos', c.section), { recursive: true });
    // ffmpeg, not ImageMagick: the builder has no "convert" (2026-12-20, the evening list's carry failed on it).
    execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', lead, '-vf', 'crop=1080:756:0:0', '-q:v', '2', join(ROOT, path)]);
    story.photo = { ...story.photo, path };
  } else delete story.photo;
  stamp(c.edition, story);
  await drawPost(c.edition, section, story, c.n, { port, opts: renderOptions() });
  const carousel = section.posts.find(p => p.id === c.post && p.kind === 'carousel');
  if (!carousel) throw new Error('its cards were not drawn');
  const id = movingIdOf(c.post), dir = `data/editions/${toId}/${c.section}/${c.n}`;
  await mkdir(join(ROOT, dir), { recursive: true });
  let at = section.posts.indexOf(carousel) + 1;
  if (film) {
    await copyFile(join(ROOT, film.files[0]), join(ROOT, dir, 'moving.mp4'));
    await copyFile(join(ROOT, film.cover), join(ROOT, dir, 'moving-cover.jpg'));
    // Its voice too: without it a carried Reel with one picture to change was said again from the start, twenty minutes for five.
    const voice = join(ROOT, dirname(film.files[0]), 'moving-voice.json');
    if (existsSync(voice)) await copyFile(voice, join(ROOT, dir, 'moving-voice.json'));
    section.posts.splice(at++, 0, {
      ...film, id, of: c.post, story: carousel.story,
      files: [`${dir}/moving.mp4`], cover: `${dir}/moving-cover.jpg`, poster: `${dir}/moving-cover.jpg`,
      small: smallCover(ROOT, `${dir}/moving-cover.jpg`),
      caption: `data/editions/${toId}/caption-${id}.txt`,
    });
    story.moving = { ...(story.moving || {}), made: id };
  }
  if (five) {
    const id5 = fiveIdOf(c.post);
    await copyFile(join(ROOT, five.files[0]), join(ROOT, dir, 'moving-5w.mp4'));
    await copyFile(join(ROOT, five.cover), join(ROOT, dir, 'moving-5w-cover.jpg'));
    section.posts.splice(at, 0, {
      ...five, id: id5, of: c.post, story: carousel.story,
      files: [`${dir}/moving-5w.mp4`], cover: `${dir}/moving-5w-cover.jpg`, poster: `${dir}/moving-5w-cover.jpg`,
      small: smallCover(ROOT, `${dir}/moving-5w-cover.jpg`),
      caption: `data/editions/${toId}/caption-${id5}.txt`,
    });
    story.explained = { ...(story.explained || {}), made: id5 };
  }
  // The old list loses the films with their story: nothing of it is offered there.
  const gone = new Set([film?.id, five?.id].filter(Boolean));
  for (const s of c.from.sections) s.posts = (s.posts || []).filter(p => !gone.has(p.id));
  await saveInPlace(ROOT, c.edition);
  await saveInPlace(ROOT, c.from);
  return c.post;
}

async function main() {
  const latest = await readJson(join(ROOT, 'data/latest.json'), null);
  const toId = arg('to') || latest?.id;
  if (!toId) { console.log('carry-reels: no list to carry into'); return; }
  const to = await load(ROOT, toId);
  if (to.kind !== 'daily') { console.log(`carry-reels: ${toId} is not a day's list`); return; }
  const day = toId.slice(0, 10);
  /* What is approved and out as it stands on main this minute, not as it was when this build began:
     a build takes minutes, and an approval given in them was carried off with its story (2026-12-22). */
  const now = async (file, empty) => {
    try {
      execFileSync('git', ['fetch', '-q', 'origin', 'main'], { cwd: ROOT, stdio: 'ignore', timeout: 30000 });
      return JSON.parse(execFileSync('git', ['show', `origin/main:${file}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }));
    } catch { return readJson(join(ROOT, file), empty); }
  };
  if (arg('from') && arg('post')) {
    const { server, port } = await serve(ROOT);
    let put; try { put = await carry(arg('from'), arg('post'), toId, port); } finally { server.close(); }
    for (const e of [toId, arg('from')]) execFileSync(process.execPath, [join(ROOT, 'automation/caption.mjs'), '--all', '--edition', e, '--in-place'], { stdio: 'ignore', cwd: ROOT });
    const wrong = [...validate(await load(ROOT, toId)), ...validate(await load(ROOT, arg('from')))];
    if (wrong.length) throw new Error(`not fit to offer after the carry: ${wrong.join('; ')}`);
    console.log(`${arg('from')} ${arg('post')} is ${toId} ${put} now`);
    return;
  }
  const held = (await now('data/held.json', { held: [] }))?.held || [];
  const posted = (await now('data/ledger.json', { posted: [] }))?.posted || [];
  // Today's earlier lists of the day, oldest first.
  const earlier = readdirSync(join(ROOT, 'data/editions')).filter(d => d.startsWith(day) && d !== toId).sort();
  const done = new Set();
  const { server, port } = await serve(ROOT);
  try {
    for (const fromId of earlier) {
      let from;
      try { from = await load(ROOT, fromId); } catch { continue; }
      if (from.kind !== 'daily' || !(Date.parse(from.builtAt) < Date.parse(to.builtAt))) continue;
      const filmOut = id => posted.some(r => r.edition === fromId && r.post === id)
        || held.some(e => e?.edition === fromId && (e.posts || []).some(p => p.id === id));
      const notOut = id => /-(?:moving|5w)$/.test(id) ? !filmOut(id) : !whyNot(from, id, { held, posted });
      for (const r of reelsToCarry(from, { notOut })) {
        // A story whose Reel has gone out has had its turn (the owner, 2026-12-22: "dont remake old posted reels").
        if (reelOut(find(from, r.post)?.story, posted, toldAlready)) continue;
        try {
          const now = await carry(fromId, r.post, toId, port);
          console.log(`carry-reels: ${fromId} ${r.post} and its Reel → ${toId} ${now}`);
          done.add(fromId);
        } catch (err) { console.log(`carry-reels: ${fromId} ${r.post} not carried — ${err.message}`); }
      }
    }
  } finally { server.close(); }
  if (!done.size) { console.log('carry-reels: no Reel waiting in an earlier list of today'); return; }
  for (const e of [toId, ...done]) {
    execFileSync(process.execPath, [join(ROOT, 'automation/caption.mjs'), '--all', '--edition', e, '--in-place'], { stdio: 'ignore', cwd: ROOT });
    const wrong = validate(await load(ROOT, e));
    if (wrong.length) throw new Error(`${e} is not fit to offer after the carry:\n  ${wrong.join('\n  ')}`);
  }
}

main().catch(err => { console.error('carry-reels:', err.message); process.exit(0); });
