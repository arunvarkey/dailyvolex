#!/usr/bin/env node
/* Stage 1 — read the feeds, pick the stories, write a shortlist.
 *
 * Posts nothing. Writes an edition — data/editions/<id>/edition.json — which
 * every stage after this one reads. Safe to run as often as you like.
 *
 *   node automation/shortlist.mjs [--india 7] [--world 5] [--fixtures] [--quiet]
 *                                 [--slot morning|midday|evening]  default: by the clock in India
 *                                 [--only-if-due <listing>] build only an edition whose time has
 *                                                passed unbuilt — or add to the one that exists, if it
 *                                                is an hour old; the listing is the editions that exist
 *                                 [--top-up]     add the newest stories to the current edition
 *                                 [--no-record]  measure without using the day up
 *                                 [--breaking] [--min-sources 3] [--max-age 1.5]
 *                                 [--sections]   the old shape: Top, then a section each
 *                                 [--find <file> --edition <id> [--found-out <file>]]
 *                                                the story behind a post on X the owner wants a Reel
 *                                                of, looked for on Google News and added to that
 *                                                edition if it clears the bar (lib/findstory.mjs)
 *
 * --breaking is the watch mode: it looks only for a story that several
 * independent newsrooms have carried in the last hour or two, and exits
 * without writing an edition when there is none. That is the normal outcome,
 * and it has to be, or a watch that runs every fifteen minutes becomes a
 * machine for manufacturing urgency.
 */

import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';
import { fetchAll, parseFeed } from './lib/rss.mjs';
import { selectStories, selectSections, selectDesks, rankEligible, WORLD_HOURS } from './lib/select.mjs';
import { sectionOf, deskOfCluster, kickerSection, DESKS } from './lib/sections.mjs';
import { framingOf } from './lib/narrative.mjs';
import { makeHeadline, categoryFor, sourceLine } from './lib/headline.mjs';
import { readJson, writeJson, loadHistory, recordPosted } from './lib/store.mjs';
import { create, save, load, idFor, dirFor, slotFor, regularId, due, idsIn, topUp, SLOT_NAMES } from './lib/edition.mjs';
import { passedOn } from './lib/share.mjs';
import { talkMarked, documentFrequency, sharesSubject, oneStoryToldTwice, isRepeat, keyWords, promisesAnAnswer, aboutWhatMayHappen, beforeIt, sameWarned, teamNews, wordsOnly } from './lib/select.mjs';
import { elsewhereThan } from './lib/countries.mjs';
import { whoToRead, secondCardFor, nothingUnder } from './lib/secondcard.mjs';
import { readStories, readingReport, pagesFromFixtures, clipsOfTheOthers } from './lib/reading.mjs';
import { finder } from './lib/roundabout.mjs';
import { footageOf } from './lib/embed.mjs';
import { citesANewsroom, aPaidRelease } from './lib/voice.mjs';
import { canonicalSource } from './lib/outlets.mjs';
import { readBeat } from './lib/beat.mjs';
import { readTrends, matchTrends, liftingTrends, trendingOf, whyNotOffered, trendsToSearch, trendSearchFeed } from './lib/trends.mjs';
import { BOT_AGENT } from './lib/agent.mjs';
import { searchFeeds, searchTerms, storyOfPost } from './lib/findstory.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const HISTORY   = join(ROOT, 'data', 'ledger.json');
/* What has already been put in front of the owner for approval. Without this,
   a watch running every fifteen minutes offers the same story every fifteen
   minutes; the ledger alone cannot help, because a story that was offered and
   not approved was never posted. Entries age out, so a story missed once can
   come back tomorrow rather than being silently buried for good. */
const OFFERED   = join(ROOT, 'data', 'offered.json');
/* What the editorial rules refused this run, and which rule refused it. The
   point is not the count — it is being able to read the titles and catch a
   rule that is wrong. It goes INSIDE the edition: when it lived in a file of
   its own, the approval issue read that file directly, and the moment the
   issue was built from the edition instead the refusals silently vanished
   from it. Something only the owner ever reads is exactly the thing that
   disappears without anyone noticing. */
const SAMPLES_PER_RULE = 8;
const OFFER_TTL_HOURS = 36;

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1] : fallback;
}
const FLAG = name => process.argv.includes(`--${name}`);

/* Fixtures let the whole pipeline be exercised with no network at all, which
   is how it is tested and how a dry run works on a locked-down machine. */
async function loadFromFixtures(feeds) {
  const items = [];
  for (const feed of feeds) {
    try {
      const xml = await readFile(join(HERE, 'fixtures', `${feed.id}.xml`), 'utf8');
      items.push(...parseFeed(xml, feed));
    } catch { /* a missing fixture is fine */ }
  }

  // Fixtures carry the dates they were written with, so they age out of the
  // 24-hour window and every fixture run silently returns nothing — including
  // in CI, which would have started failing the day after they were made.
  // Re-stamp them relative to now, keeping their order and spacing.
  if (items.length) {
    const newest = Math.max(...items.map(i => i.published || 0));
    const now = Date.now();
    if (newest > 0) {
      const shift = now - newest - 30 * 60000;      // newest item half an hour old
      for (const i of items) if (i.published) i.published += shift;
    }
  }
  return { items, errors: [] };
}

async function loadFromNetwork(feeds) {
  const results = await fetchAll(feeds);
  const items = [], errors = [], counts = {};
  for (const r of results) {
    items.push(...r.items);
    counts[r.feed.id] = r.items.length;
    if (r.error) errors.push(`${r.feed.id}: ${r.error}`);
    /* Answered, and had nothing in it. A feed address that has moved very
       often still answers — with the site's front page, or an empty
       channel — so there is no error to report and the outlet simply
       stops being read. It is reported exactly like a failure, because to
       the edition it is one. */
    else if (!r.items.length) errors.push(`${r.feed.id}: answered, with no stories in it`);
  }
  return { items, errors, counts };
}

/* How far back each edition looks, and how many stories it offers on each
   desk. The morning's looks back a day, because nothing has been offered
   since the evening before. The later ones look back to about when the
   morning's was made — further than the edition before them, on purpose: an
   edition GitHub never started must not leave a hole in the day, and what
   was already offered is not offered again whatever the window. */
const LOOK_BACK_HOURS = { morning: '24', midday: '10', evening: '12' };
/* A desk for each place and each subject (lib/sections.mjs). These are the
   most each may offer; the bar every story has to clear — two independent
   newsrooms, and the rest — is what decides how many there really are. */
/* Thirty posts a day is what the channel is to be — one every half hour.
   So an edition offers more than a third of that, and the day about twice
   it, because the owner chooses and not everything offered is posted. */
/* India first, then the world. The subject desks were given a third of
   every edition when they were made, and the owner's word on seeing a day
   of it was that the channel is for India and the world: so those two have
   about seven places in ten now, and each subject keeps a desk — its best
   story or two — rather than a share. */
const USUAL = {
  morning: { india: 14, world: 8, business: 2, tech: 2, sports: 2, entertainment: 1, science: 2 },
  midday:  { india: 11, world: 7, business: 2, tech: 1, sports: 2, entertainment: 1, science: 1 },
  evening: { india: 12, world: 7, business: 2, tech: 1, sports: 2, entertainment: 1, science: 1 },
};
/* What an hourly top-up adds, at most: the hour's news, not another edition.
   It looks back six hours because a story needs time to be carried by a
   second newsroom — what was already offered is not offered again. A desk
   the edition does not have at all yet is not topped up but filled: it gets
   what it would have had if the edition were made now. */
const TOP_UP = { india: 5, world: 3, business: 1, tech: 1, sports: 1, entertainment: 1, science: 1,
                 lookBackHours: '6' };

/* Looking for the story behind a post the owner sent: three days back, and
   up to six on each desk before the one that is the post's is kept. */
const FIND_HOURS = 72;
const FIND_PER_DESK = 6;

/* Why the post's story was not added — said to the owner in the app. The
   story may have been found and refused by a rule, carried by one newsroom
   only, already posted, or not found at all. */
export function whyNotFound(text, { items = [], rejected = [], ranked = [], history = [] } = {}) {
  const refused = storyOfPost(text, rejected.map(r => ({ headline: r.title, reason: r.reason })));
  if (refused) return `the newsrooms’ story — “${refused.headline}” — is not one this channel offers (${refused.reason})`;
  const seen = storyOfPost(text, ranked.map(c => ({ headline: c.lead?.title, titles: (c.items || []).map(i => i.title), c })));
  if (seen && (seen.c.sources || 0) < 2)
    return `only one newsroom has reported it so far (“${seen.headline}”) — a story needs two`;
  const told = storyOfPost(text, history.filter(h => h.title).map(h => ({ headline: h.title })));
  if (told) return `it was posted already, as “${told.headline}”`;
  if (seen) return `the newsrooms’ story — “${seen.headline}” — did not clear the bar`;
  return items.length ? `none of the ${items.length} reports Google News has from the last three days is about it`
    : 'Google News has no report of it in the last three days';
}

/* What is remembered as offered: a story under every newsroom's headline
   for it, not only the one that was shown. The next sitting may be led by
   another of them. */
export function offeredTitles(stories) {
  const out = new Set();
  for (const s of stories || []) {
    for (const t of [s.display || s.headline, s.original, ...(s.framing?.versions || []).map(v => v.title)])
      if (t && String(t).trim()) out.add(String(t).trim());
  }
  return [...out];
}

/* The headline, from the last day's record, that this one is the same story
   as — or null. Exported for the tests. */
/* One word for a thing newsrooms give two: a chopper that “crashes” and a helicopter “crash” were two stories to the count of words below, and the
 * owner was woken for the crash in Dolakha hours after it was in the app (2026-12-27). Killed and dead are left out, for they are in every such headline, and so are slides: Peru had two in a week. Of 2,000 titles offered it takes this one more. */
const ONE_WORD = { chopper: 'helicopter', choppers: 'helicopter', helicopters: 'helicopter', copter: 'helicopter', crashes: 'crash', crashed: 'crash', quake: 'earthquake', quakes: 'earthquake', tremor: 'earthquake', blaze: 'fire', blazes: 'fire', fires: 'fire', explosion: 'blast', explosions: 'blast', blasts: 'blast', aircraft: 'plane', aeroplane: 'plane' };
const wordsOfIt = t => new Set([...keyWords(t)].map(w => ONE_WORD[w] || w));
export function alreadyTold(title, history, dayTitles = [], now = Date.now()) {
  const recent = (history || []).filter(h => {
    const at = Date.parse(h.posted || h.offeredAt || '');
    return h.title && !h.talk && (!Number.isFinite(at) || now - at < 24 * 3600000);   // politicians' talk of it, taken back, is not it (lib/select.mjs, talkMarked)
  }).map(h => h.title).filter(t => !elsewhereThan(t, title) && !(beforeIt(t) && !beforeIt(title)));   // another country's, or only what might come: not it
  const df = documentFrequency([...dayTitles, ...recent, title]);
  /* Looser than the rule that keeps one story per subject in an edition, on
     purpose. There, calling two stories one drops the second without a word,
     so it wants a name or a figure in common. Here the worst a wrong "yes"
     does is leave a story for the day's edition instead of raising it as
     breaking — and a wrong "no" is the same event posted twice in an hour.
     Three words in common, of the ones the day's headlines do not all use,
     is enough: "tiger escapes … rescue centre" said twice. */
  const ceiling = Math.max(6, Math.round((df.total || 0) * 0.08));
  const mine = new Set([...wordsOfIt(title)].filter(w => !/^\d+$/.test(w) && (df.get(w) || 0) <= ceiling));
  return recent.find(t => sharesSubject(title, t, df)
    || [...wordsOfIt(t)].filter(w => mine.has(w)).length >= 3) || null;
}

/* …and as it reads on our own card now. Gurez was offered as “Massive avalanche strikes Gurez area of Bandipora…”; three hours
   on its card said “…28 are dead after snow buries a Kashmir village”, and the watch raised “At least 28 dead… avalanche buries
   Kashmir village” as breaking (2026-12-31). The record had the first words for it, not ours. Pure. */
export const onOurCards = editions => (editions || []).flatMap(e => (e?.sections || []).flatMap(s => s.stories || [])
  .filter(x => !x.withdrawn && x.display).map(x => ({ title: x.display, offeredAt: x.addedAt || e.builtAt })));

/* The lists of the last three days, with what was taken back from them and why. */
async function lately(now = Date.now()) {
  const { readdir } = await import('node:fs/promises');
  const since = new Date(now - 3 * 86400000).toISOString().slice(0, 10);
  const ids = (await readdir(join(ROOT, 'data', 'editions')).catch(() => [])).filter(d => d.slice(0, 10) >= since);
  return (await Promise.all(ids.map(id => load(ROOT, id).catch(() => null)))).filter(Boolean);
}

async function main() {
  /* The sample list is written where the day's own is. Built in the real folder it went over the evening's (2026-12-24, put
     back from what was committed): GitHub's machine may, a copy may, this folder only when told to. */
  if (FLAG('fixtures') && !process.env.CI && !FLAG('over') && existsSync(join(ROOT, '.git'))) throw new Error('the sample would be written over the day\'s own list: build it in a copy (git worktree), or say --over');
  const quiet = FLAG('quiet');
  const log = (...a) => { if (!quiet) console.log(...a); };
  const breaking = FLAG('breaking');
  // Watch mode is one story, and only one that is both very fresh and carried
  // by several independent newsrooms. A lower bar on a fifteen-minute loop is
  // how an account ends up shouting about nothing several times an hour.
  const count = breaking ? 1
    : Math.max(1, Math.min(5, parseInt(arg('count', '3'), 10) || 3));
  // Two independent newsrooms for anything that goes out, three for a
  // breaking alert. One used to be enough, and a $7.3bn packaging merger
  // carried by a single trade publication reached Top stories.
  const minSources = Math.max(1, parseInt(arg('min-sources', breaking ? '3' : '2'), 10) || 2);
  /* Morning, midday or evening. Three regular editions a day now — the
     channel posts one an hour, and the hour's post should be that part of
     the day's news. It was: the morning's, and one
     built for the hours when most people are on their phones. Which this is,
     is read off the clock in India (lib/edition.mjs) unless it is said —
     and a slot that is said but is not one of the two is the clock's again,
     so a workflow can pass an empty input through without deciding anything. */
  const asked = arg('slot', '');
  /* A run nobody started by hand does not trust the hour it was asked for:
     GitHub starts scheduled runs hours late, or not at all. It builds the
     edition that is overdue, if one is, and otherwise nothing — it is given
     the editions that exist and lib/edition.mjs decides. Before the feeds
     are read, so a run with nothing to do costs them nothing. */
  let overdue = null;
  if (!breaking && process.argv.includes('--only-if-due')) {
    const listing = await readFile(arg('only-if-due', ''), 'utf8').catch(() => '');
    // The edition whose turn it is, if it exists: when it was made, and when
    // it was last added to. This checkout is main as it stands.
    const current = await load(ROOT, regularId()).catch(() => null);
    overdue = due(new Date(), idsIn(listing), current);
    if (!overdue) {
      console.log('::notice::nothing is due — nothing built');
      if (process.env.GITHUB_OUTPUT)
        await (await import('node:fs/promises'))
          .appendFile(process.env.GITHUB_OUTPUT, 'empty=yes\n');
      return;
    }
    log(overdue.topUp
      ? `the ${overdue.slot} edition (${overdue.id}) is an hour old — looking for more to add to it`
      : `the ${overdue.slot} edition (${overdue.id}) is due and has not been built`);
  }
  const slot = breaking ? null
    : overdue ? overdue.slot
    : SLOT_NAMES.includes(asked) ? asked : slotFor().slot;
  /* The story behind a post the owner wants a Reel of (lib/findstory.mjs):
     the post's words, the edition the app shows, and where to say what was
     found. Weighed like any hour's news, on what Google News has of it. */
  const findAsk = !breaking && arg('find', '') ? await readJson(arg('find', ''), null) : null;
  const findText = String(findAsk?.text || '');
  const finding = !!findAsk;
  const foundOut = async said => {
    if (!finding) return;
    const out = arg('found-out', join('work', 'found.json'));
    await (await import('node:fs/promises')).mkdir(dirname(join(ROOT, out)), { recursive: true });
    await writeJson(join(ROOT, out), { searched: searchTerms(findText), ...said });
  };
  if (finding && !arg('edition', '')) throw new Error('--find needs --edition: the edition the story is added to');
  /* More through the day. An edition that exists is added to, about once an
     hour, with the newest stories that have cleared the bar since — on the
     end of each desk, so nothing already there is renamed or redrawn. The
     edition being added to; null for an ordinary build. */
  const adding = breaking ? null
    : finding ? await load(ROOT, arg('edition', '')).catch(() => null)
    : (overdue?.topUp || FLAG('top-up'))
      ? await load(ROOT, overdue?.id || regularId({ slot })).catch(() => null)
      : null;
  if ((FLAG('top-up') || finding) && !adding) throw new Error('there is no edition to add to — build one first');
  /* The evening's edition is the day's news, not yesterday's. The morning
     looks back a full day because nothing has been offered since the last
     one; the evening looks back twelve hours, to about when the morning's
     was made. What the morning offered is not offered again either way. */
  const maxAgeHours = Math.max(0.25,
    parseFloat(arg('max-age', breaking ? '2'
      // A post the owner sent may be of a story days old.
      : finding ? String(FIND_HOURS)
      // Adding the hour's news looks back six hours. Filling a desk the
      // edition does not have yet looks back as far as the edition did.
      : adding && DESKS.every(d =>
          (adding.sections.find(s => s.id === d.id)?.stories || []).length >= ((USUAL[slot] || USUAL.morning)[d.id] || 0))
        ? TOP_UP.lookBackHours : LOOK_BACK_HOURS[slot] || '24')) || 24);
  /* …and a day for what happened abroad, whichever edition it is: another
     country's news is reported through our night, and a second newsroom has
     it hours after the first (lib/select.mjs, WORLD_HOURS). Not for a
     breaking story, which is one that happened now. */
  const worldHours = breaking ? 0 : Math.max(maxAgeHours, WORLD_HOURS);

  const { feeds } = finding ? { feeds: searchFeeds(findText, { hours: FIND_HOURS }) }
    : await readJson(join(HERE, 'feeds.json'), { feeds: [] });
  if (finding && !feeds.length) {
    await foundOut({ why: 'the post has too few words in English to look its story up by' });
    log('nothing to look for: the post has too few words');
    return;
  }
  if (!feeds.length) throw new Error('no feeds configured');

  /* What India is talking about (lib/trends.mjs), read while the feeds are:
     it gives a trending story that cleared every bar one of the places kept
     for what people pass on, and is written down for the owner's eyes.
     Never from the network when building from fixtures (--trends-file gives
     a list to build with instead), not at all with --no-trends, and never
     able to stop the build. A build that is measuring (--no-record) uses it
     and does not write it down. */
  const trendsRead = FLAG('no-trends') || finding ? null
    : arg('trends-file', '') ? readJson(arg('trends-file', ''), { x: [], google: [] }).catch(() => ({ x: [], google: [] }))
    : FLAG('fixtures') ? null
    : readTrends({ agent: BOT_AGENT }).catch(e => ({ x: [], google: [], errors: [String(e.message || e)] }));
  const trendsKept = FLAG('no-record') || FLAG('fixtures') || finding ? null : trendsRead;

  const { items, errors, counts = null } = FLAG('fixtures')
    ? await loadFromFixtures(feeds)
    : await loadFromNetwork(feeds);

  log(`read ${items.length} items from ${feeds.length} feeds`);
  /* Every headline read, one to a line, for the trial of new sources
     (.github/workflows/trial-sources.yml): what a rule does to a day's news
     is found out on the news itself, and the lists keep only eight examples
     of what each rule refused. */
  if (FLAG('print-pool')) for (const i of items)
    console.log(`POOL\t${JSON.stringify([i.title, i.source, i.topic, i.published ? Math.round((Date.now() - i.published) / 60000) : null, i.national ? 1 : 0, i.weight ?? 1, i.link || ''])}`);
  for (const e of errors) log(`  ! ${e}`);

  if (!items.length && finding) {
    await foundOut({ why: errors.length ? `Google News did not answer just now (${errors[0]})` : 'Google News has no report of it in the last three days' });
    log('nothing found');
    return;
  }
  if (!items.length) {
    // Every feed failing is a real condition worth surfacing, not an empty day.
    throw new Error(`no items from any feed${errors.length ? ': ' + errors.join('; ') : ''}`);
  }

  // Everything already posted, plus everything already put up for approval in
  // the last day and a half.
  const cutoff = Date.now() - OFFER_TTL_HOURS * 3600000;
  /* …but not, when looking for the owner's story, what was only offered:
     a story offered this morning and not in the list the app shows now is
     still the one asked for. What was posted, and what is in the edition,
     still counts. */
  const offered = finding ? [] : (await loadHistory(OFFERED))
    .filter(o => !o.offeredAt || Date.parse(o.offeredAt) >= cutoff);
  const history = talkMarked([...await loadHistory(HISTORY), ...offered,
    // And everything already in the edition being added to — whatever the
    // record of what was offered says, a story is not put in it twice.
    ...(adding ? adding.sections.flatMap(s => s.stories || [])
        /* …under its headline or as the line beneath one: "Bangladesh
           emerging as new epicentre of terrorism, says West Bengal CM" was
           offered beside a story whose card already said exactly that under
           another headline. Measured on the record: five headlines were
           told already by another story's first line, all five the same
           story. */
        .flatMap(st => [st.original, st.headline, st.display, st.summary].filter(Boolean).map(title => ({ title }))) : [])], FLAG('fixtures') ? [] : await lately());

  // Sections are the default shape now: Top stories, then India, World,
  // Business, Technology. Watch mode stays a single story — a breaking alert
  // sorted into a section is not a breaking alert.
  const sectioned = !breaking && !FLAG('no-sections');
  // Six, not three. A section post was a cover plus three cards — four
  // slides, and people swipe for about as long as there is something to
  // swipe to. Meta's API takes ten items in a carousel, so six stories plus
  // a cover and a closing card is eight and leaves room.
  const perSection = Math.max(1, Math.min(8, parseInt(arg('per-section', '6'), 10) || 6));

  // What the editorial rules threw away, and which rule threw it. A run reads
  // several hundred articles and publishes a dozen; without this, a regex
  // quietly eating real news leaves no trace anywhere.
  const rejected = [];

  /* What the posts that actually went out taught the ranking.
   *
   * Written by automation/insights.mjs from reach and shares on published
   * posts. Absent until there are enough measured posts to learn from, and
   * absent is the normal state — the editorial judgement in lib/share.mjs
   * stands on its own and this only ever reweights it, within bounds. */
  const weightsFile = await readJson(join(ROOT, 'data/weights.json'), {});
  const learned = weightsFile.weights && Object.keys(weightsFile.weights).length
    ? weightsFile.weights : null;
  const learnedNote = learned
    ? Object.entries(learned)
        .filter(([, w]) => w !== 1)
        .sort((a, b) => b[1] - a[1])
        .map(([why, w]) => `${why} ×${w}`)
        .join('; ') || null
    : null;
  if (learnedNote) log(`ranking with what ${weightsFile.sample || '?'} measured posts taught it`);

  /* Two desks, India first, and no mixed front page.
   *
   * The daily edition was Top stories drawn from everything, then a section
   * per subject. On the morning the first post went out, Top was three
   * foreign stories and India had one. Now every story is on one of two
   * desks and India's is the larger; what a story is about still goes above
   * its headline. --sections keeps the old shape for anybody who wants it. */
  const desked = sectioned && !FLAG('sections');
  // Smaller in the evening: it is half a day's news, and it is a second
  // sitting for the one person who approves all of it.
  // The midday's is the smallest — it is half a morning's news. The evening's
  // is for the hours most people are on their phones. Thirty a day on offer,
  // for a channel that posts one an hour for sixteen: the owner chooses.
  const whole = USUAL[slot] || USUAL.morning;
  /* Adding to an edition: the hour's news for each desk — or, where a desk
     has fewer than an edition made now would give it, enough to make that
     up. So an edition made when there were two desks, or before the numbers
     were raised, is brought up to what it would be. */
  const there = id => (adding?.sections?.find(s => s.id === id)?.stories || []).length;
  const usual = Object.fromEntries(DESKS.map(d =>
    [d.id, finding ? FIND_PER_DESK : !adding ? (whole[d.id] ?? 0)
      : Math.max(TOP_UP[d.id] ?? 0, (whole[d.id] ?? 0) - there(d.id))]));
  const howMany = (name) => {
    const n = parseInt(arg(name, ''), 10);
    return Number.isFinite(n) ? Math.max(0, Math.min(20, n)) : usual[name];
  };
  const quota = Object.fromEntries(DESKS.map(d => [d.id, howMany(d.id)]));

  /* The channel's beat — the subjects it leads its India desk with. Read
     from a file the owner can change; a file that is missing or will not
     read is no beat, and the desk is filled by importance as it was. */
  const beat = FLAG('no-beat') ? null
    : readBeat(await readJson(join(HERE, 'beat.json'), null));

  /* The breaking stories on offer in the last day, each as every newsroom's
     headline for it — not offered again in an edition under another one
     (lib/select.mjs, selectDesks). */
  const breakingOnOffer = [];
  if (!breaking) {
    const { readdir } = await import('node:fs/promises');
    const ids = (await readdir(join(ROOT, 'data', 'editions')).catch(() => [])).filter(d => /-breaking-/.test(d));
    for (const bid of ids) {
      let b; try { b = await load(ROOT, bid); } catch { continue; }
      if (!b?.builtAt || Date.now() - Date.parse(b.builtAt) > 24 * 3600000) continue;
      for (const sec of b.sections || []) for (const st of sec.stories || []) {
        if (st.withdrawn) continue;
        const titles = [...new Set([st.original, st.headline, ...(st.framing?.versions || []).map(v => v.title)].filter(Boolean))];
        if (titles.length) breakingOnOffer.push(titles);
      }
    }
  }
  const dfWide = breakingOnOffer.length ? documentFrequency(history.map(h => h.title).filter(Boolean)) : null;

  /* The trends that may give a story a place (lib/trends.mjs,
     liftingTrends) — not for a breaking story, which is one story offered
     for being now, whatever is trending. */
  const lifting = trendsRead && !breaking ? liftingTrends(await trendsRead) : [];
  if (lifting.length) log(`trending: ${lifting.length} of what India is talking about may give a story a place`);
  /* …and a trend no newsroom read this hour has a headline about is asked
     of the news itself (lib/trends.mjs, trendsToSearch): its reports join
     the hour's, and are weighed like them. Never from fixtures, never when
     looking for the owner's own story, never able to stop the build. */
  if (lifting.length && !finding && !FLAG('fixtures') && !FLAG('no-trend-search')) {
    const asked = trendsToSearch(lifting, items);
    if (asked.length) {
      const got = await loadFromNetwork(asked.map(trendSearchFeed)).catch(() => ({ items: [], errors: ['the search failed'] }));
      items.push(...got.items);
      log(`trending, asked of the news: ${asked.map(t => t.name).join(', ')} — ${got.items.length} report(s)`);
    }
  }

  const sections = !sectioned ? null
    : desked
      ? selectDesks(items, { history, quota, minSources, maxAgeHours, worldHours,
                             rejected, weights: learned,
                             // What the channel leads with: lib/beat.mjs.
                             beat,
                             // What India is talking about: lib/trends.mjs.
                             trending: lifting.length ? trendingOf(lifting) : null,
                             // The breaking stories already on offer.
                             onOffer: breakingOnOffer, dfWide,
                             // One story per subject across the whole edition —
                             // but not when the owner's own story is looked for:
                             // weighed against a search's few headlines, a word as
                             // common as "BJP" reads as rare and two stories as one
                             // subject. The story is still not put in twice (history).
                             already: adding && !finding ? adding.sections.flatMap(s => s.stories || [])
                               .map(st => st.original || st.headline || st.display).filter(Boolean) : [] })
      : selectSections(items, { history, count, perSection, minSources, maxAgeHours,
                                rejected, weights: learned });
  let chosen = sections
    // The lead desk's stories, or Top's in the old shape.
    ? ((sections.find(s => s.id === 'top') || sections[0])?.clusters || [])
    : (() => {
        rankEligible(items, { now: Date.now(), maxAgeHours, rejected, weights: learned });
        return selectStories(items, { history, count, minSources, maxAgeHours,
                                      weights: learned });
      })();

  /* Only the owner's story, when that is what is looked for: the one whose
     headlines are about the post (lib/findstory.mjs, storyOfPost). Every
     other story the search turned up is left where it was found. */
  if (finding) {
    const of = c => ({ headline: c.lead.title, titles: (c.items || []).map(i => i.title), c });
    const best = storyOfPost(findText, (sections || []).flatMap(s => s.clusters.map(of)));
    if (!best) {
      await foundOut({ why: whyNotFound(findText, { items, rejected,
        ranked: rankEligible(items, { now: Date.now(), maxAgeHours, worldHours, weights: learned }), history }) });
      log('the post’s story did not clear the bar, or was not found');
      return;
    }
    for (const s of sections) s.clusters = s.clusters.filter(c => c === best.c);
    for (let i = sections.length - 1; i >= 0; i--) if (!sections[i].clusters.length) sections.splice(i, 1);
    log(`the post’s story: ${best.c.lead.title} (${best.c.sources} newsrooms)`);
  }

  /* Breaking, and not already told. Half an hour after "Injured tiger
     escapes from rescue centre near Chennai" was posted, the watch offered
     "Man-eating tiger escapes from rescue centre at Vandalur zoo" as
     breaking: the headline was different enough not to be a repeat, and it
     was the same tiger. A story about what this channel posted or offered
     in the last day is a development, and may be worth a post — but it is
     not breaking, and the day's edition is where it is weighed. */
  if (breaking && chosen.length) {
    const ours = onOurCards(await lately());
    chosen = chosen.filter(c => {
      /* …and about something that has happened. "India-US May Announce
         'Substantial Completion' Of Trade Deal At G20…" was raised as
         breaking at 17:00 on 2026-12-12, every newsroom's headline a "may",
         a "good chance", a "likely?" (lib/select.mjs, aboutWhatMayHappen). */
      const titles = [...new Set([c.lead.title, ...(c.items || []).map(i => i.title)].filter(Boolean))];
      if (aboutWhatMayHappen(titles)) { log(`not breaking — about what may happen: ${c.lead.title}`); return false; }
      if (teamNews(titles)) { log(`not breaking — who is playing and who is not: ${c.lead.title}`); return false; }
      if (wordsOnly(titles)) { log(`not breaking — what one party says of another’s act: ${c.lead.title}`); return false; }
      const again = alreadyTold(c.lead.title, [...history, ...ours], items.map(i => i.title));
      if (again) log(`not breaking — already told as “${again}”`);
      return !again;
    });
  }

  if (breaking && !chosen.length) {
    // The ordinary result. Say so plainly and leave the shortlist alone, so
    // nothing downstream mistakes "nothing broke" for "the run failed".
    log('nothing meets the breaking bar'
      + ` (needs ${minSources} independent newsrooms within ${maxAgeHours}h)`);
    console.log('::notice::no breaking story');
    process.exit(0);
  }

  /* The second thing a post says, after its headline: lib/secondcard.mjs.
     It was a closure here until it had to be asked two things — whose
     article to open, and what to make of it — and tested for both. */
  const secondLine = secondCardFor;

  /* Has this already gone out today, under another headline?
   *
   * A repeat of a posted headline never gets this far. This is the looser
   * case, and it is the evening edition's particular hazard: the morning
   * posted "Five killed in fire at research centre", and by the evening the
   * same event is "Russia says propellant detonation killed five" — not the
   * same words, so not a repeat, and very much the same story. It is not
   * refused, because sometimes it is a real development. It is marked. */
  const dayAgo = Date.now() - 20 * 3600000;
  /* …and what is approved and lined up to go out counts as gone: on
     2026-12-08 "Zelenskiy set to meet 'Trump whisperer' Stubb…" was offered
     at noon while "Zelenskiy to visit Finland…" was waiting for its turn
     at half past, and nothing said they were one story. */
  const linedUp = ((await readJson(join(ROOT, 'data', 'held.json'), { held: [] }))?.held || [])
    .flatMap(e => (e?.posts || []).map(p => ({ title: String(p?.label || '').replace(/ \(reel\)$/, ''), posted: e.heldAt || new Date().toISOString() })))
    .filter(r => r.title);
  const postedToday = [...(await loadHistory(HISTORY))
    .filter(r => r.title && r.posted && Date.parse(r.posted) >= dayAgo), ...linedUp];
  const leads = postedToday.length && sections
    ? rankEligible(items, { now: Date.now(), maxAgeHours, worldHours, weights: learned }).map(c => c.lead.title)
    : [];
  const dfToday = documentFrequency(leads);
  /* Every headline the story's newsrooms gave it is held against what was
     posted, not the leading one alone. "2027 already predicted to be
     world's hottest on record, Met Office warns" was offered at 13:00 on
     2026-12-10 while "Next year seen as Earth's hottest yet, UK weather
     office says" was lined up to post at 13:34: the two leading headlines
     share one word, and the second newsroom's — "2027 to be hottest year
     on record…: UK Met Office" — shares the story. */
  const followsUp = (title, titles = []) => {
    const all = [...new Set([title, ...titles].filter(Boolean))];
    /* …and at least two of the story's own words in common with one of them, whichever test it passes. The app said
       "You already posted this story today" of a Mumbai court and an Assam tribunal, a tanker and a road accident:
       thirteen of the last twenty such warnings were of two different stories (2026-12-23). */
    const hit = postedToday.find(r =>
      (isRepeat(title, [r], 0.45) || sharesSubject(title, r.title, dfToday)
      || oneStoryToldTwice(all, [r.title], dfToday)) && sameWarned(all, r.title));
    return hit ? hit.title : null;
  };

  const articleAt = new Map();
  const toStory = c => {
    const h = makeHeadline(c.lead.title);
    const desk = deskOfCluster(c);
    const second = secondLine(c, h.display);
    return {
      headline: h.headline,
      display: h.display,
      original: c.lead.title,
      truncated: h.truncated,
      lostAttribution: !!h.lostAttribution,
      // …and a headline that asks, or promises to explain, is offered only
      // with the card that answers it (lib/select.mjs, promisesAnAnswer).
      // …and one that names a newsroom as its source is not offered at
      // all: where another newsroom told it without, that one's headline
      // was chosen (lib/select.mjs, bestWording); here none did.
      usable: h.usable && !(promisesAnAnswer(h.display) && !second.summary) && !citesANewsroom(h.display),
      // The label follows the section the story was sorted into, not only
      // the feed it arrived on — they are decided by different rules and
      // had been allowed to disagree.
      category: categoryFor(c.lead.topic, c.lead.title,
        desked ? kickerSection(c.lead.topic, c.lead.title, desk)
               : sectionOf(c.lead.topic, c.lead.title)),
      desk,
      /* How each newsroom told it, and what differs between them.
       *
       * The card carries one outlet's sentence. Which one, and what the
       * others said instead, was thrown away at this line on every story:
       * the owner approved a wording without ever seeing that another
       * outlet attributed the same claim, or gave a different toll, or is
       * owned by the company the story is about. lib/narrative.mjs lays
       * them side by side. Shown to the owner only — nothing published
       * names an outlet. */
      framing: framingOf(c.items || [], c.lead,
        { headline: h.display, summary: second.summary || '', desk }),
      conflicts: (c.conflicts || []).map(x => x.why),
      followsUp: followsUp(c.lead.title, (c.items || []).map(i => i.title)),
      source: sourceLine(c.sourceNames),
      sourceNames: c.sourceNames,
      corroboration: c.sources,
      // Named, but not counted: sites that carried the story rather than
      // reporting it. Hiding them would overstate the attribution; counting
      // them would overstate the corroboration.
      republishers: c.republishers || [],
      // Ownership of the newsrooms behind the story. Stated as fact, never as
      // a verdict: a state broadcaster can be excellent and a reader-funded
      // site careless. It is here so that agreement between outlets with one
      // owner, or one government, is visible as what it is.
      owners: c.owners || [],
      ownerCount: c.ownerCount ?? null,
      countries: c.countries || [],
      fundings: c.fundings || [],
      unknownOwners: c.unknownOwners ?? 0,
      concentration: c.concentration || [],
      // Why the ranking expected a reader to pass this on. A tie-breaker
      // inside the tier, never across one — recorded so the order a post went
      // out in can be argued with rather than only trusted.
      shareReasons: c.shareReasons || [],
      // Given one of the desk's places for what people pass on, rather than
      // on rank alone. Said to the owner beside the story.
      ...(c.sharePick ? { sharePick: true } : {}),
      // On the channel's beat, and whether that is what gave it its place.
      // For the owner's screens only: nothing published says so.
      ...(c.beat?.length ? { beat: c.beat } : {}),
      ...(c.beatPick ? { beatPick: true } : {}),
      // Trending on X or on Google in India, and whether that is what gave
      // it its place. For the owner's screens only: nothing published says
      // so, and nothing published is changed by it.
      ...(c.trending?.length ? { trending: c.trending } : {}),
      ...(c.trendPick ? { trendPick: true } : {}),
      // The clips going round that a newsroom set into its report. For the
      // owner's screens only: nothing published is made from them.
      ...(c.footage?.length ? { footage: c.footage } : {}),
      // Has a reason to be forwarded besides being about India, which on
      // the India desk everything is. What the app marks.
      ...(passedOn(c.shareReasons) ? { passOn: true } : {}),
      link: c.lead.link,
      // The outlet's own opening sentence. The reel's voiceover reads it,
      // and it is the only source of words beyond the headline that this
      // channel is allowed to speak — everything said out loud was published
      // by somebody.
      //
      // Taken from whichever outlet in the cluster published a real one, not
      // from the item whose wording won the headline. That item is very often
      // the aggregator's, which has no standfirst at all — and a story with
      // no second line gets a second card with nothing on it.
      ...second,
      // The picture the feed itself named, carried through so the renderer
      // does not have to fetch a page that may refuse it.
      feedImage: c.lead.feedImage || null,
      /* Every outlet in the cluster, not only the one whose wording won.
         A story carried by Reuters and by Google News can end up led by the
         Google item, whose link is a redirect to an interstitial with no
         picture in it — so the Reuters link, which has one, was never tried.
         Deduplicated and capped, because this is a list of things to fetch. */
      sources: [...new Map((c.items || [])
        .filter(i => i.link)
        .map(i => [i.link, { link: i.link, source: i.source, feedImage: i.feedImage || null,
          // The article's own address, where the link is an aggregator's and
          // the article was found behind it (lib/roundabout.mjs).
          ...(articleAt.get(i.link) ? { article: articleAt.get(i.link) } : {}) }]))
        .values()].slice(0, 4),
      published: c.newest ? new Date(c.newest).toISOString() : null,
      topic: c.lead.topic,
      section: desked ? desk : sectionOf(c.lead.topic, c.lead.title),
      // Where this sits in the hierarchy — lead, significant, notable, minor.
      // On the approval issue so the editorial judgement is visible and can
      // be argued with, rather than being a number nobody can see.
      tier: c.tier,
      score: c.score,
    };
  };

  /* Read the articles — of the stories that were chosen, and only those.
   *
   * Before any story is made, because what the article says is what its
   * second card is made from (lib/secondcard.mjs). A build from fixtures
   * reads fixture pages: it has no network and must come out the same every
   * time. --no-read turns it off, and then every card is what its feed
   * alone gives it. */
  const toRead = sections ? sections.flatMap(s => s.clusters) : chosen;
  let readNote = null;
  if (!FLAG('no-read') && toRead.length) {
    /* A story told only through an aggregator's feeds has only the
       aggregator's address, which is not the article. The article behind
       it is found (lib/roundabout.mjs) — a few, one at a time, and never
       from fixtures, which ask nobody. --no-roundabout turns it off. */
    const find = FLAG('fixtures') || FLAG('no-roundabout') ? null : finder();
    const jobs = toRead.map((c, i) => ({ key: i, tries: whoToRead(c) }));
    const results = await readStories(jobs,
      FLAG('fixtures')
        ? { fetchImpl: await pagesFromFixtures(join(HERE, 'fixtures', 'pages')) }
        // Kept for the run: the photograph is on the same page (lib/pages.mjs).
        : { cacheDir: join(ROOT, 'work', 'pages'), find });
    /* …and the videos set into the other newsrooms' reports of each story,
       not only the one that was read (lib/reading.mjs, clipsOfTheOthers):
       the Reel's clip is in whichever newsroom set it in. After the reading,
       on a budget of its own. --no-more-clips turns it off. */
    if (!FLAG('no-more-clips')) {
      const more = await clipsOfTheOthers(jobs, results, FLAG('fixtures')
        ? { fetchImpl: await pagesFromFixtures(join(HERE, 'fixtures', 'pages')) }
        : { cacheDir: join(ROOT, 'work', 'pages') });
      for (const [k, clips] of more) { const r = results.get(k); if (r) r.clips = [...(r.clips || []), ...clips]; }
      if (more.size) log(`posts set into the other newsrooms' reports: ${[...more.values()].flat().length} more, for ${more.size} stor${more.size === 1 ? 'y' : 'ies'}`);
    }
    toRead.forEach((c, i) => { c.article = results.get(i)?.article || null; });
    /* What was read may show a "report" to be a company's own announcement,
       carried for a fee (lib/voice.mjs, aPaidRelease). If it is the report
       the story's headline came from, the story is not offered; if it is
       another site's, it is only not read from. */
    {
      const same = (x, y) => canonicalSource(x) && canonicalSource(x) === canonicalSource(y);
      const goes = c => {
        if (!aPaidRelease(c.article)) return false;
        if (!same(c.article.source, c.lead?.source)) { c.article = null; return false; }
        rejected.push({ reason: 'marketing, not reporting', title: c.lead.title, source: c.lead.source });
        log(`  ! a paid release, once read — not offered: ${c.lead.title}`);
        return true;
      };
      if (sections) for (const s of sections) s.clusters = s.clusters.filter(c => !goes(c));
      else chosen = chosen.filter(c => !goes(c));
    }
    // Where each was found, for the picture, which is on the same page.
    for (const r of results.values()) for (const [from, to] of r?.found || []) articleAt.set(from, to);
    if (find) log(`\nthe article behind an aggregator’s address: ${articleAt.size} found, ${find.count()} asked about`);
    /* The clips that are going round, where a newsroom has set one into its
       report (lib/footage.mjs) — and, of a post on X, whether it holds a
       video (lib/embed.mjs). For the owner's screens only. A build from
       fixtures asks nobody; one that is not answered says nothing. */
    {
      const until = Date.now() + 30_000;
      const withClips = toRead.map((c, i) => [c, results.get(i)?.clips || []]).filter(([, clips]) => clips.length);
      await Promise.all(withClips.map(async ([c, clips]) => {
        try {
          c.footage = FLAG('fixtures')
            ? await footageOf(clips, { until: 0 })
            : await footageOf(clips, { until });
        } catch { c.footage = []; }
      }));
      const found = toRead.filter(c => c.footage?.length);
      if (found.length) log(`footage: ${found.length} stor${found.length === 1 ? 'y has' : 'ies have'} a post set into an article, ${found.filter(c => c.footage.some(f => f.video)).length} with a video`);
    }
    const report = readingReport(results);
    log(`\nread the article for ${report.read} of ${report.stories} stories`);
    for (const r of report.reasons) log(`  ! not read: ${r}`);
    readNote = `the article was read for ${report.read} of ${report.stories} stories`
      + (report.reasons.length ? ` (not read: ${report.reasons.slice(0, 4).join('; ')})` : '');
  }

  /* Nothing under the headline is not offered.
   *
   * A post is a headline card and a card that says more. Where no feed
   * carried a line and no article would open, the post was the headline and
   * the closing card — and the owner pressed "No details" on two of those in
   * one morning (2026-12-11): one newsroom's page refused the request, the
   * agency's was not a page that says it is an article, and asking again
   * got the same answer. Forty-nine of 338 stories had been offered so. The
   * owner had said it twice before in words. A breaking story is the one
   * exception: it is one story, offered for being now. */
  if (!breaking) {
    // …nor one whose only line is another newsroom's headline (nothingUnder).
    const bare = c => nothingUnder(secondLine(c, makeHeadline(c.lead.title).display));
    const goes = c => {
      if (!bare(c)) return false;
      rejected.push({ reason: 'nothing to put under the headline', title: c.lead.title, source: c.lead.source });
      log(`  ! nothing to put under the headline — not offered: ${c.lead.title}`);
      return true;
    };
    if (sections) {
      for (const s of sections) s.clusters = s.clusters.filter(c => !goes(c));
      // A desk left with nothing is not a desk: an edition with an empty
      // section is not fit to offer (lib/edition.mjs, validate).
      for (let i = sections.length - 1; i >= 0; i--) if (!sections[i].clusters.length) sections.splice(i, 1);
    } else chosen = chosen.filter(c => !goes(c));
  }

  /* Every cluster is turned into a story once, and every story that is
     offered is in `stories` — on two desks that is both of them. It used to
     be Top's three only, so the log printed three of fifteen and only those
     three were remembered as offered. */
  const built = sections
    ? sections.map(s => ({ id: s.id, label: s.label, stories: s.clusters.map(toStory) }))
    : null;
  const stories = built && desked ? built.flatMap(s => s.stories)
    : built ? (built.find(s => s.id === 'top') || built[0]).stories
    : chosen.map(toStory);
  /* Said where the run's summary is read, because it is the one number that
     says whether reading the articles is doing anything. */
  if (readNote) {
    const said = stories.filter(st => st.summary).length;
    const more = stories.filter(st => (st.details || []).length > 1).length;
    console.log(`::notice::${readNote}; ${said} of ${stories.length} have a second card, ${more} with more than one line on it`);
  }
  /* What is trending, of what is offered — and which were given a place for
     it. Said where the run is read, so a trial can be compared. */
  {
    const hot = stories.filter(st => st.trending?.length);
    if (hot.length) {
      log(`\ntrending: ${hot.length} offered stor${hot.length === 1 ? 'y is' : 'ies are'} what India is talking about, `
        + `${hot.filter(st => st.trendPick).length} given a place for it`);
      for (const st of hot) log(`  ${st.trendPick ? '↑' : '·'} ${st.display || st.headline} — ${st.trending.map(t => `${t.name} (${t.on})`).join(', ')}`);
    }
    // …and each trend that may lift and is not on offer, and why not.
    if (lifting.length) {
      const missed = whyNotOffered(lifting, { stories, rejected,
        ranked: rankEligible(items, { now: Date.now(), maxAgeHours, worldHours, weights: learned }) });
      if (missed.length) log(`trending, not offered: ${missed.length}`);
      for (const m of missed) log(`  ✗ ${m.name} (${m.on}) — ${m.why}${m.title ? `: ${m.title.slice(0, 90)}` : ''}`);
    }
  }

  /* The rejection log. Counts alone would only say the filters are busy; the
     titles are the point, because that is how a rule that is wrong becomes
     visible. A bounded sample per rule keeps it readable and small. */
  const byRule = {};
  for (const r of rejected) {
    const b = byRule[r.reason] || (byRule[r.reason] = { count: 0, samples: [] });
    b.count++;
    if (b.samples.length < SAMPLES_PER_RULE)
      b.samples.push({ title: r.title, source: r.source });
  }
  const publishedCount = sections
    ? sections.reduce((n, s) => n + s.clusters.length, 0)
    : stories.length;

  /* A day on which nothing cleared the bar is a real outcome, not a fault.
   *
   * The editorial rules refuse most of what the feeds carry, and on a thin
   * day — or after a rule is tightened — they can refuse all of it. This
   * used to write an edition with no sections in it, exit 0, and leave the
   * render to die on it one second later with "nothing rendered". The run
   * then looked like a crash and opened a failure issue, which is exactly
   * the opposite of what happened: the filters worked and there was nothing
   * worth publishing.
   *
   * So it says so, writes no edition, and tells the workflow to stop here. */
  const usable = sections
    ? sections.filter(sec => sec.clusters.length).length
    : stories.length;
  if (!usable && finding) {
    await foundOut({ why: 'the newsrooms’ reports of it gave nothing to put under the headline' });
    log('nothing to put under the headline');
    return;
  }
  if (!usable) {
    log(`\nnothing cleared the bar today: ${items.length} read, `
      + `${rejected.length} refused by the editorial rules, none published.`);
    log('No edition written. This is not a failure — it is the filters doing their job.');
    await writeTrends(trendsKept, items, [], { log });
    if (process.env.GITHUB_OUTPUT)
      await (await import('node:fs/promises'))
        .appendFile(process.env.GITHUB_OUTPUT, 'empty=yes\n');
    return;
  }

  if (adding) {
    // Added on the end; the edition keeps its id, its issue and every post
    // it already had. lib/edition.mjs does the adding.
    const out = topUp(adding, built || []);
    await save(ROOT, out.edition);
    if (!FLAG('fixtures') && !FLAG('no-record')) {
      await recordPosted(OFFERED, offeredTitles(stories).map(title => ({
        title, offeredAt: new Date().toISOString(),
      })));
    }
    if (finding) {
      const st = stories[0];
      await foundOut({ headline: st.display || st.headline, desk: st.desk || st.section, edition: out.edition.id,
        newsrooms: st.corroboration, sources: st.sourceNames || [] });
    }
    if (process.env.GITHUB_OUTPUT && !finding)
      await (await import('node:fs/promises')).appendFile(process.env.GITHUB_OUTPUT, 'topup=yes\n');
    await writeTrends(trendsKept, items, [out.edition.id], { log });
    log(`\nadded ${out.added} to ${out.edition.id}:`);
    for (const s of stories) log(`  {${s.desk || s.section}} [${s.tier}] [${s.corroboration}] ${s.headline}`);
    return;
  }

  const edition = create({
    // The morning's edition is the day; the evening's is the day with
    // "-evening" after it, so the second never lands on the first.
    id: breaking ? idFor({ kind: 'breaking' }) : regularId({ slot }),
    kind: breaking ? 'breaking' : 'daily',
    slot,
    pool: items.length,
    feedErrors: errors,
    // What the posts that went out taught the ranking, in one line, so the
    // approval issue can say it rather than leaving it in a file.
    learned: learnedNote,
    feeds: counts,
    sections: built
      ? built
      // A breaking story is one story, and it still belongs to a section —
      // it is world news or India news like any other.
      : [{ id: stories[0]?.section || 'top',
           label: stories[0]?.section ? stories[0].section.toUpperCase() : 'TOP STORIES',
           stories }],
    refusals: {
      read: items.length,
      published: publishedCount,
      refused: rejected.length,
      // Read from the feeds, not refused by a rule, but not chosen either:
      // out-ranked, capped, or already seen. Not a concern in the way a
      // refusal is, but the arithmetic should add up.
      consideredNotChosen: Math.max(0, items.length - rejected.length - publishedCount),
      byRule: Object.fromEntries(
        Object.entries(byRule).sort((a, b) => b[1].count - a[1].count)),
    },
  });
  const dir = await save(ROOT, edition);

  // Remember what was offered, so the next run does not offer it again.
  // Never from fixtures: the sample build runs repeatedly, and a second run
  // that suppressed its own fixtures as "already offered" would render
  // nothing and fail CI for a reason that has nothing to do with the code.
  /* --no-record is for measuring, not publishing.
   *
   * Every run remembers what it offered so the next one does not offer it
   * again for 36 hours. That is right for a channel and wrong for testing: I
   * triggered eight runs in an afternoon to measure picture coverage and
   * suppressed twenty-nine stories doing it, until a run found nothing left
   * and the day looked empty when it was only used up. */
  if (!FLAG('fixtures') && !FLAG('no-record')) {
    await recordPosted(OFFERED, offeredTitles(stories).map(title => ({
      title, offeredAt: new Date().toISOString(),
    })));
  }

  log(`\nshortlist (${stories.length}):`);
  for (const s of stories) {
    log(`  ${desked ? `{${s.desk}} ` : ''}[${s.tier}] [${s.corroboration} source${s.corroboration > 1 ? 's' : ''}] ${s.headline}`);
    log(`     ${s.source}${s.truncated ? '  (shortened)' : ''}${s.usable ? '' : '  !! too short to use'}`);
    if (s.ownerCount != null) {
      // Say how many outlets have a recorded owner. "2 newsrooms, 1 owner"
      // read as though they shared one, when in fact only one of the two was
      // in the register at all — a different and much weaker statement.
      const unknown = s.unknownOwners || 0;
      log(`     ${s.ownerCount} owner${s.ownerCount === 1 ? '' : 's'} recorded`
        + `${unknown ? ` (${unknown} outlet${unknown === 1 ? '' : 's'} not in the register)` : ''}`
        + `${s.countries.length ? ' · ' + s.countries.join('/') : ''}`
        + `${s.fundings.length ? ' · ' + s.fundings.join(', ') : ''}`);
    }
    for (const w of s.concentration || []) log(`     !! ${w}`);
    // How it was told: what differs between the outlets' own wordings.
    for (const w of s.framing?.notes || []) log(`     ?? ${w}`);
    if (s.followsUp) log(`     ?? already posted today as: ${s.followsUp}`);
  }
  log(`\nrefused ${rejected.length} of ${items.length} by the editorial rules:`);
  for (const [rule, b] of Object.entries(byRule).sort((a, b) => b[1].count - a[1].count)) {
    log(`  ${String(b.count).padStart(4)}  ${rule}`);
    // One example each, so an obviously wrong refusal is visible in the log
    // itself rather than only in the file.
    if (b.samples[0]) log(`        e.g. ${b.samples[0].title.slice(0, 72)}`);
  }
  await writeTrends(trendsKept, items, [edition.id], { log });
  log(`\n${slot ? slot + ' ' : ''}edition ${edition.id} written to ${dir}`);
}

/* data/trends.json: each trend on X and each search on Google in India,
   and whether it is on offer (in the editions the owner's app shows, or the
   one just built), reported by the newsrooms read but not offered, or not
   reported by any of them. It is the owner's to look at. Nothing in it is
   offered; a trend may only give a story that cleared every bar a place
   (lib/trends.mjs, liftingTrends), and that is said on the story. */
/* It is handed the build's `log`: on 2026-12-12 it reached for one of its
   own, which is defined inside main(), and every build from 02:30 failed
   after choosing its stories — "log is not defined" — while the tests,
   which build from fixtures and so never read trends, passed. Nothing in it
   may throw: a failure is said and the build goes on. */
export async function writeTrends(trendsRead, items, extra = [], { log = console.log, root = ROOT } = {}) {
  if (!trendsRead) return;
  const say = (...a) => { try { log(...a); } catch { /* saying it must not fail the build either */ } };
  try {
    const got = await trendsRead;
    const today = await readJson(join(root, 'data/today.json'), {});
    const ids = new Set([today.regular?.id, ...(today.breaking || []).map(b => b.id), ...extra].filter(Boolean));
    const offered = [];
    for (const id of ids) {
      let e; try { e = await load(root, id); } catch { continue; }
      for (const sec of e?.sections || []) (sec.stories || []).forEach((st, i) => {
        if (st.withdrawn) return;
        offered.push({ edition: id, post: `${sec.id}-${i + 1}`, headline: st.headline || st.title || '',
                       titles: (st.framing?.versions || []).map(v => v.title).filter(Boolean) });
      });
    }
    const x = matchTrends(got.x || [], { items, offered });
    const google = matchTrends(got.google || [], { items, offered });
    await writeJson(join(root, 'data/trends.json'), { at: new Date().toISOString(), errors: got.errors || [], x, google });
    const n = st => [...x, ...google].filter(t => t.state === st).length;
    say(`\ntrends: ${x.length} on X, ${google.length} on Google — ${n('on offer')} on offer, `
      + `${n('reported')} reported but not offered, ${n('not reported')} reported by no newsroom read`
      + `${(got.errors || []).length ? ` (${got.errors.join('; ')})` : ''}`);
  } catch (e) {
    say(`  ! trends were not written: ${e.message}`);
  }
}

// Only when run as a stage: the tests import alreadyTold from here.
if (process.argv[1] && basename(process.argv[1]) === 'shortlist.mjs')
  main().catch(err => { console.error('shortlist failed:', err.message); process.exit(1); });
