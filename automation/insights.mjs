#!/usr/bin/env node
/* What happened after the post.
 *
 * Everything else in this repository runs before a post goes out. This is the
 * only part that looks back: it asks Instagram how far each published post
 * reached and how often it was shared or saved, writes that beside the story
 * in the ledger, and recomputes the weights that lib/share.mjs ranks with.
 *
 *   node automation/insights.mjs [--after-hours 24] [--limit 50] [--dry-run]
 *
 * Needs IG_ACCESS_TOKEN — the same credential publish.mjs uses, against the
 * same graph.facebook.com. No third party reads this account's numbers and
 * nothing new has to be authorised.
 *
 * A post is left alone for `after-hours` first. Instagram's reach figure for
 * the first few hours is not the post's reach, it is how far it has got so
 * far, and learning from that would teach the ranking to prefer whatever the
 * algorithm happened to push early.
 *
 * Never fails a run. A story with no numbers is a story the loop does not
 * learn from yet, which is the state everything starts in.
 */

import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readJson } from './lib/store.mjs';
import { learn, summarise, madeOf } from './lib/performance.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const GRAPH = 'https://graph.facebook.com/v21.0';

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1] : fallback;
}
const FLAG = n => process.argv.includes(`--${n}`);

/* Two kinds of key read Instagram's numbers. One comes of a Facebook login and asks graph.facebook.com; it needs a Facebook Page that our
   Instagram is linked to, which ours is not to be seen with ("You don't have any Instagram accounts", the owner, 27 and 28 December 2026).
   The other comes of an Instagram login, needs no Page at all, begins with "IG", and is answered by graph.instagram.com alone. */
const INSTAGRAM = 'https://graph.instagram.com/v27.0';
export const isInstagramLogin = token => /^IG/.test(String(token || '').trim());
export const graphOf = token => (isInstagramLogin(token) ? INSTAGRAM : GRAPH);

/* Our own posts as an Instagram-login key knows them: the letters in a post's address → its number. The number the record keeps was given to
   the key that posts, by another door; the address is the same through both. Empty, with why, where it is refused. */
const lettersOf = url => /instagram\.com\/(?:[\w.]+\/)?(?:reel|reels|p|tv)\/([\w-]+)/.exec(String(url || ''))?.[1] || null;
export async function ownPosts(token, { fetchImpl = fetch, pages = 5 } = {}) {
  const ids = {}; let url = `${graphOf(token)}/me/media?fields=id,permalink&limit=100&access_token=${encodeURIComponent(token)}`, why = null;
  for (let i = 0; i < pages && url; i++) {
    try {
      const j = await (await fetchImpl(url)).json();
      if (j?.error) { why = redact(j.error.message, token); break; }
      for (const m of j?.data || []) { const at = lettersOf(m?.permalink); if (at && m.id) ids[at] = String(m.id); }
      url = j?.paging?.next || null;
    } catch (e) { why = redact(e?.message || String(e), token); break; }
  }
  return { ids, why };
}
export const idThere = (entry, ids) => ids[lettersOf(entry?.permalink)] || entry?.mediaId;

/* Never print the token: this runs in CI and its log is readable. */
function redact(s, token) {
  let out = String(s || '').replace(/access_token=[^&\s]+/gi, 'access_token=***');
  if (token && token.length >= 8) out = out.split(token).join('***');
  return out;
}

/* Reach, shares and saves for one published post.
 *
 * The metric names differ by media type and Instagram returns an error for
 * one it does not have rather than omitting it, so they are asked for one
 * call at a time and a missing one is simply absent. */
const OF_A_REEL = { ig_reels_avg_watch_time: ['watched', ms => +(ms / 1000).toFixed(1)], reels_skip_rate: ['skipped', x => x] };
export async function insightsFor(mediaId, token, { fetchImpl = fetch, reel = false } = {}) {
  const out = {};
  const wanted = ['reach', 'shares', 'saved', 'likes', 'comments', 'views'];
  const url = `${graphOf(token)}/${encodeURIComponent(mediaId)}/insights`
    + `?metric=${wanted.join(',')}&access_token=${encodeURIComponent(token)}`;
  try {
    const res = await fetchImpl(url);
    const json = await res.json();
    for (const row of json?.data || []) {
      const v = row?.values?.[0]?.value;
      if (row?.name && Number.isFinite(Number(v))) out[row.name] = Number(v);
    }
    // Asking for every metric at once fails outright when one does not apply
    // to this media type, so fall back to asking for them singly.
    if (!Object.keys(out).length && json?.error) {
      for (const m of wanted) {
        try {
          const r = await fetchImpl(`${graphOf(token)}/${encodeURIComponent(mediaId)}/insights`
            + `?metric=${m}&access_token=${encodeURIComponent(token)}`);
          const j = await r.json();
          const v = j?.data?.[0]?.values?.[0]?.value;
          if (Number.isFinite(Number(v))) out[m] = Number(v);
        } catch { /* one missing metric is not a failure */ }
      }
    }
    if (!Object.keys(out).length)
      return { insights: null, error: redact(json?.error?.message || 'no metrics returned', token) };
    // How long a Reel is watched, in seconds, and how many went past it in the first three: asked for by themselves, so that a no costs nothing.
    if (reel) for (const [m, [as, say]] of Object.entries(OF_A_REEL)) {
      try {
        const j = await (await fetchImpl(`${graphOf(token)}/${encodeURIComponent(mediaId)}/insights?metric=${m}&access_token=${encodeURIComponent(token)}`)).json();
        const v = j?.data?.[0]?.values?.[0]?.value;
        if (v != null && Number.isFinite(Number(v))) out[as] = say(Number(v));
      } catch { /* one missing metric is not a failure */ }
    }
    return { insights: { ...out, at: new Date().toISOString() }, error: null };
  } catch (e) {
    return { insights: null, error: redact(e?.message || String(e), token) };
  }
}

/* The same question of Facebook and of Threads (the owner, 2026-12-20: "how
   will you be able to see all the insights from insta facebook and
   threads"). Facebook: what the Page post's own fields say (reactions,
   comments, shares — pages_read_engagement) and its reach and impressions
   (read_insights). Threads: views, likes, replies, reposts, quotes and
   shares (threads_manage_insights). Each asked for what it has; a refusal
   is said in words, never with the key. */
const THREADS = 'https://graph.threads.net/v1.0';
export async function facebookInsightsFor(id, token, { fetchImpl = fetch } = {}) {
  const out = {}, why = [];
  try {
    const r = await fetchImpl(`${GRAPH}/${encodeURIComponent(id)}?fields=shares,reactions.summary(true).limit(0),comments.summary(true).limit(0)&access_token=${encodeURIComponent(token)}`);
    const j = await r.json();
    if (j?.error && /nonexisting field \(shares\)/i.test(j.error.message || '')) return await facebookReelFor(id, token, { fetchImpl });
    if (j?.error) why.push(redact(j.error.message, token));
    if (Number.isFinite(j?.shares?.count)) out.shares = j.shares.count;
    if (Number.isFinite(j?.reactions?.summary?.total_count)) out.reactions = j.reactions.summary.total_count;
    if (Number.isFinite(j?.comments?.summary?.total_count)) out.comments = j.comments.summary.total_count;
  } catch (e) { why.push(redact(e?.message, token)); }
  for (const m of ['post_impressions_unique', 'post_impressions', 'post_video_views']) {
    try {
      const r = await fetchImpl(`${GRAPH}/${encodeURIComponent(id)}/insights?metric=${m}&access_token=${encodeURIComponent(token)}`);
      const j = await r.json();
      const v = j?.data?.[0]?.values?.[0]?.value;
      if (Number.isFinite(Number(v))) out[{ post_impressions_unique: 'reach', post_impressions: 'impressions', post_video_views: 'views' }[m]] = Number(v);
      else if (j?.error && !why.length) why.push(redact(j.error.message, token));
    } catch { /* one missing metric is not a failure */ }
  }
  return Object.keys(out).length ? { insights: { ...out, at: new Date().toISOString() }, error: null } : { insights: null, error: why[0] || 'no metrics returned' };
}
/* A Reel on the Page is a video, and a video has no `shares`: asked for it with the rest, Facebook refused the whole question, and
   every Reel of ours went unmeasured for a week (found 2026-12-26, when the owner asked "are we learning something from insights").
   Its own fields are asked for, one fewer each time one is refused, and its shares of the post it stands in. */
export async function facebookReelFor(id, token, { fetchImpl = fetch } = {}) {
  const ask = async (path, fields) => (await fetchImpl(`${GRAPH}/${path}?fields=${fields}&access_token=${encodeURIComponent(token)}`)).json();
  let fields = ['views', 'likes.summary(true).limit(0)', 'comments.summary(true).limit(0)', 'post_id'], j = null;
  try {
    for (;;) {
      j = await ask(encodeURIComponent(id), fields.join(','));
      const gone = /nonexisting field \((\w+)\)/i.exec(j?.error?.message || '')?.[1], left = gone ? fields.filter(f => !f.startsWith(gone)) : fields;
      if (left.length === fields.length || !left.length) break;
      fields = left;
    }
    if (j?.error) return { insights: null, error: redact(j.error.message, token) };
    const out = {};
    if (Number.isFinite(j?.views)) out.views = j.views;
    if (Number.isFinite(j?.likes?.summary?.total_count)) out.reactions = j.likes.summary.total_count;
    if (Number.isFinite(j?.comments?.summary?.total_count)) out.comments = j.comments.summary.total_count;
    if (j?.post_id) {
      const page = String(j.post_id).includes('_') ? '' : `${(await ask('me', 'id'))?.id || ''}_`;
      const p = page === '_' ? null : await ask(encodeURIComponent(page + j.post_id), 'shares');
      if (p && !p.error) out.shares = p.shares?.count ?? 0;
    }
    return Object.keys(out).length ? { insights: { ...out, at: new Date().toISOString() }, error: null } : { insights: null, error: 'no metrics returned' };
  } catch (e) { return { insights: null, error: redact(e?.message || String(e), token) }; }
}

/* What anybody can see under our own posts on Instagram: likes, comments and, where it will say, views. The key that posts may not read
   insights (reach, watching time, sends), but it may read a post's own fields. One at a time, by its id — so this job is still not
   told the account's own id, without which nothing can be posted (test-workflows.mjs). One field fewer each time one is refused. */
export async function publicCountsOf(ids, token, { fetchImpl = fetch } = {}) {
  const counts = {}, at = new Date().toISOString(), list = [...new Set((ids || []).filter(Boolean).map(String))];
  let fields = ['view_count', 'like_count', 'comments_count'], why = null, refused = 0;
  for (let i = 0; i < list.length && refused < 3; i++) {
    try {
      const m = await (await fetchImpl(`${GRAPH}/${encodeURIComponent(list[i])}?fields=${fields.join(',')}&access_token=${encodeURIComponent(token)}`)).json();
      if (m?.error) {
        const said = redact(m.error.message, token), gone = fields.find(f => said.includes(f)) || (/outside of the Business Discovery/i.test(said) ? fields.find(f => f === 'view_count') : null);   // views are said of an account asked for by name only
        why ||= said;
        if (gone && fields.length > 1) { fields = fields.filter(f => f !== gone); i--; } else refused++;   // (one taken down is refused, and is no reason to stop at the first)
        continue;
      }
      const got = { ...(Number.isFinite(m?.view_count) ? { views: m.view_count } : {}), ...(Number.isFinite(m?.like_count) ? { likes: m.like_count } : {}), ...(Number.isFinite(m?.comments_count) ? { comments: m.comments_count } : {}) };
      if (Object.keys(got).length) { counts[list[i]] = { ...got, at }; refused = 0; }
    } catch (e) { why ||= redact(e?.message || String(e), token); refused++; }
  }
  return { counts, why };
}
export async function threadsInsightsFor(id, token, { fetchImpl = fetch } = {}) {
  try {
    const r = await fetchImpl(`${THREADS}/${encodeURIComponent(id)}/insights?metric=views,likes,replies,reposts,quotes,shares&access_token=${encodeURIComponent(token)}`);
    const j = await r.json();
    const out = {};
    for (const row of j?.data || []) {
      const v = row?.values?.[0]?.value ?? row?.total_value?.value;
      if (row?.name && Number.isFinite(Number(v))) out[row.name] = Number(v);
    }
    return Object.keys(out).length ? { insights: { ...out, at: new Date().toISOString() }, error: null }
      : { insights: null, error: redact(j?.error?.message || 'no metrics returned', token) };
  } catch (e) { return { insights: null, error: redact(e?.message || String(e), token) }; }
}

/* Which rows are worth asking about: published, old enough to have settled,
   and either never measured or measured while still young. */
export function dueForInsights(ledger, { now = Date.now(), afterHours = 24,
                                         limit = 50, refreshBeforeDays = 7 } = {}) {
  const cutoff = now - afterHours * 3600000;
  return (ledger?.posted || []).filter(e => {
    if (!e.mediaId) return false;
    const posted = Date.parse(e.posted || '') || 0;
    if (!posted || posted > cutoff) return false;
    if (!e.insights) return true;
    // Re-ask once while the post is still young, because a day-old reach
    // figure is not a week-old one.
    const measured = Date.parse(e.insights.at || '') || 0;
    return measured && (measured - posted) < refreshBeforeDays * 86400000
      && (now - measured) > 86400000;
  }).slice(0, limit);
}

/* Put measurements into a record: each one beside the post it measured,
   found by its media id. Pure — a record and measurements in, how many
   landed out. */
export function applyPublic(ledger, counts = {}) {
  let n = 0;
  for (const row of ledger?.posted || []) { const got = row.mediaId && counts[String(row.mediaId)]; if (got) { row.public = got; n++; } }
  return n;
}
export function applyMeasured(ledger, measured = []) {
  const byId = new Map((measured || []).filter(m => m && m.mediaId && (m.insights || m.fbInsights || m.threadsInsights))
    .map(m => [String(m.mediaId), m]));
  let n = 0;
  for (const row of ledger?.posted || []) {
    const got = row.mediaId && byId.get(String(row.mediaId));
    if (!got) continue;
    if (got.insights) row.insights = got.insights;
    if (got.fbInsights) row.fbInsights = got.fbInsights;
    if (got.threadsInsights) row.threadsInsights = got.threadsInsights;
    n++;
  }
  return n;
}

/* Six at a time: one after another, fifty posts took three minutes and more than fifty would not have fitted in the job. */
export async function inTurns(list, n, each) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (next < list.length) await each(list[next++]); }));
}

async function main() {
  // The key that only reads, where the owner has made one: the one that posts is then not asked.
  const token = process.env.IG_STATS_TOKEN || process.env.IG_ACCESS_TOKEN;
  const ledgerPath = join(ROOT, arg('ledger', 'data/ledger.json'));
  const weightsPath = join(ROOT, arg('weights', 'data/weights.json'));
  const ledger = await readJson(ledgerPath, { posted: [] });

  /* --apply: write measurements that were taken a moment ago into the record
   * AS IT STANDS NOW, without asking Instagram anything.
   *
   * Measuring and writing used to be one step: read the record, ask about
   * each post, write the record back. A post that went out during that
   * minute was in the record on main and not in this run's copy of it, and
   * the copy won. Posts now go out through the same hour this runs in. So
   * the measuring step only measures, into work/, and the writing is done
   * by this — from a record fetched fresh, as many times as it takes. */
  const applyFile = arg('apply');
  if (applyFile) {
    const measured = await readJson(join(ROOT, applyFile), []);
    if (!Array.isArray(measured) || !measured.length) { console.log('nothing was measured — nothing to write'); return; }
    const n = applyMeasured(ledger, measured.filter(m => m.mediaId));
    const seen = applyPublic(ledger, measured.find(m => m.public)?.public || {});
    // How each Reel was made, kept beside what became of it: the lists themselves are gone two days later (lib/performance.mjs, madeOf).
    let made = 0;
    for (const row of ledger.posted || []) {
      if (row.made || !row.edition || !row.post) continue;
      const e = await readJson(join(ROOT, 'data/editions', row.edition, 'edition.json'), null), m = e && madeOf(e, row.post);
      if (m) { row.made = m; made++; }
    }
    console.log(`public numbers beside ${seen} post(s); how it was made beside ${made} more`);
    const previous = (await readJson(weightsPath, {})).weights || {};
    const result = learn(ledger, { previous });
    await writeFile(ledgerPath, JSON.stringify(ledger, null, 2) + '\n', 'utf8');
    await writeFile(weightsPath, JSON.stringify({
      weights: result.weights, sample: result.sample, learned: result.learned,
      signals: result.signals, updated: new Date().toISOString(),
    }, null, 2) + '\n', 'utf8');
    console.log(`wrote ${n} measurement${n === 1 ? '' : 's'} into the record as it stands`);
    return;
  }

  const due = dueForInsights(ledger, {
    afterHours: Math.max(0, parseInt(arg('after-hours', '24'), 10) || 24),
    limit: Math.max(1, parseInt(arg('limit', '50'), 10) || 50),
  });

  const fbToken = process.env.FB_ACCESS_TOKEN, threadsToken = process.env.THREADS_ACCESS_TOKEN;
  if (due.length && (fbToken || threadsToken)) {
    console.log(`Asking Facebook and Threads about the same post(s)…`);
    await inTurns(due, 6, async entry => {
      const said = [];
      if (fbToken && entry.fbId) {
        const { insights, error } = await facebookInsightsFor(entry.fbId, fbToken);
        if (insights) entry.fbInsights = insights;
        said.push(insights ? `facebook reach ${insights.reach ?? '?'} · views ${insights.views ?? '?'} · reactions ${insights.reactions ?? '?'} · shares ${insights.shares ?? '?'}` : `facebook — ${error}`);
      }
      if (threadsToken && entry.threadsId) {
        const { insights, error } = await threadsInsightsFor(entry.threadsId, threadsToken);
        if (insights) entry.threadsInsights = insights;
        said.push(insights ? `threads views ${insights.views ?? '?'} · likes ${insights.likes ?? '?'}` : `threads — ${error}`);
      }
      if (said.length) console.log(`  ${String(entry.title || '').slice(0, 44)}  ${said.join(' | ')}`);
    });
  }
  if (!token) {
    console.log('No IG_ACCESS_TOKEN set — nothing to measure yet.');
  } else if (!due.length) {
    console.log('Nothing new to measure.');
  } else {
    console.log(`Asking Instagram about ${due.length} post(s)…`);
    let got = 0;
    const { ids, why: noList } = isInstagramLogin(token) ? await ownPosts(token) : { ids: {}, why: null };
    if (isInstagramLogin(token)) console.log(`  by the Instagram login: ${Object.keys(ids).length} of our posts seen${noList ? ` (${noList})` : ''}`);
    await inTurns(due, 6, async entry => {
      const { insights, error } = await insightsFor(idThere(entry, ids), token, { reel: entry.kind === 'video' });
      if (insights) {
        entry.insights = insights;
        got++;
        console.log(`  ${String(entry.title || '').slice(0, 44)}`
          + `  views ${insights.views ?? '?'} · reach ${insights.reach ?? '?'}${insights.watched ? ` · watched ${insights.watched} s` : ''}`
          + ` · shares ${insights.shares ?? '?'}`
          + ` · saves ${insights.saved ?? '?'}`);
      } else {
        console.log(`  ${String(entry.title || '').slice(0, 44)}  — ${error}`);
      }
    });
    console.log(`measured ${got} of ${due.length}`);
  }

  // What was just measured, on its own, for --apply to write into a fresh
  // copy of the record.
  const outFile = arg('out');
  if (outFile && !FLAG('dry-run')) {
    const measured = due.filter(e => e.mediaId && (e.insights || e.fbInsights || e.threadsInsights))
      .map(e => ({ mediaId: e.mediaId, ...(e.insights ? { insights: e.insights } : {}),
        ...(e.fbInsights ? { fbInsights: e.fbInsights } : {}), ...(e.threadsInsights ? { threadsInsights: e.threadsInsights } : {}) }));
    const openly = isInstagramLogin(token) ? process.env.IG_ACCESS_TOKEN : token;   // what anybody sees is asked by the numbers the record keeps
    if (openly) {
      const { counts, why } = await publicCountsOf((ledger.posted || []).slice(0, 90).map(r => r.mediaId), openly), all = Object.values(counts);
      console.log(`Instagram's public numbers: ${all.length} post(s), ${all.filter(c => c.views != null).length} with views${why ? ` (${why})` : ''}`);
      if (all.length) measured.push({ public: counts });
    }
    await mkdir(dirname(join(ROOT, outFile)), { recursive: true });
    await writeFile(join(ROOT, outFile), JSON.stringify(measured, null, 2) + '\n', 'utf8');
    console.log(`${measured.length} measurement${measured.length === 1 ? '' : 's'} kept in ${outFile}`);
  }

  /* Recompute from the whole record every time rather than incrementally.
     The ledger is a few hundred rows; doing the arithmetic from scratch means
     the weights can always be reproduced from what is committed, which is the
     only way an editorial decision made by a loop stays arguable. */
  const previous = (await readJson(weightsPath, {})).weights || {};
  const result = learn(ledger, { previous });
  console.log(summarise(result));

  if (FLAG('dry-run')) { console.log('DRY RUN — nothing written'); return; }

  await writeFile(ledgerPath, JSON.stringify(ledger, null, 2) + '\n', 'utf8');
  await writeFile(weightsPath, JSON.stringify({
    weights: result.weights,
    sample: result.sample,
    learned: result.learned,
    signals: result.signals,
    updated: new Date().toISOString(),
  }, null, 2) + '\n', 'utf8');
  console.log(`written to ${arg('weights', 'data/weights.json')}`);
}

if (process.argv[1] && process.argv[1].endsWith('insights.mjs'))
  main().catch(err => { console.error(`insights failed: ${err.message}`); process.exit(1); });
