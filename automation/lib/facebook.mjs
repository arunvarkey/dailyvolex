/* The same post, on the Facebook Page — after Instagram, never instead.
 *
 * The owner asked for the news to go to Facebook at the same time. An
 * Instagram account that is published to through Meta's Graph API is linked
 * to a Facebook Page — that is how the credential was made — so the Page is
 * already known to the credential this channel publishes with, and, if the
 * credential was given the permission, can be posted to with it. No second
 * secret, and no second place that decides what goes out: a post goes to
 * the Page only when it has just gone to Instagram, in the same step, on
 * the same approval.
 *
 * INSTAGRAM IS THE POST OF RECORD. Nothing here can stop, delay or fail an
 * Instagram post: it is asked after Instagram has answered and its receipt
 * is written down, and whatever goes wrong here is said and passed over.
 * A post that is on Instagram and not on Facebook is a post; the reverse
 * never happens.
 *
 * WHAT GOES. A post's cards, as a post of photographs with the same caption
 * and each card's description; a Reel or a video, as a video with the same
 * caption. Not yet: the round-up's Stories, and the comment that pins a
 * correction to the post it corrects — said when they are passed over.
 *
 * This file is the deciding and the asking, with the asking injected
 * (`graph`) so that it is tested without Meta. automation/publish.mjs is
 * the only thing that calls it with a real one.
 */

/* A switch a commit can turn. On, because the owner asked (2026-12-07). */
export const ALSO_ON_FACEBOOK = true;

/* How many Reels a day go to the Page; null is all of them.
 *
 * The owner, 2026-12-27: “we are not getting view now we need to learn form insights”. Set in the order they went out, counting a day
 * from midnight in California (1:30 pm India), the views on the Page were, on the 24th: 213 256 116 15 58 45, then 0 6 8 0 11 0 5 0 …;
 * on the 25th: 168 320 43 3 47 39, then 5 1 18 7 9 …; on the 26th: 126 182 27 10 149 14, then 0 1 0 18. Of the 48 Reels after a day's
 * sixth, not one had more than 18, and the middle one had 3. A small Page is shown to people a few times a day, and what comes after is not shown.
 * So its six are to be the day's best, and the rest go to Instagram and Threads alone. Switched on by the owner's word, 29 December 2026: "alright 6 for facebook". */
export const REELS_A_DAY = 6;
export const PAGE_DAY = 'America/Los_Angeles';
const dayThere = t => new Date(t).toLocaleDateString('en-CA', { timeZone: PAGE_DAY });

/* Has the Page had its Reels for the day? `rows` are the posts that went out (data/ledger.json), `here` those of this run. */
export function pageIsFull({ rows = [], here = 0, now = Date.now(), most = REELS_A_DAY } = {}) {
  if (!Number.isFinite(most)) return false;
  const today = dayThere(now);
  return rows.filter(r => r?.kind === 'video' && r.fbId && r.posted && dayThere(r.posted) === today).length + here >= most;
}

/* What the credential has to have been given, to post to a Page. */
export const NEEDS = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'];

const text = v => String(v == null ? '' : v);

/* Can this credential post to the Page that goes with the Instagram
 * account? Pure: what Meta said, in; a verdict a person can read, out.
 *
 *   debug     /debug_token's `data` — { type, scopes, is_valid }
 *   me        /me?fields=id,name,instagram_business_account — the Page
 *             itself when the credential is a Page's
 *   accounts  /me/accounts — the Pages a person's credential can act for
 *   igUserId  the Instagram account, when it is known (the publisher knows;
 *             the check does not need to)
 *
 * Returns { ready, type, missing, page, why }.
 */
export function readiness({ debug = null, me = null, accounts = [] } = {}, igUserId = null, { own = false } = {}) {
  const type = text(debug?.type).toUpperCase() || 'UNKNOWN';
  const scopes = new Set(debug?.scopes || []);
  const missing = debug?.scopes ? NEEDS.filter(s => !scopes.has(s)) : [];
  const linked = p => p?.instagram_business_account?.id;
  let pages = [];
  if (type === 'PAGE' && me?.id) pages = [me];
  else pages = (accounts || []).filter(Boolean);
  let mine = igUserId ? pages.filter(p => text(linked(p)) === text(igUserId)) : pages.filter(linked);
  /* A key made for the Page (FB_ACCESS_TOKEN) was given the Page by name,
     in Meta's own window: "tick the Page this app may act for". If it sees
     one Page, that is the Page — whether or not Instagram is linked to it.
     The owner's Facebook Page was made on 2026-12-11 and is linked to
     nothing; the Instagram key was left exactly as it was. */
  if (own && !mine.length && pages.length === 1) mine = pages;
  const page = mine.length === 1 ? mine[0] : null;
  const say = p => (p ? { name: p.name || '(unnamed)', instagram: p.instagram_business_account?.username || null } : null);
  if (debug && debug.is_valid === false) return { ready: false, type, missing, page: null, why: 'the credential is no longer valid' };
  if (!pages.length) return { ready: false, type, missing, page: null,
    why: missing.includes('pages_show_list')
      ? 'the credential was not given leave to see the Facebook Page (pages_show_list)'
      : 'no Facebook Page can be seen with this credential' };
  if (!page) return { ready: false, type, missing, page: null,
    why: mine.length > 1 ? `${mine.length} Facebook Pages are linked to an Instagram account, and it is not known which is the channel’s`
      : own ? `this key can see ${pages.length} Facebook Pages, and it is not known which is the channel’s — make it again and tick only the one`
      : 'none of the Facebook Pages this credential can see is linked to the Instagram account' };
  if (missing.includes('pages_manage_posts')) return { ready: false, type, missing, page: say(page),
    why: 'the credential can see the Page and was not given leave to post to it (pages_manage_posts)' };
  if (Array.isArray(page.tasks) && !page.tasks.includes('CREATE_CONTENT')) return { ready: false, type, missing, page: say(page),
    why: 'the person the credential belongs to may not create posts on the Page' };
  return { ready: true, type, missing, page: say(page), why: null };
}

/* The Page to post to, and the credential that posts to it.
 *
 *   get(path, params) → JSON     asks Meta; throws on an error
 *
 * Returns { id, name, token } or { why }. A Page's own credential is used
 * as it is; a person's is exchanged for the Page's, which Meta hands over
 * with the list of Pages.
 */
export async function findPage(token, igUserId, { get, own = false }) {
  let debug = null;
  try { debug = (await get('debug_token', { input_token: token, access_token: token })).data || null; } catch { /* asked below anyway */ }
  /* A Page's own credential is not allowed to ask what it is (Meta answers
     that only to the app's developer). It can be asked WHO it is: a Page
     has an Instagram account linked to it, and a person does not have that
     to be asked about — the question itself is refused for a person. */
  let me = null;
  try { me = await get('me', { fields: 'id,name,instagram_business_account', access_token: token }); } catch { /* a person's */ }
  if (text(debug?.type).toUpperCase() === 'PAGE' || me?.instagram_business_account) {
    if (!me) return { why: 'the Page the credential belongs to could not be read' };
    const r = readiness({ debug: { ...(debug || {}), type: 'PAGE' }, me }, igUserId, { own });
    return r.ready ? { id: me.id, name: me.name, token } : { why: r.why };
  }
  const got = await get('me/accounts', { fields: 'id,name,access_token,tasks,instagram_business_account', limit: '100', access_token: token });
  const accounts = got?.data || [];
  const r = readiness({ debug, accounts }, igUserId, { own });
  if (!r.ready) return { why: r.why };
  const page = accounts.find(p => text(p.instagram_business_account?.id) === text(igUserId))
    || accounts.find(p => p.instagram_business_account?.id)
    || (own && accounts.length === 1 ? accounts[0] : null);
  if (!page?.access_token) return { why: 'Meta did not hand over the Page’s own credential' };
  return { id: page.id, name: page.name, token: page.access_token };
}

/* What a post is, to the Page: 'photos' | 'video' | null (not put there). */
export function whatGoes(spec) {
  if (spec?.as === 'story') return { kind: null, why: 'Stories are not put on Facebook yet' };
  if (spec?.kind === 'reel' || spec?.kind === 'video') return { kind: 'video', why: null };
  if ((spec?.urls || []).length) return { kind: 'photos', why: null };
  return { kind: null, why: 'there is nothing in it to post' };
}

/* The caption, for the Page. The same words; an Instagram name is not a
   name there, so "@dailyvolex" is the channel's name written out. */
export function captionForPage(caption) {
  return text(caption).replace(/@dailyvolex\b/gi, 'DailyVolex').trim().slice(0, 5000);
}

/* Put one post on the Page.
 *
 *   page    { id, token }
 *   spec    what the publisher was given: { kind, urls, caption, alts, as }
 *   post(path, params) → JSON, get(path, params) → JSON
 *
 * Returns { id, permalink } — or { skipped: why }. Throws what Meta refuses;
 * the caller says so and carries on.
 */
/* Meta fetches a card from our site itself, and once in a while says there is no picture there when there is (code 324: the RTI
 * activist's post, 2026-12-27, whose other cards it never asked for). It is asked again, twice at most, for that answer alone. */
const NO_PICTURE = /\bcode 324\b|missing or invalid image/i;
export async function askedAgain(ask, { pause = ms => new Promise(r => setTimeout(r, ms)), times = 2, wait = 15000 } = {}) {
  for (let i = 0; ; i++) {
    try { return await ask(); } catch (e) { if (i >= times || !NO_PICTURE.test(text(e?.message || e))) throw e; }
    await pause(wait * (i + 1));
  }
}

export async function postToPage(page, spec, { post, get, video = null, cover = null, postFile = null, pause }) {
  const goes = whatGoes(spec);
  if (!goes.kind) return { skipped: goes.why };
  const message = captionForPage(spec.caption);
  let id = null;
  if (goes.kind === 'video') {
    /* With its cover, as on Instagram (the owner, 2026-12-22: "every reel
       should have one … the same with threads and facebook"): Meta's own
       page gives `thumb`, the picture's bytes, on this very call. If Meta
       says no to the call, nothing was put up, and it goes without. An
       answer that never came is not a no: it is not asked twice. */
    const params = { file_url: video || spec.urls[0], description: message, access_token: page.token };
    let made = null;
    if (cover && postFile) {
      try { made = await postFile(`${page.id}/videos`, params, { thumb: cover }); }
      catch (e) { if (!e?.refused) throw e; }
    }
    made = made || await post(`${page.id}/videos`, params);
    id = made.id;
  } else {
    // Each card is sent unpublished, with its description, and the post is
    // the cards together under the caption: one post, as on Instagram.
    const photos = [];
    for (const [i, url] of spec.urls.entries()) {
      const p = await askedAgain(() => post(`${page.id}/photos`, { url, published: 'false', access_token: page.token,
        ...((spec.alts || [])[i] ? { alt_text_custom: text(spec.alts[i]).slice(0, 1000) } : {}) }), { pause });
      photos.push(p.id);
    }
    const params = { message, access_token: page.token };
    photos.forEach((pid, i) => { params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: pid }); });
    const made = await post(`${page.id}/feed`, params);
    id = made.id;
  }
  let permalink = null;
  try { permalink = (await get(id, { fields: goes.kind === 'video' ? 'permalink_url' : 'permalink_url', access_token: page.token })).permalink_url || null; }
  catch { /* a post without its address is still a post */ }
  if (permalink && permalink.startsWith('/')) permalink = `https://www.facebook.com${permalink}`;
  return { id, permalink };
}

/* Nothing Meta says back is printed with the credential in it. */
export function redact(s, ...tokens) {
  let out = text(s).replace(/access_token=[^&\s"']+/gi, 'access_token=***');
  for (const t of tokens) if (t && t.length >= 8) out = out.split(t).join('***');
  return out;
}
