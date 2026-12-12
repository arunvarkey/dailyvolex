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
 * Pure. What to make and how, or why not; automation/clip.mjs does it.
 */

export const CLIP_MIN = 3;
export const CLIP_MAX = 90;
export const FRAME = { w: 1080, h: 1920 };

export const clipIdOf = postId => `${postId}-clip`;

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
export function boxFor(w, h) {
  const ar = (Number(w) || 16) / (Number(h) || 9);
  let bw = FRAME.w, bh = even(FRAME.w / ar);
  if (bh > TALLEST) { bh = TALLEST; bw = even(TALLEST * ar); }
  bw = Math.min(bw, FRAME.w);
  return { x: Math.floor((FRAME.w - bw) / 4) * 2, y: CLIP_TOP, w: bw, h: bh };
}

/* The address of the frame to draw under and around it (clip-frame.html):
   the headline, who filmed it, and the story's own lines — the ones on the
   post's second card — of which `upto` are shown; `track` draws the rule
   under the film as a track the film fills as it plays. */
export function frameQuery({ headline, kicker, credit, box, lines = [], upto = null, track = false }) {
  const q = new URLSearchParams({ headline: headline || '', kicker: kicker || '', credit: credit || '',
    x: String(box.x), y: String(box.y), w: String(box.w), h: String(box.h) });
  for (const l of (lines || []).filter(Boolean).slice(0, 3)) q.append('line', String(l));
  if (upto !== null && upto !== undefined) q.set('upto', String(upto));
  if (track) q.set('track', '1');
  return q.toString();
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
export function markCorner(hide = []) {
  const taken = new Set(hideAreas(hide));
  for (const c of ['bottom-right', 'top-right', 'bottom-left', 'top-left'])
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
    const c = markCorner(hide), size = even(Math.max(22, Math.min(40, box.w / 26))), pad = even(size * 0.8);
    const x = c.endsWith('right') ? `w-tw-${pad}` : String(pad);
    const y = c.startsWith('bottom') ? `h-th-${pad}` : String(pad);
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
