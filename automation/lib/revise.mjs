/* Changing one post after it has been offered — at the owner's word.
 *
 * An edition is built by rules and offered whole. Looking at one post of
 * it, the owner sometimes sees what no rule did: that this story deserves
 * more than three sentences, or that the photograph the newsroom ran has
 * nothing to do with it. Until now the only answers were to post it as it
 * was or not to post it.
 *
 * Three things can be asked for, each of one post:
 *
 *   /more india-3        one more card of the story: the next sentences of
 *                        the article it was read from (lib/detail.mjs
 *                        chooses them, by the rules every line is held to).
 *                        Asked again, one more; three at most.
 *   /more all            the same, for every post on offer in the edition.
 *   /picture india-3     another photograph: the next newsroom's picture
 *                        of the same story — and if no other newsroom has
 *                        one, none.
 *   /nopicture india-3   no photograph: the first card is the headline.
 *   /clip india-3        a Reel made from the clip that is going round of
 *                        the story (lib/clip.mjs) — a post of its own, on
 *                        offer beside the cards. "/clip india-3 2" for the
 *                        second clip in the story's list.
 *
 * They are asked the way an approval is — an issue the owner opens, its
 * title the words, which is what a button in the app can do — and answered
 * by a workflow that holds no Instagram credential and cannot post
 * (.github/workflows/revise.yml). Nothing here publishes anything. It
 * changes what is on offer, and the offer is rewritten to show it.
 *
 * WHAT IT DOES NOT DO. It does not write a word: more of a story is more
 * of what its newsroom published. It does not touch a post that has gone
 * out or is lined up to — that one was approved as it was. And it does
 * not choose a picture: it stops using one the owner refused.
 *
 * Pure. An edition and the words in; what to do, or why not, out. The
 * reading and the drawing are automation/revise.mjs.
 */

import { detailLinesOf, moreLinesOf, MOST_MORE } from './compose.mjs';
import { fromTheArticle, moreFromTheArticle } from './detail.mjs';

export const ASKS = ['more', 'picture', 'nopicture', 'clip', 'remove', 'reel'];

/* What may follow a Reel's request: the parts to blur ("hide:top-right,
   bottom") and whether to set the channel's mark on the film ("mark", the
   default, or "nomark"). lib/clip.mjs says what each part is. */
export function reelOptions(rest) {
  const words = String(rest || '').toLowerCase();
  const hide = (/\bhide:\s*([a-z,\s-]+)/.exec(words)?.[1] || '')
    .split(/[,\s]+/).map(w => w.trim()).filter(Boolean);
  return { hide, mark: !/\bno-?mark\b/.test(words) };
}

/* What the words ask for. A phone capitalises the first letter, and the
   same gate that reads `/Approve` reads these. */
/* How the name of a Reel ends: made from a clip, the voiced one, the 5 Ws. */
export const REEL_NAME = /-(?:clip(?:-\d+)?|moving|5w)$/i;

export function asked(words) {
  /* A Reel from a post on X, by its address (2026-12-12, the owner: "when i
     share a video link from twitter i want you to get the video and make
     reel"). Which story it is for is found among those on offer, or named:
     "/reel https://x.com/someone/status/123 india-3 hide:top-right". */
  const reel = /^\s*\/reel\b\s*(\S*)(.*)$/is.exec(String(words || ''));
  if (reel) {
    const url = reel[1];
    const number = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/[^/\s]+\/status(?:es)?\/(\d{6,25})/i.exec(url)?.[1] || null;
    if (!number) return { error: 'that is not the address of a post on X — share the post’s link, like “https://x.com/someone/status/123…”' };
    const rest = reel[2] || '';
    const post = /\b([a-z]+-\d+)\b/i.exec(rest.replace(/\bhide:\s*[a-z,\s-]+/i, ' '))?.[1]?.toLowerCase() || null;
    return { what: 'reel', url: url.split('?')[0], number, post, ...reelOptions(rest) };
  }
  /* A Reel is named too ("india-3-clip", "india-3-clip-2"), so that one of
     them can be taken off by itself. Read as "india-3", the story under it
     would have gone with it. */
  const m = /^\s*\/(more|picture|no[-\s]?picture|clip|remove)\b\s*([A-Za-z]+-\d+(?:-(?:clip(?:-\d+)?|moving|5w))?(?![\w-])|all\b)?(?:\s+(\d{1,2})\b)?/i.exec(String(words || ''));
  if (!m) return { error: 'that is not something that can be asked for here' };
  const what = m[1].toLowerCase().replace(/[-\s]/g, '');
  if (!m[2]) return { error: `which post? — say it like “/${what} india-3”` };
  const post = m[2].toLowerCase();
  if (REEL_NAME.test(post) && what !== 'remove')
    return { error: `${post} is a Reel — “/${what}” is asked of a post’s cards, like “/${what} ${post.replace(REEL_NAME, '')}”` };
  // Every post at once is for more of the story only: a picture is judged
  // one at a time, by looking at it — and so is a film.
  if (post === 'all' && what !== 'more') return { error: `which post? — say it like “/${what} india-3”` };
  // Which of the story's clips, when it is not the first that can be used —
  // and what to blur and whether to mark it, as for a Reel from a link.
  if (what === 'clip') return { what, post, which: m[3] ? Number(m[3]) : null, ...reelOptions(String(words).slice(m[0].length)) };
  /* Off the list: "/remove india-3 not news", "/remove india-3 repeat".
     The owner would not have approved it anyway; taken off, it is out of
     the way, cannot be approved by a slip of "all", and the reason is kept
     (lib/feedback.mjs writes the same words down to be learned from). */
  if (what === 'remove') {
    const rest = String(words).slice(m[0].length).toLowerCase();
    // Why, in the owner's own words where they are not one of the two the list has always known.
    const own = String(words).slice(m[0].length).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
    return { what, post, why: /^(?:a\s+)?(?:repeat|old|already)\b/.test(rest.trim()) && rest.trim().length < 24 ? 'old or a repeat' : /^not\s+news$/.test(rest.trim()) ? 'not news' : own };
  }
  return { what, post };
}

/* The edition a request is about: the app writes `edition: <id>` in the
   body of the issue it opens, as it does for an approval. */
export function editionAsked(body) {
  return /edition:\s*([A-Za-z0-9_.-]+)/i.exec(String(body || ''))?.[1] || null;
}

/* Where a post is in its edition: its section, its story, and its place on
   the desk (posts are named for it, and so are their folders). */
export function find(edition, postId) {
  for (const section of edition?.sections || []) {
    const post = (section.posts || []).find(p => p.id === postId && p.kind === 'carousel');
    if (!post) continue;
    const usable = (section.stories || []).filter(s => s.usable !== false);
    const at = usable.findIndex(st => (st.display || st.headline) === post.story);
    if (at < 0) return null;
    return { section, post, story: usable[at], n: at + 1 };
  }
  return null;
}

/* Why a post cannot be changed, or null.
 *
 *   held     data/held.json — { held: [{ edition, posts: [{ id, state }] }] }
 *   posted   the record's rows
 */
export function whyNot(edition, postId, { held = [], posted = [] } = {}) {
  const at = find(edition, postId);
  if (!at) return `there is no post ${postId} on offer in ${edition?.id || 'this edition'}`;
  if (edition.kind === 'correction') return 'a correction says one thing and is not added to';
  if (edition.kind === 'roundup') return 'the round-up is made from the day’s posts, not changed one by one';
  const { story } = at;
  const out = (posted || []).some(r => (r.edition === edition.id && r.post === postId)
    || (story.link && r.link === story.link) || (r.title && r.title === (story.original || story.headline)));
  if (out) return `${postId} has already gone out — what was posted is not changed`;
  const lined = (held || []).some(e => e?.edition === edition.id && (e.posts || []).some(p => p.id === postId));
  if (lined) return `${postId} is approved and lined up to go out as it is — delete it, or stop it first, then ask again`;
  return null;
}

/* Every line a post's cards already carry. */
export const printedOn = story => [...detailLinesOf(story), ...moreLinesOf(story).flat()];

/* One more card of the story, from its article.
 *
 *   article   what lib/reading.mjs read: { paragraphs, whole, sure, source }
 *
 * A story with no second card gets one — that is the "more" there is to
 * give it. One with a second card gets a third; with a third, a fourth.
 * Returns { changed, said } and changes the story when there is more.
 */
export function addMore(story, article) {
  const headline = story.display || story.headline || '';
  const avoid = [...(story.sourceNames || []), ...((story.framing?.versions || []).map(v => v.source))].filter(Boolean);
  if (!article?.paragraphs?.length)
    return { changed: false, said: 'the article could not be read just now, so there is nothing more to print' };

  if (!detailLinesOf(story).length) {
    const lines = fromTheArticle(article, headline, { avoid });
    if (!lines.length) return { changed: false, said: 'the article says nothing more that can stand on a card' };
    story.summary = lines[0];
    story.summaryFrom = 'article';
    story.details = lines;
    if (article.source) story.readFrom = article.source;
    return { changed: true, said: `a second card, ${count(lines.length)} from the article` };
  }

  const have = moreLinesOf(story).length;
  if (have >= MOST_MORE) return { changed: false, said: `it already has ${MOST_MORE} cards more than the usual — that is the most a post carries` };
  if (article.whole === false)
    return { changed: false, said: 'the newsroom gives its article as one unbroken run of text, so nothing further down it is printed' };
  const lines = moreFromTheArticle(article, headline, { printed: printedOn(story), avoid });
  if (!lines.length) return { changed: false, said: 'the article has nothing more that can stand on a card' };
  // What is stored is what is drawn: cards that the drawing would refuse
  // (an older edition's, from before a rule) are not kept in the count.
  story.more = [...moreLinesOf(story), lines];
  if (article.source && !story.readFrom) story.readFrom = article.source;
  return { changed: true, said: `one more card, ${count(lines.length)} from the article` };
}
const count = n => (n === 1 ? 'one sentence' : `${n} sentences`);

/* This photograph does not fit: it is not used again for this story. What
   is tried next is decided where pictures are found (automation/render.mjs)
   — another newsroom's, or none. */
export function passPicture(story) {
  /* One taken off is looked for again (2026-12-21: "we dont have any news
     reels" — three of the midday's stories had lost a wrong picture, and a
     Reel needs a right one): another newsroom's, never the one taken off. */
  if (story.noPhoto) {
    delete story.noPhoto;
    const was = story.photo && (story.photo.pageUrl || story.photo.url);
    if (was) story.photoPassed = [...new Set([...(story.photoPassed || []), was, story.photo.url].filter(Boolean))];
    return { changed: true, said: 'another newsroom’s picture is looked for' };
  }
  if (!story.photo) return { changed: false, said: 'it has no picture to change' };
  const id = story.photo.pageUrl || story.photo.url;
  if (!id) { story.noPhoto = true; return { changed: true, said: 'the picture is taken off' }; }
  story.photoPassed = [...new Set([...(story.photoPassed || []), id])];
  return { changed: true, said: 'the picture is taken off; another newsroom’s is used if there is one' };
}

export function noPicture(story) {
  const had = !!story.photo;
  story.noPhoto = true;
  // Remembered, so a picture looked for later is never this one again.
  const id = story.photo && (story.photo.pageUrl || story.photo.url);
  if (id) story.photoPassed = [...new Set([...(story.photoPassed || []), id, story.photo.url].filter(Boolean))];
  return had ? { changed: true, said: 'the picture is taken off' }
             : { changed: false, said: 'it already goes out without a picture' };
}

/* Mark that a post is not as it was offered. The app shows the new cards
   (its pictures are fetched afresh when this changes), and an approval
   written against the old ones is not carried out (lib/plan.mjs). */
export function stamp(edition, story, now = Date.now()) {
  story.revised = (Number(story.revised) || 0) + 1;
  edition.revisedAt = new Date(now).toISOString();
  return story.revised;
}

/* Whose article to open, best first: the one the second card was read
   from, so that more of the story goes on from where it stopped; then the
   others. Aggregators' links are passed over where they are read. */
export function whoToRead(story) {
  const versions = (story.framing?.versions || []).filter(v => v?.link && !v.republisher);
  const carried = (story.sources || []).filter(s => s?.link);
  const all = [...versions.map(v => ({ link: v.link, title: v.title, source: v.source })),
               ...carried.map(s => ({ link: s.link, title: s.title || story.original || story.headline, source: s.source }))];
  const seen = new Set();
  const uniq = all.filter(t => !seen.has(t.link) && seen.add(t.link));
  const first = story.readFrom ? uniq.filter(t => t.source === story.readFrom) : [];
  return [...first, ...uniq.filter(t => !first.includes(t))];
}
