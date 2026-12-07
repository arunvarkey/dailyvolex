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

/* The address of the frame to draw under and around it (clip-frame.html). */
export function frameQuery({ headline, kicker, credit, box }) {
  const q = new URLSearchParams({ headline: headline || '', kicker: kicker || '', credit: credit || '',
    x: String(box.x), y: String(box.y), w: String(box.w), h: String(box.h) });
  return q.toString();
}

/* What ffmpeg is asked: the frame held still, the clip set into it at its
   own speed and with its own sound, for as long as the clip runs. */
export function clipArgs({ frame, clip, box, seconds, out, sound = true }) {
  const t = String(Math.min(CLIP_MAX, Math.max(CLIP_MIN, Number(seconds) || CLIP_MIN)));
  return [
    '-y', '-loglevel', 'error',
    '-loop', '1', '-framerate', '30', '-i', frame,
    '-i', clip,
    ...(sound ? [] : ['-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100']),
    '-filter_complex',
    `[1:v]scale=${box.w}:${box.h}:flags=lanczos,setsar=1,fps=30[clip];[0:v][clip]overlay=${box.x}:${box.y}:shortest=1,format=yuv420p[film]`,
    '-map', '[film]', '-map', sound ? '1:a:0' : '2:a:0',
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
