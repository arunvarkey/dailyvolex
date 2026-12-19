#!/usr/bin/env node
/* Moving news Reels for the big stories: a voice reading the story, music
 * for what it is, its line as captions word by word, and its newsrooms' own
 * photographs, cut between in time with the voice.
 *
 * lib/motion.mjs says what goes on the screen and when, lib/mood.mjs which
 * music, automation/motion-frame.html draws each frame in the same headless
 * Chrome the cards are drawn in. The Reel is put beside the story's cards as
 * a video post of its own (`india-3-moving`), to be watched with the sound
 * on and approved by name. NOTHING IS POSTED.
 *
 * The voice is Onyx (the owner, 2026-12-19: "Use Onyx"), said by Chatterbox,
 * an open model, after a reference that is itself a model's voice (Kokoro's
 * am_onyx), so no real person is copied. It, the music and the other
 * newsrooms' pages can only be had on the builder, so the Reels are made
 * there, by .github/workflows/motion.yml, after each push that changes a
 * list. A voice reads aloud what it is given, so only a story that has been
 * read and given its own line (story.ours) gets one.
 *
 *   node automation/motion.mjs --plan          what today's lists need; nothing fetched
 *   node automation/motion.mjs --make          make it, into work/motion/ (DV_SAY says
 *        lines aloud: "python3 automation/lib/chatterbox_say.py <reference dir>";
 *        DV_NET=1 lets it fetch the other pictures and the music)
 *   node automation/motion.mjs --attach        put what was made into the NEWEST copy
 *        of each list — read again just before, so nothing changed meanwhile
 *        is undone — and take off the Reels of stories taken off
 *   node automation/motion.mjs --again [--edition <id>]   take off now the Reels of
 *        stories taken off or that lost their picture; the ones to make again
 *        are made on the builder after the push
 *   node automation/motion.mjs --drop --edition <id> --post <post> --picture <n>
 *        a picture of a Reel that should not be in it: passed over for the
 *        story, and the Reel made again without it
 *   node automation/motion.mjs --trial E:P,E:P samples into trial/voice/, offered nowhere
 */

import { spawn, spawnSync } from 'node:child_process';
import { readFile, writeFile, readdir, rm, mkdir, copyFile, stat } from 'node:fs/promises';
import { existsSync, readFileSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { serve } from './render.mjs';
import { launchChrome, closeChrome, openPage } from './lib/cdp.mjs';
import { load, saveInPlace, attachPost, takeOffReel, validate } from './lib/edition.mjs';
import { candidates, stale, spec as specOf, movingIdOf, isMoving, scriptOf, reportOf, voicedTimeline,
  distinctPictures, dhash, isVideoPage, LEAD, MOST_PER_DAY, MOST_PER_RUN, MOST_PICTURES } from './lib/motion.mjs';
import { moodOf, trackFor, trackUrl, trackFileName, MOODS } from './lib/mood.mjs';
import { score, wav } from './lib/score.mjs';
import { imagesFromArticle, isFurniture, biggerVariants } from './lib/articleimage.mjs';
import { downloadImage } from './lib/imagery.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const FPS = 30;
export const VOICE = 'onyx';
const WORK = join(ROOT, 'work/motion');
const MADE = join(WORK, 'made.json');
const MUSIC = join(ROOT, 'work/music');
const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
};
const flag = name => process.argv.includes(`--${name}`);
const readJson = async (p, fallback) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return fallback; } };
const ff = args => spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
const ffOk = args => { const r = ff(args); if (r.status) throw new Error(String(r.stderr || '').trim().slice(-300)); };
const NET = process.env.DV_NET === '1';
const say = (...a) => console.log(...a);

/* How many moving Reels a day's lists have already. */
async function madeOn(day) {
  let n = 0, names = [];
  try { names = await readdir(join(ROOT, 'data/editions')); } catch { return 0; }
  for (const id of names.filter(x => x.startsWith(day))) {
    const e = await readJson(join(ROOT, 'data/editions', id, 'edition.json'), null);
    for (const s of e?.sections || []) n += (s.posts || []).filter(isMoving).length;
  }
  return n;
}

/* Today's lists, or the one asked for. */
async function lists(now) {
  if (arg('edition')) return [arg('edition')];
  const day = new Date(now).toISOString().slice(0, 10);
  let names = [];
  try { names = await readdir(join(ROOT, 'data/editions')); } catch { return []; }
  return names.filter(x => x.startsWith(day) && existsSync(join(ROOT, 'data/editions', x, 'edition.json'))).sort();
}

const records = async () => ({
  held: (await readJson(join(ROOT, 'data/held.json'), { held: [] })).held || [],
  posted: (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [],
});

function find(edition, postId) {
  for (const sec of edition.sections || []) {
    const post = (sec.posts || []).find(p => p.id === postId && p.kind === 'carousel');
    if (post) return { section: sec, post, story: (sec.stories || []).find(st => (st.display || st.headline) === post.story) };
  }
  return null;
}

/* What today's lists need: the Reels to take off, those to make again (their
   line changed, a picture was passed over, or they were made before the
   voice), and new ones — those to make again first, MOST_PER_RUN made in a
   run, MOST_PER_DAY a day. */
export async function plan(now = Date.now()) {
  const { held, posted } = await records();
  const off = [], make = [];
  const room = {};
  for (const id of await lists(now)) {
    const edition = await load(ROOT, id).catch(() => null);
    if (!edition || edition.kind === 'roundup' || edition.kind === 'correction') continue;
    for (const s of stale(edition, { held, posted, voice: VOICE }))
      (s.off ? off : make).push(s.off ? { edition: id, id: s.id } : { edition: id, post: s.of, again: true });
  }
  for (const id of await lists(now)) {
    const edition = await load(ROOT, id).catch(() => null);
    if (!edition || edition.kind === 'roundup' || edition.kind === 'correction') continue;
    const day = id.slice(0, 10);
    if (room[day] == null) room[day] = MOST_PER_DAY - await madeOn(day);
    for (const c of candidates(edition, { room: room[day], voice: VOICE })) {
      if (make.length >= MOST_PER_RUN) break;
      make.push({ edition: id, post: c.post });
      room[day]--;
    }
  }
  return { off, make: make.slice(0, MOST_PER_RUN) };
}

/* ---- the pictures ---- */

/* The story's own photograph, as the build fetched it: from the build's
   folder where it is still there; else fetched again from its address (the
   job that makes Reels is not the build); else cut from its first card,
   below our handle. None, and there is no Reel. */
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

function sizeOf(file) {
  const p = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  const [width, height] = String(p.stdout || '').trim().split(',').map(Number);
  return { width: width || 0, height: height || 0 };
}
/* Its difference hash, whole or of its middle square — the part two crops
   of one frame share. */
function hashOf(file, middle = false) {
  const vf = `${middle ? "crop='min(iw,ih)':'min(iw,ih)'," : ''}scale=9:8,format=gray`;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', vf, '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 20 });
  return r.status === 0 && r.stdout.length >= 72 ? dhash(r.stdout) : null;
}
/* A picture as the page will draw it: a JPEG no wider than 1600. */
function normalise(from, to) {
  return ff(['-i', from, '-vf', "scale='min(1600,iw)':-2", '-frames:v', '1', '-q:v', '3', to]).status === 0;
}

const MARKED = /watermark|l_text:|overlay-/i;    // a newsroom's or a photographer's mark asked for in the address

/* Up to four different photographs of the story: its own first, then each
   newsroom's — the picture its feed named, and every one its article
   declares or sets in a captioned figure (lib/articleimage.mjs, imagesFrom).
   Not one passed over for this story, not another story's picture in the
   same list, nothing with a mark asked for in its address, nothing small, and
   the same photograph only once however many newsrooms used it (lib/motion.mjs,
   distinctPictures). */
async function picturesFor(edition, story, post, key) {
  const dir = join(WORK, 'pics');
  await mkdir(dir, { recursive: true });
  const found = [];
  const take = (path, url, pageUrl) => {
    const { width, height } = sizeOf(path);
    found.push({ path, url: url || path, pageUrl: pageUrl || null, width, height, hash: hashOf(path), middle: hashOf(path, true) });
  };

  // The story's own.
  let own = null;
  if (NET && story.photo?.url) {
    const raw = join(dir, `${key}-own.raw`), out = join(dir, `${key}-0.jpg`);
    try {
      const { bytes } = await downloadImage(story.photo.url, raw, { publisher: true, referer: story.photo.pageUrl || null });
      if (bytes >= 12_000 && normalise(raw, out)) own = out;
    } catch { /* the card's copy, below */ }
  }
  own = own || pictureFor(story, post, join(dir, `${key}-0.jpg`));
  if (!own) return [];
  take(own, story.photo?.url || null, story.photo?.pageUrl || null);
  if (!NET) return distinctPictures(found);

  // The other newsrooms'.
  const passed = new Set((story.photoPassed || []).filter(Boolean));
  const others = new Set();
  for (const sec of edition.sections || []) for (const st of sec.stories || [])
    if (st !== story && st.photo?.url) others.add(st.photo.url);
  const groups = [];
  for (const c of story.sources?.length ? story.sources : [{ link: story.link, source: story.source, feedImage: story.feedImage }]) {
    if (isVideoPage(c.link) || isVideoPage(c.article)) continue;      // frames of a newscast
    if (c.feedImage && !isFurniture(c.feedImage)) groups.push({ tries: [...biggerVariants(c.feedImage), c.feedImage], pageUrl: c.link || null });
    for (const im of await imagesFromArticle(c.article || c.link, { source: c.source || story.source }))
      groups.push({ tries: [...biggerVariants(im.url), im.url], pageUrl: im.pageUrl });
  }
  const seen = new Set([story.photo?.url].filter(Boolean));
  let n = 0;
  for (const g of groups) {
    if (distinctPictures(found).length >= MOST_PICTURES || n >= 14) break;
    const tries = g.tries.filter(u => !seen.has(u) && !passed.has(u) && !others.has(u) && !MARKED.test(u));
    if (!tries.length) continue;
    tries.forEach(u => seen.add(u));
    for (const url of tries) {
      n++;
      const raw = join(dir, `${key}-c${n}.raw`), out = join(dir, `${key}-c${n}.jpg`);
      try {
        const { bytes } = await downloadImage(url, raw, { publisher: true, referer: g.pageUrl });
        if (bytes < 12_000 || !normalise(raw, out)) continue;
        take(out, url, g.pageUrl);
        break;
      } catch { /* the next size, or the next picture */ }
    }
  }
  return distinctPictures(found);
}

/* ---- the sound ---- */

/* Where a track has its weight: the first half-second as loud as `share` of
   its loudest, so the Reel opens on the music's impact rather than its
   intro — and still with room to play the whole Reel from there. */
function impactAt(file, seconds, share = 0.75) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { maxBuffer: 1 << 28 });
  const pcm = new Int16Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 2));
  const win = 4000, rms = [];
  for (let i = 0; i + win <= pcm.length; i += win) { let e = 0; for (let j = i; j < i + win; j++) e += pcm[j] * pcm[j]; rms.push(Math.sqrt(e / win)); }
  if (!rms.length) return 0;
  const top = Math.max(...rms), len = rms.length * 0.5;
  const at = Math.max(0, rms.findIndex(x => x >= share * top)) * 0.5;
  return Math.max(0, Math.min(at - 0.25, len - seconds - 0.5));
}

/* The piece for a mood, fetched once and kept (work/music is kept between
   runs); if it cannot be had, the mood's next. */
async function musicFor(story, mood, used) {
  const list = MOODS[mood].tracks;
  const first = trackFor(story, mood, { used });
  for (const t of [first, ...list.filter(x => x !== first)]) {
    const file = join(MUSIC, trackFileName(t));
    try { if ((await stat(file)).size > 100_000) return { track: t, file }; } catch {}
    if (!NET) continue;
    try {
      const r = await fetch(trackUrl(t), { headers: { 'user-agent': 'news-reels/1.0' }, signal: AbortSignal.timeout(120000) });
      if (!r.ok) { say(`  music: ${t} — ${r.status}`); continue; }
      await mkdir(MUSIC, { recursive: true });
      await writeFile(file, Buffer.from(await r.arrayBuffer()));
      return { track: t, file };
    } catch (e) { say(`  music: ${t} — ${e.message}`); }
  }
  return null;
}

/* The voice at its places, the music under it — from its impact, at the
   mood's level, ducking when the voice speaks — and the mood's sound
   effects (none for grief), to one track. */
async function mix({ head, line, tl, music, mood, into, key }) {
  const voice = join(WORK, `${key}-voice.wav`);
  const a = Math.round(LEAD * 1000), b = Math.round(tl.voice.lineAt * 1000);
  ffOk(['-i', head, '-i', line, '-filter_complex',
    `[0]adelay=${a}|${a}[a];[1]adelay=${b}|${b}[b];[a][b]amix=inputs=2:normalize=0,aformat=sample_rates=44100:channel_layouts=stereo,apad,atrim=0:${tl.total}[v]`,
    '-map', '[v]', voice]);
  const m = MOODS[mood];
  const fx = join(WORK, `${key}-fx.wav`);
  if (m.fx > 0) await writeFile(fx, wav(score(tl, { music: false })));
  const ins = ['-i', voice];
  let graph;
  if (music) {
    const from = impactAt(music.file, tl.total, m.from);
    ins.push('-ss', from.toFixed(2), '-stream_loop', '-1', '-i', music.file);
    // Grief comes in softly; the rest on the music's weight.
    graph = `[1]atrim=0:${tl.total},asetpts=N/SR/TB,aformat=sample_rates=44100:channel_layouts=stereo,volume=${m.gain},`
      + `afade=t=in:st=0:d=${mood === 'grief' ? 1.2 : 0.05},afade=t=out:st=${(tl.total - 1.2).toFixed(2)}:d=1.2[m];`
      + '[0]asplit=2[v1][v2];[m][v1]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=250[duck];';
    if (m.fx > 0) { ins.push('-i', fx); graph += `[2]volume=${m.fx}[f];[duck][v2][f]amix=inputs=3:normalize=0:duration=first[mix]`; }
    else graph += '[duck][v2]amix=inputs=2:normalize=0:duration=first[mix]';
  } else if (m.fx > 0) { ins.push('-i', fx); graph = `[1]volume=${m.fx}[f];[0][f]amix=inputs=2:normalize=0:duration=first[mix]`; }
  else graph = '[0]anull[mix]';
  ffOk([...ins, '-filter_complex', graph, '-map', '[mix]', '-t', String(tl.total), into]);
}

/* Say every line of every Reel at once: the model loads once. */
function sayAll(todo) {
  const cmd = String(process.env.DV_SAY || '').trim();
  if (!cmd) throw new Error('there is no voice here (DV_SAY): moving Reels are made on the builder');
  const file = join(WORK, 'lines.json');
  return writeFile(file, JSON.stringify(todo)).then(() => {
    const [exe, ...rest] = cmd.split(/\s+/);
    const said = spawnSync(exe, [...rest, file], { encoding: 'utf8', maxBuffer: 1 << 24, cwd: ROOT });
    if (said.status) throw new Error(`the voice could not be had: ${String(said.stderr).slice(-600)}`);
    return Object.fromEntries(JSON.parse(said.stdout.trim().split('\n').pop()).map(x => [x.out, x.seconds]));
  });
}

/* ---- the film ---- */

/* Draw a Reel: its frames, and under them a soundtrack — the one handed over
   (`audio`: the voice with its music), or else music made here. */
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
    if (!info?.ok) say('  !! WEB FONTS DID NOT LOAD — the Reel is in a fallback face');
    const coverAt = Math.round((tl.numberAt != null ? 1.1 : 0.6) * FPS);
    for (let f = 0; f < frames; f++) {
      const url = await page.evaluate(`window.dvFrame(${(f / FPS).toFixed(4)}, 0.93)`);
      if (!url || !url.startsWith('data:image/jpeg')) throw new Error(`frame ${f} did not draw`);
      const bytes = Buffer.from(url.split(',')[1], 'base64');
      if (f === coverAt) await writeFile(coverFile, bytes);
      if (!proc.stdin.write(bytes)) await new Promise(r => proc.stdin.once('drain', r));
    }
    if (page.errors.length) say(`  page errors: ${page.errors.slice(0, 3).join(' | ')}`);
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

/* Make the Reels of `jobs` ({edition, post}) into `outDir(job)`: pictures
   first (fetched), then every line said at once, then each mixed and drawn.
   Returns what was made, and why anything was not. */
async function makeAll(jobs, outDir) {
  await mkdir(WORK, { recursive: true });
  const ready = [];
  for (const j of jobs) {
    const edition = await load(ROOT, j.edition).catch(() => null);
    const at = edition && find(edition, j.post);
    if (!at?.story || at.story.withdrawn) { say(`  ${j.edition} ${j.post}: no longer on offer`); continue; }
    const key = `${j.edition}-${j.post}`;
    const pics = await picturesFor(edition, at.story, at.post, key);
    if (!pics.length) { say(`  ${j.post}: no picture to move`); continue; }
    const view = { ...at.story, ours: reportOf(at.story) };
    ready.push({ ...j, ...at, edition, key, pics, view,
      head: join(WORK, `${key}-head.wav`), line: join(WORK, `${key}-line.wav`) });
  }
  if (!ready.length) return [];
  const secs = await sayAll(ready.flatMap(r => [
    { text: r.story.display || r.story.headline, voice: VOICE, out: r.head },
    { text: reportOf(r.story), voice: VOICE, out: r.line }]));
  const made = [], used = [];
  const { server, port } = await serve(ROOT);
  const chrome = await launchChrome({ port: 9361 });
  try {
    for (const r of ready) {
      try {
        const tl = voicedTimeline(r.view, { head: secs[r.head], line: secs[r.line], pictures: r.pics.length });
        const mood = moodOf(r.story, r.section.id);
        const music = await musicFor(r.story, mood, used);
        if (music) used.push(music.track);
        const audio = join(WORK, `${r.key}-mix.wav`);
        await mix({ head: r.head, line: r.line, tl, music, mood, into: audio, key: r.key });
        const web = r.pics.map(p => `/${p.path.slice(ROOT.length + 1)}`);
        const s = specOf(r.view, { desk: r.story.category || r.section.label, photo: web[0], photos: web, timeline: tl });
        const dir = outDir(r);
        await mkdir(dir.root, { recursive: true });
        const seconds = await draw(chrome, port, s, dir.film, dir.cover, { audio });
        made.push({
          edition: r.edition.id, section: r.section.id, of: r.post.id, story: r.post.story, film: dir.film, cover: dir.cover,
          seconds, mood, music: music?.track || null, pictures: r.pics.length,
          motion: { script: scriptOf(r.story), headline: r.story.display || r.story.headline, figures: s.numbers.map(n => n.n),
                    voice: VOICE, mood, music: music?.track || null,
                    pictures: r.pics.map(p => ({ url: p.url, pageUrl: p.pageUrl })) },
        });
        say(`  ${r.edition.id} ${r.post.id}: ${Math.round(seconds)} s, ${r.pics.length} picture(s), ${mood}, ${music?.track || 'no music'}`);
      } catch (e) { say(`  ${r.post.id}: not made — ${e.message}`); }
    }
  } finally { await closeChrome(chrome); server.close(); }
  return made;
}

/* Take off, in the lists as they are now, the Reels of stories taken off or
   that lost their picture. */
async function takeOff(now, { only = null } = {}) {
  const { held, posted } = await records();
  let n = 0;
  for (const id of only ? [only] : await lists(now)) {
    const edition = await load(ROOT, id).catch(() => null);
    if (!edition) continue;
    const offs = stale(edition, { held, posted }).filter(s => s.off);
    if (!offs.length) continue;
    for (const s of offs) {
      const p = (edition.sections.find(x => x.id === s.section).posts || []).find(x => x.id === s.id);
      for (const f of [...(p?.files || []), p?.cover, p?.caption].filter(Boolean)) await rm(join(ROOT, f), { force: true });
      takeOffReel(edition, s.id); n++;
      say(`  ${id} ${s.id}: taken off — its story was taken off or lost its picture`);
    }
    edition.revisedAt = new Date(now).toISOString();
    await saveInPlace(ROOT, edition);
  }
  return n;
}

/* Put what was made into the lists as they are NOW. Each is checked against
   its story again: still on offer, the same headline and line, none of its
   pictures passed over since, and its Reel not held or posted meanwhile. */
async function attach(now) {
  const made = (await readJson(MADE, { made: [] })).made || [];
  const { held, posted } = await records();
  const off = await takeOff(now);
  const changed = new Map();
  let n = 0;
  for (const m of made) {
    const edition = changed.get(m.edition) || await load(ROOT, m.edition).catch(() => null);
    const at = edition && find(edition, m.of);
    const story = at?.story, id = movingIdOf(m.of);
    const passed = new Set(story?.photoPassed || []);
    const why = !story || story.withdrawn || story.noPhoto || !story.photo ? 'its story is no longer on offer'
      : scriptOf(story) !== m.motion.script || (story.display || story.headline) !== m.motion.headline ? 'its line changed while it was made'
      : m.motion.pictures.some(p => passed.has(p.url) || passed.has(p.pageUrl)) ? 'a picture in it was passed over meanwhile'
      : posted.some(r => r.edition === m.edition && r.post === id) || held.some(e => e?.edition === m.edition && (e.posts || []).some(p => p.id === id)) ? 'its Reel is held or posted'
      : null;
    if (why) { say(`  ${m.edition} ${m.of}: not put in — ${why}`); continue; }
    const dir = dirname(at.post.files[0]);
    const film = `${dir}/moving.mp4`, cover = `${dir}/moving-cover.jpg`;
    const caption = `${dirname(at.post.caption)}/caption-${id}.txt`;
    await copyFile(m.film, join(ROOT, film));
    await copyFile(m.cover, join(ROOT, cover));
    let words = '';
    try { words = await readFile(join(ROOT, at.post.caption), 'utf8'); } catch {}
    await writeFile(join(ROOT, caption), words || `${story.display || story.headline}\n`, 'utf8');
    attachPost(edition, at.section.id, {
      kind: 'video', id, of: m.of, story: at.post.story, files: [film], cover, poster: cover, caption, alts: '',
      seconds: Math.round(m.seconds),
      motion: { made: new Date(now).toISOString(), ...m.motion },
    });
    story.moving = { at: new Date(now).toISOString(), made: id };
    changed.set(m.edition, edition);
    n++;
    say(`  ${m.edition} ${id}: put in (${m.mood}, ${m.pictures} picture(s))`);
  }
  for (const edition of changed.values()) {
    edition.revisedAt = new Date(now).toISOString();
    await saveInPlace(ROOT, edition);
    const wrong = validate(await load(ROOT, edition.id));
    if (wrong.length) throw new Error(`${edition.id} is not fit to offer after the change:\n  ${wrong.join('\n  ')}`);
  }
  say(`${n} moving Reel(s) put in, ${off} taken off`);
  if (n) say(`::notice::${n} moving Reel(s) with a voice, ready to watch and approve`);
  return { n, off };
}

/* A picture that should not be in a Reel: passed over for its story (it is
   never used for it again), and the Reel made again without it after the
   push (stale: "a picture in it was passed over"). */
async function drop() {
  const edition = await load(ROOT, arg('edition'));
  const at = find(edition, arg('post'));
  if (!at) throw new Error(`there is no post ${arg('post')} in ${edition.id}`);
  const reel = (at.section.posts || []).find(p => p.id === movingIdOf(at.post.id));
  const pic = reel?.motion?.pictures?.[Number(arg('picture'))];
  if (!pic) throw new Error(`${movingIdOf(at.post.id)} has no picture ${arg('picture')}`);
  if (Number(arg('picture')) === 0) throw new Error('picture 0 is the story’s own: take it off the story (revise.mjs --what nopicture)');
  at.story.photoPassed = [...new Set([...(at.story.photoPassed || []), pic.url])];
  await saveInPlace(ROOT, edition);
  say(`${pic.url} passed over for “${at.post.story}”: its Reel is made again without it after the push`);
}

export async function main() {
  const now = Date.now();
  if (flag('plan')) {
    const p = await plan(now);
    say(JSON.stringify(p, null, 1));
    const out = process.env.GITHUB_OUTPUT;
    if (out) appendFileSync(out, `make=${p.make.length ? 'yes' : 'no'}\nwork=${p.make.length || p.off.length ? 'yes' : 'no'}\n`);
    return;
  }
  if (flag('make')) {
    const p = await plan(now);
    say(`${p.make.length} moving Reel(s) to make, ${p.off.length} to take off`);
    const made = await makeAll(p.make, r => ({ root: join(WORK, 'out', r.key), film: join(WORK, 'out', r.key, 'moving.mp4'), cover: join(WORK, 'out', r.key, 'moving-cover.jpg') }));
    await writeFile(MADE, JSON.stringify({ made }, null, 1));
    say(`${made.length} made`);
    return;
  }
  if (flag('attach')) { await attach(now); return; }
  if (flag('drop')) { await drop(); return; }
  if (arg('trial')) {
    const jobs = arg('trial').split(',').filter(Boolean).map(x => { const [edition, post] = x.split(':'); return { edition, post }; });
    const out = join(ROOT, 'trial/voice');
    await mkdir(out, { recursive: true });
    const made = await makeAll(jobs, r => ({ root: out, film: join(out, `${r.key}-${VOICE}.mp4`), cover: join(out, `${r.key}-${VOICE}.jpg`) }));
    const lines = made.map(m => `- ${basename(m.film)} — “${m.story}”: voice ${VOICE}, mood ${m.mood}, music “${m.music || 'none'}” (Kevin MacLeod, archive.org, CC0), ${m.pictures} picture(s), ${m.seconds.toFixed(1)} s${m.motion.pictures.map((x, i) => `\n  - picture ${i}: ${x.url}`).join('')}`);
    await writeFile(join(out, 'NOTE.md'), `# A trial — not on offer, cannot be posted\n\n${lines.join('\n')}\n`);
    lines.forEach(l => say(l));
    return;
  }
  if (flag('again')) {
    const n = await takeOff(now, { only: arg('edition') });
    const { make } = await plan(now);
    say(`${n} moving Reel(s) taken off`);
    if (make.length) say(`${make.length} to make or make again on the builder after the push: ${make.map(m => `${m.edition} ${m.post}`).join(', ')}`);
    return;
  }
  throw new Error('say what to do: --plan, --make, --attach, --again, --drop or --trial (see the top of this file)');
}

if (process.argv[1] && basename(process.argv[1]) === 'motion.mjs')
  main().catch(err => { console.error('motion failed:', err.message); process.exit(1); });
