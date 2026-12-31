#!/usr/bin/env node
/* What our own Reels have taught us: node automation/learnt.mjs [--best 10] [--days 3]
 *   --days 3   Instagram alone, of the last so many days: how many left in the first three seconds, day by day, and the best and the worst
 *
 * The owner, 2026-12-26: "Are we learning something from insights and making reels better every time". Reads the record of what was
 * posted, with the numbers insights.mjs puts beside each one every morning, and says which kinds were watched most, and which Reels.
 * A difference that rests on few is said with how few. It changes nothing by itself: what is changed because of it goes into
 * CLAUDE.md and lib/better.mjs, with the numbers that asked for it. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commonOf, notMeasured } from './lib/performance.mjs';
import { weakOpening } from './lib/ours.mjs';
import { namesOne } from './lib/named.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), at = process.argv.indexOf('--best'), best = at > 0 ? Number(process.argv[at + 1]) || 10 : 10;
const rows = (JSON.parse(readFileSync(join(ROOT, 'data/ledger.json'), 'utf8')).posted || []).filter(r => r.kind === 'video');
/* Whether people stay is what Instagram goes by (28 December 2026, the first 115 Reels it told us of): each is shown to about 110 people;
   where fewer than 47 in 100 had left within three seconds, 7 of 28 went on to a thousand more; where over 55 had, none of 58 did. */
const left = r => r.insights?.skipped, day = r => new Date(Date.parse(r.posted) + 19800e3).toISOString().slice(0, 10), mid = l => { const v = l.filter(Number.isFinite).sort((a, b) => a - b); return v.length ? Math.round(v[v.length >> 1]) : null; };
const told = rows.filter(r => Number.isFinite(left(r))), say = r => `${String(Math.round(left(r))).padStart(4)}% left  ${String(r.insights.views).padStart(5)} views  ${r.insights.watched ?? '?'} s  ${r.edition} ${r.post} — ${r.made?.words || r.title}`;
const d = process.argv.indexOf('--days'), days = d > 0 ? Number(process.argv[d + 1]) || 3 : 0;
// Numbers that never came are said before the ones that did: a morning's report read off old figures is worse than none.
const gap = notMeasured(rows);
// One or two of many are gone from Instagram, not a dead key (why.mjs says it the same way).
const recent = told.filter(r => Date.now() - Date.parse(r.posted) < 6 * 86400e3).length;
if (gap.n && gap.n * 4 >= gap.n + recent) console.log(`🔴 Instagram has told us nothing of ${gap.n} Reel(s) posted since ${gap.since} (India): the key that reads the numbers is not working, or the measuring did not run. The figures below stop before them.`);
else if (gap.n) console.log(`🟠 ${gap.n} Reel(s) posted since ${gap.since} (India) cannot be found on Instagram: taken down, by us or by them.`);
if (told.length) {
  const l = days ? [...new Set(told.map(day))].sort().slice(-days) : [...new Set(told.map(day))].sort();
  console.log('Instagram, who left within three seconds (under 47% is what travels):');
  for (const x of l) { const g = told.filter(r => day(r) === x); console.log(`  ${x}: ${mid(g.map(left))}% (${g.length} Reels) · views, the middle one ${mid(g.map(r => r.insights.views))} · past a thousand ${g.filter(r => r.insights.views >= 1000).length}`); }
  // The five signs of an opening people leave (lib/ours.mjs, weakOpening), chosen on 24 to 28 December: do they hold on what came after?
  for (const [name, is] of [['until 28 December, when they were chosen', r => day(r) <= '2026-12-28'], ['since', r => day(r) > '2026-12-28']]) {
    const p = told.filter(r => is(r) && r.made?.words && !r.made.drawn), ok = p.filter(r => !weakOpening(r.made.words).length), not = p.filter(r => weakOpening(r.made.words).length);
    if (p.length) console.log(`  openings, ${name}: with no weak sign ${mid(ok.map(left)) ?? '–'}% left (${ok.length}) · with one or more ${mid(not.map(left)) ?? '–'}% (${not.length})`);
  }
  // And the opening that names a place or somebody (lib/named.mjs), a rule since 31 December: does it hold on what comes after?
  for (const [name, is] of [['until 30 December, when it was found', r => day(r) <= '2026-12-30'], ['since', r => day(r) > '2026-12-30']]) {
    const p = told.filter(r => is(r) && r.made?.words && !r.made.drawn), yes = p.filter(r => namesOne(r.made.words)), no = p.filter(r => !namesOne(r.made.words));
    if (p.length) console.log(`  openings, ${name}: naming a place or somebody ${mid(yes.map(left)) ?? '–'}% left (${yes.length}) · naming none ${mid(no.map(left)) ?? '–'}% (${no.length})`);
  }
  const g = told.filter(r => l.includes(day(r))).sort((a, b) => b.insights.views - a.insights.views);
  console.log('  the best:'); g.slice(0, 5).forEach(r => console.log(`   ${say(r)}`));
  console.log('  the most left:'); [...g].sort((a, b) => left(b) - left(a)).slice(0, 5).forEach(r => console.log(`   ${say(r)}`));
  const c = commonOf(told, left);
  if (!days) for (const [k, w] of Object.entries(c.ways)) if (w.length > 1) console.log(`  ${k}: ${[...w].reverse().map(x => `${x.is} ${Math.round(x.middle)}% (${x.n})`).join(' · ')}`);
}
if (days) process.exit(0);
for (const [name, views] of [['Instagram', r => r.insights?.views ?? r.public?.views], ['Facebook', r => r.fbInsights?.views], ['Threads', r => r.threadsInsights?.views]]) {
  const c = commonOf(rows, views), seen = rows.filter(r => Number.isFinite(views(r)));
  console.log(`\n${name}: ${seen.length} Reel(s) with views${c.of ? `, ${c.of} of them with how they were made; the middle one has ${c.middle}` : ''}`);
  for (const [k, l] of Object.entries(c.ways)) if (l.length > 1) console.log(`  ${k}: ${l.map(x => `${x.is} ${x.middle} (${x.n})`).join(' · ')}`);
  for (const r of [...seen].sort((a, b) => views(b) - views(a)).slice(0, best)) console.log(`  ${String(views(r)).padStart(6)}${name === 'Instagram' && r.insights?.watched ? ` (${r.insights.watched} s)` : ''}  ${r.edition} ${r.post} — ${String(r.title).slice(0, 80)}`);
}
