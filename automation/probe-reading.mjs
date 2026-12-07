#!/usr/bin/env node
/* What does reading the articles actually get, today, from here?
 *
 * The reader (lib/reading.mjs, lib/articletext.mjs) is tested on pages kept
 * in the repository, and no newsroom's real page is one of them: the place
 * these run from cannot reach a news site. Whether a given outlet lets its
 * article be read, declares its text, and yields sentences fit for a card
 * is only known on the day, from a machine that can ask.
 *
 * This asks. It reads the feeds as a build does, takes the stories most
 * newsrooms are carrying, reads their articles, and prints each second card
 * as it would be without the article and with it — and then the totals, and
 * which newsrooms could not be read and why.
 *
 * It writes nothing and offers nothing: no edition, no record of what was
 * offered, no card. Touch .github/probe-reading-now and push.
 *
 *   node automation/probe-reading.mjs [--most 40] [--hours 12] [--fixtures]
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { fetchAll, parseFeed } from './lib/rss.mjs';
import { rankEligible } from './lib/select.mjs';
import { makeHeadline } from './lib/headline.mjs';
import { whoToRead, secondCardFor } from './lib/secondcard.mjs';
import { readStories, readingReport, pagesFromFixtures } from './lib/reading.mjs';
import { marksFor } from './lib/detail.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const MOST = Math.max(1, parseInt(arg('most', '40'), 10) || 40);
const HOURS = Math.max(1, parseFloat(arg('hours', '12')) || 12);

/* --page <address> [--find "<words>"]: one page, taken apart. For when a
   line on a card should not have been there and the question is what the
   page had round it: every paragraph the reader found, what it was inside,
   and — for those with the words in — the markup itself. */
if (arg('page', '')) {
  const { fetchPage } = await import('./lib/pages.mjs');
  const { paragraphsOf, declared, articleFrom } = await import('./lib/articletext.mjs');
  const url = arg('page', ''), find = arg('find', '').toLowerCase();
  const page = await fetchPage(url);
  console.log(`${url}\n  ${page.ok ? `read, ${page.html.length} characters` : `not read: ${page.error}`}`);
  if (page.ok) {
    const ld = declared(page.html);
    console.log(`  declares its text: ${ld.body ? `${ld.body.length} characters` : 'no'}${ld.live ? ' · live' : ''}`);
    const at = find && ld.body ? ld.body.toLowerCase().indexOf(find) : -1;
    if (at >= 0) console.log(`  in the declared text: …${JSON.stringify(ld.body.slice(Math.max(0, at - 200), at + find.length + 200))}…`);
    for (const p of paragraphsOf(page.html)) {
      const hit = find && p.text.toLowerCase().includes(find);
      if (find && !hit) continue;
      console.log(`  ${p.furniture ? '✗' : ' '} [${p.path}] ${p.text.slice(0, 300)}`);
      console.log(`      markup: ${JSON.stringify(page.html.slice(page.html.toLowerCase().indexOf(p.text.slice(0, 25).toLowerCase()) - 300).slice(0, 700))}`);
    }
    const a = articleFrom(page.html, { title: arg('title', ''), url: page.url });
    console.log(`  as an article: ${a.from || 'none'}${a.why ? ` (${a.why})` : ''}, ${a.paragraphs.length} paragraphs`);
  }
  process.exit(0);
}

const { feeds } = JSON.parse(await readFile(join(HERE, 'feeds.json'), 'utf8'));
/* --fixtures: the saved feeds and the saved pages, so that this script is
   itself checked where there is no network (automation/test.mjs runs it). */
const FIXTURES = process.argv.includes('--fixtures');
const items = [];
if (FIXTURES) {
  for (const feed of feeds) {
    try { items.push(...parseFeed(await readFile(join(HERE, 'fixtures', `${feed.id}.xml`), 'utf8'), feed)); }
    catch { /* a feed with no fixture */ }
  }
  // Saved with the dates they were written on: made recent, as a build does.
  const shift = Date.now() - Math.max(...items.map(i => i.published || 0)) - 30 * 60000;
  for (const i of items) if (i.published) i.published += shift;
} else {
  items.push(...(await fetchAll(feeds)).flatMap(r => r.items));
}
console.log(`read ${items.length} items from ${feeds.length} feeds`);

/* What the rule "enough in common" changes, on today's news: every pair of
   headlines that were one story without it and are two with it. Read them:
   each should be two stories. (lib/select.mjs, enoughInCommon.) */
{
  const { cluster, enoughInCommon, similarity } = await import('./lib/select.mjs');
  const fresh = items.filter(i => i.published && Date.now() - i.published < HOURS * 3600000);
  const many = cs => cs.filter(c => new Set(c.items.map(i => i.source)).size >= 2).length;
  const loose = cluster(fresh, 0.5, { loose: true }), strict = cluster(fresh);
  console.log(`── same story? ── ${fresh.length} headlines: ${loose.length} stories without the rule (${many(loose)} with two newsrooms), ${strict.length} with it (${many(strict)})`);
  let shown = 0;
  for (const c of loose) {
    const lead = c.items[0].title;
    for (const i of c.items.slice(1)) {
      if (similarity(i.title, lead) >= 0.75 || enoughInCommon(i.title, lead)) continue;
      if (shown++ < 60) console.log(`   ≠  ${lead}\n      ${i.title}`);
    }
  }
  console.log(`   ${shown} pairs parted\n`);
}

// The stories a build would be choosing among: carried by two newsrooms or
// more, most important first.
const clusters = rankEligible(items, { now: Date.now(), maxAgeHours: HOURS })
  .filter(c => (c.sources || 0) >= 2 && c.lead?.title).slice(0, MOST);
console.log(`${clusters.length} stories carried by two newsrooms or more in the last ${HOURS} hours\n`);

const t0 = Date.now();
const results = await readStories(clusters.map((c, i) => ({ key: i, tries: whoToRead(c) })),
  { trace: true, ...(FIXTURES ? { fetchImpl: await pagesFromFixtures(join(HERE, 'fixtures', 'pages')) } : {}) });
const seconds = ((Date.now() - t0) / 1000).toFixed(1);

const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return '?'; } };
let before1 = 0, beforeMore = 0, after1 = 0, afterMore = 0, changed = 0, moreCards = 0;
const refused = {}, readBy = {}, how = {};

clusters.forEach((c, i) => {
  const headline = makeHeadline(c.lead.title).display;
  const r = results.get(i);
  const without = secondCardFor({ ...c, article: null }, headline);
  const withIt = secondCardFor({ ...c, article: r?.article || null }, headline);
  if (without.summary) before1++;
  if (without.details.length > 1) beforeMore++;
  if (withIt.summary) after1++;
  if (withIt.details.length > 1) afterMore++;
  const differs = withIt.details.join('\n') !== without.details.join('\n');
  if (differs) changed++;
  if (r?.article) {
    readBy[hostOf(r.article.link)] = (readBy[hostOf(r.article.link)] || 0) + 1;
    how[r.article.from] = (how[r.article.from] || 0) + 1;
  }
  for (const t of r?.tried || []) {
    const key = `${hostOf(t.link)} — ${t.why}`;
    refused[key] = (refused[key] || 0) + 1;
  }

  console.log(`${String(i + 1).padStart(2)}. ${headline}`);
  console.log(`    ${c.sources} newsrooms · article: ${r?.article ? `${hostOf(r.article.link)} (${r.article.from})` : 'not read'}`
    + `${(r?.tried || []).length ? ` · passed over: ${r.tried.map(t => `${hostOf(t.link)}: ${t.why}`).join('; ')}` : ''}`);
  if (!differs) {
    console.log(`    unchanged — ${without.details.length} line(s)`);
    for (const l of without.details) console.log(`      · ${l}`);
  } else {
    console.log(`    before — ${without.details.length} line(s)${without.details.length ? '' : ': no second card'}`);
    for (const l of without.details) console.log(`      · ${l}`);
    console.log(`    after — ${withIt.details.length} line(s), first from the ${withIt.summaryFrom}`
      + `, ${withIt.details.join(' ').length} characters`
      + `${marksFor(withIt.details).length ? `, picked out: ${marksFor(withIt.details).join(' | ')}` : ''}`);
    for (const l of withIt.details) console.log(`      + ${l}`);
  }
  // The card after the second, which every story is now built with.
  for (const card of withIt.more || []) {
    console.log(`    more — ${card.length} line(s), ${card.join(' ').length} characters`);
    for (const l of card) console.log(`      » ${l}`);
    moreCards++;
  }
  // Where nothing but layout said which paragraphs were the article: what
  // each one was inside, so that a caption that got through can be named.
  for (const t of r?.article?.trace || [])
    console.log(`      ${t.furniture ? '✗' : ' '} ${t.headed ? '§ ' : ''}[${t.path}] ${t.text}`);
  console.log('');
});

const report = readingReport(results);
const n = clusters.length;
const lines = [
  `articles read: ${report.read} of ${n} stories, in ${seconds}s`,
  `stories with a second card: ${before1} before, ${after1} after`,
  `second cards with more than one line: ${beforeMore} before, ${afterMore} after`,
  `second cards changed by reading: ${changed}`,
  `stories with a card after the second: ${moreCards}`,
  `how the article was found: ${Object.entries(how).map(([k, v]) => `${v} × ${k}`).join(', ') || 'none'}`,
];
console.log('── totals ──');
for (const l of lines) console.log(l);
console.log('\n── read from ──');
for (const [h, v] of Object.entries(readBy).sort((a, b) => b[1] - a[1])) console.log(`${String(v).padStart(3)}  ${h}`);
console.log('\n── passed over ──');
for (const [k, v] of Object.entries(refused).sort((a, b) => b[1] - a[1])) console.log(`${String(v).padStart(3)}  ${k}`);

// Where it can be read without opening the log.
for (const l of lines.slice(0, 3)) console.log(`::notice::${l}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  const { appendFile } = await import('node:fs/promises');
  await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.map(l => `- ${l}`).join('\n') + '\n');
}
