#!/usr/bin/env node
/* What the accounts that do well actually do — read, never copied.
 *
 *   node automation/study.mjs --out <folder> [--films 5]
 *
 * The owner, 2026-12-22: "check the whole instagram … what make someone
 * unique and viral and learn … with several successful accounts … make a
 * plan depending in the data and results". Instagram lets a business account
 * ask, with the key it already has, for the PUBLIC numbers of another one
 * (Business Discovery): followers, and each post's likes, comments, kind,
 * time and words. This asks that of the accounts in ACCOUNTS, and the same
 * of our own, and writes it to a folder — an artifact of the run, never a
 * file in the repository, never anything published: which newsrooms we
 * looked at is nobody's business but the owner's.
 *
 * Of each account's Reels that did far better than its usual, and of two
 * usual ones beside them, the length and the first seconds are measured:
 * frames at 0, 1, 2, 3 and 5 seconds in one strip.
 *
 * It only reads. It has no way to post, follow, like or comment.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const GRAPH = 'https://graph.facebook.com/v21.0';
const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
export const ACCOUNTS = [
  // India: newsrooms
  'ndtv', 'indiatoday', 'aajtak', 'thehindu', 'indianexpress', 'brut.india', 'thequint', 'theprintindia', 'inshorts', 'bbchindi', 'scoopwhoop', 'firstpost', 'news18dotcom', 'timesofindia',
  // India: people and small teams who explain the news
  'fayedsouza', 'dhruvrathee', 'abhiandniyu', 'mohakmangal', 'finshots', 'thelallantop', 'zerodha', 'thebetterindia', 'officialhumansofbombay',
  // The world
  'bbcnews', 'aljazeeraenglish', 'cnn', 'nytimes', 'washingtonpost', 'nowthisimpact', 'brutamerica', 'dailymail', 'theeconomist', 'impact', 'mosheh', 'ridethenews', 'underthedesknews', 'morningbrew', 'voxdotcom',
  'pubity', 'ladbible',
];
const clean = (s, key) => { let o = String(s || '').replace(/access_token=[^&\s"']+/gi, 'access_token=***'); if (key?.length >= 8) o = o.split(key).join('***'); return o; };

async function ask(path, params, key) {
  const r = await fetch(`${GRAPH}/${path}?${new URLSearchParams({ ...params, access_token: key })}`, { signal: AbortSignal.timeout(40000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(clean(`${r.status} ${j.error?.message || ''} [${j.error?.code || ''}/${j.error?.error_subcode || ''}]`, key));
  return j;
}
const run = (cmd, args, ms = 60000) => new Promise(res => {
  const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }); let out = '';
  const t = setTimeout(() => p.kill('SIGKILL'), ms);
  p.stdout.on('data', d => { out += d; }); p.on('error', () => { clearTimeout(t); res(null); });
  p.on('close', c => { clearTimeout(t); res(c === 0 ? out : null); });
});
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/* The Reels to look at: the `n` that did best against the account's own
   middle, and two near the middle. */
export function toLookAt(media, n) {
  const reels = (media || []).filter(m => m.media_product_type === 'REELS' && m.media_url && m.like_count != null);
  const score = m => (m.view_count || 0) || m.like_count + 3 * (m.comments_count || 0);
  const mid = median(reels.map(score)) || 1;
  const by = [...reels].sort((a, b) => score(b) - score(a));
  const best = by.slice(0, n).filter(m => score(m) >= 1.5 * mid);
  const usual = [...reels].filter(m => !best.includes(m)).sort((a, b) => Math.abs(score(a) - mid) - Math.abs(score(b) - mid)).slice(0, 2);
  return [...best.map(m => ({ ...m, times: score(m) / mid, best: true })), ...usual.map(m => ({ ...m, times: score(m) / mid }))];
}

async function main() {
  // A key for reading only, where the owner has made one: the one that posts is then not used here. (Not one of an Instagram login: it is told of nobody else's account.)
  const stats = /^IG/.test(process.env.IG_STATS_TOKEN || '') ? null : process.env.IG_STATS_TOKEN, key = stats || process.env.IG_ACCESS_TOKEN, me = process.env.IG_USER_ID, out = arg('out', 'work/study'), films = Number(arg('films', 4));
  if (!key || !me) throw new Error('needs IG_USER_ID and IG_ACCESS_TOKEN');
  await mkdir(join(out, 'strips'), { recursive: true });
  /* --ours: only our own page, as anybody sees it, views and all — asked for by its name, the one way they are said to a key that may not
     read insights (2026-12-26). One line a post; nothing else is looked at, and nothing is kept but those lines. */
  if (process.argv.includes('--ours')) {
    const { username } = await ask(me, { fields: 'username' }, key);
    let after = null, n = 0;
    for (let i = 0; i < 5; i++) {
      const b = (await ask(me, { fields: `business_discovery.username(${username}){followers_count,media_count,media${after ? `.after(${after})` : ''}.limit(50){permalink,timestamp,media_product_type,view_count,like_count,comments_count}}` }, key)).business_discovery;
      if (!i) console.log(`OURS ${b.followers_count} followers, ${b.media_count} posts`);
      for (const m of b.media?.data || []) { n++; console.log(['OURVIEWS', m.permalink, m.timestamp?.slice(0, 16), m.media_product_type, m.view_count ?? '-', m.like_count ?? '-', m.comments_count ?? '-'].join(' | ')); }
      after = b.media?.paging?.cursors?.after;
      if (!after) break;
    }
    console.log(`${n} of our own posts read`);
    return;
  }
  const base = ['caption', 'like_count', 'comments_count', 'media_type', 'media_product_type', 'timestamp', 'permalink', 'media_url'];
  let fields = [...base, 'view_count'];
  const accounts = [];
  for (const name of ACCOUNTS) {
    const q = f => ask(me, { fields: `business_discovery.username(${name}){username,name,biography,followers_count,follows_count,media_count,media.limit(60){${f.join(',')}}}` }, key);
    try {
      let j;
      try { j = await q(fields); }
      catch (e) { if (!/view_count/.test(e.message)) throw e; fields = base; console.log('views of other accounts are not given'); j = await q(fields); }
      const b = j.business_discovery;
      accounts.push({ ...b, media: b.media?.data || [] });
      console.log(`${name}: ${b.followers_count} followers, ${b.media?.data?.length || 0} posts read`);
    } catch (e) { console.log(`${name}: not read — ${e.message}`); if (/\[(?:4|17|32|190|10|200)\//.test(e.message)) { console.log('stopping: the key is not allowed, or has asked enough'); break; } }
  }
  // Our own: the same, and what only the owner of an account is told.
  let ours = null;
  try {
    const who = await ask(me, { fields: 'username,name,biography,website,followers_count,follows_count,media_count' }, key);
    const media = (await ask(`${me}/media`, { fields: ['id', ...base].join(','), limit: '100' }, key)).data || [];
    let told = 0, why = '';
    for (const m of [...media.filter(x => x.media_product_type === 'REELS').slice(0, 30), ...media.filter(x => x.media_product_type !== 'REELS').slice(0, 25)]) {
      const reel = m.media_product_type === 'REELS';
      try {
        const j = await ask(`${m.id}/insights`, { metric: ['reach', 'views', 'likes', 'comments', 'saved', 'shares', ...(reel ? ['ig_reels_avg_watch_time', 'ig_reels_video_view_total_time'] : ['follows', 'profile_visits'])].join(',') }, key);
        m.insights = Object.fromEntries((j.data || []).map(x => [x.name, x.values?.[0]?.value ?? x.total_value?.value ?? null])); told++;
      } catch (e) { why = e.message; if (!told && /\[(?:10|200)\//.test(e.message)) break; }
    }
    ours = { ...who, media, insightsRead: told, insightsWhy: why };
    console.log(`ours: ${who.followers_count} followers, ${media.length} posts, insights of ${told}${why ? ` (${why})` : ''}`);
    // What anybody sees on our own page, one line a post: the artifact cannot be opened from everywhere.
    if (process.argv.includes('--say')) for (const m of media)
      console.log(['OUR', m.timestamp.slice(0, 16), m.media_product_type, m.like_count ?? '-', m.comments_count ?? '-', String(m.caption || '').split('\n')[0].slice(0, 90)].join(' | '));
    try { ours.demographics = await ask(`${me}/insights`, { metric: 'follower_demographics', period: 'lifetime', metric_type: 'total_value', breakdown: 'country' }, key); } catch (e) { ours.demographicsWhy = e.message; }
    try { ours.month = await ask(`${me}/insights`, { metric: 'reach,views,profile_views,accounts_engaged,follows_and_unfollows', period: 'day', metric_type: 'total_value', since: String(Math.floor(Date.now() / 1000) - 14 * 86400), until: String(Math.floor(Date.now() / 1000)) }, key); } catch (e) { ours.monthWhy = e.message; }
  } catch (e) { console.log(`ours: not read — ${e.message}`); }

  const jobs = accounts.flatMap(a => toLookAt(a.media, films).map((m, i) => ({ a, m, i })));
  if (ours) jobs.push(...toLookAt(ours.media, films).map((m, i) => ({ a: ours, m, i })));
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < jobs.length) {
      const { a, m, i } = jobs[next++];
      const secs = Number(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', m.media_url])) || null;
      const strip = `strips/${a.username}-${i}.jpg`;
      const ok = await run('ffmpeg', ['-y', '-v', 'error', '-t', '6', '-i', m.media_url, '-vf', "select='eq(n,0)+gte(t,1)*lt(prev_selected_t,1)+gte(t,2)*lt(prev_selected_t,2)+gte(t,3)*lt(prev_selected_t,3)+gte(t,5)*lt(prev_selected_t,5)',scale=240:426:force_original_aspect_ratio=decrease,pad=240:426:(ow-iw)/2:(oh-ih)/2,tile=5x1", '-frames:v', '1', '-q:v', '4', join(out, strip)]);
      const at = a.media.find(x => x.permalink === m.permalink);
      Object.assign(at, { seconds: secs, strip: ok === null ? null : strip, times: Math.round(m.times * 10) / 10, looked: m.best ? 'best' : 'usual' });
    }
  }));
  for (const a of [...accounts, ...(ours ? [ours] : [])]) for (const m of a.media) delete m.media_url;
  await writeFile(join(out, 'study.json'), JSON.stringify({ at: new Date().toISOString(), views: fields.includes('view_count'), accounts, ours }, null, 1));
  console.log(`${accounts.length} accounts, ${jobs.length} Reels looked at`);
}
if (process.argv[1]?.endsWith('study.mjs')) main().catch(e => { console.error(`study: ${clean(clean(e.message, process.env.IG_ACCESS_TOKEN), process.env.IG_STATS_TOKEN)}`); process.exit(1); });
