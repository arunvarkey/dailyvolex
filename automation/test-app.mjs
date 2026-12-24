#!/usr/bin/env node
/* Does the owner's app work, used the way it is used?
 *
 * The app is one page that is two things: the renderer the run draws cards
 * with, and the screen the owner approves them from. The first is tested by
 * drawing cards. The second was tested by reading its source for strings —
 * which is how it came to have a tab bar that was four-fifths a hand editor
 * nobody had been sent to in weeks, rows that could not say they had been
 * posted, and a list that went back to the top every time it was returned
 * to. None of that is a string.
 *
 * So this opens it in Chrome at the size of a phone and does what the owner
 * does: looks down the list, ticks two, sends them, comes back, checks what
 * went out, and opens a card in the editor.
 *
 * Needs a built edition — it runs after the sample build.
 *
 *   node automation/test-app.mjs
 */

import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { serve } from './render.mjs';
import { launchChrome, closeChrome, openPage } from './lib/cdp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/* It writes into the lists it finds: films, cards, a story withdrawn. Run in
   the working copy on 2026-12-22, its made-up clips went out with a commit
   and stood in the owner's list for some minutes, with a button to post
   them. So: on the builder, whose copy is thrown away, or in a copy. */
if (existsSync(join(ROOT, '.git')) && !process.env.CI) {
  console.error('This test changes the lists it is run on. Run it in a copy without .git (tar the folder elsewhere), not here.');
  process.exit(2);
}

let passed = 0, failed = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { passed++; console.log(`PASS  ${name}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? `  [${detail}]` : ''}`); }
};
const wait = ms => new Promise(r => setTimeout(r, ms));

const latest = JSON.parse(readFileSync(join(ROOT, 'data/latest.json'), 'utf8'));
const edition = JSON.parse(readFileSync(join(ROOT, latest.dir, 'edition.json'), 'utf8'));
// Not what really went out from a list of this name: the sample is built under today's, and the real world-2's Reel, posted at noon, hid the sample's (2026-12-23).
const ledger = (JSON.parse(readFileSync(join(ROOT, 'data/ledger.json'), 'utf8')).posted || []).filter(r => r.edition !== edition.id);
const offered = edition.sections.flatMap(s => (s.posts || []).filter(p => p.kind === 'carousel'));

/* The owner pressed "No details" on two posts in one morning (2026-12-11):
   each was a headline card and the closing card, because no feed carried a
   line and no article would open. A story like that is not offered now
   (shortlist.mjs) — so nothing the sample build offers is without one. */
ok('no story is offered with nothing to put under its headline',
  edition.sections.length > 0 && edition.sections.every(sec => (sec.stories || []).every(st => !!st.summary && (st.details || []).length > 0)),
  edition.sections.flatMap(sec => (sec.stories || []).filter(st => !st.summary).map(st => st.display)).join(' | '));

/* One post is already approved and waiting for its time — the fourth —
   so the screen has all four states to show: waiting to be decided, sent,
   held for a time, and (from the record) posted. Put back afterwards. */
let editionBefore = null;            // the edition's own file, stamped as read partway through
const HELD_FILE = join(ROOT, 'data/held.json');
let heldBefore = null;
try { heldBefore = readFileSync(HELD_FILE, 'utf8'); } catch { /* none yet */ }
const heldPost = offered[3];
const heldDue = new Date(Date.now() + 2 * 3600000 + 7 * 60000).toISOString();
const RUN_URL = 'https://github.com/arunvarkey/dailyvolex/actions/runs/111';
writeFileSync(HELD_FILE, JSON.stringify({ held: [{ run: '111', runUrl: RUN_URL, issue: 99,
  edition: edition.id, heldAt: new Date().toISOString(),
  posts: [{ id: heldPost.id, label: heldPost.story, due: heldDue }] }] }, null, 2) + '\n');

/* What the phone is pointed at, for the length of this test: the edition
   under test, and — first — a breaking story beside it. The real pointer
   lists whatever the watch has found today, and the first time it listed a
   breaking story this test ticked that instead of the first row and fell
   over. A breaking story is one more thing to check, not a thing to trip
   on: it is put there on purpose, from this edition's own first post. Put
   back afterwards. */
const TODAY_FILE = join(ROOT, 'data/today.json');
let todayBefore = null;
try { todayBefore = readFileSync(TODAY_FILE, 'utf8'); } catch { /* none yet */ }
const ptr = { id: edition.id, dir: latest.dir, kind: edition.kind, builtAt: edition.builtAt,
  ...(edition.slot ? { slot: edition.slot } : {}) };
/* …and one of eight hours ago with a Reel that has been looked at: its cards are too old to offer, its Reel is not. */
const BR_ID = '2026-01-01-breaking-test', BR_DIR = `data/editions/${BR_ID}`;
mkdirSync(join(ROOT, BR_DIR), { recursive: true });
writeFileSync(join(ROOT, BR_DIR, 'edition.json'), JSON.stringify({ id: BR_ID, kind: 'breaking', builtAt: new Date(Date.now() - 8 * 3600000).toISOString(),
  sections: [{ id: 'india', label: 'INDIA', stories: [{ headline: 'A breaking test', display: 'A breaking test', link: 'https://example.org/breaking-test', coverLine: 'Its few words' }],
    posts: [{ kind: 'carousel', id: 'india-1', story: 'A breaking test', files: [offered[0].files[0]] },
      { kind: 'video', id: 'india-1-moving', of: 'india-1', story: 'A breaking test', files: [`${BR_DIR}/none.mp4`], cover: offered[0].files[0], seconds: 40, motion: {}, checked: new Date().toISOString() }] }] }) + '\n');
writeFileSync(TODAY_FILE, JSON.stringify({ regular: ptr,
  breaking: [{ ...ptr, kind: 'breaking', builtAt: new Date(Date.now() - 5 * 60000).toISOString() },
    { id: BR_ID, dir: BR_DIR, kind: 'breaking', builtAt: new Date(Date.now() - 8 * 3600000).toISOString() }] }, null, 2) + '\n');

/* Tonight's round-up, for the Specials page: an edition of its own, made
   here out of this edition's first stories and its own cards standing in
   for the frames. The video has gone out — the record says so — and the
   frames have not, so the page has both states to show. Its pointer, the
   round-up's directory and the row in the record are all put back. */
const indiaToday = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const RU_ID = `${indiaToday}-roundup`, RU_DIR = `data/editions/${RU_ID}`;
const SPECIALS_FILE = join(ROOT, 'data/specials.json'), LEDGER_FILE = join(ROOT, 'data/ledger.json');
let specialsBefore = null, ledgerBefore = null;
try { specialsBefore = readFileSync(SPECIALS_FILE, 'utf8'); } catch { /* none yet */ }
try { ledgerBefore = readFileSync(LEDGER_FILE, 'utf8'); } catch { /* none yet */ }
const ruDirExisted = existsSync(join(ROOT, RU_DIR));
const ruFrames = offered.slice(0, 4).map(p => p.files[0]);
const ruStories = edition.sections.flatMap(s => s.stories).slice(0, 6).map((st, i) => ({
  headline: st.display || st.headline, category: st.category || 'NEWS', desk: st.desk || 'india',
  source: st.source, corroboration: 2, posted: i < 2 }));
const roundup = { id: RU_ID, kind: 'roundup', day: indiaToday, builtAt: new Date(Date.now() - 6 * 60000).toISOString(),
  warnings: [],
  sections: [{ id: 'roundup', label: 'ROUND-UP', stories: ruStories, posts: [
    { kind: 'carousel', as: 'story', id: 'roundup-stories', story: 'Today in 6 stories — a test', digest: true,
      files: ruFrames, cover: ruFrames[0], poster: ruFrames[0], alts: '', caption: `${RU_DIR}/caption-roundup-stories.txt` },
    { kind: 'video', as: 'story', id: 'roundup-video', story: 'Today in 30 seconds — a test', digest: true,
      files: [`${RU_DIR}/roundup/video.mp4`], poster: ruFrames[0], alts: '', seconds: 30, count: 5,
      caption: `${RU_DIR}/caption-roundup-video.txt` }] }] };
mkdirSync(join(ROOT, RU_DIR), { recursive: true });
writeFileSync(join(ROOT, RU_DIR, 'edition.json'), JSON.stringify(roundup, null, 2) + '\n');
writeFileSync(join(ROOT, RU_DIR, 'caption-roundup-stories.txt'), 'Today in 6 stories.\n\n1. One\n2. Two\n');
writeFileSync(join(ROOT, RU_DIR, 'caption-roundup-video.txt'), 'Today in 30 seconds.\n\n1. One\n');
writeFileSync(SPECIALS_FILE, JSON.stringify({ roundup: { id: RU_ID, dir: RU_DIR, kind: 'roundup',
  day: indiaToday, builtAt: roundup.builtAt } }, null, 2) + '\n');
/* The real record may hold tonight's round-up already — the owner posts it
   most evenings — and this test's round-up has its name. On 2026-12-07 the
   frames went out at 8.54 pm India time and every run after it failed here:
   the page said, rightly, that they were on Stories, and this looked for
   the button to send them. For the length of the test the record has this
   test's row for tonight's round-up and no other. */
for (let i = ledger.length - 1; i >= 0; i--) if (ledger[i].edition === RU_ID) ledger.splice(i, 1);
ledger.unshift({ title: 'Today in 30 seconds — a test', link: null, section: 'roundup', post: 'roundup-video',
  category: 'ROUND-UP', edition: RU_ID, cover: ruFrames[0], mediaId: '111', kind: 'video', as: 'story',
  permalink: 'https://www.instagram.com/stories/dailyvolex/111/', posted: new Date(Date.now() - 5 * 60000).toISOString() });
writeFileSync(LEDGER_FILE, JSON.stringify({ posted: ledger }, null, 2) + '\n');

/* What the owner has said about one post of this edition — one remark
   answered, one not — for the length of this test. Put back afterwards. */
const FEEDBACK_FILE = join(ROOT, 'data/feedback.json');
let feedbackBefore = null;
try { feedbackBefore = readFileSync(FEEDBACK_FILE, 'utf8'); } catch { /* none yet */ }
const saidPost = offered[4] || offered[offered.length - 2];
writeFileSync(FEEDBACK_FILE, JSON.stringify({ said: [
  { id: 't2', at: new Date(Date.now() - 9 * 60000).toISOString(), edition: edition.id, post: saidPost.id, kind: 'no-details',
    note: 'only the headline <b>here</b>', story: null, issue: 2, answered: null },
  { id: 't1', at: new Date(Date.now() - 50 * 60000).toISOString(), edition: edition.id, post: saidPost.id, kind: 'picture',
    note: '', story: null, issue: 1, answered: { at: new Date(Date.now() - 20 * 60000).toISOString(), say: 'The picture was taken off this post.' } },
  { id: 't3', at: new Date(Date.now() - 70 * 60000).toISOString(), edition: edition.id, post: saidPost.id, kind: 'no-details', asked: 'more',
    note: '', story: null, issue: 3, answered: null },
  { id: 't0', at: new Date(Date.now() - 80 * 60000).toISOString(), edition: 'some-other-edition', post: saidPost.id, kind: 'good',
    note: '', story: null, issue: 0, answered: null }] }, null, 2) + '\n');

/* The public page's feed, for the length of this test: four stories on two
   subjects, one of them corrected, one with nowhere to read on. Put back. */
const READ_FILE = join(ROOT, 'data/read.json');
let readBefore = null;
try { readBefore = readFileSync(READ_FILE, 'utf8'); } catch { /* none yet */ }
const hoursAgo = h => new Date(Date.now() - h * 3600000).toISOString();
const readFixture = { updated: hoursAgo(1), desks: [{ id: 'india', name: 'India' }, { id: 'world', name: 'World' }],
  stories: [
    { id: 'a-india-1', headline: 'A thing happened in <b>Delhi</b> & elsewhere', label: 'INDIA', desk: 'india',
      line: 'The line under it, with a "quote" in it.', url: 'https://paper.example/delhi',
      post: 'https://www.instagram.com/p/AAA/', at: hoursAgo(1) },
    { id: 'a-world-1', headline: 'A thing happened abroad', label: 'WORLD NEWS', desk: 'world',
      url: 'https://paper.example/abroad', at: hoursAgo(2) },
    { id: 'a-india-2', headline: 'A story we later corrected', label: 'INDIA', desk: 'india', corrected: true,
      url: 'https://paper.example/corrected', post: 'https://www.instagram.com/p/BBB/', at: hoursAgo(30) },
    { id: 'a-corr-1', headline: 'We got a figure wrong', label: 'CORRECTION', desk: null, correction: true,
      post: 'https://www.instagram.com/p/CCC/', at: hoursAgo(31) }] };
writeFileSync(READ_FILE, JSON.stringify(readFixture, null, 2) + '\n');

/* What India is talking about, as the build writes it (lib/trends.mjs):
   one trend on offer, one the newsrooms have, one none has. */
const TRENDS_FILE = join(ROOT, 'data/trends.json');
let trendsBefore = null;
try { trendsBefore = readFileSync(TRENDS_FILE, 'utf8'); } catch { /* none yet */ }
const trendPost = offered[0];
writeFileSync(TRENDS_FILE, JSON.stringify({ at: new Date(Date.now() - 20 * 60000).toISOString(), errors: [],
  x: [{ name: '#SomethingOnOffer', on: 'X', rank: 1, state: 'on offer', newsrooms: 3,
        onOffer: [{ edition: edition.id, post: trendPost.id, headline: trendPost.story }] },
      { name: '#PushedByACampaign', on: 'X', rank: 2, state: 'not reported', newsrooms: 0, onOffer: [] },
      { name: '#TakenOffSince', on: 'X', rank: 3, state: 'on offer', newsrooms: 2,
        onOffer: [{ edition: edition.id, post: 'india-99', headline: 'A story read and taken off' }] }],
  google: [{ name: 'epf', on: 'Google', rank: 1, traffic: '2000+', state: 'reported', newsrooms: 2, onOffer: [] }] }, null, 2) + '\n');

const { server, port } = await serve(ROOT);
const chrome = await launchChrome({ port: 9400 });
try {
  const page = await openPage(chrome.port, 'about:blank');
  // A phone: 390 by 844, touch, and the layout the app gives a phone.
  await page.send('Emulation.setDeviceMetricsOverride',
    { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });

  const js = (expr, awaitPromise = false) => page.evaluate(expr, awaitPromise);
  const until = async (expr, ms = 15000) => {
    for (let t = 0; t < ms; t += 150) {
      try { if (await js(expr)) return true; } catch { /* not there yet */ }
      await wait(150);
    }
    return false;
  };

  ok('the app opens on the list of posts',
    await until(`document.querySelectorAll('#todayBody details.today-post[data-id]').length > 0`));

  /* A round-up frame's headline with a word longer than the page is a
     line of its own: the size goes down until it fits (2026-12-11, "Ganga:
     India-Bangladesh water treaty…" was drawn off the frame's edge). */
  /* Reels: a Reel from a post on X — seen before it is made and once it is,
     and approved, on one page (2026-12-12). */
  ok('Today has a way to the Reels page', await js(`(() => { const b = document.getElementById('reelBox');
      return !!b && /Make a Reel from a video on X/.test(b.textContent); })()`));
  await js(`localStorage.removeItem('dv-reel-draft'); localStorage.removeItem('dv-reel-asked'); document.getElementById('reelBox').click(); 0`);
  ok('it opens the Reels page, which goes nowhere until a post’s link is in it',
    await until(`document.getElementById('reelsPanel').classList.contains('mob-active') && !!document.getElementById('rlGo')`)
    && await js(`(() => { const go = document.getElementById('rlGo');
      return go.getAttribute('aria-disabled') === 'true' && go.getAttribute('href') === '#'
        && document.querySelectorAll('#rlForm .rl-zone[data-area]').length === 7 && document.getElementById('rlMark').checked
        && document.querySelectorAll('#rlPost option').length >= ${offered.length} + 1
        && new URLSearchParams(document.querySelector('#rlStage iframe').getAttribute('src').split('?')[1]).get('headline')
             === 'The headline of the story this video is about'; })()`));
  const reelPick = offered[1];
  await js(`(() => { const link = document.getElementById('rlLink');
      link.value = 'https://x.com/someone/status/2131640421122269638?s=46&t=abc';
      link.dispatchEvent(new Event('input', { bubbles: true })); link.dispatchEvent(new Event('change', { bubbles: true })); 0; })()`);
  await js(`(() => { const sel = document.getElementById('rlPost'); sel.value = ${JSON.stringify(reelPick.id)};
      sel.dispatchEvent(new Event('change', { bubbles: true })); 0; })()`);
  await js(`(() => { document.querySelector('#rlForm .rl-zone[data-area="top-right"]').click(); 0; })()`);
  await js(`(() => { const m = document.getElementById('rlMark'); m.checked = false; m.dispatchEvent(new Event('change', { bubbles: true })); 0; })()`);
  ok('before anything is made, it shows the frame with the chosen story’s headline and who filmed it, what is blurred, and no mark when it is off',
    await js(`(() => { const src = document.querySelector('#rlStage iframe').getAttribute('src'), q = new URLSearchParams(src.split('?')[1]);
      return src.startsWith('automation/clip-frame.html?') && q.get('headline') === ${JSON.stringify(reelPick.story)}
        && q.get('credit') === 'Video: @someone on X'
        && document.querySelector('#rlForm .rl-zone[data-area="top-right"]').getAttribute('aria-pressed') === 'true'
        && document.querySelectorAll('#rlStage .rl-blur').length === 1 && !!document.querySelector('#rlStage .rl-blur[data-area="top-right"]')
        && !document.querySelector('#rlStage .rl-mark'); })()`));
  /* 2026-12-12, the owner: "it needs more about the story … like a media
     outlet story … make sure it works that way in our app". */
  {
    const pickedStory = edition.sections.flatMap(s => s.stories).find(x => (x.display || x.headline) === reelPick.story);
    // …told one fact at a time, its second card's lines and then the cards'
    // after it (2026-12-13: "you need to add more news who he was why he was killed").
    const want = [...new Set([...(pickedStory?.details || []), ...(Array.isArray(pickedStory?.more) ? pickedStory.more : []).flat()]
      .map(l => String(l || '').trim()).filter(Boolean))].slice(0, 8);
    ok('and it plays as the Reel will, full screen: the story’s own lines, one fact at a time, and the rule filling',
      want.length > 0 && await js(`(() => { const q = new URLSearchParams(document.querySelector('#rlStage iframe').getAttribute('src').split('?')[1]);
        return JSON.stringify(q.getAll('line')) === ${JSON.stringify(JSON.stringify(want))} && q.get('play') === '1' && q.get('track') === '1'
          && q.get('look') === 'full' && q.get('y') === '640' && q.get('w') === '1080' && q.get('x') === '0'; })()`),
      JSON.stringify(want).slice(0, 200));
  }
  ok('the request is exactly what was chosen, from this edition, and posts nothing',
    await js(`(() => { const go = document.getElementById('rlGo'), u = new URL(go.href);
      return go.getAttribute('aria-disabled') === 'false' && u.pathname.endsWith('/issues/new') && go.target === '_blank'
        && u.searchParams.get('title') === '/reel https://x.com/someone/status/2131640421122269638 ${reelPick.id} hide:top-right nomark'
        && u.searchParams.get('body').includes('edition: ${edition.id}') && !u.searchParams.get('title').includes('/approve'); })()`));
  await js(`(() => { const a = document.getElementById('rlGo'); a.addEventListener('click', e => e.preventDefault(), { once: true }); a.click(); 0; })()`);
  ok('asked, it says it is being made',
    await until(`/Making…/.test(document.querySelector('#reelsBody .rl-wait')?.textContent || '')`));
  {
    // The workflow makes it: a Reel beside the post, as clip.mjs writes one.
    const EF = join(ROOT, latest.dir, 'edition.json'), kept = readFileSync(EF, 'utf8');
    const e = JSON.parse(kept), sec = e.sections.find(x => (x.posts || []).some(p => p.id === reelPick.id));
    const at = sec.posts.findIndex(p => p.id === reelPick.id);
    sec.posts.splice(at + 1, 0, { kind: 'video', id: `${reelPick.id}-clip`, of: reelPick.id, story: reelPick.story,
      files: [reelPick.files[0].replace(/slide-1\.jpg$/, 'clip.mp4')], cover: reelPick.files[0], poster: reelPick.files[0],
      caption: reelPick.caption, alts: '', seconds: 41,
      clip: { on: 'x', by: 'someone', url: 'https://x.com/someone/status/2131640421122269638', made: new Date().toISOString(), hide: ['top-right'], mark: false } });
    writeFileSync(EF, JSON.stringify(e, null, 2) + '\n');
    await js(`loadReels()`, true);
    ok('once it is made it is on the page to watch, with what was done to it, and to approve by its own name — and it is no longer waited for',
      await until(`!!document.querySelector('#reelsBody .rl-card[data-reel="${reelPick.id}-clip"] video')`)
      && await js(`(() => { const c = document.querySelector('#reelsBody .rl-card[data-reel="${reelPick.id}-clip"]');
        const a = c.querySelector('a.today-approve'), u = new URL(a.href);
        const meta = [...c.querySelectorAll('.rl-meta span')].map(x => x.textContent);
        return meta.includes('Video: @someone on X') && meta.includes('41 s') && meta.includes('Blurred: top-right') && !meta.includes('@dailyvolex on it')
          && u.searchParams.get('title') === '/approve ${reelPick.id}-clip now' && /Post this Reel now/.test(a.textContent)
          && u.searchParams.get('body').includes('edition: ${edition.id}')
          && !document.querySelector('#reelsBody .rl-wait'); })()`));
    writeFileSync(EF, kept);
  }
  await js(`localStorage.removeItem('dv-reel-draft'); localStorage.removeItem('dv-reel-asked'); window.dvShowPanel('today'); 0`);

  /* The trends: the owner's eyes only, a tip and never a report. */
  ok('what India is talking about is listed for the owner, each saying whether it is on offer, reported but not offered, or reported by no newsroom',
    await until(`(() => { const t = document.getElementById('todayTrends'); if (!t) return false;
      const li = [...t.querySelectorAll('li')].map(l => l.dataset.trend + ':' + l.querySelector('b').textContent);
      return li.join() === 'on offer:#SomethingOnOffer,not reported:#PushedByACampaign,on offer:#TakenOffSince,reported:epf'
        && /Was on offer, and was taken off when it was read/.test(t.querySelectorAll('li')[2].textContent)
        && /1 on offer/.test(t.querySelector('summary').textContent)
        && /only you see this/.test(t.querySelector('summary').textContent)
        && /cannot be posted/.test(t.textContent) && /two newsrooms/.test(t.textContent); })()`));
  ok('a story on offer that is trending is marked Trending, and nothing else is',
    await js(`(() => { const marked = [...document.querySelectorAll('#todayBody .tp-state.trend')];
      return marked.length === 1 && marked[0].closest('details').dataset.id === ${JSON.stringify(trendPost.id)}
        && /Trending · #SomethingOnOffer/.test(marked[0].textContent); })()`));
  ok('a trend adds nothing to what is offered',
    await js(`document.querySelectorAll('#todayBody details.today-post[data-id]:not(.today-breaking)').length`) === offered.length);

  ok('a round-up headline is made small enough that its longest word fits the frame',
    await js(`(() => { const T = typeOf(), W = 640;
      const r = ruFit('Ganga: India-Bangladesh water treaty set to expire with no deal in sight', W, 1400, 128, 46, T.hw, T.display, 1.05);
      ctx.font = T.hw + ' ' + r.sz + "px '" + T.display + "'";
      return r.sz < 128 && r.lines.every(l => ctx.measureText(l).width <= W); })()`));

  /* ── The three things it is for ─────────────────────────────── */
  ok('there are five tabs: what to post, Reels beside it, what was posted, the evening round-up, and making a card',
    await js(`[...document.querySelectorAll('#mob-tabs .mob-tab')].map(t => t.dataset.panel).join()`)
      === 'today,reels,posted,specials,editor');
  ok('the Specials tab is marked while tonight’s round-up has not been looked at',
    await until(`document.querySelector('.mob-tab[data-panel="specials"]').classList.contains('has-new')`));
  ok('the tab bar sits on the bottom of the screen',
    await js(`Math.round(document.getElementById('mob-tabs').getBoundingClientRect().bottom) === innerHeight`));

  /* ── Today ──────────────────────────────────────────────────── */
  // The day's rows. A breaking story has a block of its own above them.
  const rows = `[...document.querySelectorAll('#todayBody details.today-post[data-id]:not(.today-breaking)')]`;
  ok('a breaking story is shown beside the day’s edition, not instead of it',
    await js(`(() => { const b = document.querySelector('#todayBody details.today-breaking');
      const all = document.querySelectorAll('#todayBody details.today-post[data-id]:not(.today-breaking)').length;
      return !!b && /BREAKING/.test(b.querySelector('.tp-kick').textContent) && all === ${offered.length}
        && !b.querySelector('.tp-pick')
        && decodeURIComponent(b.querySelector('a.today-approve').href).includes('edition: ${edition.id}'); })()`),
    'the first breaking story the watch found took the place of the day’s eight');
  ok('a breaking story\'s Reel is at the top of the page, over what goes out, with its own buttons, though its cards are too old to offer',
    await js(`(() => { const r = document.querySelectorAll('#todayBody .today-reelcard[data-reel="${BR_ID}|india-1-moving"]'); if (r.length !== 1) return 'found ' + r.length;
      const h = [...r[0].querySelectorAll('a[data-act="now"]')].map(a => decodeURIComponent(a.href)), six = document.querySelector('#todayBody .today-six');
      return r[0].querySelector('video') && h[0].includes('title=/approve india-1-moving now') && (h.length === 1 || h.length === 2 && h[1].includes('title=/approve india-1-moving evening')) && r[0].querySelectorAll('button[data-act]').length === 2 && h.every(x => x.includes('edition: ${BR_ID}'))
        && /Breaking/.test(r[0].textContent) && /Its few words/.test(r[0].textContent) && (!six || (r[0].compareDocumentPosition(six) & 4)) && !document.querySelector('#todayBody details[data-id="${BR_ID}"]') ? 'yes' : 'no ' + h.join(); })()`) === 'yes');
  ok('every post offered is a row',
    await js(`${rows}.length`) === offered.length, `${await js(`${rows}.length`)} of ${offered.length}`);
  ok('a row shows the card, what it is about, and its headline — without being opened',
    await js(`${rows}.every(d => d.querySelector('summary .tp-thumb') && d.querySelector('summary .tp-kick').textContent.trim()
      && d.querySelector('summary .tp-head').textContent.trim().length > 10)`));
  ok('nothing is open until it is tapped',
    await js(`${rows}.every(d => !d.open)`));
  ok('a closed row is as tall as what is in it, and no taller',
    await js(`${rows}.every(d => d.getBoundingClientRect().height - d.querySelector('summary').getBoundingClientRect().height < 4)`),
    'closed cards each carried a band of empty space under the headline');
  ok('a headline has the width of the row, not a column beside a label',
    await js(`${rows}.every(d => d.querySelector('.tp-head').getBoundingClientRect().width > 200)`));
  ok('the rows are grouped under India and International',
    await js(`[...document.querySelectorAll('#todayBody .today-desk')].filter(h => !h.closest('.today-six')).map(h => h.firstChild.textContent.trim()).join()`)
      === ['Breaking', ...edition.sections.map(s => s.label[0] + s.label.slice(1).toLowerCase())].join());

  /* The channel's beat (lib/beat.mjs): a story on it says so to the owner,
     on its row. The sample edition has some — the fixtures were not written
     for it, which is the point: it is found in ordinary news. */
  const onBeat = edition.sections.filter(s => s.id === 'india').flatMap(s => s.stories).filter(st => (st.beat || []).length);
  ok('the sample edition has stories on the channel’s beat, on the India desk only',
    onBeat.length > 0 && edition.sections.filter(s => s.id !== 'india').every(s => s.stories.every(st => !st.beat)),
    `${onBeat.length} on the beat`);
  ok('a story on the beat says so when it is opened, with the subject; its row says only what it is',
    await js(`[...document.querySelectorAll('#todayBody .tp-body .today-why')].some(m => /our beat: /.test(m.textContent)) && ![...document.querySelectorAll('#todayBody .tp-meta')].some(m => /our beat|people pass|to check/.test(m.textContent))`));
  /* The clips going round (lib/footage.mjs): where a newsroom set a post
     into its report, the story says so to the owner, with the way to it. */
  const withFootage = edition.sections.flatMap(s => s.stories).filter(st => (st.footage || []).length);
  ok('the sample edition has a story with a clip set into its article', withFootage.length > 0, `${withFootage.length} with footage`);
  ok('it says so beside the story, with a link to the post and nothing fetched from it',
    await js(`(() => { const a = [...document.querySelectorAll('#todayBody .today-footage a:not(.today-clipask)')];
      return a.length > 0 && a.every(x => /^https:\\/\\/(x\\.com|www\\.instagram\\.com|www\\.tiktok\\.com)\\//.test(x.href) && x.target === '_blank')
        && /Footage going round: X post by @/.test(a[0].closest('.today-footage').textContent)
        && !document.querySelector('#todayBody iframe, #todayBody video[src*="twimg"]'); })()`));
  /* A Reel made from one of those clips (automation/lib/clip.mjs). The
     button that asks for one is on every clip that could be made into one;
     the Reel itself is in the sample edition when automation/test-clip.mjs
     has run before this, as it does wherever the tests run in order. */
  const footagePost = edition.sections.flatMap(s => (s.posts || []).filter(p => p.kind === 'carousel'
    && (s.stories.find(st => (st.display || st.headline) === p.story)?.footage || []).length))[0];
  ok('a clip that could be a Reel has the button that asks for one, with the post and the clip’s number in it',
    await js(`(() => { const a = document.querySelector('#todayBody details.today-post[data-id="${footagePost.id}"] a.today-clipask');
      if (!a) return false; const u = new URL(a.href);
      return u.pathname.endsWith('/issues/new') && u.searchParams.get('title') === '/clip ${footagePost.id} 1'
        && u.searchParams.get('body').includes('edition: ${edition.id}') && a.target === '_blank'; })()`));
  const clipPost = edition.sections.flatMap(s => s.posts || []).find(p => p.kind === 'video' && p.of === footagePost.id);
  if (!clipPost) console.log('SKIP  no Reel in the sample edition — automation/test-clip.mjs makes one');
  else {
    const row = `document.querySelector('#todayBody details.today-post[data-id="${footagePost.id}"]')`;
    ok('the Reel is shown with the cards it was made from, to be watched',
      await js(`(() => { const c = ${row}.querySelector('.today-clip[data-clip="${clipPost.id}"]'); const vid = c && c.querySelector('video');
        return !!vid && vid.getAttribute('src').startsWith('${clipPost.files[0]}') && vid.controls && !vid.autoplay
          && /Video from X/.test(c.textContent) && /video by @${clipPost.clip.by}/.test(c.textContent); })()`));
    ok('it is approved by its own name, and the cards by theirs',
      await js(`(() => { const row = ${row};
        const reel = row.querySelector('.today-clip a.today-approve');
        const cards = [...row.querySelectorAll('a.today-approve')].find(a => !a.closest('.today-clip'));
        // A Reel goes out the minute it is approved (2026-12-16): its button says so.
        return !!reel && !!cards && /Post the Reel now/.test(reel.textContent)
          && new URL(reel.href).searchParams.get('title') === '/approve ${clipPost.id} now'
          && new URL(cards.href).searchParams.get('title') === '/approve ${footagePost.id} now'
          && reel.dataset.approve === '${clipPost.id}'; })()`));
    /* 2026-12-15: two clips of one story can be two Reels. The clip a Reel
       was made from offers to make that one again; another clip, a second. */
    const footage = edition.sections.flatMap(s => s.stories).find(st => (st.display || st.headline) === footagePost.story).footage;
    const from = footage.findIndex(f => f.url === clipPost.clip.url);
    ok('once there is one, its clip offers to make that Reel again, and any other clip a second Reel',
      await js(`(() => { const asks = [...${row}.querySelectorAll('a.today-clipask')];
        const title = a => new URL(a.href).searchParams.get('title');
        const mine = asks.find(a => title(a) === '/clip ${footagePost.id} ${from + 1}');
        return ${from} >= 0 && !!mine && /Make that Reel again/.test(mine.textContent)
          && asks.filter(a => a !== mine).every(a => /Make another Reel/.test(a.textContent)); })()`), `made from clip ${from + 1}`);
    ok('each Reel can be taken off by itself, by its own name',
      await js(`(() => { const d = ${row}.querySelector('.today-clip[data-clip="${clipPost.id}"] .dv-acts');
        return !!d && d.dataset.id === '${clipPost.id}' && !!d.querySelector('[data-act="delete"]'); })()`));
  }
  ok('the times the channel posts at are the publisher’s own: six a day',
    await js(`!!window.__dvTiming && window.__dvTiming.GAP_MINUTES === 5 && !window.__dvTiming.SIX`));

  // Opening one shows every card, then the decision, then the detail.
  await js(`${rows}[0].querySelector('summary .tp-head').click()`);
  await wait(200);
  ok('an open post shows every card it would post',
    await js(`${rows}[0].open && ${rows}[0].querySelectorAll('.today-slides img').length`)
      === offered[0].files.length);
  /* Changing one post first: more of the story, another picture, none.
     Each is a link that hands GitHub an issue to open, as Approve is. */
  ok('an open post offers to be changed first, by an issue the owner opens',
    await js(`(() => { const row = ${rows}[0], id = row.dataset.id;
      const a = row.querySelector('.tp-change:not(.tp-feedback) a[data-change="more"]');
      if (!a) return false;
      const u = new URL(a.href);
      return u.pathname.endsWith('/issues/new') && u.searchParams.get('title') === '/more ' + id
        && /^edition: \\S+/.test(u.searchParams.get('body')) && /Nothing is posted/.test(u.searchParams.get('body'))
        && a.target === '_blank'; })()`));
  ok('the picture can be changed or taken off only where there is one',
    await js(`${rows}.every(row => { const st = (window.__todayPosts || []).find(p => p.id === row.dataset.id);
      const has = !!(st && st.stories && st.stories[0] && st.stories[0].photo && !st.stories[0].noPhoto);
      const box = row.querySelector('.tp-change:not(.tp-feedback)');
      if (!box) return true;
      const pic = box.querySelector('a[data-change="picture"]'), none = box.querySelector('a[data-change="nopicture"]');
      return has ? (!!pic && !!none && new URL(none.href).searchParams.get('title') === '/nopicture ' + row.dataset.id)
                 : (!pic && !none); })`));
  ok('the approve button comes straight after the cards and what to check',
    await js(`(() => { const b = ${rows}[0].querySelector('.tp-pane[data-pane="cards"]');
      const kids = [...b.children].map(c => c.className);
      const at = kids.findIndex(c => /today-approve/.test(c));
      return at > 0 && kids.slice(0, at).every(c => /today-slides|today-warn|today-reel/.test(c)); })()`));

  /* ── Saying something about a post ────────────────────────────
     Under every post: a row of things to say with one tap, each an issue
     GitHub is handed with the words as its title (automation/lib/
     feedback.mjs) — and what has been said about this post, with what was
     done about it. */
  const saidRow = `${rows}.find(d => d.dataset.id === ${JSON.stringify(saidPost.id)})`;
  ok('a post still to decide can be fixed there and then — more details, off the list — and told about the rest',
    await js(`${rows}.filter(d => d.querySelector('.tp-pick')).every(d => { const id = d.dataset.id;
      const t = a => new URL(a.href).searchParams.get('title');
      const fix = d.querySelector('.tp-change:not(.tp-feedback)');
      const more = fix && fix.querySelector('a[data-change="more"]'), rm = [...d.querySelectorAll('.dv-acts [data-act="delete"]')].filter(b => b.closest('.dv-acts').dataset.id === id);
      return !!more && more.textContent.trim() === 'More details' && t(more) === '/more ' + id
        && rm.length === 1 && rm[0].closest('.dv-acts').dataset.edition === ${JSON.stringify(edition.id)}
        && [...d.querySelectorAll('.tp-feedback a.tp-chip')].map(a => a.dataset.feedback).join() === 'wrong details,headline,boring,good,other'; })`));
  ok('one that is approved and waiting cannot be changed, and can be told about everything',
    await js(`(() => { const d = ${rows}.find(d => d.dataset.id === ${JSON.stringify(heldPost.id)});
      return !d.querySelector('.tp-change:not(.tp-feedback)') && d.querySelectorAll('.tp-feedback a.tp-chip').length === 11; })()`));
  ok('each one is the post’s own words on GitHub, with the edition named and room for more', (() => true)()
    && await js(`(() => { const a = [...${saidRow}.querySelectorAll('.tp-feedback a.tp-chip')];
      const u = x => decodeURIComponent(x.href);
      return a.every(x => x.target === '_blank' && u(x).startsWith('https://github.com/arunvarkey/dailyvolex/issues/new?title=/feedback ${saidPost.id}')
          && u(x).includes('edition: ${edition.id}') && /Nothing is posted or changed by this/.test(u(x)) && !u(x).includes('/approve'))
        && /title=\\/feedback ${saidPost.id} wrong details&body=/.test(u(a.find(x => x.dataset.feedback === 'wrong details')))
        && /title=\\/feedback ${saidPost.id}&body=/.test(u(a.find(x => x.dataset.feedback === 'other'))); })()`),
    await js(`decodeURIComponent(${saidRow}.querySelector('.tp-feedback a.tp-chip').href)`));
  ok('what was said about this post is under it — answered, and not yet — and nothing said about another edition', (() => true)()
    && await js(`(() => { const li = [...${saidRow}.querySelectorAll('.tp-said li')];
      return li.length === 3 && /You asked: More details/.test(li[0].textContent) && /Done at the time/.test(li[0].querySelector('.tp-answer.wait').textContent)
        && /You said: Picture wrong/.test(li[1].textContent) && /✓ The picture was taken off this post\\./.test(li[1].textContent)
        && /You said: No details — only the headline <b>here<\\/b>/.test(li[2].textContent) && !li[2].querySelector('b + b')
        && /Not looked at yet/.test(li[2].querySelector('.tp-answer.wait').textContent)
        && /you left a note/.test(${saidRow}.querySelector('.tp-meta').textContent)
        && ${rows}.filter(d => d.querySelector('.tp-said')).length === 1; })()`),
    await js(`${saidRow}.querySelector('.tp-feedback')?.textContent.replace(/\\s+/g, ' ').slice(0, 300)`));

  /* Every button that asks GitHub for something, on both pages, put through the code that reads it. On 2026-12-23
     ("make sure every function is working properly") three of 247 would have been refused: "Make a Reel of it" on
     posts approved already. */
  {
    const { plan } = await import('./lib/plan.mjs'), { asked, whyNot } = await import('./lib/revise.mjs'), { said } = await import('./lib/feedback.mjs'), { parseAsk } = await import('./lib/auto.mjs');
    await js(`loadReels()`, true); await js(`loadToday()`, true); await wait(300);
    const links = JSON.parse(await js(`JSON.stringify([...new Set([...document.querySelectorAll('#todayBody a[href*="/issues/new"], #reelsBody a[href*="/issues/new"]')].map(a => a.href))])`));
    const eds = {}, held = JSON.parse(readFileSync(HELD_FILE, 'utf8')).held, posted = JSON.parse(readFileSync(LEDGER_FILE, 'utf8')).posted, bad = [];
    for (const href of links) {
      const q = new URL(href).searchParams, t = q.get('title'), id = (/edition: (\S+)/.exec(q.get('body') || '') || [])[1];
      if (/^\/(no)?comment /.test(t)) continue;
      // The switch of auto-post is about no post: "turn it off" is on the page only while it is on, as it was from 2026-12-23.
      if (/^\/auto\b/.test(t)) { const a = parseAsk(t, q.get('body') || ''); if (a.error) bad.push(t + ': ' + a.error); continue; }
      const e = eds[id] ||= JSON.parse(readFileSync(join(ROOT, 'data/editions', id, 'edition.json'), 'utf8'));
      if (t.startsWith('/approve')) { const p = plan(e, t, { fromOffer: false, current: e }), want = t.replace(/^\/approve /, '').replace(/ (now|evening)$/, '');
        if (p.error || p.posts.filter(x => x.kind !== 'reel').map(x => x.id).join(' ') !== want.replace(/ reel$/, '')) bad.push(t + ': ' + (p.error || 'another post')); }
      else if (t.startsWith('/feedback')) { if (!said(t).post) bad.push(t); }
      else if (!t.startsWith('/reel')) { const a = asked(t), no = a.error || (/-(moving|5w|clip.*)$/.test(a.post) ? '' : whyNot(e, a.post, { held, posted })); if (no) bad.push(t + ': ' + no); }
    }
    ok('every button that asks for something asks for what the machine understands, about a post it would not refuse', links.length > 20 && !bad.length, `${links.length} asked, refused: ${bad.join(' | ')}`);
  }

  /* ── When it goes out ───────────────────────────────────────── */
  const heldRow = `${rows}.find(d => d.dataset.id === ${JSON.stringify(heldPost.id)})`;
  ok('the page has loaded the publisher’s own timing rules',
    await js(`!!window.__dvTiming && typeof window.__dvTiming.decide === 'function'`),
    'without them it cannot say when anything will go out');
  ok('a post that is waiting for its time says the time, on the row',
    /^Goes out (today|tomorrow|[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}) \d{1,2}(:\d{2})? ?(am|pm)$/.test(await js(`${heldRow}.querySelector('summary .tp-state.wait').textContent.trim()`)),
    await js(`${heldRow}.querySelector('summary .tp-state')?.textContent`));
  ok('and cannot be ticked: it is already approved',
    await js(`!${heldRow}.querySelector('.tp-pick')`));
  ok('opened, it says it has NOT been posted yet, when it will be, and how to stop it or post it now', (() => true)()
    && await js(`(() => { const d = ${heldRow}; d.open = true; const box = d.querySelector('.today-sent');
      const links = [...box.querySelectorAll('a')];
      return /Not posted yet. Goes out (Today|Tomorrow|[A-Z][a-z]{2} [0-9]+ [A-Z][a-z]{2}), [0-9]{1,2}(:[0-9]{2})? ?(am|pm)/.test(box.textContent)
        && links.some(a => a.href === ${JSON.stringify(RUN_URL)} && /Stop it/.test(a.textContent))
        && [...d.querySelectorAll('a.today-btn.today-now')].some(a => /Post this one now/.test(a.textContent)
             && decodeURIComponent(a.href).includes('title=/approve ${heldPost.id} now'))
        && !d.querySelector('a.today-btn.today-approve'); })()`),
    'a lined-up story had no button to send it — only three words at the end of a line');
  await js(`${heldRow}.open = false; 0`);
  ok('Post now is now, whatever else is lined up, and it says what to press next and how long it takes',
    await js(`(() => { const d = ${rows}[0], a = d.querySelector('.tp-pane[data-pane="cards"] a.today-approve'), n = d.querySelector('.tp-pane[data-pane="cards"] .today-whennote');
      return !!a && a.textContent.trim().startsWith('Post now') && / now$/.test(new URL(a.href).searchParams.get('title')) && !!n && /Create/.test(n.textContent) && /about five minutes/.test(n.textContent); })()`));
  /* "My screen has not refreshed and I cannot refresh." The way to refresh
     was a button under the last story. It is at the top now, with when this
     edition was made and when the next one is. */
  ok('there is a way to refresh at the top of the screen, and it says when the next edition is made',
    await js(`(() => { const b = document.getElementById('refreshTop'), m = document.querySelector('.today-made');
      const head = document.querySelector('.today-head');
      return !!b && head.contains(b) && /Refresh/.test(b.textContent)
        && !!m && /Made /.test(m.textContent) && /is made/.test(m.textContent); })()`));
  ok('pulling the list down refreshes it too',
    await js(`!!document.getElementById('todayPull') && document.getElementById('todayPanel').contains(document.getElementById('todayPull'))`));
  /* One post an hour. The first thing the screen answers is how far ahead
     the channel is covered — every edition's posts, not only this one's. */
  ok('the screen shows what is going out: the post lined up, its picture, its time in India, and Post now, Schedule and Delete beside it',
    await js(`(() => { const s = document.querySelector('#todayBody .today-six'), li = s && [...s.querySelectorAll('ol li')].find(x => x.textContent.includes(${JSON.stringify(heldPost.story.slice(0, 30))}));
      return !!li && /[0-9]{1,2}(:[0-9]{2})? ?(am|pm)/.test(li.querySelector('.six-when').textContent) && !!li.querySelector('img')
        && [...li.querySelectorAll('.dv-acts > *')].map(x => x.textContent.trim()).join() === 'Post now,Schedule,Delete' && /Cards · approved/.test(li.textContent) && !/Post all/.test(document.getElementById('todayBody').textContent); })()`),
    await js(`document.querySelector('#todayBody .today-six')?.innerText`));
  ok('the Reels page has every Reel by its state: ready, with a button to post it; approved, with its day and time; posted',
    await (async () => { await js(`window.dvShowPanel('reels'); 0`); await until(`!!document.querySelector('#rsReady .rs-card')`);
      const r = await js(`(() => { const c = document.querySelector('#rsReady .rs-card[data-key="${BR_ID}|india-1-moving"]'), a = c && c.querySelector('a.today-approve');
        return !!c && !!c.querySelector('video') && decodeURIComponent(a.href).includes('/approve india-1-moving now') && decodeURIComponent(a.href).includes('edition: ${BR_ID}')
          && !!document.getElementById('rsWaiting') && !!document.getElementById('rsPosted') && !/none yet/.test(document.getElementById('reelsBody').textContent); })()`);
      await js(`window.dvShowPanel('today'); 0`); return r; })());
  /* ── Posting several with one trip to GitHub ─────────────────── */
  ok('nothing is offered for posting until something is ticked',
    await js(`document.getElementById('pickBar').hidden === true`));
  await js(`${rows}[0].querySelector('.tp-pick').click(); ${rows}[2].querySelector('.tp-pick').click(); 0`);
  const first = offered[0].id, third = offered[2].id;
  ok('ticking a row does not open or close it',
    await js(`${rows}[0].open === true && ${rows}[2].open === false`));
  ok('two ticked posts are one command',
    await js(`decodeURIComponent(document.getElementById('pickGo').href)`)
      .then(h => h.includes(`title=/approve ${first} ${third}`) && h.includes(`edition: ${edition.id}`)),
    await js(`decodeURIComponent(document.getElementById('pickGo').href)`));
  ok('and the button says how many',
    /2 selected/.test(await js(`document.getElementById('pickGo').textContent`)));

  // Send them — without leaving the page, which is what the link would do.
  await js(`(() => { const a = document.getElementById('pickGo');
    a.addEventListener('click', e => e.preventDefault(), { once: true }); a.click(); })()`);
  ok('after sending, those rows say Sent instead of asking again',
    await until(`[...document.querySelectorAll('#todayBody .tp-state.wait')].filter(x => x.textContent.trim() === 'Sent').length === 2`));
  ok('a post that has been sent cannot be ticked a second time',
    await js(`${rows}.filter(d => d.querySelector('.tp-state.wait')).length === 3
      && ${rows}.filter(d => d.querySelector('.tp-state.wait')).every(d => !d.querySelector('.tp-pick'))`));
  ok('and the count at the top is of what is still waiting',
    new RegExp(`^${offered.length - 3} to post · 1 waiting for its time · 2 sent`).test(await js(`document.querySelector('.today-sub').textContent.trim()`)),
    await js(`document.querySelector('.today-sub').textContent.trim()`));
  ok('and the row that was open is still open',
    await js(`${rows}.find(d => d.dataset.id === ${JSON.stringify(first)}).open === true`));
  ok('the sent post offers to be sent again rather than a second approve button',
    await js(`(() => { const d = ${rows}.find(d => d.dataset.id === ${JSON.stringify(first)});
      return !!d.querySelector('.today-sent') && !d.querySelector('a.today-btn.today-approve'); })()`));

  /* ── Coming back from GitHub ─────────────────────────────────── */
  await js(`document.getElementById('todayPanel').scrollTop = 260; 0`);
  await js(`loadToday()`, true);
  await wait(300);
  ok('the list is where it was left',
    Math.abs(await js(`document.getElementById('todayPanel').scrollTop`) - 260) < 4,
    String(await js(`document.getElementById('todayPanel').scrollTop`)));
  ok('with the same post open',
    await js(`${rows}.find(d => d.dataset.id === ${JSON.stringify(first)}).open === true
      && ${rows}.filter(d => d.open).length === 1`));
  ok('cards are asked for by the edition’s build, so they are not fetched again each time',
    await js(`${rows}[0].querySelector('.tp-thumb').src.includes('?v=')
      && !${rows}[0].querySelector('.tp-thumb').src.includes('?t=')`));

  /* ── Which has gone out, at a glance ──────────────────────────
     The owner could not tell a posted row from one still to post: it said
     so in a small faint pill and was the colour of every other row
     (2026-12-08). The whole row is coloured now — amber while it is
     approved and waiting, green once it has gone out — and the colours are
     named at the top. */
  ok('a row that is approved or sent is the colour of waiting, and one still to decide is neither',
    await js(`${heldRow}.classList.contains('is-lined') && !${heldRow}.classList.contains('is-posted')
      && ${rows}.filter(d => d.classList.contains('is-lined')).length === 3
      && ${rows}.filter(d => !d.classList.contains('is-lined') && !d.classList.contains('is-posted')).every(d => !!d.querySelector('.tp-pick'))`));
  ok('the colours are named at the top of the list',
    /Not posted\s*Approved, about to go out\s*Posted/.test(await js(`document.querySelector('#todayBody .today-key').textContent`)),
    await js(`document.querySelector('#todayBody .today-key')?.textContent`));

  /* ── Read, or not yet ─────────────────────────────────────────
     Every story is read for mistakes after it is made. On 2026-12-10 three
     were approved before the reading had reached them, and for two hours
     that afternoon nothing was read at all — and the list looked the same
     either way. A row says "Not read yet" until the edition has been
     stamped as read up to it (automation/checked.mjs). */
  const undecided = `${rows}.filter(d => !d.classList.contains('is-lined') && !d.classList.contains('is-posted'))`;
  ok('an edition nobody has read says so on every row still to decide, and on none that is lined up',
    await js(`${undecided}.length > 0 && ${undecided}.every(d => /^Not read yet/.test(d.querySelector('summary .tp-state.unread')?.textContent || ''))
      && ${undecided}.every(d => !!d.querySelector('.tp-body .today-unread'))
      && !${heldRow}.querySelector('.tp-state.unread')`),
    await js(`${undecided}.map(d => d.querySelector('summary .tp-state')?.textContent || '-').join(' | ')`));
  const EDITION_FILE = join(ROOT, latest.dir, 'edition.json');
  editionBefore = readFileSync(EDITION_FILE, 'utf8');
  const readTo = edition.toppedAt || edition.builtAt;
  writeFileSync(EDITION_FILE, JSON.stringify({ ...edition, checkedAt: readTo }, null, 2) + '\n');
  await js(`loadToday()`, true);
  await wait(300);
  ok('once it has been read, no row says so',
    await js(`${rows}.length > 0 && ${rows}.every(d => !d.querySelector('.tp-state.unread') && !d.querySelector('.today-unread'))`));
  const lateId = await js(`${undecided}[0].dataset.id`);
  const [lateSec, lateN] = String(lateId).split('-');
  const later = { ...edition, checkedAt: readTo, toppedAt: new Date(Date.parse(readTo) + 3600000).toISOString(),
    sections: edition.sections.map(sec => sec.id !== lateSec ? sec : { ...sec,
      stories: sec.stories.map((st, i) => i !== Number(lateN) - 1 ? st
        : { ...st, addedAt: new Date(Date.parse(readTo) + 3600000).toISOString() }) }) };
  writeFileSync(EDITION_FILE, JSON.stringify(later, null, 2) + '\n');
  await js(`loadToday()`, true);
  await wait(300);
  ok('a story added after the reading is the one row that says “Not read yet”, with a line under it saying to wait',
    await js(`(() => { const marked = ${rows}.filter(d => d.querySelector('.tp-state.unread'));
      return marked.length === 1 && marked[0].dataset.id === ${JSON.stringify(lateId)}
        && /has not been checked/.test(marked[0].querySelector('.tp-body .today-unread')?.textContent || ''); })()`),
    await js(`${rows}.filter(d => d.querySelector('.tp-state.unread')).map(d => d.dataset.id).join(',')`));
  /* What is ready goes out at once (the owner, 2026-12-23: "there is no number to the post, send it as soon as it is ready").
     A Reel looked at is offered at the top with one button; one not looked at is not. */
  const own = { ...later, sections: later.sections.map(sec => ({ ...sec, stories: sec.stories.map(st => ({ ...st, ownHeadline: true })) })) };
  const free = (await js(`${undecided}.map(d => d.dataset.id)`)).filter(id => id !== lateId).slice(0, 3);
  const reelFor = (sec, id, checked) => { const p = sec.posts.find(x => x.id === id && x.kind === 'carousel');
    return { kind: 'video', id: id + '-moving', of: id, story: p.story, files: [p.files[0]], cover: p.files[0], poster: p.files[0], caption: p.caption, alts: '', seconds: 28, checked, motion: { voice: 'v', form: 12, pictures: [] } }; };
  for (const sec of own.sections) for (const [k, id] of free.entries())
    if ((sec.posts || []).some(p => p.id === id && p.kind === 'carousel')) sec.posts = [...sec.posts, reelFor(sec, id, k < 2 ? readTo : null)];
  writeFileSync(EDITION_FILE, JSON.stringify(own, null, 2) + '\n');
  await js(`loadToday()`, true);
  await wait(300);
  const ready = await js(`[...document.querySelectorAll('#todayBody .today-reelcard')].map(c => ({ key: c.dataset.reel, links: [...c.querySelectorAll('a')].map(a => new URL(a.href).searchParams.get('title')) }))`);
  ok('every Reel looked at is ready at the top, to post at once or at seven in India; one not looked at is not there',
    free.slice(0, 2).every(id => ready.some(r => r.key.endsWith('|' + id + '-moving') && r.links[0] === '/approve ' + id + '-moving now' && r.links.slice(1).every(l => l === '/approve ' + id + '-moving evening'))) && !ready.some(r => r.key.endsWith(free[2] + '-moving')), JSON.stringify(ready));
  ok('what is approved is listed with its time and a way to delete it, and no day is planned and no place kept',
    await js(`(() => { const s = document.querySelector('#todayBody .today-six'); return !!s && s.querySelectorAll('ol li').length > 0 && [...s.querySelectorAll('ol li')].every(l => !!l.querySelector('[data-act="delete"]'))
      && !/Free|Suggested|a day/.test(s.textContent) && /as soon as you approve it/.test(s.textContent); })()`), await js(`document.querySelector('#todayBody .today-six')?.innerText`));
  /* "i have 2 options reel and normal post but cannot post reel because there is no post button" (the owner, 2026-12-23). */
  const twoOf = id => js(`(() => { const d = ${rows}.find(d => d.dataset.id === ${JSON.stringify('ID')}); d.open = true; const tabs = [...d.querySelectorAll('.tp-tabs [data-fmt]')], pane = k => d.querySelector('.tp-pane[data-pane="' + k + '"]');
    const first = tabs.find(t => t.getAttribute('aria-selected') === 'true').dataset.fmt; const its = tabs.find(t => t.dataset.fmt.endsWith('-moving')); its.click(); const reel = pane(its.dataset.fmt);
    const out = { tabs: tabs.map(t => t.firstChild.textContent), first, reelShown: !reel.hidden, cardsHidden: pane('cards').hidden, film: !!reel.querySelector('video'), post: !!reel.querySelector('a.today-approve'), says: reel.innerText, more: !!d.querySelector('.tp-more') && !d.querySelector('.tp-more').open };
    tabs[tabs.length - 1].click(); out.back = reel.hidden && !pane('cards').hidden && !!pane('cards').querySelector('a.today-approve'); d.open = false; return out; })()`.replace('"ID"', JSON.stringify(id)));
  const okReel = await twoOf(free[0]), notYet = await twoOf(free[2]);
  ok('a story with a Reel has its Reel and its cards side by side, each with its own Post now, one shown at a time; the Reel first when it can be posted',
    /Reel,Cards$/.test(okReel.tabs.join()) && okReel.first === free[0] + '-moving' && okReel.reelShown && okReel.cardsHidden && okReel.film && okReel.post && okReel.back && okReel.more, JSON.stringify(okReel));
  ok('a Reel that cannot be posted yet says why and when, and is not the one shown first: never a film with no button and no word',
    notYet.first !== free[2] + '-moving' && !notYet.film && !notYet.post && /being (?:checked|made again)/.test(notYet.says) && /half an hour/.test(notYet.says) && notYet.back, JSON.stringify(notYet));
  /* Post now, Schedule, Delete, the last with a reason (the owner, 2026-12-23). */
  const actsOf = `[...document.querySelectorAll('#todayBody .today-reelcard')].find(c => c.dataset.reel.endsWith('|${free[0]}-moving'))`;
  const sheet = () => js(`(() => { const s = document.querySelector('.dv-sheet'), a = s && s.querySelector('.dv-go'); return s && { off: a.getAttribute('aria-disabled') === 'true', title: a.href.includes('?') ? new URL(a.href).searchParams.get('title') : null, body: a.href.includes('?') ? new URL(a.href).searchParams.get('body') : '', says: s.innerText }; })()`);
  await js(`${actsOf}.querySelector('[data-act="schedule"]').click()`);
  const s0 = await sheet(); await js(`document.querySelector('.dv-chips button').click()`); const s1 = await sheet();
  ok('Schedule asks when, sends nothing until a time is picked, and says the time in India',
    !!s0 && s0.off && !s1.off && new RegExp(`^/approve ${free[0]}-moving at:\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}Z$`).test(s1.title) && /^edition: /.test(s1.body) && /India/.test(s1.says), JSON.stringify([s0, s1]));
  await js(`document.querySelector('.dv-sheet [data-close]').click(); ${actsOf}.querySelector('[data-act="delete"]').click()`);
  const d0 = await sheet(); await js(`document.querySelector('.dv-sheet [data-why="voice"]').click(); (i => { i.value = 'too robotic'; i.dispatchEvent(new Event('input', { bubbles: true })); })(document.querySelector('.dv-sheet input'))`); const d1 = await sheet();
  ok('Delete asks why, sends nothing without a reason, and the reason goes with it',
    !!d0 && d0.off && !d1.off && d1.title === `/remove ${free[0]}-moving voice — too robotic` && /^edition: /.test(d1.body), JSON.stringify([d0, d1]));
  await js(`(a => { a.addEventListener('click', e => e.preventDefault()); a.click(); })(document.querySelector('.dv-sheet .dv-go'))`); await wait(1400);
  ok('and the post says so until it is gone, with a way back', await js(`(() => { const t = ${actsOf}?.innerText || ''; return !document.querySelector('.dv-sheet') && /Deleting it/.test(t) && /I did not press it/.test(t) && !/Post now/.test(t); })()`));
  await js(`localStorage.removeItem('dv-asked')`);
  writeFileSync(EDITION_FILE, JSON.stringify(later, null, 2) + '\n');
  await js(`loadToday()`, true);
  await wait(300);
  ok('cards still under a newsroom’s headline say so',
    await js(`${undecided}.every(d => /our headline is not written yet/.test(d.querySelector('.tp-meta').textContent))`));
  writeFileSync(EDITION_FILE, JSON.stringify({ ...edition, checkedAt: readTo }, null, 2) + '\n');
  await js(`loadToday()`, true);
  await wait(300);

  const gonePost = offered[offered.length - 1];
  ledger.unshift({ title: gonePost.story, link: null, section: 'india', post: gonePost.id, category: 'INDIA', edition: edition.id,
    cover: gonePost.files[0], mediaId: '222', kind: 'carousel', permalink: 'https://www.instagram.com/p/TEST222/',
    posted: new Date(Date.now() - 4 * 60000).toISOString() });
  writeFileSync(LEDGER_FILE, JSON.stringify({ posted: ledger }, null, 2) + '\n');
  await js(`loadToday()`, true);
  await wait(300);
  const goneRow = `${rows}.find(d => d.dataset.id === ${JSON.stringify(gonePost.id)})`;
  ok('a post that has gone out is green, says Posted and when, and sits under Posted — below everything still to post',
    await js(`(() => { const d = ${goneRow}; const all = ${rows};
      const head = [...document.querySelectorAll('#todayBody .today-desk')].find(h => /^Posted/.test(h.textContent.trim()));
      return d.classList.contains('is-posted') && !d.classList.contains('is-lined')
        && /^✓ Posted (today|yesterday) \\d{1,2}(:\\d{2})? ?(am|pm)/.test(d.querySelector('summary .tp-state.ok').textContent.trim())
        && !d.querySelector('.tp-pick') && !!head && head.classList.contains('is-posted-head')
        && all.indexOf(d) === all.length - 1
        && !!(head.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING); })()`),
    await js(`(() => { const d = ${goneRow}; return d ? d.className + ' | ' + (d.querySelector('summary .tp-state')?.textContent || '') : 'no row'; })()`));
  ok('and a green row is a different colour from one still to post',
    await js(`(() => { const all = ${rows}; const bg = d => getComputedStyle(d).backgroundColor;
      const plain = all.find(d => !d.classList.contains('is-lined') && !d.classList.contains('is-posted'));
      return bg(${goneRow}) !== bg(plain) && bg(${heldRow}) !== bg(plain) && bg(${goneRow}) !== bg(${heldRow}); })()`));

  /* ── Posted ─────────────────────────────────────────────────── */
  await js(`document.querySelector('.mob-tab[data-panel="posted"]').click()`);
  ok('Posted lists what the record says went out',
    await until(`document.querySelectorAll('#postedBody .posted-row').length === ${Math.min(ledger.length, 120)}`)
      || ledger.length === 0);
  if (ledger.length) ok('each one opens on Instagram',
    await js(`[...document.querySelectorAll('#postedBody a.posted-row')].every(a => /^https:\\/\\/www\\.instagram\\.com\\//.test(a.href))`));
  ok('Today is put away while Posted is shown',
    await js(`!document.getElementById('todayPanel').classList.contains('mob-active')
      && document.getElementById('postedPanel').classList.contains('mob-active')`));

  ok('a story in the record says it was a story',
    await js(`[...document.querySelectorAll('#postedBody .posted-row .tp-kick')].some(k => /ROUND-UP · STORY/.test(k.textContent))`));

  /* ── Specials: the day's headlines, as Stories ───────────────── */
  await js(`document.querySelector('.mob-tab[data-panel="specials"]').click()`);
  const sp = id => `document.querySelector('#specialsBody .sp-post[data-id="${id}"]')`;
  ok('Specials shows tonight’s round-up: the frames, and the video',
    await until(`document.querySelectorAll('#specialsBody .sp-post').length === 2`)
    && await js(`!!${sp('roundup-stories')} && !!${sp('roundup-video')}`));
  ok('the other pages are put away while it is shown',
    await js(`document.getElementById('specialsPanel').classList.contains('mob-active')
      && !document.getElementById('todayPanel').classList.contains('mob-active')
      && !document.getElementById('postedPanel').classList.contains('mob-active')`));
  ok('looking at it clears the mark on its tab',
    await js(`!document.querySelector('.mob-tab[data-panel="specials"]').classList.contains('has-new')`));
  ok('every frame it would put out is shown',
    await js(`${sp('roundup-stories')}.querySelectorAll('.today-slides img').length`) === ruFrames.length);
  ok('the frames are sent to Stories with one tap and no typing', (() => {
    return js(`decodeURIComponent(${sp('roundup-stories')}.querySelector('a.today-approve').href)`)
      .then(h => h.includes('title=/approve roundup-stories') && h.includes(`edition: ${RU_ID}`));
  })());
  ok('and the button says where they go',
    /Stories/.test(await js(`${sp('roundup-stories')}.querySelector('a.today-approve').textContent`)));
  ok('it says they go at once, and come down after a day',
    await js(`/straight away/.test(${sp('roundup-stories')}.querySelector('.today-whennote').textContent)
      && /a day later/.test(${sp('roundup-stories')}.querySelector('.today-whennote').textContent)`));
  ok('what is in it is listed, with what was posted today marked',
    await js(`${sp('roundup-stories')}.querySelectorAll('.sp-list li').length`) === ruStories.length
    && await js(`${sp('roundup-stories')}.querySelectorAll('.sp-list li i').length`) === 2);
  ok('the video can be watched before it is approved',
    await js(`(() => { const v = ${sp('roundup-video')}.querySelector('video');
      return !!v && v.controls && v.hasAttribute('playsinline') && /video\.mp4/.test(v.src); })()`));
  ok('the one that has gone out says so, and is not offered again',
    await js(`(() => { const v = ${sp('roundup-video')};
      return /On your Stories/.test(v.querySelector('.today-done').textContent) && !v.querySelector('a.today-approve')
        && /On Stories/.test(v.querySelector('.tp-state').textContent)
        && v.classList.contains('is-posted') && !${sp('roundup-stories')}.classList.contains('is-posted'); })()`));
  ok('and the other is told it carries the same headlines',
    await js(`/already on your Stories/.test(${sp('roundup-stories')}.textContent)`));
  ok('both can be saved, to be put out by hand',
    await js(`!!document.querySelector('#specialsBody .sp-save-cards') && !!document.querySelector('#specialsBody .sp-save-video')`));
  // Send the frames — without leaving the page, which is what the link would do.
  await js(`(() => { const a = ${sp('roundup-stories')}.querySelector('a.today-approve');
    a.addEventListener('click', e => e.preventDefault(), { once: true }); a.click(); })()`);
  ok('after the tap it says what the second tap is',
    await until(`/Opened on GitHub/.test(${sp('roundup-stories')}?.textContent || '')`)
    && await js(`/Sent/.test(${sp('roundup-stories')}.querySelector('.tp-state').textContent)
      && ${sp('roundup-stories')}.classList.contains('is-lined')`));
  ok('a tap on Specials does not mark anything on Today as sent',
    await js(`!Object.keys((JSON.parse(localStorage.getItem('dv-sent') || '{}')['${edition.id}']) || {}).includes('roundup-stories')`));

  // The next day. The same round-up is still what the pointer names.
  {
    const yesterday = new Date(Date.now() + 330 * 60000 - 86400000).toISOString().slice(0, 10);
    writeFileSync(join(ROOT, RU_DIR, 'edition.json'), JSON.stringify({ ...roundup, day: yesterday }, null, 2) + '\n');
    await js(`document.getElementById('refreshSpecials').click()`);
    ok('a round-up of another day is shown, and not offered',
      await until(`/Last time/.test(document.getElementById('specialsBody').textContent)`)
      && await js(`!document.querySelector('#specialsBody a.today-approve') && !document.querySelector('#specialsBody a[data-approve]')
        && /only ever goes out on its own day/.test(${sp('roundup-stories')}.textContent)`));
    ok('and the page says when tonight’s is made',
      await js(`/is made|being made|was made today/.test(document.querySelector('#specialsBody .today-empty')?.textContent || '')`));
  }

  ok('Posted has the way to the public page, and its address for the bio',
    await js(`(() => { document.querySelector('.mob-tab[data-panel="posted"]').click(); return true; })()`)
    && await until(`!!document.querySelector('#postedBody .posted-public a[href="read/"]') && !!document.getElementById('copyRead')`));

  /* ── Making a card ──────────────────────────────────────────── */
  await js(`document.querySelector('.mob-tab[data-panel="editor"]').click()`);
  await wait(200);
  ok('the editor offers the four cards the channel posts, and only those',
    await js(`[...document.querySelectorAll('.lcard')].map(c => c.dataset.layout).join()`)
      === 'breaking,detail,quote,follow');
  ok('its colours are the paper ones',
    await js(`[...document.querySelectorAll('.theme-btn')].map(b => b.dataset.theme).join()`)
      === 'paper,ivory,slate');
  ok('it has three drawers, shown only here',
    await js(`getComputedStyle(document.getElementById('ed-tabs')).display !== 'none'
      && [...document.querySelectorAll('.ed-tab')].map(t => t.dataset.panel).join() === 'content,style,export'`));
  await js(`document.querySelector('.ed-tab[data-panel="content"]').click()`);
  await wait(150);
  ok('the words drawer holds what is printed on the card and nothing else',
    await js(`!!document.getElementById('f-headline') && !!document.getElementById('f-category')
      && !!document.getElementById('f-photo')
      && !document.getElementById('f-source') && !document.getElementById('f-ticker')
      && !document.querySelector('.pos-btn') && !document.querySelector('.feed-row')`),
    'an outlet field, a ticker and a nudge pad were all still there');
  ok('no label claims what the channel cannot',
    await js(`![...document.querySelectorAll('.cat-chip')].some(c => /EXCLUSIVE|JUST IN/.test(c.textContent))`));
  for (const [layout, field] of [['detail', 'f-d-text'], ['quote', 'f-stat'], ['follow', 'f-fl-promise']]) {
    await js(`document.querySelector('.lcard[data-layout="${layout}"]').click()`);
    await wait(120);
    ok(`the ${layout} card can be written`, await js(`!!document.getElementById('${field}') && S.layout === '${layout}'`));
  }
  await js(`document.querySelector('.ed-tab[data-panel="export"]').click()`);
  await wait(150);
  ok('saving is one button',
    await js(`(() => { const p = document.getElementById('rightPanel');
      const shown = [...p.querySelectorAll('.panel-section')].filter(s => getComputedStyle(s).display !== 'none');
      return shown.length === 1 && !!shown[0].querySelector('#exportPng') && !document.getElementById('exportVid'); })()`));
  ok('the drawers stay inside the editor',
    await js(`(() => { document.querySelector('.mob-tab[data-panel="today"]').click();
      return getComputedStyle(document.getElementById('ed-tabs')).display === 'none'
        && !document.getElementById('rightPanel').classList.contains('mob-active'); })()`));

  /* ── From a post to the editor ──────────────────────────────── */
  const story = edition.sections[0].stories[0];
  await js(`(() => { const d = ${rows}[0]; d.open = true; d.querySelector('.today-use').click(); })()`);
  await wait(400);
  ok('“Edit this card” opens the card that was tapped',
    await js(`S.breaking.headline`) === (story.display || story.headline)
    && await js(`S.breaking.category`) === story.category
    && await js(`document.body.classList.contains('in-editor')`));

  /* ── On a phone with a notch and a home bar ───────────────────
   *
   * Installed to the home screen the page runs under the status bar, and
   * the phone lays a blur over it there that reaches below the clock. The
   * owner's screenshots showed the editor's first row smeared by it and
   * the tab bar floating above a dead strip. Chrome can be told to report
   * the same insets an iPhone does, so the arithmetic at least is checked
   * here; where this Chrome cannot, the checks are skipped and say so. */
  await page.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } });
  await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
  await until(`document.querySelectorAll('#todayBody details.today-post[data-id]').length > 0`);
  const inset = await js(`(() => { const d = document.createElement('div');
    d.style.cssText = 'position:fixed;padding-top:env(safe-area-inset-top,0px)';
    document.body.appendChild(d); const v = parseFloat(getComputedStyle(d).paddingTop) || 0; d.remove(); return v; })()`);
  if (inset >= 40) {
    ok('the list starts below the status bar’s blur, not under the clock',
      await js(`document.querySelector('#todayBody .today-head').getBoundingClientRect().top`) >= 47 * 1.6);
    ok('the tab bar keeps clear of the home bar',
      await js(`parseFloat(getComputedStyle(document.getElementById('mob-tabs')).paddingBottom)`) === 34
      && await js(`Math.round(document.getElementById('mob-tabs').getBoundingClientRect().bottom) === innerHeight`));
    await js(`document.querySelector('.mob-tab[data-panel="editor"]').click()`);
    await wait(200);
    ok('the editor’s first row is below the blur too',
      await js(`document.querySelector('header .brand').getBoundingClientRect().top`) >= 47 * 1.6 - 1);
    ok('and the card is not drawn under the editor’s drawers',
      await js(`document.getElementById('cv').getBoundingClientRect().bottom
        <= document.getElementById('ed-tabs').getBoundingClientRect().top + 1`));
    /* The owner's phone, measured off a screenshot: installed to the home
       screen, the page starts at the top of the glass and is laid out only
       as tall as the glass LESS the status bar — so the tabs sat on a dead
       strip that high. Told the same numbers, the page is made that much
       taller and the tab bar is on the bottom of the glass. */
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      Object.defineProperty(navigator, 'standalone', { get: () => true });
      Object.defineProperty(screen, 'height', { get: () => innerHeight + 47 });
      Object.defineProperty(screen, 'width', { get: () => innerWidth });` });
    await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html?short` });
    await until(`document.querySelectorAll('#todayBody details.today-post[data-id]').length > 0`);
    const grown = await js(`(() => { const cs = getComputedStyle(document.documentElement);
      const bar = document.getElementById('mob-tabs').getBoundingClientRect();
      return { grow: cs.getPropertyValue('--vp-grow').trim(), appH: parseFloat(cs.getPropertyValue('--app-h')),
               barBottom: Math.round(bar.bottom), inner: innerHeight,
               pad: parseFloat(getComputedStyle(document.getElementById('mob-tabs')).paddingBottom) }; })()`);
    ok('a page laid out short by the status bar is made as tall as the glass',
      grown.grow === '47px' && grown.appH === grown.inner + 47, JSON.stringify(grown));
    ok('and the tab bar is on the bottom of the glass, still clear of the home bar',
      grown.barBottom === grown.inner + 47 && grown.pad === 34, JSON.stringify(grown));
    ok('what floats above the tab bar moves down with it', await js(`(() => {
      const t = document.getElementById('toast'); if (!t) return true;
      const bar = document.getElementById('mob-tabs').getBoundingClientRect();
      const b = parseFloat(getComputedStyle(t).bottom);           // from the laid-out bottom
      return Math.abs((innerHeight - b) - (bar.top - 12)) <= 2; })()`));
  } else {
    console.log('SKIP  notch and home bar: this Chrome does not emulate the insets');
  }

  ok('none of it threw', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));

  /* ── The public page, as a reader finds it ───────────────────── */
  {
    const seen = page.errors.length;
    await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/read/index.html#a-india-2` });
    ok('the public page lists the stories that went out',
      await until(`document.querySelectorAll('main .story').length === ${readFixture.stories.length}`));
    ok('newest first, under the day they went out',
      await js(`[...document.querySelectorAll('main .story h3')].map(h => h.textContent).join('|')`)
        === readFixture.stories.map(x => x.headline).join('|')
      && await js(`[...document.querySelectorAll('main .day')].map(d => d.firstChild.textContent.trim()).join()`)
        .then(d => /^Today,(Yesterday|[A-Z][a-z]+ \\d)/.test(d) || /^(Yesterday|[A-Z])/.test(d)));
    ok('a headline is shown as text, whatever is in it',
      await js(`document.querySelector('#a-india-1 h3').textContent`) === readFixture.stories[0].headline
      && await js(`document.querySelector('#a-india-1 h3').children.length`) === 0);
    ok('each story goes on to the article, in one tap',
      await js(`[...document.querySelectorAll('main .story a.go')].map(a => a.href).join()`)
        === readFixture.stories.filter(x => x.url).map(x => x.url).join()
      && await js(`[...document.querySelectorAll('main .story a.go')].every(a => /Read the full story/.test(a.textContent) && a.target === '_blank')`));
    ok('and to the post it was, where there is one',
      await js(`document.querySelector('#a-india-1 .acts a:not(.go)').href`) === 'https://www.instagram.com/p/AAA/'
      && await js(`document.querySelector('#a-world-1 .acts a:not(.go)') === null`));
    ok('a correction has nothing to read on to, and is still there',
      await js(`document.querySelector('#a-corr-1 a.go') === null && /CORRECTION/.test(document.querySelector('#a-corr-1 .kick').textContent)`));
    ok('a story that was corrected says so',
      await js(`/correction/i.test(document.querySelector('#a-india-2 .note')?.textContent || '') && !document.querySelector('#a-india-1 .note')`));
    ok('a link to one story lands on that story',
      await js(`document.getElementById('a-india-2').classList.contains('here')
        && document.querySelectorAll('.story.here').length === 1`));
    ok('the subjects can be chosen between',
      await js(`[...document.querySelectorAll('#desks .desk')].map(b => b.textContent).join()`) === 'All,India,World');
    await js(`document.querySelector('#desks .desk[data-desk="world"]').click()`);
    ok('choosing one shows only that one',
      await js(`[...document.querySelectorAll('main .story')].map(a => a.id).join()`) === 'a-world-1'
      && await js(`document.querySelector('#desks .desk[data-desk="world"]').getAttribute('aria-pressed')`) === 'true');
    await js(`document.querySelector('#desks .desk[data-desk=""]').click()`);
    ok('every story can be sent on',
      await js(`document.querySelectorAll('main .story [data-send]').length`) === readFixture.stories.length);
    ok('it names no outlet and shows no photograph',
      await js(`!/paper\\.example|Reuters|BBC|NDTV/.test(document.body.innerText) && document.images.length === 0`));
    ok('it is a page for a phone',
      await js(`document.documentElement.scrollWidth <= innerWidth + 1`));
    ok('and it leads nowhere else on this site',
      await js(`[...document.querySelectorAll('a[href]')].every(a => !a.href.startsWith(location.origin))`));
    ok('the public page threw nothing', page.errors.length === seen, page.errors.slice(seen, seen + 3).join(' | '));
  }
  page.close();
} finally {
  await closeChrome(chrome);
  server.close();
  if (editionBefore != null) writeFileSync(join(ROOT, latest.dir, 'edition.json'), editionBefore);
  if (heldBefore != null) writeFileSync(HELD_FILE, heldBefore);
  if (todayBefore != null) writeFileSync(TODAY_FILE, todayBefore);
  if (ledgerBefore != null) writeFileSync(LEDGER_FILE, ledgerBefore);
  if (feedbackBefore != null) writeFileSync(FEEDBACK_FILE, feedbackBefore);
  else rmSync(FEEDBACK_FILE, { force: true });
  if (trendsBefore != null) writeFileSync(TRENDS_FILE, trendsBefore);
  else rmSync(TRENDS_FILE, { force: true });
  if (readBefore != null) writeFileSync(READ_FILE, readBefore);
  else rmSync(READ_FILE, { force: true });
  if (specialsBefore != null) writeFileSync(SPECIALS_FILE, specialsBefore);
  else rmSync(SPECIALS_FILE, { force: true });
  if (!ruDirExisted) rmSync(join(ROOT, RU_DIR), { recursive: true, force: true });
  rmSync(join(ROOT, BR_DIR), { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
