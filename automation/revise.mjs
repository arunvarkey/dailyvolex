#!/usr/bin/env node
/* Change one post that is on offer, at the owner's word — lib/revise.mjs
 * says what can be asked and why; this reads, draws and saves.
 *
 *   node automation/revise.mjs --edition <id> --words-file work/words.txt [--out work/revise.json]
 *   node automation/revise.mjs --edition <id> --what more --post india-3
 *
 * Never fails for a request that simply cannot be met ("the article has
 * nothing more"): it says so in the answer, changes nothing, and exits 0 —
 * the owner asked a question and is owed the answer, not a red cross. It
 * fails only when something is broken.
 *
 * It cannot publish. It holds no credential and calls nothing that posts.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';
import { load, saveInPlace, validate, dirFor } from './lib/edition.mjs';
import { asked, find, whyNot, addMore, passPicture, noPicture, stamp, whoToRead } from './lib/revise.mjs';
import { readStory, pagesFromFixtures } from './lib/reading.mjs';
import { serve, drawPost, imageFor, renderOptions } from './render.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
}
const readJson = async (p, fallback) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return fallback; } };

async function answer(result) {
  const out = arg('out');
  console.log(`${result.changed ? 'changed' : 'not changed'} — ${result.said}`);
  if (out) {
    await mkdir(dirname(join(ROOT, out)), { recursive: true });
    await writeFile(join(ROOT, out), JSON.stringify(result, null, 2) + '\n', 'utf8');
  }
}

export async function main() {
  const id = arg('edition');
  if (!id) throw new Error('--edition is required: a post is one of an edition’s');
  const file = arg('words-file');
  // From a file, never from argv: a person wrote the words.
  const words = file ? await readFile(join(ROOT, file), 'utf8') : `/${arg('what', '')} ${arg('post', '')}`;
  const ask = asked(words);
  if (ask.error) return answer({ changed: false, said: ask.error, edition: id });

  const edition = await load(ROOT, id);
  const held = (await readJson(join(ROOT, 'data/held.json'), { held: [] })).held || [];
  const posted = (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];
  const no = whyNot(edition, ask.post, { held, posted });
  if (no) return answer({ changed: false, said: no, edition: id, ...ask });

  const { section, story, n } = find(edition, ask.post);
  const opts = renderOptions();
  let did;

  if (ask.what === 'more') {
    // Pages from a folder, for a run with no network (the tests).
    const fixtures = arg('pages-from');
    const fetchImpl = fixtures ? await pagesFromFixtures(join(ROOT, fixtures)) : undefined;
    const { article, tried } = await readStory(whoToRead(story),
      { ...(fetchImpl ? { fetchImpl } : {}), cacheDir: opts.pages, most: 4 });
    if (!article) console.log(`  not read: ${tried.map(t => `${t.source || '?'} — ${t.why}`).join('; ') || 'nobody to ask'}`);
    did = addMore(story, article);
  } else if (ask.what === 'picture') {
    did = passPicture(story);
  } else {
    did = noPicture(story);
  }
  if (!did.changed) return answer({ ...did, edition: id, ...ask });

  const { server, port } = await serve(ROOT);
  try {
    if (ask.what !== 'more') {
      const before = story.photo;
      story.photo = await imageFor(story, `${section.id}-${n + 1}`, opts, section.id);
      if (ask.what === 'picture')
        did.said = story.photo ? 'another newsroom’s picture is on it now'
                               : 'no other newsroom has a picture of it, so it goes out without one';
      // Nothing came of it and nothing was there: say so, change nothing.
      if (!before && !story.photo && ask.what === 'picture') return answer({ changed: false, said: did.said, edition: id, ...ask });
    }
    stamp(edition, story);
    const drawn = await drawPost(edition, section, story, n, { port, opts, keepLead: ask.what === 'more' });
    did.cards = drawn.files.length;
  } finally {
    server.close();
  }

  await saveInPlace(ROOT, edition);
  // The caption says what the second card says; written again for the
  // edition, which comes to the same words for every post but this one.
  execFileSync(process.execPath, [join(HERE, 'caption.mjs'), '--all', '--edition', id, '--in-place'], { stdio: 'inherit' });
  const wrong = validate(await load(ROOT, id));
  if (wrong.length) throw new Error(`the edition is not fit to offer after the change:\n  ${wrong.join('\n  ')}`);
  return answer({ ...did, edition: id, dir: dirFor(id), ...ask });
}

if (process.argv[1] && basename(process.argv[1]) === 'revise.mjs')
  main().catch(err => { console.error('revise failed:', err.message); process.exit(1); });
