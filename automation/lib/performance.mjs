/* What actually got shared, fed back into what gets ranked.
 *
 * lib/share.mjs pays for six things — a figure, scale, a first, accountability,
 * relief, proximity — because I believed readers forward those. That is a
 * guess. It was my guess, written before this channel had a single reader, and
 * every post since has been ordered by it.
 *
 * This replaces the guess with the record. For each signal, compare the share
 * rate of posts that carried it against the share rate of posts that did not,
 * and move that signal's weight towards what happened.
 *
 * Share RATE, not share count: a post that reached ten times as many people
 * will collect more shares whatever it said, and rewarding that would teach
 * the ranking to prefer whatever the algorithm already pushed. Shares per
 * thousand reached is a property of the story. Raw shares is a property of
 * the distribution.
 *
 * ── The guards, which are the point ──────────────────────────────
 *
 * A learning loop pointed at engagement is how a news account becomes a
 * content account without anybody deciding to. So this one is deliberately
 * hard to move:
 *
 *   · it never invents a signal, only reweights the six that were argued for
 *   · a weight is clamped to [0.5, 2.0] — a signal can be worth half or twice
 *     what it was, never zero and never everything
 *   · it needs MIN_POSTS before it changes anything at all
 *   · it needs MIN_PER_SIGNAL examples on both sides before it moves one
 *   · it moves a fraction of the way, so one viral morning cannot rewrite the
 *     editorial rules
 *   · and whatever it learns, share.mjs still caps the total below one tier,
 *     so none of this can carry a trivial story onto the front page
 *
 * Pure. A ledger in, weights and the arithmetic out — the arithmetic so the
 * weights can be argued with rather than believed.
 */

/* Nothing is learned from fewer posts than this. Early numbers are noise, and
   a channel that retunes itself on its third post has learned the weather. */
export const MIN_POSTS = 12;

/* And a single signal is not reweighted until this many posts carry it, and
   this many do not — you cannot compare against nothing. */
export const MIN_PER_SIGNAL = 4;

/* …nor until so many shares would have been expected of what was seen of either side: at three in a thousand, four Reels shown to a
   hundred people each say nothing by having none. */
export const MIN_EXPECTED = 5;

/* How far a weight may travel from the judgement it started at. */
export const WEIGHT_FLOOR = 0.5;
export const WEIGHT_CEIL  = 2.0;

/* How much of the observed difference to adopt at once. A third: three
   months of agreement moves a weight most of the way, one good Tuesday
   barely moves it. */
export const LEARNING_RATE = 1 / 3;

/* Shares per thousand people reached. Null when the post has not been
   measured, or reached nobody — dividing by that teaches nothing. */
export function shareRate(entry) {
  const i = entry?.insights;
  if (!i) return null;
  const reach = Number(i.reach);
  if (!Number.isFinite(reach) || reach < 1) return null;
  // Saves count. Somebody keeping a story is a stronger signal than a like
  // and a quieter one than a share, and Instagram reports both.
  const shares = Number(i.shares) || 0;
  const saved = Number(i.saved) || 0;
  return ((shares + saved * 0.5) / reach) * 1000;
}

const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;

/* What the record says about each signal.
 *
 * `ledger`   the posted rows, each with shareReasons and (once measured)
 *            insights
 * `previous` the weights in force now, so learning is cumulative rather than
 *            recomputed from scratch each time
 */
export function learn(ledger, { previous = {}, minPosts = MIN_POSTS,
                                minPerSignal = MIN_PER_SIGNAL,
                                rate = LEARNING_RATE } = {}) {
  const rows = (ledger?.posted || [])
    .map(e => ({ reasons: e.shareReasons || [], rate: shareRate(e), reach: Number(e.insights?.reach) || 0 }))
    .filter(r => r.rate != null);

  const base = { weights: { ...previous }, sample: rows.length, signals: {},
                 learned: false };

  if (rows.length < minPosts) {
    base.why = `${rows.length} measured post${rows.length === 1 ? '' : 's'}`
      + ` — nothing is learned below ${minPosts}`;
    return base;
  }

  const overall = mean(rows.map(r => r.rate));
  if (!(overall > 0)) {
    base.why = 'no post has been shared or saved yet';
    return base;
  }

  const signals = new Set(rows.flatMap(r => r.reasons));
  const weights = { ...previous };
  const detail = {};

  for (const signal of signals) {
    const withIt = rows.filter(r => r.reasons.includes(signal));
    const without = rows.filter(r => !r.reasons.includes(signal));
    if (withIt.length < minPerSignal || without.length < minPerSignal) {
      detail[signal] = { withCount: withIt.length, withoutCount: without.length,
                         weight: previous[signal] ?? 1,
                         why: 'too few either side to compare' };
      continue;
    }

    /* Nor is a kind judged that too few people have seen for a share to be looked for. */
    const looked = l => l.reduce((n, r) => n + r.reach, 0) * overall / 1000;
    if (Math.min(looked(withIt), looked(without)) < MIN_EXPECTED) {
      detail[signal] = { withCount: withIt.length, withoutCount: without.length, weight: previous[signal] ?? 1, why: 'too few people have seen one side of it' };
      continue;
    }

    const a = mean(withIt.map(r => r.rate));
    const b = mean(without.map(r => r.rate));
    // How much better, as a ratio. b is positive because overall is.
    const observed = b > 0 ? a / b : 1;
    const was = previous[signal] ?? 1;
    // Move a fraction of the way towards what was observed.
    const moved = was + (observed - was) * rate;
    const weight = Math.min(WEIGHT_CEIL, Math.max(WEIGHT_FLOOR,
      Math.round(moved * 100) / 100));

    weights[signal] = weight;
    detail[signal] = {
      withCount: withIt.length, withoutCount: without.length,
      withRate: Math.round(a * 100) / 100,
      withoutRate: Math.round(b * 100) / 100,
      observed: Math.round(observed * 100) / 100,
      was, weight,
    };
  }

  return { weights, sample: rows.length, signals: detail, learned: true,
           overallRate: Math.round(overall * 100) / 100 };
}

/* The one line worth putting in front of a person. */
export function summarise(result) {
  if (!result?.learned) return result?.why || 'nothing learned yet';
  const moved = Object.entries(result.signals)
    .filter(([, d]) => d.weight != null && d.was != null && d.weight !== d.was)
    .sort((a, b) => b[1].weight - a[1].weight);
  if (!moved.length)
    return `${result.sample} posts measured — nothing moved`;
  const say = ([name, d]) =>
    `${name} ${d.was.toFixed(2)}→${d.weight.toFixed(2)}`
    + ` (${d.withRate} vs ${d.withoutRate} shares per 1,000 reached)`;
  return `${result.sample} posts measured. ` + moved.map(say).join('; ');
}

/* How a Reel was made, in a line, to be read beside what became of it: which desk, how long, how many words open it, photographs or
   drawn from end to end, how many pictures, how fast it cuts and speaks. Null for anything else. Pure. */
export function madeOf(edition, id) {
  for (const sec of edition?.sections || []) for (const p of sec.posts || []) {
    if (p.id !== id || !p.motion) continue;
    const m = p.motion, x = m.measured || {}, n = v => (Number.isFinite(v) ? v : null);
    return { desk: sec.id, seconds: n(p.seconds), hook: String(m.hook || '').split(/\s+/).filter(Boolean).length || null, words: m.hook || null, drawn: !!m.plate,
      pictures: new Set((m.pictures || []).filter(q => !String(q.url).startsWith('drawn:')).map(q => q.url)).size, shot: n(x.shot), wpm: n(x.wpm), mine: n(x.mine), form: n(m.form), voice: m.voice || null, asks: !!m.ask, send: !!m.send };
  }
  return null;
}
/* What the Reels most looked at have in common: for each way one can be made, the middle number of views of each kind, with how many
   there were. `views` says which number to read off a row. A kind with fewer than four is not spoken of. Pure. */
export function commonOf(rows, views, { least = 4 } = {}) {
  const got = (rows || []).filter(r => r.made && Number.isFinite(views(r)));
  const mid = l => { const v = l.map(views).sort((a, b) => a - b); return v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2; };
  const hour = r => new Date(Date.parse(r.posted) + 5.5 * 3600e3).getUTCHours();
  // Which Reel of the day it was, a day beginning at 1:30 pm India: Facebook showed our first six and no more (lib/facebook.mjs, REELS_A_DAY).
  const place = new Map(), day = {};
  for (const r of (rows || []).filter(x => Date.parse(x.posted)).sort((a, b) => Date.parse(a.posted) - Date.parse(b.posted))) { const d = new Date(r.posted).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }); place.set(r, day[d] = (day[d] || 0) + 1); }
  const ways = { place: r => (!place.has(r) ? null : place.get(r) <= 6 ? 'one of the day’s first six' : 'the seventh or later'), desk: r => r.made.desk, picture: r => (r.made.drawn ? 'drawn by us' : 'photographs'), length: r => (r.made.seconds == null ? null : r.made.seconds <= 30 ? '30 seconds or less' : r.made.seconds <= 38 ? '31 to 38 seconds' : 'over 38 seconds'),
    opening: r => (r.made.hook == null ? null : r.made.hook <= 8 ? 'opening of 8 words or fewer' : 'opening of 9 or more'), numbers: r => (r.made.words == null ? null : /\d/.test(r.made.words) ? 'a number in the opening' : 'no number in it'),
    hour: r => (Number.isFinite(hour(r)) ? hour(r) < 12 ? 'morning, India' : hour(r) < 17 ? 'afternoon' : 'evening' : null) };
  return { of: got.length, middle: got.length ? mid(got) : null, ways: Object.fromEntries(Object.entries(ways).map(([k, f]) => {
    const g = {}; for (const r of got) { const v = f(r); if (v != null) (g[v] ??= []).push(r); }
    return [k, Object.entries(g).filter(([, l]) => l.length >= least).map(([v, l]) => ({ is: v, n: l.length, middle: mid(l) })).sort((a, b) => b.middle - a.middle)];
  })) };
}

/* Reels that Instagram ought to have told us of by now, and has not: posted more than a day and a half ago, within the last six
   days, with no numbers beside them. 29 December 2026: the key that reads the numbers had run out the evening before, the
   morning's measuring came back empty, and the day's report would have been read off three-day-old figures as if they were
   yesterday's. Whoever reads the numbers (learnt.mjs) says this first, in red.
   1 January 2027: five Reels were said to be taken down that nobody had asked about yet. A Reel is measured once it is a day old,
   and they had been posted less than a day before the last measuring. So while the measuring runs, a Reel is due from the first
   one a day after it; where none has run for a day and a half, all of them are. */
export function notMeasured(rows, now = Date.now()) {
  const last = Math.max(0, ...(rows || []).map(r => Date.parse(r.insights?.at) || 0)), running = now - last < 36 * 3600e3;
  const due = (rows || []).filter(r => r.kind === 'video' && Date.parse(r.posted) && (running ? last : now) - Date.parse(r.posted) > (running ? 25 : 36) * 3600e3
    && now - Date.parse(r.posted) < 6 * 86400e3 && !Number.isFinite(r.insights?.views));
  return { n: due.length, since: due.length ? new Date(Math.min(...due.map(r => Date.parse(r.posted))) + 19800e3).toISOString().slice(0, 10) : null };
}
