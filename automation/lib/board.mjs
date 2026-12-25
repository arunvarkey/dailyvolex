/* What the app shows, worked out in one place.
 *
 * The owner, 2026-12-23: "I cant find the reel in dv" … "its high time you
 * correct everything nothing works properly". The Reels page said "none yet"
 * with two ready and eight approved: it knew only of Reels made from a link.
 * Times had no day ("Goes out 2:30" on two rows, two days apart). Posts
 * already out, and one withdrawn, were counted as waiting. Each page had
 * worked its own answer out of the same files. This is the one answer; the
 * pages draw it (index.html), and the tests hold it (test.mjs).
 *
 * Pure. Nothing here reads a file, and nothing here can post.
 */
const ms = t => new Date(t).getTime();
const IST = 330 * 60000, DAY = 86400000;
export const indiaDay = t => new Date(ms(t) + IST).toISOString().slice(0, 10);

/* A day by its name: today, tomorrow, then "Fri 25 Dec". By India's day. */
export function dayWords(iso, now = Date.now()) {
  const d = indiaDay(iso);
  if (d === indiaDay(now)) return 'Today';
  if (d === indiaDay(ms(now) + DAY)) return 'Tomorrow';
  if (d === indiaDay(ms(now) - DAY)) return 'Yesterday';
  return new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
}
/* A post's id says what it is: india-14, india-14-moving, india-9-5w. */
export function partsOf(id) {
  const m = /^([a-z]+)-(\d+)(?:-(.+))?$/.exec(String(id || '')) || [];
  return { section: m[1] || '', n: m[2] || '', kind: !m[3] ? 'cards' : m[3] === '5w' ? 'five' : 'reel' };
}
const clean = label => String(label || '').replace(/ \((?:reel|the 5 ws)\)$/i, '').trim();

/* Everything approved and still to go out, soonest first. Not what has gone
   out another way, and not what was withdrawn. `late` is one that should be
   out by now and is not. */
export function lineUp({ held = [], ledger = [], editions = [], now = Date.now() }) {
  const out = new Set((ledger || []).filter(r => r.edition && r.post).map(r => r.edition + '|' + r.post));
  const off = new Set(editions.flatMap(e => (e.sections || []).flatMap(s => (s.stories || []).filter(st => st.withdrawn)
    .map(st => e.id + '|' + (st.display || st.headline)))));
  const seen = new Set();
  return (held || []).filter(e => !/-roundup$/.test(String(e.edition || ''))).flatMap(e => (e.posts || []).map(p => ({
    key: e.edition + '|' + p.id, edition: e.edition, id: p.id, due: p.due, label: clean(p.label || p.id), runUrl: e.runUrl || '',
    ...partsOf(p.id), late: !!p.failed || ms(now) - ms(p.due) > 20 * 60000, failed: !!p.failed })))
    .filter(p => !out.has(p.key) && !off.has(p.edition + '|' + p.label))
    .sort((a, b) => ms(a.due) - ms(b.due))
    .filter(p => !seen.has(p.key) && seen.add(p.key));
}

/* Day by day: what went out today, and what is approved and about to. There are
   no places to fill any more (lib/timing.mjs): a post goes out when it is approved. */
export function dayPlan({ waiting = [], ledger = [], now = Date.now() }) {
  const today = indiaDay(now), days = new Map();
  const day = k => days.get(k) || days.set(k, { key: k, name: dayWords(k + 'T06:00:00Z', now), out: [], rows: [] }).get(k);
  day(today);
  for (const r of ledger || []) if (r.posted && r.as !== 'story' && indiaDay(r.posted) === today)
    day(today).out.push({ state: 'out', at: r.posted, label: r.head || clean(r.title), link: r.permalink || '', edition: r.edition, id: r.post, cover: r.cover || '', ...partsOf(r.post) });
  for (const w of waiting) if (!w.late) day(indiaDay(w.due)).rows.push({ state: 'waiting', at: w.due, ...w });
  for (const d of days.values()) { d.rows.sort((a, b) => ms(a.at) - ms(b.at)); d.out.sort((a, b) => ms(b.at) - ms(a.at)); }
  return [...days.values()].sort((a, b) => a.key < b.key ? -1 : 1);
}

/* The Reels of seven in India's evening today: `set` approved for it, `out` gone out in it, `ready` that could be.
   The owner, 2026-12-23: "try to post at least 2 or 3 reels everyday at 7 pm". */
export function seven({ waiting = [], ledger = [], ready = [], now = Date.now() }) {
  const at = ms(indiaDay(now) + 'T13:30:00Z'), its = t => ms(t) >= at - 60000 && ms(t) < at + 60 * 60000;
  return { at: new Date(at).toISOString(), set: waiting.filter(w => w.kind !== 'cards' && !w.late && its(w.due)).length,
    out: ledger.filter(r => r.kind === 'video' && r.as !== 'story' && r.posted && its(r.posted)).length, ready: ready.filter(x => x.kind !== 'clip').length };
}
/* What is owed for it: from noon in India until seven, when fewer than two are set and too few are ready to make it up. */
export function owedForSeven(s, { now = Date.now(), least = 2 } = {}) {
  const left = ms(s.at) - ms(now);
  return left > 0 && left < 7 * 3600000 && s.set + s.ready < least
    ? `Reels for seven in India tonight: ${s.set} set and ${s.ready} ready, ${least} at least` : null;
}

/* Every Reel, by what can be done with it: `ready` to post, `waiting` for its
   time, `posted`, and `checking` — made and not yet looked at. */
export const READY_HOURS = 48;
/* A clean app every morning ("please clear everything everyday and bring the new ones", the owner, 2026-12-25: ten of the
   22 Reels waiting were the day before's). At half past nine in India, once last night's have had their turn at seven and
   nine, what is left of yesterday leaves the app. What the owner has given a time stays until it has gone (`waiting`), and
   so does one that is to go by itself at an hour still to come (`until`: story.goBy). Nothing is deleted; it is not offered. */
export const CLEARED_AT = '04:00';
/* …and a day's news begins with its morning list, about eight in India: what was told through the night was last night's,
   made for seven and nine. A breaking story is of the day it broke. */
export const DAY_FROM = '02:00';
export function cleared(from, { until = '', breaking = false, now = Date.now() } = {}) {
  const day = indiaDay(now), kept = ms(now) >= ms(`${day}T${CLEARED_AT}:00Z`) ? day : indiaDay(ms(now) - DAY);
  return !(until && ms(until) + 10 * 60000 > ms(now)) && ms(from || 0) < ms(`${kept}T00:00:00Z`) + (breaking ? -IST : ms(`1970-01-01T${DAY_FROM}:00Z`));
}
export function reelsOf({ editions = [], ledger = [], waiting = [], now = Date.now() }) {
  const out = new Set((ledger || []).filter(r => r.edition && r.post).map(r => r.edition + '|' + r.post));
  // A story with a Reel out has had its turn, whichever list it was in ("dont remake old posted reels").
  const told = new Set((ledger || []).filter(r => r.kind === 'video' && r.as !== 'story').flatMap(r => [r.link, clean(r.title).toLowerCase()]).filter(Boolean));
  const due = new Map(waiting.map(w => [w.key, w])), ready = [], checking = [], known = new Map();
  for (const e of editions) for (const s of e.sections || []) for (const p of s.posts || []) {
    if (p.kind !== 'video' || p.digest || !(p.files || []).length) continue;
    const st = (s.stories || []).find(x => (x.display || x.headline) === p.story) || null, key = e.id + '|' + p.id;
    const item = { key, edition: e.id, id: p.id, of: p.of || '', group: e.kind === 'breaking' ? 'breaking' : s.id, section: s.id, breaking: e.kind === 'breaking', own: !!e.own,
      kind: p.explain ? 'five' : p.clip ? 'clip' : 'reel', head: (p.explain ? st?.fivew?.hook : st?.coverLine) || p.story || '', story: p.story || '',
      kicker: st?.category || s.label || '', file: p.files[0], cover: p.small || p.cover || '', v: p.drawn || e.revisedAt || e.builtAt || '', seconds: p.seconds || null, alone: p.alone || '', by: st?.goBy || '',
      // A picture in it was passed over since: it is on its way to being made again.
      again: ((p.motion || p.explain || {}).pictures || []).some(x => (st?.photoPassed || []).some(u => u && (u === x.url || u === x.pageUrl))),
      made: p.motion?.made || p.explain?.made || p.clip?.made || p.drawn || e.builtAt || '' };
    known.set(key, item);
    if (out.has(key) || due.has(key) || !st && !e.own || st?.withdrawn) continue;
    if (ms(now) - ms(e.builtAt || 0) > READY_HOURS * 3600000) continue;
    // By the day its story came in: one added this morning to last night's list is this morning's. Not the owner's own video, which has two days.
    if (!e.own && cleared(Math.max(ms(e.builtAt || 0), ms(st?.addedAt || 0) || 0), { until: st?.goBy, breaking: e.kind === 'breaking', now })) continue;
    if (p.motion && [st?.link, st?.original, st?.display, st?.headline].some(x => x && told.has(/^http/.test(x) ? x : clean(x).toLowerCase()))) continue;
    // One of yesterday's never passed is not "being checked": nobody will.
    if (p.checked || e.own || p.clip) ready.push(item); else if (ms(now) - ms(e.toppedAt || e.builtAt || 0) < 14 * 3600000) checking.push(item);
  }
  const rank = x => (x.breaking ? 0 : 1);
  ready.sort((a, b) => rank(a) - rank(b) || ms(b.made || 0) - ms(a.made || 0));
  return { ready, checking,
    waiting: waiting.filter(w => w.kind !== 'cards').map(w => ({ ...(known.get(w.key) || { head: w.label, story: w.label, cover: '', kind: w.kind }), ...{ key: w.key, edition: w.edition, id: w.id, due: w.due, runUrl: w.runUrl, late: w.late } })),
    posted: (ledger || []).filter(r => r.kind === 'video' && r.as !== 'story').sort((a, b) => ms(b.posted) - ms(a.posted))
      .map(r => ({ key: r.edition + '|' + r.post, head: known.get(r.edition + '|' + r.post)?.head || r.head || clean(r.title), cover: r.cover || '', at: r.posted, link: r.permalink || '', views: r.insights?.views ?? r.insights?.reach ?? null })) };
}
/* The small picture of a lined-up post in a list that is not open here. */
export const coverOf = (edition, id) => { const p = partsOf(id); if (!p.section) return '';
  const at = `data/editions/${edition}/${p.section}/${p.n}/`; return at + (p.kind === 'cards' ? 'small.jpg' : p.kind === 'five' ? 'moving-5w-cover-small.jpg' : 'moving-cover-small.jpg'); };
