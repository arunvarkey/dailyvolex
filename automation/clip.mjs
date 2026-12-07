/* Make a Reel from a clip that is going round — lib/clip.mjs says what can
 * be made and why not; this fetches, draws and saves.
 *
 * Called by automation/revise.mjs for the owner's "/clip india-3": it is a
 * request about one post on offer, asked and answered the way the others
 * are, by a workflow that holds no Instagram credential.
 *
 * What it does, in order: asks X's own embed for the post (lib/embed.mjs)
 * and takes the video's file; measures it; draws the frame — the headline
 * and who filmed it (clip-frame.html); has ffmpeg set the clip into the
 * frame, at its own speed and with its own sound; takes a still for the
 * cover; writes the caption; and records the Reel on the edition as a post
 * of its own, named for the post it was made from.
 *
 * IT CANNOT PUBLISH. It calls nothing that posts. What it makes is on offer
 * and nothing more: the owner watches it, and approves it by name or not.
 *
 * Never fails for a request that cannot be met ("that clip is a news
 * agency's"): it says so and changes nothing. It fails only when something
 * is broken.
 */

import { readFile, writeFile, mkdir, stat, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { attachPost, saveInPlace, validate, load, dirFor } from './lib/edition.mjs';
import { find } from './lib/revise.mjs';
import { askX } from './lib/embed.mjs';
import { whoseIs } from './lib/footage.mjs';
import { pickClip, pickFile, postNumber, boxFor, frameQuery, clipArgs, coverArgs, clipCaption, creditFor,
         clipIdOf, whyNotThisClip, CLIP_MIN, CLIP_MAX } from './lib/clip.mjs';
import { serve, renderUrl } from './render.mjs';

const MOST_BYTES = 80 * 1024 * 1024;        // of the clip as it is fetched
const MOST_OUT = 60 * 1024 * 1024;          // of the Reel as it is kept

const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (r.error) throw new Error(`${cmd} could not be run: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${cmd} failed: ${String(r.stderr || '').trim().split('\n').slice(-3).join(' | ')}`);
  return r.stdout;
};

/* What a file is: how long, how large, and whether it has sound. */
export function measure(file) {
  const j = JSON.parse(run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', file]));
  const v = (j.streams || []).find(s => s.codec_type === 'video');
  if (!v) return null;
  // A phone's film is often stored on its side and marked to be turned.
  const turned = Math.abs(Number(v.tags?.rotate || (v.side_data_list || []).find(d => d.rotation != null)?.rotation || 0)) % 180 === 90;
  const seconds = Number(j.format?.duration || v.duration || 0);
  return { w: turned ? v.height : v.width, h: turned ? v.width : v.height, seconds: Math.round(seconds * 10) / 10,
           sound: (j.streams || []).some(s => s.codec_type === 'audio') };
}

async function fetchFile(url, to, { fetchImpl = fetch, timeoutMs = 90_000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { signal: ctrl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; newsreader)' } });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MOST_BYTES) throw new Error(`it is ${Math.round(bytes.length / 1048576)} MB`);
    if (bytes.length < 2000) throw new Error('what came back is not a film');
    await mkdir(dirname(to), { recursive: true });
    await writeFile(to, bytes);
    return bytes.length;
  } finally { clearTimeout(timer); }
}

/* The Reel itself: the clip fetched (or handed over), measured, set into
 * the frame, and a still taken. Nothing here knows about an edition or an
 * offer — automation/probe-clip.mjs makes a trial with it that is neither.
 *
 *   number    the post's number on X — asked of X's embed — or
 *   clipFile  a film already on disk (the tests)
 *   check     ({ by, video, seconds }) → why not, or null: asked once X has
 *             said whose the post is and what is in it
 *   out, cover  where the film and its still go, from `root`
 *
 * Returns { by, seconds } or { why }.
 */
export async function buildReel(root, { number = null, clipFile = null, by = '', headline, kicker, out, cover, name = 'clip',
                                        check = () => null, fetchImpl } = {}) {
  const work = join(root, 'work', 'clip');
  const raw = join(work, `${name}-in.mp4`);
  if (clipFile) {
    await mkdir(work, { recursive: true });
    await writeFile(raw, await readFile(join(root, clipFile)));
  } else {
    if (!number) return { why: 'that clip’s address has no post number in it' };
    const a = await askX(number, { ...(fetchImpl ? { fetchImpl } : {}), timeoutMs: 10_000 });
    if (!a.answered) return { why: `X did not answer for that post just now (${a.why}) — ask again in a few minutes` };
    by = a.by || by;
    const why = check({ by, video: a.video, seconds: a.seconds });
    if (why) return { why };
    const file = pickFile(a.files);
    if (!file) return { why: 'that post’s video cannot be had as a file' };
    try { await fetchFile(file.url, raw, { ...(fetchImpl ? { fetchImpl } : {}) }); }
    catch (err) { return { why: `the clip could not be fetched (${String(err?.message || err).slice(0, 80)}) — ask again in a few minutes` }; }
  }

  const film = measure(raw);
  if (!film || !film.w || !film.h) return { why: 'what came back is not a film that can be read' };
  if (film.seconds > CLIP_MAX) return { why: `that clip runs ${Math.round(film.seconds)} seconds — a Reel is ${CLIP_MAX} at most, and a clip is not cut to fit` };
  if (film.seconds < CLIP_MIN) return { why: `that clip runs ${film.seconds} seconds — a Reel is ${CLIP_MIN} at least` };

  const box = boxFor(film.w, film.h);
  const frame = join(work, `${name}-frame.png`);
  const { server, port } = await serve(root);
  try {
    const q = frameQuery({ headline, kicker, credit: creditFor(by), box });
    let drawn = null;
    // The fonts are fetched; a frame in a fallback face is drawn again.
    for (let tries = 0; tries < 3; tries++) {
      drawn = await renderUrl(`http://127.0.0.1:${port}/automation/clip-frame.html?${q}`, 7 + tries, { quality: 0 });
      if (drawn.fontsOk !== false) break;
    }
    if (drawn.jsErrors?.length) throw new Error(`the frame did not draw cleanly: ${drawn.jsErrors[0]}`);
    if (drawn.dims.w !== 1080 || drawn.dims.h !== 1920) throw new Error(`the frame is ${drawn.dims.w}×${drawn.dims.h}`);
    await writeFile(frame, drawn.bytes);
  } finally { server.close(); }

  await mkdir(dirname(join(root, out)), { recursive: true });
  run('ffmpeg', clipArgs({ frame, clip: raw, box, seconds: film.seconds, out: join(root, out), sound: film.sound }));
  const made = measure(join(root, out));
  if (!made || made.w !== 1080 || made.h !== 1920) throw new Error('the Reel did not come out 1080×1920');
  const size = (await stat(join(root, out))).size;
  if (size > MOST_OUT) { await rm(join(root, out), { force: true }); return { why: `the Reel came out at ${Math.round(size / 1048576)} MB — too large to keep` }; }
  run('ffmpeg', coverArgs({ film: join(root, out), seconds: made.seconds, out: join(root, cover) }));
  return { by, seconds: made.seconds, bytes: size, clip: film };
}

/* `ask` is what lib/revise.mjs made of the owner's words: { what: 'clip',
 * post, which }. `clipFile` is a film already on disk, for a run with no
 * network (the tests): X is not asked and nothing is fetched.
 *
 * Returns the answer: { changed, said, … }.
 */
export async function makeClip(root, edition, ask, { held = [], posted = [], clipFile = null, fetchImpl, now = Date.now() } = {}) {
  const id = edition.id;
  const no = said => ({ changed: false, said, edition: id, what: 'clip', post: ask.post });
  if (edition.kind === 'correction') return no('a correction says one thing and has no Reel');
  if (edition.kind === 'roundup') return no('the round-up has its own video');
  const at = find(edition, ask.post);
  if (!at) return no(`there is no post ${ask.post} on offer in ${id}`);
  const { section, post, story } = at;
  const clipId = clipIdOf(post.id);
  if ((posted || []).some(r => r.edition === id && r.post === clipId)) return no(`the Reel for ${post.id} has already gone out`);
  if ((held || []).some(e => e?.edition === id && (e.posts || []).some(p => p.id === clipId)))
    return no(`the Reel for ${post.id} is approved and lined up to go out as it is — stop it first, then ask again`);

  const pick = pickClip(story, ask.which ?? null);
  if (pick.why) return no(pick.why);
  // Beside the cards of the post it was made from.
  const folder = dirname(post.files[0]);
  const out = `${folder}/clip.mp4`, cover = `${folder}/clip-cover.jpg`;
  const caption = `${dirname(post.caption)}/caption-${clipId}.txt`;
  const built = await buildReel(root, {
    number: clipFile ? null : postNumber(pick.clip.url), clipFile, by: pick.clip.by || '', name: clipId,
    headline: story.display || story.headline, kicker: story.category || section.label, out, cover, fetchImpl,
    // Asked again now, of the post itself: a build that was not answered
    // did not know whose it was.
    check: ({ by, video, seconds }) => whyNotThisClip({ ...pick.clip, by, whose: whoseIs(by), video, seconds: seconds ?? pick.clip.seconds }),
  });
  if (built.why) return no(built.why);
  const by = built.by, made = { seconds: built.seconds };

  let words = '';
  try { words = await readFile(join(root, post.caption), 'utf8'); } catch { /* a post always has one; a Reel without is still a Reel */ }
  await writeFile(join(root, caption), clipCaption(words || (story.display || story.headline), by), 'utf8');

  attachPost(edition, section.id, {
    kind: 'video', id: clipId, of: post.id, story: post.story,
    files: [out], cover, poster: cover, caption, alts: '',
    seconds: Math.round(made.seconds),
    // Whose it is and where it was: for the owner's screens and the record.
    clip: { on: 'x', by, url: pick.clip.url, made: new Date(now).toISOString() },
  });
  // Not a change to the story's cards — an approval of those, written
  // before this, still stands — but the page must fetch the edition afresh.
  edition.revisedAt = new Date(now).toISOString();
  await saveInPlace(root, edition);
  const wrong = validate(await load(root, id));
  if (wrong.length) throw new Error(`the edition is not fit to offer after the change:\n  ${wrong.join('\n  ')}`);
  return { changed: true, edition: id, dir: dirFor(id), what: 'clip', post: ask.post, clip: clipId, seconds: Math.round(made.seconds),
    said: `a Reel is made from the clip${by ? ` by @${by}` : ''} — ${Math.round(made.seconds)} seconds, with the headline under it. `
      + `It is in the list as \`${clipId}\`: watch it with the sound on, and approve it by that name if it is right` };
}
