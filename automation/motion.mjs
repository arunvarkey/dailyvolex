#!/usr/bin/env node
/* Moving news Reels for the big stories: music and captions, no voice.
 *
 * lib/motion.mjs says what goes on the screen and when, lib/score.mjs makes
 * the music, automation/motion-frame.html draws each frame in the same
 * headless Chrome the cards are drawn in. The Reel is put beside the story's
 * cards as a video post of its own (`india-3-moving`), to be watched with
 * the sound on and approved by name. NOTHING IS POSTED.
 *
 *   node automation/motion.mjs [--edition <id>]          the biggest stories, two at most
 *   node automation/motion.mjs --edition <id> --post india-3   that post's, made (again)
 *   node automation/motion.mjs --edition <id> --again    put right what has changed:
 *        a story taken off, or that lost its picture, loses its Reel; one
 *        whose headline or line has changed since (our own line, written
 *        after the build) is made again.
 *
 * Never required: a build with no moving Reel is a build (daily.yml runs it
 * with continue-on-error).
 */

import { spawn, spawnSync } from 'node:child_process';
import { readFile, writeFile, readdir, rm, stat, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { serve } from './render.mjs';
import { launchChrome, closeChrome, openPage } from './lib/cdp.mjs';
import { load, saveInPlace, attachPost, takeOffReel, validate } from './lib/edition.mjs';
import { candidates, stale, spec as specOf, movingIdOf, isMoving, scriptOf, MOST_PER_DAY } from './lib/motion.mjs';
import { score, wav } from './lib/score.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const FPS = 30;
const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
};
const flag = name => process.argv.includes(`--${name}`);
const readJson = async (p, fallback) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return fallback; } };
const ff = args => spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], { encoding: 'utf8' });

/* How many moving Reels today's lists have already. */
async function madeToday(day) {
  let n = 0, names = [];
  try { names = await readdir(join(ROOT, 'data/editions')); } catch { return 0; }
  for (const id of names.filter(x => x.startsWith(day))) {
    const e = await readJson(join(ROOT, 'data/editions', id, 'edition.json'), null);
    for (const s of e?.sections || []) n += (s.posts || []).filter(isMoving).length;
  }
  return n;
}

/* The picture to move: the story's own photograph as the build fetched it,
   or — made again later, when that is gone — the picture on its first card,
   below our handle. None, and there is no Reel: it is the picture's. */
export function pictureFor(story, post, into) {
  const src = story.photo?.path && existsSync(join(ROOT, story.photo.path)) ? join(ROOT, story.photo.path) : null;
  if (src) {
    /* A story carried from an earlier list, or given another newsroom's
       headline, has its picture cut again from its first card, 1080×756 —
       with our handle on it. Cut that strip off as from a card (2026-12-19:
       the carried Ecuador Reel showed @dailyvolex on the picture). */
    const p = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', src], { encoding: 'utf8' });
    const fromCard = String(p.stdout || '').trim() === '1080,756';
    const r = ff(['-i', src, '-vf', fromCard ? 'crop=1080:636:0:120' : "scale='min(1600,iw)':-2", '-q:v', '3', into]);
    if (r.status === 0) return into;
  }
  const lead = join(ROOT, post.files?.[0] || '');
  if (post.files?.[0] && existsSync(lead)) {
    const r = ff(['-i', lead, '-vf', 'crop=1080:636:0:120', '-q:v', '2', into]);
    if (r.status === 0) return into;
  }
  return null;
}

/* Draw a Reel: its frames, and under them the music made here — or a
   soundtrack handed over (`audio`: the voice with its music under it). */
export async function draw(chrome, port, s, outFile, coverFile, { audio = null } = {}) {
  const tl = s.timeline, frames = Math.round(tl.total * FPS);
  const music = audio || join(tmpdir(), `moving-${process.pid}-${Date.now()}.wav`);
  if (!audio) await writeFile(music, wav(score(tl)));
  const proc = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', 'pipe:0', '-i', music,
    '-map', '0:v', '-map', '1:a',
    // As the round-up: JPEG's full range turned into video's, and said.
    '-vf', 'scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=pc:out_range=tv,format=yuv420p',
    '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.1', '-preset', 'medium', '-crf', '22',
    '-pix_fmt', 'yuv420p', '-r', String(FPS), '-g', String(FPS * 2),
    // Instagram plays Reels at about -14 LUFS; so is this.
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=7', '-c:a', 'aac', '-b:a', '160k', '-ar', '44100',
    '-t', String(tl.total), '-movflags', '+faststart', outFile], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  proc.stderr.on('data', d => { err += d; });
  const done = new Promise((res, rej) => {
    proc.on('error', e => rej(new Error(`ffmpeg could not be started: ${e.message}`)));
    proc.on('close', c => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}: ${err.trim().split('\n').slice(-2).join(' | ')}`))));
  });
  proc.stdin.on('error', () => {});
  const page = await openPage(chrome.port, `http://127.0.0.1:${port}/automation/motion-frame.html`);
  try {
    let ready = false;
    for (let i = 0; i < 150 && !ready; i++) {
      try { ready = await page.evaluate("typeof window.dvLoad === 'function'"); } catch {}
      if (!ready) await new Promise(r => setTimeout(r, 200));
    }
    if (!ready) throw new Error('the page never became ready to draw');
    const info = await page.evaluate(`window.dvLoad(${JSON.stringify(s)})`, true);
    if (!info?.ok) console.log('  !! WEB FONTS DID NOT LOAD — the Reel is in a fallback face');
    const coverAt = Math.round((tl.numberAt != null ? 1.1 : 0.6) * FPS);
    for (let f = 0; f < frames; f++) {
      const url = await page.evaluate(`window.dvFrame(${(f / FPS).toFixed(4)}, 0.93)`);
      if (!url || !url.startsWith('data:image/jpeg')) throw new Error(`frame ${f} did not draw`);
      const bytes = Buffer.from(url.split(',')[1], 'base64');
      if (f === coverAt) await writeFile(coverFile, bytes);
      if (!proc.stdin.write(bytes)) await new Promise(r => proc.stdin.once('drain', r));
    }
    if (page.errors.length) console.log(`  page errors: ${page.errors.slice(0, 3).join(' | ')}`);
  } finally {
    page.close();
    proc.stdin.end();
  }
  await done;
  if (!audio) await rm(music, { force: true });
  // Read back: the shape Instagram takes.
  const p = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height', '-show_entries', 'format=duration', '-of', 'json', outFile], { encoding: 'utf8' });
  const j = JSON.parse(p.stdout || '{}');
  const v = (j.streams || []).find(x => x.codec_type === 'video'), a = (j.streams || []).find(x => x.codec_type === 'audio');
  const secs = Number(j.format?.duration || 0);
  if (!v || v.width !== 1080 || v.height !== 1920 || v.codec_name !== 'h264' || !a || Math.abs(secs - tl.total) > 0.3)
    throw new Error(`the Reel is not in a shape Instagram takes (${JSON.stringify({ v, a, secs })})`);
  return secs;
}

/* Make (or make again) the moving Reel of one post. */
async function make(chrome, port, edition, section, post, story, now) {
  const dir = dirname(post.files[0]);
  const id = movingIdOf(post.id);
  const out = `${dir}/moving.mp4`, cover = `${dir}/moving-cover.jpg`, photo = `${dir}/moving-photo.jpg`;
  const caption = `${dirname(post.caption)}/caption-${id}.txt`;
  const pic = pictureFor(story, post, join(ROOT, photo));
  if (!pic) return { why: 'it has no picture to move' };
  const s = specOf(story, { desk: story.category || section.label, photo: `/${photo}` });
  const seconds = await draw(chrome, port, s, join(ROOT, out), join(ROOT, cover));
  await rm(join(ROOT, photo), { force: true });     // drawn from; not kept
  let words = '';
  try { words = await readFile(join(ROOT, post.caption), 'utf8'); } catch {}
  await writeFile(join(ROOT, caption), words || `${story.display || story.headline}\n`, 'utf8');
  attachPost(edition, section.id, {
    kind: 'video', id, of: post.id, story: post.story, files: [out], cover, poster: cover, caption, alts: '',
    seconds: Math.round(seconds),
    // What it was made of, so a change to the story is seen (--again).
    motion: { made: new Date(now).toISOString(), script: scriptOf(story), headline: story.display || story.headline,
              figures: s.numbers.map(n => n.n) },
  });
  return { id, seconds };
}

export async function main() {
  const now = Date.now();
  const edition = await load(ROOT, arg('edition'));
  if (edition.kind === 'roundup' || edition.kind === 'correction') { console.log('nothing to do: not an edition of stories'); return; }
  const held = (await readJson(join(ROOT, 'data/held.json'), { held: [] })).held || [];
  const posted = (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];
  const find = postId => {
    for (const sec of edition.sections || []) {
      const post = (sec.posts || []).find(p => p.id === postId && p.kind === 'carousel');
      if (post) return { section: sec, post, story: (sec.stories || []).find(st => (st.display || st.headline) === post.story) };
    }
    return null;
  };

  let todo = [];
  let changed = 0;
  if (arg('post')) {
    const at = find(arg('post'));
    if (!at || !at.story || at.story.withdrawn) throw new Error(`there is no post ${arg('post')} on offer in ${edition.id}`);
    todo = [at];
  } else if (flag('again')) {
    for (const s of stale(edition, { held, posted })) {
      if (s.off) {
        const p = (edition.sections.find(x => x.id === s.section).posts || []).find(x => x.id === s.id);
        for (const f of [...(p?.files || []), p?.cover, p?.caption].filter(Boolean)) await rm(join(ROOT, f), { force: true });
        takeOffReel(edition, s.id); changed++;
        console.log(`  ${s.id}: taken off — its story was taken off or lost its picture`);
      } else todo.push(find(s.of));
    }
  } else {
    const room = MOST_PER_DAY - await madeToday(edition.id.slice(0, 10));
    todo = candidates(edition, { room }).map(c => find(c.post));
    console.log(`${todo.length} moving Reel(s) to make (${Math.max(0, room)} more allowed today)`);
  }
  todo = todo.filter(Boolean);
  if (todo.length) {
    if (spawnSync('ffmpeg', ['-version']).status !== 0) throw new Error('ffmpeg is not installed');
    const { server, port } = await serve(ROOT);
    const chrome = await launchChrome({ port: 9361 });
    try {
      for (const { section, post, story } of todo) {
        try {
          const r = await make(chrome, port, edition, section, post, story, now);
          story.moving = r.why ? { at: new Date(now).toISOString(), why: r.why } : { at: new Date(now).toISOString(), made: r.id };
          if (!r.why) changed++;
          console.log(`  ${post.id}: ${r.why || `${r.id}, ${Math.round(r.seconds)} seconds`}`);
        } catch (err) {
          story.moving = { at: new Date(now).toISOString(), why: String(err.message).slice(0, 200) };
          console.log(`  ${post.id}: not made — ${err.message}`);
        }
      }
    } finally { await closeChrome(chrome); server.close(); }
  }
  if (changed || todo.length) {
    edition.revisedAt = new Date(now).toISOString();
    await saveInPlace(ROOT, edition);
    const wrong = validate(await load(ROOT, edition.id));
    if (wrong.length) throw new Error(`the edition is not fit to offer after the change:\n  ${wrong.join('\n  ')}`);
  }
  console.log(`${changed} moving Reel(s) made or put right`);
  if (changed) console.log(`::notice::${changed} moving Reel(s) with music and captions, ready to watch and approve`);
}

if (process.argv[1] && basename(process.argv[1]) === 'motion.mjs')
  main().catch(err => { console.error('motion failed:', err.message); process.exit(1); });
