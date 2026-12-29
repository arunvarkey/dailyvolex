#!/usr/bin/env node
/* Stage 3 — publish an approved graphic to Instagram.
 *
 * Runs ONLY after a human approves. Nothing in this file is reached by the
 * scheduled job; the approval workflow invokes it.
 *
 * Needs two secrets:
 *   IG_USER_ID       the Instagram Business/Creator account id
 *   IG_ACCESS_TOKEN  a long-lived token for that account
 *
 *   node automation/publish.mjs --image <public url> --caption-file <path> [--dry-run]
 *                               [--alt-file <path>]   descriptions, one per image
 *                               [--comment-on <media id> --comment <text>]
 *   node automation/publish.mjs --video <public url> --caption-file <path> [--cover <url>]
 *
 * A plan can also name a post that goes to STORIES rather than the feed —
 * the evening round-up: its frames one after another, or its video. A story
 * takes no caption and no description.
 *
 * A reel takes no descriptions: Instagram accepts `alt_text` when an image
 * container is created and a reel is not one, so passing it would be a silent
 * no-op that looked like accessibility. The headlines go in the caption, and
 * the approval plan never offers a reel without the carousel beside it.
 *
 * --comment-on attaches a correction to the post it corrects, so that anyone
 * who finds the wrong post finds the correction with it.
 *
 * THE FACEBOOK PAGE. A post that has gone to Instagram is then put on the
 * Facebook Page linked to the account, with the same credential, in this
 * same step (lib/facebook.mjs). After, never before or instead: it is asked
 * once Instagram's receipt is written down, and whatever goes wrong there
 * is said and passed over. It cannot stop or fail an Instagram post.
 *
 * Instagram requires the image to be fetchable from a public URL — it pulls
 * the file itself rather than accepting an upload — which is why the graphic
 * is published to GitHub Pages first.
 */

import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

import { sleepUntil } from './lib/wait.mjs';
import { ALSO_ON_FACEBOOK, REELS_A_DAY, findPage, pageIsFull, postToPage, whatGoes, redact as withoutSecrets } from './lib/facebook.mjs';
import { ALSO_ON_THREADS, postToThreads, whatGoes as whatGoesToThreads } from './lib/threads.mjs';
const GRAPH = 'https://graph.facebook.com/v21.0';
// Threads is another service at another address, with a key of its own
// (lib/threads.mjs).
const THREADS = 'https://graph.threads.net/v1.0';

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1] : fallback;
}
const FLAG = n => process.argv.includes(`--${n}`);
const wait = ms => new Promise(r => setTimeout(r, ms));

async function graph(path, params, method = 'POST', { base = GRAPH, name = 'Instagram API', files = null } = {}) {
  const url = new URL(`${base}/${path}`);
  let body = new URLSearchParams(params);
  if (files) {
    body = new FormData();
    for (const [k, v] of Object.entries(params)) body.append(k, String(v));
    for (const [k, v] of Object.entries(files)) body.append(k, new Blob([v], { type: 'image/jpeg' }), `${k}.jpg`);
  }
  const res = method === 'GET'
    ? await fetch(`${url}?${body}`)
    : await fetch(url, { method, body });

  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }

  if (!res.ok || json.error) {
    const e = json.error || {};
    // Report what Meta actually said; these errors are specific and the
    // guesswork otherwise costs hours.
    // `refused`: it was read and said no to, so nothing was made of it.
    throw Object.assign(new Error(`${name} ${res.status}: ${e.message || text}`
      + (e.error_user_msg ? ` — ${e.error_user_msg}` : '')
      + (e.code ? ` [code ${e.code}]` : '')), { refused: res.status >= 400 && res.status < 500 });
  }
  return json;
}

/* The same post, on the Facebook Page linked to the account — after
 * Instagram has taken it and the receipt is written (lib/facebook.mjs).
 *
 * Everything in here is caught. The Page is looked for once in a run; if
 * the credential cannot see one or may not post to it, that is said once
 * and no more is asked. What Meta says back is printed without the
 * credential in it.
 */
let reelsOnPage = 0;  // put on the Page by this run, not in the record yet
let thePage;          // undefined: not looked for yet · null: none to post to
// (The clock is stopped when the answer comes: left running, it would keep
// the publisher alive for three minutes after every post.)
const within = (promise, ms, what) => {
  let clock;
  return Promise.race([promise,
    new Promise((_, no) => { clock = setTimeout(() => no(new Error(`${what} took longer than ${Math.round(ms / 1000)} seconds`)), ms); }),
  ]).finally(() => clearTimeout(clock));
};
// The approved cover's bytes, for the Page; none if it cannot be read, and the film goes without.
async function coverBytes(url) {
  if (!/^https:/.test(url || '')) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    const b = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
    return b?.length && b.length < 10_000_000 ? b : null;
  } catch { return null; }
}
/* What has gone out, as it is now: this run may have waited half an hour since it was handed its copy. */
async function outAlready() {
  let text = null;
  // (The tests hand it a record of their own: the real one is full by noon.)
  if (process.env.OUT_ALREADY) try { return JSON.parse(await readFile(process.env.OUT_ALREADY, 'utf8')).posted || []; } catch { return []; }
  try {
    execFileSync('git', ['fetch', '-q', 'origin', 'main'], { timeout: 30000, stdio: 'ignore' });
    text = execFileSync('git', ['show', 'FETCH_HEAD:data/ledger.json'], { timeout: 30000, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { /* its own copy, then */ }
  try { return JSON.parse(text ?? await readFile('data/ledger.json', 'utf8')).posted || []; } catch { return []; }
}
async function alsoOnFacebook(spec, { userId, token, mediaId }) {
  if (!ALSO_ON_FACEBOOK) return;
  const goes = whatGoes(spec);
  if (!goes.kind) { console.log(`Facebook: not put there — ${goes.why}`); return; }
  // The day's Reels for the Page are out (lib/facebook.mjs, REELS_A_DAY): this one is on Instagram and Threads. A record that cannot be read holds nothing back.
  if (goes.kind === 'video' && REELS_A_DAY) {
    if (pageIsFull({ rows: await outAlready(), here: reelsOnPage })) { console.log(`Facebook: not put there — its ${REELS_A_DAY} Reels of the day are out`); return; }
  }
  const get = (path, params) => graph(path, params, 'GET');
  const post = (path, params) => graph(path, params);
  /* The Page has a key of its own where one is set (FB_ACCESS_TOKEN), and
     the Instagram key is then not used for it at all — so that making a key
     for Facebook can never be what breaks Instagram. Where none is set, the
     Instagram key is asked as it always was. */
  const fbKey = process.env.FB_ACCESS_TOKEN || '';
  const key = fbKey || token;
  const said = e => withoutSecrets(String(e?.message || e).replace(/^Instagram API/, 'Meta'), token, fbKey, thePage?.token);
  try {
    if (thePage === undefined) {
      const found = await within(findPage(key, userId, { get, own: !!fbKey }), 30000, 'finding the Page');
      thePage = found.why ? null : found;
      console.log(found.why
        ? `Facebook: not posted there — ${found.why}. The Instagram post is out and is not affected.`
        : `Facebook: the Page “${found.name}” is the one ${fbKey ? 'its own key is for' : 'linked to the account'}`);
    }
    if (!thePage) return;
    // A film, from the address that serves it as one (as for Instagram).
    const video = goes.kind === 'video' ? ((await sameFileOnTheSite(spec.urls[0])) || spec.urls[0]) : null;
    const cover = goes.kind === 'video' ? await coverBytes(spec.cover) : null;
    const postFile = (path, params, files) => graph(path, params, 'POST', { files });
    const done = await within(postToPage(thePage, spec, { get, post, video, cover, postFile }), 180000, 'posting to the Page');
    if (done.skipped) { console.log(`Facebook: not put there — ${done.skipped}`); return; }
    if (goes.kind === 'video') reelsOnPage++;
    console.log(`Facebook: posted — ${done.permalink || done.id}`);
    await amendPublished(mediaId, { facebook: { id: done.id, permalink: done.permalink || null, postedAt: new Date().toISOString() } });
  } catch (e) {
    if (thePage === undefined) thePage = null;       // the Page could not be asked for: not again this run
    console.warn(`Facebook: this one did not go there — ${said(e)}. The Instagram post is out and is not affected.`);
    try { await amendPublished(mediaId, { facebookError: said(e).slice(0, 300) }); } catch { /* the receipt is Instagram's */ }
  }
}

/* The same post, on Threads — after Instagram has taken it, its receipt is
 * written and the Page has been asked (lib/threads.mjs).
 *
 * Everything in here is caught. Threads has a key of its own; where there
 * is none, that is said once in a run and nothing is asked. Whose account
 * the key is for is asked once. What Threads says back is printed without
 * a credential in it.
 */
let onThreads;        // undefined: not looked for yet · null: not to be posted to
async function alsoOnThreads(spec, { token, mediaId }) {
  if (!ALSO_ON_THREADS || onThreads === null) return;
  const key = process.env.THREADS_ACCESS_TOKEN;
  if (!key) {
    onThreads = null;
    console.log('Threads: not set up — there is no key for it here. The Instagram post is out and is not affected.');
    return;
  }
  const goes = whatGoesToThreads(spec);
  if (!goes.kind) { console.log(`Threads: not put there — ${goes.why}`); return; }
  const ask = { base: THREADS, name: 'Threads' };
  const get = (path, params) => graph(path, params, 'GET', ask);
  const post = (path, params) => graph(path, params, 'POST', ask);
  const said = e => withoutSecrets(String(e?.message || e), key, token);
  try {
    if (onThreads === undefined) {
      const id = process.env.THREADS_USER_ID
        || (await within(get('me', { fields: 'id,username', access_token: key }), 30000, 'asking Threads whose key it is')).id;
      if (!id) throw new Error('Threads would not say whose key this is');
      onThreads = { id: String(id), token: key };
    }
    // A film, from the address that serves it as one (as for Instagram).
    const video = goes.kind === 'video' ? ((await sameFileOnTheSite(spec.urls[0])) || spec.urls[0]) : null;
    const done = await within(postToThreads(onThreads, spec, { get, post, video }),
      goes.kind === 'video' ? 420000 : 180000, 'posting to Threads');
    if (done.skipped) { console.log(`Threads: not put there — ${done.skipped}`); return; }
    console.log(`Threads: posted — ${done.permalink || done.id}`);
    await amendPublished(mediaId, { threads: { id: done.id, permalink: done.permalink || null, postedAt: new Date().toISOString() } });
  } catch (e) {
    if (onThreads === undefined) onThreads = null;   // whose key it is could not be asked: not again this run
    console.warn(`Threads: this one did not go there — ${said(e)}. The Instagram post is out and is not affected.`);
    try { await amendPublished(mediaId, { threadsError: said(e).slice(0, 300) }); } catch { /* the receipt is Instagram's */ }
  }
}

/* A container is not ready the moment it is created; publishing too early
   fails with a misleading error. A video takes far longer than an image —
   Meta transcodes it — so the caller says how long to wait. */
async function waitForContainer(id, token, { tries = 30, gap = 2000 } = {}) {
  for (let i = 0; i < tries; i++) {
    const r = await graph(id, { fields: 'status_code,status', access_token: token }, 'GET');
    if (r.status_code === 'FINISHED') return;
    if (r.status_code === 'ERROR' || r.status_code === 'EXPIRED')
      throw new Error(`media container ${r.status_code}: ${r.status || 'no detail'}`);
    await wait(gap);
  }
  throw new Error('media container was not ready in time');
}

/* The last step, and what to do when Instagram answers it with an error of its own.
 *
 * On 2026-12-23 it said "An unexpected error has occurred. Please retry your request later" (500, code 2) of the
 * Chinese soldier's Reel, and published it all the same: it was up on Instagram, not on Facebook or Threads, not in our
 * record, and the owner was told that it had not gone out and to approve it again — which would have posted it twice.
 * So the container is asked. PUBLISHED: it is out, and is found among the newest. FINISHED: it is not, and the same
 * container is sent again — one container is published once, so this can never make two. A refusal (4xx) is a no. */
const ASK_AGAIN = Number(process.env.DV_ASK_AGAIN_MS) || 15000;
async function publishContainer(userId, creation, token, caption, { tries = 3 } = {}) {
  const began = Date.now(), first = s => String(s || '').trim().split('\n')[0].trim();
  for (let i = 1; ; i++) {
    try { return await graph(`${userId}/media_publish`, { creation_id: creation, access_token: token }); }
    catch (e) {
      if (e.refused && i === 1) throw e;
      console.warn(`${e.message} — asking Instagram whether it went out`);
      let status = null;
      for (let k = 0; k < 4; k++) {
        await wait(ASK_AGAIN);
        try { status = (await graph(creation, { fields: 'status_code', access_token: token }, 'GET')).status_code || null; } catch { continue; }
        if (status === 'FINISHED') break;
        if (status !== 'PUBLISHED') continue;
        const up = await graph(`${userId}/media`, { fields: 'id,timestamp,caption', limit: '5', access_token: token }, 'GET').catch(() => null);
        const it = (up?.data || []).find(x => Date.parse(x.timestamp) >= began - 120000 && first(x.caption) === first(caption));
        if (it) { console.log('it is out: Instagram published it and answered with an error'); return { id: it.id }; }
      }
      if (status === 'PUBLISHED') throw new Error(`it is out on Instagram, but could not be found to be written down — do not send it again (${e.message})`);
      if (status !== 'FINISHED' || i >= tries) throw e;
      console.log(`it is not out — sending the same one again (${i + 1} of ${tries})`);
    }
  }
}

/* Check Instagram can actually fetch what it is about to be given. It pulls
   the file itself rather than accepting an upload, so an unreachable URL is a
   failure half way through a carousel rather than before it starts. */
/* Asked again before it is given up: with five posts going out in the same minute the file's host was busy for a moment, one look was all it got,
   and the sewers' Reel "did not go out" with nothing wrong in it (2026-12-24). A little over a minute in all. */
const LOOKS = [1 / 3, 2 / 3, 4 / 3, 8 / 3];
async function reachable(url) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { method: 'GET', headers: { range: 'bytes=0-0' } }).catch(() => null);
    if (r?.ok) return r.headers.get('content-type') || '';
    if (i >= LOOKS.length) return null;
    console.log(`the file could not be fetched just then (${r?.status || 'no answer'}) — looking again (${i + 1} of ${LOOKS.length})`);
    await new Promise(done => setTimeout(done, ASK_AGAIN * LOOKS[i]));
  }
}

/* A reel.
 *
 * Deliberately NOT given alt text: Instagram takes `alt_text` when an image
 * container is created and a reel is not an image container, so passing it
 * would be a silent no-op that looked like accessibility. The headlines are
 * in the caption instead, and the plan never offers a reel without the
 * carousel that carries the descriptions.
 */
async function publishReel(userId, token, { video, cover, caption, ai = false }) {
  return videoContainer(userId, token, video, {
    media_type: 'REELS',
    caption,
    /* Said when the Reel is made, as Instagram asks (its Content Publishing
       API, June 2026: is_ai_generated on the container puts its "AI info"
       label on the post): a moving Reel read by a model's voice. The owner
       asked for the label (2026-12-19, "AI voice with label"). */
    ...(ai ? { is_ai_generated: 'true' } : {}),
    // Also on the profile grid, not only in the Reels tab. A news channel's
    // profile reading as empty because everything went to a separate tab
    // helps nobody.
    share_to_feed: 'true',
    ...(cover ? { cover_url: cover } : {}),
  });
}

/* A container for a video — a Reel's, or a story's — made, and waited for.
 *
 * The same file, from the address that serves it as a video.
 *
 * What was approved is pinned to a commit, and a commit's files are served
 * as "application/octet-stream" — a download, not a video. Meta fetches the
 * file itself and may refuse one that does not say what it is. The site
 * serves the very same file as video/mp4, but from whatever is newest rather
 * than from the commit. So the site's copy is used only if it is the pinned
 * file, byte for byte; then both are tried, the one that is labelled a video
 * first. Nothing here can post a different film from the one that was
 * approved, and nothing is posted twice: a container that fails was never
 * published, which is a separate call made once, by the caller. */
async function videoContainer(userId, token, video, fields) {
  const type = await reachable(video);
  if (type === null) throw new Error(`this video is not publicly reachable: ${video}`);

  const twin = /^video\//.test(type) ? null : await sameFileOnTheSite(video);
  const sources = twin ? [twin, video] : [video];
  if (!twin && !/^video\//.test(type))
    console.warn(`NOTE: ${video}\n  is served as "${type || 'no type'}" rather than video/mp4,`
      + ' and the site does not have the same file to offer instead.'
      + ' If the container errors below, that is the first thing to suspect.');

  let last;
  for (const [i, url] of sources.entries()) {
    try {
      console.log(`creating the video container${sources.length > 1 ? ` (${i + 1}/${sources.length})` : ''}…`);
      const container = await graph(`${userId}/media`, { ...fields, video_url: url, access_token: token });
      // Meta transcodes the video, which takes minutes rather than seconds.
      console.log(`container ${container.id} — Meta is transcoding; this takes a few minutes…`);
      await waitForContainer(container.id, token, { tries: 60, gap: 5000 });
      return container;
    } catch (e) {
      last = e;
      if (i < sources.length - 1) console.warn(`that did not take (${e.message}) — trying the other address`);
    }
  }
  throw last;
}

/* Stories.
 *
 * The evening round-up goes here and not to the feed: a frame at a time, in
 * order, or its video as one. A story takes no caption and no description —
 * Instagram has nowhere to put either — so neither is sent.
 *
 * Every frame is made ready before any is published. What can go wrong goes
 * wrong while a container is being made — a file that cannot be fetched, a
 * shape that is refused — and found then it costs nothing: nothing is out.
 * Found half-way through publishing it would leave half a round-up on the
 * account. If one does fail to publish after all, what went out is still
 * written down, so that it is never sent a second time to finish the job.
 */
async function publishStory(spec, { userId, token, video, images }) {
  const ready = [];
  if (video) ready.push((await videoContainer(userId, token, video, { media_type: 'STORIES' })).id);
  if (images.length) console.log(`making ${images.length} story frame${images.length === 1 ? '' : 's'} ready…`);
  for (const [i, url] of images.entries()) {
    const frame = await graph(`${userId}/media`, {
      media_type: 'STORIES', image_url: url, access_token: token });
    await waitForContainer(frame.id, token);
    console.log(`  frame ${i + 1}/${images.length} ready`);
    ready.push(frame.id);
  }

  console.log(`publishing ${ready.length === 1 ? 'the story' : `${ready.length} stories, in order`}…`);
  const out = [];
  let failure = null;
  for (const [i, creation] of ready.entries()) {
    try {
      const published = await graph(`${userId}/media_publish`, { creation_id: creation, access_token: token });
      out.push(published.id);
      console.log(`  ${i + 1}/${ready.length} is out — media id ${published.id}`);
      // A moment between them, so that they are in the order they were sent.
      if (i < ready.length - 1) await wait(1500);
    } catch (e) { failure = e; break; }
  }
  if (!out.length) throw failure;

  let permalink = null;
  try {
    const meta = await graph(out[0], { fields: 'permalink', access_token: token }, 'GET');
    permalink = meta.permalink || null;
    if (permalink) console.log(permalink);
  } catch (e) { console.warn(`could not read the permalink: ${e.message}`); }

  await recordPublished({
    mediaId: out[0], permalink, caption: '', images: spec.urls, kind: spec.kind,
    as: 'story', frames: out.length, of: ready.length, mediaIds: out,
    post: spec.id || null, section: spec.section || null, corrects: null,
    postedAt: new Date().toISOString(),
  });
  if (failure) throw new Error(`${out.length} of ${ready.length} frames are on Instagram and the rest are not`
    + ` — they are recorded as out, so they are not sent twice: ${failure.message}`);
  return { mediaId: out[0], permalink };
}

/* The site's copy of a file pinned to a commit — its address, if it is the
   same file, and null if it is not there, is different, or cannot be told. */
async function sameFileOnTheSite(rawUrl) {
  const m = String(rawUrl).match(
    /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/[0-9a-f]{40}\/(.+)$/i);
  if (!m) return null;
  const site = `https://${m[1].toLowerCase()}.github.io/${m[2]}/${m[3]}`;
  try {
    const { createHash } = await import('node:crypto');
    const sum = async url => {
      const r = await fetch(url);
      if (!r.ok) return null;
      return { type: r.headers.get('content-type') || '',
               hash: createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex') };
    };
    const [pinned, onSite] = await Promise.all([sum(rawUrl), sum(site)]);
    if (!pinned || !onSite || pinned.hash !== onSite.hash) return null;
    return /^video\//.test(onSite.type) ? site : null;
  } catch { return null; }
}

/* Descriptions for blind readers, one per image in slide order. Read from a
   file rather than argv: this text is long, contains quotation marks and em
   dashes, and has no business passing through a shell. */
async function loadAlts(file, expected) {
  if (!file) return [];
  let alts = [];
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8'));
    if (Array.isArray(parsed)) alts = parsed.map(a => String(a || ''));
  } catch (e) {
    // Never fail a post over this, but never let it pass unnoticed either.
    console.warn(`WARNING: could not read alt text from ${file}: ${e.message}`);
  }
  if (alts.length && alts.length !== expected)
    console.warn(`WARNING: ${alts.length} descriptions for ${expected} images`
      + ' — some slides will publish without one.');
  return alts;
}

async function loadCaption(file, fallback = '') {
  const text = file ? await readFile(file, 'utf8') : fallback;
  return text.trim().slice(0, 2200);                // Instagram's caption limit
}

/* Publish exactly one post: a carousel, a single image, or a reel. */
async function publishOne(spec, { userId, token, dryRun }) {
  const { id, kind, urls, caption, alts = [], commentOn, commentText, section, cover, ai = false } = spec;
  const asStory = spec.as === 'story';
  // A story's reel, or the round-up's video: both are one file, and a Reel
  // to Instagram.
  const moving = kind === 'reel' || kind === 'video';
  const video = moving ? urls[0] : null;
  const images = moving ? [] : urls;

  if (dryRun && asStory) {
    console.log('DRY RUN — nothing will be posted');
    console.log(video ? `a story, one video: ${video}` : `${images.length} story frames, in order:`);
    for (const i of images) console.log('  ' + i);
    console.log('  no caption and no description — Instagram takes neither on a story');
    return null;
  }
  if (dryRun) {
    console.log('DRY RUN — nothing will be posted');
    if (video) {
      console.log(`${kind === 'video' ? 'video' : 'reel'}: ${video}`);
      console.log('  no description — Instagram accepts none on a reel;'
        + ' the headlines are in the caption below');
    }
    if (images.length) console.log(images.length > 1 ? `carousel of ${images.length}:` : 'image:');
    for (const [n, i] of images.entries()) {
      console.log('  ' + i);
      console.log('    alt: ' + (alts[n] || '(none — this slide would publish without a description)'));
    }
    console.log('caption:\n' + caption);
    if (ALSO_ON_FACEBOOK && whatGoes(spec).kind)
      console.log(`and then the same on the Facebook Page linked to the account (${whatGoes(spec).kind}), if the credential may post there`);
    if (ALSO_ON_THREADS && whatGoesToThreads(spec).kind)
      console.log(`and then the same on Threads (${whatGoesToThreads(spec).kind}), if there is a key for it`);
    return null;
  }

  // Instagram fetches these itself, so check every one is reachable before
  // starting — a carousel that fails on its last child wastes the rest.
  for (const url of images)
    if (await reachable(url) === null)
      throw new Error(`this image is not publicly reachable: ${url}`);

  if (asStory) return publishStory(spec, { userId, token, video, images });

  let container;
  if (video) {
    container = await publishReel(userId, token, { video, cover, caption, ai });
  } else if (images.length === 1) {
    console.log('creating media container…');
    container = await graph(`${userId}/media`, {
      image_url: images[0], caption, access_token: token,
      // Accessibility. Meta added alt_text to image containers in March 2025;
      // it is set when the container is created, not at publish time.
      ...(alts[0] ? { alt_text: alts[0].slice(0, 1000) } : {}),
    });
    console.log(`container ${container.id} — waiting for it to be ready…`);
    await waitForContainer(container.id, token);
  } else {
    console.log(`creating ${images.length} carousel items…`);
    const children = [];
    for (const [i, url] of images.entries()) {
      // Each slide of a carousel carries its own description — a reader
      // swiping through gets the same per-card detail a sighted one does.
      const child = await graph(`${userId}/media`, {
        image_url: url, is_carousel_item: 'true', access_token: token,
        ...(alts[i] ? { alt_text: alts[i].slice(0, 1000) } : {}),
      });
      await waitForContainer(child.id, token);
      console.log(`  slide ${i + 1}/${images.length} ready`);
      children.push(child.id);
    }
    console.log('creating the carousel…');
    container = await graph(`${userId}/media`, {
      media_type: 'CAROUSEL', children: children.join(','), caption, access_token: token,
    });
    await waitForContainer(container.id, token);
  }

  console.log('publishing…');
  const published = await publishContainer(userId, container.id, token, caption);

  console.log(`published — media id ${published.id}`);

  // The permalink is what a correction has to point at, and what makes the
  // repo's record of what went out checkable by a person rather than only by
  // the API. Not worth failing a successful post over, though.
  let permalink = null;
  try {
    const meta = await graph(published.id, { fields: 'permalink', access_token: token }, 'GET');
    permalink = meta.permalink || null;
    if (permalink) console.log(permalink);
  } catch (e) {
    console.warn(`could not read the permalink: ${e.message}`);
  }

  await recordPublished({
    mediaId: published.id, permalink, caption,
    images: urls, kind,
    // The post, not just its section: a section is several posts now, and the
    // ledger has to attribute each media id to the story it is of.
    post: id || null,
    section: section || null, corrects: commentOn || null,
    postedAt: new Date().toISOString(),
  });

  // …and then the Facebook Page. After the receipt above, so that nothing
  // that happens there can lose it; and it throws nothing.
  await alsoOnFacebook(spec, { userId, token, mediaId: published.id });
  // …and then Threads, which is held to the same: after, and it throws
  // nothing.
  await alsoOnThreads(spec, { token, mediaId: published.id });

  // A correction is attached to the post it corrects, so anyone who finds the
  // wrong post finds the correction with it. A new post on its own reaches
  // today's readers and nobody who saw the original. This needs
  // instagram_manage_comments on top of the publishing permissions, so it is
  // best-effort: a correction that posted but could not be pinned to the
  // original is still a correction, and failing here would make it look as
  // though nothing was corrected at all.
  if (commentOn && commentText) {
    try {
      const r = await graph(`${commentOn}/comments`, { message: commentText, access_token: token });
      console.log(`comment ${r.id} added to the corrected post ${commentOn}`);
    } catch (e) {
      console.warn(`WARNING: could not comment on ${commentOn}: ${e.message}`);
      console.warn('The correction was posted. It is not pinned to the original;'
        + ' add the comment by hand, and check the token has instagram_manage_comments.');
    }
  }
  return { mediaId: published.id, permalink };
}

/* The text of a correction, read from a file for the same reason as the alt
   text: a person wrote it in a GitHub comment and it must not pass through a
   shell on its way here. */
async function correctionText() {
  const file = arg('comment-file');
  if (!file) return arg('comment');
  try { return (await readFile(file, 'utf8')).trim(); }
  catch (e) { console.warn(`could not read ${file}: ${e.message}`); return arg('comment'); }
}

/* One post, described by the command line. */
async function specFromArgv() {
  // Either one image, or several for a carousel. A carousel is the stronger
  // format for a daily roundup — a cover that earns the tap and a readable
  // card per story — so it is worth supporting properly rather than posting
  // three separate images.
  const images = (arg('images', '') || arg('image', ''))
    .split(',').map(s => s.trim()).filter(Boolean);
  const video = arg('video', '');

  if (!images.length && !video)
    throw new Error('--image <url>, --images <url,url,...> or --video <url> is required');
  if (images.length > 10) throw new Error('Instagram allows at most 10 images in a carousel');

  return {
    label: video ? 'reel' : 'post',
    kind: video ? 'reel' : (images.length > 1 ? 'carousel' : 'image'),
    urls: video ? [video] : images,
    caption: await loadCaption(arg('caption-file'), arg('caption', '')),
    alts: await loadAlts(arg('alt-file'), images.length),
    commentOn: arg('comment-on', ''),
    commentText: await correctionText(),
    section: arg('section', null),
    cover: arg('cover', ''),
  };
}

/* Every post an approval asked for, in the order it asked. Written by
   `dv.mjs plan`, which is where the decision was made — this only carries it
   out, so a disagreement between what the owner approved and what goes out
   can only come from one place. */
async function specsFromPlan(file) {
  const decided = JSON.parse(await readFile(file, 'utf8'));
  const posts = decided.posts || [];
  if (!posts.length) throw new Error(`${file} names no posts`);
  const out = [];
  for (const p of posts) {
    if (p.kind === 'carousel' && p.urls.length > 10)
      throw new Error(`${p.label} has ${p.urls.length} slides; Instagram takes 10`);
    out.push({
      id: p.id, label: p.label, kind: p.kind, urls: p.urls, section: p.section,
      caption: await loadCaption(p.caption),
      // A reel gets none, and must not look as though it did.
      alts: (p.kind === 'reel' || p.kind === 'video') ? [] : await loadAlts(p.alts, p.urls.length),
      commentOn: p.commentOn || '',
      // The correction text travels with the plan, not as a flag on the
      // command line: it is written by a person in a GitHub comment.
      commentText: p.commentFile ? (await readFile(p.commentFile, 'utf8')).trim() : '',
      cover: p.cover || '',
      // Where it goes, when that is not the feed.
      as: p.as || '',
      // A voice made by a model: Instagram's AI label (publishReel).
      ai: p.ai === true,
    });
  }
  return out;
}

async function main() {
  const dryRun = FLAG('dry-run');
  const planFile = arg('plan');
  const specs = planFile ? await specsFromPlan(planFile) : [await specFromArgv()];

  let userId = null, token = null;
  if (!dryRun) {
    userId = process.env.IG_USER_ID;
    token  = process.env.IG_ACCESS_TOKEN;
    if (!userId || !token)
      throw new Error('IG_USER_ID and IG_ACCESS_TOKEN must be set — see automation/README.md');
  }

  /* The time each post was given, when it was given one.
   *
   * An approval is "post at its time" — one an hour — and the run posts
   * one post a turn. The
   * times are decided elsewhere (lib/timing.mjs) and handed in; all this
   * does is not post a thing before its time. On a dry run nothing waits. */
  const scheduleFile = arg('schedule');
  const dueOf = new Map();
  if (scheduleFile) {
    try {
      for (const p of (JSON.parse(await readFile(scheduleFile, 'utf8')).posts || []))
        dueOf.set(p.id, p.due);
    } catch (e) { throw new Error(`could not read the schedule ${scheduleFile}: ${e.message}`); }
  }

  // One Instagram post at a time, in the order asked for. A failure part-way
  // through stops the rest: half a morning posted is recoverable, but
  // carrying on past an error is how the same post goes out twice.
  for (const [i, spec] of specs.entries()) {
    if (specs.length > 1) console.log(`\n── ${i + 1}/${specs.length}  ${spec.label} ──`);
    const due = dueOf.get(spec.id);
    if (due && !dryRun && Date.parse(due) > Date.now()) await sleepUntil(due);
    await publishOne(spec, { userId, token, dryRun });
  }
}

/* Append to work/published.json — what Instagram gave back, which dv.mjs
   record folds into data/ledger.json, the repo's permanent record. It goes
   under work/ because it is a receipt for this run, not something to commit:
   the ledger is the committed thing. */
async function recordPublished(entry) {
  const path = arg('record', 'work/published.json');
  let all = [];
  try { all = JSON.parse(await readFile(path, 'utf8')); } catch { /* first post */ }
  if (!Array.isArray(all)) all = [];
  all.push(entry);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(all, null, 2) + '\n', 'utf8');
  console.log(`recorded in ${path}`);
}

/* Add to the receipt of a post that has gone out — what the Facebook Page
   gave back for it. The receipt is found by Instagram's media id. */
async function amendPublished(mediaId, more) {
  const path = arg('record', 'work/published.json');
  let all = [];
  try { all = JSON.parse(await readFile(path, 'utf8')); } catch { return; }
  const entry = Array.isArray(all) ? all.find(e => e.mediaId === mediaId) : null;
  if (!entry) return;
  Object.assign(entry, more);
  await writeFile(path, JSON.stringify(all, null, 2) + '\n', 'utf8');
}

main().catch(err => { console.error('publish failed:', err.message); process.exit(1); });
