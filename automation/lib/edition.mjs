/* The edition — one day's decisions, in one declared shape, in one directory.
 *
 * Everything the channel decided about a day lives here: which sections there
 * are, which stories are in them, and per story the tier, who corroborated it
 * and who owns them, the photograph and its licence, the layout, the figure
 * on a stat card, the backdrop, the description for a blind reader. Plus what
 * was refused and why.
 *
 * It replaces data/shortlist.json. Six stages used to write that one file in
 * turn, nobody had declared what was in it, and two of them could disagree
 * about a field name with nothing to say so until something wrong went out
 * under the channel's name.
 *
 * Each edition gets its own directory — data/editions/2026-10-20/ — and
 * nothing ever writes into a directory that is not today's. The breaking
 * watch runs every fifteen minutes; under the old layout it rewrote
 * data/pending each time, so an approval from an hour ago would have
 * published a different post entirely, and the only thing standing between
 * that and the account was a commit hash parsed out of an issue body. Now
 * there is nothing to overwrite.
 *
 * A POST is the unit that gets published, not a section: a section can offer
 * a carousel and a reel, and they are published separately. So what the owner
 * approves is a list of posts, and plan() works in posts.
 */

import { join } from 'node:path';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { readJson, writeJson } from './store.mjs';
import { doubtsAbout } from './doubts.mjs';

export const EDITIONS = join('data', 'editions');
export const LATEST   = join('data', 'latest.json');
/* What the phone shows. LATEST is whichever edition was built last, which is
   what the stages of a run need: the one they are building. It is not what a
   reader of the screen needs. The first time the watch found a breaking
   story, that one story was "the latest edition" and took the place of the
   eight in the day's. So the phone reads this instead: the day's edition,
   and beside it — never instead of it — the breaking stories of the last
   few hours. */
export const TODAY    = join('data', 'today.json');
// (36: its Reel has a day of its own from when it came in, hours after the story — lib/board.mjs, OFFERED_HOURS.)
export const BREAKING_SHOWN_HOURS = 36;
/* A carousel is a post. A reel is the moving version of ONE story's post and
   goes out with it, never alone. A video is a post in its own right — the
   round-up's — approved, timed and recorded by itself. */
export const POST_KINDS = ['carousel', 'reel', 'video'];
/* What the phone's Specials page shows: the evening round-up. Its own file,
   written by the round-up's builder and by nothing else — TODAY is rewritten
   by every edition and every top-up, from a copy that may be half an hour
   old, and a pointer kept in there would be put back to nothing by the next
   one to finish. */
export const SPECIALS = join('data', 'specials.json');

/* How many editions to keep in the working tree. The history keeps every
   commit regardless — Instagram has to be able to fetch an approved post from
   the commit it was pinned to — but there is no reason for a fresh checkout
   to carry three months of slides. */
export const KEEP_EDITIONS = 15;       // three a day now: five days, as ten was

const pad = n => String(n).padStart(2, '0');

/* The id, which is also the directory name.
 *
 * A daily edition is the date. A breaking one carries the time, because the
 * watch can catch two in a day and the second must not land on the first. A
 * correction says so, because a directory listing is something a person reads.
 */
export function idFor({ kind = 'daily', at = new Date(), suffix = '' } = {}) {
  const d = at instanceof Date ? at : new Date(at);
  const day = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const time = `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`;
  const base = kind === 'breaking'   ? `${day}-breaking-${time}`
             : kind === 'correction' ? `${day}-correction-${time}`
             : day;
  return suffix ? `${base}-${suffix}` : base;
}

export const dirFor = id => join(EDITIONS, id);

/* Morning, midday or evening, and which day — by the clock where the
 * readers are.
 *
 * There are three regular editions a day: the channel posts one an hour, and
 * an hour's post should be that part of the day's news, not this morning's
 * at nine at night. Which of them a run is building is decided here, from
 * the time, and not by the workflow that happened to start it: a workflow
 * that knew would be deciding something, and the same run started by hand at
 * nine at night should build the evening's edition whoever started it.
 *
 * Indian time, because that is whose day it is. Before half past twelve is
 * the morning's edition, however late it is running; from then the midday's;
 * from half past five the evening's. And the day is the Indian day: a run at
 * half past one at night in India is tomorrow's morning edition, not a
 * second attempt at yesterday's — which, read off a UTC clock, is exactly
 * what it was, and it would have written over an edition that had already
 * been posted from.
 *
 * `from` is when an edition's turn begins; `build` is when it is made — the
 * same, except that the morning's turn begins at midnight and nobody wants
 * it made at one. `until` is when it would be too late to be any use.
 */
const IST_MINUTES = 330;
export const SLOTS = [
  { slot: 'morning', suffix: '',         from: 0,            build: 8 * 60,       until: 12 * 60 + 30 },
  { slot: 'midday',  suffix: '-midday',  from: 12 * 60 + 30, build: 12 * 60 + 30, until: 17 * 60 + 30 },
  { slot: 'evening', suffix: '-evening', from: 17 * 60 + 30, build: 17 * 60 + 30, until: 22 * 60 + 30 },
];
export const SLOT_NAMES = SLOTS.map(x => x.slot);
const slotNamed = name => SLOTS.find(x => x.slot === name) || null;

// The day and the minutes after midnight, in India.
function indiaDay(at) {
  const d = at instanceof Date ? at : new Date(at);
  const local = new Date(d.getTime() + IST_MINUTES * 60000);   // read with UTC getters
  return {
    day: `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`,
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

export function slotFor(at = new Date()) {
  const { day, minutes } = indiaDay(at);
  const now = [...SLOTS].reverse().find(x => minutes >= x.from) || SLOTS[0];
  return { slot: now.slot, day };
}

/* The id of a regular edition: the day, and "-midday" or "-evening" for the
   later ones. The morning's keeps the bare date it has always had, so nothing
   that was pinned to an older edition has to be found under a new name. */
export function regularId({ at = new Date(), slot = null } = {}) {
  const now = slotFor(at);
  return now.day + (slotNamed(slot) || slotNamed(now.slot)).suffix;
}

/* Which edition of the day an id is. Null for a breaking post or a
   correction, which are not editions of the day at all. */
export function slotOfId(id) {
  const m = String(id || '').match(/^\d{4}-\d{2}-\d{2}(-[a-z]+)?$/);
  return m ? (SLOTS.find(x => x.suffix === (m[1] || ''))?.slot || null) : null;
}

/* ── Which edition is overdue ─────────────────────────────────────
 *
 * GitHub's schedule is not a clock. The workflow that builds an edition asks
 * to be started at set times; over ten days it was started between one and
 * twenty-two hours late, some days not at all, and the watch that asks for
 * every fifteen minutes was started about three times a day. On the first
 * morning of more than one edition a day, the morning's had not been started
 * by one in the afternoon.
 *
 * So no run trusts the hour it was asked for. Every time anything wakes —
 * a late run of the builder, or the watch — it asks this: has an edition's
 * time come without it being built? If so that is the one to build, now.
 * And a run that wakes when nothing is due builds nothing, where it used to
 * build whichever edition the clock named — a morning run delivered at one
 * the next morning rebuilt an edition that had already been posted from.
 *
 * An edition is due from the time it is made until its turn ends: the
 * morning's from eight until the midday's turn begins, the midday's until
 * the evening's, the evening's until the hours people are on their phones
 * are over. An edition whose turn passed unbuilt is not built late — the one
 * whose turn it now is covers the same news, fresher.
 *
 * MORE THROUGH THE DAY. Three editions are three arrivals of news, and the
 * owner asked for it every hour. So an edition that exists is not finished:
 * about an hour after it was made, and each hour after that until its turn
 * is nearly over, it is due to be TOPPED UP — the newest stories that have
 * cleared the bar since are added to it, on the end, where they change
 * nothing about the posts already there. `topUp: true` says that is what is
 * due. A top-up that finds nothing new leaves the edition as it was, and is
 * due again.
 *
 * `have` is the ids of the editions that exist. `current` is what is known
 * of the edition whose turn it is — { id, builtAt, toppedAt } — or null.
 * Pure.
 */
export const TOP_UP_MINUTES = 55;        // an hour, less the slack of a clock that ticks on the half hour
export const TOP_UP_QUIET_MINUTES = 20;  // not just before the next edition is made

export function due(at = new Date(), have = [], current = null) {
  const t = (at instanceof Date ? at : new Date(at)).getTime();
  const { day, minutes } = indiaDay(at);
  const now = slotNamed(slotFor(at).slot);
  const id = day + now.suffix;
  if (minutes < now.build || minutes >= now.until) return null;
  if (!have.includes(id)) {
    // The instant, today in India, that it fell due.
    const since = new Date(Date.parse(`${day}T00:00:00Z`) + (now.build - IST_MINUTES) * 60000);
    return { slot: now.slot, id, since, topUp: false };
  }
  if (!current || current.id !== id) return null;
  const last = Date.parse(current.toppedAt || current.builtAt || '');
  if (!Number.isFinite(last)) return null;
  const next = last + TOP_UP_MINUTES * 60000;
  if (t < next || minutes >= now.until - TOP_UP_QUIET_MINUTES) return null;
  return { slot: now.slot, id, since: new Date(next), topUp: true };
}

/* Add stories to an edition that exists.
 *
 * On the END of each desk, and that is the whole point of it: a post is
 * named for its place on its desk (india-3), so nothing already there is
 * renamed, redrawn or moved, and an approval that is waiting for its hour
 * still means what it meant. Each added story is marked with when, so the
 * screen can say what is new. Pure.
 */
export function topUp(edition, sections, { now = new Date() } = {}) {
  const at = (now instanceof Date ? now : new Date(now)).toISOString();
  const out = { ...edition, sections: (edition.sections || []).map(s => ({
    ...s, stories: [...(s.stories || [])], posts: [...(s.posts || [])] })) };
  let added = 0;
  for (const s of sections || []) {
    const fresh = (s.stories || []).map(st => ({ ...st, addedAt: at }));
    if (!fresh.length) continue;
    const into = out.sections.find(x => x.id === s.id);
    if (into) into.stories.push(...fresh);
    else out.sections.push({ id: s.id, label: s.label, stories: fresh, posts: [] });
    added += fresh.length;
  }
  // India first, if a desk has only now appeared.
  const order = id => (id === 'india' ? 0 : id === 'world' ? 1 : 2);
  out.sections.sort((a, b) => order(a.id) - order(b.id));
  if (added) out.toppedAt = at;
  return { edition: out, added };
}

export const dueSlot = (at, have) => due(at, have)?.slot || null;

/* Read or not.
 *
 * An edition is stamped with how far the reading of it for mistakes has got
 * (`checkedAt`, by automation/checked.mjs), and the owner's app marks every
 * story newer than the stamp "Not read yet". The stamp is the time of the
 * newest story in the copy that was read; adding to an edition keeps the
 * stamp and gives the new stories a later time, so they show as unread
 * without anything having to be cleared.
 */
export const readUpTo = edition => edition?.toppedAt || edition?.builtAt || null;
export function notReadYet(edition, story) {
  const made = Date.parse(story?.addedAt || edition?.builtAt || '') || 0;
  return made > (Date.parse(edition?.checkedAt || '') || 0);
}

/* The ids in a listing of data/editions — one path or name a line, as
   `git ls-tree --name-only` prints it. */
export function idsIn(listing) {
  return String(listing || '').split(/\r?\n/)
    .map(l => l.trim().replace(/\/+$/, '').split('/').pop())
    .filter(Boolean);
}

/* Should whatever has just woken start the builder?
 *
 * Only when an edition is overdue, nothing is already building it, and it
 * has not just been tried: a build that fails, or finds nothing fit to
 * offer, leaves the edition still due, and the watch must not start another
 * every time it wakes. `runs` is the builder's recent runs — when each was
 * created, its status, and how it ended. A run from before this edition
 * fell due was not an attempt at it.
 */
export const RETRY_MINUTES = 60;

export function catchUp({ at = new Date(), have = [], runs = [], current = null } = {}) {
  const now = (at instanceof Date ? at : new Date(at)).getTime();
  const d = due(now, have, current);
  if (!d) return { start: false, slot: null, why: 'nothing is due' };
  const what = d.topUp ? `more for the ${d.slot} edition is due` : `the ${d.slot} edition is overdue`;
  const mine = runs.filter(r => Date.parse(r.created) >= d.since.getTime());
  if (mine.some(r => r.status && r.status !== 'completed'))
    return { start: false, slot: d.slot, why: `${what}, and a build is already under way` };
  const tried = mine.some(r => r.conclusion !== 'cancelled' && r.conclusion !== 'skipped'
    && now - Date.parse(r.created) < RETRY_MINUTES * 60000);
  if (tried)
    return { start: false, slot: d.slot, why: `${what}, but a build was tried within the hour` };
  return { start: true, slot: d.slot, topUp: !!d.topUp, why: what };
}

/* A new edition, holding the editorial decisions and nothing else. The
   stages after this one add posts; none of them rewrites what is here. */
export function create({ id, kind = 'daily', sections, refusals = null,
                         feedErrors = [], pool = 0, learned = null, feeds = null,
                         slot = null }) {
  return {
    id, kind,
    // Morning or evening, for a regular edition. Null for anything else.
    ...(slot ? { slot } : {}),
    builtAt: new Date().toISOString(),
    pool, feedErrors, refusals,
    // How many items each feed returned, by feed id. A feed that answers
    // with a web page instead of a feed raises no error and returns nothing,
    // every day, and this is the only place that shows.
    ...(feeds ? { feeds } : {}),
    // What the posts that already went out taught the ranking, in one line,
    // so the approval issue can say so. Null until enough have been measured,
    // which is the normal state to start in.
    learned,
    sections: sections.map(s => ({
      id: s.id, label: s.label, stories: s.stories, posts: [],
    })),
  };
}

/* Record a post against a section. Called by the render, caption and reel
   stages — the only thing they are allowed to change. */
export function attachPost(edition, sectionId, post) {
  const section = edition.sections.find(s => s.id === sectionId);
  if (!section) throw new Error(`no section "${sectionId}" in edition ${edition.id}`);
  const at = section.posts.findIndex(p => p.id === post.id);
  if (at >= 0) section.posts[at] = { ...section.posts[at], ...post };
  else section.posts.push(post);
  return section;
}

/* The number a story's post carries on its desk: its place among the
   stories that can be used, from one. The one way of counting. */
export const placeOf = (stories, story) => (stories || []).filter(s => s.usable !== false).indexOf(story) + 1;

/* A Reel under another story's cards: its own story's card is on the desk
   under another number. The card's number is what the owner approves by and
   what the caption is written from, so the Reel would go out with the wrong
   words. Null when it is where it belongs. */
export function strayReel(section, reel) {
  if (reel?.kind !== 'video' || !reel.of || !reel.story) return null;
  const cards = (section?.posts || []).filter(p => p.kind === 'carousel');
  if (cards.find(p => p.id === reel.of)?.story === reel.story) return null;
  return cards.find(p => p.story === reel.story)?.id || null;
}

/* A story from an earlier list of the same day, carried into the list the
 * app shows. On 2026-12-17 the owner shared a film of the Kolkata fire for
 * a Reel at 9:26: the fire was in that morning's list, not posted, but the
 * app showed the midday list, so "no story on offer is about this post".
 * "This is news — the person who gives the first reel is the winner."
 *
 * The story is added on the END of its desk in `to` (topUp: nothing there
 * is renumbered), marked with where it came from, and withdrawn from `from`
 * saying where it went, so it is never offered twice. Its cards are not
 * drawn here. Pure: both editions come back new.
 */
export function carryInto(to, from, postId, { now = new Date() } = {}) {
  const section = (from?.sections || []).find(s => (s.posts || []).some(p => p.id === postId && p.kind === 'carousel'));
  if (!section) throw new Error(`there is no post ${postId} in ${from?.id || 'that list'}`);
  const post = section.posts.find(p => p.id === postId && p.kind === 'carousel');
  const story = (section.stories || []).find(st => (st.display || st.headline) === post.story);
  if (!story || story.withdrawn) throw new Error(`${postId} is not on offer in ${from.id}`);
  const copy = JSON.parse(JSON.stringify(story));
  delete copy.withdrawn;
  copy.carriedFrom = `${from.id} ${postId}`;
  const { edition } = topUp(to, [{ id: section.id, label: section.label, stories: [copy] }], { now });
  // Its place among the stories that can be used, as render.mjs and find()
  // count: by its place in the whole desk it was one too high wherever a
  // story could not be used, and the next top-up moved every card down and
  // left the Reels behind (2026-12-22).
  const desk = edition.sections.find(s => s.id === section.id).stories;
  const put = desk[desk.length - 1];
  const n = placeOf(desk, put);
  const left = JSON.parse(JSON.stringify(from));
  withdraw(left, postId, `Carried into ${to.id} as ${section.id}-${n}`);
  return { edition, from: left, section: section.id, story: put, n, post: `${section.id}-${n}` };
}

/* Stories carried into this list from one that was put right after the copy was taken. The midday list of 27 December 2026 was being
   built while the bank's own ₹90 crore was written into the morning's story: the copy still said that village roads had gone unpaid.
   `of(id)` gives the earlier list, or null. The copy is behind where the first was told again later than it, or changed more often and
   says something else. Pure. */
export function leftBehind(edition, of) {
  const out = [];
  for (const section of edition?.sections || []) for (const copy of section.stories || []) {
    const [id] = String(copy.carriedFrom || '').split(' ');
    if (!id || copy.withdrawn) continue;
    const post = `${section.id}-${placeOf(section.stories, copy)}`, gone = `Carried into ${edition.id} as ${post}`;
    const first = (of(id)?.sections || []).flatMap(s => s.stories || []).find(s => s.withdrawn === gone);
    if (!first) continue;
    const later = String(first.toldAt || '') > String(copy.toldAt || ''), more = (first.revised || 0) > (copy.revised || 0) && (first.display !== copy.display || first.ours !== copy.ours);
    if (later || more) out.push({ post, from: id, now: first.display || first.headline, said: copy.display || copy.headline });
  }
  return out;
}

/* Take one Reel off offer, and nothing else: its story and cards stay, and
   so does any other Reel of it. True if it was there. */
export function takeOffReel(edition, clipId) {
  for (const section of edition?.sections || []) {
    const at = (section.posts || []).findIndex(p => p.id === clipId && p.kind === 'video' && p.of);
    if (at < 0) continue;
    section.posts.splice(at, 1);
    return true;
  }
  return false;
}

/* Take a story off offer.
 *
 * An edition is offered to the owner the moment it is built, and what is
 * wrong with a story is sometimes only seen after: on 2026-12-06 a report
 * from a Pakistani paper was on the India desk as India's news, held there
 * by a second "newsroom" whose report was about something else. Nothing
 * could take it back. Deleting the story would have renumbered every post
 * after it — a post is named for its story's place on the desk — under an
 * issue that had already told the owner which was which.
 *
 * So a story is withdrawn where it stands. Its post is removed, which is
 * what makes it un-approvable: the owner's words can only name a post that
 * exists. The story stays, in its place, saying why — so that nothing after
 * it moves, nothing draws it again (render.mjs passes over it), and it is
 * not offered a second time under another headline.
 *
 * Returns true if there was such a post to withdraw.
 */
/* `expect`, where given, is words of the headline meant: a post is named
   for its place among the desk's posts, not among its stories, and the two
   part when a story has no post of its own — on 2026-12-13 "world-3" was
   asked for meaning the third story on the desk, and was the fourth's post.
   With it, a post whose headline does not have those words is refused, and
   nothing is withdrawn. */
export function withdraw(edition, postId, why, { expect = '' } = {}) {
  const reason = String(why || '').trim();
  if (!reason) throw new Error('a story is not withdrawn without saying why');
  for (const section of edition?.sections || []) {
    const at = (section.posts || []).findIndex(p => p.id === postId && p.kind === 'carousel');
    if (at < 0) continue;
    const post = section.posts[at];
    const story = (section.stories || []).find(st => (st.display || st.headline) === post.story);
    if (!story) throw new Error(`${postId} has no story to withdraw`);
    const words = String(expect || '').trim().toLowerCase();
    if (words && !String(post.story || '').toLowerCase().includes(words))
      throw new Error(`${postId} is “${post.story}”, not the story with “${expect}” in it — nothing was withdrawn`);
    story.withdrawn = reason;
    // And the reel or anything else made from the same story.
    section.posts = section.posts.filter(p => p.id !== postId && p.of !== postId && p.story !== post.story);
    return true;
  }
  return false;
}

/* An edition is valid or it is not offered. These are the fields something
   downstream would crash on, or — worse — quietly publish wrongly. */
export function validate(edition) {
  const wrong = [];
  const push = (where, what) => wrong.push(`${where}: ${what}`);

  if (!edition || typeof edition !== 'object') return ['not an object'];
  if (!edition.id) push('edition', 'has no id');
  if (!Array.isArray(edition.sections) || !edition.sections.length)
    push('edition', 'has no sections');

  for (const [i, s] of (edition.sections || []).entries()) {
    const at = `section ${s?.id || i}`;
    if (!s?.id) push(at, 'has no id');
    if (!s?.label) push(at, 'has no label');
    if (!Array.isArray(s?.stories) || !s.stories.length) push(at, 'has no stories');
    // A desk whose every story was withdrawn has nothing to offer, rightly —
    // and so does one whose every story was too short to draw (usable:
    // false), which is never made into a card: on 2026-12-12 a tech desk of
    // one such story stopped the whole midday edition being offered.
    if ((!Array.isArray(s?.posts) || !s.posts.length) && !(s?.stories || []).every(st => st?.withdrawn || st?.usable === false))
      push(at, 'offers nothing to post');

    for (const story of (s?.stories || [])) {
      const sat = `${at} "${String(story?.display || story?.headline || '?').slice(0, 30)}"`;
      // The two things that must never be missing, because a card without
      // them is a claim with nobody behind it.
      if (!story?.headline) push(sat, 'has no headline');
      if (!story?.source && story?.kind !== 'correction') push(sat, 'names no outlet');
    }

    for (const p of (s?.posts || [])) {
      const pat = `${at} ${p?.kind || 'post'}`;
      if (!POST_KINDS.includes(p?.kind)) push(pat, `is not one of ${POST_KINDS.join(', ')}`);
      if (!p?.id) push(pat, 'has no id');
      if (!p?.caption) push(pat, 'has no caption file');
      if (p?.kind === 'carousel') {
        if (!p.files?.length) push(pat, 'has no slides');
        if (p.files?.length > 10) push(pat, `has ${p.files.length} slides; Instagram takes 10`);
        // A carousel without descriptions shuts blind readers out of the news,
        // which is the one accessibility promise this channel makes.
        if (!p.alts) push(pat, 'has no descriptions');
      }
      if ((p?.kind === 'reel' || p?.kind === 'video') && (p.files || []).length !== 1)
        push(pat, 'is not exactly one video');
      const home = strayReel(s, p);
      if (home) push(pat, `${p.id} is the Reel of ${home}, and sits under ${p.of}`);
    }
  }
  return wrong;
}

/* Every post in the edition, in the order they would be offered. */
export function posts(edition) {
  return (edition?.sections || []).flatMap(s =>
    (s.posts || []).map(p => ({ ...p, section: s.id, sectionLabel: s.label, stories: s.stories })));
}

export function postById(edition, id) {
  return posts(edition).find(p => p.id === id) || null;
}

/* ── On disk ──────────────────────────────────────────────────── */

export async function save(root, edition) {
  const dir = join(root, dirFor(edition.id));
  await mkdir(dir, { recursive: true });
  /* Recomputed on every save, which is to say after every stage that could
     change the answer: the render is what discovers that a photograph is
     missing or too small, and the caption stage saves last. The app on the
     phone reads this list rather than working out its own — it is a static
     page and the only way for it to have doubts of its own would be to
     duplicate the editorial logic in untested page JavaScript, which is how
     it came to be less worried than the issue was. */
  await writeJson(join(dir, 'edition.json'),
    { ...edition, warnings: doubtsAbout(edition) });
  // A pointer to the current edition, so nothing has to glob a directory and
  // guess which is newest — the phone's Today tab included.
  await writeJson(join(root, LATEST), {
    id: edition.id, dir: dirFor(edition.id), kind: edition.kind, builtAt: edition.builtAt,
    ...(edition.slot ? { slot: edition.slot } : {}),
    // When stories were last added to it. The phone watches this as well
    // as the id: more news in the same edition is still more news.
    ...(edition.toppedAt ? { toppedAt: edition.toppedAt } : {}),
  });
  await writeJson(join(root, TODAY),
    pointTo(await readJson(join(root, TODAY), null), edition));
  return dir;
}

/* Save a change to an edition that is already offered — a story withdrawn,
 * a post drawn again — and nothing else.
 *
 * Not `save`: that also points the phone at the edition it was given,
 * which is right for the edition a build has just made and wrong for one
 * that is merely being corrected. Withdrawing a story from the evening's
 * edition after the next morning's had been built would have put the
 * evening's back on the phone as today's.
 */
export async function saveInPlace(root, edition) {
  const dir = join(root, dirFor(edition.id));
  await writeJson(join(dir, 'edition.json'), { ...edition, warnings: doubtsAbout(edition) });
  return dir;
}

/* Save an edition that is not one of the day's — the round-up.
 *
 * The same edition.json, in its own directory, and that is all. It does not
 * touch LATEST, which is the edition a run is in the middle of building, or
 * TODAY, which is the day's edition on the phone: a round-up is neither, and
 * the first breaking story ever built showed what happens when something
 * that is not the day's edition is allowed to say it is. What it writes
 * instead is SPECIALS, which is its alone.
 */
export async function saveSpecial(root, edition) {
  const dir = join(root, dirFor(edition.id));
  await mkdir(dir, { recursive: true });
  await writeJson(join(dir, 'edition.json'), { ...edition, warnings: doubtsAbout(edition) });
  await writeJson(join(root, SPECIALS), {
    roundup: { id: edition.id, dir: dirFor(edition.id), kind: edition.kind,
               day: edition.day || null, builtAt: edition.builtAt },
  });
  return dir;
}

/* How many lists before the one shown are kept in sight: a day of them. */
export const EARLIER_SHOWN = 3;
/* The pointer the phone reads, after `edition` has been saved. Pure. */
export function pointTo(today, edition, now = Date.now()) {
  const ptr = {
    id: edition.id, dir: dirFor(edition.id), kind: edition.kind, builtAt: edition.builtAt,
    ...(edition.slot ? { slot: edition.slot } : {}),
    ...(edition.toppedAt ? { toppedAt: edition.toppedAt } : {}),
    // The owner's own video (automation/own-video.mjs): offered for two days, not hours.
    ...(edition.own ? { own: true } : {}),
  };
  const out = { regular: today?.regular || null, breaking: [...(today?.breaking || [])] };
  /* The lists just before: their Reels not posted yet stay on the Reels page when a new list comes (lib/board.mjs), and
     auto-post finds them there. A whole day of them: with two, the morning list of 24 December took the one of the
     23rd off, and with it El Niño, free to go an hour later, and two sent to the owner to tap. */
  const was = out.regular && out.regular.id !== edition.id && slotOfId(edition.id) ? [out.regular] : [];
  out.earlier = [...was, ...(today?.earlier || [])].filter((b, i, all) => b.id !== edition.id && all.findIndex(x => x.id === b.id) === i
    && now - Date.parse(b.builtAt) < 48 * 3600000).slice(0, EARLIER_SHOWN);
  if (!out.earlier.length) delete out.earlier;
  if (slotOfId(edition.id)) out.regular = ptr;
  else if (edition.kind === 'breaking')
    out.breaking = [ptr, ...out.breaking.filter(b => b.id !== ptr.id)];
  // A correction is neither: it has its own issue and is not offered here.
  out.breaking = out.breaking
    .filter(b => now - Date.parse(b.builtAt) < (b.own ? 48 : BREAKING_SHOWN_HOURS) * 3600000).slice(0, 10);
  return out;
}

export async function load(root, id = null) {
  const which = id || (await readJson(join(root, LATEST), null))?.id;
  if (!which) throw new Error('no edition has been built — run the shortlist first');
  const edition = await readJson(join(root, dirFor(which), 'edition.json'), null);
  if (!edition) throw new Error(`no edition at ${dirFor(which)}`);
  return edition;
}

/* Delete all but the most recent editions from the working tree. */
export async function prune(root, keep = KEEP_EDITIONS) {
  let names = [];
  try { names = await readdir(join(root, EDITIONS)); } catch { return []; }
  // The id begins with the date, so sorting the names sorts by age.
  const doomed = names.filter(n => !n.startsWith('.')).sort().reverse().slice(keep);
  for (const n of doomed) await rm(join(root, EDITIONS, n), { recursive: true, force: true });
  return doomed;
}
