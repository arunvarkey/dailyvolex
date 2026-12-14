/* Videos on X of a story on offer, found by searching X (the owner,
 * 2026-12-14: "can you go to twitter and make reels … after getting the
 * videos of trending news").
 *
 * Newsrooms set a usable video from X into their reports rarely — eight of
 * 324 stories in four days — and into none of the trending ones. So for a
 * story India is talking about (lib/trends.mjs) that has none, X itself is
 * asked: its recent-search API, with the story's own words, for posts of
 * the last day and a half that carry a video. The key is the owner's, kept
 * as the repository secret X_BEARER_TOKEN and read by the one step that
 * makes Reels (automation/autoreel.mjs); it reads, it never posts. X charges
 * for every post a search returns (2026: pay per use), so a story is
 * searched once, ten posts at most, and only a trending one.
 *
 * What comes back is a candidate, not a fact: a video found by its words is
 * not vouched for by any newsroom. Each is held to the story's own words
 * (`aboutTheStory`), to a Reel's length, and to the rule that a wire's or a
 * newsroom's own footage is not used (lib/clip.mjs, whyNotThisClip, asked
 * again of the post itself when it is fetched); the Reel says it was found
 * by search, and the owner watches it before it can go out.
 */

import { keyWords } from './select.mjs';
import { searchTerms, namingWords } from './findstory.mjs';
import { CLIP_MIN, CLIP_MAX } from './clip.mjs';

export const SEARCH_URL = 'https://api.x.com/2/tweets/search/recent';
export const MOST_RESULTS = 10;
export const SEARCH_HOURS = 36;

/* The ask: the story's most telling words, as the Reels page's own search
   for a post's story makes them (lib/findstory.mjs), with a video, and not
   a repost. */
export function videoQuery(headline) {
  const words = searchTerms(headline, { most: 4 })[0] || '';
  if (!words) return null;
  return `${words} has:media -is:retweet -is:reply`;
}

export function searchUrl(query, { now = Date.now(), hours = SEARCH_HOURS, most = MOST_RESULTS } = {}) {
  const p = new URLSearchParams({
    query,
    max_results: String(Math.max(10, Math.min(100, most))),
    start_time: new Date(now - hours * 3600000).toISOString().replace(/\.\d{3}Z$/, 'Z'),
    expansions: 'attachments.media_keys',
    'tweet.fields': 'created_at,public_metrics,attachments',
    'media.fields': 'type,duration_ms',
  });
  return `${SEARCH_URL}?${p}`;
}

/* A post's words are about the story when they share two of its headline's
   words, one of them a word it names something by — so a video of another
   fire in another city does not go under this one's headline. */
export function aboutTheStory(text, headline) {
  const mine = keyWords(String(text || '').replace(/https?:\/\/\S+/g, ' '));
  const theirs = keyWords(headline);
  const names = namingWords(headline);
  let shared = 0, named = 0;
  for (const w of theirs) if (mine.has(w)) { shared++; if (names.has(w)) named++; }
  return shared >= 2 && (named >= 1 || !names.size);
}

/* The videos in an answer from X that could be a Reel of the story, most
   liked first: each as the clip the Reel is made from. */
export function videosIn(answer, headline) {
  const media = new Map(((answer?.includes?.media) || []).map(m => [m.media_key, m]));
  const out = [];
  for (const t of answer?.data || []) {
    const video = (t.attachments?.media_keys || []).map(k => media.get(k)).find(m => m?.type === 'video');
    if (!video) continue;
    const seconds = Number.isFinite(video.duration_ms) ? Math.round(video.duration_ms / 100) / 10 : null;
    if (seconds !== null && (seconds < CLIP_MIN || seconds > CLIP_MAX)) continue;
    if (!aboutTheStory(t.text, headline)) continue;
    out.push({ on: 'x', by: '', url: `https://x.com/i/status/${t.id}`, video: true, seconds,
               likes: t.public_metrics?.like_count ?? 0, text: String(t.text || '').slice(0, 280),
               at: t.created_at || null, found: 'search' });
  }
  return out.sort((a, b) => (b.likes || 0) - (a.likes || 0));
}

/* Ask X. Never throws: an answer that is not one is no videos, and why. */
export async function searchVideos(headline, { token, fetchImpl = fetch, now = Date.now(), timeoutMs = 15000 } = {}) {
  if (!token) return { videos: [], why: 'no key for X' };
  const query = videoQuery(headline);
  if (!query) return { videos: [], why: 'the headline has too few words to search by' };
  try {
    const res = await fetchImpl(searchUrl(query, { now }), {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return { videos: [], query, why: `X answered ${res.status}` };
    const answer = await res.json();
    return { videos: videosIn(answer, headline), query, read: (answer?.data || []).length };
  } catch (err) {
    return { videos: [], query, why: `X did not answer (${String(err?.message || err).slice(0, 60)})` };
  }
}
