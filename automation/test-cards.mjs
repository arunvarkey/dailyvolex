#!/usr/bin/env node
/* Does a card actually draw the photograph it was given?
 *
 * Everything else about a card is checked by reading source or by composing
 * its parameters. Neither can answer this one, and the gap had consequences:
 * the app loaded a picture only when a credit arrived with it —
 *
 *     S.bgCredit = str('credit', 120) || '';
 *     if (S.bgCredit) { ...load the image... }
 *
 * — which was a licence guard, and correct, until the day the outlets'
 * credits were removed. Then it silently meant "never load an outlet's
 * photograph". The next live run downloaded, measured and committed a
 * picture for eight stories and rendered every one of their cards as bare
 * type, the photo-only card coming out blank. Nothing threw. Nothing was
 * logged. A card with no picture is a layout this app supports, so it drew
 * one.
 *
 * The sample build could not catch it: it runs in a sandbox with no route to
 * a publisher, so every story in it has `photoError` and not one card has
 * ever had a photograph on it. That is the blind spot this file closes —
 * a committed fixture photograph, drawn by the real renderer, compared
 * against the same card drawn without one.
 *
 * Needs Chrome, which the runner and the sandbox both have.
 *
 *   node automation/test-render.mjs
 */

import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { serve, cardUrl, renderUrl } from './render.mjs';
import { composeStoryPost } from './lib/compose.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = 'automation/fixtures/photo.jpg';

let passed = 0, failed = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { passed++; console.log(`PASS  ${name}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? `  [${detail}]` : ''}`); }
};

const storyWith = photo => ({
  display: 'Rescue teams reach the valley after the earthquake',
  headline: 'Rescue teams reach the valley after the earthquake',
  category: 'WORLD NEWS', source: 'Example News', corroboration: 2,
  topic: 'world', backdrop: 'editorial',
  summary: 'Crews reached the worst-hit villages at first light.',
  ...(photo ? { photo } : {}),
});

const { server, port } = await serve(ROOT);
try {
  const draw = async (spec, i) => {
    const r = await renderUrl(cardUrl(port, spec), i);
    return { bytes: r.bytes.length, imageReady: r.imageReady, fontsOk: r.fontsOk };
  };

  /* An outlet's photograph: no credit on it any more, by the owner's
     decision. This is the exact shape that silently stopped rendering. */
  const withPhoto = composeStoryPost(storyWith({
    path: FIXTURE, credit: 'Photo: Example News', from: 'article', size: '1200×900',
  }), { theme: 'paper', ratio: '4:5', label: 'WORLD' });
  const without = composeStoryPost(storyWith(null),
    { theme: 'paper', ratio: '4:5', label: 'WORLD' });

  ok('an outlet’s photograph is passed to the card',
     withPhoto[0].params.img === FIXTURE, JSON.stringify(withPhoto[0].params.img));
  ok('and it carries no credit, because no newsroom is named on a card',
     !('credit' in withPhoto[0].params), withPhoto[0].params.credit);

  const lead = await draw(withPhoto[0], 0);
  const bare = await draw(without[0], 1);

  /* The page's own answer, not the file size. A smooth photograph compresses
     to almost nothing, so comparing bytes cannot tell "drew the picture"
     from "drew paper" reliably — and the whole failure being guarded against
     produced a perfectly valid JPEG of the right dimensions. */
  ok('the lead card actually loads the photograph',
     lead.imageReady === true,
     `dvImageReady=${lead.imageReady}`
     + ` (${(lead.bytes / 1024).toFixed(0)} KB with, ${(bare.bytes / 1024).toFixed(0)} KB without)`);
  ok('and a card given none does not pretend to have one',
     bare.imageReady === null, `dvImageReady=${bare.imageReady}`);

  /* The second card is a page of type. The photograph is on the first card,
     once: it used to be on both, and the owner's word for that was "the same
     image twice". So this card must ask for no picture, and must still be a
     page rather than a line with a blank frame under it. */
  const second = withPhoto[1];
  ok('the second card asks for no photograph',
     second && second.kind === 'detail' && !('img' in second.params),
     second ? `${second.kind} img=${second.params.img}` : 'none');
  if (second) {
    const r = await draw(second, 2);
    ok('and draws without one', r.imageReady === null, `dvImageReady=${r.imageReady}`);
    ok('as a page of type, not a line over an empty frame',
       r.bytes > bare.bytes * 0.75,
       `${(r.bytes / 1024).toFixed(0)} KB against ${(bare.bytes / 1024).toFixed(0)} KB for a full headline card`);
  }

  /* A Commons picture still carries its credit, and must still draw. */
  const commons = composeStoryPost(storyWith({
    path: FIXTURE, credit: 'File photo: Jane Doe / CC BY 4.0', from: 'library',
  }), { theme: 'paper', ratio: '4:5', label: 'WORLD' });
  ok('a Commons picture keeps the credit its licence requires',
     commons[0].params.credit === 'File photo: Jane Doe / CC BY 4.0',
     commons[0].params.credit);
  ok('and it draws too',
     (await draw(commons[0], 3)).imageReady === true);
} finally {
  server.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
