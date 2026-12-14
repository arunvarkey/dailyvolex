/* What the line dropped, asked again.
 *
 * The builds, the breaking watch, a correction and a change to a post the
 * owner asked for all wait in one line (the workflows' concurrency group,
 * `dailyvolex-daily`): an edition's file is written whole by whichever of
 * them pushes last, so two of them must never run at once. But GitHub keeps
 * only ONE run waiting in a line. When a third arrives, the one that was
 * waiting is cancelled — never run, never answered, and not tried again.
 *
 * On 2026-12-14 the owner's link (#270) was asked for at 15:00:23, while
 * the breaking watch ran; the 3 pm build arrived at 15:00:46 and the
 * owner's request was cancelled before it began. Of 500 runs then on
 * record, it was the only one of fifteen changes asked for to be lost — but
 * the clock starts the watch and the build in the same minute every hour,
 * so a request sent at the top of the hour is the one that goes.
 *
 * So after each run in that line finishes, this looks for a request the
 * owner made that nobody has answered, and — when the line is clear —
 * starts "Change a post on offer" again for it. One at a time: that run's
 * own end asks again for the next.
 *
 * `issues`  open issues: { number, title, user, comments, created, pull }
 * `runs`    the line's runs not yet finished: { workflow, status, created }
 * `owner`   whose requests these are
 * `asked`   the names of the recent runs of "Change a post on offer" — one
 *           asked again is named for its request ("Asked again: #270")
 *
 * Returns { issue, why } — `issue` is the number to ask again for, or null.
 * Pure: every fact comes in as an argument.
 */

// What the app's buttons ask for (and the workflow's gate lets in): the
// word, with its first letter either case, as a phone types it.
const ASKS = ['more', 'picture', 'nopicture', 'clip', 'reel', 'remove'];
export const isAsk = title => {
  const t = String(title || '').trim().replace(/^\/(.)/, (m, c) => '/' + c.toLowerCase());
  return ASKS.some(w => t === `/${w}` || t.startsWith(`/${w} `));
};

// Long enough for the run the request started itself to have begun, or to
// have been cancelled.
export const SETTLE_MINUTES = 3;
// A request older than this is not done now without the owner asking again.
export const STALE_HOURS = 24;
// The clock starts the watch and the build on the hour and the half hour: a
// run started then would be the one cancelled, or cancel one of them.
export const CLOCK_MINUTES = [58, 59, 0, 1, 2, 28, 29, 30, 31, 32];
// The workflows that share the line.
export const LINE = ['Daily shortlist', 'Breaking news watch', 'Correction', 'Change a post on offer'];

/* At most this many times for one request: a request that cannot be
   answered must not be asked for again every time the line moves. */
export const MOST_TIMES = 2;
// "Asked again: #270" — the name a run asked again is given (revise.yml).
export const askedAgainFor = title => { const m = /^Asked again: #(\d+)$/.exec(String(title || '')); return m ? Number(m[1]) : null; };

export function whatToAskAgain({ issues = [], runs = [], owner, now = Date.now(), asked = [] } = {}) {
  const at = new Date(now);
  const times = n => (asked || []).filter(t => askedAgainFor(t) === n).length;
  const waiting = (issues || [])
    .filter(i => !i.pull && i.user === owner && isAsk(i.title) && !(Number(i.comments) > 0) && times(i.number) < MOST_TIMES)
    .filter(i => {
      const age = now - Date.parse(i.created);
      return age >= SETTLE_MINUTES * 60_000 && age <= STALE_HOURS * 3_600_000;
    })
    .sort((a, b) => Date.parse(a.created) - Date.parse(b.created) || a.number - b.number);
  if (!waiting.length) return { issue: null, why: 'no request of the owner’s is waiting unanswered' };

  const open = (runs || []).filter(r => LINE.includes(r.workflow) && r.status !== 'completed');
  // A change already on its way may be this very request's: let it answer.
  if (open.some(r => r.workflow === 'Change a post on offer'))
    return { issue: null, why: `#${waiting[0].number} is waiting, but a change to a post is already in the line` };
  // Something already waiting would be cancelled by another run joining.
  if (open.some(r => r.status !== 'in_progress') || open.length > 1)
    return { issue: null, why: `#${waiting[0].number} is waiting, but the line has a run waiting already` };
  if (CLOCK_MINUTES.includes(at.getUTCMinutes()))
    return { issue: null, why: `#${waiting[0].number} is waiting, but the clock starts its runs about now` };
  return { issue: waiting[0].number,
    why: `#${waiting[0].number} (“${String(waiting[0].title).slice(0, 80)}”) was never answered — asked again` };
}
