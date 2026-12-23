#!/usr/bin/env node
/* Are our posts still up? (The owner, 2026-12-21: "can you check which all
 * post were deleted or reviewed by meta from my page".)
 *
 * For every post in the record, asks Instagram, the Facebook Page and
 * Threads whether it is still there — by listing what each account has up
 * now and comparing, then asking after each one not in the list, so that
 * what Meta says about it is written down (taken down, or not found). A
 * Facebook video that Meta is holding back says so in its status.
 *
 * READS ONLY. Nothing is posted, deleted or changed, and nothing is written
 * to the repository: the answer is the log (.github/workflows/still-up.yml).
 *
 *   node automation/still-up.mjs [--days 60]
 *
 * Needs IG_USER_ID and IG_ACCESS_TOKEN, FB_ACCESS_TOKEN, THREADS_ACCESS_TOKEN
 * (THREADS_USER_ID if set); each platform without its key is passed over.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { findPage } from './lib/facebook.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GRAPH = 'https://graph.facebook.com/v21.0';
const THREADS = 'https://graph.threads.net/v1.0';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };

/* Which of our posts are not among what is up. Pure.
 *   rows   the record's rows
 *   up     { instagram: Set|null, facebook: Set|null, threads: Set|null } — null: not asked
 * Returns [{ platform, id, row }] for each post that is not there. */
export function missing(rows = [], up = {}) {
  const out = [];
  const field = { instagram: 'mediaId', facebook: 'fbId', threads: 'threadsId' };
  for (const [platform, key] of Object.entries(field)) {
    const have = up[platform];
    if (!have) continue;
    for (const row of rows) {
      const id = row?.[key] ? String(row[key]) : null;
      if (!id) continue;
      // A Facebook post's id is "page_post"; the list may give either part.
      const alt = platform === 'facebook' && id.includes('_') ? id.split('_')[1] : null;
      if (!have.has(id) && !(alt && have.has(alt))) out.push({ platform, id, row });
    }
  }
  return out;
}

/* What is on the account and not in our record: posted by hand, or published by Instagram as it answered with an error
   (the Chinese soldier's Reel, 2026-12-23: "an unexpected error … retry later", at the last step). Pure. */
export function unrecorded(rows = [], media = [], { now = Date.now(), hours = 48 } = {}) {
  const ours = new Set(rows.map(r => String(r?.mediaId || '')));
  return media.filter(x => x?.id && !ours.has(String(x.id)) && now - Date.parse(x.timestamp) <= hours * 3600000);
}

/* What Meta's answer about one post means, in a few words. Pure. */
export function verdict(answer) {
  if (!answer) return 'not answered';
  if (answer.error) {
    const m = String(answer.error.message || answer.error).toLowerCase();
    if (/does not exist|cannot be loaded|unsupported get request|not found|no node/.test(m)) return 'gone — deleted or taken down';
    if (/permission|not authori[sz]ed/.test(m)) return 'could not be asked (the key has no leave)';
    return `Meta said: ${String(answer.error.message || answer.error).slice(0, 160)}`;
  }
  return 'still there';
}

const redact = (s, ...keys) => { let t = String(s || '').replace(/access_token=[^&\s"']+/g, 'access_token=***'); for (const k of keys) if (k && k.length > 8) t = t.split(k).join('***'); return t; };

async function ask(base, path, params) {
  const r = await fetch(`${base}/${path}?${new URLSearchParams(params)}`);
  const j = await r.json().catch(() => ({ error: { message: `answered ${r.status}` } }));
  return j;
}
async function listAll(base, path, params, most = 20) {
  const ids = new Set(); const extra = new Map();
  let url = `${base}/${path}?${new URLSearchParams(params)}`;
  for (let page = 0; url && page < most; page++) {
    const r = await fetch(url); const j = await r.json();
    if (j.error) throw new Error(j.error.message);
    for (const x of j.data || []) { ids.add(String(x.id)); extra.set(String(x.id), x); }
    url = j.paging?.next || null;
  }
  return { ids, extra };
}

async function main() {
  const days = Number(arg('days', '60'));
  const rows = (JSON.parse(readFileSync(join(ROOT, 'data/ledger.json'), 'utf8')).posted || [])
    .filter(r => Date.now() - Date.parse(r.posted || 0) <= days * 86400e3);
  const ig = process.env.IG_ACCESS_TOKEN, igUser = process.env.IG_USER_ID, fb = process.env.FB_ACCESS_TOKEN, th = process.env.THREADS_ACCESS_TOKEN;
  const say = s => console.log(redact(s, ig, fb, th));
  const up = {}, held = [];
  say(`${rows.length} posts in the record from the last ${days} days`);

  if (ig && igUser) {
    try {
      const all = await listAll(GRAPH, `${igUser}/media`, { fields: 'id,timestamp,permalink,caption', limit: '100', access_token: ig });
      up.instagram = all.ids; say(`Instagram: ${up.instagram.size} posts up on the account`);
      const more = unrecorded(rows, [...all.extra.values()]);
      say(`UP ON INSTAGRAM AND NOT IN THE RECORD, last two days: ${more.length}`);
      for (const x of more) say(`  ${x.timestamp} ${x.id} ${x.permalink} — ${String(x.caption || '').split('\n')[0].slice(0, 90)}`);
    }
    catch (e) { say(`Instagram: could not list — ${e.message}`); }
  }
  let page = null;
  if (fb) {
    try {
      page = await findPage(fb, igUser || null, { get: (p, q) => ask(GRAPH, p, q).then(j => { if (j.error) throw new Error(j.error.message); return j; }), own: true });
      if (page.why) { say(`Facebook: ${page.why}`); page = null; }
    } catch (e) { say(`Facebook: could not find the Page — ${e.message}`); page = null; }
    if (page) {
      try {
        const posts = await listAll(GRAPH, `${page.id}/posts`, { fields: 'id,created_time,is_hidden', limit: '100', access_token: page.token });
        const vids = await listAll(GRAPH, `${page.id}/videos`, { fields: 'id,created_time,status', limit: '100', access_token: page.token });
        up.facebook = new Set([...posts.ids, ...[...posts.ids].map(i => i.split('_')[1]).filter(Boolean), ...vids.ids]);
        say(`Facebook: ${posts.ids.size} posts and ${vids.ids.size} videos up on the Page`);
        for (const [id, x] of posts.extra) if (x.is_hidden) held.push({ platform: 'facebook', id, why: 'hidden on the Page' });
        for (const [id, x] of vids.extra) {
          const st = x.status?.video_status;
          if (st && st !== 'ready') held.push({ platform: 'facebook', id, why: `video status: ${st}${x.status?.processing_phase?.error?.message ? ' — ' + x.status.processing_phase.error.message : ''}` });
        }
      } catch (e) { say(`Facebook: could not list — ${e.message}`); }
    }
  }
  let thUser = process.env.THREADS_USER_ID || null;
  if (th) {
    try {
      if (!thUser) thUser = (await ask(THREADS, 'me', { fields: 'id', access_token: th })).id;
      up.threads = (await listAll(THREADS, `${thUser}/threads`, { fields: 'id,timestamp', limit: '100', access_token: th })).ids;
      say(`Threads: ${up.threads.size} posts up on the account`);
    } catch (e) { say(`Threads: could not list — ${e.message}`); }
  }

  const gone = missing(rows, up);
  const token = { instagram: ig, facebook: page?.token, threads: th };
  const base = { instagram: GRAPH, facebook: GRAPH, threads: THREADS };
  say('');
  say(`NOT FOUND among what is up: ${gone.length}`);
  for (const g of gone) {
    const a = await ask(base[g.platform], g.id, { fields: 'id', access_token: token[g.platform] });
    say(`  ${g.platform.padEnd(9)} ${String(g.row.posted).slice(0, 16)}  ${g.row.edition || '-'} ${g.row.post || '-'} — ${String(g.row.title || '').slice(0, 70)} — ${verdict(a)}${a.error ? ` (${redact(a.error.message, ig, fb, th).slice(0, 120)})` : ''}`);
  }
  say('');
  say(`HELD BACK OR HIDDEN: ${held.length}`);
  const byFb = new Map(rows.filter(r => r.fbId).map(r => [String(r.fbId), r]));
  for (const h of held) {
    const r = byFb.get(h.id) || [...byFb.values()].find(x => String(x.fbId).endsWith('_' + h.id));
    say(`  ${h.platform} ${h.id} ${r ? `${r.edition} ${r.post} — ${String(r.title || '').slice(0, 70)}` : '(not one of the record\'s)'} — ${h.why}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  main().catch(e => { console.error(`still-up: ${e.message}`); process.exit(1); });
