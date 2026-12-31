#!/usr/bin/env node
/* Put a line in the channel's own words on a post, and draw it again.
 *
 *   node automation/ours.mjs --edition <id> --post india-3 --line "…"
 *   node automation/ours.mjs --edition <id> --post india-3 --clear
 *
 * lib/ours.mjs says what the line may not be; this refuses it there and
 * says why, or sets it (story.ours), redraws the post's cards with it first
 * on the second card, and writes the caption again. A post that has gone
 * out, or is approved and lined up, is not changed. Whoever runs it commits
 * and pushes.
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { load, saveInPlace, validate } from './lib/edition.mjs';
import { find, whyNot, stamp } from './lib/revise.mjs';
import { whyNotOurs, stillNone } from './lib/ours.mjs';
import { readJson } from './lib/store.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = name => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : null; };
const has = name => process.argv.includes(`--${name}`);

async function main() {
  const id = arg('edition'), postId = arg('post'), line = arg('line'), clear = has('clear');
  if (!id || !postId || (!line && !clear)) throw new Error('usage: ours.mjs --edition <id> --post <id> (--line "…" | --clear)');
  const edition = await load(ROOT, id);
  const held = (await readJson(join(ROOT, 'data/held.json'), { held: [] })).held || [];
  const posted = (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];
  const no = whyNot(edition, postId, { held, posted });
  if (no) throw new Error(no);
  const { section, story, n } = find(edition, postId);
  if (clear) delete story.ours;
  else {
    const why = whyNotOurs(line, story);
    if (why.length) throw new Error(`not set on ${postId}: ${why.join('; ')}`);
    story.ours = line.replace(/\s+/g, ' ').trim();
  }
  stamp(edition, story);
  const { serve, drawPost, renderOptions } = await import('./render.mjs');
  const { server, port } = await serve(ROOT);
  try {
    // The picture stays: only the type changes.
    await drawPost(edition, section, story, n, { port, opts: renderOptions(), keepLead: true });
  } finally { server.close(); }
  await saveInPlace(ROOT, edition);
  execFileSync(process.execPath, [join(ROOT, 'automation/caption.mjs'), '--all', '--edition', id, '--in-place'], { stdio: 'ignore' });
  const wrong = validate(await load(ROOT, id));
  if (wrong.length) throw new Error(`the edition is not fit to offer after the change: ${wrong.join('; ')}`);
  console.log(clear ? `${postId}: our line is taken off` : `${postId}: ${story.ours}`);
  for (const l of stillNone(story)) console.log(`${postId}: 🔴 the cards still say that nobody was hurt: “${l.slice(0, 90)}” (headline.mjs --leave)`);
}

main().catch(err => { console.error(`ours: ${err.message}`); process.exit(1); });
