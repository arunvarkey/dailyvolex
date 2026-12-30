#!/usr/bin/env node
/* Comments under the channel's posts: drafted here, sent only on the
 * owner's word (lib/comments.mjs says what a comment may be).
 *
 * Drafting — nothing is sent by any of these:
 *   node automation/comment.mjs --list
 *   node automation/comment.mjs --propose --edition <id> --post <id> --kind question|fact --say "…"
 *   node automation/comment.mjs --propose --edition <id> --post <id> --kind update --facts <edition>/<post> --say "…"
 *   node automation/comment.mjs --reply --to <heard id> --say "…"
 *   node automation/comment.mjs --pass <heard id>          read; nothing needs saying
 *   node automation/comment.mjs --withdraw <draft id>      a draft taken back before the owner saw it
 *
 * In comments.yml only:
 *   --read --out work/heard.json      ask the platforms what people said (keys)
 *   --hear work/heard.json            write it into data/comments.json
 *   --asked-file work/title.txt       the owner's `/comment c-…`, read
 *   --claim <id> --by <run>           taken, so it never goes out twice
 *   --send <id> --out work/sent.json  sent (keys)
 *   --settle <id> --sent work/sent.json
 *   --drop <id>                       the owner's `/nocomment c-…`
 *
 * Whoever drafts commits and pushes data/comments.json; the workflow pushes
 * its own changes with automation/push-shared.sh.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readJson, writeJson } from './lib/store.mjs';
import * as C from './lib/comments.mjs';
import { readUnder, sendOne } from './lib/commentask.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = join(ROOT, 'data/comments.json');
const GRAPH = 'https://graph.facebook.com/v21.0';
const THREADS = 'https://graph.threads.net/v1.0';
const arg = name => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null; };
const has = name => process.argv.includes(`--${name}`);
const output = (k, v) => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${String(v).replace(/\n/g, ' ')}\n`); };

const load = async () => C.tidy(await readJson(FILE, C.empty()));
const save = file => writeJson(FILE, file);
const ledger = async () => (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];

/* The story a post was made from: in its edition if the edition is still
   kept, by the post's own id or the story's (a Reel of india-8 is
   "india-8-moving"); else what the record kept of it. */
async function storyOf(edition, post, row = null) {
  try {
    const { load: loadEdition } = await import('./lib/edition.mjs');
    const { find } = await import('./lib/revise.mjs');
    const ed = await loadEdition(ROOT, edition);
    for (const id of [post, post.replace(/-(?:moving|reel|clip(?:-\d+)?)$/, '')]) {
      const at = find(ed, id);
      if (at) return { story: at.story, outlets: at.story.sourceNames || (at.story.framing?.versions || []).map(v => v.source).filter(Boolean) };
    }
  } catch { /* the edition is not kept any more */ }
  if (!row) return { story: null, outlets: [] };
  return { story: { headline: row.title, details: [row.line].filter(Boolean), more: row.more || [] }, outlets: [] };
}

const rowFor = (rows, edition, post) => rows.find(r => r.edition === edition && r.post === post);

async function list() {
  const file = C.expire(await load());
  const w = C.waiting(file);
  console.log(`Waiting for the owner (${w.length}):`);
  for (const d of w) console.log(`  ${d.id}  ${d.kind} on ${d.on.edition} ${d.on.post} — ${d.text}${d.replyTo ? `\n      answering: ${d.replyTo.text}` : ''}`);
  const u = C.unanswered(file);
  console.log(`\nFrom people, not answered (${u.length}):`);
  for (const h of u.slice(0, 40)) console.log(`  ${h.id}  ${h.edition} ${h.post} (${h.at?.slice(0, 16)}) — ${h.text}`);
  const t = Object.values(file.trouble || {});
  if (t.length) console.log(`\nCould not read:\n  ${t.join('\n  ')}`);
  console.log(`\nLast read: ${file.readAt || 'never'}`);
}

async function propose() {
  const kind = arg('kind'), say = arg('say');
  const edition = arg('edition'), post = arg('post');
  if (!kind || !say || !edition || !post) throw new Error('usage: --propose --edition <id> --post <id> --kind question|fact|update [--facts <edition>/<post>] --say "…"');
  const rows = await ledger();
  const row = rowFor(rows, edition, post);
  if (!row) throw new Error(`${edition} ${post} is not in the record of what went out`);
  let factsFrom = null, from = { edition, post, row };
  if (arg('facts')) {
    const [e2, p2] = arg('facts').split('/');
    factsFrom = { edition: e2, post: p2 };
    from = { edition: e2, post: p2, row: rowFor(rows, e2, p2) };
  }
  const { story, outlets } = await storyOf(from.edition, from.post, from.row);
  const got = C.propose(await load(), { kind, text: say, row, story, outlets, factsFrom });
  if (got.why) throw new Error(`not drafted: ${got.why.join('; ')}`);
  await save(got.file);
  console.log(`${got.draft.id}: ${got.draft.kind} on ${edition} ${post} (${Object.keys(got.draft.targets).join(', ')}) — ${got.draft.text}`);
}

async function reply() {
  const to = arg('to'), say = arg('say');
  if (!to || !say) throw new Error('usage: --reply --to <heard id> --say "…"');
  const file = await load();
  const heard = file.heard.find(h => h.id === to);
  if (!heard) throw new Error(`there is no comment ${to}`);
  const rows = await ledger();
  const row = rowFor(rows, heard.edition, heard.post);
  const { story, outlets } = await storyOf(heard.edition, heard.post, row);
  const got = C.propose(file, { kind: 'reply', text: say, row, story, outlets, heard });
  if (got.why) throw new Error(`not drafted: ${got.why.join('; ')}`);
  await save(got.file);
  console.log(`${got.draft.id}: answering “${heard.text}” — ${got.draft.text}`);
}

/* ── With the keys ───────────────────────────────────────────── */

async function graph(base, path, params, method = 'GET') {
  const body = new URLSearchParams(params);
  const res = method === 'GET' ? await fetch(`${base}/${path}?${body}`) : await fetch(`${base}/${path}`, { method, body });
  const raw = await res.text();
  let json; try { json = JSON.parse(raw); } catch { json = { raw }; }
  if (!res.ok || json.error) {
    const e = json.error || {};
    throw new Error(`${res.status}: ${e.message || raw}${e.code ? ` [code ${e.code}]` : ''}`);
  }
  return json;
}
const keys = () => ({ ig: process.env.IG_ACCESS_TOKEN || '', igUser: process.env.IG_USER_ID || '', fb: process.env.FB_ACCESS_TOKEN || '',
  // The owner's newer key, made 28 December 2026 with leave to read and to answer what is said on the Page, which the one that posts there has not.
  // (One of an Instagram login, "IG…", knows no Page.)
  page: /^IG/.test(process.env.IG_STATS_TOKEN || '') ? '' : process.env.IG_STATS_TOKEN || '',
  th: process.env.THREADS_ACCESS_TOKEN || '', thUser: process.env.THREADS_USER_ID || '' });
const said = (e, k) => C.redact(String(e?.message || e), k.ig, k.fb, k.th, k.page);

/* Who the channel is, on each platform — so its own comments are known. */
async function accounts(k) {
  const out = {};
  const ask = (base, p, q) => graph(base, p, q);
  if (k.ig || k.page) {
    // The key that posts was never given leave to read what is said under a post; the owner's newer one was (28 December 2026).
    // The newer one is asked first, and the older one where it does not answer: a dead key must not hide a working one (lib/comments.mjs, keysFor).
    out.instagram = { token: k.ig || k.page, me: {} };
    for (const key of C.keysFor('instagram', k)) {
      try { if (k.igUser) { out.instagram.me = { username: (await ask(GRAPH, k.igUser, { fields: 'username', access_token: key })).username }; out.instagram.token = key; break; } } catch { /* the next one, or asked below */ }
    }
  }
  if (k.page || k.fb || k.ig) {
    const { findPage } = await import('./lib/facebook.mjs');
    for (const [key, own] of [[k.page, true], [k.fb || k.ig, !!k.fb]]) {
      if (!key || out.facebook?.token) continue;
      try {
        const page = await findPage(key, k.igUser || null, { get: (p, q) => ask(GRAPH, p, q), own });
        out.facebook = page.why ? { why: page.why } : { token: page.token, me: { id: page.id } };
      } catch (e) { out.facebook = { why: said(e, k) }; }
    }
  }
  if (k.th) {
    try {
      const me = await ask(THREADS, 'me', { fields: 'id,username', access_token: k.th });
      out.threads = { token: k.th, id: k.thUser || me.id, me: { username: me.username } };
    } catch (e) { out.threads = { why: said(e, k) }; }
  }
  return out;
}

async function read() {
  const k = keys();
  const acc = await accounts(k);
  const rows = C.toRead(await ledger());
  const got = [], trouble = {}, gone = {}, heard = {};
  for (const p of C.PLATFORMS) if (acc[p]?.why) trouble[p] = C.troubleWords(p, acc[p].why);
  for (const row of rows) {
    for (const [platform, target] of Object.entries(C.targetsOf(row))) {
      const a = acc[platform];
      if (!a?.token || trouble[platform]) continue;
      try {
        const base = platform === 'threads' ? THREADS : GRAPH;
        const under = await readUnder(platform, target, { get: (p, q) => graph(base, p, q), token: a.token, me: a.me });
        for (const c of under) got.push({ ...c, mediaId: target, edition: row.edition, post: row.post, title: row.title });
        heard[platform] = (heard[platform] || 0) + 1;
      } catch (e) {
        if (C.isGone(said(e, k))) { gone[platform] = (gone[platform] || 0) + 1; continue; }   // that post alone: the others are still asked
        trouble[platform] = C.troubleWords(platform, said(e, k));
      }
    }
  }
  /* Not one of several could be found: then it is the key, or the account, and not a post taken down. */
  for (const [p, n] of Object.entries(gone)) if (n >= 3 && !heard[p] && !trouble[p]) trouble[p] = `${C.SAY_PLATFORM[p]}: none of ${n} posts could be found with this key`;
  const out = arg('out') || 'work/heard.json';
  mkdirSync(dirname(join(ROOT, out)), { recursive: true });
  writeFileSync(join(ROOT, out), JSON.stringify({ got, trouble, at: new Date().toISOString() }));
  console.log(`read ${rows.length} posts: ${got.length} comments${Object.entries(gone).map(([p, n]) => `; ${n} no longer on ${C.SAY_PLATFORM[p]}`).join('')}${Object.keys(trouble).length ? `; ${Object.values(trouble).join('; ')}` : ''}`);
}

async function hear() {
  const { got = [], trouble = {} } = JSON.parse(readFileSync(join(ROOT, arg('hear')), 'utf8'));
  const was = await load();
  const file = C.expire(C.hear(was, got, { trouble }));
  /* Written only when something is new: a commit an hour that says
     nothing is a commit an hour somebody has to scroll past. */
  const same = JSON.stringify({ ...was, readAt: null }) === JSON.stringify({ ...file, readAt: null });
  if (!same) await save(file);
  console.log(`${file.heard.length - was.heard.length} new comments from people; ${C.waiting(file).length} drafts waiting for the owner${same ? ' — nothing new' : ''}`);
}

async function send() {
  const id = arg('send');
  const k = keys();
  const file = await load();
  const d = file.drafts.find(x => x.id === id);
  if (!d || d.status !== 'sending') throw new Error(`comment ${id} has not been taken to send`);
  const acc = await accounts(k);
  const results = {};
  for (const [platform, target] of Object.entries(d.targets || {})) {
    const a = acc[platform];
    if (!a?.token) { results[platform] = { error: a?.why ? C.troubleWords(platform, a.why) : `no key for ${C.SAY_PLATFORM[platform]}` }; continue; }
    try {
      const base = platform === 'threads' ? THREADS : GRAPH;
      const r = await sendOne(platform, { target, replyTo: d.replyTo?.id || null, message: d.text,
        account: { id: a.id, token: a.token }, post: (p, q) => graph(base, p, q, 'POST'), get: (p, q) => graph(base, p, q) });
      results[platform] = r;
      console.log(`${C.SAY_PLATFORM[platform]}: sent`);
    } catch (e) {
      results[platform] = { error: C.troubleWords(platform, said(e, k)) };
      console.warn(`${C.SAY_PLATFORM[platform]}: not sent — ${results[platform].error}`);
    }
  }
  const out = arg('out') || 'work/sent.json';
  mkdirSync(dirname(join(ROOT, out)), { recursive: true });
  writeFileSync(join(ROOT, out), JSON.stringify(results));
  const went = Object.entries(results).filter(([, r]) => r.id).map(([p]) => C.SAY_PLATFORM[p]);
  output('went', went.join(', '));
  output('failed', Object.entries(results).filter(([, r]) => !r.id).map(([p, r]) => r.error).join('; '));
}

async function main() {
  if (has('list')) return list();
  if (has('propose')) return propose();
  if (has('reply')) return reply();
  if (arg('pass')) { await save(C.pass(await load(), arg('pass'))); return console.log(`${arg('pass')}: passed over`); }
  if (arg('withdraw')) {
    const r = C.drop(await load(), arg('withdraw'));
    if (r.why) throw new Error(r.why);
    await save(r.file); return console.log(`${arg('withdraw')}: taken back`);
  }
  if (has('read')) return read();
  if (arg('hear')) return hear();
  if (arg('asked-file')) {
    const a = C.asked(readFileSync(join(ROOT, arg('asked-file')), 'utf8'));
    if (!a) throw new Error('that is not /comment c-… or /nocomment c-…');
    output('id', a.id); output('send', a.send ? 'yes' : 'no');
    return console.log(`${a.send ? 'send' : 'do not send'} ${a.id}`);
  }
  if (arg('claim')) {
    const r = C.claim(C.expire(await load()), arg('claim'), { by: arg('by') || '' });
    output('go', r.go ? 'yes' : 'no');
    if (!r.go) { output('why', r.why); return console.log(`not taken: ${r.why}`); }
    output('text', r.draft.text);
    await save(r.file); return console.log(`${arg('claim')}: taken to send`);
  }
  if (arg('send')) return send();
  if (arg('settle')) {
    // No answer written at all is an answer: it went nowhere.
    let results = {};
    try { results = JSON.parse(readFileSync(join(ROOT, arg('sent')), 'utf8')); } catch { results = { instagram: { error: 'the sending stopped before any platform answered' } }; }
    await save(C.settle(await load(), arg('settle'), results));
    return console.log(`${arg('settle')}: written down`);
  }
  if (arg('drop')) {
    const r = C.drop(await load(), arg('drop'));
    output('why', r.why || '');
    if (r.why) return console.log(`not dropped: ${r.why}`);
    await save(r.file); return console.log(`${arg('drop')}: let go`);
  }
  throw new Error('nothing to do — see the top of automation/comment.mjs');
}

main().catch(err => { console.error(`comment: ${err.message}`); process.exit(1); });
