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
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { serve, cardUrl, renderUrl } from './render.mjs';
import { composeStoryPost } from './lib/compose.mjs';
import { cardSpecs, videoSpec } from './lib/roundup.mjs';
import { launchChrome, closeChrome, openPage } from './lib/cdp.mjs';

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

  /* More than one line now, a paragraph each, with the dates and figures
     in them picked out. Drawn word by word, which is new: so it is drawn
     here, and has to come out a fuller page than one line does. */
  {
    const story = { ...storyWith(null),
      summary: 'The Winter Session of Parliament will be held from December 21 to 30, the minister said on Saturday.',
      details: ['The Winter Session of Parliament will be held from December 21 to 30, the minister said on Saturday.',
                'The session will have 8 sittings, and 14 Bills are listed for consideration.',
                'The government has called an all-party meeting on December 20.'] };
    const full = composeStoryPost(story, { theme: 'paper', ratio: '4:5', label: 'INDIA' })[1];
    const one = composeStoryPost({ ...story, details: undefined }, { theme: 'paper', ratio: '4:5', label: 'INDIA' })[1];
    ok('a second card with three lines is asked to draw all three',
       full?.kind === 'detail' && full.params.detail.split('\n').length === 3 && (full.params.mark || []).length >= 3,
       JSON.stringify(full?.params));
    const a = await renderUrl(cardUrl(port, full), 20), b = await renderUrl(cardUrl(port, one), 21);
    ok('and draws them, without throwing',
       a.dims.w === 1080 && a.dims.h === 1350 && !a.jsErrors.length, a.jsErrors.join(' | '));
    ok('as a fuller page than the one line was', a.bytes.length > b.bytes.length * 1.1,
       `${(a.bytes.length / 1024).toFixed(0)} KB against ${(b.bytes.length / 1024).toFixed(0)} KB`);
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

  /* A headline with a word wider than a line, with no picture: on
     2026-12-14 "Merriam-Webster" ran off the card. It is set smaller until
     every line is inside the column. */
  {
    const long = composeStoryPost({ ...storyWith(null),
      display: '‘Agency’ replaces ‘slop’: Merriam-Webster announces 2026 word of the year',
      headline: '‘Agency’ replaces ‘slop’: Merriam-Webster announces 2026 word of the year' },
      { theme: 'paper', ratio: '4:5', label: 'WORLD' });
    const { launchChrome, closeChrome, openPage } = await import('./lib/cdp.mjs');
    const chrome = await launchChrome({ port: 9391 });
    try {
      const page = await openPage(chrome.port, cardUrl(port, long[0]));
      let fits = null;
      for (let i = 0; i < 60 && fits === null; i++) {
        await new Promise(r => setTimeout(r, 250));
        fits = await page.evaluate('window.dvHeadFits === undefined ? null : window.dvHeadFits');
      }
      ok('a headline with a word as wide as a line is set smaller until every line is on the card', fits === true, String(fits));
      await page.close?.();
    } finally { await closeChrome(chrome); }
  }

  /* ── The round-up's frames, drawn ───────────────────────────────
   *
   * Its layouts exist nowhere but in the page, and the only thing that
   * calls them is a run at half past seven in the evening. A layout the
   * page did not know by name used to be drawn as the headline card in
   * silence; one that threw would cost the evening its round-up. So each
   * is drawn here, by the real renderer, at the shape of a story. */
  /* The signature (design 1, "Sweep", the owner's choice, 2026-12-14: "make
     it more appealing … like signature … with every post"): the same post
     set at night — the channel's night under the words, the light where the
     picture meets the page, the channel's picture at the head. Read off the
     card itself, a few pixels at a time. */
  {
    const night = composeStoryPost(storyWith({ path: FIXTURE, from: 'article', size: '1200×900' }), { theme: 'sweep', ratio: '4:5', label: 'WORLD' });
    const r = await renderUrl(cardUrl(port, night[0]), 3);
    mkdirSync(join(ROOT, 'work'), { recursive: true });
    const f = join(ROOT, 'work', 'test-night.jpg');
    writeFileSync(f, r.bytes);
    const px = (x, y) => [...(spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `crop=4:4:${x}:${y},scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
      { encoding: 'buffer' }).stdout || [])];
    const ground = px(40, 1290), edge = px(538, 757), mark = px(94, 66);
    ok('in the signature the card is drawn whole, in its own faces, with its photograph',
      r.dims.w === 1080 && r.dims.h === 1350 && r.fontsOk === true && r.imageReady === true && !r.jsErrors?.length,
      JSON.stringify({ dims: r.dims, fonts: r.fontsOk, image: r.imageReady, errors: r.jsErrors }));
    ok('under the words is the channel’s night, not paper',
      ground.length === 3 && ground[0] + ground[1] + ground[2] < 150 && ground[2] >= ground[0], JSON.stringify(ground));
    ok('where the picture meets the page is the light, not a hairline of one colour',
      edge.length === 3 && edge[0] > 150 && edge[2] > 120 && edge[1] < 110, JSON.stringify(edge));
    ok('and the channel’s picture is at its head, its night violet-blue',
      mark.length === 3 && mark[2] > mark[0] + 25 && mark[2] > mark[1] + 40, JSON.stringify(mark));
  }

  const day = '2026-12-05';
  const stories = Array.from({ length: 8 }, (_, i) => ({
    headline: i === 3
      ? 'A much longer headline that runs to a good many more words than the others do, to see that it still fits the frame it is given'
      : `Story number ${i + 1} is a thing that happened today`,
    category: i % 2 ? 'INDIA' : 'WORLD NEWS',
    line: i === 0 ? 'The line an outlet published about it, which sits at the foot of the frame under a short rule.' : '' }));
  const frames = cardSpecs(stories, { day });
  const drawn = [];
  for (const [i, spec] of frames.entries()) {
    const r = await renderUrl(cardUrl(port, spec), 4 + i);
    drawn.push({ kind: spec.kind, w: r.dims.w, h: r.dims.h, bytes: r.bytes.length, errors: r.jsErrors, image: r.imageReady });
  }
  ok('every frame of the round-up draws at the shape of a story',
     drawn.length === 10 && drawn.every(d => d.w === 1080 && d.h === 1920),
     drawn.map(d => `${d.w}x${d.h}`).join(' '));
  ok('and none of them throws', drawn.every(d => !d.errors.length),
     drawn.flatMap(d => d.errors).slice(0, 3).join(' | '));
  ok('none of them asks for a photograph', drawn.every(d => d.image === null));
  ok('the three kinds of frame are three different pages', (() => {
    const [cover, story, close] = [drawn[0], drawn[2], drawn[9]];
    return new Set([cover.bytes, story.bytes, close.bytes]).size === 3 && Math.min(cover.bytes, story.bytes, close.bytes) > 40_000;
  })(), drawn.map(d => `${d.kind} ${(d.bytes / 1024).toFixed(0)} KB`).join(', '));
  ok('a frame with a line under its headline carries more than one without',
     drawn[1].bytes > drawn[2].bytes, `${drawn[1].bytes} against ${drawn[2].bytes}`);

  /* The video is one page that is a function of time. Three seconds of it
     are asked for: the title, a headline, and the ask. */
  const film = videoSpec(stories, { day });
  const chrome = await launchChrome({ port: 9390 });
  try {
    const page = await openPage(chrome.port, cardUrl(port, film));
    let ready = false;
    for (let i = 0; i < 150 && !ready; i++) {
      try { ready = await page.evaluate('window.dvReady === true'); } catch { /* not yet */ }
      if (!ready) await new Promise(r => setTimeout(r, 200));
    }
    const at = async t => (await page.evaluate(`window.dvFrame(${t}, 0.9)`)) || '';
    const [title, again, headline, ask] = [await at(0), await at(0), await at(4), await at(29.9)];
    const dims = JSON.parse(await page.evaluate('JSON.stringify({w:cv.width,h:cv.height})'));
    ok('the video is drawn a frame at a time, at 1080 by 1920',
       ready && dims.w === 1080 && dims.h === 1920 && title.startsWith('data:image/jpeg'));
    ok('the same second is the same picture every time it is asked for', title === again);
    ok('the title, a headline and the ask are three different pictures',
       new Set([title, headline, ask]).size === 3 && Math.min(title.length, headline.length, ask.length) > 30_000);
    ok('and drawing it throws nothing', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
    page.close();
  } finally {
    await closeChrome(chrome);
  }
} finally {
  server.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
