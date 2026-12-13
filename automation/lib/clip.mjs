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
/* In the full-screen look (the owner's choice, 2026-12-13) the film sits
   lower, under the signature and the headline, and a tall one is shorter,
   to leave the story's lines room under it. */
export const FULL_TOP = 540;
export const FULL_TALLEST = 720;
export function boxFor(w, h, { look = 'paper' } = {}) {
  const full = look === 'full', tallest = full ? FULL_TALLEST : TALLEST;
  const ar = (Number(w) || 16) / (Number(h) || 9);
  let bw = FRAME.w, bh = even(FRAME.w / ar);
  if (bh > tallest) { bh = tallest; bw = even(tallest * ar); }
  bw = Math.min(bw, FRAME.w);
  return { x: Math.floor((FRAME.w - bw) / 4) * 2, y: full ? FULL_TOP : CLIP_TOP, w: bw, h: bh };
}

/* The address of the frame to draw under and around it (clip-frame.html):
   the headline, who filmed it, and the story's own lines — the ones on the
   post's second card — of which `upto` are shown; `track` draws the rule
   under the film as a track the film fills as it plays. */
export function frameQuery({ headline, kicker, credit, box, lines = [], upto = null, track = false, look = null, only = null, end = false, colours = null }) {
  const q = new URLSearchParams({ headline: headline || '', kicker: kicker || '', credit: credit || '',
    x: String(box.x), y: String(box.y), w: String(box.w), h: String(box.h) });
  for (const l of (lines || []).filter(Boolean).slice(0, look === 'full' ? MOST_FACTS : 3)) q.append('line', String(l));
  if (upto !== null && upto !== undefined) q.set('upto', String(upto));
  if (track) q.set('track', '1');
  // The full-screen look: the layer of one card alone (`only`), or the
  // signature the Reel closes on (`end`).
  if (look) q.set('look', look);
  if (only !== null && only !== undefined) q.set('only', String(only));
  if (end) q.set('end', '1');
  // The film's own colours (paletteOf), where they are known.
  if (colours?.hue !== null && colours?.hue !== undefined)
    for (const k of ['tint', 'accent', 'ink']) if (/^#[0-9A-F]{6}$/i.test(String(colours[k] || ''))) q.set(k, colours[k]);
  return q.toString();
}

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

/* THE FULL-SCREEN LOOK, as ffmpeg makes it (the owner chose it of four,
   2026-12-13). The clip, blurred and darkened, fills the phone and moves
   under everything; the frame (clip-frame.html, look=full) is laid over it
   — the signature, the headline, the film's shadow and track, who filmed
   it — then each of the story's cards, faded in at its time; the track
   fills in paper colour as the film plays; the clip, sharp, in its box. When
   the clip ends it is held on its last picture and the signature fades in
   over the blurred film for END seconds — the clip is never cut, and the
   Reel ends on whose it is. Its sound plays out, then silence.

   `base` is the frame's file; `cards` [{ file, at }] each card alone;
   `closing` the signature's file; `still` a picture from the middle of the
   clip, blurred under the signature — a clip's last picture is often black
   (the first one made this way ended on a black screen). */
export const END = 2;

/* ── Each Reel's colours, from its own film ─────────────────────────
 *
 * The owner, 2026-12-13: "i want the look custom for each video" — and,
 * asked, that it should match the video: not chosen, taken from it. So the
 * film's strongest colour — fire's orange, the sea's blue, a pitch's
 * green — becomes the signature ribbon, the cards, the track and the
 * kicker, a pale tint of it where the paper colour was and a bright one
 * where the track fills. The blurred film is under everything already.
 *
 * Never red: on the dark ground red is the black and red the owner does
 * not want, so a red film is given amber. A film with no colour to speak
 * of — night, smoke, a grey room — keeps the paper colours.
 *
 * `pixels` is [[r, g, b], …] from a few small pictures of the film. Pure. */
export const PAPER_COLOURS = { hue: null, name: 'paper', tint: '#F4F1EA', accent: '#F4F1EA', ink: '#14110E' };
const hex = (h, s, l) => {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
};
const HUE_NAMES = [[18, 'amber'], [45, 'orange'], [70, 'gold'], [160, 'green'], [195, 'teal'], [255, 'blue'], [290, 'violet'], [340, 'rose'], [361, 'amber']];
export function paletteOf(pixels = []) {
  const bins = new Array(24).fill(0), sums = new Array(24).fill(0);
  let weight = 0, all = 0;
  for (const p of pixels || []) {
    const [r, g, b] = (p || []).map(x => (Number(x) || 0) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    all++;
    if (max < 0.18 || d < 0.08) continue;                 // too dark, or no colour
    const sat = d / max;
    if (sat < 0.2) continue;
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    const w = sat * max, i = Math.floor(h / 15) % 24;
    bins[i] += w; sums[i] += w * h; weight += w;
  }
  // Too little colour in it, all told, to call it the film's.
  if (!all || weight / all < 0.06) return { ...PAPER_COLOURS };
  // The strongest band of hue, with its neighbours.
  let best = 0, bestW = -1;
  for (let i = 0; i < 24; i++) { const w = bins[(i + 23) % 24] * 0.5 + bins[i] + bins[(i + 1) % 24] * 0.5; if (w > bestW) { bestW = w; best = i; } }
  let h = bins[best] ? sums[best] / bins[best] : best * 15 + 7.5;
  if (h < 18 || h >= 340) h = 28;                         // never red: amber
  h = Math.round(h);
  const name = HUE_NAMES.find(([until]) => h < until)[1];
  return { hue: h, name, tint: hex(h, 58, 89), accent: hex(h, 64, 62), ink: hex(h, 40, 12) };
}
export function fullArgs({ base, cards = [], closing, still = null, clip, box, seconds, out, sound = true, hide = [], mark = false, font = MARK_FONT,
                          accent = PAPER_COLOURS.accent }) {
  const barColour = /^#[0-9A-F]{6}$/i.test(String(accent)) ? '0x' + String(accent).slice(1).toUpperCase() : '0xF4F1EA';
  const T = Math.min(CLIP_MAX, Math.max(CLIP_MIN, Number(seconds) || CLIP_MIN));
  const pngs = [base, ...cards.map(c => c.file), closing, ...(still ? [still] : [])];
  const last = cards.length + 1, film = pngs.length, quiet = film + 1;
  const W = FRAME.w, H = FRAME.h;
  const g = [
    `[${film}:v]fps=30,split=2[cv][cb]`,
    // Blurred small and grown again: soft, and quick to make.
    `[cb]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=luma_radius=16:luma_power=2:chroma_radius=10:chroma_power=2,`
      + `eq=brightness=-0.2:saturation=1.15,scale=${W}:${H},setsar=1,tpad=stop_mode=clone:stop_duration=${END}${still ? '' : ',split=2'}[bg]${still ? '' : '[bgend]'}`,
    ...(still ? [`[${last + 1}:v]fps=30,scale=270:480:force_original_aspect_ratio=increase,crop=270:480,`
      + `boxblur=luma_radius=16:luma_power=2:chroma_radius=10:chroma_power=2,eq=brightness=-0.2:saturation=1.15,scale=${W}:${H},setsar=1[bgend]`] : []),
    `[cv]scale=${box.w}:${box.h}:flags=lanczos,setsar=1[clip0]`,
    clipFilter(box, { hide, mark, font }),
    `[clip]tpad=stop_mode=clone:stop_duration=${END}[clipx]`,
    `[bg][0:v]overlay=0:0[l0]`,
  ];
  let at = 'l0';
  cards.forEach((c, i) => {
    const k = i + 1;
    // In at its time, and out again when the next fact takes its place.
    const out = c.until !== null && c.until !== undefined && Number.isFinite(Number(c.until))
      ? `,fade=t=out:st=${Math.max(0, Math.round((Number(c.until) - FADE) * 100) / 100)}:d=${FADE}:alpha=1` : '';
    g.push(`[${k}:v]format=rgba,fade=t=in:st=${Number(c.at) || 0}:d=${FADE}:alpha=1${out}[c${k}]`, `[${at}][c${k}]overlay=0:0[l${k}]`);
    at = `l${k}`;
  });
  g.push(`color=c=${barColour}:s=${W}x6:r=30[bar]`,
    `[${at}][bar]overlay=x='-${W}+${W}*min(t,${T})/${T}':y=${box.y + box.h}:eval=frame[lb]`,
    `[lb][clipx]overlay=${box.x}:${box.y}:shortest=1[main]`,
    `[bgend][${last}:v]overlay=0:0,format=rgba,fade=t=in:st=${T}:d=0.5:alpha=1[closing]`,
    `[main][closing]overlay=0:0:shortest=1,format=yuv420p[film]`);
  if (sound) g.push(`[${film}:a]apad=pad_dur=${END}[sound]`);
  return [
    '-y', '-loglevel', 'error',
    ...pngs.flatMap(f => ['-loop', '1', '-framerate', '30', '-i', f]),
    '-i', clip,
    ...(sound ? [] : ['-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100']),
    '-filter_complex', g.join(';'),
    '-map', '[film]', '-map', sound ? '[sound]' : `${quiet}:a:0`,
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
