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
 *   igghost    Instagram publishes, and answers with an error of its own
 *   igagain    Instagram fails once, publishes nothing, and takes it the second time
 *   igdown     Instagram fails every time, and publishes nothing
 *   filebusy   the film's host is busy for the first two looks
 *   filegone   the film is not there at all
 *   thfails    Threads refuses to publish
 *   thslow     Threads says a container is in progress, once, before it is ready
 *   thnobody   Threads does not know the key
 * Threads is there at all only when THREADS_ACCESS_TOKEN is set, as it is
 * for the publisher (lib/threads.mjs): a separate service with its own key.
 * Every request is written to FAKE_META_LOG, with which credential it
 * carried by name — never the credential.
 */
import { appendFileSync } from 'node:fs';

const KIND = process.env.FAKE_META || 'user';
const LOG = process.env.FAKE_META_LOG || 'work/fake-meta.log';
const IG = process.env.IG_ACCESS_TOKEN, PAGE = 'PAGE-TOKEN-0123456789';
const G = 'https://graph.facebook.com/v21.0/';
const T = 'https://graph.threads.net/v1.0/';
const TH = process.env.THREADS_ACCESS_TOKEN;
const FB = process.env.FB_ACCESS_TOKEN || null;      // the Page's own key, where one is set
let asked = 0, looked = 0;
const finished = new Set();
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const refuse = (message, code = 200) => json({ error: { message, code } }, 400);
let n = 0, sent = 0, lastCaption = '';

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  const method = (init.method || 'GET').toUpperCase();
  if (String(input).startsWith(T)) {
    // Threads: its own address, its own key. Every request is written down
    // with "threads:" before its path, and never the key.
    const path = url.pathname.slice('/v1.0/'.length);
    const params = method === 'GET' ? url.searchParams : new URLSearchParams(String(init.body || ''));
    const token = params.get('access_token');
    const who = token === TH ? 'threads' : token === IG ? 'account' : 'unknown';
    appendFileSync(LOG, JSON.stringify({ method, path: `threads:${path}`, who, keys: [...params.keys()].filter(k => k !== 'access_token').sort(),
      type: params.get('media_type') || undefined, text: params.get('text') || undefined, alt: params.get('alt_text') || undefined,
      item: params.get('is_carousel_item') || undefined, ai: params.get('is_made_with_ai') || undefined, children: params.get('children') || undefined,
      file: params.get('video_url') || params.get('image_url') || undefined, creation: params.get('creation_id') || undefined }) + '\n');
    if (token !== TH) return refuse('Invalid OAuth access token - Cannot parse access token', 190);
    if (path === 'me') return KIND === 'thnobody' ? refuse(`Error validating access token access_token=${token}`, 190) : json({ id: 'TH1', username: 'dailyvolex' });
    /* As Threads did on 2026-12-12: a carousel made of pictures it has not
       finished taking is refused — "The children with IDs … are invalid,
       nonexistent, or expired". A picture is finished once it has been
       asked about and said FINISHED. */
    if (path === 'TH1/threads') {
      const kids = (params.get('children') || '').split(',').filter(Boolean);
      const unready = kids.filter(k => !finished.has(k));
      if (params.get('media_type') === 'CAROUSEL' && unready.length)
        return refuse(`Invalid parameter — The children with IDs ${unready.join(',')} are invalid, nonexistent, or expired.`, 100);
      return json({ id: `tc${++n}` });
    }
    if (/^tc\d+$/.test(path)) {
      const status = KIND === 'thslow' && ++asked === 1 ? 'IN_PROGRESS' : 'FINISHED';
      if (status === 'FINISHED') finished.add(path);
      return json({ status });
    }
    if (path === 'TH1/threads_publish') return KIND === 'thfails' ? refuse(`The user is not a tester for access_token=${token}`, 10) : json({ id: 'thpost1' });
    if (path === 'thpost1') return json({ id: 'thpost1', permalink: 'https://www.threads.net/@dailyvolex/post/AAA' });
    return refuse(`the fake Threads has no ${path}`, 1);
  }
  if (!String(input).startsWith(G)) {
    // A card or a film, asked for to see that it can be reached.
    if ((KIND === 'filebusy' && ++looked <= 2) || KIND === 'filegone') return new Response('busy', { status: KIND === 'filegone' ? 404 : 429 });
    const film = /\.mp4$/.test(url.pathname);
    return new Response(new Uint8Array(64), { status: 200, headers: { 'content-type': film
      ? (url.hostname.endsWith('github.io') ? 'video/mp4' : 'application/octet-stream') : 'image/jpeg' } });
  }
  const path = url.pathname.slice('/v21.0/'.length);
  const params = method === 'GET' ? url.searchParams : (init.body instanceof FormData ? init.body : new URLSearchParams(String(init.body || '')));
  const token = params.get('access_token') || params.get('input_token');
  const who = token === IG ? 'account' : token === PAGE ? 'page' : FB && token === FB ? 'fbkey' : 'unknown';
  const keys = [...params.keys()].filter(k => k !== 'access_token').sort();
  appendFileSync(LOG, JSON.stringify({ method, path, who, keys, message: params.get('message') || params.get('description') || undefined,
    published: params.get('published') || undefined, alt: params.get('alt_text_custom') || undefined, file: params.get('file_url') || undefined }) + '\n');

  const pageOf = { id: 'page1', name: 'DailyVolex', access_token: PAGE, tasks: ['CREATE_CONTENT'], instagram_business_account: { id: process.env.IG_USER_ID } };
  /* ownpage: the Instagram key sees no Page at all (as the owner's did), and
     a key made for the Page sees one Page that is linked to no Instagram
     account. */
  if (KIND === 'ownpage') {
    const mine = FB && token === FB;
    if (path === 'debug_token') return json({ data: { type: 'USER', is_valid: true,
      scopes: mine ? ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'] : ['instagram_content_publish'] } });
    if (path === 'me') return refuse('(#100) Tried accessing nonexisting field (instagram_business_account) on node type (User)', 100);
    if (path === 'me/accounts') return json({ data: mine ? [{ id: 'page1', name: 'DailyVolex', access_token: PAGE, tasks: ['CREATE_CONTENT'] }] : [] });
  }
  if (path === 'debug_token') return KIND === 'page' ? refuse('(#100) You must provide an app access token', 100)
    : json({ data: { type: 'USER', is_valid: true, scopes: KIND === 'nopage' ? ['instagram_content_publish'] : ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'instagram_content_publish'] } });
  if (path === 'me') return KIND === 'page' ? json({ id: 'page1', name: 'DailyVolex', instagram_business_account: { id: process.env.IG_USER_ID } })
    : refuse('(#100) Tried accessing nonexisting field (instagram_business_account) on node type (User)', 100);
  if (path === 'me/accounts') return json({ data: KIND === 'nopage' || KIND === 'page' ? [] : [pageOf] });
  // Instagram.
  if (path === `${process.env.IG_USER_ID}/media` && method === 'GET') return json({ data: [{ id: 'media1', timestamp: new Date().toISOString(), caption: lastCaption }, { id: 'media0', timestamp: '2026-01-01T00:00:00Z', caption: lastCaption }] });
  if (path === `${process.env.IG_USER_ID}/media`) { if (params.get('caption')) lastCaption = params.get('caption'); return json({ id: `container${++n}` }); }
  if (/^container\d+$/.test(path)) return json({ status_code: sent && KIND === 'igghost' ? 'PUBLISHED' : 'FINISHED' });
  if (path === `${process.env.IG_USER_ID}/media_publish` && (KIND === 'igghost' || KIND === 'igdown' || (KIND === 'igagain' && !sent))) {
    sent++; return json({ error: { message: 'An unexpected error has occurred. Please retry your request later.', code: 2 } }, 500); }
  if (path === `${process.env.IG_USER_ID}/media_publish`) return KIND === 'igfails' ? refuse('The media could not be published', 9007) : json({ id: 'media1' });
  if (path === 'media1') return json({ permalink: 'https://www.instagram.com/p/AAA/' });
  // The Page. In the Page's own name, or the request is refused.
  const pageToken = KIND === 'page' ? IG : PAGE;
  if (path.startsWith('page1/') && token !== pageToken) return refuse('(#200) the wrong credential for the Page', 200);
  if (path === 'page1/photos') return KIND === 'fbfails' ? refuse(`(#200) Permissions error for access_token=${token}`, 200) : json({ id: `photo${++n}` });
  if (path === 'page1/feed') return json({ id: 'page1_post1' });
  // A film may come with its cover (thumb), and Meta may say no to that.
  if (path === 'page1/videos' && KIND === 'nothumb' && params.get('thumb')) return refuse('Invalid parameter', 100);
  if (path === 'page1/videos') return KIND === 'fbfails' ? refuse('(#200) Permissions error', 200) : json({ id: 'video1' });
  if (path === 'page1_post1' || path === 'video1') return json({ permalink_url: path === 'video1' ? '/dailyvolex/videos/1/' : 'https://www.facebook.com/dailyvolex/posts/1' });
  return refuse(`the fake has no ${path}`, 1);
};
