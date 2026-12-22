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

import { readFile, writeFile, mkdir, stat, rm, readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { attachPost, saveInPlace, validate, load, dirFor } from './lib/edition.mjs';
import { find, whyNot } from './lib/revise.mjs';
import { askX } from './lib/embed.mjs';
import { whoseIs } from './lib/footage.mjs';
import { pickClip, pickFile, postNumber, boxFor, frameQuery, linesAt, clipArgs, fullArgs, coverArgs, clipCaption, creditFor,
         reelSlot, clipFilesOf, whyNotThisClip, hideAreas, storyForPost, closestStories, CLIP_MIN, CLIP_MAX, factsAt, MOST_FACTS } from './lib/clip.mjs';
import { keyWords } from './lib/select.mjs';
import { moreLinesOf } from './lib/compose.mjs';
import { readJson } from './lib/store.mjs';
import { serve, renderUrl } from './render.mjs';
import { coverTitle, coverPicture, dress } from './lib/covers.mjs';
import { smallCover } from './lib/small.mjs';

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
                                        check = () => null, fetchImpl, hide = [], mark = false, lines = [], look = 'full',
                                        voice = null, cardTimes = null, credit = null } = {}) {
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

  /* The full-screen look, which the owner chose of four (2026-12-13):
     the frame over the blurred film, each of the story's cards alone to
     fade in at its time (clip-frame.html, linesAt), and the signature the
     Reel closes on (lib/clip.mjs, fullArgs). `look: 'paper'` is the frame
     of before: the film on paper, the lines under the headline. */
  const box = boxFor(film.w, film.h, { look });
  const said = [...new Set((lines || []).map(l => String(l || '').trim()).filter(Boolean))].slice(0, look === 'full' ? MOST_FACTS : 3);
  let shown = 0, args = null;
  const { server, port } = await serve(root);
  try {
    const draw = async (opts, file) => {
      const q = frameQuery({ headline, kicker, credit: credit ?? creditFor(by), box, lines: said, track: true, ...opts });
      let drawn = null;
      // The fonts are fetched; a frame in a fallback face is drawn again.
      for (let tries = 0; tries < 3; tries++) {
        drawn = await renderUrl(`http://127.0.0.1:${port}/automation/clip-frame.html?${q}`, 7 + tries, { quality: 0 });
        if (drawn.fontsOk !== false) break;
      }
      if (drawn.jsErrors?.length) throw new Error(`the frame did not draw cleanly: ${drawn.jsErrors[0]}`);
      if (drawn.dims.w !== 1080 || drawn.dims.h !== 1920) throw new Error(`the frame is ${drawn.dims.w}×${drawn.dims.h}`);
      if (file) await writeFile(file, drawn.bytes);
      return drawn;
    };
    if (look === 'full') {
      const base = join(work, `${name}-frame.png`), closing = join(work, `${name}-closing.png`);
      const drawn = await draw({ look, upto: 0 }, base);
      // One fact at a time, as many as the film has time for (factsAt).
      /* A reporter's Reel (automation/reporter.mjs) puts each sentence up
         while it is spoken: its times are the voice's own. */
      const fits = Math.min(said.length, Math.max(0, Number(drawn.info?.lines) || 0));
      const times = cardTimes ? cardTimes.slice(0, fits) : factsAt(film.seconds, fits);
      shown = times.length;
      const cards = [];
      for (let k = 0; k < shown; k++) {
        const f = join(work, `${name}-card-${k}.png`);
        await draw({ look, only: k }, f);
        cards.push({ file: f, at: times[k].at, until: times[k].until });
      }
      await draw({ look, end: true }, closing);
      /* No light drifting under it and no line under the film: "Let it be
         video and the news" (the owner, 2026-12-15). */
      // A picture from the middle of the clip, for under the picture it ends on.
      const still = join(work, `${name}-still.jpg`);
      run('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(Math.round(film.seconds * 50) / 100), '-i', raw, '-frames:v', '1', '-q:v', '3', still]);
      args = fullArgs({ base, cards, closing, still, clip: raw, box, seconds: film.seconds, out: join(root, out), sound: film.sound, hide, mark, voice: voice ? join(root, voice) : null });
    } else {
      // The frame, once with all the story's lines that fit and then once for
      // each moment a line comes up: the headline alone, then a line more.
      const frames = [];
      const whole = join(work, `${name}-frame-all.png`);
      const all = await draw({ upto: null }, whole);
      shown = Math.min(said.length, Math.max(0, Number(all.info?.lines) || 0));
      const times = linesAt(film.seconds, shown);
      if (!shown) frames.push({ file: whole, at: 0 });
      else {
        const first = join(work, `${name}-frame-0.png`);
        await draw({ upto: 0 }, first);
        frames.push({ file: first, at: 0 });
        for (let k = 1; k < shown; k++) {
          const f = join(work, `${name}-frame-${k}.png`);
          await draw({ upto: k }, f);
          frames.push({ file: f, at: times[k - 1] });
        }
        frames.push({ file: whole, at: times[shown - 1] });
      }
      args = clipArgs({ frames, clip: raw, box, seconds: film.seconds, out: join(root, out), sound: film.sound, hide, mark, fill: true });
    }
  } finally { server.close(); }

  await mkdir(dirname(join(root, out)), { recursive: true });
  run('ffmpeg', args);
  const made = measure(join(root, out));
  if (!made || made.w !== 1080 || made.h !== 1920) throw new Error('the Reel did not come out 1080×1920');
  const size = (await stat(join(root, out))).size;
  if (size > MOST_OUT) { await rm(join(root, out), { force: true }); return { why: `the Reel came out at ${Math.round(size / 1048576)} MB — too large to keep` }; }
  run('ffmpeg', coverArgs({ film: join(root, out), seconds: made.seconds, out: join(root, cover) }));
  return { by, seconds: made.seconds, bytes: size, clip: film, lines: shown };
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

  // A clip handed over — a post on X the owner shared by its link — or one
  // of those the story's newsrooms set into their reports.
  const pick = ask.clip ? { clip: ask.clip, at: null } : pickClip(story, ask.which ?? null);
  if (pick.why) return no(pick.why);
  /* Which of the post's Reels it is (lib/clip.mjs, reelSlot): the same clip
     again is made in its own place, another is a Reel beside it. */
  const slot = reelSlot(section.posts, post.id, pick.clip.url);
  if (slot.why) return no(slot.why);
  const clipId = slot.id;
  if ((posted || []).some(r => r.edition === id && r.post === clipId)) return no(`that Reel of ${post.id} (${clipId}) has already gone out`);
  if ((held || []).some(e => e?.edition === id && (e.posts || []).some(p => p.id === clipId)))
    return no(`that Reel of ${post.id} (${clipId}) is approved and lined up to go out as it is — stop it first, then ask again`);
  const hide = hideAreas(ask.hide), mark = ask.mark !== false;
  // Beside the cards of the post it was made from.
  const { out, cover } = clipFilesOf(dirname(post.files[0]), slot.n);
  const caption = `${dirname(post.caption)}/caption-${clipId}.txt`;
  const others = section.posts.filter(p => p.kind === 'video' && p.of === post.id && p.id !== clipId).map(p => p.id);
  const built = await buildReel(root, {
    number: clipFile ? null : postNumber(pick.clip.url), clipFile, by: pick.clip.by || '', name: clipId,
    headline: story.display || story.headline, kicker: story.category || section.label, out, cover, fetchImpl,
    // What the post's cards say: the story's own lines, a newsroom's each —
    // its second card's, then those of the cards after it, in that order.
    lines: [...(story.details || []), ...moreLinesOf(story).flat()],
    // Asked again now, of the post itself: a build that was not answered
    // did not know whose it was.
    check: ({ by, video, seconds }) => whyNotThisClip({ ...pick.clip, by, whose: whoseIs(by), video, seconds: seconds ?? pick.clip.seconds }),
    hide, mark,
  });
  if (built.why) return no(built.why);
  const by = built.by, made = { seconds: built.seconds, lines: built.lines || 0 };

  // Its cover, as every Reel's (lib/covers.mjs); a frame of the film where it cannot be drawn.
  let coverKey = null;
  try {
    coverKey = await dress(root, serve, { name: clipId, title: coverTitle(story), desk: story.category || section.label,
      picture: coverPicture({ clip: true }, story), film: join(root, out), cover: join(root, cover), net: !clipFile });
  } catch (err) { console.warn(`its cover was not drawn: ${err.message}`); }

  let words = '';
  try { words = await readFile(join(root, post.caption), 'utf8'); } catch { /* a post always has one; a Reel without is still a Reel */ }
  await writeFile(join(root, caption), clipCaption(words || (story.display || story.headline), by), 'utf8');

  attachPost(edition, section.id, {
    kind: 'video', id: clipId, of: post.id, story: post.story,
    files: [out], cover, poster: cover, small: smallCover(root, cover), caption, alts: '', coverKey, drawn: new Date(now).toISOString(),
    seconds: Math.round(made.seconds),
    // Whose it is and where it was: for the owner's screens and the record.
    clip: { on: 'x', by, url: pick.clip.url, made: new Date(now).toISOString(), ...(hide.length ? { hide } : {}), mark,
            // Found by searching X for the story's words (lib/xsearch.mjs), not
            // set into a report by a newsroom: said to the owner beside it.
            ...(pick.clip.found ? { found: pick.clip.found } : {}),
            ...(made.lines ? { lines: made.lines } : {}) },
  });
  // Not a change to the story's cards — an approval of those, written
  // before this, still stands — but the page must fetch the edition afresh.
  edition.revisedAt = new Date(now).toISOString();
  await saveInPlace(root, edition);
  const wrong = validate(await load(root, id));
  if (wrong.length) throw new Error(`the edition is not fit to offer after the change:\n  ${wrong.join('\n  ')}`);
  return { changed: true, edition: id, dir: dirFor(id), what: 'clip', post: ask.post, clip: clipId, seconds: Math.round(made.seconds),
    said: `a Reel is made from the clip${by ? ` by @${by}` : ''} — ${Math.round(made.seconds)} seconds, full screen, with the headline`
      + (made.lines ? ` and ${made.lines === 1 ? 'the story’s line coming up' : `${made.lines} of the story’s facts, one after another,`} as it plays` : '')
      + (hide.length ? `, ${hide.join(' and ')} blurred` : '') + (mark ? ', @dailyvolex on the film' : '') + ', the video and the news, ending on our picture. '
      + `It is in the list as \`${clipId}\`${others.length ? `, beside ${others.map(o => `\`${o}\``).join(' and ')}, which is kept` : ''}: `
      + 'watch it with the sound on, and approve it by that name if it is right' };
}

/* Today's other lists — the regular ones the app no longer shows, and any
   breaking story that has dropped off it — as what each still offers:
   posts that are neither withdrawn, gone out nor lined up. Not the
   round-up or a correction: they are not added to. `shown` are the ids
   the app shows, which are looked at already. */
export async function earlierToday(root, today, shown = [], { held = [], posted = [] } = {}) {
  const day = String(today?.regular?.id || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
  let names = [];
  try { names = await readdir(join(root, 'data/editions')); } catch { return []; }
  const out = [];
  for (const id of names.filter(n => n.startsWith(day) && !shown.includes(n)).sort()) {
    let e; try { e = await load(root, id); } catch { continue; }
    if (e.kind !== 'daily' && e.kind !== 'breaking') continue;
    for (const sec of e.sections || []) for (const p of sec.posts || []) {
      if (p.kind !== 'carousel') continue;
      const st = (sec.stories || []).find(x => (x.display || x.headline) === p.story && !x.withdrawn);
      if (!st || whyNot(e, p.id, { held, posted })) continue;
      out.push({ edition: e.id, post: p.id, headline: st.display || st.headline,
        titles: (st.framing?.versions || []).map(v => v.title).filter(Boolean) });
    }
  }
  return out;
}

/* A Reel from a post on X the owner shared by its link (`/reel <link>`).
 *
 * The post is asked of X: whose it is, what it says, whether it holds a
 * film, and how long. A news agency's or a newsroom's own footage is
 * refused, as from a story. Then the story it is for: the one the owner
 * named ("/reel <link> india-3"), or the story on offer whose headlines
 * share the most of the post's words — in the editions the owner's app
 * shows (data/today.json). None, and nothing is made: a post is not a
 * report, and the Reel goes under a newsroom's headline or not at all.
 * Then it is made exactly as from a story's own clip (makeClip).
 */
export async function reelFromLink(root, ask, { held = [], posted = [], clipFile = null, fetchImpl, now = Date.now(), text = null, find = null, carry = null } = {}) {
  const no = said => ({ changed: false, said, what: 'reel', post: ask.post || null });
  let by = '', words = text || '', video = true, seconds = null;
  if (!clipFile) {
    const a = await askX(ask.number, { ...(fetchImpl ? { fetchImpl } : {}), timeoutMs: 10_000 });
    // A refusal is an answer: the same link got it on 19 and 22 December, each time told to try again in a few minutes.
    if (!a.answered && /\b(?:401|403|451)\b/.test(a.why || '')) return no('X refuses to share that post (it may be marked sensitive or for adults only) — sending it again will not help; send another link to the same video');
    if (!a.answered) return no(`X did not answer for that post just now (${a.why}) — send it again in a few minutes`);
    by = a.by || ''; words = a.text || ''; video = a.video; seconds = a.seconds ?? null;
  }
  const clip = { on: 'x', by, url: ask.url, video, seconds, whose: whoseIs(by) };
  const why = clipFile ? null : whyNotThisClip(clip);
  if (why) return no(why);

  const onOffer = async () => {
    const today = await readJson(join(root, 'data/today.json'), {});
    const ids = [today.regular?.id, ...(today.breaking || []).map(b => b.id)].filter(Boolean);
    const editions = [];
    for (const id of ids) { try { editions.push(await load(root, id)); } catch { /* pruned */ } }
    const offered = editions.flatMap(e => (e.sections || []).flatMap(sec => (sec.posts || [])
      .filter(p => p.kind === 'carousel')
      .map(p => {
        const st = (sec.stories || []).find(x => (x.display || x.headline) === p.story && !x.withdrawn);
        return st ? { edition: e.id, post: p.id, headline: st.display || st.headline,
                      titles: (st.framing?.versions || []).map(v => v.title).filter(Boolean) } : null;
      }).filter(Boolean)));
    return { today, editions, offered };
  };
  let { today, editions, offered } = await onOffer();

  let target = null, found = null, carried = null;
  if (ask.post) {
    target = offered.find(o => o.post === ask.post && o.edition === today.regular?.id) || offered.find(o => o.post === ask.post);
    if (!target) return no(`there is no post ${ask.post} on offer in the list your app shows`);
  } else {
    target = storyForPost(words, offered, keyWords);
    /* None in the list the app shows: today's earlier lists, before the
       news is searched (2026-12-17 — the Kolkata fire was in the morning's
       list, not posted, when its film came at 9:26). A post there that has
       not gone out and is not lined up is carried into the list shown. */
    if (!target && carry && today.regular?.id) {
      const earlier = await earlierToday(root, today, editions.map(e => e.id), { held, posted });
      const hit = storyForPost(words, earlier, keyWords);
      if (hit) {
        carried = { ...(await carry(hit.edition, hit.post, today.regular.id)), was: hit.post };
        ({ today, editions, offered } = await onOffer());
        target = offered.find(o => o.edition === today.regular?.id && o.post === carried.post) || null;
      }
    }
    /* None on offer: the newsrooms are asked (lib/findstory.mjs, and
       automation/shortlist.mjs --find). A story two of them reported, that
       clears every rule an hour's news does, is added to the edition the
       app shows, with its cards — and the Reel is made under its headline. */
    if (!target && find && today.regular?.id) {
      found = await find(words, today.regular.id);
      if (found?.headline) {
        ({ today, editions, offered } = await onOffer());
        target = offered.find(o => o.edition === today.regular?.id && o.headline === found.headline) || null;
      }
    }
    if (!target) {
      // What the post says and what came closest, so the story can be
      // picked by its number rather than guessed at.
      const shown = String(words || '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
      const near = closestStories(words, offered, keyWords);
      return no('no story on offer is about this post yet — none of the headlines in your list shares enough of its words. '
        + (shown ? `The post${by ? ` by @${by}` : ''} says: “${shown.length > 160 ? shown.slice(0, 157) + '…' : shown}”. `
                 : `The post${by ? ` by @${by}` : ''} has no words to match — choose its story yourself. `)
        + (near.length ? `Closest on offer: ${near.map(o => `${o.post} “${o.headline}”`).join('; ')}. ` : '')
        // What the newsrooms were asked, and what came of it.
        + (found ? `The news was searched for it too${found.searched?.length ? ` (“${found.searched[0]}”)` : ''}: `
                   + `${found.headline ? 'its story was found but could not be added to your list' : found.why || 'nothing came back'}. ` : '')
        + 'If it is about one of them, choose that story in the Reels page (step 2) and send it again, or write “/reel <link> india-3”. '
        + (found ? 'If two newsrooms report it later, send the link again'
                 : 'If no newsroom has reported it yet, there is no headline to put under it — ask again when one is on offer'));
    }
  }
  const edition = editions.find(e => e.id === target.edition);
  const done = await makeClip(root, edition, { what: 'clip', post: target.post, clip, hide: ask.hide, mark: ask.mark },
    { held, posted, clipFile, fetchImpl, now });
  // Found in the news and added: said first, so the owner knows the story
  // is new in the list — and that it stays there whether or not a Reel came
  // of it, as a post of its own like any other.
  const added = found?.headline
    ? `the story was not on offer, so the news was searched — “${target.headline}”, reported by ${found.newsrooms || 2} newsrooms, `
      + `is added to your list as \`${target.post}\`, with its cards. `
    : carried ? `“${target.headline}” was in an earlier list today (\`${carried.was}\`, not posted), so it is carried into your list `
      + `as \`${target.post}\`, with its cards. ` : '';
  // Which earlier list it left, so the workflow publishes that one too.
  const from = carried ? { carriedFrom: carried.from } : {};
  if (added && !done.changed)
    return { changed: true, what: 'reel', edition: edition.id, post: target.post, ...(found?.headline ? { found: true } : from),
      said: `${added}No Reel was made of it: ${done.said}` };
  return { ...done, what: 'reel', edition: edition.id, post: target.post, ...(found?.headline ? { found: true } : from),
    said: !done.changed ? done.said
      : added ? `${added}${done.said.replace(/^a Reel is made/, 'A Reel is made')}`
      : done.said.replace(/^a Reel is made/, `a Reel is made for “${target.headline}”`) };
}
