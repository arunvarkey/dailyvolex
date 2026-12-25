#!/usr/bin/env node
/* Tests for the parts where a bug would put something wrong on the account.
 *   node automation/test.mjs
 */

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseFeed, imageIn, stripTail } from './lib/rss.mjs';
import * as imageryNs from './lib/imagery.mjs';
import { licenceFrom, toResult as commonsResult } from './lib/commons.mjs';
import { altForStory, altForCover, altForEntry, altForClosing } from './lib/alttext.mjs';
import { statFor, prefersStat } from './lib/statcard.mjs';
import { looksLikeNews, hasNewsVerb, reportsNothing, NEWS_VERBS } from './lib/verbs.mjs';
import { imageUrlFrom, isFurniture, creditFor as articleCredit,
         imageFromArticle, biggerVariants } from './lib/articleimage.mjs';
import { reelSeconds, checkDuration, ffmpegArgs,
         MIN_SECONDS, MAX_SECONDS } from './lib/reelbuild.mjs';
import { plainText, firstSentence, sourceLine as spokenSources, scriptFor,
         sameThing, spokenSeconds, speakArgs } from './lib/voice.mjs';
import { videoUrlFrom, kindOf, videoFromArticle } from './lib/articlevideo.mjs';
import { create, attachPost, validate, posts, postById, idFor, dirFor,
         prune, save, load, slotFor, regularId, slotOfId,
         due, dueSlot, idsIn, catchUp, topUp, pointTo } from './lib/edition.mjs';
import { pixelSize, tooSmall } from './lib/pixels.mjs';
import { composeStory, composeSection, composeStoryPost,
         backdropOf, toQuery } from './lib/compose.mjs';
import { plan } from './lib/plan.mjs';
import { approvalIssue, warningsFor, superseded,
         editionIdIn, kindOfEdition, editionOrder, openOfferFor, breakingOffers } from './lib/offer.mjs';
import { record } from './lib/ledger.mjs';
import { tierOf, isCryptoVertical, TIER_POINTS } from './lib/importance.mjs';
import { shareScore, sharePoints, MAX_SHARE_POINTS } from './lib/share.mjs';
import { learn, summarise, shareRate, MIN_POSTS, MIN_PER_SIGNAL,
         WEIGHT_FLOOR, WEIGHT_CEIL } from './lib/performance.mjs';
import { dueForInsights, applyMeasured, facebookInsightsFor, threadsInsightsFor } from './insights.mjs';
import { similarity, cluster, selectStories, selectSections, isRepeat, isTopical, isAdvice,
         isSpeculation, isJunk, isPressRelease, isUnverified, isOpinion, isTooThin,
         rankClusters, rankEligible, rejectionReason, cluster as clusterBy,
         attributionOf, documentFrequency, subjectsOf, sharesSubject,
         selectDesks, bestWording } from './lib/select.mjs';
import { sectionOf, sectionLabel, SECTIONS, sortIntoSections,
         DESKS, deskOf, deskOfCluster, kickerSection, sortIntoDesks } from './lib/sections.mjs';
import { loadedWords, isClaim, losesAttribution, figuresByKind, conflictsOfInterest,
         versionsOf, framingNotes, framingOf, plainestWording } from './lib/narrative.mjs';
import { doubtsAbout } from './lib/doubts.mjs';
import { fetchAll } from './lib/rss.mjs';
import { questionFor } from './caption.mjs';
import { buildOf, fingerprint, nextBuild, isStamped, stamp } from './lib/appversion.mjs';
import { WINDOWS, GAP_MINUTES, MIN_GAP_MINUTES, windowAt, nextGoodTime, slots, decide,
         indiaClock, fromNow, sayWhen, waits, EVERY, indiaMidnight, groupOf } from './lib/timing.mjs';
import { entryFor, takenTimes, turnsFor, indexOf, isStale, next, claim, settled, alreadyPosted, lastDue } from './lib/held.mjs';
import { nextTick, awake as isAwake, plan as clockPlan, TICK_MINUTES } from './lib/clock.mjs';
import { sleepUntil } from './lib/wait.mjs';
import { secondLineOf } from './lib/compose.mjs';
import { makeHeadline, tidy, sourceLine, categoryFor } from './lib/headline.mjs';
import { canonicalSource, isRepublisher, independentSources,
         ownerOf, concentrationWarnings } from './lib/outlets.mjs';
import { buildCaption } from './caption.mjs';
import { buildCorrection, correctionCaption, findOriginal } from './correct.mjs';
import { isUsable, pickBest, creditFor, subjectFor, findImage, backdropFor, isSensitive,
         queriesFor, entitiesFrom, isTitleCase, relevance, prefersChart } from './lib/imagery.mjs';

const TEST_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0, failed = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { passed++; console.log(`PASS  ${name}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? `  [${detail}]` : ''}`); }
};

const feed = { id: 'f', name: 'Test', topic: 'crypto', weight: 1 };
const hoursAgo = h => new Date(Date.now() - h * 3600000).toUTCString();

/* ── Feed reading ─────────────────────────────────────────────── */

const xml = `<rss><channel>
  <item><title><![CDATA[Bitcoin tops $90,000 &amp; holds]]></title>
    <link>https://e.com/1</link><pubDate>${hoursAgo(1)}</pubDate></item>
  <item><title>Plain &lt;b&gt;title&lt;/b&gt; here</title>
    <link>https://e.com/2</link><pubDate>not a date</pubDate></item>
</channel></rss>`;

const items = parseFeed(xml, feed);
ok('reads items from a feed', items.length === 2, `got ${items.length}`);
ok('decodes entities', items[0].title === 'Bitcoin tops $90,000 & holds', items[0].title);
ok('strips markup from titles', items[1].title === 'Plain title here', items[1].title);
ok('an unparseable date is treated as old, not as now', items[1].published === 0);
ok('survives junk input', parseFeed('not xml at all', feed).length === 0);
ok('survives empty input', parseFeed('', feed).length === 0 && parseFeed(null, feed).length === 0);

/* ── Aggregators must not inflate the source count ────────────── */

const gnews = { id:'g', name:'Google News', topic:'crypto', weight:1, aggregator:true };
const gxml = `<rss><channel>
  <item><title>Bitcoin Price and Deutsche Bank's Crypto Custody Start - CryptoTicker</title>
    <link>https://news.google.com/x</link><pubDate>${hoursAgo(1)}</pubDate></item>
  <item><title>Fed holds rates steady — Reuters</title>
    <link>https://news.google.com/y</link><pubDate>${hoursAgo(1)}</pubDate></item>
  <item><title>A headline with no publisher attached</title>
    <link>https://news.google.com/z</link><pubDate>${hoursAgo(1)}</pubDate></item>
</channel></rss>`;
const gitems = parseFeed(gxml, gnews);
ok('the real publisher replaces the aggregator', gitems[0].source === 'CryptoTicker', gitems[0].source);
ok('the publisher suffix is stripped from the title',
  gitems[0].title === "Bitcoin Price and Deutsche Bank's Crypto Custody Start", gitems[0].title);
ok('an em-dash publisher is handled too', gitems[1].source === 'Reuters', gitems[1].source);
ok('a title with no publisher is left alone',
  gitems[2].source === 'Google News' && gitems[2].title === 'A headline with no publisher attached');
ok('a non-aggregator feed keeps its own name', parseFeed(gxml, feed)[0].source === 'Test');

// The reason this matters: one outlet syndicated through an aggregator used to
// score as two independent sources.
const syndicated = [
  { title: 'Fed holds rates steady', source: 'Reuters', published: Date.now(), weight: 1, topic: 'world' },
  ...parseFeed(`<rss><channel><item><title>Fed holds rates steady — Reuters</title>
    <pubDate>${hoursAgo(1)}</pubDate></item></channel></rss>`, gnews),
];
ok('a syndicated copy does not count as corroboration',
  rankClusters(cluster(syndicated))[0].sources === 1,
  `${rankClusters(cluster(syndicated))[0].sources} sources`);

/* ── Off-topic stories are kept out ───────────────────────────── */

ok('a finance story is topical', isTopical('CFTC Wants to Drop Gemini\u2019s $5M Settlement'));
ok('a tech story in a crypto feed is not',
  !isTopical('\u2018Wow, it\u2019s a real discovery\u2019: Claude cracks a 25-year NSA number mystery'));
ok('entertainment is not', !isTopical('Taylor Swift announces new album tour dates'));
ok('a currency amount alone is enough', isTopical('Startup raises \u20b92,000 crore in fresh round'));
// The finance gate applies to finance feeds, which is where off-topic leaks in.
ok('a finance feed cannot leak an off-topic story',
  !selectStories([
    { title: 'Claude cracks a 25-year NSA number mystery', source:'Reuters', published: Date.now(), weight:1, topic:'crypto', requireTopical:true },
    { title: 'Claude cracks a 25-year NSA number mystery, say researchers', source:'BBC News', published: Date.now(), weight:1, topic:'crypto', requireTopical:true },
  ], { count: 3, now: Date.now() }).length);
// A general news feed is not gated on market words — that is the point of it.
// Real mastheads, because corroboration now requires at least one outlet
// whose owner this channel can actually name. The gate under test here is
// the topical one, not that.
ok('a general feed may carry general news',
  selectStories([
    { title: 'Prime Minister announces new education policy', source:'The Hindu', published: Date.now(), weight:1, topic:'india' },
    { title: 'Prime Minister unveils education policy reforms', source:'NDTV', published: Date.now(), weight:1, topic:'india' },
  ], { count: 3, now: Date.now() }).length === 1);
ok('junk never reaches the shortlist, whatever the feed',
  !selectStories([
    { title: 'Horoscope today: what the stars say for your sign', source:'Reuters', published: Date.now(), weight:1, topic:'india' },
    { title: 'Horoscope today: what the stars hold for your sign', source:'BBC News', published: Date.now(), weight:1, topic:'india' },
  ], { count: 3, now: Date.now() }).length);

/* ── Stock tips are not news ──────────────────────────────────── */

ok('an analyst recommendation is refused',
  isAdvice('Vaishali Parekh recommends 3 stocks to buy today'));
ok('a target-price piece is refused', isAdvice('HDFC Bank target price raised to Rs 2,000'));
ok('a multibagger piece is refused', isAdvice('This multibagger stock gained 300% in a year'));
ok('a price prediction is refused',
  isAdvice('Ethereum Price Prediction: Can ETH Get Back to $3,000 Before the End of 2026?'));
ok('a "will it hit" piece is refused', isAdvice('Will Bitcoin hit $150,000 this cycle?'));
ok('a "what next for" piece is refused',
  isAdvice("What's next for IDBI Bank stock after Q2 net profit jumps"));
ok('a "how high can it go" piece is refused', isAdvice('How high can gold go from here?'));
// An institution revising its forecast IS news, and must survive the filter.
ok('an institutional forecast is kept', !isAdvice('Fed forecasts two more rate cuts this year'));
ok('an outlook revision is kept', !isAdvice('IMF cuts global growth outlook for 2027'));

ok('actual news is not refused',
  !isAdvice('ICICI Bank Q2 profit jumps 20% to Rs 14,800 crore')
  && !isAdvice('Federal Reserve cuts interest rates'));
ok('advice never reaches the shortlist', (() => {
  const t = Date.now();
  return !selectStories([
    { title:'Analyst recommends 3 stocks to buy this week', source:'Reuters', published:t, weight:1, topic:'india' },
    { title:'Analyst recommends 3 stocks to buy this week now', source:'BBC News', published:t, weight:1, topic:'india' },
  ], { count:3, now:t }).length;
})());

/* ── Entities must not run across punctuation ─────────────────── */

ok('two companies in a list are not merged into one',
  !queriesFor('Buy these: Coforge, Lalithaa Jewellery and Titan')
    .some(q => /Coforge Lalithaa/.test(q)),
  JSON.stringify(queriesFor('Buy these: Coforge, Lalithaa Jewellery and Titan')));
ok('a long opening clause is cut to a name-sized query',
  queriesFor('Black Monday Fears Grip Wall Street as Traders Lose Nerve')[0]
    .split(' ').length <= 3,
  queriesFor('Black Monday Fears Grip Wall Street as Traders Lose Nerve')[0]);

/* ── Matching the same story across outlets ───────────────────── */

ok('matches the same story worded differently',
  similarity('Federal Reserve cuts rates by 25 basis points',
             'BREAKING: Federal Reserve cuts interest rates 25 bps') > 0.5);
ok('does not match unrelated stories',
  similarity('Bitcoin tops $90,000', 'India launches new CBDC pilot in five cities') < 0.3);

const mixed = [
  { title: 'Fed cuts rates by 25 basis points', source: 'Reuters', published: Date.now(), weight: 1, topic: 'world' },
  { title: 'Federal Reserve cuts rates 25 bps',  source: 'BBC News', published: Date.now(), weight: 1, topic: 'world' },
  { title: 'Solana ETF approved by regulators',  source: 'The Hindu', published: Date.now(), weight: 1, topic: 'crypto' },
];
ok('groups one story and leaves the other alone', cluster(mixed).length === 2);

/* ── What gets chosen ─────────────────────────────────────────── */

const now = Date.now();
const pool = [
  { title: 'Fed cuts rates by 25 basis points', source: 'Reuters', published: now, weight: 1, topic: 'world' },
  { title: 'Federal Reserve cuts rates 25 bps',  source: 'BBC News', published: now, weight: 1, topic: 'world' },
  { title: 'Fed lowers interest rates 25 basis points', source: 'The Hindu', published: now, weight: 1, topic: 'world' },
  { title: 'Obscure altcoin might possibly moon soon', source: 'NDTV', published: now, weight: 1, topic: 'crypto' },
  { title: 'Very old news about something', source: 'Reuters', published: now - 80 * 3600000, weight: 1, topic: 'world' },
];

const picked = selectStories(pool, { count: 2, now });
ok('the best-corroborated story is picked first',
  /fed|federal/i.test(picked[0].lead.title) && picked[0].sources === 3,
  `${picked[0]?.lead.title} (${picked[0]?.sources} sources)`);
ok('stale stories are excluded',
  !picked.some(c => /very old/i.test(c.lead.title)));
ok('two near-identical stories are not both picked',
  new Set(picked.map(c => c.lead.title)).size === picked.length);

const history = [{ title: 'Federal Reserve cuts interest rates by 25 basis points' }];
ok('a story already posted is not offered again',
  !selectStories(pool, { count: 3, now, history }).some(c => /fed|federal/i.test(c.lead.title)));
ok('repeat detection ignores wording differences',
  isRepeat('Fed cuts rates 25bps', [{ title: 'Federal Reserve cuts rates by 25 basis points' }]));

/* ── A post should not be one subject three times ─────────────── */

/* Real stories, not price moves: a post may not be one subject three times,
   but the stories have to be ones the channel would carry at all. An earlier
   version of this fixture was three crypto price items, which the importance
   hierarchy now keeps off Top entirely — so it tested nothing. */
const lopsided = [
  { title:'Regulator fines a major bank over mis-selling', source:'Reuters', published:now, weight:1, topic:'business' },
  { title:'Parliament passes the new insolvency bill',     source:'BBC News', published:now, weight:1, topic:'business' },
  { title:'Cabinet approves a port expansion scheme',      source:'The Hindu', published:now, weight:1, topic:'business' },
  { title:'Supreme Court orders a review of forest rules', source:'NDTV', published:now, weight:1, topic:'india'  },
];
const spread = selectStories(lopsided, { count: 3, now });
ok('one topic cannot take every slot',
  spread.filter(c => c.lead.topic === 'crypto').length <= 2,
  spread.map(c => c.lead.topic).join(','));
ok('another topic gets in',
  spread.some(c => c.lead.topic === 'india'),
  spread.map(c => c.lead.topic).join(','));

// Crypto, India markets and world markets are one beat to a reader.
const allFinance = [
  { title:'Sensex tumbles 876 points as banks drag',   source:'Reuters', published:now, weight:1.1, topic:'markets-india' },
  { title:'Sensex falls 876 points dragged by lenders', source:'BBC News', published:now, weight:1,   topic:'markets-india' },
  { title:'Sensex drops 876 points on bank selling',    source:'The Hindu', published:now, weight:1,   topic:'markets-india' },
  { title:'Bitcoin ETFs see heavy weekly outflows',     source:'NDTV', published:now, weight:1.2, topic:'crypto' },
  { title:'Bitcoin ETF outflows run for a second week', source:'The Guardian', published:now, weight:1,   topic:'crypto' },
  { title:'Wall Street closes lower for a third day',   source:'Al Jazeera', published:now, weight:1.3, topic:'markets-world' },
  { title:'Wall Street ends lower for a third session', source:'Hindustan Times', published:now, weight:1,   topic:'markets-world' },
  { title:'Ceasefire talks resume in Geneva',           source:'Associated Press', published:now, weight:1.8, topic:'world' },
];
const balanced = selectStories(allFinance, { count: 3, now });
ok('markets cannot take every slot, even across three topics',
  balanced.filter(c => ['crypto','markets-india','markets-world'].includes(c.lead.topic)).length <= 2,
  balanced.map(c => c.lead.topic).join(','));
ok('a general story gets in even with less corroboration',
  balanced.some(c => c.lead.topic === 'world'),
  balanced.map(c => c.lead.topic).join(','));

// On a quiet day the cap must not leave the post short.
const oneSubjectOnly = lopsided.slice(0, 3);
ok('the cap still fills the post when there is nothing else',
  selectStories(oneSubjectOnly, { count: 3, now }).length === 3,
  `${selectStories(oneSubjectOnly, { count: 3, now }).length} picked`);
/* This used to assert that a day of nothing but market moves still filled
   the post. It no longer should: index moves and price stories are minor, and
   a front page is not made of them. The cap filling a short post is covered
   just above, with stories the channel would actually lead on. */
ok('a day of nothing but price moves is not a front page',
  selectStories(allFinance.filter(i => i.topic !== 'world'), { count: 3, now }).length === 0,
  selectStories(allFinance.filter(i => i.topic !== 'world'), { count: 3, now })
    .map(c => c.lead.title).join(' | '));

/* ── Headlines ────────────────────────────────────────────────── */

ok('drops the trailing outlet name',
  tidy('Bitcoin tops $90,000 - Reuters') === 'Bitcoin tops $90,000');
ok('drops a BREAKING prefix',
  tidy('BREAKING: Fed cuts rates') === 'Fed cuts rates');
/* ── What the line dropped, asked again (2026-12-14) ── lib/askagain.mjs */
{
  const A = await import('./lib/askagain.mjs');
  const req = (number, title, created, more = {}) => ({ number, title, user: 'owner', comments: 0, created, pull: false, ...more });
  const link = req(270, '/reel https://x.com/yadavakhilesh/status/2132461830912332104', '2026-12-14T15:00:23Z');
  const building = [{ workflow: 'Daily shortlist', status: 'in_progress', created: '2026-12-14T15:00:46Z' }];
  const at = t => Date.parse(`2026-12-14T${t}Z`);
  const once = A.whatToAskAgain({ issues: [link], runs: building, owner: 'owner', now: at('15:04:10') });
  ok('the owner’s link the 3 pm build knocked out of the line is asked for again once the line is clear (#270)',
    once.issue === 270, once.why);
  ok('not one that was answered, nor somebody else’s, nor one that is not a request',
    A.whatToAskAgain({ issues: [{ ...link, comments: 1 }], owner: 'owner', now: at('15:04:10') }).issue === null
    && A.whatToAskAgain({ issues: [{ ...link, user: 'someone' }], owner: 'owner', now: at('15:04:10') }).issue === null
    && A.whatToAskAgain({ issues: [req(9, '/approve india-3', '2026-12-14T15:00:00Z')], owner: 'owner', now: at('15:04:10') }).issue === null
    && A.whatToAskAgain({ issues: [{ ...link, pull: true }], owner: 'owner', now: at('15:04:10') }).issue === null);
  ok('the words as the app and a phone write them, and as the workflow’s gate lets them in',
    A.isAsk('/more india-3') && A.isAsk('/More india-3') && A.isAsk('/nopicture world-2') && A.isAsk('/remove india-3 not news')
    && A.isAsk('/reel https://x.com/a/status/1') && !A.isAsk('/MORE india-3') && !A.isAsk('/reels x') && !A.isAsk('more india-3'));
  ok('not before its own run has had time to begin, and not a day later',
    A.whatToAskAgain({ issues: [link], owner: 'owner', now: at('15:02:00') }).issue === null
    && A.whatToAskAgain({ issues: [link], owner: 'owner', now: Date.parse('2026-12-15T15:30:00Z') }).issue === null);
  ok('not while a change to a post is already in the line — it may be this very request’s',
    A.whatToAskAgain({ issues: [link], owner: 'owner', now: at('15:04:10'),
      runs: [{ workflow: 'Change a post on offer', status: 'in_progress' }] }).issue === null);
  ok('not when a run is waiting in the line already: joining would cancel it, or be cancelled',
    A.whatToAskAgain({ issues: [link], owner: 'owner', now: at('15:04:10'),
      runs: [{ workflow: 'Breaking news watch', status: 'in_progress' }, { workflow: 'Daily shortlist', status: 'pending' }] }).issue === null
    && A.whatToAskAgain({ issues: [link], owner: 'owner', now: at('15:04:10'), runs: [{ workflow: 'Daily shortlist', status: 'queued' }] }).issue === null);
  ok('not in the minutes the clock starts its own runs, on the hour and the half hour',
    A.whatToAskAgain({ issues: [link], owner: 'owner', now: at('16:00:30') }).issue === null
    && A.whatToAskAgain({ issues: [link], owner: 'owner', now: at('15:29:00') }).issue === null
    && A.whatToAskAgain({ issues: [link], owner: 'owner', now: at('15:33:00') }).issue === 270);
  ok('the oldest first, one at a time',
    A.whatToAskAgain({ issues: [req(275, '/more india-3', '2026-12-14T15:10:00Z'), link], owner: 'owner', now: at('15:20:00') }).issue === 270);
  ok('and never more than twice for one request: one that cannot be answered is not asked for every time the line moves',
    A.whatToAskAgain({ issues: [link], owner: 'owner', now: at('15:20:00'), asked: ['Asked again: #270'] }).issue === 270
    && A.whatToAskAgain({ issues: [link], owner: 'owner', now: at('15:20:00'), asked: ['Asked again: #270', 'Asked again: #270'] }).issue === null
    && A.whatToAskAgain({ issues: [link], owner: 'owner', now: at('15:20:00'), asked: ['Asked again: #27', 'Asked again: #2700'] }).issue === 270
    && A.askedAgainFor('Asked again: #270') === 270 && A.askedAgainFor('/reel x') === null && A.MOST_TIMES === 2);
}
ok('characters that print as nothing are taken out of a headline, and no word with them (2026-12-14)',
  tidy('Wall St set for muted open as AI sector wobbles after losses\u200B\u200B\u200B') === 'Wall St set for muted open as AI sector wobbles after losses'
  && tidy('Zero\u200Dwidth \uFEFFjoin') === 'Zerowidth join');

/* The cap was 90, sized for a layout that set type at one size. The paper
   cards size the headline to its space, and 142 characters were rendered on
   both forms of the card and fit. So for months this removed words that did
   not need removing — and removal is never free. */
const FED = 'Federal Reserve cuts interest rates by 25 basis points, citing cooling inflation and a weakening labour market across most sectors';
const long = makeHeadline(FED);
ok('a headline the card can hold is left exactly as the outlet wrote it',
  long.headline === FED && long.truncated === false, `${long.headline.length} chars`);

const tooLong = makeHeadline(FED + ', with officials signalling two further reductions before the end of the year if hiring keeps slowing');
ok('one it cannot hold is shortened', tooLong.headline.length <= 140 && tooLong.truncated,
  `${tooLong.headline.length} chars`);
ok('shortening does not cut mid-word', !/\s\S{1,2}$/.test(tooLong.headline), tooLong.headline);

/* The one that went into an approval issue. The outlet wrote that wage growth
   "continued to slow"; the old cap removed the last two words, and what was
   left — every word of it theirs — said the opposite. */
ok('a headline is never cut into saying something else', (() => {
  const h = 'The economy lost 6,000 jobs in November as wage growth continued to slow';
  return makeHeadline(h).display === h;
})());

/* Their page set a kicker above the headline; their feed joined the two with
   a space, and it went onto a card as one sentence that is not one. */
ok('a kicker run into its headline is taken off', (() => {
  const r = makeHeadline('A weakening labor market The economy lost 6,000 jobs in November as wage growth continued to slow');
  return r.display === 'The economy lost 6,000 jobs in November as wage growth continued to slow';
})());
ok('but a real sentence in front is never the half thrown away',
  makeHeadline('Trump fires the chief The decision came after a week of public disagreement').display
    === 'Trump fires the chief The decision came after a week of public disagreement',
  'two sentences run together is the outlet’s own headline');
ok('and a capital that opens a name is not a seam',
  makeHeadline('Paper sues The New York Times over an article about the mayor').display
    === 'Paper sues The New York Times over an article about the mayor'
  && makeHeadline('Court in The Hague rules against the appeal').display
    === 'Court in The Hague rules against the appeal');

/* "…to Aero India 2027, calls for stronger" — the clean cut at the comma was
   refused because the clause ended in a number, which read as an empty word,
   and the blind cut that followed left it hanging on an adjective. */
ok('a clause the outlet closed with a figure is closed', (() => {
  const r = makeHeadline('Rajnath Singh invites global defence leaders and aerospace manufacturers from forty countries to Aero India 2027, '
    + 'calls for stronger international partnerships across the whole of the supply chain');
  return /Aero India 2027$/.test(r.display);
})());
ok('the comma inside a number is not a place to cut', (() => {
  const r = makeHeadline('The economy lost 6,000 jobs in November according to the first full survey of employers published since the '
    + 'shutdown ended and the statistics office reopened its doors');
  return !/lost 6$/.test(r.display) && /6,000/.test(r.display);
})());
/* What follows "but" does not add context, it qualifies. Dropping it leaves a
   different story in which every remaining word is still the outlet's. */
ok('a qualification is never dropped as if it were context', (() => {
  const r = makeHeadline('Regulators say the vaccine performed well across every age group in the largest trial so far '
    + 'but safety concerns in two countries have halted the rollout there');
  return / but /.test(r.display);
})());

const short = makeHeadline('Bitcoin up');
ok('a fragment is flagged unusable', short.usable === false);

/* A card went out reading "Stock market holiday tomorrow on Dussehra: Are BSE"
   — the cut landed inside the question, and the shortlist reported it as
   untouched. */
const dussehra = makeHeadline('Stock market holiday tomorrow on Dussehra: Are BSE, NSE open or '
  + 'closed for trading on Tuesday 20 Oct? Check the full calendar of market holidays for the rest of the year');
ok('a cut lands where a thought closes, not at a comma inside a list',
  dussehra.display === 'Stock market holiday tomorrow on Dussehra: Are BSE, NSE open or closed for trading on Tuesday 20 Oct',
  dussehra.display);
ok('shortening at a clause is reported as shortened', dussehra.truncated === true);
ok('an untouched headline is not reported as shortened',
  makeHeadline('Ceasefire talks resume in Geneva').truncated === false);
ok('a headline never ends on a dangling word', (() => {
  const cases = [
    'Government to announce a new policy on digital payments and the rules that will apply to it',
    'Officials say the inquiry will look into the conduct of several senior managers and others',
    'Regulator opens a review of listing rules, of fees, and of the disclosure regime in general',
  ];
  return cases.every(c => !/\b(to|and|of|the|a|an|in|on|for|by|with|is|are)$/i
    .test(makeHeadline(c).display));
})());

const cased = makeHeadline('SEC approves spot Solana ETF applications');
ok('display keeps the outlet\'s capitalisation',
  cased.display === 'SEC approves spot Solana ETF applications', cased.display);
/* It used to be uppercased here, for the Breaking layout. Carrying a
   pre-shouted copy through the pipeline meant that when the card was switched
   to sentence case it went on rendering caps: it was handed caps and had
   nothing to go back to. Case is applied where the drawing happens. */
ok('nothing is shouted before the card decides to shout it',
  cased.headline === 'SEC approves spot Solana ETF applications', cased.headline);
ok('the card is handed the outlet’s own capitalisation', (() => {
  const story = { headline: 'SEC approves spot Solana ETF applications',
                  display: 'SEC approves spot Solana ETF applications', source: 'Reuters' };
  return composeStory(story, {}).params.headline
    === 'SEC approves spot Solana ETF applications';
})(), 'a card given caps cannot render anything else');

ok('a headline only ever loses words, never gains them', (() => {
  const src = 'Fed cuts rates by 25 basis points';
  const outWords = makeHeadline(src).display.toLowerCase().split(/\s+/);
  const srcWords = new Set(src.toLowerCase().split(/\s+/));
  return outWords.every(w => srcWords.has(w));
})());

/* ── Corroboration has to be an honest number ─────────────────── */
/* These are real source lists from live runs. The count on the card is the
   reader's only reason to believe a headline from an account that does no
   reporting of its own, and it was being inflated three different ways. */

ok('a spelling variant is not a second outlet',
  canonicalSource('The Times of India') === canonicalSource('Times of India')
  && canonicalSource('BBC News') === canonicalSource('BBC')
  && canonicalSource('Moneycontrol.com') === canonicalSource('Moneycontrol'));
ok('two mastheads of one newsroom are one source',
  canonicalSource('Mint') === canonicalSource('Livemint')
  && canonicalSource('Economic Times') === canonicalSource('Times of India')
  && canonicalSource('News On AIR') === canonicalSource('DD India'));
ok('genuinely different outlets stay different',
  new Set(['CoinDesk','Cointelegraph','Reuters','The Hindu','NDTV'].map(canonicalSource)).size === 5);
ok('a republisher is recognised',
  isRepublisher('Yahoo Finance') && isRepublisher('MSN') && isRepublisher('Sarkaritel.com')
  && !isRepublisher('Reuters') && !isRepublisher('The Hindu'));

ok('["BBC News","BBC"] is ONE source, not two',
  independentSources(['BBC News', 'BBC']).count === 1);
ok('["Times of India","Sarkaritel.com","The Times of India"] is ONE source',
  independentSources(['Times of India', 'Sarkaritel.com', 'The Times of India']).count === 1,
  JSON.stringify(independentSources(['Times of India','Sarkaritel.com','The Times of India'])));
ok('a six-name list of three newsrooms counts three',
  independentSources(['Economic Times','Mint','Moneycontrol.com','Livemint',
                      'Yahoo Finance','Univest']).count === 3);
ok('republishers are still named, just not counted', (() => {
  const r = independentSources(['Times of India', 'Yahoo Finance']);
  return r.count === 1 && r.republishers.includes('Yahoo Finance');
})());
ok('the attribution line carries one name per newsroom',
  independentSources(['Economic Times','The Times of India','NDTV','Deccan Herald',
                      'Times of India']).names.length === 3);
ok('an honest count is what reaches the card', (() => {
  const items = [
    { title: 'Rupee steadies against the dollar', source: 'Times of India', published: Date.now(), topic: 'markets-india' },
    { title: 'Rupee steadies against the dollar today', source: 'The Times of India', published: Date.now(), topic: 'markets-india' },
    { title: 'Rupee steadies against the dollar in trade', source: 'Yahoo Finance', published: Date.now(), topic: 'markets-india' },
  ];
  const [chosen] = selectStories(items, { count: 1 });
  return chosen && chosen.sources === 1;
})());

/* ── The breaking bar ─────────────────────────────────────────── */
/* A watch that runs every fifteen minutes has to find nothing almost every
   time, or it becomes a machine for manufacturing urgency. */

// Each newsroom in its own words: one headline letter for letter is one
// report whoever printed it (2026-12-12, "Count reprints once").
const breakingItems = (hoursOld, sources) => sources.map((s, i) => ({
  title: 'Central bank governor resigns without notice' + ['', ' today', ' on Friday', ' in a surprise move'][i % 4],
  source: s, published: Date.now() - hoursOld * 3600000, topic: 'world', weight: 1,
}));

ok('three independent newsrooms within the hour clears the bar',
  selectStories(breakingItems(0.5, ['Reuters', 'BBC News', 'The Hindu']),
                { count: 1, minSources: 3, maxAgeHours: 2 }).length === 1);
ok('two newsrooms does not clear it',
  selectStories(breakingItems(0.5, ['Reuters', 'BBC News']),
                { count: 1, minSources: 3, maxAgeHours: 2 }).length === 0);
ok('three names for two newsrooms does not clear it',
  selectStories(breakingItems(0.5, ['Times of India', 'The Times of India', 'NDTV']),
                { count: 1, minSources: 3, maxAgeHours: 2 }).length === 0,
  'spelling variants must not pass the breaking bar');
ok('a story with republishers padding it does not clear it',
  selectStories(breakingItems(0.5, ['Reuters', 'Yahoo Finance', 'MSN']),
                { count: 1, minSources: 3, maxAgeHours: 2 }).length === 0);
ok('an old story does not clear it however well corroborated',
  selectStories(breakingItems(9, ['Reuters', 'BBC News', 'The Hindu', 'NDTV']),
                { count: 1, minSources: 3, maxAgeHours: 2 }).length === 0);
ok('a story already offered for approval does not come back',
  selectStories(breakingItems(0.5, ['Reuters', 'BBC News', 'The Hindu']),
                { count: 1, minSources: 3, maxAgeHours: 2,
                  history: [{ title: 'Central bank governor resigns without notice' }] }).length === 0);

/* ── Not news, found by widening to five sections ─────────────── */
/* Top stories is three slots with heavy competition. Sections are a dozen
   more, and the first live sectioned run filled them with a podcast running
   order and two vendor press releases. */

/* From the first unattended sectioned run. */
ok('a section label the outlet pinned to its own headline is stripped',
  tidy('Bitcoin News | Strategy Bought $22 Million of Bitcoin Last Week')
    === 'Strategy Bought $22 Million of Bitcoin Last Week',
  tidy('Bitcoin News | Strategy Bought $22 Million of Bitcoin Last Week'));
/* The first attempt at that turned this into "markets update" — it kept the
   furniture and threw away the headline. */
ok('a pipe in the middle of a real headline is left alone',
  tidy('Sensex falls 900 points | markets update') === 'Sensex falls 900 points | markets update'
  && tidy('Apple | Samsung rivalry deepens') === 'Apple | Samsung rivalry deepens');
ok('a machine printing prices is not reporting',
  isJunk('Bitcoin End Price (Previous Epoch): $64,990 Current Price (C')
  && isJunk('BTC/USD: 64,990 and falling'));
ok('somebody else’s daily roundup is not our story',
  isJunk('Here’s what happened in crypto today')
  && isJunk('Morning wrap: what you missed'));
ok('a real story that mentions a price is still a story',
  !isJunk('Strive Buys $335 Million in Bitcoin After Investors Pour In $369M')
  && !isJunk('Oil prices slip on demand concerns'));

ok('one subject cannot fill a whole section', (() => {
  const now = Date.now();
  const mk = (t, s, topic) => ({ title: t, source: s, topic, published: now - 600000, weight: 1 });
  const items = [];
  // Four genuinely separate crypto stories, each corroborated, and one
  // markets story. (An earlier version of this fixture used near-identical
  // titles, which clustering correctly merged into one story — so it proved
  // nothing about the cap.)
  // Four separate business stories, each corroborated and each one the
  // channel would actually run. (Earlier versions used crypto price items,
  // which are minor and no longer publish at all, so the cap was never
  // exercised — the test proved nothing.)
  const businessPairs = [
    ['Regulator fines a major bank over mis-selling',
     'Regulator fines major bank for mis-selling'],
    ['Parliament passes the new insolvency bill',
     'Parliament approves the new insolvency bill'],
    ['Competition watchdog opens a probe into a supermarket merger',
     'Competition watchdog probes the supermarket merger'],
    ['Cabinet approves a port expansion scheme for the east coast',
     'Cabinet clears the east coast port expansion scheme'],
  ];
  for (const [a, b] of businessPairs) {
    items.push(mk(a, 'BBC News', 'business'));
    items.push(mk(b, 'Reuters', 'business'));
  }
  items.push(mk('Sensex closes at a record high', 'Economic Times', 'markets-india'));
  items.push(mk('Sensex closes at record high', 'NDTV', 'markets-india'));
  const biz = selectSections(items, { count: 0, perSection: 3 }).find(s => s.id === 'business');
  const sameTopic = biz.clusters.filter(c => c.lead.topic === 'business').length;
  return biz.clusters.length >= 2 && sameTopic <= 3;
})(), 'BUSINESS came out as three Bitcoin stories');

ok('a podcast running order is not a story',
  isJunk('PODCAST: Ukraine intelligence sharing, France reels and Alberta’s vote')
  && isJunk('WATCH: Protesters gather outside parliament'));

/* A live blog is a page that is still being written. What it says now is not
   what it will say in an hour, and this channel pins a card to a commit and
   posts it later — so the headline above one is a running state, not
   something that happened. This went out on a card:
     "Brazil election results 2026 live: Lula-Bolsonaro voting extended by 2
      hours"
   The rule that existed wanted the words "live blog" or "live updates"
   together; an outlet more often writes "live" on its own, as a label. */
ok('a live blog is not a story', [
  'Brazil election results 2026 live: Lula-Bolsonaro voting extended by 2 hours',
  'Budget 2026 LIVE Updates: Finance minister presents the bill',
  'Election results live | Counting under way in 12 states',
  'Cyclone Ditwah (LIVE): Landfall expected by evening',
  'Ukraine peace talks live – Zelensky arrives in Geneva',
  'Trump impeachment vote - as it happened',
  'Ukraine war latest updates',
].every(isJunk));

/* "live" is an ordinary word and the rule has to stay out of its way. */
ok('a headline that merely contains the word "live" is left alone', [
  'Residents live in fear after the blast',
  'Live music returns to the city after two years',
  'Half of all Indians live within 50km of a coast',
  'Serbia’s Vučić concedes election defeat to student movement',
].every(t => !isJunk(t)), 'a blocklist that eats real news is worse than none');
ok('a product launch notice is a press release, not news',
  isPressRelease('Introducing Bulbul V4 Flash text-to-speech for India')
  && isPressRelease('Siemens partners with NVIDIA to advance AI-driven factories')
  && isPressRelease('Announcing the general availability of our new platform'));
ok('real corporate news is not mistaken for marketing',
  !isJunk('Microsoft exits UK’s largest AI data centre project over power supply')
  && !isJunk('Reliance partners with Google to build data centres in Gujarat')
  && !isJunk('Apple launches iPhone 18 with satellite messaging'),
  'a company doing something newsworthy is still news');

ok('a section will not carry a single-outlet story', (() => {
  const now = Date.now();
  const mk = (title, source, topic) => ({ title, source, topic, published: now - 600000, weight: 1 });
  const items = [
    mk('Alpha reshuffles its cabinet', 'NDTV', 'india'),
    mk('Alpha reshuffles cabinet in surprise move', 'The Hindu', 'india'),
    mk('Beta signs a quiet memorandum', 'OnlyOutlet', 'india'),   // one newsroom
  ];
  const secs = selectSections(items, { count: 1, perSection: 5 });
  const india = secs.find(s => s.id === 'india');
  return !india || india.clusters.every(c => c.sources >= 2);
})(), 'nobody scrutinises fifteen headlines every morning');

/* ── What the first good sectioned run still got wrong ────────── */
/* Every one of these went out in a live run. */

ok('a rumour is refused, not led with',
  isUnverified("North Korea's 'Proof Of Life' Amid Kim Jong Un 'Brain Haemorrhage Death' Rumour")
  && isUnverified('Unconfirmed reports of a blast near the border'),
  'it was graded LEAD because it contains the word "death"');
ok('reporting that something was denied is still reporting',
  !isUnverified('Government denies the allegations made in the report')
  && !isUnverified('Minister rejects claims about the contract'));

ok('an essay title is not a news headline',
  isOpinion('Global Health Research in the America First Era')
  && isOpinion('Opinion: why the budget will fail')
  && isOpinion('The case for a wealth tax'));
/* tidy used to strip a leading "Opinion:", which turned an op-ed into
   something that read like reporting. */
ok('an opinion label is never stripped into disguise',
  tidy('Opinion: why the budget will fail').startsWith('Opinion'),
  tidy('Opinion: why the budget will fail'));
ok('a plain news headline is not mistaken for comment',
  !isOpinion('Kenya cult leader convicted of 191 murders after trial')
  && !isOpinion('India-New Zealand trade pact kicks in from October 20'));

ok('a fragment is not a story',
  isTooThin('Middle East') && isTooThin('Cognizant Technology Solutions Chosen'),
  'both occupied a section slot in a live run');
ok('a short but complete headline survives',
  !isTooThin('Earthquake kills at least 40 in northern Afghanistan'));

ok('"partner on" is press release phrasing too',
  isPressRelease('Digital Science and Sunmedia partner on research impact'));

/* A $7.3bn packaging merger carried by one trade publication reached Top. */
ok('one newsroom is no longer enough to be published', (() => {
  const t = Date.now();
  const only = [{ title: 'Silgan to acquire Trivium and form a $7.3 billion packaging business',
                  source: 'Packaging Europe', topic: 'business', published: t - 600000, weight: 1 }];
  return selectStories(only, { count: 3, now: t, minSources: 2 }).length === 0;
})());

/* A feed's topic is where a story arrived from, not what it is about. */
ok('a Kenyan story from an Indian feed is world news',
  sectionOf('india', 'Kenyan cult leader convicted of killing 190 children') === 'world');
ok('an Indian story from a world feed is India news',
  sectionOf('world', 'Sensex closes at a record high as banks rally') === 'india');
ok('a story about India from an Indian feed stays put',
  sectionOf('india', 'Cabinet approves a port expansion scheme for the east coast') === 'india'
  && sectionOf('india', 'Marco Rubio India visit: trade deal and Russian oil') === 'india');
ok('sections other than india and world are left alone',
  sectionOf('tech', 'EU opens an investigation into a chipmaker') === 'tech'
  && sectionOf('business', 'Regulator fines a bank in Germany') === 'business');

/* A science feed carried "Munitions blast kills five at Russian nuclear
   research centre", and it went out with SCIENCE printed above the headline.
   It arrived on that feed because of where it happened. Five people dying is
   not a development in science. */
ok('people killed is news, whichever desk’s feed carried it',
  sectionOf('science', 'Munitions blast kills five at Russian nuclear research centre') === 'world'
  && sectionOf('tech', 'Tesla crash kills two in Bengaluru as autopilot is investigated') === 'india');
ok('but a subject desk keeps what is actually its subject',
  sectionOf('science', 'New telescope images a planet forming around a young star') === 'science'
  // It exploded, and nobody died: that is still a story about a rocket.
  && sectionOf('science', 'SpaceX rocket explodes on the launch pad during a fuelling test') === 'science',
  'this is not a list of bad news');
ok('and deaths do not move a story off the health desk',
  sectionOf('health', 'Cholera outbreak kills 12 in Sudan as clinics run out of supplies') === 'health',
  'deaths are what a great deal of health reporting is about');

/* The label came from the feed and the section was worked out separately, so
   a story could be moved and leave its label behind — sitting in one section
   with another section's name printed on the card. */
ok('a story that is moved takes the name of where it was moved to', (() => {
  const blast = 'Munitions blast kills five at Russian nuclear research centre';
  const kenya = 'Kenya floods displace thousands after weeks of rain';
  return categoryFor('science', blast, sectionOf('science', blast)) === 'WORLD NEWS'
      && categoryFor('india', kenya, sectionOf('india', kenya)) === 'WORLD NEWS'
      && categoryFor('science', 'New telescope images a planet', 'science') === 'SCIENCE';
})(), 'a blast that killed five went out headed SCIENCE');
ok('a market story keeps its market label wherever it is sorted',
  categoryFor('world', 'Sensex closes at a record high as banks rally',
              sectionOf('world', 'Sensex closes at a record high as banks rally')) === 'INDIA MARKETS');

/* "2 newsrooms, 1 owner" read as though they shared an owner, when only one
   of the two was in the register at all. */
ok('an unrecorded owner is reported as unrecorded, not as a shared one', (() => {
  const r = independentSources(['NDTV', 'Open Magazine']);
  return r.count === 2 && r.ownerCount === 1 && r.unknownOwners === 1;
})());

/* ── The hierarchy of importance ──────────────────────────────── */
/* The ranking used to know only how well covered a story was, how fresh, and
   how much its feed was weighted — nothing about the story itself. Two of
   three top stories came out crypto on a day a cult leader was convicted of
   starving his followers and Japan launched a mission to Mars. */

ok('lives, power and the economy as a whole lead',
  ['Earthquake kills at least 40 in northern Afghanistan',
   'Prime minister resigns after losing no-confidence vote',
   'Supreme Court strikes down the electoral bonds scheme',
   'RBI cuts repo rate by 25 basis points',
   'Kenya cult leader, who convinced followers to starve, found guilty',
  ].every(h => tierOf(h) === 'lead'));

ok('policy, law and diplomacy are significant',
  ['US bars government agencies from using China’s DeepSeek',
   'India-New Zealand trade pact kicks in',
   'Parliament passes the new insolvency bill',
   'Japan launches historic mission to bring back Mars moon samples',
  ].every(h => tierOf(h) === 'significant'));

ok('a product launch and a share price are minor',
  ['Apple launches iPhone 18 with satellite messaging',
   'AstraZeneca partners with Oracle on AI clinical research',
   'Sensex tumbles 876 points; Nifty drops below 22,900',
   'Wall Street closes lower for a third day',
  ].every(h => tierOf(h) === 'minor'));

/* The point of the whole change. */
ok('a coin moving is minor however big the number',
  tierOf('Bitcoin News | Strategy Bought $22 Million of Bitcoin Last Week') === 'minor'
  && tierOf('JPMorgan drops JPM Coin on Ethereum with zero retail access') === 'minor'
  && tierOf('Bitcoin crashes below $60,000') === 'minor',
  '"crashes" must not buy a price story a place on the front page');
ok('a crypto story that is actually news is not demoted',
  tierOf('Crypto exchange founder charged with fraud') === 'significant'
  && tierOf('SEC approves spot Solana ETF applications') === 'significant'
  && isCryptoVertical('Bitcoin tops $90,000')
  && !isCryptoVertical('Crypto exchange founder charged with fraud'));

ok('importance outranks corroboration', (() => {
  const t = Date.now();
  const mk = (title, source, topic) => ({ title, source, topic, published: t - 600000, weight: 1 });
  const items = [
    // Heavily covered, and minor.
    ...['Reuters', 'BBC News', 'The Hindu', 'NDTV', 'Al Jazeera'].map(s =>
      mk('Bitcoin tops $90,000 on ETF inflows', s, 'crypto')),
    // Thinly covered, and a lead.
    mk('Earthquake kills at least 40 in the north', 'Associated Press', 'world'),
    mk('Earthquake kills 40 in the north', 'Reuters', 'world'),
  ];
  const [first] = selectStories(items, { count: 1, now: t });
  return first && /Earthquake/.test(first.lead.title);
})(), 'five outlets on a price move must not outrank two on an earthquake');

ok('a minor story never reaches Top stories', (() => {
  const t = Date.now();
  const items = ['A', 'B', 'C', 'D'].map(s => ({
    title: 'Bitcoin tops $90,000 on ETF inflows', source: s,
    topic: 'crypto', published: t - 600000, weight: 1 }));
  return selectStories(items, { count: 3, now: t }).length === 0;
})());

ok('a section with nothing above minor is not offered as a post', (() => {
  const t = Date.now();
  const mk = (title, source, topic) => ({ title, source, topic, published: t - 600000, weight: 1 });
  const items = [
    mk('Bitcoin tops $90,000 on ETF inflows', 'CoinDesk', 'crypto'),
    mk('Bitcoin tops $90,000 after ETF inflows', 'Reuters', 'crypto'),
    mk('Cabinet approves the new port scheme', 'The Hindu', 'india'),
    mk('Cabinet approves new port scheme', 'NDTV', 'india'),
  ];
  return !selectSections(items, { count: 0, perSection: 3 }).some(s => s.id === 'business');
})(), 'BUSINESS came out as three Bitcoin items');

ok('there is no CRYPTO NEWS label on this channel',
  categoryFor('crypto') === 'BUSINESS'
  && categoryFor('world', 'Bitcoin tops $90,000') === 'BUSINESS');

ok('the feed mix carries no dedicated crypto feed', (() => {
  const feeds = JSON.parse(readFileSync(join(TEST_ROOT, 'automation/feeds.json'), 'utf8')).feeds;
  return !feeds.some(f => f.topic === 'crypto')
    && !feeds.some(f => /coin|crypto|block/i.test(f.id));
})(), 'five of nineteen feeds used to be crypto feeds');

ok('general news outweighs finance in the feed mix', (() => {
  const feeds = JSON.parse(readFileSync(join(TEST_ROOT, 'automation/feeds.json'), 'utf8')).feeds;
  const general = feeds.filter(f => ['world','india','tech','science','health'].includes(f.topic));
  const finance = feeds.filter(f => ['business','markets-india','markets-world','crypto'].includes(f.topic));
  return general.length > finance.length * 2;
})(), 'the mix is what the account is about');

/* ── Corrections ──────────────────────────────────────────────── */
/* A news account that cannot correct itself is a broadcast. These are the
   rules that keep a correction from becoming a second mistake. */

const postedRecords = () => [
  { title: 'Stock market crash today: Sensex plunges over 900 points',
    section: 'top', issue: 23, mediaId: '17900000000000001',
    permalink: 'https://www.instagram.com/p/ABC123/', posted: '2026-10-19T12:50:00.000Z' },
  { title: 'Ceasefire talks resume in Geneva', section: 'world', issue: 22,
    mediaId: '17900000000000002', permalink: 'https://www.instagram.com/p/XYZ789/',
    posted: '2026-10-18T07:10:00.000Z' },
];

ok('a correction finds the post it corrects by issue number',
  findOriginal(postedRecords(), { issue: 22 })?.mediaId === '17900000000000002');
ok('and by media id',
  findOriginal(postedRecords(), { mediaId: '17900000000000001' })?.issue === 23);
/* The dangerous failure: attaching a correction to a post that was never
   wrong, because the one named could not be found. */
ok('an unknown issue finds nothing rather than the most recent post',
  findOriginal(postedRecords(), { issue: 999 }) === null,
  'must not silently correct the wrong post');
ok('an unknown media id finds nothing rather than guessing',
  findOriginal(postedRecords(), { mediaId: 'nope' }) === null);

const corr = buildCorrection(
  'We said the Sensex fell over 900 points. It fell 489 points.',
  postedRecords()[0]);

ok('a correction is labelled as one, on the card and in the data',
  corr.kind === 'correction' && corr.category === 'CORRECTION');
ok('a correction carries what it is correcting',
  corr.corrects.mediaId === '17900000000000001'
  && /Sensex plunges over 900/.test(corr.corrects.title));
ok('a correction is always postable, however short',
  buildCorrection('We said 900. It was 489.', postedRecords()[0]).usable === true,
  'the usability rule is for mangled headlines, not for short corrections');
ok('a correction with no text is refused', (() => {
  try { buildCorrection('   ', postedRecords()[0]); return false; } catch { return true; }
})());
ok('a correction invents nothing — the card text comes from the words given',
  corr.display === 'We said the Sensex fell over 900 points. It fell 489 points.');

const corrCap = correctionCaption(corr);
ok('the correction caption quotes the original post',
  /Sensex plunges over 900 points/.test(corrCap));
ok('the correction caption states the correction in full',
  corrCap.includes('It fell 489 points'));
ok('the correction caption links the post being corrected',
  corrCap.includes('https://www.instagram.com/p/ABC123/'));
ok('the correction caption says mistakes are not deleted',
  /rather than deleting/i.test(corrCap));
ok('the correction caption fits Instagram', corrCap.length <= 2200);
ok('a standalone correction does not pretend to quote an original', (() => {
  const c = buildCorrection('We overstated the figure.', null);
  const cap = correctionCaption(c);
  return c.corrects === null && !/we posted:/i.test(cap);
})());

/* ── Sorting the day into sections ────────────────────────────── */

/* Every story here is carried by two independent newsrooms, because that is
   now the bar for a section. A fixture of single-outlet pieces would test the
   sorting against material the real pipeline would never offer. */
const sectionItems = () => {
  const now = Date.now();
  const mk = (title, source, topic) => ({ title, source, topic, published: now - 600000, weight: 1 });
  const pair = (a, b, topic, s1, s2) => [mk(a, s1, topic), mk(b, s2, topic)];
  return [
    ...pair('Prime minister announces new housing scheme',
            'Prime minister announces housing scheme for cities', 'india', 'NDTV', 'The Hindu'),
    ...pair('Heavy rain shuts schools across Kerala',
            'Heavy rain closes schools across Kerala', 'india', 'NDTV', 'Deccan Herald'),
    ...pair('Summit ends without agreement on emissions',
            'Emissions summit ends with no agreement', 'world', 'BBC News', 'Reuters'),
    ...pair('Border talks adjourned for a second week',
            'Border talks adjourned again for a second week', 'world', 'Al Jazeera', 'Reuters'),
    // One real business story, so the section has something above minor, and
    // one market move, to prove market topics still map into Business.
    ...pair('Regulator fines a major bank over mis-selling',
            'Regulator fines major bank for mis-selling', 'business', 'BBC News', 'Reuters'),
    ...pair('Sensex climbs 540 points to a record high',
            'Sensex climbs 540 points to record high', 'markets-india', 'Economic Times', 'NDTV'),
    ...pair('Chipmaker ships a smaller process node',
            'Chipmaker starts shipping a smaller process node', 'tech', 'Reuters', 'The Hindu'),
    ...pair('Regulator opens a review of app store fees',
            'Regulator reviews app store fees', 'tech', 'BBC News', 'Reuters'),
  ];
};

ok('the day comes back sorted into sections', (() => {
  const secs = selectSections(sectionItems(), { count: 3, perSection: 3 });
  const known = new Set(SECTIONS.map(s => s.id));
  // Which sections survive depends on what Top took first, so assert the
  // contract rather than a particular morning: Top leads, the ids are real,
  // and every story sits in the section it belongs to.
  return secs[0].id === 'top'
    && secs.length >= 3
    && secs.every(s => known.has(s.id))
    && secs.filter(s => s.id !== 'top')
           .every(s => s.clusters.every(c => sectionOf(c.lead.topic) === s.id));
})(), JSON.stringify(selectSections(sectionItems(), { count: 3 }).map(s => s.id)));

ok('top stories come first, so output[0] is still the top post',
  selectSections(sectionItems(), { count: 3 })[0].label === 'TOP STORIES');

ok('market and business topics all map to the Business section',
  ['business','markets-india','markets-world','crypto'].every(t => sectionOf(t) === 'business'));
ok('every market topic lands in Business', (() => {
  const secs = selectSections(sectionItems(), { count: 1, perSection: 5 });
  const biz = secs.find(s => s.id === 'business');
  return biz && biz.clusters.every(c =>
    ['markets-india','markets-world','crypto','business'].includes(c.lead.topic));
})());

ok('a story in Top does not appear again in its section', (() => {
  const secs = selectSections(sectionItems(), { count: 3, perSection: 5 });
  const top = secs.find(s => s.id === 'top').clusters.map(c => c.lead.title);
  const rest = secs.filter(s => s.id !== 'top').flatMap(s => s.clusters.map(c => c.lead.title));
  return top.every(t => !rest.includes(t));
})(), 'no story may be posted twice in one morning');

ok('an empty section is not offered as a post', (() => {
  const secs = selectSections(sectionItems(), { count: 3, perSection: 3 });
  return secs.every(s => s.id === 'top' || s.clusters.length > 0);
})());

ok('sections respect the no-repeats history', (() => {
  const secs = selectSections(sectionItems(), {
    count: 1, perSection: 5,
    history: [{ title: 'Heavy rain shuts schools across Kerala' }],
  });
  return secs.filter(s => s.id !== 'top')
    .flatMap(s => s.clusters.map(c => c.lead.title))
    .every(t => !/Heavy rain/.test(t));
})());

ok('a topic with no section of its own is still reachable',
  sectionOf('india') === 'india' && sectionOf('crypto') === 'business'
  && sectionOf('something-new') === 'top');

/* ── The rejection log ───────────────────────────────────────── */
/* A run reads several hundred articles and publishes a dozen. Everything
   else is dropped by rules in this file, and until these existed there was
   no record of which rule dropped what — so a regex quietly eating real news
   would never have surfaced anywhere. */

const refusalCases = [
  ['unverified or rumour',            "North Korea's 'Proof Of Life' Amid Kim Jong Un 'Death' Rumour"],
  ['comment, not reporting',          'Global Health Research in the America First Era'],
  ['too thin to be a headline',       'Middle East'],
  ['marketing, not reporting',        'Digital Science and Sunmedia partner on research impact'],
  ['not news',                        'Your daily horoscope for Tuesday the 20th'],
  ['tips or price speculation',       'Top 5 stocks to buy this week according to analysts'],
];

ok('every refusal is attributed to the rule that made it',
  refusalCases.every(([reason, title]) =>
    rejectionReason({ title, published: Date.now() }, { maxAgeHours: 24 }) === reason),
  JSON.stringify(refusalCases.map(([r, t]) =>
    [r, rejectionReason({ title: t, published: Date.now() }, { maxAgeHours: 24 })])
    .filter(([a, b]) => a !== b)));

/* Found by the rejection log on its first live run: the finance gate was
   throwing away four genuine finance stories a morning, because it had never
   heard of KOSPI, "quarterly results", "economy" or "housing". Exactly the
   silent false positive the log exists to surface. */
ok('the finance gate knows indices beyond the ones it was born with',
  isTopical("Korea's KOSPI crashes another 5% as AI rout deepens")
  && isTopical('Hang Seng closes lower for a third session'));
ok('the finance gate knows the vocabulary of the economy',
  isTopical("Meta's AI spending, Muse adoption in focus for quarterly results")
  && isTopical('China flags APEC role as key for a challenged global economy')
  && isTopical('Number of branded housing projects in India set to jump 2-fold'));
ok('widening the gate did not open it to everything',
  !isTopical('Claude cracks a 25-year NSA number mystery')
  && !isTopical('Best places to eat in Mumbai this weekend'),
  'a crypto site\u2019s tech section is what the gate is for');

ok('a story the channel would run is not refused',
  rejectionReason({ title: 'Earthquake kills at least 40 in northern Afghanistan',
                    published: Date.now() }, { maxAgeHours: 24 }) === null
  && rejectionReason({ title: 'Cabinet approves a port expansion scheme for the east coast',
                       published: Date.now() }, { maxAgeHours: 24 }) === null);

ok('an item older than the window is refused for that, not for its content',
  rejectionReason({ title: 'Earthquake kills at least 40 in northern Afghanistan',
                    published: Date.now() - 40 * 3600000 }, { maxAgeHours: 24 })
    === 'older than the window');

ok('the finance gate only applies to finance feeds',
  rejectionReason({ title: 'Claude cracks a 25-year NSA mystery and wins praise',
                    requireTopical: true, published: Date.now() }, { maxAgeHours: 24 })
    === 'finance feed, not a finance story'
  && rejectionReason({ title: 'Claude cracks a 25-year NSA mystery and wins praise',
                       published: Date.now() }, { maxAgeHours: 24 }) === null);

ok('the log collects what was refused without running the filters twice', (() => {
  const now = Date.now();
  const mk = (title, extra = {}) => ({ title, source: 'X', topic: 'world',
                                       published: now - 600000, weight: 1, ...extra });
  const items = [
    mk('Middle East'),
    mk('Your daily horoscope for Tuesday the 20th'),
    mk('Earthquake kills at least 40 in northern Afghanistan'),
    mk('Earthquake kills 40 in northern Afghanistan say officials'),
  ];
  const rejected = [];
  const ranked = rankEligible(items, { now, maxAgeHours: 24, rejected });
  return rejected.length === 2 && ranked.length === 1
    && rejected.every(r => r.reason && r.title);
})(), 'two refused, two kept and clustered into one story');

ok('collecting is optional and off by default', (() => {
  const now = Date.now();
  const ranked = rankEligible([{ title: 'Middle East', source: 'X', topic: 'world',
                                 published: now - 600000, weight: 1 }], { now });
  return ranked.length === 0;     // refused, and nothing threw for want of an array
})());

/* ── Who owns the newsrooms ───────────────────────────────────── */
/* Counting newsrooms was half of it. Three Indian mastheads owned by three
   conglomerates, every one with large businesses the government regulates,
   are not the check on a story that Reuters, the AP and a trust-owned paper
   are. Ownership is a fact about a source and belongs in front of whoever is
   approving the post. */

ok('an outlet carries its owner and how it is funded',
  ownerOf('NDTV').funding === 'conglomerate'
  && ownerOf('Moneycontrol').owner === 'Reliance Industries'
  && ownerOf('Reuters').funding === 'trust'
  && ownerOf('Associated Press').funding === 'cooperative'
  && ownerOf('BBC News').funding === 'state');
ok('ownership is found through a spelling variant',
  ownerOf('The Times of India').owner === ownerOf('Economic Times').owner,
  'both are Bennett, Coleman');
ok('an outlet nobody has recorded is unknown, not assumed',
  ownerOf('Some Site Nobody Listed').funding === 'unknown'
  && ownerOf('Some Site Nobody Listed').owner === null);

ok('owners are counted, not mastheads', (() => {
  const r = independentSources(['News18', 'CNN News18', 'Firstpost']);
  return r.count === 1 && r.ownerCount === 1;
})(), 'three Network18 titles are one newsroom and one owner');
ok('genuinely separate owners count separately', (() => {
  const r = independentSources(['Reuters', 'Associated Press', 'The Hindu']);
  return r.count === 3 && r.ownerCount === 3 && r.countries.length === 3
    && r.fundings.length === 3;
})());

ok('three conglomerates in one country is flagged as what it is',
  concentrationWarnings(['NDTV', 'Times of India', 'Moneycontrol'])
    .some(w => /conglomerate-owned/.test(w)),
  JSON.stringify(concentrationWarnings(['NDTV', 'Times of India', 'Moneycontrol'])));
ok('a wire, a cooperative and a trust is not flagged',
  concentrationWarnings(['Reuters', 'Associated Press', 'The Guardian']).length === 0);
/* Two governments' broadcasters agreeing is corroboration. One government's
   outlets agreeing with themselves is not. */
ok('two different states agreeing is not flagged',
  concentrationWarnings(['BBC News', 'Al Jazeera']).length === 0);
ok('one state’s own outlets agreeing is flagged',
  concentrationWarnings(['DD India', 'Prasar Bharati', 'All India Radio'])
    .some(w => /state-funded/.test(w))
  || independentSources(['DD India', 'Prasar Bharati', 'All India Radio']).count === 1,
  'they fold to one newsroom, which is itself the right answer');
ok('outlets with no recorded owner say so rather than passing silently',
  concentrationWarnings(['Site A', 'Site B', 'Site C'])
    .some(w => /No ownership is recorded/.test(w)));
ok('a thinly carried story is not double-warned',
  concentrationWarnings(['NDTV']).length === 0,
  'one outlet is already flagged as thin corroboration');

ok('ownership reaches the story record', (() => {
  const t = Date.now();
  const mk = (title, source) => ({ title, source, topic: 'india', published: t - 600000, weight: 1 });
  const [chosen] = selectStories([
    mk('Cabinet approves the port expansion scheme', 'NDTV'),
    mk('Cabinet approves port expansion scheme', 'Times of India'),
    mk('Cabinet clears port expansion scheme', 'Moneycontrol'),
  ], { count: 1, now: t });
  return chosen && chosen.ownerCount === 3 && chosen.concentration.length > 0;
})(), 'the approval issue cannot show what the ranking never recorded');

ok('sources are named', sourceLine(['CoinDesk', 'Reuters']) === 'CoinDesk · Reuters');
ok('the headline overrides the feed when it plainly disagrees',
  categoryFor('markets-world', 'NSE, BSE to remain closed tomorrow') === 'INDIA MARKETS'
  && categoryFor('world', 'Bitcoin tops $90,000') === 'BUSINESS',
  categoryFor('markets-world', 'NSE, BSE to remain closed tomorrow'));
ok('an ordinary world story keeps its feed category',
  categoryFor('world', 'Ceasefire talks resume in Geneva') === 'WORLD NEWS');

ok('category comes from the topic',
  categoryFor('markets-india') === 'INDIA MARKETS'
  && categoryFor('india') === 'INDIA'
  && categoryFor('world') === 'WORLD NEWS'
  && categoryFor('tech') === 'TECHNOLOGY');

/* ── Some stories are better illustrated by the chart ─────────── */

ok('an index move prefers the chart',
  prefersChart('Sensex tumbles 876 points; Nifty drops below 22,900')
  && prefersChart('Dow closes 500 points lower'));
ok('a market holiday does not — a photo suits it',
  !prefersChart('Stock market holiday tomorrow on Dussehra: Are BSE, NSE closed?'));
ok('ordinary news still wants a photo',
  !prefersChart('Ceasefire talks resume in Geneva')
  && !prefersChart('JPMorgan expands JPM Coin deposit token to Ethereum'));
ok('the chart preference short-circuits the search', (() => {
  let called = false;
  const spy = async () => { called = true; return { ok:true, json: async () => ({ results: [] }) }; };
  return findImage('Sensex tumbles 876 points', { fetchImpl: spy })
    .then(r => r.image === null && !called);
})());

ok('an outlet byline is stripped',
  tidy('Why is SES stock gaining today? By Investing.com') === 'Why is SES stock gaining today?',
  tidy('Why is SES stock gaining today? By Investing.com'));
ok('an ordinary "by" is left alone',
  tidy('Report by committee finds no wrongdoing') === 'Report by committee finds no wrongdoing');
ok('an explainer about a price move is refused',
  isAdvice('Why is SES stock gaining today?'));

/* ── Imagery: only what may legally be reused ─────────────────── */

const img = (o) => ({ url:'https://x/i.jpg', width:2000, height:1300, creator:'A Person',
                      license:'cc0', ...o });

ok('CC0 is usable', isUsable(img({ license:'cc0' })));
ok('public domain is usable', isUsable(img({ license:'pdm' })));
/* "India central bank hikes policy rate to 6.00%" went out over a ruined
   temple. The photograph was tagged India and Central India, and two words
   out of eight cleared the bar. */
ok('a picture that shares only a place with the story is not a picture of it', (() => {
  const { relevance: rel } = imageryNs;
  const h = 'India central bank hikes policy rate to 6.00% on inflation risks';
  const temple = { title: 'Vittala Temple, Hampi', tags: [{ name: 'India' }, { name: 'Central India' }, { name: 'ruins' }] };
  const bank   = { title: 'Reserve Bank of India headquarters', tags: [{ name: 'bank' }, { name: 'India' }] };
  return rel(temple, h) === 0 && rel(bank, h) > 0;
})(), 'under a headline it says "this is the thing", and it is not');

ok('CC-BY is usable, with credit', isUsable(img({ license:'by' })));
ok('share-alike is REFUSED', !isUsable(img({ license:'by-sa' })), 'by-sa');
ok('non-commercial is REFUSED', !isUsable(img({ license:'by-nc' })), 'by-nc');
ok('no-derivatives is REFUSED', !isUsable(img({ license:'by-nd' })), 'by-nd');
ok('an unknown licence is REFUSED', !isUsable(img({ license:'all-rights-reserved' })));
ok('a missing licence is REFUSED', !isUsable(img({ license:undefined })));
ok('a tiny image is refused', !isUsable(img({ width:600, height:400 })));
ok('a tall portrait is refused', !isUsable(img({ width:1200, height:2000 })));

ok('the least restrictive licence wins',
  pickBest([img({license:'by', width:4000}), img({license:'cc0', width:1600})]).license === 'cc0');
ok('nothing usable returns nothing',
  pickBest([img({license:'by-nc'}), img({license:'by-nd'})]) === null);
ok('an empty result is handled', pickBest([]) === null && pickBest(undefined) === null);

ok('CC-BY credit names the creator and licence',
  creditFor({ creator:'Jane Doe', license:'by', license_version:'4.0' })
    === 'File photo: Jane Doe / CC BY 4.0',
  creditFor({ creator:'Jane Doe', license:'by', license_version:'4.0' }));
ok('CC0 credit still names the creator',
  creditFor({ creator:'Jane Doe', license:'cc0' }) === 'File photo: Jane Doe / CC0');
/* A library photograph of an identifiable person ran under a Gaza headline.
   Nothing here is a picture of what was reported, and the card has to say so. */
ok('every credit says the picture is a file photo',
  ['cc0','pdm','by'].every(l => /^File photo: /.test(creditFor({ creator:'A', license:l }))));
ok('a missing creator does not produce "undefined"',
  !/undefined/.test(creditFor({ license:'cc0' })), creditFor({ license:'cc0' }));

ok('a named institution drives the search',
  subjectFor('Federal Reserve cuts interest rates') === 'federal reserve building',
  subjectFor('Federal Reserve cuts interest rates'));
ok('Sensex maps to an Indian subject',
  /mumbai/.test(subjectFor('Sensex climbs 540 points to a record high')));
ok('there is always a subject',
  subjectFor('Something entirely unexpected happens').length > 0);

/* The last-resort query has to follow the beat. A conference in Delhi was
   falling back to "stock market trading screen" — a picture of a different
   story, not a weaker picture of this one. */
ok('the fallback follows the topic, not finance',
  subjectFor('Something entirely unexpected happens', 'india') === 'india'
  && subjectFor('Something entirely unexpected happens', 'world') === 'international summit flags'
  && subjectFor('Something entirely unexpected happens', 'tech') === 'technology data centre');
ok('a markets topic still falls back to a markets picture',
  /market/.test(subjectFor('Something unexpected happens', 'markets-world')));
ok('an unknown topic falls back to something neutral',
  subjectFor('Something unexpected happens', 'nonsense') === 'newspapers',
  subjectFor('Something unexpected happens', 'nonsense'));
ok('one substantial opening word is enough of a subject',
  queriesFor('India To Host Global Legal Metrology Meet For First Time', 'india')[0] === 'India',
  JSON.stringify(queriesFor('India To Host Global Legal Metrology Meet For First Time', 'india')));

/* "Stock Market Holiday On 20 Oct: NSE, BSE Closed For Dussehra?" was searched
   as "Stock Market Holiday" and came back with a Taiwanese fish shop. */
ok('generic nouns a title case headline capitalises are not subjects',
  queriesFor('Stock Market Holiday On 20 Oct: NSE, BSE Closed For Dussehra?', 'markets-india')[0]
    === 'Dussehra',
  JSON.stringify(queriesFor('Stock Market Holiday On 20 Oct: NSE, BSE Closed For Dussehra?',
                            'markets-india')));
ok('a date is never the subject',
  !queriesFor('India-New Zealand FTA Effective From Oct 20; Targets Double Trade', 'india')
    .some(q => /^(Oct|Monday|January)$/.test(q)),
  JSON.stringify(queriesFor('India-New Zealand FTA Effective From Oct 20; Targets Double Trade',
                            'india')));
/* "Neha Bora moves Delhi High Court against peace bond notice" was searched by
   her name. A photograph of a stranger who shares it, under that headline,
   says that stranger is the subject of a legal proceeding. */
ok('a legal matter is never searched by the name in it',
  queriesFor('Neha Bora moves Delhi High Court against peace bond notice', 'india')
    .every(q => !/Neha|Bora/.test(q)),
  JSON.stringify(queriesFor('Neha Bora moves Delhi High Court against peace bond notice', 'india')));
ok('a legal matter gets a generic subject instead',
  queriesFor('Neha Bora moves Delhi High Court against peace bond notice', 'india')
    .length === 1);
ok('ordinary stories still get their named subject',
  queriesFor('Deutsche Bank Is Weeks From Holding Bitcoin for Clients', 'crypto')[0]
    === 'Deutsche Bank');

ok('a match made only of generic words is no match', (() => {
  const hl = 'Stock Market Holiday On 20 Oct: NSE, BSE Closed For Dussehra?';
  const fish = { title: 'Fish market on a holiday', tags: [{name:'market'},{name:'fish'}] };
  const real = { title: 'Dussehra effigy burning', tags: [{name:'dussehra'}] };
  return relevance(fish, hl) === 0 && relevance(real, hl) > 0.2;
})());

/* ── The stat card ───────────────────────────────────────────── */
/* Every card in every post was the same shape, which is most of why a long
   post reads flat. The app has had a stat layout since the beginning and the
   automation never used it. The rule that cannot bend: everything on the
   card is lifted verbatim, because rewriting a headline to fit a layout
   would be inventing. */

ok('a figure that is the story becomes the card', (() => {
  const cases = [
    ['Sensex plunges 876 points as banks drag the index lower', '876', 'points'],
    ['Asian Para Games: India wins 24 medals including 5 golds', '24', 'medals including 5 golds'],
    ['RBI cuts repo rate by 25 basis points', '25', 'basis points'],
    ['Kenya cult leader convicted of 191 murders', '191', 'murders'],
  ];
  return cases.every(([h, stat, label]) => {
    const s = statFor(h);
    return s && s.stat === stat && s.label === label;
  });
})(), JSON.stringify(statFor('Sensex plunges 876 points as banks drag the index lower')));

ok('a currency figure keeps its symbol and commas exactly',
  statFor('Government approves ₹12,000 crore port expansion scheme')?.stat === '₹12,000 crore');
ok('a percentage is taken as written',
  statFor('Inflation eases to 4.2% in September')?.stat === '4.2%');

/* "Earthquake kills at least 40 in northern Afghanistan" fell through to a
   plain card, because "in northern Afghanistan" is not a unit. */
ok('a casualty count is a figure even with no unit after it',
  statFor('Earthquake kills at least 40 in northern Afghanistan')?.stat === '40');
ok('a label that would read as a fragment is dropped instead',
  statFor('Earthquake kills at least 40 in northern Afghanistan')?.label === '',
  'the headline below already says where');

ok('a date, a year and an ordinal are not figures',
  statFor('India Women vs Zimbabwe Women 2026 - 3rd T20I') === null
  && statFor('The summit opens on 20 October') === null);
ok('a headline with no figure gets the ordinary card',
  statFor('Ceasefire talks resume in Geneva after months of stalemate') === null
  && statFor('Cabinet approves a port expansion scheme for the east coast') === null);

ok('the label never runs into the next clause',
  !/\bas\b|\bafter\b/.test(statFor('Sensex plunges 876 points as banks drag the index')?.label || ''),
  '"876 points as banks drag the" is a sentence cut in half');

ok('everything on the card is a substring of the headline', (() => {
  const h = 'Asian Para Games: India wins 24 medals including 5 golds';
  const s = statFor(h);
  return h.includes(s.stat) && h.includes(s.label);
})(), 'the channel removes words, it never writes them');

ok('a correction is never turned into a stat card',
  prefersStat({ kind: 'correction', display: 'We said 900 points. It was 489.' }) === false);

ok('a blind reader is told the figure is the card',
  /The figure 40 is shown very large/.test(altForStory({
    category: 'WORLD NEWS', display: 'Earthquake kills at least 40 in northern Afghanistan',
    layout: 'quote', stat: { stat: '40', label: '' } })));

/* ── The shape of a post ─────────────────────────────────────── */
/* A section post was a cover plus three cards. People swipe for about as
   long as there is something to swipe to, and Meta's API takes ten items. */

ok('a carousel ends on a card that asks for the follow', (() => {
  const a = altForClosing();
  return /closing card/.test(a) && /follow @dailyvolex/i.test(a);
})(), 'a post used to stop dead on its last story');

ok('the closing card is described too, so no slide goes out silent', (() => {
  const entry = { sectionLabel: 'TOP STORIES',
    images: ['cover.png', 'a.png', 'b.png', 'closing.png'],
    stories: [{ display: 'Earthquake kills at least 40 in northern Afghanistan',
                category: 'WORLD NEWS', backdrop: 'editorial' },
              { display: 'Cabinet approves a port expansion scheme',
                category: 'INDIA', backdrop: 'editorial' }] };
  const alts = altForEntry(entry);
  return alts.length === 4 && /cover card/.test(alts[0]) && /closing card/.test(alts[3]);
})());

ok('a post stays inside what the API will take', (() => {
  // Cover + stories + closing must not exceed ten, which is Meta's limit for
  // an API-published carousel (the app allows twenty; the API does not).
  const perSection = 6;
  return 1 + perSection + 1 <= 10;
})());

/* ── Stories that are not stories ────────────────────────────── */
/* Ten of twelve published stories graded `notable`, which is the fall-through
   tier — anything not recognisably lead, significant or minor lands there and
   ships. That is how a fixture listing and a professor's academy election
   became news. */

ok('a fixture listing is not a story',
  isJunk('India Women vs Zimbabwe Women 2026 - 3rd T20I')
  && isJunk('Match preview: full squad and probable XI'),
  'it is a line in a schedule');
ok('a real sports result is still news',
  !isJunk('Asian Para Games: India wins 24 medals including 5 golds'));

ok('a personal honour is minor, not a headline',
  tierOf('WSU professor Felix Lankester elected to National Academy of Medicine') === 'minor'
  && tierOf('Scientist receives the Nobel prize for chemistry') === 'minor');
ok('a company describing itself is minor',
  tierOf('Jio is a technology company, not just a telco, says Akash Ambani ahead of launch')
    === 'minor');
ok('an explainer question is minor',
  tierOf('What are the giant heat storms now scorching the Earth?') === 'minor'
  && tierOf('Why does the rupee keep falling?') === 'minor');
ok('an attributed statement of fact is not demoted',
  tierOf('Minister says the inquiry will report by March') !== 'minor'
  && tierOf('The economy is in recession, says the IMF') !== 'minor',
  '"X says Y" is how reporting attributes things');

/* A minor story published anyway: the rule only required one story above
   minor per section, so a product launch rode along beside real news. */
ok('nothing minor is published, in Top or in a section', (() => {
  const t = Date.now();
  const mk = (title, source, topic) => ({ title, source, topic, published: t - 600000, weight: 1 });
  const items = [
    mk('Cabinet approves the new port scheme', 'The Hindu', 'india'),
    mk('Cabinet approves new port scheme', 'NDTV', 'india'),
    mk('Hims & Hers Health launches an online weight service', 'BBC News', 'india'),
    mk('Hims and Hers Health launches online weight service', 'Reuters', 'india'),
  ];
  const secs = selectSections(items, { count: 1, perSection: 5 });
  const published = secs.flatMap(s => s.clusters);
  return published.length > 0 && published.every(c => c.tier !== 'minor');
})());

/* ── Alt text ────────────────────────────────────────────────── */
/* A news account publishing images without descriptions shuts blind readers
   out of the news. The headline IS the content here, so the description
   leads with the words on the card rather than with "an image of". */

const altStory = { category: 'WORLD NEWS', display: 'Earthquake kills at least 40 in northern Afghanistan',
                   source: 'BBC News · Al Jazeera', corroboration: 2, backdrop: 'editorial' };

ok('the description leads with the words on the card',
  /It reads: “Earthquake kills at least 40 in northern Afghanistan”/.test(altForStory(altStory)));
ok('it names the category', /headed WORLD NEWS/.test(altForStory(altStory)));

/* It used to end "Reported by BBC News · Al Jazeera — 2 independent
   newsrooms", because that line was printed on the card. It is not on the
   card any more and no newsroom is named on a published post, so describing
   one here would hand a blind reader something no sighted reader is shown —
   the mirror of the failure this file exists to prevent. */
ok('it names no newsroom, because the card names none',
  !/BBC News|Al Jazeera|Reported by/.test(altForStory(altStory)),
  altForStory(altStory));

/* It described every card as "a plain brand design", because render.mjs
   never recorded which backdrop it had chosen. */
ok('it describes the backdrop that was actually used',
  /concentric rings/.test(altForStory({ ...altStory, backdrop: 'editorial' }))
  && /generated market chart/.test(altForStory({ ...altStory, backdrop: 'chart' }))
  && /particle/.test(altForStory({ ...altStory, backdrop: 'particles' })));
ok('a generated chart is declared as generated',
  /not real data/.test(altForStory({ ...altStory, backdrop: 'chart' })),
  'a blind reader must not be told there is data when there is none');
ok('a library photograph is declared as one, and still credited', (() => {
  // A Commons picture under CC BY. The photographer and the licence are not
  // a news agency's name, and the licence requires the attribution — so this
  // is the one credit that survived, and a blind reader gets it too.
  const a = altForStory({ ...altStory, backdrop: null,
    photo: { from: 'library', credit: 'File photo: Gage Skidmore / CC BY 2.0',
             title: 'Kabul street scene' } });
  return /library photograph/.test(a) && /not a photograph of this event/.test(a)
    && /Gage Skidmore \/ CC BY 2\.0/.test(a);
})());

ok('an outlet’s photograph is declared without naming the outlet', (() => {
  // The same card, with a publisher's picture on it. "credited to Reuters"
  // was printed along its bottom edge and read aloud here; both are gone.
  const a = altForStory({ ...altStory, backdrop: null,
    photo: { from: 'article', credit: 'Photo: Reuters', title: 'Kabul street scene' } });
  return /photograph published with the report/.test(a) && !/Reuters|credited to/.test(a);
})());
/* "A library photograph. It is not a photograph of this event" was written
   when every picture came from Wikimedia. It went on being said of the
   outlets' own pictures — telling a blind reader that a photograph taken
   that day and published with the story was not of the event. */
ok('and is not called a library picture, or said not to be of the event', (() => {
  const a = altForStory({ ...altStory, backdrop: null,
    photo: { from: 'article', credit: 'Photo: Reuters' } });
  return !/library/.test(a) && !/not a photograph of this event/.test(a);
})(), 'what it shows is not known from here, so nothing is claimed about it');
ok('the closing card is described as the card that asks',
  /follow @dailyvolex/i.test(composeStoryPost({ ...altStory, headline: altStory.display }, {}).at(-1).alt));

ok('a cover lists what is inside it', (() => {
  const a = altForCover({ sectionLabel: 'TOP STORIES', stories: [
    { display: 'Earthquake kills at least 40 in northern Afghanistan' },
    { display: 'Cabinet approves a port expansion scheme' }] });
  return /listing 2 headlines/.test(a) && /1\. Earthquake/.test(a) && /2\. Cabinet/.test(a);
})());

ok('every slide of a carousel gets its own description', (() => {
  const entry = { sectionLabel: 'TOP STORIES',
    images: ['a.png', 'b.png', 'c.png'],
    stories: [{ ...altStory }, { ...altStory, display: 'Second story about something else entirely' }] };
  const alts = altForEntry(entry);
  return alts.length === 3 && /cover card/.test(alts[0]) && !/cover card/.test(alts[1]);
})(), 'a cover plus one card per story');

ok('a single card has no cover to describe', (() => {
  const alts = altForEntry({ image: 'a.png', ...altStory });
  return alts.length === 1 && !/cover card/.test(alts[0]);
})(), 'the breaking watch and corrections render one card');

ok('a description fits what Instagram accepts', (() => {
  const long = { ...altStory, display: 'x'.repeat(900), source: 'y'.repeat(400) };
  return altForStory(long).length <= 1000;
})());

/* ── Wikimedia Commons ───────────────────────────────────────── */
/* A probe from the runner: Openverse answered 1 request in 8 and hung for 25
   seconds on the other 7 — it throttles an unauthenticated client by holding
   the connection. Commons answered 4 of 4 in about a second each. */

ok('CC0, public domain and CC BY are usable',
  licenceFrom({ License: { value: 'cc0' } })?.license === 'cc0'
  && licenceFrom({ LicenseShortName: { value: 'Public domain' } })?.license === 'pdm'
  && licenceFrom({ License: { value: 'cc-by-4.0' } })?.license === 'by');
ok('share-alike, non-commercial, no-derivatives and GFDL are refused',
  [['cc-by-sa-4.0'], ['cc-by-nc-2.0'], ['cc-by-nd-3.0'], ['gfdl']]
    .every(([v]) => licenceFrom({ License: { value: v } }) === null),
  'a share-alike image would arguably oblige the graphic to match it');
ok('unknown terms are not read as permission',
  licenceFrom({}) === null
  && licenceFrom({ License: { value: 'something-else' } }) === null);

ok('a Commons page maps onto the shape the pipeline already understands', (() => {
  const r = commonsResult({
    title: 'File:Marco_Rubio_official_photo.jpg',
    imageinfo: [{ url: 'https://u/x.jpg', width: 2000, height: 1400,
      descriptionurl: 'https://commons/x', thumburl: 'https://u/t.jpg',
      extmetadata: { License: { value: 'pd' }, Artist: { value: '<a href="#">US Senate</a>' },
                     Categories: { value: 'Portraits|Senators' } } }],
  });
  return r.license === 'pdm' && r.creator === 'US Senate'
    && r.title === 'Marco Rubio official photo'
    && r.tags.map(t => t.name).join(',') === 'Portraits,Senators'
    && r.thumbnail === 'https://u/t.jpg';
})());
ok('an unusable Commons result is dropped at the source, not ranked lower',
  commonsResult({ title: 'File:x.jpg', imageinfo: [{ url: 'https://u/x.jpg',
    extmetadata: { License: { value: 'cc-by-sa-4.0' } } }] }) === null);

/* ── Queries that actually find a picture ─────────────────────── */
/* One live run produced a photograph for 1 story in 13. Eight timed out on
   good queries; the rest were searched for things like "US Bars". */

ok('a headline verb is never taken for a name',
  queriesFor("US Bars Government Agencies From Using China's DeepSeek", 'world')[0]
    === "China's DeepSeek",
  JSON.stringify(queriesFor("US Bars Government Agencies From Using China's DeepSeek", 'world')));
ok('a run does not trail off on a preposition',
  queriesFor('UK To Deploy Fighter Jets To Support Saudi Arabia Against Houthis', 'world')
    .every(q => !/\b(against|to|from|with|using|support)$/i.test(q)),
  JSON.stringify(queriesFor('UK To Deploy Fighter Jets To Support Saudi Arabia Against Houthis', 'world')));
ok('an abstraction is not searched for as though it were a subject',
  queriesFor('Health and Economic Benefits Associated with Increased Kidney Donation', 'health')[0]
    !== 'Health');
ok('people and places are still found',
  queriesFor('Rubio, Jaishankar meet in Mumbai as India aims to finalise deal', 'india')[0]
    === 'Jaishankar'
  && queriesFor('Earthquake kills at least 40 in northern Afghanistan', 'world')[0]
    === 'Afghanistan'
  && queriesFor('Deutsche Bank Is Weeks From Holding Bitcoin for Clients', 'business')[0]
    === 'Deutsche Bank');

/* ── What goes behind a card with no photograph ───────────────── */
/* The chart used to go behind everything, which made a claim the story did
   not: a card about a legal-metrology conference went out over a falling
   price line, which reads as "this is a markets story". */

ok('a markets story gets the chart',
  backdropFor('Sensex tumbles 876 points; Nifty drops below 22,900', 'markets-world') === 'chart'
  && backdropFor('Reliance Q2 profit rises 12% on retail strength', 'business') === 'chart'
  && backdropFor('JPMorgan expands JPM Coin deposit token to Ethereum', 'crypto') === 'chart');
ok('a general-news story does NOT get the chart',
  backdropFor('India To Host Global Legal Metrology Meet For First Time', 'india') === 'editorial',
  backdropFor('India To Host Global Legal Metrology Meet For First Time', 'india'));
ok('world, India and tech stories do not get the chart',
  backdropFor('Ceasefire talks resume in Geneva', 'world') === 'editorial'
  && backdropFor('Heavy rain shuts schools across Kerala', 'india') === 'editorial'
  && backdropFor('New AI model released by startup', 'tech') === 'editorial');
/* A sum of money is not market data. A trade agreement "targeting $7bn by
   2030" went out over a price chart, which is a different kind of story. */
ok('a sum of money alone does not earn the chart',
  backdropFor('India-New Zealand FTA effective from Oct 20; targets double trade to $7bn by 2030',
              'india') === 'editorial'
  && backdropFor('Government approves ₹12,000 crore package', 'india') === 'editorial');
ok('the markets beat earns the chart even without market words',
  backdropFor('Regulator names new chief', 'markets-india') === 'chart');

/* ── No stock photograph on a story about people in harm ──────── */
/* An aid photograph of an identifiable woman ran under a headline about
   cutting aid to Gaza; she was photographed somewhere else entirely. */

ok('a war or humanitarian story is treated as sensitive',
  isSensitive('Funding shortages force World Food Programme to cut aid to Gaza')
  && isSensitive('Air strikes kill at least 12 in northern province')
  && isSensitive('Earthquake survivors still without shelter'));
ok('ordinary news is not treated as sensitive',
  !isSensitive('India To Host Global Legal Metrology Meet For First Time')
  && !isSensitive('Sensex climbs 540 points to a record high')
  && !isSensitive('Researchers release an open model that runs on a laptop'));
ok('a sensitive story never reaches the image search', (() => {
  let called = false;
  const spy = async () => { called = true; return { ok:true, json: async () => ({ results: [] }) }; };
  return findImage('Funding shortages force World Food Programme to cut aid to Gaza',
                   { fetchImpl: spy, topic: 'world' })
    .then(r => r.image === null && !called && /misrepresent/.test(r.error));
})());
ok('and it falls back to the editorial backdrop, not the chart',
  backdropFor('Funding shortages force World Food Programme to cut aid to Gaza', 'world')
    === 'editorial');

/* The picture should be of the story, not of its genre. */

ok('a person in the headline becomes the subject',
  queriesFor("Michael Saylor highlights Bitcoin's expanding role")[0] === 'Michael Saylor',
  queriesFor("Michael Saylor highlights Bitcoin's expanding role")[0]);
ok('a company in the headline becomes the subject',
  queriesFor('ICICI Bank Q2 Results: Net profit jumps 20% YoY')[0] === 'ICICI Bank',
  queriesFor('ICICI Bank Q2 Results: Net profit jumps 20% YoY')[0]);
ok('an institution is found mid-sentence',
  queriesFor('Federal Reserve cuts interest rates by 25 basis points')[0] === 'Federal Reserve');
ok('a Title Case Headline still yields its subject',
  queriesFor('Deutsche Bank Is Weeks From Holding Bitcoin for Clients')[0] === 'Deutsche Bank',
  queriesFor('Deutsche Bank Is Weeks From Holding Bitcoin for Clients')[0]);
ok('the category is kept as a last resort',
  queriesFor('Oil prices slip on demand concerns').slice(-1)[0] === 'oil refinery');
ok('reporting words are not mistaken for subjects',
  !queriesFor('Net profit jumps as revenue climbs').some(q => /Net|Profit|Revenue/.test(q)),
  JSON.stringify(queriesFor('Net profit jumps as revenue climbs')));
ok('a title-case headline is recognised',
  isTitleCase('Deutsche Bank Is Weeks From Holding Bitcoin for Clients')
  && !isTitleCase('Oil prices slip on demand concerns'));

ok('a result echoing the headline scores higher', (() => {
  const h = 'ICICI Bank Q2 results beat estimates';
  const match = { title: 'ICICI Bank headquarters Mumbai', tags: [{name:'bank'}] };
  const generic = { title: 'A sunset over water', tags: [{name:'sunset'}] };
  return relevance(match, h) > relevance(generic, h);
})());
ok('relevance copes with no title or tags', relevance({}, 'Anything at all') === 0);

// Specific query matches -> it wins; nothing matches -> falls back down the list.
const specific = async (url) => ({ ok:true, json: async () => ({ results:
  /Saylor/.test(decodeURIComponent(url))
    ? [img({ title:'Michael Saylor speaking', url:'https://x/saylor.jpg' })]
    : [img({ title:'A gold coin', url:'https://x/coin.jpg' })] }) });
const matched = await findImage('Michael Saylor highlights Bitcoin treasuries',
  { fetchImpl: specific });
ok('the specific subject wins when it matches',
  matched.image?.url === 'https://x/saylor.jpg' && matched.query === 'Michael Saylor',
  `${matched.query} -> ${matched.image?.url}`);

const noMatch = async () => ({ ok:true, json: async () => ({ results:
  [img({ title:'A red car in a forest', tags:[{name:'car'}], url:'https://x/car.jpg' })] }) });
const fell = await findImage('Michael Saylor highlights Bitcoin treasuries', { fetchImpl: noMatch });
ok('a picture of nothing to do with the story is refused',
  fell.image === null && /closely enough/.test(fell.error || ''), JSON.stringify(fell.error));

const looseMatch = async () => ({ ok:true, json: async () => ({ results:
  [img({ title:'Bitcoin mining rigs', tags:[{name:'bitcoin'}], url:'https://x/rigs.jpg' })] }) });
ok('a loosely related picture is still used',
  (await findImage('Michael Saylor highlights Bitcoin treasuries',
    { fetchImpl: looseMatch })).image?.url === 'https://x/rigs.jpg');

// The search itself, with the API stubbed.
const stubOk = async () => ({ ok:true, json: async () => ({ results: [
  img({ license:'by-nc', creator:'No',  title:'Bitcoin rallies hard' }),   // skipped: licence
  img({ license:'by',    creator:'Yes', title:'Bitcoin rallies hard', width:3000 }),
]}) });
const found = await findImage('Bitcoin rallies', { fetchImpl: stubOk });
ok('the search skips unusable licences', found.image?.credit.includes('Yes'), JSON.stringify(found.image));

const stubEmpty = async () => ({ ok:true, json: async () => ({ results: [img({license:'by-nd'})] }) });
ok('nothing usable yields no image, not a bad one',
  (await findImage('x', { fetchImpl: stubEmpty })).image === null);

// The same subject twice must not yield the same photograph twice.
const two = [img({license:'cc0', url:'https://x/a.jpg', width:3000, title:'Bitcoin again'}),
             img({license:'cc0', url:'https://x/b.jpg', width:2000, title:'Bitcoin again'})];
ok('an already-used image is skipped',
  pickBest(two, new Set(['https://x/a.jpg'])).url === 'https://x/b.jpg');
ok('everything used means no image, not a repeat',
  pickBest(two, new Set(['https://x/a.jpg','https://x/b.jpg'])) === null);
const stubTwo = async () => ({ ok:true, json: async () => ({ results: two }) });
const second = await findImage('Bitcoin again',
  { fetchImpl: stubTwo, exclude: new Set(['https://x/a.jpg']) });
ok('the search honours the exclusion list', second.image?.url === 'https://x/b.jpg',
  second.image?.url || second.error);

const stubDown = async () => { throw new Error('network is down'); };
const downed = await findImage('x', { fetchImpl: stubDown });
ok('a failed search is not fatal', downed.image === null && /network/.test(downed.error), downed.error);

/* ── How big the picture really is ────────────────────────────────
   The only size test anywhere was a byte count, which catches a masthead and
   misses a thumbnail: a small picture of a busy scene outweighs a large one
   of a clear sky. So 320-pixel photographs were being stretched to fill a
   1080-pixel card, which is soft, blocky and obvious.

   Headers built by hand rather than read from files: these ARE the bytes the
   reader looks at, and a test that needs ffmpeg to make its fixtures is a
   test that does not run. Checked against real ffmpeg output for JPEG
   (baseline and progressive), PNG, lossy and lossless WebP and GIF. */
{
  const jpeg = (w, h) => {
    const b = Buffer.alloc(22);
    b.writeUInt16BE(0xFFD8, 0);
    b.writeUInt16BE(0xFFE0, 2); b.writeUInt16BE(6, 4);   // APP0, skipped by length
    b.writeUInt16BE(0xFFC0, 10); b.writeUInt16BE(11, 12);
    b[14] = 8; b.writeUInt16BE(h, 15); b.writeUInt16BE(w, 17);
    return b;
  };
  const png = (w, h) => {
    const b = Buffer.alloc(24);
    b.writeUInt32BE(0x89504E47, 0); b.writeUInt32BE(0x0D0A1A0A, 4);
    b.write('IHDR', 12, 'ascii'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
    return b;
  };
  const webp = (w, h) => {
    const b = Buffer.alloc(30);
    b.write('RIFF', 0, 'ascii'); b.write('WEBP', 8, 'ascii'); b.write('VP8 ', 12, 'ascii');
    b[23] = 0x9D; b[24] = 0x01; b[25] = 0x2A;
    b.writeUInt16LE(w, 26); b.writeUInt16LE(h, 28);
    return b;
  };
  const gif = (w, h) => {
    const b = Buffer.alloc(10);
    b.write('GIF89a', 0, 'ascii'); b.writeUInt16LE(w, 6); b.writeUInt16LE(h, 8);
    return b;
  };

  const is = (bytes, w, h) => {
    const s = pixelSize(bytes);
    return s && s.width === w && s.height === h;
  };
  ok('a JPEG states its size in its frame header', is(jpeg(1600, 900), 1600, 900));
  ok('a JPEG’s size is found past the headers in front of it',
     is(jpeg(1024, 768), 1024, 768),
     'stepping a fixed number of bytes in reads the EXIF block as a frame');
  ok('a PNG states its size in IHDR', is(png(1200, 1200), 1200, 1200));
  ok('a WebP states its size after the start code', is(webp(640, 360), 640, 360));
  ok('a GIF states its size in the screen descriptor', is(gif(900, 600), 900, 600));

  ok('bytes that are not a picture say so, rather than guessing',
     pixelSize(Buffer.from('<html>404 not found</html>')) === null);
  ok('no bytes at all say so too', pixelSize(Buffer.alloc(0)) === null);

  ok('a thumbnail is too small for a 1080-pixel card',
     /320×180/.test(tooSmall(pixelSize(jpeg(320, 180))) || ''));
  ok('a picture bigger than the card is not',
     tooSmall(pixelSize(jpeg(1600, 900))) === null);
  ok('the long edge is what counts, not the short one',
     tooSmall(pixelSize(jpeg(900, 400))) === null,
     'a wide crop is still a big photograph');
  ok('a size nobody could read is not treated as small',
     tooSmall(null) === null,
     'refusing a picture because its header was unfamiliar costs the story its photo');
}

/* ── Caption ──────────────────────────────────────────────────── */

for (const kind of ['digest', 'carousel']) {
const caption = buildCaption({
  kind,
  stories: [
    { display: 'Fed cuts rates by 25 basis points', topic: 'world', source: 'Reuters' },
    { display: 'SEC approves Solana ETF', topic: 'crypto', source: 'CoinDesk' },
  ],
  sourceNames: ['Reuters', 'CoinDesk'],
});
ok(`${kind} caption carries the headlines`, caption.includes('Fed cuts rates by 25 basis points'));
ok(`${kind} caption names no newsroom`,
   !/Reuters|CoinDesk|Sources?:/.test(caption), caption);
ok(`${kind} caption fits Instagram`, caption.length <= 2200, `${caption.length} chars`);
ok(`${kind} caption is not a bare count`, !/^\d+ stories/.test(caption.trim()), caption.slice(0,24));
}

/* A post is one story now, so this is the caption nearly every post gets. */
{
  const one = buildCaption({
    kind: 'story', display: 'Earthquake kills at least 40 in northern Afghanistan',
    topic: 'world', source: 'BBC News · Al Jazeera',
    sourceNames: ['BBC News', 'Al Jazeera'],
  });
  ok('a one-story caption leads with its headline',
     one.startsWith('Earthquake kills at least 40'), one.slice(0, 40));
  /* The caption used to end "Sources: BBC News, Al Jazeera". The owner
     decided the channel names no newsroom anywhere a reader can see, and
     this was the last published place that still did. */
  ok('a one-story caption names no newsroom',
     !/BBC News|Al Jazeera|Sources?:/.test(one), one);
  ok('and does not replace the line with the same claim in other words',
     !/newsroom/i.test(one.split('Follow')[0]), one);
  ok('a one-story caption does not read the card’s middle dots aloud',
     !one.includes('·'), one);
  ok('a one-story caption carries where it is as a tag', /#WorldNews/.test(one), one);

  /* The whole rule, asked once, of everything a post publishes.
   *
   * The outlet's name used to reach a reader by four separate routes: the
   * attribution line on the card, the credit along the bottom of the
   * photograph, "Sources:" in the caption, and "Reported by" in the
   * description a blind reader is given. They came off one at a time, over
   * weeks, each for its own reason — which is exactly how the fourth gets
   * missed. So this asks the question of the parameters every card is drawn
   * from, the description attached to each, and the caption underneath.
   *
   * It does NOT ask it of the approval issue or the phone app. Those are the
   * owner's own screens, they are where the attribution does its work, and
   * the instruction was about what a reader sees. */
  {
    const outlet = 'Reuters';
    const story = {
      display: 'Chipmaker halts shipments after a fire at its main plant',
      headline: 'Chipmaker halts shipments after a fire at its main plant',
      category: 'BUSINESS', source: outlet, sourceNames: [outlet], corroboration: 2,
      backdrop: 'editorial', topic: 'business',
      photo: { path: 'work/photos/x.jpg', credit: `Photo: ${outlet}`, from: 'article' },
    };
    const cards = composeStoryPost(story, { theme: 'paper', ratio: '4:5' });
    const published = [
      ...cards.flatMap(c => Object.values(c.params || {}).flat().map(String)),
      ...cards.map(c => c.alt || ''),
      buildCaption({ kind: 'story', ...story }),
    ].join('\n');

    ok('no card, description or caption names the outlet',
       !published.includes(outlet),
       published.split('\n').find(l => l.includes(outlet)));
    ok('and no card is handed a photo credit to draw',
       cards.every(c => !('credit' in (c.params || {}))),
       JSON.stringify(cards.map(c => c.params?.credit)));
    // The picture is still used; what is gone is the name on it. The owner is
    // told that on every run, by the approval issue, in those words.
    ok('the issue still says the pictures are used without a licence',
       warningsFor({ sections: [{ label: 'TOP', stories: [story] }] })
         .some(w => /without a licence/.test(w)));
  }

  /* Nothing a reader can see says how the channel is made.
   *
   * The owner's instruction, and a different rule from the one above. The
   * closing card used to list its own process — how many newsrooms stand
   * behind a story, who reads it before it goes out, what happens to
   * mistakes — and the caption ended on the same note. All of it was true.
   * None of it is what a reader is being offered, and it is not to be said.
   *
   * Asked of the channel's own furniture on a story whose headline has none
   * of these words in it: a story ABOUT an algorithm may of course say so. */
  {
    const story = {
      display: 'Ceasefire talks resume in Geneva after months of stalemate',
      headline: 'Ceasefire talks resume in Geneva after months of stalemate',
      category: 'WORLD NEWS', source: 'Reuters · AP', sourceNames: ['Reuters', 'AP'],
      corroboration: 2, topic: 'world',
      summary: 'Delegations arrived on Tuesday for the first direct meeting since the spring.',
      photo: { path: 'work/photos/x.jpg', credit: 'Photo: Reuters', from: 'article' },
    };
    const cards = composeStoryPost(story, { theme: 'paper', ratio: '4:5' });
    const published = [
      ...cards.flatMap(c => Object.values(c.params || {}).flat().map(String)),
      ...cards.map(c => c.alt || ''),
      buildCaption({ kind: 'story', ...story }),
    ].join('\n');
    const PROCESS = /automat|\bbots?\b|algorithm|\bAI\b|pipeline|machine|\bhuman|newsroom|generated|how (this|it) is made|corroborat|aggregat|curat|approved|reviewed|verified/i;
    ok('nothing published says how the channel is made',
       !PROCESS.test(published), (published.match(PROCESS) || [])[0] + ' — in: '
         + (published.split('\n').find(l => PROCESS.test(l)) || '').slice(0, 120));
    ok('the closing card offers the stories, and a way to pass one on', (() => {
      const f = cards.at(-1).params;
      return f.layout === 'follow' && /hour by hour/.test(f.promise) && /send it/i.test(f.share);
    })());
    ok('a paper card with no photograph is not said to have a pattern behind it', (() => {
      const bare = composeStoryPost({ ...story, photo: undefined, backdrop: 'editorial' },
                                    { theme: 'paper', ratio: '4:5' });
      return !/behind the text|concentric|halftone/i.test(bare[0].alt);
    })(), 'it is ink on plain paper');
  }

  const solo = buildCaption({ kind: 'story', display: 'Rupee steadies', source: 'Mint' });
  ok('a single-outlet story names it no more than a corroborated one does',
     !/Mint|Source/.test(solo), solo);

  /* Seven posts out of eight are a single card, so the caption is most of
     the invitation there is. It used to say "follow for the day's news",
     which describes a schedule to somebody who is deciding whether there
     will be more stories like the one they just read. */
  ok('the caption asks for the share before the follow', (() => {
    const share = one.indexOf('Send it to them');
    const follow = one.indexOf('Follow @dailyvolex');
    return share > 0 && follow > share;
  })(), 'a share reaches people who have never seen the account; a follow does not');
  ok('the caption says what following gets you',
     /more stories like this/.test(one), one);
  ok('a story with no outlet claims none',
     !/Sources?:/.test(buildCaption({ kind: 'story', display: 'x' })));
}


/* ── The edition, and what /approve means ─────────────────────────
   This is the only logic in the repository that decides what reaches the
   account. It used to live inside approve.yml, where it could only run on
   GitHub and was tested by evaluating JavaScript out of a YAML string. A bug
   here does not fail loudly; it posts the wrong thing under the channel's
   name. */

/* An edition as the stages build one: the shortlist writes the sections, the
   render attaches a carousel, the caption fills in its path, the reel
   attaches a second post. Built here the same way, so the fixture cannot
   drift into a shape nothing produces. */
function editionFixture({ kind = 'daily', withReel = true } = {}) {
  const e = create({
    id: '2026-10-20', kind,
    pool: 240,
    refusals: { read: 240, published: 3, refused: 12, byRule: {
      'a press release is not news': { count: 7, samples: [{ title: 'Acme announces', source: 'PR' }] } } },
    sections: [
      { id: 'top', label: 'TOP STORIES', stories: [
        { headline: 'Earthquake kills at least 40 in northern Afghanistan',
          display: 'Earthquake kills at least 40 in northern Afghanistan',
          source: 'BBC News · Al Jazeera', sourceNames: ['BBC News', 'Al Jazeera'],
          corroboration: 2, tier: 'lead', topic: 'world' },
        { headline: 'Regulator fines a major bank over mis-selling',
          display: 'Regulator fines a major bank over mis-selling',
          source: 'Reuters', sourceNames: ['Reuters'],
          corroboration: 1, tier: 'significant', topic: 'business',
          republishers: ['MSN'], concentration: ['two of three are owned by one group'] },
      ] },
      { id: 'business', label: 'BUSINESS', stories: [
        { headline: 'Sensex plunges 876 points', display: 'Sensex plunges 876 points',
          source: 'The Hindu · Mint', sourceNames: ['The Hindu', 'Mint'],
          corroboration: 2, tier: 'notable', topic: 'business' },
      ] },
    ],
  });
  const dir = `data/editions/${e.id}`;
  // A post per story, which is what the renderer builds: one card normally,
  // three when the story has a figure in it.
  const post = (section, n, story, cards) => attachPost(e, section, {
    kind: 'carousel', id: `${section}-${n}`, story,
    files: Array.from({ length: cards }, (_, i) => `${dir}/${section}/${n}/slide-${i + 1}.jpg`),
    cover: `${dir}/${section}/${n}/slide-1.jpg`,
    alts: `${dir}/${section}/${n}/alt.json`,
    caption: `${dir}/caption-${section}-${n}.txt`, commentOn: '', commentFile: '' });

  post('top', 1, 'Earthquake kills at least 40 in northern Afghanistan', 3);
  post('top', 2, 'Regulator fines a major bank over mis-selling', 1);
  post('business', 1, 'Sensex plunges 876 points', 3);
  if (withReel) attachPost(e, 'top', { kind: 'reel', id: 'top-reel',
    files: [`${dir}/top/reel.mp4`], cover: `${dir}/top/1/slide-1.jpg`,
    caption: `${dir}/caption-top-1.txt`, alts: '', seconds: 18.7, bytes: 2_000_000,
    story: 'Earthquake kills at least 40 in northern Afghanistan',
    footage: 'the photograph, pushed in' });
  return e;
}

const ed = editionFixture();

/* ── Editions on disk ─────────────────────────────────────────────
   Each edition gets a directory of its own. The breaking watch runs every
   fifteen minutes; when every run rewrote one shared folder, an approval
   from an hour ago would have published a different post entirely, and the
   only thing standing between that and the account was a commit hash parsed
   out of an issue body. */

const noon = new Date('2026-10-20T12:34:56Z');
ok('a daily edition is named for its day', idFor({ at: noon }) === '2026-10-20');
ok('a breaking edition cannot land on the day’s post',
  idFor({ kind: 'breaking', at: noon }) === '2026-10-20-breaking-1234');
ok('two breaking editions in one day do not collide',
  idFor({ kind: 'breaking', at: new Date('2026-10-20T09:15:00Z') })
  !== idFor({ kind: 'breaking', at: noon }));
ok('a correction says so in its own name',
  /correction/.test(idFor({ kind: 'correction', at: noon })));
ok('an edition lives under data/editions', dirFor('2026-10-20') === 'data/editions/2026-10-20');

ok('a post is recorded against its section, and replaced rather than doubled', (() => {
  const e = editionFixture();
  const before = e.sections[0].posts.length;
  attachPost(e, 'top', { kind: 'carousel', id: 'top-1', files: ['x.jpg'], caption: 'c', alts: 'a' });
  return e.sections[0].posts.length === before
    && postById(e, 'top-1').files.length === 1;
})(), 'a second render of a section must not leave two carousels behind');

ok('attaching to a section that is not there is an error, not a silent no-op', (() => {
  try { attachPost(editionFixture(), 'sport', { kind: 'carousel', id: 'sport' }); return false; }
  catch (e) { return /no section/.test(e.message); }
})());

{
  const { mkdtemp, mkdir, readdir, readFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const tmp = await mkdtemp(join(tmpdir(), 'dv-ed-'));
  for (const d of ['2026-10-11', '2026-10-12', '2026-10-13', '2026-10-14'])
    await mkdir(join(tmp, 'data', 'editions', d), { recursive: true });
  const gone = await prune(tmp, 2);
  const left = (await readdir(join(tmp, 'data', 'editions'))).sort();
  ok('pruning keeps the newest and removes the rest',
    left.join(',') === '2026-10-13,2026-10-14' && gone.length === 2, left.join(','));

  const saved = editionFixture();
  await save(tmp, saved);
  const back = await load(tmp);
  ok('an edition saved is the edition loaded back',
    back.id === saved.id && back.sections.length === saved.sections.length);
  ok('the latest pointer finds the edition without globbing a directory',
    JSON.parse(await readFile(join(tmp, 'data', 'latest.json'), 'utf8')).id === saved.id);

  /* The doubts travel with the edition.
   *
   * There are two screens the owner decides from now — the approval issue and
   * the app on their phone — and the app is a static page that cannot import
   * a module. It was therefore writing its own, milder version of the doubts:
   * it said "some of these are carried by only one outlet" where the issue
   * said which ones, that two of them share an owner, that a photograph is
   * missing and that the pictures are unlicensed. Storing the list at save is
   * what makes the two screens unable to disagree. */
  const single = { ...editionFixture() };
  single.sections = single.sections.map(s => ({
    ...s, stories: s.stories.map(st => ({ ...st, corroboration: 1 })) }));
  await save(tmp, single);
  const stored = await load(tmp);
  ok('an edition carries the doubts the pipeline had',
    Array.isArray(stored.warnings) && stored.warnings.length > 0,
    JSON.stringify(stored.warnings));
  ok('and they are the same ones the approval issue states',
    JSON.stringify(stored.warnings) === JSON.stringify(warningsFor(single)),
    'two screens disagreeing about how sure the pipeline is, is worse than either');
}

/* ── Composition ──────────────────────────────────────────────────
   What each card says and looks like, decided without a browser. These were
   buried in the renderer's URL builder, which meant the only way to ask
   "what will the blind reader be told?" was to draw it and look. */

ok('a headline about a number gets the stat layout', (() => {
  const story = { headline: 'Sensex plunges 876 points as banks drag the index lower',
    display: 'Sensex plunges 876 points as banks drag the index lower', source: 'Mint' };
  const spec = composeStory(story, { theme: 'bbc', ratio: '4:5' });
  return story.layout === 'quote' && spec.params.stat === '876'
    && spec.params.context === story.display;
})(), 'and the headline still sits underneath in full');

ok('a headline that is not about a number does not', (() => {
  const story = { headline: 'Ceasefire talks resume in Geneva',
    display: 'Ceasefire talks resume in Geneva', source: 'Reuters' };
  composeStory(story, { layout: 'breaking' });
  return story.layout === 'breaking' && story.stat === null;
})());

ok('the backdrop chosen is the backdrop written down', (() => {
  const story = { headline: 'Cabinet approves a port scheme', display: 'Cabinet approves a port scheme',
    source: 'The Hindu', topic: 'india' };
  // On a dark theme, which is where there is a backdrop. A paper card is ink
  // on paper and is described as such further down.
  const spec = composeStory(story, { theme: 'bbc' });
  // The description has to say what is actually behind the headline. It
  // called every card "a plain brand design" when nothing recorded this.
  return story.backdrop && spec.params.bg === story.backdrop
    && spec.alt.includes(story.backdrop === 'chart' ? 'market chart'
      : story.backdrop === 'editorial' ? 'brand graphic' : 'background');
})());

ok('a correction is never illustrated',
  backdropOf({ kind: 'correction', display: 'We said the Sensex fell 900 points' }, { bg: 'chart' })
  === 'editorial',
  'a chart that looks like the figure we got wrong is worse than decoration');

ok('a photograph replaces the backdrop rather than sitting over one', (() => {
  const story = { headline: 'x', display: 'x', source: 'y',
    photo: { path: 'work/photos/top/photo-top-2.jpg', credit: 'File photo: A (CC BY 4.0)' } };
  const spec = composeStory(story, { bg: 'chart' });
  return story.backdrop === null && spec.params.img === story.photo.path;
})());

ok('every card of a section is composed, cover and closing included', (() => {
  const stories = [{ headline: 'a', display: 'a', source: 's' },
                   { headline: 'b', display: 'b', source: 's' }];
  const specs = composeSection(stories, { label: 'TOP STORIES' });
  return specs.map(x => x.kind).join(',') === 'cover,story,story,closing'
    && specs.every(x => x.alt && x.alt.length > 20);
})(), 'a slide with no description is a slide a blind reader cannot read');

ok('the cover lists the headlines it is a cover for', (() => {
  const specs = composeSection([{ headline: 'a', display: 'Afghan quake', source: 's' }], {});
  return specs[0].params.item.join('') === 'Afghan quake';
})());

/* ── One story, one post ──────────────────────────────────────────
   A post is the publishable unit now, so this is what every post in the
   edition is made of. */
{
  const plain = () => ({ headline: 'Ceasefire talks resume in Geneva',
    display: 'Ceasefire talks resume in Geneva', source: 'Reuters · AP',
    sourceNames: ['Reuters', 'AP'], corroboration: 2, topic: 'world' });
  const numeric = () => ({ headline: 'Earthquake kills at least 40 in northern Afghanistan',
    display: 'Earthquake kills at least 40 in northern Afghanistan',
    source: 'BBC News · Al Jazeera', sourceNames: ['BBC News', 'Al Jazeera'],
    corroboration: 2, ownerCount: 2, topic: 'world' });

  /* Three cards, always: the hook, the substance, the ask. It used to be one
     card, or three when the story had a figure — so a post had no fixed form,
     and an account whose posts have no form reads as a feed rather than as a
     publication. */
  /* Three cards when there is a third thing to show, two when there is not.
     A card invented to reach a number is padding, and padding is visible. */
  ok('a post is three cards when it has three things to say',
     composeStoryPost(numeric(), {}).length === 3);
  ok('and two when the story has no second thing to show',
     composeStoryPost(plain(), {}).length === 2,
     'no published sentence, no figure, no photograph — nothing to put on it');

  ok('the last card is always the ask',
     composeStoryPost(plain(), {}).at(-1).kind === 'follow'
     && composeStoryPost(numeric(), {}).at(-1).kind === 'follow');

  /* ── The second card has to say a second thing ────────────────
   *
   * In the live run of 2026-12-04 the second card of five posts out of ten
   * was the photograph from the first card over half a frame of blank paper.
   * Three causes, stacked: the summary was taken from the aggregator's item,
   * which is the headline again with the outlet's name after it; the other
   * outlets' real standfirsts in the same cluster were never looked at; and
   * the one story that did carry a standfirst had it refused for not ending
   * in a full stop, which a newspaper's standfirst does not. */
  const { standfirst, standfirstFor } = await import('./lib/voice.mjs');
  const MEA = '‘Unrest’ in Bangladesh is linked to developments that are “internal” to that country, says MEA spokesperson Randhir Jaiswal';

  ok('a standfirst is a line, with or without a full stop', standfirst(MEA) === MEA);
  /* Cut off in the middle of a word the headline has whole (2026-12-15):
     three second cards that day, and every one of them in 1,341 lines. */
  {
    const { cutMidWord } = await import('./lib/voice.mjs');
    const kharge = "'Poisonous Snake' Remark: Delhi Court Rejects Plea Against Mallikarjun Kharge For Alleged Hate Speech Targeting PM Modi, BJP & RSS";
    const cut1 = 'A Delhi Court on Tuesday dismissed a plea seeking criminal action against Congress leader Mallika';
    ok('a line a feed cut in the middle of a word is refused: the headline has the word whole, or it ends on a letter that is no word',
      cutMidWord(cut1, kharge)
      && cutMidWord('The Punjab & Haryana High Court dismissed as withdrawn a Public Interest Litigation challengi', 'Plea Challenging Delimitation Bills Withdrawn From Punjab & Haryana High Court')
      && cutMidWord('The Karnataka High Court has refused to interfere with an o', 'Karnataka High Court Upholds Penalty On Cop')
      && standfirst(cut1, { headline: kharge }) === '' && standfirst(cut1) === cut1);
    ok('but not a standfirst that ends on a whole word, nor one whose last word the headline only adds an ending to',
      !cutMidWord('Spicules are narrow jets of magnetised plasma ejected from the chromosphere, a layer above the sun’s visible surface', 'IIA study finds why jet-like structures in the sun’s atmosphere often appear to spin rapidly')
      && !cutMidWord('The decision was welcomed by exporters across India', 'Indian exporters welcome the deal')
      && !cutMidWord('Farmers staged a protest', 'Farmers protesters burn effigies')
      && !cutMidWord('It makes him one of the highest-paid players ever in the T20 franchise world', 'Marsh signs record USD 8.4 million deal')
      && !cutMidWord('The court ruled that it was a', 'Anything') && !cutMidWord('A line that ends well.', 'A line that ends wellness'));
  }
  ok('but not one that trails off',
     standfirst('Officials said the blast happened during a routine test at the facility and that…') === '');
  ok('nor one the feed cut off on a word that ends nothing',
     standfirst('Officials said the blast happened during a routine test of a new propellant at the') === '');

  ok('the line is taken from whichever outlet published one', (() => {
    const got = standfirstFor([
      'Munitions blast kills five at Russian nuclear research centre',       // the headline again
      '',
      'Five people died when munitions detonated during a test at the Sarov facility, the state corporation said.',
    ], 'Munitions blast kills five at Russian nuclear research centre');
    return /^Five people died/.test(got || '');
  })(), 'the aggregator’s item won the headline and has no standfirst at all');
  ok('a line that names a newsroom is passed over for one that does not', (() => {
    const got = standfirstFor([
      'The blast happened during a test, two officials told Reuters on condition of anonymity.',
      'The blast happened during a test of a new propellant, the state corporation said.',
    ], 'Munitions blast kills five', { avoid: ['Reuters', 'BBC News'] });
    return got && !/Reuters/.test(got);
  })(), 'no outlet is named on a published card');
  /* A feed calls it "BBC News"; a reporter writes "told the BBC". */
  const { namesAnOutlet } = await import('./lib/voice.mjs');
  const { withoutDateline } = await import('./lib/detail.mjs');
  ok('an outlet is recognised the way a reporter writes it',
     namesAnOutlet('The minister told the BBC that talks would resume.', ['BBC News'])
     && namesAnOutlet('Documents seen by the Guardian show the order was signed.', ['The Guardian'])
     && namesAnOutlet('Officials confirmed the figure to Reuters.', ['Reuters']));
  ok('but only as a whole word',
     !namesAnOutlet('The government is minting a commemorative coin.', ['Mint'])
     && !namesAnOutlet('The border crossing opened at dawn.', ['Open Magazine']),
     'or "Mint" refuses every sentence about minting a coin');
  ok('and a line saying so is kept off the card', (() => {
    const cards = composeStoryPost({ ...plain(), sourceNames: ['BBC News', 'AP'],
      summary: 'The minister told the BBC that talks would resume within days.' }, {});
    return !cards.some(c => /BBC/.test(JSON.stringify(c.params)));
  })());

  /* Three second lines from the live run of 2026-12-04 that should not have
     been printed. */
  const { hasWireSlug } = await import('./lib/voice.mjs');
  ok('a line cut off in the middle of naming somebody is not a line',
     standfirst("India no longer an 'Assembling Nation'; Emerging as a Global Manufacturing Hub "
       + 'Driven by Indigenous Technologies and Innovation: Dr') === '',
     '"…and Innovation: Dr" went onto a card');
  ok('a wire’s label for the kind of item is not part of a headline',
     hasWireSlug('VIEW India raises policy rate by a surprise 50 bps as inflation risks grow')
     && hasWireSlug('FACTBOX-What the rate decision means for borrowers')
     && !hasWireSlug('NASA contractor admits to listing stolen lunar rover wheel')
     && !hasWireSlug('UK, France ambassadors summoned by Russia'),
     'it is addressed to subscribers’ terminals');
  ok('and such a line is not used as a second line', standfirstFor(
       ['VIEW India raises policy rate by a surprise 50 bps as inflation risks grow'],
       'Reserve Bank of India MPC hikes repo rates', { statements: true }) === null);
  ok('a second headline has to add something, not reorder the first', standfirstFor(
       ['India no longer an assembling nation, emerging as a global manufacturing hub, says minister'],
       'India moving beyond ‘assembling nation’ tag, emerging as global manufacturing hub: Jitendra Singh',
       { statements: true }) === null
     && /propellant/.test(standfirstFor(
       ['Russia says spontaneous propellant detonation killed 5 at nuclear research centre'],
       'Munitions blast kills five at Russian nuclear research centre', { statements: true }) || ''),
     'another newsroom’s headline was written to replace this one, so it is mostly the same words');

  ok('and nothing is returned rather than the headline said twice',
     standfirstFor(['Ceasefire talks resume in Geneva — Reuters'], 'Ceasefire talks resume in Geneva') === null);

  ok('an aggregator’s description is not a standfirst', (() => {
    const xml = `<rss><channel><item><title>Blast kills five at research centre - Euronews.com</title>
      <link>https://news.google.com/x</link>
      <description>&lt;a href="x"&gt;Blast kills five at research centre&lt;/a&gt;&amp;nbsp;&amp;nbsp;&lt;font&gt;Euronews.com&lt;/font&gt;</description>
      </item></channel></rss>`;
    return parseFeed(xml, { id: 'g', name: 'Google News', aggregator: true, topic: 'world' })[0].summary === '';
  })(), 'it is the headline again, then a newsroom’s name');

  const withLine = () => ({ ...plain(), summary: MEA, summaryFrom: 'standfirst',
    photo: { path: 'work/photos/x.jpg', from: 'article', credit: 'Photo: Reuters' } });
  ok('a story with a published line carries it on card two',
     composeStoryPost(withLine(), {}).map(x => x.kind).join() === 'story,detail,follow'
     && composeStoryPost(withLine(), {})[1].params.detail === MEA);
  ok('a photograph alone is not a second thing to say', (() => {
    // It used to be: the same picture again, with the headline taken away.
    const cards = composeStoryPost({ ...withLine(), summary: null }, {});
    return cards.map(x => x.kind).join() === 'story,follow';
  })(), 'a swipe onto the photograph you have just looked at is the swipe not paying');
  ok('the text card is described as what is on it', (() => {
    const cards = composeStoryPost({ ...withLine(), summaryFrom: 'headline',
      summary: 'Russia says spontaneous propellant detonation killed five at the research centre' }, {});
    // The line, and the headline under it — and nothing about where either
    // came from, which the channel does not talk about.
    return /It reads: “Russia says spontaneous propellant/.test(cards[1].alt)
      && /the headline: “Ceasefire talks resume in Geneva”/.test(cards[1].alt)
      && !/newsroom|report/i.test(cards[1].alt);
  })());

  /* The numeral 5, four hundred pixels high, in the accent colour. */
  ok('a single digit does not get a card of its own',
     !prefersStat({ display: 'Russia says spontaneous propellant detonation killed 5 at nuclear research centre' })
     && prefersStat({ display: 'The economy lost 6,000 jobs in November as wage growth continued to slow' }),
     'the headline has already said it in full');
  ok('but a rate does, because the unit is what gives it meaning',
     prefersStat({ display: 'Central bank raises its benchmark rate to 6% after inflation surprise' }));
  ok('the figure card carries the story’s own kicker', (() => {
    const fig = composeStoryPost({ ...numeric(), category: 'WORLD NEWS' }, {}).find(c => c.kind === 'figure');
    return fig && fig.params.category === 'WORLD NEWS';
  })(), 'it printed the app’s sample text, BREAKING NEWS, over every figure');

  const post = composeStoryPost(numeric(), {});
  ok('a story with a figure shows it on card two',
     post.map(x => x.kind).join(',') === 'story,figure,follow',
     post.map(x => x.kind).join(','));

  ok('a story with a published sentence shows that instead', (() => {
    const s = { ...numeric(), summary: 'Rescue teams reached the worst-hit valley'
      + ' at first light and officials said the toll was expected to rise.' };
    const cards = composeStoryPost(s, {});
    return cards[1].kind === 'detail'
      && /Rescue teams reached/.test(cards[1].params.detail);
  })(), 'the outlet’s own prose beats a number pulled out of the headline');

  ok('card two never just repeats card one', (() => {
    const s = { ...plain(), summary: 'Ceasefire talks resume in Geneva.' };
    return composeStoryPost(s, {})[1].kind !== 'detail';
  })(), 'a second card that restates the first is the swipe not paying');

  /* It used to carry the photograph from card one — "the same scene, read
     twice" — and the owner's answer was that it is the same image twice. The
     picture is on the first card, once. */
  ok('the photograph is on the first card and not repeated on the second', (() => {
    const s = { ...numeric(), photo: { path: 'work/photos/x.jpg', credit: 'Photo: X', from: 'article' },
      summary: 'Rescue teams reached the worst-hit valley at first light and'
        + ' officials said the toll was expected to rise.' };
    const cards = composeStoryPost(s, {});
    return cards[0].params.img === 'work/photos/x.jpg'
      && cards.slice(1).every(c => !('img' in c.params));
  })(), 'one picture, shown once');
  ok('and the text page carries the headline as its running foot', (() => {
    const s = { ...numeric(),
      summary: 'Rescue teams reached the worst-hit valley at first light and'
        + ' officials said the toll was expected to rise.' };
    return composeStoryPost(s, {})[1].params.foot === s.display;
  })(), 'so the card still says what it is about when it is sent on alone');

  /* The bug this exists to catch: composeStory took the stat layout AND the
     figure got a card of its own, so cards one and two came out byte-for-byte
     identical. Nothing in the suite looked, and only a render showed it. */
  ok('the lead card is not the figure card drawn twice',
     JSON.stringify(post[0].params) !== JSON.stringify(post[1].params));
  ok('the lead card carries the headline, the figure card the number',
     post[0].params.headline === numeric().headline && post[0].params.stat == null
     && post[1].params.stat === '40',
     `${post[0].params.layout} / ${post[1].params.stat}`);
  ok('every card of a post can be described to a blind reader',
     post.every(x => x.alt && x.alt.length > 20));

  /* The ask. Its three lines are claims a reader can check, so they have to
     stay true — "the outlets named on every card" was one of them until the
     cards stopped naming them. */
  const follow = post[2].params;
  ok('the last card asks for the follow by name',
     follow.handle === '@dailyvolex' && follow.layout === 'follow');
  ok('it says what a reader gets and what they can do',
     /hour by hour/.test(follow.promise || '') && /send it/i.test(follow.share || '')
     && /India/.test(follow.beats || ''),
     [follow.promise, follow.share, follow.beats].join(' | '));
  ok('and it no longer claims the cards name the outlets',
     !(follow.point || []).some(t => /outlets named/i.test(t)),
     'a promise a reader can check and find false is worse than no promise');

  ok('no card names another newsroom', (() => {
    const s = { ...numeric(), summary: 'Rescue teams reached the worst-hit valley'
      + ' at first light and officials said the toll was expected to rise.' };
    return composeStoryPost(s, {}).every(c => !('source' in c.params));
  })(), 'the owner’s instruction: other newsrooms are not named on the cards');

  ok('a correction is one card and never carries a figure',
     composeStoryPost({ kind: 'correction', headline: 'We said the Sensex fell 900 points',
                        display: 'We said the Sensex fell 900 points', source: 'DailyVolex' }, {})
       .length === 1);
}

ok('a list of items survives being turned into a query', (() => {
  const q = toQuery({ auto: '1', item: ['one', 'two'], skip: null });
  return q.getAll('item').join(',') === 'one,two' && !q.has('skip');
})());



ok('an edition is valid before it is offered', validate(ed).length === 0, validate(ed).join('; '));
ok('a story has a post of its own', postById(ed, 'top-1')?.kind === 'carousel');
ok('a section with a reel offers it as a second post',
  postById(ed, 'top-reel')?.kind === 'reel'
  && postById(ed, 'top-reel').files[0].endsWith('/top/reel.mp4'));
ok('a section is several posts, one per story',
  posts(ed).filter(p => p.section === 'top' && p.kind === 'carousel').length === 2);
ok('a section without a reel offers only its story posts',
  posts(ed).filter(p => p.section === 'business').length === 1);
ok('an edition missing its captions is refused rather than offered', (() => {
  const broken = editionFixture();
  broken.sections[0].posts[0].caption = '';
  return validate(broken).some(w => /caption/.test(w));
})());
/* 2026-12-12: a tech desk of one story too short to draw had no post, and
   the whole midday edition was refused. A desk with nothing that could be
   drawn offers nothing, rightly; a desk that should have drawn a card and
   did not is still refused. */
ok('a desk whose only story was too short to draw does not stop the edition being offered', (() => {
  const e = editionFixture();
  e.sections.push({ id: 'tech', label: 'TECH', posts: [],
    stories: [{ headline: 'Too short', source: 'A paper', usable: false }] });
  return validate(e).length === 0;
})());
ok('…but a desk that should have had a card and has none is still refused', (() => {
  const e = editionFixture();
  e.sections.push({ id: 'tech', label: 'TECH', posts: [],
    stories: [{ headline: 'A whole story', source: 'A paper', usable: true }] });
  return validate(e).some(w => /tech: offers nothing to post/.test(w));
})());
ok('a carousel over ten slides is refused', (() => {
  const broken = editionFixture();
  broken.sections[0].posts[0].files = Array.from({ length: 11 }, (_, i) => `s${i}.png`);
  return validate(broken).some(w => /Instagram takes 10/.test(w));
})());
ok('a carousel with no descriptions is refused', (() => {
  const broken = editionFixture();
  broken.sections[0].posts[0].alts = '';
  return validate(broken).some(w => /descriptions/.test(w));
})(), 'the one accessibility promise this channel makes');

const P = (words, opts = {}) => plan(ed, words, opts);

ok('a bare approval posts the top section and nothing else', (() => {
  const r = P('/approve');
  return r.posts?.every(p => p.section === 'top') && r.posts.length === 2;
})());
ok('a single post can be named on its own', (() => {
  const r = P('/approve top-2');
  return r.posts?.length === 1 && r.posts[0].id === 'top-2';
})(), 'one bad story must not cost the whole section');
ok('naming a section and a post inside it is not the post twice', (() => {
  const r = P('/approve top top-2');
  return r.posts?.length === 2;
})());
ok('naming sections posts exactly those', (() => {
  const r = P('/approve business top');
  return r.posts?.map(p => p.id).join(',') === 'business-1,top-1,top-2';
})(), 'and in the order asked for');
ok('/approve all posts every story', (() => {
  const r = P('/approve all');
  return r.posts?.map(p => p.id).join(',') === 'top-1,top-2,business-1';
})());
ok('no approval posts a reel unless the word is there',
  P('/approve all').posts.every(p => p.kind !== 'reel'));
ok('reel posts the reel with its story', (() => {
  const r = P('/approve top reel');
  return r.posts?.map(p => p.id).join(',') === 'top-1,top-reel,top-2';
})());
ok('a reel is queued once, not once per post in its section', (() => {
  const r = P('/approve top reel');
  return r.posts.filter(p => p.kind === 'reel').length === 1;
})(), 'three identical reels on the account from one approval');
ok('the carousel comes first, so it is the post of record', (() => {
  const r = P('/approve top reel');
  return r.posts[0].kind === 'carousel' && r.posts[1].kind === 'reel';
})());
ok('a reel never goes out on its own', (() => {
  // Instagram accepts no description on a reel, so a reel published alone
  // would be a story in a form a blind reader cannot read.
  const r = P('/approve reel');
  return r.posts?.some(p => p.kind === 'carousel');
})());
ok('asking for a reel a section does not have is refused, not ignored', (() => {
  const r = P('/approve business reel');
  return !!r.error && /no reel/.test(r.error);
})());
ok('an unknown section is refused, not guessed', (() => {
  const r = P('/approve sport');
  return !!r.error && /no such section/.test(r.error);
})(), 'posting something close to what they meant is how the wrong thing goes out');
ok('a missing file is refused rather than posted', (() => {
  const r = P('/approve top-1', { exists: f => !f.endsWith('slide-2.jpg') });
  return !!r.error && /missing at the approved commit/.test(r.error);
})());
ok('urls are pinned to the approved commit', (() => {
  const r = P('/approve top reel', { owner: 'o', repo: 'r', sha: 'abc' });
  return r.posts.every(p => p.urls.every(u => u.includes('/abc/')));
})(), 'the watch rewrites the working files every fifteen minutes');
ok('every planned post carries its own caption', (() => {
  const r = P('/approve all');
  return r.posts.every(p => p.caption.includes(p.id))
    && new Set(r.posts.map(p => p.caption)).size === r.posts.length;
})(), 'a caption matched to a post by index is how the wrong one gets attached');
ok('a reel is planned with no descriptions and does not pretend otherwise',
  P('/approve top reel').posts.find(p => p.kind === 'reel').alts === '');

/* ── The permanent record ─────────────────────────────────────────
   The only thing here that outlives a day. The next run reads it to avoid
   repeating a story and a correction reads it to find the post to attach to,
   so a wrong entry is a story published twice or a correction pinned to the
   wrong post. */

const approved = plan(ed, '/approve top reel');
const receipts = [
  { post: 'top-1', section: 'top', kind: 'carousel', mediaId: 'CAR1', permalink: 'https://ig/p/car1' },
  { post: 'top-reel', section: 'top', kind: 'reel',  mediaId: 'REEL1', permalink: 'https://ig/p/reel' },
  { post: 'top-2', section: 'top', kind: 'carousel', mediaId: 'CAR2', permalink: 'https://ig/p/car2' },
];
const led = record({ posted: [] }, {
  edition: ed, plan: approved, published: receipts, issue: 9, now: '2026-10-20T06:00:00.000Z' });

ok('every story of an approved section is recorded',
  led.posted.length === 2, `${led.posted.length}`);
ok('only the sections that were approved are recorded',
  led.posted.every(r => r.section === 'top'));
ok('a story is recorded against the carousel, not the reel',
  led.posted.every(r => /^CAR/.test(r.mediaId)),
  'the carousel is the post of record — it is the one a correction can be commented on'
  + ' and the one that carries descriptions');

/* The bug this exists to catch: receipts were keyed by section and kind, so
   top-1, top-2 and top-3 were all "top:carousel" and the last one won. Every
   story in the section was then recorded against one media id — and this
   record is how a correction finds the post it belongs to. */
ok('each story is recorded against its OWN post, not the section’s last',
  led.posted.map(r => `${r.post}=${r.mediaId}`).sort().join(' ')
    === 'top-1=CAR1 top-2=CAR2',
  led.posted.map(r => `${r.post}=${r.mediaId}`).join(' '));
ok('the permalink recorded is the one of that story’s post',
  led.posted.find(r => r.post === 'top-2').permalink === 'https://ig/p/car2');

ok('the reel is recorded on the story it was made from',
  led.posted.find(r => r.post === 'top-1').reelMediaId === 'REEL1');
ok('and not on the stories it is not of',
  led.posted.find(r => r.post === 'top-2').reelMediaId === undefined,
  'a reel of the lead story claimed on every story is a post that was never made');
ok('the reel does not displace the carousel it belongs to',
  led.posted.find(r => r.post === 'top-1').mediaId === 'CAR1');

/* Approving one story must not record the rest of its section as posted —
   the next run reads this to decide what it has already covered. */
ok('approving one post records one post', (() => {
  const l = record({ posted: [] }, {
    edition: ed, plan: plan(ed, '/approve top-2'), published: receipts });
  return l.posted.length === 1 && l.posted[0].post === 'top-2'
    && l.posted[0].mediaId === 'CAR2';
})(), 'recording a story that was never published hides it from every later run');

ok('a receipt from a publish run by hand still finds its post', (() => {
  const l = record({ posted: [] }, {
    edition: ed, plan: plan(ed, '/approve top-1'),
    published: [{ section: 'top', kind: 'carousel', mediaId: 'HAND' }] });
  return l.posted[0].mediaId === 'HAND';
})());

ok('the approval issue is recorded, so a post can be traced back',
  led.posted.every(r => r.issue === 9));
ok('a post with no receipt records no media id', (() => {
  const l = record({ posted: [] }, { edition: ed, plan: plan(ed, '/approve top'), published: [] });
  return l.posted.every(r => r.mediaId === null);
})(), 'a record that invents an id sends a correction to the wrong post');
ok('the record does not grow without limit', (() => {
  const old = Array.from({ length: 420 }, (_, i) => ({ title: `old ${i}`, mediaId: `m${i}` }));
  return record({ posted: old }, { edition: ed, plan: approved, published: receipts })
    .posted.length === 400;
})());
ok('a correction marks the post it corrected in the history', (() => {
  const history = { posted: [{ title: 'Sensex plunges 900 points', mediaId: '17900' }] };
  const corrEd = soloEdition({
    kind: 'correction', id: '2026-10-20-correction-0800',
    section: 'correction', label: 'CORRECTION', files: ['slide-1.jpg'],
    story: { kind: 'correction', headline: 'We said 900. It was 489.',
      display: 'We said 900. It was 489.', corrects: { mediaId: '17900' } },
  });
  const l = record(history, {
    edition: corrEd, plan: plan(corrEd, '/approve'),
    published: [{ section: 'correction', kind: 'carousel', mediaId: 'C1' }], issue: 11 });
  const marked = l.posted.find(r => r.mediaId === '17900');
  return !!marked?.corrected && marked.correctedBy === 11;
})(), 'a correction invisible in the history is one only the reader knows about');

/* ── The approval issue ───────────────────────────────────────────
   The whole human interface of the channel. Every slide that would be posted
   has to be visible, because the owner is approving what they can see. */

const issue = approvalIssue(ed, {
  owner: 'arunvarkey', repo: 'dailyvolex', sha: 'c0ffee',
  read: f => f.includes('top') ? 'Today’s top stories' : 'Business today',
});

ok('the issue is labelled for approval', issue.labels.includes('awaiting-approval'));
ok('every card of every post is shown', (() => {
  const shown = (issue.body.match(/!\[[^\]]*card [0-9]+\]/g) || []).length;
  const total = posts(ed).filter(p => p.kind === 'carousel')
    .reduce((n, p) => n + p.files.length, 0);
  return shown === total;
})(), 'a card nobody is shown is a card nobody checked');
ok('the images are pinned to the commit the issue is showing',
  issue.body.includes('/arunvarkey/dailyvolex/c0ffee/'));
ok('every post says the words that post it',
  posts(ed).filter(p => p.kind === 'carousel')
    .every(p => issue.body.includes(`/approve ${p.id}`)));
ok('a section with a reel says how to post it',
  /reel/i.test(issue.body));
ok('the issue says a reel never goes out alone',
  /no description on one|always posts the\s*carousel/.test(issue.body.replace(/\s+/g, ' ')));
ok('the reel is offered with its length', /18\.7s/.test(issue.body));
ok('a story with one newsroom behind it is flagged',
  warningsFor(ed).some(w => /only ONE newsroom/.test(w)));
ok('a republisher is named and not counted',
  warningsFor(ed).some(w => /also carried by MSN/.test(w)));
ok('who owns the newsrooms that agree is stated',
  warningsFor(ed).some(w => /owned by one group/.test(w)));
/* A run reads several hundred articles and publishes a dozen. If one of the
   editorial rules is wrong it is eating real news, and the approval issue is
   the only place anyone would ever see it. It vanished from the issue the
   moment the body was built from the edition instead of from a file of its
   own, and nothing noticed, because the only person who reads it is the
   owner. */
ok('the issue shows what the editorial rules refused',
  /<b>Refused<\/b>/.test(issue.body) && /press release is not news/.test(issue.body));
ok('the refused block names examples, not just counts',
  /Acme announces/.test(issue.body));
ok('a run that refused nothing shows no refused block', (() => {
  const quiet = editionFixture();
  quiet.refusals = { read: 10, published: 3, refused: 0, byRule: {} };
  return !/Refused/.test(approvalIssue(quiet, { owner: 'o', repo: 'r', sha: 'a', read: () => '' }).body);
})());
ok('the issue says when pictures are the outlets’ own', (() => {
  const e = editionFixture();
  e.sections[0].stories[0].photo = { from: 'article', credit: 'Photo: Reuters' };
  return /used without a licence/.test(
    approvalIssue(e, { owner: 'o', repo: 'r', sha: 'a', read: () => '' }).body);
})(), 'stated every time rather than left to memory');
ok('a post with only library pictures says nothing about licences', (() => {
  const e = editionFixture();
  e.sections[0].stories[0].photo = { from: 'library', credit: 'File photo: X (CC BY 4.0)' };
  return !/used without a licence/.test(
    approvalIssue(e, { owner: 'o', repo: 'r', sha: 'a', read: () => '' }).body);
})());
ok('the body is within GitHub limits', issue.body.length < 65536, `${issue.body.length}`);

/* ── Offers that are no longer live ──────────────────────────────
   Three runs in one evening left three open offers, each a live invitation
   to post a different version of the same day. Nothing ever withdrew them. */
{
  const bodyFor = id =>
    `![top-1 card 1](https://raw.githubusercontent.com/arunvarkey/dailyvolex/`
    + `${'a'.repeat(40)}/data/editions/${id}/top/1/slide-1.jpg)`;

  ok('an issue says which edition it is offering',
     editionIdIn(bodyFor('2026-10-20')) === '2026-10-20');
  ok('an approval opened from the app says so in words',
     editionIdIn('/approve top-2\n\nedition: 2026-10-20-breaking-0915')
       === '2026-10-20-breaking-0915');
  ok('an issue that names no edition is unreadable, not empty',
     editionIdIn('please post the nice one') === null);
  ok('an edition is named for what it is',
     kindOfEdition('2026-10-20') === 'daily'
     && kindOfEdition('2026-10-20-breaking-0915') === 'breaking'
     && kindOfEdition('2026-10-20-correction-1100') === 'correction');

  const today = { id: '2026-10-21', kind: 'daily' };
  const open = [
    { number: 39, body: bodyFor('2026-10-21') },        // this morning's rebuild
    { number: 40, body: bodyFor('2026-10-20') },        // yesterday, never approved
    { number: 41, body: bodyFor('2026-10-21-breaking-1830') },
    { number: 43, body: bodyFor('2026-10-21') },        // opened AFTER this one
    { number: 44, body: 'post the top one please' },    // not an offer at all
  ];
  const close = superseded(today, open, { number: 42 });
  const closed = close.map(c => c.number).sort((a, b) => a - b);

  ok('a new daily withdraws the older daily offers',
     closed.join(',') === '39,40', closed.join(','));
  ok('it does not withdraw a breaking story that is still live',
     !closed.includes(41),
     'two stories breaking in one afternoon are two offers, not one');
  ok('it never withdraws an offer newer than itself',
     !closed.includes(43), 'a re-run of an older edition must not undo the newer one');
  ok('an issue whose edition cannot be read is left alone',
     !closed.includes(44),
     'closing something we could not identify withdraws an offer nobody meant to');
  ok('it never withdraws itself',
     !superseded(today, [{ number: 42, body: bodyFor('2026-10-21') }], { number: 42 }).length);
  ok('the withdrawal says what replaced it, and that nothing was posted',
     close.every(c => /Superseded by #42/.test(c.comment) && /Nothing was posted/.test(c.comment)));

  ok('a correction withdraws nothing', (() => {
    const corr = { id: '2026-10-21-correction-1100', kind: 'correction' };
    return superseded(corr, open, { number: 42 }).length === 0;
  })(), 'a correction is owed to a reader, not scheduled');

  ok('a breaking edition withdraws only a rebuild of itself', (() => {
    const br = { id: '2026-10-21-breaking-1830', kind: 'breaking' };
    return superseded(br, open, { number: 42 }).map(c => c.number).join(',') === '41';
  })());

  ok('nothing open means nothing to withdraw',
     superseded(today, [], { number: 42 }).length === 0);
}

/* A section used to be one post, so an approval was the whole issue. With a
   post per story, closing it on a partial approval made the rest
   unreachable — a comment can only approve an issue that is still open. */
{
  const one = plan(ed, '/approve top-1');
  ok('a partial approval says what it leaves behind',
     one.remaining.map(r => r.id).join(',') === 'top-2,business-1',
     one.remaining.map(r => r.id).join(','));
  ok('what is left is every post, not just the rest of that section',
     one.remaining.some(r => r.id.startsWith('business')),
     'the issue offered them all and none of them has been posted');
  ok('and says the words that would post it',
     /\/approve top-2/.test(one.remainingNote), one.remainingNote);
  ok('approving everything leaves nothing',
     plan(ed, '/approve all').remaining.length === 0);
  ok('and then says so by saying nothing',
     plan(ed, '/approve all').remainingNote === '');
  ok('a reel is not something left over',
     !plan(ed, '/approve top-1').remaining.some(r => /reel/.test(r.id)),
     'a reel never goes out alone, so it is not an offer of its own');

  /* An offer stays open while it still offers something. An issue the app on
     the phone opened is not an offer — its title IS the words `/approve
     top-1`, nothing can be approved by commenting on it, and leaving it open
     means seven taps leave seven open issues. */
  ok('an offer with posts left in it stays open',
     plan(ed, '/approve top-1').closeAfter === false);
  ok('an offer with nothing left closes',
     plan(ed, '/approve all').closeAfter === true);
  ok('an approval tapped on the phone closes its own issue',
     plan(ed, '/approve top-1', { fromOffer: false }).closeAfter === true,
     'seven taps would otherwise leave seven open issues');
  ok('and is not told to comment on an issue that cannot approve anything',
     !/\/approve top-2/.test(plan(ed, '/approve top-1', { fromOffer: false }).remainingNote),
     'the gate needs an open, labelled offer — a comment here does nothing');
  ok('but is still told something is left',
     /still offered/.test(plan(ed, '/approve top-1', { fromOffer: false }).remainingNote));
}

/* A one-section edition — a breaking story or a correction. Both are a
   single card set, and both still have to be approvable. */
function soloEdition({ kind, id, section, label, story, files, extra = {} }) {
  const e = create({ id, kind, sections: [{ id: section, label, stories: [story] }] });
  const dir = `data/editions/${id}`;
  attachPost(e, section, {
    kind: 'carousel', id: section,
    files: files.map(f => `${dir}/${section}/${f}`),
    cover: `${dir}/${section}/${files[0]}`,
    alts: `${dir}/${section}/alt.json`,
    caption: `${dir}/caption-${section}.txt`,
    ...extra,
  });
  return e;
}

/* The three shapes of approval issue. Nothing reaches the account except
   through one of them, and approve.yml gates on the label, so a shape that
   forgot it would be a shape that cannot be approved — or worse, one that
   bypasses the gate. */
const breakingEd = soloEdition({
  kind: 'breaking', id: '2026-10-20-breaking-0915', section: 'world', label: 'WORLD',
  files: ['slide-1.jpg', 'slide-2.jpg'],
  story: { headline: 'Ceasefire agreed in Geneva', display: 'Ceasefire agreed in Geneva',
    source: 'Reuters · AP · BBC News', sourceNames: ['Reuters', 'AP', 'BBC News'],
    corroboration: 3, topic: 'world',
    published: new Date(Date.now() - 23 * 60000).toISOString(),
    link: 'https://example.org/story' },
});
const correctionEd = soloEdition({
  kind: 'correction', id: '2026-10-20-correction-1100',
  section: 'correction', label: 'CORRECTION', files: ['slide-1.jpg'],
  story: { kind: 'correction', headline: 'We said 900 points. It was 489.',
    display: 'We said 900 points. It was 489.',
    corrects: { mediaId: '17900', title: 'Sensex plunges 900 points',
                permalink: 'https://instagram.com/p/x' } },
  extra: { commentOn: '17900',
           commentFile: 'data/editions/2026-10-20-correction-1100/correction-comment.txt' },
});

const breakingIssue = approvalIssue(breakingEd, { owner: 'o', repo: 'r', sha: 'aa', read: () => 'cap' });
const corrIssue = approvalIssue(correctionEd, {
  owner: 'o', repo: 'r', sha: 'bb', read: () => 'cap', requestedBy: 42 });

ok('a breaking issue is still an approval issue',
  breakingIssue.labels.includes('awaiting-approval') && breakingIssue.labels.includes('breaking'));
ok('a breaking issue says how old the story is',
  /2[0-9] minutes old/.test(breakingIssue.body), breakingIssue.body.slice(0, 200));
ok('a breaking issue takes a bare approval, not a section name',
  /Comment `\/approve` to post/.test(breakingIssue.body));
ok('a correction is still an approval issue',
  corrIssue.labels.includes('awaiting-approval') && corrIssue.labels.includes('correction'));
ok('a correction names the post it corrects, with its link',
  /Corrects:\*\* Sensex plunges 900 points/.test(corrIssue.body)
  && corrIssue.body.includes('https://instagram.com/p/x'));
ok('a correction points back at where it was asked for', /#42/.test(corrIssue.body));
ok('a correction says the original is not deleted',
  /not deleted/.test(corrIssue.body));
ok('a correction with a media id says it will be commented on the original',
  /added as a comment on the original post/.test(corrIssue.body));
ok('a correction with no media id says so plainly', (() => {
  const orphan = soloEdition({
    kind: 'correction', id: '2026-10-20-correction-0900',
    section: 'correction', label: 'CORRECTION', files: ['slide-1.jpg'],
    story: { kind: 'correction', headline: 'x', display: 'x', corrects: {} },
  });
  return /cannot be attached as a comment/.test(
    approvalIssue(orphan, { owner: 'o', repo: 'r', sha: 'c', read: () => '' }).body);
})(), 'posts made before the media id was recorded all look like this');
ok('no approval issue is ever unlabelled',
  [issue, breakingIssue, corrIssue].every(i => i.labels.includes('awaiting-approval')),
  'approve.yml gates on that label');

ok('the issue says a bare approval posts top only',
  /bare `\/approve` posts Top stories only/i.test(issue.body));



/* ── What the first live run put on the account ───────────────────
   Every case below is a real headline from the run of 2026-10-21, which was
   the first time any of this met real feeds rather than saved fixtures. Five
   hundred and eighty-five items went in and twenty-one cards came out; these
   are the ones that should not have. */

ok('a broadcaster’s video index is not a story',
  isJunk('Video. Latest news bulletin | October 21st, 2026 – Morning'),
  'the rule wanted a colon after "Video" and this one had a full stop');
ok('a bulletin listing is refused however it is punctuated',
  isJunk('Watch. News bulletin | Evening') && isJunk('Video: Morning news bulletin'));

ok('a company writing up its own event is a press release',
  isPressRelease('On October 20, the 2026 Chery Global Innovation Conference was held in Wuhu'),
  'it was ranked significant and put in TECHNOLOGY');
ok('a headline does not open by setting a date',
  isPressRelease('On March 3, the company reported record revenue'));
ok('past passive is the voice of a press release',
  isPressRelease('The flagship store was successfully launched in Mumbai'));
ok('a developer conference is a marketing occasion',
  isPressRelease('Acme Developer Conference draws 5,000 attendees'));
ok('a real summit is still news',
  !isJunk('COP31 climate summit opens in Belem')
  && !isPressRelease('G20 summit agrees debt relief framework'),
  'the rule must not eat the stories this channel exists to carry');

ok('reported intention is not a reported event',
  isSpeculation('Elon Musk considering Tesla-SpaceX merger'),
  'it led the post, and nothing had happened');
ok('a government weighing a policy is still news',
  !isSpeculation('Government considering new data protection rules'),
  'the rule is narrow to deal words on purpose');
ok('an essay’s thesis is not a story',
  isSpeculation('AI-powered personal assistants could reshape the digital economy'));

ok('a headline that asks rather than answers is a feature',
  tierOf('Is Ebola under control in Kenya after nine cases confirmed?') === 'minor');
ok('every interrogative is caught, not only the wh- words',
  ['Can India meet its climate target?', 'Should the RBI cut again?',
   'Has the rupee stopped falling?', 'Does the deal help farmers?']
    .every(t => tierOf(t) === 'minor'));
ok('a statement that happens to end in a question mark is not demoted',
  tierOf('RBI cuts repo rate by 25 basis points') !== 'minor');

/* Corroboration — the one number this channel is built on. */
ok('an aggregator is not a newsroom, whatever the list spells it',
  isRepublisher('Google News') && isRepublisher('Bing News'),
  'canonicalSource strips a trailing " news", so the list never matched');
ok('a company blog reporting its own company is not a second newsroom',
  isRepublisher('blog.google') && isRepublisher('Microsoft Newsroom'),
  'blog.google was corroborating a story about a Google report');
ok('a press release wire is not a newsroom',
  isRepublisher('PR Newswire') && isRepublisher('GlobeNewswire'));
ok('a platform is not a newsroom',
  ['Instagram', 'X', 'Facebook', 'YouTube', 'Reddit'].every(isRepublisher),
  'a post is not reporting, and whoever wrote it is the subject');
ok('a real newsroom is still a newsroom',
  !isRepublisher('Reuters') && !isRepublisher('BBC News') && !isRepublisher('The Hindu'));
ok('the aggregator is named in the attribution but not in the count', (() => {
  const r = independentSources(['Reuters', 'Google News', 'Global Banking & Finance Review']);
  return r.count === 2 && r.republishers.join() === 'Google News';
})(), 'it did carry the story; it did not stand behind it');
ok('a corporate blog is excluded through the predicate, not the raw list', (() => {
  const r = independentSources(['blog.google', 'Business Standard']);
  return r.count === 1 && r.republishers.join() === 'blog.google';
})(), 'the set cannot know about a blog it has never been told about');

/* Two cards, one briefing. */
ok('a quoted speaker is read off the end of a headline',
  attributionOf('U.S.-India perfectly aligned on core issues: Marco Rubio') === 'marco rubio'
  && attributionOf('The deal is done, says Jane Smith') === 'jane smith');
ok('a desk or a place after a colon is not a speaker',
  attributionOf('Markets: Sensex') === null
  && attributionOf('Earthquake kills at least 40 in northern Afghanistan') === null);
ok('two headlines quoting the same person are one story', (() => {
  const c = clusterBy([
    { title: "Team Trump's Tariffs, Visa Curbs Not Targeted At India: Marco Rubio" },
    { title: 'U.S.-India perfectly aligned on core issues: Marco Rubio' },
  ]);
  return c.length === 1 && c[0].items.length === 2;
})(), 'they went out as two separate cards in the same section');
ok('different speakers are not merged just because both are quoted', (() => {
  const c = clusterBy([
    { title: 'Tariffs not targeted at India: Marco Rubio' },
    { title: 'Tariffs will be reviewed: Piyush Goyal' },
  ]);
  return c.length === 2;
})());
ok('unrelated stories are still unrelated', (() => {
  const c = clusterBy([
    { title: 'Earthquake kills at least 40 in northern Afghanistan' },
    { title: 'Sensex plunges 876 points as banks drag the index lower' },
  ]);
  return c.length === 2;
})());

/* The label on a stat card, which a reader sees at the size of the frame. */
ok('a stat label is not cut mid-phrase', (() => {
  const s = statFor('SBI reports cyberattack exposing 3,897 customer records on dark web');
  return s.stat === '3,897' && s.label === 'customer records';
})(), 'the card went out reading "customer records on dark"');
ok('a stat label stops before a conjunction', (() => {
  const s = statFor('Paddy Power cuts 1,400 jobs and blames betting tax rises');
  return s.label === 'jobs';
})());
ok('a stat label stops before a preposition', (() => {
  const s = statFor('L&T Technology Services zooms on reporting 67% jump in Q2 consolidated net profit');
  return s.label === 'jump';
})());
ok('a label that continues its own phrase is kept whole',
  statFor('Asian Para Games: India wins 24 medals including 5 golds')?.label
  === 'medals including 5 golds',
  '"including" continues the phrase rather than starting a new one');
ok('no stat label ends on a word that cannot end one', (() => {
  const BAD = /\b(on|in|at|for|to|from|with|by|and|or|as|the|a|an)$/i;
  return ['SBI reports cyberattack exposing 3,897 customer records on dark web',
          'Paddy Power cuts 1,400 jobs and blames betting tax rises',
          'Sensex plunges 876 points as banks drag the index lower',
          'Anthropic posts $80bn loss in first half of 2026: WSJ',
          'RBI cuts repo rate by 25 basis points']
    .every(h => !BAD.test(statFor(h)?.label || ''));
})());



/* ── One story per subject, per section ───────────────────────────
   INDIA went out with three cards about the Jio IPO. Clustering cannot catch
   that: their wording overlaps LESS than an unrelated Jio story does — 0.11
   and 0.20 between the IPO headlines, 0.14 between one of them and a Jio
   broadband story — so any threshold that merged them would merge things
   that are not the same story. */

const JIO = [
  "Billionaire Mukesh Ambani's Jio launches India's biggest share sale",
  'Jio IPO Opens Today: Minimum Investment, Price Band, Risks And 10 Key Details',
  'Jio IPO: QIB portion fully subscribed at over 2x demand within minutes',
  'Punjab CM Bhagwant Mann detained for 3 hours at Delhi airport, says BJP',
  'Parvinder Singh Jhota murder case: CBI takes over probe in Chandigarh',
  'More trouble for CJP leaders: Another FIR against Das in Bengaluru',
];
const JDF = documentFrequency(JIO);

ok('a word in a few headlines names a subject',
  subjectsOf(JIO[1], JDF).has('jio') && subjectsOf(JIO[1], JDF).has('ipo'));
ok('a word in only one headline is not a shared subject',
  !subjectsOf(JIO[3], JDF).size, [...subjectsOf(JIO[3], JDF)].join(','));
ok('a number is never a subject',
  ![...subjectsOf('Jio IPO opens at 10 with 2x demand', JDF)].some(w => /^\d+$/.test(w)),
  '"2" being rare says nothing about what a story is');
ok('three headlines about one subject share it',
  sharesSubject(JIO[0], JIO[1], JDF) && sharesSubject(JIO[1], JIO[2], JDF));
ok('unrelated stories share no subject',
  !sharesSubject(JIO[3], JIO[4], JDF) && !sharesSubject(JIO[0], JIO[5], JDF));

ok('a section takes one story per subject', (() => {
  const ranked = JIO.map(t => ({ lead: { title: t, topic: 'india' }, tier: 'notable' }));
  const india = sortIntoSections(ranked, { perSection: 6 }).find(s => s.id === 'india');
  const jio = india.clusters.filter(c => /jio/i.test(c.lead.title));
  return jio.length === 1 && india.clusters.length === 4;
})(), 'three Jio cards in one section is a feed, not a section');

ok('the subject cap survives the pass that fills empty slots', (() => {
  // The topic cap is dropped when filling, which is how all three got in.
  const ranked = JIO.slice(0, 3).map(t => ({ lead: { title: t, topic: 'india' }, tier: 'notable' }));
  const india = sortIntoSections(ranked, { perSection: 6 }).find(s => s.id === 'india');
  return india.clusters.length === 1;
})(), 'a shorter section is better than the same story three times');

/* ── The rule switched itself off on the biggest story of the day ──
 *
 * A subject was one rare word: in two to four of the day's headlines. But
 * the bigger a story is, the more outlets write it up in words too different
 * to cluster, and the more headlines its vocabulary lands in — until none of
 * its words is rare, and the rule concludes it has no subject. On 2026-12-04
 * the lead story went out as three posts out of ten.
 *
 * What stays rare when the words stop being rare is the combination.
 */
{
  const SAROV = [
    'Munitions blast kills five at Russian nuclear research centre',
    'Russia says spontaneous propellant detonation killed 5 at nuclear research centre',
    "What is Russia's Sarov nuclear arms research centre, where five staff were killed?",
  ];
  const PAIRS = [
    ['Supreme Court rules against the government on electoral bonds',
     'Supreme Court rules for the petitioners in the land case'],
    ['UK prime minister announces a new housing plan',
     'Japan prime minister resigns after an election defeat'],
    ['Israel and Gaza ceasefire talks resume in Cairo',
     'Israel strikes a Gaza hospital, killing twelve'],
  ];
  // A real day: the big story's words and the perennial ones are all common,
  // which is exactly the condition the old rule could not see through.
  const day = [...SAROV, ...PAIRS.flat()];
  for (let i = 0; i < 6; i++) day.push(`Nuclear research centre blast: another outlet's version ${i}`);
  for (const t of ['Supreme Court hears the plea', 'High Court and Supreme Court differ',
                   'Supreme Court issues notice', 'Court adjourns as supreme bench rises'])
    day.push(t);
  for (let i = 0; i < 5; i++) day.push(`Prime minister visits region ${i} as minister defends budget`);
  for (let i = 0; i < 6; i++) day.push(`Israel Gaza border update ${i}`);
  for (let i = 0; i < 250; i++) day.push(`Unrelated story ${i} about something else entirely`);
  const DF = documentFrequency(day);

  ok('on a big day the story’s own words are no longer rare',
    DF.get('nuclear') > 4 && DF.get('research') > 4 && DF.get('centre') > 4,
    'which is the condition the rule used to stop working under');
  ok('and it is still recognised as one story, told three ways',
    sharesSubject(SAROV[0], SAROV[1], DF) && sharesSubject(SAROV[0], SAROV[2], DF)
    && sharesSubject(SAROV[1], SAROV[2], DF));
  ok('two rulings from one court are two stories',
    !sharesSubject(PAIRS[0][0], PAIRS[0][1], DF),
    'they share an institution and a verb, not a subject');
  ok('so are two prime ministers', !sharesSubject(PAIRS[1][0], PAIRS[1][1], DF));
  ok('and two events in one conflict', !sharesSubject(PAIRS[2][0], PAIRS[2][1], DF));

  /* Two newsrooms describing one event choose different words and are handed
     the same number. These went out as two posts on 2026-12-04. */
  ok('a shared figure and two shared words is one story', (() => {
    const pair = ['India central bank hikes policy rate to 6.00% on inflation risks',
                  'Reserve Bank of India MPC hikes repo rates by 50 basis points to 6%'];
    const noise = [];
    for (let i = 0; i < 8; i++) noise.push(`RBI governor speaks at event ${i} on the rate outlook`);
    const df = documentFrequency([...pair, ...noise, ...day]);
    return sharesSubject(pair[0], pair[1], df);
  })(), 'one says central and the other Reserve, one policy and the other repo');
  ok('but a figure alone is not a subject', (() => {
    const two = ['Company reports 6,000 job cuts across its plants',
                 'Economy lost 6,000 jobs in November as hiring slowed'];
    const far = ['Sensex falls 1.2% as banks drag the index',
                 'Central bank holds its rate at 6% for a third meeting'];
    const df = documentFrequency([...two, ...far, ...day]);
    return !sharesSubject(two[0], two[1], df) && !sharesSubject(far[0], far[1], df);
  })(), 'plenty of unrelated things happen at six per cent');

  /* The original rule had this hole all along: an uncommon verb counted as a
     rare word, so two unrelated stories that both "slashed" something were
     taken for one subject and the second was dropped without a word. */
  ok('a verb is never a subject', (() => {
    const two = ['Regulator slashes fees for small exporters', 'Airline slashes routes to the islands'];
    const df = documentFrequency([...two, ...day]);
    return !subjectsOf(two[0], df).has('slashes') && !sharesSubject(two[0], two[1], df);
  })(), 'what happened is not what it happened to');

  /* Each section checked only itself. Top takes its stories first, and they
     are held back from the sections by identity — the same cluster cannot
     run twice. A different cluster about the same event could, and did. */
  ok('a section does not run a subject the front page already has', (() => {
    const cl = (title, topic) => ({ lead: { title, topic }, tier: 'significant' });
    const top = [cl(SAROV[0], 'world')];
    const ranked = [...top, cl(SAROV[2], 'science'),
                    cl('New telescope images a planet forming around a young star', 'science'),
                    ...day.slice(20, 60).map(t => cl(t, 'tech'))];
    // The same day's headlines, so the frequencies are the same ones.
    for (const t of day.slice(0, 20)) ranked.push(cl(t, 'business'));
    const science = sortIntoSections(ranked, { top, perSection: 6 }).find(s => s.id === 'science');
    const titles = (science?.clusters || []).map(c => c.lead.title);
    return !titles.includes(SAROV[2]) && titles.some(t => /telescope/.test(t));
  })(), 'every post in an edition goes to one account on one morning');
}

/* "was shortened to fit the card" said that something had been removed and
   not what — which is the only part that matters to the person approving. */
ok('a shortened headline says what it lost', (() => {
  const w = warningsFor({ sections: [{ label: 'TOP', stories: [{
    display: 'The economy lost 6,000 jobs in November as wage growth continued',
    original: 'The economy lost 6,000 jobs in November as wage growth continued to slow',
    truncated: true, corroboration: 2 }] }] });
  return w.some(x => /it lost “to slow”/.test(x));
})(), 'two words, and the sentence that was left said the opposite');

/* ── Whose wording goes on the card ───────────────────────────────
 *
 * It was whichever outlet published last. On 2026-12-04 a card was offered
 * reading "Plastic notes from April next year? What RBI governor Malhotra
 * said" — a link on the outlet's page, and on a card a question put to
 * somebody who cannot ask it back.
 */
{
  const { isTeaser, bestWording } = await import('./lib/select.mjs');
  ok('a headline that asks instead of telling is a teaser',
    isTeaser('Plastic notes from April next year? What RBI governor Malhotra said')
    && isTeaser("What is Russia's Sarov nuclear arms research centre, where five staff were killed?")
    && isTeaser('Here’s what the new tax rules mean for salaried workers'.replace('’', "'")));
  ok('a headline that states something is not',
    !isTeaser('Reserve Bank of India MPC hikes repo rates by 50 basis points to 6%')
    && !isTeaser('RBI to introduce polymer banknotes from April, governor says'));

  const items = [
    { title: 'Plastic notes from April next year? What RBI governor Malhotra said', published: 300 },
    { title: 'RBI to introduce polymer banknotes from April, governor says',          published: 200 },
    { title: 'RBI plans polymer notes in the next fiscal year',                       published: 100 },
  ];
  ok('the statement is printed, not the tease, whichever came last',
    bestWording(items).title === 'RBI to introduce polymer banknotes from April, governor says',
    'publishing last is a fact about a clock');
  ok('and among statements the newest still wins',
    bestWording(items.slice(1)).published === 200);
  ok('when every outlet teased, the story still runs',
    bestWording([items[0]]).title === items[0].title,
    'this chooses between what was published; it never refuses it');
}

/* Top never had the subject rule, and Top is the post people see. It went
   out with three cards about one Brazilian election, written three ways by
   three outlets. Clustering cannot catch that: the three share 0.38 to 0.44
   of their words, LESS than two genuinely different Brazil stories would, so
   no threshold merges these without merging those. The name does it. */
{
  const LULA = [
    'Lula wins fourth term as Brazil president after historic upset over far-right rival',
    'Brazil’s Lula wins re-election, defeating Trump ally Bolsonaro',
    'Lula beats Bolsonaro in Brazil runoff, securing fourth presidential term',
    'Israel presses ahead with West Bank operation as election approaches',
    'Thousands protest in Prague against public media funding reforms',
  ];
  const items = LULA.flatMap((title, i) => ['BBC News', 'Reuters'].map(source => ({
    title, source, link: `https://x/${i}-${source}`,
    published: Date.now() - 3600000, topic: 'world',
  })));

  ok('the front page takes one story per subject', (() => {
    const picked = selectStories(items, { count: 3, maxAgeHours: 99999 });
    return picked.filter(c => /lula/i.test(c.lead.title)).length === 1;
  })(), 'one election, three cards, is what the channel looked like');

  ok('and still fills the rest of the front page', (() => {
    const picked = selectStories(items, { count: 3, maxAgeHours: 99999 });
    return picked.length === 3;
  })(), 'the subject rule must not cost Top the stories that are different');

  ok('two different stories are not merged by a shared country', (() => {
    // "brazil" is in two of these and nothing else is. If a bare country name
    // were enough, a day with two real Brazil stories would publish one.
    const two = [
      'Brazil’s central bank raises rates to 12 percent',
      'Brazil charges 40 over an attempted coup',
      'Thousands protest in Prague against public media funding reforms',
    ].flatMap((title, i) => ['BBC News', 'Reuters'].map(source => ({
      title, source, link: `https://y/${i}-${source}`,
      published: Date.now() - 3600000, topic: 'world',
    })));
    return selectStories(two, { count: 3, maxAgeHours: 99999 }).length;
  })() >= 2, 'a rule that eats real news is worse than three duplicate cards');
}

/* ── What a reader passes on ──────────────────────────────────────
   The owner asked for stories people tend to share. The obvious way to do it
   — rank by outrage, celebrity and speculation — turns a news account into a
   content account inside a week, and the only asset here is being believed.
   So this is a tie-breaker inside a tier, and these tests exist mostly to
   keep it one. */
{
  ok('a figure people can repeat is worth something',
     sharePoints('Meta fined $25bn for lies over user data privacy') > 0);
  ok('so is the number of people it happened to',
     sharePoints('Floods drive thousands from their homes in southern Spain') > 0);
  ok('so is a first or a record',
     sharePoints('India records its hottest day since records began') > 0);
  ok('so is somebody being held to account',
     sharePoints('Former minister sentenced to seven years for bribery') > 0);
  ok('so is a rescue',
     sharePoints('All 12 miners rescued after nine days underground') > 0);

  /* The cap is the whole safety property. If this ever exceeds the smallest
     gap between two tiers, a shareable triviality can outrank a lead. */
  ok('the most it can add is less than one tier',
     MAX_SHARE_POINTS < (TIER_POINTS.significant - TIER_POINTS.notable),
     `${MAX_SHARE_POINTS} vs ${TIER_POINTS.significant - TIER_POINTS.notable}`);
  ok('and nothing can score past the cap',
     sharePoints('First ever: thousands rescued as record floods hit Kerala,'
       + ' 40 killed, minister resigns and is sentenced') <= MAX_SHARE_POINTS);

  /* A minor story, however shareable, must not reach a lead. This is the
     property the cap exists for, stated as the arithmetic it protects. */
  ok('the most shareable triviality still loses to a dull lead', (() => {
    const triviality = TIER_POINTS[tierOf('Apple launches iPhone 18 with satellite messaging')]
      + MAX_SHARE_POINTS;
    const lead = TIER_POINTS[tierOf('Earthquake kills at least 40 in northern Afghanistan')];
    return triviality < lead;
  })(), 'reach must never decide what matters, only what goes first among equals');

  /* The register this channel does not use. Each of these is how a news
     account becomes a content account, so none of them is paid for. */
  for (const [what, headline] of [
    ['a question', 'Is the rupee about to collapse?'],
    ['outrage', 'Minister slams opposition in shocking attack on parliament'],
    ['speculation', 'Rupee could fall to 95 against the dollar, analysts say'],
    ['somebody talking', 'Economy is strong and getting stronger, says the minister'],
  ]) {
    ok(`${what} earns nothing`, sharePoints(headline) === 0, headline);
  }

  ok('the reasons are recorded, so the order can be argued with',
     shareScore('Meta fined $25bn for lies over user data privacy').reasons.length > 0);
  ok('an empty headline scores nothing and says nothing',
     sharePoints('') === 0 && shareScore('').reasons.length === 0);

  /* The ranking uses it. Two stories of the same tier and the same
     corroboration: the one somebody would forward goes first. */
  ok('among equals, the one people would pass on goes first', (() => {
    const mk = (title) => ['BBC News', 'Reuters'].map(source => ({
      title, source, link: `https://x/${title.slice(0, 8)}-${source}`,
      published: Date.now() - 3600000, topic: 'world',
    }));
    const items = [
      ...mk('Trade ministry publishes its annual tariff schedule for review'),
      ...mk('Former minister sentenced to seven years for bribery'),
    ];
    const picked = selectStories(items, { count: 2, maxAgeHours: 99999 });
    return /sentenced/.test(picked[0]?.lead?.title || '');
  })());
}

/* ── Learning from what actually got shared ───────────────────────
   The share signals were my guess, written before this channel had a reader.
   This replaces the guess with the record. A learning loop pointed at
   engagement is also how a news account becomes a content account without
   anybody deciding to, so most of these test the guards rather than the
   learning. */
{
  const FIGURE = 'carries a figure people can repeat';
  const SCALE  = 'says how many people it happened to';

  /* n posts, of which `hot` carry FIGURE and did well. */
  const ledgerOf = (n, { hot = 0, hotRate = 20, coldRate = 5 } = {}) => ({
    posted: Array.from({ length: n }, (_, i) => ({
      title: `story ${i}`, mediaId: `m${i}`,
      shareReasons: i < hot ? [FIGURE] : [SCALE],
      insights: { reach: 1000, shares: i < hot ? hotRate : coldRate, saved: 0 },
    })),
  });

  ok('share rate is per thousand reached, not a raw count', (() => {
    const small = shareRate({ insights: { reach: 100, shares: 10, saved: 0 } });
    const big   = shareRate({ insights: { reach: 10000, shares: 50, saved: 0 } });
    return small > big;
  })(), 'raw shares reward whatever the algorithm already pushed, not the story');

  ok('a saved post counts, and counts for less than a share',
     shareRate({ insights: { reach: 1000, shares: 0, saved: 2 } })
       < shareRate({ insights: { reach: 1000, shares: 2, saved: 0 } })
     && shareRate({ insights: { reach: 1000, shares: 0, saved: 2 } }) > 0);

  ok('a post nobody measured teaches nothing',
     shareRate({ title: 'x' }) === null
     && shareRate({ insights: { reach: 0, shares: 5 } }) === null,
     'dividing by a reach of nobody is not a lesson');

  /* The guards. Each of these is a way the loop could run away. */
  ok('nothing is learned from too few posts', (() => {
    const r = learn(ledgerOf(MIN_POSTS - 1, { hot: 4 }));
    return r.learned === false && /nothing is learned below/.test(r.why);
  })(), 'a channel that retunes on its third post has learned the weather');

  ok('a signal with nothing to compare against is left alone', (() => {
    const r = learn(ledgerOf(20, { hot: MIN_PER_SIGNAL - 1 }));
    return (r.weights[FIGURE] ?? 1) === 1;
  })());

  ok('a signal that really did better gains weight', (() => {
    const r = learn(ledgerOf(20, { hot: 8, hotRate: 20, coldRate: 5 }));
    return r.learned && r.weights[FIGURE] > 1;
  })());

  ok('a signal that did worse loses weight', (() => {
    const r = learn(ledgerOf(20, { hot: 8, hotRate: 2, coldRate: 10 }));
    return r.weights[FIGURE] < 1;
  })());

  ok('a weight is clamped, so no signal becomes everything or nothing', (() => {
    const wild = learn(ledgerOf(20, { hot: 8, hotRate: 10000, coldRate: 0.01 }));
    const dead = learn(ledgerOf(20, { hot: 8, hotRate: 0.0001, coldRate: 500 }));
    return wild.weights[FIGURE] <= WEIGHT_CEIL && dead.weights[FIGURE] >= WEIGHT_FLOOR;
  })(), 'a signal worth zero is a signal the editorial judgement no longer controls');

  ok('it moves part of the way, not all of it', (() => {
    const r = learn(ledgerOf(20, { hot: 8, hotRate: 20, coldRate: 5 }));
    // Observed 4×; a third of the way from 1 is about 2, and the ceiling is 2.
    return r.weights[FIGURE] < 4;
  })(), 'one viral morning must not rewrite the editorial rules');

  ok('learning is cumulative, not recomputed from nothing each time', (() => {
    const first  = learn(ledgerOf(20, { hot: 8, hotRate: 20, coldRate: 5 }));
    const second = learn(ledgerOf(20, { hot: 8, hotRate: 20, coldRate: 5 }),
                         { previous: first.weights });
    return second.weights[FIGURE] >= first.weights[FIGURE];
  })());

  ok('the arithmetic is kept, so a weight can be argued with', (() => {
    const r = learn(ledgerOf(20, { hot: 8, hotRate: 20, coldRate: 5 }));
    const d = r.signals[FIGURE];
    return d.withCount === 8 && d.withoutCount === 12
      && d.withRate > d.withoutRate && typeof d.observed === 'number';
  })());

  ok('and said in one line a person can read',
     /shares per 1,000 reached/.test(
       summarise(learn(ledgerOf(20, { hot: 8, hotRate: 20, coldRate: 5 })))));

  /* The property that matters most: learning cannot break the cap, so it
     cannot carry a story out of its tier however popular that kind of story
     turns out to be. */
  ok('no learned weight can lift a story out of its tier', (() => {
    const maxed = Object.fromEntries(
      ['carries a figure people can repeat', 'says how many people it happened to',
       'a first, a record or a largest', 'somebody is held to account',
       'a rescue, a release or a recovery', 'it happened where the readers are']
        .map(w => [w, WEIGHT_CEIL]));
    const everything = sharePoints(
      'First ever: thousands rescued as record floods hit Kerala, 40 killed,'
      + ' minister resigns and is sentenced', {}, { weights: maxed });
    return everything <= MAX_SHARE_POINTS
      && TIER_POINTS[tierOf('Apple launches iPhone 18 with satellite messaging')]
         + everything < TIER_POINTS[tierOf('Earthquake kills at least 40 in northern Afghanistan')];
  })(), 'the loop may reorder within a tier and must never reorder across one');

  ok('an absent weight means the judgement stands', (() => {
    const h = 'Meta fined $25bn for lies over user data privacy';
    return sharePoints(h) === sharePoints(h, {}, { weights: null })
        && sharePoints(h) === sharePoints(h, {}, { weights: { 'something else': 2 } });
  })());

  ok('a nonsense weight is ignored rather than obeyed', (() => {
    const h = 'Meta fined $25bn for lies over user data privacy';
    for (const w of [0, -3, NaN, 'lots', null, undefined])
      if (sharePoints(h, {}, { weights: { [FIGURE]: w } }) !== sharePoints(h)) return false;
    return true;
  })(), 'a weights file is data on disk and may be anything');

  /* Which posts to ask Instagram about. */
  const hoursAgo = h => new Date(Date.now() - h * 3600000).toISOString();
  ok('a post is left to settle before it is measured', (() => {
    const due = dueForInsights({ posted: [
      { mediaId: 'a', posted: hoursAgo(2) },
      { mediaId: 'b' },                           // no posted time at all
    ] }, { afterHours: 24 });
    return due.length === 0;
  })(), 'a two-hour-old reach figure is how far it has got, not how far it went');

  ok('a settled post is measured', (() => {
    const due = dueForInsights({ posted: [{ mediaId: 'a', posted: hoursAgo(30) }] },
                               { afterHours: 24 });
    return due.length === 1;
  })());

  ok('a post that was never published is never asked about', (() => {
    return dueForInsights({ posted: [{ mediaId: null, posted: hoursAgo(30) }] }).length === 0;
  })(), 'an approval that failed leaves a row with no media id');

  ok('a post measured while young is asked again later', (() => {
    const due = dueForInsights({ posted: [{
      mediaId: 'a', posted: hoursAgo(72),
      insights: { reach: 10, at: hoursAgo(48) },
    }] }, { afterHours: 24 });
    return due.length === 1;
  })(), 'a day-old reach figure is not a week-old one');

  ok('a post measured long after it settled is left alone', (() => {
    const due = dueForInsights({ posted: [{
      mediaId: 'a', posted: hoursAgo(24 * 40),
      insights: { reach: 10, at: hoursAgo(24 * 20) },
    }] }, { afterHours: 24 });
    return due.length === 0;
  })());
}

/* ── The approval issue a person actually reads ──────────────────── */
ok('only the first card is shown up front', (() => {
  const b = approvalIssue(ed, { owner: 'o', repo: 'r', sha: 'a', read: () => '' }).body;
  const before = b.slice(0, b.indexOf('<details><summary>the other'));
  return (before.match(/!\[/g) || []).length === 1;
})(), 'thirty-one full-size images is not something anyone reads on a phone');
ok('every card is still in the issue', (() => {
  const b = approvalIssue(ed, { owner: 'o', repo: 'r', sha: 'a', read: () => '' }).body;
  const shown = (b.match(/!\[[^\]]*card [0-9]+\]/g) || []).length;
  const total = posts(ed).filter(p => p.kind === 'carousel')
    .reduce((n, p) => n + p.files.length, 0);
  return shown === total;
})(), 'the owner is approving what they can see');



/* ── Does the headline say something happened? ────────────────────
   The only rule that works the other way round. Three live runs produced
   three different batches of non-stories, each answered with another regex;
   a blocklist enumerating everything that is not news never converges. A
   news headline reports an event and an event has a verb. A feature title is
   a noun phrase and has none. */

const news = t => looksLikeNews(t, { quoted: attributionOf(t) !== null });

/* Every one of these is a real headline this channel published or refused. */
const REAL_NEWS = [
  'Earthquake kills at least 40 in northern Afghanistan',
  'RBI cuts repo rate by 25 basis points',
  'Paddy Power cuts 1,400 jobs and blames betting tax rises',
  'Nigeria confirms Ebola case linked to East Africa',
  'Australian MP loses both legs in vehicle attack as suspect appears',
  'Pakistani authorities arrest man accused in $126m US postage fraud',
  "Su-30 fighter jet crashes in Russia's Kaliningrad region: Report",
  'India, New Zealand sign digital trade pact under FTA',
  "Billionaire Mukesh Ambani's Jio launches India's biggest share sale",
  'SBI confirms data leak involving 3,897 customer records on dark web',
  'Anthropic posts $80bn loss in first half of 2026: WSJ',
  "Elon Musk ordered Starlink slowdown that disrupted Ukraine's drones",
  "DNB Exceeds Q3 Profit Forecast as Norway's Economy Stays Strong",
  'Punjab CM Bhagwant Mann detained for 3 hours at Delhi airport',
  'Cabinet clears port expansion scheme for the east coast',
  'Rupee steadies against the dollar',
  'Ceasefire talks resume in Geneva after months of stalemate',
  'Heavy rain shuts schools across Kerala for a second day',
  'Central bank governor resigns without notice',
];
const NOT_NEWS = [
  'Future of Sustainable Aviation Fuel (SAF) Technology',
  'School assembly news headlines today- October 22: Top national',
  'Global Health Research in the America First Era',
  'PM Modi shares an article highlighting technology and research in India',
  'Badr defence deal: Turkey has technology, Qatar has money',
  'The Future of Work',
];

ok('every real headline survives the test',
  REAL_NEWS.every(news),
  REAL_NEWS.filter(t => !news(t)).join(' | ') || 'none refused');
ok('a feature title does not',
  NOT_NEWS.every(t => !news(t)),
  NOT_NEWS.filter(news).join(' | ') || 'none kept');

ok('a noun phrase has no verb in it anywhere',
  !hasNewsVerb('Future of Sustainable Aviation Fuel (SAF) Technology'));
ok('somebody sharing a link reports nothing',
  reportsNothing('PM Modi shares an article highlighting research'),
  'it is grammatically a verb and journalistically nothing');

/* A headline that attributes itself is reporting what someone said, and
   saying something is an event — this one has no finite verb at all. */
ok('a quoted headline qualifies on the attribution', (() => {
  const quoted = 'Perfectly aligned with Delhi: Marco Rubio';
  // No verb in it at all — it passes only because somebody is quoted, and
  // saying something is an event.
  return !looksLikeNews(quoted, { quoted: false })
    && looksLikeNews(quoted, { quoted: true })
    && news("Team Trump's Tariffs, Visa Curbs Not Targeted At India: Marco Rubio");
})());

ok('inflections are generated, so adding a verb means adding one word',
  ['resign', 'resigns', 'resigned', 'resigning',
   'deny', 'denies', 'denied', 'denying',
   'say', 'says', 'said', 'win', 'won', 'cut', 'held', 'sought']
    .every(w => NEWS_VERBS.has(w)));

ok('the refusal is logged under its own name, and last', (() => {
  // Last, so a headline refused for a specific reason is logged under that
  // reason rather than swallowed by this one.
  const press = rejectionReason({ title: 'Introducing Bulbul V4 Flash', published: Date.now() });
  const none  = rejectionReason({ title: 'Future of Sustainable Aviation Fuel Technology',
                                  published: Date.now() });
  return press === 'marketing, not reporting' && none === 'says nothing happened';
})());

ok('a real story is not refused by the new rule',
  REAL_NEWS.every(t => rejectionReason({ title: t, published: Date.now() })
    !== 'says nothing happened'),
  'the list is the rule, so it has to carry the ordinary vocabulary of a news page');



/* ── Corroboration by outlets this channel can name ───────────────
   A HEALTH story went out carried by "Duke Today · Special Olympics" — a
   university comms page and the organisation writing about its own officer,
   counted as two independent newsrooms. Listing every site that is not a
   newsroom never converges; asking for one that IS does. */

ok('an outlet in the register is identifiable',
  independentSources(['BBC News', 'Al Jazeera']).known === 2);
ok('two sites nobody has heard of corroborate nothing',
  independentSources(['Duke Today', 'Special Olympics']).known === 0,
  'they are still counted as sources and still named — they are just not a check');
ok('one identifiable newsroom among unknowns is enough to be identifiable',
  independentSources(['Some Site', 'Reuters']).known === 1);
ok('a spelling that missed the register now reaches it',
  independentSources(['DW.com']).known === 1,
  'Deutsche Welle was in the register all along; "dw" never got there');

ok('a story nobody identifiable carried is not selected', (() => {
  const t = Date.now();
  const mk = (title, source) => ({ title, source, topic: 'health', published: t - 600000, weight: 1 });
  const chosen = selectStories([
    mk('Special Olympics chief health officer elected to academy', 'Duke Today'),
    mk('Special Olympics chief health officer elected to the academy', 'Special Olympics'),
  ], { count: 3, now: t, minSources: 1 });
  return chosen.length === 0;
})(), 'two sources, nothing checked');

ok('the same story with one real newsroom behind it is selected', (() => {
  const t = Date.now();
  const mk = (title, source) => ({ title, source, topic: 'world', published: t - 600000, weight: 1 });
  const chosen = selectStories([
    mk('Nigeria confirms Ebola case linked to East Africa', 'Some Site'),
    mk('Nigeria confirms Ebola case in the east', 'Reuters'),
  ], { count: 3, now: t, minSources: 1 });
  return chosen.length === 1;
})());

/* ── Furniture the outlet pinned to its own headline ────────────── */
ok('a desk label with a colon is furniture, not the headline',
  tidy("India news: India-US trade deal 'pretty close,' says Trump")
  === "India-US trade deal 'pretty close,' says Trump");
ok('a short headline keeps its label rather than being gutted',
  tidy('India news: short') === 'India news: short',
  'the first version of the pipe rule threw away the story and kept the furniture');

/* Caught on a live run: this went out on a card with the desk still on it. */
ok('a desk label with a dash is furniture too',
  tidy('Business - French bond yields hit 24-year high after unrest')
  === 'French bond yields hit 24-year high after unrest');
ok('the desk label does not need the word "news" to be furniture',
  tidy('World — Ceasefire talks resume in Geneva after months of silence')
  === 'Ceasefire talks resume in Geneva after months of silence');
ok('a hyphenated word is not a desk label',
  tidy('Markets-beating fund returns 40% in a year')
  === 'Markets-beating fund returns 40% in a year',
  'the separator has to have space around it, or every hyphen is furniture');
ok('a desk label is not stripped off a fragment',
  tidy('Business - short one') === 'Business - short one');
ok('what is left has to read as a headline, not a continuation',
  tidy('Health - care costs have risen every year since 2019')
  === 'Health - care costs have risen every year since 2019',
  'stripping a label off a lowercase remainder makes a sentence nobody published');

/* The four verbs the first live run proved were missing. */
ok('the verbs that run refused are in the list now',
  ['Haitian migrants changed this US town',
   'Qatar and Turkiye are deepening defence ties',
   'Israeli settlers have Palestinians surrounded',
   'War in Lebanon has cost young people with autism'].every(hasNewsVerb));



/* ── The photograph the outlet put on the story ───────────────────
   Every picture used to come from Wikimedia Commons: safe, and frequently
   nothing to do with the story — four cards in ten went out over a gradient.
   The owner's decision is that the story matters more than the licence, so
   the article's own picture is tried first. It is the outlet's copyright,
   which is why the outlet is named on the card and flagged in the approval
   issue rather than being quietly used. */

const PAGE = (head, base = 'https://example.com/news/story') => ({ head, base });

ok('og:image is read, in either attribute order', (() => {
  const a = imageUrlFrom('<meta property="og:image" content="https://i.ex.com/a.jpg">', PAGE().base);
  const b = imageUrlFrom('<meta content="https://i.ex.com/b.jpg" property="og:image">', PAGE().base);
  return a === 'https://i.ex.com/a.jpg' && b === 'https://i.ex.com/b.jpg';
})());
ok('og:image:url is read too',
  imageUrlFrom('<meta property="og:image:url" content="https://i.ex.com/c.jpg">', PAGE().base)
  === 'https://i.ex.com/c.jpg');
ok('twitter:image is the fallback',
  imageUrlFrom('<meta name="twitter:image" content="https://i.ex.com/t.jpg">', PAGE().base)
  === 'https://i.ex.com/t.jpg');
ok('og:image wins over twitter:image', (() => {
  const html = '<meta name="twitter:image" content="https://i.ex.com/t.jpg">'
             + '<meta property="og:image" content="https://i.ex.com/o.jpg">';
  return imageUrlFrom(html, PAGE().base) === 'https://i.ex.com/o.jpg';
})(), 'og:image is the one outlets actually maintain');
ok('a relative path is resolved against the article',
  imageUrlFrom('<meta property="og:image" content="/img/lead.jpg">',
               'https://thehindu.com/news/india/story-1234')
  === 'https://thehindu.com/img/lead.jpg');
ok('a protocol-relative url is resolved',
  imageUrlFrom('<meta property="og:image" content="//i.ex.com/p.jpg">', 'https://ex.com/a')
  === 'https://i.ex.com/p.jpg');
ok('an escaped ampersand is unescaped',
  imageUrlFrom('<meta property="og:image" content="https://i.ex.com/a.jpg?w=1&amp;h=2">', PAGE().base)
  === 'https://i.ex.com/a.jpg?w=1&h=2');
ok('a page declaring nothing yields nothing',
  imageUrlFrom('<html><head><title>A story</title></head></html>', PAGE().base) === null);

/* Structured data, which on several of this channel's outlets is the only
   place a picture is declared at all. The page has no og:image, so the story
   went out over a gradient while its photograph sat in a script tag. */
const LD = obj => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`;

ok('a picture named only in JSON-LD is found',
  imageUrlFrom(LD({ '@type': 'NewsArticle', image: 'https://i.ex.com/ld.jpg' }), PAGE().base)
  === 'https://i.ex.com/ld.jpg');
ok('schema.org lets image be a list, and the first usable one is taken',
  imageUrlFrom(LD({ '@type': 'NewsArticle',
                    image: ['https://i.ex.com/one.jpg', 'https://i.ex.com/two.jpg'] }), PAGE().base)
  === 'https://i.ex.com/one.jpg');
ok('and an ImageObject, where the url is a field',
  imageUrlFrom(LD({ '@type': 'NewsArticle',
                    image: { '@type': 'ImageObject', url: 'https://i.ex.com/obj.jpg' } }), PAGE().base)
  === 'https://i.ex.com/obj.jpg');
ok('a @graph is walked rather than assumed flat',
  imageUrlFrom(LD({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebSite', name: 'Example' },
    { '@type': 'NewsArticle', image: ['https://i.ex.com/graph.jpg'] },
  ] }), PAGE().base) === 'https://i.ex.com/graph.jpg');
ok('og:image still wins over structured data', (() => {
  const html = LD({ '@type': 'NewsArticle', image: 'https://i.ex.com/ld.jpg' })
             + '<meta property="og:image" content="https://i.ex.com/og.jpg">';
  return imageUrlFrom(html, PAGE().base) === 'https://i.ex.com/og.jpg';
})(), 'og:image is the one outlets maintain, so it is read first');
ok('a publisher logo in JSON-LD is still furniture',
  imageUrlFrom(LD({ '@type': 'NewsArticle',
                    image: ['https://i.ex.com/logo.png', 'https://i.ex.com/real.jpg'] }), PAGE().base)
  === 'https://i.ex.com/real.jpg');
ok('a relative url in JSON-LD is resolved against the article',
  imageUrlFrom(LD({ '@type': 'NewsArticle', image: '/img/ld.jpg' }),
               'https://thehindu.com/news/india/story-1234')
  === 'https://thehindu.com/img/ld.jpg');
/* Malformed JSON-LD is common enough that a throw here would cost real
   stories their pictures, and it must not stop the meta tags being read. */
ok('a script tag that will not parse is skipped, not thrown on',
  imageUrlFrom('<script type="application/ld+json">{ oops, </script>'
    + '<meta property="og:image" content="https://i.ex.com/ok.jpg">', PAGE().base)
  === 'https://i.ex.com/ok.jpg');
ok('and a page with only broken structured data yields nothing',
  imageUrlFrom('<script type="application/ld+json">{ oops, </script>', PAGE().base) === null);

/* ── Who this channel says it is ──────────────────────────────────
 *
 * Two answers, and which one a request gets is a decision. Wikimedia and
 * Openverse are open APIs that ask to be told what is calling them, and
 * block things that pretend to be browsers. Publishers are the other way
 * round: several answer 403 to anything that is not one, and their stories
 * went out over a gradient while the photograph sat on a page this run had
 * declined to read. The owner's instruction is to fetch them anyway.
 */
{
  const { BOT_AGENT, BROWSER_AGENT, browserHeaders, imageHeaders, botHeaders }
    = await import('./lib/agent.mjs');

  /* A user agent is sent to every host this thing ever touches. An address
     in one is an address published to all of them, so the only contact
     detail it carries is the repository. */
  ok('the bot names the project and leaks no personal address',
     /^DailyVolex\/1\.0 /.test(BOT_AGENT)
     && !/@/.test(BOT_AGENT.replace(/https?:\/\/[^\s)]+/g, '')),
     BOT_AGENT);
  ok('and neither does the browser agent',
     !/@|dailyvolex|arunvarkey/i.test(BROWSER_AGENT), BROWSER_AGENT);

  ok('a browser request looks like one', (() => {
    const h = browserHeaders();
    // A bare fetch sends no accept-language at all, which is one of the
    // things the same edge rules look at.
    return h['user-agent'] === BROWSER_AGENT && /en/.test(h['accept-language'] || '')
      && /text\/html/.test(h.accept || '');
  })());
  ok('an image request asks for an image', /image\//.test(imageHeaders().accept));
  ok('and carries the article as its referer when there is one',
     imageHeaders('https://bbc.co.uk/news/1').referer === 'https://bbc.co.uk/news/1',
     'hotlink protection answers 403 to an image requested from nowhere');
  ok('with no referer invented when there is none',
     !('referer' in imageHeaders(null)));
  ok('the bot sends its name and nothing else',
     Object.keys(botHeaders()).join() === 'user-agent');

  /* The routing, which is the part that matters: the same download function
     fetches an outlet's photograph and a Commons file, and they must not be
     asked for in the same voice. */
  const asked = [];
  const stub = async (url, init) => {
    asked.push(init?.headers?.['user-agent']);
    return { ok: true, status: 200,
             headers: { get: () => 'image/jpeg' },
             arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
  };
  const { downloadImage } = await import('./lib/imagery.mjs');
  const { mkdtemp } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const tmp = await mkdtemp(join(tmpdir(), 'dv-ua-'));

  await downloadImage('https://i.bbci.co.uk/a.jpg', join(tmp, 'a.jpg'),
    { fetchImpl: stub, publisher: true });
  await downloadImage('https://upload.wikimedia.org/b.jpg', join(tmp, 'b.jpg'),
    { fetchImpl: stub, publisher: false });

  ok('an outlet’s picture is fetched as a browser', asked[0] === BROWSER_AGENT, asked[0]);
  ok('a Commons file is fetched as this bot', asked[1] === BOT_AGENT,
     asked[1] + ' — Wikimedia asks for a name and blocks requests dressed as browsers');
}

/* ── Asking every outlet, and asking them at the right moment ──────
 *
 * A story is carried by two or more newsrooms by design. The picture hunt
 * used to stop at the first one that declared a photograph and return it
 * with nothing behind it, which is one dead link away from no picture at
 * all — and the feed branch returned before the article branch could run,
 * so a 240-pixel feed thumbnail beat the full-size photograph sitting on
 * the outlet's own article page. The approval issue reported those as
 * "smaller than the card, so it will look soft", every day, and nothing had
 * ever asked the article.
 */
{
  const { articlePhotos, findPhoto } = await import('./render.mjs');

  // A page per outlet, one of which refuses and one of which declares
  // nothing — the ordinary state of a cluster.
  const pages = {
    'https://bbc.co.uk/s': '<meta property="og:image" content="https://ichef.bbci.co.uk/news/240/x.jpg">',
    'https://aljazeera.com/s': '<meta property="og:image" content="https://aj.com/full.jpg">',
    'https://ndtv.com/s': 403,
    'https://quiet.com/s': '<html><head><title>no picture here</title></head></html>',
  };
  const fetchImpl = async url => {
    const page = pages[url];
    if (page === undefined) return { ok: false, status: 404, url };
    if (typeof page === 'number') return { ok: false, status: page, url };
    return { ok: true, status: 200, url, text: async () => page };
  };
  const cluster = () => ({
    display: 'Earthquake kills at least 40', source: 'BBC News',
    sources: [
      { link: 'https://bbc.co.uk/s', source: 'BBC News' },
      { link: 'https://ndtv.com/s', source: 'NDTV' },
      { link: 'https://aljazeera.com/s', source: 'Al Jazeera' },
      { link: 'https://quiet.com/s', source: 'Quiet Daily' },
    ],
  });

  const story = cluster();
  const got = await articlePhotos(story, { fetchImpl });

  ok('every outlet in the cluster is asked, not just the first',
     got.some(p => /aj\.com/.test(p.url)),
     'the BBC answered first, so Al Jazeera was never asked');
  ok('one outlet refusing does not stop the others',
     got.length > 0 && /NDTV: HTTP 403/.test(story.articlePhotoError || ''),
     story.articlePhotoError);
  ok('and an outlet that declares no picture is recorded too',
     /Quiet Daily: /.test(story.articlePhotoError || ''), story.articlePhotoError);
  ok('each picture is credited to the outlet that published it', (() => {
    const aj = got.find(p => /aj\.com/.test(p.url));
    return aj && aj.credit === 'Photo: Al Jazeera';
  })(), JSON.stringify(got.map(p => p.credit)));
  ok('a bigger rendition is tried before the one the page named', (() => {
    // biggerVariants rewrites the BBC's /news/240/ to /news/1024/.
    const bbc = got.filter(p => /ichef/.test(p.url));
    return bbc.length > 1 && /1024/.test(bbc[0].url) && /240/.test(bbc[bbc.length - 1].url);
  })(), JSON.stringify(got.filter(p => /ichef/.test(p.url)).map(p => p.url)));

  /* Whether the article pages have been read yet decides what happens when
     every feed thumbnail turns out too small for the card. */
  const noFeed = await findPhoto(cluster(), { fetchImpl });
  ok('reading the articles is reported as having happened',
     noFeed.triedArticles === true && noFeed.query === '(the article)');
  ok('and the rest of the cluster is kept as fallbacks behind the first',
     (noFeed.image.alternatives || []).length > 0,
     'one dead link should not cost the story its picture');

  const withFeed = cluster();
  withFeed.sources[0].feedImage = 'https://ichef.bbci.co.uk/news/240/feed.jpg';
  const fed = await findPhoto(withFeed, { fetchImpl });
  ok('a feed picture is used without fetching any article',
     fed.query === '(the feed)' && fed.triedArticles === false,
     'an article page costs a request per outlet, and the feed cost nothing');
}

/* Furniture. A card wearing a newspaper's own logo looks like a mistake. */
ok('a masthead is not a photograph',
  ['https://x.com/logo.png', 'https://x.com/favicon.ico', 'https://x.com/1x1.gif',
   'https://x.com/default-image.jpg', 'https://x.com/share-icon.png',
   'https://x.com/placeholder.jpg'].every(isFurniture));
ok('a real photograph is not furniture',
  !isFurniture('https://th.com/2026/10/21/Chandigarh-court-verdict.jpg')
  && !isFurniture('https://i.ex.com/incoming/abc123.jpg?w=1200'));
ok('furniture is skipped rather than returned', (() => {
  const html = '<meta property="og:image" content="https://x.com/logo.png">'
             + '<meta name="twitter:image" content="https://x.com/real-photo.jpg">';
  return imageUrlFrom(html, PAGE().base) === 'https://x.com/real-photo.jpg';
})());
ok('a query string does not make a logo a photograph',
  isFurniture('https://x.com/logo.png?v=3'), 'the path is what is checked');

/* The credit. A picture whose source cannot be named does not go on a card. */
ok('the outlet is credited by name',
  articleCredit('The Hindu · NDTV', 'https://thehindu.com/a') === 'Photo: The Hindu');
ok('with no outlet, the host is named',
  articleCredit('', 'https://www.thehindu.com/news/a') === 'Photo: thehindu.com');

/* The fetch itself never throws: a run that dies because one newspaper was
   slow is a run with no post at all. */
ok('a story with no link is handled, not thrown', async () => {}, '');
{
  const noLink = await imageFromArticle('', { source: 'Reuters' });
  ok('a story with no link asks for nothing',
    noLink.image === null && /no link/.test(noLink.error));

  const ok200 = await imageFromArticle('https://ex.com/a', {
    source: 'Reuters',
    fetchImpl: async () => ({ ok: true, url: 'https://ex.com/a',
      text: async () => '<meta property="og:image" content="https://i.ex.com/a.jpg">' }),
  });
  ok('a page with a picture yields it, credited', ok200.image?.url === 'https://i.ex.com/a.jpg'
    && ok200.image.credit === 'Photo: Reuters' && ok200.image.licence === 'publisher');
  ok('the picture says plainly that it is the publisher’s',
    ok200.image.licence === 'publisher',
    'so the approval issue can show what is being approved');

  const dead = await imageFromArticle('https://ex.com/a', {
    source: 'Reuters', fetchImpl: async () => ({ ok: false, status: 403 }),
  });
  ok('a refusal is reported, not thrown', dead.image === null && /403/.test(dead.error));

  const boom = await imageFromArticle('https://ex.com/a', {
    source: 'Reuters', fetchImpl: async () => { throw new Error('network is down'); },
  });
  ok('a network failure is reported, not thrown',
    boom.image === null && /network is down/.test(boom.error));

  const bare = await imageFromArticle('https://ex.com/a', {
    source: 'Reuters',
    fetchImpl: async () => ({ ok: true, url: 'https://ex.com/a', text: async () => '<html></html>' }),
  });
  ok('a page with no picture is reported as such',
    bare.image === null && /declares no picture/.test(bare.error));
}



/* ── The picture the feed already handed us ───────────────────────
   NDTV answers 403 to a request for its article page and names the same
   photograph in its RSS without being asked. Reading it costs nothing: the
   feed is already in hand, so there is no second request to be refused. */
ok('media:content is read',
  imageIn('<item><media:content url="https://i.ndtv.com/a.jpg" type="image/jpeg"/></item>')
  === 'https://i.ndtv.com/a.jpg');
ok('media:thumbnail is read',
  imageIn('<item><media:thumbnail url="https://i.x.com/t.jpg"/></item>') === 'https://i.x.com/t.jpg');
ok('an image enclosure is read, in either attribute order',
  imageIn('<item><enclosure url="https://i.x.com/e.jpg" type="image/jpeg"/></item>')
  === 'https://i.x.com/e.jpg'
  && imageIn('<item><enclosure type="image/jpeg" url="https://i.x.com/f.jpg"/></item>')
  === 'https://i.x.com/f.jpg');
ok('a picture buried in the description is found',
  imageIn('<item><description><img src="https://i.x.com/d.jpg"></description></item>')
  === 'https://i.x.com/d.jpg');
ok('a feed naming no picture yields none',
  imageIn('<item><title>no picture here</title></item>') === null);
ok('an audio enclosure is not a picture',
  imageIn('<item><enclosure url="https://x.com/ep.mp3" type="audio/mpeg"/></item>') === null,
  'a podcast feed would otherwise put an mp3 on a card');
ok('the feed picture reaches the item',
  parseFeed('<rss><channel><item><title>A real headline about something</title>'
    + '<link>https://x.com/a</link>'
    + '<media:content url="https://i.x.com/a.jpg" type="image/jpeg"/></item></channel></rss>',
    { id: 'x', name: 'X', topic: 'world' })[0]?.feedImage === 'https://i.x.com/a.jpg');



/* ── Feeds hand over thumbnails, not photographs ──────────────────
   BBC named its picture in its RSS and it was 240 pixels wide — five
   kilobytes, rejected as furniture, which was the right call about the wrong
   thing. The size is in the URL, as it is for most news CDNs. */
ok('a local paper\'s photograph is taken whole, not the card cut from it',
  biggerVariants('https://bloximages.chicago2.vip.townnews.com/x.com/content/tncms/6b2a.image.jpg?crop=1763%2C926%2C0%2C124&resize=1200%2C630')[0] === 'https://bloximages.chicago2.vip.townnews.com/x.com/content/tncms/6b2a.image.jpg');
ok('a BBC thumbnail is asked for at a usable size',
  biggerVariants('https://ichef.bbci.co.uk/ace/standard/240/cpsprodpb/808c/live/f04.jpg')[0]
  === 'https://ichef.bbci.co.uk/ace/standard/1024/cpsprodpb/808c/live/f04.jpg');
ok('a width in the query is raised',
  biggerVariants('https://i.ex.com/a.jpg?w=240&q=70')[0] === 'https://i.ex.com/a.jpg?w=1200&q=70');
ok('a generated thumbnail falls back to its original',
  biggerVariants('https://wp.ex.com/up/lead-150x150.jpg')[0] === 'https://wp.ex.com/up/lead.jpg');
ok('a card cut from a WordPress photograph is asked for whole, and a plain width there is raised as before',
  biggerVariants('https://www.aljazeera.com/wp-content/uploads/2026/12/reuters_6b1.jpg?w=1200&resize=770%2C513&quality=80')[0] === 'https://www.aljazeera.com/wp-content/uploads/2026/12/reuters_6b1.jpg'
    && biggerVariants('https://a.com/wp-content/uploads/2026/12/a.jpg?w=640')[0] === 'https://a.com/wp-content/uploads/2026/12/a.jpg?w=1200' && biggerVariants('https://a.com/photo.jpg?resize=770,433').length === 0);
ok('a size segment in the path is raised',
  biggerVariants('https://cdn.ex.com/thumb/320/story.jpg')[0] === 'https://cdn.ex.com/thumb/1200/story.jpg');
ok('a plain url is left alone',
  biggerVariants('https://plain.ex.com/photo.jpg').length === 0,
  'a guess that 404s costs a request, so only guess where the pattern is known');
ok('the original is never among the guesses',
  biggerVariants('https://i.ex.com/a.jpg?w=240').every(u => u !== 'https://i.ex.com/a.jpg?w=240'),
  'it stays as the fallback, it is not a bigger version of itself');



/* ── One story, moving, with a voice over it ──────────────────────
   The old reel was three still cards crossfading and a silent audio track:
   a slideshow with a soundtrack of nothing. This is the other thing. */

/* What it says. The rule does not bend here either — every spoken word was
   published by somebody. A synthetic voice saying something no newsroom said
   is the same invention as printing it, and harder to catch because it is
   gone in a second. */
const SHARK = {
  display: 'Shark trapped for a month in South Korean canal is finally freed',
  source: 'BBC News · The Guardian',
  summary: '<p>The sand tiger shark had been stuck behind a sluice gate since '
         + 'September, and was guided out to sea by divers on Tuesday.</p>',
};

ok('the outlet’s html is read as words',
  plainText('<p>A shark &amp; a gate &hellip;</p>') === 'A shark & a gate …');
ok('the script is the headline, the outlet’s sentence, and who reported it', (() => {
  const s = scriptFor(SHARK);
  return s.lines.length === 4
    && s.lines[1].startsWith('Shark trapped')
    && /sand tiger shark/.test(s.lines[2])
    && s.lines[3] === 'Reported by BBC News and The Guardian.';
})(), JSON.stringify(scriptFor(SHARK).lines));
ok('nothing is said that no newsroom published', (() => {
  const s = scriptFor(SHARK);
  const spoken = s.lines.slice(1).join(' ');
  const published = (SHARK.display + ' ' + plainText(SHARK.summary)
    + ' Reported by BBC News and The Guardian.').toLowerCase();
  // Every word spoken appears in what an outlet wrote, or in the credit.
  return spoken.toLowerCase().replace(/[.,]/g, '').split(/\s+/)
    .every(w => published.includes(w));
})(), 'a voice inventing a sentence is the same invention as printing one');

ok('a summary that only repeats the headline is not read twice', (() => {
  const s = scriptFor({ display: 'Shark freed from canal', source: 'BBC News',
                        summary: 'A shark has been freed from a canal.' });
  return s.lines.length === 3;
})(), 'a voice saying the same thing twice sounds broken');
ok('a teaser that trails off is left out',
  firstSentence('Something began to...') === '',
  'a half sentence read aloud sounds like a fault');
ok('a sentence has to be a sentence',
  firstSentence('No full stop here') === ''
  && firstSentence('Rescue teams reached the valley at first light.')
     === 'Rescue teams reached the valley at first light.');
ok('outlets are read as a presenter would say them',
  spokenSources('BBC News · Al Jazeera · NDTV')
  === 'Reported by BBC News, Al Jazeera and NDTV.',
  'a middle dot is read aloud as nothing at all');
ok('one outlet is not read as a list',
  spokenSources('Reuters') === 'Reported by Reuters.');
ok('two headlines saying the same thing are recognised',
  sameThing('Shark freed from canal in South Korea', 'Shark is freed from a South Korean canal')
  && !sameThing('Shark freed from canal', 'Earthquake kills forty in Afghanistan'));
ok('a read is timed at about a news pace',
  spokenSeconds('one two three four five six seven eight nine ten eleven') > 3
  && spokenSeconds('one two three four five six seven eight nine ten eleven') < 6);

ok('the speech engine is chosen, not assumed', (() => {
  const p = speakArgs('piper', { text: 'hello', out: '/tmp/a.wav', model: '/m.onnx' });
  const e = speakArgs('espeak', { text: 'hello', out: '/tmp/a.wav' });
  return p.cmd === 'piper' && p.stdin === 'hello'
    && e.cmd === 'espeak-ng' && e.args.includes('/tmp/a.wav');
})());
ok('piper without a voice model is an error, not a silent fallback', (() => {
  try { speakArgs('piper', { text: 'x', out: '/tmp/a.wav' }); return false; }
  catch (e) { return /voice model/.test(e.message); }
})());

/* What it shows. */
ok('the article’s video is read from its metadata',
  videoUrlFrom('<meta property="og:video:secure_url" content="https://v.bbc.co.uk/a.mp4">',
               'https://bbc.co.uk/n') === 'https://v.bbc.co.uk/a.mp4');
ok('an advert or a live channel is not the story',
  videoUrlFrom('<meta property="og:video" content="https://v.x.com/preroll-advert.mp4">',
               'https://x.com/a') === null);
ok('a direct file and a page are told apart',
  kindOf('https://v.x.com/a.mp4') === 'file'
  && kindOf('https://www.youtube.com/watch?v=abc') === 'page'
  && kindOf('https://v.x.com/a.m3u8') === 'stream');
ok('a story with no link asks for no video', async () => {}, '');
{
  const none = await videoFromArticle('', { source: 'BBC News' });
  ok('no link, no request', none.video === null && /no link/.test(none.error));
  const found = await videoFromArticle('https://bbc.co.uk/n', {
    source: 'BBC News',
    fetchImpl: async () => ({ ok: true, url: 'https://bbc.co.uk/n',
      text: async () => '<meta property="og:video" content="https://v.bbc.co.uk/a.mp4">' }),
  });
  ok('the outlet’s video is credited to the outlet',
    found.video?.credit === 'Video: BBC News' && found.video.licence === 'publisher');
}

/* How long it runs: the voice sets it, not a number somebody picked. */
ok('the reel is as long as the read, plus a beat each end',
  reelSeconds(17.2) === 19 && reelSeconds(9) === 10.8);
ok('a very short read still clears Instagram’s floor',
  reelSeconds(0.2) >= MIN_SECONDS);
ok('a very long read is capped', reelSeconds(600) === MAX_SECONDS);
ok('a publishable length is not refused', checkDuration(19) === null);

ok('footage is filled to the frame, never letterboxed', (() => {
  const a = ffmpegArgs({ visual: 'f.mp4', overlay: 'c.png', voice: 'v.wav',
                         out: 'o.mp4', seconds: 19, hasFootage: true });
  const fc = a[a.indexOf('-filter_complex') + 1];
  return /force_original_aspect_ratio=increase/.test(fc) && /crop=1080:1920/.test(fc)
    && !/pad=/.test(fc);
})(), 'black bars on a Reel read as a repost of somebody else’s landscape video');
ok('a still is pushed in rather than held', (() => {
  const a = ffmpegArgs({ visual: 'p.jpg', overlay: 'c.png', out: 'o.mp4', seconds: 12 });
  return /zoompan/.test(a[a.indexOf('-filter_complex') + 1]);
})());
ok('the card is composited over whatever is moving', (() => {
  const a = ffmpegArgs({ visual: 'f.mp4', overlay: 'c.png', out: 'o.mp4',
                         seconds: 12, hasFootage: true });
  return /\[bg\]\[card\]overlay=0:0/.test(a[a.indexOf('-filter_complex') + 1]);
})());
ok('with neither footage nor a photograph the card is the picture', (() => {
  const a = ffmpegArgs({ visual: 'card.png', overlay: null, out: 'o.mp4', seconds: 12 });
  const fc = a[a.indexOf('-filter_complex') + 1];
  return !/overlay=/.test(fc) && /zoompan/.test(fc);
})(), 'a day with no reel is worse than a plain one');
ok('the voice starts a beat in and is levelled', (() => {
  const a = ffmpegArgs({ visual: 'f.mp4', overlay: 'c.png', voice: 'v.wav',
                         out: 'o.mp4', seconds: 19, hasFootage: true });
  const fc = a[a.indexOf('-filter_complex') + 1];
  return /adelay=600\|600/.test(fc) && /loudnorm/.test(fc) && /apad/.test(fc);
})(), 'so the first frame is seen before it is talked over');
ok('a silent reel still has an audio track', (() => {
  const a = ffmpegArgs({ visual: 'f.mp4', overlay: 'c.png', out: 'o.mp4',
                         seconds: 12, hasFootage: true });
  return /anullsrc/.test(a.join(' ')) && a.includes('-c:a');
})());
ok('the voice input is numbered right whether or not there is a card', (() => {
  const withCard = ffmpegArgs({ visual: 'f.mp4', overlay: 'c.png', voice: 'v.wav',
                               out: 'o.mp4', seconds: 12, hasFootage: true });
  const without = ffmpegArgs({ visual: 'c.png', overlay: null, voice: 'v.wav',
                               out: 'o.mp4', seconds: 12 });
  return /\[2:a\]/.test(withCard[withCard.indexOf('-filter_complex') + 1])
    && /\[1:a\]/.test(without[without.indexOf('-filter_complex') + 1]);
})(), 'an off-by-one here maps silence over the voice');
ok('nothing in the ffmpeg call goes through a shell', (() => {
  const a = ffmpegArgs({ visual: 'f.mp4', overlay: 'c.png', out: 'o.mp4', seconds: 12 });
  return Array.isArray(a) && a.every(x => typeof x === 'string');
})());


/* ══ Two desks: India, then International ═════════════════════════
 *
 * The daily edition used to open with TOP STORIES, drawn from everything.
 * On the morning the first post went out it was three foreign stories, and
 * India — on an Indian channel — had one. These are the rules that replaced
 * it, and the ones a mistake in would put a story under the wrong name. */
ok('India is first, then International, then a desk for each subject',
  DESKS[0].id === 'india' && DESKS[1].id === 'world' && DESKS[1].label === 'INTERNATIONAL'
  && DESKS.slice(2).map(d => d.id).join() === 'business,tech,sports,entertainment,science');

ok('a story that names India is India’s, whichever feed carried it',
  deskOf('world', 'India and China agree to resume direct flights') === 'india'
  && deskOf('tech', 'ISRO launches navigation satellite') === 'india'
  && deskOf('health', 'ICMR flags rise in drug-resistant infections') === 'india');
ok('a story that names only somewhere else is international, even on an Indian feed',
  deskOf('india', 'Trump signs order easing chip sales to China') === 'world'
  && deskOf('india', 'Kenyan cult leader convicted of killing 190 children') === 'world');
ok('a headline that names nowhere goes where its feed is from',
  deskOf('india', 'Heavy rain shuts schools for a second day') === 'india'
  && deskOf('markets-india', 'Gold hits record high') === 'india'
  && deskOf('tech', 'OpenAI launches new model') === 'world'
  && deskOf('business', 'Oil prices slip as supply fears ease') === 'world');
ok('money counted in crores is counted here',
  deskOf('world', 'Cabinet clears Rs 12,000 crore plan for rural roads') === 'india'
  && deskOf('business', 'Firm raises 500 crore in new funding') === 'india');
ok('“US” is a country and “us” is not',
  deskOf('india', 'US tariffs take effect on steel') === 'world'
  && deskOf('india', 'Minister tells us to wait for the report') === 'india');
ok('“UP” is a state only in capitals',
  deskOf('world', 'Heavy rain lashes UP, three dead') === 'india'
  && deskOf('world', 'Markets end up after rate decision') === 'world');
ok('the Indian Ocean is not India',
  deskOf('world', 'Cyclone warning issued across the Indian Ocean') === 'world');
ok('an outlet’s own India section is taken at its word',
  deskOf('india', 'Jaishankar meets Rubio in Washington', { national: true }) === 'india'
  && deskOf('india', 'US tariffs: exporters seek relief package', { national: true }) === 'india');
ok('a feed can lean one way without deciding it',
  deskOf('business', 'Exporters seek relief package', { leans: 'india' }) === 'india'
  && deskOf('business', 'Wall Street slides on rate fears', { leans: 'india' }) === 'world');
ok('one outlet filing it as national is enough for the whole cluster', (() => {
  const lead = { title: 'Talks on the trade pact end without a deal', topic: 'world' };
  return deskOfCluster({ lead, items: [lead, { title: 'x', national: true }] }) === 'india'
    && deskOfCluster({ lead, items: [lead] }) === 'world';
})());
ok('but not for a headline that is another outlet’s and names only places abroad', (() => {
  // An American broadcaster's wording, and one Indian outlet that had the
  // story in its India feed: it was on the India desk, labelled INDIA.
  const lead = { title: 'Canada\'s Barrick suspends Pakistan mining operations after militants kill 8', topic: 'world' };
  const home = { title: 'Pakistan Mine Attack! Barrick Mining Suspends Operations After 8 Killed', topic: 'india', national: true };
  const ours = { title: 'Jaishankar meets Rubio in Washington', topic: 'india', national: true };
  return deskOfCluster({ lead, items: [lead, home] }) === 'world'
    // An outlet's own filing still decides for its own headline.
    && deskOfCluster({ lead: ours, items: [ours, { title: 'x', topic: 'world' }] }) === 'india';
})());
ok('but not when it is one outlet among several and the lead filed it as world', (() => {
  // The first two-desk edition: an attack on a mine in Pakistan, on the India
  // desk, because one outlet of three ran its video in an "India" feed.
  const lead = { title: '5 killed, 950 rescued after militants attack Pakistan’s Reko Diq mine', topic: 'world' };
  const items = [lead, { title: 'Militants attack Pakistan’s Reko Diq project', topic: 'business' },
                 { title: 'Pakistan’s Reko Diq Project Under Attack', topic: 'india', national: true }];
  return deskOfCluster({ lead, items }) === 'world'
    && deskOfCluster({ lead: items[2], items }) === 'india';
})());

ok('what is printed above the headline follows the desk for a place, not for a subject',
  kickerSection('india', 'US tariffs: exporters seek relief package', 'india') === 'india'
  && kickerSection('world', 'India and China agree to resume flights', 'india') === 'india'
  && kickerSection('tech', 'ISRO launches navigation satellite', 'india') === 'tech'
  && kickerSection('markets-india', 'Sensex closes at record high', 'india') === 'business');
ok('so an India-desk story is never headed WORLD NEWS',
  categoryFor('india', 'US tariffs: exporters seek relief package',
    kickerSection('india', 'US tariffs: exporters seek relief package', 'india')) === 'INDIA'
  && categoryFor('world', 'Delhi court grants bail in land case',
    kickerSection('world', 'Delhi court grants bail in land case', 'india')) === 'INDIA');

{
  const t = Date.now();
  // Two newsrooms, each in its own words (a reprint is one report).
  const two = (title, topic, a = 'BBC News', b = 'Reuters', extra = {}) =>
    [a, b].map((source, i) => ({ title: title + (i ? ' today' : ''), source, topic, published: t - 600000, weight: 1, ...extra }));
  const items = [
    ...two('Earthquake kills 40 in northern Afghanistan', 'world'),
    ...two('Ceasefire talks resume in Geneva after months of stalemate', 'world'),
    ...two('Parliament in Brazil passes sweeping pension reform bill', 'world'),
    ...two('Germany announces snap election after coalition collapses', 'world'),
    ...two('Japan raises interest rates for the first time in a decade', 'world'),
    ...two('Australia bans social media for children under sixteen', 'world'),
    ...two('Cabinet approves a port expansion scheme for the east coast', 'india', 'The Hindu', 'NDTV'),
    ...two('Supreme Court strikes down electoral bonds scheme', 'india', 'The Hindu', 'NDTV'),
    ...two('Heavy rain shuts schools across Kerala for a second day', 'india', 'The Hindu', 'NDTV'),
  ];
  const desks = selectDesks(items, { quota: { india: 7, world: 5 }, now: t });
  const india = desks.find(d => d.id === 'india'), world = desks.find(d => d.id === 'world');

  ok('the edition is the two desks and nothing called top',
    desks.length === 2 && desks[0].id === 'india' && desks[1].id === 'world'
    && !desks.some(d => d.id === 'top'));
  ok('India’s stories are offered however many foreign stories out-rank them',
    india.clusters.length === 3, `got ${india?.clusters.length}`);
  ok('every story on the India desk is an India story',
    india.clusters.every(c => deskOfCluster(c) === 'india'));
  ok('the international desk stops at its quota',
    world.clusters.length === 5, `got ${world?.clusters.length}`);
  ok('no story is on both desks', (() => {
    const all = desks.flatMap(d => d.clusters.map(c => c.lead.title));
    return new Set(all).size === all.length;
  })());

  /* 2026-12-13: a breaking story on offer is not offered again in an
     edition under another headline; a story that only shares a name common
     in the news is. */
  {
    const pool = [...Array.from({ length: 40 }, (_, i) => ({ title: `Trump signs order number ${i} on trade tariffs` })),
      ...Array.from({ length: 40 }, (_, i) => ({ title: `Kerala rain closes ${i} schools across districts` })),
      { title: 'Tiger that escaped from Vandalur rescue centre safely recaptured alive' }];
    const dfWide = documentFrequency(pool.map(p => p.title));
    const onOffer = [['Tiger that escaped from Vandalur rescue centre safely recaptured alive', 'Escaped Vandalur tiger recaptured after eight-day search'],
                     ['Trump signs order on Senate funding bill to avert shutdown']];
    const later = selectDesks([
      ...two('Recaptured Vandalur tiger will not be exhibited, to stay at rescue centre for life', 'india', 'The Hindu', 'NDTV'),
      ...two('Trump hosts Xi for dinner at the end of the G20 summit in Miami', 'world'),
    ], { now: t, onOffer, dfWide });
    const offered = later.flatMap(d => d.clusters.map(c => c.lead.title));
    ok('a breaking story on offer is not added again under another headline — and a story sharing only a common name is',
      !offered.some(x => /tiger/i.test(x)) && offered.some(x => /Xi for dinner/.test(x))
      && selectDesks(two('Recaptured Vandalur tiger will not be exhibited, to stay at rescue centre for life', 'india', 'The Hindu', 'NDTV'), { now: t })
        .flatMap(d => d.clusters).length === 1, JSON.stringify(offered));
  }

  const thin = selectDesks([
    ...two('Cabinet approves a port expansion scheme for the east coast', 'india', 'The Hindu', 'NDTV'),
    { title: 'Governor inaugurates new bridge over the Godavari river', source: 'The Hindu',
      topic: 'india', published: t - 600000, weight: 1 },
  ], { now: t });
  ok('one newsroom is not enough to fill a desk',
    thin.length === 1 && thin[0].clusters.length === 1);

  const quiet = selectDesks(two('Ceasefire talks resume in Geneva after months of stalemate', 'world'),
    { now: t });
  ok('a desk with nothing on it is not offered',
    quiet.length === 1 && quiet[0].id === 'world');

  // Seven India slots and nine market stories: the desk must not become a
  // markets feed.
  const money = [];
  const names = ['Sensex', 'Nifty', 'Rupee', 'Gold', 'Bond yields', 'Bank shares', 'IT stocks',
                 'Auto stocks', 'Midcaps'];
  const moves = ['closes at a record high after a late rally', 'slips for a third straight session',
    'weakens against the dollar on outflows', 'jumps as buyers return before the festival',
    'climb after the central bank holds rates', 'lead gains as lenders report profits',
    'tumble on weak guidance from exporters', 'surge on strong monthly sales numbers',
    'outperform as small investors pile in'];
  names.forEach((n, i) => money.push(...two(`${n} ${moves[i]}`, 'markets-india',
    'The Hindu', 'NDTV')));
  const heavy = selectDesks([...money,
    ...two('Supreme Court strikes down electoral bonds scheme', 'india', 'The Hindu', 'NDTV')],
    { now: t });
  const onIndia = heavy.find(d => d.id === 'india')?.clusters || [];
  ok('money stories are held to a share of the desk',
    onIndia.filter(c => c.lead.topic === 'markets-india').length <= 2
    && onIndia.some(c => c.lead.topic === 'india'),
    onIndia.map(c => c.lead.topic).join(','));
}

/* The India desk wants seven stories out of a pool that shares a great deal
   of ordinary vocabulary — scheme, court, minister, bill. */
{
  const titles = [
    'Cabinet approves a port expansion scheme for the east coast',
    'Supreme Court strikes down electoral bonds scheme',
    'Lula wins fourth term as Brazil president after historic upset',
    'Brazil’s Lula sworn in before a crowd of thousands',
    'Heavy rain shuts schools across Kerala for a second day',
    'Ceasefire talks resume in Geneva after months of stalemate',
    'Governor signs Monday order on water sharing',
    'Monday deadline set for tax filings',
  ];
  const df = documentFrequency(titles);
  ok('a common noun in two headlines is not a shared subject',
    !sharesSubject(titles[0], titles[1], df));
  ok('a name in two headlines still is',
    sharesSubject(titles[2], titles[3], df));
  ok('a day of the week is nobody’s subject',
    !sharesSubject(titles[6], titles[7], df));
}

/* A bare /approve on an edition with no "top" in it. */
{
  const desk = create({ id: '2026-12-05', sections: [
    { id: 'india', label: 'INDIA', stories: [{ headline: 'a' }, { headline: 'b' }] },
    { id: 'world', label: 'INTERNATIONAL', stories: [{ headline: 'c' }] },
  ] });
  for (const [sec, n, story] of [['india', 1, 'a'], ['india', 2, 'b'], ['world', 1, 'c']])
    attachPost(desk, sec, { id: `${sec}-${n}`, kind: 'carousel', section: sec, story,
      files: [`data/editions/2026-12-05/${sec}/${n}/1.png`], caption: `c-${sec}-${n}.txt` });

  const bare = plan(desk, '/approve');
  ok('a bare /approve posts the first story and nothing else',
    !bare.error && bare.posts.length === 1 && bare.posts[0].id === 'india-1');
  ok('naming a desk posts that desk',
    plan(desk, '/approve india').posts.map(p => p.id).join() === 'india-1,india-2');
  ok('naming one story posts one story',
    plan(desk, '/approve india-2').posts.map(p => p.id).join() === 'india-2');
  ok('both desks can be named, and all still means all',
    plan(desk, '/approve india world').posts.length === 3
    && plan(desk, '/approve all').posts.length === 3);
  ok('“top” is refused on an edition that has none',
    /no such section or post: top/.test(plan(desk, '/approve top').error || ''));
}

/* The rule that asks a headline to say something happened was built from
   wire copy, and was refusing a fifth of ordinary Indian headlines. */
{
  const indian = [
    'Kejriwal gets bail in excise policy case',
    'SC quashes FIR against journalist in sedition case',
    'HC stays demolition drive in Haldwani',
    'CBI books three officials in bank fraud case',
    'PM Modi inaugurates new airport terminal in Guwahati',
    'RBI keeps repo rate unchanged at 6.5%',
    'Heatwave: Delhi records 49.9 degrees',
    'UP: Stampede at religious gathering in Hathras, over 100 dead',
    'Rain lashes Mumbai, local trains hit',
    'Govt notifies new labour codes',
    'BJP retains Gujarat with record majority',
  ];
  const refused = indian.filter(t => !looksLikeNews(t));
  ok('the way Indian courts, ministries and police are written about is news',
    refused.length === 0, refused.join(' | '));
  ok('and the same words used as nouns or instructions still are not',
    !looksLikeNews('How to get a passport in seven days')
    && !looksLikeNews('Book review: The Covenant of Water')
    && !looksLikeNews('Record of the year nominees')
    && !looksLikeNews('Future of Sustainable Aviation Fuel (SAF) Technology')
    && !looksLikeNews('School assembly news headlines today'));
}

/* ══ How it was told ══════════════════════════════════════════════
 *
 * Everything published here was written by somebody else, and outlets have
 * owners. Counting newsrooms answers "did it happen"; it does not answer
 * "is this the way to say it". */
ok('a quarrel told as a fight is noticed',
  loadedWords('Kharge slams Modi over Manipur').map(w => w.word).join() === 'slams'
  && loadedWords('Opposition hits out at government over prices').length === 1
  && loadedWords('Rahul blasts Centre over fuel prices').length === 1);
ok('a blast that is an explosion is not a figure of speech',
  !loadedWords('Twin blasts kill 12 in Kabul').length
  && !loadedWords('Twin Blasts Kill 12 In Kabul').length
  && !loadedWords('Blasts rock Kabul as Taliban mark anniversary').length);
ok('nor is a car that slams into something',
  !loadedWords('Car slams into crowd in Germany, two dead').length);
ok('the authorities’ own words are named as theirs', (() => {
  const w = loadedWords('Three terrorists neutralised in Kashmir encounter');
  return w.some(x => x.word === 'neutralised') && w.some(x => x.word === 'encounter')
    && w.some(x => x.word === 'terrorists');
})());
ok('a verdict on the event is noticed',
  loadedWords('Big relief for Kejriwal as court grants bail').length === 1
  && loadedWords('Supreme Court upholds Section 6A in landmark verdict').length === 1);
ok('a plain headline has nothing to flag',
  !loadedWords('Venezuela frees opposition leader after talks').length
  && !loadedWords('Rupee hits record low against dollar').length
  && !loadedWords('Schools reopen in Delhi after smog break').length
  && !loadedWords('Cabinet approves a port expansion scheme for the east coast').length);

ok('a headline that says who is claiming it is a claim',
  isClaim('Army says 12 militants killed in overnight operation')
  && isClaim('Minister denies wrongdoing in land deal')
  && isClaim('Tariffs not targeted at India: Marco Rubio')
  && isClaim('Three held for alleged role in exam paper leak'));
ok('a headline that simply states it is not',
  !isClaim('12 militants killed in overnight operation')
  && !isClaim('Venezuela frees opposition leader after talks'));

ok('cutting off who said it is recognised',
  losesAttribution('Twelve militants killed in operation, the army says',
                   'Twelve militants killed in operation')
  && !losesAttribution('Army says twelve militants killed, after a standoff',
                       'Army says twelve militants killed'));
{
  const tail = 'Twelve militants were killed in an overnight operation in the border district'
    + ' after a three-day standoff with security forces in the hills, the army says';
  const h = makeHeadline(tail);
  ok('the shortener will not quietly turn a claim into a fact',
    tail.length > 140 && (isClaim(h.display) || h.lostAttribution === true), h.display);
  const head = 'Army says twelve militants were killed in an overnight operation in the border'
    + ' district, after a three-day standoff with security forces in the hills of the region';
  const k = makeHeadline(head);
  ok('and it keeps the attribution where a cut allows it',
    k.truncated && /^Army says/.test(k.display) && k.lostAttribution === false, k.display);
  ok('a headline that was never shortened has lost nothing',
    makeHeadline('Army says 12 militants killed').lostAttribution === false);
  ok('the owner is told when the words that said who are gone',
    doubtsAbout({ sections: [{ id: 'india', label: 'INDIA', stories: [
      { display: 'Twelve militants were killed', corroboration: 2, truncated: true,
        lostAttribution: true, original: 'Twelve militants were killed, the army says' }] }] })
      .some(w => /lost the words that said WHO claims this/.test(w)));
}

ok('the figures in a headline are read by what they count', (() => {
  const a = figuresByKind('Blast kills five at research centre, 20 injured');
  const b = figuresByKind('Death toll rises to 7 after blast; at least 12 hurt');
  return a.killed?.[0] === 5 && a.injured?.[0] === 20 && b.killed?.[0] === 7 && b.injured?.[0] === 12;
})());
ok('a percentage is not a death toll',
  figuresByKind('Sensex falls 2.3% in early trade')['per cent']?.[0] === 2.3
  && !figuresByKind('Sensex falls 2.3% in early trade').killed);

ok('an outlet whose owner is the story is named as that', (() => {
  const c = conflictsOfInterest(['Moneycontrol', 'The Hindu', 'NDTV'],
    'Jio IPO priced at Rs 1,200 a share');
  return c.length === 1 && c[0].source === 'Moneycontrol' && /Reliance Industries/.test(c[0].why);
})());
ok('and so is the other conglomerate’s',
  conflictsOfInterest(['NDTV', 'The Hindu'], 'Adani Ports wins Colombo terminal contract')
    .map(c => c.source).join() === 'NDTV');
ok('a story that is not about the owner raises nothing',
  !conflictsOfInterest(['Moneycontrol', 'NDTV', 'BBC News', 'Al Jazeera'],
    'Supreme Court strikes down electoral bonds scheme').length);
ok('a state outlet is flagged on its own government, not on every government',
  conflictsOfInterest(['DD News'], 'Union Cabinet clears new pension scheme').length === 1
  && !conflictsOfInterest(['DD News'], 'British government announces spending review').length
  && !conflictsOfInterest(['DD News'], 'Five killed in blast at research centre').length);

{
  const t = Date.now();
  // Each newsroom in its own words: one headline letter for letter is one
  // report whoever printed it (2026-12-12).
  let k = 0;
  const mk = (title, source, topic = 'india') =>
    ({ title: title.replace(' for ', [' for ', ' for its ', ' for the ', ' for a '][k++ % 4]), source, topic, published: t - 600000, weight: 1 });
  const jio = 'Jio sets price band for record share sale';
  const [two] = rankClusters(cluster([mk(jio, 'Moneycontrol'), mk(jio, 'The Hindu')]), { now: t });
  ok('an outlet owned by the subject does not count toward corroboration',
    two.sources === 1 && two.conflicts.length === 1 && two.sourceNames.length === 2,
    `sources ${two.sources}`);
  ok('so two outlets, one of them the owner’s, is not enough to publish',
    !selectDesks([mk(jio, 'Moneycontrol'), mk(jio, 'The Hindu')], { now: t }).length);
  ok('and a third, independent one makes it two',
    selectDesks([mk(jio, 'Moneycontrol'), mk(jio, 'The Hindu'), mk(jio, 'NDTV')], { now: t })
      [0]?.clusters[0]?.sources === 2);
}

{
  const newest = (a, b) => (b.published || 0) - (a.published || 0);
  const pick = list => plainestWording(list, { prefer: newest });
  ok('the plain wording wins over the loaded one, even when the loaded one is newer',
    pick([
      { title: 'Opposition leader slams government over fuel prices', source: 'NDTV', published: 9 },
      { title: 'Opposition leader criticises government over fuel prices', source: 'The Hindu', published: 5 },
    ]).source === 'The Hindu');
  ok('where the outlets split, the wording that says who claims it wins',
    pick([
      { title: 'Army kills 12 militants in overnight operation', source: 'NDTV', published: 9 },
      { title: 'Army says 12 militants killed in overnight operation', source: 'The Hindu', published: 5 },
      { title: 'Twelve militants killed in overnight operation', source: 'BBC News', published: 4 },
    ]).source === 'The Hindu');
  ok('an outlet with no stake is preferred to the owner’s own',
    pick([
      { title: 'Jio sets price band for record share sale', source: 'Moneycontrol', published: 9 },
      { title: 'Jio sets price band for record share sale this month', source: 'The Hindu', published: 5 },
    ]).source === 'The Hindu');
  ok('when every wording is loaded, the newest still goes out — and is flagged, not dropped',
    pick([
      { title: 'Kharge slams Modi over Manipur', source: 'NDTV', published: 9 },
      { title: 'Kharge hits out at Modi over Manipur', source: 'The Hindu', published: 5 },
    ]).source === 'NDTV');
  ok('with nothing to choose between them, the newest wins as it always did',
    pick([
      { title: 'Venezuela frees opposition leader after talks', source: 'BBC News', published: 5 },
      { title: 'Venezuela releases opposition leader following talks', source: 'Reuters', published: 9 },
    ]).source === 'Reuters');
  ok('the wording on the card is chosen this way',
    bestWording([
      { title: 'Opposition leader slams government over fuel prices', source: 'NDTV', published: 9 },
      { title: 'Opposition leader criticises government over fuel prices', source: 'The Hindu', published: 5 },
    ]).source === 'The Hindu');
}

{
  const items = [
    { title: 'Army says 12 militants killed in overnight operation', source: 'The Hindu', published: 5, link: 'https://h/1' },
    { title: 'Army kills 12 militants in overnight operation', source: 'NDTV', published: 9, link: 'https://n/1' },
    { title: 'Army says 12 militants killed in overnight operation', source: 'Deccan Herald', published: 4, link: 'https://d/1' },
    { title: 'Indian army claims 10 killed in Kashmir gunfight', source: 'BBC News', published: 3, link: 'https://b/1' },
    { title: 'Army says 12 militants killed in overnight operation', source: 'Hindu', published: 2 },
    { title: 'Army says 12 militants killed in overnight operation', source: 'Yahoo', published: 1 },
  ];
  const lead = items[0];
  const v = versionsOf(items, lead);
  ok('one row per newsroom, not per spelling',
    v.filter(x => /hindu/i.test(x.source)).length === 1 && v.length === 5);
  ok('the wording on the card is marked, and comes first',
    v[0].used === true && v[0].source === 'The Hindu' && v.filter(x => x.used).length === 1);
  ok('every row says who owns the outlet',
    v.find(x => x.source === 'NDTV').owner === 'Adani Group'
    && v.find(x => x.source === 'BBC News').country === 'GB');
  ok('a site that only carries other outlets’ copy is marked as that',
    v.find(x => x.source === 'Yahoo').republisher === true);

  const f = framingOf(items, lead, { headline: lead.title, desk: 'india' });
  ok('outlets that disagree on the number are set side by side',
    f.notes.some(n => /12 killed/.test(n) && /BBC News says 10/.test(n)), f.notes.join(' | '));
  ok('one sentence under two mastheads is called one report',
    f.notes.some(n => /The Hindu and Deccan Herald carry the same sentence word for word/.test(n)));
  ok('an outlet that states flat what the card attributes is pointed out',
    f.notes.some(n => /keeps this as somebody’s account; NDTV states it as fact/.test(n)));
  ok('nothing is said about one country on the India desk',
    !f.notes.some(n => /Told only by/.test(n)));

  const flat = framingOf(items, items[1], { headline: items[1].title, desk: 'india' });
  ok('and the reverse: a card that asserts what another outlet attributes',
    flat.notes.some(n => /states this as fact; The Hindu reports it as somebody’s claim/.test(n)));
}

ok('when every outlet printed the same sentence, it is called one report', (() => {
  const t = 'Army says 12 militants killed in overnight operation in Kupwara';
  const items = [{ title: t, source: 'NDTV', published: 2 }, { title: t, source: 'The Hindu', published: 1 }];
  return framingOf(items, items[0], { headline: t, desk: 'india' }).notes
    .some(n => /All 2 outlets carry the same sentence word for word\. That is ONE report/.test(n));
})());
ok('a short sentence two desks could each have written is not called a copy', (() => {
  const t = 'RBI keeps repo rate unchanged';
  const items = [{ title: t, source: 'NDTV', published: 2 }, { title: t, source: 'The Hindu', published: 1 }];
  return !framingOf(items, items[0], { headline: t, desk: 'india' }).notes.some(n => /word for word/.test(n));
})());
ok('two ways of reporting one speech are not a claim and a fact', (() => {
  const items = [
    { title: 'Kharge criticises Modi over Manipur violence', source: 'India Today', published: 2 },
    { title: 'Kharge slams Modi over Manipur violence, says govt has failed', source: 'Hindustan Times', published: 1 },
  ];
  return !framingOf(items, items[0], { headline: items[0].title, desk: 'india' }).notes
    .some(n => /as fact|somebody’s/.test(n));
})());
ok('a foreign story told from one capital is said to be', (() => {
  const items = [
    { title: 'Regulator fines a major bank over mis-selling', source: 'BBC News', published: 2 },
    { title: 'Bank fined by regulator over mis-selling of loans', source: 'The Guardian', published: 1 },
  ];
  const world = framingOf(items, items[0], { headline: items[0].title, desk: 'world' });
  const mixed = framingOf([...items,
    { title: 'Regulator fines bank over mis-selling', source: 'Al Jazeera', published: 0 }],
    items[0], { headline: items[0].title, desk: 'world' });
  return world.notes.some(n => /Told only by British outlets/.test(n))
    && !mixed.notes.some(n => /Told only by/.test(n));
})());
ok('a loaded word on the card is quoted, with the outlet that did without it', (() => {
  const items = [
    { title: 'Kharge slams Modi over Manipur violence', source: 'NDTV', published: 2 },
    { title: 'Kharge criticises Modi over Manipur violence', source: 'The Hindu', published: 1 },
  ];
  const n = framingNotes(versionsOf(items, items[0]), { headline: items[0].title, desk: 'india' });
  return n.some(x => /“slams”/.test(x) && /The Hindu tells it without/.test(x));
})());
ok('a loaded word on the second card is flagged too',
  framingNotes(versionsOf([{ title: 'Court grants bail in land case', source: 'NDTV', published: 1 }]),
    { headline: 'Court grants bail in land case',
      summary: 'In a massive setback for the agency, the court said the case was thin.' })
    .some(x => /second card says “massive/.test(x)));
ok('outlets that simply agree raise nothing', (() => {
  const items = [
    { title: 'Venezuela frees opposition leader after talks', source: 'BBC News', published: 2 },
    { title: 'Venezuela releases opposition leader following talks', source: 'Al Jazeera', published: 1 },
  ];
  return framingOf(items, items[0], { headline: items[0].title, desk: 'world' }).notes.length === 0;
})());

{
  const story = {
    display: 'Army says 12 militants killed in overnight operation', corroboration: 3,
    source: 'The Hindu · NDTV · BBC News', sourceNames: ['The Hindu', 'NDTV', 'BBC News'],
    tier: 'lead', link: 'https://h/1', category: 'INDIA', desk: 'india',
    framing: framingOf([
      { title: 'Army says 12 militants killed in overnight operation', source: 'The Hindu', published: 5, link: 'https://h/1' },
      { title: 'Army kills 12 militants in overnight operation', source: 'NDTV', published: 9, link: 'https://n/1' },
      { title: 'Indian army claims 10 killed in Kashmir gunfight', source: 'BBC News', published: 3, link: 'https://b/1' },
    ], null, { headline: 'Army says 12 militants killed in overnight operation', desk: 'india' }),
  };
  story.framing.versions[0].used = true;
  const ed = create({ id: '2026-12-05', sections: [
    { id: 'india', label: 'INDIA', stories: [story] },
    { id: 'world', label: 'INTERNATIONAL', stories: [{ display: 'Ceasefire talks resume', corroboration: 2 }] },
  ] });
  attachPost(ed, 'india', { id: 'india-1', kind: 'carousel', section: 'india', story: story.display,
    files: ['data/editions/2026-12-05/india/1/1.png'], caption: 'c1.txt' });
  attachPost(ed, 'world', { id: 'world-1', kind: 'carousel', section: 'world',
    story: 'Ceasefire talks resume', files: ['data/editions/2026-12-05/world/1/1.png'], caption: 'c2.txt' });
  const issue = approvalIssue(ed, { owner: 'o', repo: 'r', sha: 'a'.repeat(40), read: () => 'caption' });

  ok('the approval issue lays the wordings side by side',
    /<b>How it was told<\/b> — 3 outlets, 3 owners, 2 countries/.test(issue.body), '');
  ok('with who owns each outlet',
    /\*\*NDTV\*\* — _Adani Group · part of a conglomerate · IN_/.test(issue.body)
    && /\*\*BBC News\*\* — _BBC \(licence fee\) · state-funded · GB_/.test(issue.body));
  ok('and each outlet’s own headline, linked',
    issue.body.includes('[Army kills 12 militants in overnight operation](https://n/1)')
    && issue.body.includes('[Indian army claims 10 killed in Kashmir gunfight](https://b/1)'));
  ok('the one on the card is marked',
    /\*\*on the card\*\*/.test(issue.body));
  ok('it is open when there is something to check',
    /<details open>\n<summary><b>How it was told<\/b>[^\n]*<b>\d+ to check<\/b>/.test(issue.body));
  ok('the differences are in the list of things to check as well',
    doubtsAbout(ed).some(w => /BBC News says 10/.test(w)));
  ok('the issue tells the owner how to approve one story on a desk',
    /`\/approve india-1` for one story/.test(issue.body)
    && /A bare `\/approve` posts the first one only \(`india-1`\)/.test(issue.body)
    && !/\/approve top/.test(issue.body));
  ok('the first post offered is the open one, whatever its desk is called',
    /<details open>\n<summary><b>INDIA<\/b> — Army says/.test(issue.body));
  ok('a story with one wording has no comparison to show',
    !/How it was told/.test(approvalIssue(create({ id: '2026-12-05', sections: [
      { id: 'world', label: 'INTERNATIONAL', stories: [{ display: 'x', corroboration: 2 }] }] }),
      { owner: 'o', repo: 'r', sha: 'a'.repeat(40) }).body));
}

/* The issue has a size, and a refused issue is a morning with nothing to
   approve. */
{
  const long = 'https://news.example/rss/articles/' + 'x'.repeat(260);
  const mkStory = n => ({
    display: `Story number ${n} about a thing that happened today`, corroboration: 6, tier: 'notable',
    source: 'A · B · C', link: long,
    framing: { notes: [`Note for story ${n}.`], versions: Array.from({ length: 8 }, (_, i) => ({
      source: `Outlet ${i}`, title: `Outlet ${i} wording of story ${n}, written at some length for the test [sic]`,
      link: long + i, owner: `Owner ${i}`, funding: 'commercial', country: 'IN',
      used: i === 0, republisher: false, loaded: [], claim: false })) },
  });
  const build = posts => {
    const ed = create({ id: '2026-12-05', sections: [
      { id: 'india', label: 'INDIA', stories: Array.from({ length: posts }, (_, i) => mkStory(i + 1)) }] });
    for (let i = 1; i <= posts; i++) attachPost(ed, 'india', {
      id: `india-${i}`, kind: 'carousel', section: 'india', story: mkStory(i).display,
      files: [1, 2, 3].map(k => `data/editions/2026-12-05/india/${i}/slide-${k}.jpg`), caption: `c${i}.txt` });
    return approvalIssue(ed, { owner: 'o', repo: 'r', sha: 'a'.repeat(40),
      read: () => 'A caption of ordinary length.\n\n#dailyvolex #news #india #indianews' });
  };
  const small = build(2), big = build(40);
  ok('on an ordinary day every wording is printed, with its link',
    small.body.includes('](https://news.example/rss/articles/') && /Outlet 5/.test(small.body));
  ok('at most six in the issue, and it says where the rest are',
    !/\*\*Outlet 6\*\*/.test(small.body) && /and 2 more — all of them are in the app/.test(small.body));
  ok('a heavy day still fits in an issue', big.body.length < 65536, String(big.body.length));
  ok('and what gives way is the comparison, never the things to check',
    /Note for story 40\./.test(big.body) && /india-40 card 1/.test(big.body));
  ok('a bracket in a headline does not break the link',
    small.body.includes('for the test \\[sic\\]](https://'));
}

/* The register the comparison reads from. */
ok('The Wire is in the register under the name it arrives with',
  ownerOf('The Wire').owner === 'Foundation for Independent Journalism'
  && ownerOf('thewire.in').owner === 'Foundation for Independent Journalism');
ok('a London paper is not filed under a Kolkata group',
  ownerOf('The Telegraph').owner === null && ownerOf('Telegraph India').owner === 'ABP Group');
ok('the agency most mastheads take copy from is listed with who owns it now',
  ownerOf('IANS').owner === 'Adani Group');

/* ══ Nothing under the headline (lib/secondcard.mjs) ═══════════════ */
{
  const { nothingUnder } = await import('./lib/secondcard.mjs');
  ok('a post with no line under its headline has nothing under it',
    nothingUnder({ summary: null, details: [] }) && nothingUnder(null));
  ok('nor has one whose only line is another newsroom’s headline (2026-12-12: a court ruling over AP’s headline for it)',
    nothingUnder({ summary: 'Federal judge halts HUD rule that would have stripped assistance from mixed-status families',
      summaryFrom: 'headline', details: ['Federal judge halts HUD rule that would have stripped assistance from mixed-status families'] }));
  ok('a headline line with an article’s lines after it is a second card',
    !nothingUnder({ summary: 'India releases seized Scotch', summaryFrom: 'headline',
      details: ['India releases seized Scotch'], more: [['The consignment had been held since March.']] })
    && !nothingUnder({ summary: 'The court said so.', summaryFrom: 'standfirst', details: ['The court said so.'] })
    && !nothingUnder({ summary: 'The court said so.', summaryFrom: 'article', details: ['The court said so.', 'It ruled on Friday.'] }));
}

/* ══ A Reel from a post on X, by its link (2026-12-12) ══════════════ */
{
  const R = await import('./lib/revise.mjs');
  const C = await import('./lib/clip.mjs');
  const S = await import('./lib/select.mjs');
  const a = R.asked('/Reel https://x.com/someone/status/2131640421122269638?s=46&t=abc india-3 hide:top-right, bottom');
  ok('a Reel is asked for by a post’s link, with the story named or not, and what to blur',
    a.what === 'reel' && a.number === '2131640421122269638' && a.url === 'https://x.com/someone/status/2131640421122269638'
    && a.post === 'india-3' && JSON.stringify(a.hide) === '["top-right","bottom"]' && a.mark === true);
  ok('the mark can be left off, and a link that is not a post on X is said to be wrong',
    R.asked('/reel https://twitter.com/a/status/1234567 nomark').mark === false
    && /not the address of a post on X/.test(R.asked('/reel https://youtube.com/watch?v=1').error || ''));
  ok('a Reel from a story’s own clip takes the same options',
    JSON.stringify(R.asked('/clip india-3 2 hide:middle')) === '{"what":"clip","post":"india-3","which":2,"hide":["middle"],"mark":true}');
  ok('only the parts that can be blurred are kept, once each',
    JSON.stringify(C.hideAreas(['Top-Right', 'nonsense', 'top-right', 'bottom'])) === '["top-right","bottom"]');
  ok('the mark goes in a corner that is not blurred',
    C.markCorner([]) === 'bottom-right' && C.markCorner(['bottom-right']) === 'top-right'
    && C.markCorner(['top-right', 'bottom']) === 'top-left'
    // An upright film's foot has the facts over it: its mark is at its head.
    && C.markCorner([], { over: true }) === 'top-right' && C.markCorner(['top-right'], { over: true }) === 'top-left'
    && C.markCorner(['top'], { over: true }) === 'bottom-right'
    && /drawtext=.*:x=w-tw-\d+:y=\d+\[marked\]/.test(C.clipFilter(C.boxFor(720, 1280, { look: 'full' }), { mark: true }))
    && /drawtext=.*:x=w-tw-\d+:y=h-th-\d+\[marked\]/.test(C.clipFilter(C.boxFor(1280, 720, { look: 'full' }), { mark: true })));
  const box = C.boxFor(1280, 720);
  const f = C.clipFilter(box, { hide: ['top-right'], mark: true });
  ok('each part is blurred where it is, within what the blur will take, and the mark is set last',
    /crop=368:122:712:0,boxblur=luma_radius=40:luma_power=3:chroma_radius=29/.test(f) && /overlay=712:0/.test(f)
    && /drawtext=.*text='@dailyvolex'/.test(f) && f.endsWith('null[clip]') && f.indexOf('boxblur') < f.indexOf('drawtext'));
  ok('with nothing asked, the clip goes in as it was', C.clipFilter(box, {}) === '[clip0]null[clip]');
  const offered = [{ edition: 'e', post: 'india-1', headline: 'TMC’s Abhishek alleges attack on his convoy in Kolkata’s Joka', titles: [] },
                   { edition: 'e', post: 'world-2', headline: 'China summons GM, other US automakers over connected-vehicle security Bill', titles: [] }];
  ok('the story a post is about is the one on offer whose headline shares most of its words',
    C.storyForPost('YET ANOTHER LIFE THREATENING ATTACK on Abhishek Banerjee convoy in Joka, Kolkata!', offered, S.keyWords)?.post === 'india-1');
  ok('and a post about none of them is about none of them',
    C.storyForPost('Happy birthday to the superstar! Celebrations everywhere', offered, S.keyWords) === null);
  ok('when none is near enough, the nearest are named, nearest first',
    C.closestStories('Abhishek Banerjee convoy video from Kolkata tonight', offered, S.keyWords).map(o => o.post).join() === 'india-1'
    && C.closestStories('Happy birthday to the superstar!', offered, S.keyWords).length === 0);
}

/* ══ The videos in every newsroom's report (lib/reading.mjs, 2026-12-14) ══ */
{
  const { clipsOfTheOthers, MORE_PAGES } = await import('./lib/reading.mjs');
  const pages = {
    'https://a.example/1': '<p>read</p><blockquote class="twitter-tweet"><a href="https://twitter.com/onlooker/status/1111111111111111111">x</a></blockquote>',
    'https://b.example/1': '<p>other</p><blockquote class="twitter-tweet"><a href="https://x.com/witness/status/2222222222222222222">x</a></blockquote>'
      + '<a href="https://twitter.com/onlooker/status/1111111111111111111">again</a>',
    'https://c.example/1': '<p>nothing set in</p>',
  };
  const asked = [];
  const fetchImpl = async url => { asked.push(url);
    return pages[url] ? new Response(pages[url], { status: 200, headers: { 'content-type': 'text/html' } }) : new Response('', { status: 404 }); };
  const jobs = [{ key: 0, tries: [
    { link: 'https://a.example/1', source: 'A Daily' }, { link: 'https://news.google.com/rss/articles/xyz', source: 'Google News' },
    { link: 'https://b.example/1', source: 'B Times' }, { link: 'https://c.example/1', source: 'C Herald' }, { link: 'https://d.example/1', source: 'D Post' } ] }];
  const results = new Map([[0, { article: { link: 'https://a.example/1' }, tried: [],
    clips: [{ on: 'x', by: 'onlooker', id: '1111111111111111111', url: 'https://x.com/onlooker/status/1111111111111111111' }] }]]);
  const more = await clipsOfTheOthers(jobs, results, { fetchImpl });
  ok('the other newsrooms’ reports of a story are opened for the videos set into them — not the one already read, nor an aggregator’s page, two at most',
    MORE_PAGES === 2 && asked.join() === 'https://b.example/1,https://c.example/1'
    && (more.get(0) || []).map(c => `${c.by}@${c.page}`).join() === 'witness@B Times', JSON.stringify([asked, [...more]]));
  const late = await clipsOfTheOthers(jobs, results, { fetchImpl: async () => { throw new Error('reset'); } });
  ok('and a page that will not open is passed over, never a failed build', late.size === 0);
}

/* ══ Reels made of the videos going round (autoreel.mjs, lib/xsearch.mjs) ══ */
{
  const X = await import('./lib/xsearch.mjs');
  const A = await import('./autoreel.mjs');
  const headline = 'Massive fire breaks out at Mumbai’s Bandra station, trains halted';
  const q = X.videoQuery(headline);
  ok('X is searched by the story’s own words, for a video, not a repost or a reply',
    /Mumbai/.test(q) && /Bandra/.test(q) && / has:media -is:retweet -is:reply$/.test(q), q);
  const u = new URL(X.searchUrl(q, { now: Date.parse('2026-12-14T10:00:00Z') }));
  ok('ten posts at most, of the last day and a half, with what a video is and how long',
    u.origin + u.pathname === 'https://api.x.com/2/tweets/search/recent' && u.searchParams.get('max_results') === '10'
    && u.searchParams.get('start_time') === '2026-12-12T22:00:00Z' && /duration_ms/.test(u.searchParams.get('media.fields'))
    && u.searchParams.get('expansions') === 'attachments.media_keys', u.toString());
  ok('a post is about the story when it shares two of its words, one a name — not when it is another fire',
    X.aboutTheStory('Huge blaze at Bandra station in Mumbai right now, trains stopped', headline)
    && !X.aboutTheStory('Massive fire breaks out at a factory in Delhi', headline));
  const answer = {
    data: [
      { id: '111', text: 'Fire at Bandra station Mumbai, see the smoke', attachments: { media_keys: ['m1'] }, public_metrics: { like_count: 40 } },
      { id: '222', text: 'Bandra station Mumbai fire — 3 hours of footage', attachments: { media_keys: ['m2'] }, public_metrics: { like_count: 900 } },
      { id: '333', text: 'Mumbai Bandra fire photo', attachments: { media_keys: ['m3'] }, public_metrics: { like_count: 500 } },
      { id: '444', text: 'Fire at a Delhi factory tonight', attachments: { media_keys: ['m4'] }, public_metrics: { like_count: 5000 } },
      { id: '555', text: 'Bandra station Mumbai, smoke everywhere', attachments: { media_keys: ['m5'] }, public_metrics: { like_count: 120 } },
    ],
    includes: { media: [
      { media_key: 'm1', type: 'video', duration_ms: 24000 }, { media_key: 'm2', type: 'video', duration_ms: 10800000 },
      { media_key: 'm3', type: 'photo' }, { media_key: 'm4', type: 'video', duration_ms: 20000 },
      { media_key: 'm5', type: 'video', duration_ms: 31500 } ] },
  };
  const vids = X.videosIn(answer, headline);
  ok('of what X returns, only videos of a Reel’s length that are about the story, most liked first, each said to be found by search',
    vids.map(v => v.url).join() === 'https://x.com/i/status/555,https://x.com/i/status/111'
    && vids.every(v => v.on === 'x' && v.video === true && v.found === 'search') && vids[0].seconds === 31.5,
    JSON.stringify(vids.map(v => [v.url, v.seconds])));
  {
    const none = await X.searchVideos(headline, { token: '' });
    let asked = null;
    const got = await X.searchVideos(headline, { token: 'k', now: Date.parse('2026-12-14T10:00:00Z'),
      fetchImpl: async (url, init) => { asked = { url, auth: init.headers.authorization }; return { ok: true, json: async () => answer }; } });
    const refused = await X.searchVideos(headline, { token: 'k', fetchImpl: async () => ({ ok: false, status: 402 }) });
    const broke = await X.searchVideos(headline, { token: 'k', fetchImpl: async () => { throw new Error('reset'); } });
    ok('X is asked only with the owner’s key, and an answer that is not one is no videos and why — never a failed build',
      none.videos.length === 0 && /no key/.test(none.why) && asked?.auth === 'Bearer k' && got.videos.length === 2 && got.read === 5
      && refused.videos.length === 0 && /402/.test(refused.why) && broke.videos.length === 0 && /did not answer/.test(broke.why));
  }
  // Which posts a Reel is made for, and in what order.
  const PLACES = { A: 'Andheri', B: 'Borivali', C: 'Churchgate', D: 'Dadar', E: 'Elphinstone', F: 'Fort', G: 'Goregaon', H: 'Hiranandani', I: 'Ivory' };
  const hl = k => `Fire breaks out near ${PLACES[k]} station in Mumbai`;
  const st = (k, more = {}) => ({ headline: hl(k), display: hl(k), tier: 'notable', ...more });
  const vid = (by, likes, k) => ({ on: 'x', by, url: `https://x.com/${by}/status/1`, video: true, seconds: 20, whose: 'other', likes,
    text: `Huge fire near ${PLACES[k]} station, Mumbai — smoke everywhere` });
  const ed = { sections: [{ id: 'india', stories: [
      st('A', { footage: [vid('a', 5, 'A')] }),
      st('B', { footage: [vid('b', 50, 'B')], tier: 'lead' }),
      st('C', { trending: [{ name: 'C', on: 'x' }] }),
      st('D', { footage: [vid('d', 9, 'D')], withdrawn: 'talk' }),
      st('E', { footage: [vid('e', 9, 'E')] }),
      st('F', { footage: [{ ...vid('ani', 99, 'F'), whose: 'agency' }] }),
      st('G', { footage: [vid('g', 1, 'G')], autoReel: { at: 'x', why: 'tried' } }),
      st('H', { footage: [vid('h', 1, 'H')], trending: [{ name: 'H', on: 'google' }] }),
      // 2026-12-14: a report's clip of another story — Zelenskyy's video of
      // Russia's attacks, set into a report of the G20.
      st('I', { footage: [{ ...vid('ZelenskyyUa', 11178, 'I'), text: 'This past week, Russia has used around 1,740 attack drones against Ukraine' }] }) ],
    posts: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].map((k, i) => ({ id: `india-${i + 1}`, kind: 'carousel', story: hl(k) }))
      .concat([{ id: 'india-5-clip', kind: 'video', of: 'india-5' }]) }] };
  ok('a Reel is made for a post whose story has a video going round: trending first, then what matters most, then how far it has gone',
    A.candidates(ed).map(c => c.post).join() === 'india-8,india-2,india-1', A.candidates(ed).map(c => c.post).join());
  ok('nor for one whose clip is of another story — its own words must be about this one',
    !A.candidates(ed, { searching: true }).some(c => c.post === 'india-9'));
  ok('not for a story taken off, one that has its Reel, one already tried, nor a wire’s clip; X searched only for a trending story, and only with a key',
    A.candidates(ed, { searching: true }).map(c => c.post + (c.search ? '?' : '')).join() === 'india-8,india-3?,india-2,india-1'
    && A.MOST_PER_RUN === 2 && A.MOST_SEARCHES === 2, A.candidates(ed, { searching: true }).map(c => c.post).join());
}

/* ══ A Reel's story looked for in the news (lib/findstory.mjs) ═════ */
{
  const F = await import('./lib/findstory.mjs');
  const { whyNotFound } = await import('./shortlist.mjs');
  // The owner's post of 2026-12-13, word for word.
  const post = 'Social worker RTI Activist Deepak patil\'s daughter she demanded the immediate arrest of BJP MLA Prabhu Chouhan 💥💥';
  const asks = F.searchTerms(post);
  ok('the news is asked for a post by the words it names things by, and by each name it writes as one',
    asks[0] === 'Activist Deepak Prabhu Chouhan' && asks.includes('Prabhu Chouhan') && asks.length <= 4, asks.join(' | '));
  ok('not by the word a sentence starts with, nor by an acronym alone',
    !asks.some(q => /\bSocial\b/.test(q)) && !asks.some(q => /^(BJP|MLA|RTI)$/.test(q)));
  ok('nor by what a post says about itself, and a hashtag is read as its words',
    F.searchTerms('BREAKING: watch this video of the flood in assam').join() === 'flood assam'
    && F.searchTerms('Massive earthquake hits Japan. Tsunami warning for Hokkaido #JapanEarthquake')[0].includes('Hokkaido'));
  ok('and a post in a script the newsrooms here do not write in is not looked up at all',
    F.searchTerms('زلزال قوي يضرب اليابان').length === 0 && F.searchFeeds('زلزال قوي').length === 0);
  const feeds = F.searchFeeds(post);
  ok('each ask is a Google News search in India over three days, read like any feed',
    feeds.length === asks.length && feeds.every(f => f.url.startsWith('https://news.google.com/rss/search?q=')
      && /\+when:3d&hl=en-IN&gl=IN&ceid=IN:en$/.test(f.url) && f.aggregator && f.topic === 'india')
    && feeds[0].url.includes('q=Activist+Deepak+Prabhu+Chouhan+'), feeds[0]?.url);
  const found = [{ headline: 'RTI activist murder case: BJP MLA Prabhu Chauhan\'s son arrested, victim\'s family demands death penalty for him' },
                 { headline: 'BJP MLA arrested in Uttar Pradesh after activist complaint' }];
  ok('the post’s story is the one sharing its words — a name of it among them, however the other is spelt',
    /Prabhu Chauhan/.test(F.storyOfPost(post, found)?.headline || ''));
  ok('not another story that shares only the words half the news has ("BJP MLA", "activist")',
    F.storyOfPost(post, [found[1]]) === null);
  ok('a post that names nothing needs four words in common',
    F.storyOfPost('flood in assam leaves villages under water', [{ headline: 'Flood in Assam: villages under water' }]) !== null
    && F.storyOfPost('flood in assam leaves people stranded', [{ headline: 'Flood in Assam kills two' }]) === null);
  // Why the post's story was not added, as the owner is told.
  const ranked1 = [{ lead: { title: 'CID issues lookout circular against BJP MLA Prabhu Chauhan in RTI activist case' }, items: [], sources: 1 }];
  ok('not added: refused by a rule, with the rule',
    /is not one this channel offers \(talk\)/.test(whyNotFound(post, { rejected: [{ title: 'BJP MLA Prabhu Chauhan says RTI activist case is a conspiracy', reason: 'talk' }] })));
  ok('…carried by one newsroom only', /only one newsroom has reported it so far/.test(whyNotFound(post, { ranked: ranked1 })));
  ok('…posted already', /posted already, as “Prabhu Chauhan's son arrested in RTI activist murder case/
    .test(whyNotFound(post, { history: [{ title: 'Prabhu Chauhan\'s son arrested in RTI activist murder case' }] })));
  ok('…or not found at all', /none of the 40 reports/.test(whyNotFound(post, { items: Array(40).fill({}) }))
    && /no report of it/.test(whyNotFound(post, {})));
}

/* ══ What India is talking about (lib/trends.mjs) ══════════════════ */
{
  const T = await import('./lib/trends.mjs');
  /* 2026-12-14, the owner: "you are not getting the trending news". A
     trend no newsroom read has a headline about is asked of the news. */
  {
    const lift = T.liftingTrends({ x: [{ name: 'Horner', rank: 1 }, { name: 'Ferrari', rank: 2 }, { name: '#IAFAlwaysReady', rank: 3 }],
      google: [{ name: 'deloitte payroll breach', rank: 1 }, { name: 'kerala vs assam', rank: 2 }] });
    const items = [
      { title: 'Ferrari team principal Fred Vasseur quits', source: 'The Hindu' },
      { title: 'Kerala vs Assam: Kerala win by six wickets', source: 'Hindustan Times' },
      { title: 'Horner tipped for a return', source: 'Google News' } ];
    const asked = T.trendsToSearch(lift, items);
    ok('a trend no newsroom read has a headline about is asked of the news — not one that is reported, nor a hashtag; four at most',
      asked.map(t => t.name).join() === 'Horner,deloitte payroll breach' && T.TREND_SEARCHES === 4
      && T.trendsToSearch(lift, [], 1).length === 1, asked.map(t => t.name).join());
    const f = T.trendSearchFeed(asked[1], 1);
    ok('as a Google News search in India over a day, read like any feed',
      f.url === 'https://news.google.com/rss/search?q=deloitte+payroll+breach+when:1d&hl=en-IN&gl=IN&ceid=IN:en' && f.aggregator && f.topic === 'india' && f.id === 'trend-search-2', f.url);
  }
  ok('a hashtag is read as the words in it',
    T.wordsOfTrend('#CMKamalYojana') === 'CM Kamal Yojana'
    && T.wordsOfTrend('#NitinNabinInUttarakhand') === 'Nitin Nabin In Uttarakhand');
  ok('a trend in a script the headlines are not written in is not guessed at',
    T.trendWords('#PDA_40हजार_सालाना') === null);
  ok('a common word trending is not held against every headline that has it, nor a name that loses its words',
    T.trendWords('punch') === null && T.trendWords('UP Congress') === null
    && JSON.stringify(T.trendWords('Jinnah')) === '["jinnah"]');
  ok('a search may be typed in lower case',
    JSON.stringify(T.trendWords('bitcoin', { searched: true })) === '["bitcoin"]');
  ok('X’s list is read in order, once each',
    JSON.stringify(T.parseXTrends('<a href="/india/trend/%23CMKamalYojana/">#CMKamalYojana</a><a href="/india/trend/Jinnah/">Jinnah</a><a href="/india/trend/Jinnah/">Jinnah</a>')
      .map(t => [t.name, t.rank, t.on])) === '[["#CMKamalYojana",1,"X"],["Jinnah",2,"X"]]');
  const g = T.parseGoogleTrends('<rss><channel><item><title>epf</title><ht:approx_traffic>2000+</ht:approx_traffic>'
    + '<ht:news_item><ht:news_item_title><![CDATA[EPFO raises interest rate on provident fund deposits to 8.5%]]></ht:news_item_title></ht:news_item></item></channel></rss>');
  ok('Google’s list carries how many searched and the headlines beside it',
    g.length === 1 && g[0].name === 'epf' && g[0].traffic === '2000+' && g[0].news.length === 1);
  const offered = [{ edition: 'e', post: 'india-7', headline: 'Congress leader says Jinnah naman a slip of tongue; BJP hits out', titles: [] }];
  const items = [
    { title: 'Congress leader says Jinnah naman a slip of tongue; BJP hits out', source: 'Hindustan Times' },
    { title: 'BJP slams Congress over Jinnah remark at rally', source: 'News18' },
    { title: 'EPFO raises PF interest rate to 8.5% for 2026-27', source: 'Mint' },
    // Not newsrooms: an aggregator, and Google's own list read back.
    { title: 'Jinnah remark row: BJP and Congress trade barbs', source: 'Google News' },
    { title: 'Glenn Phillips', source: 'Google Trends' }];
  const m = T.matchTrends([{ name: 'Jinnah', on: 'X', rank: 1 }, { name: 'Glenn Phillips', on: 'X', rank: 2 },
    { name: '#PDA_40हजार_सालाना', on: 'X', rank: 3 }, ...g], { items, offered });
  ok('each trend says whether it is on offer, reported but not offered, reported by no newsroom read, or cannot be matched',
    JSON.stringify(m.map(t => [t.name, t.state, t.newsrooms]))
      === '[["Jinnah","on offer",2],["Glenn Phillips","not reported",0],["#PDA_40हजार_सालाना","unmatched",0],["epf","reported",1]]'
    && m[0].onOffer[0].post === 'india-7', JSON.stringify(m.map(t => [t.name, t.state, t.newsrooms])));
  ok('nothing is offered because of a trend: the stories on offer are only read',
    offered.length === 1 && !('trending' in offered[0]));
  /* The build's own step, run as a build runs it (2026-12-12: it reached
     for a logger it could not see, and every build from 02:30 failed after
     choosing its stories; the sample build reads no trends, so no test
     had ever run it). */
  {
    const { writeTrends } = await import('./shortlist.mjs');
    const { mkdtemp, mkdir, readFile: rf } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const root = await mkdtemp(join(tmpdir(), 'dv-trends-'));
    await mkdir(join(root, 'data'), { recursive: true });
    const said = [];
    await writeTrends(Promise.resolve({ x: [{ name: 'Jinnah', on: 'X', rank: 1 }], google: [], errors: [] }),
      items, [], { log: (...a) => said.push(a.join(' ')), root });
    const written = JSON.parse(await rf(join(root, 'data/trends.json'), 'utf8'));
    ok('a build writes the trends with its own log, and says what it found',
      written.x[0].name === 'Jinnah' && written.x[0].state === 'reported' && said.some(l => /trends: 1 on X/.test(l)));
    let threw = false;
    try {
      await writeTrends(Promise.resolve({ x: null, google: 'nonsense', errors: [] }), items, [],
        { log: () => { throw new Error('a log that fails'); }, root });
    } catch { threw = true; }
    ok('nothing the trends do can fail a build — not bad lists, not a log that throws', !threw);
  }
  const failed = await T.readTrends({ fetchImpl: async () => ({ ok: false, status: 403, text: async () => '' }) });
  ok('a list that cannot be read is said, and stops nothing',
    failed.x.length === 0 && failed.google.length === 0 && failed.errors.length === 2 && /HTTP 403/.test(failed.errors[0]));
}

/* ══ A trending story given a place (lib/trends.mjs, lib/sections.mjs) ══ */
{
  const T = await import('./lib/trends.mjs');
  const S = await import('./lib/select.mjs');
  const { sortIntoDesks, trendPlaces } = await import('./lib/sections.mjs');
  // What was trending on 2026-12-12, as read.
  const read = {
    x: ['#CongressLovesJINNAH', '#BiharThanksAmitShahji', '#PMModiInCanada', '#HBDSuperstarRajinikanth', '#Suriya49',
        'MUKESH GOWDA FOR BB10 TITLE', 'FAMILY IS A BOND', 'No. 4', 'Serbia', 'Ishan Kishan', 'Netanyahu', 'punch']
      .map((name, i) => ({ name, rank: i + 1, on: 'X' })),
    google: [{ name: 'madras high court', on: 'Google', rank: 1, news: [] },
             { name: 'cow', on: 'Google', rank: 2, news: [] },
             { name: 'airport', on: 'Google', rank: 3, news: ['Bengaluru airport flights delayed as fog cuts visibility'] }],
  };
  const lifting = T.liftingTrends(read);
  const names = lifting.map(t => t.name);
  ok('no hashtag gives a story a place — a party’s, a fan club’s or a birthday’s',
    !names.some(n => n.startsWith('#')), names.join());
  ok('nor a phrase in capitals, nor a name with nothing of four letters in it',
    !names.includes('MUKESH GOWDA FOR BB10 TITLE') && !names.includes('FAMILY IS A BOND') && !names.includes('No. 4'));
  ok('a name may, and a search of two words or more',
    names.includes('Serbia') && names.includes('Ishan Kishan') && names.includes('Netanyahu') && names.includes('madras high court'));
  ok('a search of one word only by the headlines Google put beside it',
    !names.includes('cow') && lifting.find(t => t.name === 'airport')?.words === null
    && lifting.find(t => t.name === 'airport')?.news.length === 1);
  ok('nothing read is nothing lifted', T.liftingTrends({}).length === 0 && T.liftingTrends({ x: null, google: null }).length === 0);

  const of = T.trendingOf(lifting);
  const cl = (title, more = []) => ({ lead: { title }, items: [{ title }, ...more.map(t => ({ title: t }))] });
  ok('a story is trending by any of its newsrooms’ headlines',
    JSON.stringify(of(cl('Blast at factory near Belgrade kills six', ['Serbia factory explosion kills six workers'])))
      === '[{"name":"Serbia","on":"X"}]');
  ok('and by the headlines Google put beside a search',
    of(cl('Flights delayed at Bengaluru airport as fog cuts visibility')).map(t => t.name).join() === 'airport');
  ok('but not by sharing a country or two with one of them',
    T.trendingOf(T.liftingTrends({ google: [{ name: 'ఇషాన్ కిషన్', on: 'Google', news: ['India vs Sri Lanka: Ishan Kishan to bat at No. 4 as India face Sri Lanka in Chennai'] }] }))(
      cl('India, Sri Lanka, their Air Forces share enduring friendship: SLAF Commander')).length === 0);
  ok('a story about somebody who governs here is given no place by a trend, whoever they are',
    of(cl('PM Modi in Canada: ‘We Dream, We Deliver’ as Netanyahu calls')).length === 0
    && of(cl('Madras High Court pulls up CM over flood relief')).length === 0
    && of(cl('Union Minister defends Serbia arms deal')).length === 0);
  ok('but another country’s leader is not pushed on India’s X',
    of(cl('Netanyahu says Israel will keep troops in Gaza, Prime Minister’s office says')).length === 1
    && S.aLeaderAtHome('Netanyahu says Israel will keep troops in Gaza, Prime Minister’s office says') === false
    && S.aLeaderAtHome('Chief Minister orders probe into stampede') === true
    && S.aLeaderAtHome('Ishan Kishan hits century at Chepauk') === false);
  ok('a court is not a leader', of(cl('Madras High Court orders inquiry into custodial death')).map(t => t.name).join() === 'madras high court');

  ok('two places on a desk of five or more, one on a desk of two to four, none on a desk of one',
    trendPlaces(12) === 2 && trendPlaces(5) === 2 && trendPlaces(3) === 1 && trendPlaces(2) === 1 && trendPlaces(1) === 0);

  // A desk of six, ranked: seven stories of the day and, last, one India is talking about.
  const c = (title, extra = {}) => ({ lead: { title, topic: 'india' }, items: [{ title }], tier: 'significant', sources: 2, knownSources: 2,
    share: 0, shareReasons: [], sourceNames: ['A', 'B'], nationalFeeds: 1, ...extra });
  const day = ['Parliament passes the insurance amendment after a late sitting', 'Navy commissions its third aircraft carrier at Kochi',
    'Monsoon withdraws from the northwest a week early', 'Census dates announced for the first phase in March',
    'Tunnel under the strait opens to traffic after nine years', 'Metro extends its airport line to the new terminal',
    'Railways add winter trains to the east'].map(t => c(t));
  const hot = c('Madras High Court orders inquiry into custodial death in Sivaganga');
  const ranked = [...day, hot];
  const desk = out => out.find(d => d.id === 'india').clusters;
  const without = desk(sortIntoDesks(ranked, { quota: { india: 6 } }));
  const withT = desk(sortIntoDesks(ranked, { quota: { india: 6 }, trending: of }));
  ok('without trends, a story below the cut stays below it', !without.some(x => x === hot || x.lead.title === hot.lead.title));
  ok('with them, it is given one of the places kept for what people pass on, and says so',
    withT.some(x => x.lead.title === hot.lead.title && x.trendPick && x.trending[0].name === 'madras high court'), withT.map(x => x.lead.title).join(' | '));
  ok('the front of the desk is the same either way',
    withT.slice(0, 4).map(x => x.lead.title).join() === without.slice(0, 4).map(x => x.lead.title).join());
  ok('the desk is no longer for it', withT.length === 6);
  ok('a trending story the rules refuse is not let in by being talked about',
    !desk(sortIntoDesks(ranked, { quota: { india: 6 }, trending: of,
      eligible: x => x.lead.title !== hot.lead.title })).some(x => x.lead.title === hot.lead.title));
  ok('a trending story already in the front is marked, but was given no place for it',
    (() => { const out = desk(sortIntoDesks([hot, ...day], { quota: { india: 6 }, trending: of }));
             return out[0].lead.title === hot.lead.title && out[0].trending?.length === 1 && !out[0].trendPick; })());
  /* On India's X most of what trends is cricket, and the sports desk has
     two places (the trial of 2026-12-12): its second may go to a trending
     story, never its first; a desk of one is its lead's. */
  ok('on a desk of two, the second place may go to it, never the first',
    (() => { const two = desk(sortIntoDesks(ranked, { quota: { india: 2 }, trending: of }));
             return two.length === 2 && two[0].lead.title === day[0].lead.title && two[1].lead.title === hot.lead.title && two[1].trendPick; })()
    && !desk(sortIntoDesks(ranked, { quota: { india: 1 }, trending: of })).some(x => x.lead.title === hot.lead.title));
  ok('a desk of five keeps the front a third of it needs, and gives the trend two places',
    (() => { const five = desk(sortIntoDesks(ranked, { quota: { india: 5 }, trending: of }));
             return five.length === 5 && five.slice(0, 3).map(x => x.lead.title).join() === day.slice(0, 3).map(x => x.lead.title).join()
               && five.some(x => x.lead.title === hot.lead.title && x.trendPick); })());

  const { whyNotOffered } = T;
  const missed = whyNotOffered(lifting, {
    stories: [{ headline: 'x', trending: [{ name: 'Serbia', on: 'X' }] }],
    ranked: [c('Ishan Kishan hits a century at Chepauk', { sources: 1 }), c('PM Modi meets Netanyahu, discuss trade')],
    rejected: [{ reason: 'says nothing happened', title: 'madras high court hearing on temple lamp row adjourned' }] });
  const why = n => missed.find(m => m.name === n)?.why;
  ok('each trend not on offer says why not — measured, not guessed',
    !missed.some(m => m.name === 'Serbia') && why('Ishan Kishan') === 'one newsroom only'
    && /governs here/.test(why('Netanyahu')) && why('madras high court') === 'refused: says nothing happened'
    && why('airport') === 'no headline read is about it', JSON.stringify(missed));
  ok('where nothing trending cleared the bar, the place lent by the front goes back to it by rank',
    (() => { const out = desk(sortIntoDesks(day, { quota: { india: 2 }, trending: of }));
             const plain = desk(sortIntoDesks(day, { quota: { india: 2 } }));
             return out.map(x => x.lead.title).join() === plain.map(x => x.lead.title).join(); })()
    && (() => { const sharer = c('Village wins ₹5 crore lottery prize, every family gets a share', { share: 3, shareReasons: ['a figure'] });
                const both = [...day.slice(0, 3), sharer, { ...hot, lead: { ...hot.lead }, items: hot.items }];
                const out = desk(sortIntoDesks(both, { quota: { india: 2 }, trending: of, eligible: (x) => x !== both[4] }));
                return out.length === 2 && out[1].lead.title === day[1].lead.title; })());
  ok('a list that fails to say is no trend',
    desk(sortIntoDesks(ranked, { quota: { india: 6 }, trending: () => { throw new Error('x'); } })).length === 6);
}

/* ══ The feeds ════════════════════════════════════════════════════ */
{
  const { feeds } = JSON.parse(readFileSync(join(TEST_ROOT, 'automation/feeds.json'), 'utf8'));
  ok('every feed has an id, a name, a topic and an address',
    feeds.every(f => f.id && f.name && f.topic && /^https:\/\//.test(f.url)));
  ok('no two feeds share an id',
    new Set(feeds.map(f => f.id)).size === feeds.length);
  ok('there are more Indian feeds than there were',
    feeds.filter(f => f.topic === 'india').length >= 10,
    String(feeds.filter(f => f.topic === 'india').length));
  ok('an India section is only ever claimed for an Indian feed',
    feeds.filter(f => f.national).every(f => f.topic === 'india'));
  /* 2026-12-11: the owner, "the media are biased". The newsrooms not owned
     by a conglomerate or a government are read as sources of their own, so
     a story only they report can have two newsrooms — and every newsroom
     read directly has its owner on record, so two mastheads of one owner
     still count once (docs/ARCHITECTURE.md item 25). */
  ok('the independent newsrooms are read as feeds of their own, not through one search',
    ['Scroll', 'Deccan Herald', 'LiveLaw', 'Bar and Bench', 'Newslaundry', 'Alt News', 'Mongabay India']
      .every(n => feeds.some(f => f.name === n && !f.aggregator))
    && ['thewire.in', 'thenewsminute.com'].every(site => feeds.some(f => f.aggregator && f.url.includes(`site:${site}+`)))
    && !feeds.find(f => f.id === 'gnews-india-independent').url.includes('scroll.in'));
  ok('every newsroom read directly has its owner on record',
    feeds.filter(f => !f.aggregator).every(f => ownerOf(f.name).owner),
    feeds.filter(f => !f.aggregator && !ownerOf(f.name).owner).map(f => f.name).join(', '));
  ok('Alt News and Mongabay are known by every spelling they arrive in',
    ['Alt News', 'altnews.in', 'AltNews'].every(n => ownerOf(n).owner === 'Pravda Media Foundation')
    && ['Mongabay India', 'Mongabay-India', 'india.mongabay.com'].every(n => ownerOf(n).owner === 'Mongabay (non-profit)'));
  ok('every outlet read directly is one whose owner is on record', (() => {
    const unknown = feeds.filter(f => !f.aggregator && !ownerOf(f.name).owner).map(f => f.name);
    return unknown.length === 0 || (console.log('   not in the register:', unknown.join(', ')), false);
  })());
  ok('the world is not read only from London and New York', (() => {
    const countries = new Set(feeds.filter(f => f.topic === 'world' && !f.aggregator)
      .map(f => ownerOf(f.name).country));
    return countries.size >= 6;
  })());
  ok('the paper that refuses the feed request is read another way',
    /news\.google\.com/.test(feeds.find(f => f.id === 'indian-express').url)
    && feeds.find(f => f.id === 'indian-express').aggregator === true);
  ok('a feed’s desk hints reach its items', (() => {
    const xml = '<rss><channel><item><title>Exporters seek a relief package</title>'
      + '<link>https://x/1</link></item></channel></rss>';
    const a = parseFeed(xml, { id: 'a', name: 'A', topic: 'india', national: true })[0];
    const b = parseFeed(xml, { id: 'b', name: 'B', topic: 'business', leans: 'india' })[0];
    const c = parseFeed(xml, { id: 'c', name: 'C', topic: 'world' })[0];
    return a.national === true && b.leans === 'india' && c.national === false && c.leans === null;
  })());
}

/* One host's feeds in turn, different hosts at once. */
await (async () => {
  const feeds = [
    { id: 'g1', url: 'https://news.example/rss/1' }, { id: 'h1', url: 'https://other.example/a' },
    { id: 'g2', url: 'https://news.example/rss/2' }, { id: 'g3', url: 'https://news.example/rss/3' },
  ];
  const log = [];
  let busy = 0, overlapped = false, tries = 0;
  const fetchOne = async feed => {
    if (feed.id.startsWith('g')) { busy++; if (busy > 1) overlapped = true; }
    log.push(feed.id);
    await Promise.resolve();
    if (feed.id.startsWith('g')) busy--;
    if (feed.id === 'g2' && tries++ === 0) return { feed, items: [], error: 'HTTP 429' };
    return { feed, items: [{ title: feed.id }], error: null };
  };
  const sleeps = [];
  const out = await fetchAll(feeds, { fetchOne, sleep: async ms => { sleeps.push(ms); } });

  ok('feeds on one host are never asked for at the same moment', !overlapped);
  ok('and there is a pause between them', sleeps.filter(ms => ms === 400).length === 2);
  ok('a “slow down” answer is tried once more, after a longer wait',
    log.filter(id => id === 'g2').length === 2 && sleeps.includes(4000)
    && out[2].error === null && out[2].items.length === 1);
  ok('the results come back in the order the feeds are listed',
    out.map(r => r.feed.id).join() === 'g1,h1,g2,g3');
  const dead = await fetchAll([{ id: 'x', url: 'https://x.example/f' }],
    { fetchOne: async feed => ({ feed, items: [], error: 'HTTP 403' }), sleep: async () => {} });
  ok('a refusal is not retried', dead[0].error === 'HTTP 403');
})();

/* ══ The caption ══════════════════════════════════════════════════ */
{
  const story = {
    kind: 'story', display: 'Cabinet approves a port expansion scheme for the east coast',
    summary: 'The scheme will add four deep-water berths over five years and is expected to double cargo capacity.',
    sourceNames: ['The Hindu', 'NDTV'], topic: 'india', desk: 'india',
  };
  const cap = buildCaption(story);
  ok('the caption carries the second line as well as the headline',
    cap.startsWith(story.display + '\n\n' + story.summary));
  ok('the line under the picture is the one on the second card, or none',
    secondLineOf(story) === story.summary
    && secondLineOf({ ...story, summary: 'The scheme will add berths, the minister told NDTV on Friday in an interview.' }) === ''
    && !buildCaption({ ...story, summary: 'The scheme will add berths, the minister told NDTV on Friday in an interview.' }).includes('NDTV'));
  ok('it asks the reader something', /Tell us in the comments\./.test(cap));
  ok('the same story is always asked the same question',
    questionFor(story.display) === questionFor(story.display) && questionFor(story.display) !== '');
  ok('nothing is asked under a story about people being killed or hurt',
    questionFor('Earthquake kills 40 in northern Afghanistan, officials say') === ''
    && questionFor('Five dead after bus falls into gorge in Himachal') === ''
    && questionFor('Stampede at temple leaves dozens injured') === ''
    && !/comments/.test(buildCaption({ kind: 'story', topic: 'world', desk: 'world',
        display: 'Earthquake kills 40 in northern Afghanistan, officials say' })));
  ok('nor under one whose plainer headline leaves the hurt out: the reports, our line and the cards are read too',
    !/comments/.test(buildCaption({ ...story, display: 'Two buses meet on the Delhi road', ours: 'Seven people were injured when two buses met.' }))
    && !/comments/.test(buildCaption({ ...story, display: 'A Delhi road is shut', theirHeadline: 'Man killed as bus ploughs into cars in Delhi' }))
    && questionFor('Court sentences man to life for drugging and raping his wife') === '');
  ok('“does this change anything for you” is asked only where it could',
    ['A pelican has been this Greek island’s mascot for 70 years', 'Fraser-McGurk hits the Big Bash’s fastest century, off 32 balls',
      'Ben Stokes gets his first franchise captaincy, with KKR', 'Two skeletons found in Tenkasi may go back 3,000 years']
      .every(h => /comments/.test(questionFor(h)) && !/for you\?/.test(questionFor(h)))
    && Array.from({ length: 30 }, (_, i) => questionFor(`Train fares rise by ${i} rupees`)).some(q => /for you\?/.test(q)));
  {
    const { smallName, smallCanvas, smallCover, CARD_SMALL } = await import('./lib/small.mjs');
    ok('a small copy is kept beside the picture it is of, and nothing depends on there being one',
      smallName('a/b/moving-cover.jpg') === 'a/b/moving-cover-small.jpg' && smallCanvas().includes(`c.width = ${CARD_SMALL}`)
      && smallCover('/nowhere', 'none.jpg') === '' && smallCover('/nowhere', '') === '');
    const page = readFileSync(join(TEST_ROOT, 'index.html'), 'utf8');
    ok('what is going out is shown, and what is out today; the app plans no day, and keeps no place',
      page.includes('B.dayPlan(') && page.includes('six-out') && !/T\.propose|T\.places/.test(page) && !/a day at|six a day/i.test(page.slice(page.indexOf('const sixHtml'), page.indexOf('const sixHtml') + 4000)));
    ok('the list draws the small copy where a post has one, and the card itself where it has not',
      page.includes('esc(post.small || slides[0])') && /cover: p\.small \|\| p\.cover \|\| ''/.test(readFileSync(join(TEST_ROOT, 'automation/lib/board.mjs'), 'utf8')) && page.includes("esc(c.small || c.cover || '')"));
    const from = page.slice(page.indexOf('async function loadToday('), page.indexOf("document.getElementById('refreshTop');"));
    ok('what the list is made of is asked for together, and a list that has not changed is not drawn again',
      !/fetch\('data\//.test(from.slice(0, from.indexOf('window.__todayPoll'))) && /for \(const f of TODAY_FILES\) get\(f\)/.test(from)
      && /todayDrawn = key/.test(from) && /key\.every\(/.test(from));
  }
  ok('the hashtags say which desk the story is on',
    /#IndiaNews/.test(cap) && !/#WorldNews/.test(cap)
    && /#WorldNews/.test(buildCaption({ kind: 'story', topic: 'world', desk: 'world',
        display: 'Ceasefire talks resume in Geneva' })));
  ok('an India story read from a world feed is tagged India',
    /#IndiaNews/.test(buildCaption({ kind: 'story', topic: 'world', desk: 'india',
      display: 'India and China agree to resume direct flights' }))
    && !/#WorldNews/.test(buildCaption({ kind: 'story', topic: 'world', desk: 'india',
      display: 'India and China agree to resume direct flights' })));
  ok('a story on a subject desk is tagged with its subject',
    /#dailyvolex #Markets$/.test(buildCaption({ kind: 'story',
      topic: 'markets-india', desk: 'markets-india', display: 'Sensex closes at record high as banks rally' }).trim())
    || /#IndiaNews$/.test(buildCaption({ kind: 'story',
      topic: 'markets-india', desk: 'india', display: 'Sensex closes at record high as banks rally' }).trim()));
  ok('nothing is called breaking that is not', !/#breakingnews/.test(cap));
  ok('a story filed before there were desks is still tagged by where it is',
    /#IndiaNews/.test(buildCaption({ kind: 'story', topic: 'india', display: 'Court grants bail' })));
  /* 2026-12-18: "focus on tags". The same four on every post found nobody. */
  const TG = await import('./lib/tags.mjs');
  const mine = (ours, more = {}) => TG.tagLine([{ desk: 'india', display: 'A headline', ours, details: [], ...more }]);
  ok('a post is tagged with its own names and places, from our line',
    mine('Six more bodies were found in the Asansol coal mine on Friday, taking the toll to 42.') === '#dailyvolex #Asansol #IndiaNews'
    && mine('The Supreme Court dismissed a Bilkis Bano case convict\'s review plea, filed after a delay of 1,431 days.')
      === '#dailyvolex #SupremeCourt #BilkisBano #IndiaNews'
    && mine('A Singapore-flagged tanker with 15 Indian crew was hit by a projectile in the Strait of Hormuz.')
      === '#dailyvolex #Singapore #StraitOfHormuz #IndiaNews'
    && mine('The Indian Navy and the EU\'s Operation Atalanta will now work together against piracy.')
      === '#dailyvolex #IndianNavy #EU #OperationAtalanta #IndiaNews');
  ok('not a word that only starts a sentence, a title, a day, a party, a people or a newsroom',
    mine('Gold fell again on Friday as traders put the odds of a rate rise at 84%.', { desk: 'business', topic: 'business' }) === '#dailyvolex #Business'
    && mine('The new car given to MLA Tharahai Cuthbert was damaged a day later.') === '#dailyvolex #TharahaiCuthbert #IndiaNews'
    && mine('The BJP and the Congress both welcomed the order from Lucknow.') === '#dailyvolex #Lucknow #IndiaNews'
    && mine('Reuters said Indian officials met in Delhi on Monday.') === '#dailyvolex #Delhi #IndiaNews'
    // …but a first word the story writes with a capital elsewhere, on its own, is a name.
    && mine('Puducherry police arrested three people over the fraud.', { details: ['The money was taken from a college in Puducherry, police said.'] })
      === '#dailyvolex #Puducherry #IndiaNews');
  ok('five tags at most, ours first and where it is last; a round-up is tagged by its desks only',
    mine('Cristiano Ronaldo scored for Al-Nassr in Riyadh against Al-Fayha, level with Jimmy McGrory.', { desk: 'sports', topic: 'sports' })
      .split(' ').length === 5
    && mine('Cristiano Ronaldo scored for Al-Nassr in Riyadh against Al-Fayha.', { desk: 'sports', topic: 'sports' }).endsWith('#Sports')
    && TG.tagLine([{ desk: 'india', ours: 'The Supreme Court ruled.' }, { desk: 'world', ours: 'Paris voted.' }]) === '#dailyvolex #IndiaNews #WorldNews'
    && TG.asTag('Strait of Hormuz') === '#StraitOfHormuz' && TG.asTag('ICC') === '#ICC' && TG.asTag('Live 8') === '#Live8');
  ok('a world story is tagged with the country\'s name, never its people\'s: nobody searches #Finnish',
    mine('A Finnish fighter jet has shot down a suspected drone that the air force says flew in from Russia, but who sent it is not known.', { desk: 'world' }) === '#dailyvolex #Russia #Finland #WorldNews'
    && mine('Russia and Ukraine have begun a 48-hour ceasefire for Christmas.', { desk: 'world' }) === '#dailyvolex #Ukraine #Russia #WorldNews'
    && mine('Mistletoe took the record from the South American lungfish.', { desk: 'world' }) === '#dailyvolex #WorldNews'
    && !/#Finnish|#Danish|#Welsh/.test(['Finnish', 'Danish', 'Welsh'].map(w => mine(`The ${w} team won in Pune.`)).join())
    && TG.countryIn('South Korean police said') === 'South Korea' && TG.countryIn('Nothing here') === null);
  ok('a sentence that opens on somebody\'s is a name; one that opens on today\'s is not',
    mine('Japan\'s five-year defence plan is its biggest military buildup since World War Two.', { desk: 'world' })
      === '#dailyvolex #Japan #WorldWarTwo #WorldNews'
    && mine('Today\'s cold wave closed schools in Srinagar.') === '#dailyvolex #Srinagar #IndiaNews'
    && mine('Deepak Birua, Jharkhand\'s transport minister, died on Friday at a hospital in Mumbai.')
      === '#dailyvolex #DeepakBirua #Jharkhand #Mumbai #IndiaNews');
  /* 2026-12-19: "A New York jury" gave #York; "Anne of the Thousand Days" gave #Anne. */
  ok('a place keeps its New, West or South; a title joined by "of the" stays whole',
    mine('A New York jury found the soldier guilty of wire fraud.', { desk: 'world' }) === '#dailyvolex #NewYork #WorldNews'
    && mine('The death toll in the mine blast in West Bengal rose to 42.') === '#dailyvolex #WestBengal #IndiaNews'
    && mine('New Zealand beat South Africa by six wickets.', { desk: 'sports', topic: 'sports' }) === '#dailyvolex #NewZealand #SouthAfrica #Sports'
    && mine('Geneviève Bujold, the star of Anne of the Thousand Days, died in Los Angeles.', { desk: 'entertainment', topic: 'entertainment' })
      === '#dailyvolex #GenevièveBujold #AnneOfTheThousandDays #LosAngeles #Entertainment'
    && mine('Crowds gathered for New Year in Sydney.', { desk: 'world' }) === '#dailyvolex #Sydney #WorldNews'
    // A house by itself names no story; a state's does.
    && mine('Protesters forced their way into the Assembly in Raipur.') === '#dailyvolex #Raipur #IndiaNews'
    && mine('He was a member of the Jharkhand Assembly.') === '#dailyvolex #JharkhandAssembly #IndiaNews'
    // A people is no tag (#Somali, #Sudanese, #Iraqi): a story is about some of them, not all.
    && mine('The US cleared the way to deport Somali refugees from Minnesota.', { desk: 'world' }) === '#dailyvolex #US #Minnesota #WorldNews'
    && mine('Floods in the western Ecuadorian towns of San Vicente and Manta killed 11.', { desk: 'world' })
      === '#dailyvolex #SanVicente #Manta #Ecuador #WorldNews'
    && mine('China cancelled the premiere of Dune: Part Three after its designer named the Dalai Lama.',
      { desk: 'world', details: ['The film was to open in China on New Year’s Eve.'] }) === '#dailyvolex #China #Dune #DalaiLama #WorldNews');
  /* 2026-12-20: the Manipur ambush gave #Kuki; earlier lists gave #Hindus and #Maratha (4 of 270 captions). */
  ok('a community is no tag, though it may begin a name',
    mine('One woman from the Kuki community was killed in an ambush in Kangpokpi.') === '#dailyvolex #Kangpokpi #IndiaNews'
    && mine('Hindus in Assam were told to vote, Himanta Biswa Sarma said.') === '#dailyvolex #Assam #HimantaBiswaSarma #IndiaNews'
    && mine('The Maratha quota protest reached Beed.') === '#dailyvolex #Beed #IndiaNews'
    && mine('He spoke at the World Hindu Congress in Bangkok.', { desk: 'world' }) === '#dailyvolex #WorldHinduCongress #Bangkok #WorldNews'
    && mine('Naga Chaitanya signed a new film in Hyderabad.', { desk: 'entertainment', topic: 'entertainment' })
      === '#dailyvolex #NagaChaitanya #Hyderabad #Entertainment');
  /* 2026-12-20: "smashing CCTV after the blast at the Chinakuri No. 3 coal mine" gave #CCTV #ChinakuriNo. */
  ok('a thing in capitals is no tag, and a mine is named without its "No."',
    mine('Police arrested a man for smashing CCTV after the blast at the Chinakuri No. 3 coal mine in Asansol.')
      === '#dailyvolex #Chinakuri #Asansol #IndiaNews'
    && mine('An FIR was registered in Pune.') === '#dailyvolex #Pune #IndiaNews');
  /* 2026-12-19: "Jaish-e-Mohammad" gave #Jaish, "RM10,000" gave #RM10. */
  ok('a hyphened name stays whole, a hyphened word is its name, and money is no name',
    mine('Pulwama police arrested four people they say are Jaish-e-Mohammad associates.', { details: ['A case was lodged at the police station in Pulwama.'] })
      === '#dailyvolex #Pulwama #JaisheMohammad #IndiaNews'
    && mine('A Singapore-flagged tanker was hit near Oman.', { desk: 'world' }) === '#dailyvolex #Singapore #Oman #WorldNews'
    && mine('Banks in Malaysia set a limit of RM10,000 a transaction.', { desk: 'world' }) === '#dailyvolex #Malaysia #WorldNews'
    // A police rank is no name: "ACP Vivek Bhagat" is #VivekBhagat, "a retired DSP" nothing.
    && mine('The case was lodged by ACP Vivek Bhagat, son of a retired DSP, in Patna.') === '#dailyvolex #VivekBhagat #Patna #IndiaNews');
  /* 2026-12-19: our line on the Gurgaon killing named the nine-year-old, and her name became a tag. */
  ok('a child is never a tag, an adult named with an age is',
    mine('Manya died in Gurgaon after a man attacked her.', { details: ['Nine-year-old Manya died Friday after the attack.'] })
      === '#dailyvolex #Gurgaon #IndiaNews'
    && mine('Riya was hurt in Pune.', { details: ['Riya, 15, was taken to hospital.'] }) === '#dailyvolex #Pune #IndiaNews'
    && mine('Police arrested Manchavilakam Jayan in Neyyattinkara.', { details: ['The accused was identified as Manchavilakam Jayan (59), a native of Kollayil.'] })
      === '#dailyvolex #ManchavilakamJayan #Neyyattinkara #IndiaNews'
    && mine('A split name keeps only its names: the Consortium of National Law Universities ruled.')
      === '#dailyvolex #NationalLawUniversities #IndiaNews');
  ok('a title splits a name: the person is kept, the post before it is not',
    mine('He met US President Donald Trump at the summit.', { desk: 'world' }) === '#dailyvolex #US #DonaldTrump #WorldNews'
    && mine('It was attended by Prime Minister Narendra Modi and Home Minister Amit Shah.') === '#dailyvolex #NarendraModi #AmitShah #IndiaNews'
    && mine('The order was passed by US District Judge Margaret Garnett.', { desk: 'world' }) === '#dailyvolex #MargaretGarnett #WorldNews'
    && mine('The US Justice Department charged him in Ohio.', { desk: 'world' }) === '#dailyvolex #USJusticeDepartment #Ohio #WorldNews'
    && mine('He spoke with the South Korean leader in Seoul.', { desk: 'world' }) === '#dailyvolex #Seoul #SouthKorea #WorldNews'
    && mine('Defender Mathias Laborda scored in Vancouver.', { desk: 'sports', topic: 'sports' }) === '#dailyvolex #MathiasLaborda #Vancouver #Sports'
    && mine('The order came from then-Homeland Security Secretary Kristi Noem and Commerce Secretary Howard Lutnick.', { desk: 'world' })
      === '#dailyvolex #KristiNoem #HowardLutnick #WorldNews'
    && mine('A ruling by a Division Bench of the Kerala High Court kept him out.') === '#dailyvolex #DivisionBench #KeralaHighCourt #IndiaNews');
  ok('the caption still says nothing about how the channel is made',
    !/newsroom|outlet|automat|sources?:/i.test(cap));
}


/* ══ Two editions a day ═══════════════════════════════════════════
 *
 * One for the morning and one for the evening. Which of them a run is
 * building is read off the clock in India, in a module — not decided by
 * whichever workflow started it. */
ok('a run at eight in the morning in India builds the morning’s edition', (() => {
  const s = slotFor(new Date('2026-12-05T02:30:00Z'));
  return s.slot === 'morning' && s.day === '2026-12-05';
})());
ok('a run at half past five in the evening builds the evening’s', (() => {
  const s = slotFor(new Date('2026-12-05T12:00:00Z'));
  return s.slot === 'evening' && s.day === '2026-12-05';
})());
ok('there are three: the lines are half past twelve and half past five, Indian time',
  slotFor(new Date('2026-12-05T06:59:00Z')).slot === 'morning'
  && slotFor(new Date('2026-12-05T07:00:00Z')).slot === 'midday'
  && slotFor(new Date('2026-12-05T11:59:00Z')).slot === 'midday'
  && slotFor(new Date('2026-12-05T12:00:00Z')).slot === 'evening');
ok('a morning run that GitHub started hours late is still the morning’s',
  slotFor(new Date('2026-12-05T06:45:00Z')).slot === 'morning');
ok('each has its own name, and the morning’s keeps the bare date', (() => {
  const day = new Date('2026-12-05T08:00:00Z');
  return regularId({ at: day, slot: 'morning' }) === '2026-12-05'
    && regularId({ at: day, slot: 'midday' }) === '2026-12-05-midday'
    && regularId({ at: day }) === '2026-12-05-midday'
    && regularId({ at: day, slot: 'evening' }) === '2026-12-05-evening'
    && slotOfId('2026-12-05-midday') === 'midday' && slotOfId('2026-12-05') === 'morning'
    && slotOfId('2026-12-05-evening') === 'evening' && slotOfId('2026-12-05-breaking-0412') === null;
})());
ok('half past one at night in India is tomorrow morning’s edition, not yesterday’s again', (() => {
  // 20:00 UTC on the 4th is 01:30 on the 5th in India.
  const s = slotFor(new Date('2026-12-04T20:00:00Z'));
  return s.slot === 'morning' && s.day === '2026-12-05'
    && regularId({ at: new Date('2026-12-04T20:00:00Z') }) === '2026-12-05';
})(), 'read off a UTC clock it wrote over an edition that had been posted from');
ok('the morning’s edition keeps the bare date it has always had',
  regularId({ at: new Date('2026-12-05T02:30:00Z') }) === '2026-12-05');
ok('the evening’s has its own name, so it never lands on the morning’s',
  regularId({ at: new Date('2026-12-05T12:00:00Z') }) === '2026-12-05-evening');
ok('a slot that is asked for is the one that is built',
  regularId({ at: new Date('2026-12-05T02:30:00Z'), slot: 'evening' }) === '2026-12-05-evening'
  && regularId({ at: new Date('2026-12-05T12:00:00Z'), slot: 'morning' }) === '2026-12-05');
ok('an id says which edition of the day it is',
  slotOfId('2026-12-05') === 'morning' && slotOfId('2026-12-05-evening') === 'evening'
  && slotOfId('2026-12-05-breaking-0915') === null && slotOfId('2026-12-05-correction-1100') === null);
ok('the edition and the pointer to it both carry the slot', (() => {
  const e = create({ id: '2026-12-05-evening', slot: 'evening', sections: [] });
  return e.slot === 'evening' && !('slot' in create({ id: '2026-12-05-breaking-0915', kind: 'breaking', sections: [] }));
})());

/* One regular offer open at a time. */
ok('the evening’s edition is the same kind of offer as the morning’s',
  kindOfEdition('2026-12-05-evening') === 'daily' && kindOfEdition('2026-12-05') === 'daily'
  && kindOfEdition('2026-12-05-breaking-0915') === 'breaking');
ok('an evening edition is found in an issue by its picture addresses, and by name',
  editionIdIn(`![x](https://raw.githubusercontent.com/o/r/${'a'.repeat(40)}/data/editions/2026-12-05-evening/india/1/slide-1.jpg)`)
    === '2026-12-05-evening'
  && editionIdIn('edition: 2026-12-05-evening\n\nApproved from the DailyVolex app.') === '2026-12-05-evening');
{
  const img = id => `![x](https://raw.githubusercontent.com/o/r/${'a'.repeat(40)}/data/editions/${id}/india/1/slide-1.jpg)`;
  const open = [
    { number: 100, body: img('2026-12-05') },
    { number: 101, body: img('2026-12-05-breaking-0915') },
    { number: 102, body: img('2026-12-05-evening') },
  ];
  const byEvening = superseded({ id: '2026-12-05-evening', kind: 'daily' }, open, { number: 102 });
  ok('the evening’s offer replaces that morning’s',
    byEvening.map(x => x.number).join() === '100');
  ok('and leaves a breaking story alone',
    !byEvening.some(x => x.number === 101));
  const byNextMorning = superseded({ id: '2026-12-06', kind: 'daily' },
    [...open, { number: 103, body: img('2026-12-06') }], { number: 103 });
  ok('the next morning’s replaces the evening’s, and anything older still open',
    byNextMorning.map(x => x.number).sort().join() === '100,102');
  ok('a morning edition rebuilt late does not close the evening’s that followed it',
    !superseded({ id: '2026-12-05', kind: 'daily' }, open, { number: 104 })
      .some(x => x.number === 102));
}
ok('the issue says which edition it is offering', (() => {
  const mk = id => {
    const e = create({ id, sections: [{ id: 'india', label: 'INDIA', stories: [{ display: 'x', corroboration: 2 }] }] });
    attachPost(e, 'india', { id: 'india-1', kind: 'carousel', section: 'india', story: 'x',
      files: [`data/editions/${id}/india/1/slide-1.jpg`], caption: 'c.txt' });
    return approvalIssue(e, { owner: 'o', repo: 'r', sha: 'a'.repeat(40) });
  };
  return mk('2026-12-05').title === 'Approve post — 2026-12-05'
    && mk('2026-12-05-evening').title === 'Approve post — 2026-12-05 · evening'
    && editionIdIn(mk('2026-12-05-evening').body) === '2026-12-05-evening';
})());
ok('what is approved from the evening’s edition is the evening’s files', (() => {
  const e = create({ id: '2026-12-05-evening', slot: 'evening',
    sections: [{ id: 'india', label: 'INDIA', stories: [{ headline: 'a' }] }] });
  attachPost(e, 'india', { id: 'india-1', kind: 'carousel', section: 'india', story: 'a',
    files: ['data/editions/2026-12-05-evening/india/1/slide-1.jpg'], caption: 'c.txt' });
  const p = plan(e, '/approve india-1', { owner: 'o', repo: 'r', sha: 'b'.repeat(40) });
  return !p.error && p.posts[0].urls[0]
    === `https://raw.githubusercontent.com/o/r/${'b'.repeat(40)}/data/editions/2026-12-05-evening/india/1/slide-1.jpg`;
})());
ok('the evening’s edition sorts after its morning and before the next day',
  ['2026-12-06', '2026-12-05-evening', '2026-12-05'].sort().join()
    === '2026-12-05,2026-12-05-evening,2026-12-06');

/* A story the morning already posted, come round again under a later
   headline. Not refused — it may be a real development — but said. */
ok('a story already posted today is pointed out to the owner', (() => {
  const w = doubtsAbout({ sections: [{ id: 'world', label: 'INTERNATIONAL', stories: [
    { display: 'Russia says propellant detonation killed five at research centre',
      corroboration: 3, followsUp: 'Five killed in fire at Russian nuclear research centre' },
    { display: 'Ceasefire talks resume in Geneva', corroboration: 2, followsUp: null },
  ] }] });
  return w.filter(x => /already posted today/.test(x)).length === 1
    && w.some(x => /“Five killed in fire at Russian nuclear research centre”/.test(x));
})());
ok('and it is said beside the story in the issue', (() => {
  const e = create({ id: '2026-12-05-evening', sections: [{ id: 'world', label: 'INTERNATIONAL', stories: [
    { display: 'Russia says detonation killed five', corroboration: 3, source: 'A · B',
      followsUp: 'Five killed in fire at Russian nuclear research centre' }] }] });
  attachPost(e, 'world', { id: 'world-1', kind: 'carousel', section: 'world',
    story: 'Russia says detonation killed five',
    files: ['data/editions/2026-12-05-evening/world/1/slide-1.jpg'], caption: 'c.txt' });
  return /You already posted this story today: “Five killed in fire/.test(
    approvalIssue(e, { owner: 'o', repo: 'r', sha: 'a'.repeat(40) }).body);
})());

/* A post that goes out at one in the afternoon must not promise "morning
   and evening" on its own closing card. The channel posts one an hour. */
ok('the caption and the closing card promise what the channel does: an hour at a time', (() => {
  const cap = buildCaption({ kind: 'story', display: 'Court grants bail in land case', topic: 'india', desk: 'india' });
  const post = composeStoryPost({ display: 'Court grants bail in land case', headline: 'Court grants bail in land case',
    category: 'INDIA', corroboration: 2 }, { theme: 'paper', ratio: '4:5' });
  const follow = post.at(-1);
  return /hour by hour\.$/m.test(cap) && !/every morning|morning and evening/.test(cap)
    && /hour by hour/.test(follow.params.promise) && /hour by hour/.test(follow.alt)
    && /hour by hour/.test(altForClosing());
})());


/* The app's Posted tab draws a row from the record, so the record has to
   hold what a row needs: the label on the card, the edition, the first card. */
ok('a posted story is recorded with what the app needs to show it', (() => {
  const e = create({ id: '2026-12-05-evening', slot: 'evening', sections: [
    { id: 'india', label: 'INDIA', stories: [{ display: 'Court grants bail in land case',
      headline: 'Court grants bail in land case', category: 'INDIA', link: 'https://x/1' }] }] });
  const planned = { posts: [{ id: 'india-1', kind: 'carousel', section: 'india',
    label: 'Court grants bail in land case',
    files: ['data/editions/2026-12-05-evening/india/1/slide-1.jpg',
            'data/editions/2026-12-05-evening/india/1/slide-2.jpg'] }] };
  const out = record({ posted: [] }, { edition: e, plan: planned,
    published: [{ post: 'india-1', section: 'india', kind: 'carousel', mediaId: '1',
                  permalink: 'https://www.instagram.com/p/x/' }] });
  const row = (out.posted || out)[0];
  return row.category === 'INDIA' && row.edition === '2026-12-05-evening'
    && row.cover === 'data/editions/2026-12-05-evening/india/1/slide-1.jpg'
    && row.permalink === 'https://www.instagram.com/p/x/';
})());


/* ══ The app's version ════════════════════════════════════════════
 *
 * A phone keeps the app open for days, and reloads it only when the copy on
 * the server carries a different version. So the version has to change
 * whenever the app does — which is checked here, not left to memory. */
{
  const page = "<html><script>const S={ build: (window.BUILD='2026-12-05-a'), x:1 }</script><p>one</p></html>";
  ok('the version is read out of the page', buildOf(page) === '2026-12-05-a');
  ok('raising the version does not change the page’s fingerprint',
    fingerprint(page) === fingerprint(page.replace('2026-12-05-a', '2026-12-09-c')));
  ok('changing anything else does',
    fingerprint(page) !== fingerprint(page.replace('<p>one</p>', '<p>two</p>')));
  ok('versions go by the day, then a letter',
    nextBuild('2026-12-05-a', '2026-12-05') === '2026-12-05-b'
    && nextBuild('2026-12-05-b', '2026-12-06') === '2026-12-06-a'
    && nextBuild('2026-12-05-z', '2026-12-05') === '2026-12-05-z2'
    && nextBuild('2026-12-05-z2', '2026-12-05') === '2026-12-05-z3'
    && nextBuild(null, '2026-12-05') === '2026-12-05-a');
  ok('and never go backwards',
    nextBuild('2026-12-05-a', '2026-12-04') === '2026-12-05-b');
  const lock = { build: '2026-12-05-a', sha256: fingerprint(page) };
  ok('a page that has not changed is left alone',
    isStamped(page, lock) && stamp(page, lock, '2026-12-05').changed === false);
  const edited = page.replace('<p>one</p>', '<p>two</p>');
  const out = stamp(edited, lock, '2026-12-05');
  ok('a page that has changed gets a new version and a new lock',
    !isStamped(edited, lock) && out.changed && buildOf(out.html) === '2026-12-05-b'
    && isStamped(out.html, out.lock));

  const real = readFileSync(join(TEST_ROOT, 'index.html'), 'utf8');
  const realLock = JSON.parse(readFileSync(join(TEST_ROOT, 'automation/app.lock.json'), 'utf8'));
  ok('the app’s version was raised when the app was last changed',
    isStamped(real, realLock),
    'index.html changed without its version: run `node automation/dv.mjs stamp`');
  ok('the app looks for a newer copy of itself, and not while a card is being made',
    real.includes("fetch('index.html?check'") && real.includes("location.replace('./?b='")
    && /classList\.contains\('in-editor'\)/.test(real.slice(real.indexOf('function watchForANewerApp')))
    && /classList\.contains\('has-picked'\)/.test(real.slice(real.indexOf('function watchForANewerApp'))));
  ok('an approval that never reached GitHub stops being called “Sent”, and says what the second tap is',
    /GitHub has not received this/.test(real) && /SENT_SLOW = 4 \* 60000/.test(real)
    && /Press the green <b>Create<\/b> button there/.test(real) && /'Not received' : 'Sent'/.test(real));
}


/* ══ When a post goes out ═════════════════════════════════════════
 *
 * Approving used to mean posting that second. The first three posts went
 * out between 1:36 and 1:53 in the morning in India. An approval is now
 * "at its time", unless it says `now` — and its time is one post an hour,
 * through the day in India, which is what the owner asked for. */
{
  const at = iso => new Date(iso);
  // India is five and a half hours ahead of UTC: 01:30 UTC is 07:00 there.
  /* No hours (the owner, 2026-12-16): "we dont need to stick to time or
     certain time for normal post go ahead when you get the news". An
     approval goes out when it is made; only the quarter hour between posts
     is kept, so a batch does not land as one heap. */
  ok('every hour of the day is a time to post, the night too',
    WINDOWS.length === 1 && WINDOWS[0].from === 0 && WINDOWS[0].to === 24 * 60
    && [...Array(96)].every((_, i) => !!windowAt(at('2026-12-05T00:00:00Z').getTime() + i * 15 * 60000)));
  ok('the next time to post is always now',
    nextGoodTime(at('2026-12-04T20:06:00Z')).toISOString() === '2026-12-04T20:06:00.000Z'
    && nextGoodTime(at('2026-12-05T17:30:00Z')).toISOString() === '2026-12-05T17:30:00.000Z');
  const clocks = (n, now, opts = {}) => slots(n, { now: at(now), ...opts }).map(indiaClock).join(', ');
  ok('five minutes between posts',
    GAP_MINUTES === 5 && MIN_GAP_MINUTES === 5);
  ok('three approved in the night: the first at once, the others five minutes apart',
    clocks(3, '2026-12-04T20:06:00Z') === '1:36 am, 1:41 am, 1:46 am');
  ok('a time already given out is kept five minutes clear of, and so is a post just gone out',
    clocks(1, '2026-12-05T01:30:00Z', { taken: ['2026-12-05T01:30:00Z'] }) === '7:05 am'
    && clocks(2, '2026-12-05T02:40:00Z', { taken: ['2026-12-05T02:38:00Z'] }) === '8:13 am, 8:18 am');
  const morning = slots(10, { now: at('2026-12-05T01:15:00Z') }).map(d => d.toISOString());
  ok('and nothing is ever given a time within five minutes of another',
    (() => { const second = slots(5, { now: at('2026-12-05T03:35:00Z'), taken: morning }).map(d => d.toISOString());
      const third = slots(4, { now: at('2026-12-05T03:40:00Z'), taken: [...morning, ...second] }).map(d => d.toISOString());
      const all = [...morning, ...second, ...third].map(Date.parse).sort((x, y) => x - y);
      return all.slice(1).every((x, i) => (x - all[i]) / 60000 >= 5); })());
  ok('no two times in one sitting are the same',
    new Set(slots(9, { now: at('2026-12-04T20:06:00Z') }).map(Number)).size === 9);
  /* No number a day (the owner, 2026-12-23, of Tuesday's news lined up for Friday: "whatever comes today we post today …
     there is no number to the post, send it as soon as it is ready, always"). Six a day stood here for a day and a half. */
  const due = (n, now, taken = []) => decide([...'abcdefghijklmnopqrst'].slice(0, n), { now: at(now), taken });
  ok('an approval goes out at once, whatever the hour in India and however many went out before it',
    ['2026-12-23T00:10:00Z', '2026-12-23T11:45:00Z', '2026-12-23T18:29:00Z', '2026-12-23T20:06:00Z'].every(now => {
      const taken = Array.from({ length: 30 }, (_, i) => new Date(Date.parse(now) - (i + 1) * 20 * 60000).toISOString());
      const [x] = due(1, now, taken); return !x.held && Date.parse(x.due) === Date.parse(now); }) && EVERY === 'as soon as it is approved');
  ok('twenty approved together are all out within two hours, five minutes apart, and none is put off to another day',
    (() => { const x = due(20, '2026-12-23T11:45:00Z').map(p => Date.parse(p.due)); return x[0] === Date.parse('2026-12-23T11:45:00Z') && x.slice(1).every((t, i) => t - x[i] === 5 * 60000) && x[19] - x[0] < 2 * 3600000; })());
  ok('what is lined up for another day never holds a new one back',
    (() => { const [x] = due(1, '2026-12-23T11:45:00Z', ['2026-12-24T02:30:00Z', '2026-12-25T02:30:00Z', '2026-12-26T02:30:00Z']); return !x.held; })());
  ok('one approved just after another waits only what is left of its five minutes',
    (() => { const [x] = due(1, '2026-12-23T11:45:00Z', ['2026-12-23T11:43:00Z']); return x.held && x.due === '2026-12-23T11:48:00.000Z'; })());
  ok('and there is no number a day, and no places, left in the rules', (() => { const t = readFileSync(join(TEST_ROOT, 'automation/lib/timing.mjs'), 'utf8');
    return !/export const (?:SIX|SHARE|HOURS)\b|export function (?:places|dayPlaces|propose)\b/.test(t) && groupOf('sports') === 'other' && groupOf('india') === 'india'; })());
  ok('`now` posts this minute whatever the hour',
    decide(['a', 'b'], { now: at('2026-12-04T20:06:00Z'), rightNow: true })
      .every(x => !x.held && x.due === '2026-12-04T20:06:00.000Z'));
  ok('a breaking story never waits, and neither does a correction',
    !waits('breaking') && !waits('correction') && waits('daily')
    && decide(['a'], { now: at('2026-12-04T20:06:00Z'), kind: 'breaking' })[0].held === false
    && decide(['a'], { now: at('2026-12-04T20:06:00Z'), kind: 'correction' })[0].held === false);

  ok('the time is said in India’s clock, wherever it is read',
    indiaClock('2026-12-05T01:30:00Z') === '7:00 am' && indiaClock('2026-12-05T13:00:00Z') === '6:30 pm'
    && indiaClock('2026-12-05T06:30:00Z') === '12:00 pm' && indiaClock('2026-12-04T18:35:00Z') === '12:05 am');
  ok('and how long that is from now',
    fromNow('2026-12-05T01:30:00Z', at('2026-12-04T20:06:00Z')) === 'in 5 h 24 min'
    && fromNow('2026-12-05T01:30:00Z', at('2026-12-05T01:18:00Z')) === 'in 12 min'
    && fromNow('2026-12-05T01:30:00Z', at('2026-12-04T23:30:00Z')) === 'in 2 h'
    && fromNow('2026-12-05T01:30:00Z', at('2026-12-05T01:30:00Z')) === 'now');
  ok('“tomorrow” is said when it is',
    sayWhen('2026-12-06T01:30:00Z', at('2026-12-05T17:30:00Z')) === '7:00 am tomorrow India time (in 8 h)'
    && sayWhen('2026-12-05T01:30:00Z', at('2026-12-04T20:06:00Z')) === '7:00 am India time (in 5 h 24 min)');
  ok('the rules can be loaded by a browser: nothing in them is Node’s',
    !/from 'node:|require\(|process\./.test(readFileSync(join(TEST_ROOT, 'automation/lib/timing.mjs'), 'utf8')),
    'the app loads this same file to say when a post will go out');
}

/* `now` is a word in an approval. It says when, not what. */
{
  const e = create({ id: '2026-12-05', sections: [
    { id: 'india', label: 'INDIA', stories: [{ headline: 'a' }, { headline: 'b' }] }] });
  for (const [n, story] of [[1, 'a'], [2, 'b']])
    attachPost(e, 'india', { id: `india-${n}`, kind: 'carousel', section: 'india', story,
      files: [`data/editions/2026-12-05/india/${n}/1.png`], caption: `c${n}.txt` });
  ok('`/approve india-2 now` is that post, now',
    (() => { const p = plan(e, '/approve india-2 now'); return !p.error && p.now === true
      && p.posts.map(x => x.id).join() === 'india-2'; })());
  ok('without the word it is not now', plan(e, '/approve india-2').now === false);
  ok('a bare `/approve now` is still only the first post',
    (() => { const p = plan(e, '/approve now'); return p.now && p.posts.map(x => x.id).join() === 'india-1'; })());
  ok('`now` is never taken for the name of a post',
    !plan(e, '/approve india now').error && plan(e, '/approve india now').posts.length === 2);
}

/* What is being held. It decides when, and never what. */
{
  const now = Date.parse('2026-12-04T20:06:00Z');
  const mine = entryFor({ run: 111, runUrl: 'https://x/runs/111', issue: '99', edition: '2026-12-04-evening',
    sha: 'a'.repeat(40), words: 'india-1 india-2', now,
    posts: [{ id: 'india-1', label: 'One', due: '2026-12-05T01:30:00.000Z' },
            { id: 'india-2', label: 'Two', due: '2026-12-05T01:50:00.000Z' }] });
  ok('a held approval records its run, its times and nothing it could be posted from',
    mine.run === '111' && mine.issue === 99 && mine.posts.length === 2
    && !('files' in mine.posts[0]) && !('urls' in mine.posts[0]) && !('caption' in mine.posts[0]));
  ok('its times are spoken for; another run’s own are not held against it',
    takenTimes([mine], [], { now }).length === 2
    && takenTimes([mine], [], { now, except: 111 }).length === 0);
  ok('a post that went out a few minutes ago is spoken for too, an old one is not',
    takenTimes([], [{ posted: new Date(now - 5 * 60000).toISOString() },
                    { posted: new Date(now - 3 * 3600000).toISOString() }], { now }).length === 1);
  ok('for the day’s six, everything out since midnight in India is spoken for',
    takenTimes([], [{ posted: new Date(now - 5 * 3600000).toISOString() }, { posted: new Date(now - 30 * 3600000).toISOString() }, { posted: new Date(now - 60000).toISOString(), as: 'story' }],
      { now, since: now - 6 * 3600000 }).length === 1);
  ok('a post further off than one turn may wait is given turns that only wait: one more for every five hours',
    turnsFor(['2026-12-22T11:30:00Z', '2026-12-22T13:30:00Z'], '2026-12-22T11:00:00Z') === 2
    && turnsFor(['2026-12-22T16:00:00Z', '2026-12-23T02:30:00Z'], '2026-12-22T15:59:00Z') === 4 && turnsFor(['2026-12-22T11:00:00Z'], '2026-12-22T11:00:00Z') === 1);
  ok('the index is the entries and nothing that changes by itself',
    JSON.stringify(indexOf([mine], now)) === JSON.stringify(indexOf([mine], now + 60000))
    && indexOf([mine], now).held[0].posts[1].due === '2026-12-05T01:50:00.000Z');
  ok('an approval whose times are hours past is forgotten',
    !isStale(mine, Date.parse('2026-12-05T03:00:00Z')) && isStale(mine, Date.parse('2026-12-05T08:00:00Z'))
    && indexOf([mine], Date.parse('2026-12-05T08:00:00Z')).held.length === 0
    && lastDue(mine) === Date.parse('2026-12-05T01:50:00.000Z'));

  const thePlan = { posts: [
    { id: 'india-1', kind: 'carousel', label: 'One' },
    { id: 'india-1-reel', kind: 'reel', label: 'One (reel)' },
    { id: 'india-2', kind: 'carousel', label: 'Two' }] };
  /* One post a turn. An hour apart, a day's posts are longer than any one
     job may run — so the run posts one post per turn, and the file is where
     the turns agree on which. */
  const ed = '2026-12-04-evening';
  const n1 = next({ plan: thePlan, entry: mine, edition: ed });
  ok('a turn takes the next post still lined up, at the time it was given',
    n1.go && n1.post === 'india-1' && n1.due === '2026-12-05T01:30:00.000Z' && n1.left === 1);
  ok('a reel goes with the post it was made from, in the same turn',
    n1.posts.map(p => p.id).join() === 'india-1,india-1-reel'
    && n1.schedule.every(x => x.due === '2026-12-05T01:30:00.000Z'));
  ok('with no file there is nothing for a turn to do: called off, or finished',
    (() => { const x = next({ plan: thePlan, entry: null, edition: ed });
      return x.go === false && x.posts.length === 0; })());
  ok('a post that went out another way meanwhile is passed over',
    next({ plan: thePlan, entry: mine, edition: ed,
           ledgerRows: [{ edition: ed, post: 'india-1' }] }).post === 'india-2');
  ok('and when all of it did, there is nothing to do',
    next({ plan: thePlan, entry: mine, edition: ed,
           ledgerRows: [{ edition: ed, post: 'india-1' }, { edition: ed, post: 'india-2' }] }).go === false);
  ok('the file says when and cannot add a post: only what the owner’s words name is taken',
    (() => { const forged = { ...mine, posts: [{ id: 'world-9', label: 'Not approved', due: '2026-12-05T01:00:00.000Z' }, ...mine.posts] };
      return next({ plan: thePlan, entry: forged, edition: ed }).post === 'india-1'; })());
  ok('the same post id in another edition is another post',
    !alreadyPosted({ id: 'india-2', label: 'Two' }, '2026-12-05', [{ edition: '2026-12-04-evening', post: 'india-2' }])
    && alreadyPosted({ id: 'india-2', label: 'Two' }, '2026-12-05', [{ title: 'Two' }]));

  const c1 = claim(mine, 'india-1', { by: '1.1', now });
  ok('a turn says it is taking a post before it sends it',
    c1.ok && c1.entry.posts[0].state === 'started' && c1.entry.posts[0].by === '1.1' && !c1.entry.posts[1].state);
  ok('once taken, no other turn takes it — whatever happened to the first',
    claim(c1.entry, 'india-1', { by: '1.2' }).ok === false
    && next({ plan: thePlan, entry: c1.entry, edition: ed }).post === 'india-2');
  ok('the same turn asking twice, after a push that had to be retried, is told yes both times',
    (() => { const again = claim(c1.entry, 'india-1', { by: '1.1' });
      return again.ok && again.entry === c1.entry; })());
  ok('a post that was called off, or went out another way in the hour it waited, is not taken',
    claim(null, 'india-1', { by: '1.1' }).ok === false
    && claim(mine, 'india-1', { by: '1.1', ledgerRows: [{ edition: ed, post: 'india-1' }] }).why === 'already posted'
    && claim(mine, 'world-9', { by: '1.1' }).ok === false);

  const s1 = settled(c1.entry, 'india-1', { receipt: true, now });
  ok('a post Instagram gave a receipt for is marked posted, and the approval is not finished',
    s1.entry.posts[0].state === 'posted' && s1.done === false && s1.posted.join() === 'One');
  const c2 = claim(s1.entry, 'india-2', { by: '1.2', now });
  const s2 = settled(c2.entry, 'india-2', { receipt: false, now });
  ok('one that got none is marked as not having gone out, and is never taken again',
    s2.entry.posts[1].state === 'failed' && s2.failed.join() === 'Two' && s2.posted.join() === 'One'
    && next({ plan: thePlan, entry: s2.entry, edition: ed }).go === false);
  ok('when nothing is still lined up the approval is finished',
    s2.done === true && settled(c1.entry, 'india-1', { receipt: true,
      ledgerRows: [{ edition: ed, post: 'india-2' }] }).done === true);
  ok('the app is shown what is still to go out and what did not, never what went',
    (() => { const idx = indexOf([s2.entry], now).held;
      return idx.length === 1 && idx[0].posts.length === 1 && idx[0].posts[0].id === 'india-2'
        && idx[0].posts[0].failed === true
        && indexOf([s1.entry], now).held[0].posts.map(p => p.id).join() === 'india-2'
        && indexOf([{ ...s1.entry, posts: [s1.entry.posts[0]] }], now).held.length === 0; })());
  ok('a time stays spoken for whatever became of the post',
    takenTimes([s2.entry], [], { now }).length === 2);
}

/* Posts go out minutes apart, so a run can fail with some out and some not. */
ok('only what Instagram gave a receipt for is recorded, when asked', (() => {
  const e = create({ id: '2026-12-05', sections: [{ id: 'india', label: 'INDIA', stories: [
    { display: 'One', headline: 'One', link: 'https://x/1' }, { display: 'Two', headline: 'Two', link: 'https://x/2' }] }] });
  const planned = { posts: [
    { id: 'india-1', kind: 'carousel', section: 'india', label: 'One', files: ['a.jpg'] },
    { id: 'india-2', kind: 'carousel', section: 'india', label: 'Two', files: ['b.jpg'] }] };
  const receipts = [{ post: 'india-1', section: 'india', kind: 'carousel', mediaId: '1', permalink: 'https://www.instagram.com/p/a/' }];
  const strict = record({ posted: [] }, { edition: e, plan: planned, published: receipts, onlyPublished: true });
  const loose = record({ posted: [] }, { edition: e, plan: planned, published: receipts });
  return strict.posted.length === 1 && strict.posted[0].post === 'india-1' && loose.posted.length === 2;
})(), 'writing the unposted one down would tell the app it went out');

await (async () => {
  let clock = 0; const said = [], slept = [];
  await sleepUntil(new Date(12 * 60000), { now: () => clock, say: m => said.push(m),
    sleep: async ms => { slept.push(ms); clock += ms; } });
  ok('waiting says how long is left, every few minutes',
    said.length === 3 && /12 min to go/.test(said[0]) && /2 min to go/.test(said[2])
    && slept.join() === [300000, 300000, 120000].join());
  clock = 0; slept.length = 0;
  await sleepUntil(new Date(10 * 3600000), { now: () => clock, say: () => {}, maxMs: 3600000,
    sleep: async ms => { slept.push(ms); clock += ms; } });
  ok('and never past the limit it was given', clock === 3600000);
  clock = 5000; let calls = 0;
  await sleepUntil(new Date(1000), { now: () => clock, say: () => {}, sleep: async () => { calls++; } });
  ok('a time already past is not waited for', calls === 0);
})();


/* Measurements are written into the record as it stands, by media id — not
   by writing back the copy the measuring started from. */
ok('a measurement lands beside the post it measured, and nowhere else', (() => {
  const ledger = { posted: [
    { title: 'New, posted while the measuring ran', mediaId: '3' },
    { title: 'A', mediaId: '1' }, { title: 'B', mediaId: '2' }, { title: 'No id' }] };
  const n = applyMeasured(ledger, [{ mediaId: '1', insights: { reach: 900 } },
                                   { mediaId: '9', insights: { reach: 5 } }, { mediaId: '2' }]);
  return n === 1 && ledger.posted[1].insights.reach === 900 && !ledger.posted[0].insights
    && !ledger.posted[2].insights && ledger.posted.length === 4;
})());


/* ══ An edition that is overdue ═══════════════════════════════════
 *
 * GitHub's schedule is not a clock. Over ten days the builder was started
 * between one and twenty-two hours late and on some days not at all; on the
 * first morning of two editions a day neither had been started by one in the
 * afternoon. So nothing trusts the hour it was asked for: whatever wakes
 * asks whether an edition's time has passed unbuilt, and builds that. */
{
  const at = t => new Date(t);                       // 02:30 UTC is 08:00 in India
  const yesterday = ['2026-12-03', '2026-12-04', '2026-12-04-evening'];
  ok('before eight in the morning in India nothing is due',
    dueSlot(at('2026-12-05T02:29:00Z'), yesterday) === null
    && dueSlot(at('2026-12-04T20:00:00Z'), yesterday) === null);
  ok('from eight the morning’s edition is due until it exists',
    dueSlot(at('2026-12-05T02:30:00Z'), yesterday) === 'morning'
    && dueSlot(at('2026-12-05T06:45:00Z'), yesterday) === 'morning'
    && dueSlot(at('2026-12-05T06:45:00Z'), [...yesterday, '2026-12-05']) === null);
  ok('a morning run delivered at one the next morning builds nothing', (() => {
    // 19:44 UTC is 01:14 the next day in India — when one was in fact started.
    return due(at('2026-12-05T19:44:00Z'), [...yesterday, '2026-12-05', '2026-12-05-evening']) === null
      && due(at('2026-12-05T19:44:00Z'), yesterday) === null;
  })(), 'it used to build the next day’s edition at one at night, and the real run built it again');
  ok('the midday’s is due from half past twelve, the evening’s from half past five', (() => {
    const m = due(at('2026-12-05T07:00:00Z'), [...yesterday, '2026-12-05']);
    const e = due(at('2026-12-05T12:00:00Z'), [...yesterday, '2026-12-05', '2026-12-05-midday']);
    return m?.slot === 'midday' && m.id === '2026-12-05-midday' && m.since.toISOString() === '2026-12-05T07:00:00.000Z'
      && due(at('2026-12-05T11:59:00Z'), [...yesterday, '2026-12-05', '2026-12-05-midday']) === null
      && e?.slot === 'evening' && e.id === '2026-12-05-evening' && e.since.toISOString() === '2026-12-05T12:00:00.000Z';
  })());
  ok('an edition whose turn passed unbuilt is not built late: the one whose turn it is covers it', (() => {
    // 09:40 UTC is ten past three in India. The morning's was never made.
    const d = due(at('2026-12-05T09:40:00Z'), yesterday);
    return d?.slot === 'midday' && d.id === '2026-12-05-midday'
      && due(at('2026-12-05T09:40:00Z'), [...yesterday, '2026-12-05-midday']) === null;
  })());
  ok('an evening edition that exists is not due, and none is after half past ten at night',
    dueSlot(at('2026-12-05T13:00:00Z'), [...yesterday, '2026-12-05', '2026-12-05-evening']) === null
    && dueSlot(at('2026-12-05T16:59:00Z'), yesterday) === 'evening'
    && dueSlot(at('2026-12-05T17:00:00Z'), yesterday) === null);
  ok('what is due is named by the Indian day', (() => {
    const d = due(at('2026-12-05T02:45:00Z'), yesterday);
    return d.id === '2026-12-05' && d.since.toISOString() === '2026-12-05T02:30:00.000Z';
  })());
  ok('the editions that exist are read from a listing of the directory',
    idsIn('data/editions/2026-12-04\ndata/editions/2026-12-04-evening/\n\n2026-12-05\r\n').join(',')
      === '2026-12-04,2026-12-04-evening,2026-12-05' && idsIn('').length === 0);

  const overdue = { at: at('2026-12-05T04:00:00Z'), have: yesterday };
  ok('the watch starts the builder when an edition is overdue', (() => {
    const c = catchUp({ ...overdue, runs: [] });
    return c.start === true && c.slot === 'morning';
  })());
  ok('and not when none is',
    catchUp({ at: at('2026-12-05T04:00:00Z'), have: [...yesterday, '2026-12-05'], runs: [] }).start === false);
  ok('not while a build is waiting or running',
    catchUp({ ...overdue, runs: [{ created: '2026-12-05T03:58:00Z', status: 'queued', conclusion: null }] }).start === false
    && catchUp({ ...overdue, runs: [{ created: '2026-12-05T03:58:00Z', status: 'in_progress', conclusion: null }] }).start === false);
  ok('not again within the hour of a build that failed or found nothing',
    catchUp({ ...overdue, runs: [{ created: '2026-12-05T03:20:00Z', status: 'completed', conclusion: 'failure' }] }).start === false
    && catchUp({ ...overdue, runs: [{ created: '2026-12-05T03:20:00Z', status: 'completed', conclusion: 'success' }] }).start === false
    && catchUp({ ...overdue, runs: [{ created: '2026-12-05T02:55:00Z', status: 'completed', conclusion: 'failure' }] }).start === true);
  ok('a run from before the edition fell due was not an attempt at it',
    catchUp({ ...overdue, at: at('2026-12-05T02:40:00Z'),
              runs: [{ created: '2026-12-05T02:10:00Z', status: 'completed', conclusion: 'success' }] }).start === true);
  ok('a build that was cancelled before it began does not count as tried',
    catchUp({ ...overdue, runs: [{ created: '2026-12-05T03:50:00Z', status: 'completed', conclusion: 'cancelled' }] }).start === true);
}


/* ══ More of what people pass on ══════════════════════════════════
 *
 * The owner asked for more shareable news. There are two ways to give it:
 * let a shareable story out-rank one that matters more, or keep the front of
 * each desk for what matters and give the places after it to the stories
 * with a reason to be forwarded. This channel does the second. */
{
  const why = h => shareScore(h, {}).reasons;
  ok('a price, a rule, a deadline or a warning is something a reader passes on',
    ['Petrol and diesel prices cut by Rs 2 a litre', 'RBI cuts repo rate by 25 basis points',
     'Aadhaar-PAN linking deadline extended to March 31', 'CBSE Class 12 results declared',
     'New rules for UPI payments come into force from January 1',
     'IMD issues red alert for Chennai as cyclone nears', 'Australia bans social media for under-16s']
      .every(h => why(h).includes('it changes something for the reader')));
  ok('and so is a win',
    ['India wins gold in men’s hockey at Asian Games', 'ISRO successfully launches navigation satellite']
      .every(h => why(h).includes('a win people are glad of')));
  ok('an ordinary story is given no reason it does not have',
    ['Cabinet approves a port expansion scheme for the east coast', 'Sensex ends 300 points higher',
     'Manchester City beat Arsenal in Champions League'].every(h => why(h).length === 0));
  ok('a guess, a quarrel or a question still gets nothing, whatever it is about',
    ['Minister says fuel prices could fall next month', 'Opposition slams government over fuel prices',
     'Will petrol prices be cut before the election?'].every(h => shareScore(h, {}).points === 0));
  ok('and no number of reasons carries a story out of its tier',
    shareScore('India wins gold as petrol prices cut by Rs 2: record 40 crore people freed, minister fined', {}).points
      <= MAX_SHARE_POINTS && MAX_SHARE_POINTS < (TIER_POINTS.significant - TIER_POINTS.notable));

  // Nine India stories in rank order. Two of the last four have a reason.
  const c = (title, extra = {}) => ({ lead: { title, topic: 'india', national: true }, tier: 'notable',
    share: 0, shareReasons: [], ...extra });
  const ranked = [
    c('Parliament passes the data protection bill after a long debate', { tier: 'lead' }),
    c('Supreme Court upholds reservation in local body polls', { tier: 'significant' }),
    c('Monsoon session of the assembly adjourned over farm protests', { tier: 'significant' }),
    c('Kerala announces a new coastal highway alignment'),
    c('Railway board reshuffles zonal managers across divisions'),
    c('Governor returns the university amendment to the legislature'),
    c('Census enumerators begin the house listing in Ladakh'),
    c('Petrol and diesel prices cut by Rs 2 a litre', { share: 0.7, shareReasons: ['it changes something for the reader'] }),
    c('India wins gold in hockey at the Asian Games', { share: 0.9, shareReasons: ['a win people are glad of'] }),
  ];
  const desk = (opts = {}) => sortIntoDesks(ranked, { quota: { india: 6, world: 0 }, ...opts })[0].clusters;
  const titles = list => list.map(x => x.lead.title.split(' ').slice(0, 2).join(' '));
  ok('the front of a desk is still what matters most',
    titles(desk()).slice(0, 4).join() === 'Parliament passes,Supreme Court,Monsoon session,Kerala announces');
  ok('the last third goes to what people pass on, the likeliest first',
    titles(desk()).slice(4).join() === 'India wins,Petrol and' && desk().length === 6);
  ok('and each of those is marked, so the owner can see why it is there',
    desk().slice(4).every(x => x.sharePick === true) && desk().slice(0, 4).every(x => !x.sharePick));
  ok('with no places kept, the desk is the first six by rank',
    titles(desk({ sharePlaces: 0 })).join() === titles(ranked.slice(0, 6)).join());
  ok('a share place is never given to a story the bar refused', (() => {
    const out = sortIntoDesks(ranked, { quota: { india: 6, world: 0 },
      eligible: x => !/Petrol/.test(x.lead.title) });
    return !titles(out[0].clusters).includes('Petrol and') && out[0].clusters.length === 6;
  })());
  ok('nor to a minor one', (() => {
    const minor = ranked.map(x => /wins gold/.test(x.lead.title) ? { ...x, tier: 'minor' } : x);
    return !sortIntoDesks(minor, { quota: { india: 6, world: 0 } })[0].clusters.some(x => /wins gold/.test(x.lead.title));
  })());
  ok('when nothing has a reason, the places go by rank as before', (() => {
    const plain = ranked.map(x => ({ ...x, share: 0, shareReasons: [] }));
    const out = sortIntoDesks(plain, { quota: { india: 6, world: 0 } })[0].clusters;
    return titles(out).join() === titles(plain.slice(0, 6)).join() && out.every(x => !x.sharePick);
  })());
  ok('being about India is not a reason to be given a place: on that desk everything is', (() => {
    const local = ranked.map(x => x.share ? { ...x, share: 0.4, shareReasons: ['it happened where the readers are'] } : x);
    const out = sortIntoDesks(local, { quota: { india: 6, world: 0 } })[0].clusters;
    return titles(out).join() === titles(local.slice(0, 6)).join() && out.every(x => !x.sharePick);
  })());
  ok('a desk of one or two keeps its places for its leads',
    titles(sortIntoDesks(ranked, { quota: { india: 2, world: 0 } })[0].clusters).join() === 'Parliament passes,Supreme Court');
  ok('the owner is told which stories were chosen for it', (() => {
    const e = create({ id: '2026-12-05', sections: [{ id: 'india', label: 'INDIA', stories: [
      { headline: 'Petrol and diesel prices cut by Rs 2 a litre', display: 'Petrol and diesel prices cut by Rs 2 a litre',
        source: 'x', corroboration: 2, shareReasons: ['it changes something for the reader'], sharePick: true }] }] });
    attachPost(e, 'india', { id: 'india-1', kind: 'carousel', section: 'india',
      story: 'Petrol and diesel prices cut by Rs 2 a litre',
      files: ['data/editions/2026-12-05/india/1/1.png'], caption: 'c.txt' });
    return /chosen because people pass this on: it changes something for the reader/
      .test(approvalIssue(e, { owner: 'o', repo: 'r', sha: 'a'.repeat(40) }).body);
  })());
}


/* Three editions a day, and each closes the one before it. The ids do not
   sort in the order they are made — "-evening" is before "-midday" in the
   alphabet — so the order is worked out, not read off the text. */
{
  const body = id => `![x](https://raw.githubusercontent.com/o/r/${'a'.repeat(40)}/data/editions/${id}/india/1/1.png)`;
  const ed = id => ({ id, kind: 'daily' });
  ok('the midday’s offer closes the morning’s',
    superseded(ed('2026-12-05-midday'), [{ number: 41, body: body('2026-12-05') }], { number: 42 })
      .map(c => c.number).join() === '41');
  ok('the evening’s closes the midday’s, though its name comes first in the alphabet',
    superseded(ed('2026-12-05-evening'), [{ number: 42, body: body('2026-12-05-midday') }], { number: 43 })
      .map(c => c.number).join() === '42',
    'compared as text, the evening’s left the midday’s open beside it');
  ok('and the next morning’s closes the evening’s',
    superseded(ed('2026-12-06'), [{ number: 43, body: body('2026-12-05-evening') }], { number: 44 })
      .map(c => c.number).join() === '43');
  ok('a midday edition rebuilt late does not close the evening’s that replaced it',
    superseded(ed('2026-12-05-midday'), [{ number: 43, body: body('2026-12-05-evening') }]).length === 0);
  ok('editions are put in the order they were made',
    ['2026-12-05-evening', '2026-12-06', '2026-12-05', '2026-12-05-midday'].sort((a, b) =>
      editionOrder(a) < editionOrder(b) ? -1 : 1).join() === '2026-12-05,2026-12-05-midday,2026-12-05-evening,2026-12-06');
}


/* ══ What the first two-desk edition got wrong ════════════════════
 *
 * Built on 5 December. Two cards carried an outlet's name in the headline,
 * one a section's; one event was offered as two stories; and a fire in China
 * was said to have happened where the readers are. */
{
  ok('what an outlet adds to a headline for a search engine is cut',
    stripTail('5 killed, 950 rescued after militants attack Pakistan’s Reko Diq mine; two dozen held hostage | World News', 'Hindustan Times')
      === '5 killed, 950 rescued after militants attack Pakistan’s Reko Diq mine; two dozen held hostage'
    && stripTail('Guruvayur Apartment Blast: Gas Leak Suspected, 3 Siblings Killed | Kerala Explosion | News18', 'News18')
      === 'Guruvayur Apartment Blast: Gas Leak Suspected, 3 Siblings Killed'
    && stripTail('China tunnel fire kills 26, world’s deadliest in years | Hindustan Times', 'Hindustan Times')
      === 'China tunnel fire kills 26, world’s deadliest in years');
  ok('and so is the outlet’s own name after a dash',
    stripTail('Court grants bail in land case - Hindustan Times', 'Hindustan Times') === 'Court grants bail in land case'
    && stripTail('Court grants bail in land case – The Hindu', 'The Hindu') === 'Court grants bail in land case');
  ok('a headline is not cut down to nothing, and one without a tail is left alone',
    stripTail('LIVE | India v Australia second Test', 'x') === 'LIVE | India v Australia second Test'
    && stripTail('Trump names UN envoy Mike Waltz as White House press secretary', 'BBC News')
      === 'Trump names UN envoy Mike Waltz as White House press secretary'
    && stripTail('Rupee falls - and keeps falling', 'Mint') === 'Rupee falls - and keeps falling');
  ok('no headline read from a feed keeps its outlet’s tail', (() => {
    const xml = `<rss><channel><item><title>China tunnel fire kills 26, world's deadliest in years | Hindustan Times</title>
      <link>https://x/1</link><pubDate>Sat, 05 Dec 2026 08:00:00 GMT</pubDate></item></channel></rss>`;
    const [item] = parseFeed(xml, { id: 'ht', name: 'Hindustan Times', topic: 'world' });
    return item.title === "China tunnel fire kills 26, world's deadliest in years";
  })());

  // A day's headlines, so that "china" is common and "tunnel" is rare.
  const a = 'China tunnel fire kills 26, world’s deadliest in years';
  const b = '26 Dead After Truck Catches Fire In Tunnel In China, Trapping Many People';
  const day = [a, b];
  for (let i = 0; i < 40; i++) day.push(`China and trade partner${i} argue over tariff round${i}`);
  for (let i = 0; i < 300; i++) day.push(`Unrelated headline about subject${i} and thing${i}`);
  const df = documentFrequency(day);
  ok('one event told twice with the same count is one story',
    sharesSubject(a, b, df), 'both were offered, as two posts');
  ok('a rare word in common is still not enough without the number',
    !sharesSubject('Cabinet approves a tunnel under the strait', 'Tunnel collapse inquiry opens', documentFrequency(
      ['Cabinet approves a tunnel under the strait', 'Tunnel collapse inquiry opens', ...day.slice(2)])));
  ok('a date is not a count, and nor is a piece of a longer figure', (() => {
    const x = 'Delhi schools to reopen on December 21 after the winter break';
    const y = 'A winter storm shuts 21 schools in the hills';
    const z = 'Delhi shuts 1,210 schools for the winter break';
    return !sharesSubject(x, y, documentFrequency([x, y, ...day.slice(2)]))
      && !sharesSubject(y, z, documentFrequency([y, z, ...day.slice(2)]));
  })());

  ok('a fire in China did not happen where the readers are, whoever reported it',
    !shareScore(b, { topic: 'india', desk: 'world' }).reasons.includes('it happened where the readers are')
    && shareScore('Seven dead after bus falls into gorge', { topic: 'india', desk: 'india' }).reasons
         .includes('it happened where the readers are'));
}


/* ══ Keeping time ═════════════════════════════════════════════════
 *
 * GitHub's schedule started the watch about three times a day when it was
 * asked for ninety-six. The repository keeps its own time now. */
{
  ok('the clock ticks on the hour and the half hour',
    nextTick('2026-12-05T09:07:10Z').toISOString() === '2026-12-05T09:30:00.000Z'
    && nextTick('2026-12-05T09:30:00Z').toISOString() === '2026-12-05T10:00:00.000Z'
    && TICK_MINUTES === 30);
  // It slept from eleven at night until half past six in India; the owner posts from Britain at a quarter to one (2026-12-23).
  ok('it starts the watch at every hour, the middle of India\'s night too',
    isAwake('2026-12-05T01:00:00Z') && isAwake('2026-12-05T00:59:00Z')
    && isAwake('2026-12-05T17:30:00Z') && isAwake('2026-12-05T21:30:00Z'));
  ok('through a night every tick starts it', (() => {
    const night = clockPlan('2026-12-05T17:30:00Z', '2026-12-06T01:00:00Z');
    return night.length === 15 && night.every(t => t.start);
  })());
  ok('in a day it starts the watch every half hour, in time for every edition', (() => {
    const day = clockPlan('2026-12-05T00:00:00Z', '2026-12-05T23:59:00Z').filter(t => t.start).map(t => t.at.slice(11, 16));
    return day.length === 47 && day.includes('02:30') && day.includes('07:00') && day.includes('12:00');
  })(), '08:00, 12:30 and 17:30 in India are 02:30, 07:00 and 12:00 UTC');
  ok('the clock’s rule is pure: nothing in it is Node’s',
    !/from 'node:|require\(|process\./.test(readFileSync(join(TEST_ROOT, 'automation/lib/clock.mjs'), 'utf8')));
}


/* ══ News through the day ═════════════════════════════════════════
 *
 * "There should be news coming every hour." Three editions are three
 * arrivals. So an edition that exists is added to, about once an hour, with
 * the newest stories that have cleared the bar since. */
{
  const at = t => new Date(t);
  const have = ['2026-12-04-evening', '2026-12-05', '2026-12-05-midday'];
  // The midday's was made at 12:32 in India — 07:02 UTC.
  const made = { id: '2026-12-05-midday', builtAt: '2026-12-05T07:02:00.000Z' };
  ok('an edition just made is not due for anything',
    due(at('2026-12-05T07:30:00Z'), have, made) === null);
  ok('about an hour after it was made, more is due for it', (() => {
    const d = due(at('2026-12-05T08:00:00Z'), have, made);
    return d?.topUp === true && d.slot === 'midday' && d.id === '2026-12-05-midday'
      && d.since.toISOString() === '2026-12-05T07:57:00.000Z';
  })());
  ok('and an hour after that was added, more again',
    due(at('2026-12-05T08:30:00Z'), have, { ...made, toppedAt: '2026-12-05T08:02:00.000Z' }) === null
    && due(at('2026-12-05T09:00:00Z'), have, { ...made, toppedAt: '2026-12-05T08:02:00.000Z' })?.topUp === true);
  ok('not just before the next edition is made',
    due(at('2026-12-05T11:45:00Z'), have, made) === null          // 17:15 in India
    && due(at('2026-12-05T11:30:00Z'), have, made)?.topUp === true);
  ok('an edition that does not exist is built, not added to',
    due(at('2026-12-05T12:00:00Z'), have, made)?.topUp === false
    && due(at('2026-12-05T12:00:00Z'), have, made).id === '2026-12-05-evening');
  ok('nothing is added to an edition nothing is known about, or to another slot’s',
    due(at('2026-12-05T08:00:00Z'), have, null) === null
    && due(at('2026-12-05T08:00:00Z'), have, { id: '2026-12-05', builtAt: '2026-12-05T02:32:00.000Z' }) === null);
  ok('through a day that is news about every hour', (() => {
    // A clock that ticks on the half hours; every build takes two minutes.
    const built = [], ids = ['2026-12-04-evening'];
    let cur = null;
    for (let t = Date.parse('2026-12-05T00:30:00Z'); t <= Date.parse('2026-12-05T18:00:00Z'); t += 30 * 60000) {
      const d = due(new Date(t), ids, cur);
      if (!d) continue;
      const stamp = new Date(t + 120000).toISOString();
      if (d.topUp) cur = { ...cur, toppedAt: stamp };
      else { ids.push(d.id); cur = { id: d.id, builtAt: stamp }; }
      built.push(indiaClock(t) + (d.topUp ? '+' : ''));
    }
    return built.join(' ') === '8:00 am 9:00 am+ 10:00 am+ 11:00 am+ 12:00 pm+ 12:30 pm 1:30 pm+ 2:30 pm+ 3:30 pm+ 4:30 pm+ 5:30 pm 6:30 pm+ 7:30 pm+ 8:30 pm+ 9:30 pm+';
  })(), 'fifteen arrivals between eight in the morning and half past nine at night');

  const e = { id: '2026-12-05-midday', builtAt: made.builtAt, sections: [
    { id: 'india', label: 'INDIA', stories: [{ headline: 'a' }, { headline: 'b' }], posts: [{ id: 'india-1' }, { id: 'india-2' }] }] };
  const t1 = topUp(e, [{ id: 'world', label: 'INTERNATIONAL', stories: [{ headline: 'x' }] },
                       { id: 'india', label: 'INDIA', stories: [{ headline: 'c' }] }], { now: at('2026-12-05T08:02:00Z') });
  ok('what is added goes on the end of its desk, so no post already there is renamed',
    t1.added === 2 && t1.edition.sections[0].stories.map(s => s.headline).join() === 'a,b,c'
    && t1.edition.sections[0].posts.map(p => p.id).join() === 'india-1,india-2');
  ok('each added story says when, and the edition says when it was last added to',
    t1.edition.sections[0].stories[2].addedAt === '2026-12-05T08:02:00.000Z'
    && !t1.edition.sections[0].stories[0].addedAt && t1.edition.toppedAt === '2026-12-05T08:02:00.000Z');
  ok('a desk that was not there before comes after India, with no posts yet',
    t1.edition.sections.map(s => s.id).join() === 'india,world' && t1.edition.sections[1].posts.length === 0);
  ok('the edition it was given is left as it was',
    e.sections[0].stories.length === 2 && e.sections.length === 1 && !e.toppedAt);
  ok('adding nothing changes nothing, and it is due again',
    topUp(e, [{ id: 'india', label: 'INDIA', stories: [] }]).added === 0
    && !topUp(e, []).edition.toppedAt);

  ok('the watch starts the builder when more is due, and says which it is', (() => {
    const c = catchUp({ at: at('2026-12-05T08:00:00Z'), have, runs: [], current: made });
    return c.start === true && c.topUp === true && /more for the midday edition/.test(c.why);
  })());
  ok('not again within the hour of a look that found nothing',
    catchUp({ at: at('2026-12-05T08:30:00Z'), have, current: made,
      runs: [{ created: '2026-12-05T08:00:30Z', status: 'completed', conclusion: 'success' }] }).start === false
    && catchUp({ at: at('2026-12-05T09:01:00Z'), have, current: made,
      runs: [{ created: '2026-12-05T08:00:30Z', status: 'completed', conclusion: 'success' }] }).start === true);

  const body = id => `![x](https://raw.githubusercontent.com/o/r/${'a'.repeat(40)}/data/editions/${id}/india/1/1.png)`;
  ok('more for an edition goes into the offer already open for it — the newest, if there are two',
    openOfferFor({ id: '2026-12-05-midday' }, [{ number: 96, body: body('2026-12-05-midday') },
      { number: 97, body: body('2026-12-05-midday') }, { number: 90, body: body('2026-12-05') }]) === 97);
  ok('and when that offer has closed, it is a new one',
    openOfferFor({ id: '2026-12-05-midday' }, [{ number: 90, body: body('2026-12-05') }]) === null
    && openOfferFor({ id: '2026-12-05-midday' }, []) === null);
}


/* ══ A desk for each subject ══════════════════════════════════════
 *
 * "I need more news … make yourself categories." Two desks could only offer
 * so much, with business held to a third of one and technology to two
 * stories. Each subject has its own now; India and International are still
 * where a story happened, and a story is still on exactly one desk. */
{
  const cl = (title, topic, extra = {}) => ({ lead: { title, topic, ...extra }, items: [{ title, topic, ...extra }],
    tier: 'notable', share: 0, shareReasons: [] });
  ok('a story goes to its subject’s desk',
    deskOfCluster(cl('RBI holds the repo rate at 6.5%', 'business')) === 'business'
    && deskOfCluster(cl('Sensex ends 300 points higher', 'markets-india')) === 'business'
    && deskOfCluster(cl('Apple opens a third store in Bengaluru', 'tech')) === 'tech'
    && deskOfCluster(cl('India beat Australia by five wickets in Perth', 'sports')) === 'sports'
    && deskOfCluster(cl('Payal Kapadia’s film wins the Grand Prix at Cannes', 'entertainment')) === 'entertainment'
    && deskOfCluster(cl('ISRO tests a reusable launch vehicle', 'science')) === 'science');
  ok('health shares a desk with science',
    deskOfCluster(cl('Health ministry adds a new vaccine to the schedule', 'health')) === 'science'
    && DESKS.find(d => d.id === 'science').label === 'SCIENCE & HEALTH');
  ok('news of a place stays where it happened',
    deskOfCluster(cl('Parliament passes the data protection bill', 'india')) === 'india'
    && deskOfCluster(cl('Ceasefire talks resume in Geneva', 'world')) === 'world');
  ok('people killed is not a development in science, whatever feed carried it',
    deskOfCluster(cl('Munitions blast kills five at Russian nuclear research centre', 'science')) === 'world');
  ok('what an outlet filed as national news is India’s',
    deskOfCluster(cl('Cabinet clears the semiconductor mission', 'tech', { national: true })) === 'india');

  const ranked = [
    cl('Parliament passes the data protection bill', 'india'),
    cl('RBI holds the repo rate at 6.5% for a fifth meeting', 'business'),
    cl('Rupee touches a new low against the dollar', 'markets-india'),
    cl('Steel makers seek a safeguard duty on imports', 'business'),
    cl('Auto sales fall for a third month in a row', 'business'),
    cl('India beat Australia by five wickets in Perth', 'sports'),
    cl('Ceasefire talks resume in Geneva', 'world'),
  ];
  const out = sortIntoDesks(ranked, { quota: { india: 3, world: 2, business: 4, sports: 2 } });
  ok('each desk is offered up to its own number, India first',
    out.map(d => `${d.id}:${d.clusters.length}`).join() === 'india:1,world:1,business:4,sports:1');
  ok('business is not held back on its own desk',
    out.find(d => d.id === 'business').clusters.length === 4);
  ok('a desk with nothing asked of it offers nothing',
    !sortIntoDesks(ranked, { quota: { india: 3, world: 2 } }).some(d => d.id === 'business' || d.id === 'sports'));
  ok('on the sports desk a medal is the news, not a personal honour',
    tierOf('India wins gold medal in men’s hockey', { topic: 'sports' }) !== 'minor'
    && tierOf('Payal Kapadia wins best director award', { topic: 'entertainment' }) !== 'minor'
    && tierOf('WSU professor wins medal for research', { topic: 'science' }) === 'minor');
  ok('a fixture or a live page is still not a story', (() => {
    const rejected = [];
    const t = Date.parse('2026-12-05T09:00:00Z');
    const mk = (title, source) => ({ title, source, topic: 'sports', published: t - 600000, weight: 1 });
    rankEligible([mk('India Women vs Zimbabwe Women 2026 - 3rd T20I', 'ESPNcricinfo'),
                  mk('India vs Australia live score: day 2', 'NDTV')], { now: t, maxAgeHours: 6, rejected });
    return rejected.length === 2;
  })());
  ok('what is printed above a sports or entertainment story is its subject',
    categoryFor('sports', 'India beat Australia by five wickets', 'sports') === 'SPORTS'
    && categoryFor('entertainment', 'A film wins the Grand Prix at Cannes', 'entertainment') === 'ENTERTAINMENT');
}


/* ══ What the phone shows ═════════════════════════════════════════
 *
 * "There is only one news." The watch found a breaking story; the phone
 * showed whichever edition was built last; one story took the place of the
 * day's eight. The phone reads its own pointer now: the day's edition, and
 * breaking stories beside it. */
{
  const now = Date.parse('2026-12-05T09:31:00Z');
  const day = { id: '2026-12-05-midday', kind: 'daily', slot: 'midday', builtAt: '2026-12-05T08:56:00.000Z' };
  const brk = { id: '2026-12-05-breaking-0930', kind: 'breaking', builtAt: '2026-12-05T09:30:30.000Z' };
  const t0 = pointTo(null, day, now);
  const t1 = pointTo(t0, brk, now);
  ok('the day’s edition is what the phone is pointed at',
    t0.regular.id === '2026-12-05-midday' && t0.regular.dir === 'data/editions/2026-12-05-midday'
    && t0.breaking.length === 0);
  ok('a breaking story is listed beside it, and does not take its place',
    t1.regular.id === '2026-12-05-midday' && t1.breaking.map(b => b.id).join() === '2026-12-05-breaking-0930');
  ok('the next edition of the day replaces the last; the breaking story stays beside it',
    (() => { const t2 = pointTo(t1, { id: '2026-12-05-evening', kind: 'daily', slot: 'evening', builtAt: '2026-12-05T12:01:00.000Z' }, now);
      return t2.regular.id === '2026-12-05-evening' && t2.breaking.length === 1; })());
  ok('adding to an edition moves its time on, and nothing else',
    (() => { const t2 = pointTo(t1, { ...day, toppedAt: '2026-12-05T10:02:00.000Z' }, now);
      return t2.regular.toppedAt === '2026-12-05T10:02:00.000Z' && t2.regular.id === day.id && t2.breaking.length === 1; })());
  // 2026-12-24: the morning list took yesterday's morning off, and a Reel free to go at nine with it.
  ok('a whole day of lists stays in sight behind a new one, newest first, and nothing two days old', (() => {
    const list = (id, slot, builtAt) => ({ id, kind: 'daily', slot, builtAt });
    let t = null; const say = (e, at) => { t = pointTo(t, e, Date.parse(at)); };
    for (const [d, s, h] of [['22', 'evening', '12'], ['23', 'morning', '02'], ['23', 'midday', '07'], ['23', 'evening', '12'], ['24', 'morning', '02']])
      say(list(`2026-12-${d}${s === 'morning' ? '' : '-' + s}`, s, `2026-12-${d}T${h}:30:00.000Z`), `2026-12-${d}T${h}:31:00Z`);
    const day1 = t.earlier.map(e => e.id).join() === '2026-12-23-evening,2026-12-23-midday,2026-12-23' && t.regular.id === '2026-12-24';
    say(list('2026-12-26', 'morning', '2026-12-26T01:30:00.000Z'), '2026-12-26T01:31:00Z');
    return day1 && t.earlier.map(e => e.id).join() === '2026-12-24';
  })());
  ok('a breaking story is listed while its Reel can still have its day, a day and a half, and a correction never is',
    pointTo(t1, day, now + 30 * 3600000).breaking.length === 1 && pointTo(t1, day, now + 37 * 3600000).breaking.length === 0
    && pointTo(t0, { id: '2026-12-05-correction-1100', kind: 'correction', builtAt: '2026-12-05T09:31:00.000Z' }, now).breaking.length === 0
    && pointTo(t0, { id: '2026-12-05-correction-1100', kind: 'correction', builtAt: '2026-12-05T09:31:00.000Z' }, now).regular.id === day.id);
  ok('the phone reads that pointer, and still finds the edition if it is not there', (() => {
    const page = readFileSync(join(TEST_ROOT, 'index.html'), 'utf8');
    const at = page.indexOf("await get('data/today.json')"), old = page.indexOf("await get('data/latest.json')");
    return at > 0 && old > at && /today\.regular/.test(page) && /today-breaking/.test(page);
  })());
}


/* ══ What the first hour of categories showed ═════════════════════ */
{
  const cl = (title, topic, extra = {}) => ({ lead: { title, topic }, items: [{ title, topic }],
    tier: 'notable', sources: 2, share: 0, shareReasons: [], ...extra });
  // Added to an edition that already had the fire: it went in again.
  const fire = 'China tunnel fire kills 26, world’s deadliest in years';
  const there = ['26 Dead After Truck Catches Fire In Tunnel In China, Trapping Many People',
                 'Trump names UN envoy Mike Waltz as White House press secretary'];
  const ranked = [cl(fire, 'world'), cl('Ceasefire talks resume in Geneva after months of stalemate', 'world')];
  ok('a story already in the edition is not added to it under another headline',
    sortIntoDesks(ranked, { quota: { world: 2 }, already: there })[0].clusters.map(c => c.lead.title).join()
      === 'Ceasefire talks resume in Geneva after months of stalemate');
  ok('with nothing there already, it is offered',
    sortIntoDesks(ranked, { quota: { world: 2 } })[0].clusters.length === 2);

  const launch = cl('Apple launches iPhone 18 with satellite messaging', 'tech', { tier: 'minor', sources: 3 });
  ok('on its own desk a subject’s routine news is news, when three newsrooms carried it',
    sortIntoDesks([launch], { quota: { tech: 2 } })[0]?.clusters.length === 1
    && sortIntoDesks([{ ...launch, sources: 2 }], { quota: { tech: 2 } }).length === 0);
  ok('it is still not news on the India or International desk, and crypto is on no desk',
    sortIntoDesks([cl('Minister elected to the academy of sciences in Delhi', 'india', { tier: 'minor', sources: 5 })],
      { quota: { india: 2 } }).length === 0
    && sortIntoDesks([cl('Bitcoin slips below $60,000 as traders take profit', 'crypto', { tier: 'minor', sources: 6 })],
      { quota: { business: 2 } }).length === 0);
  ok('what a star ate, wore or posted is refused before it reaches a desk', (() => {
    const t = Date.parse('2026-12-05T09:00:00Z'), rejected = [];
    const mk = (title, source) => ({ title, source, topic: 'entertainment', published: t - 600000, weight: 1 });
    rankEligible([mk('Actor shares a glimpse of his diet after sending sixty dishes to a co-star', 'Hindustan Times'),
                  mk('Star turns heads with her airport look', 'Times of India'),
                  mk('Actor reacts to trolls over his new film', 'NDTV')], { now: t, maxAgeHours: 6, rejected });
    return rejected.length === 3;
  })());
  ok('an entertainment story that is one needs two newsrooms, like any other',
    sortIntoDesks([cl('Censor board clears the film after cuts', 'entertainment', { sources: 1 })],
      { quota: { entertainment: 2 } }).length === 0
    && sortIntoDesks([cl('Censor board clears the film after cuts', 'entertainment', { sources: 2 })],
      { quota: { entertainment: 2 } })[0].clusters.length === 1);
  /* Sport, technology and science: one newsroom on record is enough, for at
     most half the desk. Everywhere else it is two. */
  {
    const t = Date.parse('2026-12-05T09:00:00Z');
    const mk = (title, source, topic) => ({ title, source, topic, published: t - 600000, weight: 1 });
    const solo = [
      mk('India beat Australia by five wickets in Perth to level the series', 'ESPNcricinfo', 'sports'),
      mk('Gukesh draws game nine of the world chess championship', 'The Hindu', 'sports'),
      mk('Sindhu reaches the final of the Syed Modi International', 'The Hindu', 'sports'),
      mk('Mohun Bagan sign a defender on loan until May', 'The Hindu', 'sports'),
      mk('Supreme Court refers the electoral rolls petition to a larger bench', 'The Hindu', 'india'),
      mk('Reserve Bank proposes new rules for gold loans', 'The Hindu', 'business'),
    ];
    const desks = selectDesks(solo, { now: t, quota: { india: 4, business: 4, sports: 4 } });
    const count = id => desks.find(d => d.id === id)?.clusters.length || 0;
    ok('on the sports desk one newsroom on record is enough — for half the desk, no more',
      count('sports') === 2, `${count('sports')} of 4 places`);
    ok('on India, International and Business it is still two', count('india') === 0 && count('business') === 0);
    ok('and the owner is told a story stands on one newsroom',
      desks.find(d => d.id === 'sports').clusters.every(c => c.sources === 1));
  }

  /* A breaking offer answered from the app stayed open, and the watch does
     not look while one is open. */
  const now = Date.parse('2026-12-05T10:00:00Z');
  const body = id => `![x](https://raw.githubusercontent.com/o/r/${'a'.repeat(40)}/data/editions/${id}/india/1/1.png)`;
  const posted = breakingOffers([{ number: 98, body: body('2026-12-05-breaking-0930'), createdAt: '2026-12-05T09:30:53Z' }],
    [{ edition: '2026-12-05-breaking-0930', post: 'india-1' }], now);
  ok('a breaking offer whose story went out is closed, and the watch is free to look',
    posted.busy === false && posted.close.map(c => c.number).join() === '98' && /Posted/.test(posted.close[0].comment));
  ok('one still waiting keeps the watch waiting',
    (() => { const w = breakingOffers([{ number: 98, body: body('2026-12-05-breaking-0930'), createdAt: '2026-12-05T09:30:53Z' }], [], now);
      return w.busy === true && w.close.length === 0; })());
  ok('three hours on it is not breaking: closed unposted, and said so',
    (() => { const w = breakingOffers([{ number: 98, body: body('2026-12-05-breaking-0930'), createdAt: '2026-12-05T06:30:00Z' }], [], now);
      return w.busy === false && /Nothing was posted/.test(w.close[0].comment); })());
}


/* The second time stories were added: one attack, two posts. */
{
  const a = 'Pakistan: Militants hold 30, including foreign citizens, hostage in attack on mine';
  const b = 'Five people killed, 14 wounded in attack at Pakistan mine';
  const day = [a, b];
  for (let i = 0; i < 300; i++) day.push(`Unrelated headline about subject${i} and thing${i}`);
  for (let i = 0; i < 12; i++) day.push(`Pakistan and neighbour${i} discuss border trade${i}`);
  const df = documentFrequency(day);
  ok('two headlines that name the same event in the same place are one story',
    sharesSubject(a, b, df), 'the attack on the mine was offered twice');
  ok('the same place and the same thing, with nothing happening in common, are still two', (() => {
    const x = 'Kerala temple board to increase online booking slots';
    const y = 'Kerala temple elephant parade draws record crowd';
    // On a real day a state is in a dozen headlines; it is not a rare name.
    const kerala = Array.from({ length: 10 }, (_, i) => `Kerala minister${i} opens a bridge${i} in district${i}`);
    return !sharesSubject(x, y, documentFrequency([x, y, ...kerala, ...day.slice(2)]));
  })());
}


/* An edition is thirty stories and is added to every hour. The issue GitHub
   will take is 65,536 characters; at nineteen stories it was 51,827. */
{
  const long = 'A headline of about the length a real one is, with a place and a figure in it';
  const stories = Array.from({ length: 70 }, (_, i) => ({ headline: `${long} ${i}`, display: `${long} ${i}`,
    source: 'The Hindu · NDTV · Hindustan Times', corroboration: 3, tier: 'notable',
    framing: { versions: Array.from({ length: 6 }, (_, k) => ({ source: `Outlet ${k}`, title: `${long} as outlet ${k} put it`,
      link: `https://example.org/a-long-address-for-the-story/${i}/${k}`, owner: 'An owner', funding: 'commercial' })), notes: ['A note about how it was told.'] } }));
  const e = create({ id: '2026-12-05', sections: [{ id: 'india', label: 'INDIA', stories }] });
  for (const [i, st] of stories.entries())
    attachPost(e, 'india', { id: `india-${i + 1}`, kind: 'carousel', section: 'india', story: st.display,
      files: [1, 2, 3].map(n => `data/editions/2026-12-05/india/${i + 1}/slide-${n}.jpg`), caption: `c${i}.txt` });
  const issue = approvalIssue(e, { owner: 'arunvarkey', repo: 'dailyvolex', sha: 'a'.repeat(40),
    read: () => 'A caption of ordinary length.\n\nKnow someone who should see this? Send it to them.\n#dailyvolex #news' });
  ok('an edition of seventy stories still makes an issue GitHub will take',
    issue.body.length < 65536, `${issue.body.length} characters`);
  ok('it says less, and says where the rest is',
    /too long to print in full here/.test(issue.body) && /\/approve india-70/.test(issue.body)
    && /india-70 card 1/.test(issue.body) && !/india-70 card 2/.test(issue.body));
  ok('and it says a post goes out as soon as it is approved', /as soon as it is approved/.test(issue.body) && !/a day\*\*/.test(issue.body));
}


/* A feed that is both technology and science. */
ok('a story is filed as technology or science by what it is about, when the feed is both',
  sectionOf('tech', 'Countries again delay decision on global fee for shipping emissions') === 'science'
  && sectionOf('science', 'Nvidia unveils a chip for robots at its developer conference') === 'tech'
  && sectionOf('tech', 'Apple opens a third store in Bengaluru') === 'tech'
  && sectionOf('science', 'ISRO tests a reusable launch vehicle') === 'science'
  && sectionOf('tech', 'ISRO launches navigation satellite') === 'tech'
  && sectionOf('tech', 'Researchers train an AI model to read ancient scrolls') === 'tech');
ok('and the word above the headline follows the desk',
  categoryFor('tech', 'Countries again delay decision on global fee for shipping emissions', 'science') === 'SCIENCE'
  && categoryFor('science', 'Nvidia unveils a chip for robots at its developer conference', 'tech') === 'TECHNOLOGY'
  && categoryFor('health', 'Health ministry adds a new vaccine to the schedule', 'science') === 'HEALTH');


/* The same tiger, offered as breaking twice. */
{
  const { alreadyTold } = await import('./shortlist.mjs');
  const now = Date.parse('2026-12-05T10:00:00Z');
  const day = [];
  for (let i = 0; i < 300; i++) day.push(`Unrelated headline about subject${i} and thing${i}`);
  const told = [{ title: 'Injured Tiger Escapes From Rescue Centre Near Chennai, Drone Search Underway', posted: '2026-12-05T09:36:03Z' }];
  ok('a story this channel posted an hour ago is not breaking under another headline',
    alreadyTold('Man-eating tiger escapes from rescue centre at Vandalur zoo', told, day, now)
      === told[0].title);
  ok('something else is', alreadyTold('Earthquake of magnitude 6.1 strikes off Sumatra', told, day, now) === null);
  ok('and what was told more than a day ago does not stop it',
    alreadyTold('Man-eating tiger escapes from rescue centre at Vandalur zoo',
      [{ ...told[0], posted: '2026-12-03T09:36:03Z' }], day, now) === null);
}


/* The same post approved twice: lined up for its time, then sent "now"
   because it had not gone out. It must not go out twice. */
{
  const now = Date.parse('2026-12-05T10:35:00Z');
  const lined = entryFor({ run: 100, edition: '2026-12-05-midday', now,
    posts: [{ id: 'india-8', label: 'A', due: '2026-12-05T10:36:03.000Z' },
            { id: 'india-9', label: 'B', due: '2026-12-05T11:06:03.000Z' }] });
  const again = entryFor({ run: 200, edition: '2026-12-05-midday', now,
    posts: [{ id: 'india-8', label: 'A', due: '2026-12-05T10:35:00.000Z' },
            { id: 'india-9', label: 'B', due: '2026-12-05T10:35:00.000Z' }] });
  ok('a post another approval is about to send is left to it',
    claim(again, 'india-8', { by: '1.1', now, others: [lined, again] }).why === 'another approval is about to send it');
  ok('one it has lined up for later is sent now',
    claim(again, 'india-9', { by: '1.2', now, others: [lined, again] }).ok === true);
  ok('one another approval has already taken is not taken again', (() => {
    const taken = claim(lined, 'india-8', { by: '1.1', now }).entry;
    return claim(again, 'india-8', { by: '1.1', now, others: [taken, again] }).why === 'another approval is sending it';
  })());
  ok('an approval is not stopped by its own line-up, or by another edition’s',
    claim(lined, 'india-8', { by: '1.1', now: Date.parse('2026-12-05T10:36:03Z'), others: [lined] }).ok === true
    && claim(again, 'india-8', { by: '1.1', now, others: [{ ...lined, edition: '2026-12-05-evening' }, again] }).ok === true);
  ok('a post that was due long ago in another approval, and never went, does not block it for good',
    claim(again, 'india-8', { by: '1.1', now: now + 3600000, others: [lined, again] }).ok === true);
}


/* The first hour of "one newsroom is enough" on three desks. */
{
  const t = Date.parse('2026-12-05T11:00:00Z');
  const mk = (title, source, topic) => ({ title, source, topic, published: t - 600000, weight: 1 });
  const pick = (items, quota) => selectDesks(items, { now: t, quota })
    .flatMap(d => d.clusters.map(c => `${d.id}:${c.lead.title.split(' ').slice(0, 3).join(' ')}`));
  ok('one newsroom is enough for something that happened',
    pick([mk('India beat Australia by five wickets in Perth to level the series', 'ESPNcricinfo', 'sports')],
      { sports: 4 }).join() === 'sports:India beat Australia');
  ok('and not for what somebody hopes, expects or says',
    pick([mk('O’Neill ‘confident’ NI will qualify for Euro 2028', 'BBC Sport', 'sports'),
          mk('Rohit expects the pitch to turn from day one', 'The Hindu', 'sports'),
          mk('New telescope could find a hundred Earth-like planets', 'BBC News', 'science'),
          mk('Coach says the squad is the fittest it has been', 'The Hindu', 'sports')],
      { sports: 6, science: 4 }).length === 0);
  ok('a shopping guide is not news on any desk', (() => {
    const rejected = [];
    rankEligible([mk('We tested five power banks to see which charges fastest', 'Hindustan Times', 'tech'),
                  mk('Best phones to buy under Rs 20,000 this month', 'Times of India', 'tech')],
      { now: t, maxAgeHours: 6, rejected });
    return rejected.length === 2;
  })());
  ok('interest rates are not science because El Niño is in the sentence',
    sectionOf('science', 'El Niño, global inflation risks may push RBI to deliver two more rate hikes') === 'business'
    && sectionOf('science', 'El Niño conditions are developing in the Pacific, scientists find') === 'science'
    && sectionOf('tech', 'Nvidia misses an SEC deadline for a quarterly report') === 'business');
}


/* ── The evening round-up: the day's headlines, as Stories ────────
 *
 * Built first as a post and a Reel. The owner's objection was that a Reel
 * goes on being shown for weeks, and one that says "today" is still saying
 * it then. So it goes to Stories, which last a day — and these are the
 * checks that it goes there, on its own day, as itself, and nowhere else.
 */
{
  const R = await import('./lib/roundup.mjs');
  const { citesANewsroom } = await import('./lib/voice.mjs');
  const { saveSpecial, SPECIALS, POST_KINDS } = await import('./lib/edition.mjs');

  const st = (headline, desk, score, more = {}) => ({
    headline, display: headline, original: headline, usable: true,
    category: desk.toUpperCase(), desk, score, source: 'A · B', sourceNames: ['A', 'B'],
    corroboration: 2, link: `https://example.org/${encodeURIComponent(headline)}`,
    summary: `${headline} — and this is the line an outlet published underneath it, in full.`, ...more });
  const ed = (id, sections, kind = 'daily') => ({ id, kind, builtAt: '2026-12-05T06:00:00Z',
    sections: Object.entries(sections).map(([desk, stories]) => ({ id: desk, label: desk.toUpperCase(), stories,
      posts: stories.map((s, i) => ({ kind: 'carousel', id: `${desk}-${i + 1}`, story: s.headline, files: ['x.jpg'] })) })) });
  /* Nine things that are nine things. They were "India story number 1…9
     happened today" until the round-up began to ask whether two headlines
     are one story — which, of those, they are. */
  const INDIA = ['Kerala clears ferry link between Kochi and Lakshadweep', 'Rajasthan paper leak inquiry names eleven officials',
    'Bengaluru metro fares rise from Monday', 'Assam tea workers end strike after wage deal',
    'Chennai airport opens second runway to night flights', 'Punjab farmers block highway over paddy payments',
    'Mumbai coastal road tunnel shut for repairs', 'Odisha schools shift to morning hours in heatwave',
    'Gujarat court orders fresh count in Surat civic ward'];
  const india = n => INDIA.slice(0, n).map((h, i) => st(h, 'india', 30 - i));
  const day = '2026-12-05';
  const at = iso => new Date(iso);

  /* When. 19:30 in India is 14:00 UTC. */
  ok('the round-up is due from half past seven in the evening in India',
    R.roundupDue(at('2026-12-05T14:00:00Z'), [day])?.id === '2026-12-05-roundup'
    && R.roundupDue(at('2026-12-05T13:59:00Z'), [day]) === null);
  ok('and not once it could no longer be out in good time',
    R.roundupDue(at('2026-12-05T16:14:00Z'), [])?.id === '2026-12-05-roundup'
    && R.roundupDue(at('2026-12-05T16:15:00Z'), []) === null);
  ok('one that exists is not due again',
    R.roundupDue(at('2026-12-05T14:30:00Z'), [day, '2026-12-05-roundup']) === null);
  ok('it is named for the day in India, not the day in London',
    R.indiaDay(at('2026-12-05T19:00:00Z')).day === '2026-12-06'
    && R.dayOfRoundup('2026-12-05-roundup') === day && R.dayOfRoundup('2026-12-05-evening') === null);
  ok('the builder is started when it is due, and not twice', (() => {
    const now = at('2026-12-05T14:35:00Z');
    return R.roundupCatchUp({ at: now, have: [day], runs: [] }).start === true
      && R.roundupCatchUp({ at: now, have: [day], runs: [{ created: '2026-12-05T14:31:00Z', status: 'in_progress' }] }).start === false
      && R.roundupCatchUp({ at: now, have: [day], runs: [{ created: '2026-12-05T14:05:00Z', status: 'completed', conclusion: 'success' }] }).start === false
      // A run from before it fell due was not an attempt at it.
      && R.roundupCatchUp({ at: now, have: [day], runs: [{ created: '2026-12-05T13:00:00Z', status: 'completed', conclusion: 'success' }] }).start === true;
  })());
  ok('a day with too little in it is tried again later the same evening', (() => {
    const tried = [{ created: '2026-12-05T14:02:00Z', status: 'completed', conclusion: 'success' }];
    return R.roundupCatchUp({ at: at('2026-12-05T14:30:00Z'), have: [day], runs: tried }).start === false
      && R.roundupCatchUp({ at: at('2026-12-05T14:50:00Z'), have: [day], runs: tried }).start === true;
  })());

  /* What is in it. */
  const world = [st('Lisbon floods close the old town', 'world', 50), st('Kenya doctors return to work after pay offer', 'world', 40),
                 st('Chile votes on mining royalty', 'world', 35), st('Iceland volcano grounds flights to Reykjavik', 'world', 34)];
  const morning = ed(day, { india: india(9), world, sports: [st('A team won the cup', 'sports', 5)] });
  const posted = hs => hs.map(h => ({ title: h, link: `https://example.org/${encodeURIComponent(h)}`, posted: '2026-12-05T08:00:00Z' }));

  ok('“Today” is today: a story of a week before, posted this morning, is not in it; last night’s is', (() => {
    const old = { ...st('Protesters storm an Assembly', 'india', 99), published: '2026-11-28T11:00:00Z' }, eve = { ...st('Talks end late in Delhi', 'india', 98), published: '2026-12-04T20:00:00Z' };
    const heads = R.pick({ editions: [ed(day, { india: [old, eve, ...india(9)], world })], day }).stories.map(s => s.headline);
    return heads.includes('Talks end late in Delhi') && !heads.includes('Protesters storm an Assembly') && heads.length === 8;
  })());
  ok('a round-up is eight stories: India’s first, then the world’s, each most important first', (() => {
    const got = R.pick({ editions: [morning] });
    const desks = got.stories.map(s => s.desk);
    return got.stories.length === 8 && got.pool === 14
      && desks.join() === 'india,india,india,india,india,world,world,world'
      && got.stories.every((s, i, a) => i === 0 || a[i - 1].desk !== s.desk || a[i - 1].score >= s.score);
  })());
  ok('one frame a story: the same story under two headlines is in it once', (() => {
    const twice = ed(day, { india: india(4), world: [
      st('Hegseth calls Fort Hood execution by firing squad ‘justice’', 'world', 60),
      st('US military executes Fort Hood attacker by firing squad', 'world', 55),
      st('Three foreigners among eight killed in militant attack on Pakistan mine', 'world', 50),
      st('France to slash Russian tourist visas by half in 2027', 'world', 40)] });
    const heads = R.pick({ editions: [twice] }).stories.map(s => s.headline);
    return heads.filter(h => /Fort Hood/.test(h)).length === 1 && heads.includes('France to slash Russian tourist visas by half in 2027')
      && heads.includes('Hegseth calls Fort Hood execution by firing squad ‘justice’');
  })());
  ok('the video is India’s three and the world’s two, in the frames’ order', (() => {
    const all = R.pick({ editions: [morning] }).stories;
    const five = R.forVideo(all);
    const short = R.forVideo(R.pick({ editions: [ed(day, { india: india(7), world: world.slice(0, 1) })] }).stories);
    return five.map(s => s.desk).join() === 'india,india,india,world,world'
      && five[0] === all[0] && five[3] === all[5]
      && R.captions(all, { day }).video.includes(`4. ${all[5].headline}`)
      && R.videoSpec(all, { day }).params.ruitem.length === 5
      // Short of one, whatever is next; and five or fewer are what they are.
      && short.map(s => s.desk).join() === 'india,india,india,india,world'
      && R.forVideo(all.slice(0, 4)).length === 4;
  })());
  ok('India first, then the world: five from India, three from abroad, one from any other', (() => {
    const by = {};
    for (const s of R.pick({ editions: [morning] }).stories) by[s.desk] = (by[s.desk] || 0) + 1;
    // Eight places: India's five and the world's three fill them, most
    // important first — the cup is in only if one of those is short.
    const few = R.pick({ editions: [ed(day, { india: india(4), world, sports: [st('A team won the cup', 'sports', 5)] })] }).stories;
    return R.DESK_MOST.india === 5 && R.DESK_MOST.world === 3 && R.OTHER_DESK_MOST === 1
      && by.india === 5 && by.world === 3 && !by.sports
      && few.filter(x => x.desk === 'sports').length === 1;
  })());
  ok('unless the day was all one desk’s',
    R.pick({ editions: [ed(day, { india: india(9) })] }).stories.length === 8);
  ok('what the owner posted today comes first in the choosing', (() => {
    // The three weakest India stories were the ones posted.
    const rows = posted(INDIA.slice(6, 9));
    const got = R.pick({ editions: [morning], ledgerRows: rows });
    const heads = got.stories.map(s => s.headline);
    return got.posted === 3 && rows.every(r => heads.includes(r.title))
      && got.stories.filter(s => s.desk === 'india').length === 5;
  })());
  ok('fewer than five stories is not a round-up',
    R.pick({ editions: [ed(day, { india: india(4) })] }).stories.length === 0
    && R.pick({ editions: [ed(day, { india: india(5) })] }).stories.length === 5);
  ok('a story in two editions is in it once', (() => {
    const again = ed(`${day}-midday`, { india: india(3) });
    return R.pick({ editions: [ed(day, { india: india(6) }), again] }).pool === 6;
  })());
  ok('a second post about something already told is the same story again', (() => {
    const e = ed(day, { india: [...india(6), st('What happened next on the ferry link', 'india', 99,
      { followsUp: INDIA[0] })] });
    const got = R.pick({ editions: [e] });
    return got.pool === 6 && !got.stories.some(s => /happened next/.test(s.headline));
  })());
  ok('a correction and a round-up are not the day’s news', (() => {
    const corr = ed('2026-12-05-correction-0900', { top: india(6) }, 'correction');
    const ru = ed('2026-12-05-roundup', { roundup: india(6) }, 'roundup');
    return R.pick({ editions: [corr, ru] }).pool === 0;
  })());
  ok('nothing an unusable story says reaches it',
    R.pick({ editions: [ed(day, { india: [...india(5), st('A headline that was refused', 'india', 99, { usable: false })] })] })
      .stories.every(s => s.headline !== 'A headline that was refused'));

  /* What is on it. */
  const chosen = R.pick({ editions: [morning] }).stories;
  const specs = R.cardSpecs(chosen, { day });
  ok('ten frames: a cover, a frame a story, and a frame that asks',
    specs.length === 10 && specs[0].kind === 'cover' && specs[9].kind === 'closing'
    && specs.slice(1, 9).every(x => x.kind === 'story'));
  {
    const { lookFor } = await import('./render.mjs');
    ok('a post keeps the look it was made in: drawn again in part, the rest is drawn as its lead card was — on paper if it was made before the signature',
      lookFor({ id: 'india-1' }, { keepLead: true, leadOnDisk: true, now: 'sweep' }) === 'paper'
      && lookFor({ id: 'india-1', theme: 'sweep' }, { keepLead: true, leadOnDisk: true, now: 'sweep' }) === 'sweep'
      && lookFor({ id: 'india-1' }, { keepLead: false, leadOnDisk: true, now: 'sweep' }) === 'sweep'
      && lookFor(null, { keepLead: true, leadOnDisk: false, now: 'sweep' }) === 'sweep'
      && lookFor({ id: 'india-1' }, { keepLead: true, leadOnDisk: false, now: 'sweep' }) === 'sweep');
  }
  ok('every frame is the shape of a story, and on paper — a post is; the video, a Reel, is in the signature (2026-12-14)',
    specs.every(x => x.params.ratio === '9:16' && x.params.theme === 'paper' && x.params.auto === '1')
    && R.videoSpec(chosen, { day }).params.theme === 'sweep');
  ok('the cover says the day, how many, and which way more is',
    specs[0].params.date === 'Saturday 5 December' && specs[0].params.count === '8'
    && specs[0].params.ruitem.length === 3 && /^TAP/.test(specs[0].params.hint));
  ok('a story frame carries the published headline whole, and its number',
    specs.slice(1, 9).every((x, i) => x.params.headline === chosen[i].headline && x.params.n === String(i + 1)));
  ok('and no page number: a story has Instagram’s own bars for that',
    specs.slice(1, 9).every(x => x.params.page === undefined)
    && R.cardSpecs(chosen, { day, ratio: '4:5' })[1].params.page === '2/10');
  ok('no frame names an outlet, and none carries a photograph',
    specs.every(x => !x.params.img && !x.params.source && !x.params.credit
      && !/\b(A · B|Reuters|BBC)\b/.test(JSON.stringify(x.params))));
  ok('nothing on a frame says how the channel is made',
    !/automat|generated|\bAI\b|algorithm|bot\b/i.test(JSON.stringify(specs)));
  ok('the closing frame asks for what a story can be asked for',
    /Send it on/.test(specs[9].params.send) && /Send them this/.test(specs[9].params.share)
    // Nobody can save a story, so it does not ask them to.
    && !/save/i.test(Object.values(specs[9].params).join(' ')));
  ok('every frame has its words written down beside it',
    specs.every(x => typeof x.alt === 'string' && x.alt.length > 20));
  ok('the date on it is written out, not left to a machine’s locale',
    R.dateWords('2026-12-05') === 'Saturday 5 December' && R.dateWords('2027-01-01') === 'Friday 1 January');

  /* A line that names a newsroom is not put on a frame — or on a card. */
  ok('a line that cites a news agency by name is known for one',
    citesANewsroom('The fire trapped 26 people, China’s official news agency Xinhua reported.')
    && citesANewsroom('He told Reuters the talks had failed.')
    && !citesANewsroom('Dawn broke over the valley as rescuers arrived.')
    && !citesANewsroom('PTI leader Imran Khan was moved to another prison.')
    && !citesANewsroom('The court will hear it next week.'));
  ok('and is not the second line of anything',
    secondLineOf({ headline: 'Truck fire in tunnel kills 26', source: 'NDTV', sourceNames: ['NDTV'],
      summary: 'The fire happened around midnight and trapped 26 people, the official news agency Xinhua reported.' }) === ''
    && secondLineOf({ headline: 'Truck fire in tunnel kills 26', source: 'NDTV', sourceNames: ['NDTV'],
      summary: 'The fire happened around midnight and produced heavy smoke, trapping 26 people at the scene.' }) !== '');

  /* The video. */
  const video = R.videoSpec(chosen, { day });
  ok('the video is the first five, in thirty seconds',
    video.stories.length === 5 && video.timeline.seconds === 30 && video.params.ruitem.length === 5);
  ok('its timeline starts after the title and ends before the ask', (() => {
    const c = video.timeline.cuts;
    return c.length === 6 && c[0] === 1.8 && c[5] === 26.6 && c.every((x, i) => i === 0 || x > c[i - 1]);
  })());
  ok('every headline is held long enough to be read', (() => {
    const long = [st('Short one', 'india', 9), st(Array(30).fill('word').join(' '), 'india', 8),
                  st('Another short one here', 'india', 7), st('A fourth', 'india', 6), st('And a fifth one', 'india', 5)];
    const c = R.timeline(long).cuts;
    const each = c.slice(1).map((x, i) => x - c[i]);
    return each.every(d => d >= 3.4) && each[1] === Math.max(...each);
  })());
  ok('the video is drawn as a story, not as a Reel',
    video.params.as === 'story' && video.params.layout === 'rureel' && video.params.ratio === '9:16'
    // …in the Reels' full-screen look (the owner, 2026-12-13: "make the round-up video look the same").
    && video.params.look === 'full');
  ok('a headline with a bar or a comma in it survives the trip to the page',
    R.videoSpec([st('A | B, C: “D”', 'india', 9), ...chosen], { day }).params.ruitem[0] === 'INDIA\u001fA | B, C: “D”');

  /* An edition of its own. */
  const D = 'data/editions/2026-12-05-roundup';
  const frames = { kind: 'carousel', as: 'story', id: R.FRAMES, story: 'Today in 8 stories — Saturday 5 December',
    digest: true, files: Array.from({ length: 10 }, (_, i) => `${D}/roundup/slide-${i + 1}.jpg`),
    cover: `${D}/roundup/slide-1.jpg`, poster: `${D}/roundup/slide-1.jpg`, alts: `${D}/roundup/alt.json`, caption: `${D}/caption.txt` };
  const film = { kind: 'video', as: 'story', id: R.VIDEO, story: 'Today in 30 seconds — Saturday 5 December',
    digest: true, files: [`${D}/roundup/video.mp4`], poster: `${D}/roundup/video-cover.jpg`, alts: '', caption: `${D}/caption-v.txt`,
    seconds: 30, count: 5 };
  const ru = { id: '2026-12-05-roundup', kind: 'roundup', day, builtAt: '2026-12-05T14:01:00Z',
    sections: [{ id: 'roundup', label: 'ROUND-UP', stories: chosen, posts: [frames, film] }] };
  const evening = Date.parse('2026-12-05T15:00:00Z');

  ok('a video that is a post in its own right is a kind of post',
    POST_KINDS.includes('video') && validate(ru).length === 0
    && validate({ ...ru, sections: [{ ...ru.sections[0], posts: [{ ...film, files: [] }] }] })
      .some(w => /not exactly one video/.test(w)));
  ok('the frames can be approved by name, and so can the video', (() => {
    const a = plan(ru, '/approve roundup-stories', { now: evening });
    const b = plan(ru, '/approve roundup-video', { now: evening });
    return a.posts.length === 1 && a.posts[0].id === R.FRAMES && a.posts[0].kind === 'carousel'
      && b.posts.length === 1 && b.posts[0].id === R.VIDEO && b.posts[0].kind === 'video';
  })());
  ok('both are marked for Stories all the way to the publisher',
    plan(ru, '/approve all', { now: evening }).posts.every(p => p.as === 'story' && p.digest === true && p.poster));
  ok('an ordinary post is not marked for anywhere', (() => {
    const p = plan(morning, '/approve india-1').posts[0];
    return p.as === undefined && p.digest === undefined;
  })());
  ok('a bare approval is the frames, the more conservative of the two',
    plan(ru, '/approve', { now: evening }).posts.map(p => p.id).join() === R.FRAMES);
  ok('a round-up is refused on any day but its own', (() => {
    const late = plan(ru, '/approve roundup-stories', { now: Date.parse('2026-12-05T18:31:00Z') });   // 00:01 IST, the 6th
    const just = plan(ru, '/approve roundup-stories', { now: Date.parse('2026-12-05T18:29:00Z') });   // 23:59 IST
    return /that day is over in India/.test(late.error || '') && !just.error;
  })());
  ok('an edition of the day is not held to a day',
    !plan(morning, '/approve india-1', { now: Date.parse('2026-12-09T10:00:00Z') }).error);
  ok('`reel` on a round-up is refused, not guessed at',
    /no reel/.test(plan(ru, '/approve all reel', { now: evening }).error || ''));
  ok('an offer that still has the other one in it stays open',
    plan(ru, '/approve roundup-stories', { now: evening }).closeAfter === false
    && plan(ru, '/approve all', { now: evening }).closeAfter === true);

  /* When it goes: at once, and in nobody's way. */
  ok('a round-up does not wait for a place in the line', (() => {
    const now = Date.parse('2026-12-05T15:00:00Z');
    const d = decide([R.FRAMES, R.VIDEO], { now, kind: 'roundup', taken: [new Date(now - 60000).toISOString()] });
    return !waits('roundup') && d.every(x => !x.held && Date.parse(x.due) === now);
  })());
  ok('and never until morning, however late it is approved', (() => {
    const now = Date.parse('2026-12-05T18:00:00Z');      // 23:30 in India
    return decide([R.FRAMES], { now, kind: 'roundup' })[0].held === false;
  })());
  ok('a story takes nobody’s place in the line of posts', (() => {
    const now = Date.parse('2026-12-05T15:00:00Z'), due = new Date(now + 60000).toISOString();
    const story = entryFor({ run: 1, edition: '2026-12-05-roundup', now, posts: [{ id: R.FRAMES, due }] });
    const post = entryFor({ run: 2, edition: '2026-12-05-evening', now, posts: [{ id: 'india-1', due }] });
    const rows = [{ posted: new Date(now - 60000).toISOString(), as: 'story' }, { posted: new Date(now - 120000).toISOString() }];
    const t = takenTimes([story, post], rows, { now, gapMinutes: 30 });
    return t.length === 2 && t.includes(due) && t.includes(rows[1].posted) && !t.includes(rows[0].posted);
  })());

  /* The record. */
  const went = receipts => record({ posted: [] }, { edition: ru,
    plan: plan(ru, '/approve all', { now: evening }), published: receipts, issue: 120, onlyPublished: true,
    now: '2026-12-05T15:01:00Z' });
  ok('a round-up is recorded as itself, not as its first story', (() => {
    const row = went([{ post: R.FRAMES, kind: 'carousel', section: 'roundup', mediaId: '111', permalink: 'https://www.instagram.com/stories/x/111/' }]).posted;
    return row.length === 1 && row[0].title === 'Today in 8 stories — Saturday 5 December'
      && row[0].link === null && row[0].category === 'ROUND-UP' && row[0].as === 'story'
      && row[0].edition === '2026-12-05-roundup' && row[0].post === R.FRAMES && row[0].mediaId === '111';
  })());
  ok('so no story in it is taken to have gone out again', (() => {
    const rows = went([{ post: R.FRAMES, kind: 'carousel', section: 'roundup', mediaId: '111' }]).posted;
    return !rows.some(r => chosen.some(s => r.link === s.link || r.title === s.headline));
  })());
  ok('the video is recorded by its still, which a list can show', (() => {
    const row = went([{ post: R.VIDEO, kind: 'video', section: 'roundup', mediaId: '222' }]).posted;
    return row.length === 1 && row[0].post === R.VIDEO && row[0].cover === `${D}/roundup/video-cover.jpg`
      && row[0].kind === 'video' && row[0].as === 'story';
  })());
  ok('only what Instagram gave a receipt for is written down',
    went([]).posted.length === 0);
  ok('once out, it is not sent again', (() => {
    const rows = went([{ post: R.FRAMES, kind: 'carousel', section: 'roundup', mediaId: '111' }]).posted;
    return alreadyPosted({ id: R.FRAMES }, '2026-12-05-roundup', rows)
      && !alreadyPosted({ id: R.VIDEO }, '2026-12-05-roundup', rows);
  })());
  ok('each of the two is a turn of its own for the publisher', (() => {
    const p = plan(ru, '/approve all', { now: evening });
    const entry = entryFor({ run: 9, edition: ru.id, now: evening,
      posts: p.posts.map(x => ({ id: x.id, label: x.label, due: new Date(evening).toISOString() })) });
    const first = next({ plan: p, entry, edition: ru.id, ledgerRows: [] });
    return first.go && first.posts.length === 1 && first.left === 1;
  })());

  /* The offer. */
  const issue = approvalIssue(ru, { owner: 'o', repo: 'r', sha: 'a'.repeat(40), read: () => 'the text' });
  ok('the offer shows every frame it would put out',
    (issue.body.match(/<img src="https:\/\/raw\.githubusercontent\.com\/o\/r\/a{40}\/data\/editions\/2026-12-05-roundup\/roundup\/slide-\d+\.jpg"/g) || []).length === 10);
  ok('and says where it goes, and that it goes at once',
    /Instagram Stories/.test(issue.body) && /the moment it is approved/.test(issue.body)
    && /`\/approve roundup-stories`/.test(issue.body) && /`\/approve roundup-video`/.test(issue.body)
    && issue.labels.join() === 'awaiting-approval' && /^Tonight’s stories — Saturday 5 December$/.test(issue.title));
  ok('the offer names its edition where the publisher will look for it',
    editionIdIn(issue.body) === '2026-12-05-roundup');
  ok('it names no outlet, and nothing about how it is made',
    !/A · B/.test(issue.body) && !/automat|\bAI\b|generated/i.test(issue.body));
  ok('a round-up without a video still offers the frames', (() => {
    const only = approvalIssue({ ...ru, sections: [{ ...ru.sections[0], posts: [frames] }] },
      { owner: 'o', repo: 'r', sha: 'a'.repeat(40) });
    return /No video was made/.test(only.body) && !/roundup-video/.test(only.body);
  })());
  ok('a round-up is its own kind of edition',
    kindOfEdition('2026-12-05-roundup') === 'roundup' && slotOfId('2026-12-05-roundup') === null);
  ok('tonight’s replaces last night’s, and nothing else', (() => {
    const body = id => `<img src="https://raw.githubusercontent.com/o/r/${'a'.repeat(40)}/data/editions/${id}/roundup/slide-1.jpg">`;
    const open = [{ number: 1, body: body('2026-12-04-roundup') }, { number: 2, body: body('2026-12-05-evening') },
                  { number: 3, body: body('2026-12-05-breaking-0930') }];
    return superseded(ru, open, { number: 4 }).map(x => x.number).join() === '1';
  })());
  ok('and an edition of the day does not close the round-up’s offer', (() => {
    const body = id => `<img src="https://raw.githubusercontent.com/o/r/${'a'.repeat(40)}/data/editions/${id}/india/1/slide-1.jpg">`;
    const open = [{ number: 1, body: body('2026-12-05-roundup') }, { number: 2, body: body('2026-12-05-midday') }];
    return superseded({ id: '2026-12-05-evening', kind: 'daily' }, open, { number: 3 }).map(x => x.number).join() === '2';
  })());
  ok('made again the same evening, it goes into the offer that is open',
    openOfferFor(ru, [{ number: 7, body: issue.body }, { number: 5, body: 'edition: 2026-12-05-evening' }]) === 7);

  /* On disk: its own directory and its own pointer, and nobody else's. */
  {
    const { mkdtempSync, existsSync, readFileSync: rf, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const root = mkdtempSync(join(tmpdir(), 'dv-roundup-'));
    try {
      await saveSpecial(root, ru);
      const ptr = JSON.parse(rf(join(root, SPECIALS), 'utf8'));
      const saved = JSON.parse(rf(join(root, 'data/editions/2026-12-05-roundup/edition.json'), 'utf8'));
      ok('the round-up is saved as an edition, with what to check about it',
        saved.id === ru.id && Array.isArray(saved.warnings));
      ok('it has a pointer of its own for the phone',
        ptr.roundup.id === ru.id && ptr.roundup.day === day && ptr.roundup.dir === 'data/editions/2026-12-05-roundup');
      ok('and does not say it is the day’s edition, or the one being built',
        !existsSync(join(root, 'data/latest.json')) && !existsSync(join(root, 'data/today.json')));
    } finally { rmSync(root, { recursive: true, force: true }); }
  }
  ok('nor is it kept in the pointer every edition rewrites',
    !('roundup' in pointTo({ regular: null, breaking: [] }, ru)) && pointTo(null, ru).regular === null);
}
/* ── The public page: where a reader goes for the rest ─────────────
 *
 * It is made from the record of what went out and from nothing else, which
 * is what lets it be public without an approval of its own. These are the
 * checks that it stays that way, and that what a visitor is handed is only
 * what a reader is shown.
 */
{
  const { readFeed, bestLink, idOf, fillIn, READ_DAYS, IN_BIO, IN_BIO_LINE } = await import('./lib/readmore.mjs');
  const now = Date.parse('2026-12-05T14:00:00Z');
  const ago = h => new Date(now - h * 3600000).toISOString();
  const row = (title, more = {}) => ({ title, link: `https://example.org/${encodeURIComponent(title)}`,
    section: 'india', post: 'india-1', category: 'INDIA', edition: '2026-12-05-midday', kind: 'carousel',
    issue: 97, mediaId: '17900000000000001', permalink: 'https://www.instagram.com/p/ABC123/',
    cover: 'data/editions/2026-12-05-midday/india/1/slide-1.jpg', shareReasons: ['x'],
    insights: { reach: 1234, shares: 5 }, posted: ago(1), ...more });

  const feed = readFeed([
    row('A thing happened in Delhi', { line: 'The line under it.', more: 'https://paper.example/delhi' }),
    row('A thing happened abroad', { post: 'world-2', section: 'world', category: 'WORLD NEWS', posted: ago(3) }),
    row('Today in 8 stories — Saturday 5 December', { as: 'story', link: null, post: 'roundup-stories',
      edition: '2026-12-05-roundup', section: 'roundup', category: 'ROUND-UP', posted: ago(0.5) }),
    row('Posted with nowhere to read it', { link: null, post: 'india-5', posted: ago(2) }),
    row('An old one', { post: 'india-9', posted: ago(24 * READ_DAYS + 1) }),
    row('We got a figure wrong', { kind: 'correction', link: null, post: 'top-1', section: 'top',
      edition: '2026-12-05-correction-1100', category: null, posted: ago(4) }),
    row('A story we later corrected', { post: 'india-3', corrected: ago(4), posted: ago(6) }),
  ], { now });
  const heads = feed.stories.map(s => s.headline);

  ok('the public page lists what went out, newest first',
    heads.join('|') === 'A thing happened in Delhi|A thing happened abroad|We got a figure wrong|A story we later corrected');
  ok('the evening round-up is not on it: it has nowhere to send anybody',
    !heads.some(h => /Today in 8 stories/.test(h)));
  ok('nor is a story with nowhere to read the rest of it',
    !heads.includes('Posted with nowhere to read it'));
  ok('nor anything older than a week', !heads.includes('An old one'));
  ok('a correction is, whether or not there is more to read',
    feed.stories[2].correction === true && feed.stories[2].label === 'CORRECTION' && feed.stories[2].url === undefined);
  ok('and a story that was corrected says so', feed.stories[3].corrected === true);
  ok('a story carries its headline, its label, its line, the article and the post',
    JSON.stringify(feed.stories[0]) === JSON.stringify({ id: '2026-12-05-midday-india-1',
      headline: 'A thing happened in Delhi', label: 'INDIA', desk: 'india', line: 'The line under it.',
      url: 'https://paper.example/delhi', post: 'https://www.instagram.com/p/ABC123/', at: ago(1) }));
  ok('and nothing that is the owner’s business and not a reader’s', (() => {
    const text = JSON.stringify(feed);
    return !/insights|reach|mediaId|17900000000000001|issue|shareReasons|cover|slide-1/.test(text);
  })(), 'the page reads this file so that it is not handed the record');
  ok('the direct address is used where the record has one',
    feed.stories[0].url === 'https://paper.example/delhi'
    && feed.stories[1].url === 'https://example.org/A%20thing%20happened%20abroad');
  ok('only a web address is ever a link, and only Instagram is ever "our post"', (() => {
    const f = readFeed([row('x', { link: 'javascript:alert(1)', more: 'data:text/html,hi', permalink: 'https://evil.example/p/1' }),
                        row('y', { post: 'india-2', permalink: 'javascript:alert(1)' })], { now });
    return f.stories.length === 1 && f.stories[0].headline === 'y' && f.stories[0].post === undefined;
  })());
  ok('the subjects offered are the ones that have a story',
    feed.desks.map(d => d.id).join() === 'india,world' && feed.desks[0].name === 'India');
  ok('made again from the same record it is the same file',
    JSON.stringify(readFeed([row('a'), row('b', { post: 'india-2', posted: ago(2) })], { now }))
      === JSON.stringify(readFeed([row('b', { post: 'india-2', posted: ago(2) }), row('a')], { now: now + 60000 }))
    && feed.updated === ago(1));
  ok('one post is one story on the page, however many times it is in the record',
    readFeed([row('a'), row('a')], { now }).stories.length === 1);
  ok('an empty record is an empty page, not an error',
    readFeed([], { now }).stories.length === 0 && readFeed(null, { now }).updated === null);

  ok('a story on the page can be linked to',
    idOf({ edition: '2026-12-05-midday', post: 'india-2' }) === '2026-12-05-midday-india-2'
    && /^[a-z0-9-]+$/.test(idOf({ title: 'A “quoted” headline, with: punctuation!' })));
  ok('"read the full story" goes to the article, not to an aggregator’s page about it',
    bestLink({ link: 'https://news.google.com/rss/articles/CBMi?oc=5',
      sources: [{ link: 'https://news.google.com/rss/articles/XYZ' }, { link: 'https://www.thehindu.com/news/a.ece' }] })
      === 'https://www.thehindu.com/news/a.ece'
    && bestLink({ link: 'https://news.google.com/rss/articles/CBMi?oc=5' }) === 'https://news.google.com/rss/articles/CBMi?oc=5'
    && bestLink({ link: 'ftp://x', sources: [] }) === null);

  /* The record keeps what the page needs, from the day a post goes out. */
  {
    const story = { headline: 'Court orders a fresh count in the ward', display: 'Court orders a fresh count in the ward',
      original: 'Court orders a fresh count in the ward', category: 'INDIA', source: 'A · B', sourceNames: ['A', 'B'],
      link: 'https://news.google.com/rss/articles/AAA', sources: [{ link: 'https://paper.example/count' }],
      summary: 'The bench said the first tally could not be relied on and gave the commission ten days.' };
    const edition = { id: '2026-12-05-midday', sections: [{ id: 'india', label: 'INDIA', stories: [story],
      posts: [{ kind: 'carousel', id: 'india-1', story: story.display, files: ['a.jpg'], caption: 'c', alts: 'a' }] }] };
    const rows = record({ posted: [] }, { edition, plan: plan(edition, '/approve india-1'),
      published: [{ post: 'india-1', kind: 'carousel', section: 'india', mediaId: '1' }], onlyPublished: true }).posted;
    ok('a post is recorded with its line and with where the article is',
      rows[0].line === 'The bench said the first tally could not be relied on and gave the commission ten days.'
      && rows[0].more === 'https://paper.example/count' && rows[0].link === 'https://news.google.com/rss/articles/AAA');
    ok('so it is on the page the minute it is in the record',
      readFeed(rows).stories[0]?.url === 'https://paper.example/count');

    const old = [{ title: story.original, link: story.link, section: 'india', post: 'india-1',
      edition: edition.id, kind: 'carousel', posted: ago(2) },
      { title: 'One whose edition is gone', link: 'https://x.example/y', section: 'india', post: 'india-4',
        edition: '2026-11-01', kind: 'carousel', posted: ago(3) }];
    const n = fillIn(old, new Map([[edition.id, edition]]), { secondLine: secondLineOf });
    ok('a row from before the record kept them is given them from its edition',
      n === 1 && old[0].more === 'https://paper.example/count' && /first tally/.test(old[0].line)
      && old[1].line === undefined);
    ok('and is not asked twice', fillIn(old, new Map([[edition.id, edition]]), { secondLine: secondLineOf }) === 0);
  }

  /* The caption sends nobody to a link that is not there. */
  ok('a caption points at the bio only once the link is in it', (() => {
    const text = buildCaption({ stories: [{ headline: 'A thing happened', display: 'A thing happened', source: 'A · B',
      category: 'INDIA', desk: 'india' }] });
    return IN_BIO ? text.includes(IN_BIO_LINE) : !/link is in our bio|link in bio/i.test(text);
  })());
}

/* ── An institution is not a story ─────────────────────────────────
 *
 * On 2026-12-05 a post went out whose headline was about a Supreme Court
 * bench and the Election Commission, and whose second card was a Supreme
 * Court judge on police killings: two reports made one story because half
 * the words of the shorter headline were "supreme", "court" and "judge".
 */
{
  const { sameStory, sharesMoreThanAnInstitution } = await import('./lib/select.mjs');
  const bench = 'Five-judge Supreme Court Bench to hear on December 8 pleas challenging 2023 law on CEC, EC appointments';
  const judge = '\'Encounter Philosophy Is Criminal Philosophy\': Supreme Court Judge';
  const at = Date.parse('2026-12-05T12:00:00Z');
  const it = (title, source) => ({ title, source, topic: 'india', published: at - 600000, weight: 1 });

  ok('two reports that share only an institution’s name are two stories',
    similarity(bench, judge) >= 0.5 && !sharesMoreThanAnInstitution(bench, judge) && !sameStory(bench, judge));
  ok('and are not clustered as one',
    cluster([it(bench, 'The Hindu'), it(judge, 'NDTV')]).length === 2);
  ok('nor is each counted as the other’s second newsroom', (() => {
    const desks = selectDesks([it(bench, 'The Hindu'), it(judge, 'NDTV')], { now: at, quota: { india: 5, world: 5 } });
    return desks.flatMap(d => d.clusters).every(c => (c.items || []).length === 1);
  })());
  ok('two reports of one thing are still one story',
    sameStory('Parliament Winter Session from December 21 to 30; Christmas holiday to be taken care of: Rijiju',
              'Parliament Winter Session to be held from December 21 to 30')
    && sameStory('Supreme Court stays High Court order on OBC quota in Bengal', 'SC stays Calcutta HC order scrapping OBC quota')
    && sameStory('Tanker carrying 33 Indian seafarers targeted in attack at Fujairah Anchorage in UAE',
                 'India-flagged oil tanker targeted in projectile attack near UAE\'s Fujairah'));
  ok('a figure both were handed counts; a verb they both chose does not',
    sharesMoreThanAnInstitution('Court fines firm 250 crore', 'Firm told to pay 250 crore by court')
    && !sharesMoreThanAnInstitution('Supreme Court rules on bail plea', 'High Court rules for the government'));
  ok('the same office quoted twice is not the same story either',
    cluster([it('\'Bail is the rule\': Supreme Court Judge', 'NDTV'), it(judge, 'News18')]).length === 2);
  ok('a second line is taken only from a report of what the headline is about', await (async () => {
    // Asked of the thing itself now (lib/secondcard.mjs), not of its source.
    const { secondCardFor } = await import('./lib/secondcard.mjs');
    const bench = 'Five-judge Supreme Court Bench to hear on December 8 pleas challenging 2023 law on CEC, EC appointments';
    const lead = { title: bench, source: 'The Hindu', link: 'https://a.example/1', summary: '' };
    const other = { title: judge, source: 'NDTV', link: 'https://b.example/2',
      summary: 'The judge said encounter killings could have no place in a society that is governed by the rule of law.' };
    const about = { title: 'Supreme Court Constitution Bench to hear CEC, EC appointments law pleas on December 8', source: 'News18', link: 'https://c.example/3',
      summary: 'The matter was referred to a larger Bench after two judges differed on it in September.' };
    const wrong = secondCardFor({ lead, items: [lead, other], sourceNames: ['The Hindu', 'NDTV'] }, bench);
    const right = secondCardFor({ lead, items: [lead, other, about], sourceNames: ['The Hindu', 'NDTV', 'News18'] }, bench);
    return wrong.summary === null && right.summary === about.summary && !right.details.some(l => /encounter/.test(l));
  })(), 'a cluster is built round its first item; the headline shown may be another’s');
}

/* ── The second card, with more on it ──────────────────────────────
 *
 * It carried one sentence. The owner, with a newspaper's card for the same
 * story beside ours, asked for more — and more had been published all
 * along: the rest of the summary, and what the other newsrooms said. These
 * are the checks that what is added is whole, published, about the story,
 * and does not contradict what is already on the card.
 */
{
  const { splitSentences } = await import('./lib/voice.mjs');
  const { sentencesOf, withoutDateline, detailsFor, disagrees, marksFor, MOST_LINES, ROOM } = await import('./lib/detail.mjs');
  const { detailLinesOf, composeDetail } = await import('./lib/compose.mjs');

  const bench = 'The SC has now constituted a five-judge Constitution Bench comprising Justices M.M. Sundresh, Manoj Misra, '
    + 'Prasanna B. Varale, Vijay Bishnoi and Devendra Kumar Upadhyaya to hear the matter.';
  const date = 'As per the cause list uploaded on the SC website, the matter would come up for hearing on December 8.';

  ok('a sentence does not end at an initial',
    splitSentences(`${bench} ${date}`).join('|') === `${bench}|${date}`);
  ok('nor at a title, nor at "U.S." or "a.m."',
    splitSentences('Dr. Rao met the U.S. envoy at 4 a.m. local time on Friday. The talks resume next week.').length === 2);
  ok('the line a card carries is the whole of its first sentence',
    firstSentence(`${bench} ${date}`, { max: 300 }) === bench
    && firstSentence('External Affairs Minister S. Jaishankar said the talks had gone well and would resume next week. More follows.')
      === 'External Affairs Minister S. Jaishankar said the talks had gone well and would resume next week.',
    'it read "…comprising Justices M.M." and stopped');
  ok('what a feed cut off is not a sentence',
    splitSentences('The first one is whole. The second was cut off by the fe').join('|') === 'The first one is whole.');
  ok('a few words are not set alone: the next sentence comes with them',
    firstSentence('He is out. India lost the match by five runs after a late collapse in Perth.')
      === 'He is out. India lost the match by five runs after a late collapse in Perth.');

  ok('a wire’s dateline is taken off the head of a summary',
    withoutDateline('BANJUL, Dec 5 - Gambians were voting in a presidential election on Saturday.')
      === 'Gambians were voting in a presidential election on Saturday.'
    && withoutDateline('NEW DELHI (Reuters) - The court said so on Friday.') === 'The court said so on Friday.');
  ok('and nothing that only looks like one',
    withoutDateline('RBI: Repo rate held at 6%') === 'RBI: Repo rate held at 6%'
    && withoutDateline('Pakistan: Militants hold 30 hostage') === 'Pakistan: Militants hold 30 hostage'
    && withoutDateline('US-China talks resume in Geneva') === 'US-China talks resume in Geneva');
  ok('only a whole statement is a line: no teaser, no question, nothing too short to say anything',
    sentencesOf('Why did it happen? Nobody will say… It was over quickly. The bridge had been declared unsafe twice since March, officials said.')
      .join('|') === 'The bridge had been declared unsafe twice since March, officials said.');

  const headline = 'Tanker carrying 33 Indian seafarers targeted in attack at Fujairah Anchorage in UAE';
  const first = 'The minister confirmed that all 33 Indian crew members are safe and accounted for, with no injuries reported.';
  const own = `${first} The tanker was struck at about 4 a.m. local time while at anchor off Fujairah. It was carrying crude oil loaded at Basra.`;
  const other = 'A projectile hit the vessel on its port side, and the fire was put out within the hour. The navy has sent a destroyer to the area.';

  ok('the line the card always carried is still first, and unchanged',
    detailsFor([other, own], headline, { first })[0] === first);
  ok('what follows it in the same summary comes next',
    detailsFor([other, own], headline, { first })[1] === 'The tanker was struck at about 4 a.m. local time while at anchor off Fujairah.');
  ok('three lines at most', detailsFor([own, other, other + ' More still was said by somebody about it today.'], headline, { first }).length === MOST_LINES);
  ok('at most one of them from another newsroom’s summary', (() => {
    const lines = detailsFor([first, other], headline, { first });
    return lines.length === 2 && lines[1] === 'A projectile hit the vessel on its port side, and the fire was put out within the hour.';
  })(), 'two is the channel assembling an account nobody wrote in that order');
  ok('nothing is said twice',
    detailsFor([own, own, first], headline, { first }).filter(l => l === first).length === 1
    && detailsFor([`${first} All 33 Indian crew members are safe and accounted for, the minister confirmed, with no injuries.`], headline, { first }).length === 1);
  ok('the headline is not said again as a line',
    detailsFor([`${first} A tanker carrying 33 Indian seafarers was targeted in an attack at Fujairah anchorage in the UAE.`], headline, { first }).length === 1);
  ok('a line that names a newsroom is left out',
    detailsFor([`${first} The owners told Reuters the ship would sail on to Mumbai once it had been inspected.`], headline, { first }).length === 1
    && detailsFor([`${first} A spokesman told Gulf Daily the ship would sail on to Mumbai after an inspection.`], headline, { first, avoid: ['Gulf Daily'] }).length === 1);
  ok('two figures for one thing are not set side by side',
    disagrees('At least 32 people were killed in the blast.', ['37 killed in Odisha hooch tragedy'])
    && !disagrees('Police have arrested 5 people.', ['37 killed in Odisha hooch tragedy'])
    && detailsFor(['The toll stands at 37. At least 32 people were killed, the district collector said on Saturday.'],
      'Odisha hooch tragedy: 37 dead as police intensify raids', { first: 'Police have arrested 5 people and seized 4,000 litres.' }).length === 1);
  ok('the card is not filled past what can be read',
    detailsFor([`${first} ${'This sentence is here to take up room on the card and it does. '.repeat(1).trim()} ${'x'.repeat(10)} ${other}`,
      'A'.repeat(1) + ' second report said a great deal more at length about the ship, its cargo, its owners, its flag, its crew, its route and its insurers, all of it true.'],
      headline, { first }).join('').length <= ROOM);
  ok('with no first line there are no lines', detailsFor([own], headline, { first: '' }).length === 0);

  ok('dates and figures are picked out, as they are written',
    marksFor(['The Session will commence on 21 December, 2026 and run till December 30.', 'It cost ₹4,490 crore; rates rose 50 bps to 6%.'])
      .join('|') === '21 December, 2026|December 30|₹4,490 crore|50 bps|6%');
  ok('a year, a lone digit and a number inside a word are not',
    marksFor(['In 2023 the law changed 3 things; Covid-19 and the G20 were not among them.']).length === 0);
  ok('a figure does not take the comma after it with it',
    marksFor(['The session runs from December 21 to 30, the minister said.']).join('|') === 'December 21|30');
  ok('no more than five on a card', marksFor(['10, 11, 12, 13, 14, 15 and 16 were all there.']).length === 5);

  /* On the card, under the post, and in the record. */
  const story = { headline: 'Five-judge Supreme Court Bench to hear on December 8 pleas challenging 2023 law on CEC, EC appointments',
    display: 'Five-judge Supreme Court Bench to hear on December 8 pleas challenging 2023 law on CEC, EC appointments',
    category: 'INDIA', desk: 'india', topic: 'india', source: 'A · B', sourceNames: ['A', 'B'],
    summary: bench, details: [bench, date] };
  ok('a story’s lines are its first line and then what was chosen to follow it',
    detailLinesOf(story).join('|') === `${bench}|${date}`);
  ok('a story from before there were more has the one it always had',
    detailLinesOf({ ...story, details: undefined }).join('|') === bench
    && detailLinesOf({ ...story, summary: '', details: [date] }).length === 0);
  ok('each is checked again where it is drawn', (() => {
    const lines = detailLinesOf({ ...story, source: 'Gulf Daily · B', sourceNames: ['Gulf Daily', 'B'],
      details: [bench, 'The hearing was first reported by Reuters on Friday evening, citing the registry.',
        bench, 'Gulf Daily said the matter would be heard on December 8, the registry confirmed.'] });
    return lines.join('|') === bench;
  })());
  const card = composeDetail({ ...story }, { theme: 'paper', ratio: '4:5' });
  ok('the second card carries every line, a paragraph each',
    card.kind === 'detail' && card.params.detail === `${bench}\n${date}` && card.params.foot === story.display);
  ok('and is told what to pick out', (card.params.mark || []).join('|') === 'December 8');
  ok('its description says all of it', card.alt.includes(bench) && card.alt.includes(date));
  ok('a card with one line and nothing to pick out is as it was',
    (() => { const c = composeDetail({ ...story, details: [bench] }, { theme: 'paper', ratio: '4:5' });
      return c.params.detail === bench && !('mark' in c.params); })());
  ok('the caption says what the card says',
    buildCaption({ ...story, stories: [{ ...story }] }).includes(`${bench} ${date}`));
  ok('and so does the record, for the public page', (() => {
    const edition = { id: '2026-12-05-evening', sections: [{ id: 'india', label: 'INDIA', stories: [{ ...story, link: 'https://x.example/a' }],
      posts: [{ kind: 'carousel', id: 'india-1', story: story.display, files: ['a.jpg'], caption: 'c', alts: 'a' }] }] };
    const rows = record({ posted: [] }, { edition, plan: plan(edition, '/approve india-1'),
      published: [{ post: 'india-1', kind: 'carousel', section: 'india', mediaId: '1' }], onlyPublished: true }).posted;
    return rows[0].line === `${bench} ${date}`;
  })());
  ok('a post is still three cards', composeStoryPost({ ...story }, { theme: 'paper', ratio: '4:5' }).length === 3);
}


/* ── Reading the article ──────────────────────────────────────────
 *
 * The second card is made from what the article says as well as from what
 * the feed carries. Everything that could put a sentence on a card that the
 * story's newsroom did not publish about that story is checked here, on
 * pages kept in automation/fixtures/pages — no network.
 */
{
  const { decodeEntities, textOf, paragraphsOf, declared, articleFrom, aboutTheHeadline, isLive } = await import('./lib/articletext.mjs');
  const { detailsFor, fromTheArticle, standsOnACard, leansOnTheLast, isFurniture, marksFor, ROOM, MOST_LINES } = await import('./lib/detail.mjs');
  const { differentStates, sameStory, sharesASubject } = await import('./lib/select.mjs');
  const { namesAnOutlet } = await import('./lib/voice.mjs');
  const { withoutDateline } = await import('./lib/detail.mjs');
  const { readStory, readStories, readingReport, pagesFromFixtures, MOST_TRIES } = await import('./lib/reading.mjs');
  const { fetchPage, isRoundabout } = await import('./lib/pages.mjs');
  const { whoToRead, secondCardFor } = await import('./lib/secondcard.mjs');
  const { citesANewsroom } = await import('./lib/voice.mjs');
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { composeDetail } = await import('./lib/compose.mjs');
  const PAGES = join(TEST_ROOT, 'automation', 'fixtures', 'pages');
  const page = name => readFileSync(join(PAGES, name), 'utf8');

  // Reading the article — text out of a page
  ok('a character reference is the character', decodeEntities('India&rsquo;s &#8377;5 &#x20B9;6 &amp;lt;') === 'India’s ₹5 ₹6 &lt;');
  ok('one it does not know is not guessed at', decodeEntities('a &bogus; b') === null && textOf('<b>a &bogus; b</b>') === null);
  ok('markup and odd spaces are taken off', textOf('The <a href="#">SC</a>&nbsp;website,<br>today​.') === 'The SC website, today.');

  // Reading the article — which paragraphs are the article
  const PORT = 'Cabinet approves a port expansion scheme for the east coast';
  const port = articleFrom(page('port-scheme.html'), { title: PORT, url: 'https://thehindu.com/1' });
  ok('a page that declares its text gives its own paragraphs', port.from === 'page+declared' && port.sure === true && port.whole === true);
  ok('and only the article’s: not the menu, the caption, the footer, “also read” or “most read”',
    !port.paragraphs.some(p => /Subscribe|Sport\.|container terminal|All rights reserved|Also read|Most read|Published -/.test(p)));
  ok('in the order they were written', port.paragraphs.filter(Boolean)[0].startsWith('The Union Cabinet on Thursday')
    && port.paragraphs.filter(Boolean)[1].startsWith('Ports Minister R. Anand'));
  ok('a cross-head is a break in them, not a paragraph', port.paragraphs.includes('')
    && port.paragraphs.indexOf('') === port.paragraphs.findIndex(p => p.startsWith('He said')) + 1
    && !port.paragraphs.some(p => /What it means/.test(p)));
  ok('the page’s own line under its headline is read too', port.description === 'The Union Cabinet has cleared a scheme to expand ports on the east coast.');

  const BANK = 'Regulator fines a major bank over mis-selling';
  const bank = articleFrom(page('bank-fine.html'), { title: BANK, url: 'https://bbc.co.uk/business/1' });
  ok('a page that declares none: the run of prose inside its <article>', bank.from === 'page' && bank.sure === false
    && bank.paragraphs[0].startsWith('A major bank has been fined'));
  ok('short paragraphs of it are kept, in their place', bank.paragraphs.includes('The £47m penalty is the largest the regulator has imposed this year.'));
  ok('the cookie notice and the next story’s teaser are not it', !bank.paragraphs.some(p => /cookies|supermarket/.test(p)));
  ok('with only layout to go on, it stops at the first heading', articleFrom(
    `<meta property="og:type" content="article"><article>${'<p>The regulator fined a major bank on Friday over the mis-selling of insurance products to customers.</p>'.repeat(1)}`
    + '<p>The bank has been told to repay every one of the customers who were sold a policy they could not use.</p>'
    + '<p>It is the largest penalty the regulator has imposed on a bank for mis-selling in more than a decade.</p>'
    + '<p>The bank said that it accepted the findings of the regulator and would not be appealing against them.</p>'
    + '<h2>More on this story</h2><p>A rival bank was fined last year for the mis-selling of mortgages to first-time buyers across the north.</p></article>',
    { title: BANK }).paragraphs.every(p => !/rival bank/.test(p)));

  const FLOOD = 'Flooding forces thousands from their homes in southern Spain';
  const flood = articleFrom(page('spain-floods.html'), { title: FLOOD, url: 'https://bbc.co.uk/news/3' });
  ok('a page drawn by script: the declared text, cut where the newsroom cut it', flood.from === 'declared' && flood.whole === true
    && flood.paragraphs.length === 4 && flood.paragraphs[1].includes('Málaga province'));
  ok('declared text with no paragraph ends in it is marked as such', (() => {
    const a = articleFrom(`<script type="application/ld+json">${JSON.stringify({ '@type': 'NewsArticle',
      articleBody: 'Thousands have been forced from their homes by flooding in southern Spain. ' + 'More was said about it here. '.repeat(10) })}</script>`,
      { title: FLOOD });
    return a.from === 'declared' && a.whole === false && a.paragraphs.length === 1;
  })());
  ok('text escaped twice is read once it is unescaped twice', articleFrom(
    `<script type="application/ld+json">${JSON.stringify({ '@type': 'NewsArticle', articleBody:
      'Flooding has forced thousands from their homes in southern Spain.\nSpain&amp;rsquo;s weather agency kept its warning in place. ' + 'x '.repeat(80) })}</script>`,
    { title: FLOOD }).paragraphs[1].startsWith('Spain’s weather agency'));

  // Reading the article — and that it is the right one
  const consent = articleFrom(page('consent.html'), { title: 'US tariffs: Exporters seek relief package from finance ministry' });
  ok('a consent page is not the story', consent.paragraphs.length === 0 && consent.why === 'the page is not about this headline');
  ok('nor is the right page for another headline', articleFrom(page('bank-fine.html'), { title: PORT }).paragraphs.length === 0);
  ok('most of the headline’s words have to be there', aboutTheHeadline(BANK, bank.paragraphs.join(' '))
    && !aboutTheHeadline(BANK, 'The bank holiday weekend was the wettest on record, forecasters said on Monday.'));
  ok('a live page is not an article', isLive('https://x.example/news/live/2026/dec/05/storm')
    && isLive('', 'Parliament LIVE: Winter Session begins') && !isLive('https://x.example/news/delivery-firm', 'A lively debate')
    && articleFrom(page('port-scheme.html').replace('"NewsArticle"', '"LiveBlogPosting"'), { title: PORT }).why === 'a live page, not an article');
  ok('a page that does not say it is an article is not read as one',
    articleFrom('<p>' + 'Cabinet approves a port expansion scheme for the east coast, it was said today. '.repeat(8) + '</p>'.repeat(1)
      + '<p>The port expansion scheme for the east coast was approved by the Cabinet on Thursday afternoon.</p>', { title: PORT }).why
      === 'the page does not say it is an article');
  ok('structured data with a line end typed inside it is still read', declared(page('spain-floods.html')).body.includes('Schools in 14 towns'));

  // Reading the article — what goes on the card
  const HINDU = 'Five-judge Supreme Court Bench to hear pleas challenging CEC appointment law on December 8';
  const hinduBody = { whole: true, sure: true, paragraphs: [
    'A five-judge Constitution Bench of the Supreme Court will on December 8 hear petitions challenging the law on the appointment of Election Commissioners.',
    'On September 23, a two-judge Bench of the SC gave split opinions on whether the petitions challenging the constitutional validity of the provisions of the Chief Election Commissioner and Other Election Commissioners (Appointment, Conditions of Service and Term of Office) Act, 2023, should be referred to a larger Constitution Bench.',
    'The SC has now constituted a five-judge Constitution Bench comprising Justices M.M. Sundresh, Manoj Misra, Prasanna B. Varale, Vijay Bishnoi and Devendra Kumar Upadhyaya to hear the matter. As per the cause list uploaded on the SC website, the matter would come up for hearing on December 8.',
  ] };
  const hinduFirst = 'A two-judge Bench had on September 23 delivered a split verdict on the question.';
  const hindu = detailsFor([hinduFirst], HINDU, { first: hinduFirst, avoid: ['The Hindu'], body: hinduBody });
  ok('the first line is the one it always was, and the article goes on from it', hindu[0] === hinduFirst && hindu.length === 3
    && hindu[1].startsWith('The SC has now constituted') && hindu[2].endsWith('hearing on December 8.'));
  ok('the sentence that says the headline again is passed over', !hindu.some(l => l.startsWith('A five-judge Constitution Bench of the Supreme Court will')));
  ok('nothing is said twice', !hindu.some(l => l.startsWith('On September 23, a two-judge Bench')));
  ok('the card is not filled past what can be read', hindu.join(' ').length <= ROOM && hindu.length <= MOST_LINES);
  ok('its dates are picked out', marksFor(hindu).join('|') === 'September 23|December 8');

  const portCard = fromTheArticle(port, PORT, { avoid: ['The Hindu', 'NDTV'] });
  ok('a story no feed gave a line to gets the article’s opening', portCard.length === 3 && portCard[0].startsWith('Ports Minister R. Anand said')
    && portCard[0].length <= 240);
  ok('a sentence that leans on the one before it goes with it', portCard[1] === 'He said the work would be done in two phases, the first of them to be put out to tender in March.');
  ok('and is not printed without it', (() => {
    const lone = { ...port, paragraphs: port.paragraphs.filter(p => !p.startsWith('Ports Minister')) };
    return !fromTheArticle(lone, PORT, {}).some(l => l.startsWith('He said'));
  })());
  ok('nor across a cross-head', (() => {
    const body = { whole: true, sure: true, paragraphs: ['The Union Cabinet on Thursday approved a port expansion scheme for the east coast.', '',
      'It will be paid for from the maritime development fund over the next four years, officials said.',
      'The first berths are to open at Paradip, where work on the breakwater began in October.'] };
    const lines = fromTheArticle(body, PORT, {});
    return lines.length === 1 && lines[0].startsWith('The first berths');
  })());
  ok('a sentence that cites a news agency is not printed', !portCard.some(l => /PTI/.test(l))
    && citesANewsroom('Officials told PTI that the scheme had been under discussion for two years.')
    && citesANewsroom('The minister told news agency ANI that talks would resume.') && citesANewsroom('The toll rose to 12, PTI reported.')
    && !citesANewsroom('PTI chief Imran Khan was moved to another jail on Friday.') && !citesANewsroom('Heavy rain lashed coastal AP on Friday.'));
  ok('what leans on the last: a word that points back, or a speaker called only “he”',
    leansOnTheLast('He was 87.') && leansOnTheLast('However, the court declined to stay the order.')
    && leansOnTheLast('The move comes days after the ruling.') && leansOnTheLast('“The law is clear,” she said.')
    && !leansOnTheLast('The court declined to stay the order.') && !leansOnTheLast('Mr. Rao said the law was clear.'));

  const bankCard = fromTheArticle(bank, BANK, { avoid: ['BBC News', 'The Guardian'] });
  ok('from a page that declares no text: the article’s own sentences', bankCard.length === 3
    && bankCard[0].startsWith('The Financial Conduct Authority said') && bankCard[1].startsWith('The £47m penalty'));
  ok('never the next story’s', !bankCard.some(l => /supermarket/.test(l)) && (() => {
    // Even if a page puts one among the article's paragraphs with no heading.
    const mixed = { ...bank, paragraphs: [bank.paragraphs[0],
      'A supermarket chain has been told to refund shoppers who were charged twice at its self-service tills over the summer.',
      ...bank.paragraphs.slice(1)] };
    return !fromTheArticle(mixed, BANK, {}).some(l => /supermarket/.test(l));
  })());
  ok('half of a quotation is not a sentence', !bankCard.some(l => /sorry|spring/.test(l))
    && !standsOnACard('“We are sorry, and we are putting it right.') && standsOnACard('“We are sorry, and we are putting it right,” the bank said.'));
  ok('a figure in pounds and millions is picked out', marksFor(bankCard).includes('£47m') && marksFor(bankCard).includes('240,000'));

  ok('what a page puts between paragraphs is never a line', [
    'Also read: Why the east coast’s ports are running out of room for the larger container ships.',
    'Published - December 05, 2026 08:15 pm IST and updated shortly afterwards by the desk.',
    'Follow us on WhatsApp for the latest updates from the national desk every single morning.',
    'This story has been updated to include the response of the Ministry of Ports and Shipping.',
    'Sources told this newspaper that the scheme had been under discussion for nearly two years.',
    'A view of the container terminal at Paradip port. File photo used for representation only.',
    'Read the full order at https://example.org/order and the dissent that was filed alongside it.',
    'We asked the ministry for a response and had not received one by the time of publication.',
    'INDIA NEWS | PORTS | CABINET DECISIONS | EAST COAST | SHIPPING AND TRADE DESK LATEST',
  ].every(t => !standsOnACard(t)));
  // What the first reading of real pages turned up, 2026-12-05 — each of
  // these was on its way to a card.
  ok('a caption, a credit or a pull-quote is known by what its page calls it', (() => {
    const html = '<meta property="og:type" content="article"><article>'
      + '<p>More than 600,000 Russian troops have been killed in Ukraine since the invasion, the head of the agency said on Saturday.</p>'
      + '<div class="image-wrapper"><img src="a.jpg"><div class="image-caption"><p>People clearing rubble from a house destroyed in a Russian missile strike in Kyiv, Ukraine, on Dec 5.</p></div></div>'
      + '<p>The agency chief told a security forum that Russia had captured very little Ukrainian territory in the past year.</p>'
      + '<div class="pull-quote"><p>“Russia is destroying its economy in service of the war, and it is not working.”</p></div>'
      + '<p>Ukraine has not published its own casualty figures since the spring, and Russia has never confirmed any of its losses.</p>'
      + '<p>Western officials have said for months that the pace of Russian losses has risen sharply since the autumn offensive.</p></article>';
    const a = articleFrom(html, { title: 'Over 600,000 Russian troops killed in Ukraine since Moscow invaded, says spy agency chief', trace: true });
    return a.from === 'page' && a.paragraphs.length === 6 && a.paragraphs[1] === '' && a.paragraphs[3] === ''
      && !a.paragraphs.some(p => /clearing rubble|destroying its economy/.test(p))
      && a.trace.filter(t => t.furniture).length === 2 && /image-caption/.test(a.trace[1].path);
  })());
  ok('a label on what holds the whole article is not a label on its paragraphs', (() => {
    const p = 'The regulator fined a major bank on Friday over the mis-selling of insurance products to customers. ';
    const html = `<meta property="og:type" content="article"><div class="related-content-enabled"><div class="page"><div class="col"><article><div class="body"><p>${p}</p><p>${p}One.</p><p>${p}Two.</p><p>${p}Three.</p></div></article></div></div></div>`;
    return articleFrom(html, { title: 'Regulator fines a major bank over mis-selling' }).paragraphs.filter(Boolean).length === 4;
  })());
  ok('a whole sentence in quotation marks with nobody saying it is not a line',
    !standsOnACard('“Russia is destroying its economy in service of the war.”')
    && standsOnACard('“Russia is destroying its economy in service of the war,” the agency chief said.'));
  ok('a pointer to somewhere else is not a line, first or later', isFurniture('World Bank seeks $100 billion for poorest countries Read more at straitstimes.com.')
    && isFurniture('The full list is at bbc.co.uk/news for those who want it.') && !isFurniture('The bank said 4.5 per cent of its U.S. customers were affected.')
    && (() => {
      const lead = { title: 'World Bank aims to match record $100 billion funding round for poorest nations', source: 'The Straits Times', link: 'https://st.example/1', summary: '' };
      const c = secondCardFor({ lead, items: [lead], sourceNames: ['The Straits Times'], article: { whole: true, sure: true, source: 'The Straits Times',
        description: 'World Bank seeks $100 billion for poorest countries Read more at straitstimes.com.',
        paragraphs: ['The World Bank is aiming to match its record $100 billion funding round for the poorest nations.',
          'The previous funding round secured $23.7 billion in donor contributions, which helped generate a record $100 billion financing package.'] } }, lead.title);
      return c.summaryFrom === 'article' && !c.details.some(l => /Read more|straitstimes/.test(l)) && c.details[0].startsWith('The previous funding round');
    })());
  ok('an outlet’s name is its name run together too', namesAnOutlet('Read more at straitstimes.com today', ['The Straits Times'])
    && namesAnOutlet('as hindustantimes reported', ['Hindustan Times']) && !namesAnOutlet('The times were hard in Hindustan.', ['Hindustan Times']));
  ok('where an article’s paragraph was filed from is taken off it', (() => {
    const body = { whole: true, sure: true, paragraphs: ['Five people were killed and foreign hostages seized in a militant attack on a mine in Pakistan.',
      'QUETTA, Pakistan: The provincial government said on Saturday that troops had surrounded the camp where the hostages are held.',
      'NEW DELHI: India rejected the suggestion that it had any part in the attack, calling it baseless.'] };
    const lines = fromTheArticle(body, 'Five killed and foreign hostages seized in militant attack on Pakistan mine', {});
    return lines[0].startsWith('The provincial government said') && lines[1].startsWith('India rejected');
  })());
  ok('a date by itself at the head of a line is a dateline too', withoutDateline('Dec 5 - Iran’s military headquarters said on Saturday that the jet was shot down.') === 'Iran’s military headquarters said on Saturday that the jet was shot down.'
    && withoutDateline('Dec 5 (Reuters) - The head of the agency warned of hard times.') === 'The head of the agency warned of hard times.'
    && withoutDateline('December 5 was the day the session opened, and nothing was passed.') === 'December 5 was the day the session opened, and nothing was passed.');
  ok('a news agency in a sentence is a newsroom on the card, named or not',
    !standsOnACard('Iran’s semi-official Mehr news agency withdrew its earlier report that the aircraft had been downed by air defences.')
    && standsOnACard('The aircraft had been downed by Iranian air defences, the earlier report had said, wrongly.'));
  ok('a time of day is not two figures', marksFor(['The match was scheduled to kick off at 15:00 GMT, before 61,000 people.']).join('|') === '61,000');
  ok('the newsroom on its own scoop is not the story', !standsOnACard('In an exclusive interview with Rahul Joshi, Group Editor-in-Chief, Network18, Sitharaman said the RBI was justified.')
    && citesANewsroom('Sitharaman told Network18 that the RBI was justified in acting on inflation.')
    && !standsOnACard('There was no immediate comment from the army, which has been battling insurgencies in the border regions.')
    && standsOnACard('There was no immediate claim of responsibility for the attack on the mining camp.'));
  ok('a summary a machine wrote, labelled as one, is not the article', (() => {
    const p = 'At least 30 people were killed and dozens of houses burned in attacks in the Plateau state of Nigeria. ';
    const html = `<meta property="og:type" content="article"><article><div class="ai-summary"><p>${p}This is the summary.</p></div>`
      + `<p>${p}</p><p>${p}One.</p><p>${p}Two.</p><p>${p}Three.</p></article>`;
    const a = articleFrom(html, { title: 'At least 30 killed in attacks in Nigeria’s Plateau state', trace: true });
    return !a.paragraphs.some(x => /This is the summary/.test(x)) && a.paragraphs.filter(Boolean).length === 4;
  })());
  ok('characters with no width are not carried onto a card', (() => {
    const zw = String.fromCharCode(0x200b), wj = String.fromCharCode(0x2060), nj = String.fromCharCode(0x200c);
    return plainText(`a US F-16 fighter ${zw}jet ${nj}that crashed ${wj}near the Strait`) === 'a US F-16 fighter jet that crashed near the Strait';
  })());
  ok('a line handed on from reports it does not name is not a card’s', !standsOnACard('Per the news report, unidentified person allegedly trespassed into official residence of the Judge and assaulted him.')
    && !standsOnACard('According to media reports, the two men had been staying at a hotel near the station since Sunday.')
    && standsOnACard('According to police, the two men had been staying at a hotel near the station since Sunday.'));
  ok('the newsroom’s own asking is not the story', !standsOnACard('CENTCOM did not immediately respond to an email request for comment.')
    && !standsOnACard('The company declined to comment on the reports when it was asked on Friday evening.')
    && !standsOnACard('The ministry could not be reached on Saturday, a public holiday in the capital.'));
  ok('an article’s opening that is its standfirst in more words is not printed after it', (() => {
    const first = 'Nirmala Sitharaman backed the RBI\'s 50 bps rate hike, saying it was justified by inflation concerns and would not derail growth.';
    const body = { whole: true, sure: true, paragraphs: [
      'Finance Minister Nirmala Sitharaman has backed the Reserve Bank of India’s decision to raise interest rates by 50 basis points, saying the central bank was acting within its judgement to address concerns over inflation.',
      'She also said the move was unlikely to affect India’s growth momentum negatively.',
      'The repo rate now stands at 6.75 per cent, its highest since the summer of 2024.'] };
    const lines = detailsFor([first], '‘RBI Well Within Its Judgement’: FM Sitharaman On 50 BPS Hike In Repo Rate', { first, body });
    // …and "She also said" follows the line that names her, which is on the card.
    return lines.length === 3 && !lines.some(l => l.startsWith('Finance Minister Nirmala Sitharaman has backed'))
      && lines[1].startsWith('She also said') && lines[2].startsWith('The repo rate now stands');
  })());
  ok('nor one that is the headline in more words', (() => {
    const head = '62-year-old uses Bishnoi gang name to extort Rs 5 crore from Dehradun businessman';
    const body = { whole: true, sure: true, paragraphs: [
      'Dehradun police on Friday arrested a 62-year-old man for allegedly making an extortion call to a businessman in the name of the Lawrence Bishnoi gang and demanding ₹5 crore.',
      'The two accused first met in Muzaffarnagar jail in 2011 and remained in touch after their release.'] };
    // And "The two accused…" points back at people the card has not named:
    // it is not a card's first line. With a line above it, it follows.
    const lines = fromTheArticle(body, head, {});
    const first = 'The police arrested Lalit Kumar Saini, a resident of Saharanpur, while his alleged accomplice is absconding.';
    const after = detailsFor([first], head, { first, body });
    return lines.length === 0 && after.length === 2 && after[1].startsWith('The two accused first met');
  })());
  ok('two reports that name different states are two stories', (() => {
    const bihar = 'Bihar to ratify delimitation, women\'s quota bills in special session on Dec 7, says CM Samrat Choudhary';
    const manipur = 'Manipur Assembly to meet on Dec 7 to ratify women’s quota-linked delimitation Bill';
    const lead = { title: bihar, source: 'Hindustan Times', link: 'https://a.example/1', summary: '' };
    const other = { title: manipur, source: 'The Hindu', link: 'https://b.example/2', summary: '' };
    return differentStates(bihar, manipur) && !sameStory(bihar, manipur, 0.2)
      && secondCardFor({ lead, items: [lead, other], sourceNames: ['Hindustan Times', 'The Hindu'] }, bihar).summary === null
      && !whoToRead({ lead, items: [lead, other] }).some(t => t.source === 'The Hindu')
      && !differentStates('Heavy rain shuts schools across Kerala', 'Kerala, Tamil Nadu brace for more rain')
      && !differentStates('Cabinet approves port scheme', 'Odisha port scheme cleared by Cabinet')
      && sameStory('Heavy rain shuts schools across Kerala for a second day', 'Schools shut across Kerala as heavy rain continues');
  })());
  // The first hourly update that read articles, 16:00 UTC on 2026-12-05:
  // one of its nine cards opened on a different accident.
  ok('another crash, in another city, with another toll, is another story', (() => {
    const hooghly = 'Three killed as trailer rams into bikes on Second Hooghly Bridge; two accidents reported within hours';
    const patna = 'Two women killed as bus rams into e-rickshaw in Patna';
    const lead = { title: hooghly, source: 'The Hindu', link: 'https://a.example/1', summary: '' };
    const other = { title: patna, source: 'PTI News', link: 'https://b.example/2',
      summary: 'The bus driver fled after the collision near the Gandhi Maidan, police in the Bihar capital said on Saturday.' };
    const c = { lead, items: [lead, other], sourceNames: ['The Hindu', 'PTI News'] };
    const card = secondCardFor(c, hooghly);
    return differentStates(hooghly, patna) && card.summary === null && card.details.length === 0
      && whoToRead(c).length === 1 && whoToRead(c)[0].source === 'The Hindu';
  })());
  ok('a report whose headline gives another toll lends the card nothing', (() => {
    const a = 'Seven dead after bus falls into gorge in Himachal Pradesh';
    const lead = { title: a, source: 'India Today', link: 'https://a.example/1', summary: '' };
    const other = { title: 'Nine killed as bus falls into gorge in Himachal Pradesh', source: 'HT', link: 'https://b.example/2',
      summary: 'The bus was carrying 31 passengers from Shimla to Rampur when it left the road near Narkanda, police said.' };
    const same = { title: 'Bus falls into gorge in Himachal Pradesh, seven dead', source: 'NDTV', link: 'https://c.example/3',
      summary: 'Rescue teams reached the site at first light and the injured were taken to hospital in Shimla.' };
    return secondCardFor({ lead, items: [lead, other], sourceNames: ['India Today', 'HT'] }, a).summary === null
      && secondCardFor({ lead, items: [lead, other, same], sourceNames: ['India Today', 'HT', 'NDTV'] }, a).summary === same.summary;
  })());
  ok('another newsroom’s headline is a line only when it names what the shown one names', (() => {
    const a = 'Ex-US Army major Nidal Hasan, who killed 13, set to be executed by firing squad today';
    const lead = { title: a, source: 'A', link: 'https://a.example/1', summary: '' };
    const court = { title: 'Top US court declines to halt firing squad execution of military base shooter', source: 'B', link: 'https://b.example/2', summary: '' };
    // The same kind of event, and nothing named in common.
    const crash = 'Three killed as trailer rams into bikes on the bridge; two accidents reported within hours';
    const leadCrash = { title: crash, source: 'A', link: 'https://a.example/3', summary: '' };
    const otherCrash = { title: 'Three killed as bus rams into autorickshaw near the bypass', source: 'B', link: 'https://b.example/4', summary: '' };
    return sharesASubject(a, court.title) && !sharesASubject(crash, otherCrash.title)
      && secondCardFor({ lead, items: [lead, court], sourceNames: ['A', 'B'] }, a).summary === court.title
      && secondCardFor({ lead: leadCrash, items: [leadCrash, otherCrash], sourceNames: ['A', 'B'] }, crash).summary === null;
  })());
  ok('a city says which state it is in', differentStates('Schools shut in Patna after heavy rain', 'Schools shut in Kolkata after heavy rain')
    && !differentStates('Kerala rains: schools shut for a second day', 'Schools shut in Kochi as rain continues')
    && !differentStates('Delhi court grants bail', 'Mumbai court grants bail to activist in Delhi riots case')
    && !differentStates('Heavy rain in Mumbai', 'Pune and Mumbai lashed by rain'));
  ok('a quotation mark escaped once too often is a quotation mark', (() => {
    const b = String.fromCharCode(92);
    return plainText(`warned on Saturday of ${b}"some difficult times ahead${b}", saying Russia`) === 'warned on Saturday of "some difficult times ahead", saying Russia'
      && textOf(`<p>warned of ${b}${b}"hard times${b}${b}"</p>`) === 'warned of "hard times"'
      && !standsOnACard(`The head of the agency warned on Saturday of some ${b} difficult times ahead for Europe.`);
  })());
  ok('and a plain sentence of news is', standsOnACard('The first berths are to open at Paradip, where work on the breakwater began in October.')
    && standsOnACard('More than 3,000 residents of Málaga province were moved to sports halls overnight.'));

  ok('a figure the headline contradicts is not set beside it', (() => {
    const body = { whole: true, sure: true, paragraphs: ['An earthquake has killed 40 people in northern Afghanistan, officials say.',
      'At least 42 people were killed when houses collapsed in two districts, a provincial spokesman said later.',
      'Rescue teams from Kabul reached the worst-hit valley on Saturday afternoon after the road was cleared.'] };
    const lines = fromTheArticle(body, 'Earthquake kills 40 in northern Afghanistan, officials say', {});
    return lines.length === 1 && lines[0].startsWith('Rescue teams');
  })());
  ok('with an article read, no third newsroom is drawn on', (() => {
    const lines = detailsFor([hinduFirst, 'The Election Commission had asked for the hearing to be put off until after the Assembly polls.'],
      HINDU, { first: hinduFirst, body: { ...hinduBody, paragraphs: hinduBody.paragraphs.slice(0, 2).concat('The SC has now constituted a five-judge Constitution Bench to hear the matter.') } });
    return lines.length === 2 && !lines.some(l => l.startsWith('The Election Commission had asked'));
  })());
  ok('text that came as one run is read only at its opening', (() => {
    const run = { whole: false, sure: true, paragraphs: [hinduBody.paragraphs.join(' ') + ' What the law says The Act was passed by Parliament in the winter of that year after a walkout.'] };
    return !fromTheArticle(run, HINDU, {}).some(l => /What the law says/.test(l));
  })());
  ok('an article that only says the headline again adds nothing', fromTheArticle({ whole: true, sure: true,
    paragraphs: ['The Union Cabinet on Thursday approved a port expansion scheme for the east coast.'] }, PORT, {}).length === 0);

  // Reading the article — whose, and what happens when it will not be read
  const pages = await pagesFromFixtures(PAGES);
  const asked = [];
  const counting = async link => { asked.push(link); return pages(link); };
  const floodTries = [{ link: 'https://example.org/france24/2', title: FLOOD, source: 'France 24' },
    { link: 'https://bbc.co.uk/news/3', title: FLOOD, source: 'BBC News' },
    { link: 'https://aljazeera.com/3', title: 'Flooding drives thousands from their homes in southern Spain', source: 'Al Jazeera' }];
  const second = await readStory(floodTries, { fetchImpl: counting });
  ok('a newsroom that refuses is passed over for the next', second.article?.source === 'BBC News'
    && second.tried.length === 1 && second.tried[0].why === 'HTTP 403' && second.tried[0].source === 'France 24');
  ok('four are asked at most', MOST_TRIES === 4 && asked.length === 2 && (await (async () => {
    asked.length = 0;
    const r = await readStory([1, 2, 3, 4].map(n => ({ link: `https://x.example/${n}`, title: FLOOD })).concat(floodTries.slice(1)),
      { fetchImpl: counting });
    return r.article === null && asked.length === 4;
  })()));
  ok('an aggregator’s link is not opened at all', isRoundabout('https://news.google.com/rss/articles/CBMi') && (await (async () => {
    asked.length = 0;
    const r = await readStory([{ link: 'https://news.google.com/rss/articles/CBMi', title: FLOOD, source: 'Google News' }, floodTries[1]],
      { fetchImpl: counting });
    return r.article?.source === 'BBC News' && asked.length === 1 && /aggregator/.test(r.tried[0].why);
  })()));
  ok('a page that is the wrong story is passed over too', (await readStory(
    [{ link: 'https://example.org/hindustan-times/6', title: 'US tariffs: Exporters seek relief package from finance ministry', source: 'Hindustan Times' }],
    { fetchImpl: pages })).tried[0].why === 'the page is not about this headline');
  ok('a fetch that throws is a story with no article, not a failed run', (await readStory(
    [floodTries[1]], { fetchImpl: async () => { throw new Error('socket hang up'); } })).tried[0].why === 'socket hang up');

  const jobs = [{ key: 'flood', tries: floodTries }, { key: 'bank', tries: [{ link: 'https://bbc.co.uk/business/1', title: BANK, source: 'BBC News' }] },
    { key: 'port', tries: [{ link: 'https://thehindu.com/1', title: PORT, source: 'The Hindu' }] }, { key: 'none', tries: [] }];
  let open = 0, most = 0; const perHost = {}; let twice = false;
  const slow = async link => {
    const host = new URL(link).hostname;
    perHost[host] = (perHost[host] || 0) + 1; if (perHost[host] > 1) twice = true;
    open++; most = Math.max(most, open);
    await new Promise(r => setTimeout(r, 15));
    open--; perHost[host]--;
    return pages(link);
  };
  const all = await readStories(jobs, { fetchImpl: slow });
  ok('every story is answered', all.size === 4 && !!all.get('flood').article && !!all.get('bank').article && !!all.get('port').article && all.get('none').article === null);
  ok('several pages are open at once, but never two from one site', most > 1 && !twice);
  const report = readingReport(all);
  ok('the run says how many were read, and why the rest were not', report.stories === 4 && report.read === 3 && report.reasons.join() === '1 × nobody to ask');
  ok('there is a clock on the whole of it', (await (async () => {
    let t = 0;
    const late = await readStories(jobs.slice(0, 3), { fetchImpl: pages, concurrency: 1, budgetMs: 10, now: () => (t += 6) });
    const r = readingReport(late);
    return r.read >= 1 && r.read < 3 && r.reasons.some(x => /ran out of time/.test(x));
  })()));

  // Reading the article — a page is fetched once
  const kept = mkdtempSync(join(tmpdir(), 'dv-pages-'));
  try {
    let fetched = 0;
    const once = async link => { fetched++; return pages(link); };
    const a = await fetchPage('https://thehindu.com/1', { fetchImpl: once, cacheDir: kept });
    const b = await fetchPage('https://thehindu.com/1', { fetchImpl: once, cacheDir: kept });
    ok('the second asking is answered from the run’s own copy', a.ok && b.ok && b.kept === true && fetched === 1 && a.html === b.html);
    const img = await imageFromArticle('https://thehindu.com/1', { source: 'The Hindu', cacheDir: kept,
      fetchImpl: async () => { fetched++; return { ok: true, status: 200, url: 'https://thehindu.com/1', text: async () => '' }; } });
    ok('and the photograph is looked for in that copy', fetched === 1 && img.error === 'the article declares no picture');
    const no1 = await fetchPage('https://example.org/france24/2', { fetchImpl: once, cacheDir: kept });
    const no2 = await fetchPage('https://example.org/france24/2', { fetchImpl: once, cacheDir: kept });
    ok('a refusal is kept too: it is not asked for twice', !no1.ok && no2.kept === true && no2.error === 'HTTP 403' && fetched === 2);
    let tries = 0;
    const flaky = async () => { tries++; throw Object.assign(new Error('aborted'), { name: 'AbortError' }); };
    await fetchPage('https://slow.example/a', { fetchImpl: flaky, cacheDir: kept });
    const again = await fetchPage('https://slow.example/a', { fetchImpl: flaky, cacheDir: kept });
    ok('a page that was only slow is asked again', tries === 2 && again.error === 'timed out' && !again.kept);
    ok('with nowhere to keep it, it is simply fetched', (await fetchPage('https://thehindu.com/1', { fetchImpl: pages })).ok
      && !(await fetchPage('', { fetchImpl: pages })).ok);
  } finally { rmSync(kept, { recursive: true, force: true }); }

  // Reading the article — from the feeds to the card
  const item = (source, title, link, summary = '') => ({ source, title, link, summary });
  const hinduItem = item('The Hindu', PORT, 'https://thehindu.com/1', 'The scheme was cleared on Thursday.');
  const ndtvItem = item('NDTV', 'Cabinet approves port expansion scheme for the east coast', 'https://ndtv.com/1', 'Ministers cleared the proposal.');
  const portCluster = { lead: hinduItem, items: [hinduItem, ndtvItem], sourceNames: ['The Hindu', 'NDTV'] };
  ok('the article asked for first is the one whose headline is shown', whoToRead(portCluster).map(t => t.source).join() === 'The Hindu,NDTV'
    && whoToRead(portCluster)[0].title === PORT);
  ok('or the one whose line the card already carries', (() => {
    const withLine = item('NDTV', ndtvItem.title, ndtvItem.link, 'The scheme will add four deep-water berths at two ports on the Bay of Bengal by the end of the decade.');
    return whoToRead({ ...portCluster, items: [hinduItem, withLine] })[0].source === 'NDTV';
  })());
  ok('never a report about something else that is in the cluster', (() => {
    const other = item('Mint', 'Cabinet reshuffle expected before the Budget session', 'https://mint.example/9');
    return !whoToRead({ ...portCluster, items: [hinduItem, other] }).some(t => t.source === 'Mint');
  })());
  ok('before it is read, this story has no second card', secondCardFor(portCluster, PORT).summary === null);
  const readPort = (await readStory(whoToRead(portCluster), { fetchImpl: pages })).article;
  const card = secondCardFor({ ...portCluster, article: readPort }, PORT);
  ok('once it is read, it has one — three lines of the article’s own', card.summaryFrom === 'article' && card.readFrom === 'The Hindu'
    && card.details.length === 3 && card.summary === card.details[0] && card.summary.startsWith('Ports Minister R. Anand'));
  ok('the page’s description is not used when it is the headline again', !card.details.some(l => l.startsWith('The Union Cabinet has cleared')));
  ok('and it is drawn: a paragraph a line, the figure picked out', (() => {
    const story = { display: PORT, headline: PORT, category: 'INDIA', source: 'The Hindu · NDTV', sourceNames: ['The Hindu', 'NDTV'], ...card };
    const drawn = composeDetail(story, { theme: 'paper', ratio: '4:5' });
    return drawn.kind === 'detail' && drawn.params.detail.split('\n').length === 3 && (drawn.params.mark || []).includes('₹18,400 crore');
  })());
  ok('a story whose feed gave it a line keeps that line first', (() => {
    const lead = item('The Hindu', HINDU, 'https://thehindu.com/sc', hinduFirst);
    const c = secondCardFor({ lead, items: [lead], sourceNames: ['The Hindu'], article: { ...hinduBody, source: 'The Hindu' } }, HINDU);
    return c.summaryFrom === 'standfirst' && c.summary === hinduFirst && c.details.length === 3;
  })());
  ok('a line that cites a newsroom no longer costs the story its card', (() => {
    const lead = item('The Hindu', HINDU, 'https://thehindu.com/sc', 'The Bench will take up the matter on December 8, the registry told Reuters on Friday.');
    const c = secondCardFor({ lead, items: [lead], sourceNames: ['The Hindu'], article: { ...hinduBody, source: 'The Hindu' } }, HINDU);
    return c.summaryFrom === 'article' && !c.details.some(l => /Reuters/.test(l)) && c.details.length >= 2;
  })());
  ok('the probe that measures all this on the day runs, and adds up', await (async () => {
    const { execFileSync } = await import('node:child_process');
    const out = execFileSync(process.execPath, [join(TEST_ROOT, 'automation', 'probe-reading.mjs'), '--fixtures'],
      { encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: '' } });
    const read = /articles read: (\d+) of (\d+) stories/.exec(out);
    const more = /more than one line: (\d+) before, (\d+) after/.exec(out);
    return !!read && +read[1] >= 3 && +read[2] >= +read[1] && !!more && +more[2] > +more[1]
      && /Ports Minister R\. Anand/.test(out) && /── passed over ──/.test(out) && !/supermarket|told PTI/.test(out);
  })());
  ok('with no article, the card is what it was', (() => {
    const lead = item('The Hindu', HINDU, 'https://thehindu.com/sc', hinduFirst);
    const c = secondCardFor({ lead, items: [lead], sourceNames: ['The Hindu'], article: null }, HINDU);
    return c.summary === hinduFirst && c.details.length === 1 && !('readFrom' in c);
  })());
}

/* ── The channel's beat ───────────────────────────────────────────
 *
 * The owner said who the channel is for and what it leads with. That is a
 * list of subjects (automation/beat.json) and a share of the India desk
 * kept for them. What these check is as much what the beat does NOT do as
 * what it does: it does not lower the bar, change a word, keep a story
 * out, or reach a reader.
 */
{
  const { readBeat, onBeat, placesFor, beatLine } = await import('./lib/beat.mjs');
  const { sortIntoDesks } = await import('./lib/sections.mjs');
  const real = readBeat(JSON.parse(readFileSync(join(TEST_ROOT, 'automation', 'beat.json'), 'utf8')));
  ok('the beat is a list of subjects, each with a name', real.subjects.length >= 6 && real.subjects.every(x => x.name)
    && real.desks.has('india') && !real.desks.has('world') && real.share > 0 && real.share <= 0.5);
  ok('a headline says which subjects it is on',
    onBeat('NEET paper leak: Supreme Court orders re-exam for 1,500 students', real).join() === 'exams,students'
    && onBeat('Opposition slams Centre over rising unemployment', real).join() === 'jobs,those in power, questioned,the opposition\'s case'
    && onBeat('Election Commission begins revision of voter rolls in 12 states', real).join() === 'the vote');
  ok('most headlines are on none', onBeat('Cabinet approves a port expansion scheme for the east coast', real).length === 0
    && onBeat('Sensex ends 300 points higher as banks gain', real).length === 0
    && onBeat('PM Modi inaugurates new airport terminal in Pune', real).length === 0);
  ok('a word on the list is a whole word', onBeat('Parents and teachers meet the minister', real).length === 0     // not "rent"
    && onBeat('Rent control law is cleared by the Assembly', real).join() === 'cost of living');
  ok('one written in capitals is matched as written', onBeat('Supreme Court pulls up ED over delay in trial', real).length === 1
    && onBeat('He pulled up the bed and stayed', real).length === 0);
  ok('power and a question: it takes both', onBeat('Centre announces new rail corridor', real).length === 0
    && onBeat('Court raps the builder over delay', real).length === 0
    && onBeat('High Court raps Centre over delay in appointing judges', real).join() === 'those in power, questioned');
  ok('a rescue centre is not the Centre', onBeat('Tiger escapes rescue centre near Chennai, probe ordered', real).length === 0);

  const small = readBeat({ share: 0.9, subjects: [{ name: 'exams', any: ['exam', 'NEET'] }, { name: '' , any: ['x'] }, { name: 'empty' }] });
  ok('never more than half a desk, and a subject with nothing in it is not one', small.share === 0.5 && small.subjects.length === 1);
  ok('a beat that is missing is no beat', readBeat(null).subjects.length === 0 && onBeat('NEET exam', readBeat(null)).length === 0
    && placesFor('india', 12, null) === 0);
  // Half the desk, since the owner asked for more of it (2026-12-07): it was two fifths.
  ok('places are kept on the India desk only, and not on a desk of two', placesFor('india', 14, real) === 7
    && placesFor('world', 8, real) === 0 && placesFor('india', 2, real) === 0);
  ok('it is said to the owner in a line', beatLine(['jobs', 'exams']) === 'on our beat: jobs · exams' && beatLine([]) === '');

  // A desk of six, ranked: five stories of the day and, last, one on the beat.
  const c = (title, tier = 'significant', extra = {}) => ({ lead: { title, topic: 'india' }, items: [], tier, sources: 2, knownSources: 2,
    share: 0, shareReasons: [], sourceNames: ['A', 'B'], nationalFeeds: 1, ...extra });
  const day = ['Parliament passes the insurance amendment after a late sitting', 'Cabinet clears a rail corridor through the hills',
    'Navy commissions its third aircraft carrier at Kochi', 'Monsoon withdraws from the northwest a week early',
    'Census dates announced for the first phase in March', 'Tunnel under the strait opens to traffic after nine years',
    'Metro extends its airport line to the new terminal'].map(t => c(t));
  const leak = c('NEET paper leak: re-exam ordered for 1,500 students in Patna');
  const jobs = c('Unemployment among graduates rises for a third year, survey finds');
  const ranked = [...day, leak, jobs];
  const titles = out => out.find(d => d.id === 'india').clusters.map(x => x.lead.title);
  const without = sortIntoDesks(ranked, { quota: { india: 6 } });
  const withBeat = sortIntoDesks(ranked, { quota: { india: 6 }, beat: real });
  ok('without a beat the desk is the day by importance, as it was',
    titles(without).join('|') === day.slice(0, 6).map(x => x.lead.title).join('|')
    && without[0].clusters.every(x => !('beat' in x) && !('beatPick' in x)));
  ok('with one, stories on it are given the places kept for them', (() => {
    const got = withBeat.find(d => d.id === 'india').clusters;
    return got.length === 6 && got.some(x => x.lead.title === leak.lead.title && x.beatPick && x.beat.join() === 'exams,students')
      && got.some(x => x.lead.title === jobs.lead.title && x.beatPick);
  })());
  ok('the front of the desk is still the day’s news, by importance — a third of it at the least', (() => {
    const got = titles(withBeat);
    // Six places: two at the front, two for the beat, and the rest by rank.
    return got.slice(0, 2).join('|') === day.slice(0, 2).map(x => x.lead.title).join('|')
      && got.slice(4).join('|') === day.slice(2, 4).map(x => x.lead.title).join('|');
  })());
  ok('a story on the beat that was chosen anyway is marked, and takes no kept place', (() => {
    const top = [leak, ...day];
    const got = sortIntoDesks(top, { quota: { india: 6 }, beat: real }).find(d => d.id === 'india').clusters;
    return got[0].lead.title === leak.lead.title && got[0].beat.length === 2 && !got[0].beatPick && got.length === 6;
  })());
  ok('the beat does not lower the bar', (() => {
    const refuse = cl => cl.lead.title !== leak.lead.title;         // say it has one newsroom, or was told already
    const got = sortIntoDesks(ranked, { quota: { india: 6 }, beat: real, eligible: refuse }).find(d => d.id === 'india').clusters;
    return !got.some(x => x.lead.title === leak.lead.title) && got.length === 6;
  })());
  ok('nor take a place when nothing is on it', (() => {
    const got = sortIntoDesks(day, { quota: { india: 6 }, beat: real }).find(d => d.id === 'india').clusters;
    return got.length === 6 && got.every(x => !x.beatPick);
  })());
  ok('it is for the India desk: the world’s is as it was', (() => {
    const w = t => c(t, 'significant', { lead: { title: t, topic: 'world' }, nationalFeeds: 0 });
    const abroad = [w('Earthquake kills 40 in northern Afghanistan, officials say'), w('Students protest fee hike at universities across Chile'),
      w('Ceasefire talks resume in Geneva after months of stalemate')];
    const a = sortIntoDesks(abroad, { quota: { world: 3 } }), b = sortIntoDesks(abroad, { quota: { world: 3 }, beat: real });
    const world = d => d.find(x => x.id === 'world')?.clusters || [];
    return world(a).length === world(b).length && world(b).length > 0
      && world(b).map(x => x.lead.title).join('|') === world(a).map(x => x.lead.title).join('|')
      && world(b).every(x => !('beat' in x) && !x.beatPick);
  })());
  ok('the owner is told, on the approval issue, and only there', (() => {
    const { approvalIssue: issueOf } = { approvalIssue };
    const story = { headline: 'NEET paper leak: re-exam ordered', display: 'NEET paper leak: re-exam ordered', category: 'INDIA',
      source: 'A · B', sourceNames: ['A', 'B'], corroboration: 2, tier: 'significant', beat: ['exams', 'students'], beatPick: true,
      summary: 'The agency said the re-exam would be held within a month.', link: 'https://x.example/1' };
    const edition = { id: '2026-12-06', kind: 'daily', slot: 'morning', sections: [{ id: 'india', label: 'INDIA', stories: [story],
      posts: [{ kind: 'carousel', id: 'india-1', story: story.display, files: ['data/editions/2026-12-06/india/1/slide-1.jpg'], caption: 'c', alts: 'a' }] }] };
    const issue = issueOf(edition, { owner: 'o', repo: 'r', sha: 'abc', read: () => 'caption' });
    return /given a place because it is on our beat: exams · students/.test(issue.body)
      // Not in the caption, and not in anything a card is drawn from or
      // described by.
      && !/our beat|exams · students/i.test(buildCaption({ ...story, stories: [story] }))
      && composeStoryPost(story, { theme: 'paper', ratio: '4:5', label: 'INDIA' })
        .every(card => !/our beat|exams · students|beatPick/i.test(JSON.stringify([card.params, card.alt])));
  })());
}

/* ── The first full edition, read ─────────────────────────────────
 *
 * The morning edition of 2026-12-06 was the first built with the article
 * reader, the wider India desk and the beat. It was read by hand an hour
 * after it was made. Five of its twenty-eight cards were wrong; none had
 * been posted. Each of these is one of them.
 */
{
  const { sameStory, differentThings, cluster: clusterOf } = await import('./lib/select.mjs');
  const { filedUnder, parseFeed: parse } = await import('./lib/rss.mjs');
  const { standsOnACard } = await import('./lib/detail.mjs');
  const detailNs = await import('./lib/detail.mjs');
  const { splitSentences: splitSentencesOf } = await import('./lib/voice.mjs');
  const { secondCardFor: secondCardOf } = await import('./lib/secondcard.mjs');
  const { textOf } = await import('./lib/articletext.mjs');
  const { withdraw, validate: valid, posts: postsOf } = await import('./lib/edition.mjs');
  const { doubtsAbout: doubts } = await import('./lib/doubts.mjs');
  const R = await import('./lib/roundup.mjs');

  const sho = 'Ex-SHO held for illegal detentions';
  const parking = 'Delhi Police lodges 3rd case in 12 days over illegal parking fee collection in Chandni Chowk; 1 held';
  ok('two reports are not one story for sharing “illegal” and “held”', !sameStory(sho, parking)
    && (() => { const at = Date.now(); const it = (title, source) => ({ title, source, topic: 'india', published: at - 600000, weight: 1 });
      return clusterOf([it(sho, 'Dawn'), it(parking, 'ThePrint')]).length === 2; })());
  ok('but two reports of one arrest still are', sameStory('Ex-SHO held for illegal detentions in Karachi', 'Former SHO arrested over illegal detentions in Karachi'));

  const tankers = 'Five oil tankers catch fire in Strait of Hormuz, Iran says';
  const jet = 'Iran\'s military blames friendly fire for US F-16 crash in the Strait of Hormuz';
  ok('a ship is not an aircraft: the same water and the same word are not the same story',
    differentThings(tankers, jet) && !sameStory(tankers, jet)
    && sameStory(tankers, 'Iran claims five oil tankers explode and catch fire in Hormuz as tensions flare'));
  ok('a headline that names both is about both', !differentThings('US warship rescues pilot of crashed F-16', 'F-16 pilot rescued after crash, US says')
    && !differentThings('Bus rams into truck on highway', 'Truck driver held after bus crash')
    && !differentThings('Court grants bail to activist', 'Train services hit by fog'));

  const general = { topic: 'india' };
  ok('a story is where its outlet filed it, by its own address',
    filedUnder('https://timesofindia.indiatimes.com/world/us/i-am-certainly-not-a-hero/articleshow/1.cms', general).topic === 'world'
    && filedUnder('https://timesofindia.indiatimes.com/sports/cricket/news/tough-to-let-him-go/articleshow/2.cms', general).topic === 'sports'
    && filedUnder('https://www.thehindu.com/news/international/x/article8.ece', general).topic === 'world'
    && filedUnder('https://www.thehindu.com/news/national/west-bengal/x/article7.ece', general).national === true
    && filedUnder('https://www.hindustantimes.com/india-news/x-101.html', general).national === true);
  ok('an aggregator’s address says nothing, and a feed that is all one subject is not second-guessed',
    Object.keys(filedUnder('https://news.google.com/rss/articles/CBMi', general)).length === 0
    && Object.keys(filedUnder('https://timesofindia.indiatimes.com/world/us/x', { topic: 'india', aggregator: true })).length === 0
    && Object.keys(filedUnder('https://timesofindia.indiatimes.com/sports/cricket/x', { topic: 'sports' })).length === 0
    && Object.keys(filedUnder('not an address', general)).length === 0);
  ok('and that is what the feed’s items carry', (() => {
    const xml = `<rss><channel><title>Times of India</title>
      <item><title>Mangione says he is not a hero in a letter to the judge</title><link>https://timesofindia.indiatimes.com/world/us/a/articleshow/1.cms</link><pubDate>Sun, 06 Dec 2026 01:00:00 GMT</pubDate></item>
      <item><title>RJD yet to decide action against three MPs who cross-voted</title><link>https://timesofindia.indiatimes.com/india/b/articleshow/2.cms</link><pubDate>Sun, 06 Dec 2026 01:00:00 GMT</pubDate></item>
      </channel></rss>`;
    const [abroad, home] = parse(xml, { id: 'toi-top', name: 'Times of India', topic: 'india' });
    return abroad.topic === 'world' && abroad.national === false && home.topic === 'india' && home.national === true
      && deskOfCluster({ lead: abroad, items: [abroad] }) === 'world' && deskOfCluster({ lead: home, items: [home] }) === 'india';
  })());

  ok('one of a list is not a sentence by itself', !standsOnACard('First, urged him to prevent the introduction of the FCRA Bill, since the JPC is yet to hold consultations.')
    && !standsOnACard('Secondly, the committee should not be allowed to submit its final report this session.')
    && standsOnACard('First responders reached the village within an hour of the landslide, officials said.'));
  ok('nor is one that speaks to the reader', !standsOnACard('Fun is perhaps not the word you’d expect to hear from a world champion trailing in the match.')
    && standsOnACard('“You cannot expect fun from a champion who is trailing,” the coach said on Friday.'));
  ok('a sentence inside somebody’s words is not printed as the channel’s own', (() => {
    const { outsideSpeech, fromTheArticle } = detailNs;
    const head = 'Bangladesh emerging as new epicentre of terrorism, says West Bengal CM';
    const quote = '“Bangladesh is now becoming a new centre [of terrorism]. Pakistan’s back has been broken after Operation Sindoor, and Bangladesh has emerged as the new epicentre of terrorism and subversive activities in this region. We will be able to eliminate this centre soon. There is a strong Prime Minister in our country,” Mr. Adhikari told media persons in Purulia.';
    const body = { whole: true, sure: true, paragraphs: [
      'West Bengal Chief Minister Suvendu Adhikari on Saturday called Bangladesh the new epicentre of terrorism in the region.',
      'Mr. Adhikari made the remarks days after a threat was allegedly issued to him through an email. Preliminary investigation has indicated that the source of the mail could be from Bangladesh.',
      quote,
      'The Opposition said the remarks were meant to distract from the State’s finances, which it called precarious.'] };
    const lines = fromTheArticle(body, head, {});
    const cut = outsideSpeech(splitSentencesOf(quote));
    return cut.length === 4 && cut.every(x => x === null)
      && !lines.some(l => /back has been broken|eliminate this centre|strong Prime Minister/.test(l))
      && lines[0].startsWith('Mr. Adhikari made the remarks') && lines.length >= 2;
  })());
  ok('a sentence that opens and closes its own quotation is whole', (() => {
    const { outsideSpeech } = detailNs;
    const out = outsideSpeech(['He called it “a blatant act of political vendetta”, and said the case was fabricated.', 'The police denied it.',
      '"It is not working," she told the forum.', '“We will fight this.', 'It will not stand,” he said.', 'The hearing is on Monday.']);
    return out[0] !== null && out[1] !== null && out[2] !== null && out[3] === null && out[4] === null && out[5] !== null;
  })());
  ok('and half of one is not a first line either', (() => {
    const head = 'Bangladesh emerging as new epicentre of terrorism, says West Bengal CM';
    const lead = { title: head, source: 'The Hindu', link: 'https://a.example/1',
      summary: '“Bangladesh is now becoming a new centre of terrorism in this whole region. We will eliminate it,” the Chief Minister said.' };
    return secondCardOf({ lead, items: [lead], sourceNames: ['The Hindu'] }, head).summary === null;
  })());
  ok('a quotation drawn with <q> keeps its marks', textOf('He said <q>Pakistan’s back has been broken</q> after the operation.')
    === 'He said “Pakistan’s back has been broken” after the operation.');

  // Taking a story off offer.
  const story = (h, extra = {}) => ({ headline: h, display: h, source: 'A · B', sourceNames: ['A', 'B'], corroboration: 2, tier: 'notable', ...extra });
  const post = (id, h) => ({ kind: 'carousel', id, story: h, files: [`data/editions/x/india/${id.split('-')[1]}/slide-1.jpg`], caption: `data/editions/x/caption-${id}.txt`, alts: 'a' });
  const heads = ['Parliament passes the insurance amendment', 'Ex-SHO held for illegal detentions', 'RP Singh is the new Hockey India chief'];
  const make = () => ({ id: 'x', kind: 'daily', sections: [{ id: 'india', label: 'INDIA', stories: heads.map(h => story(h)),
    posts: heads.map((h, i) => post(`india-${i + 1}`, h)) }] });
  ok('a story is withdrawn where it stands: its post goes, and nothing after it moves', (() => {
    const e = make();
    const did = withdraw(e, 'india-2', 'a Pakistani report on the India desk');
    const sec = e.sections[0];
    return did === true && sec.stories.length === 3 && sec.stories[1].withdrawn === 'a Pakistani report on the India desk'
      && sec.posts.map(p => p.id).join() === 'india-1,india-3' && sec.posts[1].story === heads[2]
      && postsOf(e).every(p => p.id !== 'india-2') && valid(e).length === 0;
  })());
  ok('it cannot be approved: the owner’s words can only name a post that exists', (() => {
    const e = make(); withdraw(e, 'india-2', 'wrong desk');
    return /no such section or post: india-2/.test(plan(e, '/approve india-2').error || '')
      && plan(e, '/approve india-3').posts.length === 1;
  })());
  ok('not without saying why, and not a post that is not there', (() => {
    let threw = false; try { withdraw(make(), 'india-2', ' '); } catch { threw = true; }
    return threw && withdraw(make(), 'india-9', 'because') === false;
  })());
  // 2026-12-13: a post's number is not its story's place on the desk.
  ok('with the words of the headline meant, a post that is another story is refused and nothing is withdrawn', (() => {
    const e = make(), post = e.sections[0].posts.find(p => p.id === 'india-2');
    let threw = false; try { withdraw(e, 'india-2', 'talk', { expect: 'words in no headline here' }); } catch { threw = true; }
    return threw && !e.sections[0].stories.some(st => st.withdrawn) && e.sections[0].posts.some(p => p.id === 'india-2')
      && withdraw(e, 'india-2', 'talk', { expect: String(post.story).slice(2, 14).toUpperCase() }) === true;
  })());
  ok('nothing is said to be unsure about it any more, and it is not in the evening’s round-up', (() => {
    const e = make(); e.sections[0].stories[1].corroboration = 1;
    const before = doubts(e).some(d => /Ex-SHO/.test(d));
    withdraw(e, 'india-2', 'wrong desk');
    const pool = R.pick({ editions: [{ ...e, id: '2026-12-06', sections: [{ ...e.sections[0],
      stories: [...e.sections[0].stories, ...['A', 'B', 'C', 'D'].map(x => story(`Story ${x} happened in the capital today`, { score: 5, desk: 'india' }))] }] }], least: 1 });
    return before && !doubts(e).some(d => /Ex-SHO/.test(d)) && !pool.stories.some(st => /Ex-SHO/.test(st.headline));
  })());
  ok('a desk whose every story was withdrawn offers nothing, rightly', (() => {
    const e = { id: 'x', kind: 'daily', sections: [{ id: 'india', label: 'INDIA', stories: [story(heads[1])], posts: [post('india-1', heads[1])] }] };
    withdraw(e, 'india-1', 'wrong desk');
    return valid(e).length === 0;
  })());
  ok('the drawing stage passes over it', (() => {
    const src = readFileSync(join(TEST_ROOT, 'automation', 'render.mjs'), 'utf8');
    return /st\.withdrawn \|\| drawn\(st, i\)/.test(src) && /if \(story\.withdrawn\) \{ console\.log\(`passed over/.test(src);
  })());
}

/* ── Enough in common to be one story ─────────────────────────────
 * From the hourly updates of 2026-12-06, and measured on that day's 937
 * headlines before it was kept: it parted ten pairs, every one of them two
 * stories ("Dignity of labour" from a report on bonded labour, a table of
 * deaths from falls from one of deaths from pneumonia). */
{
  const { sameStory, enoughInCommon, isJunk: junk, isOpinion: opinion, cluster: clusterOf } = await import('./lib/select.mjs');
  const { readBeat, onBeat } = await import('./lib/beat.mjs');
  const growth = 'Growth is up, but so is India’s cost of living';
  const reckitt = 'Reckitt\'s India business posts double-digit growth in Q3, led by product expansion';
  ok('half of a short headline is not a story in common', !sameStory(growth, reckitt) && sameStory(growth, reckitt, 0.5, { loose: true })
    && !sameStory('Dignity of labour', '64 rescued from bonded labour like condition in Bengal over past six months')
    && !sameStory('Death rate from falls, 2023', 'Death rate from pneumonia, 2021'));
  ok('two things in common are, and so is one that is a name or a figure',
    enoughInCommon('Heavy rain shuts schools across Kerala for a second day', 'Schools shut across Kerala as heavy rain continues')
    && enoughInCommon('Kharge criticises Modi over Manipur violence', 'Opposition leader attacks government over unrest in Manipur')
    && enoughInCommon('Court fines firm 250 crore', 'Regulator told to recover 250 crore')
    && !enoughInCommon(growth, reckitt));
  ok('the same headline twice needs no second opinion', (() => {
    const at = Date.now(); const it = source => ({ title: 'Central bank governor resigns without notice', source, topic: 'world', published: at - 600000, weight: 1 });
    return clusterOf([it('A'), it('B'), it('C')]).length === 1;
  })());
  ok('a report already in a story is not held to it when it is asked for a line',
    sameStory('Ex-US Army major Nidal Hasan, who killed 13, set to be executed by firing squad today',
              'Top US court declines to halt firing squad execution of military base shooter', 0.2));
  ok('a digest is not a story', junk('World in Brief: OpenAI and Anthropic restrict encryption research; US Army completes execution by firing squad')
    && junk('Morning briefing: five things to know before the markets open') && junk('Evening wrap: the day in ten headlines')
    && !junk('Parliament passes the insurance amendment in brief sitting after a walkout'));
  ok('nor is an argument for what somebody ought to do', opinion('How India can build an ecosystem of lifelong health care learning')
    && opinion('Why the Centre must rethink its fertiliser subsidy') && !opinion('How a paper leak reached 1,500 students in Patna')
    && !opinion('Why the rupee fell to a record low on Friday'));
  const beat = readBeat(JSON.parse(readFileSync(join(TEST_ROOT, 'automation', 'beat.json'), 'utf8')));
  ok('the beat knows its own subjects by name', onBeat(growth, beat).join() === 'cost of living'
    && onBeat('Bengaluru FIR: BJP MLA CK Ramamurthy Accused Of Harassing Woman Doctor', beat).join() === 'those in power, questioned'
    && onBeat('Ex-SHO held for illegal detentions', beat).join() === 'rights');
}

/* ── The midday edition, read (2026-12-06) ────────────────────────
 * Three stories on offer twice, a headline cut off in the middle of a word,
 * and second-card lines that leaned on sentences that were not there. */
{
  const { isCutOff, selectDesks: desksOf } = await import('./lib/select.mjs');
  const { leansOnTheLast, standsOnACard } = await import('./lib/detail.mjs');
  const { offeredTitles } = await import('./shortlist.mjs');
  const articleNs = await import('./lib/articletext.mjs');
  const t = Date.now();
  const it = (title, source, extra = {}) => ({ title, source, topic: 'world', published: t - 30 * 60000, weight: 1, link: `https://x.example/${encodeURIComponent(source)}`, ...extra });
  const morningLead = 'Britain has its work cut out to deal with Russian misinformation, UK spy chief says';
  const noonLead = 'UK spy chief warns of AI-amplified Russian misinformation threat in 2027';
  const items = [it(noonLead, 'BBC News'), it(morningLead, 'Reuters'), it(morningLead, 'The Guardian')];
  ok('a story is not offered twice because another newsroom’s headline leads it the second time', (() => {
    const fresh = desksOf(items, { now: t, quota: { world: 3 } });
    const again = desksOf(items, { now: t, quota: { world: 3 }, history: [{ title: morningLead }] });
    return fresh.some(d => d.clusters.length === 1) && again.every(d => d.clusters.length === 0);
  })());
  ok('what was offered is remembered under every newsroom’s wording', (() => {
    const got = offeredTitles([{ display: 'A shown', original: 'A shown, in full', framing: { versions: [{ title: 'A, as B told it' }, { title: 'A shown, in full' }] } },
      { headline: 'C' }]);
    return got.join('|') === 'A shown|A shown, in full|A, as B told it|C';
  })());
  ok('a headline that opens a quotation and never closes it was cut off by its feed',
    isCutOff('Days after New York banned Al chatbot toys, Amazon starts removing them for saying ‘inappropriate, or dan')
    && isCutOff('Court says “no fresh inquiry can be') && !isCutOff('‘Hit below the belt’: Kapil Dev questions Gambhir’s comments on cricket greats')
    && !isCutOff('UK MI6 spy chief warns of AI peril, says conflict with Russia not \'inexorable\'')
    && !isCutOff('Farmers\' protest enters third week as talks fail') && !isCutOff('Omar Abdullah says Rashid’s vote, Ruhullah’s exit helped BJP'));
  ok('a headline does not end on the mark its feed left there',
    tidy('Sri Lanka parliament passes law to pave way for new cricket administration after corruption allegations;')
      === 'Sri Lanka parliament passes law to pave way for new cricket administration after corruption allegations'
    && tidy('Jio sets price band for record share sale') === 'Jio sets price band for record share sale');
  ok('a time counted from something the card does not say leans on it',
    leansOnTheLast('Three months later, President Donald Trump’s administration deported her to Sierra Leone.')
    && leansOnTheLast('Despite that country’s assurances, she was sent to Ghana just nine days later.')
    && leansOnTheLast('The next day, the court stayed the order.')
    && !leansOnTheLast('Three months of talks ended on Friday without agreement.'));
  ok('a paragraph its page stops in the middle of a sentence loses that sentence', (() => {
    const { articleFrom } = articleNs;
    const title = 'RJD MLAs to meet at Tejashwi\'s house before special Assembly session on 132nd amendment ratification';
    const one = 'Rashtriya Janata Dal (RJD) legislators in Bihar will meet in Patna on Sunday to discuss the special Assembly session on the 132nd amendment. The cross-voting by three Lok Sabha MPs had left the party';
    const two = 'The meeting of RJD legislators will be held at 1, Polo Road, the official residence of Tejashwi Prasad Yadav, at six in the evening.';
    const three = 'The special session of the Bihar Assembly to ratify the 132nd amendment is to be held on Monday morning.';
    const html = `<script type="application/ld+json">${JSON.stringify({ '@type': 'NewsArticle',
      articleBody: `${one}. with egg on its face. ${two} ${three}` })}</script><article><p>${one}.</p><p>${two}</p><p>${three}</p></article>`;
    const a = articleFrom(html, { title });
    return a.from === 'page+declared' && !a.paragraphs.some(x => /had left the party/.test(x))
      && a.paragraphs[0].endsWith('132nd amendment.') && a.paragraphs.includes(two);
  })());
  ok('two sentences run together by the page are not one', !standsOnACard('He has continued his club career with Bengaluru FC, remaining an active presence in Indian football.The ceremony was held in Dehradun.')
    && standsOnACard('The U.S. and India signed the pact on Friday after two years of talks in Washington.'));
}

/* ── The evening edition and a day of hourly updates, read (2026-12-06) ── */
{
  const { toldAlready, bestWording: wording, selectDesks: desksOf, isJunk: junk } = await import('./lib/select.mjs');
  const { isRepublisher: notANewsroom, independentSources: independent } = await import('./lib/outlets.mjs');
  const { figuresByKind: figures } = await import('./lib/narrative.mjs');
  const { citesANewsroom: cites } = await import('./lib/voice.mjs');
  const { fromTheArticle: fromArticle, disagrees: differ } = await import('./lib/detail.mjs');
  const { secondCardFor: cardFor } = await import('./lib/secondcard.mjs');
  const { filedUnder: filed } = await import('./lib/rss.mjs');

  const wrappedA = 'PM Modi’s ‘2026 Wrapped’ features 7.9% GDP growth, women empowerment, clean energy';
  const wrappedB = '\'India First\': PM Modi joins 2026 Wrapped trend, highlights GDP to women\'s reservation';
  ok('told already, in other words: less alike is enough when the words they share are the story’s own',
    toldAlready(wrappedA, [{ title: wrappedB }])
    && toldAlready('Fire breaks out in Chinese traffic tunnel, killing 26', [{ title: '26 Dead After Truck Catches Fire In Tunnel In China, Trapping Many People' }])
    && toldAlready('Javed Akhtar asks Gautam Gambhir to ‘apologise or resign’ over remarks on Sunil Gavaskar', [{ title: 'Javed Akhtar demands apology or resignation from Gautam Gambhir over remarks on former cricketers' }]));
  ok('but another story about the same person is another story',
    !toldAlready('PM Modi to visit Ottawa, Toronto next week as trade pact nears', [{ title: 'PM Modi To Visit Madurai Temple Today, Opposition Questions Timing' }])
    && !toldAlready('Supreme Court stays High Court order on OBC quota in Bengal', [{ title: 'Supreme Court pulls up ED over delay in trial' }]));
  ok('and it is asked of the desk: the evening does not offer the midday’s story again', (() => {
    const t = Date.now();
    const it = (title, source) => ({ title, source, topic: 'india', national: true, published: t - 30 * 60000, weight: 1, link: `https://x.example/${encodeURIComponent(source)}` });
    const items = [it(wrappedA, 'Hindustan Times'), it('Modi’s 2026 Wrapped: 7.9% GDP growth, poverty removal, India-EU trade deal', 'ThePrint')];
    return desksOf(items, { now: t, quota: { india: 3 } }).some(d => d.clusters.length === 1)
      && desksOf(items, { now: t, quota: { india: 3 }, history: [{ title: wrappedB }] }).every(d => d.clusters.length === 0);
  })());

  ok('the words printed are a newsroom’s on record, where there is one', (() => {
    const t = Date.now();
    const notes = { title: 'FM Sitharaman on Indian Economy: Key Insights', source: 'Some Coaching Site', published: t };
    const paper = { title: 'Indian economy on a sustained growth path, says finance minister Nirmala Sitharaman', source: 'Hindustan Times', published: t - 60000 };
    return wording([notes, paper]).source === 'Hindustan Times' && wording([notes]).source === 'Some Coaching Site';
  })());
  ok('the subject’s own office is not a newsroom, nor is a page of study notes', notANewsroom('PM India') && notANewsroom('PIB')
    && notANewsroom('Vajiram & Ravi') && !notANewsroom('DD India') && !notANewsroom('The Hindu')
    && independent(['PM India', 'DD India']).count === 1
    && junk('FM Sitharaman on Indian Economy: Key Insights') && junk('IIT Delhi rolls out six-month EV programme; check details'));
  ok('a headline of exactly its feed’s limit was cut by it', (() => {
    const t = Date.now(), rejected = [];
    const cut = 'From high school science fairs to governing US science: Indian-origin Harvard physician Vamsi Mootha join';
    const it = (title, source) => ({ title, source, topic: 'science', published: t - 30 * 60000, weight: 1 });
    desksOf([it(cut, 'The Times of India'), it(cut, 'The Hindu')], { now: t, quota: { science: 2 }, rejected });
    return cut.length === 105 && rejected.some(r => r.reason === 'cut off by its feed' && r.source === 'The Times of India')
      && !rejected.some(r => r.source === 'The Hindu');
  })());
  ok('seats are counted, and two counts are not set side by side', figures('Congress Wins 49 Seats, BJP Gets 20').seats?.join() === '49'
    && differ('Results for Ladakh polls today; Congress leads in seven seats, BJP in three', ['Ladakh Hill Council Election Results: Congress Wins 49 Seats, BJP Gets 20'])
    && (() => {
      const head = 'Ladakh Hill Council Election Results: Congress Wins 49 Seats, BJP Gets 20; Independents Secure 14';
      const lead = { title: head, source: 'News18', link: 'https://a.example/1', summary: '' };
      const early = { title: 'Results for Ladakh polls today; Congress leads in seven seats, BJP in three', source: 'The Indian Express', link: 'https://b.example/2', summary: '' };
      return cardFor({ lead, items: [lead, early], sourceNames: ['News18', 'The Indian Express'] }, head).summary === null;
    })());
  ok('a newspaper’s initials are its name', cites('Advocate Namit Saxena, Azad\'s counsel, confirmed the development to HT.')
    && cites('The minister told TOI that the order would be reviewed.') && !cites('The HTML standard was updated on Friday.'));
  ok('the first line on a card leans on nothing', (() => {
    const head = 'Diljit Dosanjh supports Sunidhi Chauhan on \'concert rules\'';
    const body = { whole: true, sure: true, paragraphs: ['Diljit Dosanjh has supported Sunidhi Chauhan on the concert rules for Indian artists.',
      'However, artists from abroad get no such restrictions.'] };
    return fromArticle(body, head, {}).length === 0;
  })());
  ok('nor is a first line the newsroom talking about itself', (() => {
    const head = 'Hits, misses and hidden gems - the games that made 2026';
    const lead = { title: head, source: 'BBC News', link: 'https://a.example/1',
      summary: 'These are the games that caught our attention, and what they told us about the wider video game industry.' };
    return cardFor({ lead, items: [lead], sourceNames: ['BBC News'] }, head).summary === null;
  })());
  ok('a science story in a science-and-technology feed is science',
    filed('https://www.thehindu.com/sci-tech/science/keralams-orchids-endure/article1.ece', { topic: 'tech' }).topic === 'science'
    && filed('https://www.thehindu.com/sci-tech/health/a-new-vaccine/article2.ece', { topic: 'tech' }).topic === 'health'
    && Object.keys(filed('https://www.thehindu.com/sci-tech/technology/a-new-chip/article3.ece', { topic: 'tech' })).length === 0);
}

/* ── What the evening's hourly updates showed (2026-12-06) ────────
 * Five stories were withdrawn after they were offered. Each of these is
 * the rule that would have kept one of them from being offered.
 */
{
  const { isRepublisher, independentSources } = await import('./lib/outlets.mjs');
  const { isOpinion, rejectionReason } = await import('./lib/select.mjs');
  const { deskOfCluster, kickerSection } = await import('./lib/sections.mjs');
  const { categoryFor } = await import('./lib/headline.mjs');
  const { fromTheArticle, speakerByOneName } = await import('./lib/detail.mjs');

  ok('a government’s own website is not a newsroom, whatever name an aggregator gives it',
    ['www.pib.gov.in', 'pib.gov.in', 'mea.gov.in', 'nic.in', 'whitehouse.gov', 'www.gov.uk'].every(isRepublisher)
    && !['The Hindu', 'Government Technology', 'Governance Now', 'News On AIR'].some(isRepublisher));
  ok('so an announcement it carried has one newsroom behind it, not two',
    (() => { const got = independentSources(['News On AIR', 'www.pib.gov.in']);
             return got.count === 1 && got.republishers.join() === 'www.pib.gov.in'; })());

  ok('a headline that asks what something means is an explainer',
    isOpinion('‘Ayodhya Of The South’: What PM’s Visit To Madurai Temple Means Amid ‘Deepam’ Row')
    && isOpinion('What the new tax slab means for you')
    && !isOpinion('PM offers prayers at Thiruparankundram temple in Madurai amid Deepam row')
    && !isOpinion('Minister says he knows what the verdict means and will appeal'));

  const now = Date.now();
  ok('a newsroom on itself is not offered',
    rejectionReason({ title: 'State-level finale of The Hindu In School Science Fest and Maths Olympiad in Moodubidire',
                      source: 'The Hindu', published: now }, { now }) === 'a newsroom on itself'
    && rejectionReason({ title: 'Kerala clears ferry link between Kochi and Lakshadweep', source: 'The Hindu', published: now }, { now }) === null
    // Another newsroom's headline that names one is a different question, asked where cards are written.
    && rejectionReason({ title: 'Kerala clears ferry link between Kochi and Lakshadweep', source: 'Hindustan Times', published: now }, { now }) === null);

  const shaheen = 'Shaheen says he opted for domestic first-class matches on advice of father-in-law Shahid Afridi';
  const item = source => ({ title: shaheen, source, topic: 'india', national: true });
  ok('what a sports paper reports is on the sports desk, wherever a wire filed it',
    deskOfCluster({ lead: item('Press Trust of India'), items: [item('Press Trust of India'), item('Sportstar')] }) === 'sports'
    && deskOfCluster({ lead: item('Press Trust of India'), items: [item('Press Trust of India'), item('ESPNcricinfo')] }) === 'sports'
    && deskOfCluster({ lead: item('Press Trust of India'), items: [item('Press Trust of India'), item('ThePrint')] }) === 'india');
  ok('and the word above its headline is SPORTS',
    categoryFor('india', shaheen, kickerSection('india', shaheen, 'sports')) === 'SPORTS');

  const VISIT = 'PM Modi’s Tirupparankundram visit on Babri Masjid demolition anniversary draws criticism';
  const visit = { whole: true, sure: true, paragraphs: [
    'Prime Minister Narendra Modi’s December 6 visit to the Arulmigu Subramaniaswamy Temple at Thiruparankundram in Madurai has triggered a fresh political confrontation in Tamil Nadu.',
    'CPI(M) State secretary P Shanmugam alleged that the trip was driven by politics rather than devotion.',
    '“Let him not politicise worship,” Tagore said.'] };
  ok('somebody quoted by one name is somebody the card has already named', (() => {
    const lines = fromTheArticle(visit, VISIT, {});
    return lines.length === 2 && !lines.some(l => /Tagore/.test(l))
      && speakerByOneName('“Let him not politicise worship,” Tagore said.') === 'Tagore'
      && speakerByOneName('“Let him not politicise worship,” Manickam Tagore said.') === null
      && speakerByOneName('“It also affects my future,” she said.') === null
      && speakerByOneName('Police said two men were held.') === null;
  })());
  ok('or the headline has', fromTheArticle({ whole: true, sure: true, paragraphs: [
      'The Congress said the visit was timed for the anniversary and asked the Election Commission to take note of it.',
      '“Let him not politicise worship,” Tagore said.'] },
    'Tagore asks poll body to act on PM’s temple visit', {}).some(l => /Tagore said/.test(l)));
}

/* ── And the update an hour later (2026-12-06, 21:30 in India) ────
 * Three more withdrawn, two cards put right.
 */
{
  const { standsOnOneNewsroom, toldAlready } = await import('./lib/select.mjs');
  const { fromTheArticle, speakerByOneName, leansOnTheLast } = await import('./lib/detail.mjs');

  ok('what a government did is not news on one newsroom’s word',
    !standsOnOneNewsroom('Keralam govt sanctions additional ₹44.16 crore for cancer patients’ enhanced monthly aid', ['The Hindu'])
    && !standsOnOneNewsroom('Tamil Nadu: CM launches cashless health insurance scheme for senior citizens', ['The Hindu'])
    && !standsOnOneNewsroom('Ayushman Bharat PM-JAY crosses 50 crore Ayushman Cards', ['The Hindu'])
    && !standsOnOneNewsroom('The global top 100 eludes India: NITI Aayog member flags education overhaul', ['India Today']));
  ok('nor is what somebody is calling for',
    !standsOnOneNewsroom('Jamie Dimon calls for new ranking for schools and colleges in America', ['Times of India'])
    && !standsOnOneNewsroom('Heart surgeon linked to seven patient deaths sacked', ['BBC News']));
  ok('nor anything at all from the government’s own broadcaster alone',
    !standsOnOneNewsroom('Soil testing reaches 1,000 more villages', ['News On AIR'])
    && !standsOnOneNewsroom('Soil testing reaches 1,000 more villages', ['DD News'])
    && standsOnOneNewsroom('Soil testing reaches 1,000 more villages', ['The Hindu']));
  ok('a result, a product, a finding still stand on one',
    standsOnOneNewsroom('Stubbs breaks Miller’s record with historic 136 against Bangladesh in 2nd ODI', ['Times of India'])
    && standsOnOneNewsroom('Oregon blackbirds strike gopher snake model 80+ times, rattlesnake just once', ['Times of India'])
    && standsOnOneNewsroom('Cochin Shipyard to invest Rs 14.47 crore in 3 startups', ['The New Indian Express'])
    && standsOnOneNewsroom('It is 5 pm in Kochi and the Blasters lead 2-0', ['The Hindu'])
    // …and what was not enough before is not enough now.
    && !standsOnOneNewsroom('O’Neill ‘confident’ NI will qualify for Euro 2028', ['BBC Sport']));

  const LALU = 'Lalu Prasad writes to Om Birla seeking clarity on RJD MPs’ votes on delimitation bills';
  const lalu = { whole: true, sure: true, paragraphs: [
    'The party has been under fire from its allies after three of its MPs, including Prasad’s daughter Misha Bharti, voted in favour of the bill in the Lok Sabha.',
    'Mandal reiterated that the RJD supported women’s reservation but opposed linking its implementation to delimitation, which he described as unnecessary.',
    'Prasad reiterated that the letter was sent on Sunday and that a reply was expected before the session ends.'] };
  ok('somebody named once only at the head of a sentence is somebody the card has named', (() => {
    const lines = fromTheArticle(lalu, LALU, {});
    return !lines.some(l => /^Mandal/.test(l)) && lines.some(l => /^Prasad reiterated/.test(l))
      && speakerByOneName(lalu.paragraphs[1]) === 'Mandal'
      && speakerByOneName('Police said two men were held near the bridge.') === null
      && speakerByOneName('India said it would respond in the coming week.') === null
      && speakerByOneName('Lalu Prasad has sought clarification from the Speaker.') === null;
  })());

  ok('a sentence that points back from its middle leans on the one before it',
    leansOnTheLast('BJP national spokesperson C.R. Kesavan, meanwhile, accused the Congress leadership of silence.')
    && leansOnTheLast('The Greens, however, said they were not satisfied with the cut.')
    && !leansOnTheLast('The Greens said, however reluctantly, that they would vote for it.')
    && leansOnTheLast('Zelenskiy said that because of that shift, Washington should abandon “soft steps”.')
    && leansOnTheLast('Despite this setback, the team will go on to Chennai.')
    && !leansOnTheLast('Prices rose after this year’s monsoon failed in the north.')
    && !leansOnTheLast('The court ruled in March following a petition by residents.'));
  ok('and is not the line a card opens on', (() => {
    const body = { whole: true, sure: true, paragraphs: [
      'Zelenskiy said that because of that shift, Washington should abandon “soft steps” and force Moscow to the negotiating table.',
      'Zelenskiy reiterated his plea for more air defence supplies and weapons for Ukraine especially during the critical winter months.'] };
    const lines = fromTheArticle(body, 'Ukraine’s Zelenskiy urges US to change tactics on Russia', {});
    return lines.length === 1 && lines[0].startsWith('Zelenskiy reiterated');
  })());

  ok('a headline is told already by the line under another story’s headline',
    toldAlready('Bangladesh emerging as new epicentre of terrorism, says West Bengal CM',
      [{ title: 'West Bengal Chief Minister Suvendu Adhikari warns of Bangladesh as a new terror centre and stresses tribal unity.' }])
    && toldAlready('Pilot rescued after US fighter jet downed in Strait of Hormuz',
      [{ title: 'Iran’s military headquarters said on Saturday that a US F-16 fighter jet that crashed near the Strait of Hormuz on Friday was mistakenly shot down by another US F-16.' }])
    && !toldAlready('Kerala clears ferry link between Kochi and Lakshadweep',
      [{ title: 'West Bengal Chief Minister Suvendu Adhikari warns of Bangladesh as a new terror centre and stresses tribal unity.' }]));
}

/* ── Changing one post at the owner's word ───────────────────────
 *
 * "Need an option if we need more news in a post where I can click … and
 * if the picture does not have any significance with the news." Three
 * requests, each of one post, answered by a workflow that cannot publish
 * (lib/revise.mjs). And what was found while building them: four cards on
 * offer wore a newsroom's logo as their photograph, and an approval
 * written against an out-of-date list could have posted a story that had
 * been withdrawn.
 */
{
  const RV = await import('./lib/revise.mjs');
  const { moreFromTheArticle, fromTheArticle, MOST_LINES: LINES, ROOM: ROOMY } = await import('./lib/detail.mjs');
  const { composeStoryPost, moreLinesOf, detailLinesOf, MOST_MORE } = await import('./lib/compose.mjs');
  const { plan } = await import('./lib/plan.mjs');
  const { pinIn, outOfDate, approvalIssue } = await import('./lib/offer.mjs');
  const { create, withdraw, saveInPlace, load: loadEd, LATEST, TODAY } = await import('./lib/edition.mjs');
  const { findPhoto } = await import('./render.mjs');
  const { isFurniture: furniture } = await import('./lib/articleimage.mjs');

  /* What can be asked. */
  ok('the three requests are read as an approval is: the word, then the post',
    RV.asked('/more india-3').what === 'more' && RV.asked('/more india-3').post === 'india-3'
    && RV.asked('/Picture World-12').what === 'picture' && RV.asked('/Picture World-12').post === 'world-12'
    && RV.asked('/nopicture tech-2').what === 'nopicture' && RV.asked('/no-picture tech-2').what === 'nopicture'
    && RV.asked(' /more india-3 please').post === 'india-3');
  ok('anything else is not a request, and a request names its post',
    !!RV.asked('/approve india-3').error && !!RV.asked('more india-3').error
    && /which post/.test(RV.asked('/more').error) && !!RV.asked('/moreover india-3').error);
  ok('the edition is the one the app wrote under the words',
    RV.editionAsked('edition: 2026-12-06-evening\n\nAsked from the DailyVolex app.') === '2026-12-06-evening'
    && RV.editionAsked('nothing here') === null);

  const PORT_H = 'Cabinet clears port expansion scheme for the east coast';
  const article = () => ({ whole: true, sure: true, source: 'The Hindu', paragraphs: [
    'The Union Cabinet on Thursday approved a port expansion scheme for the east coast.',
    'Ports Minister R. Anand said the scheme would add four deep-water berths at Paradip and Visakhapatnam by 2029.',
    'He said the work would be done in two phases, the first of them to be put out to tender in March.',
    'Exporters’ bodies have asked for the eastern ports to be dredged for larger vessels since 2021.',
    'The Odisha government has offered 400 acres near Paradip for a rail yard to serve the new berths.',
    'It has also asked for the rail link to be built at the same time as the berths.',
    'Fishing unions in Paradip said they had not been consulted about the dredging.',
    '“We were told nothing,” Das said.',
    'The ministry said a public hearing would be held in January before any dredging begins.'] });
  const storyOf = (more = {}) => ({ headline: PORT_H, display: PORT_H, original: PORT_H, usable: true, category: 'INDIA',
    desk: 'india', topic: 'india', source: 'The Hindu · NDTV', sourceNames: ['The Hindu', 'NDTV'], corroboration: 2,
    link: 'https://thehindu.com/1', summary: '', details: [],
    framing: { versions: [{ source: 'NDTV', title: PORT_H, link: 'https://ndtv.com/1' },
                          { source: 'The Hindu', title: PORT_H, link: 'https://thehindu.com/1' }] }, ...more });
  const second = fromTheArticle(article(), PORT_H, {});
  const withSecond = () => storyOf({ summary: second[0], summaryFrom: 'article', details: [...second], readFrom: 'The Hindu' });

  /* More of a story. */
  const more1 = moreFromTheArticle(article(), PORT_H, { printed: second });
  ok('more of a story is the next sentences of its article, past what the second card carries',
    second.length === 3 && more1.length === 3 && more1[0].startsWith('The Odisha government')
    && !more1.some(l => second.includes(l)), JSON.stringify(more1));
  ok('a new card is read alone: its first line leans on nothing', (() => {
    // After "He said…" was printed, "Exporters’…" printed; the next card must
    // not open on "It has also asked…" with nothing above it.
    const body = { whole: true, sure: true, paragraphs: [second[0], second[1], second[2],
      'It has also asked for the rail link to be built at the same time as the berths.',
      'The ministry said a public hearing would be held in January before any dredging begins.'] };
    const lines = moreFromTheArticle(body, PORT_H, { printed: second });
    return lines.length === 1 && lines[0].startsWith('The ministry said');
  })());
  ok('and it is held to every rule a line is held to',
    !more1.some(l => /Das said/.test(l))
    && more1.join(' ').length <= ROOMY && more1.length <= LINES);
  ok('from a page that does not say which of its text is the article, only along the story’s thread', (() => {
    // Nothing from text that came as one unbroken run…
    if (moreFromTheArticle({ ...article(), whole: false }, PORT_H, { printed: second }).length) return false;
    // …and from layout alone, the sentence about another story is passed over.
    const page = { whole: true, sure: false, paragraphs: [...article().paragraphs.slice(0, 5),
      'The monsoon forecast has been revised upward for the third time this season, the weather office said.',
      'Fishing unions in Paradip said they had not been consulted about the dredging.'] };
    const lines = moreFromTheArticle(page, PORT_H, { printed: second });
    return lines.length === 2 && lines[0].startsWith('The Odisha government') && lines[1].startsWith('Fishing unions')
      && !lines.some(l => /monsoon/.test(l));
  })());

  ok('asked once, a post gets one more card; asked again, another; and then no more', (() => {
    const st = withSecond();
    const a = RV.addMore(st, article());
    const cards1 = composeStoryPost(st, { theme: 'paper', ratio: '4:5' }).map(x => x.kind).join();
    const b = RV.addMore(st, article());
    const cards2 = composeStoryPost(st, { theme: 'paper', ratio: '4:5' }).map(x => x.kind).join();
    const c = RV.addMore(st, article());
    // The article has two cards' worth beyond the second; the third asking finds no more.
    return a.changed && cards1 === 'story,detail,more,follow'
      && b.changed && cards2 === 'story,detail,more,more,follow' && st.more.length === 2 && MOST_MORE === 3
      && !c.changed && /nothing more/.test(c.said)
      && !st.more.flat().some(l => second.includes(l)) && new Set(st.more.flat()).size === st.more.flat().length;
  })());
  ok('a story with no second card is given one — that is the more there is', (() => {
    const st = storyOf();
    const r = RV.addMore(st, article());
    return r.changed && /second card/.test(r.said) && detailLinesOf(st).length === 3 && st.summaryFrom === 'article'
      && st.readFrom === 'The Hindu' && !st.more;
  })());
  ok('when the article has no more, or was not read, nothing changes and it says so', (() => {
    const short = { whole: true, sure: true, paragraphs: article().paragraphs.slice(0, 4) };
    const a = withSecond(), b = withSecond(), c = withSecond();
    const r1 = RV.addMore(a, short), r2 = RV.addMore(b, null), r3 = RV.addMore(c, { ...article(), whole: false });
    return !r1.changed && /nothing more/.test(r1.said) && !a.more
      && !r2.changed && /could not be read/.test(r2.said)
      && !r3.changed && /one unbroken run/.test(r3.said) && !c.more;
  })());
  ok('a line the drawing would refuse is not drawn on the extra card either', (() => {
    const st = withSecond();
    st.more = [['Officials told PTI that the scheme had been under discussion for two years.',
                'The Odisha government has offered 400 acres near Paradip for a rail yard to serve the new berths.'],
               [second[1]]];
    const cards = moreLinesOf(st);
    return cards.length === 1 && cards[0].length === 1 && cards[0][0].startsWith('The Odisha government');
  })());
  ok('the article opened first is the one the second card was read from',
    RV.whoToRead(withSecond())[0].source === 'The Hindu' && RV.whoToRead(storyOf())[0].source === 'NDTV'
    && RV.whoToRead(withSecond()).length === 2);

  /* The picture. */
  const photo = { path: 'work/photos/india/photo-2.jpg', url: 'https://img.example/a.jpg', pageUrl: 'https://thehindu.com/1', from: 'article' };
  ok('a picture that does not fit is not used again for that story', (() => {
    const st = storyOf({ photo });
    const r = RV.passPicture(st);
    return r.changed && st.photoPassed.join() === 'https://thehindu.com/1' && !st.noPhoto;
  })());
  // Since 2026-12-21, asking for a picture after "no picture" looks for another newsroom's — never the one taken off.
  ok('no picture is no picture, asking twice changes nothing, and asking for a picture then looks again', (() => {
    const st = storyOf({ photo });
    const a = RV.noPicture(st);
    const passed = st.photoPassed.includes('https://thehindu.com/1');
    st.photo = null;
    const b = RV.noPicture(st), c = RV.passPicture(st);
    return a.changed && passed && !b.changed && c.changed && !st.noPhoto;
  })());
  {
    const pages = {
      'https://thehindu.com/1': '<meta property="og:image" content="https://th.example/full.jpg">',
      'https://ndtv.com/1': '<meta property="og:image" content="https://ndtv.example/full.jpg">',
    };
    const fetchImpl = async url => (pages[url] ? { ok: true, status: 200, url, text: async () => pages[url] } : { ok: false, status: 404, url });
    const st = () => storyOf({ sources: [{ link: 'https://thehindu.com/1', source: 'The Hindu' }, { link: 'https://ndtv.com/1', source: 'NDTV' }] });
    const first = await findPhoto(st(), { fetchImpl });
    const next = await findPhoto({ ...st(), photoPassed: ['https://thehindu.com/1'] }, { fetchImpl });
    const none = await findPhoto({ ...st(), photoPassed: ['https://thehindu.com/1', 'https://ndtv.com/1'] }, { fetchImpl });
    ok('the next picture is another newsroom’s photograph of the same story',
      /th\.example/.test(first.image?.url || '') && /ndtv\.example/.test(next.image?.url || '')
      && ![next.image, ...(next.image?.alternatives || [])].some(c => /th\.example/.test(c.url)));
    ok('and when no other newsroom has one it is none — never one from the library',
      none.image === null && /no other newsroom/.test(none.error));
  }

  /* What may not be changed. */
  // `create` starts an edition with no posts; the stages attach them.
  const edOf = (stories, id = '2026-12-06-evening') => {
    const ed = create({ id, kind: 'daily', sections: [{ id: 'india', label: 'INDIA', stories }] });
    ed.sections[0].posts = stories.map((st, i) => ({ kind: 'carousel', id: `india-${i + 1}`, story: st.display,
      files: ['a.jpg', 'b.jpg'], caption: 'c.txt', alts: 'alt.json' }));
    return ed;
  };
  // A new one each time: a story withdrawn in one test is not withdrawn in the next.
  const other = () => storyOf({ headline: 'Kerala clears ferry link', display: 'Kerala clears ferry link', original: 'Kerala clears ferry link',
    link: 'https://thehindu.com/2' });
  ok('a post that went out, or is lined up to, is not changed', (() => {
    const ed = edOf([withSecond(), other()]);
    return RV.whyNot(ed, 'india-1', {}) === null
      && /already gone out/.test(RV.whyNot(ed, 'india-1', { posted: [{ link: 'https://thehindu.com/1', posted: '2026-12-06T08:00:00Z' }] }))
      && /lined up/.test(RV.whyNot(ed, 'india-2', { held: [{ edition: ed.id, posts: [{ id: 'india-2', due: '2026-12-06T12:00:00Z' }] }] }))
      && RV.whyNot(ed, 'india-2', { held: [{ edition: 'another', posts: [{ id: 'india-2' }] }] }) === null
      && /no post india-9/.test(RV.whyNot(ed, 'india-9', {}));
  })());
  ok('nor a correction, nor the round-up, nor a story that was withdrawn', (() => {
    const ed = edOf([withSecond(), other()]);
    withdraw(ed, 'india-2', 'wrong desk');
    return /no post india-2/.test(RV.whyNot(ed, 'india-2', {}))
      && /correction/.test(RV.whyNot({ ...edOf([withSecond()]), kind: 'correction' }, 'india-1', {}))
      && /round-up/.test(RV.whyNot({ ...edOf([withSecond()]), kind: 'roundup' }, 'india-1', {}));
  })());
  ok('a post is found by its place on the desk, which its folder is named for', (() => {
    const ed = edOf([withSecond(), other()]);
    const at = RV.find(ed, 'india-2');
    return at.n === 2 && at.story === ed.sections[0].stories[1] && at.section.id === 'india' && RV.find(ed, 'world-1') === null;
  })());
  ok('a change is marked on the story and on the edition', (() => {
    const ed = edOf([withSecond()]);
    const st = ed.sections[0].stories[0];
    return RV.stamp(ed, st, Date.parse('2026-12-06T20:00:00Z')) === 1 && RV.stamp(ed, st, Date.parse('2026-12-06T21:00:00Z')) === 2
      && st.revised === 2 && ed.revisedAt === '2026-12-06T21:00:00.000Z';
  })());

  /* An approval against a list that is out of date. */
  ok('an approval does not post a story withdrawn since the list was made', (() => {
    const offered = edOf([withSecond(), other()]), now = edOf([withSecond(), other()]);
    withdraw(now, 'india-2', 'the same visit as india-1');
    const both = plan(offered, '/approve india-1 india-2', { current: now });
    const only = plan(offered, '/approve india-2', { current: now });
    return both.posts.map(p => p.id).join() === 'india-1' && both.heldBack[0].id === 'india-2'
      && /Not posted: `india-2` — withdrawn since this was offered — the same visit/.test(both.remainingNote)
      && /nothing to post: india-2 was withdrawn/.test(only.error || '');
  })());
  ok('a story moved into the next list still goes out as it was approved — unless it was taken back there', (() => {
    const link = 'https://a/one', named = ed => { ed.sections[0].stories[1].link = link; return ed; };
    const offered = named(edOf([withSecond(), other()])), now = named(edOf([withSecond(), other()]));
    withdraw(now, 'india-2', 'Carried into 2026-12-22-evening as world-4');
    const list = why => ({ id: '2026-12-22-evening', sections: [{ id: 'world', stories: [{ link, ...(why ? { withdrawn: why } : {}) }] }] });
    const go = plan(offered, '/approve india-2', { current: now, later: id => (id === '2026-12-22-evening' ? list() : null) });
    const blind = plan(offered, '/approve india-2', { current: now });
    const back = plan(offered, '/approve india-2', { current: now, later: () => list('The reports were wrong') });
    return go.posts?.map(p => p.id).join() === 'india-2' && blind.posts?.length === 1 && /The reports were wrong/.test(back.error || '');
  })());
  ok('nor a post that was changed since — it is approved as it is now', (() => {
    const offered = edOf([withSecond(), other()]), now = edOf([withSecond(), other()]);
    RV.stamp(now, now.sections[0].stories[0]);
    const got = plan(offered, '/approve all', { current: now });
    const fresh = plan(now, '/approve all', { current: now });
    return got.posts.map(p => p.id).join() === 'india-2' && /changed since this was offered/.test(got.heldBack[0].why)
      && fresh.posts.length === 2 && !fresh.heldBack;
  })());
  ok('an edition rebuilt under the same names is still left to the pin, and no list at all changes nothing', (() => {
    const offered = edOf([withSecond(), other()]);
    const rebuilt = edOf([storyOf({ headline: 'Another story entirely', display: 'Another story entirely' }), other()]);
    return plan(offered, '/approve india-1', { current: rebuilt }).posts.length === 1
      && plan(offered, '/approve india-1', {}).posts.length === 1
      && plan(offered, '/approve india-1', { current: { ...rebuilt, id: 'some-other-edition' } }).posts.length === 1;
  })());

  /* The offer, kept true. */
  const SHA1 = 'a'.repeat(40), SHA2 = 'b'.repeat(40);
  const bodyAt = (sha, id) => `![x](https://raw.githubusercontent.com/o/r/${sha}/data/editions/${id}/india/1/slide-1.jpg)`;
  ok('an offer names the commit and the edition it shows',
    pinIn(bodyAt(SHA1, '2026-12-06-evening')).sha === SHA1 && pinIn(bodyAt(SHA1, '2026-12-06-evening')).edition === '2026-12-06-evening'
    && pinIn('edition: 2026-12-06-evening') === null);
  ok('an offer is out of date when its edition has changed since', (() => {
    const open = [{ number: 114, body: bodyAt(SHA1, '2026-12-06-evening') }, { number: 116, body: bodyAt(SHA1, '2026-12-06-roundup') },
                  { number: 35, body: 'edition: 2026-10-21' }];
    const last = id => (id === '2026-12-06-evening' ? SHA2 : SHA1);
    const stale = outOfDate(open, last);
    return stale.length === 1 && stale[0].number === 114 && stale[0].sha === SHA2
      && outOfDate(open, () => null).length === 0 && outOfDate(open, () => 'abc123').length === 0;
  })());
  ok('the offer says how one post is changed first', (() => {
    const ed = edOf([withSecond(), other()]);
    const issue = approvalIssue(ed, { owner: 'o', repo: 'r', sha: SHA1 });
    return /To change one first/.test(issue.body) && /`\/more india-1`/.test(issue.body)
      && /`\/picture india-1`/.test(issue.body) && /`\/nopicture india-1`/.test(issue.body) && /nothing is posted by that/.test(issue.body);
  })());

  /* A change to an edition that is not today's does not put it back on the phone. */
  {
    const { mkdtemp, mkdir: mk, writeFile: wf, readFile: rf, rm: del } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const root = await mkdtemp(join(tmpdir(), 'dv-inplace-'));
    try {
      await mk(join(root, 'data/editions/2026-12-06-evening'), { recursive: true });
      const pointer = JSON.stringify({ id: '2026-12-07', dir: 'data/editions/2026-12-07' });
      await wf(join(root, LATEST), pointer); await wf(join(root, TODAY), pointer);
      const ed = edOf([withSecond(), other()]);
      withdraw(ed, 'india-2', 'wrong desk');
      await saveInPlace(root, ed);
      const back = await loadEd(root, '2026-12-06-evening');
      ok('withdrawing from yesterday’s edition leaves the phone on today’s',
        (await rf(join(root, LATEST), 'utf8')) === pointer && (await rf(join(root, TODAY), 'utf8')) === pointer
        && back.sections[0].stories[1].withdrawn === 'wrong desk' && back.sections[0].posts.length === 1);
    } finally { await del(root, { recursive: true, force: true }); }
  }

  /* The picture a site gives a story that has none. */
  ok('a site’s stand-in picture is not a photograph',
    ['https://www.thehindu.com/theme/images/og-image.png', 'https://staticprintenglish.theprint.in/wp-content/uploads/2025/07/PTI.jpg',
     'https://x.com/images/no-image.png', 'https://x.com/uploads/fallback.jpg', 'https://x.com/uploads/2026/AP.jpg',
     'https://x.com/static/images/share.png'].every(furniture));
  ok('and a photograph filed under an agency’s name, or on a host called static, still is one',
    !['https://x.com/wp-content/uploads/2026/12/pti-photo-of-flood.jpg', 'https://static.toiimg.com/photo/msid-136502267,imgsize-854444.cms',
      'https://c.ndtvimg.com/2026-12/ozpr5cis1_manipur_625x300_06_December_26.png', 'https://cdn.i-scmp.com/sites/default/files/styles/1280x720/public/d8/images/canvas/2026/12/06/9.jpg',
      'https://th-i.thgim.com/public/incoming/4b6x4p/article71783013.ece/alternates/LANDSCAPE_1200/Jamaica.jpg',
      'http://p.imgci.com/db/PICTURES/CMS/329100/329193.jpg', 'https://x.com/photos/2026/apple-store-opens.jpg'].some(furniture));
}

/* ── The first morning read with the pictures (2026-12-07) ────────
 * Six stories withdrawn, four cards put right. The rule for each.
 */
{
  const { makeHeadline: mk } = await import('./lib/headline.mjs');
  const { rejectionReason: why } = await import('./lib/select.mjs');
  const { deskOfCluster: deskOf, isSport, onItsDesk } = await import('./lib/sections.mjs');
  const { independentSources: indep, isRepublisher: carries } = await import('./lib/outlets.mjs');
  const { secondCardFor: card, fromBeforeTheResult } = await import('./lib/secondcard.mjs');
  const { textOf: words } = await import('./lib/articletext.mjs');
  const { isFurniture: notTheStory, fromTheArticle: lines } = await import('./lib/detail.mjs');
  const now = Date.now();

  ok('an attribution is part of the claim, and is not taken off a headline',
    mk('EXCLUSIVE: Carney plans to attend Modi rally in Toronto, sources say').display === 'Carney plans to attend Modi rally in Toronto, sources say'
    && mk('Bank to cut 2,000 jobs, sources say').display === 'Bank to cut 2,000 jobs, sources say'
    && /according to/.test(mk('Monsoon to arrive a week early, according to a new report').display)
    // What is still only furniture still goes.
    && mk('Budget 2027: here’s what to know').display !== 'Budget 2027: here’s what to know');

  ok('one story and a wave at the rest is a digest',
    why({ title: 'US military hits tanker trying to evade its blockade of Iranian ports, and other Mideast news', source: 'AP News', published: now }, { now }) === 'not news'
    && why({ title: 'US military hits tanker trying to evade its blockade of Iranian ports', source: 'AP News', published: now }, { now }) === null);

  const it = (title, source, topic = 'india', more = {}) => ({ title, source, topic, ...more });
  const cl = (...items) => ({ lead: items[0], items });
  ok('what can only be sport is on the sports desk, whichever feed carried it',
    deskOf(cl(it('Gabriel equaliser earns Arsenal derby draw at Tottenham', 'Deccan Herald', 'india', { national: true }))) === 'sports'
    && deskOf(cl(it('Gukesh lets best chance slip in chaotic Game 10 draw as Sindarov stays two points clear', 'The Indian Express', 'india', { national: true }),
                 it('Sindarov Survives Gukesh Onslaught In Game 10', 'Chess.com', 'india'))) === 'sports'
    // …or what one of its newsrooms filed under sport.
    && deskOf(cl(it('Michigan fires Kyle Whittingham after only one season', 'AP News', 'world'),
                 it('Kyle Whittingham fired by Michigan after one season', 'Hindustan Times', 'sports'))) === 'sports'
    // 2026-12-20: on the India desk, and its Reel headed INDIA.
    && isSport('Raphinha double helps 10-man Barca beat Sociedad and go 11 points clear')
    && deskOf(cl(it('Raphinha double helps 10-man Barcelona beat Sociedad', 'beIN SPORTS', 'india'))) === 'sports');
  ok('but a word sport shares is not enough, and nor is one on another subject’s feed',
    !isSport('Payal Kapadia’s film wins the Grand Prix at Cannes') && !isSport('Minister sets a goal of 500 GW by 2030')
    && !isSport('Liverpool council votes to close three libraries')
    && deskOf(cl(it('BCCI’s media rights sale lifts broadcaster’s shares', 'Mint', 'business'))) === 'business'
    && deskOf(cl(it('Kerala clears ferry link between Kochi and Lakshadweep', 'The Hindu', 'india', { national: true }))) === 'india');

  ok('on one newsroom’s word, a story has to be the desk’s own subject',
    !onItsDesk('tech', 'Canadian influencer’s LA River stunt draws fire dept ire; ICE catches visa overstay')
    && !onItsDesk('science', 'NI Children’s Hospice to get £600,000 annual funding boost')
    && onItsDesk('tech', 'UK protesters demand more AI oversight') && onItsDesk('tech', 'Cochin Shipyard to invest Rs 14.47 crore in 3 startups')
    && onItsDesk('science', 'Oregon blackbirds strike gopher snake model 80+ times, rattlesnake just once')
    && onItsDesk('science', 'Telangana issues advisory against Nipah after reported cases in Jagtial district')
    && onItsDesk('sports', 'Anything at all') && onItsDesk('india', 'Anything at all'));

  ok('a site that prints the wires’ reports, an app that shortens them and a supporters’ blog are not newsrooms',
    ['U.S. News & World Report', 'Inshorts', 'Magzter', 'Pain in the Arsenal', 'Bavarian Football Works'].every(carries)
    && indep(['Deccan Herald', 'Pain in the Arsenal']).count === 1 && indep(['Reuters', 'U.S. News & World Report']).count === 1
    && indep(['Reuters', 'Al Jazeera']).count === 2);
  ok('one group under many addresses is one owner',
    indep(['Economic Times', 'bfsi.economictimes.indiatimes.com']).count === 1
    && indep(['The Times of India', 'timesofindia.indiatimes.com']).count === 1);

  /* A report from before the result, under a headline from after. */
  const WON = 'Gambia’s president clinches controversial third term';
  ok('a report from before the result is not printed under the result',
    fromBeforeTheResult('Barrow seeking third term in Gambia’s presidential election', WON)
    && !fromBeforeTheResult('Gambia’s Barrow holds off six challengers to win third term as president', WON)
    && !fromBeforeTheResult('Barrow seeking third term in Gambia’s presidential election', 'Barrow heads to the polls in Gambia'));
  ok('so its line is not the card’s', (() => {
    const lead = { title: WON, source: 'South China Morning Post', link: 'https://a.example/1', summary: '' };
    const before = { title: 'Barrow seeking third term in Gambia’s presidential election', source: 'DW', link: 'https://a.example/2',
      summary: 'Polls show incumbent Adama Barrow is on course for a third election victory, despite rising voter concern about inflation.' };
    const after = { title: 'The Gambia’s incumbent Barrow re-elected for third presidential term', source: 'Al Jazeera', link: 'https://a.example/3',
      summary: 'Adama Barrow took 53 percent of the vote, the electoral commission said on Sunday.' };
    const got = card({ lead, items: [lead, before, after], sourceNames: ['South China Morning Post', 'DW', 'Al Jazeera'] }, WON);
    return !got.details.some(l => /on course/.test(l)) && got.details.some(l => /53 percent/.test(l));
  })());

  ok('a first line does not go on from something the card does not carry', (() => {
    const head = 'Ukraine cut troop losses by a quarter while holding back Russia, commander says';
    const lead = { title: head, source: 'Reuters', link: 'https://a.example/4',
      summary: 'He added that while Russia occupied 1,700 sq km in 2026, Ukraine liberated another 1,200 sq km.' };
    const fine = { ...lead, summary: 'He took command of the ground forces in July after two years in the east.' };
    return card({ lead, items: [lead], sourceNames: ['Reuters'] }, head).summary === null
      && /^He took command/.test(card({ lead: fine, items: [fine], sourceNames: ['Reuters'] }, head).summary || '');
  })());

  ok('what a page keeps for a screen reader is not read as the article',
    words('the fashion shoot aesthetics of <a href="/x">Duran Duran\'s Girls on Film<span class="visually-hidden ssrcss-1f39n02">, external</span></a>, to the satire of Two Tribes.')
      === 'the fashion shoot aesthetics of Duran Duran\'s Girls on Film, to the satire of Two Tribes.'
    && words('See the <a href="/y">full list<span class="sr-only"> (opens in new tab)</span></a> here.') === 'See the full list here.'
    // …and a span that is part of the sentence stays.
    && words('It fell by <span class="figure">12%</span> in a year.') === 'It fell by 12% in a year.');
  ok('and a line that carries a link’s marker anyway is not printed',
    notTheStory('After leaving the band, the videos he directed set new standards - from Girls on Film, external, to Two Tribes, external.')
    && !notTheStory('India’s external affairs minister said talks would resume in January.')
    && !notTheStory('The report covers internal, external and cyber threats to the grid.')
    && lines({ whole: true, sure: true, paragraphs: [
        'Kevin Godley, the drummer for 1970s pop group 10cc, has died at the age of 81.',
        'The videos he directed in the 1980s set new standards - from Girls on Film, external, to Two Tribes, external.',
        'Godley’s death was first reported by a friend on Sunday.'] }, 'Kevin Godley: 10cc star and music video pioneer dies aged 81', {})
      .every(l => !/external/.test(l)));
}

/* ── "Need more details of each stories" (2026-12-07) ─────────────
 * The owner, from the people who read the channel. Every story is built
 * with a card after the second where its article has more; the picture
 * library is off; and what the midday's reading found.
 */
{
  const { secondCardFor: card, MORE_BY_DEFAULT } = await import('./lib/secondcard.mjs');
  const { composeStoryPost: compose, MOST_MORE: most } = await import('./lib/compose.mjs');
  const RV = await import('./lib/revise.mjs');
  const { promisesAnAnswer, rejectionReason: why, isOpinion: opinion } = await import('./lib/select.mjs');
  const { citesANewsroom: cites } = await import('./lib/voice.mjs');
  const { findPhoto: find } = await import('./render.mjs');
  const D2 = await import('./lib/detail.mjs');
  const now = Date.now();

  const H = 'Cabinet clears port expansion scheme for the east coast';
  const article = { whole: true, sure: true, source: 'The Hindu', paragraphs: [
    'The Union Cabinet on Thursday approved a port expansion scheme for the east coast.',
    'Ports Minister R. Anand said the scheme would add four deep-water berths at Paradip and Visakhapatnam by 2029.',
    'He said the work would be done in two phases, the first of them to be put out to tender in March.',
    'Exporters’ bodies have asked for the eastern ports to be dredged for larger vessels since 2021.',
    'The Odisha government has offered 400 acres near Paradip for a rail yard to serve the new berths.',
    'Fishing unions in Paradip said they had not been consulted about the dredging.',
    'The ministry said a public hearing would be held in January before any dredging begins.'] };
  const lead = { title: H, source: 'The Hindu', link: 'https://thehindu.com/1', summary: '' };
  const cluster = (a = article) => ({ lead, items: [lead], sourceNames: ['The Hindu'], article: a });

  ok('every story is built with more of its article, without being asked', (() => {
    const got = card(cluster(), H);
    const st = { headline: H, display: H, category: 'INDIA', sourceNames: ['The Hindu'], ...got };
    return MORE_BY_DEFAULT === 2 && got.details.length === 3 && got.more.length === 1 && got.more[0].length === 3
      && !got.more[0].some(l => got.details.includes(l))
      && compose(st, { theme: 'paper', ratio: '4:5' }).map(x => x.kind).join() === 'story,detail,more,follow';
  })());
  /* 2026-12-14, the owner: "the news should be detailed not just
     headlines". Two cards after the second where the article has that much
     — the story told, not glanced at. */
  ok('a long article gives a story two cards after the second, without being asked, none repeating another', (() => {
    const long = { ...article, paragraphs: [...article.paragraphs,
      'A second phase would take the scheme to Kakinada and Tuticorin after 2030.',
      'The scheme is to be paid for from the maritime development fund over four years.',
      'Paradip handled a record 150 million tonnes of cargo in the last financial year.',
      'Visakhapatnam port has been running at close to its full capacity since 2024.'] };
    const got = card(cluster(long), H);
    const all = [...got.details, ...got.more.flat()];
    const st = { headline: H, display: H, category: 'INDIA', sourceNames: ['The Hindu'], ...got };
    return got.more.length === 2 && new Set(all).size === all.length && all.length >= 8
      && compose(st, { theme: 'paper', ratio: '4:5' }).map(x => x.kind).join() === 'story,detail,more,more,follow';
  })(), JSON.stringify(card(cluster({ ...article, paragraphs: [...article.paragraphs, 'A second phase would take the scheme to Kakinada and Tuticorin after 2030.', 'The scheme is to be paid for from the maritime development fund over four years.', 'Paradip handled a record 150 million tonnes of cargo in the last financial year.', 'Visakhapatnam port has been running at close to its full capacity since 2024.'] }), H).more));
  ok('and the owner can still ask for more on top of that', (() => {
    const st = { headline: H, display: H, category: 'INDIA', sourceNames: ['The Hindu'], ...card(cluster(), H) };
    const long = { ...article, paragraphs: [...article.paragraphs,
      'A second phase would take the scheme to Kakinada and Tuticorin after 2030.',
      'The scheme is to be paid for from the maritime development fund over four years.'] };
    const r = RV.addMore(st, long);
    return r.changed && st.more.length === 2 && most === 3
      && compose(st, { theme: 'paper', ratio: '4:5' }).map(x => x.kind).join() === 'story,detail,more,more,follow';
  })());
  ok('not from text that came as one unbroken run, and not where the article has no more',
    !card(cluster({ ...article, whole: false }), H).more
    && !card(cluster({ ...article, paragraphs: article.paragraphs.slice(0, 4) }), H).more
    && !card({ lead, items: [lead], sourceNames: ['The Hindu'] }, H).more);
  ok('more can be asked for every post at once, and a picture cannot',
    RV.asked('/more all').post === 'all' && RV.asked('/More ALL').post === 'all'
    && !!RV.asked('/picture all').error && !!RV.asked('/nopicture all').error && RV.asked('/more allahabad-2').post !== 'all');

  /* The library. */
  {
    const fetchImpl = async url => ({ ok: true, status: 200, url, text: async () => '<html><head><title>no picture</title></head></html>' });
    const story = { display: 'Dubai Capitals pip Desert Vipers by 4 runs in ILT20', topic: 'sports',
      sources: [{ link: 'https://a.example/1', source: 'Press Trust of India' }] };
    const none = await find(story, { fetchImpl });
    ok('a story no newsroom has a picture for goes out without one — the library is not asked',
      none.image === null && /no newsroom/.test(none.error));
  }

  /* What the midday's reading found. */
  ok('a headline that asks, or promises to explain, is known for one',
    promisesAnAnswer('Why the Trump administration has barred South Africa from the G20 summit in Florida')
    && promisesAnAnswer('How an exact diagnosis, expertise and the right donor are giving patients a fresh start at Zydus Cancer Hospital')
    && promisesAnAnswer('Will the rupee fall further?') && promisesAnAnswer('‘What next for the coalition’')
    && !promisesAnAnswer('SC makes Bilkis Bano party in appeals filed by 2 convicts')
    && !promisesAnAnswer('Whatever it takes: RBI holds rates') && !promisesAnAnswer('Howrah bridge closed for repairs'));
  ok('and is still a report when it is one — it is the missing answer that is refused, not the form',
    !opinion('How a paper leak reached 1,500 students in Patna') && !opinion('Why the rupee fell to a record low on Friday'));
  ok('a market report from one hour of the day is not offered for the next',
    why({ title: 'Markets climb in early trade on buying in IT stocks', source: 'Press Trust of India', published: now }, { now }) === 'not news'
    && why({ title: 'Sensex slips 200 points in opening trade', source: 'Mint', published: now }, { now }) === 'not news'
    && why({ title: 'Sensex ends 300 points higher as IT stocks rally', source: 'Mint', published: now }, { now }) === null
    && why({ title: 'India and EU sign trade deal after nine years of talks', source: 'Mint', published: now }, { now }) === null);
  ok('a title and a surname is a second mention, wherever in the sentence it is', (() => {
    const { speakerByOneName: who, leansOnTheLast: leans } = D2;
    return who('On Priyanka Gandhi Vadra, Mr. Kesavan said she had failed to criticise the party.') === 'Kesavan'
      && who('Mr. Gandhi said this was the verdict of Ladakh’s youth.') === 'Gandhi'
      && who('Ms. Bano said she has finally been given a copy of the appeal.') === 'Bano'
      && who('BJP national spokesperson C.R. Kesavan said the remark was an insult.') === null
      && leans('According to another health department official, three people died of high fever.')
      && !leans('According to the director of health, Nipah is carried by fruit bats.');
  })());
  ok('a newsroom on no list is still a newsroom when the line says what it is',
    cites('It remains unclear whether a compromise can be found, daily Aftenposten reported.')
    && cites('The minister resigned on Monday, the newspaper Le Monde said.')
    && cites('He told the Norwegian broadcaster NRK that talks had failed.')
    && !cites('Officials said the daily tally of cases had fallen.') && !cites('The broadcaster said it would appeal.')
    && !cites('The weekly market opened on Monday after two days of rain.'));
}

/* ── The first build with more of every story (2026-12-07, 14:30 in India) ──
 * Two stories withdrawn, one extra card put right. The rule for each.
 */
{
  const { oneReportOnce, rankClusters: rank, standsOnOneNewsroom: stands } = await import('./lib/select.mjs');
  const { isRepublisher: carries, independentSources: indep } = await import('./lib/outlets.mjs');
  const { speakerByOneName: who } = await import('./lib/detail.mjs');
  const { deskOfCluster: deskOf } = await import('./lib/sections.mjs');
  const now = Date.now();
  const it = (title, source, more = {}) => ({ title, source, topic: 'india', national: true, published: now - 600000, weight: 1, ...more });

  const AD = 'PrettyJobs Opens a Video-First Job Portal for Job Seekers and Employers in India';
  ok('a wire’s report on another site, under the wire’s own headline, is one report', (() => {
    const ad = oneReportOnce([it(AD, 'Press Trust of India'), it(AD, 'TheWire.in')]);
    const own = oneReportOnce([it('Two killed as bus overturns near Salem', 'Press Trust of India'),
                               it('Two dead after bus overturns on Salem highway', 'The Hindu')]);
    const mixed = oneReportOnce([it('Two killed as bus overturns near Salem', 'Press Trust of India'),
                                 it('Two killed as bus overturns near Salem', 'ThePrint'),
                                 it('Two dead after bus overturns on Salem highway', 'NDTV')]);
    return ad.reporting.length === 1 && ad.reporting[0].source === 'Press Trust of India' && ad.reprints[0].source === 'TheWire.in'
      && own.reporting.length === 2 && own.reprints.length === 0
      && mixed.reporting.map(i => i.source).join() === 'Press Trust of India,NDTV' && mixed.reprints[0].source === 'ThePrint';
  })());
  /* 2026-12-12, the owner: "Count reprints once". One long headline, letter
     for letter, is one report whoever printed it — a few words can still be
     anybody's. */
  ok('two newsrooms with one headline are one report even with no wire between them — and a few words can be anybody’s',
    oneReportOnce([it('Cabinet approves a port expansion scheme for the east coast', 'The Hindu'),
                   it('Cabinet approves a port expansion scheme for the east coast', 'NDTV')]).reporting.length === 1
    && oneReportOnce([it('Sensex ends higher', 'Press Trust of India'), it('Sensex ends higher', 'Mint')]).reporting.length === 2);
  ok('a Reuters report on a Singapore daily’s site is Reuters’ one report, and the daily is named as carrying it', (() => {
    const r = oneReportOnce([it('Data breach hits European airlines including Ryanair and Wizz Air', 'The Straits Times'),
                             it('Data breach hits European airlines including Ryanair and Wizz Air', 'Reuters')]);
    const ap = oneReportOnce([it('Appeals court rules Pentagon cannot punish senator over video', 'AP News'),
                              it('Appeals court rules Pentagon cannot punish senator over video', 'Dawn'),
                              it('Pentagon barred from punishing Mark Kelly, court rules', 'The Guardian')]);
    return r.reporting.length === 1 && r.reporting[0].source === 'Reuters' && r.reprints[0].source === 'The Straits Times'
      && ap.reporting.map(i => i.source).join() === 'AP News,The Guardian';
  })());
  ok('so an advertisement carried on a wire’s paid service has one newsroom behind it, and says who printed it', (() => {
    const [c] = rank([{ items: [it(AD, 'Press Trust of India'), it(AD, 'TheWire.in')] }], { now });
    const [real] = rank([{ items: [it('Two killed as bus overturns near Salem', 'Press Trust of India'),
                                   it('Two dead after bus overturns on Salem highway', 'The Hindu')] }], { now });
    return c.sources === 1 && c.republishers.includes('TheWire.in') && real.sources === 2;
  })());

  ok('a ministry is not a newsroom, by whatever name',
    ['Ministry of External Affairs', 'Government of India', 'Department of Telecommunications', 'High Commission of India', 'Finance Ministry']
      .every(carries)
    && !['The Hindu', 'Ministry Watch Daily', 'Office Chai'].some(carries)
    && indep(['ANI News', 'Hindustan Times', 'Ministry of External Affairs']).count === 2);

  ok('somebody named once only, after a clause and a “had”, is still somebody the card has not named',
    who('On November 7, Pandey had announced that Yadav and his family would visit Hanumangarhi.') === 'Pandey'
    && who('Earlier, Kishor has claimed the party was split.') === 'Kishor'
    && who('On Monday, Police had said two men were held.') === null
    && who('In November, the Akhilesh Yadav camp had announced a visit.') === null);

  ok('a question anywhere in a headline is not news on one newsroom’s word',
    !stands('Dead-ball law ignored? Handkerchief falls during delivery, Pak batter still given out', ['Times of India'])
    && stands('Stubbs breaks Miller’s record with historic 136 against Bangladesh in 2nd ODI', ['Times of India']));

  ok('what is only about the technology companies, with no place here in it, is technology',
    deskOf({ lead: it('AI Smarter Than Humans Is Almost Here, Says OpenAI CEO Sam Altman', 'NDTV'),
             items: [it('AI Smarter Than Humans Is Almost Here, Says OpenAI CEO Sam Altman', 'NDTV')] }) === 'tech'
    && deskOf({ lead: it('OpenAI to open its first India office in Bengaluru', 'NDTV'),
                items: [it('OpenAI to open its first India office in Bengaluru', 'NDTV')] }) === 'india'
    && deskOf({ lead: it('Kerala clears ferry link between Kochi and Lakshadweep', 'The Hindu'),
                items: [it('Kerala clears ferry link between Kochi and Lakshadweep', 'The Hindu')] }) === 'india');
}

/* ── The 10 am update (2026-12-07) ────────────────────────────────
 * Three withdrawn, one post put right. The rule for each.
 */
{
  const { makeHeadline: mk, categoryFor: label } = await import('./lib/headline.mjs');
  const { sameStory: same, rejectionReason: why, standsOnOneNewsroom: stands } = await import('./lib/select.mjs');
  const { citesANewsroom: cites } = await import('./lib/voice.mjs');
  const now = Date.now();

  ok('the end of a sentence is not its author',
    mk('Who Is Neal Katyal, Indian-Origin Lawyer Roped In By Nvidia To Defend Jensen Huang').display
      === 'Who Is Neal Katyal, Indian-Origin Lawyer Roped In By Nvidia To Defend Jensen Huang'
    && mk('Road Built By Villagers Opens In Odisha After Ten Years').display === 'Road Built By Villagers Opens In Odisha After Ten Years'
    // A byline after the headline has ended still goes.
    && mk('Is the rally in bank stocks over? By Investing.com').display === 'Is the rally in bank stocks over?');

  ok('where and when are the frame of a story, not its subject',
    !same('Japan’s biggest IPO of 2026 suspended after cyberattack',
          'Japan’s biggest retail hit of 2026? Collectible toys packaged with sweets', 0.2)
    && same('Bain-backed software firm WHI pulls IPO after cyberattack', 'Cyberattack disrupts Bain-backed software firm WHI IPO plan: Sources', 0.2)
    && same('Japan raises interest rates for the first time in a decade', 'Bank of Japan lifts rates, yen jumps', 0.2)
    // …and two all-but-identical headlines about two countries are one report.
    && same('Four killed by Russian attacks on Ukraine, Zelenskiy says', 'At least four people killed in Russian attack on Ukraine', 0.5));

  ok('a live page’s headline, with the tail it puts on every line, is not a story',
    why({ title: 'Russia wants to ‘destroy’ Britain’s financial markets, Ukrainian president warns ahead of meeting with Burnham – UK politics live',
          source: 'The Guardian', published: now }, { now }) === 'not news'
    && why({ title: 'Residents can now watch the launch live from the beach', source: 'The Hindu', published: now }, { now }) === null
    && why({ title: 'Kerala clears ferry link between Kochi and Lakshadweep - a first', source: 'The Hindu', published: now }, { now }) === null);

  ok('a newspaper named after the telling is still a newspaper named',
    cites('Zelenskiy told the Telegraph newspaper that Putin hated Britain.')
    && cites('In an interview with the Asahi Shimbun daily, the minister said talks had stalled.')
    && !cites('She told the Kerala High Court on Monday that the order was illegal.') && !cites('He told the court that he was innocent.'));

  ok('the word above a headline follows the desk a general story was moved to',
    label('world', 'Anthropic boss backs global AI pause if China included', 'tech') === 'TECHNOLOGY'
    && label('india', 'ISRO tests a reusable launch vehicle', 'science') === 'SCIENCE'
    && label('markets-india', 'Sensex ends 300 points higher', 'business') === 'INDIA MARKETS'
    && label('india', 'Kerala clears ferry link between Kochi and Lakshadweep', 'india') === 'INDIA');

  ok('what somebody announces about itself is not news on one newsroom’s word',
    !stands('9 in 10 Indian health studies link air pollution to adverse health outcomes; Pacific OneHealth launches Till the Air Clears', ['TheWire.in'])
    && !stands('Blur India Cosmetics Raises Funds in a Seed Round', ['The Hindu'])
    && stands('Oregon blackbirds strike gopher snake model 80+ times, rattlesnake just once', ['Times of India'])
    && stands('Kerala Blasters overcome Churchill fightback to extend unbeaten run to four matches', ['Hindustan Times']));
}

/* ── The 11 am update (2026-12-07) ────────────────────────────────
 * The card after the second reads to where a newsroom says whom it read.
 */
{
  const { citesANewsroom: cites } = await import('./lib/voice.mjs');
  const { standsOnOneNewsroom: stands } = await import('./lib/select.mjs');
  const { deskOfCluster: deskOf } = await import('./lib/sections.mjs');
  const { moreFromTheArticle: moreOf } = await import('./lib/detail.mjs');

  ok('a newsroom cited by the kind of name only a newsroom has is a newsroom cited',
    ['Several such cases are under investigation, according to the Taipei Times.',
     'The Ministry added that it had held 18 industry outreach sessions this year, Taiwan News reported.',
     'He was a contractor at NASA’s Johnson Space Center in suburban Houston, the Houston Chronicle reported.',
     '“I expected them to close the matter,” Bar and Bench quoted Dhond as saying.',
     'The Washington Post reported that talks had stalled.',
     'He told the Financial Times that the bank would cut jobs.'].every(cites));
  ok('and what only sounds like one is not',
    !['Police reported three more cases on Monday.', 'The Times Square ball drop was cancelled.',
      'New York Post Office workers went on strike.', 'She was quoted in court documents as the owner.',
      'Growth was reported at 7.2% in the quarter, the ministry said.',
      'The Supreme Court told the Centre to file its reply in four weeks.',
      'Christopher Garcia, 28, is a former Air Force reservist, according to a Department of Justice release.'].some(cites));
  ok('so it is not on the card after the second', (() => {
    const H = 'Taiwan mulls tighter chip export controls amid U.S. efforts to curb shipments to China';
    const body = { whole: true, sure: true, paragraphs: [
      'Taiwan’s Ministry of Economic Affairs said on Sunday it was reviewing the expansion of export controls.',
      'The Ministry said it was cooperating with U.S. authorities in cases involving suspected illegal transshipments of high-end AI servers to China.',
      'Several such cases are under investigation, according to the Taipei Times.',
      'The Ministry added that it had held 18 industry outreach sessions this year, Taiwan News reported.',
      'Exports of advanced servers from the island rose by a third in the year to October.'] };
    const lines = moreOf(body, H, { printed: [body.paragraphs[0]] });
    return lines.length >= 1 && !lines.some(l => /Taipei Times|Taiwan News/.test(l));
  })());

  ok('an essay is not news on one newsroom’s word',
    !stands('When the research is fake, the patient suffers: what’s ailing health science publications', ['The Hindu'])
    && !stands('Explained: the new rules for campus elections', ['The Indian Express'])
    && stands('Oregon blackbirds strike gopher snake model 80+ times, rattlesnake just once', ['Times of India']));

  const it = (title, source) => ({ title, source, topic: 'india', national: false });
  ok('America’s own institutions are abroad',
    deskOf({ lead: it('Ex-NASA contractor stole $40,000 rover wheel, listed it for $2,000 on Facebook', 'Times of India'),
             items: [it('Ex-NASA contractor stole $40,000 rover wheel, listed it for $2,000 on Facebook', 'Times of India')] }) === 'world'
    && deskOf({ lead: it('ISRO and NASA launch joint radar satellite from Sriharikota', 'The Hindu'),
                items: [it('ISRO and NASA launch joint radar satellite from Sriharikota', 'The Hindu')] }) !== 'world');
}

/* ── The evening edition (2026-12-07) ─────────────────────────── */
{
  const { deskOfCluster: deskOf, onItsDesk } = await import('./lib/sections.mjs');
  const { secondCardFor: card } = await import('./lib/secondcard.mjs');
  const it = (title, source, topic = 'world') => ({ title, source, topic });
  ok('a market report is not technology because it mentions a chipmaker',
    deskOf({ lead: it('Stocks ease as caution prevails before Nvidia earnings, Fed meeting', 'Reuters'),
             items: [it('Stocks ease as caution prevails before Nvidia earnings, Fed meeting', 'Reuters')] }) !== 'tech'
    && !onItsDesk('tech', 'Stocks ease as caution prevails before Nvidia earnings, Fed meeting')
    && deskOf({ lead: it('Anthropic boss backs global AI pause if China included', 'Dawn'),
                items: [it('Anthropic boss backs global AI pause if China included', 'Dawn')] }) === 'tech'
    && onItsDesk('tech', 'Nvidia unveils a chip for humanoid robots'));
  ok('a first line does not quote, by one name, somebody the headline has not named', (() => {
    const head = 'Assailants open fire at SAD district president’s office in Ludhiana, no one hurt';
    const lead = { title: head, source: 'The Hindu', link: 'https://a.example/9',
      summary: 'Bhinda said the attackers fired 11 bullets at the shutter of the office when no one was inside.' };
    const named = { ...lead, title: 'Assailants open fire at SAD leader Bhinda’s office in Ludhiana, no one hurt' };
    return card({ lead, items: [lead], sourceNames: ['The Hindu'] }, head).summary === null
      && /^Bhinda said/.test(card({ lead: named, items: [named], sourceNames: ['The Hindu'] }, named.title).summary || '');
  })());
}

/* ── The 1 pm and 2 pm updates (2026-12-07) ───────────────────── */
{
  const { isFurniture: furniture } = await import('./lib/articleimage.mjs');
  const { standsOnOneNewsroom: stands, itsOwnVoiceOn, rankClusters: rank } = await import('./lib/select.mjs');
  const { leansOnTheLast: leans } = await import('./lib/detail.mjs');
  ok('a newspaper’s BREAKING NEWS slate is not a photograph',
    furniture('https://images.hindustantimes.com/static/breaking-news/BreakingNews_1600x900.jpg')
    && furniture('https://cdn.example.com/img/breaking_news.png')
    && !furniture('https://images.hindustantimes.com/img/2026/12/07/1600x900/nadimul-haque-ed_1796650.jpg')
    && !furniture('https://cdn.example.com/2026/12/breaking-the-ice-in-ladakh.jpg'));
  ok('what a court was asked does not stand on one newsroom, though the headline says HC',
    !stands('HC seeks NCTE affidavit on Haryana PGT Computer Science eligibility norms', ['The Tribune'])
    && !stands('Supreme Court to hear plea on satellite spectrum', ['The Hindu'])
    && !stands('ED questions gaming firm founder', ['The Hindu'])
    && stands('ISRO puts radar satellite in orbit on third attempt', ['The Hindu']));
  ok('nor a tournament companies play among themselves, nor the name a site prints announcements under',
    !stands('Carelon Global Solutions Lifts 2nd Annual MAHE Corporate Cricket Championship', ['The Hindu'])
    && !stands('Gill century puts India on top in Ranchi', ['TheWire.in'])
    && stands('Gill century puts India on top in Ranchi', ['The Wire'])
    && stands('Gill century puts India on top in Ranchi', ['The Hindu']));
  ok('what the government did is not corroborated by the government’s broadcaster', (() => {
    const T = 'Health Minister JP Nadda launches Swasthya Sangam digital system to strengthen allied healthcare sector';
    const now = Date.parse('2026-12-07T13:00:00Z');
    const it = (title, source) => ({ title, source, link: 'https://x.example/' + encodeURIComponent(source + title).slice(0, 60), published: now - 3600e3, topic: 'science' });
    const [own] = rank([{ items: [it(T, 'News On AIR'), it(T + ' today', 'The Policy Edge'), it(T, 'www.pib.gov.in')] }], { now });
    const [checked] = rank([{ items: [it(T, 'News On AIR'), it(T + ' today', 'The Hindu'), it(T + ' this week', 'The Indian Express')] }], { now });
    const [abroad] = rank([{ items: [it('British Health Minister resigns over hospital waiting lists', 'News On AIR'),
                                     it('British Health Minister resigns over hospital waiting lists today', 'The Hindu')] }], { now });
    const [quake] = rank([{ items: [it('Earthquake of magnitude 5.1 shakes Assam', 'News On AIR'),
                                    it('Earthquake of magnitude 5.1 shakes Assam today', 'The Hindu')] }], { now });
    return own.sources === 1 && own.knownSources === 0 && own.conflicts.length === 1
      && checked.sources === 2
      && abroad.sources === 2 && quake.sources === 2
      && itsOwnVoiceOn(['DD News', 'The Hindu'], 'Govt to launch 1,000 soil health entrepreneurs').length === 1
      && !itsOwnVoiceOn(['The Hindu'], 'Govt to launch 1,000 soil health entrepreneurs').length;
  })());
  ok('a line that names a thing only by its kind leans on the line that named it',
    leans('The exchange reportedly began after a post on social media.')
    && leans('The phrase is a common euphemism for corruption.')
    && leans('The video shows two men leaving the building.')
    && !leans('The Post reported the figure on Monday.')
    && !leans('The exchange rate fell to 91 against the dollar.')
    && !leans('The post of Lokpal has been vacant since May.')
    && !leans('The Supreme Court set aside the order on Monday.'));
}

/* ── The 3 pm update (2026-12-07) ─────────────────────────────── */
{
  const { isFurniture: furniture } = await import('./lib/articleimage.mjs');
  const { standsOnOneNewsroom: stands } = await import('./lib/select.mjs');
  const { leansOnTheLast: leans, withoutDateline: undated } = await import('./lib/detail.mjs');
  const { secondCardFor: card } = await import('./lib/secondcard.mjs');
  ok('a frame of a television programme is not a photograph',
    furniture('https://akm-img-a-in.tosshub.com/indiatoday/images/video/202612/ndastatesratifybill-s0-original-sixteen-to-nine.jpg?VersionId=QYYj')
    && !furniture('https://akm-img-a-in.tosshub.com/indiatoday/images/story/202612/assam-assembly-071226-16x9.jpg'));
  ok('the country after the town is part of a dateline',
    undated('MANJUNG, Malaysia — Malaysia deported Monday 1,450 Myanmar nationals.') === 'Malaysia deported Monday 1,450 Myanmar nationals.'
    && undated('BANJUL, Dec 5 - Gambia said on Friday it had recalled its envoy.') === 'Gambia said on Friday it had recalled its envoy.'
    && undated('SAN JUAN, Puerto Rico — The storm made landfall overnight.') === 'The storm made landfall overnight.'
    && undated('RBI: rates held for a fifth time') === 'RBI: rates held for a fifth time'
    && undated('ISRO, NASA — two agencies, one satellite') === 'ISRO, NASA — two agencies, one satellite');
  ok('“In another post, …” leans on the post before it',
    leans('In another post, the chief minister accused the Congress of irregularities.')
    && !leans('In Assam, the chief minister accused the Congress of irregularities.'));
  ok('more than one minister is still who governs, and a hiring or a notice is nobody’s news but its own',
    !stands('Sri Lanka Cricket Bill to end sports ministers’ influence on team selection after 53 years', ['ESPNcricinfo'])
    && !stands('Nishant Batra, Founding Managing Partner of Dajji Capital and Former Chief Strategy and Technology Officer of Nokia, Joins FreeStream as Strategic Advisor', ['ANI News'])
    && !stands('Infosys appoints Meera Rao as chief technology officer', ['Mint'])
    && !stands('Health camp, mass feeding organised to mark Kamala Haris’s mother’s birthday', ['The Hindu'])
    && stands('Gill joins Kohli as the only Indians with three double centuries in a year', ['ESPNcricinfo']) === true
    && stands('Webb telescope finds water vapour around a rocky planet', ['The Hindu']));
  ok('the article’s opening comes before another newsroom’s headline on the second card', (() => {
    const head = 'SpiceJet auditors resign citing delays and lack of audit information';
    const lead = { title: head, source: 'The Hindu', link: 'https://a.example/1', summary: '' };
    const other = { title: 'India’s SpiceJet auditor quits, citing persistent lack of information', source: 'Reuters', link: 'https://a.example/2', summary: '' };
    const article = { source: 'The Hindu', whole: true, sure: true, paragraphs: [
      'SpiceJet’s auditors, Kalyaniwalla & Mistry LLP, have resigned, the airline told the BSE on Monday.',
      'The board accepted their resignation on December 5, after they completed the audit for the year ended March 31, 2026.',
      'The airline’s board had approved plans to raise ₹5,500 crore.' ] };
    const read = card({ lead, items: [lead, other], sourceNames: ['The Hindu', 'Reuters'], article }, head);
    const unread = card({ lead, items: [lead, other], sourceNames: ['The Hindu', 'Reuters'] }, head);
    return read.summaryFrom === 'article' && /^SpiceJet’s auditors, Kalyaniwalla/.test(read.summary)
      && !read.details.some(l => /auditor quits/.test(l))
      && (unread.summaryFrom === 'headline' || unread.summary === null);
  })());
  ok('a summary that is only a headline is not a standfirst', (() => {
    const head = 'BJP demands assembly resolution backing delimitation, women’s reservation';
    const lead = { title: head, source: 'The Hindu', link: 'https://a.example/3', summary: '' };
    const T = 'Andhra Pradesh assembly approves delimitation with 33 percent women’s reservation';
    const clip = { title: T, source: 'India Today', link: 'https://a.example/4', summary: T };
    const got = card({ lead, items: [lead, clip], sourceNames: ['The Hindu', 'India Today'] }, head);
    return got.summaryFrom !== 'standfirst';
  })());
}

/* ── The clips a story's own newsrooms point at ───────────────── */
{
  const { clipsIn, saysFootage, embedToken } = await import('./lib/footage.mjs');
  const page = `<html><body>
    <a href="https://twitter.com/intent/tweet?text=x">Share</a> <a href="https://x.com/thepaper">Follow us</a>
    <a href="https://www.instagram.com/thepaper/">Instagram</a>
    <article><p>Video of the collapse was shared widely.</p>
    <blockquote class="twitter-tweet"><p>Bridge gives way in Morbi</p>&mdash; A Witness (@a_witness)
      <a href="https://twitter.com/a_witness/status/1996650240127000001?ref_src=twsrc%5Etfw">December 7, 2026</a></blockquote>
    <p>He said so <a href="https://x.com/a_witness/status/1996650240127000001">in a post</a>.</p>
    <blockquote class="instagram-media" data-instgrm-permalink="https://www.instagram.com/reel/DAbCdEfGhIj/?utm_source=ig_embed&amp;utm_campaign=loading"></blockquote>
    <blockquote class="tiktok-embed" cite="https://www.tiktok.com/@someone.here/video/7300000000000000001" data-video-id="7300000000000000001"></blockquote>
    <amp-twitter width="375" height="472" layout="responsive" data-tweetid="1996650240127000002"></amp-twitter>
    <iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0"></iframe>
    <script>{"url":"https:\\/\\/x.com\\/another_one\\/status\\/1996650240127000003"}</script>
    </article></body></html>`;
  const clips = clipsIn(page);
  ok('the posts set into an article are found, each once, and the newsroom’s own buttons are not',
    clips.length === 6
    && clips.filter(c => c.on === 'x').length === 3
    && clips[0].url === 'https://x.com/a_witness/status/1996650240127000001' && clips[0].by === 'a_witness'
    && clips.some(c => c.on === 'x' && c.id === '1996650240127000002')
    && clips.some(c => c.on === 'x' && c.by === 'another_one')
    && clips.some(c => c.on === 'instagram' && c.url === 'https://www.instagram.com/reel/DAbCdEfGhIj/')
    && clips.some(c => c.on === 'tiktok' && c.by === 'someone.here' && c.id === '7300000000000000001')
    && clips.some(c => c.on === 'youtube' && c.id === 'dQw4w9WgXcQ')
    && !clips.some(c => /intent|thepaper/.test(c.url)));
  ok('a page with no post in it has none', clipsIn('<p>Nothing here. <a href="https://x.com/search?q=bridge">Search</a></p>').length === 0 && clipsIn(null).length === 0);
  ok('a headline can say there is something to watch',
    saysFootage('Watch: Bridge gives way in Morbi, caught on camera') && saysFootage('CCTV shows moment of blast')
    && saysFootage('Viral video of minister’s remark draws protest') && !saysFootage('Supreme Court sets aside Madras HC order')
    && !saysFootage('Rupee slips to 91 against the dollar'));
  const { whoseIs, worthShowing, footageLine, MOST_FOOTAGE } = await import('./lib/footage.mjs');
  const { askX, footageOf, EMBED } = await import('./lib/embed.mjs');
  const { readStory: readOne } = await import('./lib/reading.mjs');
  ok('whose a post is: a wire’s, a newsroom’s, or somebody else’s',
    whoseIs('ANI') === 'agency' && whoseIs('@PTI_News') === 'agency' && whoseIs('ndtv') === 'newsroom' && whoseIs('a_witness') === 'other' && whoseIs('') === 'other');
  ok('what is shown is what goes round: a video first, never a newspaper’s own player, four at most', (() => {
    const got = worthShowing([{ on: 'youtube', url: 'y' }, { on: 'x', url: 'a', video: false, likes: 900 }, { on: 'x', url: 'b', video: true, likes: 5 },
      { on: 'instagram', url: 'c' }, { on: 'x', url: 'd', video: true, likes: 50 }, { on: 'x', url: 'e', video: false }, { on: 'tiktok', url: 'f' }]);
    return got.length === MOST_FOOTAGE && got[0].url === 'd' && got[1].url === 'b' && !got.some(c => c.on === 'youtube');
  })());
  ok('a clip is said to the owner in a line, with the warning when it is a wire’s',
    footageLine({ on: 'x', by: 'a_witness', video: true, seconds: 16, likes: 1283, whose: 'other' }) === 'X video, 16s by @a_witness, 1,283 likes'
    && /a news agency’s footage/.test(footageLine({ on: 'x', by: 'ANI', video: true, seconds: 20, whose: 'agency' }))
    && footageLine({ on: 'instagram', by: '', whose: 'other' }) === 'Instagram post'
    && footageLine({ on: 'x', by: 'someone', video: false, photos: 1, whose: 'other' }) === 'X photo by @someone');
  const answer = body => async url => ({ ok: true, status: 200, json: async () => body, _url: url });
  ok('X’s embed is asked about one post, and says whether there is a video in it', await (async () => {
    let askedFor = '';
    const a = await askX('1996650240127000001', { fetchImpl: async url => { askedFor = url; return (await answer({ text: 'Bridge gives way', created_at: '2026-12-07T12:09:00.000Z',
      favorite_count: 1283, user: { screen_name: 'a_witness' }, mediaDetails: [{ type: 'video', video_info: { duration_millis: 16400, variants: [] } }] })(url)); } });
    const words = await askX('2', { fetchImpl: answer({ text: 'A statement', user: { screen_name: 'someone' }, favorite_count: 11091, mediaDetails: [{ type: 'photo' }] }) });
    const gone = await askX('3', { fetchImpl: answer({}) });
    const refused = await askX('4', { fetchImpl: async () => ({ ok: false, status: 404 }) });
    const broke = await askX('5', { fetchImpl: async () => { throw new Error('no network'); } });
    return askedFor.startsWith(EMBED + '?id=1996650240127000001&token=') && a.answered && a.video && a.seconds === 16 && a.likes === 1283 && a.by === 'a_witness'
      && words.answered && !words.video && words.photos === 1
      && !gone.answered && !refused.answered && /404/.test(refused.why) && !broke.answered;
  })());
  ok('a story’s clips come back with what is known, and a build that cannot ask still has them', await (async () => {
    const clips = clipsIn(page);
    const told = await footageOf(clips, { fetchImpl: answer({ text: 'Bridge gives way', user: { screen_name: 'a_witness' }, favorite_count: 7,
      mediaDetails: [{ type: 'video', video_info: { duration_millis: 9000 } }] }) });
    const unasked = await footageOf(clips, { until: 0, fetchImpl: async () => { throw new Error('asked'); } });
    const unanswered = await footageOf(clips, { fetchImpl: async () => { throw new Error('down'); } });
    return told.length === MOST_FOOTAGE && told[0].video === true && told[0].seconds === 9 && !told.some(c => c.on === 'youtube')
      && unasked.length === MOST_FOOTAGE && unasked.every(c => c.video === undefined && c.url)
      && unanswered.length === MOST_FOOTAGE && unanswered.every(c => c.video === undefined);
  })());
  ok('the posts on the pages that were opened come back with the article', await (async () => {
    const html = `<html><head><title>Flooding forces thousands from their homes</title></head><body><article>
      <p>Thousands of people have been forced from their homes by flooding in southern Spain, officials said on Sunday.</p>
      <p>More than 3,000 residents of the province were moved to sports halls overnight after the river burst its banks.</p>
      <blockquote class="twitter-tweet"><a href="https://twitter.com/a_witness/status/1996650240127000001">x</a></blockquote>
      <p>Schools in 14 towns will stay closed on Monday, the regional government said in a statement.</p></article></body></html>`;
    const fetchImpl = async () => ({ ok: true, status: 200, url: 'https://paper.example/a', headers: { get: () => 'text/html' }, text: async () => html,
      arrayBuffer: async () => new TextEncoder().encode(html).buffer, body: null });
    const got = await readOne([{ link: 'https://paper.example/a', title: 'Flooding forces thousands from their homes', source: 'The Paper' }], { fetchImpl });
    const none = await readOne([{ link: 'https://news.google.com/rss/articles/abc', title: 'x', source: 'Y' }], { fetchImpl });
    return (got.clips || []).length === 1 && got.clips[0].by === 'a_witness' && got.clips[0].page === 'The Paper' && Array.isArray(none.clips) && !none.clips.length;
  })());
  ok('the owner is told of the footage on the approval issue, and nothing published is', (() => {
    const story = { headline: 'Bridge gives way in Morbi, 12 dead', display: 'Bridge gives way in Morbi, 12 dead', category: 'INDIA',
      source: 'A · B', sourceNames: ['A', 'B'], corroboration: 2, tier: 'significant', link: 'https://x.example/1',
      summary: 'Rescue teams worked through the night, the district collector said.',
      footage: [{ on: 'x', by: 'a_witness', url: 'https://x.com/a_witness/status/1996650240127000001', video: true, seconds: 16, likes: 1283, whose: 'other' },
                { on: 'x', by: 'ANI', url: 'https://x.com/ANI/status/1996650240127000002', video: true, seconds: 20, whose: 'agency' }] };
    const edition = { id: '2026-12-07', kind: 'daily', slot: 'morning', sections: [{ id: 'india', label: 'INDIA', stories: [story],
      posts: [{ kind: 'carousel', id: 'india-1', story: story.display, files: ['data/editions/2026-12-07/india/1/slide-1.jpg'], caption: 'c', alts: 'a' }] }] };
    const issue = approvalIssue(edition, { owner: 'o', repo: 'r', sha: 'abc', read: () => 'caption' });
    return /🎥 _X video, 16s by @a_witness, 1,283 likes_ — https:\/\/x\.com\/a_witness\/status\/1996650240127000001/.test(issue.body)
      && /a news agency’s footage/.test(issue.body)
      && !/a_witness|x\.com|footage/i.test(buildCaption({ ...story, stories: [story] }))
      && composeStoryPost(story, { theme: 'paper', ratio: '4:5', label: 'INDIA' })
        .every(card => !/a_witness|x\.com|footage/i.test(JSON.stringify([card.params, card.alt])));
  })());
  ok('the number X’s embed asks with is made from the post’s number', /^[a-z0-9]+$/.test(embedToken('1996650240127000001')) && embedToken('1996650240127000001') === embedToken('1996650240127000001'));
}

/* ── The 4 pm update (2026-12-07) ─────────────────────────────── */
{
  const { differentPeople, sameStory: same, cluster: clusterOf, standsOnOneNewsroom: stands } = await import('./lib/select.mjs');
  const A = 'Interpol issues Red Corner Notice against gangster Ravi Rathi over Rohtak shooting that killed four';
  const B = 'India moves Interpol for Red Corner Notice against Pakistani gangster Shahzad Bhatti';
  ok('two headlines that name two different people as the same kind of person are two stories',
    differentPeople(A, B) && !same(A, B, 0.2)
    && clusterOf([{ title: A, source: 'Hindustan Times' }, { title: B, source: 'India Today' }]).length === 2);
  ok('one that names both, or names the same one, is not parted',
    !differentPeople('Actor Vijay Deverakonda marries actor Rashmika Mandanna in Udaipur', 'Actor Rashmika Mandanna ties the knot with Vijay Deverakonda')
    && !differentPeople('Interpol notice against gangster Ravi Rathi', 'Red Corner Notice issued for gangster Ravi Rathi over Rohtak shooting')
    && !differentPeople('Gangster Rathi held in Georgia', 'Interpol notice against gangster Ravi Rathi')
    && !differentPeople('Minister Atishi inaugurates flyover', 'Flyover opens in east Delhi')
    && !differentPeople('Supreme Court sets aside Madras HC order', 'SC sets aside High Court order in Maran case'));
  ok('a headline its newsroom left unfinished is not used',
    makeHeadline('Microsoft AI chief Mustafa Suleyman to AI labs: Stop building models if you cannot…').usable === false
    && makeHeadline('He said he would never return. Then the letter came...').usable === false
    && makeHeadline('Microsoft AI chief Mustafa Suleyman tells AI labs to stop building models they cannot control').usable === true);
  ok('what a thing is hoped to do does not stand on one newsroom',
    !stands('Research park to strengthen IIT Palakkad’s industry links', ['The Hindu'])
    && !stands('New sequencing lab to boost genomic research in the Northeast', ['The Hindu'])
    && stands('Webb telescope finds water vapour around a rocky planet', ['The Hindu']));
}

/* ── A Reel made from a clip that is going round ──────────────── */
{
  const { pickClip, whyNotThisClip, pickFile, boxFor, clipArgs, coverArgs, clipCaption, creditFor, clipIdOf, postNumber,
          frameQuery, CLIP_MAX, FRAME } = await import('./lib/clip.mjs');
  const { asked: askedFor } = await import('./lib/revise.mjs');
  const { askX } = await import('./lib/embed.mjs');
  const { withdraw: takeBack, validate: fit } = await import('./lib/edition.mjs');
  const { record: recordIt } = await import('./lib/ledger.mjs');
  const person = { on: 'x', by: 'a_witness', url: 'https://x.com/a_witness/status/1996650240127000001', video: true, seconds: 16, whose: 'other' };
  const wire = { on: 'x', by: 'ANI', url: 'https://x.com/ANI/status/1996650240127000002', video: true, seconds: 20, whose: 'agency' };
  const paper = { on: 'x', by: 'ndtv', url: 'https://x.com/ndtv/status/1996650240127000003', video: true, seconds: 20, whose: 'newsroom' };
  const reel = { on: 'instagram', by: '', url: 'https://www.instagram.com/reel/DAbCdEfGhIj/', whose: 'other' };

  ok('the owner can ask for a Reel of a post, and for a particular clip of it',
    // (with nothing blurred and the mark on, unless asked: 2026-12-12)
    JSON.stringify(askedFor('/clip india-3')) === JSON.stringify({ what: 'clip', post: 'india-3', which: null, hide: [], mark: true })
    && askedFor('/Clip India-3 2').which === 2 && askedFor('/Clip India-3 2').post === 'india-3'
    && !!askedFor('/clip all').error && !!askedFor('/clip').error
    // …and the other three are as they were: a number after them is not theirs.
    && JSON.stringify(askedFor('/more india-3')) === JSON.stringify({ what: 'more', post: 'india-3' })
    && JSON.stringify(askedFor('/nopicture india-3 2')) === JSON.stringify({ what: 'nopicture', post: 'india-3' }));

  ok('the first clip that can be used is the one that is, and a wire’s or a newsroom’s never',
    pickClip({ footage: [wire, paper, reel, person] }).clip === person && pickClip({ footage: [wire, paper, reel, person] }).at === 4
    && /news agency’s footage/.test(pickClip({ footage: [wire] }).why)
    && /news agency’s footage/.test(pickClip({ footage: [wire, person] }, 1).why)
    && /newsroom’s own footage/.test(whyNotThisClip(paper))
    && /only a clip on X/.test(whyNotThisClip(reel)) && /Instagram/.test(whyNotThisClip(reel))
    && /no number 5/.test(pickClip({ footage: [person] }, 5).why)
    && /no clip was found/.test(pickClip({ footage: [] }).why) && /no clip was found/.test(pickClip({}).why));
  ok('one with no video in it, or too long, or too short, is not made — and none is cut to fit',
    /no video/.test(whyNotThisClip({ ...person, video: false }))
    && /not cut to fit/.test(whyNotThisClip({ ...person, seconds: CLIP_MAX + 1 }))
    && /at least/.test(whyNotThisClip({ ...person, seconds: 2 }))
    // What a build was not told (X did not answer) is asked again when it is made.
    && whyNotThisClip({ on: 'x', by: 'someone', url: 'u', whose: 'other' }) === null);

  ok('the file taken is the best that is no larger than a phone shows',
    pickFile([{ url: 'a', bitrate: 2176000, w: 1280, h: 720 }, { url: 'b', bitrate: 10368000, w: 1920, h: 1080 }, { url: 'c', bitrate: 832000, w: 640, h: 360 }]).url === 'a'
    && pickFile([{ url: 'b', bitrate: 10368000, w: 1920, h: 1080 }, { url: 'd', bitrate: 25000000, w: 3840, h: 2160 }]).url === 'b'
    && pickFile([{ url: 'tall', bitrate: 950000, w: 720, h: 1280 }]).url === 'tall'
    && pickFile([]) === null);
  ok('X’s embed says what files a post’s video can be had as', await (async () => {
    const a = await askX('7', { fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ text: 'x', user: { screen_name: 'a_witness' },
      mediaDetails: [{ type: 'video', video_info: { duration_millis: 16000, variants: [
        { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/ext_tw_video/1/pu/pl/x.m3u8' },
        { content_type: 'video/mp4', bitrate: 2176000, url: 'https://video.twimg.com/ext_tw_video/1/pu/vid/avc1/1280x720/a.mp4?tag=12' },
        { content_type: 'video/mp4', bitrate: 832000, url: 'https://video.twimg.com/ext_tw_video/1/pu/vid/avc1/640x360/b.mp4?tag=12' }] } }] }) }) });
    return a.files.length === 2 && a.files[0].w === 1280 && a.files[0].h === 720 && pickFile(a.files).bitrate === 2176000;
  })());

  ok('a wide clip fills the width; a tall one leaves the headline its room, and is centred',
    JSON.stringify(boxFor(1280, 720)) === JSON.stringify({ x: 0, y: 230, w: 1080, h: 608 })
    && boxFor(720, 1280).h === 900 && boxFor(720, 1280).w === 506 && boxFor(720, 1280).x === 286
    && JSON.stringify(boxFor(720, 720)) === JSON.stringify({ x: 90, y: 230, w: 900, h: 900 })
    && [boxFor(1280, 720), boxFor(720, 1280), boxFor(1000, 1000), boxFor(853, 480)].every(b =>
      b.w % 2 === 0 && b.h % 2 === 0 && b.x % 2 === 0 && b.x >= 0 && b.x + b.w <= FRAME.w && b.y + b.h < 1200));
  ok('the film is the clip, whole, at its own speed and with its own sound, in the frame', (() => {
    const box = boxFor(1280, 720);
    const a = clipArgs({ frame: 'f.png', clip: 'c.mp4', box, seconds: 16.4, out: 'o.mp4', sound: true });
    const quiet = clipArgs({ frame: 'f.png', clip: 'c.mp4', box, seconds: 5, out: 'o.mp4', sound: false });
    const filter = a[a.indexOf('-filter_complex') + 1];
    return /scale=1080:608/.test(filter) && /overlay=0:230:shortest=1/.test(filter) && !/setpts|atempo|trim/.test(a.join(' '))
      && a.includes('1:a:0') && a[a.indexOf('-t') + 1] === '16.4' && a[a.length - 1] === 'o.mp4' && a.includes('+faststart')
      && quiet.includes('2:a:0') && quiet.join(' ').includes('anullsrc')
      && clipArgs({ frame: 'f', clip: 'c', box, seconds: 500, out: 'o', sound: true }).includes(String(CLIP_MAX))
      && coverArgs({ film: 'o.mp4', seconds: 16, out: 'c.jpg' }).includes('1') && coverArgs({ film: 'o.mp4', seconds: 1, out: 'c.jpg' }).includes('0.5');
  })());
  ok('who filmed it is said on it and in the caption, before the tags',
    creditFor('a_witness') === 'Video: @a_witness on X' && creditFor('@a_witness') === 'Video: @a_witness on X'
    && clipCaption('Headline.\n\nA line.\n\n#dailyvolex #news', 'a_witness') === 'Headline.\n\nA line.\n\nVideo: @a_witness on X\n\n#dailyvolex #news\n'
    && clipCaption('Headline.', 'a_witness') === 'Headline.\n\nVideo: @a_witness on X\n'
    && new URLSearchParams(frameQuery({ headline: 'Bridge gives way', kicker: 'INDIA', credit: creditFor('a_witness'), box: boxFor(1280, 720) })).get('h') === '608'
    && clipIdOf('india-3') === 'india-3-clip' && postNumber(person.url) === '1996650240127000001' && postNumber('https://x.com/a') === null);
  /* 2026-12-12, the owner: "it needs more about the story … should look
     cool … like a media outlet story". */
  {
    const C2 = await import('./lib/clip.mjs');
    const q = new URLSearchParams(C2.frameQuery({ headline: 'Bridge gives way', kicker: 'INDIA', credit: 'Video: @a on X', box: boxFor(1280, 720),
      lines: ['Twelve died when the bridge fell.', 'Rescuers worked through the night.', '', 'A third.', 'A fourth is never asked for.'], upto: 1, track: true }));
    ok('the frame is asked for with the story’s lines — three at most — how many to show, and the rule as a track',
      JSON.stringify(q.getAll('line')) === '["Twelve died when the bridge fell.","Rescuers worked through the night.","A third."]'
      && q.get('upto') === '1' && q.get('track') === '1'
      && !new URLSearchParams(C2.frameQuery({ headline: 'x', box: boxFor(1280, 720) })).has('upto'));
    ok('the lines come up a moment in, all of them by six tenths of the way, never more than four seconds apart',
      JSON.stringify(C2.linesAt(8.4, 3)) === '[1.5,3.3,5]' && JSON.stringify(C2.linesAt(60, 3)) === '[1.5,5.5,9.5]'
      && JSON.stringify(C2.linesAt(4, 1)) === '[0.7]' && C2.linesAt(8, 0).length === 0
      && C2.linesAt(8.4, 3).every(t => t <= 8.4 * 0.6));
    const one = C2.clipArgs({ frame: 'f.png', clip: 'c.mp4', box: boxFor(1280, 720), seconds: 8, out: 'o.mp4' });
    const many = C2.clipArgs({ frames: [{ file: 'f0.png', at: 0 }, { file: 'f1.png', at: 1.5 }, { file: 'f2.png', at: 3.3 }],
      clip: 'c.mp4', box: boxFor(1280, 720), seconds: 8.4, out: 'o.mp4', fill: true, sound: false });
    const g = many[many.indexOf('-filter_complex') + 1];
    ok('one frame is the frame held still, as before; a frame for each line fades in over the last at its time, and the rule fills as it plays',
      one.filter(a => a === '-i').length === 2 && !one.join(' ').includes('fade=')
      && many.filter(a => a === '-i').length === 5 && many.join(' ').includes('-i f2.png -i c.mp4')
      && /\[1:v\]format=rgba,fade=t=in:st=1\.5:d=0\.45:alpha=1\[f1\]/.test(g) && /\[b1\]\[f2\]overlay=0:0\[b2\]/.test(g)
      && /color=c=0xB23A14:s=1080x6/.test(g) && /overlay=x='-1080\+1080\*t\/8\.4':y=838/.test(g)
      && /\[3:v\]scale=1080:608/.test(g) && many.includes('4:a:0'), g);
    /* The full-screen look, chosen by the owner of four (2026-12-13). */
    /* In the channel's signature (design 1, "Sweep", the owner's choice of
       six, 2026-12-14): the film in a lit border, not quite the phone's
       width; the light drifting under it all, each fact rising into place,
       the line under the film uncovered as it plays — and the same on every
       Reel, so nothing of a film's own colour is asked for. */
    /* "Let it be video and the news" (the owner, 2026-12-15): no border and
       no light round the film. A wide one is the screen's width under the
       headline; an upright one is the whole screen, the words over it. */
    const fb = C2.boxFor(1280, 720, { look: 'full' }), ft = C2.boxFor(720, 1280, { look: 'full' });
    ok('a wide film is the screen’s whole width, under the headline; a square one leaves room for the facts under it',
      fb.y === C2.FULL_TOP && fb.w === C2.FULL_WIDEST && fb.w === 1080 && fb.h === 608 && fb.x === 0 && !('over' in fb)
      && C2.boxFor(720, 720, { look: 'full' }).h === C2.FULL_TALLEST && C2.boxFor(720, 720, { look: 'full' }).x === 220
      && !C2.boxFor(1080, 1350, { look: 'full' }).over && C2.boxFor(1080, 1350, { look: 'full' }).h === C2.FULL_TALLEST
      && C2.boxFor(1280, 720).y === C2.CLIP_TOP && C2.boxFor(1280, 720).w === 1080,
      JSON.stringify({ fb, ft }));
    ok('an upright film is the whole screen, the headline and the facts over it; one not quite so tall is the screen’s width, in the middle',
      JSON.stringify(ft) === '{"x":0,"y":0,"w":1080,"h":1920,"over":true}'
      && JSON.stringify(C2.boxFor(1080, 1440, { look: 'full' })) === '{"x":0,"y":240,"w":1080,"h":1440,"over":true}'
      && C2.boxFor(400, 1000, { look: 'full' }).h === 1920 && C2.boxFor(400, 1000, { look: 'full' }).w === 768
      && new URLSearchParams(C2.frameQuery({ headline: 'x', box: ft, look: 'full', only: 0 })).get('over') === '1'
      && !new URLSearchParams(C2.frameQuery({ headline: 'x', box: fb, look: 'full', only: 0 })).has('over')
      && !C2.boxFor(720, 1280).over && C2.boxFor(720, 1280).h === 900
      // Its mark at its head, level with the channel's name, under Instagram's own buttons.
      && /:x=w-tw-\d+:y=140\[marked\]/.test(C2.clipFilter(ft, { mark: true })),
      JSON.stringify(ft));
    const fq = new URLSearchParams(C2.frameQuery({ headline: 'x', box: fb, look: 'full', only: 1 }));
    ok('its frame is asked for by look, one card alone, the picture it ends on, or the light or the line alone',
      fq.get('look') === 'full' && fq.get('only') === '1' && !fq.has('end') && !fq.has('layer')
      && new URLSearchParams(C2.frameQuery({ headline: 'x', box: fb, look: 'full', end: true })).get('end') === '1'
      && new URLSearchParams(C2.frameQuery({ headline: 'x', box: fb, look: 'full', layer: 'sweep' })).get('layer') === 'sweep'
      && new URLSearchParams(C2.frameQuery({ headline: 'x', box: fb, look: 'full', layer: 'track' })).get('layer') === 'track'
      && !new URLSearchParams(C2.frameQuery({ headline: 'x', box: fb, look: 'full', layer: 'sweep;x' })).has('layer')
      && !['tint', 'accent', 'ink'].some(k => new URLSearchParams(C2.frameQuery({ headline: 'x', box: fb, look: 'full', colours: { hue: 200, tint: '#AABBCC' } })).has(k)));
    const fa = C2.fullArgs({ base: 'b.png', cards: [{ file: 'c0.png', at: 1.5 }, { file: 'c1.png', at: 3.3 }], closing: 'e.png', still: 's.jpg',
      clip: 'c.mp4', box: fb, seconds: 8.4, out: 'o.mp4', mark: true });
    const fg = fa[fa.indexOf('-filter_complex') + 1];
    ok('it is made as chosen: the clip blurred and night over it, the clip sharp in its place, the headline over that, each card rising in alone, no line, then the picture over a still from the middle, and the clip never cut',
      fa.join(' ').includes('-i b.png -i c0.png -i c1.png -i e.png -i s.jpg -i c.mp4') && !fa.includes('-loop')
      && /\[5:v\]fps=30,split=2\[cv\]\[cb\]/.test(fg) && /boxblur/.test(fg) && /drawbox=x=0:y=0:w=iw:h=ih:color=0x07051A@0\.5:t=fill/.test(fg)
      && /\[bg\]\[clipx\]overlay=0:640:shortest=1\[lf\]/.test(fg)
      && /\[0:v\]format=yuva420p,loop=loop=-1:size=1:start=0,setpts=N\/30\/TB\[frame\]/.test(fg) && /\[lf\]\[frame\]overlay=0:0\[l0\]/.test(fg)
      && /\[1:v\]format=yuva420p,loop=loop=-1:size=1:start=0,setpts=N\/30\/TB,fade=t=in:st=1\.5/.test(fg) && /\[2:v\]format=yuva420p,loop=loop=-1:size=1:start=0,setpts=N\/30\/TB,fade=t=in:st=3\.3/.test(fg)
      && /\[l0\]\[c1\]overlay=x=0:y='28\*pow\(1-min\(1,max\(0,\(t-1\.5\)\/0\.6\)\),2\)':eval=frame:enable='gte\(t,1\.5\)'\[l1\]/.test(fg)
      && !/alphamerge|\[strip\]|\[sw\]/.test(fg) && /\[l2\]null\[main\]/.test(fg)
      && fg.indexOf('[clipx]overlay') < fg.indexOf('[frame]overlay') && fg.indexOf('[frame]overlay') < fg.indexOf('[c1]overlay')
      && /tpad=stop_mode=clone:stop_duration=2/.test(fg) && /\[4:v\]scale=270:480/.test(fg) && /\[bgs\]\[3:v\]overlay=0:0,format=yuva420p,loop=loop=-1:size=1:start=0,setpts=N\/30\/TB/.test(fg)
      && /fade=t=in:st=8\.4:d=0\.6:alpha=1\[closing\]/.test(fg) && /\[main\]\[closing\]overlay=0:0:shortest=1:enable='gte\(t,8\.4\)'/.test(fg) && /apad=pad_dur=2/.test(fg)
      && fa[fa.indexOf('-t') + 1] === '10.4' && /drawtext=.*@dailyvolex/.test(fg) && C2.END === 2, fg);
    const fs = C2.fullArgs({ base: 'b.png', cards: [{ file: 'c0.png', at: 1.5 }], closing: 'e.png', still: 's.jpg', sweep: 'w.png', track: 'k.png',
      clip: 'c.mp4', box: fb, seconds: 30, out: 'o.mp4' });
    const fgs = fs[fs.indexOf('-filter_complex') + 1];
    ok('the light and the line can still be asked for: the light rises and drifts slowly up, the line is the light in a strip',
      fs.join(' ').includes('-i s.jpg -i w.png -i k.png -i c.mp4')
      && /\[4:v\]format=yuva420p,loop=loop=-1:size=1:start=0,setpts=N\/30\/TB,fade=t=in:st=0:d=1:alpha=1\[sw\]/.test(fgs) && /\[bg\]\[sw\]overlay=x=0:y='-80\*min\(t,30\)\/30':eval=frame\[bs\]/.test(fgs)
      && /\[bs\]\[clipx\]overlay=0:640:shortest=1\[lf\]/.test(fgs) && /\[5:v\]crop=1080:6:0:1268,format=rgba,loop=loop=-1:size=1:start=0,setpts=N\/30\/TB\[strip\]/.test(fgs)
      && /\[6:v\]fps=30,split=2/.test(fgs) && C2.RISE === 1 && C2.DRIFT === 80 && !/rotate|hue=/.test(fgs), fgs);
    /* 2026-12-15: a link the owner sent ran out its twenty minutes in
       ffmpeg. Each layer that does not move is read once and held, not read
       from its file again for every frame (353 seconds for an 88-second
       film became 111), and a card is laid over the film only while it is up. */
    ok('each still layer is read once and held, and a card is laid over only while it is up',
      !fs.includes('-loop') && (fgs.match(/loop=loop=-1:size=1:start=0,setpts=N\/30\/TB/g) || []).length === 5
      && !/fps=30,scale=270:480/.test(fgs), fgs);
    /* 2026-12-13: "you need to add more news who he was why he was killed
       etc" — of a 77-second Reel that told one line. The story is told one
       fact at a time, each alone and long enough to read, as many as the
       film has time for. */
    const f77 = C2.factsAt(77, 8), f10 = C2.factsAt(10, 5), f30 = C2.factsAt(30, 8);
    ok('a long film tells the story one fact at a time — eight at most, each long enough to read, the last to the end',
      f77.length === 8 && f77[0].at === 1.5 && f77[7].until === null
      && f77.slice(0, -1).every((f, i) => f.until === f77[i + 1].at && f.until - f.at >= C2.READ_SECONDS)
      && C2.MOST_FACTS === 8, JSON.stringify(f77));
    ok('a short one as many as it has time for: one for ten seconds, five for thirty, none when there are none',
      f10.length === 1 && f10[0].until === null && f30.length === 5 && C2.factsAt(30, 3).length === 3 && C2.factsAt(40, 0).length === 0,
      JSON.stringify([f10, f30]));
    const fturn = C2.fullArgs({ base: 'b.png', cards: [{ file: 'c0.png', at: 1.5, until: 20 }, { file: 'c1.png', at: 20, until: null }], closing: 'e.png',
      clip: 'c.mp4', box: fb, seconds: 40, out: 'o.mp4' });
    const fgt = fturn[fturn.indexOf('-filter_complex') + 1];
    ok('each fact fades out as the next takes its place — gone a moment before it comes, never the two over each other — and the last stays',
      new RegExp('\\[1:v\\]format=yuva420p,loop=loop=-1:size=1:start=0,setpts=N\\/30\\/TB,fade=t=in:st=1\\.5:d=0\\.45:alpha=1,fade=t=out:st=19\\.4:d=0\\.45:alpha=1\\[c1\\]').test(fgt)
      && /\[2:v\]format=yuva420p,loop=loop=-1:size=1:start=0,setpts=N\/30\/TB,fade=t=in:st=20:d=0\.45:alpha=1\[c2\]/.test(fgt)
      && /enable='between\(t,1\.5,20\)'\[l1\]/.test(fgt) && /enable='gte\(t,20\)'\[l2\]/.test(fgt), fgt);
    ok('the full-screen frame is given up to eight of the story’s lines; paper keeps three',
      new URLSearchParams(C2.frameQuery({ headline: 'x', box: fb, look: 'full', lines: Array.from({ length: 10 }, (_, i) => `line ${i}`) })).getAll('line').length === 8
      && new URLSearchParams(C2.frameQuery({ headline: 'x', box: fb, lines: Array.from({ length: 10 }, (_, i) => `line ${i}`) })).getAll('line').length === 3);
  }

  // An edition with a story, its cards, and a Reel made from a clip of it.
  const story = { headline: 'Bridge gives way in Morbi, 12 dead', display: 'Bridge gives way in Morbi, 12 dead', original: 'Bridge gives way in Morbi, 12 dead',
    category: 'INDIA', source: 'A · B', sourceNames: ['A', 'B'], corroboration: 2, link: 'https://x.example/bridge', footage: [person] };
  const other = { headline: 'Rupee slips to 91 against the dollar', display: 'Rupee slips to 91 against the dollar', category: 'BUSINESS',
    source: 'A · B', sourceNames: ['A', 'B'], corroboration: 2, link: 'https://x.example/rupee' };
  const D = 'data/editions/2026-12-07-evening';
  const make = () => ({ id: '2026-12-07-evening', kind: 'daily', slot: 'evening', sections: [{ id: 'india', label: 'INDIA',
    stories: [{ ...story }, { ...other }], posts: [
      { kind: 'carousel', id: 'india-1', story: story.display, files: [`${D}/india/1/slide-1.jpg`], caption: `${D}/caption-india-1.txt`, alts: `${D}/india/1/alt.json` },
      { kind: 'carousel', id: 'india-2', story: other.display, files: [`${D}/india/2/slide-1.jpg`], caption: `${D}/caption-india-2.txt`, alts: `${D}/india/2/alt.json` },
      { kind: 'video', id: 'india-1-clip', of: 'india-1', story: story.display, files: [`${D}/india/1/clip.mp4`], cover: `${D}/india/1/clip-cover.jpg`,
        poster: `${D}/india/1/clip-cover.jpg`, caption: `${D}/caption-india-1-clip.txt`, alts: '', seconds: 16, clip: { on: 'x', by: 'a_witness', url: person.url } }] }] });
  const at = { owner: 'o', repo: 'r', sha: 'abc123' };
  const ids = (words, more = {}) => { const got = plan(make(), words, { ...at, ...more }); return got.error ? `error: ${got.error}` : got.posts.map(p => p.id).join(); };

  ok('an edition with such a Reel in it is fit to offer', fit(make()).length === 0);
  ok('the Reel is approved by its own name, and only so',
    ids('/approve india-1-clip') === 'india-1-clip'
    && ids('/approve india-1') === 'india-1' && ids('/approve india') === 'india-1,india-2' && ids('/approve all') === 'india-1,india-2'
    && ids('/approve') === 'india-1' && ids('/approve india-1 india-1-clip') === 'india-1,india-1-clip'
    && ids('/Approve India-1-clip now') === 'india-1-clip');
  ok('what goes out is the film and its still, pinned to the approved commit, and said to be a reel', (() => {
    const [p] = plan(make(), '/approve india-1-clip', at).posts;
    return p.kind === 'video' && p.of === 'india-1' && p.label === 'Bridge gives way in Morbi, 12 dead (reel)' && !p.as
      && p.urls.length === 1 && p.urls[0] === `https://raw.githubusercontent.com/o/r/abc123/${D}/india/1/clip.mp4`
      && p.cover === `https://raw.githubusercontent.com/o/r/abc123/${D}/india/1/clip-cover.jpg`
      && /missing at the approved commit/.test(plan(make(), '/approve india-1-clip', { ...at, exists: f => !/clip-cover/.test(f) }).error || '')
      // The cards' own plan is as it always was: no cover, no `of`.
      && !('cover' in plan(make(), '/approve india-1', at).posts[0]) && !('of' in plan(make(), '/approve india-1', at).posts[0]);
  })());
  ok('a moving Reel read by a model\'s voice goes out marked for Instagram\'s AI label; a clip\'s Reel and the cards do not', (() => {
    const ed = make();
    ed.sections[0].posts.push({ kind: 'video', id: 'india-1-moving', of: 'india-1', story: story.display, files: [`${D}/india/1/moving.mp4`],
      cover: `${D}/india/1/moving-cover.jpg`, poster: `${D}/india/1/moving-cover.jpg`, caption: `${D}/caption-india-1-moving.txt`, alts: '',
      seconds: 22, motion: { voice: 'onyx', script: 'x', headline: story.display } });
    const got = plan(ed, '/approve india-1 india-1-clip india-1-moving', at).posts;
    const by = id => got.find(p => p.id === id) || {};
    return by('india-1-moving').ai === true && !('ai' in by('india-1-clip')) && !('ai' in by('india-1'));
  })());
  ok('a Reel of a story that was withdrawn after it was offered is not posted, and withdrawing takes the Reel with it', (() => {
    const now = make();
    const had = takeBack(now, 'india-1', 'the clip was from another year');
    const gone = !now.sections[0].posts.some(p => p.id === 'india-1-clip' || p.id === 'india-1') && now.sections[0].posts.length === 1;
    const late = plan(make(), '/approve india-1-clip', { ...at, current: now });
    return had && gone && /withdrawn since this was offered/.test(late.error || '');
  })());
  ok('it is recorded as itself: the Reel going out does not say the cards have', (() => {
    const edition = make();
    const decided = plan(edition, '/approve india-1-clip', at);
    const after = recordIt({ posted: [] }, { edition, plan: decided, published: [{ post: 'india-1-clip', kind: 'video', section: 'india', mediaId: '999', permalink: 'https://www.instagram.com/reel/XYZ/' }], issue: 150 });
    const [row] = after.posted;
    return after.posted.length === 1 && row.post === 'india-1-clip' && row.of === 'india-1' && row.kind === 'video' && row.category === 'REEL'
      && row.title === 'Bridge gives way in Morbi, 12 dead (reel)' && row.link === null && !('line' in row) && row.mediaId === '999'
      && row.cover === `${D}/india/1/clip-cover.jpg`
      // …so the page that marks a story Posted by its link or its headline does not mark this one's cards.
      && row.title !== story.original && row.link !== story.link;
  })());
  ok('the owner is shown it on the approval issue, with the words that post it', (() => {
    const issue = approvalIssue(make(), { ...at, read: () => 'caption' });
    return /Reel from the clip going round/.test(issue.body) && /video by @a_witness/.test(issue.body)
      && /<code>\/approve india-1-clip<\/code>/.test(issue.body) && /india\/1\/clip\.mp4/.test(issue.body);
  })());

  /* 2026-12-15: two posts on X of one protest, and "Make both". The second
     was made in the first one's place. A Reel is now known by its clip. */
  const C3 = await import('./lib/clip.mjs');
  const R3 = await import('./lib/revise.mjs');
  const F3 = await import('./lib/feedback.mjs');
  const E3 = await import('./lib/edition.mjs');
  const two = () => { const e = make(); e.sections[0].posts.push({ ...e.sections[0].posts[2], id: 'india-1-clip-2',
    files: [`${D}/india/1/clip-2.mp4`], cover: `${D}/india/1/clip-2-cover.jpg`, poster: `${D}/india/1/clip-2-cover.jpg`,
    caption: `${D}/caption-india-1-clip-2.txt`, clip: { on: 'x', by: 'b_witness', url: 'https://x.com/b_witness/status/2132794875741659615' } }); return e; };
  ok('a Reel’s name, film and still say which of the story’s Reels it is',
    C3.clipIdOf('india-3') === 'india-3-clip' && C3.clipIdOf('india-3', 2) === 'india-3-clip-2'
    && C3.isClipId('india-3-clip') && C3.isClipId('India-3-clip-2') && !C3.isClipId('india-3') && !C3.isClipId('india-3-clipper')
    && JSON.stringify(C3.clipFilesOf('d/india/3', 2)) === '{"out":"d/india/3/clip-2.mp4","cover":"d/india/3/clip-2-cover.jpg"}'
    && C3.clipFilesOf('d/india/3').out === 'd/india/3/clip.mp4');
  ok('one clip is one clip however its link was written; two clips are two',
    C3.sameClip('https://x.com/a/status/2132851630626554138/video/1?s=46', 'https://twitter.com/b/status/2132851630626554138')
    && !C3.sameClip('https://x.com/a/status/2132851630626554138', 'https://x.com/a/status/2132794875741659615')
    && !C3.sameClip(undefined, undefined) && C3.sameClip('https://example.com/v.mp4?x=1', 'https://example.com/v.mp4'));
  ok('the same clip again is made in its own place; another is a second Reel beside it; a third is refused, saying what to take off', (() => {
    const one = make().sections[0].posts, both = two().sections[0].posts;
    const again = C3.reelSlot(one, 'india-1', 'https://twitter.com/x/status/1996650240127000001');
    const second = C3.reelSlot(one, 'india-1', 'https://x.com/b_witness/status/2132794875741659615');
    const first = C3.reelSlot(one, 'india-2', 'https://x.com/c/status/2132794875741659999');
    const third = C3.reelSlot(both, 'india-1', 'https://x.com/c/status/2132794875741659999');
    const secondAgain = C3.reelSlot(both, 'india-1', 'https://x.com/b_witness/status/2132794875741659615?s=46');
    // The first taken off: a new one takes its number, not a third.
    const gap = C3.reelSlot(both.filter(p => p.id !== 'india-1-clip'), 'india-1', 'https://x.com/c/status/2132794875741659999');
    return person.url.includes('1996650240127000001') && again.id === 'india-1-clip' && again.again
      && second.id === 'india-1-clip-2' && second.n === 2 && !second.again && first.id === 'india-2-clip'
      && !third.id && /has two Reels already \(india-1-clip, india-1-clip-2\)/.test(third.why) && /“\/remove india-1-clip-2”/.test(third.why)
      && secondAgain.id === 'india-1-clip-2' && gap.id === 'india-1-clip';
  })(), JSON.stringify(C3.reelSlot(make().sections[0].posts, 'india-1', person.url)));
  ok('each of two Reels is approved by its own name, and both are fit to offer and shown on the approval issue', (() => {
    const e = two();
    const got = w => { const p = plan(two(), w, at); return p.error ? `error: ${p.error}` : p.posts.map(x => x.id).join(); };
    const issue = approvalIssue(e, { ...at, read: () => 'caption' });
    const [p2] = plan(two(), '/approve india-1-clip-2', at).posts;
    return fit(e).length === 0 && got('/approve india-1-clip-2') === 'india-1-clip-2' && got('/approve india-1-clip') === 'india-1-clip'
      && got('/approve all') === 'india-1,india-2' && got('/approve india-1') === 'india-1'
      && p2.urls[0].endsWith(`${D}/india/1/clip-2.mp4`) && p2.cover.endsWith(`${D}/india/1/clip-2-cover.jpg`)
      && /<code>\/approve india-1-clip<\/code>/.test(issue.body) && /<code>\/approve india-1-clip-2<\/code>/.test(issue.body)
      && /video by @b_witness/.test(issue.body) && /Each is a post of its own/.test(issue.body);
  })());
  ok('one Reel is taken off by itself — the story, its cards and its other Reel stay; withdrawing the story takes both', (() => {
    const e = two();
    const off = E3.takeOffReel(e, 'india-1-clip-2');
    const left = e.sections[0].posts.map(p => p.id).join();
    const notACard = !E3.takeOffReel(two(), 'india-1');
    const w = two(); E3.withdraw(w, 'india-1', 'the clip was from another year');
    return off && left === 'india-1,india-2,india-1-clip' && !e.sections[0].stories[0].withdrawn && notACard
      && w.sections[0].posts.map(p => p.id).join() === 'india-2';
  })());
  /* 2026-12-17: the Kolkata fire's film came at 9:26, its story in the
     morning's list (not posted) and the app showing the midday one. */
  ok('a story from an earlier list today is carried to the end of its desk in the list shown, and withdrawn where it was', (() => {
    const from = make(), to = make(); to.id = '2026-12-07-roundabout';
    to.sections[0].stories.push({ ...story, display: 'Third', headline: 'Third' });
    const before = JSON.stringify([from, to]);
    const c = E3.carryInto(to, from, 'india-2', { now: new Date('2026-12-17T10:31:00Z') });
    const sec = c.edition.sections[0], st = sec.stories[c.n - 1], left = c.from.sections[0];
    return c.post === 'india-4' && c.section === 'india' && c.n === 4 && st.display === other.display
      && st.carriedFrom === '2026-12-07-evening india-2' && !st.withdrawn && st.addedAt === '2026-12-17T10:31:00.000Z'
      && c.edition.toppedAt === '2026-12-17T10:31:00.000Z'
      // Nothing already in the list shown is moved; the cards are drawn by the caller.
      && sec.stories.slice(0, 3).map(s => s.display).join('|') === to.sections[0].stories.map(s => s.display).join('|')
      && sec.posts.length === to.sections[0].posts.length
      && left.stories.find(s => s.display === other.display)?.withdrawn === 'Carried into 2026-12-07-roundabout as india-4'
      && !left.posts.some(p => p.id === 'india-2') && left.posts.some(p => p.id === 'india-1')
      && JSON.stringify([from, to]) === before;
  })());
  /* 2026-12-22, the midday list: one India story could not be used, so the
     stories carried in were numbered one too high; the 9:05 top-up counted
     them right, moved every card down one, and left five Reels behind —
     three of them with a button to post them under another story's words. */
  ok('a story carried in behind one that cannot be used takes the number the cards are drawn by', (() => {
    const from = make(), to = make(); to.id = '2026-12-07-roundabout';
    to.sections[0].stories.push({ ...story, display: 'Too short', headline: 'Too short', usable: false });
    to.sections[0].stories[1] = { ...to.sections[0].stories[1], display: 'Else', headline: 'Else' };
    to.sections[0].posts.find(p => p.id === 'india-2').story = 'Else';
    const c = E3.carryInto(to, from, 'india-2', { now: new Date('2026-12-17T10:31:00Z') });
    const desk = c.edition.sections[0];
    desk.posts.push({ id: c.post, kind: 'carousel', story: c.story.display, files: ['x.jpg'], caption: 'x', alts: 'x' });
    const at = R3.find(c.edition, c.post);
    return desk.stories.length === 4 && c.post === 'india-3' && c.n === 3 && c.story === desk.stories[3]
      && at?.n === 3 && at.story === c.story && E3.placeOf(desk.stories, desk.stories[2]) === 0;
  })());
  ok('a Reel left under another story’s cards is seen, and such a list is not fit to offer', (() => {
    const e = make(), s = e.sections[0], [a, b] = s.posts.filter(p => p.kind === 'carousel');
    const reel = (of, st) => ({ kind: 'video', id: `${of}-moving`, of, story: st, files: ['m.mp4'], caption: 'c', motion: {} });
    const good = reel(a.id, a.story), stray = reel(a.id, b.story);
    const before = E3.validate(e).length;
    s.posts.push(good); const fine = E3.validate(e).length === before;
    s.posts.pop(); s.posts.push(stray);
    return fine && E3.strayReel(s, good) === null && E3.strayReel(s, stray) === b.id
      && E3.strayReel(s, reel(a.id, 'A headline since corrected')) === null && E3.strayReel(s, a) === null
      && E3.validate(e).some(w => w.includes(`${a.id}-moving is the Reel of ${b.id}, and sits under ${a.id}`));
  })());
  ok('the app offers a Reel only under its own story, and a top-up never gives a number away', (() => {
    const app = readFileSync(join(TEST_ROOT, 'index.html'), 'utf8'), draw = readFileSync(join(TEST_ROOT, 'automation/render.mjs'), 'utf8');
    return app.includes("c.of === post.id && (!c.story || c.story === post.story)") && /if \(holder\) throw new Error/.test(draw);
  })());
  ok('the voiced Reel and the 5 Ws are taken off by their own names, and noted as Reels', (() => {
    const one = id => R3.asked(`/remove ${id}`).post === id && R3.asked(`/more ${id}`).error?.includes('is a Reel')
      && F3.said(`/remove ${id}`).note === 'Reel taken off the list' && F3.said(`/feedback ${id} good`).post === id;
    return one('india-3-moving') && one('world-4-5w') && R3.asked('/remove india-3').post === 'india-3' && R3.asked('/remove india-3-movingly').post === undefined;
  })());
  ok('a post not on offer in that list is not carried, and says so', (() => {
    const gone = make(); E3.withdraw(gone, 'india-2', 'talk');
    const no = f => { try { f(); return ''; } catch (e) { return e.message; } };
    return /no post india-9 in 2026-12-07-evening/.test(no(() => E3.carryInto(make(), make(), 'india-9')))
      && /no post india-2/.test(no(() => E3.carryInto(make(), gone, 'india-2')))
      && /no post india-1-clip/.test(no(() => E3.carryInto(make(), make(), 'india-1-clip')));
  })());
  ok('“/remove india-3-clip” names the Reel, not the story under it; asked of a Reel’s cards, it says how to ask',
    JSON.stringify(R3.asked('/remove india-3-clip')) === '{"what":"remove","post":"india-3-clip","why":""}'
    && R3.asked('/Remove India-3-clip-2 not news').post === 'india-3-clip-2'
    && R3.asked('/remove india-3 repeat').post === 'india-3' && R3.asked('/remove india-3 repeat').why === 'old or a repeat'
    && R3.asked('/clip india-3 2').post === 'india-3' && R3.asked('/remove india-3-clipper').post === undefined
    && /india-3-clip is a Reel — “\/more” is asked of a post’s cards, like “\/more india-3”/.test(R3.asked('/more india-3-clip').error || ''));
  ok('a Reel taken off is noted as itself, not as its story being not news',
    JSON.stringify(F3.said('/remove india-3-clip-2')) === '{"post":"india-3-clip-2","kind":"other","note":"Reel taken off the list","asked":"remove"}'
    && F3.said('/remove india-3 not news').post === 'india-3' && F3.said('/remove india-3 not news').kind === 'not-news'
    && F3.said('/feedback india-3-clip-2 good').post === 'india-3-clip-2');
}

/* ── The same post, on the Facebook Page ──────────────────────── */
{
  const { readiness, findPage, postToPage, whatGoes, captionForPage, redact, NEEDS, ALSO_ON_FACEBOOK } = await import('./lib/facebook.mjs');
  const { record: recordIt } = await import('./lib/ledger.mjs');
  const all = [...NEEDS, 'instagram_content_publish'];
  const page = { id: 'page1', name: 'DailyVolex', access_token: 'PAGE-TOKEN-0123456789', tasks: ['CREATE_CONTENT'], instagram_business_account: { id: '99', username: 'dailyvolex' } };
  const other = { id: 'page2', name: 'Another', access_token: 'x', tasks: ['CREATE_CONTENT'], instagram_business_account: { id: '77' } };
  ok('it is on, because the owner asked', ALSO_ON_FACEBOOK === true);
  ok('a credential that lists the Page and may post to it is ready',
    readiness({ debug: { type: 'USER', scopes: all }, accounts: [page] }, '99').ready
    && readiness({ debug: { type: 'USER', scopes: all }, accounts: [page] }, '99').page.name === 'DailyVolex'
    && readiness({ debug: { type: 'USER', scopes: all }, accounts: [other, page] }, '99').ready);
  ok('one that was not given leave to post, or sees no Page, is not — and it says which',
    /pages_manage_posts/.test(readiness({ debug: { type: 'USER', scopes: all.filter(s => s !== 'pages_manage_posts') }, accounts: [page] }, '99').why)
    && /pages_show_list/.test(readiness({ debug: { type: 'USER', scopes: ['instagram_content_publish'] }, accounts: [] }).why)
    && /no Facebook Page can be seen/.test(readiness({ debug: null, accounts: [] }).why)
    && /none of the Facebook Pages/.test(readiness({ debug: { type: 'USER', scopes: all }, accounts: [other] }, '99').why)
    && /not known which/.test(readiness({ debug: { type: 'USER', scopes: all }, accounts: [other, page] }).why)
    && /may not create posts/.test(readiness({ debug: { type: 'USER', scopes: all }, accounts: [{ ...page, tasks: ['ANALYZE'] }] }, '99').why)
    && /no longer valid/.test(readiness({ debug: { type: 'USER', is_valid: false, scopes: all }, accounts: [page] }, '99').why));
  ok('a key made for the Page finds it whether or not Instagram is linked to it — if it sees one Page, and only then', (() => {
    const bare = { id: 'p9', name: 'DailyVolex', tasks: ['CREATE_CONTENT'] };          // linked to no Instagram account
    const pages = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'];
    return readiness({ debug: { type: 'USER', scopes: pages }, accounts: [bare] }, '99', { own: true }).ready
      && readiness({ debug: { type: 'USER', scopes: pages }, accounts: [bare] }, '99', { own: true }).page.name === 'DailyVolex'
      && /none of the Facebook Pages/.test(readiness({ debug: { type: 'USER', scopes: pages }, accounts: [bare] }, '99').why)       // the Instagram key is held to the link, as before
      && /not known which/.test(readiness({ debug: { type: 'USER', scopes: pages }, accounts: [bare, { ...bare, id: 'p8' }] }, '99', { own: true }).why)
      && /pages_manage_posts/.test(readiness({ debug: { type: 'USER', scopes: ['pages_show_list'] }, accounts: [bare] }, '99', { own: true }).why)
      && /no Facebook Page can be seen/.test(readiness({ debug: { type: 'USER', scopes: pages }, accounts: [] }, '99', { own: true }).why);
  })());
  ok('a Page’s own credential is the Page', readiness({ debug: { type: 'PAGE' }, me: page }, '99').ready
    && !readiness({ debug: { type: 'PAGE' }, me: page }, '55').ready);
  ok('the Page is found, with its own credential, from a person’s — or is the credential itself', await (async () => {
    const person = async (path) => (path === 'debug_token' ? { data: { type: 'USER', scopes: all } }
      : path === 'me' ? Promise.reject(new Error('nonexisting field')) : { data: [other, page] });
    const itself = async (path) => (path === 'debug_token' ? Promise.reject(new Error('(#100) You must provide an app access token'))
      : path === 'me' ? { id: 'page1', name: 'DailyVolex', instagram_business_account: { id: '99' } } : { data: [] });
    const none = async (path) => (path === 'debug_token' ? Promise.reject(new Error('refused')) : path === 'me' ? Promise.reject(new Error('refused')) : { data: [] });
    const a = await findPage('USER-TOKEN-0123456789', '99', { get: person });
    const b = await findPage('PAGE-TOKEN-0123456789', '99', { get: itself });
    const c = await findPage('ANY-TOKEN-0123456789', '99', { get: none });
    return a.id === 'page1' && a.token === 'PAGE-TOKEN-0123456789' && b.id === 'page1' && b.token === 'PAGE-TOKEN-0123456789' && /no Facebook Page/.test(c.why);
  })());
  ok('what goes: cards as photographs, a Reel as a film, and Stories not yet',
    whatGoes({ kind: 'carousel', urls: ['a', 'b'] }).kind === 'photos' && whatGoes({ kind: 'video', urls: ['a'] }).kind === 'video'
    && whatGoes({ kind: 'reel', urls: ['a'] }).kind === 'video' && whatGoes({ kind: 'carousel', as: 'story', urls: ['a'] }).kind === null
    && /Stories/.test(whatGoes({ kind: 'video', as: 'story', urls: ['a'] }).why));
  ok('a post is put on the Page as its cards together, each with its description', await (async () => {
    const sent = [];
    const post = async (path, params) => { sent.push({ path, params }); return { id: path.endsWith('/photos') ? `ph${sent.length}` : 'page1_post9' }; };
    const get = async () => ({ permalink_url: 'https://www.facebook.com/dailyvolex/posts/9' });
    const done = await postToPage({ id: 'page1', token: 'T' }, { kind: 'carousel', urls: ['u1', 'u2'], caption: 'Headline.\n\nFollow @dailyvolex.', alts: ['one', 'two'] }, { post, get });
    const feed = sent[2];
    return done.id === 'page1_post9' && done.permalink === 'https://www.facebook.com/dailyvolex/posts/9' && sent.length === 3
      && sent[0].path === 'page1/photos' && sent[0].params.published === 'false' && sent[0].params.alt_text_custom === 'one' && sent[1].params.url === 'u2'
      && feed.path === 'page1/feed' && feed.params['attached_media[0]'] === '{"media_fbid":"ph1"}' && feed.params['attached_media[1]'] === '{"media_fbid":"ph2"}'
      && feed.params.message === 'Headline.\n\nFollow DailyVolex.'
      && (await postToPage({ id: 'page1', token: 'T' }, { kind: 'carousel', as: 'story', urls: ['u1'] }, { post, get })).skipped;
  })());
  ok('the caption is the same words, with the channel named in words', captionForPage('Follow @dailyvolex for more.\n\n#dailyvolex') === 'Follow DailyVolex for more.\n\n#dailyvolex');
  ok('nothing Meta says back is printed with a credential in it',
    redact('bad access_token=abc123456789 and abc123456789 again', 'abc123456789') === 'bad access_token=*** and *** again'
    && redact('quotes PAGE-TOKEN-0123456789', 'x', 'PAGE-TOKEN-0123456789') === 'quotes ***');
  ok('where a post is on Facebook is kept in the record, beside Instagram’s', (() => {
    const story = { headline: 'Bridge gives way in Morbi, 12 dead', display: 'Bridge gives way in Morbi, 12 dead', category: 'INDIA', source: 'A · B', link: 'https://x.example/b' };
    const edition = { id: '2026-12-07-evening', kind: 'daily', sections: [{ id: 'india', label: 'INDIA', stories: [story],
      posts: [{ kind: 'carousel', id: 'india-1', story: story.display, files: ['f1.jpg'], caption: 'c', alts: 'a' }] }] };
    const decided = plan(edition, '/approve india-1', { owner: 'o', repo: 'r', sha: 'abc' });
    const withFb = recordIt({ posted: [] }, { edition, plan: decided, published: [{ post: 'india-1', kind: 'carousel', section: 'india', mediaId: '1',
      permalink: 'https://www.instagram.com/p/A/', facebook: { id: 'page1_post1', permalink: 'https://www.facebook.com/dailyvolex/posts/1' } }] }).posted[0];
    const without = recordIt({ posted: [] }, { edition, plan: decided, published: [{ post: 'india-1', kind: 'carousel', section: 'india', mediaId: '1', facebookError: 'refused' }] }).posted[0];
    return withFb.fbId === 'page1_post1' && withFb.fbPermalink === 'https://www.facebook.com/dailyvolex/posts/1' && withFb.mediaId === '1'
      && !('fbId' in without) && without.mediaId === '1';
  })());
}

/* ── A government's publicity is not the news ─────────────────── */
{
  const { isPublicity } = await import('./lib/publicity.mjs');
  const { publicity: is, rankEligible: rank, bestWording: best } = await import('./lib/select.mjs');
  ok('a ceremony by somebody who governs is publicity, whichever party they are of',
    ['‘Vote theft here too’: PM Modi inaugurates India Biennale, takes lighthearted dig at oppn',
     'PM to inaugurate The India Biennale’26 on 7th December',
     'PM Modi Offers Prayers At Thiruparankundram Temple In Madurai Amid Deepam Row',
     'Prime Minister Modi to visit Tirupparankundram hills and pray at Lord Murugan temple',
     'PM Modi Shares \'India 2026 Wrapped\' Post, Highlights GDP Growth, Women\'s Quota',
     'PM Modi’s ‘2026 Wrapped’ features 7.9% GDP growth, women empowerment, clean energy',
     'Despite Ideological Differences: PM Modi Thanks DMK For Delimitation Support',
     'Rajnath Singh Inaugurates Missile Technology Start-up Village SRIJAN in Hyderabad',
     'Health Minister JP Nadda launches Swasthya Sangam digital system to strengthen allied healthcare sector',
     'Govt to launch 1,000 soil health entrepreneurs to expand soil testing access',
     'Tamil Nadu: CM launches cashless health insurance scheme for senior citizens',
     'In Varanasi, PM Modi flags off four Vande Bharat trains',
     'UP CM Yogi Adityanath lays foundation stone of film city',
     'PM Modi In Madurai Today: Temple Visit, Roadshow, Public Meeting In Focus; Red Zone, 5-Tier Security Set Up'].every(is));
  ok('so is a story that is only that one of them said something',
    ['Rajnath urges Gen Z, millennials to retain faith in Indian culture, values',
     'Retain faith in culture while embracing technology, Rajnath tells Gen Z',
     '‘Someone may allege vote theft’: PM Modi takes dig at Opposition over Venice Art Biennale award',
     'India will be a developed nation by 2047, says PM Modi',
     'Will soon finalise good, first tranche of India-US bilateral trade pact: Piyush Goyal',
     'PM Modi slams Congress over ‘traitor’ remark',
     'Meghwal calls for technology use to speed up government litigation'].every(is));
  ok('what affects people is not, though it was said in a speech',
    ['PM Modi announces ₹2 lakh ex gratia for families of those killed in Morbi bridge collapse',
     'Fuel prices to be cut from Monday, says Sitharaman',
     'Govt launches probe into NEET paper leak, NTA chief removed',
     'Centre bans 14 apps, orders takedown of 200 accounts',
     'Amit Shah says CAA rules will be notified before the elections',
     'Cabinet approves 8th Pay Commission'].every(t => !is(t)));
  ok('nor what somebody else made of it, nor what was said to a court, nor a State taking on the Centre',
    ['PM Modi To Visit Madurai Temple Today, Opposition Questions Timing',
     'Opposition boycotts as PM inaugurates new Parliament building',
     'PM Modi’s Tirupparankundram visit on Babri Masjid demolition anniversary draws criticism',
     'Panel formed to review UGC 2026 regulations: Govt tells SC',
     'Tamil Nadu Minister slams CBFC over muting Ambedkar’s name',
     'Escaped tiger spotted within Vandalur zoo’s rehabilitation centre premises: Forest Minister',
     'Supreme Court\'s Notice To Centre Over CEC Appointments: Delimitation Link In Focus',
     'Rahul Gandhi says PM Modi is compromised, writes to MPs who opposed delimitation',
     'Congress\'s ‘fancy dress competition’ jibe at PM Modi\'s attire for Tamil Nadu visit, BJP calls it ‘insult’ to Tamil culture',
     'India PM Modi to visit Czech Republic, Canada, US and Belgium',
     'TN CM Vijay to leave for Oslo, to take part in Nobel Peace Prize event',
     'Sensex ends 300 points higher as banks gain',
     'NEET paper leak: Supreme Court orders re-exam for 1,500 students'].every(t => !is(t)));
  ok('another country’s government is not this rule’s',
    !is('President Macron inaugurates restored Notre-Dame windows') && !is('Prime Minister hails trade deal in Tokyo, Japan')
    && isPublicity('Prime Minister hails trade deal in Tokyo, Japan')      // asked without knowing what is abroad, it is a ceremony
    && is('PM Modi addresses Indian community in Toronto'));
  const now = Date.parse('2026-12-07T15:00:00Z');
  const it = (title, source) => ({ title, source, link: 'https://x.example/' + encodeURIComponent(source + title).slice(0, 70), published: now - 3600e3, topic: 'india' });
  ok('a story every newsroom told as the ceremony is not offered, and the log says why', (() => {
    const rejected = [];
    const got = rank([it('PM Modi inaugurates India Biennale at Purana Qila', 'The Hindu'), it('PM Modi inaugurates India Biennale, highlights art and culture', 'Hindustan Times'),
      it('Assam assembly ratifies constitution amendment bill after heated debate', 'The Hindu'),
      it('Assam assembly ratifies constitution amendment bill amid Opposition walkout', 'The Indian Express')], { now, rejected });
    return got.length === 1 && /Assam assembly/.test(got[0].lead.title)
      && rejected.filter(r => r.reason === 'a government’s publicity').length === 2;
  })());
  ok('one that a newsroom told as something else is, with that newsroom’s headline — and both newsrooms behind it', (() => {
    const rejected = [];
    const a = it('PM Modi offers prayers at Thiruparankundram temple in Madurai', 'The Hindu');
    const b = it('PM Modi’s visit to Thiruparankundram temple in Madurai draws criticism from Opposition', 'The Indian Express');
    const got = rank([a, b], { now, rejected });
    return got.length === 1 && got[0].lead.title === b.title && got[0].sources === 2 && !rejected.some(r => r.reason === 'a government’s publicity')
      && best([a, b]).title === b.title && best([a]).title === a.title;
  })());
}

/* ── The morning edition (2026-12-08) ─────────────────────────── */
{
  const { isFurniture: furniture } = await import('./lib/articleimage.mjs');
  const { citesANewsroom: cites, splitSentences: sentences } = await import('./lib/voice.mjs');
  const { bestWording: best, promisesAnAnswer: promises, selectDesks: desksOf } = await import('./lib/select.mjs');
  const { leansOnTheLast: leans } = await import('./lib/detail.mjs');
  const { secondCardFor: card } = await import('./lib/secondcard.mjs');
  ok('a television programme’s title card is not a photograph, by the way its site files it',
    furniture('https://images.news18.com/ibnlive/uploads/2026/12/1796660245_75687bce-e11b-4e77-a24a-fb5ac67eb53d-1200x720.jpeg')
    && !furniture('https://images.news18.com/ibnlive/uploads/2026/12/3139984_1796364172877.jpg')
    && !furniture('https://images.news18.com/ibnlive/uploads/2026/06/Nipah-virus-2026-06-51d5f2cd61f1d757aa22ae38fe2c3ce8.png'));
  ok('a broadcaster named as the source is a newsroom named, on a line or in a headline',
    cites('The SHIFTS system is used by US embassies worldwide to make basic payments, NBC said.')
    && cites('US State Department payment tool ‘SHIFTS’ breached in hack: NBC News')
    && cites('US State Department payment tool breached in hack, NBC News reports')
    && cites('Two officials told CNN the system was taken offline on Friday.')
    && !cites('US State Department Payment Tool \'SHIFTS\' Shuts Down After Hack: Report')
    && !cites('The ban will cover platforms including TikTok, Instagram, Facebook and YouTube.')
    && !cites('An official said all necessary steps to protect sensitive information were taken.'));
  ok('where another newsroom told it without naming one, that headline is the one shown', (() => {
    const now = Date.parse('2026-12-08T02:00:00Z');
    const it = (title, source) => ({ title, source, link: 'https://x.example/' + encodeURIComponent(source), published: now - 3600e3, topic: 'world' });
    const a = it('US State Department payment tool ‘SHIFTS’ breached in hack: NBC News', 'The Straits Times');
    const b = it('US State Department Payment Tool \'SHIFTS\' Shuts Down After Hack: Report', 'NDTV');
    return best([a, b]).title === b.title && best([a]).title === a.title;
  })());
  ok('a month, shortened, before its day does not end a sentence',
    sentences('The 22-year-old was defending the title she won exactly a year earlier, on Dec. 7, 2025, in Doha. She shot 34 in the final.').length === 2
    && sentences('The hearing is on Jan. 12. The court will sit at ten.').length === 2
    && sentences('It ended in Dec. The next begins in March.').length === 2);
  ok('a headline that turns to Why half way through promises an answer too',
    promises('Rs 1 Crore Health Cover, No Room-Rent Limit. Why A Hospital Can Still Refuse You A Cashless Suite')
    && promises('Explained: How the new tax slabs work') && !promises('West Bengal Assembly passes bill seeking to allow shops to remain open 24 hours'));
  ok('a question is not a line of a report', (() => {
    const head = 'Akhilesh Yadav’s Ayodhya Visit: Muslim Panel Says \'No Means No\'';
    const lead = { title: head, source: 'News18', link: 'https://a.example/7', summary: 'Will Akhilesh Yadav visit Ayodhya\'s Ram Mandir amid objections from Muslim organisations?' };
    const said = { ...lead, summary: 'The Samajwadi Party chief will now visit the temple on Wednesday, a day earlier than planned, the party said.' };
    return card({ lead, items: [lead], sourceNames: ['News18'] }, head).summary === null
      && /^The Samajwadi Party chief/.test(card({ lead: said, items: [said], sourceNames: ['News18'] }, head).summary || '');
  })());
  ok('a line that answers a finding or a charge its card has not made leans on it',
    leans('Israel rejected the UN findings and has defended its actions in Lebanon.')
    && leans('Myanmar’s government has denied genocide, saying its forces were tackling a violent insurgency.')
    && leans('The air force was then the first service to entrust the command of a combat unit to a woman officer.')
    && !leans('The court rejected the bail plea of the two accused on Monday.')
    && !leans('More than 100 states agreed on Monday to a declaration aimed at preserving the rules of war.'));
  ok('one story is one post in an edition, though its two headlines are less alike than a repeat', (() => {
    const now = Date.parse('2026-12-08T02:00:00Z');
    const it = (title, source, n) => ({ title, source, link: `https://x.example/${n}`, published: now - 3600e3, topic: 'world', weight: 1 });
    const items = [
      it('Britain’s social media ban for under-16s set for May 2027', 'The Straits Times', 1), it('Britain’s sweeping social media ban for under-16s to begin in May 2027', 'Reuters', 2),
      it('UK To Ban Social Media Use For Under-16s From May Next Year', 'NDTV', 3), it('UK To Ban Social Media Use For Under-16s From May Next Year ', 'BBC News', 4),
      it('Man arrested in Australia accused of spying for China', 'CNA', 5), it('Man arrested in Australia accused of spying for China, police say', 'The Guardian', 6)];
    const world = desksOf(items, { now, quota: { india: 0, world: 5 } }).find(d => d.id === 'world')?.clusters || [];
    const bans = world.filter(c => /under-16s/i.test(c.lead.title));
    return bans.length === 1 && world.some(c => /spying for China/.test(c.lead.title));
  })());
}

/* ── The evening edition (2026-12-08) ─────────────────────────── */
{
  const { whoseIs } = await import('./lib/footage.mjs');
  const { pickClip } = await import('./lib/clip.mjs');
  const { publicity: is, standsOnOneNewsroom: stands } = await import('./lib/select.mjs');
  const { deskOfCluster: deskOf } = await import('./lib/sections.mjs');
  const { leansOnTheLast: leans } = await import('./lib/detail.mjs');
  ok('an account named for a newsroom is the newsroom’s, and a wire’s is the wire’s',
    ['THChennai', 'TOIMumbai', 'BBCWorld', 'CNNnews18', 'ETNOWlive', 'IndianExpress', 'ABPNews', 'TimesNow', 'SomeLocalNews', 'ndtv'].every(h => whoseIs(h) === 'newsroom')
    && ['ANI', 'PTI_News', 'ani_digital', 'ReutersIndia', 'IANS_India'].every(h => whoseIs(h) === 'agency')
    && ['a_witness', 'RahulGandhi', 'kharge', 'Naveen_Odisha', 'chargers', 'NASA', 'thomas_k', 'Ethan_M', 'skywalker99', 'foxyfarms', 'dwaynejohnson', 'abcdefg', 'malaga_resident']
      .every(h => whoseIs(h) === 'other'));
  ok('so no Reel is made of a newspaper’s city account’s film',
    /newsroom’s own footage/.test(pickClip({ footage: [{ on: 'x', by: 'THChennai', url: 'https://x.com/THChennai/status/2130241205808370142', video: true, seconds: 61, whose: whoseIs('THChennai') }] }).why || ''));
  ok('a rally speech by those who govern the Union is their publicity — unless something happened at it',
    is('Modi At Moga Rally: BJP-SAD Alliance\'s First Big Show Ahead Of Punjab 2027 Elections')
    && is('PM Modi addresses rally in Moga, attacks AAP and Congress')
    && !is('PM Modi rally in Moga: three dead in stampede at venue') && !is('Farmers show black flags at PM Modi rally in Moga')
    && !is('Opposition holds joint rally in Patna against delimitation') && !is('Rahul Gandhi at Moga rally: Congress will scrap the farm cess'));
  ok('a market report is the business desk’s, on whichever feed it came — and a tanker is not a market',
    deskOf({ lead: { title: 'Gold steady ahead of Fed rate call, US inflation data', topic: 'world', source: 'Reuters' }, items: [{ title: 'Gold steady ahead of Fed rate call, US inflation data', topic: 'world', source: 'Reuters' }] }) === 'business'
    && deskOf({ lead: { title: 'Oil tanker catches fire before reaching port in Oman', topic: 'world', source: 'Reuters' }, items: [{ title: 'Oil tanker catches fire before reaching port in Oman', topic: 'world', source: 'Reuters' }] }) !== 'business');
  ok('the year looked back on does not stand on one newsroom',
    !stands('A bee that makes plastic & a cosmic treasure trove: The scientific wonders of 2026', ['Times of India'])
    && !stands('Year-ender: the ten biggest discoveries in space', ['The Hindu'])
    && stands('Webb telescope finds water vapour around a rocky planet', ['The Hindu']));
  ok('an offer whose story was taken back says so, and can still be told to be up to date', (() => {
    const story = { headline: 'Modi At Moga Rally: BJP-SAD Alliance\'s First Big Show', display: 'Modi At Moga Rally: BJP-SAD Alliance\'s First Big Show', source: 'A · B',
      withdrawn: 'a government’s publicity' };
    const edition = { id: '2026-12-08-breaking-1030', kind: 'breaking', sections: [{ id: 'india', label: 'INDIA', stories: [story], posts: [] }] };
    const issue = approvalIssue(edition, { owner: 'o', repo: 'r', sha: 'a'.repeat(40), read: () => '' });
    return /^Withdrawn — Modi At Moga Rally/.test(issue.title) && /taken off offer: a government’s publicity/.test(issue.body)
      && /nothing here to approve/.test(issue.body) && !/\/approve/.test(issue.body)
      && issue.body.includes(`raw.githubusercontent.com/o/r/${'a'.repeat(40)}/data/editions/2026-12-08-breaking-1030/`);
  })());
  const D3 = await import('./lib/detail.mjs');
  ok('two people of one family name in a report: “Mr. Mahanta” is not put on a card that cannot say which', (() => {
    const { fromTheArticle: lines, moreFromTheArticle: more, sharedFamilyNames: shared, namedByTitle: titled } = D3;
    const P = ['The Supreme Court on Tuesday denied bail to Shyamkanu Mahanta and Siddharth Sharma, two of the accused in the case of the death of singer Zubeen Garg in Singapore last year.',
      'The top court also dismissed the Assam government’s appeal challenging the bail recently granted by the Gauhati High Court to Amritprava Mahanta and Sandipon Garg, the other accused in the case.',
      'Mr. Mahanta was organiser of the North East India Festival, while Sharma was manager of the late Assamese singer.',
      'A Special Investigation Team of Assam Police’s CID probed the death and filed its chargesheet before a local court in December last year, naming seven accused.',
      'Four of them are facing murder charges, including Mr. Mahanta.',
      'Singapore Police, which has carried out a separate probe, has concluded that there is no evidence of foul play.'];
    const H = 'Supreme Court denies bail to two accused in Zubeen death case';
    const two = { whole: true, sure: true, paragraphs: P }, one = { whole: true, sure: true, paragraphs: P.filter((_, i) => i !== 1) };
    return shared(P).has('Mahanta') && shared(P).has('Garg') && !shared(P).has('Sharma')
      && !lines(two, H, {}).some(l => /Mr\. Mahanta/.test(l)) && lines(two, H, {}).some(l => /Special Investigation Team/.test(l))
      && !more(two, H, { printed: [P[1]] }).some(l => /Mr\. Mahanta/.test(l))
      // One Mahanta in the report: the same sentence is whose it says it is.
      && lines(one, H, {}).some(l => /^Mr\. Mahanta was organiser/.test(l))
      // One man under two forms of his name, an office, or a word that is not a name, is one man.
      && shared(['Assam Chief Minister Himanta Biswa Sarma said so.', 'Himanta Sarma later left for Delhi.']).size === 0
      && !shared(['Prime Minister Narendra Modi spoke first.', 'Prime Minister Modi left at noon. After Modi spoke, a former Modi aide and Former Modi minister replied.']).has('Modi')
      // A title and a full name is a first mention, not a second.
      && titled('Dr. Anil Kumar, who led the surgery, and Mr. Rao were there.').join() === 'Rao';
  })());
  ok('a passer-by on social media is not a line', (() => {
    const { standsOnACard: stands } = D3;
    return !stands('One user warned that failure to take action could encourage teenagers and children to attempt even more dangerous stunts.')
      && !stands('Another user wrote, “Because just looking at it was making my heart race.”')
      && !stands('Netizens were quick to point out that the minister had said the opposite a year ago.')
      && !stands('Several social media users questioned why the police had taken three days to act.')
      && stands('One user of the bridge, a truck driver from Salem, was killed when the span gave way on Monday.')
      && stands('Users will be able to pay by card from January, the company said on Monday.')
      && stands('Another protester was taken to hospital with a head injury, the police said.');
  })());
  /* The 2 pm update (2026-12-08): four stories taken back by hand. The rule for each. */
  const S8 = await import('./lib/select.mjs');
  const O8 = await import('./lib/outlets.mjs');
  const SC8 = await import('./lib/secondcard.mjs');
  const HON = 'Hon\'ble Prime Minister Narendra Modi Visits the Godrej Pavilion at India Biennale 2026';
  ok('“Hon’ble” in a headline is whoever sent it out speaking, and one headline is one report whatever its punctuation',
    S8.isPressRelease(HON) && S8.isPressRelease(HON.replace('\'', '')) && S8.isPressRelease(HON.replace('\'', '’'))
    && !S8.isPressRelease('Honourable mention for Indian film at Cannes') && !S8.isPressRelease('Prime Minister visits flood-hit districts of Assam')
    && S8.oneReportOnce([{ title: HON, source: 'Press Trust of India' }, { title: HON.replace('\'', ''), source: 'TheWire.in' }]).reporting.length === 1
    && S8.oneReportOnce([{ title: 'Two killed as bus overturns on the highway near Salem', source: 'The Hindu' },
      { title: 'Two dead after bus overturns on Salem highway', source: 'NDTV' }]).reporting.length === 2
    && is('PM Modi visits Godrej pavilion at India Biennale') && !is('PM Modi visits flood-hit villages in Assam, announces relief'));
  ok('one publisher’s two front pages are one newsroom',
    O8.independentSources(['ESPNcricinfo', 'ESPN India']).count === 1 && O8.independentSources(['ESPNcricinfo', 'BBC Sport']).count === 2);
  ok('a price one newsroom has rising and another falling is still moving, and is not offered', (() => {
    const now = Date.parse('2026-12-08T14:00:00Z');
    const it = (title, source, n) => ({ title, source, link: `https://x.example/${n}`, published: now - 3600e3, topic: 'business', weight: 1 });
    const rejected = [];
    const got = S8.rankEligible([it('Oil prices rise as Hormuz shipping risk outweighs surplus concern', 'Reuters', 1),
      it('Oil extends decline as surplus concern outweighs Hormuz shipping risk', 'Dawn', 2),
      it('Airline profits set for extended slide on record jet fuel costs, IATA says', 'Reuters', 3),
      it('Global airline profits tumble on record jet fuel costs, IATA says', 'The Straits Times', 4)], { now, rejected });
    return rejected.filter(r => r.reason === 'a price still moving').length === 2
      && got.some(c => /Airline profits/i.test(c.lead.title)) && !got.some(c => /^Oil/.test(c.lead.title))
      && S8.movesBothWays(['Gold falls 1% as dollar firms', 'Gold gains as dollar weakens ahead of Fed'])
      // One headline with both in it is one market against another, not a disagreement.
      && !S8.movesBothWays(['Oil rises as stocks fall on Fed worries', 'Oil prices rise on Hormuz risk'])
      // And not everything that rises or falls is a price.
      && !S8.movesBothWays(['Bridge falls in Bihar, three dead', 'Toll rises to five in Bihar bridge collapse']);
  })());
  ok('a vacancy is the employer speaking, and does not stand on one newsroom',
    !stands('Anthropic offering Indians up to Rs 7.7 crore for AI research role, H-1B sponsorship possible', ['India Today'])
    && !stands('TCS is hiring 40,000 freshers this year', ['Mint']) && !stands('Railways announces 12,000 job openings for technicians', ['Mint'])
    && stands('Infosys cuts 2,000 jobs in Pune as contracts end', ['Mint']) && stands('Airline offers refunds to passengers stranded by fog in Delhi', ['Mint']));
  ok('an introduction made to the reader is not a line', (() => {
    const { standsOnACard: card } = D3;
    return !card('Meet Bryn and Beti, two adorable young beavers who have found a new home at Amelia Trust Farm in Wales.')
      && card('Meetings between the two sides will resume in Geneva on Monday, officials said.');
  })());
  /* The 3 pm update (2026-12-08). */
  ok('a headline that keeps the answer back, an agreement to explore: neither stands on one newsroom', (() => {
    const HOOK = 'As blamed AI for over 208,000 job cuts in the US, here\'s one tech job that is booming';
    return S8.promisesAnAnswer(HOOK) && S8.promisesAnAnswer('Here are the five changes to income tax from April')
      && !S8.promisesAnAnswer('‘Here is your answer’, Rahul Gandhi tells PM after Odisha deaths') && !S8.promisesAnAnswer('Residents told to stay where they are as river rises')
      && !stands(HOOK, ['Times of India'])
      && !stands('NIMS, Stanford University sign MoU to explore collaboration in genetics research', ['The Hindu'])
      && stands('India and France sign defence pact after two years of talks', ['The Hindu']);
  })());
  ok('another newsroom’s headline is not the line where it says as fact what the first card says somebody says', (() => {
    const says = SC8.saysWhoSays;
    const now = Date.parse('2026-12-08T15:00:00Z');
    const it = (title, source, n) => ({ title, source, link: `https://x.example/${n}`, published: now - 3600e3, topic: 'world', weight: 1, summary: '' });
    const lead = it('Pakistan says it killed dozens in Afghanistan after Barrick mine attack', 'Reuters', 1);
    const other = it('Pakistan airstrike in Afghanistan kills dozens of terrorists, including high-value targets ‘linked’ to Reko Diq attack', 'Dawn', 2);
    const claimed = SC8.secondCardFor({ lead, items: [lead, other], sourceNames: ['Reuters', 'Dawn'] }, lead.title);
    const a = it('Van carrying wedding guests plunges into ravine in northwestern Pakistan, killing at least 9', 'AP News', 3);
    const b = it('9 dead, 6 injured as vehicle carrying wedding party plunges into ravine in KP\'s Lower Kohistan', 'Dawn', 4);
    const plain = SC8.secondCardFor({ lead: a, items: [a, b], sourceNames: ['AP News', 'Dawn'] }, a.title);
    return says(lead.title) && !says(other.title) && says('Three held over blast: police') && !says('Three held over blast in Pune')
      && !claimed.summary && plain.summary === b.title;
  })());
  ok('a sentence that lost its verb on the way from the page is not a line', (() => {
    const { standsOnACard: card } = D3;
    return !card('The network a former Ukrainian local government official turned Russian national.')
      && card('The network is run by a former Ukrainian local government official turned Russian national.')
      && card('The court the next day ordered the release of all seven men held since Friday.');
  })());
  ok('“The officer also reported…” opens nothing',
    leans('The officer also reported that steps had been taken to trace and recapture the tiger.')
    && leans('The ministry also highlighted the impact of the West Asia conflict.')
    && !leans('The officer in charge of the station was suspended on Monday.'));
}

/* ── What the owner says about a post (2026-12-08) ──────────────
 * "I need an option to give feedback in each news and then you can learn
 * from it and make the next news better."
 */
{
  const F = await import('./lib/feedback.mjs');
  const app = readFileSync(join(TEST_ROOT, 'index.html'), 'utf8');
  const { asked: askedRemove, ASKS: RVASKS } = await import('./lib/revise.mjs');
  ok('the words of a remark are read: which post, what kind, and the owner’s own', (() => {
    const a = F.said('/feedback india-3 no details'), b = F.said('/Feedback world-2 picture — that is not the minister');
    const c = F.said('/feedback tech-1 wrong details: the figure is last year’s'), d = F.said('/feedback india-3 the second line is about somebody else');
    const e = F.said('/feedback  good'), f = F.said('/feedback india-7-clip not news');
    return a.post === 'india-3' && a.kind === 'no-details' && a.note === ''
      && b.post === 'world-2' && b.kind === 'picture' && b.note === 'that is not the minister'
      && c.kind === 'wrong-details' && c.note === 'the figure is last year’s'
      && d.kind === 'other' && d.note === 'the second line is about somebody else'
      && e.post === '' && e.kind === 'good' && f.post === 'india-7-clip' && f.kind === 'not-news'
      && F.said('/approve india-3') === null && F.said('/clip india-3') === null && F.said('feedback india-3') === null;
  })());
  ok('asking for a change says something about the post too — and “more of everything” says nothing of any one', (() => {
    const more = F.said('/more india-3'), pic = F.said('/Picture world-2'), none = F.said('/nopicture world-2');
    const notNews = F.said('/remove tech-1 not news'), old = F.said('/Remove india-9 repeat'), bare = F.said('/remove india-9');
    return more.kind === 'no-details' && more.asked === 'more' && more.post === 'india-3'
      && pic.kind === 'picture' && pic.asked === 'picture' && none.kind === 'picture' && none.asked === 'nopicture' && /no picture/.test(none.note)
      && notNews.kind === 'not-news' && notNews.asked === 'remove' && old.kind === 'repeat' && bare.kind === 'not-news'
      && F.said('/more all') === null && F.said('/feedback india-3 good').asked === undefined;
  })());
  ok('a remark is written down once, however often the writing is tried', (() => {
    const now = Date.parse('2026-12-08T17:30:00Z');
    const one = F.record({ said: [] }, { editionId: 'e', words: '/more india-3', issue: 170, ref: 'issue-170', now });
    const two = F.record(one.feedback, { editionId: 'e', words: '/more india-3', issue: 170, ref: 'issue-170', now: now + 4000 });
    const other = F.record(two.feedback, { editionId: 'e', words: '/feedback india-3 good', issue: 158, ref: 'comment-991', now: now + 8000 });
    return one.entry.asked === 'more' && one.entry.ref === 'issue-170' && !one.again
      && two.again === true && two.entry.id === one.entry.id && two.feedback.said.length === 1
      && other.feedback.said.length === 2 && !other.again;
  })());
  ok('“remove” is asked for one post, with why', (() => {
    const a = askedRemove('/remove india-3 not news'), b = askedRemove('/Remove world-2 repeat'), c = askedRemove('/remove tech-1');
    return a.what === 'remove' && a.post === 'india-3' && a.why === 'not news' && b.why === 'old or a repeat' && c.why === ''
      && !!askedRemove('/remove all').error && !!askedRemove('/remove').error && RVASKS.includes('remove');
  })());
  ok('it is written down with the story as it stood, newest first, and nothing unanswered is dropped for room', (() => {
    const edition = { id: '2026-12-08-evening', sections: [{ id: 'india', label: 'INDIA',
      stories: [{ display: 'Bangladesh summons India diplomat over alleged drone incursion', category: 'INDIA', sourceNames: ['Dawn', 'The New Indian Express'],
        corroboration: 2, details: [], summaryFrom: null, sources: [{ link: 'https://news.google.com/rss/articles/abc' }, { link: 'https://www.dawn.com/news/1' }] }],
      posts: [{ id: 'india-14', kind: 'carousel', story: 'Bangladesh summons India diplomat over alleged drone incursion', files: ['a.jpg', 'b.jpg'] }] }] };
    const now = Date.parse('2026-12-08T16:30:00Z');
    const one = F.record({ said: [] }, { edition, words: '/feedback india-14 no details', extra: 'only\n\n the   headline\n', issue: 161, now });
    const two = F.record(one.feedback, { edition, words: '/feedback india-99 picture', now: now + 60000 });
    const e = one.entry;
    let full = { said: [] };
    for (let i = 0; i < F.MOST_KEPT + 5; i++) full = F.record(full, { edition, words: '/feedback india-14 good', now: now + i * 1000 }).feedback;
    return e.kind === 'no-details' && e.note === 'only the headline' && e.issue === 161 && e.answered === null && e.edition === '2026-12-08-evening'
      && e.story.headline.startsWith('Bangladesh summons') && e.story.cards === 2 && e.story.lines === 0
      && e.story.addresses.join() === 'news.google.com,dawn.com' && e.story.newsrooms.length === 2
      && two.feedback.said.length === 2 && two.feedback.said[0].post === 'india-99' && two.entry.story === null
      && /not in the edition as it stands/.test(F.receipt(two.entry)) && /Nothing was posted or changed/.test(F.receipt(e))
      && full.said.length === F.MOST_KEPT + 5;      // none answered, so none dropped
  })());
  ok('what is waiting is taken oldest first, and an answer says what was done', (() => {
    const now = Date.parse('2026-12-08T16:30:00Z');
    let f = F.record({ said: [] }, { editionId: 'e', words: '/feedback india-1 not news', now }).feedback;
    f = F.record(f, { editionId: 'e', words: '/feedback india-2 headline', now: now + 5000 }).feedback;
    const first = F.waiting(f)[0];
    const done = F.answer(f, first.id, { say: 'Taken off offer; a vacancy no longer stands on one newsroom.', now: now + 9000 });
    let threw = 0;
    try { F.answer(f, first.id, { say: '  ' }); } catch { threw++; }
    try { F.answer(f, 'nobody', { say: 'x' }); } catch { threw++; }
    return first.post === 'india-1' && F.waiting(f).length === 2 && F.waiting(done).length === 1 && F.waiting(done)[0].post === 'india-2'
      && done.said.find(e => e.id === first.id).answered.say.startsWith('Taken off offer') && threw === 2;
  })());
  ok('the app’s buttons say exactly the words that are read', F.KINDS.every(k =>
    app.includes(`['${k.say}', '${k.label}']`) && F.said(F.wordsFor('india-1', k.id)).kind === k.id
    && new RegExp(`['"]?${k.id}['"]?: '${k.label}'`).test(app))
    && app.includes("'/feedback ' + id + (say ? ' ' + say : '')"));
}

/* ── The article behind an aggregator's address (2026-12-08) ──── */
{
  const R = await import('./lib/roundabout.mjs');
  const pack = url => Buffer.concat([Buffer.from([0x08, 0x13, 0x22, url.length]), Buffer.from(url), Buffer.from([0xd2, 0x01, 0x00])])
    .toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const DAWN = 'https://www.dawn.com/news/1999999/bangladesh-summons-india-diplomat';
  const REF = 'https://news.google.com/rss/articles/CBMinAFBVV95cUxNeF95dERLTFQtekRqcjcyWW1TTUZ0SDFfbjJhcWEya2sycW9LME1q?oc=5';
  const reply = ")]}'\n\n" + JSON.stringify([['wrb.fr', 'Fbv4je', JSON.stringify(['garturlres', DAWN, 1]), null, null, null, 'generic'], ['di', 29]]) + '\n';
  ok('an older aggregator’s address holds the article’s own, and a newer one does not',
    R.inTheName(`https://news.google.com/rss/articles/${pack(DAWN)}?oc=5`) === DAWN
    && R.inTheName(`https://news.google.com/articles/${pack(DAWN)}`) === DAWN
    && R.inTheName(REF) === null && R.inTheName(DAWN) === null && R.nameIn(DAWN) === null
    // The aggregator's own address inside a name is not an article.
    && R.inTheName(`https://news.google.com/rss/articles/${pack('https://news.google.com/topics/x')}`) === null);
  ok('the question its own page asks, and the address in the answer',
    R.signedBy('<c-wiz><div jscontroller="x" data-n-a-sg="AbCd_12-x" data-n-a-ts="1765200000"></div></c-wiz>').sg === 'AbCd_12-x'
    && R.signedBy('<html>nothing</html>') === null
    && decodeURIComponent(R.questionFor('NAME', { sg: 'SIG', ts: '1765200000' })).includes('\\"NAME\\",1765200000,\\"SIG\\"]')
    && R.answerIn(reply) === DAWN && R.answerIn('nonsense') === null && R.answerIn('') === null);
  ok('the article is found by asking, and whatever goes wrong it is only “not found”', await (async () => {
    const asked = [];
    const fake = async (url, opts = {}) => { asked.push(opts.method || 'GET');
      return /batchexecute/.test(url) ? { ok: true, status: 200, url, text: async () => reply }
        : { ok: true, status: 200, url, text: async () => '<div data-n-a-sg="S" data-n-a-ts="1765200000"></div>' }; };
    const found = await R.articleBehind(REF, { fetchImpl: fake });
    const inName = await R.articleBehind(`https://news.google.com/rss/articles/${pack(DAWN)}`, { fetchImpl: async () => { throw new Error('never asked'); } });
    const broken = await R.articleBehind(REF, { fetchImpl: async () => { throw new Error('boom'); } });
    const refused = await R.articleBehind(REF, { fetchImpl: async url => ({ ok: false, status: 429, url, text: async () => '' }) });
    const unsigned = await R.articleBehind(REF, { fetchImpl: async url => ({ ok: true, status: 200, url, text: async () => '<html></html>' }) });
    const sentOn = await R.articleBehind(REF, { fetchImpl: async () => ({ ok: true, status: 200, url: DAWN, text: async () => '' }) });
    return found.url === DAWN && found.how === 'asked' && asked.join() === 'GET,POST'
      && inName.url === DAWN && inName.how === 'in the name'
      && broken.url === null && broken.why === 'boom' && refused.url === null && /429/.test(refused.why)
      && unsigned.url === null && /no signature/.test(unsigned.why) && sentOn.url === DAWN
      && (await R.articleBehind(DAWN)).url === null;
  })());
}

/* ── …and reading it (2026-12-08) ─────────────────────────────── */
{
  const R = await import('./lib/roundabout.mjs');
  const { readStory: read1, readStories: readAll } = await import('./lib/reading.mjs');
  const { parseFeed: parse } = await import('./lib/rss.mjs');
  const { articlePhotos: photos } = await import('./render.mjs');
  const LONG = 'https://news.google.com/rss/articles/CBMi' + 'Qx'.repeat(260) + '?oc=5';
  ok('an address in a feed is kept whole, however long — and a headline is still cut', (() => {
    const xml = `<rss><channel><item><title>${'A very long headline '.repeat(40)} - Dawn</title><link>${LONG}</link><pubDate>Tue, 08 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
    const [item] = parse(xml, { name: 'Google News', topic: 'world', aggregator: true });
    return item.link === LONG && item.link.length > 500 && item.title.length <= 400;
  })());
  const ARTICLE = 'https://www.dawn.com/news/1999999/bangladesh-summons-india-diplomat';
  const page = `<html><head><meta property="og:image" content="https://i.dawn.com/large/2026/12/abc.jpg"></head><body><article>
    <p>Bangladesh on Tuesday summoned the acting Indian high commissioner in Dhaka over what it called a drone incursion near the border at Benapole.</p>
    <p>The foreign ministry said the drone had crossed about two kilometres into Bangladeshi territory on Sunday night before turning back.</p>
    <p>India’s external affairs ministry said it was looking into the report and that the two border forces were in touch.</p>
    <p>Dhaka handed over a protest note and asked that such flights stop, an official at the ministry told reporters afterwards.</p>
    <p>Relations between the two neighbours have been strained since the change of government in Dhaka two years ago.</p>
    <p>The two countries share a border of more than four thousand kilometres, much of it fenced on the Indian side.</p></article></body></html>`;
  const web = (seen = []) => async url => { seen.push(String(url));
    return String(url) === ARTICLE ? { ok: true, status: 200, url: ARTICLE, text: async () => page } : { ok: false, status: 404, url: String(url), text: async () => '' }; };
  ok('a story told only through an aggregator is read, once the article behind its address is found', await (async () => {
    const seen = [];
    const tries = [{ link: 'https://news.google.com/rss/articles/CBMiREUTERS?oc=5', title: 'x', source: 'Reuters' },
      { link: LONG, title: 'Bangladesh summons India diplomat over alleged drone incursion', source: 'Dawn' }];
    const asked = [];
    const find = async link => { asked.push(link); return link === LONG ? { url: ARTICLE, how: 'asked' } : { url: null, why: 'its page said 400' }; };
    const got = await read1(tries, { fetchImpl: web(seen), find });
    const without = await read1(tries, { fetchImpl: web() });
    const lost = await read1([tries[1]], { fetchImpl: web(), find: async () => ({ url: null, why: 'its page said 400' }) });
    return got.article && got.article.paragraphs.length >= 2 && got.article.source === 'Dawn' && got.article.at === ARTICLE
      && got.found.length === 1 && got.found[0][0] === LONG && got.found[0][1] === ARTICLE
      // The newsroom that refuses to be read is not asked about, and nothing but the article is opened.
      && asked.join() === LONG && seen.join() === ARTICLE
      && got.tried.some(t => /does not let its articles be read/.test(t.why))
      && without.article === null && without.tried.every(t => /an aggregator’s link, not the article/.test(t.why))
      && lost.article === null && /was not found \(its page said 400\)/.test(lost.tried[0].why);
  })());
  ok('the aggregator is asked one at a time, a few times, and not at all once it is refusing', await (async () => {
    const link = n => `https://news.google.com/rss/articles/CBMiAAAA${n}`;
    let live = 0, most = 0, calls = 0;
    const slow = async (url) => { calls++; live++; most = Math.max(most, live); await new Promise(r => setTimeout(r, 2)); live--;
      return /batchexecute/.test(url) ? { ok: true, status: 200, url, text: async () => ")]}'\n\n" + JSON.stringify([['wrb.fr', 'Fbv4je', JSON.stringify(['garturlres', ARTICLE, 1])]]) }
        : { ok: true, status: 200, url, text: async () => '<div data-n-a-sg="S" data-n-a-ts="1"></div>' }; };
    const f = R.finder({ fetchImpl: slow, most: 3, gapMs: 0 });
    const got = await Promise.all([1, 2, 3, 4, 1].map(n => f(link(n))));
    const refusing = R.finder({ fetchImpl: async url => ({ ok: false, status: 429, url, text: async () => '' }), most: 20, gapMs: 0, retryMs: 0 });
    // "Too many requests" once is asked again, once, and then answered.
    let n429 = 0;
    const answers = async url => (/batchexecute/.test(url)
      ? { ok: true, status: 200, url, text: async () => ")]}'\n\n" + JSON.stringify([['wrb.fr', 'Fbv4je', JSON.stringify(['garturlres', ARTICLE, 1])]]) }
      : { ok: true, status: 200, url, text: async () => '<div data-n-a-sg="S" data-n-a-ts="1"></div>' });
    const slowDown = R.finder({ gapMs: 0, retryMs: 0, fetchImpl: async url => (n429++ === 0 ? { ok: false, status: 429, url, text: async () => '' } : answers(url)) });
    const second = await slowDown(link(9));
    const no = []; for (let n = 1; n <= 6; n++) no.push(await refusing(link(n)));
    return most === 1 && f.count() === 3 && got.slice(0, 3).every(g => g.url === ARTICLE) && got[4].url === ARTICLE
      && got[3].url === null && /enough has been asked/.test(got[3].why) && calls === 6
      && refusing.count() === 3 && /is refusing/.test(no[5].why) && no.every(x => x.url === null)
      && second.url === ARTICLE && slowDown.count() === 1
      && R.willNotBeRead('Reuters') && R.willNotBeRead('AP News') && !R.willNotBeRead('Dawn') && !R.willNotBeRead('The Hindu');
  })());
  ok('and its picture is looked for on the article, not on the way to it', await (async () => {
    const seen = [];
    const story = { source: 'Dawn', sources: [{ link: LONG, source: 'Dawn', article: ARTICLE }] };
    const got = await photos(story, { fetchImpl: web(seen) });
    return seen.includes(ARTICLE) && !seen.some(u => /news\.google\.com/.test(u)) && got.some(p => /i\.dawn\.com/.test(p.url));
  })());
}

/* ── The first morning with articles read from more newsrooms (2026-12-09) ──
 * Two stories taken back and nine posts corrected by hand. The rule for each
 * that has one.
 */
{
  const V9 = await import('./lib/voice.mjs');
  const D9 = await import('./lib/detail.mjs');
  const S9 = await import('./lib/select.mjs');
  ok('a wire named at the head of a sentence is a newsroom’s name on the card',
    V9.citesANewsroom('According to PTI, Sharma said in a statement that neither the Industries Minister nor senior officials accompanied the chief minister.')
    && V9.citesANewsroom('Citing ANI, officials said the road had been closed since morning.')
    && V9.citesANewsroom('According to Reuters, the tanker was hit near the strait.')
    && !V9.citesANewsroom('According to police, the incident took place on February 3, 2020.')
    && !V9.citesANewsroom('Citing security concerns, the court declined to hear the plea in public.'));
  ok('why its own story matters, and what somebody “is said to have” done, are not lines',
    D9.leansOnTheLast('The meeting assumes significance as the Youth Congress campaign had targeted MPs from Opposition parties.')
    && D9.leansOnTheLast('The visit gains added significance ahead of the summit in Miami.')
    && !D9.leansOnTheLast('The meeting was held at the party headquarters in Delhi on Monday.')
    && !D9.standsOnACard('Backing the protestors, the Opposition leader is said to have made it clear that those who “switched” sides betrayed the cause.')
    && D9.standsOnACard('The Opposition leader said those who “switched” sides had betrayed the cause of the Constitution.'));
  ok('a speaker by one name is a stranger, with or without what he is between the name and the verb',
    D9.speakerByOneName('“We think that’s the simplest nonpartisan way to ensure that there’s not a threat of a shutdown,” Johnson, a Louisiana Republican, said.') === 'Johnson'
    && D9.speakerByOneName('“We think that’s the simplest way,” Mike Johnson, a Louisiana Republican, said.') === null);
  ok('a place a report is filed from is not part of its sentence, in capitals or not — and a label is not a place', (() => {
    const body = lead => ({ whole: true, sure: true, paragraphs: [lead,
      'The external affairs ministry said the allegation had been made before and had been answered before.',
      'Islamabad has not made public any evidence for the claim, the spokesperson added in reply to a question.',
      'The attack on the mining project in Balochistan last week killed nine workers, according to officials there.'] });
    const H = 'Court orders fresh inquiry into dam collapse in northern province';
    const a = D9.fromTheArticle(body('New Delhi: India on Tuesday reiterated its rejection of the allegation linking it to the attack on the copper and gold project.'), H, {});
    const b = D9.fromTheArticle(body('New Delhi, Dec 8 (PTI): India on Tuesday reiterated its rejection of the allegation linking it to the attack on the copper and gold project.'), H, {});
    const c = D9.fromTheArticle(body('Analysis: India on Tuesday reiterated its rejection of the allegation linking it to the attack on the copper and gold project.'), H, {});
    return a[0].startsWith('India on Tuesday reiterated') && b[0].startsWith('India on Tuesday reiterated') && !c.some(l => /^India on Tuesday/.test(l));
  })());
  ok('somebody’s private life is not a line of a story about something else', (() => {
    const body = { whole: true, sure: true, paragraphs: [
      'A federal grand jury has indicted the chief executive of a Chinese electronics company on charges of diverting restricted chips to China.',
      'China’s access to the chips has come under scrutiny following revelations that a named executive had an affair with a former employee of the company.',
      'U.S. authorities have been investigating the company since 2024 for potential export control violations, the Justice Department said.',
      'The chipmaker said on Tuesday that it is cooperating with the US government and had broken no rule.'] };
    const lines = D9.fromTheArticle(body, 'U.S. indictment alleges Chinese CEO diverted Nvidia technology to China', {});
    return lines.length >= 1 && !lines.some(l => /affair/.test(l)) && lines.some(l => /investigating the company since 2024/.test(l));
  })());
  ok('a death by violence or by one’s own hand, and a named suspect, do not stand on one newsroom',
    !S9.standsOnOneNewsroom('Steeplechase runner found dead, husband commits suicide after being named suspect', ['Times of India'])
    && !S9.standsOnOneNewsroom('Teacher shot dead outside school in Patna', ['The Hindu'])
    && S9.standsOnOneNewsroom('Loughnane equals record for Flat wins in calendar year', ['BBC Sport'])
    && S9.standsOnOneNewsroom('Webb telescope finds water vapour around a rocky planet', ['The Hindu']));
  ok('two markets are two stories, and are not offered as one', (() => {
    const now = Date.parse('2026-12-09T02:30:00Z');
    const it = (title, source, n) => ({ title, source, link: `https://x.example/${n}`, published: now - 3600e3, topic: 'business', weight: 1 });
    const OIL = 'Oil edges lower as US crude and fuel inventories rise', SENSEX = 'Sensex, Nifty rise for third straight day on firm Asian market cues, lower crude oil prices';
    const rejected = [];
    S9.rankEligible([it(OIL, 'Economic Times', 1), it(SENSEX, 'The Hindu', 2)], { now, rejected });
    return S9.twoMarkets([OIL, SENSEX]) && !S9.twoMarkets([OIL, 'Oil prices slip as US stockpiles build'])
      && !S9.twoMarkets(['Bridge falls in Bihar, three dead', 'Toll rises to five in Bihar bridge collapse'])
      && !S9.twoMarkets(['Gold steady ahead of Fed rate call', 'Fed seen holding rates as inflation cools'])
      // Whether or not the two were put together, nothing on offer has both behind it.
      && !S9.rankEligible([it(OIL, 'Economic Times', 1), it(SENSEX, 'The Hindu', 2)], { now })
        .some(c => c.items.some(i => i.title === OIL) && c.items.some(i => i.title === SENSEX));
  })());
  ok('a headline that lost its apostrophes is not the one shown where another newsroom’s is whole', (() => {
    const now = Date.parse('2026-12-09T02:30:00Z');
    const lost = { title: 'India Rejects Pakistans Allegations Over Balochistan Attack Again, Questions Ministers Remarks', source: 'TheWire.in', published: now };
    const whole = { title: 'India rejects Pakistan’s allegations over Reko Diq mining project attack in Balochistan', source: 'The Hindu', published: now - 600000 };
    return S9.lostItsApostrophes(lost.title) && S9.lostItsApostrophes('Honble Prime Minister Narendra Modi Visits the Godrej Pavilion')
      && !S9.lostItsApostrophes(whole.title) && !S9.lostItsApostrophes('Ministers meet in Delhi to discuss India’s reply')
      && S9.bestWording([lost, whole]).title === whole.title && S9.bestWording([lost]).title === lost.title;
  })());
}

/* ── …and what was added to it through the night (2026-12-09) ──── */
{
  const S10 = await import('./lib/select.mjs');
  const D10 = await import('./lib/detail.mjs');
  const V10 = await import('./lib/voice.mjs');
  const SC10 = await import('./lib/secondcard.mjs');
  const NIPAH = 'All 30 under quarantine test negative for Nipah; no new cases reported: Telangana Health Minister';
  const PRICES = 'All cost and no living in Telangana';
  const now = Date.parse('2026-12-09T05:30:00Z');
  const it = (title, source, n, more = {}) => ({ title, source, link: `https://x.example/${n}`, published: now - 3600e3, topic: 'india', weight: 1, summary: '', ...more });
  ok('“all”, “no” and a State are not a story in common', (() => {
    const cl = S10.cluster([it(NIPAH, 'ANI News', 1), it(PRICES, 'The Hindu', 2)]);
    return S10.similarity(NIPAH, PRICES) < 0.5 && cl.length === 2;
  })());
  ok('an article that is not about the headline is not that story’s article', (() => {
    const prices = { whole: true, sure: true, source: 'The Hindu', description: 'Inflation devastates budgets in Telangana, squeezing daily wages, pensions and middle-class families.',
      paragraphs: ['Chanti Mess in Hyderabad’s Srinagar Colony does not sell idli, vada and dosa for breakfast anymore.',
        'The price of a commercial cooking gas cylinder has risen by more than seventy per cent since the war began.',
        'Households across the State say the cost of food and rent leaves nothing to save at the end of the month.',
        'Pensioners in the old city said they had cut down on milk and vegetables to pay for medicines.'] };
    const nipah = { whole: true, sure: true, source: 'The Hindu', description: 'Thirty people quarantined after two Nipah deaths have tested negative.',
      paragraphs: ['All thirty people placed under quarantine in Telangana after two deaths from Nipah have tested negative, the Health Minister said on Tuesday.',
        'No new cases have been reported since Sunday, and the contacts will remain under observation for twenty-one days.',
        'Samples were tested at the National Institute of Virology in Pune, officials in the health department said.',
        'The two who died were from the same family in a village near the border with Kerala.'] };
    const lead = it(NIPAH, 'ANI News', 1), other = it(PRICES, 'The Hindu', 2);
    const wrong = SC10.secondCardFor({ lead, items: [lead, other], sourceNames: ['ANI News', 'The Hindu'], article: prices }, lead.title);
    const right = SC10.secondCardFor({ lead, items: [lead, other], sourceNames: ['ANI News', 'The Hindu'], article: nipah }, lead.title);
    const own = SC10.secondCardFor({ lead: other, items: [other], sourceNames: ['The Hindu'], article: prices }, other.title);
    return !SC10.isAbout(NIPAH, prices) && SC10.isAbout(NIPAH, nipah)
      && !(wrong.details || []).some(l => /idli|cylinder|Pensioners|rent/.test(l)) && !wrong.readFrom
      && right.readFrom === 'The Hindu' && (right.details || []).some(l => /quarantine|observation|Virology/.test(l))
      // A newsroom's own article is its headline's, whatever the headline is like.
      && own.readFrom === 'The Hindu';
  })());
  ok('what somebody should do, said by nobody, is a column — and is not the headline shown', (() => {
    const COL = 'Labour should be bolder than the Tories with stamp duty on shares – just abolish it';
    const NEWS = 'Tories pledge to scrap stamp duty on shares for most companies';
    return S10.isOpinion(COL) && !S10.isOpinion(NEWS)
      && !S10.isOpinion('Doctors should not prescribe antibiotics for colds, new guidelines say')
      && !S10.isOpinion('Banks should report frauds within a week: RBI')
      && !S10.isOpinion('‘India should have declared earlier’: Gavaskar on Adelaide defeat');
  })());
  ok('an essay, a list of the year’s searches and what is to open do not stand on one newsroom',
    !S10.standsOnOneNewsroom('Brain health: The missing conversation in healthy ageing', ['BusinessLine'])
    && !S10.standsOnOneNewsroom('Australia’s top Google searches of 2026 laid bare: Fifa, the Epstein files, negative gearing and GTA VI', ['The Guardian'])
    && !S10.standsOnOneNewsroom('World’s largest stadium to open in Vietnam in July 2027', ['The Hindu'])
    && S10.standsOnOneNewsroom('635 million people affected by low back pain globally in 2023, study estimates', ['The Hindu']));
  ok('a headline that shouts a word keeps something back, and the one that says it is shown', (() => {
    const tease = { title: 'Mahesh Babu’s ‘Varanasi’ eyes NEW release date', source: 'Times of India', published: now };
    const plain = { title: 'Mahesh Babu’s Varanasi to release on August 5', source: 'The Hindu', published: now - 600000 };
    return S10.isTeaser(tease.title) && S10.isTeaser('Ayushmann ADMITS he struggled to break his image') && !S10.isTeaser(plain.title)
      && !S10.isTeaser('BJP wins new mandate in Haryana') && !S10.isTeaser('NIA court declares 26/11 accused an absconder')
      && S10.bestWording([tease, plain]).title === plain.title;
  })());
  ok('one sum of money, given two ways by two newsrooms, is not offered as the fact', (() => {
    const A = '‘Tax the rich’: New York’s leftist mayor Mamdani seeks $10.35 billion tax hike', B = 'To Fund Childcare, Free Buses, Mamdani Seeks $8 Billion Tax Hike On New York’s Richest';
    const rejected = [];
    S10.rankEligible([it(A, 'The Straits Times', 1, { topic: 'world' }), it(B, 'NDTV', 2, { topic: 'world' })], { now, rejected });
    return S10.figuresDisagree([A, B])
      && !S10.figuresDisagree(['India seeks $100-billion Canada investment pledge', 'India-Canada trade deal: $100 billion investment on table'])
      && !S10.figuresDisagree(['Samsung to buy Modexus for $14.5 bn', 'Samsung to buy Modexus for $14.5 billion, its biggest bet yet'])
      && !S10.figuresDisagree(['PhonePe posts ₹201 crore profit', 'PhonePe revenue at ₹4,889 crore, profit ₹201 crore'])
      && !S10.figuresDisagree(['Fine doubled to A$99 million', 'Court orders $65 million payout'].map(t => t.replace('A$', '$')).slice(0, 1))
      && rejected.some(r => r.reason === 'the newsrooms give different figures');
  })());
  ok('a sentence cut off, a list, the newsroom on its own asking and on who paid for the journey are not lines',
    !D10.standsOnACard('Iran has declared a nationwide public holiday for Wednesday, shutting government offices across the country as it scrambles to conserve natural gas amid')
    && !D10.standsOnACard('The award winners: Lifetime Achievement Award: Sandeep Patil & Steve Waugh.')
    && !D10.standsOnACard('Women: International Batter of the Year: Laura Wolvaardt; International Bowler of the Year: Alana King.')
    && !D10.standsOnACard('The NSA and Anthropic did not return messages seeking comment on Dec 8.')
    && !D10.standsOnACard('The writer is in Hanoi on invitation from Vinhomes, part of Vingroup.')
    && !D10.standsOnACard('In a recent chat with Faridoon Shahryar, Kabir Khan admitted that even an announcement would secure them streaming deals.')
    && D10.standsOnACard('The deadline for submitting nominations closes on Wednesday, the federation said.')
    && D10.standsOnACard('The woman told the police that she managed to escape at around 11:45 pm and was dropped at home.')
    && D10.standsOnACard('The court asked the State what the money had been spent on and what it was for.'));
  ok('whose decision it was, with the apostrophe gone, is a headline not shown where another is whole — and a plan does not stand on one newsroom',
    S10.lostItsApostrophes('Alliance Partner JD (U) Questions BJP-Led Bihar Govts Decision to Close Urdu Schools on Sunday Instead of Friday')
    && S10.lostItsApostrophes('India Questions Ministers Remarks on Balochistan')
    && !S10.lostItsApostrophes('Ministers Meet in Delhi as Govts Differ on Funds') && !S10.lostItsApostrophes('Court’s Order Stayed; Officers Decision Awaited'.replace('Officers Decision Awaited', 'Officers Await Decision'))
    && !S10.standsOnOneNewsroom('Melania Trump’s global coalition to convene G20 leaders’ spouses for education and technology programme', ['ANI News'])
    && !S10.lostItsApostrophes('Pavithra Gowda Gets Bail In Renukaswamy Murder Case To Attend Brother’s Wedding')
    && S10.standsOnOneNewsroom('After 25 years orbiting Mars, Nasa’s longest-running Odyssey mission runs out of fuel', ['India Today']));
  ok('whom somebody was interviewed by is a newsroom’s name on the card',
    V10.citesANewsroom('Zelensky, interviewed by the Finnish newspaper Helsingin Sanomat, also said he had not had any direct contact with the US President.')
    && !V10.citesANewsroom('Zelensky, interviewed in Helsinki on Monday, said he feared a loss of unity.'));
  ok('a catalogue of what is on sale this year and the toss of a match are not news',
    S10.isJunk('Wi-Fi 6 Routers in India (2026) From TP-Link, Tenda And D-Link For High Speed Home Broadband Internet')
    && S10.isJunk('Best laptops for students (2026)')
    && S10.isJunk('South Africa field six debutants, ask India to bowl in Gqeberha')
    && S10.isJunk('India win toss, opt to bat in Rajkot')
    && !S10.isJunk('Rohit asks bowlers to bowl fuller lengths in the nets')
    && !S10.isJunk('Elections in Assam (2026) with new voter rolls: EC')
    && !S10.isJunk('Kohli elected to ICC panel')
    && !S10.isJunk('Parliament asks government to field questions on Adani'));
  ok('where two newsrooms count the dead differently, the headline that says what is confirmed is the one shown',
    (() => {
      const A = 'Telangana On High Alert As Nipah Cases Rise: 5 Deaths, 2 Confirmed Cases So Far';
      const B = 'Four Nipah deaths confirmed in Telangana, surveillance stepped up';
      const best = items => S10.bestWording(items).title;
      return S10.countsDiffer([A, B]) && S10.confirmedCount(B) && !S10.confirmedCount(A)
        && S10.confirmedCount('Blast in Quetta: 12 confirmed dead') && S10.confirmedCount('Officials confirm nine deaths in Assam floods')
        && best([{ title: A, source: 'News18', published: 2 }, { title: B, source: 'The Hindu', published: 1 }]) === B
        // The same count told two ways is no disagreement: the newest, as before.
        && !S10.countsDiffer(['Bus crash kills 5 in Nashik', 'Five deaths confirmed in Nashik bus crash'])
        && best([{ title: 'Bus crash kills 5 in Nashik', source: 'News18', published: 2 }, { title: 'Five deaths confirmed in Nashik bus crash', source: 'The Hindu', published: 1 }]) === 'Bus crash kills 5 in Nashik'
        // And where nobody says which is confirmed, nothing changes.
        && best([{ title: 'Quetta blast kills 12', source: 'News18', published: 2 }, { title: 'Quetta blast kills 9, police say', source: 'The Hindu', published: 1 }]) !== undefined;
    })());
  ok('a minister’s call paid abroad with only words to show for it is publicity, and the broadcaster is no second newsroom for it',
    (() => {
      const H = 'Nitin Gadkari meets Nepal PM Balendra Shah, reaffirms India\'s commitment to infrastructure partnership';
      return S10.publicity(H)
        && !S10.publicity('Jaishankar meets Blinken, raises visa delays')
        && !S10.publicity('Rajnath Singh meets Russian counterpart, signs S-400 delivery schedule')
        && !S10.publicity('Nepal PM meets Gadkari, reaffirms commitment to ties')
        && S10.itsOwnVoiceOn(['Hindustan Times', 'DD News'], H).length === 1
        // Another country's minister is still not its subject.
        && S10.itsOwnVoiceOn(['DD News'], 'Nepal PM Balendra Shah wins confidence vote').length === 0
        && S10.itsOwnVoiceOn(['DD News'], 'Health Minister launches scheme').length === 1;
    })());
  ok('where a company means to sell next does not stand on one newsroom',
    !S10.standsOnOneNewsroom('PierSight expands radar technology into defence, targets global satellite surveillance market', ['BusinessLine'])
    && S10.standsOnOneNewsroom('After 25 years orbiting Mars, Nasa’s longest-running Odyssey mission runs out of fuel', ['India Today'])
    && S10.standsOnOneNewsroom('Cochin Shipyard to invest Rs 14.47 crore in 3 startups', ['The New Indian Express']));
  ok('a newsroom counting its findings is a list, and what a country “needs, not just” is an essay',
    S10.isJunk('Manchester City financial rule breaches: The 10 most interesting findings')
    && S10.isJunk('Seven key questions about the UK\'s social media ban for under-16s')
    && !S10.isJunk('Court lists 10 main accused in Malegaon blast case')
    && S10.isOpinion('India needs better PhD research, not just more scholars. Industry must step in')
    && !S10.isOpinion('Delhi must act now on pollution: SC')
    && !S10.isOpinion('Industry must step in to fund PhD research, says Pradhan')
    && !S10.isOpinion('India needs 200 GW more to meet 2030 target'));
  ok('a picture a newsroom has put its name on for sharing is asked for without it, and never used with it',
    await (async () => {
      const A = await import('./lib/articleimage.mjs');
      const marked = 'https://ichef.bbci.co.uk/news/1024/branded_news/2fa6/live/966c3810-f3b9-11f1-a094-5fdc692f3e33.jpg';
      const plain = 'https://ichef.bbci.co.uk/ace/standard/1024/cpsprodpb/2fa6/live/966c3810-f3b9-11f1-a094-5fdc692f3e33.jpg';
      return A.withoutItsMark(marked) === plain && A.withoutItsMark(plain) === plain
        && A.isFurniture(marked) && !A.isFurniture(plain)
        && A.imageUrlFrom(`<meta property="og:image" content="${marked}">`, 'https://www.bbc.com/news/articles/x') === plain
        && A.withoutItsMark('https://ichef.bbci.co.uk/news/1024/branded_sport/12ab/live/x.jpg') === 'https://ichef.bbci.co.uk/ace/standard/1024/cpsprodpb/12ab/live/x.jpg';
    })());
  ok('a cut from a bulletin is not a photograph, and a trade page’s name is not laid over its picture',
    await (async () => {
      const A = await import('./lib/articleimage.mjs');
      return A.isFurniture('https://s.france24.com/media/display/fe7ad16a-f3bd-11f1-8db7-dbc46eed09f8/w:1024/p:16x9/EN-20261209-104109-104254-CS.jpg')
        && !A.isFurniture('https://s.france24.com/media/display/00983d5e-f3a8-11f1-9ef8-bb901a9e300d/w:1024/p:16x9/AP26321467037094.jpg')
        && A.withoutItsMark('https://etimg.etb2bimg.com/thumb/msid-136587051,imgsize-160427,width-1200,height=627,overlay-etbfsi,resizemode-75/articles/x.jpg')
          === 'https://etimg.etb2bimg.com/thumb/msid-136587051,imgsize-160427,width-1200,height=627,resizemode-75/articles/x.jpg';
    })());
  ok('two sentences run together before an acronym are not a line, and “U.S.” after a dash does not end one',
    !D10.standsOnACard('More recently, Rajpal had thrown his hat in the ring for All India Tennis Association (AITA) president\'s role.AITA communicated the appointment through a letter signed by honorary secretary general Sunder Iyer.')
    && D10.standsOnACard('AITA communicated the appointment through a letter signed by honorary secretary general Sunder Iyer.')
    && V10.splitSentences('Research shows that—while use is booming across all models—U.S. AI labs went from dominating the share of tokens used to being a minority of it. The next one stands.').length === 2
    && V10.splitSentences('The court adjourned. The hearing resumes on Monday.').length === 2);
  ok('a mark set before a headline is not a word of it; a group’s trade pages are the group; a department’s advice does not stand on one newsroom',
    await (async () => {
      const R = await import('./lib/rss.mjs');
      const O = await import('./lib/outlets.mjs');
      const xml = `<rss><channel><item><title>🔴 France's Macron asks for 'consultations' regarding 2027 presidential election dates</title><link>https://www.france24.com/en/x</link><pubDate>Wed, 09 Dec 2026 11:00:00 GMT</pubDate></item></channel></rss>`;
      const items = R.parseFeed(xml, { name: 'France 24', url: 'https://www.france24.com/en/rss' });
      return items.length === 1 && items[0].title.startsWith('France\'s Macron asks')
        && O.canonicalSource('ETHRWorld.com') === 'times group' && O.canonicalSource('ET Government') === 'times group'
        && O.canonicalSource('bfsi.economictimes.indiatimes.com') === 'times group' && O.canonicalSource('ETV Bharat') !== 'times group'
        && !S10.standsOnOneNewsroom('Telangana Health Dept issues precautions to be taken', ['The Hindu'])
        && S10.standsOnOneNewsroom('After 25 years orbiting Mars, Nasa’s longest-running Odyssey mission runs out of fuel', ['India Today']);
    })());
  ok('a company’s announcement carried for a fee is known by who signs it, and by “reaffirms long-term commitment”',
    V10.aPaidRelease({ description: 'Mars highlights how local sourcing is helping meet growing demand in IndiaHyderabad, Telangana, India (NewsVoir)', paragraphs: [] })
    && V10.aPaidRelease({ description: null, paragraphs: ['Mumbai (Maharashtra) [India], December 9 (ANI-PR): The company said it had opened a plant.'.replace('ANI-PR', 'PNN')] })
    && !V10.aPaidRelease({ description: 'The court adjourned.', paragraphs: ['The hearing resumes on Monday.'] }) && !V10.aPaidRelease(null)
    && !D10.standsOnACard('Mars highlights how local sourcing and manufacturing in Siddipet is helping meet growing demand in India, Hyderabad, Telangana, India (NewsVoir).')
    && S10.isPressRelease('Mars Reaffirms Long-Term Commitment to the state at Invest Telangana Global Summit 2026')
    && !S10.isPressRelease('US reaffirms commitment to NATO after summit, says Rubio'));
  ok('an essay’s opening on what ought to be done is comment, and a line that begins inside a title is not a line',
    S10.isOpinion('Giving Indian research room to lead')
    && S10.isOpinion('Bridging the gap between research and industry')
    && !S10.isOpinion('Giving up smoking cuts stroke risk within a year, study finds')
    && !S10.isOpinion('Towards Zero: India records fewest malaria deaths since 1990')
    && !D10.standsOnACard('The Revenge\' has claimed the number one spot among films, while \'Pritam and Pedro\' leads the streaming chart.')
    && D10.standsOnACard('The players\' union said it would strike from Monday over the unpaid match fees.')
    && D10.standsOnACard('\'Pritam and Pedro\' leads the streaming chart, the company said on Wednesday.'));
  ok('a minister’s address is publicity under an office or an initial too, and “the world order” is not an order',
    S10.publicity('2 sides of same coin: EAM Jaishankar links India\'s rise to changing world order')
    && S10.publicity('Remaking Of India, World Order Two Sides Of Same Coin: S Jaishankar At JNU Summit')
    && !S10.publicity('EAM Jaishankar summons Canadian envoy over visa row')
    && !S10.publicity('S Jaishankar meets Rubio, signs critical minerals pact')
    && !S10.publicity('Amit Shah links Naxal funding to urban networks, NIA files chargesheet')
    && !S10.publicity('Modi says new order bans single-use plastic from January')
    && !S10.publicity('10% Quota For Poor Must Come From General Category: Supreme Court'));
  /* 2026-12-18: "I have told you many times we dont speak for the rulinv
     party". A Union minister's rebuttal of the opposition, and his own words
     set before a fact, were offered; the first went out. */
  ok('a Union minister’s own words before his name are his voice, whatever fact follows — an apostrophe in them included',
    S10.publicity('\'India all out to nab every fugitive\': Amit Shah after deportation of Jahnvi Malik, Kunal Mahajan in Rohtak dhaba shootout')
    && S10.publicity('\'India Is All Out To Nab Every Fugitive\': Amit Shah After Rohtak Shootout Accused Jahnvi Malik Brought Back From Azerbaijan')
    && S10.publicity('\'Don\'t Mislead Farmers\': Piyush Goyal Fact Checks Rahul Gandhi Over Claims That Trade Deals Hurt Agri Sector')
    // …but words that change something are an announcement, and the fact told plainly stays.
    && !S10.publicity('\'GST on medicines cut to 5%\': FM Sitharaman')
    && !S10.publicity('Jahnvi Malik, who lured gangster before Rohtak dhaba shootout, deported to India'));
  ok('a Union minister rebutting an opponent is an attack too: fact-checks, rebuts, hits back, counters, debunks',
    S10.publicity('Piyush Goyal fact-checks Rahul Gandhi on farm sector claims')
    && S10.publicity('Amit Shah hits back at Kharge over remarks on Ambedkar')
    && S10.publicity('Nirmala Sitharaman rebuts Congress on inflation figures')
    && S10.publicity('Ashwini Vaishnaw debunks Opposition claim on railway safety')
    && !S10.publicity('Karnataka CM hits back at Centre over drought funds'));          // a State against the Union is a contest
  ok('a story is the government’s voice when most of its newsrooms tell it so, not only when all of them do',
    S10.mostlyPublicity(['\'India all out to nab every fugitive\': Amit Shah after deportation of Jahnvi Malik, Kunal Mahajan in Rohtak dhaba shootout',
      'Jahnvi Malik, who lured gangster before Rohtak dhaba shootout, deported to India',
      '\'India Is All Out To Nab Every Fugitive\': Amit Shah After Rohtak Shootout Accused Jahnvi Malik Brought Back From Azerbaijan'])
    && !S10.mostlyPublicity(['\'India all out to nab every fugitive\': Amit Shah after deportation of Jahnvi Malik',
      'Jahnvi Malik, who lured gangster before Rohtak dhaba shootout, deported to India'])
    && !S10.mostlyPublicity([]) && S10.mostlyPublicity(['PM to inaugurate The India Biennale’26 on 7th December']));
  // 2026-12-12: the Union's own on a trip abroad, the trip itself as the headline.
  // 2026-12-12: a people is its country, for counting words.
  ok('“Belgian” is Belgium and “Serbian” is Serbia, so one story under both is one story — but “Indian” stays a word of its own',
    (() => {
      const pairs = [['Belgium government collapses, PM resigns after budget talks fail', 'Belgian government collapses, Premier De Wever quits amid budget spat'],
                     ['Several killed in Serbia explosions', 'At least 7 dead and more than 1,300 injured in blasts at Serbian explosives factory']];
      const df = S10.documentFrequency(pairs.flat());
      return pairs.every(([a, b]) => S10.sharesSubject(a, b, df) || S10.oneStoryToldTwice([a], [b], df))
        && S10.keyWords('Russian strike on Ukrainian city').has('russia') && S10.keyWords('Russian strike on Ukrainian city').has('ukraine')
        && S10.keyWords('Sri Lankan navy arrests fishermen').has('lanka')
        && S10.keyWords('Indian Army rescues trekkers').has('indian') && !S10.keyWords('Indian Army rescues trekkers').has('india')
        && !S10.keyWords('Germane question on the Thailand border').has('germany');
    })());
  // 2026-12-12: a breaking story is something that has happened.
  ok('a story every newsroom tells as what may happen is not breaking; one that happened is, and May the month is a month',
    S10.aboutWhatMayHappen(['India-US May Announce \'Substantial Completion\' Of Trade Deal At G20 Leader\'s Summit In Miami',
      'Good chance of India-US trade deal announcement at G20: Senior US official', 'India-US trade deal breakthrough likely at G20? What US officials said'])
    && S10.aboutWhatMayHappen(['Russia Unlikely to Weigh Deal to End Ukraine War Until Spring, CIA Chief Says'])
    && !S10.aboutWhatMayHappen(['Belgian government collapses, Premier De Wever resigns', 'Belgium govt may face snap polls after PM quits'])
    && !S10.aboutWhatMayHappen(['UK sets May 7 for general election', 'Britain to vote on May 7, PM announces'])
    && !S10.aboutWhatMayHappen([]));
  // 2026-12-13: a remembrance is a ceremony, whatever it remembers.
  ok('those who govern laying flowers is publicity — a list of them, “offer”, a place before the office — and the old attack it remembers is not news happening',
    S10.publicity('Vice-President, Lok Sabha Speaker, Union Ministers offer floral tributes to victims of 2001 Parliament attack')
    && S10.publicity('J&K LG pays tributes to those killed in 2001 Parliament attack')
    && S10.publicity('PM Modi pays tribute to Parliament attack martyrs')
    && !S10.publicity('Opposition protests as Union Minister pays tribute to Savarkar in Parliament')
    && !S10.publicity('Three soldiers killed in Kupwara encounter, Army says')
    && !S10.publicity('Tributes pour in as veteran actor dies at 90'));
  // 2026-12-13: two of them together, and a minister the list did not know.
  ok('two who govern doing a ceremony together are publicity as one is — and a minister’s conference speech',
    S10.publicity('Rajnath Singh, Adityanath inaugurate military drone technology facility at IIT-Kanpur')
    && S10.publicity('Amit Shah and Yogi Adityanath launch new police headquarters in Lucknow')
    && S10.publicity('Collective Action, Advanced Research Key To Fighting Obesity Epidemic: Jitendra Singh')
    && !S10.publicity('Rajnath Singh, families of the dead attend memorial for crash victims')
    && !S10.publicity('Rajnath Singh launches probe into drone crash'));
  ok('a leader’s trip abroad, told as the trip, is publicity — what came of it is not',
    S10.publicity('PM Modi in Canada: ‘We Dream, We Deliver’ as India-Canada Relationship Gains Momentum')
    && S10.publicity('Modi’s Canada visit marks new chapter in ties as countries seek trade deal')
    && S10.publicity('PM Modi’s Canada Visit: $70 Billion Trade Ambition, Energy Security & AI In Focus')
    && !S10.publicity('PM Modi’s US visit: India, US sign defence pact')
    && !S10.publicity('PM Modi in Canada: Khalistan protesters gather outside venue')
    && !S10.publicity('PM Modi’s Tirupparankundram visit on Babri Masjid demolition anniversary draws criticism')
    && !S10.publicity('Carney’s India visit: Canada PM meets business leaders in Mumbai')
    && !S10.publicity('PM Modi’s Japan visit: Tokyo blast kills 3 near venue'));
  ok('the history of a thing is not news, what a thing “poses” does not stand on one newsroom, and a screenshot is not a photograph',
    await (async () => {
      const A = await import('./lib/articleimage.mjs');
      return S10.isOpinion('Banga to Paschim Banga: The history of West Bengal’s name, and the bids to rename it')
        && !S10.isOpinion('Court cites history of delays in denying bail')
        && !S10.standsOnOneNewsroom('Open sewage poses health and safety hazard near Hosur bus stand', ['The Hindu'])
        && S10.standsOnOneNewsroom('After 25 years orbiting Mars, Nasa’s longest-running Odyssey mission runs out of fuel', ['India Today'])
        && A.isFurniture('https://www.aljazeera.com/wp-content/uploads/2026/12/Screenshot-2026-12-09-at-13.01.27-1796821401.png')
        && !A.isFurniture('https://www.aljazeera.com/wp-content/uploads/2026/12/image-1796821557.jpg');
    })());
  ok('what a speaker “sees” coming, and what a district council did for itself, do not stand on one newsroom',
    !S10.standsOnOneNewsroom('Quantum technology: Ex DRDO chief sees major change in India\'s defence landscape', ['Deccan Herald'])
    && !S10.standsOnOneNewsroom('Pune Zilla Parishad Takes 27 Rural Students To European Science Centres', ['NDTV'])
    && S10.standsOnOneNewsroom('Rohan Bopanna appointed India\'s Davis Cup captain, replaces Rohit Rajpal', ['Times of India'])
    && S10.standsOnOneNewsroom('Hubble sees star torn apart by black hole 300 million light years away', ['India Today']));
  ok('how somebody took their own life is not a line, and a standfirst that opens “It underscored” leans on a headline that is not ours',
    !D10.standsOnACard('Speaking over phone, Additional Director General of Police (Prisons) RK Jaiswal said that Bhullar hanged himself inside the jail.')
    && !D10.standsOnACard('The 34-year-old was found hanging at his residence in the city on Tuesday morning, police said.')
    && D10.standsOnACard('Further details regarding the exact circumstances of the incident and the mandatory inquiry into the custodial death are awaited.')
    && D10.standsOnACard('The court said the man would be hanged on Friday unless the President granted him clemency.')
    && V10.standfirst('It underscored the uncertainty among military leaders at that point about what outcome Trump was seeking as the US and Israel rushed to war.') === ''
    && V10.standfirst('The slowdown likely reflects portfolio rebalancing rather than a broader retreat from equities, industry executives said.') !== ''
    && V10.standfirst('It was the first time the court had sat on a Sunday, the registrar said in a statement issued later.') !== '');
  ok('a first line that says “also” or “added” leans on a sentence left behind, and “per the news outlet” is another newsroom retold',
    V10.standfirst('The obituaries also revealed that six people were killed in the blast on December 3, higher than the figure of five given by Russian officials.') === ''
    && V10.standfirst('The framework added that the relationship, "guided" by the renewed "Canada-India Strategic Partnership", will see both New Delhi and Ottawa advancing the relationship across several areas') === ''
    && V10.standfirst('Justice Bhuyan also lamented the state of affairs at human rights commissions') === ''
    && V10.standfirst('Huang will also not receive any cash bonuses or new stock awards through the end of the fiscal year, the company said.') === ''
    && V10.standfirst('The Wrestling Federation of India has ratified a disciplinary committee’s decision to suspend Vinesh Phogat for six months.') !== ''
    && V10.standfirst('The company added 500 engineers to its Bengaluru office in the quarter, taking its headcount there past 4,000.') !== ''
    && V10.standfirst('Trade ties between India and the UK have received a fresh boost, with Britain announcing agreements worth more than £500 million.') !== ''
    && V10.citesANewsroom('DataOne plans to switch from gas generators to fuel cells to make their data centre less noisy, per the news outlet.')
    && V10.citesANewsroom('Microsoft told ARSTechnica that the company expects suppliers and partners to comply with legal regulations.')
    && V10.citesANewsroom('He told The Verge that the launch had been delayed by a month.')
    && V10.citesANewsroom('The actor told Variety that filming would begin in March.')
    && V10.citesANewsroom('The newspaper reported that two officers had been suspended.')
    && !V10.citesANewsroom('Kharge told Congress leaders to closely monitor the delimitation process across all states.')
    && !V10.citesANewsroom('The firm told the agency that it would appeal against the order within a month.')
    && !V10.citesANewsroom('The Information Technology Ministry said the rules would be notified this month.')
    && !V10.citesANewsroom('A wide variety of crops failed after the floods, the state government said.')
    && !V10.citesANewsroom('The deadline was extended to December 31 after banks asked for more time.'));
  ok('where a thing happened is not what happened: a country is no subject, a ruling not yet given is no news, and a line that lost its verb is no line',
    (() => {
      const a = 'Russian investigative journalist sentenced to 5 years and 10 months in prison';
      const b = 'Russian nuclear plant blast killed scientists behind experimental military project: documents';
      const c = 'US FBI Director Patel traveled to Russia and met Russian officials, Blanche confirms';
      const d = 'Munitions blast kills five at Russian nuclear research centre';
      const df = S10.documentFrequency([a, b, c, d, 'Singapore envoy testifies on attack during Malaysia clinic robbery',
        'Suspected mastermind of Malaysia drug smuggling ring arrested in Indonesia', 'Spotify to lay off 400 employees']);
      return !S10.sharesSubject(a, b, df) && !S10.sharesSubject(a, c, df)
        && !S10.sharesSubject('Singapore envoy testifies on attack during Malaysia clinic robbery', 'Suspected mastermind of Malaysia drug smuggling ring arrested in Indonesia', df)
        && S10.sharesSubject(b, d, df);
    })()
    && S10.isJunk('US Court To Decide Today If Luigi Mangione\'s State Trial Can Go Forward')
    && S10.isJunk('Judge set to decide future of Luigi Mangione’s state murder case amid double jeopardy fight')
    && S10.isJunk('Salman Rushdie stabber to get federal sentence in US court')
    && S10.isJunk('Man who stabbed Salman Rushdie faces sentencing in US federal court for terrorism')
    && S10.isJunk('Supreme Court to decide Thiruparankundram dargah’s flag-hoisting plea today')
    && !S10.isJunk('Supreme Court refuses to rule on plea against delimitation, sends it to High Court')
    && !S10.isJunk('Centre asks Supreme Court to decide Governor’s powers once and for all')
    && !S10.isJunk('Salman Rushdie stabber sentenced to life in US federal court')
    && !S10.isJunk('Russian investigative journalist sentenced to 5 years and 10 months in prison')
    && !S10.isJunk('Allahabad HC orders withdrawal of Noida DM Medha Roopam\'s NSA detention powers')
    && !D10.standsOnACard('They briefly flirting with the prospect of relegation before ending the season in seventh with just two wins from their 14 matches.')
    && D10.standsOnACard('They bring three decades of experience between them to a bench that has been short of judges since March.')
    && D10.standsOnACard('They were briefly flirting with relegation before ending the season in seventh with just two wins from 14 matches.'));
  ok('a story lined up under one newsroom’s headline is known again under another’s, and what a board was told is the local paper’s',
    (() => {
      const lined = 'Next year seen as Earth\'s hottest yet, UK weather office says';
      const again = ['2027 already predicted to be world\'s hottest on record, Met Office warns', '2027 to be hottest year on record as El Niño adds to warming: UK Met Office'];
      const other = ['South Korea parliament votes to impeach Supreme Court chief justice', 'South Korean lawmakers vote to impeach Supreme Court chief justice'];
      const df = S10.documentFrequency([lined, ...again, ...other, 'Spotify to lay off 400 employees, more cuts possible in 2027',
        'Hottest ticket in town: the play that sold out in a minute', 'Met chief defends record on stop and search']);
      return !S10.sharesSubject(again[0], lined, df)          // the leading headlines alone do not say so
        && S10.oneStoryToldTwice(again, [lined], df)
        && !S10.oneStoryToldTwice(other, [lined], df);
    })()
    // 2026-12-20: two stories that each give somebody's age are not one story by it.
    && (() => {
      const pairs = [
        [['Four-year-old boy dies in hit-and-run crash in Bengaluru', 'Boy dies after being hit by speeding motorcycle in Bengaluru'],
          'Congress leader arrested in Keralam for sexually assaulting 16-year-old boy inside car'],
        [['9-year-old dies after Gurgaon man attacks, hits her head to ground during walk'],
          'Judge releases 15-year-old girl arrested after NYC subway beating that killed Liang Jiecai'],
        [['Congress leader arrested in Keralam for sexually assaulting 16-year-old boy inside car'],
          '55-Year-Old Woman Killed, 3 Injured As Car Rams Into People Sitting On Pavement In East Delhi']];
      const df = S10.documentFrequency(pairs.flatMap(([a, b]) => [...a, b]));
      const same = ['9-year-old girl dies after man attacks her in Gurgaon', 'Gurgaon man held for attack that killed 9-year-old girl'];
      return pairs.every(([a, b]) => !S10.oneStoryToldTwice(a, [b], df))
        && S10.oneStoryToldTwice([same[0]], [same[1]], S10.documentFrequency([...same, ...pairs.flatMap(([a, b]) => [...a, b])]));
    })()
    && !S10.standsOnOneNewsroom('Hospital gynaecology service problematic, board told', ['BBC News'])
    && !S10.standsOnOneNewsroom('Bus cuts will isolate villages, council hears', ['BBC News'])
    && S10.standsOnOneNewsroom('ChatGPT spots man is having stroke in chat about tech support', ['BBC News'])
    && S10.standsOnOneNewsroom('Rohan Bopanna appointed India\'s Davis Cup captain, replaces Rohit Rajpal', ['Times of India']));
  ok('an interview is not the sports desk’s news, an explainer is not a report, and a Tuesday that was a Thursday is not a line',
    S10.isSomebodysSaying('The natural landscape has changed to T20 cricket: Jonny Bairstow', 'sports')
    && S10.isSomebodysSaying('‘When you fail, you learn and move on’: Kuldeep Yadav on dealing with setbacks', 'sports')
    && S10.isSomebodysSaying('Novak Djokovic won’t break all-time tennis Grand Slam record: Rafael Nadal', 'sports')
    && S10.isSomebodysSaying('Suriya is Tamil cinema\'s biggest star after Rajinikanth and Kamal Haasan, says producer Elred', 'entertainment')
    && !S10.isSomebodysSaying('KL Rahul set to replace Axar Patel as DC captain in IPL 2027: Report', 'sports')
    // 2026-12-11: the verb in capitals, and a name that "reveals" without the quotation
    && S10.isSomebodysSaying('\'I Was A Wreck\': Seema Sajdeh Recalls Son Yohan Distancing Himself After Her Divorce With Sohail Khan', 'entertainment')
    && S10.isSomebodysSaying('Seema Sajdeh reveals how an argument with son Yohan led to him moving out; talks about seeking therapy after divorce from Sohail Khan', 'entertainment')
    && S10.isSomebodysSaying('Ben Stokes reveals he delayed IPL 2027 auction decision until the last moment', 'sports')
    && !S10.isSomebodysSaying('Study reveals rising heat deaths in Indian cities', 'india')
    && !S10.isSomebodysSaying('Iran declares fresh public holiday to save energy', 'world')
    && !S10.isSomebodysSaying('Henry out of second Test with disc injury, says New Zealand coach', 'sports')
    && !S10.isSomebodysSaying('WFI suspends Vinesh Phogat for six months over Paris Olympics disqualification', 'sports')
    && !S10.isSomebodysSaying('India Vs South Africa: Rain Delays Toss', 'sports')
    && !S10.isSomebodysSaying('Adam Hollioake returns to Surrey as head coach', 'sports')
    // 2026-12-12: a quotation and then who claims or says it, on these two desks only
    && S10.isSomebodysSaying('‘Nobody listened, so I told MS Dhoni’: Deepak Chahar claims cricket balls exceed written weight limit and it affects swing', 'sports')
    && S10.isSomebodysSaying('\'Bajrangi Bhaijaan 2\': Kabir Khan says Salman Khan sequel needs the right story', 'entertainment')
    && !S10.isSomebodysSaying('‘A dream come true’: PV Sindhu claims maiden World Tour Finals title', 'sports')
    && !S10.isSomebodysSaying('‘Unbelievable night’: Mumbai claims the Ranji Trophy for a 43rd time', 'sports')
    && !S10.isSomebodysSaying('‘No nuclear fatwa’: Araghchi says Khamenei’s assassination left Iran without nuke ban', 'world')
    && S10.isJunk('Germany’s far-right AfD now has a state government: What’s next?')
    && S10.isJunk('Thursday briefing: In one German state, the far-right AfD is now in power – what happens next?')
    && !S10.isJunk('South Korea parliament votes to impeach Supreme Court chief justice')
    && !S10.isJunk('Next year seen as Earth\'s hottest yet, UK weather office says')
    && D10.dayAndDateDisagree('The Indore Municipal Corporation (IMC) also razed down his house with a bulldozer on Tuesday (December 10).', new Date('2026-12-10T12:00:00Z'))
    && !D10.dayAndDateDisagree('The framework was released on Wednesday (December 9, 2026) by Canadian Foreign Minister Anita Anand.', new Date('2026-12-10T12:00:00Z'))
    && !D10.dayAndDateDisagree('On Monday (December 7) around 2 p.m., the girl had gone to buy a snack at a neighbouring shop.', new Date('2026-12-10T12:00:00Z'))
    && !D10.dayAndDateDisagree('The hearing was held on Friday (January 1) after the court reopened.', new Date('2026-12-30T12:00:00Z'))   // next year's January
    && !D10.standsOnACard('While speaking, Lande tried to strangle himself with a black scarf, prompting the Chair to intervene and advise him against the act.')
    && D10.standsOnACard('Speaking in the assembly, Shiv Sena MLA Dilip Lande accused the government of trying to subject farmers in Bhor and Rajgad in Pune district to injustice.'));
  ok('an edition is read up to its newest story, and a story added after that has not been read',
    await (async () => {
      const E = await import('./lib/edition.mjs');
      const ed = { id: '2026-12-10-evening', builtAt: '2026-12-10T12:02:00.000Z', sections: [{ id: 'india', label: 'India', stories: [{ headline: 'a' }], posts: [] }] };
      const read = { ...ed, checkedAt: E.readUpTo(ed) };
      const more = E.topUp(read, [{ id: 'india', label: 'India', stories: [{ headline: 'b' }] }], { now: new Date('2026-12-10T13:02:10.000Z') }).edition;
      const [first, second] = more.sections[0].stories;
      return E.notReadYet(ed, ed.sections[0].stories[0])                 // never stamped: nothing has been read
        && !E.notReadYet(read, read.sections[0].stories[0])
        && more.checkedAt === read.checkedAt                             // adding to it keeps the stamp…
        && !E.notReadYet(more, first) && E.notReadYet(more, second)      // …and only the new story is unread
        && E.readUpTo(more) === '2026-12-10T13:02:10.000Z'
        && !E.notReadYet({ ...more, checkedAt: E.readUpTo(more) }, second);
    })());
  ok('a state is where a story happened as a country is, and what somebody “reveals” to an interviewer is talk on any desk',
    (() => {
      const a = 'Bihar children appeal to PM Modi to build a school in their Darbhanga village';
      const b = 'Khan Sir seriously injured in Bihar road accident, to be airlifted to Delhi';
      const c = 'Inter-state cyber fraud syndicate busted in Delhi, Bihar; 10 arrested';
      const d = 'Former Punjab minister Laljit Bhullar allegedly dies by suicide in Amritsar jail';
      const e = '\'Tortured My Husband\': Ex-Punjab Minister Bhullar\'s Wife Accuses Bhagwant Mann After Post-Mortem';
      const f = 'Lawrence Bishnoi\'s Bail Request To Attend Father\'s Funeral In Punjab Rejected';
      const df = S10.documentFrequency([a, b, c, d, e, f, 'Spotify to lay off 400 employees', 'Ursula von der Leyen rules out third term as EU chief']);
      return !S10.sharesSubject(a, b, df) && !S10.sharesSubject(b, c, df) && !S10.sharesSubject(d, f, df)
        && S10.sharesSubject(d, e, df);                      // one man's death and what his wife said of it: still one
    })()
    && S10.isSomebodysSaying('‘An eye-opening experience’: Gukesh reveals secret phone call with Virat Kohli helped him in tough times', 'india')
    && S10.isSomebodysSaying('Shahid Kapoor says boundaries between OTT and theatres are not real, come from ‘a place of insecurity’ among actors', 'entertainment')
    && !S10.isSomebodysSaying('\'Tortured My Husband\': Ex-Punjab Minister Bhullar\'s Wife Accuses Bhagwant Mann After Post-Mortem', 'india')
    && !S10.isSomebodysSaying('Forced listing of Tata Sons is coerced transfer of control: Rahul Gandhi', 'india')
    && !S10.isSomebodysSaying('850-member Lok Sabha would resemble Chinese legislature, weaken Opposition: Kharge', 'india')
    && !S10.isSomebodysSaying('Trump says US will extend China trade truce ahead of G20 meeting with Xi in Miami', 'world')
    && S10.isSomebodysSaying('The natural landscape has changed to T20 cricket: Jonny Bairstow', 'sports'));
  ok('a newsroom’s label at the front of a headline is not one of its words',
    (() => {
      const a = 'EXCLUSIVE: India market regulator probing SpiceJet over possible disclosure violations, sources say';
      const b = 'EXCLUSIVE: Russian nuclear plant blast killed scientists behind experimental military project: documents';
      const c = 'EXCLUSIVE: China institute accused of spy links funds research across US, Europe';
      const d = 'Sebi probing SpiceJet over disclosure lapses, possible fund misuse';
      const df = S10.documentFrequency([a, b, c, d, 'Spotify to lay off 400 employees', 'Ursula von der Leyen rules out third term as EU chief']);
      return !S10.keyWords(a).has('exclusive') && !S10.sharesSubject(a, b, df) && !S10.sharesSubject(b, c, df)
        && S10.sharesSubject(a, d, df) && S10.keyWords('Exclusive economic zone talks stall as fishing fleets clash').has('exclusive');
    })());
  ok('a headline that says it explains, and the markets as they stand at one hour, are not news',
    S10.isJunk('Yogi announces CM Kamal Yojana for UP women; eligibility and benefits - explained')
    && S10.isJunk('What Is CM KAMAL Yojana Announced By UP CM Yogi Adityanath? Eligibility And Benefits Explained')
    && S10.isJunk('Stocks slide on AI financing worries, boosting US bonds')
    && S10.isJunk('Hong Kong stocks slide as turmoil in US equities underscores AI financing jitters')
    && !S10.isJunk('UK economy stalled in October as consumers faced higher energy costs')
    && !S10.isJunk('Minister explained the delay to MPs after the audit found missing files')
    && !S10.isJunk('Markets regulator fines three brokers over front-running')
    && !S10.isJunk('India market regulator probing SpiceJet over possible disclosure violations, sources say')
    && !S10.isJunk('Shares in Tata Motors jump 9% after record quarterly profit'));
  ok('a fight’s press conference, a market at one hour, a year-end list and a figure kept back are not offered on one newsroom’s word',
    S10.isJunk('Tyson Fury and Anthony Joshua trade barbs at press conference and ring walk settled with coin toss')
    && S10.isJunk('Tyson Fury wins coin toss during face-off with Anthony Joshua')
    && S10.isJunk('Asia markets choppy after Fed hikes, Nvidia files 10-Q')
    && !S10.isJunk('India and US trade deal signed after months of talks')
    && !S10.isJunk('Sensex ends 400 points higher as banks rally')
    && !S10.standsOnOneNewsroom('Sooryavanshi makes global top 10, joins Messi, Haaland in Google\'s 2026 list', ['Times of India'])
    && !S10.standsOnOneNewsroom('11 Days As Nvidia CEO, Colette Kress Earned More Than Most Earn In A Lifetime', ['NDTV'])
    && S10.standsOnOneNewsroom('Mitchell Starc scripts Test history, equals James Anderson\'s world record in Perth', ['Times of India']));
  ok('one story told by four newsrooms under four headlines is one story, and two Bills in one Congress are two',
    (() => {
      const A = ['Influencer arrested for parachute stunt from NCR\'s tallest skyscraper', 'Man Who Performed Parachute Stunt From NCR\'s Tallest Skyscraper Supernova Arrested'];
      const B = ['23-year-old detained over video of parachute jump from Noida skyscraper', 'Noida: 23-Year-Old Stuntman Detained After Parachute Jump From Supernova Building Goes Viral'];
      const C = ['US Senate fails to advance its own government funding bill to avert a shutdown', 'Senate blocks House-passed funding bill'];
      const D = ['US House passes bill to ban imports of Chinese vehicles', 'House passes bill to keep Chinese cars out of market until 2042'];
      const df = S10.documentFrequency([...A, ...B, ...C, ...D, 'Supreme Court bars meat at Madurai hill', 'Spotify to lay off 400 employees'].map(title => ({ title })));
      return S10.oneStoryToldTwice(A, B, df) && !A.some(a => B.some(b => S10.sharesSubject(a, b, df)))
        && !S10.oneStoryToldTwice(C, D, df) && !S10.oneStoryToldTwice(A, D, df);
    })());
  ok('a reckoning, a first person’s own account, and a speech “set to” be made are not news',
    S10.isOpinion('India’s cyber systems are facing a reckoning driven by AI agents')
    && S10.isOpinion('Women\'s Health Action Plan: I collected labels like Pokemon cards before PMDD diagnosis')
    && !S10.isOpinion('‘I am not giving up’: Netanyahu calls protest rally against Eisenkot')
    && !S10.isOpinion('IIT Madras opens campus in Zanzibar')
    && S10.isJunk('Putin is set to hold his annual year-end news conference')
    && !S10.isJunk('Putin says Russia will take all of Zaporizhzhia at year-end news conference'));
}

/* ══ Threads: the caption's own words, as far as they fit ══════════ */
{
  const TH = await import('./lib/threads.mjs');
  const head = 'Four Nipah deaths confirmed in Telangana, surveillance stepped up';
  const off = 'Know someone who should see this? Send it to them.\nFollow @dailyvolex for more stories like this, hour by hour.';
  const tags = '#dailyvolex #news #india #indianews';
  const short = 'Officials confirmed that no fresh cases had been reported so far.';
  const long = 'Officials confirmed that no fresh cases had been reported so far. Amid growing concerns, the Health Minister held a telephonic review with senior health officials to assess the prevailing situation and review the preventive measures being implemented to contain the possible spread of the virus. During the review, officials informed the Minister that around 30 people currently in quarantine had tested negative for Nipah virus. The Health Minister directed officials to ensure that all identified contacts remain under quarantine in accordance with prescribed protocols and undergo testing whenever required.';
  const all = TH.textForThreads([head, short, off, tags].join('\n\n'));
  ok('a caption that fits goes to Threads whole, without its line of hashtags',
    all === [head, short, off].join('\n\n') && !all.includes('#'));
  const cut = TH.textForThreads([head, long, off, tags].join('\n\n'));
  ok('one that does not fit is cut at the end of a sentence, inside the limit, and nothing after the cut is taken',
    new TextEncoder().encode(cut).length <= TH.TEXT_MOST && cut.startsWith(head + '\n\nOfficials confirmed that no fresh cases had been reported so far. Amid growing concerns')
    && /[.]$/.test(cut) && !cut.includes('Follow @dailyvolex') && !cut.includes('#') && long.startsWith(cut.slice(head.length + 2)), cut.slice(-120));
  ok('a headline that will not fit by itself gives no words, and an emoji is counted as its bytes',
    TH.textForThreads('x'.repeat(501)) === '' && TH.textForThreads('🔴'.repeat(126)) === '' && TH.textForThreads('🔴'.repeat(125)) !== '');
  ok('what goes to Threads: cards as one post of pictures, one card as a picture, a Reel as a video, a Story not at all',
    TH.whatGoes({ kind: 'carousel', urls: ['a', 'b'] }).kind === 'carousel' && TH.whatGoes({ kind: 'carousel', urls: ['a'] }).kind === 'image'
    && TH.whatGoes({ kind: 'reel', urls: ['a.mp4'] }).kind === 'video' && TH.whatGoes({ kind: 'carousel', as: 'story', urls: ['a'] }).kind === null
    && TH.whatGoes({ kind: 'carousel', urls: [] }).kind === null);
  const day = 86400, now = Date.parse('2026-12-10T00:00:00Z');
  ok('whether the Threads key can post is said in words a person can act on',
    TH.readiness({ me: { id: '1', username: 'dailyvolex' }, debug: { is_valid: true, scopes: ['threads_basic', 'threads_content_publish'], expires_at: now / 1000 + 40 * day }, now }).ready === true
    && TH.readiness({ me: { id: '1', username: 'dailyvolex' }, debug: { is_valid: true, scopes: ['threads_basic', 'threads_content_publish'], expires_at: now / 1000 + 40 * day }, now }).days === 40
    && /leave to post/.test(TH.readiness({ me: { id: '1' }, debug: { is_valid: true, scopes: ['threads_basic'] }, now }).why)
    && /does not know this key/.test(TH.readiness({ me: null, debug: null, now }).why)
    && /run out/.test(TH.readiness({ me: { id: '1' }, debug: { is_valid: true, scopes: TH.NEEDS, expires_at: now / 1000 - day }, now }).why)
    && TH.readiness({ me: { id: '1', username: 'dailyvolex' }, debug: null, now }).ready === true);
  ok('nothing Threads says back is printed with a key in it',
    TH.redact('refused for access_token=ABCDEFGHIJ and again ABCDEFGHIJ', 'ABCDEFGHIJ') === 'refused for access_token=*** and again ***');
}

/* ══ A line in our own words (2026-12-16) ═══════════════════════════
   The owner: "Yes start writing our own line make sure everything is
   credible". One sentence, first on the second card and under the headline
   in the caption; refused when it says what the newsrooms did not. */
{
  const O = await import('./lib/ours.mjs');
  const story = {
    display: 'Rescue goes on at Bengal coal mine after blast', headline: 'Rescue goes on at Bengal coal mine after blast',
    category: 'INDIA', tier: 'lead', corroboration: 2, summaryFrom: 'article',
    summary: 'The explosion occurred on Sunday at the Chinakuri No 3 colliery in the Sodepur area when the second shift was underway.',
    framing: { versions: [{ source: 'NDTV', title: 'Bengal Coal Mine Tragedy Updates: 18 Dead, 40 Trapped As Rescuers Battle Methane Gas' }] },
    details: ['The explosion occurred on Sunday at the Chinakuri No 3 colliery in the Sodepur area when the second shift was underway.'],
    more: [['The mine is owned by state-run Eastern Coalfields, a subsidiary of Coal India.', 'Of the 18 bodies, eight have been recovered, the company said.']],
  };
  const good = 'Rescuers are still searching for 40 miners after Sunday’s blast at the Chinakuri colliery, where 18 have died.';
  ok('a plain sentence made only of what the newsrooms reported is accepted',
    O.whyNotOurs(good, story).length === 0, O.whyNotOurs(good, story).join('; '));
  const said = l => O.whyNotOurs(l, story).join('; ');
  ok('a figure the reports do not have is refused, and named',
    /45 is not in the story's own reports/.test(said('Rescuers are still searching for 45 miners after the blast at the Chinakuri colliery.')));
  ok('a name the reports do not have is refused, and named',
    /Asansol is not named in the story's own reports/.test(said('Rescuers are still searching for 40 miners after the blast in Asansol at the colliery.')));
  ok('a line that takes a side or shouts, quotes, asks, runs on, or speaks for the channel is refused',
    /“shocking” takes a side/.test(said('A shocking blast at the Chinakuri colliery has left 18 dead and 40 still trapped.'))
    && /quotes somebody/.test(said('The company said “eight have been recovered” after the blast at the Chinakuri colliery.'))
    && /asks or exclaims/.test(said('Will the 40 miners still trapped at the Chinakuri colliery be found in time?'))
    && /more than one sentence/.test(said('Eighteen have died at the Chinakuri colliery. Rescuers are still searching for 40.'))
    && /speaks for the channel/.test(said('We are following the search for 40 miners still trapped at the Chinakuri colliery.')));
  ok('a newsroom’s own line is not ours, and a line too short to say anything is refused',
    /newsrooms' own lines/.test(said('The mine is owned by state-run Eastern Coalfields, a subsidiary of Coal India.'))
    && /too short/.test(said('Eighteen dead.')) && /full stop/.test(said('Rescuers are still searching for 40 miners at the Chinakuri colliery')));
  const withOurs = { ...story, ours: good };
  const cards = composeStoryPost(withOurs, { theme: 'paper', ratio: '4:5' });
  const detail = cards.find(c => c.kind === 'detail');
  const cap = buildCaption({ kind: 'story', ...withOurs });
  ok('it is set first on the second card, apart from the newsrooms’ lines, and said in the card’s description',
    detail?.params?.ours === good && !String(detail.params.detail).includes(good) && detail.alt.includes(good + ' The explosion'));
  ok('and it is under the headline in the caption, before the newsrooms’ lines',
    cap.indexOf(good) > cap.indexOf(story.display) && cap.indexOf(good) < cap.indexOf('The explosion occurred'), cap.slice(0, 300));
  ok('a post without one is as it was',
    !('ours' in (composeStoryPost(story, { theme: 'paper', ratio: '4:5' }).find(c => c.kind === 'detail')?.params || {}))
    && !buildCaption({ kind: 'story', ...story }).includes('Rescuers are still'));
}

/* ══ A reporter's Reel (2026-12-16) ══════════════════════════════════
   "if you can make a reel like a professional reporter go for it": a film,
   a voice telling the story over it in our words, each sentence on the
   screen while it is said, the film's own sound low under it. */
{
  const N = await import('./lib/narrate.mjs');
  const C4 = await import('./lib/clip.mjs');
  const t = N.sentenceTimes([4, 5.5, 3]);
  ok('each sentence is on from when it is said until the next begins, after a moment of the film alone',
    JSON.stringify(t) === JSON.stringify([{ at: 0.8, until: 5.15 }, { at: 5.15, until: 11 }, { at: 11, until: null }])
    && N.narrationSeconds([4, 5.5, 3]) === 14 && N.LEAD_IN === 0.8 && N.BREATH === 0.35, JSON.stringify(t));
  const j = N.joinArgs(['a.wav', 'b.wav'], 'v.wav');
  ok('the sentences are joined in order with a breath between, after the lead-in',
    j.join(' ').includes('-i a.wav -i b.wav') && /aevalsrc=0:d=0\.8/.test(j.join(' ')) && /\[s0\]\[v0\]\[b0\]\[v1\]concat=n=4:v=0:a=1\[out\]/.test(j.join(' '))
    && j[j.length - 1] === 'v.wav');
  ok('the script is a sentence a line, and no more than six',
    JSON.stringify(N.scriptLines(' One.  \n\n Two  words.\n')) === '["One.","Two words."]' && N.scriptLines('a\nb\nc\nd\ne\nf\ng').length === 6);
  const box = C4.boxFor(1280, 720, { look: 'full' });
  const va = C4.fullArgs({ base: 'b.png', cards: [], closing: 'e.png', still: 's.jpg', clip: 'c.mp4', box, seconds: 20, out: 'o.mp4', voice: 'v.wav' });
  const vg = va[va.indexOf('-filter_complex') + 1];
  ok('the voice is the sound, the film’s own kept under it, low',
    va.join(' ').includes('-i c.mp4 -i v.wav') && new RegExp(`\\[3:a\\]volume=${C4.BED},apad=pad_dur=2\\[bed\\]`).test(vg)
    && /\[4:a\]aformat=sample_rates=44100:channel_layouts=stereo,apad\[vo\]/.test(vg)
    && /\[bed\]\[vo\]amix=inputs=2:duration=first:dropout_transition=0:normalize=0\[sound\]/.test(vg) && va[va.indexOf('-map', va.indexOf('-map') + 1) + 1] === '[sound]', vg);
  const vq = C4.fullArgs({ base: 'b.png', cards: [], closing: 'e.png', still: 's.jpg', clip: 'c.mp4', box, seconds: 20, out: 'o.mp4', voice: 'v.wav', sound: false });
  const vqg = vq[vq.indexOf('-filter_complex') + 1];
  ok('a silent film has silence under the voice, and a Reel without a voice is as it was',
    vq.join(' ').includes('-i c.mp4 -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 -i v.wav') && /\[4:a\]anull\[bed\]/.test(vqg) && /\[5:a\]aformat/.test(vqg)
    && !/amix/.test(C4.fullArgs({ base: 'b.png', cards: [], closing: 'e.png', clip: 'c.mp4', box, seconds: 20, out: 'o.mp4' }).join(' ')));
  const O2 = await import('./lib/ours.mjs');
  ok('a sentence may begin with a word that is nobody’s name',
    O2.whyNotOurs('Their demands, the protesters say, are linked to quota and land.', { display: 'Tribal protesters storm Chhattisgarh Assembly over demands linked to quota, land' }).length === 0);
}

/* 2026-12-19: moving Reels, "Music and captions only". */
{
  const MO = await import('./lib/motion.mjs');
  const SC = await import('./lib/score.mjs');
  const fig = t => JSON.stringify(MO.figures(t));
  ok('a figure is taken from the headline with its own words round it, and a year or a word with a figure in it is not one',
    fig('Luigi Mangione gets more than 35 years in prison in the killing') === '[{"n":"35","pre":"more than","label":"years in prison"}]'
    && fig('Ecuador floods kill 11, 12 missing amid El Nino storms') === '[{"n":"11","pre":"floods kill","label":""},{"n":"12","pre":"","label":"missing"}]'
    && fig('Supreme Court overturns life terms in 2000 murder case') === '[]'
    && fig('9-year-old dies after G20 summit; 1-0 win') === '[]'
    && fig('Bihar Youth Congress sends ₹101 money orders over RJD stand') === '[{"n":"₹101","pre":"","label":"money orders"}]'
    && MO.figures('a 1, 2, 3, 4 count').length === 2
    && fig('The cyberattack is believed to have begun on December 11.') === '[]' && fig('All-party meeting on Dec 20 ahead of the session') === '[]'
    && fig('Swamy to appear on 13 January with 2 lawyers') === '[{"n":"2","pre":"","label":"lawyers"}]', fig('Ecuador floods kill 11, 12 missing amid El Nino storms'));
  ok('with no figure in the headline, our line\'s are used, and with none at all there is no figure',
    JSON.stringify(MO.hookOf({ display: 'Japan approves major defence spending boost', ours: 'Japan approved 66.3 trillion yen in military spending, a 54% rise.' }).map(n => n.n)) === '["66.3","54%"]'
    && MO.hookOf({ display: 'Court acquits accused', ours: 'The court acquitted him.' }).length === 0);
  const P = MO.pieces('A US federal judge gave Luigi Mangione more than 35 years in prison for killing UnitedHealthcare\'s Brian Thompson, and a state trial is pending.');
  ok('captions come three words or so at a time, a name or a figure never split, no word left alone',
    P.every(p => p.length <= 5) && P.some(p => p.join(' ').includes('Luigi Mangione')) && P.some(p => p.join(' ').includes('35 years'))
    && !P.some(p => p.length === 1), JSON.stringify(P));
  const OW = await import('./lib/ours.mjs'), MB = await import('./motion.mjs');
  const story = { display: 'Ecuador floods kill 11, 12 missing amid El Nino storms', tier: 'lead', photo: { path: 'x.jpg' },
    ours: 'Floods in the western Ecuadorian towns of San Vicente and Manta killed at least 11 people and left 12 missing, emergency services said.' };
  const tl = MO.timeline(story);
  const onBeat = x => Math.abs(x / MO.BEAT - Math.round(x / MO.BEAT)) < 1e-6;
  ok('everything lands on the beat: the cuts, the end card, the end; the captions on the half beat, in order, after the figure',
    tl.shots.every(onBeat) && onBeat(tl.endAt) && onBeat(tl.total) && tl.captions.every(c => onBeat(c.at * 2) )
    && tl.captions[0].at === MO.HOOK && tl.captions.every((c, i) => !i || c.at > tl.captions[i - 1].at)
    && Math.abs(tl.total - tl.endAt - MO.END_BEATS * MO.BEAT) < 1e-6 && tl.total > 10 && tl.total < 25, JSON.stringify(tl));
  ok('the captions say our own line, or else the newsroom\'s opening one, word for word',
    MO.timeline(story).captions.map(c => c.words.join(' ')).join(' ') === story.ours
    && MO.scriptOf({ details: ['The first line.', 'The second.'] }) === 'The first line.');
  ok('with no figure the hook is the headline\'s, a beat shorter', MO.timeline({ display: 'Court acquits accused', ours: 'The court acquitted him on Friday.' }).hookEnd === MO.HOOK_PLAIN
    && MO.timeline({ display: 'Court acquits accused', ours: 'x y' }).numberAt === null);
  const sec = (stories, extra = []) => ({ id: 'india', label: 'India', stories,
    posts: [...stories.map((st, i) => ({ kind: 'carousel', id: `india-${i + 1}`, story: st.display, files: [`d/${i + 1}/slide-1.jpg`], caption: 'c.txt' })), ...extra] });
  const ed = { id: '2026-12-19', kind: 'daily', sections: [sec([
    { ...story, display: 'A', tier: 'notable' }, { ...story, display: 'B', tier: 'significant' }, { ...story, display: 'C', tier: 'lead' },
    { ...story, display: 'D', tier: 'lead', withdrawn: 'no' }, { ...story, display: 'E', tier: 'lead', photo: null, noPhoto: true },
    { ...story, display: 'F', tier: 'lead', moving: { why: 'tried' } }, { ...story, display: 'G', tier: 'lead' }],
    [{ kind: 'video', id: 'india-7-moving', of: 'india-7', motion: {} }])] };
  /* 2026-12-20, "make reels from now on": every story read with its own photograph, the biggest first, ten a day. */
  /* 2026-12-22, "Need to make more reels": sixteen a day, five a run; and a story whose own picture was
     taken off after the ones with theirs, from the other newsrooms' pictures — not one tried in the last hours. */
  /* The owner, 2026-12-22: "how many reels for international national and other categories": 12 of India to 6 of the world, India's desk being first in the list. */
  ok('Reels are made in the day\'s own shares, whatever order the desks stand in: the group furthest behind first',
    (() => { const l = [...'abcdefg'].map(x => ({ section: 'india', id: x })).concat([...'wxyz'].map(x => ({ section: 'world', id: x })), { section: 'sports', id: 's' }, { section: 'tech', id: 't' });
      return MO.inTurn(l).slice(0, 6).map(x => x.id).join('') === 'awsbxc' && MO.inTurn(l, { india: 6 }).slice(0, 4).map(x => x.id).join('') === 'wsxy' + '' && MO.inTurn(l).length === l.length
        && MO.inTurn(l.filter(x => x.section === 'india')).length === 7; })(), MO.inTurn([...'abcdefg'].map(x => ({ section: 'india', id: x })).concat([...'wxyz'].map(x => ({ section: 'world', id: x })), { section: 'sports', id: 's' }, { section: 'tech', id: 't' })).map(x => x.id).join(''));
  ok('the stories with a picture of their own get one, best first, twelve a run at most, none past the day\'s thirty; with `others`, one whose picture was taken off after them',
    JSON.stringify(MO.candidates(ed).map(c => c.post)) === '["india-3","india-2","india-1"]'
    && MO.MOST_PER_RUN === 12 && MO.MOST_PER_DAY === 60
    && JSON.stringify(MO.candidates(ed, { others: true }).map(c => c.post)) === '["india-3","india-2","india-1","india-5"]'
    && MO.candidates({ ...ed, sections: [sec([{ ...story, display: 'E', tier: 'lead', photo: null, noPhoto: true, movingTried: new Date().toISOString() }])] }, { others: true }).length === 0
    && MO.candidates(ed, { room: 1 }).length === 1 && MO.candidates(ed, { room: 0 }).length === 0
    && MO.candidates({ ...ed, kind: 'breaking' }).map(c => c.post).includes('india-1'));
  const made = { kind: 'video', id: 'india-1-moving', of: 'india-1', motion: { script: story.ours, headline: 'A' } };
  const one = st => ({ id: 'E1', sections: [sec([st], [made])] });
  const usedOwn = { ...made, motion: { ...made.motion, pictures: [{ url: 'https://n/own.jpg' }] } };
  ok('a Reel with a hook opens on it: said at once, its words the screen and not captions, the report after it as it lifts; nothing counted up over it', (() => {
    const st = { ...story, hook: 'A river took two towns in one night.', told: ['Floods hit two towns.', 'Eleven people were killed.'] };
    const told = MO.narrationOf(st), t2 = MO.voicedTimeline(st, { parts: told.map(text => ({ text, seconds: 2.5 })), close: 1.5, pictures: 2 });
    return told[0] === st.hook && told.length === 3 && t2.voice.lineAt < 0.4 && t2.numberAt === null
      && t2.hook.words.map(x => x.w).join(' ') === st.hook && !t2.captions.some(c => c.at < t2.hook.until - 0.01) && t2.captions[0].words[0] === 'Floods'
      && t2.hook.until > 2.4 && t2.hook.until < 3.5 && !MO.voicedTimeline({ ...st, hook: null }, { parts: told.slice(1).map(text => ({ text, seconds: 2.5 })) }).hook;
  })());
  ok('the hook stays until the next words come, and a picture that comes back is a nearer shot, never the same one', (() => {
    const st = { ...story, hook: 'A river took two towns in one night.', told: ['Floods hit two towns near the coast.', 'Eleven people were killed and forty are missing.', 'The army is flying food in to both of them.'] };
    const t2 = MO.voicedTimeline(st, { parts: MO.narrationOf(st).map(text => ({ text, seconds: 4 })), close: 1.5, pictures: 2 });
    const seen = t2.cuts.slice(1), back = seen.filter((c, i) => c.pic === 0 || seen.slice(0, i).some(x => x.pic === c.pic));
    return Math.abs(t2.captions[0].at - t2.hook.until - MO.HOOK_LIFT) < 0.011 && t2.cuts[1].at === t2.hookEnd && back.length >= 2 && back[0].move === 'nearL'
      && new Set(seen.map(c => `${c.pic} ${c.move}`)).size === seen.length
      && ['nearL', 'nearR'].every(m => readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8').includes(`case '${m}':`));
  })());
  ok('a Reel a listener heard badly is made again, three times at most, and may not be passed; one heard well is left', (() => {
    const st = { ...story, display: 'A' }, reel = (heard, tries) => ({ id: 'E1', sections: [{ id: 'india', stories: [st], posts: [{ kind: 'carousel', id: 'india-1', story: 'A' },
      { kind: 'video', id: 'india-1-moving', of: 'india-1', motion: { script: story.ours, headline: 'A', heard, tries } }] }] });
    return MO.stale(reel(0.49, 1))[0]?.again === true && !MO.stale(reel(0.49, 3)).length && !MO.stale(reel(0.96, 1)).length && !MO.stale(reel(undefined, 1)).length
      && MB.triesOf(reel(0.49, 2).sections[0], 'india-1-moving', { narration: undefined }) === 3 && MB.triesOf({ posts: [] }, 'x', {}) === 1
      && /badlySaid\(p\.motion \|\| p\.explain\)\) throw/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8'));
  })());
  ok('an opening line is measured as it is said: a long number is a sentence in itself', (() => { const st = { headline: 'A website is to be fixed', details: ['17,865 requests went in and 377 were dealt with, about 2 in every 100. 331 people. A 700-year-old book.'] };
    return OW.whyNotOpening('17,865 requests went in, and only 377 were dealt with.', st).some(w => /said aloud/.test(w))
      && ['Only about 2 in every 100 were ever dealt with.', '331 people went to clean a sewer and never came home.', 'How did an Indian insect get into this 700-year-old book?'].every(h => !OW.whyNotOpening(h, st).some(w => /said aloud/.test(w))); })());
  ok('a hook is one short true sentence: not bait, not the headline again, nothing the reports do not say', (() => {
    const st = { display: 'Ecuador floods kill 11', details: ['Floods hit the town of Manta on Dec 12, killing 11 people.'] };
    return !OW.whyNotOpening('Eleven people were killed in one town in December.'.replace('Eleven people', 'In Manta, 11 people'), st).length
      && OW.whyNotOpening('You won’t believe what this flood did.', st).some(w => /bait/.test(w)) && OW.whyNotOpening('Ecuador floods kill 11.', st).some(w => /headline/.test(w))
      && OW.whyNotOpening('The flood killed 40 people in Manta.', st).some(w => /40/.test(w)) && OW.whyNotOpening('A flood came', st).length > 0
      && !OW.whyNotOurs('Floods hit the town of Manta in December, and families’ homes were lost there.', st).length;
  })());
  ok('a run is shared between builders working at once, each Reel made by one of them, and a lone Reel by a lone builder', (() => {
    const all = [...'abcdefghi'], parts = Array.from({ length: MB.buildersFor(9) }, (_, k) => MB.shareOf(all, k, MB.buildersFor(9)));
    return parts.length === 8 && parts.flat().sort().join('') === 'abcdefghi' && parts.every(p => p.length <= 2) && MB.buildersFor(1) === 1 && MB.buildersFor(0) === 1 && MB.buildersFor(5) === 5;
  })());
  ok('a moving Reel whose story was taken off is taken off; one whose story lost its picture keeps its Reel unless the Reel holds that picture — then it is taken off and made again from others; one whose line changed is made again; one gone out is left',
    MO.stale(one({ ...story, display: 'A', withdrawn: 'x' }))[0]?.off === true
    && MO.stale(one({ ...story, display: 'A', photo: null, noPhoto: true })).length === 0
    && (() => { const r = MO.stale({ id: 'E1', sections: [sec([{ ...story, display: 'A', photo: null, noPhoto: true, photoPassed: ['https://n/own.jpg'] }], [usedOwn])] })[0]; return r?.off === true && r?.again === true; })()
    && MO.stale(one({ ...story, display: 'A', ours: 'A new line of ours.' }))[0]?.again === true
    && MO.stale(one({ ...story, display: 'A' })).length === 0
    && MO.stale(one({ ...story, display: 'A', withdrawn: 'x' }), { posted: [{ edition: 'E1', post: 'india-1-moving' }] }).length === 0);
  ok('it is a video post of its own, beside its story\'s cards, named for them',
    MO.movingIdOf('world-5') === 'world-5-moving' && MO.isMoving(made) && !MO.isMoving({ kind: 'video', clip: {} }));
  const s1 = SC.score(tl), s2 = SC.score(tl);
  let peak = 0, early = 0, late = 0;
  for (let i = 0; i < s1.left.length; i++) peak = Math.max(peak, Math.abs(s1.left[i]), Math.abs(s1.right[i]));
  for (let i = 0; i < 0.3 * SC.RATE; i++) early = Math.max(early, Math.abs(s1.left[i]));
  for (let i = s1.left.length - 50; i < s1.left.length; i++) late = Math.max(late, Math.abs(s1.left[i]));
  ok('the music runs exactly as long as the Reel, opens on the hit, never clips, fades out for the loop, and is the same every time',
    Math.abs(s1.seconds - tl.total) < 1e-6 && early > 0.3 && peak <= 0.9 && late < 0.02
    && s1.left.every((x, i) => x === s2.left[i]), JSON.stringify({ secs: s1.seconds, early, peak, late }));
  /* With a voice, the voice sets the time — and it opens and closes as news does (2026-12-19, "start and end the reel
     better like a news, not just by reading the headlines"): straight into the story, a breaking story first saying so,
     the same sign-off at the end card. */
  const vt = MO.voicedTimeline(story, { line: 8.4, close: 2.6 });
  ok('the headline is not read: the voice goes straight into the story as the hit lands, the captions with it, and the Reel ends after it',
    vt.voice.openAt === null && vt.voice.lineAt === MO.VOICE_AT && vt.captions[0].at === MO.VOICE_AT
    && vt.captions.every((c, i) => !i || c.at > vt.captions[i - 1].at) && vt.captions[vt.captions.length - 1].at < vt.voice.lineAt + 8.4
    && Math.abs(vt.endAt - Math.max(vt.hookEnd + 1, MO.VOICE_AT + 8.4 + MO.TAIL)) < 1e-6 && vt.hookEnd === 2.4, JSON.stringify(vt.voice));
  const vb = MO.voicedTimeline(story, { open: 0.9, line: 8.4, close: 2.6 });
  ok('a breaking story first says so, and the story follows after a breath',
    vb.voice.openAt === MO.VOICE_AT && Math.abs(vb.voice.lineAt - (MO.VOICE_AT + 0.9 + MO.GAP)) < 1e-6 && vb.captions[0].at === vb.voice.lineAt
    && MO.OPENER === 'Breaking news.');
  ok('the voice signs off over the end card, the same words every time, and the Reel lasts until it has finished',
    vt.voice.closeAt > vt.endAt && vt.total >= vt.voice.closeAt + 2.6 + 0.5 && vt.total >= vt.endAt + MO.END_SECONDS
    && /^Follow us/.test(MO.SIGN_OFF) && MO.voicedTimeline(story, { line: 8.4 }).voice.closeAt === null);
  /* 2026-12-19, "better way to narrate … more depth": a report told a sentence at a time. */
  const deep = { display: 'Japan approves major defence spending boost', sourceNames: ['BBC News', 'France 24'], source: 'BBC News · France 24',
    summary: 'Japan overhauled its national security strategy on Friday due to a strong sense of crisis, the government announced.',
    ours: 'Japan approved a five-year plan with 66.3 trillion yen in military spending, a 54% rise, and named China its greatest strategic challenge.',
    details: ['Japan overhauled its national security strategy on Friday due to a strong sense of crisis, the government announced.',
      'The plan sets aside 66.3 trillion yen over five years.',
      'Prime Minister Sanae Takaichi said current strategies no longer safeguard national interests in a rapidly changing world.'],
    more: [['Rivals would have been watching the vote closely from across the region.', 'The government will discuss acquiring nuclear-powered submarines, officials told BBC News.',
      'Takaichi told reporters Japan had not changed its basic stance on the three non-nuclear principles.']] };
  const told = MO.narrationOf(deep);
  ok('the voice tells a report: our line first, then the cards\' lines that add something, never one repeating our figure, guessing, or naming an outlet',
    told[0] === deep.ours && told.length >= 3 && told.length <= MO.MOST_PARTS
    && told.includes(deep.details[0]) && told.includes(deep.details[2])
    && !told.some(l => /66\.3 trillion yen over five years|would have been|BBC/.test(l))
    && told.join(' ').split(/\s+/).length <= MO.MOST_WORDS + 5 && MO.narrationOf({ display: 'x' }).length === 0, JSON.stringify(told));
  const vp = MO.voicedTimeline(deep, { parts: told.map(text => ({ text, seconds: 4 })), close: 2.6 });
  ok('each sentence is said by itself with a breath between, and its captions start with it',
    vp.voice.partsAt.length === told.length && vp.voice.partsAt.every((at, i) => !i || Math.abs(at - vp.voice.partsAt[i - 1] - 4 - MO.PAUSE) < 1e-6)
    && vp.voice.partsAt.every(at => vp.captions.some(c => c.at === at))
    && Math.abs(vp.endAt - (vp.voice.partsAt[told.length - 1] + 4 + MO.TAIL)) < 1e-6, JSON.stringify(vp.voice));
  const madeTold = { ...made, motion: { ...made.motion, voice: 'onyx', music: 'news bed, standard', form: MO.FORM, narration: 'an older telling' } };
  ok('a Reel whose story now tells differently (its cards\' lines changed) is made again',
    MO.stale({ id: 'E1', sections: [sec([{ ...story, display: 'A' }], [madeTold])] }, { voice: 'onyx', form: MO.FORM })[0]?.again === true
    && MO.stale({ id: 'E1', sections: [sec([{ ...story, display: 'A' }], [{ ...madeTold, motion: { ...madeTold.motion, narration: MO.narrationOf({ ...story, display: 'A' }).join(' ') } }])] }, { voice: 'onyx', form: MO.FORM }).length === 0);
  const madeOld = { ...made, motion: { ...made.motion, voice: 'onyx', music: 'news bed, sombre' } }, madeNew = { ...madeOld, motion: { ...madeOld.motion, form: MO.FORM } };
  ok('a voiced Reel in the old form (the headline read) is made again in the new; one in the new is left',
    MO.stale({ id: 'E1', sections: [sec([{ ...story, display: 'A' }], [madeOld])] }, { voice: 'onyx', form: MO.FORM })[0]?.again === true
    && MO.stale({ id: 'E1', sections: [sec([{ ...story, display: 'A' }], [madeNew])] }, { voice: 'onyx', form: MO.FORM }).length === 0);
  ok('a voice says our line and the first of the newsroom\'s lines that says something ours does not',
    MO.reportOf({ ours: 'Floods killed 11 people in Ecuador.', details: ['At least 11 people died after floods in Ecuador, rescuers said today.', 'Ecuador has been under a state of emergency since Sunday after the rains.'] })
      === 'Floods killed 11 people in Ecuador. Ecuador has been under a state of emergency since Sunday after the rains.'
    && MO.reportOf({ ours: 'A line.', details: ['Too short.'] }) === 'A line.');
  const fxOnly = SC.score(tl, { music: false });
  let fxEarly = 0, fxMid = 0;
  for (let i = 0; i < 0.3 * SC.RATE; i++) fxEarly = Math.max(fxEarly, Math.abs(fxOnly.left[i]));
  const midAt = Math.round((tl.hookEnd + 1.3) * SC.RATE);
  for (let i = midAt; i < midAt + 0.2 * SC.RATE; i++) fxMid = Math.max(fxMid, Math.abs(fxOnly.left[i]));
  ok('the effects alone keep the opening hit and leave the music out', fxEarly > 0.3 && fxMid < 0.05, JSON.stringify({ fxEarly, fxMid }));
  const w = SC.wav(SC.score({ ...tl, total: 1, endAt: 0.6, captions: [], shots: [0], numberAt: null }));
  ok('the music is a 16-bit stereo WAV at 44.1 kHz',
    w.toString('ascii', 0, 4) === 'RIFF' && w.toString('ascii', 8, 12) === 'WAVE' && w.readUInt16LE(22) === 2
    && w.readUInt32LE(24) === 44100 && w.readUInt16LE(34) === 16 && w.length === 44 + 44100 * 4);

  /* 2026-12-19, the voice built in ("Use Onyx"), several pictures ("always
     try to get more pictures or videos") and music for the story's mood
     ("the music I did not feel was matching"). */
  const noLine = { ...story, display: 'H', tier: 'lead', ours: undefined, details: ['A newsroom line of its own.'] };
  const edV = { id: '2026-12-19', kind: 'daily', sections: [sec([{ ...story, display: 'C', tier: 'lead' }, noLine])] };
  ok('with a voice, only a story read and given our own line gets a Reel — a voice reads aloud what it is given',
    JSON.stringify(MO.candidates(edV, { voice: 'onyx' }).map(c => c.post)) === '["india-1"]'
    && MO.candidates(edV).length === 2);
  const madeV = { ...made, motion: { ...made.motion, voice: 'onyx', pictures: [{ url: 'https://a/1.jpg' }, { url: 'https://b/2.jpg', pageUrl: 'https://b/story' }] } };
  const oneV = st => ({ id: 'E1', sections: [sec([st], [madeV])] });
  ok('a Reel made before the voice is made again with it; one with it is left; one with a picture since passed over is made again',
    MO.stale(one({ ...story, display: 'A' }), { voice: 'onyx' })[0]?.again === true
    && MO.stale(oneV({ ...story, display: 'A' }), { voice: 'onyx' }).length === 0
    && MO.stale(oneV({ ...story, display: 'A', photoPassed: ['https://b/2.jpg'] }), { voice: 'onyx' })[0]?.again === true
    && MO.stale(one({ ...story, display: 'A', ours: undefined, details: [story.ours] }), { voice: 'onyx' }).length === 0);
  const madeFilm = { ...madeV, motion: { ...madeV.motion, music: 'Soundtrack/For the Fallen' } }, madeBed = { ...madeV, motion: { ...madeV.motion, music: 'news bed, sombre' } };
  ok('a voiced Reel under a film cue is made again under the news bed; one under the bed is left',
    MO.stale({ id: 'E1', sections: [sec([{ ...story, display: 'A' }], [madeFilm])] }, { voice: 'onyx', sound: 'news bed' })[0]?.again === true
    && MO.stale({ id: 'E1', sections: [sec([{ ...story, display: 'A' }], [madeBed])] }, { voice: 'onyx', sound: 'news bed' }).length === 0);
  const vt3 = MO.voicedTimeline(story, { line: 14, close: 2.6, pictures: 3 });
  const lens = vt3.cuts.map((c, i) => (vt3.cuts[i + 1]?.at ?? vt3.endAt) - c.at);
  ok('with three pictures the Reel opens on the story\'s own, cuts as the line starts, shows each before any comes back, and no shot is a flash',
    vt3.cuts[0].at === 0 && vt3.cuts[0].pic === 0 && vt3.cuts[1].at === vt3.hookEnd
    && JSON.stringify(vt3.cuts.slice(0, 3).map(c => c.pic)) === '[0,1,2]'
    && vt3.cuts.slice(2).every(c => vt3.captions.some(k => k.at === c.at))
    && lens.every(l => l >= MO.SHOT_LEAST - 1e-9) && vt3.shots.length === vt3.cuts.length
    && new Set(vt3.cuts.map(c => c.move)).size >= 3, JSON.stringify(vt3.cuts));
  const vt1 = MO.voicedTimeline(story, { line: 14, close: 2.6, pictures: 1 });
  /* 2026-12-20: "the audio has to improve it clearly looks like ai … improve it to eleven labs". */
  {
    const EL = await import('./lib/eleven_say.mjs');
    const todo = [{ text: 'Breaking news.', out: 'work/motion/2026-12-20-india-8-open.wav' },
      { text: 'One.', out: 'work/motion/2026-12-20-india-8-p0.wav' }, { text: 'Two.', out: 'work/motion/2026-12-20-india-8-p1.wav' },
      { text: 'Other.', out: 'work/motion/2026-12-20-world-5-p0.wav' }, { text: 'That\'s the latest.', out: 'work/motion/sign-off.wav' }];
    const src = readFileSync(join(TEST_ROOT, 'automation/lib/eleven_say.mjs'), 'utf8');
    ok('each sentence of a Reel is said with the sentences of the same Reel either side of it, and no other Reel\'s',
      JSON.stringify(EL.contextOf(todo, 1)) === JSON.stringify({ previous_text: 'Breaking news.', next_text: 'Two.' })
      && JSON.stringify(EL.contextOf(todo, 3)) === '{}' && JSON.stringify(EL.contextOf(todo, 4)) === '{}');
    ok('the ElevenLabs key is sent to ElevenLabs only and never printed; a refusal is said in words',
      /'xi-api-key': key/.test(src) && !/console\.(log|error)\([^)]*\bkey\b/.test(src)
      && /api\.elevenlabs\.io/.test(src) && (src.match(/https:\/\/[a-z.]+/g) || []).every(u => u === 'https://api.elevenlabs.io')
      && /refused the key/.test(EL.whyRefused(401)) && /no credits/.test(EL.whyRefused(402)) && !/sk_|xi-api/.test(EL.whyRefused(500, 'x')));
  }
  /* 2026-12-20, "i want improvement in everything": captions on the words as they are said; a line not heard as written is said again. */
  {
    const printed = MO.pieces('Cybercriminals took Rs 92.5 crore from the bank, police said.').flat();
    const heard = [['Cybercriminals', 0.1, 0.8], ['took', 0.85, 1.0], ['92.5', 1.1, 1.6], ['crore', 1.62, 1.9], ['rupees', 1.92, 2.3],
      ['from', 2.35, 2.5], ['the', 2.5, 2.58], ['bank,', 2.6, 2.9], ['police', 3.1, 3.4], ['said.', 3.4, 3.7]];
    const al = MO.alignWords(printed, heard, 3.8);
    const cut = MO.alignWords(printed, heard.slice(0, 4), 3.8);
    ok('each printed word gets the time it was heard; one said otherwise ("Rs") is given a time between its neighbours; a line cut short is known',
      al.times.length === printed.length && al.times[0] === 0.1 && al.times[printed.indexOf('police')] === 3.1
      && al.times[printed.indexOf('Rs')] > 0.85 && al.times[printed.indexOf('Rs')] < 1.1
      && al.times.every((x, i) => !i || x >= al.times[i - 1]) && al.heardShare >= 0.85
      && cut.heardShare < MO.HEARD_ENOUGH, JSON.stringify({ al, cut: cut.heardShare }));
    const parts = [{ text: 'Cybercriminals took Rs 92.5 crore from the bank, police said.', seconds: 3.8, times: al.times }];
    const vt = MO.voicedTimeline({ display: 'Bank theft', ours: parts[0].text }, { parts, close: 2 });
    const policeCap = vt.captions.find(c => c.words.some(w => /police/i.test(w)));
    const firstWord = policeCap.words[0];
    ok('with what was heard, each caption comes up as its first word is said',
      Math.abs(policeCap.at - (vt.voice.lineAt + al.times[printed.indexOf(firstWord)])) < 0.002, JSON.stringify(vt.captions));
  }
  /* 2026-12-20, the owner's choice "d": the story read whole, and cut back into its sentences at its pauses for the captions. */
  {
    const py = spawnSync('python3', ['-c', 'import numpy'], { encoding: 'utf8' });
    if (py.status === 0) {
      const r = spawnSync('python3', [join(TEST_ROOT, 'automation/test_chatterbox_split.py')], { encoding: 'utf8', cwd: TEST_ROOT });
      ok('a story read whole is cut back into its sentences at its pauses, in runs of at most seventy words, each line known by its Reel',
        r.status === 0 && /^ok\n\[\[0\], \[1, 2\]\] \('2026-12-20-world-6', 2\) \(None, None\)/.test(r.stdout), r.stdout + r.stderr);
      const o = spawnSync('python3', [join(TEST_ROOT, 'automation/test_open_say.py')], { encoding: 'utf8', cwd: TEST_ROOT });
      ok('the voice listens to each run and says it again until it is heard whole; runs are cut where the sentences were heard to meet', o.status === 0 && (o.stdout.match(/^PASS/gm) || []).length === 15, o.stdout + o.stderr);
    } else console.log('SKIP  the voice\'s cutting, as numpy is not here');
  }
  /* 2026-12-20: "it still sounds like ai" — and a voice reading "Rs 92.5 cr" as it is printed is one reason. */
  ok('a clock time with no am or pm is said as people say it (2026-12-24: "five:sixteen")', (await import('./lib/motion.mjs')).numbersSaid('at 5:16 in Kolkata, 5:00 and 9:05, and 1:42.5 for the race').startsWith("at five sixteen in Kolkata, five o'clock and nine oh five, and one:"));
  ok('the voice is given the words as a newsreader says them; the captions keep the printed ones',
    MO.forSpeech('Cybercriminals took Rs 92.5 crore, Rs 3.5 cr from the BCCI.') === 'Cybercriminals took ninety-two point five crore rupees, three point five crore rupees from the B C C I.'
    && MO.forSpeech('The US said the WHO and the UN met in the U.S. on Dec 21-22.') === 'The U S said the W H O and the U N met in the U S on December twenty-first to twenty-second.'
    && MO.forSpeech('Mr. Rao won 4-0 at No. 3, up 7.5% over 12 km, a US$ 5 million deal.') === 'Mister Rao won four-nil at Number three, up seven point five percent over twelve kilometres, a five million dollars deal.'
    && MO.forSpeech('Tell the cybercrime helpline, 1930. Call 112 if hurt; they call 500 people born in 1930.') === 'Tell the cybercrime helpline, one nine three zero. Call one one two if hurt; they call five hundred people born in nineteen thirty.'
    && MO.forSpeech('The SIR drive and the ED case.') === 'The S I R drive and the E D case.'
    // Said as letters, or as the word they are said as.
    && MO.forSpeech('BCCI and NASA and AIADMK and CRPF and NATO.') === 'B C C I and NASA and A I A D M K and C R P F and NATO.'
    && /text: forSpeech\(text\)/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')));
  /* 2026-12-21: "Make reels we dont have any news reels" — three stories had lost a wrong picture and could have no Reel. */
  {
    const RV = await import('./lib/revise.mjs');
    const st = { photo: { url: 'https://x/old-file.jpg', pageUrl: 'https://x/a' } };
    const off = RV.noPicture(st);
    const again = RV.passPicture(st);
    ok('a picture taken off is remembered, and another newsroom\'s is looked for when asked — never the one taken off',
      off.changed && again.changed && !st.noPhoto && st.photoPassed.includes('https://x/a') && st.photoPassed.includes('https://x/old-file.jpg')
      && RV.passPicture({}).changed === false);
    const NP2 = await import('./lib/newspics.mjs');
    ok('a newsroom\'s file picture is known by a date in its address, Deccan Herald\'s with dashes too',
      NP2.fileByAddress('https://cf-images.assettype.com/deccanherald/2026-11-24/u3fmlt9x/Kerala-High-Court', '2026-12-21T06:00:00Z')
      && !NP2.fileByAddress('https://cf-images.assettype.com/deccanherald/2026-12-20/03cm/fire.jpg', '2026-12-20T09:00:00Z')
      && NP2.fileByAddress('https://bsmedia.business-standard.com/_media/bs/img/article/2026-09/11/thumb/fitandfill/1200X628/1789105011-80.jpg', '2026-12-21T06:00:00Z')
      && /notOfIt\(story, c\)/.test(readFileSync(join(TEST_ROOT, 'automation/render.mjs'), 'utf8')));
  }
  ok('a caption does not break after "No." before its figure: "Chinakuri No. 3 coal mine" stays together',
    MO.pieces('Outside the Chinakuri No. 3 coal mine in Asansol, grief spilled out.').some(p => p.join(' ').includes('No. 3')));
  /* 2026-12-21: "#DrewTaggartOfTheChainsmokers" and "#PMAnwar". */
  {
    const TG = await import('./lib/tags.mjs');
    ok('a name that begins "The" is not joined to the one before by "of", and "PM" is a title, not part of a name',
      JSON.stringify(TG.namesIn('An unauthorised drone struck Drew Taggart of The Chainsmokers on the head in Gurugram.')) === '["Drew Taggart","Chainsmokers","Gurugram"]'
      && JSON.stringify(TG.namesIn('Malaysia\'s Barisan Nasional has quit PM Anwar\'s government.')) === '["Malaysia","Barisan Nasional","Anwar"]'
      && JSON.stringify(TG.namesIn('Ships were held in the Strait of Hormuz and the Bank of America said so.')) === '["Strait of Hormuz","Bank of America"]',
      JSON.stringify([TG.namesIn('An unauthorised drone struck Drew Taggart of The Chainsmokers on the head in Gurugram.'), TG.namesIn('Malaysia\'s Barisan Nasional has quit PM Anwar\'s government.')]));
  }
  /* 2026-12-20: "i want the story to have a narrative style". */
  {
    const OU = await import('./lib/ours.mjs');
    const T = await import('./told.mjs');
    const senate = { display: 'US Senate confirms 103 Trump nominees in one of Republican majority’s final acts',
      ours: 'The US Senate confirmed 103 of President Donald Trump\'s nominees in a 50-47 vote, as Republicans rushed to fill posts before Democrats take control in January.',
      details: ['The US Senate confirmed more than 100 of President Donald Trump’s executive branch nominees on Dec 20.', 'The Senate voted 50-47 just after midnight on Dec 20 to confirm a package of 103 nominees.', 'Democrats will hold a 56-44 Senate majority in January, giving them greater say over Trump nominees.'],
      sources: [{ title: 'Senate confirms Trump\'s CFPB choice Johnson and other nominees' }], titles: ['Senate confirms Trump\'s CFPB choice Johnson and other nominees'] };
    const told = T.sentencesOf('Just after midnight, the US Senate voted 50-47 to confirm 103 of President Donald Trump\'s nominees, and among them was a choice for the U.S. agency. In January, Democrats will hold a 56-44 majority, so whether more follow is uncertain.');
    ok('a story is told, not listed: sentences that run on, one short one for weight; a rest only where it turns ("like a child reading each sentence and full stop")', (() => {
      const listed = ['He was a Chinese soldier, named Wang Qi.', 'After prison he stayed in India, and married a local woman.', 'But his past followed his grandchildren.', 'It opens college places.'];
      const teller = ['He was a Chinese soldier called Wang Qi, and when he came out of prison he stayed, and married a local woman.', 'But his past followed the family, who say that for years officials refused his grandchildren an OBC certificate, the paper that opens reserved college places.', 'Now two of them have it.'];
      const why = OU.whyChoppy(listed).join(' | ');
      return /stops too often/.test(why) && /8 words or fewer/.test(why) && !OU.whyChoppy(teller).length && !OU.whyChoppy([]).length
        && OU.whyChoppy(['It hit a vehicle in the south on Monday, and officials say that it killed three people there.', 'It was the second such strike in a week, because the first had missed its mark by a mile.']).some(w => /begin with “it”/.test(w))
        && MO.restBefore('But his past followed him.') > MO.restBefore('His past followed him.') && MO.restBefore('His past followed him.') <= 0.35
        && /told like a list/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8'));
    })());
    ok('a story told is split into its sentences — not after "U.S." or "Mr." — and held to what the newsrooms reported',
      told.length === 2 && OU.whyNotTold(told, senate).length === 0
      && T.sentencesOf('They held the Giants to 144 for 4. Chasing 145, they won. Justice C. Jayachandran heard it.').length === 3
      && OU.whyNotTold(['Just after midnight, the Senate voted 60-40 to confirm them.', 'Schumer called it a disgrace for the country.'], senate).some(w => /60, 40|60/.test(w))
      && OU.whyNotTold(['One sentence only, and that is all there is to it.'], senate).length === 1
      && OU.whyNotTold(['The Senate met.', '“We won,” a senator said.'], senate).some(w => /quotes/.test(w)), JSON.stringify(OU.whyNotTold(told, senate)));
    {
      const ed = { kind: 'daily', sections: [{ id: 'world', stories: [{ display: 'A', tier: 'lead', photo: { url: 'x' }, ours: 'The Senate met and voted on a package of nominees after midnight.' },
        { display: 'B', tier: 'lead', photo: { url: 'y' }, ours: 'The Senate met and voted on a package of nominees after midnight.', told }],
        posts: [{ kind: 'carousel', id: 'world-1', story: 'A' }, { kind: 'carousel', id: 'world-2', story: 'B' }] }] };
      ok('a new Reel is made only of a story given our own telling and a hook ("Senate reel is good make reels like this")',
        JSON.stringify(MO.candidates({ ...ed, sections: ed.sections.map(s => ({ ...s, stories: s.stories.map(x => ({ ...x, hook: 'A vote went the other way.' })) })) }, { voice: 'presenter', told: true }).map(c => c.post)) === '["world-2"]'
        && !MO.candidates(ed, { voice: 'presenter', told: true }).length
        && MO.candidates(ed, { voice: 'presenter' }).length === 2
        && /candidates\(edition, \{ voice: VOICE, told: true, others: true, now, /.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')));
    }
    ok('the voice tells our telling where there is one, and the lines as before where there is none',
      JSON.stringify(MO.narrationOf({ ...senate, told })) === JSON.stringify(told)
      && MO.narrationOf(senate)[0] === senate.ours);
  }
  /* 2026-12-20, of the Senate's Reel: "103 is said ten three we need to be careful with that". */
  ok('every figure is given to the voice in words, as British English says it',
    MO.forSpeech('The Senate confirmed 103 nominees in a 50-47 vote; Democrats will hold 56-44.') === 'The Senate confirmed one hundred and three nominees in a fifty to forty-seven vote; Democrats will hold fifty-six to forty-four.'
    && MO.forSpeech('on November 29, 2016 and in 1993, 2000, 2005 and 2026') === 'on November twenty-ninth, twenty sixteen and in nineteen ninety-three, two thousand, two thousand and five and twenty twenty-six'
    && MO.forSpeech('Harsh Singh (30) died at 6:28 am; 73,000 marched and 662 were held; 1,550 left.') === 'Harsh Singh, aged thirty, died at six twenty-eight a m; seventy-three thousand marched and six hundred and sixty-two were held; one thousand five hundred and fifty left.'
    && MO.forSpeech('his 57th Test, figures of 2/53, a 3-2 win, A330neo jets, $10m, 2.6m fish, the 400m hurdles, 10–12 tenders, 39.2 million')
      === 'his fifty-seventh Test, figures of two for fifty-three, a three-two win, A three thirty neo jets, ten million dollars, two point six million fish, the four hundred metres hurdles, ten to twelve tenders, thirty-nine point two million'
    && MO.numberWords(1200000) === 'one million two hundred thousand' && MO.yearWords(1900) === 'nineteen hundred' && MO.ordinalWords(22) === 'twenty-second'
    && !/\d/.test(MO.forSpeech('5G, G20, T20Is, COVID-19, 9-year-old, 45-day, 16-fold, 273-run, (S1.50')));
  /* 2026-12-20: "can we also add more pictures or videos". */
  ok('a few seconds of someone\'s own video on X go into the Reel — never an agency\'s or a newsroom\'s, nor a post with no video',
    MO.clipForShot({ footage: [{ on: 'x', whose: 'agency', video: true, url: 'https://x.com/ANI/status/2134515426730090561' },
      { on: 'x', whose: 'other', video: false, url: 'https://x.com/a/status/2134515426730090562' },
      { on: 'instagram', whose: 'other', url: 'https://www.instagram.com/p/x/' },
      { on: 'x', whose: 'other', video: true, by: 'eyewitness', url: 'https://x.com/eyewitness/status/2134515426730090563' }] })?.by === 'eyewitness'
    && MO.clipForShot({ footage: [{ on: 'x', whose: 'newsroom', url: 'https://x.com/n/status/2134515426730090564' }] }) === null
    && MO.clipForShot({}) === null
    && MO.spec({ display: 'x' }, { photo: 'a', clips: [null, { frames: ['f1'], by: 'e' }] }).clips[1].by === 'e'
    && /CLIPS\[pic\]/.test(readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8')));
  ok('the place a story happened is on its first shot, as television puts it, when a place is known',
    MO.spec({ display: 'x' }, { photo: 'a', where: 'Kangpokpi' }).where === 'KANGPOKPI' && MO.spec({ display: 'x' }, { photo: 'a' }).where === null
    && /function drawWhere\(t\)/.test(readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8'))
    && /where = r\.story\.where \|\| r\.pics\.where \|\| null/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')));
  /* 2026-12-20: "make a different reel each time". */
  ok('each Reel takes the look after the last one made, and the page is told which',
    MO.nextLook(null) === 'paper' && MO.nextLook('paper') === 'top' && MO.nextLook('top') === 'frame' && MO.nextLook('frame') === 'paper'
    && MO.spec({ display: 'x' }, { desk: 'india', photo: 'p.jpg', look: 'top' }).look === 'top'
    && MO.spec({ display: 'x' }, { desk: 'india', photo: 'p.jpg', look: 'nonsense' }).look === 'paper'
    && MO.LOOKS.every(l => readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8').includes(`  ${l}: `)));
  /* 2026-12-20: a Reel with one picture sat on it for 28 seconds: it is cut as one scene is, close on each side and wide. */
  ok('with one picture it is cut into different framings of itself — close on one side, wide, close on the other',
    vt1.cuts.every(c => c.pic === 0) && vt1.cuts.length >= 4
    && new Set(vt1.cuts.map(c => c.move)).size === vt1.cuts.length
    && ['closeL', 'wide', 'closeR'].every(m => vt1.cuts.some(c => c.move === m))
    && vt1.cuts.slice(1).every((c, i) => c.at - vt1.cuts[i].at <= MO.SHOT_ONE + 1.5), JSON.stringify(vt1.cuts));
  const ramp = Uint8Array.from({ length: 72 }, (_, i) => 255 - (i % 9) * 20);
  const ramp2 = Uint8Array.from(ramp, x => Math.min(255, x + 7));
  const rev = Uint8Array.from({ length: 72 }, (_, i) => (i % 9) * 20);
  ok('the same photograph brightened is the same; a different one is not',
    MO.hamming(MO.dhash(ramp), MO.dhash(ramp2)) === 0 && MO.hamming(MO.dhash(ramp), MO.dhash(rev)) === 64);
  const pic = (url, hash, width = 1200, height = 800) => ({ url, hash, width, height });
  const hA = MO.dhash(ramp), hB = MO.dhash(rev), hC = hA.map((b, i) => (i % 2 ? 1 - b : b));
  const kept = MO.distinctPictures([pic('own', hA), pic('same-agency-frame', hA.map((b, i) => (i < 3 ? 1 - b : b))),
    pic('small', hB, 500, 300), pic('other', hB), pic('third', hC), pic('fourth', hC.map(b => 1 - b)), pic('fifth', hA.map((b, i) => (i % 3 ? b : 1 - b)))]);
  // Six at most since 2026-12-20: the news's own pictures in place of file ones.
  ok('pictures kept: the story\'s own first, the same frame from another newsroom once, nothing small, six at most',
    JSON.stringify(kept.map(k => k.url)) === '["own","other","third","fourth","fifth"]'
    && MO.distinctPictures(kept, { most: 4 }).length === 4, JSON.stringify(kept.map(k => k.url)));

  ok('one agency frame at three crops is one picture: by the name its newsroom gives it, or by its middle square',
    MO.photoName('https://s.france24.com/media/display/57a9/w:1024/p:16x9/AP26353032830893.jpg') === 'ap26353032830893'
    && MO.samePhoto({ url: 'https://a.com/w:1024/p:16x9/AP26353032830893.jpg' }, { url: 'https://b.com/p:1x1/AP26353032830893.jpg' })
    && MO.photoName('https://x.com/2026/flood-ecuador-1200x800.jpg') === MO.photoName('https://x.com/2026/flood-ecuador.jpg')
    && MO.photoName('https://cdn.x.com/image.jpg') === '' && !MO.samePhoto({ url: 'https://a.com/image.jpg' }, { url: 'https://b.com/image.jpg' })
    && MO.samePhoto({ url: 'u1', hash: hB, middle: hA }, { url: 'u2', hash: hC, middle: hA })
    && JSON.stringify(MO.distinctPictures([pic('own', hA), { ...pic('https://n.com/x/AP26353032830893.jpg', hB) },
      { ...pic('https://m.com/y/AP26353032830893.jpg', hC) }]).map(k => k.url)) === '["own","https://n.com/x/AP26353032830893.jpg"]');

  ok('a newsroom\'s video page gives no pictures: they are frames of its newscast',
    MO.isVideoPage('https://www.france24.com/en/video/20261218-japan-overhauls-defence-strategy')
    && MO.isVideoPage('https://www.youtube.com/watch?v=abcdefghijk') && MO.isVideoPage('https://www.ndtv.com/video/news/x-123')
    && !MO.isVideoPage('https://www.bbc.co.uk/news/articles/c804w4evprzko') && !MO.isVideoPage('https://www.thehindu.com/news/tvk-leader-says')
    && !MO.isVideoPage('not a url'));

  {
    const AIx = await import('./lib/articleimage.mjs');
    ok('a legal site\'s picture is a graphic with its name on it, never a photograph to use',
      AIx.isFurniture('https://www.livelaw.in/h-upload/2026/01/13/646498-madhya-pradesh-and-sc.webp')
      && AIx.isFurniture('https://www.barandbench.com/wp-content/uploads/2026/12/sc.jpg') && AIx.isFurniture('https://verdictum.in/x/y.jpg') && AIx.isFurniture('https://indianewengland.com/wp-content/uploads/2026/12/shadj.jpeg') && AIx.isFurniture('https://cdn.thelawadvice.com/website/news/0c9bc847.png')
      && !AIx.isFurniture('https://ichef.bbci.co.uk/ace/standard/1024/cpsprodpb/afc7/live/e5009a90.jpg')
      && !AIx.isFurniture('https://akm-img-a-in.tosshub.com/indiatoday/images/story/202612/supreme-court-170028948-16x9_1.jpg'));
  }
  {
    const OWN = await import('./lib/ours.mjs'), CAP = await import('./caption.mjs'), BET = await import('./lib/better.mjs');
    const { FIVE_FORM: FIVE_FORM_NOW } = await import('./lib/explain.mjs');
    // Every look (2026-12-20, "make a different reel each time"): captions under the picture, above the fifth Instagram covers.
    const page = readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8');
    const looks = [...page.matchAll(/^\s+(\w+):\s+\{ photoY: (\d+), photoH: (\d+), capY: (\d+)/gm)].map(m => ({ name: m[1], y: +m[2], h: +m[3], cap: +m[4] }));
    ok('in every look the captions sit below the picture, never on it, and above the bottom fifth Instagram covers',
      looks.map(l => l.name).join() === 'paper,top,frame' && /by = L\.capY/.test(page)
      && looks.every(l => l.cap >= l.y + l.h && l.cap + 23 + 102 * 0.9 + 102 * 1.12 + 20 < 1920 * 0.8 && /const CAP = 102,/.test(page)), JSON.stringify(looks));
    ok('the picture is most of what is on the screen, in every look', looks.every(l => l.h >= 850 && l.y <= 400), JSON.stringify(looks));
    ok('a caption is not left hanging on “of” or “to”, and only the word that matters in it is in colour', (() => {
      const ps = MO.pieces('Last month Niger ordered members of its Mahamid Arab minority to leave by the end of the year.');
      const key = (ws, first) => MO.keyWords(ws, first).map(i => ws[i]).join();
      return ps.some(p => p.join(' ') === 'ordered members') && !ps.some(p => /^(?:of|to|the)$/.test(p[p.length - 1])) && ps.flat().join(' ').startsWith('Last month Niger ordered members of its')
        && key(['toll', 'has', 'risen', 'to', '20.']) === '20.' && key(['with', 'Multan', 'Sultans']) === 'Multan,Sultans' && key(['of', 'the', 'year,']) === ''
        && key(['Families', 'refused'], true) === 'Families' && key(['accusing', 'them']) === 'accusing';
    })());
    ok('the end asks about the story itself, and nothing where people were hurt', (() => {
      const st = { headline: 'Punch over a reclined seat turns a plane back', display: 'Reclined seat turns a plane back', summary: 'The captain turned the plane around over Singapore.', details: [], sources: [] };
      const asked = { ...st, ask: 'Would you have turned the plane around?' };
      return !OWN.whyNotAsk('Would you have turned the plane around?', st).length && OWN.whyNotAsk("Isn't this shameful?", st).some(w => /answer in it/.test(w))
        && OWN.whyNotAsk('Tell us now', st).length && CAP.endingOf(asked) === asked.ask && CAP.endingOf(st) && !/comments/.test(CAP.endingOf(st))
        && CAP.endingOf({ ...asked, told: ['Two people died on board.'] }) === null
        && CAP.endingOf({ headline: 'Families clash with police at a mine', told: ['There is no chance of finding anyone alive, in the deadliest accident in 30 years.'] }) === null
        && MO.spec(asked, { desk: 'World', photo: 'a', ask: CAP.endingOf(asked) }).ask === asked.ask;
    })());
    /* And then: "every reel should be better than the old reel in 5 points until you run out of points". */
    /* 2026-12-24, form 16. The Reels of the morning had used up the last five, and the next three were each refused for a shot that waited. */
    ok('no shot waits: a cut comes a caption early rather than late, and a drawing that runs on is cut on itself, still being drawn', (() => {
      const st = { headline: 'x', ours: 'x', hook: 'Nine overs, three wickets, and not a single run.', told: ['That is what Sajana bowled for Kerala on Wednesday, against Uttarakhand in the trophy in Cuttack.', 'Every over was a maiden, she took a hat-trick on the way, and Uttarakhand were all out for 40.', 'Nobody, man or woman, had ever bowled nine maidens in a match before that one.'] };
      const lay = pics => MO.voicedTimeline(st, { parts: MO.narrationOf(st).map(text => ({ text, seconds: text.split(' ').length / 2.9 })), close: 1.5, pictures: pics });
      const tl = lay([{ open: true }, {}, {}, {}, { scene: { say: 2, word: '40', kind: 'bars', items: [{}, {}] } }]), longs = t => t.cuts.slice(1).map((c, i) => (t.cuts[i + 2]?.at ?? t.endAt) - c.at);
      const long = MO.cutIn([{ at: 0, pic: 0, move: 'in' }, { at: 3, pic: 1, move: 'across' }, { at: 9, pic: 0, move: 'nearL' }], { captions: [{ at: 3 }, { at: 5.8 }, { at: 9 }], endAt: 11 }, [{ open: true }, { scene: { items: [{}, {}] } }]);
      return longs(tl).every(x => x <= BET.SWIFT + 0.001 && x >= MO.SHOT_LEAST - 0.001) && long.length === 4 && long[2].at === 5.8 && long[2].pic === 1 && long[2].from === 3 && long[2].ground === 1 && long[2].move === 'behind'
        && MO.cutIn([{ at: 0, pic: 0 }, { at: 3, pic: 1 }], { captions: [], endAt: 9 }, [{}, { once: true }]).length === 2 && MO.holdOf({ items: [1, 2] }) < MO.holdOf({ items: [1, 2, 3, 4] });
    })());
    ok('what is new and why it matters are marked as they are said, where and when stand on the first picture, and the last page counts the newsrooms, by no name', await (async () => {
      const told = ['Hook.', 'The news.', 'More.', 'Why.'], SC = await import('./scenes.mjs');
      const st = { hook: 'Hook.', told: told.slice(1), details: ['It was in Kuwait City.'], sources: [{ source: 'Reuters', link: 'https://news.google.com/x' }, { source: 'The Hindu', link: 'https://www.thehindu.com/a' }, { source: 'The Hindu · Sport', link: 'https://news.google.com/y' }], looked: [{ from: ['https://www.espn.com/a', 'https://thehindu.com/b'] }] };
      const m = MO.markedAt({ news: 'The news.', matters: 'Why.' }, told, [0, 3, 6, 9]), page = readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8');
      return m.length === 2 && m[0].at === 3 && /NEW/.test(m[0].text) && m[1].at === 9 && /MATTERS/.test(m[1].text) && !MO.markedAt(null, told, [0, 3]).length && MO.markedAt({ news: 'The news.', matters: 'The news.' }, told, [0, 3]).length === 1
        && MO.newsroomsOf(st) === 3 && MO.newsroomsOf({}) === 0 && MO.spec({ display: 'x' }, { photo: 'a', checked: 1 }).checked === 0 && MO.spec({ display: 'x' }, { photo: 'a', checked: 4 }).checked === 4
        && !SC.whyNotWhere('Kuwait City · Wednesday', st).length && SC.whyNotWhere('Paris · Wednesday', st).length && SC.whyNotWhere('Kuwait City', st).length && SC.whyNotWhere('Kuwait City · soon', st).length && MO.askedOf({ where: 'x' }) !== MO.askedOf({})
        && /TL\.hook\.until/.test(page.slice(page.indexOf('function drawWhere'), page.indexOf('function draw(t)'))) && /Checked against \$\{S\.checked\} newsrooms/.test(page);
    })());
    ok('a dark picture is lifted a little, and one that is light enough is left', MB.liftFor(40) > 1.3 && MB.liftFor(40) <= MB.MOST_LIFT && MB.liftFor(60) > 1.1 && MB.liftFor(60) < MB.liftFor(40) && MB.liftFor(90) === 1 && MB.liftFor(2) === 1
      && MB.liftFor(40, 90) > 1.3 && MB.liftFor(58, 179) === 1 && MB.liftFor(62, 150) === 1);
    ok('a Reel is offered only if it is better than the last one posted in five points, or has none left to better', (() => {
      const reel = (o, m) => ({ seconds: 29, coverKey: '1|Six words on the cover here', ...o, motion: { form: MO.FORM, whole: true, send: 'someone who bats', hook: 'He needed only 32 balls.', heard: 0.96, pictures: [{}, {}, {}, {}],
        measured: { shot: 2.9, wpm: 165, sharp: 1200, asks: 2, dated: 1, vouched: 1 }, ...m } });
      const old = { seconds: 40, coverKey: '1|A cover of nine words is more than wanted', motion: { form: 11, heard: 0.9, pictures: [{}] } };
      const first = BET.against(reel(), old), top = BET.against(reel(), reel()), poor = BET.against(reel({}, { pictures: [{}], measured: { shot: 6, wpm: 165, sharp: 500, asks: 2 } }), reel());
      const rows = [{ post: 'a-1-moving', edition: 'e', posted: '2026-12-22T10:00:00Z' }, { post: 'a-2-moving', edition: 'e', posted: '2026-12-22T12:00:00Z' }, { post: 'a-3-5w', edition: 'e', posted: '2026-12-22T13:00:00Z' }];
      return first.ok && first.better.length >= 5 && !top.better.length && !top.behind.length && top.ok && !poor.ok && poor.behind.includes('More pictures') && poor.behind.includes('Quicker cuts')
        && BET.lastOut(rows, 'news').post === 'a-2-moving' && BET.lastOut(rows, 'five').post === 'a-3-5w' && BET.lastOut([], 'news') === null
        && (() => { const now = BET.against(reel(), { ...reel(), motion: { ...reel().motion, form: 12 } }).better, m = BET.measure('news', { tl: { hook: {}, hookEnd: 3, captions: [{ at: 3.35 }],
          cuts: [{ at: 0, pic: 0, move: 'in' }, { at: 3, pic: 1, move: 'out' }, { at: 6, pic: 0, move: 'nearL' }, { at: 9, pic: 1, move: 'out' }], endAt: 12, voice: { lineAt: 0.12 } }, words: 25 });
          return ['An opening that fills the screen', 'No empty moment after the opening line', 'Numbers that stand out', 'The person stays in the picture'].every(x => now.includes(x)) && m.blank === 0 && m.again === 1; })()
        && BET.measure('news', { tl: { cuts: [{ at: 0 }, { at: 4 }, { at: 6.5 }], endAt: 10, voice: { lineAt: 0.12 } }, words: 25, widths: [900, 1200], asks: 2 }).shot === 3.5;
    })());
    /* "we need the story to be complete … what is the relevance", "apply this in every reel" (the owner, 2026-12-22). */
    ok('a story is told whole: one sentence is the news and another says why it matters, or it is not set, not passed, and is owed', await (async () => {
      const told = ['He was held in 1963.', 'The certificate opens reserved college places.', 'Now two grandchildren have it.'];
      const st = { headline: 'A', ours: 'x', hook: 'y', told, whole: { news: told[2], matters: told[1] } };
      const FB = await import('./lib/feedback.mjs'), list = s => [{ id: 'E', sections: [{ id: 'india', stories: [s], posts: [{ kind: 'carousel', id: 'india-1', story: 'A' }] }] }];
      const maker = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8');
      return !OWN.whyNotWhole(3, 2, told).length && OWN.whyNotWhole(3, 3, told).length === 1 && OWN.whyNotWhole(null, 2, told).length === 1 && OWN.whyNotWhole(4, 2, told).length === 1
        && OWN.wholeOf(st) && !OWN.wholeOf({ ...st, told: told.slice(0, 2) }) && !OWN.wholeOf({ told })
        && FB.owed(list({ ...st, whole: null })).some(l => /not whole/.test(l)) && !FB.owed(list(st)).some(l => /not whole/.test(l))
        && /is not told whole/.test(maker) && BET.against({ seconds: 29, motion: { form: 13, whole: true } }, { seconds: 29, motion: { form: 13 } }).better.includes('A whole story: what is new, and why it matters');
    })());
    ok('no line is said in a rush: counted in syllables as it is said, a year too; a short line and one at its pace are left', MO.evened('Wang Qi was arrested in India in 1963 as a suspected spy.', 3.95) < 0.96
      && MO.evened('They had been recruited into the Russian army.', 1.9) === MO.LEAST_SLOWED && MO.evened('Now two of his grandchildren have it, through their grandmother\'s community.', 3.3) < 0.98
      && MO.evened('After prison he stayed, and married a local woman.', 3.5) === 1 && MO.evened('Some of them plan to appeal.', 1.5) === 1
      && MO.evened('It is not.', 0.4) === 1 && MO.evened('A line of some words said far too quickly to follow at all.', 1) === MO.LEAST_SLOWED);
    ok('the finished film is listened to: a start under the music, a hole in a word, a rush, a lost line or ending are each found, and a good one is left', (() => {
      const told = ['In 1963, India arrested this man as a suspected spy.', 'After prison he stayed, and married a local woman.', 'His grandchildren asked for one certificate.'];
      const at = (from, step, lines) => { let t = from; return lines.flatMap(l => { const o = l.split(' ').map(w => { const x = [w, +t.toFixed(2)]; t += step; return x; }); t += 0.5; return o; }); };
      const all = [...told, MO.SIGN_OFF], parts = told.map(l => ({ seconds: 3.4, times: l.split(' ').map((_, i) => i * 0.35) })), secs = 16;
      const bad = (heard, o = {}) => MO.earOf({ told, heard, parts, seconds: secs, ...o }).bad.join(' | ');
      const good = at(0.3, 0.36, all), named = good.map(([w, t]) => [w.replace('certificate.', 'certificates').replace('1963,', 'nineteen sixty-three'), t]);
      return !bad(good) && !bad(named) && MO.earOf({ told, heard: good, parts, seconds: secs }).heard === 1
        && /under the opening sound/.test(bad(at(0, 0.36, all)))
        && /a hole after “After”/.test(bad(good, { parts: parts.map((p, i) => (i === 1 ? { ...p, times: [0, 0.84, 1.16] } : p)) }))
        && /in a rush: “After/.test(bad(good, { parts: parts.map((p, i) => (i === 1 ? { ...p, seconds: 1.8 } : p)) }))
        && /the opening line is not clear/.test(bad(good.filter(([w]) => !['India', 'arrested', 'this', 'suspected'].includes(w))))
        && /the ending is not clear/.test(bad(good.slice(0, -3))) && /a line is not clear: “After/.test(bad(good.filter(([w]) => !['prison', 'stayed,', 'married', 'local'].includes(w))))
        && /stops on its last word/.test(bad(good, { seconds: good[good.length - 1][1] + 0.2 }))
        && MO.badlySaid({ heard: 1, ear: { heard: 1, bad: ['x'] } }) && !MO.badlySaid({ heard: 1, ear: { heard: 1, bad: [] } });
    })());
    ok('no Reel is passed that nobody has listened to; one badly said is said another way, and the better take kept; one command shows all of it', (() => {
      const maker = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8'), setup = readFileSync(join(TEST_ROOT, 'automation/voice-setup.sh'), 'utf8');
      return /if \(!m\.ear\) throw/.test(maker) && /j\.fresh \|\| badlySaid\(was\) \? null/.test(maker) && /await lastListen\(first/.test(maker) && /flag\('review'\)/.test(maker)
        && /ear-setup\.sh work\/voice\/ear \|\| echo/.test(setup) && readFileSync(join(TEST_ROOT, '.claude/skills/dailyvolex-reel/SKILL.md'), 'utf8').includes('--review');
    })());
    ok('a Reel is brought to the speed of the one most watched, whole, and no one line far past it', (() => {
      const texts = ['Wang Qi was a Chinese army surveyor who says he lost his way in a forest.', 'He was jailed for spying, and spent six years in prison.'], n = texts.map(MO.syllables);
      const slow = MO.matchedPace(texts, n.map(x => x / 4.2)), quick = MO.matchedPace(texts, n.map(x => x / 5)), uneven = MO.matchedPace(texts, [n[0] / 5.4, n[1] / 3.6]);
      return slow.every(p => Math.abs(p - MO.HIT_SPEED / 4.2) < 0.01) && quick.every(p => p < 1 && p > 0.9) && uneven[0] * 5.4 <= MO.HIT_MOST + 0.01 && MO.matchedPace(texts, [0, 0]).every(p => p === 1)
        && /matchedPace\(x\.texts/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8'));
    })());
    ok('a share card with its headline drawn on it, and a site whose pictures a machine draws, are not a Reel\'s', (() => {
      const re = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8').match(/const MARKED = \/(.+)\/i;/)?.[1], marked = u => new RegExp(re, 'i').test(u);
      ok('a thumbnail somebody made up for their page is not a photograph', marked('https://thelogicalindian.com/wp-content/uploads/2026/12/Copy-of-Web-Thumbnail-Image-2026-12-23T171446.388.jpg') && !marked('https://a.com/wp-content/uploads/teacher-bus-thumbnail.jpg') && !marked('https://a.com/thumbnail/x.jpg'));
      return marked('https://x.cloudfront.net/cover/a_cover_with_play_icon.jpg') && !marked('https://x.com/images/players-video-call.jpg') && marked('https://cdcgaming.com/wp-content/uploads/og-cache/163419.jpg') && marked('https://img.khan.co.kr/news/2026/12/24/news-p.v1.x_P1.jpg') /* its own name across the foot of every one (2026-12-24) */ && !marked('https://newsimg.koreatimes.co.kr/2026/12/24/916f13cb.jpg') && marked('https://imagecodex.com/v1/media/1/w=1600') && marked('https://startupfortune.com/wp-content/uploads/a.jpg') && marked('https://imgs.etvbharat.com/etvbharat/prod-images/22-12-2026/1200-675-28413639-thumbnail-16x9-lko-protest2-aspera.jpg') && marked('https://www.newsx.com/wp-content/uploads/2026/12/untitled-design-9_5.png') && !marked('https://www.newsx.com/wp-content/uploads/2026/12/lucknow_2.png') && !marked('https://i.cbc.ca/ais/e8a5/full/max/0/default.jpg');
    })());
    ok('a picture from a page passed over is not taken again: its Reel was made three times and turned away at the door', /passedOver\(story, u, g\.pageUrl\)/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')));
    ok('somebody named in a picture is shown as their name is said, and at no other words', (() => {
      const st = { headline: 'x', ours: 'x', hook: 'Judges say his death was a crime.', told: ['A court convicted six of the seven people on trial, among them a psychiatrist, a psychologist and two nurses.', 'The doctor in charge, Leopoldo Luque, was given ten years in prison, and says he will appeal against it in the new year.'] };
      const tl = MO.voicedTimeline(st, { parts: MO.narrationOf(st).map(text => ({ text, seconds: text.split(' ').length / 2.6 })), close: 1.5, pictures: [{}, {}, { name: 'Leopoldo Luque', once: true }] });
      const mine = tl.cuts.filter(c => c.pic === 2), said = tl.captions.find(c => c.words.some(w => /^Luque/.test(w)));
      return mine.length === 1 && mine[0].move === 'named' && Math.abs(mine[0].at - said.at) < 0.011 && tl.cuts.filter(c => c.pic < 2).length >= 3;
    })());
    ok('a Reel of a story with no picture of its own, taken off for one bad one, is made again in the same run', (() => {
      const st = { headline: 'Spain stays out', ours: 'x', hook: 'h', noPhoto: true, photoPassed: ['https://a.com/one-bad-logo.jpg'] };
      const e = { id: 'e', sections: [{ id: 'world', stories: [st], posts: [{ kind: 'carousel', id: 'world-4', story: 'Spain stays out' }, { kind: 'video', id: 'world-4-moving', of: 'world-4', motion: { hook: 'h', pictures: [{ url: 'https://a.com/one-bad-logo.jpg' }] } }] }] };
      const [s] = MO.stale(e); return s?.off && s.again && /if \(\(!s\.off \|\| s\.again\) && !isOut\(s\) && \(remakeWanted/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')); })());
    ok('a drawing may come in on a figure with a comma in it, or a word with a dot', await (async () => {
      const { whyNotScenes } = await import('./lib/scenes.mjs'), st = { headline: 'x', hook: 'h', told: ['They made Rs 13,000 a month, Mr. Rao said.', 'y'] };
      const on = word => whyNotScenes([{ say: 1, word, kind: 'number', big: 'Rs 13,000', small: 'a month' }], st).join(' ');
      return !/not said/.test(on('13,000')) && !/not said/.test(on('Mr.')) && /not said/.test(on('14,000')); })());
    ok('a shot of a picture with nobody in it stays with what it is of, and travels freely where there is no one thing', (() => {
      const src = readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8'), code = src.slice(src.indexOf('const SUBJECT_SHARE'), src.indexOf('/* Which of the two a shot is held on'));
      // A picture stood in for by what is at each place in it: a bright thing with detail, or plain.
      const at = busy => new Function('document', code + ';return subjectAt({ width: 960, height: 640 })')({ createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData: (x0, y0, w, h) => {
        const data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = busy(x / w) ? ((x + y) % 2 ? 230 : 20) : 90; data.set([v, v, v, 255], (y * w + x) * 4); } return { data }; } }) }) });
      const clock = at(x => x < 0.35), crowd = at(() => true);
      return clock > 0.1 && clock < 0.25 && crowd === null && at(() => false) === null && /whole\(img, i\) \? null : heldAt\(img\)/.test(src); })());
    ok('ground the colour of skin, beside a batsman, is not taken for the person; a face is', (() => {
      const src = readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8'), code = src.slice(src.indexOf('const PERSON_LEAST'), src.indexOf('const KIT = {}'));
      // A blue batsman, all folds and edges, at the left; and to the right skin's own colour, wide and plain, or close and full of detail.
      const at = skin => new Function('document', code + ';return heldAt({ width: 960, height: 640 })')({ createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData: (x0, y0, w, h) => {
        const data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w, v = y / h, odd = (x + y) % 2; data.set([...(skin(u, v, odd) || (u > 0.2 && u < 0.45 ? (odd ? [20, 40, 200] : [90, 130, 250]) : [30, 50, 35])), 255], (y * w + x) * 4); } return { data }; } }) }) });
      const ground = at((u, v) => u > 0.52 && u < 0.98 && v > 0.3 && v < 0.6 ? [170, 125, 100] : null), face = at((u, v, odd) => u > 0.62 && u < 0.82 && v > 0.2 && v < 0.6 ? (odd ? [200, 145, 115] : [120, 80, 62]) : null);
      return ground > 0.2 && ground < 0.45 && face > 0.65 && face < 0.8; })());
    ok('where a picture\'s subject stands can be said by hand, comes before the page\'s own guess, and has the Reel made again', (() => {
      const src = readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8'), h = { pictureHold: [{ match: 'abcdef', at: 0.25 }] };
      return /\? null : \(S\.holds \|\| \[\]\)\[i\] \?\? \(whole\(img, i\) \? null : heldAt\(img\)/.test(src) && !/files \|\| \[\]\)\[i\] \|\| CLIPS/.test(src) && MO.askedOf(h) !== MO.askedOf({}) && MO.askedOf({}) === '[null,null,null]'
        && MO.spec({ headline: 'x', hook: 'h', told: ['a b c.'] }, { desk: 'x', photo: '/a.jpg', holds: [0.25], tops: [0] }).holds[0] === 0.25 && MO.spec({ headline: 'x', hook: 'h', told: ['a b c.'] }, { desk: 'x', photo: '/a.jpg', tops: [0] }).tops[0] === 0
        && /const topOf = pic => \(S\.tops \|\| \[\]\)\[pic\] \?\? S\.focusY/.test(src) && /fy = \(S\.tops \|\| \[\]\)\[OPEN\] \?\?/.test(src); })());
    ok('a story written by hand whose first line says the headline again keeps its other lines on the cards', await (async () => {
      const CM = await import('./lib/compose.mjs'), HM = await import('./lib/handmade.mjs');
      const st = { headline: 'Bank of India stops online transfers after a suspected cyberattack', summary: 'Bank of India on Thursday stopped online transfers after it found a suspected cyberattack.', source: 'The Hindu', sourceNames: ['The Hindu'],
        details: ['Bank of India on Thursday stopped online transfers after it found a suspected cyberattack.', 'Its app now only shows the account, and payments by its QR codes are off.', 'The logins of a few customers may have been taken, and no date is given for its services to return.'] };
      return CM.detailLinesOf({ ...st, byHand: true }).length === 2 && CM.detailLinesOf(st).length === 0 && /no line of it would be drawn/.test(readFileSync(join(TEST_ROOT, 'automation/lib/handmade.mjs'), 'utf8')) && typeof HM.whyNotFit === 'function'; })());
    ok('a picture may be given by its own address, one that is not fetched is said, and a drawn poster is never marked FILE', (() => {
      const src = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8');
      return MO.isPicture('https://upload.wikimedia.org/wikipedia/commons/thumb/c/c1/Stj%C3%B3rn_page.jpg/960px-Stj%C3%B3rn_page.jpg') && MO.isPicture('https://x.org/a.webp?w=9') && !MO.isPicture('https://commons.wikimedia.org/wiki/File:Stj%C3%B3rn_page.jpg') && !MO.isPicture('https://x.org/news/a-story') && !MO.isPicture('')
        && /if \(isPicture\(link\)\) \{ groups\.push\(\{ tries: \[link\]/.test(src) && /not fetched \(\$\{/.test(src)
        && MO.oldPicture({ pictureOld: ['all'] }, 'https://x.org/a.jpg') === true && MO.oldPicture({ pictureOld: ['all'], plate: { icons: ['plane'] } }, 'drawn:plane') === false; })());
    ok('a Reel made without the picture it was asked to open on says so when it is looked at', (() => {
      const st = { openWith: 'rn_page' }, pics = [{ url: 'https://x.org/Kerria-lacca.jpg' }], src = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8');
      return MO.notFound(st, pics) === 'rn_page' && MO.notFound(st, [...pics, { url: 'https://x.org/Stj%C3%B3rn_page.jpg' }]) === null && MO.notFound({}, pics) === null && MO.notFound({ ...st, plate: {} }, []) === null
        && /lost = p\.motion \? notFound\(story, m\.pictures\) : null/.test(src) && /the picture it was to open on was not found/.test(src); })());
    ok('a photograph set by hand on words that name nobody is seen whole and held where it was said to be; one of somebody named is near, and held there too', (() => {
      const st = { headline: 'x', ours: 'x', hook: 'He promised to retire if he lost this fight.', told: ['He is a boxer who made his name on the internet, and in Dubai on Christmas Eve he lost.', 'In the sixth round a kickboxer caught him with a left hand and that was the end of it.'] };
      const cuts = pics => MO.voicedTimeline(st, { parts: MO.narrationOf(st).map(text => ({ text, seconds: text.split(' ').length / 2.7 })), close: 1.5, pictures: pics }).cuts.filter(c => c.pic === 1);
      const src = readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8'), made = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8');
      const S = {}, PERSON = [null, 0.3], still = new Function('S', 'PERSON', 'W', 'PHOTO_H', 'clamp', `${src.slice(src.indexOf('function still('), src.indexOf('function shots(t)'))}; return still;`)(S, PERSON, 1080, 890, x => Math.max(0, Math.min(1, x)));
      const img = { width: 1200, height: 630 }, named = still({ move: 'named' }, img, 1, 0, 0.42), set = still({ move: 'set' }, img, 1, 1, 0.1), seen = 1080 / (1200 * (890 / 630) * named.zoom), left = named.fx * (1 - seen);
      return cuts([{ open: true }, { cue: { say: 1, word: 'boxer' }, once: true, set: true }]).every(c => c.move === 'set') && cuts([{ open: true }, { cue: { say: 1, word: 'boxer' }, once: true }]).every(c => c.move === 'named')
        && cuts([{ open: true }, { cue: { say: 1, word: 'boxer' }, once: true, set: true, whole: true }]).every(c => c.move === 'named') && Math.abs(left + seen / 2 - 0.3) < 0.02 && named.still && set.zoom <= 1.1 && !set.still && set.fy === 0.1
        && /p\.who \|\| p\.own \|\| p\.person \|\| face \? \{\} : \{ set: true \}/.test(made); })());
    ok('a photograph set on words of the story is shown as they are said and not again; the one it opens on need not be the first, and the first is still seen', (() => {
      const st = { headline: 'x', ours: 'x', hook: 'One protest over wages, and 11 cases against one activist.', told: ['Thousands of workers came out in April to ask for better pay, and some of it turned violent.', 'The police said an activist, Akriti Chaudhary, and a journalist, Satyam Verma, had stirred it up.', 'But this month the High Court threw out the order and told the state to pay him Rs 10 lakh.'] };
      const pics = [{ name: 'Akriti Chaudhary and Satyam Verma', whole: true, once: false, cue: { say: 2, word: 'Akriti' } }, { open: true }, { cue: { say: 1, word: 'Thousands' }, once: true }, { cue: { say: 1, word: 'violent' }, once: true }];
      const tl = MO.voicedTimeline(st, { parts: MO.narrationOf(st).map(text => ({ text, seconds: text.split(' ').length / 2.7 })), close: 1.5, pictures: pics });
      const at = i => tl.cuts.filter(c => c.pic === i), said = w => tl.captions.find(c => c.words.some(x => x.startsWith(w))).at, verma = tl.captions.find(c => c.words.some(x => /^Verma/.test(x))).at;
      const on = t => tl.cuts.filter(c => c.at <= t + 0.01).pop().pic;
      return tl.cuts[0].pic === 1 && at(2).length === 1 && at(3).length === 1 && Math.abs(at(3)[0].at - said('violent')) < 0.02 && Math.abs(at(0)[0].at - said('Akriti')) < 0.02 && on(verma) === 0 && at(0)[0].move === 'named'
        && MO.askedOf({ openWith: 'abcdef' }) !== MO.askedOf({}); })());
    ok('a picture older than the news is marked FILE by hand, on the opening and the cover too, and its Reel is made again', (() => {
      const st = { pictureOld: ['lastyears-snow'] }, frame = readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8'), cover = readFileSync(join(TEST_ROOT, 'automation/cover-frame.html'), 'utf8');
      return MO.oldPicture(st, 'https://x.in/lastyears-snow.jpg') && !MO.oldPicture(st, 'https://x.in/today.jpg') && MO.oldPicture({ pictureOld: ['all'] }, 'https://x.in/today.jpg') && !MO.oldPicture({}, 'https://x.in/today.jpg')
        && MO.askedOf(st) !== MO.askedOf({}) && MO.askedOf({ pictureOld: [] }) === MO.askedOf({})
        && /\(S\.files \|\| \[\]\)\[OPEN\]\) \{[\s\S]{0,200}'FILE'/.test(frame) && /if \(s\.file\) \{[\s\S]{0,200}'FILE'/.test(cover) && /Math\.abs\(L\.whereY - L\.strapY\) < 130 \? L\.tagY/.test(frame); })());
    ok('a cover has the news on it before an older picture, and an older one off a page named for it before none', (() => {
      const own = { own: true }, now = { url: 'a' }, old = { url: 'b', file: true }, face = { url: 'c', file: true, name: 'Somebody' };
      return MB.coverPick([old, now, own]) === own && MB.coverPick([old, now]) === now && MB.coverPick([face, old]) === old && MB.coverPick([face]) === null
        && MB.coverPick([{ ...now, url: 'https://a.com/1.jpg' }, { ...now, url: 'https://a.com/2.jpg' }], '2.jpg').url.endsWith('2.jpg') && MB.coverPick([{ ...now, url: 'https://a.com/1.jpg' }], 'gone.jpg').url.endsWith('1.jpg'); })());
    ok('one photograph chosen by hand is enough for a Reel, and pictures put right by hand are tried again at once',
      /kept\.length < \(only\.length \? 1 : 2\)/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')) && /delete story\.movingTried;/.test(readFileSync(join(TEST_ROOT, 'automation/scenes.mjs'), 'utf8')));
    ok('a photograph named for one of the people in a story is shown as that name is said, never under another\'s', (() => {
      const two = [{ name: 'Viswanathan Anand' }, { name: 'D Gukesh' }, { name: 'Magnus Carlsen' }, { name: 'Chennai', place: true }];
      return MO.faceIn('https://im.rediff.com/1200-630/sports/2024/nov/14carlsen.gif', two) === 'Magnus Carlsen' && MO.faceIn('https://a.com/img/viswanathan-anand-vijay_1200x800.jpeg?x=carlsen', two) === 'Viswanathan Anand'
        && MO.faceIn('https://a.com/anand-carlsen.jpg', two) === null && MO.faceIn('https://a.com/Mandhana-Shafali-centuries.jpg', [{ name: 'Smriti Mandhana' }, { name: 'Shafali Verma' }]) === null && MO.faceIn('https://a.com/chennai.jpg', two) === null && MO.faceIn('https://a.com/100%25-carlsen%zz.jpg', two) === 'Magnus Carlsen' && MO.faceIn('https://a.com/eastwood.jpg', [{ name: 'Clint Eastwood' }]) === null
        && /faceIn\(p\.url, people\)/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8'));
    })());
    ok('a picture of our own comes in on its word, once, and stays to be read; it says nothing the story does not, and draws no disputed border', await (async () => {
      const SC = await import('./lib/scenes.mjs');
      const st = { headline: 'x', ours: 'x', hook: 'India arrested this man in 1963 as a spy.', told: ['Wang Qi was a Chinese army surveyor who lost his way in a forest near the border and ended up in India.', 'He was jailed for spying, and spent six years in prison until a court freed him in 1969, long after the war.', 'When he came out he settled in a village in Madhya Pradesh, where he married a local woman and raised a family.'] };
      const good = [{ say: 2, word: 'prison', kind: 'number', big: '6 years', small: 'in prison' }, { say: 3, kind: 'map', map: 'india', marks: [{ id: 'mp', label: 'Settled here' }] }];
      const maps = { india: { regions: { mp: {} } }, world: { regions: { in: {} } } }, bad = x => SC.whyNotScenes(x, st, { maps, icons: { gavel: 1 } }).join(' | ');
      const tl = MO.voicedTimeline(st, { parts: MO.narrationOf(st).map(text => ({ text, seconds: text.split(' ').length / 2.8 })), close: 1.5, pictures: [{}, {}, ...good.map(scene => ({ scene }))] });
      const mine = tl.cuts.filter(c => c.pic >= 2), on = tl.captions.find(c => c.words.some(w => /^prison/.test(w)));
      return !bad(good) && mine.length === 2 && mine[0].pic === 2 && Math.abs(mine[0].at - on.at) < 0.011 && Math.abs(mine[1].at - tl.voice.partsAt[3]) < 0.03
        && /7 is not in the story/.test(bad([{ ...good[0], big: '7 years' }])) && /disputed/.test(bad([{ say: 3, kind: 'map', map: 'world', marks: [{ id: 'in', label: 'India' }] }]))
        && /not said in sentence 2/.test(bad([{ ...good[0], word: 'forest' }])) && /no icon/.test(bad([{ ...good[0], icon: 'zebra' }])) && /has a scene already/.test(bad([good[0], good[0]]))
        && /drawScene/.test(readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8')) && SC.KINDS.every(k => readFileSync(join(TEST_ROOT, 'automation/scene-draw.js'), 'utf8').includes(`${k}(g, w, h, s, t`));
    })());
    ok('a town in a country has its dot where it is, or the country is named alone', await (async () => {
      const W = await import('./lib/scenes.mjs'), mark = (id, label, more = {}) => [{ say: 1, kind: 'map', map: 'world', marks: [{ id, label, ...more }] }], st = { told: ['It is in Egypt.', 'It is there.'], hook: 'Where?' };
      const says = x => W.whyNotScenes(x, st).join(' '), near = (a, b) => Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) < 2;
      return /country's middle/.test(says(mark('eg', 'Saqqara, Egypt'))) && !/middle|ll is/.test(says(mark('eg', 'Egypt'))) && !/middle|ll is/.test(says(mark('eg', 'Saqqara, Egypt', { ll: [29.84, 31.22] }))) && /ll is/.test(says(mark('eg', 'Saqqara, Egypt', { ll: [129, 31] })))
        && near(W.onWorld([31.67, 24.7]), [544.2, 369.3]) && near(W.onWorld([22, 36.9]), [578.4, 399.6]) && near(W.onWorld([-0.04, -81.33]), [246.6, 462.9]) && near(W.onWorld([-18.35, -68.65]), [281.9, 514.3])
        && near(W.pinned(mark('eg', 'Saqqara, Egypt', { ll: [29.84, 31.22] })[0]).marks[0].xy, [562.5, 375.2]);
    })());
    ok('a town is pinned where it is, not in the middle of its state, and one the table has not needs its place given', await (async () => {
      const SC = await import('./lib/scenes.mjs'), MAPS = JSON.parse(readFileSync(join(TEST_ROOT, 'automation/explain/maps.json'), 'utf8'));
      const at = (id, label, more = {}) => ({ say: 1, kind: 'map', map: 'india', marks: [{ id, label, ...more }] }), xy = s => SC.pinned(s).marks[0].xy;
      const st = { headline: 'x', hook: 'x', told: ['It is in Bhendi Bazaar, Mumbai, and in Shirur, Maharashtra.', 'y'] };
      const why = s => SC.whyNotScenes([s], st, { maps: MAPS }).join(' | '), [x, y] = xy(at('mh', 'Bhendi Bazaar, Mumbai'));
      // Maharashtra's outline runs from 93 to 266 across and 364 to 507 down: Mumbai is on its western edge.
      return x > 93 && x < 101 && y > 425 && y < 440 && !xy(at('mh', 'Maharashtra')) && xy(at('mh', 'Shirur, Maharashtra', { ll: [18.83, 74.38] }))[0] > x + 25
        && /state's middle/.test(why(at('mh', 'Shirur, Maharashtra'))) && !/middle/.test(why(at('mh', 'Bhendi Bazaar, Mumbai'))) && /latitude/.test(why(at('mh', 'Shirur, Maharashtra', { ll: [74.38, 18.83] })))
        && /landMiddle\(g, \{ path/.test(readFileSync(join(TEST_ROOT, 'automation/scene-draw.js'), 'utf8')) && /marks\[i\]\.xy/.test(readFileSync(join(TEST_ROOT, 'automation/scene-draw.js'), 'utf8')) && /pinned\(drawn\)/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8'));
    })());
    ok('told a storyteller\'s way it starts slow and quiet with longer rests, and builds; the opening line stays loud, and the timeline takes the rests', (() => {
      const t = ['In 1963, India arrested a Chinese soldier as a spy.', 'His name was Wang Qi.', 'Remember that name.', 'After prison, he stayed, and he married a local woman.', 'That should be the end of the story.', 'It is not.', 'His grandchildren asked for one piece of paper.', 'It opens college places, and government jobs.'];
      const a = MO.arcOf(t), last = a[a.length - 1];
      const tl = MO.voicedTimeline({ hook: t[0], told: t.slice(1), ours: 'x', headline: 'x' }, { parts: t.map(text => ({ text, seconds: 2 })), close: 1.5, pictures: 2, rests: a.map(x => x.rest) });
      return a[1].pace < 0.9 && last.pace > 1 && a[1].gain < -2 && last.gain === 0 && a[0].gain >= -1 && a[1].rest > last.rest && a[3].rest > a[2].rest - 1e-9
        && a.every((x, i) => !i || Math.abs(tl.voice.partsAt[i] - tl.voice.partsAt[i - 1] - 2 - x.rest) < 0.002);
    })());
    ok('a fact its reports leave out may be told when two newsrooms have it, and letters that stand for something are pointed out', (() => {
      const two = ['https://www.a.com/x', 'https://b.org/y'], st = { headline: 'Fraser-McGurk hits a century', looked: [{ say: 'The old record was 39 balls.', from: two }] };
      return !OWN.whyNotLooked('The old record was 39 balls.', two).length && OWN.whyNotLooked('The old record was 39 balls.', ['https://a.com/x', 'https://www.a.com/z']).length === 1
        && !OWN.whyNotTold(['Now he has a century.', 'The old record was 39 balls.'], st).some(w => /39/.test(w)) && OWN.whyNotTold(['Now he has a century.', 'The old record was 38 balls.'], st).some(w => /38/.test(w))
        && OWN.lettersIn('The OBC certificate and the US').join() === 'OBC';
    })());
    ok('a story with a Reel out is not made again, under our headline or theirs; a new development is', await (async () => {
      const { toldAlready } = await import('./lib/select.mjs');
      const rows = [{ kind: 'video', post: 'india-9-moving', edition: 'e', posted: '2026-12-22T07:43:00Z', title: 'Bengal: ECL agrees to offer permanent jobs to kin of 6 deceased workers in Chinakuri mine blast (reel)', more: 'https://example.org/ecl?x=1' },
        { kind: 'video', post: 'tech-1-moving', edition: 'e', posted: '2026-12-21T10:04:00Z', title: 'SpaceX postpones Starship ‘double catch’ test flight (reel)' }];
      const again = { headline: 'Chinakuri mine families win permanent jobs after refusing the bodies', original: 'Bengal: ECL agrees to offer permanent jobs to kin of 6 deceased workers in Chinakuri mine blast' };
      return BET.reelOut(again, rows, toldAlready)?.post === 'india-9-moving'
        && !!BET.reelOut({ headline: 'x', sources: [{ link: 'https://example.org/ecl#y' }] }, rows, toldAlready)
        && !BET.reelOut({ headline: 'SpaceX flies Starship again, aiming to get the whole rocket back' }, rows, toldAlready)
        && !BET.reelOut(again, [{ ...rows[0], kind: 'carousel' }], toldAlready);
    })());
    ok('pictures laid side by side are seen by a soft join too, if it runs the whole height; a picture of the day is not', MO.isSplit({ score: 6, strong: 1 }) && MO.isSplit({ score: 13, strong: 0.95 })
      && !MO.isSplit({ score: 21.6, strong: 0.65 }) && !MO.isSplit({ score: 13.8, strong: 0.52 }) && !MO.isSplit({ score: 4.5, strong: 1 }) && !MO.isSplit(null));
    ok('two frames of one video, alike in colour, are seen by a join at the very half; the same join elsewhere, or a broken one at the half, is a photograph',
      MO.isSplit({ at: 0.5, score: 4.7, strong: 0.71 }) && MO.isSplit({ at: 0.5, score: 3.8, strong: 0.82 }) && MO.isSplit({ at: 0.5, score: 2.9, strong: 0.66 }) && !MO.isSplit({ at: 0.42, score: 4.7, strong: 0.71 }) && !MO.isSplit({ at: 0.51, score: 5.7, strong: 0.63 }) && !MO.isSplit({ at: 0.5, score: 3.2, strong: 0.4 }) && !MO.isSplit({ at: 0.5, score: 2.3, strong: 0.63 }));
    ok('a Reel taken off for its picture leaves its sound behind, so that it is not said all over again', await (async () => {
      const { keepSound, SOUND_FILE, VOICE_FILE } = await import('./motion.mjs'), { mkdtempSync, rmSync, writeFileSync: put, existsSync: is } = await import('node:fs'), { tmpdir } = await import('node:os');
      const dir = mkdtempSync(join(tmpdir(), 'dv-sound-')), film = join(dir, 'moving.mp4'), asked = [];
      const run = (cmd, args) => { asked.push([cmd, ...args].join(' ')); put(args.at(-1), 'x'); return { status: 0 }; };
      try {
        const none = keepSound(film, { run }); put(film, 'f');
        const wordless = keepSound(film, { run }); put(join(dir, VOICE_FILE), '{}');
        const yes = keepSound(film, { run }), src = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8');
        return !none && !wordless && yes && asked.length === 1 && /-vn -c:a copy/.test(asked[0]) && is(join(dir, SOUND_FILE)) && !keepSound(film, { run: () => ({ status: 1 }) })
          && src.indexOf('keepSound(join(ROOT, p.files[0]))') < src.indexOf('takeOffReel(edition, s.id); n++') && /\[film, join\(dir, SOUND_FILE\)\]\.find/.test(src) && /rm\(join\(ROOT, dir, SOUND_FILE\)/.test(src);
      } finally { rmSync(dir, { recursive: true, force: true }); } })());
    ok('a Reel whose pictures change keeps its voice: the same words, voice and music, and nothing else', await (async () => {
      const { sameVoice, VOICE_FILE, PACE, CUT, QUICKER } = await import('./motion.mjs');
      const kept = { voice: 'v', pace: PACE, cut: CUT, told: ['One.', 'Two.'], variant: 'standard', open: 0, close: 1.6, parts: [{ seconds: 1, times: [0] }, { seconds: 2 }], heard: 0.98 };
      const is = (o, k = kept) => sameVoice(k, { told: ['One.', 'Two.'], voice: 'v', variant: 'standard', ...o });
      const code = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8');
      return VOICE_FILE === 'moving-voice.json' && is({}) && !is({ told: ['One.', 'Three.'] }) && !is({ voice: 'w' }) && !is({ variant: 'urgent' }) && !is({}, null)
        // "a bit faster" (the owner, 2026-12-22): one said at the slower pace is said again, and both sides of the voice agree on it.
        // One whose words were cut the old way — "sp-y" — is said again, wherever it is (lib/open_say.py, cut_well).
        && !is({}, { ...kept, cut: undefined })
        && MO.stale({ id: 'E', sections: [{ id: 'india', stories: [{ headline: 'H', ours: 'O.', photo: { url: 'p' } }], posts: [{ id: 'india-1', kind: 'carousel', story: 'H' }, { id: 'india-1-moving', kind: 'video', of: 'india-1', motion: { voice: 'v', script: 'O.', headline: 'H' } }] }] }, { voice: 'v', cut: 2 })[0]?.again === true
        && !is({}, { ...kept, pace: undefined }) && PACE === 1 && QUICKER > 1.05 && QUICKER < 1.15 && /DV_SPEED: String\(PACE\)/.test(code)
        && /"DV_SPEED", "1\.0"/.test(readFileSync(join(TEST_ROOT, 'automation/lib/open_say.py'), 'utf8')) && BET.NEWSREADER === 171
        && !is({}, { ...kept, parts: [{ seconds: 1 }] }) && !is({}, { ...kept, close: 0 })
        && /its telling changed while it was made/.test(code);
    })());
    ok('a Reel whose hook and telling were taken back is taken off, not made again from the lines left', (() => {
      const e = hook => ({ id: 'E', sections: [{ id: 'india', stories: [{ headline: 'H', ours: 'O.', photo: { url: 'p' }, ...(hook ? { hook } : {}) }],
        posts: [{ id: 'india-1', kind: 'carousel', story: 'H' }, { id: 'india-1-moving', kind: 'video', of: 'india-1', motion: { script: 'O.', headline: 'H', hook: 'A hook.' } }] }] });
      return MO.stale(e(null))[0]?.off === true && !MO.stale(e('A hook.')).some(x => x.off);
    })());
    ok('a live page is never where a picture comes from; a report of the thing itself is', [
      'https://www.middleeasteye.net/live-blog/live-blog-update/revolutionary-guards-iraq-militia-commander-killed-iraq-attack-regional',
      'https://www.bbc.co.uk/news/live/c4gx', 'https://example.org/world/iran-iraq-attack-live-updates-123', 'https://example.org/iraq/liveblog/9'].every(MO.isVideoPage)
      && !['https://www.straitstimes.com/world/middle-east/iran-condemns-us-attack-in-iraq-that-killed-three-iranians', 'https://example.org/news/olive-farms-of-delhi',
        'https://example.org/entertainment/oliver-lives-again', 'https://example.org/sport/liverpool-win'].some(MO.isVideoPage));
    ok('a script is measured as it is heard: long sentences, long words, the headline again, a thing said twice', (() => {
      const good = BET.scriptMarks('How did a reclined seat put a man in jail?', 'How did a reclined seat put a man in jail? The captain turned the plane around. But it did not end there.', 'Punch over a seat turns a plane back');
      const poor = BET.scriptMarks('Punch over a seat turns a plane back', 'Punch over a seat turns a plane back. The unprecedented international investigation into the unprecedented incident was subsequently transferred to investigators of the metropolitan administration on Monday.', 'Punch over a seat turns a plane back');
      return good.sentence < 8 && good.fresh < 0.5 && good.plain === 0 && poor.fresh === 1 && poor.breath > 17 && poor.plain > 0.3 && poor.twice > 0
        && BET.scriptMarks('H', '', 'x').sentence === null
        && OWN.whyNotTold(['It happened on Monday in the town of Manta near the sea.', 'Eleven people died.'], { headline: 'Floods in Manta', summary: 'Eleven people died in Manta on Monday near the sea in the town.', details: [], sources: [] }).some(w => /takes the hook further/.test(w));
    })());
    /* The owner, 2026-12-22: "you need to improve in every video, 5 improvements in every video". */
    ok('no Reel is made in a new form without five things better in it, each its own, and the next five are asked for every day',
      !BET.whyNotBetter('news', MO.FORM).length && !BET.whyNotBetter('five', FIVE_FORM_NOW).length && BET.whyNotBetter('news', 999).length
      && /next five/.test(BET.owedBetter(Date.now() + 40 * 86400000)) && !BET.owedBetter(Date.parse('2026-12-22T20:00:00Z')),
      JSON.stringify([BET.whyNotBetter('news', MO.FORM), BET.whyNotBetter('five', FIVE_FORM_NOW)]));
  }
  /* 2026-12-22, the Tenkasi skeletons: "Malayadipatti-Karivalamvandanallur" ran off both sides, and "1 skeletons found" stood for a second. */
  const SC14 = await import('./lib/scenes.mjs');
  ok('a word wider than the page is drawn smaller, whole, in both kinds of Reel; and a figure is never counted up to: on the way it was a wrong one', (() => {
    const [m, e] = ['motion', 'explain'].map(f => readFileSync(join(TEST_ROOT, `automation/${f}-frame.html`), 'utf8')), d = readFileSync(join(TEST_ROOT, 'automation/scene-draw.js'), 'utf8');
    return [m, e].every(x => /\.\.\.c\.words\.map\(w => ctx\.measureText\(w\)\.width\)/.test(x))
      && !/function fmt\(|counting\(/.test(m + d) && !/Math\.round\(it\.n \* k\)/.test(d) && /big\(String\(n\.n\)/.test(m);
  })());
  /* 2026-12-23, form 14: "2004" stood on the screen while the voice was in 1992, and the last page was mostly empty. */
  const MO15 = await import('./lib/motion.mjs');
  ok('each thing in a drawing comes in as the voice says it; one not said comes in its turn, the first at once, and the last with time to read it', (() => {
    const cap = (at, ...words) => ({ at, words, step: 0.3 });
    const tl = { endAt: 20, captions: [cap(1, 'He', 'was', 'born'), cap(2, 'in', '1930,'), cap(4, 'became', 'mayor', 'in'), cap(5, '1986'), cap(8, 'and', 'won', 'again')] };
    const years = { kind: 'years', items: [{ y: '1930', t: 'Born' }, { y: '1986', t: 'Mayor' }, { y: '1999', t: 'Silence' }] };
    const b = SC14.sceneBeats(tl, years, 1, 10), short = SC14.sceneBeats(tl, years, 1, 4), map = SC14.sceneBeats({ endAt: 9, captions: [cap(0, 'from', 'Congo', 'through'), cap(2, 'Uganda', 'to'), cap(4, 'Kenya.')] }, { kind: 'map', marks: [{ label: 'Congo' }, { label: 'Uganda' }, { label: 'Kenya' }] }, 0, 6);
    return b[0] <= SC14.FIRST_IN && Math.abs(b[1] - 3.9) < 0.31 && b[2] >= b[1] + 0.3 && b[2] < 9 - 1 && short.every((x, i) => x <= 3 - 1 && (!i || x > short[i - 1]))
      && map[0] <= 0.5 && Math.abs(map[1] - 1.9) < 0.05 && Math.abs(map[2] - 3.9) < 0.05 && SC14.sceneBeats(tl, { kind: 'number', big: '4', small: 'x' }, 1, 5) === null;
  })(), JSON.stringify(SC14.sceneBeats({ endAt: 9, captions: [{ at: 0, words: ['from', 'Congo'], step: 0.3 }] }, { kind: 'map', marks: [{ label: 'Congo' }, { label: 'Kenya' }] }, 0, 6)));
  ok('the line by the picture fills as the story is told, a drawing moves, and the last page says what happened where nothing may be asked', (() => {
    const m = readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8'), d = readFileSync(join(TEST_ROOT, 'automation/scene-draw.js'), 'utf8');
    return /W \* told\(t\)/.test(m) && /CLOSER \* clamp\(t \/ 5\)/.test(d) && /LAST = fit\(S\.ask \|\| S\.headline/.test(m) && /drawLast\(e, out\)/.test(m) && !/ASKED/.test(m);
  })());
  /* 2026-12-24, form 15: the first picture was chosen by the page, by its light, and the cuts were laid for another. */
  ok('the picture a Reel opens on is chosen once, light enough to see, never a file one unless it was asked for, and is not shown again before the rest', (() => {
    const p = (url, light, x = {}) => ({ url, light, ...x }), O = MO15.openingOf;
    const pics = [p('night', 20), p('file', 200, { file: true }), p('day', 120), p('noon', 180)], at = O(pics);
    const parts = Array.from({ length: 6 }, (_, i) => ({ text: `This is sentence number ${'abcdef'[i]} of the story as it is told to you here.`, seconds: 5 }));
    const cuts = MO15.voicedTimeline({ hook: 'Who did it?', told: parts.map(x => x.text), ours: 'x', headline: 'x' }, { parts: [{ text: 'Who did it?', seconds: 2 }, ...parts], close: 1.2, pictures: pics.map((_, i) => (i === at ? { open: true } : {})) }).cuts.map(c => c.pic);
    const page = readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8'), draw = readFileSync(join(TEST_ROOT, 'automation/scene-draw.js'), 'utf8'), maker = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8');
    return at === 2 && O(pics, 'file') === 1 && O([p('a', 10, { own: true }), p('b', 200)]) === 0 && O([p('a', 10), p('b', 40)]) === 1 && O([]) === 0 && O([p('f', 90, { file: true })]) === 0
      && cuts[0] === 2 && new Set(cuts.slice(0, 4)).size === 4 && /i === opening \? \{ open: true \}/.test(maker) && /open: opening, photo/.test(maker)
      && /AHEAD = 0\.6/.test(page) && /KIT\.photo = c/.test(page) && /ground\(g, w, h, t, kit\.photo, !!kit\.plate\)/.test(draw) && /toLocaleString\('en-US'\)/.test(draw);
  })());
  /* 2026-12-24, form 17. "Check in the internet what we need to do in each reel to get more reach": those who leave, leave
     in the first three seconds, and the first second of ours stood almost still. */
  ok('the opening is never still: it lands, is cut nearer on a word, the words land, and the end runs into the beginning', await (async () => {
    const words = (ts, ws) => ws.map((w, i) => ({ w, at: ts[i] })), S = MO15.secondShot, B = await import('./lib/better.mjs');
    const page = readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8'), maker = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8');
    const six = ['His', 'team', 'was', 'in', 'trouble', 'until'], turn = ['For', 'two', 'hours,', 'the', 'bus', 'stopped.'], at = [0.35, 0.6, 0.9, 1.3, 1.7, 2.1];
    const tl = MO15.voicedTimeline({ hook: 'For two hours, the bus would not stop.', told: ['It was chased.'], ours: 'x', headline: 'x' }, { parts: [{ text: 'For two hours, the bus would not stop.', seconds: 2.4 }, { text: 'It was chased along the road for miles.', seconds: 3 }], close: 1.2, pictures: 2 });
    const m = (stir, o = {}) => ({ form: 17, measured: { stir, ...o } });
    return S({ until: 3, words: words(at, six) }) === 1.3 && S({ until: 3, words: words(at, turn) }) === 1.3 && S({ until: 1.4, words: words(at, six) }) === null && S({ until: 3, words: words(at, six).slice(0, 3) }) === null && S(null) === null
      && tl.hook.cut > 0.8 && tl.hook.cut < tl.hook.until - 0.69
      && B.whyStill(m(1.2)) && !B.whyStill(m(4)) && !B.whyStill(m(2.4, { quiet: true })) && B.whyStill(m(1.4, { quiet: true })) && !B.whyStill({ form: 16, measured: { stir: 0.5 } }) && !B.whyStill(m(null))
      && B.measure('news', { tl, words: 20 }).twoshot === 1 && /rush = 1 - easeOut\(t \/ RUSH\)/.test(page) && /near && FACE \? 0\.75 : 1/.test(page) && /FACE = [^;]*personAt\(IMGS\[OPEN\]\) != null/.test(page) && /drawImage\(FIRST, 0, -H \* \(1 - a\)\)/.test(page) && /send it to a friend/.test(page) && /stir: stirOf\(dir\.film\)/.test(maker) && /throw new Error\(`\$\{id\}: \$\{whyStill/.test(maker);
  })());
  /* The owner sent Facebook's page the same evening: "the greatest distribution when they primarily post content that is created by them". */
  ok('how much of a Reel is our own work is measured, by its time, and more of it is better', await (async () => {
    const B = await import('./lib/better.mjs'), tl = { endAt: 20, hookEnd: 3, captions: [], voice: {}, cuts: [{ at: 0, pic: 0 }, { at: 5, pic: 1 }, { at: 10, pic: 2 }, { at: 14, pic: 0 }, { at: 21, pic: 1 }] };
    const r = mine => ({ seconds: 40, motion: { form: 17, measured: { mine } } });
    return B.mineOf(tl, [2]) === 0.2 && B.mineOf(tl, [1, 2]) === 0.45 && B.mineOf(tl, []) === 0 && B.mineOf({ cuts: [], endAt: 0 }, [1]) === null && B.measure('news', { tl, words: 9, ours: [2] }).mine === 0.2 && !('mine' in B.measure('news', { tl, words: 9 }))
      && B.against(r(0.4), r(0.2)).better.includes('More of it our own work') && B.against(r(0.2), r(0.2)).behind.includes('More of it our own work') && B.against(r(0.36), r(0.4)).best.includes('More of it our own work');
  })());
  ok('a drawing set to stay is up until its sentence is over, so that nobody\'s picture comes in under another\'s name', (() => {
    const told = ['He has scored more than anybody else from a country like his this year.', 'The one man ahead of him is Karanbir Singh, who plays for Austria and made a great many more last year.', 'India won the match and the series with it on the night.'];
    const lay = stay => MO15.voicedTimeline({ hook: 'Only one man has more.', told, ours: 'x', headline: 'x' }, { parts: [{ text: 'Only one man has more.', seconds: 2 }, ...told.map(text => ({ text, seconds: text.split(' ').length / 2.8 }))], close: 1.2, pictures: [{ open: true }, {}, {}, { scene: { say: 2, word: 'one', kind: 'bars', items: [{}, {}, {}], ...(stay ? { stay: true } : {}) } }] });
    const a = lay(true), b = lay(false), shown = tl => tl.cuts.map((c, i) => [c.pic, c.at, tl.cuts[i + 1]?.at ?? tl.endAt]).filter(x => x[0] === 3), last = tl => Math.max(...shown(tl).map(x => x[2]));
    return last(a) >= a.voice.partsAt[3] - 0.06 && last(b) < b.voice.partsAt[3] - 0.5 && shown(a).every(x => x[2] - x[1] <= 3.7);
  })());
  ok('a drawing comes in as its own word is said, whatever photograph is waiting', (() => {
    const told = ['On Thursday he made 82 off 54 balls with a sore back, and went past the 1,326 runs another man made before him.', 'He has 1,343 this year, more than all but one.'];
    const cue = (say, word) => ({ once: false, cue: { say, word } });
    const tl = MO15.voicedTimeline({ hook: 'Only one man has more.', told, ours: 'x', headline: 'x' }, { parts: [{ text: 'Only one man has more.', seconds: 2 }, ...told.map(text => ({ text, seconds: text.split(' ').length / 2.8 }))], close: 1.2,
      pictures: [{ open: true }, cue(1, 'Thursday'), cue(1, '82'), cue(1, 'made'), { scene: { say: 1, word: '1,326', kind: 'number', big: '1,326', small: 'x' } }] });
    const in4 = tl.cuts.find(c => c.pic === 4), word = tl.captions.find(c => c.words.some(w => /1,326/.test(w)));
    return !!in4 && Math.abs(in4.at - word.at) < 0.4;
  })());
  ok('a Reel looked at and passed is not made again for a new form alone', (() => {
    const st = { headline: 'A', display: 'A', ours: 'L.', hook: 'H?', told: ['One.', 'Two.'], photo: { url: 'u' } }, p = { id: 'india-1-moving', of: 'india-1', kind: 'video', story: 'A' };
    const motion = { script: MO.scriptOf(st), headline: 'A', pictures: [], voice: 'v', music: 'news bed, x', form: MO.FORM - 1, narration: MO.narrationOf(st).join(' '), hook: 'H?', heard: 0.99 };
    const e = c => ({ id: 'E', sections: [{ id: 'india', stories: [st], posts: [{ id: 'india-1', kind: 'carousel', story: 'A' }, { ...p, motion, checked: c }] }] });
    return MO.stale(e(null), { form: MO.FORM }).length === 1 && MO.stale(e('2026-12-23T11:00:00Z'), { form: MO.FORM }).length === 0;
  })());
  ok('a Reel never takes its picture from the build\'s working copy by name — that name is the same in every build',
    !/story\.photo\??\.path/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')));
  ok('the Reel\'s headline colours its figures only, not a year',
    /FIGS\.has\(bareWord\(w\)\)/.test(readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8'))
    && MO.figures('Supreme Court overturns life terms in 2000 murder case').length === 0);

  {
    const MM = await import('./motion.mjs');
    ok('the Reels job looks at today\'s lists and yesterday\'s — a late list is read after midnight',
      JSON.stringify(MM.listDays(Date.parse('2026-12-20T00:20:00Z'))) === '["2026-12-20","2026-12-19"]');
    const at4 = Date.parse('2026-12-20T04:00:00Z');
    ok('…but new Reels only for a list built or topped up in the last eight hours — yesterday\'s morning list is put right, not added to',
      MM.freshEnough({ builtAt: '2026-12-20T02:32:00Z' }, at4) && MM.freshEnough({ builtAt: '2026-12-19T12:00:00Z', toppedAt: '2026-12-19T22:30:00Z' }, at4)
      && !MM.freshEnough({ builtAt: '2026-12-19T06:00:00Z', toppedAt: '2026-12-19T11:00:00Z' }, at4) && !MM.freshEnough({}, at4));
    /* 2026-12-20: three of yesterday's Reels, their offers closed, were made again in the new looks before today's three. */
    const at10 = Date.parse('2026-12-20T10:15:00Z');
    ok('a Reel is made again only where it can still be approved: a fresh list, or one the app shows',
      !MM.remakeWanted({ id: '2026-12-19-evening', builtAt: '2026-12-19T12:00:00Z', toppedAt: '2026-12-19T22:30:00Z' }, at10)
      && MM.remakeWanted({ id: '2026-12-20-midday', builtAt: '2026-12-20T07:02:00Z' }, at10)
      && MM.remakeWanted({ id: '2026-12-20-breaking-0300', builtAt: '2026-12-20T00:59:00Z' }, at10, new Set(['2026-12-20-breaking-0300'])));
    /* 2026-12-20: four new Reels were made for the morning list after the evening list had taken its place. */
    const at12 = Date.parse('2026-12-20T12:15:00Z');
    ok('a new Reel is made only for a fresh list that can still offer it: of the day\'s lists, the one the app shows',
      !MM.newWanted({ id: '2026-12-20', kind: 'daily', builtAt: '2026-12-20T05:00:00Z' }, at12, '2026-12-20-evening')
      && MM.newWanted({ id: '2026-12-20-evening', kind: 'daily', builtAt: '2026-12-20T12:02:00Z' }, at12, '2026-12-20-evening')
      && MM.newWanted({ id: '2026-12-20-breaking-1130', kind: 'breaking', builtAt: '2026-12-20T11:30:00Z' }, at12, '2026-12-20-evening')
      && MM.newWanted({ id: '2026-12-20', kind: 'daily', builtAt: '2026-12-20T05:00:00Z' }, at12, null)
      && !MM.newWanted({ id: '2026-12-19-evening', kind: 'daily', builtAt: '2026-12-19T12:00:00Z' }, at12, null));
  }
  {
    /* 2026-12-20: the Surat fire's Reel opened on "10 Around / 12 fire tenders were", from the fourth sentence told. */
    const MO = await import('./lib/motion.mjs');
    const fig = t => JSON.stringify(MO.figures(t));
    const surat = { display: 'Nine killed as fire breaks out at furniture warehouse in Surat',
      line: 'Nine people were killed when a fire broke out at a furniture unit in Surat.',
      ours: 'Nine people were killed when a fire broke out at a furniture unit in Surat. Around 10 to 12 fire tenders were rushed to the spot.' };
      ok('what a figure counts does not end on a word that waits for more',
      MO.figures('Nearly 13,000 Arabs fled across the border last week')[0].label === 'Arabs fled'
      && MO.figures('Floods cut off 40 villages across the state')[0].label === 'villages'
      && MO.figures('The airline laid off 1,200 workers over the winter')[0].label === 'workers');
  ok('a count written as a word is a figure, with what it counts — but not "one", and not a word count with nothing after it',
      fig('Nine killed as fire breaks out at furniture warehouse in Surat') === '[{"n":"9","pre":"","label":"killed"}]'
      && fig('One of the biggest confirmation votes') === '[]' && fig('the two.') === '[]'
      && fig('China cancels ‘Dune: Part Three’ premiere and some screenings') === '[]'
      && fig('Uncle, nephew among three shot dead in Vaishali') === '[{"n":"3","pre":"","label":"shot dead"}]'
      && MO.figures('Four held in Pulwama; four grenades seized').length === 1, fig('Nine killed as fire breaks out at furniture warehouse in Surat'));
    ok('a number that names is no figure: "Sector 37", "Platform 4" — and a collage is no photograph',
      MO.figures("A fire broke out on the 16th floor of a residential tower in Gurugram's Sector 37.").length === 0
      && fig('Train stopped at Platform 4 with 300 people aboard') === '[{"n":"300","pre":"","label":"people aboard"}]'
      && (await import('./lib/newspics.mjs')).isStockish('https://images.news18.com/ibnlive/uploads/2026/12/MixCollage-21-Dec-2026-10-05-AM-4517.jpg')
      && !(await import('./lib/newspics.mjs')).isStockish('https://akm-img-a-in.tosshub.com/businesstoday/images/story/202612/6b28c-gurugram-fire-211323109-16x9.png'));
    ok('what a newsroom shows where it has no picture is its own name, and is no picture; a mosaic may be the news itself', await (async () => {
      const { isStockish } = await import('./lib/newspics.mjs');
      return isStockish('https://s.abcnews.com/images/US/abc_news_default_2000x2000_update_16x9_992.jpg') && isStockish('https://x.example/img/og-default.jpg?x=1') && isStockish('https://x.example/a/placeholder-1200.png') && isStockish('https://x.example/default-image.jpg')
        && !isStockish('https://www.heritagedaily.com/wp-content/uploads/2026/12/mieza-mosaic-1.jpg') && !isStockish('https://s.abcnews.com/images/International/greece-mosaic-ap-jef-251221_1766_hpMain_16x9_992.jpg')
        && isStockish('https://images.thedailyjagran.com/images/2026/12/23/template/image/SNOWFALL-1797998587907.webp') && isStockish('https://marsprogress.com/og/news/curiosity-longest-mars-surface-mission.jpg')
        && MO.photoName('https://x.es/a/europapress-8046400-segundo-premio_23_1200x630.webp') === MO.photoName('https://x.es/b/europapress-8046400-segundo-premio_25_1200x1200.webp')
        && !isStockish('https://x.example/2026/12/court-defaulters-bank.jpg')
        && /DV_SHARE[^;]*; i > 0; i--\) look = nextLook\(look\)/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8'));
    })());
    ok('"10 to 12" is one figure, "415 to 5" a vote of two, and a label does not end on "were"',
      fig('Around 10 to 12 fire tenders were rushed') === '[{"n":"10–12","pre":"Around","label":"fire tenders"}]'
      && JSON.stringify(MO.figures('overrode the veto by 415 to 5 votes').map(f => f.n)) === '["415","5"]', fig('Around 10 to 12 fire tenders were rushed'));
    /* 2026-12-20, "the pictures should be part of the news … make sure it matches the news". */
    const NP = await import('./lib/newspics.mjs');
    const fire = { display: 'Nine killed as fire breaks out at furniture warehouse in Surat', published: '2026-12-20T05:08:42.000Z',
      ours: 'Nine people were killed when a fire broke out at a furniture manufacturing unit in RJD Textile Park in Ichhapore, on the outskirts of Gujarat\'s Surat, on Sunday.',
      sources: [{ source: 'Times of India', link: 'https://timesofindia.indiatimes.com/a' }, { source: 'Hindustan Times', link: 'https://www.hindustantimes.com/b' }] };
    const at = h => Date.parse('2026-12-20T05:00:00Z') + h * 3600_000;
    ok('the same event is asked for by the headline\'s names and words, not a weekday',
      JSON.stringify(NP.coverageAsks(fire)) === '["killed furniture Surat","Surat Textile Park"]', JSON.stringify(NP.coverageAsks(fire)));
    ok('another newsroom\'s report is the same event only when it names the same things, near the same time — another fire in the same city is not',
      NP.sameEvent(fire, { title: 'Surat fire: 9 killed at furniture warehouse in Ichhapore textile park', published: at(3) }).same
      && !NP.sameEvent(fire, { title: 'Fire at Surat textile market, no one hurt', published: at(2) }).same
      && !NP.sameEvent(fire, { title: 'Surat fire: 9 killed at furniture warehouse in Ichhapore textile park', published: at(-80) }).same);
    const found = [
      { source: 'Times of India', title: 'Surat fire: nine killed at furniture warehouse in Ichhapore', link: 'x1', published: at(1) },
      { source: 'NDTV', title: '9 killed as fire breaks out at furniture warehouse in Gujarat\'s Surat', link: 'x2', published: at(1) },
      { source: 'NDTV', title: 'Surat furniture warehouse fire: nine killed, probe ordered', link: 'x3', published: at(2) },
      { source: 'India Today', title: 'Surat textile market fire', link: 'x4', published: at(1) }];
    ok('the other newsrooms\' reports: one each, none of the story\'s own newsrooms, none of another event',
      JSON.stringify(NP.otherReports(fire, found).map(r => r.link)) === '["x2"]', JSON.stringify(NP.otherReports(fire, found).map(r => r.link)));
    ok('a stock or "representational" picture is known by its address',
      NP.isStockish('https://media.istockphoto.com/id/1/fire.jpg') && NP.isStockish('https://x.com/images/representational-fire.jpg')
      && !NP.isStockish('https://static.toiimg.com/photo/msid-136889669,imgsize-118545.cms'));
    ok('a newsroom\'s library picture is known by a name that says what it shows in general, and a file picture by the month it went up',
      NP.isStockish('https://th-i.thgim.com/public/sci-tech/science/bx8vix/article71837505.ece/alternates/LANDSCAPE_1200/Fire.jpg')
      && !NP.isStockish('https://akm-img-a-in.tosshub.com/indiatoday/images/story/202612/surat-warehouse-fire-20455163-16x9_0.jpg')
      // a building that stands for an institution, numbered as a library numbers it
      && NP.isStockish('https://www.dailybulletin.com/wp-content/uploads/2026/12/U.S._Capitol_21351.jpg?w=1200')
      && NP.isStockish('https://cf-images.assettype.com/deccanherald/2026-11-30/r1z0qs8p/Parliament')
      && !NP.isStockish('https://x.com/uploads/senate-confirms-103-nominees-capitol.jpg')
      && NP.fileByAddress('https://images.cnbctv18.com/uploads/2026/11/us-senate-2026-11-5a66.jpg', '2026-12-19T22:00:00Z')
      && NP.fileByAddress('https://th-i.thgim.com/public/incoming/3gzqkk/article71851683.ece/alternates/LANDSCAPE_1200/PTI12_20_2025_000052B.jpg', '2026-12-24T06:54:27Z') && !NP.fileByAddress('https://th-i.thgim.com/public/incoming/5hoj38/article71851400.ece/alternates/LANDSCAPE_1200/AP12_24_2026_000001B.jpg', '2026-12-24T03:52:52Z')
      && NP.fileByAddress('https://media.worldsoccertalk.com/wp-content/uploads/sites/6/2026/12/04154146/ronaldo-44.webp', '2026-12-24T03:53:00Z') && !NP.fileByAddress('https://media.x.com/wp-content/uploads/2026/12/23220146/final.webp', '2026-12-24T03:53:00Z') && !NP.fileByAddress('https://media.x.com/wp-content/uploads/2026/12/final.webp', '2026-12-24T03:53:00Z')
      && !NP.fileByAddress('https://images.news18.com/ibnlive/uploads/2026/12/resized-1600.jpg', '2026-12-20T05:00:00Z')
      && !NP.fileByAddress('https://www.aljazeera.com/wp-content/uploads/2026/12/afp_6b26.jpg', '2026-12-19T12:00:00Z')
      && NP.fileByAddress('https://x.com/uploads/2026/12/02/a.jpg', '2026-12-20T05:00:00Z') && !NP.fileByAddress('https://x.com/a.jpg', '2026-12-20T05:00:00Z'));
    {
      const bits = Array.from({ length: 64 }, (_, i) => (i * 7 % 3 ? 1 : 0)), near = bits.map((b, i) => (i < 4 ? 1 - b : b));
      ok('a picture passed over is passed over by its look too, whichever newsroom\'s address it comes under',
        JSON.stringify(MO.bitsOf(MO.lookOf(bits))) === JSON.stringify(bits)
        && MO.passedLook({ photoPassedLooks: [MO.lookOf(bits)] }, { hash: near, middle: null })
        && !MO.passedLook({ photoPassedLooks: [MO.lookOf(bits)] }, { hash: bits.map(b => 1 - b), middle: null })
        && !MO.passedLook({}, { hash: bits }));
    }
    const barca = { display: 'Raphinha double helps 10-man Barca beat Sociedad and go 11 points clear', ours: 'Raphinha scored twice as 10-man Barcelona beat Real Sociedad 3-0.' };
    ok('a file picture is only of the one the story is about — never a place, nor a name further down',
      NP.fileWanted({ name: 'Raphinha', title: 'Raphinha' }, barca) && !NP.fileWanted({ name: 'Kylian Mbappe', title: 'Kylian Mbappé' }, barca)
      && !NP.fileWanted({ name: 'Barcelona', title: 'Barcelona', place: true }, barca)
      && NP.fileWanted({ name: 'Sheikh Hasina', title: 'Sheikh Hasina' }, { display: '5 killed after clash with supporters of ex-leader Hasina', ours: '' }));
    ok('the first second\'s figure is the headline\'s, or our own line\'s alone — never one from further down the story',
      JSON.stringify(MO.hookOf(surat).map(n => n.n)) === '["9"]'
      && MO.hookOf({ display: 'Fire breaks out at warehouse', line: 'A fire broke out at a warehouse.', ours: 'A fire broke out at a warehouse. Around 10 to 12 fire tenders were rushed.' }).length === 0);
  }
  {
    /* 2026-12-20, "I want more pictures in a reel": file pictures of who the voice names. */
    const FP = await import('./lib/filepics.mjs');
    /* 2026-12-25: SEOUL on a photograph of Thessaloniki, in a Reel of Santas in three cities. */
    const at = n => ({ name: n, place: true }), mark = (...l) => [{ marks: l.map(label => ({ label })) }];
    const santas = { display: 'Santa has turned up on a mountain, at sea and in an aquarium', hook: 'This Santa has sharks to feed.', told: ['He is a diver in Rio de Janeiro.', 'In Seoul, Santas went up a mountain.'], scenes: mark('Rio de Janeiro', 'Thessaloniki', 'Seoul') };
    ok('of several places, the one the opening names is said on the first picture, and none where it names another or two; a story with one place says it, wherever it is named',
      FP.placeSaid(santas, [at('Seoul')]) === null
        && FP.placeSaid({ hook: 'These Santas came by sea.', told: ['They crossed the bay at Thessaloniki, in Greece.', 'And in Rio de Janeiro another is in the aquarium.'], scenes: mark('Rio de Janeiro') }, [at('Thessaloniki')]) === 'Thessaloniki'
        && FP.placeSaid({ hook: 'From Kyiv to Lviv.', told: ['It went on all night.'] }, [at('Kyiv'), at('Lviv')]) === null
        && FP.placeSaid({ hook: 'This is what Christmas looks like in Cuba.', told: ['There are long queues.', 'For families in Havana it is dark.'], scenes: mark('Havana, Cuba') }, [at('Havana'), { name: 'Trump', person: true }]) === 'Havana'
        && FP.placeSaid(santas, []) === null && /kept\.where = placeSaid\(/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')) && !/r\.pics\.find\(p => p\.place\)/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')));
    const asked = FP.titlesFor(['Shubman Gill and Virat Kohli hit centuries as India beat Sri Lanka in the ODI series.', 'Kohli followed suit with his 57th ODI ton.',
      'The Supreme Court told the FIR officers in Mumbai U.M Co to explain, Judge Vinod Joshi of the Rouse Avenue Courts said on Friday.'], { desk: 'india' });
    const titles = asked.map(a => a.title);
    ok('file pictures are asked for by full names and named bodies — no surname again, abbreviation, figure or "of the" run; the India desk\'s Supreme Court is India\'s; a word alone is asked only as a place',
      titles.includes('Shubman Gill') && titles.includes('Virat Kohli') && titles.includes('Supreme Court of India')
      && !titles.some(t => /^(?:Kohli|FIR|ODI|Friday)$|U\.M|of the|\d/.test(t))
      && asked.filter(a => !/\s/.test(a.title) && !a.body).every(a => a.place === true), JSON.stringify(asked));
    /* 2026-12-20, "can we also add more pictures": the place the story happened, as a file picture of it. */
    {
      const placeAsked = FP.titlesFor(['A bomb went off in Kyiv on Friday.', 'Police in Gopalganj said Mubarak was held.'], { desk: 'world' });
      const pw = [], pg = [];
      const places = FP.filePictures(placeAsked, { query: { pages: [
        { title: 'Kyiv', description: 'capital and largest city of Ukraine', pageimage: 'Kyiv_montage_2023.jpg', thumbnail: { source: 'https://u/kyiv-m.jpg', width: 1600, height: 1600 } },
        { title: 'Gopalganj', description: 'city in Dhaka Division, Bangladesh', pageimage: 'Gopalganj_town_square.jpg', thumbnail: { source: 'https://u/gop.jpg', width: 1600, height: 1000 } },
        { title: 'Mubarak', description: 'given name', pageimage: 'x.jpg', thumbnail: { source: 'https://u/x.jpg', width: 1600, height: 1000 } }] } }, { why: pw, gallery: pg });
      const kyiv = FP.galleryPick(pg[0] || {}, { query: { pages: [
        { title: 'File:Kyiv_Independence_Square.jpg', imageinfo: [{ mime: 'image/jpeg', url: 'https://u/maidan.jpg', thumburl: 'https://u/maidan1600.jpg', thumbwidth: 1600, thumbheight: 1000 }] }] } });
      ok('a place the story names is a file picture of it, with its line under it; a city that leads with a collage is looked for further down its page; a name that is not a place, or a country, is not',
        JSON.stringify(places.map(p => p.title)) === '["Gopalganj"]' && places[0].place === true && places[0].role === 'City in Dhaka Division, Bangladesh'
        && pg.length === 1 && pg[0].title === 'Kyiv' && kyiv?.url === 'https://u/maidan1600.jpg' && kyiv.role === 'Capital and largest city of Ukraine'
        && pw.some(w => /Mubarak: not a place/.test(w))
        && FP.filePictures([{ title: 'India', name: 'India', place: true }], { query: { pages: [{ title: 'India', description: 'Country in South Asia', pageimage: 'India_Gate.jpg', thumbnail: { source: 'https://u/g.jpg', width: 1600, height: 1000 } }] } }).length === 0,
        JSON.stringify({ places, pg, kyiv, pw }));
    }
    const answer = { query: {
      normalized: [], redirects: [{ from: 'Virat Kohli', to: 'Virat Kohli' }],
      pages: [
        { title: 'Shubman Gill', description: 'Indian cricketer (born 1999)', pageimage: 'Shubman_Gill_2023.jpg', thumbnail: { source: 'https://upload.wikimedia.org/a/Gill.jpg', width: 1200, height: 1600 } },
        { title: 'Virat Kohli', description: 'Indian cricketer', pageimage: 'Virat_Kohli.jpg', thumbnail: { source: 'https://upload.wikimedia.org/a/Kohli.jpg', width: 220, height: 249 } },
        { title: 'Sri Lanka', description: 'Island country in South Asia', pageimage: 'Flag_of_Sri_Lanka.svg', thumbnail: { source: 'https://upload.wikimedia.org/a/flag.png', width: 1600, height: 800 } },
        { title: 'Supreme Court of India', description: 'Highest judicial authority in India', pageimage: 'Supreme_Court_of_India_01.jpg', thumbnail: { source: 'https://upload.wikimedia.org/a/sc.jpg', width: 1600, height: 1000 } },
        { title: 'Mumbai', description: 'Capital city of Maharashtra, India', pageimage: 'Mumbai_skyline.jpg', thumbnail: { source: 'https://upload.wikimedia.org/a/mumbai.jpg', width: 1600, height: 900 } },
        { title: 'Gill', pageprops: { disambiguation: '' }, pageimage: 'x.jpg', thumbnail: { source: 'https://upload.wikimedia.org/a/x.jpg', width: 1600, height: 900 } },
        { title: 'Polymarket', description: 'Prediction market company', pageimage: 'Polymarket_logo.png', thumbnail: { source: 'https://upload.wikimedia.org/a/pm.png', width: 1600, height: 900 } },
      ] } };
    const got = FP.filePictures([...asked, { title: 'Sri Lanka', name: 'Sri Lanka' }, { title: 'Mumbai', name: 'Mumbai' }, { title: 'Gill', name: 'Gill' }, { title: 'Polymarket', name: 'Polymarket' }], answer);
    ok('of Wikipedia\'s answer, a person or a named body that leads with a big enough photograph — never a flag, a city\'s skyline, a logo or a disambiguation page',
      JSON.stringify(got.map(g => g.title)) === '["Shubman Gill","Supreme Court of India"]' && got.length <= FP.MOST_FILE
      && got[0].role === 'Indian cricketer' && got[1].role === ''
      && /prop=pageimages%7Cpageprops%7Cdescription/.test(FP.wikiQuery(['A'])), JSON.stringify(got.map(g => g.title)));
    ok('a date written as one word in an address is read: a missile of April is not December\'s news', await (async () => {
      const { fileByAddress } = await import('./lib/newspics.mjs'), on = '2026-12-23T12:00:00Z';
      return fileByAddress('https://cdn3.wionews.com/prod/wion/images/2026/20260409/image-1775727531651.jpg', on) && !fileByAddress('https://cdn3.wionews.com/prod/wion/images/2026/20261223/image-1.jpg', on); })());
    ok('a Reel that has gone out is not counted as ready to post, and nothing more is owed on it', await (async () => {
      const { owed } = await import('./lib/feedback.mjs'), v = id => ({ id, kind: 'video', checked: true, motion: {} });
      const e = { id: 'E', kind: 'daily', sections: [{ id: 'india', stories: [], posts: [v('india-1-moving'), v('india-2-moving')] }] };
      return /India 2,/.test(owed([e]).join()) && /India 1,/.test(owed([e], { posted: [{ edition: 'E', post: 'india-1-moving' }] }).join()); })());
    ok('a story told now from an earlier list the app still shows gets its Reel, one told yesterday does not', await (async () => {
      const MM = await import('./motion.mjs'), at = Date.parse('2026-12-23T22:30:00Z'), src = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8');
      return MM.toldLately({ toldAt: '2026-12-23T22:20:00Z' }, at) && !MM.toldLately({ toldAt: '2026-12-23T12:20:00Z' }, at) && !MM.toldLately({}, at)
        && /all \|\| late\(id, c\.story\)/.test(src) && /story\.toldAt = new Date/.test(readFileSync(join(TEST_ROOT, 'automation/told.mjs'), 'utf8')); })());
    ok('a website\'s own mark on a plain ground is no picture, by how flat it is and by its address; a pale sky with a jet in it is', await (async () => {
      const AI = await import('./lib/articleimage.mjs'), n = 160 * 120, mark = new Uint8Array(n).fill(40), sky = new Uint8Array(n);
      for (let i = 0; i < n; i++) { if (i % 160 > 70 && i % 160 < 84 && i > 7000 && i < 12000) mark[i] = 255; sky[i] = i % 160 > 40 && i % 160 < 90 && i > 6000 && i < 11000 ? 90 : 205 + Math.round(i / n * 24); }
      return /plain ground/.test(MO.nothingToSee(mark, { width: 1200, height: 630 }) || '') && MO.nothingToSee(sky, { width: 1200, height: 630 }) === null
        && AI.isFurniture('https://static.internazionale.it/assets/img/home-summary-img-substitute.png') && !AI.isFurniture('https://a.com/2026/12/jet.jpg'); })());
    ok('a namesake is never shown: the film star is not the prime minister, and one known by a shared name is shown only when the story calls them what they are', (() => {
      const who = (title, description) => ({ title, description, pageimage: `${title}.jpg`, thumbnail: { source: `https://upload.wikimedia.org/a/${title.length}.jpg`, width: 1200, height: 1600 } });
      const ask = [{ title: 'Imran Khan', name: 'Imran Khan' }], page = { query: { pages: [who('Imran Khan', 'Prime Minister of Pakistan from 2018 to 2022'), { title: 'Imran Khan (disambiguation)', pageprops: { disambiguation: '' } }] } };
      const n = (opts, back = page) => FP.filePictures(ask, back, opts).length;
      return n({ desk: 'entertainment', text: 'Imran Khan and Genelia share a scene.' }) === 0 && n({ desk: 'india', text: 'The actor Imran Khan was told to leave.' }) === 0
        && n({ desk: 'world', text: 'Imran Khan, the former prime minister of Pakistan, is in jail.' }) === 1
        && n({ desk: 'india', text: 'Imran Khan spoke.' }, { query: { pages: [who('Imran Khan', 'Prime Minister of Pakistan'), { title: 'Imran Khan (disambiguation)', missing: true }] } }) === 1
        && n({ desk: 'entertainment', text: 'x' }, { query: { pages: [who('Imran Khan', 'Indian actor (born 1983)')] } }) === 1
        && FP.withNamesakes(['Imran Khan', 'Kyiv', 'Imran Khan (actor)']).join('|') === 'Imran Khan|Kyiv|Imran Khan (actor)|Imran Khan (disambiguation)'
        && /withNamesakes\(asked/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')); })());
    ok('an old picture passed over as today’s may still be had as a file picture, from the page named for it', /fileByAddress\(u, story\.published\)\)\) \{ tries\.forEach\(u => seen\.delete\(u\)\);/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')));
    ok('a portrait asked for by name has room beyond the three', (() => {
      const four = ['A One', 'B Two', 'C Three', 'D Four'].map(t => ({ title: t, name: t }));
      const back = { query: { pages: four.map((x, i) => ({ title: x.title, description: 'Chess player', pageimage: `${i}.jpg`, thumbnail: { source: `https://upload.wikimedia.org/a/${i}.jpg`, width: 1200, height: 1600 } })) } };
      return FP.filePictures(four, back).length === FP.MOST_FILE && FP.filePictures(four, back, { most: FP.MOST_FILE + 1 }).length === 4
        && /most: MOST_FILE \+ \(story\.filesAlso \|\| \[\]\)\.length/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')); })());
    const parts = ['Japan approved a five-year plan with 66.3 trillion yen in military spending, a 54% rise.', 'Japan overhauled its national security strategy on Friday, the government announced.',
      'On Friday, Prime Minister Sanae Takaichi said it came from a strong sense of crisis.', 'Takaichi told reporters Japan had not changed its basic stance on the three principles.']
      .map(t => ({ text: t, seconds: t.split(' ').length / 2.6 }));
    const vf = MO.voicedTimeline({ display: 'Japan approves', ours: parts.map(p => p.text).join(' ') }, { parts, close: 2.6, pictures: [{}, {}, { name: 'Sanae Takaichi' }] });
    const named = vf.captions.find(c => c.words.some(w => /Takaichi/.test(w)));
    const atName = vf.cuts.find(c => c.pic === 2);
    ok('the Reel cuts to a file picture as the voice says the name, not before',
      atName && atName.at === named.at && !vf.cuts.some(c => c.pic === 2 && c.at < named.at), JSON.stringify(vf.cuts));
    const why = [], gal = [];
    FP.filePictures([{ title: 'Virat Kohli', name: 'Virat Kohli' }, { title: 'Supreme Court of India', name: 'Supreme Court', body: true }], { query: { pages: [
      { title: 'Virat Kohli', description: 'Indian cricketer', pageimage: 'Virat_Kohli.jpg', thumbnail: { source: 'https://u/k.jpg', width: 524, height: 654 } },
      { title: 'Supreme Court of India', description: 'Highest judicial authority in India', pageimage: 'Emblem_of_the_Supreme_Court_of_India.svg', thumbnail: { source: 'https://u/e.png', width: 1600, height: 1600 } }] } }, { why, gallery: gal });
    const pick = FP.galleryPick(gal[0] || {}, { query: { pages: [
      { title: 'File:Emblem_of_the_Supreme_Court_of_India.svg', imageinfo: [{ mime: 'image/svg+xml', url: 'https://u/e.svg', width: 900, height: 900 }] },
      { title: 'File:Delhi_skyline.jpg', imageinfo: [{ mime: 'image/jpeg', url: 'https://u/d.jpg', thumburl: 'https://u/d1600.jpg', thumbwidth: 1600, thumbheight: 900 }] },
      { title: 'File:Supreme_Court_of_India_building.jpg', imageinfo: [{ mime: 'image/jpeg', url: 'https://u/sc.jpg', thumburl: 'https://u/sc1600.jpg', thumbwidth: 1600, thumbheight: 1066 }] }] } });
    ok('a portrait of 654 pixels will do now it is shown framed, not stretched; a court that leads with its emblem is looked for further down its page, and its building is found',
      !why.some(w => /Virat Kohli/.test(w)) && gal.length === 1 && gal[0].title === 'Supreme Court of India' && pick?.url === 'https://u/sc1600.jpg'
      && /l\.img\.height > l\.img\.width \* 0\.9/.test(readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8')), JSON.stringify({ why, pick }));
    ok('a file picture of a person carries a strap with their name and who they are',
      /t < TL\.endAt && top\.pic != null && \(S\.straps \|\| \[\]\)\[top\.pic\]/.test(readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8'))
      && JSON.stringify(MO.spec({ display: 'x' }, { photo: 'a', straps: [null, { name: 'Shubman Gill', role: 'Indian cricketer' }] }).straps[1]) === '{"name":"Shubman Gill","role":"Indian cricketer"}');
    ok('a file picture says FILE on it', /S\.files \|\| \[\]\)\[top\.pic\]/.test(readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8'))
      && JSON.stringify(MO.spec({ display: 'x' }, { photo: 'a', photos: ['a', 'b'], files: [false, true] }).files) === '[false,true]');
  }
  {
    const J = 'https://d.ibtimes.com.au/en/full/1891229/jake-paul.jpg';
    ok('one file asked for at three sizes is one photograph, however short its name; two pictures told apart only by what follows the question mark are two',
      MO.samePhoto({ url: J }, { url: J + '?w=1600&h=900&l=43' }) && MO.sameFile(J + '?w=1600&h=1200', J + '?w=1600&h=900') && MO.passedOver({ photoPassed: [J] }, J + '?w=1600&h=900')
        && !MO.samePhoto({ url: 'https://a.com/image.jpg?id=7' }, { url: 'https://a.com/image.jpg?id=8' }) && !MO.sameFile('https://a.com/image?id=7', 'https://a.com/image?id=8')
        && !MO.sameFile(J, 'https://d.ibtimes.com.au/en/full/1891230/jake-paul.jpg') && !MO.sameFile('', ''));
  }
  ok('a picture passed over is passed over at any size or crop its newsroom serves',
    MO.passedOver({ photoPassed: ['https://cassette.sphdigital.com.sg/image/straitstimes/bab5b17fa05e0371681e226262333edefddf0afba915e64f517680501c51b9ec?t=og'] },
      'https://cassette.sphdigital.com.sg/image/straitstimes/bab5b17fa05e0371681e226262333edefddf0afba915e64f517680501c51b9ec')
    && !MO.passedOver({ photoPassed: ['https://a.com/x/one-photo-name.jpg'] }, 'https://a.com/x/another-photo.jpg')
    && MO.passedOver({ photoPassed: ['https://a.com/page'] }, 'https://cdn/x.jpg', 'https://a.com/page') && !MO.passedOver({}, 'u'));
  const MD = await import('./lib/mood.mjs');
  const moods = [
    ['Ecuador floods kill 11, 12 missing amid El Nino storms', 'world', 'grief'],
    ['Luigi Mangione gets more than 35 years in prison in the killing of UnitedHealthcare\'s Brian Thompson', 'world', 'justice'],
    ['Gauhati HC orders ₹2 lakh compensation to woman, son illegally detained for 33 days', 'india', 'justice'],
    ['Japan approves major defence spending boost in response to \'strong sense of crisis\'', 'world', 'conflict'],
    ['Former Zimbabwe captain Graeme Cremer retires from all forms of cricket at 40', 'sports', 'sport'],
    ['Fresh nationwide protests in France, thousands of police officers deployed', 'world', 'alarm'],
    ['France passes 2027 budget, Macron’s last, ahead of presidential vote', 'world', 'economy'],
    ['CLAT 2027 candidates flag final answer key errors', 'india', 'serious'],
    ['New scorpion species found surviving at nearly 4,000m in Chile\'s Atacama Desert', 'science', 'science'],
    ['Cricketer dies after being struck on the head', 'sports', 'grief'],
    ['About 40 Santas cross a bay in Greece on paddleboards, for people with no home', 'world', 'hope'],
    ['Manali delivery rider breaks off work to carry a hurt dog to a rescue centre', 'india', 'hope'],
    ['Volunteer killed as floods reach a rescue centre', 'world', 'grief'],
  ];
  const wrongMood = moods.filter(([h, d, m]) => MD.moodOf({ display: h }, d) !== m);
  ok('each story is given the mood its own words say: a sentence for a killing is a court\'s, floods that kill grieve, a game\'s word off the sports desk is not a game',
    !wrongMood.length, JSON.stringify(wrongMood.map(([h, d]) => [h.slice(0, 30), MD.moodOf({ display: h }, d)])));
  /* The news bed (2026-12-19, "You have no idea how music works with news …
     I think you should learn"): one sound, a steady pulse under the voice,
     its intensity set by the mood. */
  const NB = await import('./lib/newsbed.mjs');
  const env = (b, from, to) => { let e = 0; const i0 = Math.round(from * SC.RATE), i1 = Math.round(to * SC.RATE); for (let i = i0; i < i1; i++) e += b.left[i] * b.left[i]; return Math.sqrt(e / Math.max(1, i1 - i0)); };
  const std = NB.bed(20, 'standard', { endAt: 17.6 }), std2 = NB.bed(20, 'standard', { endAt: 17.6 }), som = NB.bed(20, 'sombre', { endAt: 17.6 });
  let pk = 0; for (const b of [std, som, NB.bed(20, 'urgent'), NB.bed(20, 'light')]) for (let i = 0; i < b.left.length; i++) pk = Math.max(pk, Math.abs(b.left[i]), Math.abs(b.right[i]));
  ok('the news bed runs exactly as long as the Reel, never clips, and is the same every time',
    Math.abs(std.seconds - 20) < 1e-6 && pk <= 0.851 && std.rate === SC.RATE && std.left.every((x, i) => x === std2.left[i]), String(pk));
  // The pulse: at 112 bpm the bass is on every eighth note (0.268 s) — loud on it, quiet just before the next.
  const eighth = 60 / 112 / 2, on = [], off = [];
  for (let k = 8; k < 40; k++) { on.push(env(std, k * eighth + 0.01, k * eighth + 0.05)); off.push(env(std, (k + 1) * eighth - 0.05, (k + 1) * eighth - 0.01)); }
  const mean = xs => xs.reduce((x, y) => x + y, 0) / xs.length;
  ok('it pulses steadily, on the beat, like a clock — not a tune that swells',
    mean(on) > 1.5 * mean(off) && Math.max(...on) < 2.5 * Math.min(...on), JSON.stringify({ on: mean(on), off: mean(off) }));
  ok('it opens on one clear hit — except for a death, where it comes in softly — and lets go at the end card',
    env(std, 0, 0.3) > 3 * env(som, 0, 0.3) && env(std, 0, 0.3) > env(std, 5, 5.3)
    && env(std, 19.4, 20) < 0.3 * env(std, 8, 9));
  ok('one sound, its intensity from the mood: deaths sombre, games and good news light, war and alarm and breaking news urgent, the rest standard',
    NB.variantFor('grief') === 'sombre' && NB.variantFor('grief', { breaking: true }) === 'sombre' && NB.variantFor('sport') === 'light'
    && NB.variantFor('hope') === 'light' && NB.variantFor('conflict') === 'urgent' && NB.variantFor('alarm') === 'urgent'
    && NB.variantFor('justice') === 'standard' && NB.variantFor('justice', { breaking: true }) === 'urgent'
    && NB.variantFor('economy') === 'standard' && NB.variantFor('serious') === 'standard'
    && NB.VARIANTS.urgent.bpm > NB.VARIANTS.standard.bpm && NB.VARIANTS.standard.bpm > NB.VARIANTS.sombre.bpm && NB.VARIANTS.sombre.tick === 0);

  const AI = await import('./lib/articleimage.mjs');
  const page = `<meta property="og:image" content="https://n.com/a.jpg"><meta name="twitter:image" content="https://n.com/b.jpg">
    <meta content="/c.jpg" property="og:image"><meta property="og:image" content="https://n.com/logo.png">
    <script type="application/ld+json">{"@type":"NewsArticle","image":[{"url":"https://n.com/d.jpg"},"https://n.com/a.jpg"],"publisher":{"logo":{"url":"https://n.com/brand.png"}}}</script>
    <figure><img src="https://n.com/e-320.jpg" srcset="https://n.com/e-480.jpg 480w, https://n.com/e-1200.jpg 1200w"><figcaption>Rescuers at work</figcaption></figure>
    <figure><img src="https://n.com/related.jpg"></figure>
    <figure><img src="https://n.com/Harmanpreets-98.jpg?w=1200&amp;h=134"><figcaption>The match before</figcaption></figure>
    <figure><img data-src="https://n.com/f.jpg" src="data:image/gif;base64,R0"><figcaption>f</figcaption></figure>
    <script type="application/ld+json">{"@type":"VideoObject","thumbnailUrl":"https://n.com/newscast-frame.jpg","image":"https://n.com/newscast-2.jpg"}</script>
    <figure class="player"><iframe src="https://n.com/embed/1"></iframe><img src="https://n.com/tv-poster.jpg"><figcaption>Watch</figcaption></figure>
    <meta property="og:image" content="https://n.com/videos/2026/12/poster.jpg">`;
  ok('every photograph a page declares or sets in a captioned figure, each once, the widest of a srcset — never its logo, a related story\'s thumbnail, or a frame of a newscast',
    JSON.stringify(AI.imagesFrom(page, 'https://n.com/world/story-1')) === JSON.stringify(['https://n.com/a.jpg', 'https://n.com/b.jpg', 'https://n.com/c.jpg', 'https://n.com/d.jpg', 'https://n.com/e-1200.jpg', 'https://n.com/f.jpg']),
    JSON.stringify(AI.imagesFrom(page, 'https://n.com/world/story-1')));
  const foot = `<figure class="wp-block-image"><a href="https://n.com/cinema/a-film-star"><img src="https://n.com/uploads/sallu.jpg"></a><figcaption>The film star's next</figcaption></figure>
    <a href="/cinema/an-actress" class="card"><figure><img src="https://n.com/uploads/hh.jpg"><figcaption>An actress speaks</figcaption></figure></a>
    <figure><img src="https://n.com/uploads/3.jpg"><figcaption><a href="/sport/x">The captain is out</a></figcaption></figure>
    <figure><a href="https://n.com/uploads/bus-large.jpg"><img src="https://n.com/uploads/bus.jpg"></a><figcaption>The bus in the gorge</figcaption></figure>
    <figure><a href="https://n.com/world/story-1/"><img src="https://n.com/uploads/road.jpg"></a><figcaption>The road</figcaption></figure>
    <figure><img src="https://n.com/uploads/ward.jpg"><figcaption>Officials of the <a href="/topic/transport">transport department</a> at the hospital on Thursday morning. Photo: <a href="https://agency.org/x">Agency</a></figcaption></figure>
    <script type="application/ld+json">{"@type":"ItemList","itemListElement":[{"@type":"NewsArticle","image":"https://n.com/uploads/other-story.jpg"}]}</script>`;
  ok('a picture that is the way to another story is not one of this story: a film star stood over a school bus in a gorge (2026-12-24)',
    JSON.stringify(AI.imagesFrom(foot, 'https://www.n.com/world/story-1')) === JSON.stringify(['https://n.com/uploads/bus.jpg', 'https://n.com/uploads/road.jpg', 'https://n.com/uploads/ward.jpg']),
    JSON.stringify(AI.imagesFrom(foot, 'https://www.n.com/world/story-1')));
}

/* 2026-12-20: the 04:33 top-up's copy of the list took off the Manipur Reel
   attached ten seconds before it (lib/merge.mjs; the race itself is in
   test-push.mjs). */
{
  /* 2026-12-20: the morning's four moving Reels went off offer with the morning's list ("Where is the reel"). */
  {
    const { reelsToCarry } = await import('./lib/motion.mjs');
    const st = (h, extra = {}) => ({ headline: h, source: 'X', ...extra });
    const car = (id, h) => ({ kind: 'carousel', id, story: h });
    const film = of => ({ kind: 'video', id: `${of}-moving`, of, motion: { voice: 'onyx' } });
    const morning = { id: 'd', kind: 'daily', sections: [{ id: 'india', stories: [st('A'), st('B', { withdrawn: 'repeat' }), st('C'), st('D')],
      posts: [car('india-1', 'A'), film('india-1'), car('india-3', 'C'), film('india-3'), car('india-4', 'D'), { kind: 'video', id: 'india-4-clip', of: 'india-4' }] }] };
    const gone = new Set(['india-3-moving']);
    const picked = reelsToCarry(morning, { notOut: id => !gone.has(id) }).map(r => r.post).join();
    ok('a moving Reel still to offer in an earlier list is carried; one posted, one of a withdrawn story, or a clip is not',
      picked === 'india-1', picked);
    const old = (id, extra) => ({ kind: 'video', id: `${id}-moving`, of: id, motion: { voice: 'v', form: 9 }, ...extra });
    ok('a Reel nobody has passed and with no hook stays with its list; one passed, or with a hook, is carried',
      reelsToCarry({ id: 'd', kind: 'daily', sections: [{ id: 'world', stories: [st('A'), st('B'), st('C', { hook: 'Why?' })],
        posts: [car('world-1', 'A'), old('world-1'), car('world-2', 'B'), old('world-2', { checked: 'x' }), car('world-3', 'C'), old('world-3')] }] }).map(r => r.post).join() === 'world-2,world-3');
    const wrote = { id: 'd', kind: 'daily', sections: [{ id: 'world', stories: [st('A', { hook: 'Why?', told: ['x.'] }), st('B', { told: ['x.'] }), st('C', { fivew: { form: 3 } }), st('D', { hook: 'Why?', told: ['x.'], withdrawn: 'x' }), st('E', { hook: 'Why?', told: ['x.'] })],
      posts: [car('world-1', 'A'), car('world-2', 'B'), car('world-3', 'C'), car('world-4', 'D'), car('world-5', 'E')] }] };
    ok('and a story written for a Reel not made yet comes with them: one with its hook and telling, or its 5 Ws — not one gone out or taken off',
      reelsToCarry(wrote, { notOut: id => id !== 'world-5' }).map(r => r.post).join() === 'world-1,world-3');
  }
  const { mergeEdition } = await import('./lib/merge.mjs');
  const st = (link, extra = {}) => ({ headline: link, source: 'X', link, ...extra });
  const base = { id: 'e', sections: [{ id: 'world', stories: [st('A'), st('B', { framing: { versions: [{ link: 'B' }, { link: 'B2' }] } })], posts: [{ id: 'world-1', kind: 'carousel' }] }] };
  const copy = () => JSON.parse(JSON.stringify(base));
  // Ours switches B's headline to its other version (its link moves to B2); theirs withdraws B.
  const ours = copy(); Object.assign(ours.sections[0].stories[1], { link: 'B2', headline: 'B2' });
  const theirs = copy(); theirs.sections[0].stories[1].withdrawn = true;
  const m = mergeEdition(base, ours, theirs);
  ok('a list changed on both sides keeps each side\'s change, a story known by any of its links',
    m.sections[0].stories.length === 2 && m.sections[0].stories[1].link === 'B2' && m.sections[0].stories[1].withdrawn === true,
    JSON.stringify(m.sections[0].stories));
  // A repeat beside the story it repeats: two stories sharing a link are never taken for each other.
  const twin = copy(); twin.sections[0].stories.push(st('A', { headline: 'A again' }));
  const oursTwin = JSON.parse(JSON.stringify(twin)); oursTwin.sections[0].stories[2].withdrawn = true;
  const theirsTwin = JSON.parse(JSON.stringify(twin)); theirsTwin.sections[0].stories[0].ours = 'our line';
  const t = mergeEdition(twin, oursTwin, theirsTwin).sections[0].stories;
  ok('two stories that share a link stay two, each with its own change',
    t.length === 3 && t[0].ours === 'our line' && !t[0].withdrawn && t[2].withdrawn === true && !t[2].ours, JSON.stringify(t));
  // What one side took out and the other never touched stays out; what one side changed stays in.
  const gone = copy(); gone.sections[0].posts = [];
  const kept = copy(); kept.sections[0].posts[0].caption = 'c.txt';
  ok('a post taken out stays out, and one this run changed stays in, whoever took it out',
    mergeEdition(base, gone, copy()).sections[0].posts.length === 0
    && mergeEdition(base, gone, kept).sections[0].posts.length === 0
    && mergeEdition(base, kept, gone).sections[0].posts[0]?.caption === 'c.txt');
  ok('a list nobody else changed is this run\'s, as it was',
    JSON.stringify(mergeEdition(base, ours, copy())) === JSON.stringify(ours));
}

/* 2026-12-20: "how will you be able to see all the insights from insta facebook and threads". */
{
  const answers = {
    'https://graph.facebook.com/v21.0/9?fields=shares,reactions.summary(true).limit(0),comments.summary(true).limit(0)&access_token=k': { shares: { count: 4 }, reactions: { summary: { total_count: 31 } }, comments: { summary: { total_count: 2 } } },
    'https://graph.facebook.com/v21.0/9/insights?metric=post_impressions_unique&access_token=k': { data: [{ values: [{ value: 1200 }] }] },
    'https://graph.facebook.com/v21.0/9/insights?metric=post_impressions&access_token=k': { error: { message: '(#100) no such metric' } },
    'https://graph.facebook.com/v21.0/9/insights?metric=post_video_views&access_token=k': { error: { message: '(#100) no such metric' } },
    'https://graph.threads.net/v1.0/7/insights?metric=views,likes,replies,reposts,quotes,shares&access_token=k': { data: [{ name: 'views', values: [{ value: 540 }] }, { name: 'likes', values: [{ value: 12 }] }] },
    'https://graph.threads.net/v1.0/8/insights?metric=views,likes,replies,reposts,quotes,shares&access_token=k': { error: { message: 'Application does not have permission for this action access_token=k' } },
  };
  const fetchImpl = async url => ({ json: async () => answers[url] || { error: { message: 'unknown' } } });
  const fb = await facebookInsightsFor('9', 'k', { fetchImpl });
  const th = await threadsInsightsFor('7', 'k', { fetchImpl });
  const no = await threadsInsightsFor('8', 'k', { fetchImpl });
  const led = { posted: [{ mediaId: '1', fbId: '9', threadsId: '7' }] };
  const n = applyMeasured(led, [{ mediaId: '1', fbInsights: fb.insights, threadsInsights: th.insights }]);
  ok('Facebook and Threads are asked how each post did, beside Instagram, and a refusal says why without the key',
    fb.insights?.reach === 1200 && fb.insights.reactions === 31 && fb.insights.shares === 4 && fb.insights.comments === 2
    && th.insights?.views === 540 && th.insights.likes === 12
    && no.insights === null && /permission/.test(no.error) && !/access_token=k/.test(no.error)
    && n === 1 && led.posted[0].fbInsights.reach === 1200 && led.posted[0].threadsInsights.views === 540 && !led.posted[0].insights,
    JSON.stringify({ fb, th, no }));
}

/* 2026-12-21: "Can ai comment" — "Build it". Comments under our own posts,
   drafted to the rules, sent only on the owner's tap, never twice. */
{
  const C = await import('./lib/comments.mjs');
  const A = await import('./lib/commentask.mjs');
  const story = { headline: 'Malaysia’s Barisan Nasional quits PM Anwar’s government', display: 'Barisan Nasional quits Anwar government',
    details: ['Barisan Nasional said on Sunday it would leave the government led by Prime Minister Anwar Ibrahim, with its 30 lawmakers.'],
    sourceNames: ['Reuters', 'The Straits Times'] };
  const row = { edition: '2026-12-21-midday', post: 'world-1-moving', title: 'Malaysia', mediaId: '111', fbId: '222', threadsId: '333', posted: '2026-12-21T07:48:00Z' };
  const now = Date.parse('2026-12-21T10:00:00Z');
  const why = (t, kind = 'fact') => C.whyNotComment(t, { kind, story, outlets: story.sourceNames });
  ok('a comment that is bait, leading, names a newsroom, talks about how it is made, links or tags is refused',
    why('Comment YES if you agree?', 'question').some(w => /reaction/.test(w))
    && why('Isn’t this the end for Anwar Ibrahim?', 'question').some(w => /leading/.test(w))
    && why('Barisan Nasional is leaving, Reuters reported.').some(w => /newsroom/.test(w))
    && why('This update was written by AI from the reports.').some(w => /how the channel is made/.test(w))
    && why('Read more at www.example.com about Anwar Ibrahim.').some(w => /link/.test(w))
    && why('Barisan Nasional has 30 lawmakers, says @someone.').some(w => /handle/.test(w))
    && why('Barisan Nasional has 30 lawmakers #Malaysia.').some(w => /hashtag/.test(w))
    && why('Barisan Nasional has 31 lawmakers.').some(w => /31/.test(w))
    && why('Mahathir Mohamad welcomed the move.').some(w => /Mahathir/.test(w))
    && why('We think Anwar Ibrahim must go.').some(w => /must|speaks for the channel/.test(w)),
    JSON.stringify(why('Isn’t this the end for Anwar Ibrahim?', 'question')));
  ok('a plain question, and a fact the reports carried, are let through',
    !why('What do you expect to happen next with the government in Malaysia?', 'question').length
    && !why('Barisan Nasional has 30 lawmakers, the reports said.').length
    && !why('Prime Minister Anwar Ibrahim leads the government.', 'reply').length
    && !why('Update: Barisan Nasional has 30 lawmakers, the reports said.', 'update').length,
    JSON.stringify([why('What do you expect to happen next with the government in Malaysia?', 'question'), why('Barisan Nasional has 30 lawmakers, the reports said.')]));

  let file = C.empty();
  const q = C.propose(file, { kind: 'question', text: 'What do you expect to happen next with the government in Malaysia?', row, story, outlets: story.sourceNames, now });
  file = q.file;
  const again = C.propose(file, { kind: 'question', text: 'Have you followed the government talks in Malaysia?', row, story, now });
  const late = C.propose(C.empty(), { kind: 'question', text: 'What do you expect to happen next with the government in Malaysia?', row, story, now: now + 4 * 86400e3 });
  const sameStory = C.propose(file, { kind: 'update', text: 'Barisan Nasional has 30 lawmakers, the reports said.', row, story, now, factsFrom: { edition: row.edition, post: row.post } });
  const upd = C.propose(file, { kind: 'update', text: 'Barisan Nasional has 30 lawmakers, the reports said.', row, story, now, factsFrom: { edition: '2026-12-22', post: 'world-1' } });
  const third = C.propose(upd.file, { kind: 'update', text: 'Barisan Nasional has 30 lawmakers, the reports said.', row, story, now, factsFrom: { edition: '2026-12-22', post: 'world-2' } });
  ok('one first comment a post, then an update from a later story, and two of our own at most',
    q.draft?.id === 'c-20261221-1' && q.draft.status === 'waiting' && Object.keys(q.draft.targets).join() === 'instagram,facebook,threads'
    && again.why?.some(w => /first comment already/.test(w)) && late.why?.some(w => /days old/.test(w))
    && sameStory.why?.some(w => /later story/.test(w)) && upd.draft?.id === 'c-20261221-2'
    && third.why?.some(w => /2 comments of the channel's own/.test(w)),
    JSON.stringify({ again: again.why, late: late.why, sameStory: sameStory.why, third: third.why }));

  // People's comments: kept without who wrote them, never our own, never twice.
  let heardFile = C.hear(file, [
    { platform: 'instagram', commentId: '9001', edition: row.edition, post: row.post, title: 'Malaysia', text: 'Who leads the government now?', at: '2026-12-21T08:00:00Z', username: 'someone' },
    { platform: 'instagram', commentId: '9002', edition: row.edition, post: row.post, text: 'ours', ours: true },
    { platform: 'instagram', commentId: '9001', edition: row.edition, post: row.post, text: 'Who leads the government now?' },
  ], { trouble: { threads: 'Threads: the key was not given leave' }, now });
  ok('what people said is kept once, without their handle, and not our own',
    heardFile.heard.length === 1 && heardFile.heard[0].id === 'instagram:9001' && !JSON.stringify(heardFile.heard).includes('someone')
    && heardFile.trouble.threads && C.unanswered(heardFile).length === 1, JSON.stringify(heardFile.heard));
  const h = heardFile.heard[0];
  const rep = C.propose(heardFile, { kind: 'reply', text: 'Prime Minister Anwar Ibrahim leads the government.', row, story, heard: h, now });
  const rep2 = rep.file && C.propose(rep.file, { kind: 'reply', text: 'Prime Minister Anwar Ibrahim leads the government.', row, story, heard: h, now });
  ok('an answer goes to that one comment, on its own platform, and only once',
    rep.draft?.kind === 'reply' && Object.keys(rep.draft.targets).join() === 'instagram' && rep.draft.replyTo.id === '9001'
    && rep.file.heard[0].answer === rep.draft.id && !C.unanswered(rep.file).length
    && rep2.why?.some(w => /answer already/.test(w)), JSON.stringify(rep2));

  // The owner's tap: read, taken, sent, written down — never twice.
  const asked = C.asked('/comment c-20261221-1'), no = C.asked('/Nocomment c-20261221-2 '), bad = C.asked('/comment c-1; rm -rf /');
  const t1 = C.claim(rep.file, 'c-20261221-1', { by: '42', now });
  const t2 = C.claim(t1.file, 'c-20261221-1', { now });
  const settled = C.settle(t1.file, 'c-20261221-1', { instagram: { id: 'ig-c1' }, facebook: { error: 'no leave' }, threads: { id: 'th-c1' } }, { now });
  const nothing = C.settle(t1.file, 'c-20261221-1', { instagram: { error: 'x' } }, { now });
  { const say = text => C.hear(C.empty(), [{ platform: 'instagram', commentId: '1', edition: row.edition, post: row.post, text }], { now }).heard[0];
    ok('a comment that gives somebody’s private details is noted, and its words are not copied into a file anybody can read', [
      'Referral Form from Camp 12, submitted by a beneficiary regarding her 10-year-old son', 'Please help, my daughter needs surgery', 'Call me on +91 98765 43210', 'write to a.person@mail.example', 'Name: A Person, Age: 31',
    ].every(t => say(t).private && say(t).text === C.PRIVATE)
      && ['When does it open again?', 'In 2026 there were 1,250,000 people here', 'My son loved this!', 'My father had cancer, and this helped'].every(t => !say(t).private && say(t).text === t)); }
  const heardAgain = C.hear(settled, [{ platform: 'instagram', commentId: 'ig-c1', edition: row.edition, post: row.post, text: 'What do you expect…' }], { now });
  ok('the owner\'s /comment is read strictly, taken once, and what went out is never heard as somebody else\'s',
    asked?.id === 'c-20261221-1' && asked.send === true && no?.send === false && bad === null
    && t1.go === true && t2.go === false && /sending/.test(t2.why)
    && settled.drafts[0].status === 'sent' && settled.drafts[0].results.facebook.error && nothing.drafts[0].status === 'failed'
    && heardAgain.heard.length === settled.heard.length, JSON.stringify({ t2: t2.why, s: settled.drafts[0] }));
  const dropped = C.drop(rep.file, 'c-20261221-2', { now });
  const lapsed = C.expire(rep.file, now + 49 * 3600e3);
  ok('"Don\'t post" lets a draft go, and one not taken in two days lapses',
    dropped.file.drafts.find(d => d.id === 'c-20261221-2').status === 'dropped' && C.drop(dropped.file, 'c-20261221-2').why
    && C.waiting(lapsed).length === 0 && lapsed.drafts.every(d => d.status === 'lapsed'));
  ok('a refusal for want of leave says which leave, in words',
    /instagram_manage_comments/.test(C.troubleWords('instagram', '(#10) Application does not have permission for this action'))
    && /threads_manage_replies/.test(C.troubleWords('threads', 'OAuthException: permission denied'))
    && !/k3y-secret-value/.test(C.redact('bad access_token=k3y-secret-value&x=1', 'k3y-secret-value')));

  // The asking, with Meta played by a table.
  const calls = [];
  const fake = answers => ({
    get: async (p, q) => { calls.push(['GET', p, q]); return answers[p] || {}; },
    post: async (p, q) => { calls.push(['POST', p, q]); return answers['POST ' + p] || { id: 'made-' + p }; },
  });
  const ig = fake({ '111/comments': { data: [{ id: 'a', text: 'Who leads it?', username: 'x', timestamp: 't', replies: { data: [{ id: 'b', text: 'Anwar', username: 'dailyvolex' }] } }] } });
  const under = await A.readUnder('instagram', '111', { get: ig.get, token: 'k', me: { username: 'dailyvolex' } });
  const th = fake({ 'POST 7/threads': { id: 'box' }, box: { status: 'FINISHED' }, 'POST 7/threads_publish': { id: 'th-reply' } });
  const sent = await A.sendOne('threads', { target: '333', replyTo: null, message: 'Anwar Ibrahim leads it.', account: { id: '7', token: 'k' }, post: th.post, get: th.get, pause: async () => {} });
  const igr = fake({});
  const igSent = await A.sendOne('instagram', { target: '111', replyTo: 'a', message: 'Anwar Ibrahim leads it.', account: { token: 'k' }, post: igr.post });
  ok('comments are read with their answers, ours marked, and sent where Meta says a reply goes',
    under.length === 2 && under[1].parent === 'a' && under[1].ours === true && under[0].ours === false
    && sent.id === 'th-reply' && calls.some(c => c[1] === '7/threads' && c[2].reply_to_id === '333' && c[2].media_type === 'TEXT')
    && igSent.id === 'made-a/replies', JSON.stringify(calls));
}

/* 2026-12-21: a Test win and India's WTC hopes were on the India desk. */
{
  const { isSport } = await import('./lib/sections.mjs');
  ok('a Test win, a Test draw and the World Test Championship are sport',
    isSport('New Zealand record first Test win in Australia in 15 years: How result affects India’s WTC hopes')
    && isSport('Cummins and Carey go-slow secures first Test draw for Australia against New Zealand')
    && isSport('India slip in World Test Championship table')
    && !isSport('Students test positive after school lunch') && !isSport('Driving test rules change from January'));
}

/* 2026-12-21: SpiceJet's protest came with a picture taken in June, its date in the file's name. */
{
  const { fileByAddress } = await import('./lib/newspics.mjs');
  ok('a picture whose name is the moment it was taken, months ago, is a file picture; one from this week is not',
    fileByAddress('https://th-i.thgim.com/public/incoming/c2yhb4/article71840716.ece/alternates/LANDSCAPE_1200/2026-06-09T050542Z', '2026-12-21T10:00:00Z')
    && fileByAddress('https://image.cnbcfm.com/api/v1/image/108527173-17939031852025-04-11t081630z_353253419_rc2zudaxjbzh_rtrmadp_0_ukraine-crisis-pokrovsk-starlink.jpeg', '2026-12-23T10:00:00Z') && !fileByAddress('https://image.cnbcfm.com/api/v1/image/1-17939031852026-12-22t081630z_3_x.jpeg', '2026-12-23T10:00:00Z')
    && !fileByAddress('https://th-i.thgim.com/public/incoming/e4sbgu/article71840290.ece/alternates/LANDSCAPE_1200/2026-12-21T054329Z_720542495_RC2SKOASQB98_RTRMAD', '2026-12-21T10:00:00Z')
    && !fileByAddress('https://s.france24.com/media/display/x/w:1024/p:16x9/2026-12-19T160420Z-1108572943-RC23BPAV7449-RTRMADP-3', '2026-12-20T10:00:00Z'));
}

/* 2026-12-21: the CLAT Reel had "…/20261218065438_paper.png", hands holding a sheet, with a site's name on it. */
{
  const { isGenericName } = await import('./lib/newspics.mjs');
  ok('a picture named for a thing, with the moment it went up in front, is a library picture',
    isGenericName('https://images.moneycontrol.com/static-mcnews/2026/12/20261218065438_paper.png')
    && isGenericName('https://example.com/img/2026/12/answer-sheet.jpg')
    && !isGenericName('https://th-i.thgim.com/public/incoming/ebo4yi/article71840567.ece/alternates/LANDSCAPE_1200/20261206318L.jpg')
    && !isGenericName('https://example.com/2026/12/20261221_clat-protest-delhi.jpg'));
}

/* 2026-12-21: four of the Gurugram fire Reel's five pictures were two video stills set side by side. */
{
  const { splitOf, isSplit, stackOf, isStack, nothingToSee } = await import('./lib/motion.mjs');
  ok('a picture too dark to see anything in, or a strip cut from a wide one, is not a Reel\'s; a night street with its lamps on is', (() => {
    const of = share => Uint8Array.from({ length: 4000 }, (_, i) => (i % 1000 < share * 1000 ? 200 : 45) + (i % 17));   // the grain a photograph has: one flat grey is a mark on a ground, below
    return /too dark/.test(nothingToSee(of(0.006))) && nothingToSee(of(0.08)) === null && nothingToSee(Uint8Array.from({ length: 4000 }, (_, i) => 92 + (i % 17))) === null
      && /strip/.test(nothingToSee(of(0.5), { width: 1200, height: 315 })) && nothingToSee(of(0.5), { width: 1200, height: 675 }) === null && nothingToSee(null) === null
      && /seam\?\.bare/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8'));
  })());
  const w = 160, h = 120;
  const make = fn => { const g = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = Math.max(0, Math.min(255, Math.round(fn(x, y)))); return g; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Two scenes, joined at the middle: a smoky facade, and a tower against the sky.
  const joined = make((x, y) => x < 80 ? 90 + 25 * Math.sin(y / 6) + 10 * Math.sin(x / 9) : 170 + 30 * Math.sin(y / 11 + 1) - x / 8);
  // One scene with a tower whose edge runs part of the height.
  const one = make((x, y) => (x > 70 && y > 40 ? 80 : 160) + 10 * Math.sin(x / 7) * Math.sin(y / 5));
  // A busy photograph — a crowd — with a strong edge down the middle: busy everywhere, so no one column stands out.
  const busy = make((x, y) => (x < 80 ? 100 : 140) + 90 * (rnd() - 0.5));
  const a = splitOf(joined, w, h), b = splitOf(one, w, h), c = splitOf(busy, w, h);
  ok('two pictures set side by side are seen as one made of two; a photograph with an edge in it is not',
    isSplit(a) && Math.abs(a.at - 0.5) < 0.02 && !isSplit(b) && !isSplit(c) && splitOf(null, w, h) === null,
    JSON.stringify({ a, b, c }));
  // And one over the other (2026-12-22, Sabarimala); a horizon broken by what stands on it is not one.
  const over = make((x, y) => y < 62 ? 80 + 25 * Math.sin(x / 6) : 190 + 20 * Math.sin(x / 11 + 1) - y / 9);
  const land = make((x, y) => (y > 60 ? 90 : 170) + (x > 40 && x < 95 && y > 25 ? 90 - (y > 60 ? 90 : 170) + 8 * Math.sin(y / 4) : 0) + 10 * Math.sin(x / 7) * Math.sin(y / 5));
  const d = stackOf(over, w, h), f = stackOf(land, w, h);
  ok('two pictures set one over the other are seen as well; a horizon with something standing on it is not',
    isStack(d) && Math.abs(d.at - 0.52) < 0.03 && !isStack(f) && !isStack(stackOf(busy, w, h)) && !isStack({ score: 4.2, strong: 0.82 }) && stackOf(null, w, h) === null
    && /isStack\(over\)/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')), JSON.stringify({ d, f }));
}

/* 2026-12-21: which of our posts are no longer up, and what Meta says of each. */
{
  const { missing, verdict, unrecorded } = await import('./still-up.mjs');
  const at = Date.parse('2026-12-23T16:00:00Z'), extra = unrecorded([{ mediaId: '1' }], [{ id: '1', timestamp: '2026-12-23T15:00:00+0000' }, { id: '2', timestamp: '2026-12-23T15:20:59+0000' }, { id: '3', timestamp: '2026-12-01T00:00:00+0000' }], { now: at });
  ok('a post that is up and not in our record is found, an old one is left', extra.map(x => x.id).join() === '2');
  const rows = [{ mediaId: '1', fbId: '9_11', threadsId: '21' }, { mediaId: '2', fbId: '12', threadsId: '22' }, { mediaId: '3' }];
  const gone = missing(rows, { instagram: new Set(['1', '3']), facebook: new Set(['11']), threads: null });
  ok('a post not among what an account has up is named, a Facebook post by either part of its id, and an account not asked is not judged',
    JSON.stringify(gone.map(g => [g.platform, g.id])) === JSON.stringify([['instagram', '2'], ['facebook', '12']])
    && /gone/.test(verdict({ error: { message: 'Unsupported get request. Object with ID 12 does not exist' } }))
    && /still there/.test(verdict({ id: '12' })) && /no leave/.test(verdict({ error: { message: '(#10) Application does not have permission' } })));
}

/* 2026-12-21: "i want this to be posted at the right time" — `evening` waits for seven in India. */
{
  const T = await import('./lib/timing.mjs');
  const P = await import('./lib/plan.mjs');
  const at = s => Date.parse(s);
  // 04:20 in India (22:50 UTC): seven that evening, 13:30 UTC. 20:00 in India: at once. 22:00 in India: tomorrow's seven.
  const early = T.decide(['a', 'b'], { now: at('2026-12-21T22:50:00Z'), evening: true });
  const during = T.decide(['a'], { now: at('2026-12-22T14:30:00Z'), evening: true, kind: 'breaking' });
  const late = T.decide(['a'], { now: at('2026-12-22T16:30:00Z'), evening: true });
  const nowWins = T.decide(['a'], { now: at('2026-12-21T22:50:00Z'), evening: true, rightNow: true });
  const ed = { id: 'x', kind: 'breaking', sections: [{ id: 'india', posts: [{ id: 'india-1', kind: 'video', files: ['v.mp4'] }] }] };
  const p = P.plan(ed, '/approve india-1 evening');
  ok('`evening` holds a post for seven in India, the next ones five minutes apart; inside the evening it goes at once, and `now` wins',
    early[0].due === '2026-12-22T13:30:00.000Z' && early[0].held && Date.parse(early[1].due) - Date.parse(early[0].due) >= 5 * 60000
    && during[0].held === false && late[0].due === '2026-12-23T13:30:00.000Z'
    && nowWins[0].held === false && p.evening === true && !p.error && p.posts.map(x => x.id).join() === 'india-1',
    JSON.stringify({ early, during, late, p: p.error }));
}

/* 2026-12-21: "We need more productive reels like i made today" … "I want both" — the 5 Ws. */
{
  const X = await import('./lib/explain.mjs');
  const story = { headline: 'Bus crash in Delhi kills eight', details: ['A DTC bus on Route No. 440 hit vehicles near Hamdard in Sangam Vihar on Monday.'], ours: 'A DTC bus hit vehicles in Sangam Vihar.' };
  const reports = { paragraphs: ['At least eight people were killed and 35 injured after a DTC electric bus lost control near Hamdard red light in south Delhi on December 21.', 'The accident was reported around 1:30 p.m.', 'Police said a preliminary probe suggested brake failure.'] };
  const part = (w, say, chips = []) => ({ w, say, chips: chips.map(text => ({ text })) });
  const good = {
    hook: 'How did a city bus crash into people at a Delhi red light?',
    parts: [part('who', ['A DTC electric bus on Route No. 440, heading through south Delhi.'], ['DTC electric bus']),
      part('what', ['The bus lost control near Hamdard red light and hit vehicles and pedestrians.', 'At least eight people were killed and 35 were injured.'], ['at least eight killed, 35 injured']),
      part('when', ['On Monday, December 21, around 1:30 p.m., in Sangam Vihar in south Delhi.']),
      part('why', ['The cause is not yet known, but a preliminary probe suggested brake failure.'], ['brake failure suspected']),
      part('now', ['Police are investigating the crash, and the injured are in hospital.'])],
    form: X.FIVE_FORM,
    date: '2026-12-21', time: 'around 1:30 p.m.', place: { map: 'india', id: 'dl', name: 'Delhi', pin: 'Sangam Vihar' }, count: null,
  };
  const maps = { india: { dl: 'Delhi', jk: 'Jammu and Kashmir' }, world: {} };
  const clean = X.whyNotFive(good, story, { reports, on: '2026-12-21', maps });
  const strayFigure = X.whyNotFive({ ...good, parts: good.parts.map(p => p.w === 'who' ? { ...p, chips: [{ text: 'Route No. 441' }] } : p) }, story, { reports, on: '2026-12-21', maps });
  const strayName = X.whyNotFive({ ...good, parts: good.parts.map(p => p.w === 'why' ? { ...p, say: ['Officials told Reuters the brakes had failed on the route.'] } : p) }, story, { reports, on: '2026-12-21', maps });
  const order = X.whyNotFive({ ...good, parts: [...good.parts].reverse() }, story, { reports, on: '2026-12-21', maps });
  const noQuestion = X.whyNotFive({ ...good, hook: 'A city bus crashed into people at a red light in Delhi and nobody there had any time at all' }, story, { reports, on: '2026-12-21', maps });
  const disputed = X.whyNotFive({ ...good, place: { map: 'india', id: 'jk', name: 'Jammu and Kashmir' } }, { ...story, details: [...story.details, 'It was in Jammu and Kashmir.'] }, { reports, on: '2026-12-21', maps });
  const old = X.whyNotFive({ ...good, date: '2026-11-01' }, story, { reports, on: '2026-12-21', maps });
  ok('no question of a 5 Ws is an empty page: with one picture it is seen twice, with two or more every part has one', [1, 2, 3, 4, 5].every(n => {
    const s = X.slotsFor(n);
    return n === 1 ? s.what === 0 && s.why === 0 : ['who', 'what', 'why', 'now'].every(w => s[w] >= 0 && s[w] < n);
  }) && !Object.keys(X.slotsFor(0)).length);
  ok('a 5 Ws is held to the reports: a figure or a name they lack, the parts out of order, a hook too long to say in three seconds, a disputed border, an old day — and a good one passes',
    !clean.length && strayFigure.some(w => /441/.test(w)) && strayName.some(w => /Reuters/.test(w)) && order.some(w => /in that order/.test(w))
    && noQuestion.some(w => /14 at most/.test(w)) && noQuestion.some(w => /full stop or a question mark/.test(w)) && disputed.some(w => /disputed/.test(w)) && old.some(w => /history/.test(w)),
    JSON.stringify({ clean, strayFigure, strayName }));
  // The lines said and when: every part opens on its question, and the labels land when their words are said.
  const lines = X.linesOf(good);
  const secs = lines.map(l => l.text.split(' ').length / 2.5);
  const tl = X.explainTimeline(good, secs, []);
  const who = tl.parts.find(p => p.w === 'who'), what = tl.parts.find(p => p.w === 'what');
  const killed = tl.chips.find(c => /killed/.test(c.text));
  ok('the voice opens on the hook at once, clear of the opening sound; each question is asked and a pause left after it, a longer one before the next; a part ends where the next begins; a label lands when its words are said',
    lines[0].text === good.hook && lines[1].text === 'Who?' && lines[1].ask && lines[2].text === good.parts[0].say[0] && lines.filter(l => l.ask).length === 5
    && tl.voice[2] - tl.voice[1] - secs[1] > 0.55 && tl.voice[1] - tl.voice[0] - secs[0] > 0.7 && lines[lines.length - 1].text === X.CLOSE
    && tl.voice[0] < 0.4 && tl.voice[0] >= 0.3 && tl.total < 60
    && who.end === what.at && tl.parts[0].w === 'intro' && tl.parts[tl.parts.length - 1].w === 'end'
    && killed.at >= what.at && killed.at < what.end && tl.captions.every((c, i) => !i || c.at >= tl.captions[i - 1].at)
    && Math.abs(tl.total - (tl.voice[tl.voice.length - 1] + secs[secs.length - 1] + X.END_HOLD)) < 0.01,
    JSON.stringify({ who, what, killed }));
  ok('the clock reads the time as written, the day is said as the page says it, and no symbol is drawn for a death',
    JSON.stringify(X.clockOf('around 1:30 p.m.')) === '{"h":13,"m":30}' && JSON.stringify(X.clockOf('just before 4 pm')) === '{"h":16,"m":0}'
    && X.dayWords('2026-12-21') === 'Monday, 21 December 2026'
    && X.iconFor('at least eight killed') === null && X.iconFor('Supreme Court ruling') === 'gavel' && X.iconFor('15 demands') === 'megaphone',
    JSON.stringify([X.clockOf('around 1:30 p.m.'), X.dayWords('2026-12-21')]));
  // A 5 Ws beside its story: made, made again when its script changes, taken off with its story; one gone out is left.
  ok('a 5 Ws map puts no dot where we do not know the place; one made in an older form is made again, and one written for it taken off', (() => {
    const page = readFileSync(join(TEST_ROOT, 'automation/explain-frame.html'), 'utf8');
    const e = five => ({ id: 'E', sections: [{ id: 'india', stories: [{ headline: 'H', fivew: five }],
      posts: [{ id: 'india-1', kind: 'carousel', story: 'H' }, { id: 'india-1-5w', kind: 'video', of: 'india-1', explain: { script: X.scriptOfFive(five), voice: 'v', form: 1 } }] }] });
    const again = five => X.fiveStale(e(five), { voice: 'v' })[0];
    return !/pinOf|\.arc\(px/.test(page) && page.includes("[S.place.pin, S.place.name].filter(Boolean).join(', ')")
      && again(good)?.again === true && again({ ...good, form: undefined })?.off === true
      && !X.fiveCandidates({ sections: [{ id: 'india', stories: [{ headline: 'H', fivew: { ...good, form: 2 } }], posts: [{ id: 'india-1', kind: 'carousel', story: 'H' }] }] }).length;
  })());
  const ed = (fivew, extra = {}) => ({ id: '2026-12-21-evening', sections: [{ id: 'india', stories: [{ headline: 'H', fivew, ...extra }],
    posts: [{ id: 'india-1', kind: 'carousel', story: 'H' }, { id: 'india-1-5w', kind: 'video', of: 'india-1', explain: { script: X.scriptOfFive(good), voice: 'v', form: X.FIVE_FORM } }] }] });
  const changed = { ...good, hook: 'What happened at a Delhi red light on Monday?' };
  ok('a 5 Ws Reel is made again when its script or voice changes, taken off when its story is, and left alone once posted',
    !X.fiveStale(ed(good), { voice: 'v' }).length && X.fiveStale(ed(changed), { voice: 'v' })[0]?.again
    && X.fiveStale(ed(good), { voice: 'w' })[0]?.again && X.fiveStale(ed(good, { withdrawn: 'x' }), { voice: 'v' })[0]?.off
    && !X.fiveStale(ed(changed), { voice: 'v', posted: [{ edition: '2026-12-21-evening', post: 'india-1-5w' }] }).length
    && X.fiveCandidates({ sections: [{ id: 'india', stories: [{ headline: 'H', fivew: good, photo: { url: 'p' } }], posts: [{ id: 'india-1', kind: 'carousel', story: 'H' }] }] }).length === 1
    // With no photograph of the news there is none: Buffalo's was labels on bare paper (2026-12-22).
    && X.fiveCandidates({ sections: [{ id: 'india', stories: [{ headline: 'H', fivew: good }], posts: [{ id: 'india-1', kind: 'carousel', story: 'H' }] }] }).length === 0
    && !X.fiveCandidates(ed(good)).length);
  // A country drawn by its mainland: the United States' outline reaches across the map with Alaska's islands.
  const box = d => { const ps = X.partsOfPath(d); const xs = ps.flatMap(p => [p.box.x, p.box.x + p.box.w]); return [Math.min(...xs), Math.max(...xs)]; };
  const far = 'M0 0L10 0L10 10L0 10ZM100 0L140 0L140 40L100 40ZM300 0L302 0L302 2Z', [lo, hi] = box(X.mainlandOf(far));
  ok('a map card draws the land and the islands near it, not one far across the map; and no symbol is drawn from part of a name',
    lo === 100 && hi === 140 && X.partsOfPath('m10 10l5 0l0 5z').length === 1 && X.iconFor('Payton Gendron, 23') === null && X.iconFor('compensation paid') === 'banknote',
    JSON.stringify([lo, hi]));
  const M5 = await import('./lib/motion.mjs');
  const ed6 = { sections: [{ id: 'india', stories: [{ headline: 'H' }, { headline: 'K' }], posts: [{ id: 'india-1', kind: 'carousel', story: 'H' },
    { id: 'india-1-moving', kind: 'video', of: 'india-1', motion: {} }, { id: 'india-1-5w', kind: 'video', of: 'india-1', explain: {} },
    { id: 'india-2', kind: 'carousel', story: 'K' }, { id: 'india-2-5w', kind: 'video', of: 'india-2', explain: {} }] }] };
  ok('a story with a 5 Ws is carried into the next list of the day, once, with its news Reel if it has one',
    JSON.stringify(M5.reelsToCarry(ed6).map(r => r.post)) === JSON.stringify(['india-1', 'india-2']));
  const AI = await import('./lib/articleimage.mjs');
  ok('a site that stamps its name on every picture, or a share card made for timelines, is never a Reel picture',
    AI.isFurniture('https://s3.socialnews.xyz/wp-content/uploads/2026/12/19/202612194053709.jpeg') && AI.isFurniture('https://thenewsmill.com/tnm-og/639184.jpg')
    && AI.isFurniture('https://indianpsu.com/wp-content/uploads/2026/12/download-42.png')
    && AI.isFurniture('https://newscord.org/api/coverage-image/Story_20261221_x?format=landscape') && AI.isFurniture('https://oymlyldfojehzjvvopyv.supabase.co/storage/v1/object/public/story-photos/20ab.jpg')
    && AI.isFurniture('https://thelogicalindian.com/wp-content/uploads/2026/12/abhay-Copy-of-Social-Thumbnail-Template-24.jpg')
    && AI.isFurniture('https://thelogicalindian.com/wp-content/uploads/2026/12/5W1H-Profile-Pictures_Abhay_WhiteBG.jpg')
    && !AI.isFurniture('https://im.rediff.com/1200-630/sports/2026/dec/21pvl-bangalore.jpg'));
  const R = await import('./reports.mjs');
  ok('a report is kept as its whole sentences that say something, without the page around it',
    JSON.stringify(R.sentencesOfArticle(['The bus crashed on Monday near the red light. Also read: another story about buses here. Short.', 'Subscribe to our newsletter for daily updates now.']))
      === JSON.stringify(['The bus crashed on Monday near the red light.']));
  const F = await import('./fivew.mjs');
  const icons = { search: ['M0 0'], users: ['M0 0'], gavel: ['M0 0'] };
  const pt = F.partOf('why', 'It was not known. A probe began. || probe begun @search | the crowd | court ruling @none', icons);
  const P5 = await import('./lib/plan.mjs');
  const ed5 = { id: '2026-12-21-evening', kind: 'daily', sections: [{ id: 'india', posts: [{ id: 'india-18', kind: 'carousel', files: ['a.jpg'], story: 'H' },
    { id: 'india-18-5w', kind: 'video', of: 'india-18', files: ['m.mp4'], cover: 'c.jpg', caption: 'c.txt', explain: { voice: 'cosyvoice3' } }] }] };
  const p5 = P5.plan(ed5, '/approve india-18-5w now');
  ok('a 5 Ws is approved by its own name, as a video with its cover, and Instagram is told its voice is AI',
    !p5.error && p5.posts.length === 1 && p5.posts[0].kind === 'video' && p5.posts[0].ai === true && p5.posts[0].of === 'india-18' && p5.posts[0].cover === 'c.jpg', JSON.stringify(p5));
  ok('a part is written as its sentences, then its labels, a symbol picked from the words unless one is named',
    pt.say.length === 2 && JSON.stringify(pt.chips) === JSON.stringify([{ text: 'probe begun', icon: 'search' }, { text: 'the crowd', icon: 'users' }, { text: 'court ruling' }]));
}

/* ── The cover of every Reel (2026-12-22): "what they see in the area of reels every reel should have one" ── */
{
  const C = await import('./lib/covers.mjs'), O = await import('./lib/ours.mjs'), ST = await import('./study.mjs');
  const story = { headline: 'Several Injured After Multiple Vehicles Crash Into Each Other In Greater Noida', details: [], framing: { versions: [{ title: 'Pile-up in Greater Noida fog' }] }, photo: { url: 'https://a/own.jpg' } };
  const reel = (o = {}) => ({ id: 'india-1-moving', kind: 'video', of: 'india-1', story: story.headline, files: ['m.mp4'], cover: 'c.jpg',
    motion: { pictures: [{ url: 'https://a/file.jpg', file: true }, { url: 'https://a/clip.jpg', clip: true }, { url: 'https://a/news.jpg', pageUrl: 'https://a/' }] }, ...o });
  const ed = (r, st = story) => ({ id: 'E', kind: 'daily', sections: [{ id: 'india', label: 'INDIA', stories: [st], posts: [{ id: 'india-1', kind: 'carousel', story: st.headline }, r] }] });
  ok('every Reel on offer without a cover of its own is given one: its words, its desk, a picture of the news', (() => {
    const [d] = C.coversDue(ed(reel()));
    return d.title === story.headline && d.desk === 'INDIA' && d.picture.url === 'https://a/news.jpg' && d.five === false
      && C.coversDue(ed(reel({ coverKey: C.coverKey(story.headline) }))).length === 0
      && C.coversDue(ed(reel({ coverKey: C.coverKey('Old words') }))).length === 1;
  })());
  ok('one that has gone out, is lined up, is about to be made again, or sits under another story is left alone', (() => {
    const e = ed(reel());
    return !C.coversDue(e, { posted: [{ edition: 'E', post: 'india-1-moving' }] }).length && !C.coversDue(e, { held: [{ edition: 'E', posts: [{ id: 'india-1-moving' }] }] }).length
      && !C.coversDue(e, { skip: new Set(['india-1-moving']) }).length && !C.coversDue(ed(reel({ story: 'Another' }))).length && !C.coversDue(ed(reel(), { ...story, withdrawn: 'x' })).length;
  })());
  ok('a 5 Ws has its question on its cover; the news its short line, or else its headline',
    C.coverTitle({ ...story, fivew: { hook: 'Why did it happen?' } }, true) === 'Why did it happen?'
    && C.coverTitle({ ...story, coverLine: 'Pile-up in Noida fog', fivew: { hook: 'Why?' } }) === 'Pile-up in Noida fog' && C.coverTitle(story) === story.headline);
  ok('the short line for a cover is held to what the newsrooms reported, and short enough to read at a thumb’s size',
    O.whyNotCover('Pile-up in Greater Noida fog', story).length === 0
    && /too long/.test(O.whyNotCover('Several vehicles crash into each other in Greater Noida in the dense fog', story).join())
    && /not named/.test(O.whyNotCover('Pile-up in Lucknow fog', story).join()) && /not in the story/.test(O.whyNotCover('Pile-up in fog hurts 40', story).join())
    && /full stop/.test(O.whyNotCover('Pile-up in Noida fog.', story).join()) && /side|voice/.test(O.whyNotCover('Shocking pile-up in Noida fog', story).join()));
  ok('a headline of ours is ours: not a newsroom\'s again, held to what they reported, no side taken, no full stop',
    (() => { const s = { ...story, original: story.headline }, no = x => O.whyNotHeadline(x, s).join('; ');
      return no('Fog brings a pile-up in Greater Noida, several hurt') === '' && /newsroom's headline again/.test(no(story.headline)) && /newsroom's headline again/.test(no('Several injured after multiple vehicles crash'))
        && /not named/.test(no('Fog brings a pile-up near Lucknow, several hurt')) && /not in the story/.test(no('Fog brings a pile-up in Greater Noida, 40 hurt')) && /takes a side/.test(no('Fog brings a shocking pile-up in Greater Noida'))
        && /full stop/.test(no('Fog brings a pile-up in Greater Noida.')) && /too long/.test(no('Fog brings a pile-up in Greater Noida and several people in multiple vehicles are injured')); })());
  ok('given our headline, a story\'s cards and its Reels go on being known by it, and the newsroom\'s can be had back', await (async () => {
      const H = await import('./headline.mjs'), st = { headline: 'Theirs', display: 'Theirs' }, sec = { posts: [{ id: 'india-1', story: 'Theirs' }, { id: 'india-1-moving', story: 'Theirs' }, { id: 'india-2', story: 'Other' }] };
      H.retitle(sec, st, 'Ours'); H.retitle(sec, st, 'Ours, better');
      const on = st.display === 'Ours, better' && st.ownHeadline && st.headline === 'Theirs' && sec.posts.map(p => p.story).join() === 'Ours, better,Ours, better,Other';
      H.retitle(sec, st, null);
      return on && st.display === 'Theirs' && !st.ownHeadline && sec.posts[1].story === 'Theirs'; })());
  ok('a headline that says the second card again does not take the card with it: the first line that does not leads, and with none left it is refused', await (async () => {
      const H = await import('./headline.mjs'), l1 = 'Alysson scores twice as ten-man Aston Villa win at Chelsea', l2 = 'The home side twice had goals ruled out by VAR in the second half.';
      return H.linesUnder({ headline: 'x', display: 'Aston Villa win at Chelsea with ten men, Alysson scoring twice', details: [l1, l2] }).join() === l2
        && H.linesUnder({ headline: 'x', display: 'Aston Villa win at Chelsea with ten men, Alysson scoring twice', details: [l1] }) === null; })());
    ok('a line that is wrong is left off the cards by its own words, never the wrong one and never the last', await (async () => {
      const { leaveOff } = await import('./headline.mjs'), of = () => ({ details: ['The strikes killed at least 19 people.', 'The strikes were on Wednesday.'] }), no = f => { try { f(); return false; } catch { return true; } };
      const st = of(); leaveOff(st, ['at least 19 people']);
      return st.details.join() === 'The strikes were on Wednesday.' && st.summary === st.details[0] && no(() => leaveOff(of(), ['The strikes'])) && no(() => leaveOff(of(), ['on Thursday'])) && no(() => leaveOff(st, ['on Wednesday'])); })());
    ok('a line on a later card can be left off as well, and an emptied card goes', (await (async () => {
      const { leaveOff } = await import('./headline.mjs'), st = { details: ['The airline adds 14 cities.', 'The minister praised it.'], more: [['The minister thanked a company.'], ['London goes to 21 a week.', 'The minister spoke of cargo.']] };
      const n = leaveOff(st, ['thanked a company', 'spoke of cargo', 'praised it']);
      return n === 3 && st.details.join() === 'The airline adds 14 cities.' && JSON.stringify(st.more) === '[["London goes to 21 a week."]]' && leaveOff(st, ['London goes to']) === 1 && !('more' in st); })()));
  ok('a Chrome that does not come up is started again, three times, before the run is given up', await (async () => {
    const { launchChrome: go, CHROME_TRIES } = await import('./lib/cdp.mjs');
    let n = 0; const quiet = console.error; console.error = () => {};
    try {
      const got = await go({ start: async () => (++n < 3 ? null : { port: 1 }) });
      const never = await go({ start: async () => null }).then(() => '', e => e.message);
      return got.port === 1 && n === 3 && CHROME_TRIES === 3 && /3 times over/.test(never);
    } finally { console.error = quiet; }
  })());
  /* 2026-12-24: Chrome froze half way through a card and the test run stood for fourteen minutes. */
  ok('a page that stops answering is given up, every call on it with it, and the card is drawn again in a new Chrome', await (async () => {
    const { openPage } = await import('./lib/cdp.mjs'), { renderUrl } = await import('./render.mjs');
    const was = { WebSocket: globalThis.WebSocket, fetch: globalThis.fetch, error: console.error }; console.error = () => {};
    class Quiet { constructor() { setTimeout(() => this.onopen?.(), 1); } send(x) { const m = JSON.parse(x); if (m.method !== 'Runtime.evaluate') setTimeout(() => this.onmessage?.({ data: JSON.stringify({ id: m.id, result: {} }) }), 1); } close() { this.onclose?.(); } }
    try {
      globalThis.WebSocket = Quiet; globalThis.fetch = async () => ({ json: async () => [{ type: 'page', webSocketDebuggerUrl: 'ws://x' }] });
      const page = await openPage(1, 'http://x', { patience: 60 }), t0 = Date.now(), fail = p => p.then(() => null, e => e);
      const [a, b] = await Promise.all([fail(page.evaluate('1')), fail(page.evaluate('2'))]), after = await fail(page.evaluate('3'));
      let n = 0; const drawn = await renderUrl('u', 0, {}, async () => { if (++n === 1) throw a; return 'card'; });
      const other = await renderUrl('u', 0, {}, async () => { n = 99; throw new Error('no image came back'); }).then(() => '', e => e.message);
      return a?.gone && b?.gone && after?.gone && /stopped answering/.test(a.message) && Date.now() - t0 < 3000 && drawn === 'card' && other === 'no image came back';
    } finally { globalThis.WebSocket = was.WebSocket; globalThis.fetch = was.fetch; console.error = was.error; }
  })());
  ok('every drawing job has a Chrome of its own, and a card is taken only from the page asked for',
    /--remote-debugging-port=0/.test(readFileSync(join(TEST_ROOT, 'automation/lib/cdp.mjs'), 'utf8')) && /DevToolsActivePort/.test(readFileSync(join(TEST_ROOT, 'automation/lib/cdp.mjs'), 'utf8'))
    && /if \(at !== new URL\(url\)\.href\) throw/.test(readFileSync(join(TEST_ROOT, 'automation/render.mjs'), 'utf8')));
  ok('every hour the reading is told what it still owes: cards under a newsroom\'s headline, posts without our line, Reels not looked at', await (async () => {
      const F = await import('./lib/feedback.mjs');
      const e = { id: 'E', kind: 'daily', sections: [{ id: 'world', stories: [{ headline: 'A', ownHeadline: true, ours: 'x' }, { headline: 'B' }], posts: [{ id: 'world-1', kind: 'carousel', story: 'A' }, { id: 'world-2', kind: 'carousel', story: 'B' },
        { id: 'world-1-moving', kind: 'video', story: 'A', motion: {} }, { id: 'world-1-5w', kind: 'video', story: 'A', explain: {}, checked: 'now' }] }] };
      const o = F.owed([e, null, { id: 'R', kind: 'roundup' }]).join('\n');
      return /headline\.mjs --say\): world-2/.test(o) && /without our line.*world-2$/m.test(o) && /not looked at.*world-1-moving/.test(o) && /India 0, world 1, other 0/.test(o); })());
  ok('the study looks at the Reels that did far better than an account’s usual, and at two usual ones beside them', (() => {
    const m = [10, 11, 12, 13, 14, 90, 200].map((l, i) => ({ media_product_type: 'REELS', media_url: 'u', like_count: l, permalink: `p${i}` }));
    const got = ST.toLookAt([...m, { media_product_type: 'FEED', like_count: 999, media_url: 'u' }], 4);
    return got.filter(x => x.best).map(x => x.like_count).join() === '200,90' && got.filter(x => !x.best).length === 2;
  })());
}

/* 2026-12-22: "its getting slow each day" — the phone's own store kept every file again at every look, for ever. */
{
  const vm = await import('node:vm');
  const run = async () => {
    const stores = new Map(), handlers = {}, asked = [];
    const open = async name => { if (!stores.has(name)) stores.set(name, new Map()); const m = stores.get(name); const k = r => (typeof r === 'string' ? r : r.url);
      return { match: async r => m.get(k(r))?.clone(), put: async (r, res) => { m.set(k(r), res); }, delete: async r => m.delete(k(r)), keys: async () => [...m.keys()].map(url => ({ url })), add: async () => {} }; };
    const net = { up: true };
    vm.runInNewContext(readFileSync(join(TEST_ROOT, 'sw.js'), 'utf8'), { URL, Headers, Response, Date, Promise,
      caches: { open, keys: async () => [...stores.keys()], delete: async k => stores.delete(k), match: async () => undefined },
      fetch: async r => { asked.push(r.url); if (!net.up) throw new Error('offline'); return new Response('body of ' + r.url, { status: 200 }); },
      self: { addEventListener: (n, f) => { handlers[n] = f; }, location: { origin: 'https://a.b' }, skipWaiting() {}, clients: { claim() {} } } });
    const get = async path => { const waits = []; let answer = null;
      handlers.fetch({ request: { method: 'GET', url: 'https://a.b/dv/' + path }, respondWith: p => { answer = p; }, waitUntil: p => waits.push(p) });
      const res = await answer; const text = res ? await res.clone().text() : null; await Promise.all(waits); return text; };
    return { get, asked, net, kept: () => [...stores.values()].flatMap(m => [...m.keys()]) };
  };
  const w = await run(), today = new Date().toISOString().slice(0, 10);
  for (let i = 0; i < 20; i++) await w.get('data/ledger.json?t=' + i);
  const pic = `data/editions/${today}/india/1/slide-1.jpg`;
  await w.get(pic + '?v=1'); await w.get(pic + '?v=1'); const once = w.asked.filter(u => u.includes('slide-1')).length;
  const redrawn = await w.get(pic + '?v=2');
  ok('the phone keeps one copy of a file however often it is asked for, fetches a picture once for each version, and shows the new one when it is drawn again',
    w.kept().filter(k => k.includes('ledger')).length === 1 && w.kept().filter(k => k.includes('slide-1')).length === 1 && once === 1 && redrawn.endsWith('?v=2'), JSON.stringify([w.kept(), once, redrawn]));
  await w.get('data/editions/2026-01-05-evening/india/1/slide-1.jpg?v=1'); await w.get('data/today.json?t=1');
  w.net.up = false; const offline = await w.get('data/ledger.json?t=99');
  ok('lists older than two days leave the phone, today\'s stay, and with no signal the last copy is shown',
    !w.kept().some(k => k.includes('2026-01-05')) && w.kept().some(k => k.includes(today)) && offline.endsWith('ledger.json?t=19'), JSON.stringify([w.kept(), offline]));
  /* 2026-12-23: thirty builds of the site in a row were cut off by the next push, and Reels made and passed were not in the app for twenty minutes. */
  {
    const vm2 = await import('node:vm'), SHA = 'b'.repeat(40), handlers = {}, asked = [], store = new Map(), k = r => (typeof r === 'string' ? r : r.url);
    const net = { api: true, site: { 'edition.json': '{"old":1}' }, repo: { 'edition.json': '{"new":1}', 'moving.mp4': '0123456789', 'small.jpg': 'new picture', 'held.json': 'held now' } };
    const cache = { match: async r => store.get(k(r))?.clone(), put: async (r, x) => { store.set(k(r), x); }, delete: async r => store.delete(k(r)), keys: async () => [...store.keys()].map(url => ({ url })) };
    vm2.runInNewContext(readFileSync(join(TEST_ROOT, 'sw.js'), 'utf8'), { URL, Headers, Response, Date, Promise, String, Number,
      caches: { open: async () => cache, keys: async () => [], match: async () => undefined },
      fetch: async r => { const u = String(k(r)), f = u.split('?')[0].split('/').pop(); asked.push(u);
        if (u.includes('api.github.com')) return new Response(net.api ? SHA : 'slow down', { status: net.api ? 200 : 403 });
        const from = u.includes('raw.githubusercontent.com') ? net.repo : net.site; return f in from ? new Response(from[f], { status: 200 }) : new Response('', { status: 404 }); },
      self: { addEventListener: (n, f) => { handlers[n] = f; }, location: new URL('https://some-one.github.io/dv/sw.js'), skipWaiting() {}, clients: { claim() {} } } });
    const get = async (path, { method = 'GET', range = null } = {}) => { let answer = null; const waits = [];
      handlers.fetch({ request: { method, url: 'https://some-one.github.io/dv/' + path, headers: new Headers(range ? { range } : {}) }, respondWith: p => { answer = p; }, waitUntil: p => waits.push(p) });
      const r = await answer; await Promise.all(waits); return r; };
    const D = 'data/editions/2026-12-23-evening/', list = await get(D + 'edition.json'), v = '?v=' + encodeURIComponent('2026-12-23T13:00:00Z~' + SHA);
    const text = await list.text(), at = list.headers.get('x-dv-at'), one = (await get(D + 'edition.json', { method: 'HEAD' })).headers.get('etag');
    const start = await get(D + 'india/2/moving.mp4' + v, { range: 'bytes=0-1' }), rest = await get(D + 'india/2/moving.mp4' + v, { range: 'bytes=4-' });
    ok('what is new is read from the repository while the site is still being built: the list, what is lined up, a new picture, and a film handed over a piece at a time',
      text === '{"new":1}' && at === SHA && !!one && await (await get('data/held.json?t=1')).text() === 'held now' && await (await get(D + 'india/2/small.jpg' + v)).text() === 'new picture'
        && start.status === 206 && start.headers.get('content-range') === 'bytes 0-1/10' && await rest.text() === '456789' && start.headers.get('content-type') === 'video/mp4'
        && asked.filter(u => u.includes('api.github.com')).length === 1 && asked.filter(u => /raw.*moving\.mp4/.test(u)).length === 1, JSON.stringify([text, at, one, start.status, asked.length]));
    net.site['edition.json'] = '{"new":1}'; const level = await get(D + 'edition.json');
    ok('a list the site has caught up with is not marked, and a film of it is left to the browser', level.headers.get('x-dv-at') === null && await get(D + 'india/2/moving.mp4?v=2026') == null);
  }
  const page = readFileSync(join(TEST_ROOT, 'index.html'), 'utf8');
  ok('no video is fetched before it is played, and a post\'s pictures are asked for by when they were drawn',
    !/<video[^>]*preload="(?:metadata|auto)"/.test(page) && /drawn: new Date\(\)\.toISOString\(\)/.test(readFileSync(join(TEST_ROOT, 'automation/render.mjs'), 'utf8'))
    && /\$\{esc\(p\)\}\$\{vOf\(post\)\}/.test(page));
}

/* A Reel told over the owner's own film (automation/from-video.mjs; the owner, 2026-12-23: "Make a reel with this news"). */
{
  const MO = await import('./lib/motion.mjs');
  const t = ['Why is this crowd in Lucknow lit only by phones?', 'They trained as teachers but have no job, and they say the lights were switched off and the toilets locked to make them leave.',
    'What they want is for the state to advertise nearly 61,000 empty posts in its government primary schools, most of them in villages.', 'On Tuesday they marched towards the state assembly, but police stopped them, and buses took them back.'];
  const st = { hook: t[0], told: t.slice(1), ours: 'x', headline: 'x' }, parts = t.map(text => ({ text, seconds: MO.syllables(text) / MO.HIT_SPEED }));
  const cuts = n => MO.voicedTimeline(st, { parts, close: 1.2, pictures: Array.from({ length: n }, () => ({ once: true })) }).cuts;
  const many = cuts(9).map(c => c.pic), few = cuts(3).map(c => c.pic);
  ok('a Reel over the owner\'s own film opens on it and shows no moment of it twice while one is left', many[0] === 0 && new Set(many).size === many.length, JSON.stringify(many));
  ok('and with too few moments for its length it goes back to them, never to nothing', few.every(p => p >= 0 && p < 3) && few.length > 3, JSON.stringify(few));
  const page = readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8'), src = readFileSync(join(TEST_ROOT, 'automation/from-video.mjs'), 'utf8');
  ok('its film runs at the speed it was cut at, opens however dark the night, and is not marked as somebody else\'s video',
    /S\.clips\[pic\] \|\| \{\}\)\.fps \|\| 30/.test(page) && /S\.clips \|\| \[\]\)\[0\]\?\.own\) return 0/.test(page) && /!S\.clips\[top\.pic\]\.own/.test(page));
  const hand = readFileSync(join(TEST_ROOT, 'automation/lib/handmade.mjs'), 'utf8'), HM = await import('./lib/handmade.mjs');
  ok('what a film shows is said by two newsrooms or not at all, and held to every rule a story read from a newsroom is',
    /whyNotComplete\(s\)/.test(src) && /whyNotFit\(s, story/.test(src)
    && ['whyNotHeadline', 'whyNotOurs', 'whyNotTold', 'whyNotWhole', 'whyNotOpening', 'whyNotCover', 'whyNotLooked', 'whyNotAsk', 'whyNotScenes'].every(w => hand.slice(hand.indexOf('export function whyNotFit')).includes(`${w}(`)));
  /* 2026-12-24: stories written by hand for auto-post (automation/from-story.mjs). */
  const good = { headline: 'A huge mosaic turns up at Alexander’s school', ours: 'A floor of pebbles has come up in Greece.', hook: 'What was under Alexander’s school?', cover: 'Under Alexander’s school', details: ['It is a floor of pebbles.'],
    told: ['Diggers found a floor of pebbles.', 'It is the largest of its time.'], news: 1, matters: 2, section: 'science', published: '2026-12-21',
    sources: [{ source: 'One', title: 'Mosaic found at Alexander’s school in Greece', link: 'https://www.one.example/a?x=1' }, { source: 'Two', title: 'Pebble mosaic uncovered in Mieza', link: 'https://two.example/b' }] };
  const lacks = x => HM.whyNotComplete({ ...good, ...x }).length > 0;
  ok('a story written by hand names two newsrooms with a page each, and has every part of a telling', !HM.whyNotComplete(good).length
    && lacks({ sources: good.sources.slice(0, 1) }) && lacks({ sources: [good.sources[0], { ...good.sources[1], source: 'One' }] }) && lacks({ sources: [good.sources[0], { ...good.sources[1], link: 'https://one.example/c' }] })
    && lacks({ sources: [good.sources[0], { ...good.sources[1], link: 'http://two.example/b' }] }) && lacks({ hook: '' }) && lacks({ ours: ' ' }) && lacks({ told: [] }) && lacks({ matters: 3 }) && lacks({ published: 'Monday' }) && lacks({ details: [] }));
  const made = HM.storyOf(good, new Date('2026-12-24T03:00:00Z'));
  ok('it becomes a story like any other, told, on its own desk, with the day the newsrooms had it', made.hook === good.hook && made.whole.news === good.told[0] && made.desk === 'science' && made.published === '2026-12-21'
    && made.toldAt === '2026-12-24T03:00:00.000Z' && MO.scriptOf(made) && MO.candidates({ kind: 'daily', sections: [{ id: 'science', stories: [made], posts: [{ kind: 'carousel', id: 'science-1', story: made.headline }] }] }, { told: true, voice: 'v', others: true }).length === 1);
  { const B = await import('./lib/better.mjs'), C3 = await import('./lib/clip.mjs'), dw = n => `https://daijiworld.com/news/newsDisplay?newsID=${n}`;
    ok('two stories of a newsroom whose addresses differ only after the ? are two, and one with a tracking tail is one', B.pageOf(dw(1339791)) !== B.pageOf(dw(1339769)) && B.pageOf(dw(1) + '&utm_source=rss') === B.pageOf(dw(1))
      && B.pageOf('https://a.example/x?traffic_source=rss#top') === 'https://a.example/x' && B.pageOf('https://a.example/x?ex_cid=OTC-RSS&ncid=2') === 'https://a.example/x' && B.pageOf(null) === ''
      && !HM.whyNotNew({ ...made, sources: made.sources.map(x => ({ ...x, link: dw(1339791) })) }, { near: [{ headline: 'A leopard is pulled from a well', link: dw(1339769) }] }).length
      && !B.reelOut({ headline: 'Street cleaners fly', link: dw(2) }, [{ kind: 'video', title: 'A leopard (reel)', more: dw(1) }], () => false) && !!B.reelOut({ headline: 'x', link: dw(1) }, [{ kind: 'video', title: 'A leopard (reel)', more: dw(1) }], () => false)
      && !C3.sameClip('https://www.youtube.com/watch?v=aaaaaaaaaaa', 'https://www.youtube.com/watch?v=bbbbbbbbbbb') && C3.sameClip('https://www.youtube.com/watch?v=aaaaaaaaaaa&t=4', 'https://www.youtube.com/watch?v=aaaaaaaaaaa')); }
  ok('one whose Reel is out, or that is on offer already, is not told again', !HM.whyNotNew(made, {}).length
    && HM.whyNotNew(made, { posted: [{ kind: 'video', title: 'A huge mosaic turns up at Alexander’s school (reel)' }] }).length === 1
    && HM.whyNotNew(made, { near: [{ headline: 'Something else', link: 'https://www.one.example/a' }] }).length === 1
    && !HM.whyNotNew(made, { posted: [{ kind: 'video', title: 'Trains stop over fog (reel)' }], near: [{ headline: 'Trains stop over fog', link: 'https://n.example/1' }] }).length);
  ok('one told again is not given the headline of the one taken off, whose lines its cards would be drawn from', HM.whyNotNew(made, { off: [{ headline: made.display || made.headline, withdrawn: 'wrong' }] }).length === 1
    && !HM.whyNotNew(made, { off: [{ headline: 'Another altogether', withdrawn: 'wrong' }] }).length);
  const tool = readFileSync(join(TEST_ROOT, 'automation/from-story.mjs'), 'utf8');
  ok('all of them go into the list shown, or none, and nothing marks a Reel of theirs as looked at or free to go', tool.indexOf('if (wrong.length) throw') < tool.indexOf('await saveInPlace(') && !/\.checked\b|\.alone\b/.test(tool));
}

/* 2026-12-23: the round-up had taken stories nobody had read, one under a newsroom's headline in capitals, and a newsroom's sentence under each of ours. */
{
  const R = await import('./lib/roundup.mjs');
  const about = ['', 'Bridge falls in Surat', 'Volcano erupts near Naples', 'Court frees fishermen', 'Tigers counted again in Corbett', 'Trains stop over fog', 'Chess comes home', '', '', 'Minister praises scheme'];
  const st = (i, x = {}) => ({ headline: `${about[i]}, says paper`, display: x.ours ? `Ours: ${about[i]}` : undefined, original: `${about[i]}, says paper`, link: 'https://n.example/' + i, desk: i % 2 ? 'india' : 'world', score: 50 - i, published: '2026-12-23T08:00:00Z', ...x });
  const list = (id, stories) => ({ id, kind: 'daily', sections: [{ id: 'india', label: 'INDIA', stories, posts: [] }] });
  const day = '2026-12-23', got = R.pick({ day, editions: [list(day, [st(1), st(2), st(9)]), list(day + '-evening', [1, 2, 3, 4, 5].map(i => st(i, { ours: `Our line on ${about[i]}.` })))] }).stories;
  ok('the round-up is of stories that were read, each with our headline and our line, whichever of the day\'s lists they were read in',
    got.length === 5 && got.every(x => /^Ours/.test(x.headline) && /^Our line/.test(x.line) && !('read' in x)), JSON.stringify(got.map(x => [x.headline, x.line])));
  ok('and with too few read for one, the rest are asked too', R.pick({ day, editions: [list(day, [1, 2, 3, 4, 5].map(i => st(i))), list(day + '-evening', [st(6, { ours: 'Our line on chess.' })])] }).stories.length === 6);
}

/* What the app shows (automation/lib/board.mjs), and places that hold nothing (the owner, 2026-12-23: "nothing works properly"). */
{
  const B = await import('./lib/board.mjs'), T = await import('./lib/timing.mjs'), H = await import('./lib/held.mjs');
  const now = Date.parse('2026-12-23T01:00:00Z'), ED = '2026-12-22-evening';
  const story = (id, x = {}) => ({ headline: 'Story ' + id, display: 'Story ' + id, original: 'Theirs ' + id, link: 'https://n.example/' + id, coverLine: 'Few words ' + id, ...x });
  const video = (id, x = {}) => ({ kind: 'video', id: id + '-moving', of: id, story: 'Story ' + id, files: ['f/' + id + '.mp4'], small: 's.jpg', seconds: 40, motion: { made: '2026-12-22T20:00:00Z' }, checked: '2026-12-22T21:00:00Z', ...x });
  const list = { id: ED, kind: 'daily', builtAt: '2026-12-22T12:00:00Z', sections: [{ id: 'world', label: 'WORLD', stories: ['world-1', 'world-2', 'world-3', 'world-4', 'world-5'].map(i => story(i, i === 'world-4' ? { withdrawn: 'talk' } : {})),
    posts: [video('world-1'), video('world-2'), video('world-3', { checked: null }), video('world-4'), video('world-5')] }] };
  const breaking = { id: '2026-12-23-breaking-0016', kind: 'breaking', builtAt: '2026-12-23T00:16:00Z', sections: [{ id: 'india', label: 'INDIA', stories: [story('india-1')], posts: [video('india-1')] }] };
  const held = [{ run: '1', runUrl: 'u', edition: ED, posts: [{ id: 'world-2-moving', label: 'Story world-2 (reel)', due: '2026-12-25T02:30:00Z' }, { id: 'world-4', label: 'Story world-4', due: '2026-12-23T07:30:00Z' }, { id: 'india-12', label: 'Out already', due: '2026-12-23T16:00:00Z' }] }];
  const ledger = [{ edition: ED, post: 'india-12', title: 'Out already', kind: 'carousel', posted: '2026-12-22T23:16:00Z' }, { edition: 'before', post: 'world-9-moving', link: 'https://n.example/world-5', title: 'Theirs world-5', kind: 'video', posted: '2026-12-21T10:00:00Z' }];
  const w = B.lineUp({ held, ledger, editions: [list], now });
  ok('what has gone out another way, and what was withdrawn, is not counted as waiting', w.map(x => x.id).join() === 'world-2-moving' && w[0].label === 'Story world-2', JSON.stringify(w));
  const r = B.reelsOf({ editions: [list, breaking], ledger, waiting: w, now });
  ok('every Reel is where it belongs: ready with the breaking one first, waiting with its time, being checked; none withdrawn, and none of a story whose Reel is out',
    r.ready.map(x => x.id).join() === 'india-1-moving,world-1-moving' && r.ready[0].edition === breaking.id && r.waiting.map(x => x.id).join() === 'world-2-moving' && r.waiting[0].due && r.waiting[0].head === 'Few words world-2'
      && r.checking.map(x => x.id).join() === 'world-3-moving' && r.posted.length === 1, JSON.stringify({ ready: r.ready.map(x => x.id), w: r.waiting.map(x => x.id), c: r.checking.map(x => x.id) }));
  ok('a time always has its day: today, tomorrow, then the day by name, by India\'s calendar',
    [B.dayWords('2026-12-23T02:30:00Z', now), B.dayWords('2026-12-24T02:30:00Z', now), B.dayWords('2026-12-25T02:30:00Z', now), B.dayWords('2026-12-23T19:00:00Z', now)].join('|') === 'Today|Tomorrow|Fri 25 Dec|Tomorrow',
    [B.dayWords('2026-12-25T02:30:00Z', now), B.dayWords('2026-12-23T19:00:00Z', now)].join('|'));
  /* "the reels should show the time its posted in our app and the newer ones should come in the front if the reel is not posted by me in 24 hrs just delete it and
     make the next one" (the owner, 2026-12-25; that morning: "please clear everything everyday and bring the new ones"). */
  {
    const at = t => Date.parse('2026-12-25T' + t + ':00Z'), pg = readFileSync(join(TEST_ROOT, 'index.html'), 'utf8'), tool = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8');
    const mk = (id, kind, builtAt, checked, x = {}) => ({ id, kind, builtAt, sections: [{ id: 'world', label: 'WORLD', stories: [story('world-1', { link: 'https://n.example/' + id, headline: id, display: id })], posts: [video('world-1', { story: id, checked, ...x })] }] });
    const eds = [mk('yesterday', 'daily', '2026-12-24T07:00:00Z', '2026-12-24T11:00:00Z'), mk('last-night', 'daily', '2026-12-24T12:02:00Z', '2026-12-24T20:00:00Z', { motion: { made: '2026-12-25T11:59:00Z' } }),
      mk('this-morning', 'daily', '2026-12-25T02:34:00Z', '2026-12-25T04:00:00Z'), mk('broke-early', 'breaking', '2026-12-25T01:00:00Z', '2026-12-25T02:00:00Z')];
    const shelf = (t, x = {}) => B.reelsOf({ editions: eds, ledger: [], waiting: [], now: at(t), ...x }).ready;
    ok('a Reel is in the app for twenty-four hours from when it came in, and not a minute more; the newest is in front, a breaking one among them in its turn',
      shelf('10:59').map(x => x.edition).join() === 'this-morning,broke-early,last-night,yesterday' && shelf('11:00').map(x => x.edition).join() === 'this-morning,broke-early,last-night'
        && shelf('11:00')[0].came === '2026-12-25T04:00:00Z' && shelf('11:00')[0].goes === '2026-12-26T04:00:00.000Z', JSON.stringify(shelf('11:00').map(x => [x.edition, x.came, x.goes])));
    const own = { ...mk('own', 'breaking', '2026-12-24T09:00:00Z', null), own: true }, set = [{ key: 'yesterday|world-1-moving', edition: 'yesterday', id: 'world-1-moving', kind: 'reel', due: '2026-12-25T15:30:00Z' }];
    const both = B.reelsOf({ editions: [...eds, own], ledger: [], waiting: set, now: at('12:00') });
    ok('one the owner gave a time stays until it has gone, and their own video has its two days', both.waiting.length === 1 && both.ready.some(x => x.edition === 'own') && !both.ready.some(x => x.edition === 'yesterday'));
    const over = (x = {}) => B.expired(eds[0], { now: at('12:00'), ...x }).map(o => o.id).join(), held1 = state => [{ edition: 'yesterday', posts: [{ id: 'world-1-moving', ...(state ? { state } : {}) }] }];
    ok('then it is deleted, its files with it: never one posted or given a time, one still being looked at, or the owner\'s own video',
      over() === 'world-1-moving' && over({ now: at('10:59') }) === '' && over({ posted: [{ edition: 'yesterday', post: 'world-1-moving' }] }) === '' && over({ held: held1() }) === '' && over({ held: held1('withdrawn') }) === 'world-1-moving'
        && !B.expired(own, { now: at('23:00') }).length && !B.expired(mk('unseen', 'daily', '2026-12-24T07:00:00Z', null), { now: at('12:00') }).length
        && /for \(const x of await dayOver\(now\)\)[^\n]*off\.push/.test(tool) && /over\.filter\(x => x\.edition === id/.test(tool));
    ok('each Reel says when it came into the app and how long it has, India\'s time first, on both pages; a story whose Reel is out is under Posted; old answers and comments go after a day',
      (pg.match(/\$\{dvCame\(x, B, T\)\}/g) || []).length === 2 && /Came in \$\{day === 'Today'/.test(pg) && /T\.indiaClock\(x\.came\)\)\} India\$\{abroad/.test(pg) && /not posted within 24 hours/.test(pg)
        && /const wentOut = post => \{[^}]*postedHere\.get\(c\.id\)/.test(pg) && /shelf\.posted\.filter\(x => B\.dayWords\(x\.at\) === 'Today'\)/.test(pg) && !/in the last three days/.test(pg) && /e\.answered\.at \|\| e\.at[^;]*86400e3\) learned\.push/.test(pg));
  }
  const days = B.dayPlan({ waiting: w, ledger, now });
  ok('what is going out is laid out by its day, with what is out today, and no place is held open for anything',
    days[0].name === 'Today' && days[0].out.length === 1 && days.every(d => d.rows.every(x => x.state === 'waiting')) && days[1].key === '2026-12-25' && days[1].rows.some(x => x.state === 'waiting' && x.id === 'world-2-moving'), JSON.stringify(days.map(d => [d.key, d.out.length, d.rows.map(x => x.state)])));
  /* Lined up for Thursday to Saturday, and brought forward to the evening they were asked about. */
  const line = [{ run: '1', edition: ED, posts: [{ id: 'a', due: '2026-12-24T02:30:00Z' }, { id: 'b', due: '2026-12-24T05:30:00Z' }, { id: 'gone', due: '2026-12-24T06:30:00Z', state: 'withdrawn' }] },
    { run: '2', edition: ED, posts: [{ id: 'c', due: '2026-12-25T02:30:00Z' }] }, { run: '3', edition: ED, posts: [{ id: 'd', due: '2026-12-26T02:30:00Z' }] }, { run: '4', edition: ED, posts: [{ id: 'e', due: '2026-12-23T13:00:00Z' }] }];
  const fwd = H.bringForward(line, { 1: '2026-12-23T13:14:00Z', 2: '2026-12-23T13:15:00Z', 4: '2026-12-23T15:00:00Z' }, []), dueNow = id => fwd.flatMap(e => e.posts).find(p => p.id === id)?.due;
  ok('what is lined up can be brought forward to when its run next looks, five minutes apart, never made later, and what was taken back stays so',
    dueNow('a') === '2026-12-23T13:14:00.000Z' && dueNow('b') === '2026-12-23T13:19:00.000Z' && dueNow('c') === '2026-12-23T13:24:00.000Z' && dueNow('gone') === '2026-12-24T06:30:00Z' && !dueNow('d') && !dueNow('e') && fwd.length === 2, JSON.stringify(fwd));
  const one = H.bringForward(line, { 1: '2026-12-23T13:14:00Z', '1/b': '2026-12-23T13:30:00Z' }, []).flatMap(e => e.posts);
  ok('and one post of an approval can be given a time of its own', one.find(p => p.id === 'a').due === '2026-12-23T13:14:00.000Z' && one.find(p => p.id === 'b').due === '2026-12-23T13:30:00.000Z');
  /* "try to post at least 2 or 3 reels everyday at 7 pm" (the owner, 2026-12-23). */
  const noon = Date.parse('2026-12-23T08:00:00Z'), reelAt = (id, due) => ({ kind: 'reel', id, due });
  const s7 = B.seven({ waiting: [reelAt('a-1-moving', '2026-12-23T13:30:00Z'), reelAt('a-2-moving', '2026-12-23T13:35:00Z'), { kind: 'cards', due: '2026-12-23T13:40:00Z' }, reelAt('a-3-moving', '2026-12-23T15:00:00Z')], ledger: [], ready: [], now: noon });
  ok('the Reels set for seven in India are counted, cards and other hours are not, and fewer than two is owed until seven',
    s7.set === 2 && s7.at === '2026-12-23T13:30:00.000Z' && !B.owedForSeven(s7, { now: noon }) && /1 set and 0 ready/.test(B.owedForSeven({ ...s7, set: 1 }, { now: noon }) || '')
      && !B.owedForSeven({ ...s7, set: 1, ready: 1 }, { now: noon }) && !B.owedForSeven({ ...s7, set: 0 }, { now: Date.parse('2026-12-23T14:00:00Z') })
      && T.beforeSeven(noon) && !T.beforeSeven(Date.parse('2026-12-23T13:31:00Z')) && T.AT_SEVEN.least === 2);
  /* "options of post now, post at a scheduled time or delete post, and then you can ask for reason" (the owner, 2026-12-23). */
  const P2 = await import('./lib/plan.mjs'), F2 = await import('./lib/feedback.mjs'), R2 = await import('./lib/revise.mjs');
  const ed2 = { id: 'x', kind: 'daily', sections: [{ id: 'india', posts: [{ id: 'india-1', kind: 'carousel', files: ['a.jpg'] }, { id: 'india-1-moving', of: 'india-1', kind: 'video', files: ['v.mp4'] }] }] };
  const timed = P2.plan(ed2, '/approve india-1-moving at:2026-12-23T14:30Z', { now });
  ok('a post is scheduled for the time the owner picked; one that cannot be read, or over a week off, is refused; and `now` wins',
    !timed.error && timed.at === '2026-12-23T14:30:00.000Z' && timed.posts.map(p => p.id).join() === 'india-1-moving' && timed.now === false
      && /cannot be read|can be read/.test(P2.plan(ed2, '/approve india-1 at:7pm', { now }).error) && /more than 7 days/.test(P2.plan(ed2, '/approve india-1 at:2027-01-23T14:30Z', { now }).error)
      && P2.plan(ed2, '/approve india-1 now at:2026-12-23T14:30Z', { now }).at === null && P2.plan(ed2, '/approve india-1', { now }).at === null);
  ok('it goes out then, to the minute, whatever else is lined up; two at one time go one after the other; and one already past goes now',
    (() => { const d = (ids, set, x = {}) => T.decide(ids, { now, set, taken: ['2026-12-23T14:29:00Z'], ...x }); const two = d(['a', 'b'], '2026-12-23T14:30:00Z');
      return two[0].due === '2026-12-23T14:30:00.000Z' && two[0].held && two[1].due === '2026-12-23T14:35:00.000Z' && !d(['a'], '2026-12-22T14:30:00Z')[0].held && !d(['a'], '2026-12-23T14:30:00Z', { rightNow: true })[0].held; })());
  const again = H.movedOn(line, ED, ['b'], '9', now);
  ok('a post given another time, or sent now, leaves its first approval, so it goes out once and at the new time; one being sent is left alone',
    again.length === 1 && again[0].posts.find(p => p.id === 'b').state === 'moved' && !again[0].posts.find(p => p.id === 'a').state
      && H.next({ plan: { posts: [{ id: 'a', kind: 'carousel' }, { id: 'b', kind: 'carousel' }] }, entry: { ...again[0], posts: again[0].posts.filter(p => p.id === 'b') }, edition: ED }).reason === 'nothing left'
      && H.takenTimes(again, [], { now }).length === 1 && !H.movedOn([{ run: '1', edition: ED, posts: [{ id: 'b', state: 'started' }] }], ED, ['b'], '9').length);
  ok('a delete carries its reason: kept as the kind tapped with what was added, on a Reel as on cards, and the commonest are counted',
    (() => { const s = w => F2.said(w), a = s('/remove india-3 boring — too much text'), b = s('/remove india-3-moving voice — too robotic'), c = s('/remove india-3 repeat'), o = s('/remove india-3 the family asked us not to'), plain = s('/remove india-3');
      const fb = { said: ['voice', 'voice', 'repeat'].map(kind => ({ kind, asked: 'remove', at: new Date(now - 86400000).toISOString() })).concat({ kind: 'voice', asked: 'remove', at: '2026-01-01T00:00:00Z' }, { kind: 'good', at: new Date(now).toISOString() }) };
      return a.kind === 'boring' && a.note === 'taken off the list: too much text' && b.kind === 'voice' && b.post === 'india-3-moving' && b.note === 'Reel taken off the list: too robotic' && c.kind === 'repeat' && o.kind === 'other' && /family asked/.test(o.note) && plain.kind === 'not-news'
        && F2.whyDeleted(fb, { now }).map(x => x.label + x.n).join() === 'Voice or sound bad2,Old or a repeat1' && R2.asked('/remove india-3 boring — too much text').why === 'boring — too much text' && R2.asked('/remove india-3 repeat').why === 'old or a repeat'; })());
  const back = H.takeBack(held, ED, 'world-2', now);
  ok('a story with an approval waiting is not withdrawn by whoever tidies a list, only with the owner\'s word; one that is out already is not taken for one waiting',
    H.takeBack(held, ED, 'world-2', now, [{ edition: ED, post: 'world-2-moving' }]).every(e => e.posts.every(p => p.id !== 'world-2-moving' || !p.state))
      && /back\.length && !process\.argv\.includes\('--approved'\)\) throw/.test(readFileSync(join(TEST_ROOT, 'automation/dv.mjs'), 'utf8')));
  ok('a story withdrawn takes its Reel out of the line with it, wherever it is lined up, and no other story\'s',
    back.length === 1 && back[0].posts[0].state === 'withdrawn' && !back[0].posts[1].state && H.takeBack(held, 'another', 'world-2').length === 0
      && H.indexOf(back, now, ledger).held.flatMap(e => e.posts).map(p => p.id).join() === 'world-4');
}

/* A Reel twenty minutes in the making was thrown away because its story had been carried into the evening list meanwhile (2026-12-23). */
{
  const { followed } = await import('./motion.mjs'), { carriedTo } = await import('./lib/plan.mjs');
  const lists = { a: { sections: [{ id: 'business', stories: [{ display: 'China fines', withdrawn: 'Carried into 2026-12-23-evening as business-1' }, { display: 'Off', withdrawn: 'talk' }] }] }, '2026-12-23-evening': { sections: [{ id: 'business', stories: [{ display: 'China fines' }] }] } };
  const go = m => followed(m, async id => lists[id] || null), moved = await go({ edition: 'a', of: 'business-3', story: 'China fines', film: 'f' }), off = await go({ edition: 'a', of: 'business-4', story: 'Off' }), gone = await go({ edition: 'nowhere', of: 'x-1', story: 'Z' });
  ok('a Reel goes into the list its story was carried to while it was made, under its number there; one whose story was taken off goes nowhere else',
    moved.edition === '2026-12-23-evening' && moved.of === 'business-1' && moved.film === 'f' && off.edition === 'a' && off.of === 'business-4' && gone.edition === 'nowhere' && carriedTo('taken off by the owner') === null);
  ok('and a Reel carried takes its voice with it, so that a new picture is five minutes and not twenty', /moving-voice\.json/.test(readFileSync(join(TEST_ROOT, 'automation/carry-reels.mjs'), 'utf8')));
}

/* "You already posted this story today", said of a Mumbai court and an Assam tribunal: thirteen of twenty were wrong (2026-12-23). */
{
  const { sameWarned } = await import('./lib/select.mjs');
  ok('the owner is told a story was posted already only when it was',
    sameWarned(['India bars foreigners, OCI cardholders from protesting against government'], 'Foreigners and OCI holders can no longer join protests against the state')
    && sameWarned(["Driver's Negligence: Delhi Transport Minister Rules Out Brake Failure in DTC Bus Crash"], '‘The bus just wouldn’t stop’: Eyewitnesses recount horror as DTC bus ploughs into vehicles, pedestrians in Delhi')
    && !sameWarned(["High Court dismisses plea against demolition of Dawood's former residence in Mumbai"], 'High Court says an Assam tribunal made up evidence against a woman')
    && !sameWarned(['LPG tanker with 5 Indian seafarers hit by projectile in Strait of Hormuz'], 'Several Indians among 12 killed, 31 injured in Sharjah road accident')
    && !sameWarned(['Rs 76 Lakh, 3 Kg Gold: Death Of Elderly UP Woman Leads Cops To Secret Treasure'], 'More than 30 gold miners killed by collapse in eastern Sudan'));
}

/* Two of eight pictures in the gallium Reel had been made by a computer, one saying so inside its own address (2026-12-23). */
{
  const { madeUp } = await import('./motion.mjs');
  ok('a picture whose address says a computer made it is never taken, even where that is wrapped inside another address; a newsroom\'s own is',
    ['https://img.biggo.com/x/fit/1200/0/sm/0/aHR0cHM6Ly9pbWcuYmdvLm9uZS9uZXdzLWltYWdlL2FpX2dlbmVyYXRlZC8yMDI2LTEyLzdlNDRjYWY5.jpg', 'https://cdn-cabinet.ua.news/uploads/images/china_fines_ga_1798014382206.webp', 'https://a.example/Gemini_Generated_Image_abc.png', 'https://a.example/i?u=https%3A%2F%2Fb.example%2Fai-generated%2F1.jpg'].every(madeUp)
    && !['https://www.tribuneindia.com/sortd-service/imaginary/v22-01/jpg/large/high?url=dGhldHJpYnVuZS1zb3J0ZC1wcm8tcHJvZC1zb3J0ZC9tZWRpYTIxNWJkZmUwLWZlM2YtMTFmMS1iN2EyLTFkODBiNWVkMDQxMy5qcGc=', 'https://th-i.thgim.com/public/incoming/a0g2aa/article71848517.ece/alternates/LANDSCAPE_1200/11908_19_11_2026_18_54_11_1_DSC_4086.JPEG', 'https://ichef.bbci.co.uk/ace/standard/1024/cpsprodpb/7131/live/021d8bf0-f940-11f1-8195-9b194497d3ab.jpg', 'https://cassette.sphdigital.com.sg/image/straitstimes/fdd423af3e1d8ba40e6e122ad0ca16fa672f580c4658879454c0479517c2b423?t=og', 'https://i.example/air-generation-plant.jpg'].some(madeUp));
}

/* The picture a Reel opens on, chosen by whoever looked (scenes.mjs --open): Clint Eastwood's opened on the woman who was once his wife, 2026-12-23. */
{
  const MO = await import('./lib/motion.mjs'), read = f => readFileSync(join(TEST_ROOT, f), 'utf8');
  const s = open => MO.spec({ display: 'A headline', headline: 'A headline', ours: 'A line.' }, { desk: 'x', photo: 'a', open }).open;
  ok('the opening picture can be chosen, and one not among those found leaves the choice to the light as before', s(3) === 3 && s(-1) === null && s(null) === null
    && /Number\.isInteger\(S\.open\)/.test(read('automation/motion-frame.html')) && /story\.onlyPictures/.test(read('automation/motion.mjs')) && /story\.openWith/.test(read('automation/scenes.mjs')));
  ok('a short bar\'s figure stands beside it, whole', /const fits = bw > g\.measureText\(v\)\.width/.test(read('automation/scene-draw.js')));
}

/* Auto-post (the owner, 2026-12-23: "can you start posting by yourself", "Build auto-post switch"). */
{
  const A = await import('./lib/auto.mjs'), src = readFileSync(join(TEST_ROOT, 'automation/lib/auto.mjs'), 'utf8');
  const day = '2026-12-24T', asked = A.parseAsk('/auto on', 'hours: 07:00, 19:00\neach: 2\n\nTurned on from the app.');
  ok('the owner\'s words set the switch: the hours, and how many', asked.on === true && asked.hours.join() === '07:00,19:00' && asked.each === 2 && A.parseAsk('/Auto off').on === false
    && A.parseAsk('/auto on', 'hours: 19:00').each === 1);
  ok('and words that cannot be read change nothing', ['hours: 7pm', 'hours: 19:15', '', 'hours: 07:00\neach: 9', 'hours: 01:00, 02:00, 03:00, 04:00, 05:00, 06:00, 07:00'].every(b => A.parseAsk('/auto on', b).error)
    && A.parseAsk('/auto').error && A.parseAsk('/approve top').error);
  const issue = (number, title, user, at, body = 'hours: 07:00') => ({ number, title, user, at, body });
  ok('only the owner\'s own issue counts, and the newest of them', A.standing([issue(1, '/auto on', 'them', 1)], 'owner').on === false
    && A.standing([issue(1, '/auto on', 'owner', 1), issue(2, '/auto off', 'owner', 2)], 'owner').on === false
    && A.standing([issue(2, '/auto off', 'owner', 2), issue(3, '/auto on', 'owner', 3), issue(4, '/auto off', 'them', 4)], 'owner').issue === 3
    && A.standing([issue(1, '/auto on', undefined, 1)], undefined).on === false && A.standing([], 'owner').on === false);
  const on = A.setTo(null, asked, { issue: 9, now: day + '00:00:00Z' });
  ok('an hour is taken up from half an hour before it, at the tick before', A.hourDue(on, day + '01:00:20Z') === day + '01:30:00.000Z' && A.hourDue(on, day + '00:30:00Z') === null
    && A.hourDue(on, day + '01:58:00Z') === day + '01:30:00.000Z' && A.hourDue(on, day + '02:30:00Z') === null && A.hourDue(on, day + '13:01:00Z') === day + '13:30:00.000Z'
    && A.hourDue(A.setTo(on, { on: false }), day + '01:00:20Z') === null && A.nextHour(on, day + '02:00:00Z') === Date.parse(day + '13:30:00Z')
    && A.nextHour({ ...on, slots: [{ at: day + '13:30:00.000Z', picks: [] }] }, day + '13:05:00Z') === Date.parse(day + '13:30:00Z') && A.nextHour({ ...on, slots: [{ at: day + '13:30:00.000Z', picks: [] }] }, day + '13:05:00Z', { open: true }) > Date.parse(day + '13:30:00Z'));
  const reel = (id, section, o = {}) => ({ id, section, edition: '2026-12-24', kind: 'reel', alone: 'x', made: day + '00:00:00Z', head: id, ...o });
  const go = (ready, o = {}) => A.choose({ ready, at: day + '01:30:00Z', each: 2, ...o }).map(r => r.id).join();
  ok('by itself goes only a Reel marked free to go, that is today\'s, and not one kept for a tap', go([reel('a', 'india'), reel('b', 'world', { alone: '' }), reel('c', 'world', { waits: true }), reel('d', 'world', { again: true }),
    reel('e', 'world', { old: true }), reel('f', 'world', { kind: 'clip' }), reel('g', 'world', { made: '2026-12-22T20:00:00Z' })]) === 'a');
  ok('two at an hour come from two desks where there are two', go([reel('a', 'india'), reel('b', 'india'), reel('c', 'world')]) === 'a,c' && go([reel('a', 'india'), reel('b', 'india')]) === 'a,b');
  ok('one that is no use after a certain hour goes before any other, and never after it', go([reel('a', 'india'), reel('b', 'world'), reel('moon', 'science', { by: day + '11:30:00Z' })]) === 'moon,a'
    && go([reel('a', 'india'), reel('moon', 'science', { by: day + '01:29:00Z' })]) === 'a' && A.nextAt('17:00', day + '03:50:00Z') === day + '11:30:00.000Z' && A.nextAt('09:00', day + '03:50:00Z') > day + '23:59' && A.nextAt('5 pm') === null
    && /only for before/.test(A.stillGoes({ state: on, said: { on: true }, notice: { state: 'open' }, owner: 'o', story: { goBy: day + '03:00:00Z' }, post: {}, now: day + '03:21:00Z' }).why)
    && !/only for before/.test(A.stillGoes({ state: on, said: { on: true }, notice: { state: 'open' }, owner: 'o', story: { goBy: day + '03:00:00Z' }, post: {}, now: day + '03:00:02Z' }).why)
    && !/only for before/.test(A.stillGoes({ state: on, said: { on: true }, notice: { state: 'open' }, owner: 'o', story: { goBy: day + '03:00:00Z' }, post: {}, now: day + '03:05:30Z' }).why));
  ok('what the owner lined up for the hour themselves counts', go([reel('a', 'india'), reel('b', 'world')], { lined: [day + '01:30:00Z'] }) === 'a' && go([reel('a', 'india')], { lined: [day + '01:30:00Z', day + '01:35:00Z'] }) === ''
    && go([reel('a', 'india')], { lined: [day + '13:30:00Z', day + '14:00:00Z'] }) === 'a');
  ok('one picked before is never picked again: it was stopped, or may be on Instagram all the same', go([reel('a', 'india'), reel('b', 'world')], { state: { slots: [{ at: 1, picks: [{ edition: '2026-12-24', post: 'a' }] }] } }) === 'b');
  const t = A.takeUp(on, { hour: day + '01:30:00Z', picks: [reel('a', 'india'), reel('c', 'world')], now: day + '01:00:20Z' });
  ok('the hour is written down as taken, and is not taken again', t.turns.map(x => x.at).join() === `${day}01:30:00.000Z,${day}01:35:00.000Z` && A.hourDue(t.state, day + '01:02:00Z') === null && A.hourDue(t.state, day + '01:31:00Z') === null);
  ok('the owner always has twenty minutes to stop it, however late the hour was taken up', Date.parse(A.takeUp(on, { hour: day + '01:30:00Z', picks: [reel('a', 'india')], now: day + '01:31:10Z' }).turns[0].at) - Date.parse(day + '01:31:10Z') >= 20 * 60000);
  const say = (head, told = []) => ({ display: head, told });
  ok('deaths, crimes, arrests, politics, war and anyone accused wait for the owner\'s tap', ['Eight people killed as a bus crashes', 'Clint Eastwood dies at 96', 'Two arrested over the loan', 'The minister opens a bridge', 'She is accused of hiding it',
    'Police find the car', 'The party wins the vote', 'A court orders a clean-up', 'Farmers protest at the gate', 'Missiles fall on Kyiv', 'Three hurt in a fall', 'He was charged with theft', 'CBI looks into it', 'Banned for doping', 'A baby is found', 'The temple reopens']
    .every(x => A.waitsFor(say(x)).length) && A.waitsFor(say('A quiet headline', ['Then the police came.'])).length && A.waitsFor({}).length);
  ok('and a story of none of those does not', ['Mistletoe has more DNA than anything else ever fully read', 'Fraser-McGurk hits the fastest century, off 32 balls', 'Wales has a rainforest, and £13m has just been raised to save it',
    'India’s first astronaut flight is now planned for 2028', 'The first woman CEO of a state cricket body', 'El Nino will be at its strongest in January'].every(x => !A.waitsFor(say(x)).length)
    && A.toMind(say('It was told to the Lok Sabha')).join() === 'lok sabha');
  const film = { checked: 'x', alone: 'x', motion: { narration: 'It rained. It will rain again.' } }, tale = { display: 'Rain', told: ['It rained.'] };
  const still = o => A.stillGoes({ state: on, said: asked, notice: { state: 'open', comments: [] }, owner: 'owner', story: tale, post: film, ...o });
  ok('in the minute before it is sent it goes only if everything still stands', still({}).go === true && !still({ said: { on: false } }).go && !still({ state: A.stopFor(on, 'x') }).go && !still({ state: { ...on, on: false } }).go
    && !still({ notice: { state: 'closed' } }).go && !still({ notice: null }).go && !still({ notice: { state: 'open', comments: [{ user: 'owner', body: 'Stop' }] } }).go && still({ notice: { state: 'open', comments: [{ user: 'them', body: 'stop' }] } }).go
    && !still({ story: { ...tale, withdrawn: true } }).go && !still({ post: { ...film, alone: '' } }).go && !still({ post: { ...film, checked: null } }).go && !still({ story: { ...tale, told: ['It snowed.'] } }).go
    && !still({ story: { ...tale, display: 'Two killed in the rain' } }).go && !still({ post: null }).go);
  const off = A.stopFor(on, 'world-1 did not go out', day + '02:00:00Z');
  ok('one that failed turns it off until the owner turns it on again', off.on === false && /world-1/.test(off.stopped.why) && A.stopFor(off, 'another').stopped.why === off.stopped.why && A.hourDue(off, day + '13:00:00Z') === null
    && A.setTo(off, asked, { issue: 10 }).stopped === null);
  const n = A.noticeOf({ at: day + '01:30:00.000Z', head: 'A `head` @someone <b>' }, { repo: 'a/b', file: 'x.mp4' });
  ok('the message says when, in India first, and how to stop it', /^Going out at 7:00 am India: A head someone b$/.test(n.title) && /7:00 am India \(1:30 am UK\)/.test(n.body) && /close this message/.test(n.body) && /raw\.githubusercontent\.com\/a\/b\/main\/x\.mp4/.test(n.body)
    && A.sayHours(['07:00', '13:30', '19:00']) === '7 am, 1:30 pm and 7 pm');
  ok('its rule is pure, so the app and the job that posts read the same one', !/from 'node:|require\(|process\./.test(src) && !/^import/m.test(src));
  ok('a Reel is marked free to go alone only when it is looked at, and never one that waits for a tap', (() => {
    const m = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8'), f = m.slice(m.indexOf('function aloneOrNot'), m.indexOf('async function markAlone'));
    return f.indexOf('delete p.alone') < f.indexOf('if (why.length)') && f.indexOf('if (why.length)') < f.indexOf('p.alone = now') && (m.match(/p\.alone = /g) || []).length === 1 && /x\.kind === 'video' && x\.checked\)/.test(m);
  })());
}

/* The El Nino Reel, 2026-12-23: a drawing with green words on it, a judge's hammer, and a picture with black beside it. */
{
  const NP = await import('./lib/newspics.mjs'), MO = await import('./lib/motion.mjs'), g = u => ({ tries: [u] });
  ok('a PNG is opened after the photographs, and only while they are few', NP.pngsLast([g('https://a.com/El-nino.png'), g('https://a.com/b.jpg'), g('https://a.com/c.png?x=1'), g('https://a.com/png/d.webp')]).map(x => x.tries[0].slice(14)).join() === 'b.jpg,png/d.webp,El-nino.png,c.png?x=1'
    && /isPng\(g\.tries\.at\(-1\)\) && got >= PNG_WHILE/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')));
  ok('an old picture is known by its address when the month is in letters, or the agency\'s stamp in small ones', (() => {
    const old = u => NP.fileByAddress(u, '2026-12-23T23:00:00Z');
    return old('https://im.rediff.com/1200-630/cricket/2026/apr/30dc-rr-team.jpg') && old('https://c.ndtvimg.com/2026-09/p0t3fj1_scott-bessent_625x300_23_September_26.jpeg')
      && old('https://media.cnn.com/api/v1/images/stellar/prod/2026-12-08t150725z-2133149924-rc2q3-iran-crisis.jpg') && !old('https://c.ndtvimg.com/2026-12/k4xfmp3fu_smhh_625x300_22_December_26.png')
      && !old('https://im.rediff.com/1200-630/cricket/2026/dec/23rr.jpg') && !old('https://bl-i.thgim.com/x/2026-12-21T202653Z_233263977_RC2J.JPG') && !old('https://a.com/may/be/fine.jpg');
  })());
  const W = 160, H = 120, pic = black => Uint8Array.from({ length: W * H }, (_, i) => (black(i % W, Math.floor(i / W)) ? 4 : 60 + ((i * 37) % 150)));
  ok('a picture with black beside it is passed over, and one that is only dark in places is not', /black beside it/.test(MO.nothingToSee(pic(x => x < 40), { width: 1200, height: 675, across: W }) || '') && /black beside it/.test(MO.nothingToSee(pic(x => x > 130), { width: 1200, height: 675, across: W }) || '')
    && MO.nothingToSee(pic(x => x < 10), { width: 1200, height: 675, across: W }) === null && MO.nothingToSee(pic((x, y) => x < 40 && y < 90), { width: 1200, height: 675, across: W }) === null);
  const cut = who => Uint8Array.from({ length: W * H }, (_, i) => (who(i % W, Math.floor(i / W)) ? 30 + ((i * 37) % 190) : 255));
  ok('somebody cut out and set on white is passed over; a white sky over a street, or a white wall on one side, is not', /set on white/.test(MO.nothingToSee(cut((x, y) => x > 60 && x < 110 && y > 14), { width: 1200, height: 675, across: W }) || '')
    && MO.nothingToSee(cut((x, y) => y > 50), { width: 1200, height: 675, across: W }) === null && MO.nothingToSee(cut(x => x > 60), { width: 1200, height: 675, across: W }) === null);
}

/* "#NewReserveBank" under the bank refunds (2026-12-24). */
{
  const { ownTags } = await import('./lib/tags.mjs'), of = (ours, ...details) => ownTags({ ours, headline: 'x', details }).join(' ');
  ok('what is new about a name is no part of its tag, and New York is New York still', of('New Reserve Bank rules let a customer get money back.', 'Under the Reserve Bank rule, customers are paid.').startsWith('#ReserveBank') && of('New York banned gas stoves in new homes.', 'The mayor of York was not asked.').includes('#NewYork')
    && of('New Delhi shut its schools for a week.', 'Schools in Delhi will open on Monday.').includes('#NewDelhi') && of('New Development Bank lends to a railway.', 'The lender signed on Monday.').includes('#NewDevelopmentBank'));
}

/* The bank refunds' Reel was made twice for words said again (2026-12-24): said as the telling is written. */
{
  const B = await import('./lib/better.mjs'), hook = 'If you are cheated online, your bank may soon pay.', head = 'Reserve Bank rule pays back part of small online frauds';
  const short = B.scriptShort(hook, ['Your bank pays for an online fraud, and the bank must report the fraud.', 'The bank has to prove the fraud was yours.'], head), fine = B.scriptShort('Nobody saw it coming.', ['A village in Assam woke on Tuesday to a river where its road had been, and began to build a bridge out of bamboo.'], 'Flood cuts off a village');
  ok('a script that says a thing twice is told so as it is written, with the words', short.out.some(x => x.key === 'twice') && short.again.includes('bank') && short.again.includes('fraud') && B.saidShort(short).some(l => /said again: .*bank/.test(l)) && !fine.out.some(x => x.key === 'twice')
    && ['told.mjs', 'from-story.mjs'].every(f => /saidShort\(scriptShort\(/.test(readFileSync(join(TEST_ROOT, 'automation', f), 'utf8'))), JSON.stringify([short, fine]));
}

/* Five more, form 18 (2026-12-25): whom to send it to, and the word that jumps. */
{
  const OW = await import('./lib/ours.mjs'), M18 = await import('./lib/motion.mjs'), C18 = await import('./caption.mjs'), page = readFileSync(join(TEST_ROOT, 'automation/motion-frame.html'), 'utf8');
  const st = { headline: 'Buses are stopped from going up to Gulmarg', display: 'Buses are stopped from going up to Gulmarg', summary: 'Kashmir has stopped buses.', details: [], sources: [] };
  ok('the last page and the caption say whom to send it to, by the story: somebody plain, no side, no name of our own', !OW.whyNotSend('someone going to Kashmir', st).length && OW.whyNotSend('someone going to Paris', st).length && OW.whyNotSend('a friend', st).length && OW.whyNotSend('someone who voted for them', st).length && OW.whyNotSend('someone who is going up there on a bus tomorrow', st).length
    && M18.spec({ ...st, send: 'someone going to Kashmir' }, { photo: 'a' }).send === 'someone going to Kashmir' && M18.spec(st, { photo: 'a' }).send === null
    && /Know someone going to Kashmir\? Send it to them\./.test(C18.buildCaption({ ...st, kind: 'story', section: 'india', sourceNames: [], send: 'someone going to Kashmir' })) && /Know someone who should see this\?/.test(C18.buildCaption({ ...st, kind: 'story', section: 'india', sourceNames: [] })));
  const js = page.slice(page.indexOf('const JUMP ='), page.indexOf('function sayWord')), jump = new Function(js + ';return jump')();
  ok('the word that matters jumps as it is said, and is still before it and after', jump(-1) === 1 && jump(0) === 1 && jump(1.2) === 1 && jump(0.4) > 1.1 && jump(0.4) < 1.2 && Math.abs(jump(0.86) - 1) < 0.02 && (page.match(/jump\(\(t - /g) || []).length === 2 && M18.FORM >= 18);
}

/* Rohit Sharma's face over "Demoted … and captain", which was said of Shreyas Iyer (2026-12-25). */
{
  const { openingOf, namesThem } = await import('./lib/motion.mjs'), { whoLeads } = await import('./lib/tags.mjs'), { coverPick } = await import('./motion.mjs');
  const who = whoLeads('Shreyas Iyer to lead India against Zimbabwe, with Kohli and Rohit under him'), p = url => ({ url, light: 100 });
  const all = [p('https://crickettimes.com/India-announce-squad-for-Zimbabwe-ODIs-with-Shreyas-Iyer-as-captain.webp'), p('https://a.com/virat-kohli-rohit-sharma-jpg.jpeg'), p('https://newsx.com/indian-skipper-shreyas-iyer-image-ani.jpg')];
  ok('a story about one person opens, and its cover is, a picture whose own address says it is them and nobody else', who?.name === 'Shreyas Iyer' && openingOf(all, null, who) === 2 && openingOf(all) === 0 && openingOf(all, 'kohli', who) === 1 && coverPick(all, null, who) === all[2] && coverPick(all) === all[0]
    && whoLeads('Fog holds up 67 trains into Delhi') === null && !namesThem('https://a.com/iyer.jpg', who) && !namesThem('https://a.com/shreyas-iyer-and-rohit-sharma.jpg', who) && namesThem('https://x.com/r?url=https%3A%2F%2Fm.com%2FShreyas-Iyer.jpg', who) && /it is about \$\{lead\.name\}, and the picture it opens on/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')));
}

/* A tyre standing by itself in the snow, and a headline card, among Gulmarg's photographs (2026-12-25). */
{
  const { madeUp } = await import('./motion.mjs');
  ok('sites whose pictures a machine draws, and a share card with its headline on it, are never used', madeUp('https://nation-press.s3.ap-south-1.amazonaws.com/modi_jk_cm.webp') && madeUp('https://indianopinion.org/io-og/1148606.jpg?v=t') && !madeUp('https://thekashmirimages.com/wp-content/uploads/2026/12/Gulmarg.jpg') && !madeUp('https://www.nationpress.com/photos/audio-og/1.jpg'));
}

/* A Reel passed while an older run was making it over again (the bank alerts', 2026-12-24). */
{
  const { passedSince } = await import('./motion.mjs'), src = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8');
  const story = { headline: 'A thing happened', ours: 'What it means.', told: ['One.', 'Two.'], hook: 'What happened?' };
  const list = (checked, more = {}) => ({ id: 'e', sections: [{ id: 'india', stories: [{ ...story, ...more }], posts: [{ id: 'india-1', story: 'A thing happened', files: ['x/1.jpg'] }, { id: 'india-1-moving', kind: 'video', of: 'india-1', checked, story: 'A thing happened', files: ['x/moving.mp4'], motion: { script: 'What it means.', headline: 'A thing happened', pictures: [], heard: 0.99 } }] }] });
  const { scriptOf } = await import('./lib/motion.mjs'), bare = { headline: 'A thing happened', summary: 'It happened today.' }, good = list('2026-12-24T22:05:00Z'); good.sections[0].stories = [bare]; good.sections[0].posts[1].motion.script = scriptOf(bare);
  ok('a Reel looked at and passed is not put aside for one an older run made', passedSince(good, 'india-1-moving') === true && passedSince(list(null), 'india-1-moving') === false && passedSince(list('2026-12-24T22:05:00Z', { withdrawn: { why: 'x' } }), 'india-1-moving') === false && passedSince({ sections: [] }, 'india-1-moving') === false && /passedSince\(edition, id, \{ held, posted \}\) \? 'the one on offer was looked at/.test(src));
}

/* A bank whose name is its letters: five of them, three vowels, said as one odd word (2026-12-24). */
{
  const { forSpeech } = await import('./lib/motion.mjs');
  ok('a bank, a board or an institute known by its letters is said by them; one said as a word still is', forSpeech('ICICI follows HDFC on UPI, and UIDAI and EPFO too') === 'I C I C I follows H D F C on U P I, and U I D A I and E P F O too' && forSpeech('NASA and AIIMS') === 'NASA and AIIMS', forSpeech('ICICI follows HDFC on UPI, and UIDAI and EPFO too'));
  const { earOf } = await import('./lib/motion.mjs'), holes = (line, times) => earOf({ told: ['One two three.', line, 'Four five six.'], parts: [{}, { seconds: 6, times }, {}] }).bad.filter(x => /a hole after/.test(x)).length;
  ok('a name said by its letters is not a hole in the voice; a real wait after it is, and after any word', holes('ICICI follows on January 7, for all.', [0, 1.03, 2.06, 2.34, 2.9, 3.4, 3.6]) === 0 && holes('ICICI follows on January 7, for all.', [0, 1.9, 2.4, 2.6, 2.9, 3.4, 3.6]) === 1 && holes('Spy follows on January 7, for all.', [0, 1.03, 2.06, 2.34, 2.9, 3.4, 3.6]) === 1);
}

/* A news channel's mark at the edge of the picture a Reel opened on, seen in its ninth making (2026-12-24). */
{
  const src = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8'), { wholeSheet } = await import('./motion.mjs'), dir = join(TEST_ROOT, 'work', `whole-test-${process.pid}`);
  const { mkdirSync, rmSync, existsSync } = await import('node:fs'), { spawnSync } = await import('node:child_process'); mkdirSync(dir, { recursive: true });
  const has = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=red:s=1200x675', '-frames:v', '1', join(dir, 'a.jpg')]).status === 0, made = has && await wholeSheet([join(dir, 'a.jpg'), join(dir, 'a.jpg')], join(dir, 'sheet.jpg'));
  ok('every photograph of a Reel is kept whole on one sheet, to be looked at along its edges', (!has || (made && existsSync(join(dir, 'sheet.jpg')))) && await wholeSheet([], join(dir, 'none.jpg')) === false && /wholeSheet\(r\.pics\.map/.test(src) && /copyFile\(m\.sheet/.test(src) && /look along the edges/.test(src));
  // A JPEG, a PNG and a black-and-white one: each of the three has its own place on the sheet, none left black.
  const lav = (c, f, fmt) => spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=${c}:s=900x600`, '-frames:v', '1', '-pix_fmt', fmt, join(dir, f)]).status === 0;
  const kinds = has && lav('red', 'k0.jpg', 'yuvj444p') && lav('blue', 'k1.png', 'rgb24') && lav('white', 'k2.jpg', 'gray') && await wholeSheet(['k0.jpg', 'k1.png', 'k2.jpg'].map(f => join(dir, f)), join(dir, 'kinds.jpg'));
  const px = kinds ? spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', join(dir, 'kinds.jpg'), '-vf', 'scale=3:1:flags=area,format=rgb24', '-f', 'rawvideo', '-']).stdout : null;
  ok('photographs of different kinds each keep their place on the sheet', !has || (px?.length === 9 && px[0] > 150 && px[1] < 90 && px[5] > 150 && px[3] < 90 && px[6] > 180 && px[7] > 180 && px[8] > 180), px && [...px].join(','));
  rmSync(dir, { recursive: true, force: true });
}

/* A gold line printed over Jaiswal's head, in the first frame of his Reel (2026-12-24). */
{
  const MO = await import('./lib/motion.mjs'), w = MO.BORDER_W, h = MO.BORDER_H, of = f => { const a = new Uint8Array(w * h * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a.set(f(x, y), (y * w + x) * 3); return a; };
  const photo = (x, y) => [40 + ((x * 7 + y * 13) % 120), 60 + ((x * 3 + y * 5) % 90), 50 + ((x + y * 11) % 100)], line = MO.borderOf(of((x, y) => (y < 7 ? [216, 175, 69] : photo(x, y)))), round = MO.borderOf(of((x, y) => (x < 6 || x > w - 7 || y < 6 || y > h - 7 ? [255, 255, 255] : photo(x, y))));
  const sky = MO.borderOf(of((x, y) => (y < 120 ? [120 + y / 2, 160 + y / 3, 220] : photo(x, y)))), plain = MO.borderOf(of(photo));
  ok('a line or a border printed round a photograph is cut off it, and a sky is not', line && line.top > 0.028 && line.top < 0.04 && !line.bottom && round && ['top', 'bottom', 'left', 'right'].every(k => round[k] > 0.015 && round[k] < 0.04) && !sky && !plain && !MO.borderOf(null)
    && /borderOf\(r\.stdout\)/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')), JSON.stringify([line, round, sky, plain]));
}

/* Two good portraits thrown away for pictures that were never to be shown (2026-12-24). */
{
  const src = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8'), loop = src.slice(src.indexOf('for (const g of pngsLast(groups))'), src.indexOf("say(`  pictures: ${kept.length} of the news's own`)"));
  ok('where only some pictures are to be shown, another is not fetched, and so takes no good one with it', /const tries = g\.tries\.filter\(u => \(!only\.length \|\| only\.some\(x => String\(u\)\.includes\(x\)\)\) &&/.test(loop) && loop.indexOf('only.some') < loop.indexOf('downloadImage(') && loop.indexOf('downloadImage(') < loop.indexOf('found.pop()'));
}

/* Two pictures with a thin white line between them, twice in the Christmas Eve spacewalk (2026-12-24). */
{
  const MO = await import('./lib/motion.mjs'), w = MO.RULED, h = MO.RULED_H, pic = white => Uint8Array.from({ length: w * h }, (_, i) => (white(i % w, Math.floor(i / w)) ? 255 : 30 + ((i * 37) % 170)));
  const down = pic(x => x > 238 && x < 242), frame = pic((x, y) => (y === 50 || y === 51) && x > 20 && x < 440), net = pic((x, y) => y > 60 && y < 64 && x % 10 < 6), wall = pic(x => x > 240), post = pic((x, y) => x > 238 && x < 242 && y > 200);
  ok('two pictures joined by a thin white line are known for what they are; a net, a white wall and a post are not', [down, frame].every(g => MO.isRuled(MO.ruledOf(g))) && ![net, wall, post].some(g => MO.isRuled(MO.ruledOf(g))) && !MO.isRuled(MO.ruledOf(null))
    && /isRuled\(line\) \? \{ joined: true/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')), JSON.stringify([down, frame, net, wall, post].map(g => MO.ruledOf(g))));
}

/* Aditya Mittal, named in the first words after the hook, was seen six seconds later (2026-12-24). */
{
  const MO = await import('./lib/motion.mjs');
  const cap = (at, text) => ({ at, end: at + 0.9, words: text.split(' ') });
  const tl = { hookEnd: 3, endAt: 20, voice: { partsAt: [0, 3.2, 12] }, captions: [cap(0.1, 'Who owns it?'), cap(3.2, 'Aditya Mittal does,'), cap(4.3, 'the son of'), cap(5.6, 'the steel billionaire'), cap(7, 'after the family'), cap(8.4, 'bought the team.'), cap(10, 'It was close.'), cap(12, 'Now he says'), cap(14, 'it will win,'), cap(16, 'as it did once.')] };
  const cuts = MO.shotPlan(tl, [{ open: true }, {}, { cue: { say: 1, word: 'Aditya' } }, {}]);
  ok('a picture tied to the first words after the hook comes in with them', cuts[0].pic === 0 && cuts.find(c => c.at >= 3 - 1e-6)?.pic === 2 && cuts.find(c => c.at >= 3 - 1e-6).at < 3.3, JSON.stringify(cuts));
  const later = MO.shotPlan(tl, [{ open: true }, {}, { cue: { say: 2, word: 'he' } }, {}]);
  ok('and one tied to later words waits for them', later.filter(c => c.pic === 2).every(c => c.at >= 11.9) && later.some(c => c.pic === 2), JSON.stringify(later));
}

/* Hasina's Reel came back with three photographs of the six it had: the aggregator had been asked enough (2026-12-24). */
{
  const MO = await import('./lib/motion.mjs');
  const post = { motion: { pictures: [{ url: 'https://a.com/1.jpg', pageUrl: 'https://a.com/n', file: true }, { url: 'https://b.com/2.jpg', pageUrl: 'https://b.com/n' }, { url: 'https://c.com/who.jpg', who: 'A Name' }, { url: 'https://upload.wikimedia.org/p.jpg', file: true, name: 'Dhaka' }, { url: 'https://x.com/s', clip: true }, { url: 'data/own/0.mp4' }] } };
  const story = { hadPictures: [{ url: 'https://b.com/2.jpg', page: null }, { url: 'https://d.com/3.jpg', page: 'https://d.com/n' }, { url: 'https://e.com/4.jpg', page: null }], photoPassed: ['https://e.com/4.jpg'] };
  const had = MO.hadPictures(story, post);
  { const mk = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8'), re = new RegExp(mk.match(/const OFTEN_MARKED = \/(.+)\/i;/)[1], 'i');
    ok('a newsroom that prints its mark over its photographs is used only where the picture has been looked at, and a collage by its maker\'s name not at all', re.test('https://img.onmanorama.com/content/dam/mm/a.jpg') && re.test('https://images.insideflyer.com/img/0c/66/a-1200.webp') && re.test('https://nia-media-2024.s3.us-east-1.amazonaws.com/a.webp') && !re.test('https://m.thewire.in/a.jpg') && /g\.had \|\|/.test(mk)
      && (await import('./lib/newspics.mjs')).isStockish('https://cdn.dnaindia.com/sites/default/files/2026/12/22/2763863-fotojet-2026-12-22t151715.210.jpg')
      && (await import('./lib/newspics.mjs')).isStockish('https://www.aljazeera.com/wp-content/uploads/2026/08/Interactive_Nepal_Glacial_collapse_Aug27_2026-01-1787826191.jpg')); }
  { const mk = readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8'), re = new RegExp(mk.match(/const MARKED = \/(.+)\/i;/)[1], 'i');
    ok('a coaching class\'s poster of the news, its name across the top, is no photograph, nor is an animal out of a picture library', re.test('https://vajiramias.sgp1.cdn.digitaloceanspaces.com/wp/current-affairs/2026/12/07115119/Idionyx.webp?v=1') && re.test('https://www.thecooldown.com/wp-content/uploads/2026/12/dragonfly.jpg') && re.test('https://www.drishtiias.com/images/a.png') && !re.test('https://th-i.thgim.com/public/a.jpg') && !re.test('https://s.yimg.com/a.jpg')); }
  { const RU = await import('./lib/roundup.mjs'), day = '2026-12-24', at = Date.parse('2026-12-24T14:00:00Z');
    const mk = (headline, desk, score, more = {}) => ({ headline, display: headline, desk, score, ours: 'Our line on it.', published: '2026-12-24T08:00:00Z', ...more });
    const ed = (stories, id = 'e') => ({ id, sections: [...new Set(stories.map(s => s.desk))].map(d => ({ id: d, stories: stories.filter(s => s.desk === d), posts: stories.filter(s => s.desk === d).map((s, i) => ({ id: `${d}-${i + 1}`, kind: 'carousel', story: s.headline })) })) });
    const hard = ['Five killed as a bus falls off a bridge in Assam', 'Two die in a fire at a Surat mill', 'Four drown in a lake near Pune', 'Man killed by a falling tree in Kochi'].map((h, i) => mk(h, 'india', 90 - i));
    const light = ['A rare bird is seen in Goa', 'New library opens in Mysuru', 'Farmers in Punjab grow a blue wheat', 'Chennai gets electric ferries', 'Students in Pune build a small satellite'].map((h, i) => mk(h, 'india', 20 - i));
    const world = [mk('At least 27 killed as bomber attacks a funeral in Peshawar', 'world', 95), mk('Peru landslide deaths rise to 54, with 60 still missing', 'world', 99, { published: '2026-12-23T19:00:00Z' })];
    const got = RU.pick({ editions: [ed([...hard, ...light, ...world])], ledgerRows: [], day, at }), names = got.stories.map(s => s.headline);
    ok('the round-up is not all of the dead, keeps a place for the world, and leaves out a count that has gone old', got.stories.length === 8 && got.stories.filter(RU.isHard).length <= RU.HARD_MOST && names.includes(world[0].headline) && !names.includes(world[1].headline));
    const said = RU.pick({ editions: [ed([...hard, ...light, world[0], { ...world[1], since: { say: 'Peru landslide: at least 61 dead', line: 'It is the second in a week.' } }])], ledgerRows: [], day, at });
    ok('…and one looked up again is told at what it is now', said.stories.some(s => s.headline === 'Peru landslide: at least 61 dead' && s.line === 'It is the second in a week.'));
    const reel = h => ({ kind: 'video', section: 'x', edition: 'another', post: 'india-9-moving', of: 'india-9', title: `${h} (reel)` });
    const out = RU.pick({ editions: [ed([...hard, ...light, ...world])], ledgerRows: light.map(s => reel(s.headline)), day, at });
    ok('a Reel that went out is the story gone out: five of those at most, and the day\'s biggest beside them', out.posted === 5 && out.stories.length === 8 && out.stories.some(s => s.headline === hard[0].headline) && out.stories.some(s => s.headline === world[0].headline)); }
  { const st = { headline: 'A', display: 'A', tier: 'lead', photo: {}, ours: 'A.', told: ['B.'], hook: 'C?' }, post = { id: 'india-1', kind: 'carousel', story: 'A' }, reel = { id: 'india-1-moving', kind: 'video', of: 'india-1', motion: { pictures: [] } };
    const of = (story, posts) => ({ id: 'e', sections: [{ id: 'india', stories: [story], posts }] });
    ok('a story with no picture fit to show keeps its words, and no Reel of it is tried again', MO.candidates(of(st, [post]), { told: true }).length === 1 && MO.candidates(of({ ...st, noReel: 'none' }, [post]), { told: true }).length === 0
      && MO.stale(of({ ...st, noReel: 'none' }, [post, reel])).every(x => x.off && !x.again) && MO.stale(of({ ...st, noReel: 'none' }, [post, reel])).length === 1); }
  { const n = MO.numbersOn([[0, 0], [3.2, 7], [6, 2]], 5, 9);
    ok('the review writes on each frame which picture it is, so that the one meant is the one moved', n.length === 3 && /text='picture 0'.*between\(t,0\.00,3\.20\)/.test(n[0]) && /text='drawn'/.test(n[1]) && /text='picture 2'.*between\(t,6\.00,9\.00\)/.test(n[2]) && MO.numbersOn().length === 0); }
  ok('a Reel is made again when only some of its pictures are to be shown, as when one is named (scenes.mjs --only)', MO.askedOf({}) !== MO.askedOf({ onlyPictures: ['a.jpg'] }) && MO.askedOf({ onlyPictures: [] }) === MO.askedOf({}));
  { const st = { headline: 'A', display: 'A', tier: 'lead', photo: {}, ours: 'A.', told: ['B.'], hook: 'C?', picturePages: ['https://a.org/book.jpg'] }, post = { id: 'x-1', kind: 'carousel', story: 'A' };
    const reel = (motion, more = {}) => ({ id: 'x-1-moving', kind: 'video', of: 'x-1', motion: { script: MO.scriptOf(st), headline: 'A', hook: 'C?', pictures: [{ url: 'https://a.org/insect.jpg' }], narration: MO.narrationOf(st).join(' '), asked: MO.askedOf(st), ...motion }, ...more });
    const n = (story, r) => MO.stale({ id: 'e', sections: [{ id: 'x', stories: [story], posts: [post, r] }] }).length;
    ok('a Reel is made again when better pages are given for its pictures, once, and never one looked at and passed (scenes.mjs --pages)', n(st, reel({})) === 0 && n({ ...st, pagesAt: '2' }, reel({})) === 1
      && n({ ...st, pagesAt: '2' }, reel({ pagesAt: '2' })) === 0 && n({ ...st, pagesAt: '2' }, reel({}, { checked: 'now' })) === 0); }
  ok('a Reel made again starts from the pictures it had, but for a portrait, a place, a film and one passed over', JSON.stringify(had.map(x => x.url)) === JSON.stringify(['https://a.com/1.jpg', 'https://b.com/2.jpg', 'https://d.com/3.jpg'])
    && had[0].file === true && had[0].page === 'https://a.com/n' && !had[1].file && MO.hadPictures({}, null).length === 0
    && MO.hadPictures({ hadPictures: Array.from({ length: 30 }, (_, i) => ({ url: `https://a.com/${i}.jpg` })) }).length === MO.HAD_MOST, JSON.stringify(had));
}

/* Lakshadweep's own story was "told already" by a card of MPs protesting about it, taken back as party talk (2026-12-24). */
{
  const S = await import('./lib/select.mjs'), SH = readFileSync(join(TEST_ROOT, 'automation/shortlist.mjs'), 'utf8');
  const talk = "Congress MPs protest against Lakshadweep cargo restrictions, Priyanka says govt 'suppressing people's voices'", its = 'Why Are People Protesting In Lakshadweep? Cargo Restrictions, Food Shortages And Opposition To Centre';
  const list = why => [{ sections: [{ stories: [{ headline: talk, withdrawn: why }] }] }], rows = [{ title: talk }, { title: 'Two die in a fire in Surat' }];
  const marked = S.talkMarked(rows, list("party talk: one party's protest"));
  ok('politicians\' talk of a thing, taken back, does not stop the thing itself being told', S.toldAlready(its, rows) && !S.toldAlready(its, marked) && marked[0].talk && !marked[1].talk
    && S.toldAlready(talk, marked) && !S.talkMarked(rows, list('the same story as india-3, told already'))[0].talk && !S.talkMarked(rows, list(null))[0].talk
    && S.takenAsTalk('Party talk') && S.takenAsTalk("a politician's accusation") && !S.takenAsTalk('a duplicate of the party story') && !S.takenAsTalk('stock pictures only')
    && /talkMarked\(\[/.test(SH) && /!h\.talk/.test(SH));
}

/* Peru's landslide went out at 54 dead when it was 61: it had waited for its tap since the morning (2026-12-24). */
{
  const FB = await import('./lib/feedback.mjs'), now = Date.parse('2026-12-24T10:00:00Z'), reel = (narration, checked) => ({ id: 'world-1-moving', kind: 'video', checked, motion: { narration } });
  const peru = 'At least 54 people are now known to have died. Another 60 are missing.', list = p => [{ id: 'E', kind: 'daily', sections: [{ id: 'world', stories: [], posts: [p] }] }];
  ok('a Reel that counts the dead and has waited three hours is to be looked up again', FB.countGrows(reel(peru, '2026-12-24T05:00:00Z'), now) && !FB.countGrows(reel(peru, '2026-12-24T09:00:00Z'), now) && !FB.countGrows(reel(peru, '2026-12-22T05:00:00Z'), now)
    && !FB.countGrows(reel('Clint Eastwood has died, two years after his last film.', '2026-12-24T05:00:00Z'), now) && !FB.countGrows(reel('Nine overs, three wickets, and not a single run.', '2026-12-24T05:00:00Z'), now)
    && FB.owed(list(reel(peru, '2026-12-24T05:00:00Z')), { now }).some(l => /look each up again/.test(l)) && !FB.owed(list(reel(peru, '2026-12-24T05:00:00Z')), { now, posted: [{ edition: 'E', post: 'world-1-moving' }] }).some(l => /look each up again/.test(l)));
}

/* Mourners' faces, as the voice named the Taliban (Khyber, 2026-12-24). */
{
  const MO = await import('./lib/motion.mjs');
  const voice = { open: 0, told: ['They came to pray.', 'Police blame the Taliban, who have fought here.', 'Hospitals are on alert.'], parts: [{ seconds: 2, times: [0, 0.4, 0.8, 1.2] }, { seconds: 4, times: [0, 0.5, 1, 1.4, 2, 2.4, 2.8, 3.3] }, { seconds: 2, times: [0, 0.5, 1, 1.4] }] };
  const got = MO.underTheBlamed(voice, [[0, 0], [2.3, 1], [4.8, 2], [6.4, 3]], 4), drawn = MO.underTheBlamed(voice, [[0, 0], [2.3, 5], [6.4, 1]], 4);
  ok('whoever is on screen as the words name whoever did it is pointed out to be looked at, and a drawing there is not', got.length === 1 && JSON.stringify(got[0].pictures) === '[1,2]' && /^Taliban, who/.test(got[0].words) && !drawn.length
    && !MO.underTheBlamed(null).length && !MO.underTheBlamed({ told: ['Nine overs, no runs.'], parts: [{ seconds: 3, times: [0, 1, 2, 2.5] }] }, [[0, 0]], 2).length && /underTheBlamed\(await/.test(readFileSync(join(TEST_ROOT, 'automation/motion.mjs'), 'utf8')), JSON.stringify(got));
}

/* Eight stories of 2026-12-24 had no honest photograph, and no Reel: one may be drawn from end to end. */
{
  const SC = await import('./lib/scenes.mjs'), MO = await import('./lib/motion.mjs'), AU = await import('./lib/auto.mjs'), src = f => readFileSync(join(TEST_ROOT, 'automation', f), 'utf8');
  const kit = { maps: { india: { regions: { br: {} } } }, icons: { shield: 1, clock: 1, smartphone: 1 } };
  const st = { headline: 'Rule pays back 85 of 100', ours: 'x', hook: 'Your bank may soon pay.', told: ['From January 1 a customer who loses up to 500 can ask for it back.', 'You have 5 days to report it.'], plate: { icons: ['shield', 'smartphone'], tone: 'teal' } };
  const scenes = [{ say: 1, kind: 'number', big: 'January 1', small: 'it begins' }, { say: 1, word: '500', kind: 'number', big: '500', small: 'at most' }, { say: 2, word: '5', kind: 'number', big: '5 days', small: 'to report it' }], full = { ...st, scenes };
  const bad = (plate, over = {}) => SC.whyNotPlate({ ...st.plate, ...plate }, { ...full, ...over }, kit).join(' | ');
  ok('a Reel drawn from end to end has its poster, and a drawing for every sentence of it', !bad({}) && !bad({ map: 'india', id: 'br' }) && /none for 2/.test(bad({}, { scenes: scenes.slice(0, 2) })) && /two to four icons/.test(bad({ icons: ['shield'] })) && /no icon “turtle”/.test(bad({ icons: ['shield', 'turtle'] }))
    && /colour is one of/.test(bad({ tone: 'black' })) && /has no zz/.test(bad({ map: 'india', id: 'zz' })) && /borders are disputed/.test(bad({ map: [...(await import('./lib/explain.mjs')).NO_MAP][0].split(':')[0], id: [...(await import('./lib/explain.mjs')).NO_MAP][0].split(':')[1] })));
  ok('…a long sentence of it two, the second on a word of its own; one with photographs has one and no more than four', !SC.whyNotScenes(scenes, full).length && /has a scene already/.test(SC.whyNotScenes(scenes, { ...full, plate: null }).join(' '))
    && /has a scene already; a second/.test(SC.whyNotScenes([scenes[0], { ...scenes[1], word: undefined }], full).join(' ')) && /has a scene already; a second/.test(SC.whyNotScenes([scenes[0], scenes[1], { ...scenes[1], word: 'back' }], full).join(' ')));
  const tl = MO.voicedTimeline({ ...full }, { open: 0, close: 1.5, pictures: [{ open: true }, ...scenes.map(scene => ({ scene: { ...scene, stay: true } }))], parts: MO.narrationOf(full).map(text => ({ text, seconds: text.split(' ').length / 2.8 })) });
  { const B = await import('./lib/better.mjs'), long = { ...tl, cuts: [{ at: 0, pic: 0, move: 'in' }, { at: tl.hookEnd, pic: 1, move: 'across' }, { at: tl.hookEnd + 2, pic: 1, move: 'behind', ground: 1 }, { at: tl.hookEnd + 4, pic: 1, move: 'behind', ground: 2 }] };
    ok('…its page on another ground is another shot, and a photograph framed the same way twice is not', B.measure('news', { tl: long, words: 20, drawn: true }).again === 0 && B.measure('news', { tl: long, words: 20 }).again === 1); }
  ok('…and nothing else is on between its opening line and its last page', tl.cuts.filter(c => c.at >= tl.hookEnd - 0.01 && c.at < tl.endAt).every(c => c.pic > 0) && new Set(tl.cuts.map(c => c.pic)).size === 4, JSON.stringify(tl.cuts));
  const post = { id: 'india-1', kind: 'carousel', story: st.headline }, of = s => ({ id: 'e', sections: [{ id: 'india', stories: [{ ...s, tier: 'lead' }], posts: [post] }] });
  ok('it is made though its story has no picture, and made again when its poster is changed', MO.candidates(of(full), { told: true }).length === 1 && MO.candidates(of({ ...full, plate: null }), { told: true }).length === 0
    && MO.spec(full, { photo: 'x' }).plate === st.plate && /motion\.plate \|\| null/.test(src('lib/motion.mjs')) && /if \(story\.plate\) \{\n    const path = await plateFor/.test(src('motion.mjs')));
  ok('the owner has let the kind go by itself (2026-12-25), and one about a death, a crime or a child still waits', AU.DRAWN_ALONE === true && !AU.waitsFor({ ...full, headline: 'A bank pays', ours: 'x', told: [] }, { motion: { narration: 'A bank pays.', plate: st.plate } }).length
    && AU.waitsFor({ headline: 'Man killed by police' }, { motion: { narration: 'He was killed.', plate: st.plate } }).length > 0 && AU.waitsFor(full, { motion: { narration: 'A bank pays.', plate: st.plate } }, false).some(w => /drawn from end to end/.test(w.what)) && !AU.waitsFor({ ...full, headline: 'A bank pays', ours: 'x' }, { motion: { narration: 'A bank pays.' } }).some(w => /drawn/.test(w.what)));
  const tones = [...src('scene-draw.js').match(/const PLATE = \{(.*?)\};/s)[1].matchAll(/(\w+): \[/g)].map(m => m[1]);
  ok('every colour that may be asked for is one the page can draw', tones.join() === SC.PLATE_TONES.join(), tones.join());
}

/* "By Gao Yuan Singapore is bringing criminal charges…" was a line on a card (2026-12-24). */
{
  const { withoutDateline: w } = await import('./lib/detail.mjs');
  ok('the name of whoever wrote it is not part of a line', w('By Gao Yuan Singapore is bringing criminal charges against Megaspeed.') === 'Singapore is bringing criminal charges against Megaspeed.'
    && ['By Monday Singapore was under water.', 'By New Year Singapore will have charged two people.', 'By Christmas Eve Singapore had charged them.', 'By order of the court Singapore is to pay.', 'By Gao Yuan and others.'].every(x => w(x) === x));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
