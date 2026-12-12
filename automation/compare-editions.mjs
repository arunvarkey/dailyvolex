#!/usr/bin/env node
/* What a change of sources would change: two editions built from the same
 * hour, one without the trial feeds and one with them, compared desk by
 * desk. It reads two edition.json files and prints; it writes nothing.
 *
 *   node automation/compare-editions.mjs <before.json> <after.json>
 */
import { readFileSync } from 'node:fs';

const [a, b] = process.argv.slice(2).map(f => JSON.parse(readFileSync(f, 'utf8')));
const stories = e => (e.sections || []).flatMap(s => (s.stories || []).filter(st => !st.withdrawn).map(st => ({ desk: s.id, st })));
const title = st => st.headline || st.title || st.original || '';
const key = st => title(st).toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter(w => w.length > 3).slice(0, 6).join(' ');
const srcs = st => (st.framing?.versions || []).map(v => v.source).join(', ') || (st.sources || []).map(x => x.name || x).join(', ');

const before = stories(a), after = stories(b);
const desks = [...new Set([...before, ...after].map(x => x.desk))];
console.log('desk            before  after');
for (const d of desks)
  console.log(`${d.padEnd(15)} ${String(before.filter(x => x.desk === d).length).padStart(6)} ${String(after.filter(x => x.desk === d).length).padStart(6)}`);

const had = new Set(before.map(x => key(x.st)));
const has = new Set(after.map(x => key(x.st)));
const why = st => st.trending?.length ? `\n      ${st.trendPick ? 'given a place: ' : ''}trending — ${st.trending.map(t => `${t.name} (${t.on})`).join(', ')}` : '';
console.log('\nOnly WITH the change:');
for (const { desk, st } of after) if (!had.has(key(st))) console.log(`  + ${desk.padEnd(13)} ${title(st)}\n      ${srcs(st)}${why(st)}`);
console.log('\nOnly WITHOUT it (pushed out):');
for (const { desk, st } of before) if (!has.has(key(st))) console.log(`  - ${desk.padEnd(13)} ${title(st)}\n      ${srcs(st)}`);
console.log('\nIn both, and trending:');
for (const { desk, st } of after) if (had.has(key(st)) && st.trending?.length) console.log(`  = ${desk.padEnd(13)} ${title(st)}${why(st)}`);
console.log('\nIn both, now also told by a new source:');
const NEW = /^(Scroll|Deccan Herald|LiveLaw|Bar and Bench|Newslaundry|Alt News|Mongabay India|The Wire|The News Minute)$/;
for (const { desk, st } of after) if (had.has(key(st)) && (st.framing?.versions || []).some(v => NEW.test(v.source)))
  console.log(`  = ${desk.padEnd(13)} ${title(st)}\n      ${srcs(st)}`);
