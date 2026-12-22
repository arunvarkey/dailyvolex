#!/usr/bin/env node
/* The reports behind a big story, kept with its list for the 5 Ws.
 *
 * A story's cards carry a few of its newsrooms' lines; a story explained in
 * five questions (lib/explain.mjs) needs more of what they reported — who,
 * when, where, why, what next — and every name and figure in it is checked
 * against what they reported. So each newsroom's report of the big stories
 * is read (lib/reading.mjs), and its sentences that say something are kept
 * in data/editions/<id>/reports.json — excerpts, a few dozen sentences a
 * newsroom, for the one who writes the 5 Ws and for the checks; never
 * printed on a post. Newsroom pages can only be had on the builder, so it is
 * run there (.github/workflows/reports.yml), after each list is pushed.
 *
 *   node automation/reports.mjs --auto                 the big stories of today's fresh lists without
 *   node automation/reports.mjs --edition <id> --post <post> [--post …]
 *   node automation/reports.mjs --show --edition <id> --post <post>      what was kept
 *
 * NOTHING IS POSTED and no edition.json is changed.
 */
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { load } from './lib/edition.mjs';
import { find, whoToRead } from './lib/revise.mjs';
import { readStory } from './lib/reading.mjs';
import { finder } from './lib/roundabout.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = name => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : null; };
const all = name => args.flatMap((a, i) => (a === `--${name}` && args[i + 1] ? [args[i + 1]] : []));
const has = name => args.includes(`--${name}`);

export const MOST_NEWSROOMS = 3, MOST_SENTENCES = 40, MOST_CHARS = 9000, FRESH_HOURS = 10;
export const BIG = ['lead', 'significant'];

/* The sentences of an article that say something: whole sentences of six
   to seventy words, no page furniture, none twice. Pure. */
const JUNK = /\b(?:also read|read more|click here|subscribe|sign up|follow us|download the app|for more news|first published|updated on|copyright|all rights reserved|whatsapp channel|join our)\b/i;
export function sentencesOfArticle(paragraphs, { most = MOST_SENTENCES, chars = MOST_CHARS } = {}) {
  const out = [], seen = new Set();
  let n = 0;
  for (const p of paragraphs || []) {
    const parts = String(p || '').replace(/\s+/g, ' ').trim()
      .split(/(?<![A-Z]\.[A-Z]\.)(?<!\b(?:Mr|Mrs|Ms|Dr|St|No|Mt|Jr|Sr|Rs|Gen|Col|Lt|Capt|Sgt|Prof|Hon|Smt|Shri)\.)(?<=[.!?]["”’']?)\s+(?=[A-Z0-9“"‘'])/);
    for (const s of parts) {
      const words = s.split(' ').length;
      if (words < 6 || words > 70 || JUNK.test(s) || !/[.!?]["”’']?$/.test(s)) continue;
      const key = s.toLowerCase();
      if (seen.has(key)) continue;
      if (out.length >= most || n + s.length > chars) return out;
      seen.add(key); out.push(s); n += s.length;
    }
  }
  return out;
}

const fileOf = id => join(ROOT, 'data/editions', id, 'reports.json');
export async function reportsOf(id) {
  try { return JSON.parse(await readFile(fileOf(id), 'utf8')); } catch { return {}; }
}
/* One post's reports as lib/explain.mjs takes them: { paragraphs: [sentences of every newsroom] }. */
export async function reportFor(id, post) {
  const r = (await reportsOf(id))[post];
  return r ? { paragraphs: (r.read || []).flatMap(x => x.sentences || []) } : null;
}

/* Each newsroom by itself, so there are several to compare, the one the
   cards were read from first. */
async function readAll(story, { most = MOST_NEWSROOMS } = {}) {
  const read = [], tried = [], seen = new Set();
  const find = finder();
  for (const t of whoToRead(story)) {
    if (read.length >= most) break;
    if (seen.has(t.source)) continue;
    seen.add(t.source);
    const { article, tried: no } = await readStory([t], { find, cacheDir: join(ROOT, 'work', 'pages'), most: 1, timeoutMs: 12000 });
    if (article?.paragraphs?.length) {
      const sentences = sentencesOfArticle(article.paragraphs);
      if (sentences.length) read.push({ source: article.source || t.source, link: article.link || t.link, sentences });
    } else tried.push(...(no || []).map(x => `${x.source || '?'}: ${x.why}`));
  }
  return { read, tried };
}

async function lists(now) {
  const days = [0, 1].map(d => new Date(now - d * 86400000).toISOString().slice(0, 10));
  let names = [];
  try { names = await readdir(join(ROOT, 'data/editions')); } catch { return []; }
  return names.filter(x => days.some(d => x.startsWith(d)) && existsSync(join(ROOT, 'data/editions', x, 'edition.json'))).sort();
}

/* The posts of a list whose reports are wanted: a breaking story, or a lead
   or significant one — the stories a five-W Reel is written for. Pure. */
export function wanted(edition, have = {}) {
  const out = [];
  for (const sec of edition?.sections || []) for (const post of sec.posts || []) {
    if (post.kind !== 'carousel' || have[post.id]) continue;
    const story = (sec.stories || []).find(st => (st.display || st.headline) === post.story);
    if (!story || story.withdrawn) continue;
    if (edition.kind !== 'breaking' && !BIG.includes(story.tier)) continue;
    out.push(post.id);
  }
  return out;
}

async function main() {
  const now = Date.now();
  if (has('show')) {
    const r = (await reportsOf(arg('edition')))[arg('post')];
    if (!r) { console.log('nothing kept'); return; }
    for (const x of r.read) { console.log(`== ${x.source}  ${x.link}`); x.sentences.forEach((s, i) => console.log(`  ${i}. ${s}`)); }
    if (r.tried?.length) console.log(`not read: ${r.tried.join('; ')}`);
    return;
  }
  const jobs = [];
  if (has('auto')) {
    for (const id of await lists(now)) {
      const e = await load(ROOT, id).catch(() => null);
      if (!e || !['daily', 'breaking'].includes(e.kind)) continue;
      if (now - Date.parse(e.toppedAt || e.builtAt || 0) > FRESH_HOURS * 3600000) continue;
      const have = await reportsOf(id);
      for (const p of wanted(e, have)) jobs.push({ id, post: p });
    }
  } else {
    if (!arg('edition') || !all('post').length) throw new Error('usage: reports.mjs --auto | --edition <id> --post <post> [--post …] | --show --edition <id> --post <post>');
    const have = has('if-missing') ? await reportsOf(arg('edition')) : {};
    for (const p of all('post')) if (!have[p]) jobs.push({ id: arg('edition'), post: p });
  }
  if (!jobs.length) { console.log('no reports wanted'); return; }
  const byList = new Map();
  for (const j of jobs) {
    const e = await load(ROOT, j.id);
    const at = find(e, j.post);
    if (!at?.story) { console.log(`  ${j.id} ${j.post}: no such post`); continue; }
    const { read, tried } = await readAll(at.story);
    const got = byList.get(j.id) || await reportsOf(j.id);
    got[j.post] = { at: new Date().toISOString(), story: at.story.display || at.story.headline, read, ...(tried.length ? { tried } : {}) };
    byList.set(j.id, got);
    console.log(`  ${j.id} ${j.post}: ${read.length} newsroom(s), ${read.reduce((a, x) => a + x.sentences.length, 0)} sentences${tried.length ? `; not read: ${tried.slice(0, 3).join('; ')}` : ''}`);
  }
  for (const [id, got] of byList) await writeFile(fileOf(id), JSON.stringify(got, null, 1) + '\n');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(err => { console.error(`reports: ${err.message}`); process.exit(1); });
