/* The clips a story's own newsrooms point at.
 *
 * The owner asked for the videos that are going round — on X, Instagram,
 * TikTok — when they are the news. Nothing here can look at those places:
 * none of them lets a stranger ask what is travelling, and a page that
 * logs in to find out is an account waiting to be closed.
 *
 * But a clip that is the news does not stay there. Within the hour a
 * newsroom has written the story and set the post into its article — an
 * embedded tweet, a reel, a video — because that is how a newsroom shows
 * it. This channel already reads those articles (lib/reading.mjs). So the
 * clips it can find are the ones a newsroom has found first, which are also
 * the only ones it should want: a clip in a newsroom's report of a story
 * two newsrooms carry is a clip of something that happened.
 *
 * WHAT THIS DOES. It reads a page's markup and lists the posts set into it:
 * which place, whose, and the address. It fetches nothing and judges
 * nothing — whether a post holds a video at all is asked elsewhere, and
 * whether to use one is the owner's.
 *
 * Pure. Markup in, a list out.
 */

const uniq = list => { const seen = new Set(); return list.filter(c => !seen.has(c.url) && seen.add(c.url)); };

/* A newsroom's own accounts are on every page it publishes — "Follow us",
   the share buttons — and are not a clip of anything. A post has a number
   or a code; an account's page, a share button and a search do not. */
const X_POST = /https?:\/\/(?:www\.|mobile\.)?(?:twitter|x)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{6,25})/g;
const X_BY_ID = /<amp-twitter[^>]+data-tweetid=["'](\d{6,25})["']/g;
const IG_POST = /https?:\/\/(?:www\.)?instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]{5,40})/g;
const TIKTOK_POST = /https?:\/\/(?:www\.|m\.)?tiktok\.com\/@([A-Za-z0-9_.]{1,40})\/video\/(\d{6,25})/g;
const YOUTUBE = /https?:\/\/(?:www\.)?(?:youtube(?:-nocookie)?\.com\/(?:embed\/|shorts\/|watch\?v=)|youtu\.be\/)([A-Za-z0-9_-]{11})/g;
// Not a post: an intent to write one, a share, a search, the site's widget.
const NOT_A_PERSON = new Set(['intent', 'share', 'search', 'hashtag', 'i', 'home', 'explore', 'settings', 'login', 'signup']);

/* Every post set into, or linked from, a page.
 *
 *   returns [{ on, by, id, url }]
 *     on    'x' | 'instagram' | 'tiktok' | 'youtube'
 *     by    whose it is, where the address says ('' for a reel, a video)
 *     id    the post's number or code
 *     url   one address for it, the same however the page wrote it
 */
export function clipsIn(html) {
  const s = String(html || '').replace(/&amp;/g, '&').replace(/\\\//g, '/');
  const out = [];
  for (const m of s.matchAll(X_POST)) {
    if (NOT_A_PERSON.has(m[1].toLowerCase())) continue;
    out.push({ on: 'x', by: m[1], id: m[2], url: `https://x.com/${m[1]}/status/${m[2]}` });
  }
  for (const m of s.matchAll(X_BY_ID)) {
    if (out.some(c => c.on === 'x' && c.id === m[1])) continue;
    out.push({ on: 'x', by: '', id: m[1], url: `https://x.com/i/status/${m[1]}` });
  }
  for (const m of s.matchAll(IG_POST)) {
    const kind = m[1] === 'reels' ? 'reel' : m[1];
    out.push({ on: 'instagram', by: '', id: m[2], url: `https://www.instagram.com/${kind}/${m[2]}/` });
  }
  for (const m of s.matchAll(TIKTOK_POST))
    out.push({ on: 'tiktok', by: m[1], id: m[2], url: `https://www.tiktok.com/@${m[1]}/video/${m[2]}` });
  for (const m of s.matchAll(YOUTUBE))
    out.push({ on: 'youtube', by: '', id: m[1], url: `https://www.youtube.com/watch?v=${m[1]}` });
  return uniq(out);
}

/* Does a headline say there is something to watch? Not proof of a clip —
   a reason to look for one. */
const SAYS_FOOTAGE = /\b(?:videos?|viral|watch|footage|clip|cctv|caught on (?:camera|cam|tape)|on camera|dashcam|drone (?:video|footage)|visuals)\b/i;
export const saysFootage = headline => SAYS_FOOTAGE.test(String(headline || ''));

/* The number X's own embed asks with, for a post's number: what a
   newsroom's page does when it shows a tweet. */
export const embedToken = id => ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
