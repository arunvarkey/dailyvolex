/* A Reel made from a clip that is going round — at the owner's word.
 *
 * lib/footage.mjs finds the posts a story's newsrooms set into their
 * reports, and the owner sees them beside the story. This is the next
 * thing: one of those clips, chosen by the owner, with the story's headline
 * under it and the name of whoever filmed it, offered as a Reel through the
 * same approval as every other post.
 *
 * WHAT IS ON IT. The clip itself, whole and as it was posted — not cut,
 * not slowed, no voice put over it. The headline, which is a newsroom's.
 * And who filmed it: "Video: @handle on X". That line is the one thing on
 * any card this channel writes itself, and it is a name and a place, not a
 * sentence about the news.
 *
 * WHAT IT WILL NOT TAKE.
 *   A news agency's footage, or a newsroom's own. It could not go out
 *     without their name on it, and nothing this channel publishes names
 *     one; and it is the footage a page is struck for carrying.
 *   A clip on Instagram or TikTok: there is no way to ask for one.
 *   A clip longer than ninety seconds or shorter than three: what the
 *     platform takes as a Reel. It is not trimmed to fit — a cut is an
 *     edit of somebody's film.
 *
 * WHAT IT IS, IN AN EDITION. A post of its own — `video`, named for the
 * post it was made from ("india-3-clip") and carrying `of: "india-3"` — so
 * that it is approved by name and only by name, goes when its story is
 * withdrawn (lib/edition.mjs), and is recorded as itself: a Reel going out
 * does not say the story's cards have.
 *
 * TWO OF ONE STORY. On 2026-12-15 the owner sent two posts on X of the same
 * protest and asked for a Reel of both. The second was made in the first
 * one's place, and the first was lost. A Reel is now known by the clip it
 * was made from: the same clip asked for again is made again in its place;
 * another clip is a second Reel beside it ("india-3-clip-2", its film
 * clip-2.mp4), up to MOST_REELS. Past that it is refused, saying which to
 * take off — nothing the owner has watched is replaced unasked.
 *
 * Pure. What to make and how, or why not; automation/clip.mjs does it.
 */
import { pageOf } from './better.mjs';

export const CLIP_MIN = 3;
export const CLIP_MAX = 90;
export const FRAME = { w: 1080, h: 1920 };
export const MOST_REELS = 2;

export const clipIdOf = (postId, n = 1) => n > 1 ? `${postId}-clip-${n}` : `${postId}-clip`;
// "india-3-clip", "india-3-clip-2": a Reel's own name, not its story's.
export const isClipId = id => /^[a-z]+-\d+-clip(?:-\d+)?$/i.test(String(id || ''));
// Where its film and cover are, beside the cards of the post it was made from.
export const clipFilesOf = (folder, n = 1) => n > 1
  ? { out: `${folder}/clip-${n}.mp4`, cover: `${folder}/clip-${n}-cover.jpg` }
  : { out: `${folder}/clip.mp4`, cover: `${folder}/clip-cover.jpg` };

/* One clip, however its link was written: a post on X by its number (the
   name in the address can be anyone's, and x.com and twitter.com are one). */
export function sameClip(a, b) {
  const na = postNumber(a), nb = postNumber(b);
  if (na || nb) return na === nb;
  const plain = u => { const [at, id] = pageOf(u).split('?'); return at.replace(/\/+$/, '').toLowerCase() + (id ? `?${id}` : ''); };   // two films on YouTube differ only after the ?
  return !!plain(a) && plain(a) === plain(b);
}

/* Which Reel of a post a new one from `url` is: { n, id } — the one made
   from the same clip, made again in its place, or the first number free —
   or { why } when the post has its most already. `posts` is the section's. */
export function reelSlot(posts, postId, url) {
  const reels = (posts || []).filter(p => p?.kind === 'video' && p.of === postId);
  const same = reels.find(p => sameClip(p.clip?.url, url));
  const numberOf = id => Number(/-clip-(\d+)$/.exec(id)?.[1] || 1);
  if (same) return { n: numberOf(same.id), id: same.id, again: true };
  if (reels.length >= MOST_REELS) {
    const ids = reels.map(p => p.id);
    return { why: `${postId} has ${MOST_REELS === 2 ? 'two' : MOST_REELS} Reels already (${ids.join(', ')}) — `
      + `take one off with “/remove ${ids[ids.length - 1]}” and send it again` };
  }
  const taken = new Set(reels.map(p => numberOf(p.id)));
  let n = 1;
  while (taken.has(n)) n++;
  return { n, id: clipIdOf(postId, n), again: false };
}

const PLACE = { x: 'X', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };

/* Why this clip cannot be made into a Reel, or null. */
export function whyNotThisClip(clip) {
  if (!clip) return 'there is no such clip';
  if (clip.whose === 'agency')
    return 'that clip is a news agency’s footage — it could not go out without the agency’s name on it, and nothing this channel publishes names one';
  if (clip.whose === 'newsroom')
    return 'that clip is a newsroom’s own footage — it could not go out without the newsroom’s name on it, and nothing this channel publishes names one';
  if (clip.on !== 'x') return `only a clip on X can be fetched so far — this one is on ${PLACE[clip.on] || clip.on}`;
  if (clip.video === false) return 'that post has no video in it';
  if (Number.isFinite(clip.seconds) && clip.seconds > CLIP_MAX)
    return `that clip runs ${clip.seconds} seconds — a Reel is ${CLIP_MAX} at most, and a clip is not cut to fit`;
  if (Number.isFinite(clip.seconds) && clip.seconds < CLIP_MIN)
    return `that clip runs ${clip.seconds} seconds — a Reel is ${CLIP_MIN} at least`;
  return null;
}

/* Which of a story's clips to make the Reel from.
 *
 *   which   the clip's place in the story's list, from 1 — what the app's
 *           button says — or null for the first that can be used
 *
 * Returns { clip, at } or { why }.
 */
export function pickClip(story, which = null) {
  const footage = story?.footage || [];
  if (!footage.length) return { why: 'no clip was found going round for this story' };
  if (which != null) {
    const clip = footage[which - 1];
    if (!clip) return { why: `this story has ${footage.length} clip${footage.length === 1 ? '' : 's'} — there is no number ${which}` };
    const why = whyNotThisClip(clip);
    return why ? { why } : { clip, at: which };
  }
  const at = footage.findIndex(f => !whyNotThisClip(f));
  if (at >= 0) return { clip: footage[at], at: at + 1 };
  // None of them: say why of the one the owner is most likely looking at.
  return { why: whyNotThisClip(footage[0]) };
}

/* The post's number, from its address. */
export const postNumber = url => /\/status(?:es)?\/(\d{6,25})/.exec(String(url || ''))?.[1] || null;

/* The file to take, of those a post offers: the best that is no larger
   than a phone shows. `files` is [{ url, bitrate, w, h }]. */
export function pickFile(files, { most = 1280 } = {}) {
  const all = (files || []).filter(f => f?.url).map(f => ({ ...f, side: Math.max(f.w || 0, f.h || 0) }))
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
  if (!all.length) return null;
  return all.find(f => f.side && f.side <= most) || all[all.length - 1];
}

/* Where the clip sits on the frame. Wide and square clips fill the width;
   tall ones are as tall as leaves room for the headline, and centred. Even
   numbers throughout — the film is 4:2:0. */
const even = n => Math.max(2, Math.round(n / 2) * 2);
export const CLIP_TOP = 230;
/* Not taller than leaves the headline clear of the foot of the screen,
   where a Reel's own caption and buttons are drawn over it. */
export const TALLEST = 900;
/* In the full-screen look (the owner's choice, 2026-12-13) the film sits
   lower, under the signature and the headline, and a tall one is shorter,
   to leave the story's facts room under it. In the signature (design 1,
   2026-12-14) it is set in a lit border, so it is not quite the phone's
   width: FULL_WIDEST, with the light round it. */
export const FULL_TOP = 640;
export const FULL_TALLEST = 640;
/* "I think we are wasting space with this design. Let it be video and the
   news" (the owner, 2026-12-15). No border, no light round the film: a wide
   film is the screen's whole width, under the headline, the facts under it;
   an upright one — a phone held upright, as most posts on X are — is the
   whole screen, and the headline and the facts lie over it, as a news
   film's words do (`over`). */
export const FULL_WIDEST = 1080;
export const UPRIGHT_BELOW = 0.8;     // narrower than 4:5 is upright
export function boxFor(w, h, { look = 'paper' } = {}) {
  const full = look === 'full', widest = full ? FULL_WIDEST : FRAME.w;
  const ar = (Number(w) || 16) / (Number(h) || 9);
  if (full && ar < UPRIGHT_BELOW) {
    let bw = FRAME.w, bh = even(FRAME.w / ar);
    if (bh > FRAME.h) { bh = FRAME.h; bw = even(FRAME.h * ar); }
    return { x: Math.floor((FRAME.w - bw) / 4) * 2, y: Math.floor((FRAME.h - bh) / 4) * 2, w: bw, h: bh, over: true };
  }
  const tallest = full ? FULL_TALLEST : TALLEST;
  let bw = widest, bh = even(widest / ar);
  if (bh > tallest) { bh = tallest; bw = even(tallest * ar); }
  bw = Math.min(bw, widest);
  return { x: Math.floor((FRAME.w - bw) / 4) * 2, y: full ? FULL_TOP : CLIP_TOP, w: bw, h: bh };
}

/* The address of the frame to draw under and around it (clip-frame.html):
   the headline, who filmed it, and the story's own lines — the ones on the
   post's second card — of which `upto` are shown; `track` draws the rule
   under the film as a track the film fills as it plays. */
export function frameQuery({ headline, kicker, credit, box, lines = [], upto = null, track = false, look = null, only = null, end = false, layer = null }) {
  const q = new URLSearchParams({ headline: headline || '', kicker: kicker || '', credit: credit || '',
    x: String(box.x), y: String(box.y), w: String(box.w), h: String(box.h) });
  if (box.over) q.set('over', '1');
  for (const l of (lines || []).filter(Boolean).slice(0, look === 'full' ? MOST_FACTS : 3)) q.append('line', String(l));
  if (upto !== null && upto !== undefined) q.set('upto', String(upto));
  if (track) q.set('track', '1');
  // The full-screen look: one fact's card alone (`only`), the picture the
  // Reel ends on (`end`), or the light or the line under the film alone
  // (`layer`: 'sweep', 'track'), each for ffmpeg to move.
  if (look) q.set('look', look);
  if (only !== null && only !== undefined) q.set('only', String(only));
  if (end) q.set('end', '1');
  if (LAYERS.includes(layer)) q.set('layer', layer);
  return q.toString();
}

export const LAYERS = ['sweep', 'track'];

/* The full-screen look tells the story one fact at a time (the owner,
   2026-12-13, of a 77-second Reel that showed one line: "you need to add
   more news who he was why he was killed etc"): each of the story's lines
   alone under the film, long enough to be read — READ_SECONDS at least —
   and then the next in its place; the last stays to the end. As many as
   the film has time for, up to MOST_FACTS: a 10-second clip tells one, a
   30-second five, a long one eight. Each is { at, until } in seconds from
   the start; `until` is null for the last. */
export const MOST_FACTS = 8;
export const READ_SECONDS = 5;
export function factsAt(seconds, n) {
  const T = Math.max(CLIP_MIN, Number(seconds) || CLIP_MIN);
  const first = Math.min(1.5, T * 0.18);
  const k = Math.min(Math.max(0, Math.floor(n) || 0), MOST_FACTS, Math.max(1, Math.floor((T - first) / READ_SECONDS)));
  if (!k) return [];
  const span = (T - first) / k, r = x => Math.round(x * 10) / 10;
  return Array.from({ length: k }, (_, i) => ({ at: r(first + span * i), until: i === k - 1 ? null : r(first + span * (i + 1)) }));
}

/* When each of the story's lines comes up, as a newsroom's video story
   tells its facts (the owner, 2026-12-12: "it needs more about the story …
   like a media outlet story"): the first a moment after the film starts,
   the last no later than six tenths of the way through — so all of them
   are there for the rest of it, and on the screen of anyone who stops it —
   and never more than four seconds apart. In seconds from the start. */
export function linesAt(seconds, n) {
  const T = Math.max(CLIP_MIN, Number(seconds) || CLIP_MIN), k = Math.max(0, Math.floor(n) || 0);
  if (!k) return [];
  const first = Math.min(1.5, T * 0.18), last = T * 0.6;
  const step = k > 1 ? Math.min(4, Math.max(0, last - first) / (k - 1)) : 0;
  return Array.from({ length: k }, (_, i) => Math.round((first + step * i) * 10) / 10);
}

/* Parts of the clip the owner asks to have covered (2026-12-12: "if there
   is something I need option to mask it") — another channel's logo in a
   corner, a caption strip burned in at the foot, a face. Each is blurred
   where it is, so nothing is cut out of the film and nothing is put in its
   place. As shares of the clip's own width and height. */
export const HIDE = {
  'top-left':     { x: 0,    y: 0,    w: 0.34, h: 0.2 },
  'top-right':    { x: 0.66, y: 0,    w: 0.34, h: 0.2 },
  'bottom-left':  { x: 0,    y: 0.8,  w: 0.34, h: 0.2 },
  'bottom-right': { x: 0.66, y: 0.8,  w: 0.34, h: 0.2 },
  top:            { x: 0,    y: 0,    w: 1,    h: 0.16 },
  bottom:         { x: 0,    y: 0.84, w: 1,    h: 0.16 },
  middle:         { x: 0.25, y: 0.25, w: 0.5,  h: 0.5 },
};
export const hideAreas = list => [...new Set((list || []).map(a => String(a).toLowerCase().trim()).filter(a => HIDE[a]))];

/* The channel's own mark, set on the film itself — the frame around it
   already carries the handle, but a clip shared on without its frame
   should still say whose Reel it was. Small, in a corner the hidden areas
   do not take, and never over somebody's face in the middle. */
export const MARK = '@dailyvolex';
export const MARK_FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
/* Over an upright film lie the facts (boxFor, `over`): its mark goes at
   its head, where nothing covers it — level with the channel's name, below
   where Instagram draws its own buttons on the screen's top. */
export const MARK_TOP = 140;
export function markCorner(hide = [], { over = false } = {}) {
  const taken = new Set(hideAreas(hide));
  for (const c of over ? ['top-right', 'top-left', 'bottom-right', 'bottom-left'] : ['bottom-right', 'top-right', 'bottom-left', 'top-left'])
    if (!taken.has(c) && !(c.startsWith('bottom') && taken.has('bottom')) && !(c.startsWith('top') && taken.has('top'))) return c;
  return 'bottom-right';
}

/* The filter that takes the scaled clip ([clip0]) to what is set into the
   frame ([clip]): each hidden area blurred in place, then the mark. */
export function clipFilter(box, { hide = [], mark = false, font = MARK_FONT } = {}) {
  const parts = [];
  let at = 'clip0';
  hideAreas(hide).forEach((name, i) => {
    const a = HIDE[name];
    const at0 = n => Math.round(n / 2) * 2;        // an edge may be at nought
    const w = even(box.w * a.w), h = even(box.h * a.h), x = at0(box.w * a.x), y = at0(box.h * a.y);
    const cw = Math.min(w, box.w - x), ch = Math.min(h, box.h - y);
    /* Strong enough that words under it cannot be read — and within what
       boxblur takes: a radius no more than half the area's shorter side,
       and half that again for the colour, which is kept at half size. */
    const side = Math.min(cw, ch);
    const lr = Math.max(2, Math.min(Math.floor(side / 3), Math.floor(side / 2) - 1));
    const cr = Math.max(1, Math.floor(side / 4) - 1);
    parts.push(`[${at}]split=2[h${i}a][h${i}b]`,
      `[h${i}b]crop=${cw}:${ch}:${x}:${y},boxblur=luma_radius=${lr}:luma_power=3:chroma_radius=${cr}:chroma_power=3[h${i}c]`,
      `[h${i}a][h${i}c]overlay=${x}:${y}[h${i}]`);
    at = `h${i}`;
  });
  if (mark) {
    const c = markCorner(hide, { over: !!box.over }), size = even(Math.max(22, Math.min(40, box.w / 26))), pad = even(size * 0.8);
    const x = c.endsWith('right') ? `w-tw-${pad}` : String(pad);
    const y = c.startsWith('bottom') ? `h-th-${pad}` : String(box.over ? Math.max(pad, MARK_TOP - box.y) : pad);
    parts.push(`[${at}]drawtext=fontfile=${font}:text='${MARK}':fontsize=${size}:fontcolor=white@0.82:`
      + `shadowcolor=black@0.55:shadowx=2:shadowy=2:x=${x}:y=${y}[marked]`);
    at = 'marked';
  }
  parts.push(`[${at}]null[clip]`);
  return parts.join(';');
}

/* What ffmpeg is asked: the frame held still, the clip set into it at its
   own speed and with its own sound, for as long as the clip runs — with
   what the owner asked covered, and the mark, where asked.

   `frames` is the frame drawn once for each line of the story there is to
   show, [{ file, at }]: the first from the start, each of the others faded
   in over it at its time (linesAt). With `fill`, the rule under the film
   fills from left to right as it plays. One frame and no fill is the frame
   held still, as before. */
export const FADE = 0.45;
export function clipArgs({ frame, frames = null, clip, box, seconds, out, sound = true, hide = [], mark = false, font = MARK_FONT, fill = false }) {
  const T = Math.min(CLIP_MAX, Math.max(CLIP_MIN, Number(seconds) || CLIP_MIN));
  const t = String(T);
  const all = (frames && frames.length ? frames : [{ file: frame, at: 0 }]).filter(f => f && f.file);
  const n = all.length, film = n, quiet = n + 1;
  const graph = [`[${film}:v]scale=${box.w}:${box.h}:flags=lanczos,setsar=1,fps=30[clip0]`, clipFilter(box, { hide, mark, font })];
  let at = '0:v';
  all.slice(1).forEach((f, i) => {
    const k = i + 1;
    graph.push(`[${k}:v]format=rgba,fade=t=in:st=${Number(f.at) || 0}:d=${FADE}:alpha=1[f${k}]`, `[${at}][f${k}]overlay=0:0[b${k}]`);
    at = `b${k}`;
  });
  if (fill) {
    graph.push(`color=c=0xB23A14:s=${FRAME.w}x6:r=30[bar]`,
      `[${at}][bar]overlay=x='-${FRAME.w}+${FRAME.w}*t/${T}':y=${box.y + box.h}:eval=frame[filled]`);
    at = 'filled';
  }
  graph.push(`[${at}][clip]overlay=${box.x}:${box.y}:shortest=1,format=yuv420p[film]`);
  return [
    '-y', '-loglevel', 'error',
    ...all.flatMap(f => ['-loop', '1', '-framerate', '30', '-i', f.file]),
    '-i', clip,
    ...(sound ? [] : ['-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100']),
    '-filter_complex', graph.join(';'),
    '-map', '[film]', '-map', sound ? `${film}:a:0` : `${quiet}:a:0`,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', '30',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
    '-t', t, '-shortest', '-movflags', '+faststart',
    out,
  ];
}

/* THE FULL-SCREEN LOOK, as ffmpeg makes it (the owner chose it of four,
   2026-12-13), in the channel's signature (design 1, "Sweep", chosen of
   six on 2026-12-14 — clip-frame.html says what it is and why).

   The clip, blurred, darkened and given the night's colour, fills the
   phone and moves under everything. Over it the light (`sweep`) rises in
   the first RISE seconds and drifts slowly up, DRIFT pixels over the whole
   film. Then the frame: the picture and name, the headline, the film's lit
   border. Each fact's card comes in at its time, sliding up SLIDE pixels as
   it fades in, and fades out when the next takes its place. The line under
   the film (`track`, the light in a strip) is uncovered from the left as
   the film plays. The clip, sharp, in its box. When the clip ends it is held
   on its last picture and the picture the Reel ends on fades in, over a
   still from the middle of the clip, for END seconds: the clip is never
   cut, and the Reel ends on whose it is. Its sound plays out, then silence.

   The motion is the calm kind the owner asked for of a news channel ("the
   motion like aurora but that was too much"): nothing spins, flickers or
   runs on a loop.

   `base` is the frame's file; `cards` [{ file, at, until }] each card
   alone; `closing` the end's file; `still` a picture from the middle of the
   clip — a clip's last picture is often black; `sweep` and `track` the
   light and the line's filling, each alone. */
export const END = 2;
export const RISE = 1;
export const DRIFT = 80;
export const SLIDE = 28;
export const SLIDE_SECONDS = 0.6;
// A fact is gone a moment before the next comes, so that the two are never seen over each other.
export const GAP = 0.15;
export const TRACK_GAP = 20;
export const TRACK_H = 6;
// The night of the channel's picture, over the blurred film, half and half.
export const NIGHT = '0x07051A@0.5';
/* Made fast enough for a ninety-second film (2026-12-15): a link the owner
   sent ran out its twenty minutes still in ffmpeg. Measured on an
   88-second film: 353 seconds as first built. A layer that does not move
   was being read from its file again for every frame, and every card was
   laid over every frame, seen or not. Now each layer is read once and held
   (HELD: format, then loop), and a card is laid over only while it is up
   (`enable`), the picture the Reel ends on only at the end. */
const HELD = 'loop=loop=-1:size=1:start=0,setpts=N/30/TB';
export const BED = 0.15;     // the film's own sound under a voice: there, and not in its way
export function fullArgs({ base, cards = [], closing, still = null, sweep = null, track = null, clip, box, seconds, out, sound = true,
                          hide = [], mark = false, font = MARK_FONT, voice = null }) {
  const T = Math.min(CLIP_MAX, Math.max(CLIP_MIN, Number(seconds) || CLIP_MIN));
  const pngs = [base, ...cards.map(c => c.file), closing, ...(still ? [still] : []), ...(sweep ? [sweep] : []), ...(track ? [track] : [])];
  const last = cards.length + 1, stillAt = last + 1, sweepAt = last + 1 + (still ? 1 : 0), trackAt = sweepAt + (sweep ? 1 : 0);
  const film = pngs.length, quiet = film + 1;
  const W = FRAME.w, H = FRAME.h, ty = box.y + box.h + TRACK_GAP;
  const r2 = x => Math.round(x * 100) / 100;
  // Blurred small and grown again: soft, and quick to make; then the night over it.
  const blurred = `scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=luma_radius=16:luma_power=2:chroma_radius=10:chroma_power=2,`
    + `eq=brightness=-0.2:saturation=1.15,drawbox=x=0:y=0:w=iw:h=ih:color=${NIGHT}:t=fill,scale=${W}:${H},setsar=1`;
  const g = [
    `[${film}:v]fps=30,split=2[cv][cb]`,
    `[cb]${blurred},tpad=stop_mode=clone:stop_duration=${END}${still ? '' : ',split=2'}[bg]${still ? '' : '[bgend]'}`,
    `[cv]scale=${box.w}:${box.h}:flags=lanczos,setsar=1[clip0]`,
    clipFilter(box, { hide, mark, font }),
    `[clip]tpad=stop_mode=clone:stop_duration=${END}[clipx]`,
  ];
  // The light, where asked: rising at the start, then drifting slowly up for the length of the film.
  if (sweep) g.push(`[${sweepAt}:v]format=yuva420p,${HELD},fade=t=in:st=0:d=${RISE}:alpha=1[sw]`,
    `[bg][sw]overlay=x=0:y='-${DRIFT}*min(t,${T})/${T}':eval=frame[bs]`);
  /* The film, then the frame over it — the headline and the shade it reads
     on lie over an upright film (boxFor, `over`); round a wide one the frame
     is clear where the film is — then the facts. */
  g.push(`[${sweep ? 'bs' : 'bg'}][clipx]overlay=${box.x}:${box.y}:shortest=1[lf]`,
    `[0:v]format=yuva420p,${HELD}[frame]`, `[lf][frame]overlay=0:0[l0]`);
  let at = 'l0';
  cards.forEach((c, i) => {
    const k = i + 1, when = Number(c.at) || 0;
    const ends = c.until !== null && c.until !== undefined && Number.isFinite(Number(c.until));
    // In at its time, rising into place, and out again when the next fact takes its place.
    const out = ends ? `,fade=t=out:st=${Math.max(0, r2(Number(c.until) - FADE - GAP))}:d=${FADE}:alpha=1` : '';
    const up = ends ? `between(t,${when},${r2(Number(c.until))})` : `gte(t,${when})`;
    g.push(`[${k}:v]format=yuva420p,${HELD},fade=t=in:st=${when}:d=${FADE}:alpha=1${out}[c${k}]`,
      `[${at}][c${k}]overlay=x=0:y='${SLIDE}*pow(1-min(1,max(0,(t-${when})/${SLIDE_SECONDS})),2)':eval=frame:enable='${up}'[l${k}]`);
    at = `l${k}`;
  });
  // The line under the film, where asked: uncovered from the left as the film plays.
  if (track) {
    g.push(`color=c=black:s=${box.w}x${TRACK_H}:r=30[mk0]`, `color=c=white:s=${box.w}x${TRACK_H}:r=30[mk1]`,
      `[mk0][mk1]overlay=x='-${box.w}+${box.w}*min(t,${T})/${T}':y=0:eval=frame,format=gray[mask]`,
      `[${trackAt}:v]crop=${box.w}:${TRACK_H}:${box.x}:${ty},format=rgba,${HELD}[strip]`,
      `[strip][mask]alphamerge[fill]`, `[${at}][fill]overlay=${box.x}:${ty}[lt]`);
    at = 'lt';
  }
  g.push(`[${at}]null[main]`,
    // The end: over a still from the middle, made once; over the film's own last picture where there is none.
    still ? `[${stillAt}:v]${blurred}[bgs]` : null,
    still ? `[bgs][${last}:v]overlay=0:0,format=yuva420p,${HELD},fade=t=in:st=${T}:d=0.6:alpha=1[closing]`
          : `[bgend][${last}:v]overlay=0:0,format=rgba,fade=t=in:st=${T}:d=0.6:alpha=1[closing]`,
    `[main][closing]overlay=0:0:shortest=1:enable='gte(t,${T})',format=yuv420p[film]`);
  /* A reporter's voice, where there is one (automation/reporter.mjs): it is
     the sound, and the film's own is kept under it, low — what a newsroom's
     film report does with the sound of the place. Without a film sound,
     silence is under it. */
  const voiceAt = quiet + (sound ? 0 : 1);
  if (voice) g.push(sound ? `[${film}:a]volume=${BED},apad=pad_dur=${END}[bed]` : `[${quiet}:a]anull[bed]`,
    `[${voiceAt}:a]aformat=sample_rates=44100:channel_layouts=stereo,apad[vo]`,
    `[bed][vo]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[sound]`);
  else if (sound) g.push(`[${film}:a]apad=pad_dur=${END}[sound]`);
  return [
    '-y', '-loglevel', 'error',
    ...pngs.flatMap(f => ['-i', f]),
    '-i', clip,
    ...(sound ? [] : ['-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100']),
    ...(voice ? ['-i', voice] : []),
    '-filter_complex', g.filter(Boolean).join(';'),
    '-map', '[film]', '-map', (sound || voice) ? '[sound]' : `${quiet}:a:0`,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', '30',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
    '-t', String(Math.round((T + END) * 100) / 100), '-movflags', '+faststart',
    out,
  ];
}

/* The still that stands for it: a moment a second in, or half way through
   a clip shorter than that. */
export function coverArgs({ film, seconds, out }) {
  return ['-y', '-loglevel', 'error', '-ss', String(Math.min(1, (Number(seconds) || 2) / 2)), '-i', film,
    '-frames:v', '1', '-q:v', '3', out];
}

/* Which story on offer a post on X is about — the one whose headlines
   share the most of the post's words, and at least three of them (two
   where the headline has few). Not a guess past that: a post is not a
   report, and a Reel goes under a newsroom's headline or is not made.
   `offered` is [{ edition, post, headline, titles }]. */
export function storyForPost(text, offered = [], keyWords) {
  const mine = keyWords(String(text || ''));
  let best = null;
  for (const o of offered) {
    for (const t of [o.headline, ...(o.titles || [])].filter(Boolean)) {
      const theirs = keyWords(t);
      let shared = 0; for (const w of theirs) if (mine.has(w)) shared++;
      const enough = shared >= 3 || (shared >= 2 && theirs.size <= 5);
      if (enough && (!best || shared > best.shared)) best = { ...o, shared };
    }
  }
  return best;
}

/* The stories on offer nearest to a post's words, nearest first — said when
   none is near enough, so the owner can pick one by its number. On
   2026-12-12 a Reel was asked for twice from the app and twice answered
   "no story on offer is about this post", with nothing to say what the
   post said or what came close. */
export function closestStories(text, offered = [], keyWords, n = 3) {
  const mine = keyWords(String(text || ''));
  const out = [];
  for (const o of offered) {
    let best = 0;
    for (const t of [o.headline, ...(o.titles || [])].filter(Boolean)) {
      let shared = 0; for (const w of keyWords(t)) if (mine.has(w)) shared++;
      best = Math.max(best, shared);
    }
    if (best > 0) out.push({ ...o, shared: best });
  }
  return out.sort((a, b) => b.shared - a.shared).slice(0, n);
}

/* Who filmed it, as it is printed and as the caption says it. */
export const creditFor = by => (by ? `Video: @${String(by).replace(/^@/, '')} on X` : 'Video: as posted on X');

/* The Reel's caption: the story's own, with who filmed it — set before the
   tags, which close a caption, and otherwise at the end. */
export function clipCaption(caption, by) {
  const credit = creditFor(by);
  const parts = String(caption || '').trim().split(/\n{2,}/);
  if (parts.length > 1 && /^#\w/.test(parts[parts.length - 1].trim()))
    return [...parts.slice(0, -1), credit, parts[parts.length - 1]].join('\n\n') + '\n';
  return [...parts.filter(Boolean), credit].join('\n\n') + '\n';
}
