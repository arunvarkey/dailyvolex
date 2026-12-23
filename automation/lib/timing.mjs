/* When a post should go out.
 *
 * Approving used to mean posting that second. The owner approves when it
 * suits them, which is not when it suits the people reading: the first three
 * posts this channel made went out between 1:36 and 1:53 in the morning in
 * India, to an audience that was asleep, seventeen minutes apart.
 *
 * So an approval is "post this at its time", and this file is what its time
 * is. The channel posts SIX A DAY, at six fixed times in India's day (SIX,
 * below): an approval takes the next that is free. It has been one every half
 * hour, in three stretches of the day, and then one every quarter of an hour
 * at any time; the first had the feed full and nobody looking, the second put
 * out 53 posts in a day.
 *
 * `now` in an approval overrides all of it, and a breaking story or a
 * correction never waits: one is only worth anything fresh, and the other is
 * owed.
 *
 * Pure, and with nothing in it that is not also in a browser: the app loads
 * this same file to say "goes out at 9:00 am" before the button is pressed,
 * so the screen and the publisher cannot come to different answers.
 */

/* Indian time, as minutes after midnight. Where the readers are, and when.
   The rest of this file, and the app, ask "is this instant inside one" and
   need not know how many there are. */
/* SIX A DAY (2026-12-22). The owner, shown what the channel's own numbers and
   the studies say — 53 posts on 18 December to fifty followers, no card with
   more than three likes: "yes switch to six posts a day". So an approval
   takes the next free of six places in India's day, and a day holds six,
   counting what has gone out already; the seventh is the next day's. `now`
   still posts this minute, and a breaking story or a correction still never
   waits. What each place is for is what the app proposes for it: three of
   India, two of the world, one other. */
export const SIX = [
  { at: 8 * 60, want: 'india', say: 'India news' },
  { at: 11 * 60, want: 'world', say: 'International news' },
  { at: 13 * 60, want: 'cards', say: 'Cards that explain' },
  { at: 17 * 60, want: 'other', say: 'Sport, business or technology' },
  { at: 19 * 60, want: 'five', say: 'The 5 Ws' },
  { at: 21 * 60 + 30, want: 'best', say: 'The day’s strongest story' },
];
/* How many of each a day: groupOf says which a desk is. */
export const SHARE = { india: 3, world: 2, other: 1 };
export const groupOf = section => (section === 'india' || section === 'world' ? section : 'other');
/* A place missed by less than this is still open; two posts keep this far apart. */
export const STILL_OPEN_MINUTES = 60, APART_MINUTES = 45;
/* What goes out while India sleeps uses up none of the day's six: three posted with `now` at 4:46 in the
   morning, India time, left no room for the evening of that day (2026-12-23). */
export const DAY_OPENS = 6 * 60;

/* Before that: no hours any more. The owner, 2026-12-16: "we dont need to stick to
   time or certain time for normal post go ahead when you get the news". An
   approved post goes out when it is approved, whatever the hour in India;
   only the quarter hour between posts is kept, so that a batch approved
   together does not land as one heap. The three windows it replaced were
   07:00–10:00, 12:00–15:00 and 17:00–23:00, Indian time. */
export const WINDOWS = [
  { name: 'all day', from: 0, to: 24 * 60 },
];
/* In words, for the screen and the issue. */
export const HOURS = '8 am, 11 am, 1 pm, 5 pm, 7 pm and 9:30 pm, India time';
/* A quarter of an hour between posts. */
export const GAP_MINUTES = 15;
/* How near a new batch may come to what is already lined up. */
export const BERTHS = [15];
/* How far apart a batch's own posts are. */
export const STEPS = [15];
/* A new batch's first post does not wait longer than this for a wide berth. */
export const PATIENCE_MINUTES = 30;
/* How many posts a day that is, if every place is filled. */
export const PLACES_A_DAY = WINDOWS.reduce((n, w) => n + Math.floor((w.to - w.from) / GAP_MINUTES) + 1, 0);
/* In words, for the screen and the issue. */
export const EVERY = 'six a day';

const IST_OFFSET_MIN = 330;
const MIN = 60000, DAY = 24 * 60;

const ms = t => (t instanceof Date ? t.getTime() : new Date(t).getTime());

// Minutes after midnight in India, and the instant that midnight was.
function india(at) {
  const t = ms(at);
  const local = t + IST_OFFSET_MIN * MIN;
  const midnightLocal = Math.floor(local / (DAY * MIN)) * DAY * MIN;
  return { minutes: (local - midnightLocal) / MIN, midnight: midnightLocal - IST_OFFSET_MIN * MIN };
}

/* The six are counted from here: what went out before the owner's yes, some of
   it in the same day in India, does not use up the first day's places. */
export const SIX_FROM = Date.parse('2026-12-22T10:36:00Z');

/* Midnight in India, of the day an instant is in. */
export const indiaMidnight = at => new Date(india(at).midnight);

/* One day's six places, as they stand: each `gone` (its time is past, or a
   post is beside it) or `open`, with the instant it would go out. `taken` is
   every post of that day, lined up or already out; each uses one of the six,
   at its own time or not. */
export function dayPlaces(day, { now = Date.now(), taken = [] } = {}) {
  const midnight = india(day).midnight, t0 = ms(now);
  const opens = midnight + DAY_OPENS * MIN, from = SIX_FROM > opens && SIX_FROM < midnight + DAY * MIN ? SIX_FROM : opens;
  const used = taken.map(ms).filter(t => t >= from && t < midnight + DAY * MIN);
  let left = SIX.length - used.length;
  return SIX.map(s => {
    const at = midnight + s.at * MIN, due = Math.max(at, t0);
    const open = left > 0 && t0 < at + STILL_OPEN_MINUTES * MIN && !used.some(u => Math.abs(u - due) < APART_MINUTES * MIN);
    if (open) left--;
    return { ...s, due: new Date(due).toISOString(), open };
  });
}
/* The next free places, `count` of them, from today on. */
export function places(count, { now = Date.now(), taken = [] } = {}) {
  const out = [];
  for (let d = 0; out.length < count && d < 60; d++)
    for (const p of dayPlaces(india(now).midnight + d * DAY * MIN, { now, taken }))
      if (p.open && out.length < count) out.push(p);
  return out;
}

/* What the app proposes for the places still open: `items` are the posts that
   could go out — { id, story, group, form: 'reel'|'five'|'cards', rank } — and
   `done` the groups of what is out or lined up today. For each place the kind
   it is for; failing that a post of a group with room left in the day's
   share; failing that the best there is. A story is proposed once. */
export function propose(open, items, { done = [] } = {}) {
  const n = { india: 0, world: 0, other: 0 };
  for (const g of done) n[g] = (n[g] || 0) + 1;
  const used = new Set(), out = [];
  const best = test => items.filter(i => !used.has(i.story) && test(i)).sort((a, b) => a.rank - b.rank)[0];
  const room = i => n[i.group] < (SHARE[i.group] ?? 0);
  const moving = i => i.form !== 'cards';
  for (const p of open) {
    const w = p.want;
    const pick = (w === 'five' ? best(i => i.form === 'five' && room(i)) || best(i => i.form === 'five')
      : w === 'cards' ? best(i => i.form === 'cards' && room(i))
      : w === 'best' ? best(i => moving(i) && room(i))
      : best(i => i.group === w && i.form === 'reel') || best(i => i.group === w && room(i)))
      || best(i => moving(i) && room(i)) || best(room) || best(moving) || best(() => true);
    if (!pick) break;
    used.add(pick.story); n[pick.group]++;
    out.push({ place: p, item: pick });
  }
  return out;
}

/* The window an instant falls in, or null. The closing minute is outside:
   a post that would go out as the evening ends is tomorrow morning's. */
export function windowAt(at) {
  const { minutes } = india(at);
  return WINDOWS.find(w => minutes >= w.from && minutes < w.to) || null;
}

/* The first instant, at or after `at`, that is inside a window. */
export function nextGoodTime(at) {
  if (windowAt(at)) return new Date(ms(at));
  const { minutes, midnight } = india(at);
  const later = WINDOWS.find(w => w.from > minutes);
  return new Date(later ? midnight + later.from * MIN
                        : midnight + (DAY + WINDOWS[0].from) * MIN);
}

/* A time for each of `count` posts.
 *
 * `taken` is every time already spoken for: posts lined up, and posts that
 * went out in the last hour. See the top of the file for the three rules.
 */
export const MIN_GAP_MINUTES = STEPS[STEPS.length - 1];

export function slots(count, { now = Date.now(), taken = [], gapMinutes = GAP_MINUTES } = {}) {
  if (count <= 0) return [];
  const busy = taken.map(ms).filter(Number.isFinite);
  // The first instant at or after `t` with nothing within `berth` of it.
  const clear = (t, berth) => {
    for (let guard = 0; guard < 500; guard++) {
      const clash = busy.find(b => Math.abs(b - t) < berth);
      if (clash === undefined) return t;
      t = clash + berth;
    }
    return t;
  };
  // …that is also inside the day.
  const firstClear = (from, berth) => {
    let t = nextGoodTime(from).getTime();
    for (let guard = 0; guard < 50; guard++) {
      const moved = clear(t, berth);
      if (moved === t) break;
      t = nextGoodTime(moved).getTime();
    }
    return t;
  };

  // How wide a berth: the widest that does not keep the first one waiting.
  const wanted = nextGoodTime(now).getTime();
  const berths = BERTHS.filter(b => b <= gapMinutes).concat(BERTHS.includes(gapMinutes) ? [] : [gapMinutes])
    .sort((a, b) => b - a);
  let berth = berths[berths.length - 1] * MIN, start = firstClear(wanted, berth);
  for (const b of berths) {
    const t = firstClear(wanted, b * MIN);
    if (t - wanted <= PATIENCE_MINUTES * MIN) { berth = b * MIN; start = t; break; }
  }

  // How far apart its own: half an hour, or as near it as what is left of
  // today's hours has room for. A stretch that is ending is not a reason to
  // hurry: the rest go out in the next one.
  const w = windowAt(start);
  const from = india(start).minutes;
  const room = s => WINDOWS.reduce((n, x) => {
    const begin = Math.max(x.from, from);
    return x.to >= begin ? n + Math.floor((x.to - begin) / s) + 1 : n;
  }, 0);
  const steps = STEPS.filter(s => s <= gapMinutes);
  const fits = w ? steps.find(s => room(s) >= count) : steps[0];
  let step = (fits ?? steps[steps.length - 1] ?? gapMinutes) * MIN;
  // The instant this stretch ends. A post may go out on the stroke of it.
  const endOf = at => { const d = windowAt(at); return d ? at + (d.to - india(at).minutes) * MIN : at; };
  let end = endOf(start);
  const day = india(start).midnight;

  const out = [];
  let t = start;
  for (let i = 0; i < count; i++) {
    t = clear(t, Math.min(berth, step));
    if (t > end) {
      // Past the end of this stretch: the next one. And if that is
      // tomorrow's, there is a whole day for them — half an hour apart
      // again, not as close as today's last hour made them.
      t = firstClear(t, Math.min(berth, step));
      if (india(t).midnight !== day) step = (steps[0] ?? gapMinutes) * MIN;
      end = endOf(t);
    }
    out.push(new Date(t));
    busy.push(t);
    t += step;
  }
  return out;
}

/* ── Saying it ────────────────────────────────────────────────── */

const clock = minutes => {
  const h = Math.floor(minutes / 60) % 24, m = Math.round(minutes % 60);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

/* "7:00 am" — the time in India, whoever is reading it and wherever. */
export function indiaClock(at) {
  return clock(india(at).minutes);
}

/* "in 5 h 20 min", "in 12 min", "now". */
export function fromNow(at, now = Date.now()) {
  const mins = Math.round((ms(at) - ms(now)) / MIN);
  if (mins <= 1) return 'now';
  if (mins < 60) return `in ${mins} min`;
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? `in ${h} h ${m} min` : `in ${h} h`;
}

/* "7:00 am India time (in 5 h 20 min)", and "tomorrow" when it is. */
export function sayWhen(at, now = Date.now()) {
  if (ms(at) - ms(now) <= MIN) return 'now';
  const tomorrow = india(at).midnight > india(now).midnight;
  return `${indiaClock(at)}${tomorrow ? ' tomorrow' : ''} India time (${fromNow(at, now)})`;
}

/* Does this kind of edition wait at all? */
export function waits(editionKind) {
  /* Nor does the evening round-up. It goes to Stories, which is not the
     line: the half hour between posts is there so the feed is not six
     things at once, and a story is not in the feed. It also says "today",
     so the one thing it must never do is wait for tomorrow morning. */
  return editionKind !== 'breaking' && editionKind !== 'correction' && editionKind !== 'roundup';
}

/* The evening in India — seven till half past nine — when the channel's
   readers are most on their phones. Not every post waits for it any more
   (the owner, 2026-12-16: "go ahead when you get the news"); one approved
   with the word `evening` does. The owner, 2026-12-21, of a video of their
   own about a story a week old: "i want this to be posted at the right time". */
export const EVENING = { from: 19 * 60, to: 21 * 60 + 30 };
export function nextEvening(at) {
  const { minutes, midnight } = india(at);
  if (minutes >= EVENING.from && minutes < EVENING.to) return new Date(ms(at));
  return new Date(minutes < EVENING.from ? midnight + EVENING.from * MIN : midnight + (DAY + EVENING.from) * MIN);
}

/* The whole decision for one approval.
 *
 *   posts     the ids approved, in order
 *   kind      the edition's kind — a breaking story and a correction go now
 *   rightNow  the owner said `now`
 *   evening   the owner said `evening`: from the next evening in India
 *
 * Returns each post with the time it was given. A carousel and the reel made
 * from it are one story and go out together, so the caller passes one id per
 * story and gives the reel its carousel's time.
 */
export function decide(posts, { now = Date.now(), kind = 'daily', rightNow = false, evening = false,
                               taken = [], gapMinutes = GAP_MINUTES } = {}) {
  const at = ms(now);
  // `evening`: from the next evening in India, whatever the edition — and `now` still wins.
  if (evening && !rightNow) {
    const times = slots(posts.length, { now: nextEvening(at).getTime(), taken, gapMinutes });
    return posts.map((id, i) => ({ id, due: times[i].toISOString(), held: times[i].getTime() - at > MIN }));
  }
  if (rightNow || !waits(kind))
    return posts.map(id => ({ id, due: new Date(at).toISOString(), held: false }));
  const times = places(posts.length, { now: at, taken });
  return posts.map((id, i) => ({
    id, due: times[i].due, held: ms(times[i].due) - at > MIN,
  }));
}
