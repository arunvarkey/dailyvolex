/* The same post, on Threads — after Instagram, never instead.
 *
 * The owner asked (2026-12-10) for every post to go to Threads and to the
 * Facebook Page at the same time as it goes to Instagram. The Page is
 * lib/facebook.mjs; this is Threads, and it is held to the same rule.
 *
 * INSTAGRAM IS THE POST OF RECORD. Nothing here can stop, delay or fail an
 * Instagram post: it is asked after Instagram has answered and its receipt
 * is written down (and after the Page has been asked), and whatever goes
 * wrong here is said and passed over. A post that is on Instagram and not
 * on Threads is a post; the reverse never happens.
 *
 * WHAT GOES. A post's cards, as one Threads post of pictures with each
 * card's description; a Reel or a video, as a video. Above them the
 * caption's own words, as many whole sentences of them as Threads has room
 * for — nothing is reworded and nothing is written for Threads. Not the
 * round-up's Stories: Threads has none.
 *
 * ITS OWN CREDENTIAL. Threads does not take Instagram's: it is a separate
 * service at a separate address with a separate key. So there is a second
 * secret — THREADS_ACCESS_TOKEN (and, if the owner likes, THREADS_USER_ID;
 * without it the account is asked for by the key) — read by the one step
 * that reads Instagram's, and by nothing else. Where it is not set, this
 * says so once and does nothing.
 *
 * WHAT WAS READ, on Meta's own pages, 2026-12-10 (developers.facebook.com
 * /docs/threads/…):
 *   - the service answers at graph.threads.net and graph.threads.com, /v1.0;
 *   - a post is made in two steps: POST {user}/threads makes a container
 *     (media_type IMAGE | VIDEO | CAROUSEL | TEXT; image_url / video_url;
 *     text; alt_text, 1,000 characters at most), POST {user}/threads_publish
 *     with creation_id publishes it; "wait about 30 seconds" between them,
 *     or ask the container: GET {container}?fields=status,error_message →
 *     IN_PROGRESS | FINISHED | PUBLISHED | ERROR | EXPIRED;
 *   - a carousel is 2 to 20 items, each made with is_carousel_item=true,
 *     then one CAROUSEL container whose `children` is their ids, comma-
 *     separated;
 *   - text is 500 characters, and an emoji counts as its bytes;
 *   - GET {post}?fields=id,permalink gives where it is;
 *   - GET me?fields=id,username says whose key it is;
 *   - publishing needs threads_basic and threads_content_publish; a key
 *     lasts 60 days and can be renewed once it is a day old; 250 posts a
 *     day, a carousel counting as one.
 * NOT confirmed there: what happens to text over the limit on a post of
 * pictures (so it is kept inside the limit), and a button in the dashboard
 * that makes a key without the sign-in page (the owner's steps say to look
 * for one, and what to do if it is not there).
 *
 * This file is the deciding and the asking, with the asking injected so
 * that it is tested without Meta. automation/publish.mjs is the only thing
 * that calls it with a real one.
 */

import { splitSentences } from './voice.mjs';

/* A switch a commit can turn. On, because the owner asked (2026-12-10). */
export const ALSO_ON_THREADS = true;

/* What the credential has to have been given, to post. */
export const NEEDS = ['threads_basic', 'threads_content_publish'];

export const TEXT_MOST = 500;      // bytes, since an emoji counts as its bytes
export const MOST_CARDS = 20;
export const ALT_MOST = 1000;

const text = v => String(v == null ? '' : v);
const bytes = s => new TextEncoder().encode(text(s)).length;

/* What a post is, to Threads: 'carousel' | 'image' | 'video' | null. */
export function whatGoes(spec) {
  if (spec?.as === 'story') return { kind: null, why: 'Threads has no Stories' };
  if (spec?.kind === 'reel' || spec?.kind === 'video')
    return (spec?.urls || []).length ? { kind: 'video', why: null } : { kind: null, why: 'there is nothing in it to post' };
  const n = (spec?.urls || []).length;
  if (n >= 2) return { kind: 'carousel', why: null };
  if (n === 1) return { kind: 'image', why: null };
  return { kind: null, why: 'there is nothing in it to post' };
}

/* The words above the pictures: the caption's own, as far as they fit.
 *
 * A caption is paragraphs — the headline, what the second card says, the
 * channel's sign-off, a line of hashtags. Each is taken whole while there
 * is room. One that does not fit gives the whole sentences of it that do,
 * and nothing after it is taken: a post does not skip part of the story to
 * reach its own sign-off. The line of hashtags is left out — Threads takes
 * one topic a post, and five words with a # before them are not it.
 *
 * Nothing is cut inside a sentence and nothing is reworded. A headline
 * that will not fit by itself gives no words at all; the cards carry it.
 */
export function textForThreads(caption, most = TEXT_MOST) {
  const paragraphs = text(caption).replace(/\r/g, '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
    .filter(p => !/^(?:#[\p{L}\p{N}_]+\s*)+$/u.test(p));
  const out = [];
  const fits = more => bytes([...out, more].join('\n\n')) <= most;
  for (const p of paragraphs) {
    if (fits(p)) { out.push(p); continue; }
    let kept = '';
    for (const s of splitSentences(p)) {
      const longer = kept ? `${kept} ${s}` : s;
      if (!fits(longer)) break;
      kept = longer;
    }
    if (kept) out.push(kept);
    break;
  }
  return out.join('\n\n');
}

/* Wait for a container to be ready to publish.
 *
 * Asked, rather than counted to thirty: FINISHED is ready, ERROR and
 * EXPIRED are not going to be, and anything else is asked again after a
 * pause. If Threads will not say, the thirty seconds its own page gives are
 * waited once and the post is tried.
 */
export async function ready(containerId, account, { get, pause, slow = false }) {
  const tries = slow ? 11 : 10, gap = slow ? 30000 : 6000;
  for (let i = 0; i < tries; i++) {
    let got;
    try { got = await get(containerId, { fields: 'status,error_message', access_token: account.token }); }
    catch { await pause(30000); return; }
    const status = text(got?.status).toUpperCase();
    if (status === 'FINISHED' || status === 'PUBLISHED') return;
    if (status === 'ERROR' || status === 'EXPIRED')
      throw new Error(`Threads could not take it (${text(got?.error_message) || status})`);
    await pause(gap);
  }
  throw new Error('Threads was still working on it when the waiting ran out');
}

/* Put one post on Threads.
 *
 *   account { id, token }
 *   spec    what the publisher was given: { kind, urls, caption, alts, as }
 *   post(path, params) → JSON, get(path, params) → JSON, pause(ms)
 *
 * Returns { id, permalink } — or { skipped: why }. Throws what Threads
 * refuses; the caller says so and carries on.
 */
export async function postToThreads(account, spec, { post, get, pause = ms => new Promise(r => setTimeout(r, ms)), video = null }) {
  const goes = whatGoes(spec);
  if (!goes.kind) return { skipped: goes.why };
  const words = textForThreads(spec.caption);
  const said = words ? { text: words } : {};
  const alt = i => ((spec.alts || [])[i] ? { alt_text: text(spec.alts[i]).slice(0, ALT_MOST) } : {});
  const make = params => post(`${account.id}/threads`, { ...params, access_token: account.token });

  let container;
  if (goes.kind === 'video') {
    // A voice made by a model is said, as on Instagram (the owner, 2026-12-19: "AI voice with label").
    container = await make({ media_type: 'VIDEO', video_url: video || spec.urls[0], ...said, ...(spec.ai ? { is_made_with_ai: 'true' } : {}) });
  } else if (goes.kind === 'image') {
    container = await make({ media_type: 'IMAGE', image_url: spec.urls[0], ...said, ...alt(0) });
  } else {
    // Each card with its description, and the post is the cards together
    // under the words: one post, as on Instagram.
    const children = [];
    for (const [i, url] of spec.urls.slice(0, MOST_CARDS).entries())
      children.push((await make({ media_type: 'IMAGE', is_carousel_item: 'true', image_url: url, ...alt(i) })).id);
    /* Each picture must be finished before the cards are put together.
       The first post that went to Threads (2026-12-12, IMF and Nepal) was
       refused at this step — "The children with IDs … are invalid,
       nonexistent, or expired" — because only the whole was waited for. */
    for (const id of children) await ready(id, account, { get, pause });
    container = await make({ media_type: 'CAROUSEL', children: children.join(','), ...said });
  }
  await ready(container.id, account, { get, pause, slow: goes.kind === 'video' });
  const made = await post(`${account.id}/threads_publish`, { creation_id: container.id, access_token: account.token });

  let permalink = null;
  try { permalink = (await get(made.id, { fields: 'id,permalink', access_token: account.token })).permalink || null; }
  catch { /* a post without its address is still a post */ }
  return { id: made.id, permalink };
}

/* Can this credential post? Pure: what Threads said, in; a verdict a
 * person can read, out.
 *
 *   me      GET me?fields=id,username — or null if it would not say
 *   debug   GET debug_token's `data` — { is_valid, scopes, expires_at } — or null
 */
export function readiness({ me = null, debug = null, now = Date.now() } = {}) {
  if (!me?.id) return { ready: false, why: 'Threads does not know this key — it may be Instagram’s, or it may have run out' };
  const scopes = Array.isArray(debug?.scopes) ? debug.scopes : null;
  const missing = scopes ? NEEDS.filter(n => !scopes.includes(n)) : [];
  const days = debug?.expires_at ? Math.floor((debug.expires_at * 1000 - now) / 86400000) : null;
  const who = me.username ? `@${me.username}` : 'an account';
  if (debug?.is_valid === false) return { ready: false, who, days, missing, why: 'the key is no longer valid' };
  if (days != null && days < 0) return { ready: false, who, days, missing, why: 'the key has run out' };
  if (missing.includes('threads_content_publish'))
    return { ready: false, who, days, missing, why: 'the key can read the account and was not given leave to post to it (threads_content_publish)' };
  return { ready: true, who, days, missing, why: null };
}

/* Nothing Threads says back is printed with a credential in it. */
export function redact(s, ...tokens) {
  let out = text(s).replace(/access_token=[^&\s"']+/gi, 'access_token=***');
  for (const t of tokens) if (t && t.length >= 8) out = out.split(t).join('***');
  return out;
}
