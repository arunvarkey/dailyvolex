#!/usr/bin/env node
/* What our own Reels have taught us: node automation/learnt.mjs [--best 10]
 *
 * The owner, 2026-12-26: "Are we learning something from insights and making reels better every time". Reads the record of what was
 * posted, with the numbers insights.mjs puts beside each one every morning, and says which kinds were watched most, and which Reels.
 * A difference that rests on few is said with how few. It changes nothing by itself: what is changed because of it goes into
 * CLAUDE.md and lib/better.mjs, with the numbers that asked for it. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commonOf } from './lib/performance.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), at = process.argv.indexOf('--best'), best = at > 0 ? Number(process.argv[at + 1]) || 10 : 10;
const rows = (JSON.parse(readFileSync(join(ROOT, 'data/ledger.json'), 'utf8')).posted || []).filter(r => r.kind === 'video');
for (const [name, views] of [['Instagram', r => r.insights?.views ?? r.public?.views], ['Facebook', r => r.fbInsights?.views], ['Threads', r => r.threadsInsights?.views]]) {
  const c = commonOf(rows, views), seen = rows.filter(r => Number.isFinite(views(r)));
  console.log(`\n${name}: ${seen.length} Reel(s) with views${c.of ? `, ${c.of} of them with how they were made; the middle one has ${c.middle}` : ''}`);
  for (const [k, l] of Object.entries(c.ways)) if (l.length > 1) console.log(`  ${k}: ${l.map(x => `${x.is} ${x.middle} (${x.n})`).join(' · ')}`);
  for (const r of [...seen].sort((a, b) => views(b) - views(a)).slice(0, best)) console.log(`  ${String(views(r)).padStart(6)}${name === 'Instagram' && r.insights?.watched ? ` (${r.insights.watched} s)` : ''}  ${r.edition} ${r.post} — ${String(r.title).slice(0, 80)}`);
}
