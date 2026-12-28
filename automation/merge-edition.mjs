#!/usr/bin/env node
/* Put a run's list together with the one on main (lib/merge.mjs).
 *
 *   node automation/merge-edition.mjs <base.json> <ours.json> <theirs.json>
 *
 * Writes the merged list over <ours.json>. A post of ours whose number main
 * gave to another story meanwhile takes the next free one: where its files
 * are and where they go is printed, a pair a line with a tab between, for
 * automation/push-data.sh to move them. Exits non-zero, writing nothing,
 * when the merged list would not be a valid one: automation/push-data.sh then
 * keeps this run's copy whole, as it always did.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { mergeEdition, renumber } from './lib/merge.mjs';
import { validate } from './lib/edition.mjs';
import { doubtsAbout } from './lib/doubts.mjs';

const [basePath, oursPath, theirsPath] = process.argv.slice(2);
if (!basePath || !oursPath || !theirsPath) {
  console.error('usage: merge-edition.mjs <base.json> <ours.json> <theirs.json>');
  process.exit(2);
}
try {
  const read = p => JSON.parse(readFileSync(p, 'utf8'));
  const ours = read(oursPath);
  const base = read(basePath), theirs = read(theirsPath);
  const { moved } = renumber(base, ours, theirs);
  const merged = mergeEdition(base, ours, theirs);
  const wrong = validate(merged);
  if (wrong.length) throw new Error(`the merged list is not valid: ${wrong.slice(0, 3).join('; ')}`);
  // The doubts are worked out from what is in the list, so again for the merged one.
  if ('warnings' in ours) merged.warnings = doubtsAbout(merged);
  writeFileSync(oursPath, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  const dir = dirname(oursPath);
  for (const m of moved) for (const [a, b] of [['/', '/'], ['.', '.'], ['-', '-']]) {
    console.log(a === '/' ? `${dir}/${m.section}/${m.from}/\t${dir}/${m.section}/${m.to}/`
      : `${dir}/caption-${m.section}-${m.from}${a}\t${dir}/caption-${m.section}-${m.to}${b}`);
  }
} catch (err) {
  console.error('merge-edition:', err.message);
  process.exit(1);
}
