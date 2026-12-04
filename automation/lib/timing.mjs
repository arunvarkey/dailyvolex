/* When a post should go out.
 *
 * Approving used to mean posting that second. The owner approves when it
 * suits them, which is not when it suits the people reading: the first three
 * posts this channel made went out between 1:36 and 1:53 in the morning in
 * India, to an audience that was asleep, seventeen minutes apart.
 *
 * So an approval is now "post this at the next good time", and this file is
 * what a good time is. Two rules.
 *
 *   When.   Inside one of the stretches of the day when people in India are
 *           on their phones: the morning, the lunch hour, the evening. An
 *           approval inside one goes out at once; outside, it waits for the
 *           next to open.
 *
 *   Apart.  Never two posts within twenty minutes of each other. Seven posts
 *           approved overnight would otherwise all go out in the same minute
 *           at seven in the morning, which is a channel shouting — and the
 *           one that mattered is under six others by the time anyone looks.
 *
 * `now` in an approval overrides both, and a breaking story or a correction
 * never waits: one is only worth anything fresh, and the other is owed.
 *
 * Pure, and with nothing in it that is not also in a browser: the app loads
 * this same file to say "goes out at 7:00 am" before the button is pressed,
 * so the screen and the publisher cannot come to different answers.
 */

/* Indian time, as minutes after midnight. Where the readers are. */
export const WINDOWS = [
  { name: 'morning', from: 7 * 60,       to: 10 * 60 },        // 07:00 – 10:00
  { name: 'lunch',   from: 12 * 60 + 30, to: 14 * 60 },        // 12:30 – 14:00
  { name: 'evening', from: 18 * 60 + 30, to: 22 * 60 + 30 },   // 18:30 – 22:30
];
export const GAP_MINUTES = 20;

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
 * The first is the earliest good time; the rest follow it, a gap apart. They
 * are not each sent looking for a window of their own: nine posts approved
 * together are one sitting, and splitting them between the morning and the
 * lunch hour would leave the run that is holding them waiting half a day.
 * So the gap gives instead — twenty minutes when there is room in the
 * window for that, less when there is not, never under eight — and a post
 * or two may land a little after the window closes.
 *
 * `taken` is every time already spoken for: posts being held, and posts that
 * went out a moment ago. No new time is within the gap of any of them.
 */
export const MIN_GAP_MINUTES = 8;

export function slots(count, { now = Date.now(), taken = [], gapMinutes = GAP_MINUTES } = {}) {
  if (count <= 0) return [];
  const busy = taken.map(ms).filter(Number.isFinite);
  const clear = (t, gap) => {
    for (let guard = 0; guard < 500; guard++) {
      const clash = busy.find(b => Math.abs(b - t) < gap);
      if (clash === undefined) return t;
      t = clash + gap;
    }
    return t;
  };

  // Where the sitting starts: a good time, with nothing else too close.
  let start = nextGoodTime(now).getTime();
  for (let guard = 0; guard < 50; guard++) {
    const moved = clear(start, gapMinutes * MIN);
    if (moved === start) break;
    start = nextGoodTime(moved).getTime();
  }

  // How far apart, given how much of the window is left.
  const w = windowAt(start);
  const left = w ? w.to - india(start).minutes : gapMinutes * count;
  const gap = Math.max(MIN_GAP_MINUTES, Math.min(gapMinutes, Math.floor(left / count))) * MIN;

  const out = [];
  let t = start;
  for (let i = 0; i < count; i++) {
    t = clear(t, gap);
    out.push(new Date(t));
    busy.push(t);
    t += gap;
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
  return editionKind !== 'breaking' && editionKind !== 'correction';
}

/* The whole decision for one approval.
 *
 *   posts     the ids approved, in order
 *   kind      the edition's kind — a breaking story and a correction go now
 *   rightNow  the owner said `now`
 *
 * Returns each post with the time it was given. A carousel and the reel made
 * from it are one story and go out together, so the caller passes one id per
 * story and gives the reel its carousel's time.
 */
export function decide(posts, { now = Date.now(), kind = 'daily', rightNow = false,
                               taken = [], gapMinutes = GAP_MINUTES } = {}) {
  const at = ms(now);
  if (rightNow || !waits(kind))
    return posts.map(id => ({ id, due: new Date(at).toISOString(), held: false }));
  const times = slots(posts.length, { now: at, taken, gapMinutes });
  return posts.map((id, i) => ({
    id, due: times[i].toISOString(), held: times[i].getTime() - at > MIN,
  }));
}
