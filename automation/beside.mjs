#!/usr/bin/env node
/* A Reel set beside the last one that went out, point by point, before it is asked for again.
 *
 *   node automation/beside.mjs 2026-12-29-evening/india-10-moving [<edition>/<post> …]
 *
 * motion.mjs --checked says only that a Reel is behind, and in which points. This says by how much: what it measures,
 * what the last one posted measured, and what counts as a point's best (lib/better.mjs, POINTS, against) — so that
 * what is changed is what will count, in one making and not in four. 29 December 2026: eight Reels were made again
 * two and three times through an evening because each time only the next point that was behind was known.
 * It reads the lists and the record of what was posted, and changes nothing. A Reel is taken as told whole, as
 * --checked would make it.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { against, marksOf, lastOut, POINTS } from './lib/better.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const postOf = (edition, id) => { try { for (const s of read(`data/editions/${edition}/edition.json`).sections || []) { const p = (s.posts || []).find(q => q.id === id); if (p) return p; } } catch { /* no such list */ } return null; };

/* What is said of one point: what this Reel has, what the last one had, and the best. Pure. */
export const pointSaid = (say, now, before) => { const p = POINTS.find(x => x.say === say); return p ? `${say} [${now[p.key]} · the last one ${before?.[p.key] ?? '–'} · best ${p.best[now.kind] ?? p.best.news}]` : say; };

function main() {
  const row = lastOut(read('data/ledger.json').posted || [], 'news'), before = row ? postOf(row.edition, row.post) : null, b = before ? marksOf(before) : null;
  console.log(`the last one out: ${row ? `${row.edition} ${row.post}, ${row.posted}` : 'none'}`);
  for (const [edition, id] of process.argv.slice(2).map(x => x.split('/'))) {
    const p = postOf(edition, id);
    if (!p?.motion) { console.log(`${id}: no film of it in ${edition} yet`); continue; }
    const whole = { ...p, motion: { ...p.motion, whole: true } }, a = marksOf(whole), s = against(whole, before);
    console.log(`${id}: ${s.ok ? 'would pass' : 'would NOT pass'} — better in ${s.better.length}: ${s.better.map(k => pointSaid(k, a, b)).join('; ') || 'none'}`);
    console.log(`   behind: ${s.behind.map(k => pointSaid(k, a, b)).join('; ') || 'nothing'}`);
  }
}
if (process.argv[1] && process.argv[1].endsWith('beside.mjs')) main();
