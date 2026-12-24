#!/usr/bin/env node
/* The evening round-up — the day's headlines as Stories.
 *
 * automation/lib/roundup.mjs decides what is in it, what each frame says and
 * how long the video holds each headline. This draws it: the frames, with
 * the same page and the same headless Chrome that draw every other card,
 * and the video, by asking that page for one frame after another and handing
 * them to ffmpeg. Then it writes the round-up down as an edition of its own —
 * data/editions/<day>-roundup — so that everything downstream of an edition
 * already knows how to offer it, approve it and record it.
 *
 * It posts nothing. Like every builder here it makes something and asks.
 *
 *   node automation/roundup.mjs [--only-if-due <listing of data/editions>]
 *                               [--day 2026-12-05]   another day's (for looking)
 *                               [--no-video]         the frames only
 *                               [--pick]             say what would be in it, and make nothing
 *   node automation/roundup.mjs --since "Peru landslide: at least 61 dead, 60 missing" --line "…" --edition <id> --post world-7 --from "url,url"
 *                               what a story says by now, where its count has moved on since it was told: for the round-up only
 *
 * The video is never required: a machine with no ffmpeg, or a frame that
 * will not draw, costs the round-up its video and not the round-up. The
 * frames are the whole of it without one.
 */

import { spawn, spawnSync } from 'node:child_process';
import { readFile, writeFile, mkdir, readdir, rm, stat, appendFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';
import { serve, cardUrl, renderUrl } from './render.mjs';
import { launchChrome, closeChrome, openPage } from './lib/cdp.mjs';
import { readJson } from './lib/store.mjs';
import { EDITIONS, dirFor, validate, saveSpecial, idsIn, load, saveInPlace } from './lib/edition.mjs';
import { find } from './lib/revise.mjs';
import { whyNotLooked } from './lib/ours.mjs';
import { ROUNDUP, SECTION, FRAMES, VIDEO, SURFACE, indiaDay, roundupId, roundupDue, dateWords,
         pick, cardSpecs, videoSpec, captions, titles } from './lib/roundup.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1] : fallback;
}
const FLAG = n => process.argv.includes(`--${n}`);

async function output(pairs) {
  if (!process.env.GITHUB_OUTPUT) return;
  await appendFile(process.env.GITHUB_OUTPUT,
    Object.entries(pairs).map(([k, v]) => `${k}=${String(v).replace(/[\r\n]+/g, ' ')}`).join('\n') + '\n');
}

/* The day's editions, as they stand: the morning's, the midday's and the
   evening's, and whatever broke that day. A breaking edition is named for
   the UTC minute it was made, so it is matched by when it was built rather
   than by its name. */
async function editionsOf(day) {
  let names = [];
  try { names = await readdir(join(ROOT, EDITIONS)); } catch { return []; }
  const out = [];
  for (const n of names.sort()) {
    const ed = await readJson(join(ROOT, EDITIONS, n, 'edition.json'), null);
    if (!ed || !Array.isArray(ed.sections)) continue;
    const regular = /^\d{4}-\d{2}-\d{2}(-midday|-evening)?$/.test(n) && n.slice(0, 10) === day;
    const broke = ed.kind === 'breaking' && ed.builtAt && indiaDay(ed.builtAt).day === day;
    if (regular || broke) out.push(ed);
  }
  return out;
}

const probe = file => {
  const r = spawnSync('ffprobe', ['-v', 'error', '-print_format', 'json',
    '-show_format', '-show_streams', file], { encoding: 'utf8' });
  if (r.status !== 0) return null;
  try {
    const j = JSON.parse(r.stdout);
    const v = (j.streams || []).find(s => s.codec_type === 'video');
    const a = (j.streams || []).find(s => s.codec_type === 'audio');
    return { width: v?.width, height: v?.height, vcodec: v?.codec_name, pix: v?.pix_fmt,
             range: v?.color_range || null,
             acodec: a?.codec_name || null,
             seconds: Math.round(Number(j.format?.duration || v?.duration || 0) * 10) / 10 };
  } catch { return null; }
};

/* The video: every frame drawn by the page, in order, into ffmpeg.
 *
 * The page is a function of time — window.dvFrame(t) draws second `t` and
 * hands back the picture of it — so the film is the same every time it is
 * made and nothing has to be recorded in real time. Silent: there is no
 * voice on it, and the music people put under a Reel is Instagram's to
 * licence, which only the app in the owner's hand can add. The track that
 * is there is silence, because a file with no audio track at all is marked
 * as broken by some players.
 */
async function makeVideo(port, spec, outFile, posterFile) {
  if (spawnSync('ffmpeg', ['-version']).status !== 0)
    throw new Error('ffmpeg is not installed');
  const { seconds } = spec.timeline;
  const fps = ROUNDUP.fps, frames = Math.round(seconds * fps);

  const ff = spawn('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', 'pipe:0',
    '-f', 'lavfi', '-t', String(seconds), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-map', '0:v', '-map', '1:a',
    /* The frames arrive as JPEGs, and a JPEG's colours run the full range,
       0 to 255. Video's run 16 to 235, and that is what a phone and
       Instagram expect of an H.264 file. Asking only for the pixel format
       left the range as it came: on the runner's ffmpeg the file was tagged
       full-range (yuvj420p) and the check below — rightly — refused it, and
       the first round-up ever built on GitHub went out without its video.
       So the range and the matrix are converted here, and said. */
    '-vf', 'scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=pc:out_range=tv,format=yuv420p',
    '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    // Type on a flat ground: sharp edges matter more than anything else in
    // the frame, and it compresses to very little whatever the setting.
    '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.1', '-preset', 'slow', '-crf', '20',
    '-pix_fmt', 'yuv420p', '-r', String(fps), '-g', String(fps * 2),
    '-c:a', 'aac', '-b:a', '96k', '-ar', '44100',
    '-t', String(seconds), '-movflags', '+faststart', outFile,
  ], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  ff.stderr.on('data', d => { err += d; });
  const done = new Promise((resolve, reject) => {
    ff.on('error', e => reject(new Error(`ffmpeg could not be started: ${e.message}`)));
    ff.on('close', code => code === 0 ? resolve()
      : reject(new Error(`ffmpeg exited ${code}: ${err.trim().split('\n').slice(-2).join(' | ')}`)));
  });
  // A pipe that closes early must fail the write below, not the process.
  ff.stdin.on('error', () => {});

  const chrome = await launchChrome({ port: 9360 });
  try {
    const page = await openPage(chrome.port, cardUrl(port, spec));
    let ready = false;
    for (let i = 0; i < 150 && !ready; i++) {
      try { ready = await page.evaluate('window.dvReady === true'); } catch {}
      if (!ready) await new Promise(r => setTimeout(r, 200));
    }
    if (!ready) throw new Error('the page never became ready to draw');
    const dims = JSON.parse(await page.evaluate('JSON.stringify({w:cv.width,h:cv.height})'));
    if (dims.w !== 1080 || dims.h !== 1920)
      throw new Error(`the frame is ${dims.w}x${dims.h}, not 1080x1920`);
    if (await page.evaluate('window.dvFontsOk') === false)
      console.log('  !! WEB FONTS DID NOT LOAD — the video is in a fallback face');

    for (let f = 0; f < frames; f++) {
      const url = await page.evaluate(`window.dvFrame(${(f / fps).toFixed(4)}, 0.94)`);
      if (!url || !url.startsWith('data:image/jpeg')) throw new Error(`frame ${f} did not draw`);
      const bytes = Buffer.from(url.split(',')[1], 'base64');
      // The first frame is the still the app and the record show for it.
      if (f === 0) await writeFile(posterFile, bytes);
      if (!ff.stdin.write(bytes)) await new Promise(r => ff.stdin.once('drain', r));
    }
    if (page.errors.length) console.log(`  page errors: ${page.errors.slice(0, 3).join(' | ')}`);
    page.close();
  } finally {
    ff.stdin.end();
    await closeChrome(chrome);
  }
  await done;

  const made = probe(outFile);
  const wrong = [];
  if (!made) wrong.push('it cannot be read back');
  else {
    if (made.width !== 1080 || made.height !== 1920) wrong.push(`${made.width}x${made.height}`);
    if (made.vcodec !== 'h264') wrong.push(`video is ${made.vcodec}`);
    if (made.pix !== 'yuv420p') wrong.push(`pixel format is ${made.pix}`);
    if (made.range && made.range !== 'tv') wrong.push(`colour range is ${made.range}`);
    if (!made.acodec) wrong.push('no audio track');
    if (Math.abs(made.seconds - seconds) > 0.3) wrong.push(`it runs ${made.seconds}s, not ${seconds}s`);
  }
  if (wrong.length) throw new Error(`the video is not in a shape Instagram accepts: ${wrong.join(', ')}`);
  return { seconds: made.seconds, bytes: (await stat(outFile)).size };
}

/* A story posted this morning is not changed; what the round-up says of it is. */
async function sinceThen() {
  const edition = await load(ROOT, arg('edition')), at = find(edition, arg('post')), say = arg('since'), line = arg('line'), from = String(arg('from') || '').split(',').map(x => x.trim()).filter(Boolean);
  if (!at?.story || !say || !line) throw new Error('--since "…" --line "…" --edition <id> --post <id> --from "url,url"');
  const why = [...whyNotLooked(say, from), ...(say.length > 78 ? ['78 characters at most'] : []), ...(line.length > 160 ? ['its line: 160 characters at most'] : [])];
  if (why.length) throw new Error(`not said: ${why.join('; ')}`);
  at.story.since = { say, line, from, at: new Date().toISOString() };
  await saveInPlace(ROOT, edition);
  console.log(`${edition.id} ${arg('post')}: the round-up will say “${say}”`);
}

async function main() {
  if (arg('since')) return sinceThen();
  const now = new Date();
  let day = arg('day', null) || indiaDay(now).day;

  // A run nobody started by hand makes a round-up only when one is due.
  const listing = arg('only-if-due', null);
  if (listing) {
    let have = [];
    try { have = idsIn(await readFile(listing, 'utf8')); } catch { /* none, then */ }
    const due = roundupDue(now, have);
    if (!due) {
      console.log('no round-up is due — nothing made');
      await output({ empty: 'yes' });
      return;
    }
    day = due.day;
  }

  const id = roundupId(day);
  const editions = await editionsOf(day);
  const ledger = await readJson(join(ROOT, 'data/ledger.json'), { posted: [] });
  const got = pick({ editions, ledgerRows: ledger.posted || [], day, at: now.getTime() });
  if (!got.stories.length) {
    console.log(`not enough for a round-up of ${dateWords(day)}: ${got.pool} stor${got.pool === 1 ? 'y' : 'ies'}`
      + ` in ${editions.length} edition(s), and it takes ${ROUNDUP.least}`);
    await output({ empty: 'yes' });
    return;
  }
  const stories = got.stories;
  console.log(`round-up for ${dateWords(day)} — ${stories.length} of ${got.pool} stories,`
    + ` ${got.posted} of them posted today`);
  for (const [i, s] of stories.entries())
    console.log(`  ${i + 1}. ${s.posted ? '✓' : ' '} ${s.category.padEnd(14)} ${s.headline}`);
  if (FLAG('pick')) return;

  const dir = dirFor(id);                       // data/editions/<day>-roundup
  const out = join(ROOT, dir, SECTION);
  // Made afresh: a rebuild must not leave a card of the last one behind.
  await rm(join(ROOT, dir), { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  const text = captions(stories, { day });
  const name = titles(stories, { day });
  const posts = [];

  const { server, port } = await serve(ROOT);
  try {
    /* ── The frames ─────────────────────────────────────────────── */
    const specs = cardSpecs(stories, { day });
    const files = [];
    let fontWarnings = 0;
    for (const [i, spec] of specs.entries()) {
      const slide = await renderUrl(cardUrl(port, spec), i);
      // The shape of a story. Any other is shown with bars round it.
      if (slide.dims.w !== 1080 || slide.dims.h !== 1920)
        throw new Error(`frame ${i + 1} came out ${slide.dims.w}x${slide.dims.h}, not 1080x1920`);
      const file = `${dir}/${SECTION}/slide-${i + 1}.jpg`;
      await writeFile(join(ROOT, file), slide.bytes);
      files.push(file);
      console.log(`rendered ${SECTION}/slide-${i + 1}.jpg  ${(slide.bytes.length / 1024).toFixed(0)} KB  ${spec.kind}`
        + (slide.fontsOk === false ? '  !! WEB FONTS DID NOT LOAD' : '')
        + (slide.jsErrors.length ? `  (page errors: ${slide.jsErrors.join(' | ')})` : ''));
      if (slide.fontsOk === false) fontWarnings++;
    }
    if (fontWarnings && FLAG('require-fonts'))
      throw new Error(`${fontWarnings} frame(s) drawn without the brand typeface`);
    await writeFile(join(out, 'alt.json'), JSON.stringify(specs.map(x => x.alt), null, 2) + '\n', 'utf8');
    await writeFile(join(ROOT, dir, `caption-${FRAMES}.txt`), text.cards + '\n', 'utf8');
    posts.push({
      // A run of pictures in order — which is what a carousel is — sent to
      // Stories, a frame at a time, instead of to the feed as one post.
      kind: 'carousel', as: SURFACE, id: FRAMES, story: name.cards, digest: true,
      files, cover: files[0], poster: files[0],
      alts: `${dir}/${SECTION}/alt.json`,
      // The text of it. A story carries no caption; see lib/roundup.mjs.
      caption: `${dir}/caption-${FRAMES}.txt`,
      commentOn: '', commentFile: '',
    });

    /* ── The video ──────────────────────────────────────────────── */
    if (!FLAG('no-video')) {
      const spec = videoSpec(stories, { day });
      const file = `${dir}/${SECTION}/video.mp4`, poster = `${dir}/${SECTION}/video-cover.jpg`;
      try {
        const made = await makeVideo(port, spec, join(ROOT, file), join(ROOT, poster));
        await writeFile(join(ROOT, dir, `caption-${VIDEO}.txt`), text.video + '\n', 'utf8');
        posts.push({
          kind: 'video', as: SURFACE, id: VIDEO, story: name.video, digest: true,
          files: [file], cover: poster, poster,
          alts: '',
          noAlts: 'Instagram takes no description on a story.',
          caption: `${dir}/caption-${VIDEO}.txt`,
          seconds: made.seconds, bytes: made.bytes, count: spec.stories.length,
          cuts: spec.timeline.cuts,
          commentOn: '', commentFile: '',
        });
        console.log(`video: ${SECTION}/video.mp4  ${made.seconds}s  ${(made.bytes / 1048576).toFixed(2)} MB`
          + `  ${spec.stories.length} stories`);
      } catch (e) {
        // Said loudly, and not fatal: the frames are the whole of it without one.
        console.log(`WARNING: no video this time — ${e.message}`);
        await rm(join(ROOT, file), { force: true });
        await rm(join(ROOT, poster), { force: true });
      }
    }
  } finally {
    server.close();
  }

  const edition = {
    id, kind: 'roundup', day,
    builtAt: now.toISOString(),
    // What it was chosen from, so the offer can say so.
    pool: got.pool, from: editions.map(e => e.id),
    sections: [{ id: SECTION, label: 'ROUND-UP', stories, posts }],
  };
  const wrong = validate(edition);
  if (wrong.length) throw new Error(`the round-up is not fit to offer:\n  ${wrong.join('\n  ')}`);
  await saveSpecial(ROOT, edition);

  console.log(`\n${posts.length} post(s) in ${dir}`);
  await output({ empty: 'no', edition: id, video: posts.some(p => p.kind === 'video') ? 'yes' : 'no' });
}

if (process.argv[1] && basename(process.argv[1]) === 'roundup.mjs')
  main().catch(err => { console.error('round-up failed:', err.message); process.exit(1); });
