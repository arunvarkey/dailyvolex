#!/usr/bin/env node
/* Change one post that is on offer, at the owner's word — lib/revise.mjs
 * says what can be asked and why; this reads, draws and saves.
 *
 *   node automation/revise.mjs --edition <id> --words-file work/words.txt [--out work/revise.json]
 *   node automation/revise.mjs --edition <id> --what more --post india-3
 *   node automation/revise.mjs --edition <id> --what clip --post india-3 [--which 2] [--clip-file work/a.mp4]
 *
 * Never fails for a request that simply cannot be met ("the article has
 * nothing more"): it says so in the answer, changes nothing, and exits 0 —
 * the owner asked a question and is owed the answer, not a red cross. It
 * fails only when something is broken.
 *
 * It cannot publish. It holds no credential and calls nothing that posts.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';
import { load, saveInPlace, validate, dirFor, withdraw, takeOffReel, carryInto } from './lib/edition.mjs';
import { isClipId } from './lib/clip.mjs';
import { asked, find, whyNot, addMore, passPicture, noPicture, stamp, whoToRead } from './lib/revise.mjs';
import { readStory, readStories, pagesFromFixtures } from './lib/reading.mjs';
import { finder } from './lib/roundabout.mjs';
import { moreLinesOf } from './lib/compose.mjs';
import { MORE_BY_DEFAULT } from './lib/secondcard.mjs';
import { serve, drawPost, imageFor, renderOptions } from './render.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
}
const readJson = async (p, fallback) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return fallback; } };
const FLAGGED = name => process.argv.includes(`--${name}`);

/* The story behind a post the owner wants a Reel of, when none on offer is
   it: looked for in the news and added to the edition the app shows, with
   its cards and captions, exactly as an hour's news is — by the same three
   stages, run here (automation/shortlist.mjs --find, render.mjs,
   caption.mjs). What was found, or why nothing was, comes back. A stage
   that fails stops the whole request: nothing half-made is published.
   --fixtures builds from the saved search and pages (the tests). */
async function findStory(text, editionId) {
  const ask = join(ROOT, 'work', 'find.json'), out = join('work', 'found.json');
  await mkdir(join(ROOT, 'work'), { recursive: true });
  await writeFile(ask, JSON.stringify({ text }) + '\n', 'utf8');
  const quietly = { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'],
    // The stages are not the workflow's steps: they say nothing to it.
    env: { ...process.env, GITHUB_OUTPUT: '' } };
  const fixtures = FLAGGED('fixtures') ? ['--fixtures'] : [];
  execFileSync(process.execPath, [join(HERE, 'shortlist.mjs'), '--find', ask, '--edition', editionId, '--found-out', out, ...fixtures], quietly);
  const found = await readJson(join(ROOT, out), null) || { why: 'the search said nothing' };
  if (!found.headline) return found;
  execFileSync(process.execPath, [join(HERE, 'render.mjs'), '--ratio', '4:5', '--edition', editionId], quietly);
  execFileSync(process.execPath, [join(HERE, 'caption.mjs'), '--all', '--edition', editionId, '--in-place'], quietly);
  return found;
}

/* A story from an earlier list of today, carried into the list the app
   shows for its Reel (lib/edition.mjs, carryInto): its cards drawn again
   in the new place from the picture already on its own first card — not
   looked up again — and both lists saved, captioned and checked. */
async function carryStory(fromId, postId, toId) {
  const from = await load(ROOT, fromId), to = await load(ROOT, toId);
  const was = find(from, postId);
  const c = carryInto(to, from, postId);
  const section = c.edition.sections.find(s => s.id === c.section);
  const story = section.stories[c.n - 1];
  const lead = was.post.files?.[0] ? join(ROOT, was.post.files[0]) : null;
  if (story.photo && lead && existsSync(lead)) {
    const path = `work/photos/${c.section}/carried-${fromId}-${postId}.jpg`;
    await mkdir(join(ROOT, 'work/photos', c.section), { recursive: true });
    // ffmpeg, not ImageMagick: the builder has no "convert" (found 2026-12-20 by the evening list's carry).
    execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', lead, '-vf', 'crop=1080:756:0:0', '-q:v', '2', join(ROOT, path)]);
    story.photo = { ...story.photo, path };
  } else delete story.photo;
  stamp(c.edition, story);
  const { server, port } = await serve(ROOT);
  try { await drawPost(c.edition, section, story, c.n, { port, opts: renderOptions() }); }
  finally { server.close(); }
  await saveInPlace(ROOT, c.edition);
  await saveInPlace(ROOT, c.from);
  for (const e of [toId, fromId]) {
    execFileSync(process.execPath, [join(HERE, 'caption.mjs'), '--all', '--edition', e, '--in-place'], { stdio: 'ignore' });
    const wrong = validate(await load(ROOT, e));
    if (wrong.length) throw new Error(`${e} is not fit to offer after the carry:\n  ${wrong.join('\n  ')}`);
  }
  return { post: c.post, from: fromId };
}

async function answer(result) {
  const out = arg('out');
  console.log(`${result.changed ? 'changed' : 'not changed'} — ${result.said}`);
  if (out) {
    await mkdir(dirname(join(ROOT, out)), { recursive: true });
    await writeFile(join(ROOT, out), JSON.stringify(result, null, 2) + '\n', 'utf8');
  }
}

/* `/more all` — one more card for every post on offer in the edition that
   can be given one. A post that has gone out or is lined up is passed over;
   so is one whose article has no more, or could not be read. One answer for
   all of them: how many were changed, and how many were not and why. */
async function moreOfAll(edition, { held, posted }) {
  const id = edition.id;
  if (edition.kind === 'correction' || edition.kind === 'roundup')
    return { changed: false, said: whyNot(edition, 'x-0', {}) || 'this edition is not added to', edition: id, what: 'more', post: 'all' };
  const opts = renderOptions();
  const fixtures = arg('pages-from');
  const fetchImpl = fixtures ? await pagesFromFixtures(join(ROOT, fixtures)) : undefined;
  const posts = edition.sections.flatMap(sec => (sec.posts || []).filter(p => p.kind === 'carousel').map(p => p.id));
  const open = posts.filter(pid => !whyNot(edition, pid, { held, posted }));
  const at = open.map(pid => ({ pid, ...find(edition, pid) }));
  const read = await readStories(at.map((x, i) => ({ key: i, tries: whoToRead(x.story) })),
    // …and the article behind an aggregator's address, for a story that
    // has no other (lib/roundabout.mjs). Not from fixtures: they ask nobody.
    { ...(fetchImpl ? { fetchImpl } : { find: finder() }), cacheDir: opts.pages, budgetMs: 240_000 });
  const done = [], not = {};
  const { server, port } = await serve(ROOT);
  try {
    for (const [i, x] of at.entries()) {
      // Up to what a story is built with now, and no further: asking for
      // every post is for the ones made before that, not a card on top of
      // a card. One post's "/more" is still one more, whatever it has.
      if (moreLinesOf(x.story).length >= MORE_BY_DEFAULT) { not['it has its card after the second already'] = (not['it has its card after the second already'] || 0) + 1; continue; }
      const did = addMore(x.story, read.get(i)?.article || null);
      if (!did.changed) { not[did.said] = (not[did.said] || 0) + 1; continue; }
      stamp(edition, x.story);
      await drawPost(edition, x.section, x.story, x.n, { port, opts, keepLead: true });
      done.push(x.pid);
      console.log(`  ${x.pid}: ${did.said}`);
    }
  } finally { server.close(); }
  const passed = posts.length - open.length;
  const why = Object.entries(not).map(([w, n]) => `${n} — ${w}`);
  if (passed) why.push(`${passed} — already out, or lined up to go`);
  if (!done.length)
    return { changed: false, said: `none of the ${posts.length} posts could be given more (${why.join('; ')})`, edition: id, what: 'more', post: 'all' };
  await saveInPlace(ROOT, edition);
  execFileSync(process.execPath, [join(HERE, 'caption.mjs'), '--all', '--edition', id, '--in-place'], { stdio: 'inherit' });
  const wrong = validate(await load(ROOT, id));
  if (wrong.length) throw new Error(`the edition is not fit to offer after the change:\n  ${wrong.join('\n  ')}`);
  return { changed: true, edition: id, dir: dirFor(id), what: 'more', post: 'all', posts: done,
    said: `${done.length} of ${posts.length} posts have one more card from their article`
      + (why.length ? `; the rest: ${why.join('; ')}` : '') };
}

export async function main() {
  const id = arg('edition');
  if (!id) throw new Error('--edition is required: a post is one of an edition’s');
  const file = arg('words-file');
  // From a file, never from argv: a person wrote the words.
  const words = file ? await readFile(join(ROOT, file), 'utf8') : `/${arg('what', '')} ${arg('post', '')} ${arg('which', '')}`;
  const ask = asked(words);
  if (ask.error) return answer({ changed: false, said: ask.error, edition: id });

  const held = (await readJson(join(ROOT, 'data/held.json'), { held: [] })).held || [];
  const posted = (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];
  /* A Reel from a post on X by its link: which story it is for is found in
     whichever edition the app shows, so it is not tied to the one named. */
  if (ask.what === 'reel') {
    const { reelFromLink } = await import('./clip.mjs');
    return answer(await reelFromLink(ROOT, ask, { held, posted, clipFile: arg('clip-file'), text: arg('post-text'),
      find: FLAGGED('no-find') ? null : (text, editionId) => findStory(text, editionId),
      carry: (fromId, postId, toId) => carryStory(fromId, postId, toId) }));
  }
  const edition = await load(ROOT, id);
  if (ask.post === 'all') return answer(await moreOfAll(edition, { held, posted }));
  /* A Reel from the clip going round: a post of its own beside the cards,
     so none of what follows — which is about changing the cards — is asked
     of it. That the cards have gone out, or are lined up, does not stop a
     Reel being made of the story. automation/clip.mjs. */
  if (ask.what === 'clip') {
    const { makeClip } = await import('./clip.mjs');
    return answer(await makeClip(ROOT, edition, ask, { held, posted, clipFile: arg('clip-file') }));
  }
  /* One Reel taken off ("/remove india-3-clip-2"): the cards it was made
     from, and any other Reel of them, stay as they are. */
  if (ask.what === 'remove' && isClipId(ask.post)) {
    const gone = (posted || []).some(r => r.edition === id && r.post === ask.post);
    const lined = (held || []).some(e => e?.edition === id && (e.posts || []).some(p => p.id === ask.post));
    const why = gone ? `${ask.post} has already gone out — what was posted is not changed`
      : lined ? `${ask.post} is approved and lined up to go out as it is — stop it first, then ask again`
      : !takeOffReel(edition, ask.post) ? `there is no Reel ${ask.post} on offer in ${id}` : null;
    if (why) return answer({ changed: false, said: why, edition: id, ...ask });
    edition.revisedAt = new Date().toISOString();
    await saveInPlace(ROOT, edition);
    const wrong = validate(await load(ROOT, id));
    if (wrong.length) throw new Error(`the edition is not fit to offer after the change:\n  ${wrong.join('\n  ')}`);
    return answer({ changed: true, said: 'that Reel is taken off the list — the cards it was made from are still on offer', edition: id, dir: dirFor(id), ...ask });
  }
  const no = whyNot(edition, ask.post, { held, posted });
  if (no) return answer({ changed: false, said: no, edition: id, ...ask });

  /* Taken off the list. Nothing is drawn: the story stays where it stands,
     saying why, and its post is gone (lib/edition.mjs, withdraw). */
  if (ask.what === 'remove') {
    if (!withdraw(edition, ask.post, `taken off by the owner${ask.why ? ': ' + ask.why : ''}`))
      return answer({ changed: false, said: 'that post is not on the list', edition: id, ...ask });
    edition.revisedAt = new Date().toISOString();
    await saveInPlace(ROOT, edition);
    const wrong = validate(await load(ROOT, id));
    if (wrong.length) throw new Error(`the edition is not fit to offer after the change:\n  ${wrong.join('\n  ')}`);
    return answer({ changed: true, said: 'it is taken off the list', edition: id, dir: dirFor(id), ...ask });
  }

  const { section, story, n } = find(edition, ask.post);
  const opts = renderOptions();
  let did;

  if (ask.what === 'more') {
    // Pages from a folder, for a run with no network (the tests).
    const fixtures = arg('pages-from');
    const fetchImpl = fixtures ? await pagesFromFixtures(join(ROOT, fixtures)) : undefined;
    const { article, tried } = await readStory(whoToRead(story),
      { ...(fetchImpl ? { fetchImpl } : { find: finder() }), cacheDir: opts.pages, most: 4 });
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
