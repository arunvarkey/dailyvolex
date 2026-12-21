/* Asking Meta: the comments under a post, and a comment sent.
 *
 * The asking is injected — get(path, params) and post(path, params), each
 * returning Meta's JSON or throwing what Meta said — so this is tested
 * without Meta, and automation/comment.mjs is the only thing that gives it
 * a real one. The deciding is lib/comments.mjs.
 *
 * WHAT WAS READ, on Meta's own pages (developers.facebook.com/docs/…):
 *   Instagram (with Facebook Login, graph.facebook.com — the same address
 *   and key the channel posts with):
 *     GET  {media}/comments?fields=id,text,timestamp,username,replies{…}
 *     POST {media}/comments?message=…          a comment on the post
 *     POST {comment}/replies?message=…         an answer to a comment
 *     needs instagram_basic, instagram_manage_comments,
 *     pages_read_engagement, pages_show_list.
 *   Facebook Page (the Page's own key, found as the publisher finds it):
 *     GET  {post}/comments?fields=id,message,created_time,from
 *     POST {post}/comments?message=…           and {comment}/comments
 *     needs pages_read_engagement, pages_read_user_content (to read what
 *     people wrote) and pages_manage_engagement (to answer).
 *   Threads (graph.threads.net, its own key):
 *     GET  {post}/replies?fields=id,text,username,timestamp
 *     POST {user}/threads  media_type=TEXT, text, reply_to_id   then
 *     POST {user}/threads_publish creation_id — the way a post is made;
 *     needs threads_read_replies and threads_manage_replies.
 */

const text = v => String(v == null ? '' : v);

/* The comments under one post on one platform, as lib/comments.mjs hears
 * them: [{ platform, commentId, parent, text, at, ours }]. `me` says which
 * are the channel's own: { username } on Instagram and Threads, { id } for
 * the Page. */
export async function readUnder(platform, target, { get, token, me = {} } = {}) {
  const out = [];
  if (platform === 'instagram') {
    const got = await get(`${target}/comments`, {
      fields: 'id,text,timestamp,username,replies{id,text,timestamp,username}', limit: '50', access_token: token });
    for (const c of got?.data || []) {
      out.push({ platform, commentId: c.id, text: c.text, at: c.timestamp, ours: !!me.username && c.username === me.username });
      for (const r of c.replies?.data || [])
        out.push({ platform, commentId: r.id, parent: c.id, text: r.text, at: r.timestamp, ours: !!me.username && r.username === me.username });
    }
  } else if (platform === 'facebook') {
    const got = await get(`${target}/comments`, { fields: 'id,message,created_time,from', filter: 'stream', limit: '50', access_token: token });
    for (const c of got?.data || [])
      out.push({ platform, commentId: c.id, text: c.message, at: c.created_time, ours: !!me.id && text(c.from?.id) === text(me.id) });
  } else if (platform === 'threads') {
    const got = await get(`${target}/replies`, { fields: 'id,text,username,timestamp', limit: '50', access_token: token });
    for (const c of got?.data || [])
      out.push({ platform, commentId: c.id, text: c.text, at: c.timestamp, ours: !!me.username && c.username === me.username });
  } else throw new Error(`no such platform: ${platform}`);
  return out;
}

/* Send one comment: under the post, or as an answer to one comment.
 *
 *   platform  instagram | facebook | threads
 *   target    the post's id there (a comment on the post)
 *   replyTo   the comment's id there (an answer), or null
 *   account   { id, token } — for Threads, the account that posts
 *
 * Returns { id } — what Meta gave back. Throws what Meta refused. */
export async function sendOne(platform, { target, replyTo = null, message, account, post, get = null, pause = ms => new Promise(r => setTimeout(r, ms)) }) {
  const words = text(message).trim();
  if (!words) throw new Error('there are no words to send');
  if (platform === 'instagram') {
    const made = replyTo
      ? await post(`${replyTo}/replies`, { message: words, access_token: account.token })
      : await post(`${target}/comments`, { message: words, access_token: account.token });
    return { id: made.id };
  }
  if (platform === 'facebook') {
    const made = await post(`${replyTo || target}/comments`, { message: words, access_token: account.token });
    return { id: made.id };
  }
  if (platform === 'threads') {
    if (!account?.id) throw new Error('it is not known which Threads account to answer from');
    const box = await post(`${account.id}/threads`, { media_type: 'TEXT', text: words, reply_to_id: replyTo || target, access_token: account.token });
    // A text reply is ready almost at once; it is asked, not assumed.
    if (get) {
      for (let i = 0; i < 10; i++) {
        let st = null;
        try { st = await get(box.id, { fields: 'status,error_message', access_token: account.token }); } catch { break; }
        if (!st?.status || st.status === 'FINISHED') break;
        if (st.status === 'ERROR' || st.status === 'EXPIRED') throw new Error(`Threads would not take it: ${st.error_message || st.status}`);
        await pause(3000);
      }
    }
    const made = await post(`${account.id}/threads_publish`, { creation_id: box.id, access_token: account.token });
    return { id: made.id };
  }
  throw new Error(`no such platform: ${platform}`);
}
