#!/usr/bin/env node
/* Can the channel's credential post to its Facebook Page?
 *
 * The owner asked for posts to go to Facebook as well. Whether they can,
 * with the credential there already is, is a fact about that credential:
 * which permissions it was given, and whether the Page that goes with the
 * Instagram account can be seen with it. This asks, and says — in words a
 * person can act on, and with nothing in them that is a secret: not the
 * credential, not an id. A Page's name is on the Page.
 *
 * IT READS. It posts nothing and changes nothing.
 *
 *   node automation/facebook-check.mjs
 */

import { readiness, redact, NEEDS } from './lib/facebook.mjs';

const GRAPH = 'https://graph.facebook.com/v21.0';
/* The Page's own key where there is one (FB_ACCESS_TOKEN); the Instagram
   key otherwise, as it was before the Page had one. Which is said, because
   the answer means different things. */
const own = !!process.env.FB_ACCESS_TOKEN;
const token = process.env.FB_ACCESS_TOKEN || process.env.IG_ACCESS_TOKEN;

async function get(path, params) {
  const res = await fetch(`${GRAPH}/${path}?${new URLSearchParams(params)}`);
  const body = await res.text();
  let json; try { json = JSON.parse(body); } catch { json = { raw: body }; }
  if (!res.ok || json.error) throw new Error(redact(json.error?.message || `HTTP ${res.status}`, token));
  return json;
}

if (!token) {
  console.log('No credential is set here, so there is nothing to ask.');
  process.exit(0);
}

console.log(own ? 'Asking with the Facebook key (FB_ACCESS_TOKEN).'
  : 'There is no Facebook key yet (FB_ACCESS_TOKEN is not saved) — asking with the Instagram key, as before.');
let debug = null, me = null, accounts = [];
const said = [];
try { debug = (await get('debug_token', { input_token: token, access_token: token })).data || null; }
catch (e) { said.push(`what the credential is could not be read: ${e.message}`); }
let type = String(debug?.type || '').toUpperCase();
/* A Page's own credential may not ask what it is. It can be asked who it
   is: only a Page has an Instagram account linked to it to be asked about. */
/* …and what kind of thing it speaks for: Meta says, of any node, what it
   is. A person's name is theirs and is never printed; a Page's is on the
   Page. */
let node = null;
try { node = String((await get('me', { metadata: '1', access_token: token })).metadata?.type || '').toLowerCase() || null; }
catch (e) { said.push(`what it speaks for could not be read: ${e.message}`); }
if (node) console.log(`It speaks for: a ${node}.`);
try { me = await get('me', { fields: 'id,name,instagram_business_account{username}', access_token: token }); }
catch (e) { me = null; if (node === 'page') said.push(`the Page’s Instagram account could not be read: ${e.message}`); }
if (node === 'page' && !me) { try { me = await get('me', { fields: 'id,name', access_token: token }); } catch { /* said above */ } }
if (me && node !== 'page') me = null;
if (node === 'page' || me?.instagram_business_account) type = 'PAGE';
/* The Instagram accounts it can reach another way — through a business,
   not a Page it lists — counted, not named. */
if (type !== 'PAGE') {
  for (const [what, path, fields] of [['businesses', 'me/businesses', 'id'], ['Instagram accounts through its businesses', 'me/businesses', 'instagram_business_accounts{id}'],
                                      ['Pages assigned to it', 'me/assigned_pages', 'id']]) {
    try { const got = await get(path, { fields, limit: '25', access_token: token });
      const n = fields.startsWith('instagram') ? (got.data || []).reduce((s, b) => s + ((b.instagram_business_accounts?.data || []).length), 0) : (got.data || []).length;
      console.log(`  ${what}: ${n}`); }
    catch (e) { console.log(`  ${what}: could not be asked (${e.message.slice(0, 90)})`); }
  }
}
if (type === 'PAGE' && me && !debug) said.length = 0;
try {
  if (type !== 'PAGE') accounts = (await get('me/accounts', { fields: 'id,name,tasks,instagram_business_account{username}', limit: '100', access_token: token })).data || [];
} catch (e) { said.push(`the Pages could not be listed: ${e.message}`); }

/* The Page as anybody sees it, field by field, so that one it will not say loses no other. The owner, 2026-12-26: "i have a daily volex
   page and daily volex facebook account i dont understand what is happening" — this is the one our posts go to. All of it is on the Page. */
const seen = type === 'PAGE' ? 'me' : accounts.length === 1 ? accounts[0].id : (accounts.find(a => a.instagram_business_account) || accounts[0])?.id;
if (accounts.length > 1) console.log(`  This key looks after ${accounts.length} Pages: ${accounts.map(a => `“${a.name}”${a.instagram_business_account ? ' (with the Instagram account)' : ''}`).join(', ')}`);
if (seen) {
  for (const [f, say] of [['name', 'its name'], ['link', 'its address'], ['username', 'its @name'], ['category', 'what it is'], ['followers_count', 'followers'], ['fan_count', 'likes'], ['is_published', 'public'],
                          ['has_transitioned_to_new_page_experience', 'a new-style Page (it has a profile of its own to switch into)'], ['about', 'about'], ['website', 'website'], ['verification_status', 'verified']]) {
    try { const got = (await get(seen, { fields: f, access_token: token }))[f]; console.log(`  THE PAGE — ${say}: ${got ?? 'nothing there'}`); }
    catch (e) { console.log(`  THE PAGE — ${say}: could not be asked (${e.message.slice(0, 80)})`); }
  }
  try {
    const posts = (await get(`${seen}/published_posts`, { fields: 'created_time,permalink_url,is_hidden,is_published', limit: '100', access_token: token })).data || [];
    console.log(`  THE PAGE — last ${posts.length} posts: ${posts.filter(x => x.is_hidden).length} hidden; newest ${posts.slice(0, 4).map(x => `${x.created_time?.slice(0, 16)} ${x.permalink_url}`).join(' · ')}`);
  } catch (e) { console.log(`  THE PAGE — its posts: could not be asked (${e.message.slice(0, 100)})`); }
}
const r = readiness({ debug: debug || (type === 'PAGE' ? { type: 'PAGE' } : null), me, accounts }, null, { own });
/* How long the key lasts, where Meta says: a key from the Explorer lasts an
   hour or two until it is extended, and sixty days after. */
if (debug && Number.isFinite(debug.expires_at)) {
  if (debug.expires_at === 0) console.log('The key does not run out.');
  else {
    const hours = (debug.expires_at * 1000 - Date.now()) / 3600000;
    console.log(hours < 0 ? 'The key HAS RUN OUT.'
      : hours < 48 ? `The key runs out in about ${Math.max(1, Math.round(hours))} hour(s) — it was NOT EXTENDED: press “Extend Access Token” in the Access Token Tool and save the new one.`
      : `The key lasts about ${Math.round(hours / 24)} more days.`);
  }
}
console.log(`The credential is a ${type === 'PAGE' ? 'Page’s own' : type === 'USER' ? 'person’s' : type ? type.toLowerCase() : 'kind that could not be read'}.`);
if (debug?.scopes) {
  for (const s of NEEDS) console.log(`  ${debug.scopes.includes(s) ? 'has   ' : 'LACKS '} ${s}`);
  // Asked of the Instagram key only: the Page's own key is not what posts
  // to Instagram, and "LACKS" beside it read as something to mend.
  if (!own) console.log(`  ${debug.scopes.includes('instagram_content_publish') ? 'has   ' : 'LACKS '} instagram_content_publish (what posting to Instagram needs)`);
}
console.log(`Pages it can see: ${type === 'PAGE' ? (me ? 1 : 0) : accounts.length}`
  + ` · linked to an Instagram account: ${(type === 'PAGE' ? [me] : accounts).filter(p => p?.instagram_business_account).length}`);
if (r.page) console.log(`The Page: “${r.page.name}”${r.page.instagram ? ` — linked to @${r.page.instagram} on Instagram` : ''}`);
for (const s of said) console.log(`  ! ${s}`);
const unread = r.ready && !debug?.scopes;
if (unread) console.log('What it was given leave to do cannot be read from here: Meta tells that only to the app’s developer.'
  + ' Whether it may post to the Page is known when the first post is tried — and that does not touch the Instagram post.');
console.log(r.ready
  ? (unread ? 'THE PAGE IS FOUND: whether it can be posted to is known at the first post.' : 'READY: posts can go to the Page with the credential there is.')
  : `NOT READY: ${r.why}.`);
console.log(`::notice::Facebook: ${r.ready ? `the Page “${r.page.name}” is found${unread ? ' — leave to post is known at the first post' : ' and can be posted to'}` : `not ready — ${r.why}`}`);
