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
import { mkdir, rm, writeFile } from 'node:fs/promises';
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

/* What the Reels that went far beyond their own page's usual have in common, across all the pages together and naming none: each Reel is
   set beside the middle one of its own page, so a page of ten million and one of ten thousand count alike. (The owner, 28 December 2026:
   "make sure you learn from other instagram profiles".) Pure. */
export function learntOf(accounts, { least = 25 } = {}) {
  const all = [];
  for (const a of accounts || []) {
    const reels = (a.media || []).filter(m => m.media_product_type === 'REELS' && (m.view_count > 0 || m.like_count > 0));
    const by = reels.filter(m => m.view_count > 0).length > reels.length / 2 ? 'view_count' : 'like_count', mid = median(reels.map(m => m[by] || 0));
    if (reels.length < 8 || !mid) continue;
    for (const m of reels) if (m[by] > 0) all.push({ times: m[by] / mid, line: String(m.caption || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?।])\s/)[0], caption: String(m.caption || ''), at: m.timestamp, seconds: m.seconds });
  }
  const hour = r => new Date(Date.parse(r.at) + 19800e3).getUTCHours(), w = r => r.line.split(/\s+/).filter(Boolean).length, tags = r => (r.caption.match(/#/g) || []).length;
  const about = { animals: /tiger|elephant|dog|cat|bird|snake|leopard|lion|animal|whale|shark/i, 'police or court': /police|court|arrest|jail|accused|murder/i, politics: /minister|\bPM\b|election|parliament|congress|\bBJP\b|president|trump/i, sport: /cricket|match|wicket|goal|kohli|rohit|dhoni|IPL|football|world cup/i,
    'film and stars': /film|movie|actor|actress|trailer|bollywood|song|singer/i, money: /₹|rupee|crore|lakh|price|tax|bank|salary|\$/i, 'weather or disaster': /rain|flood|snow|storm|fire|quake|landslide|heat/i, 'one person\'s story': /\b(?:he|she|his|her|man|woman|mother|father|boy|girl|year-old)\b/i, science: /scientist|space|nasa|isro|planet|study|research/i };
  const ways = { hour: r => (hour(r) < 9 ? 'before 9 am India' : hour(r) < 13 ? '9 am to 1 pm' : hour(r) < 17 ? '1 to 5 pm' : hour(r) < 21 ? '5 to 9 pm' : 'after 9 pm'), 'first line': r => (/\?/.test(r.line) ? 'a question' : /\d/.test(r.line) ? 'a number in it' : 'neither'),
    'first line, words': r => (w(r) <= 6 ? '6 or fewer' : w(r) <= 12 ? '7 to 12' : w(r) <= 20 ? '13 to 20' : 'more'), hashtags: r => (tags(r) === 0 ? 'none' : tags(r) <= 5 ? '1 to 5' : 'more than 5'), caption: r => (r.caption.length < 150 ? 'short' : r.caption.length < 600 ? 'middling' : 'long'),
    language: r => (/[\u0900-\u0D7F]/.test(r.caption) ? 'an Indian script in it' : 'English letters only') };
  const say = l => ({ n: l.length, middle: +median(l.map(r => r.times)).toFixed(2), far: +(100 * l.filter(r => r.times >= 3).length / l.length).toFixed(1) });
  const out = {};
  for (const [k, f] of Object.entries(ways)) { const g = {}; for (const r of all) (g[f(r)] ??= []).push(r); out[k] = Object.entries(g).filter(([, l]) => l.length >= least).map(([is, l]) => ({ is, ...say(l) })).sort((a, b) => b.far - a.far); }
  out.about = Object.entries(about).map(([is, re]) => [is, all.filter(r => re.test(r.caption.slice(0, 200)))]).filter(([, l]) => l.length >= least).map(([is, l]) => ({ is, ...say(l) })).sort((a, b) => b.far - a.far);
  return { reels: all.length, every: all.length ? say(all) : null, ways: out, best: [...all].sort((a, b) => b.times - a.times).slice(0, 40).map(r => ({ times: +r.times.toFixed(1), line: r.line.replace(/@[\w.]+/g, '@…').slice(0, 130) })) };
}

/* The best films of every page beside its usual ones, and ours: the middle one of each number, and how many there were. Pure. */
export function toldOf(rows) {
  const kinds = [['theirs, the best', r => !r.ours && r.best], ['theirs, the usual', r => !r.ours && !r.best], ['ours', r => r.ours]], mid = l => { const v = l.filter(Number.isFinite); return v.length ? `${median(v)} (${v.length})` : '–'; };
  const line = (what, f) => `${what}: ${kinds.map(([k, is]) => `${k} ${f(rows.filter(is))}`).join(' · ')}`, part = (l, is) => (l.length ? `${Math.round(100 * l.filter(is).length / l.length)}% of ${l.length}` : '–');
  return [line('seconds long', l => mid(l.map(r => r.seconds))), line('somebody speaks', l => part(l, r => r.wpm)), line('first word, second', l => mid(l.map(r => r.first))), line('words a minute', l => mid(l.map(r => r.wpm))),
    line('cuts in the first three seconds', l => mid(l.map(r => r.cuts3))), line('no cut in the first three', l => part(l.filter(r => r.cuts3 != null), r => r.cuts3 === 0)), line('cuts in ten seconds', l => mid(l.map(r => r.cuts))), line('how much the first second moves', l => mid(l.map(r => r.stir)))];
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

  const learnt = learntOf(accounts);
  if (learnt.reels) {
    console.log(`LEARNT from ${learnt.reels} Reels of ${accounts.length} pages: ${learnt.every.far}% went three times past their page's middle`);
    for (const [k, l] of Object.entries(learnt.ways)) console.log(`LEARNT ${k}: ${l.map(x => `${x.is} ${x.far}% (middle ${x.middle}, ${x.n})`).join(' · ')}`);
    for (const b of learnt.best) console.log(`LEARNT BEST ${b.times} times | ${b.line}`);
  }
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
  /* …and how each is told: the owner, 29 December 2026, "can you check other reels which has views and learn from them". The best of every
     page beside its usual ones, and ours beside both; no page is named. */
  await writeFile(join(out, 'films.json'), JSON.stringify(jobs.map((j, id) => ({ id, url: j.m.media_url }))));
  const heard = await run('python3', ['automation/lib/filmfacts.py', join(out, 'films.json')], 30 * 60000);
  if (heard) {
    const facts = JSON.parse(heard.trim().split('\n').at(-1)), rows = jobs.map((j, id) => ({ ...(facts[id] || {}), best: !!j.m.best, times: j.m.times, ours: j.a === ours, seconds: j.a.media.find(x => x.permalink === j.m.permalink)?.seconds }));
    for (const l of toldOf(rows)) console.log(`FILMS ${l}`);
    for (const r of rows.filter(r => !r.ours && r.best && r.words).sort((a, b) => b.times - a.times).slice(0, 40)) console.log(`FILMS SAID ${r.times.toFixed(1)} times | ${r.lang} ${r.wpm} wpm, first word ${r.first} s, ${r.cuts3} cuts in 3 s | ${r.words}`);
  } else console.log('FILMS were not listened to');
  await rm(join(out, 'films.json'), { force: true });
  for (const a of [...accounts, ...(ours ? [ours] : [])]) for (const m of a.media) delete m.media_url;
  await writeFile(join(out, 'study.json'), JSON.stringify({ at: new Date().toISOString(), views: fields.includes('view_count'), accounts, ours }, null, 1));
  console.log(`${accounts.length} accounts, ${jobs.length} Reels looked at`);
}
if (process.argv[1]?.endsWith('study.mjs')) main().catch(e => { console.error(`study: ${clean(clean(e.message, process.env.IG_ACCESS_TOKEN), process.env.IG_STATS_TOKEN)}`); process.exit(1); });
