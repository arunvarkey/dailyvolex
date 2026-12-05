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
import { readFileSync, writeFileSync } from 'node:fs';
import { serve } from './render.mjs';
import { launchChrome, closeChrome, openPage } from './lib/cdp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0, failed = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { passed++; console.log(`PASS  ${name}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? `  [${detail}]` : ''}`); }
};
const wait = ms => new Promise(r => setTimeout(r, ms));

const latest = JSON.parse(readFileSync(join(ROOT, 'data/latest.json'), 'utf8'));
const edition = JSON.parse(readFileSync(join(ROOT, latest.dir, 'edition.json'), 'utf8'));
const ledger = JSON.parse(readFileSync(join(ROOT, 'data/ledger.json'), 'utf8')).posted || [];
const offered = edition.sections.flatMap(s => (s.posts || []).filter(p => p.kind === 'carousel'));

/* One post is already approved and waiting for its time — the fourth —
   so the screen has all four states to show: waiting to be decided, sent,
   held for a time, and (from the record) posted. Put back afterwards. */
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
writeFileSync(TODAY_FILE, JSON.stringify({ regular: ptr,
  breaking: [{ ...ptr, kind: 'breaking', builtAt: new Date(Date.now() - 5 * 60000).toISOString() }] }, null, 2) + '\n');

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

  /* ── The three things it is for ─────────────────────────────── */
  ok('there are three tabs: what to post, what was posted, and making a card',
    await js(`[...document.querySelectorAll('#mob-tabs .mob-tab')].map(t => t.dataset.panel).join()`)
      === 'today,posted,editor');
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
    await js(`[...document.querySelectorAll('#todayBody .today-desk')].map(h => h.firstChild.textContent.trim()).join()`)
      === ['Breaking', ...edition.sections.map(s => s.label[0] + s.label.slice(1).toLowerCase())].join());

  // Opening one shows every card, then the decision, then the detail.
  await js(`${rows}[0].querySelector('summary .tp-head').click()`);
  await wait(200);
  ok('an open post shows every card it would post',
    await js(`${rows}[0].open && ${rows}[0].querySelectorAll('.today-slides img').length`)
      === offered[0].files.length);
  ok('the approve button comes straight after the cards and what to check',
    await js(`(() => { const b = ${rows}[0].querySelector('.tp-body');
      const kids = [...b.children].map(c => c.className);
      const at = kids.findIndex(c => /today-approve/.test(c));
      return at > 0 && kids.slice(0, at).every(c => /today-slides|today-warn|today-reel/.test(c)); })()`));

  /* ── When it goes out ───────────────────────────────────────── */
  const heldRow = `${rows}.find(d => d.dataset.id === ${JSON.stringify(heldPost.id)})`;
  ok('the page has loaded the publisher’s own timing rules',
    await js(`!!window.__dvTiming && typeof window.__dvTiming.decide === 'function'`),
    'without them it cannot say when anything will go out');
  ok('a post that is waiting for its time says the time, on the row',
    /^Goes out \d{1,2}:\d{2} ?(am|pm)$/.test(await js(`${heldRow}.querySelector('summary .tp-state.wait').textContent.trim()`)),
    await js(`${heldRow}.querySelector('summary .tp-state')?.textContent`));
  ok('and cannot be ticked: it is already approved',
    await js(`!${heldRow}.querySelector('.tp-pick')`));
  ok('opened, it says it has NOT been posted yet, when it will be, and how to stop it or post it now', (() => true)()
    && await js(`(() => { const d = ${heldRow}; d.open = true; const box = d.querySelector('.today-sent');
      const links = [...box.querySelectorAll('a')];
      return /Not posted yet — goes out at [0-9]{1,2}:[0-9]{2} ?(am|pm)/.test(box.textContent)
        && links.some(a => a.href === ${JSON.stringify(RUN_URL)} && /Stop it/.test(a.textContent))
        && [...d.querySelectorAll('a.today-btn.today-now')].some(a => /Post this one now/.test(a.textContent)
             && decodeURIComponent(a.href).includes('title=/approve ${heldPost.id} now'))
        && !d.querySelector('a.today-btn.today-approve'); })()`),
    'a lined-up story had no button to send it — only three words at the end of a line');
  await js(`${heldRow}.open = false; 0`);
  ok('the button says when the post would go out, before it is pressed',
    await js(`(() => { const d = ${rows}[0]; const n = d.querySelector('.today-whennote');
      return !!n && (/Goes out at/i.test(n.textContent) || /straight away/.test(n.textContent)); })()`),
    'the timing rules are the same file the publisher uses, loaded by the page');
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
  ok('the screen says what is lined up to go out, and when',
    await js(`(() => { const n = document.querySelector('.today-lineup');
      const t = n ? n.textContent.split(/[ \\n\\t]+/).join(' ') : '';
      return /Lined up: 1 post, the next at [0-9]{1,2}:[0-9]{2} ?(am|pm)/.test(t)
        && /None of these has been posted yet/.test(t) && /one every half hour/.test(t); })()`),
    await js(`document.querySelector('.today-lineup')?.textContent`));
  ok('where it would wait, there is a way to post it this minute',
    await js(`(() => { const n = ${rows}[0].querySelector('.today-whennote');
      if (!n) return false;
      if (/straight away/.test(n.textContent)) return true;       // a good time in India right now
      const a = n.querySelector('a[data-approve]');
      return !!a && decodeURIComponent(a.href).includes('title=/approve ${offered[0].id} now'); })()`));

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
  page.close();
} finally {
  await closeChrome(chrome);
  server.close();
  if (heldBefore != null) writeFileSync(HELD_FILE, heldBefore);
  if (todayBefore != null) writeFileSync(TODAY_FILE, todayBefore);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
