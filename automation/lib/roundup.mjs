/* The round-up — the day's headlines, once more, as Stories.
 *
 * Through the day the channel posts a story at a time. In the evening it
 * says the day again, whole, and it says it in Instagram Stories: a cover,
 * eight frames with a headline each, and a frame that asks for the one thing
 * a story can be asked for — to be sent to somebody who was not looking at
 * their phone today. And the same headlines as a video, thirty seconds of
 * type that moves, which goes out as a story too.
 *
 * STORIES, NOT THE FEED, AND NOT A REEL. This was first built as a post and
 * a Reel, and the owner's objection to that was the right one: a Reel is
 * shown to strangers for days and weeks after it is made, and one that says
 * "today" is still saying it next Thursday, to somebody who has never seen
 * the account, about news that is a week old. A story is gone in a day. The
 * day's headlines have a day's life, so they go where things have one.
 *
 * Three things about it are decided here and nowhere else.
 *
 * WHAT IS IN IT. What the owner posted today comes first, most important
 * first: a round-up says the channel's day again, and the channel's day is
 * what the owner chose to put out. Only if that is fewer than eight is it
 * filled from the stories that were offered and not posted, by importance.
 * No desk takes it over — four from India at most, three from abroad, two
 * from any other — unless there is nothing else to fill it with.
 *
 * WHAT IS ON IT. Stories that were read: the headline and the line we wrote
 * for each when we read it (an outlet's own, where there is none of ours).
 * Nothing is written for the round-up; nothing in it names an outlet; and there is no photograph on any
 * frame. It is the channel's own page of type from first to last.
 *
 * WHEN. It is made at half past seven in the evening in India, when most of
 * the day's news is in and the hours people are on their phones are ahead.
 * It is not made after a quarter to ten, and it is never put out on another
 * day: a frame that says "today" is not tomorrow's.
 *
 * Pure. Editions and the record in; stories, frame specs, texts and a
 * timeline out. automation/roundup.mjs does the drawing.
 */

import { secondLineOf } from './compose.mjs';
import { toldAlready } from './select.mjs';
import { waitsFor } from './auto.mjs';

const IST_MINUTES = 330;
const pad = n => String(n).padStart(2, '0');

export const ROUNDUP = {
  build: 19 * 60 + 30,       // made at 19:30, India
  until: 21 * 60 + 45,       // and not after 21:45
  stories: 8,                // a cover, eight headlines, a closing frame: ten
  video: 5,                  // the first five, in the video
  least: 5,                  // fewer than this is not a round-up
  seconds: 30,
  fps: 30,
};
/* How many one desk may have before the others have had their turn. */
export const DESK_MOST = { india: 5, world: 3 };
/* And the order they are chosen and shown in: India first, then the world. */
export const DESK_ORDER = ['india', 'world'];
export const OTHER_DESK_MOST = 1;
export const RETRY_MINUTES = 45;

export const SECTION = 'roundup';
export const FRAMES = 'roundup-stories';      // the frames, tapped through
export const VIDEO = 'roundup-video';         // the same headlines, moving
/* Where both go. Not the feed: see the top of this file. */
export const SURFACE = 'story';

/* The day and the minutes after midnight, in India. */
export function indiaDay(at = new Date()) {
  const d = at instanceof Date ? at : new Date(at);
  const local = new Date(d.getTime() + IST_MINUTES * 60000);
  return {
    day: `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`,
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

export const roundupId = day => `${day}-roundup`;
export const dayOfRoundup = id =>
  (String(id || '').match(/^(\d{4}-\d{2}-\d{2})-roundup$/) || [])[1] || null;

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];

/* "Saturday 5 December" — written out rather than left to a locale, so the
   card says the same thing whatever machine drew it. */
export function dateWords(day) {
  const d = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return String(day || '');
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/* ── Is one due ───────────────────────────────────────────────────
 *
 * Asked by whatever has just woken, the same way an edition is: the
 * schedule is not a clock, so nothing trusts the hour it was started at.
 * `have` is the ids of the editions that exist.
 */
export function roundupDue(at = new Date(), have = []) {
  const { day, minutes } = indiaDay(at);
  if (minutes < ROUNDUP.build || minutes >= ROUNDUP.until) return null;
  const id = roundupId(day);
  if ((have || []).includes(id)) return null;
  const since = new Date(Date.parse(`${day}T00:00:00Z`) + (ROUNDUP.build - IST_MINUTES) * 60000);
  return { id, day, since };
}

/* Should the builder be started? Not while one is running, and not again
   within three quarters of an hour of one that was tried: a day with too
   little in it to round up leaves the round-up still due. `runs` is the
   round-up builder's recent runs. */
export function roundupCatchUp({ at = new Date(), have = [], runs = [] } = {}) {
  const now = (at instanceof Date ? at : new Date(at)).getTime();
  const d = roundupDue(now, have);
  if (!d) return { start: false, why: 'no round-up is due' };
  const mine = (runs || []).filter(r => Date.parse(r.created) >= d.since.getTime());
  if (mine.some(r => r.status && r.status !== 'completed'))
    return { start: false, why: 'the round-up is due, and it is already being made' };
  if (mine.some(r => r.conclusion !== 'cancelled' && r.conclusion !== 'skipped'
      && now - Date.parse(r.created) < RETRY_MINUTES * 60000))
    return { start: false, why: 'the round-up is due, but it was tried within the last three quarters of an hour' };
  return { start: true, id: d.id, why: `the round-up for ${d.day} is due` };
}

/* ── What is in it ────────────────────────────────────────────── */

const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* Every story the day's editions hold, once each, with whether it went out. */
function poolOf(editions, ledgerRows) {
  const rows = ledgerRows || [];
  // A Reel is the story gone out as much as its cards are: of the fourteen posted on 2026-12-24 none was counted, every one a Reel, and "the day" had none of them in it.
  const called = r => norm(String(r.title || '').replace(/\s*\(reel\)$/i, ''));
  const wentOut = (ed, post, st, headline) => rows.some(r => r.section !== SECTION && (
    (r.edition && post && r.edition === ed.id && (r.post === post.id || r.of === post.id))
    || (st.link && r.link === st.link)
    || (r.title && [st.original, headline].filter(Boolean).some(h => norm(h) === called(r)))));

  const seen = new Set(), links = new Set(), pool = [];
  // A story in two of the day's lists is taken from the one where it was read, with our headline and our line on it.
  const read = st => !!String(st?.ours || '').trim();
  for (const [ed, only] of [...(editions || []).map(e => [e, true]), ...(editions || []).map(e => [e, false])]) {
    // A correction is owed to a reader, not part of the day's news, and a
    // round-up is not made out of a round-up.
    if (!ed || ed.kind === 'correction' || ed.kind === 'roundup') continue;
    for (const sec of ed.sections || []) {
      for (const st of sec.stories || []) {
        if (!st || st.usable === false || st.kind === 'correction' || st.withdrawn || read(st) !== only) continue;
        const headline = String(st.display || st.headline || '').trim();
        if (!headline) continue;
        const key = norm(headline);
        if (seen.has(key) || (st.link && links.has(st.link))) continue;
        seen.add(key);
        if (st.link) links.add(st.link);
        const post = (sec.posts || []).find(p => p.kind === 'carousel' && p.story === headline) || null;
        // Its count has moved on since it was told: what it says now, for the round-up only (roundup.mjs --since).
        const said = st.since?.say || headline;
        pool.push({
          headline: said, display: said, since: !!st.since,
          original: st.original || headline,
          category: String(st.category || sec.label || 'NEWS').toUpperCase(),
          desk: st.desk || sec.id || 'news',
          score: Number(st.score) || 0,
          link: st.link || null,
          source: st.source || '',
          sourceNames: st.sourceNames || [],
          corroboration: st.corroboration ?? 1,
          published: st.published || null,
          followsUp: st.followsUp || null,
          // Ours; or the line an outlet published about it, already checked: it
          // does not name an outlet and does not only say the headline again.
          line: String(st.since?.line || st.ours || '').trim() || secondLineOf(st) || '', read: only,
          posted: wentOut(ed, post, st, headline),
          from: { edition: ed.id, post: post ? post.id : null },
        });
      }
    }
  }
  /* A second post about something already in the day is the same story
     again. The first telling is the one the round-up keeps. */
  const told = new Set(pool.flatMap(s => [norm(s.headline), norm(s.original)]));
  return pool.filter(s => !(s.followsUp && told.has(norm(s.followsUp))));
}

const byWeight = (a, b) => (b.score - a.score)
  || (Date.parse(b.published || 0) - Date.parse(a.published || 0))
  || a.headline.localeCompare(b.headline);

/* Choose the round-up.
 *
 *   editions    the day's editions — morning, midday, evening, and whatever
 *               broke — as they stand
 *   ledgerRows  the record of what went out
 *
 * Returns { stories, pool, posted }: the stories in the order they are
 * shown, how many there were to choose from, and how many of those chosen
 * the owner had posted. Fewer than ROUNDUP.least and `stories` is empty:
 * there is no round-up of a day with nothing in it.
 */
/* Half the day's stories, at most, are of the dead: seven of the eight on 2026-12-24 were, on a day that had a record seventeen
   sixes, the first woman in a cricket job and a town's lottery in it. More only where there is nothing else to show. */
export const HARD_MOST = 4, HARD_DESK = 2;
/* Of what went out already, five: the other three are the day's biggest that did not, or nobody who follows the channel learns anything from it. */
export const POSTED_MOST = 5;
export const isHard = s => waitsFor({ headline: s?.headline }).some(w => w.what === 'a death or somebody hurt');
/* A count that goes on: Peru's dead were "54" in the evening's round-up when they had been 61 since the morning. Left out once the news is
   this old, unless somebody has looked it up and said what it is now. */
export const COUNT_STANDS_HOURS = 8;
export const countOld = (s, at) => !s?.since && /\d/.test(s?.headline || '') && /\b(?:at least|rises?|rose|climbs?|toll|so far|still missing|missing|feared)\b/i.test(s?.headline || '') && isHard(s)
  && Number.isFinite(Date.parse(s?.published || '')) && at - Date.parse(s.published) > COUNT_STANDS_HOURS * 3600000;
export const OLDEST_HOURS = 30;          // before the day begins: yesterday's news read this morning is in
export const POSTED_HOURS = 72;          // and what we posted, three days': a lottery drawn on Tuesday, told on Thursday
export function pick({ editions = [], ledgerRows = [], max = ROUNDUP.stories, least = ROUNDUP.least, day = null, at = null } = {}) {
  /* Of the day: “Today in 8 stories” had one of a week before in it, a Reel the
     owner made of it and posted that morning (2026-12-22, the Chhattisgarh Assembly). */
  const from = s => (day ? Date.parse(`${day}T00:00:00Z`) - (s.posted ? POSTED_HOURS : OLDEST_HOURS) * 3600000 : -Infinity);
  const all = poolOf(editions, ledgerRows).filter(s => !s.published || !(Date.parse(s.published) < from(s)));
  /* Read, or posted: of the eight on 2026-12-23 one was one side's count of another country's dead, under a newsroom's
     headline in capitals, from a morning list nobody had got to. Unread ones only where there is no round-up without. */
  const known = all.filter(s => (s.read || s.posted) && !(at && countOld(s, at))), pool = known.length >= least ? known : all;
  const ranked = [
    ...pool.filter(s => s.posted).sort(byWeight),
    ...pool.filter(s => !s.posted).sort(byWeight),
  ];
  const chosen = [], perDesk = {};
  /* One frame a story. The first round-up nobody started by hand gave two
     of its eight to one execution — "Hegseth calls Fort Hood execution by
     firing squad 'justice'" and "US military executes Fort Hood attacker by
     firing squad" — because two headlines are two stories to a list that
     only knows identical ones. Asked the way the desks are asked. */
  const again = s => toldAlready(s.headline, chosen.flatMap(c => [{ title: c.headline }, { title: c.original }]));
  const take = (from, capped = true, gently = true, upTo = max) => {
    for (const s of from) {
      if (chosen.length >= Math.min(max, upTo)) break;
      if (chosen.includes(s) || again(s)) continue;
      if (gently && isHard(s) && (chosen.filter(isHard).length >= HARD_MOST || chosen.filter(c => c.desk === s.desk && isHard(c)).length >= HARD_DESK)) continue;
      const most = DESK_MOST[s.desk] ?? OTHER_DESK_MOST;
      if (capped && (perDesk[s.desk] || 0) >= most) continue;
      chosen.push(s);
      perDesk[s.desk] = (perDesk[s.desk] || 0) + 1;
    }
  };
  /* What the owner posted first, whatever desk it is on: the round-up is
     the channel's day. Then India's places, then the world's — the channel
     is for India first, and the first unattended round-up opened on three
     stories from abroad — and then a place for any other desk. */
  /* …after one of it that is neither India's nor the world's news, where one went out and nobody died in it: "a place for any
     other desk" had been promised since the first, and India's seven and the world's one left none. The eight of 2026-12-26
     had no LeBron in them, posted at six. It is shown last, so the day does not end on its dead. */
  take(ranked.filter(s => s.posted && !DESK_ORDER.includes(s.desk) && !isHard(s)), true, true, 1);
  take(ranked.filter(s => s.posted), true, true, POSTED_MOST + chosen.length);
  // (One place kept for the world's biggest: a bomb at a funeral that killed 27 had none.)
  for (const desk of DESK_ORDER) take(ranked.filter(s => s.desk === desk && !s.posted), true, true, desk === 'india' ? max - 1 : max);
  take(ranked.filter(s => !s.posted));     // (filled with what nobody has seen before what they have)
  take(ranked);
  // The day was all one desk's: better eight of those than five of anything.
  take(ranked, false);
  take(ranked, false, false);
  if (chosen.length < least) return { stories: [], pool: pool.length, posted: 0 };
  // Shown India first, then the world, then the rest — each most important
  // first, whichever way it got in.
  const place = s => { const at = DESK_ORDER.indexOf(s.desk); return at < 0 ? DESK_ORDER.length : at; };
  const stories = chosen.sort((a, b) => place(a) - place(b) || byWeight(a, b)).map(({ followsUp, read, since, ...s }) => s);
  return { stories, pool: pool.length, posted: stories.filter(s => s.posted).length };
}

/* ── What is on it ────────────────────────────────────────────── */

const THAT_WAS = 'That was today.';
const SEND = 'Send it on.';
export const ASK = 'Know someone who missed the news today? Send them this.';
export const PROMISE = 'The day\u2019s news, hour by hour';

/* The frames, in the order they are tapped through: the cover, a frame a
   story, and the frame that asks. Tall — the shape of a story — and each
   with a description, which Instagram has nowhere to put on a story and
   which is kept beside the frames all the same: it is what the frame says,
   written down, for whoever needs the text of it. */
export function cardSpecs(stories, { day, theme = 'paper', ratio = '9:16', handle = '@dailyvolex' } = {}) {
  const date = dateWords(day);
  const n = stories.length, of = n + 2;
  const first = stories.slice(0, 3).map(s => s.headline);
  const base = { auto: '1', theme, ratio, handle };
  // A post is swiped and says where you are in it; a story is tapped, and
  // Instagram draws its own row of bars to say how far through you are.
  const feed = ratio !== '9:16';

  const cover = {
    kind: 'cover',
    params: { ...base, layout: 'rucover', date, count: String(n), ruitem: first,
              hint: feed ? 'SWIPE \u2192' : 'TAP \u2192' },
    alt: `The cover of a round-up from ${handle} for ${date}. It reads: Today in ${n} stories.`
      + ` The first ${first.length === 1 ? 'is' : `${first.length} are`}: ${first.map(h => `“${h}”`).join('; ')}.`,
  };
  const cards = stories.map((s, i) => ({
    kind: 'story',
    params: { ...base, layout: 'rustory', n: String(i + 1), ...(feed ? { page: `${i + 2}/${of}` } : {}),
              category: s.category, headline: s.headline, ...(s.line ? { detail: s.line } : {}) },
    alt: `Frame ${i + 2} of ${of}. Story ${i + 1}, ${s.category}: “${s.headline}”`
      + (s.line ? ` Underneath: “${s.line}”` : ''),
  }));
  const close = {
    kind: 'closing',
    params: { ...base, layout: 'ruclose', kicker: date, save: THAT_WAS, send: SEND, share: ASK, promise: PROMISE },
    alt: `The closing frame. It reads: ${THAT_WAS} ${SEND} ${ASK} Follow ${handle} — ${PROMISE.toLowerCase()}.`,
  };
  return [cover, ...cards, close];
}

/* ── The video ────────────────────────────────────────────────────
 *
 * Thirty seconds, and it says so on its first frame, so the length is a
 * promise and the timing is arithmetic rather than taste: a title, the
 * stories, and the ask. Each story is held for as long as its headline
 * takes to read — longer for a long one, never under three and a half
 * seconds — and the lengths are worked out here, where they can be checked,
 * and handed to the page that draws them.
 */
/* Which five. They were the first five of the eight, and the eight are now
   India's and then the world's — so the first five were India's five, and
   the day in thirty seconds had nothing in it from anywhere else. India's
   three and the world's two, in the order the frames have them; whatever
   is next where either is short. */
export const VIDEO_MOST = { india: 3, world: 2 };
export function forVideo(stories) {
  const all = stories || [];
  const max = ROUNDUP.video;
  if (all.length <= max) return all.slice();
  const picked = new Set(), per = {};
  for (const s of all) {
    const most = VIDEO_MOST[s.desk];
    if (!most || picked.size >= max || (per[s.desk] || 0) >= most) continue;
    picked.add(s);
    per[s.desk] = (per[s.desk] || 0) + 1;
  }
  for (const s of all) { if (picked.size >= max) break; picked.add(s); }
  return all.filter(s => picked.has(s));
}

const words = t => String(t || '').trim().split(/\s+/).filter(Boolean).length;
const round1 = n => Math.round(n * 10) / 10;

export function timeline(stories, { seconds = ROUNDUP.seconds, intro = 1.8, outro = 3.4, least = 3.5 } = {}) {
  const list = forVideo(stories);
  const body = seconds - intro - outro;
  if (!list.length || body <= 0) return { seconds, intro, outro, cuts: [] };
  const floor = Math.min(least, body / list.length);
  // Weighted by length, within reason: nobody reads a six-word headline in
  // one second or needs nine for a long one.
  const weight = list.map(s => Math.min(22, Math.max(7, words(s.headline))));
  const spare = body - floor * list.length;
  const total = weight.reduce((a, b) => a + b, 0);
  const each = weight.map(w => floor + spare * w / total);
  const cuts = [round1(intro)];
  let t = intro;
  for (const d of each) { t += d; cuts.push(round1(t)); }
  cuts[cuts.length - 1] = round1(seconds - outro);      // exact, whatever the rounding did
  return { seconds, intro, outro, cuts };
}

/* What the page is asked to draw for the video. */
/* The round-up's video is a Reel, and a Reel is in the channel's signature;
   its frames as Stories are a post, and a post is on paper (the owner,
   2026-12-14: "i only need reels in that way the norml post was fine the
   other way"). */
export function videoSpec(stories, { day, theme = 'sweep', handle = '@dailyvolex', seconds = ROUNDUP.seconds } = {}) {
  const list = forVideo(stories);
  const tl = timeline(list, { seconds });
  return {
    kind: 'video',
    stories: list,
    timeline: tl,
    params: {
      auto: '1', layout: 'rureel', theme, ratio: '9:16', handle, as: SURFACE,
      // The Reels' full-screen look (the owner, 2026-12-13).
      look: 'full',
      date: dateWords(day), seconds: String(seconds), cuts: tl.cuts.join(','),
      // The label and the headline, kept apart by a character no headline has.
      ruitem: list.map(s => `${s.category}\u001f${s.headline}`),
      share: ASK, promise: PROMISE,
    },
  };
}

/* ── The words of it ──────────────────────────────────────────────
 *
 * A story has no caption: Instagram gives it nowhere to put one. What is
 * kept here is the text of the round-up — every headline, in full, in
 * order — beside the frames. It is what the owner's screen copies when the
 * round-up is posted by hand, and it is the record of what the frames said
 * after the story itself has gone, which is a day later.
 */
export function captions(stories, { day } = {}) {
  const date = dateWords(day);
  const list = arr => arr.map((s, i) => `${i + 1}. ${s.headline}`).join('\n');
  const top = forVideo(stories);
  return {
    cards: [`Today in ${stories.length} stories — ${date}.`, '', list(stories)].join('\n'),
    video: [`Today in ${ROUNDUP.seconds} seconds — ${date}.`, '', list(top)].join('\n'),
  };
}

/* What each of the two posts is called — on the issue, in the record, and
   on the owner's screen. */
export function titles(stories, { day } = {}) {
  const date = dateWords(day);
  return {
    cards: `Today in ${stories.length} stories — ${date}`,
    video: `Today in ${ROUNDUP.seconds} seconds — ${date}`,
  };
}
