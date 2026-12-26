/* When a post should go out: when it is approved.
 *
 * The owner, 2026-12-23, of news approved on Tuesday night and lined up for
 * Thursday and Friday: "these are news so it is only good when it reaches to
 * person on time why are you planning the posting to 2 days … whatever comes
 * today we post today … there is no number to the post, send it as soon as it
 * is ready, always, when there is a news we post it".
 *
 * So there is no number a day, no hour to wait for, and nothing is ever lined
 * up for another day. An approval goes out at once. Only two posts never land
 * on each other: several approved together go out five minutes apart, and one
 * approved just after another waits what is left of its five minutes.
 *
 * What it was before, so that nobody brings it back: one every half hour in
 * three stretches of the day; one every quarter of an hour; and, for one day,
 * six a day at six hours of India's (2026-12-22), under which the seventh
 * approved was the next day's and the fourteenth the day after that's.
 *
 * Two things wait, because the owner asked for them the same day. "Try to post
 * at least 2 or 3 reels everyday at 7 pm": `evening` in an approval is seven in
 * India's evening, and the app offers it for a Reel until then. And "post at a
 * scheduled time": the time the owner picks (`set`), kept to the minute.
 *
 * Pure, and with nothing in it that is not also in a browser: the app loads
 * this same file to say when a post goes out before the button is pressed,
 * so the screen and the publisher cannot come to different answers.
 */

/* Which of the three groups a desk is in (lib/motion.mjs, inTurn: whose Reel is made next). */
export const groupOf = section => (section === 'india' || section === 'world' ? section : 'other');

/* Every hour is an hour to post: the night too. */
export const WINDOWS = [
  { name: 'all day', from: 0, to: 24 * 60 },
];
/* Minutes between two posts, so that a batch does not land as one heap. */
export const GAP_MINUTES = 5;
/* How near a new batch may come to what is already lined up. */
export const BERTHS = [5];
/* How far apart a batch's own posts are. */
export const STEPS = [5];
/* A new batch's first post does not wait longer than this for a wide berth. */
export const PATIENCE_MINUTES = 30;
/* In words, for the screen and the issue. */
export const EVERY = 'as soon as it is approved';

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

/* Midnight in India, of the day an instant is in. */
export const indiaMidnight = at => new Date(india(at).midnight);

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

  // How far apart its own.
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
  // To the nearest minute first, and then into hours: thirty seconds before nine was "8:60 pm" (2026-12-26).
  const n = Math.round(minutes), h = Math.floor(n / 60) % 24, m = n % 60;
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
/* So many Reels at seven, every day (the owner, 2026-12-23). */
export const AT_SEVEN = { least: 2, aim: 3 };
/* Is seven still to come today, in India? */
export const beforeSeven = (now = Date.now()) => india(now).minutes < EVENING.from;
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
 *   set       the time the owner picked, when they picked one
 *
 * Returns each post with the time it was given. A carousel and the reel made
 * from it are one story and go out together, so the caller passes one id per
 * story and gives the reel its carousel's time.
 */
export function decide(posts, { now = Date.now(), kind = 'daily', rightNow = false, evening = false, set = null,
                               taken = [], gapMinutes = GAP_MINUTES } = {}) {
  const at = ms(now);
  // A time the owner picked is kept to the minute; several at one time go out one after another. One already past is now.
  if (set && !rightNow) return posts.map((id, i) => { const t = Math.max(at, ms(set)) + i * GAP_MINUTES * MIN; return { id, due: new Date(t).toISOString(), held: t - at > MIN }; });
  // `evening`: from the next evening in India, whatever the edition — and `now` still wins.
  if (evening && !rightNow) {
    const times = slots(posts.length, { now: nextEvening(at).getTime(), taken, gapMinutes });
    return posts.map((id, i) => ({ id, due: times[i].toISOString(), held: times[i].getTime() - at > MIN }));
  }
  if (rightNow || !waits(kind))
    return posts.map(id => ({ id, due: new Date(at).toISOString(), held: false }));
  // At once; and five minutes clear of the one before it.
  const times = slots(posts.length, { now: at, taken, gapMinutes });
  return posts.map((id, i) => ({ id, due: times[i].toISOString(), held: times[i].getTime() - at > MIN }));
}
