#!/usr/bin/env node
/* Stamp an edition as read.
 *
 * Every story is read for mistakes after it is made, and until it has been
 * the owner's app says "Not read yet" on its row. This is what takes the
 * mark off: it writes into the edition how far the reading has got.
 *
 *   node automation/checked.mjs --shown              every edition the app shows today
 *   node automation/checked.mjs --edition <id> …     these editions
 *
 * The stamp is the time of the newest story in the copy that was read — the
 * edition's last addition, or its making — and never "now": a story added
 * while the reading was going on is not in that copy and has not been read.
 * It changes nothing that is published and nothing the cards say.
 */
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { load, saveInPlace, readUpTo, leftBehind } from './lib/edition.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const ids = args.flatMap((a, i) => (a === '--edition' && args[i + 1] ? [args[i + 1]] : []));
if (args.includes('--shown')) {
  const today = JSON.parse(await readFile(join(ROOT, 'data', 'today.json'), 'utf8'));
  for (const e of [today.regular, ...(today.breaking || [])]) if (e?.id && !ids.includes(e.id)) ids.push(e.id);
}
if (!ids.length) { console.error('which edition? --shown, or --edition <id>'); process.exit(2); }

for (const id of ids) {
  // One the app's list still names after its folder was cleared away stopped the stamp for every list after it (2026-12-23).
  const edition = await load(ROOT, id).catch(e => { if (/no edition/.test(e.message)) return null; throw e; });
  if (!edition) { console.log(`${id}: it is not here any more`); continue; }
  // A story put right while this list was being built was carried in as it was before (2026-12-27).
  const froms = {}; for (const c of (edition.sections || []).flatMap(s => s.stories || [])) { const f = String(c.carriedFrom || '').split(' ')[0]; if (f && !(f in froms)) froms[f] = await load(ROOT, f).catch(() => null); }
  const old = leftBehind(edition, f => froms[f]);
  for (const o of old) console.log(`🔴 ${id} ${o.post} is an older telling than ${o.from}'s: it says “${o.said}”, and that one was put right to “${o.now}”. Put this one right too.`);
  if (old.length) continue;
  const at = readUpTo(edition);
  if (!at) { console.log(`${id}: nothing to stamp — it says neither when it was made nor when it was added to`); continue; }
  if (edition.checkedAt === at) { console.log(`${id}: already read up to ${at}`); continue; }
  await saveInPlace(ROOT, { ...edition, checkedAt: at });
  console.log(`${id}: read up to ${at}`);
}
