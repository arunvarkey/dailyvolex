/* What is in a post on X: asked of X's own embed.
 *
 * lib/footage.mjs finds the posts a newsroom set into its article. Whether
 * one of them holds a video — and how long, whose, and how far it has gone
 * — is not in the article's markup. A newsroom's page finds out by asking
 * X's embed for the post, and so does this: the same question, for the
 * same post, and nothing else. It does not search, does not log in, and
 * takes no video: it reads what is said about one post.
 *
 * FOR THE OWNER'S EYE. What comes back goes beside a story on the screens
 * the owner approves from. Nothing here publishes anything, and nothing
 * published is made from it.
 *
 * NEVER IN THE WAY. A build that cannot ask — no network, X not answering,
 * the clock run out — says nothing about footage and is otherwise the same
 * build. Every failure here is "not known".
 */

import { embedToken, whoseIs, worthShowing } from './footage.mjs';

export const EMBED = 'https://cdn.syndication.twimg.com/tweet-result';

/* One post. Returns what is known of it, or { answered: false, why }. */
export async function askX(id, { fetchImpl = fetch, timeoutMs = 6000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${EMBED}?id=${id}&token=${embedToken(id)}&lang=en`,
      { signal: ctrl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; newsreader)', accept: 'application/json' } });
    if (!res.ok) return { answered: false, why: `status ${res.status}` };
    const j = await res.json();
    // A post that has been taken down answers with nothing in it.
    if (!j || (!j.text && !j.user)) return { answered: false, why: 'nothing in the answer' };
    const media = Array.isArray(j.mediaDetails) ? j.mediaDetails : [];
    const video = media.find(m => m.type === 'video' || m.type === 'animated_gif');
    const ms = video?.video_info?.duration_millis;
    return {
      answered: true,
      by: j.user?.screen_name || '',
      text: String(j.text || '').replace(/\s+/g, ' ').trim().slice(0, 200),
      at: j.created_at || null,
      likes: Number.isFinite(j.favorite_count) ? j.favorite_count : null,
      video: !!video,
      seconds: Number.isFinite(ms) ? Math.round(ms / 1000) : null,
      photos: media.filter(m => m.type === 'photo').length,
      // The files the post's video can be had as — for a Reel the owner asks
      // for (lib/clip.mjs), and for nothing else: a build does not keep them.
      files: (video?.video_info?.variants || []).filter(v => v?.url && /mp4/i.test(v.content_type || ''))
        .map(v => { const m = /\/(\d{2,4})x(\d{2,4})\//.exec(v.url); return { url: v.url, bitrate: v.bitrate || 0, w: m ? +m[1] : 0, h: m ? +m[2] : 0 }; }),
    };
  } catch (err) {
    return { answered: false, why: err?.name === 'AbortError' ? 'timed out' : String(err?.message || err).slice(0, 80) };
  } finally { clearTimeout(timer); }
}

/* A story's clips, with what X says of each of its posts.
 *
 *   clips   what lib/footage.mjs found on the story's pages
 *   until   a time after which nothing more is asked
 *
 * Returns what is worth showing (lib/footage.mjs): at most four, a video
 * first. A post X did not answer for is kept as a post, nothing more known.
 */
export async function footageOf(clips, { fetchImpl, timeoutMs = 6000, until = Infinity, now = () => Date.now(), ask = 6 } = {}) {
  const wanted = (clips || []).filter(c => c && c.on !== 'youtube');
  let asked = 0;
  const out = await Promise.all(wanted.map(async c => {
    const base = { on: c.on, by: c.by || '', url: c.url, ...(c.page ? { page: c.page } : {}) };
    if (c.on !== 'x' || asked >= ask || now() >= until) return { ...base, whose: whoseIs(base.by) };
    asked++;
    const a = await askX(c.id, { ...(fetchImpl ? { fetchImpl } : {}), timeoutMs });
    if (!a.answered) return { ...base, whose: whoseIs(base.by) };
    const by = a.by || base.by;
    return { ...base, by, whose: whoseIs(by), video: a.video, ...(a.seconds != null ? { seconds: a.seconds } : {}),
             ...(a.likes != null ? { likes: a.likes } : {}), ...(a.photos ? { photos: a.photos } : {}),
             ...(a.text ? { text: a.text } : {}), ...(a.at ? { at: a.at } : {}) };
  }));
  return worthShowing(out);
}
