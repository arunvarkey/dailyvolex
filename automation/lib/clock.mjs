/* Keeping time.
 *
 * GitHub's schedule is not a clock. The watch asks to be started every
 * fifteen minutes and over ten days was started about three times a day; the
 * builder was started hours late, and on the first morning of several
 * editions a day, not at all. Everything else in this repository was already
 * written so that whatever wakes does the work that is due. What was missing
 * was anything that reliably wakes.
 *
 * So the repository keeps its own time: one long job (.github/workflows/
 * clock.yml) that sleeps, and on every half hour of the day in India starts
 * the watch — which looks for a breaking story and starts the builder if an
 * edition is due. A job may run six hours, so before it ends it starts its
 * successor. GitHub's schedule is still asked, but only to restart this if
 * it has ever stopped.
 *
 * It starts the watch and itself and nothing else. Neither can post.
 *
 * This file is the deciding: when to tick, and whether anyone is awake to
 * read what a tick finds. Pure.
 */

const IST_MINUTES = 330;
const MIN = 60000;
const ms = t => (t instanceof Date ? t.getTime() : new Date(t).getTime());

/* Minutes between ticks, on the clock: :00 and :30. */
export const TICK_MINUTES = 30;

/* The hours anybody is there to approve anything: all of them. It was 06:30
   to 23:00 in India, "a watch at three at night can only open an issue nobody
   reads till seven". The owner lives in Britain, and posted six Reels at a
   quarter to one in India's night (2026-12-23), the day they said "always,
   when there is a news we post it": and from eleven at night until morning
   nothing had looked for any. */
export const AWAKE = { from: 0, to: 24 * 60 };

const indiaMinutes = at => {
  const local = new Date(ms(at) + IST_MINUTES * MIN);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
};

export function awake(at = Date.now()) {
  const m = indiaMinutes(at);
  return m >= AWAKE.from && m < AWAKE.to;
}

/* The next tick strictly after `at`: the next :00 or :30. The half hours of
   India's clock and of UTC are the same instants, so no offset is needed. */
export function nextTick(at = Date.now(), every = TICK_MINUTES) {
  const step = every * MIN;
  return new Date((Math.floor(ms(at) / step) + 1) * step);
}

/* When what was posted is measured (insights.yml, which only reads and writes the numbers down): twice a day, each well clear of
   the hours anything is posted. GitHub was asked for 9:10 in the morning, India, and started it at 4:39, 4:44 and 5:04 in the
   afternoon (29 to 31 December 2026): a Reel's numbers came a day and a half after it, and the day they were to teach was over. */
export const MEASURE_AT = ['05:00', '17:00'];       // UTC: 10:30 in the morning and at night, India
export const measures = at => MEASURE_AT.includes(new Date(ms(at)).toISOString().slice(11, 16));

/* Every tick from `from` until `until`, and whether each starts the watch. */
export function plan(from, until, every = TICK_MINUTES) {
  const out = [];
  for (let t = nextTick(from, every); t.getTime() <= ms(until); t = nextTick(t, every))
    out.push({ at: t.toISOString(), start: awake(t) });
  return out;
}
