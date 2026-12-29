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
const TOKEN = 'ACCOUNT-TOKEN-0123456789', PAGE = 'PAGE-TOKEN-0123456789', THREADS = 'THREADS-TOKEN-0123456789';
const FBKEY = 'FACEBOOK-KEY-0123456789';

function publish(kind, posts, { threads = false, threadsUser = '', fb = false, out = [] } = {}) {
  writeFileSync(join(ROOT, W, 'out.json'), JSON.stringify({ posted: out }));
  const log = join(ROOT, W, 'meta.log'), receipt = `${W}/published.json`;
  rmSync(log, { force: true }); rmSync(join(ROOT, receipt), { force: true });
  writeFileSync(join(ROOT, W, 'plan.json'), JSON.stringify({ posts }));
  const r = spawnSync(process.execPath, ['--import', './automation/fixtures/fake-meta.mjs', 'automation/publish.mjs',
    '--plan', `${W}/plan.json`, '--record', receipt], { cwd: ROOT, encoding: 'utf8',
    env: { ...process.env, IG_USER_ID: 'IGUSER', IG_ACCESS_TOKEN: TOKEN, FAKE_META: kind, FAKE_META_LOG: log,
      DV_ASK_AGAIN_MS: '5', OUT_ALREADY: `${W}/out.json`, THREADS_ACCESS_TOKEN: threads ? THREADS : '', THREADS_USER_ID: threadsUser, FB_ACCESS_TOKEN: fb ? FBKEY : '' } });
  const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
  let receipts = []; try { receipts = JSON.parse(readFileSync(join(ROOT, receipt), 'utf8')); } catch { /* none */ }
  return { status: r.status, out: `${r.stdout}\n${r.stderr}`, calls, receipts };
}
const at = (calls, path) => calls.findIndex(c => c.path === path);
const toPage = calls => calls.filter(c => c.path.startsWith('page1'));
const toThreads = calls => calls.filter(c => c.path.startsWith('threads:'));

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

/* The Page has a key of its own (2026-12-11). The owner's Instagram key sees
   no Page and was not to be touched: a second key, made for the Page alone,
   is what finds it and posts to it — and the Instagram key is never asked
   about a Page again. */
{
  const r = publish('ownpage', [cards], { fb: true });
  const lookups = r.calls.filter(c => ['debug_token', 'me', 'me/accounts'].includes(c.path));
  ok('with a key of its own, the Page is found by that key and the post goes there after Instagram',
    r.status === 0 && r.receipts.length === 1 && r.receipts[0].mediaId === 'media1' && toPage(r.calls).length > 0
    && at(r.calls, 'IGUSER/media_publish') < r.calls.findIndex(c => c.path.startsWith('page1'))
    && !!r.receipts[0].facebook?.id, r.out.slice(-300));
  ok('the Instagram key is not asked about a Page, and Instagram is not posted to with the Page’s',
    lookups.length > 0 && lookups.every(c => c.who === 'fbkey')
    && r.calls.filter(c => c.path.startsWith('IGUSER')).every(c => c.who === 'account'),
    lookups.map(c => `${c.path}:${c.who}`).join(' '));
  ok('and neither key is printed', !r.out.includes(FBKEY) && !r.out.includes(TOKEN) && !r.out.includes(PAGE));
  const none = publish('ownpage', [cards]);
  ok('without that key the Instagram post goes out as ever and nothing is asked of the Page',
    none.status === 0 && none.receipts.length === 1 && toPage(none.calls).length === 0 && /Facebook: not posted there/.test(none.out));
}

/* Instagram's own error at the last step (2026-12-23): what happened is asked, never guessed. */
{
  const sends = r => r.calls.filter(c => c.path === 'IGUSER/media_publish').length;
  const ghost = publish('igghost', [reel], { threads: true });
  ok('published by Instagram with an error for an answer: found, written down, sent once, and on to the Page and Threads', ghost.status === 0 && sends(ghost) === 1
    && ghost.receipts.length === 1 && ghost.receipts[0].mediaId === 'media1' && toPage(ghost.calls).length > 0 && toThreads(ghost.calls).length > 0, ghost.out.slice(-400));
  const again = publish('igagain', [cards]);
  ok('not published: the same one is sent again, and goes out once', again.status === 0 && sends(again) === 2 && again.receipts.length === 1
    && new Set(again.calls.filter(c => c.path === 'IGUSER/media').map(c => c.path)).size === 1, again.out.slice(-400));
  const down = publish('igdown', [cards]);
  ok('and one that never goes is given up after three, with nothing written down', down.status !== 0 && sends(down) === 3 && !down.receipts.length && !toPage(down.calls).length, down.out.slice(-300));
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
  ok('the Page is given the Reel’s cover with the film, once', film.keys.includes('thumb') && r.calls.filter(c => c.path === 'page1/videos').length === 1);
  // "alright 6 for facebook" (the owner, 29 December 2026)
  const six = n => Array.from({ length: n }, () => ({ kind: 'video', fbId: '1', posted: new Date().toISOString() })), seventh = publish('user', [reel], { threads: true, out: six(6) });
  ok('the seventh Reel of the Page\'s day goes to Instagram and Threads, and not there; the sixth goes everywhere; and holding it back is no failure', seventh.status === 0 && toPage(seventh.calls).length === 0 && seventh.receipts[0]?.mediaId === 'media1'
    && toThreads(seventh.calls).length > 0 && !seventh.receipts[0].facebookError && /its 6 Reels of the day are out/.test(seventh.out) && toPage(publish('user', [reel], { out: six(5) }).calls).some(c => c.path === 'page1/videos'), seventh.out.slice(-300));
  const no = publish('nothumb', [reel]), asked = no.calls.filter(c => c.path === 'page1/videos');
  ok('if the Page will not take the cover, the film goes without it — one film, not two', no.status === 0 && asked.length === 2
    && asked[0].keys.includes('thumb') && !asked[1].keys.includes('thumb') && !!no.receipts[0].facebook?.id, no.out.slice(-300));
  const say = p => publish('user', [p], { threads: true }).calls.find(c => c.path === 'threads:TH1/threads' && c.type === 'VIDEO');
  ok('a voice made by a model is said on Threads too, and only then', say({ ...reel, ai: true })?.ai === 'true' && say(reel)?.ai === undefined);
  const s = publish('user', [story]);
  ok('Stories are not put on Facebook yet, and say nothing false about it', s.status === 0 && toPage(s.calls).length === 0);
}

/* ── Threads: its own key, after Instagram and the Page, never instead ── */
{
  const r = publish('user', [cards]);
  ok('with no key for Threads, nothing is asked of it, and that is said once', r.status === 0 && toThreads(r.calls).length === 0
    && (r.out.match(/Threads: not set up/g) || []).length === 1 && !r.receipts[0].threads && !r.receipts[0].threadsError);
  const two = publish('user', [cards, { ...cards, id: 'india-2' }]);
  ok('…once in a run, not for every post', two.status === 0 && two.receipts.length === 2 && (two.out.match(/Threads: not set up/g) || []).length === 1);
}
{
  const r = publish('user', [cards], { threads: true });
  const first = r.calls.findIndex(c => c.path.startsWith('threads:'));
  ok('with a key, the cards go to Threads after Instagram and after the Page', r.status === 0 && first > at(r.calls, 'IGUSER/media_publish')
    && first > at(r.calls, 'media1') && first > at(r.calls, 'page1/feed'), r.out.slice(-400));
  const items = r.calls.filter(c => c.path === 'threads:TH1/threads' && c.item === 'true');
  const whole = r.calls.find(c => c.path === 'threads:TH1/threads' && c.type === 'CAROUSEL');
  const publishIt = r.calls.find(c => c.path === 'threads:TH1/threads_publish');
  const kids = whole ? whole.children.split(',') : [];
  ok('each card is sent with its description, and the post is the cards together under the caption’s own words',
    items.length === 2 && items[0].alt === 'The headline on a card.' && items[1].alt === 'Two lines of the report.' && items.every(c => c.type === 'IMAGE' && !c.text)
    && kids.length === 2 && kids.every(id => /^tc\d+$/.test(id)) && kids[0] !== kids[1]
    && whole.text === 'Bridge gives way in Morbi, 12 dead\n\nFollow @dailyvolex for more stories like this, hour by hour.'
    && !!publishIt && /^tc\d+$/.test(publishIt.creation) && !kids.includes(publishIt.creation), JSON.stringify(whole || null).slice(0, 300));
  ok('the line of hashtags is left off: Threads takes one topic, and they are not it', !!whole && !/#/.test(whole.text));
  ok('Threads is asked in its own key’s name, and Instagram’s key never goes there',
    toThreads(r.calls).length > 0 && toThreads(r.calls).every(c => c.who === 'threads') && r.calls.filter(c => !c.path.startsWith('threads:')).every(c => c.who !== 'threads'));
  ok('where it is on Threads is written beside Instagram’s receipt', r.receipts[0].threads?.id === 'thpost1'
    && r.receipts[0].threads.permalink === 'https://www.threads.net/@dailyvolex/post/AAA' && r.receipts[0].mediaId === 'media1' && r.receipts[0].facebook?.id === 'page1_post1');
  ok('no credential is printed, Threads’ included', !r.out.includes(TOKEN) && !r.out.includes(PAGE) && !r.out.includes(THREADS) && !JSON.stringify(r.receipts).includes(THREADS));
  const named = publish('user', [cards], { threads: true, threadsUser: 'TH1' });
  ok('given the account’s number, it does not ask whose key it is', named.status === 0 && named.receipts[0].threads?.id === 'thpost1'
    && !named.calls.some(c => c.path === 'threads:me'));
}
{
  const r = publish('thfails', [cards], { threads: true });
  ok('if Threads refuses, the Instagram post, the Page’s and the receipt stand, and the run does not fail',
    r.status === 0 && r.receipts.length === 1 && r.receipts[0].mediaId === 'media1' && r.receipts[0].facebook?.id === 'page1_post1' && !r.receipts[0].threads
    && /not a tester/.test(r.receipts[0].threadsError || '') && /Threads: this one did not go there/.test(r.out) && /not affected/.test(r.out), r.out.slice(-400));
  ok('and what Threads said back is printed without the key it quoted', !r.out.includes(THREADS) && !JSON.stringify(r.receipts).includes(THREADS) && /access_token=\*\*\*/.test(r.out));
  const nobody = publish('thnobody', [cards, { ...cards, id: 'india-2' }], { threads: true });
  ok('a key Threads does not know is said once, and both posts go to Instagram', nobody.status === 0 && nobody.receipts.length === 2
    && (nobody.out.match(/Threads: this one did not go there/g) || []).length === 1 && toThreads(nobody.calls).length === 1 && !nobody.out.includes(THREADS));
}
{
  const r = publish('thslow', [cards], { threads: true });
  const asks = r.calls.filter(c => /^threads:tc\d+$/.test(c.path));
  const whole = r.calls.findIndex(c => c.path === 'threads:TH1/threads' && c.type === 'CAROUSEL');
  const kids = (r.calls[whole]?.children || '').split(',');
  ok('a picture Threads is still working on is asked about again, and then published', r.status === 0
    && asks.filter(c => c.path === `threads:${kids[0]}`).length === 2
    && r.receipts[0].threads?.id === 'thpost1' && r.calls.findIndex(c => c.path === 'threads:TH1/threads_publish') > r.calls.lastIndexOf(asks[asks.length - 1]), r.out.slice(-300));
  /* 2026-12-12: the first post to Threads was refused because the cards
     were put together before each picture was finished. */
  ok('every picture is finished before the cards are put together', whole > 0
    && kids.every(k => r.calls.slice(0, whole).some(c => c.path === `threads:${k}`)));
}
{
  const r = publish('igfails', [cards], { threads: true });
  ok('if Instagram refuses, nothing goes to Threads instead', r.status !== 0 && r.receipts.length === 0 && toThreads(r.calls).length === 0);
  const film = publish('user', [reel], { threads: true });
  const made = film.calls.find(c => c.path === 'threads:TH1/threads');
  ok('a Reel goes to Threads as a video, with the words, from the address that serves it as one',
    film.status === 0 && !!made && made.type === 'VIDEO' && /github\.io\/r\/data\/editions\/x\/india\/1\/clip\.mp4$/.test(made.file || '')
    && /Bridge gives way/.test(made.text || '') && film.receipts[0].threads?.id === 'thpost1', film.out.slice(-300));
  const s = publish('user', [story], { threads: true });
  ok('the round-up’s Stories are not put on Threads, which has none', s.status === 0 && toThreads(s.calls).length === 0);
}

{
  const busy = publish('filebusy', [reel]), gone = publish('filegone', [reel]);
  ok('a film whose host is busy for a moment is looked for again, and goes out', busy.status === 0 && busy.receipts.length === 1 && /looking again \(2 of/.test(busy.out), busy.out.slice(-300));
  ok('…and one that is not there at all does not', gone.status !== 0 && gone.receipts.length === 0 && /not publicly reachable/.test(gone.out) && at(gone.calls, 'IGUSER/media') < 0, gone.out.slice(-300));
}

rmSync(join(ROOT, W), { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
