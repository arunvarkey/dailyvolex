#!/usr/bin/env node
/* Can the article behind an aggregator's address be found — and read?
 *
 * lib/roundabout.mjs says how it should be found. Whether it is — today,
 * from a machine that can ask the aggregator — and whether the newsroom
 * then lets its article be read, is only known by asking: nothing where
 * this is written can reach either.
 *
 * This asks. It reads the feeds as a build does, takes the stories that
 * have no address but an aggregator's — the stories that go out with no
 * details — and reads each the way a build now would (lib/reading.mjs,
 * with the finder). It says, newsroom by newsroom, what was found, what
 * opened and how much could be read. It prints the newsroom's site and
 * never a whole address.
 *
 * It writes nothing and offers nothing. Touch .github/probe-roundabout-now
 * and push.
 *
 *   node automation/probe-roundabout.mjs [--most 40] [--hours 12]
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { fetchAll } from './lib/rss.mjs';
import { rankEligible } from './lib/select.mjs';
import { makeHeadline } from './lib/headline.mjs';
import { whoToRead } from './lib/secondcard.mjs';
import { isRoundabout } from './lib/pages.mjs';
import { readStories, readingReport } from './lib/reading.mjs';
import { finder, nameIn, willNotBeRead } from './lib/roundabout.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const MOST = Math.max(1, parseInt(arg('most', '40'), 10) || 40);
const HOURS = Math.max(1, parseFloat(arg('hours', '12')) || 12);
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return '?'; } };

const { feeds } = JSON.parse(await readFile(join(HERE, 'feeds.json'), 'utf8'));
const items = (await fetchAll(feeds)).flatMap(r => r.items);
const roundabout = items.filter(i => isRoundabout(i.link));
console.log(`read ${items.length} items from ${feeds.length} feeds; ${roundabout.length} have an aggregator’s address`);
const lengths = roundabout.map(i => String(nameIn(i.link) || '').length).sort((a, b) => a - b);
console.log(`their names run from ${lengths[0]} to ${lengths[lengths.length - 1]} letters (${lengths.filter(n => n > 363).length} would have been cut at 400)\n`);

const clusters = rankEligible(items, { now: Date.now(), maxAgeHours: HOURS }).filter(c => c.lead?.title);
// The stories a build could not read: every address an aggregator's.
const unread = clusters.filter(c => { const t = whoToRead(c); return t.length && t.every(x => isRoundabout(x.link)); }).slice(0, MOST);
console.log(`${clusters.length} stories in the last ${HOURS} hours; ${unread.length} asked about here have no address but an aggregator’s\n`);

const find = finder({ most: 60 });
const began = Date.now();
const results = await readStories(unread.map((c, i) => ({ key: i, tries: whoToRead(c) })), { find, budgetMs: 150_000 });
const took = Date.now() - began;

const byNewsroom = {};
const say = (source, what) => {
  const k = source || '?';
  byNewsroom[k] = byNewsroom[k] || { read: 0, not: {} };
  if (what === 'read') byNewsroom[k].read++;
  else byNewsroom[k].not[what] = (byNewsroom[k].not[what] || 0) + 1;
};
let read = 0;
for (const [i, c] of unread.entries()) {
  const r = results.get(i);
  const headline = makeHeadline(c.lead.title).display;
  if (r?.article) {
    read++; say(r.article.source, 'read');
    console.log(`  READ   ${headline.slice(0, 64).padEnd(64)}  ${r.article.source} → ${hostOf(r.article.at || r.article.link)} · ${r.article.paragraphs.length} paragraphs${r.article.description ? ', a standfirst' : ''}`);
  } else {
    const whys = (r?.tried || []).map(t => `${t.source || '?'}: ${String(t.why).replace('an aggregator’s link, and the article behind it was ', '')}`);
    console.log(`  not    ${headline.slice(0, 64).padEnd(64)}  ${whys.join(' | ').slice(0, 150) || (r?.late ? 'ran out of time' : 'nobody to ask')}`);
  }
  for (const t of r?.tried || [])
    say(t.source, willNotBeRead(t.source) ? 'does not let its articles be read' : String(t.why).replace(/\(.*$/, '').trim().slice(0, 70));
}

const report = readingReport(results);
console.log(`\n${read} of ${unread.length} stories that had no details can now be read — in ${Math.round(took / 1000)} s, having asked the aggregator ${find.count()} times`);
for (const line of report.reasons) console.log(`  not read: ${line}`);
console.log('\nnewsroom by newsroom:');
for (const [k, v] of Object.entries(byNewsroom).sort((a, b) => b[1].read - a[1].read))
  console.log(`  ${k.padEnd(28)} read ${v.read}${Object.keys(v.not).length ? '  ·  not: ' + Object.entries(v.not).map(([w, n]) => `${n} × ${w}`).join('; ') : ''}`);
console.log(read ? '\nStories told only through the aggregator can be read from here.'
  : '\nNONE could be read from here: those stories stay as they are.');
