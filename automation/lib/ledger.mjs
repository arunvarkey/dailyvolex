/* The permanent record of what went out.
 *
 * data/ledger.json is the only thing in this repository that outlives a day.
 * The next run reads it to avoid repeating a story, and a correction reads it
 * to find the media id of the post it has to be attached to — so an entry
 * that is wrong is a story published twice, or a correction pinned to the
 * wrong post.
 *
 * It was forty lines of JavaScript inside a `node -e` string inside a `run:`
 * block inside approve.yml, which is to say it ran for the first time in
 * production every time it changed.
 *
 * Pure. The caller reads and writes the files.
 */

import { detailLinesOf } from './compose.mjs';
import { bestLink } from './readmore.mjs';

const KEEP = 400;        // plenty to catch repeats, small enough to stay quick

/* Add what an approval actually published to the record.
 *
 * `plan`      what dv.mjs plan decided — posts, in order, with their kinds
 * `published` what publish.mjs got back from Instagram, one per post
 * `edition`   the stories behind each post
 */
export function record(ledger, { edition, plan, published = [], issue = null, now = null,
                                 onlyPublished = false }) {
  const at = now || new Date().toISOString();
  const planned = (plan?.posts || []);

  /* What came back from Instagram, keyed by the post it belongs to.
   *
   * Keying on section was a real bug twice over. First the moment reels
   * existed: a carousel and a reel of the same section both carry section
   * "top", so the later one — the reel — won, and every story in the record
   * got the reel's media id. Then again when a section became a post per
   * story: top-1, top-2 and top-3 are all "top:carousel", so two of the three
   * media ids were thrown away and all three stories were recorded against
   * whichever receipt happened to be last. A correction is found through this
   * record, so a wrong id here comments on the wrong post. */
  const byPost = new Map();
  for (const p of published || []) {
    // A publish run by hand from the command line carries no post id.
    byPost.set(`${p.section || 'post'}:${p.kind}`, p);
    if (p.post) byPost.set(p.post, p);
  }
  const receipt = p => byPost.get(p.id) || byPost.get(`${p.section || 'post'}:${p.kind}`) || {};

  const sectionsById = new Map((edition?.sections || []).map(s => [s.id, s]));

  /* One row per post, which is one row per story. Walked from the plan rather
     than from the edition: approving top-2 publishes one story, and recording
     the whole section would claim two stories were posted that were not — and
     the next run reads this to decide what it has already covered. */
  const items = [];
  for (const [i, p] of planned.entries()) {
    if (p.kind === 'reel') continue;          // recorded on the post it follows
    /* Only what Instagram gave a receipt for, when asked. Posts now go out
       minutes apart over an hour or two, so a run can fail with some of
       them out and some not — and writing them all down would tell the app
       the rest were posted, and the next edition that their stories had
       been covered. */
    if (onlyPublished && !byPost.has(p.id)) continue;
    const section = sectionsById.get(p.section) || {};
    // The post was named with its story's headline; that is the link back.
    /* A round-up is a post of many stories, and it is recorded as itself.
       Recorded as its first story — which is what "the first story of the
       section" would make it — the record would say that story had gone out
       again, the app would mark it Posted, and the next edition would count
       it covered, on the strength of one line on a card. */
    /* So is a Reel made from a clip of a story (lib/clip.mjs). The cards of
       that story are another post, on offer beside it; recorded as the
       story, the Reel going out would tell the app the cards had, and the
       owner could no longer post them. */
    const story = (p.digest || p.of) ? {}
      : (section.stories || []).find(s => (s.display || s.headline) === p.label)
        || (section.stories || [])[0] || {};
    const post = receipt(p);
    // plan.mjs emits a section's reel directly after the post it was made
    // from, so that pairing is the one to record.
    const next = planned[i + 1];
    const reel = next?.kind === 'reel' && next.section === p.section ? receipt(next) : null;

    items.push({
      title: story.original || story.headline || p.label,
      // Our own headline, which is what the app says went out; the title is the newsroom's, for matching.
      ...(story.display && story.display !== (story.original || story.headline) ? { head: story.display } : {}),
      link: story.link || null,
      section: p.section || null,
      post: p.id || null,
      /* What the Posted tab of the app draws a row from: the label printed
         on the card, the edition it came out of, and the first card, which
         is the picture of the post. Without them the record could say that
         something went out and not show what. */
      category: story.category || (p.digest ? 'ROUND-UP' : p.of ? 'REEL' : null),
      edition: edition?.id || null,
      // The still that stands for it: a video's first file is not a picture.
      cover: p.poster || (p.files || [])[0] || null,
      issue: issue == null ? null : Number(issue),
      mediaId: post.mediaId || null,
      permalink: post.permalink || null,
      // Recorded separately rather than in place of the carousel's, so the
      // reel is in the history without displacing the post of record.
      ...(reel ? { reelMediaId: reel.mediaId || null,
                   reelPermalink: reel.permalink || null } : {}),
      kind: story.kind || p.kind || null,
      // Where it went, when that was not the feed. A story is gone in a
      // day, and the screens that show this row need to know that it is.
      ...(p.as ? { as: p.as } : {}),
      ...(p.of ? { of: p.of } : {}),
      // Where it is on the Facebook Page, when it went there too
      // (lib/facebook.mjs): beside Instagram's, never in place of it.
      ...(post.facebook?.id ? { fbId: post.facebook.id, fbPermalink: post.facebook.permalink || null } : {}),
      // …and on Threads (lib/threads.mjs), held to the same.
      ...(post.threads?.id ? { threadsId: post.threads.id, threadsPermalink: post.threads.permalink || null } : {}),
      /* What the public page shows of it: the line the post's second card
         carried, and where the article itself is — the direct address at
         one of the newsrooms that carried it, where the link above may be
         an aggregator's. Kept here because the page is made from the record
         alone, and the edition these came from is pruned within the week. */
      ...(p.digest || p.of ? {} : { line: detailLinesOf(story).join(' '), more: bestLink(story) || '' }),
      /* Why the ranking expected this one to be passed on.
       *
       * Recorded beside the media id so that what was predicted and what
       * happened end up in the same row. Without it the loop cannot close:
       * reach and shares arrive later keyed on the media id, and there would
       * be nothing to attribute them to. */
      shareReasons: story.shareReasons || [],
      posted: at,
    });
  }

  const posted = Array.isArray(ledger?.posted) ? [...ledger.posted] : [];

  /* Mark the corrected post in the record. A correction that is not visible
     in the history is a correction only the reader knows about, and the
     history is what the next run checks.
     Taken from the post that was published rather than from the first story
     of its section: a correction is its own post now, and reading the section
     would mark whatever happened to be listed first. */
  const corrected = new Set(planned.flatMap(p => {
    const section = sectionsById.get(p.section) || {};
    const story = (section.stories || []).find(s => (s.display || s.headline) === p.label)
      || (section.stories || [])[0];
    const id = story?.corrects?.mediaId;
    return id ? [id] : [];
  }));
  for (const rec of posted)
    if (corrected.has(rec.mediaId)) {
      rec.corrected = at;
      rec.correctedBy = issue == null ? null : Number(issue);
    }

  return {
    ...ledger,
    posted: [...items, ...posted].slice(0, KEEP),
    updated: at,
  };
}
