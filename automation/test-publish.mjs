#!/usr/bin/env node
/* The publisher, against a Meta that is not Meta (fixtures/fake-meta.mjs).
 *
 * What is being held to: a post goes to Instagram as it always did; then,
 * and only then, to the Facebook Page linked to the account; whatever the
 * Page does, the Instagram post and its receipt stand; and no credential
 * is printed.
 *
 *   node automation/test-publish.mjs
 */

import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { passed++; console.log(`PASS  ${name}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? `  [${detail}]` : ''}`); }
};

const W = 'work/test-publish';
mkdirSync(join(ROOT, W), { recursive: true });
writeFileSync(join(ROOT, W, 'caption.txt'), 'Bridge gives way in Morbi, 12 dead\n\nFollow @dailyvolex for more stories like this, hour by hour.\n\n#dailyvolex #news\n');
writeFileSync(join(ROOT, W, 'alt.json'), JSON.stringify(['The headline on a card.', 'Two lines of the report.']));
const RAW = 'https://raw.githubusercontent.com/o/r/' + 'a'.repeat(40) + '/data/editions/x/india/1';
const cards = { id: 'india-1', kind: 'carousel', section: 'india', label: 'Bridge gives way in Morbi, 12 dead',
  caption: `${W}/caption.txt`, alts: `${W}/alt.json`, urls: [`${RAW}/slide-1.jpg`, `${RAW}/slide-2.jpg`] };
const reel = { id: 'india-1-clip', kind: 'video', of: 'india-1', section: 'india', label: 'Bridge gives way in Morbi, 12 dead (reel)',
  caption: `${W}/caption.txt`, alts: '', urls: [`${RAW}/clip.mp4`], cover: `${RAW}/clip-cover.jpg` };
const story = { id: 'roundup-stories', kind: 'carousel', as: 'story', section: 'roundup', label: 'Today', digest: true,
  caption: `${W}/caption.txt`, alts: '', urls: [`${RAW}/slide-1.jpg`] };
const TOKEN = 'ACCOUNT-TOKEN-0123456789', PAGE = 'PAGE-TOKEN-0123456789';

function publish(kind, posts) {
  const log = join(ROOT, W, 'meta.log'), receipt = `${W}/published.json`;
  rmSync(log, { force: true }); rmSync(join(ROOT, receipt), { force: true });
  writeFileSync(join(ROOT, W, 'plan.json'), JSON.stringify({ posts }));
  const r = spawnSync(process.execPath, ['--import', './automation/fixtures/fake-meta.mjs', 'automation/publish.mjs',
    '--plan', `${W}/plan.json`, '--record', receipt], { cwd: ROOT, encoding: 'utf8',
    env: { ...process.env, IG_USER_ID: 'IGUSER', IG_ACCESS_TOKEN: TOKEN, FAKE_META: kind, FAKE_META_LOG: log } });
  const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
  let receipts = []; try { receipts = JSON.parse(readFileSync(join(ROOT, receipt), 'utf8')); } catch { /* none */ }
  return { status: r.status, out: `${r.stdout}\n${r.stderr}`, calls, receipts };
}
const at = (calls, path) => calls.findIndex(c => c.path === path);
const toPage = calls => calls.filter(c => c.path.startsWith('page1'));

/* A person's credential that may post to the Page. */
{
  const r = publish('user', [cards]);
  ok('the cards go to Instagram, and the receipt says so', r.status === 0 && r.receipts.length === 1 && r.receipts[0].mediaId === 'media1'
    && r.receipts[0].permalink === 'https://www.instagram.com/p/AAA/' && r.receipts[0].post === 'india-1', r.out.slice(-300));
  ok('then, and only then, to the Facebook Page', at(r.calls, 'IGUSER/media_publish') >= 0 && toPage(r.calls).length > 0
    && r.calls.findIndex(c => c.path.startsWith('page1')) > at(r.calls, 'IGUSER/media_publish')
    && r.calls.findIndex(c => c.path.startsWith('page1')) > at(r.calls, 'media1'));
  const photos = r.calls.filter(c => c.path === 'page1/photos'), feed = r.calls.find(c => c.path === 'page1/feed');
  ok('each card is sent with its description and held back, and the post is the cards together under the caption',
    photos.length === 2 && photos.every(p => p.published === 'false') && photos[0].alt === 'The headline on a card.' && photos[1].alt === 'Two lines of the report.'
    && !!feed && feed.keys.includes('attached_media[0]') && feed.keys.includes('attached_media[1]') && /Bridge gives way/.test(feed.message));
  ok('the Page is posted to in its own name, Instagram in the account’s',
    toPage(r.calls).every(c => c.who === 'page') && r.calls.filter(c => c.path.startsWith('IGUSER')).every(c => c.who === 'account'));
  ok('on the Page the channel is named in words: an Instagram name is not a name there',
    /Follow DailyVolex for more/.test(feed.message) && !/@dailyvolex/.test(feed.message));
  ok('where it is on Facebook is written beside Instagram’s receipt', r.receipts[0].facebook?.id === 'page1_post1'
    && r.receipts[0].facebook.permalink === 'https://www.facebook.com/dailyvolex/posts/1');
  ok('no credential is printed', !r.out.includes(TOKEN) && !r.out.includes(PAGE));
}

/* A Page's own credential: it cannot ask what it is, and is used as it is. */
{
  const r = publish('page', [cards]);
  ok('a Page’s own credential posts to its Page as itself', r.status === 0 && r.receipts[0]?.facebook?.id === 'page1_post1'
    && toPage(r.calls).length === 4 && toPage(r.calls).every(c => c.who === 'account'), r.out.slice(-300));
}

/* The Page refuses. */
{
  const r = publish('fbfails', [cards]);
  ok('if the Page refuses, the Instagram post and its receipt stand, and the run does not fail',
    r.status === 0 && r.receipts.length === 1 && r.receipts[0].mediaId === 'media1' && !r.receipts[0].facebook
    && /Permissions error/.test(r.receipts[0].facebookError || '') && /did not go there/.test(r.out) && /not affected/.test(r.out), r.out.slice(-300));
  ok('and what Meta said back is printed without the credential it quoted', !r.out.includes(TOKEN) && !r.out.includes(PAGE)
    && !JSON.stringify(r.receipts).includes(PAGE) && /access_token=\*\*\*/.test(r.out));
}

/* No Page to be seen: said once, Instagram as ever. */
{
  const r = publish('nopage', [cards, { ...cards, id: 'india-2' }]);
  ok('with no Page to be seen, both posts go to Instagram and nothing is asked of a Page',
    r.status === 0 && r.receipts.length === 2 && toPage(r.calls).length === 0 && !r.receipts.some(x => x.facebook));
  ok('and that is said once, not for every post', (r.out.match(/Facebook: not posted there/g) || []).length === 1);
}

/* Instagram refuses: nothing goes to Facebook instead. */
{
  const r = publish('igfails', [cards]);
  ok('if Instagram refuses, nothing goes to Facebook instead, and the run fails as it did',
    r.status !== 0 && r.receipts.length === 0 && toPage(r.calls).length === 0 && !r.calls.some(c => c.path === 'me/accounts'));
}

/* A Reel made from a clip, and the round-up's Stories. */
{
  const r = publish('user', [reel]);
  const film = r.calls.find(c => c.path === 'page1/videos');
  ok('a Reel goes to the Page as a film, with the caption, from the address that serves it as one',
    r.status === 0 && r.receipts[0]?.mediaId === 'media1' && !!film && film.who === 'page' && /Bridge gives way/.test(film.message || '')
    && /github\.io\/r\/data\/editions\/x\/india\/1\/clip\.mp4$/.test(film.file || '') && r.receipts[0].facebook?.permalink === 'https://www.facebook.com/dailyvolex/videos/1/',
    r.out.slice(-300));
  const s = publish('user', [story]);
  ok('Stories are not put on Facebook yet, and say nothing false about it', s.status === 0 && toPage(s.calls).length === 0);
}

rmSync(join(ROOT, W), { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
