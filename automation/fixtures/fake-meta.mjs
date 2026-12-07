/* Meta, for the publisher's test: loaded before automation/publish.mjs
 * with `node --import`, it stands in for fetch. The publisher is not
 * changed to be tested — there is no switch in it that could point a real
 * credential somewhere else.
 *
 * FAKE_META says which Meta this is:
 *   user       a person's credential that lists the Page and may post to it
 *   page       a Page's own credential
 *   nopage     a credential that can see no Page
 *   fbfails    the Page refuses the post
 *   igfails    Instagram refuses to publish
 * Every request is written to FAKE_META_LOG, with which credential it
 * carried by name — never the credential.
 */
import { appendFileSync } from 'node:fs';

const KIND = process.env.FAKE_META || 'user';
const LOG = process.env.FAKE_META_LOG || 'work/fake-meta.log';
const IG = process.env.IG_ACCESS_TOKEN, PAGE = 'PAGE-TOKEN-0123456789';
const G = 'https://graph.facebook.com/v21.0/';
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const refuse = (message, code = 200) => json({ error: { message, code } }, 400);
let n = 0;

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  const method = (init.method || 'GET').toUpperCase();
  if (!String(input).startsWith(G)) {
    // A card or a film, asked for to see that it can be reached.
    const film = /\.mp4$/.test(url.pathname);
    return new Response(new Uint8Array(64), { status: 200, headers: { 'content-type': film
      ? (url.hostname.endsWith('github.io') ? 'video/mp4' : 'application/octet-stream') : 'image/jpeg' } });
  }
  const path = url.pathname.slice('/v21.0/'.length);
  const params = method === 'GET' ? url.searchParams : new URLSearchParams(String(init.body || ''));
  const token = params.get('access_token') || params.get('input_token');
  const who = token === IG ? 'account' : token === PAGE ? 'page' : 'unknown';
  const keys = [...params.keys()].filter(k => k !== 'access_token').sort();
  appendFileSync(LOG, JSON.stringify({ method, path, who, keys, message: params.get('message') || params.get('description') || undefined,
    published: params.get('published') || undefined, alt: params.get('alt_text_custom') || undefined, file: params.get('file_url') || undefined }) + '\n');

  const pageOf = { id: 'page1', name: 'DailyVolex', access_token: PAGE, tasks: ['CREATE_CONTENT'], instagram_business_account: { id: process.env.IG_USER_ID } };
  if (path === 'debug_token') return KIND === 'page' ? refuse('(#100) You must provide an app access token', 100)
    : json({ data: { type: 'USER', is_valid: true, scopes: KIND === 'nopage' ? ['instagram_content_publish'] : ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'instagram_content_publish'] } });
  if (path === 'me') return KIND === 'page' ? json({ id: 'page1', name: 'DailyVolex', instagram_business_account: { id: process.env.IG_USER_ID } })
    : refuse('(#100) Tried accessing nonexisting field (instagram_business_account) on node type (User)', 100);
  if (path === 'me/accounts') return json({ data: KIND === 'nopage' || KIND === 'page' ? [] : [pageOf] });
  // Instagram.
  if (path === `${process.env.IG_USER_ID}/media`) return json({ id: `container${++n}` });
  if (/^container\d+$/.test(path)) return json({ status_code: 'FINISHED' });
  if (path === `${process.env.IG_USER_ID}/media_publish`) return KIND === 'igfails' ? refuse('The media could not be published', 9007) : json({ id: 'media1' });
  if (path === 'media1') return json({ permalink: 'https://www.instagram.com/p/AAA/' });
  // The Page. In the Page's own name, or the request is refused.
  const pageToken = KIND === 'page' ? IG : PAGE;
  if (path.startsWith('page1/') && token !== pageToken) return refuse('(#200) the wrong credential for the Page', 200);
  if (path === 'page1/photos') return KIND === 'fbfails' ? refuse(`(#200) Permissions error for access_token=${token}`, 200) : json({ id: `photo${++n}` });
  if (path === 'page1/feed') return json({ id: 'page1_post1' });
  if (path === 'page1/videos') return KIND === 'fbfails' ? refuse('(#200) Permissions error', 200) : json({ id: 'video1' });
  if (path === 'page1_post1' || path === 'video1') return json({ permalink_url: path === 'video1' ? '/dailyvolex/videos/1/' : 'https://www.facebook.com/dailyvolex/posts/1' });
  return refuse(`the fake has no ${path}`, 1);
};
