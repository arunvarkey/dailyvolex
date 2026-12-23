/* Posts that have been approved and are waiting for their time.
 *
 * An approval that is not posted at once has to be written down somewhere:
 * the app has to be able to say "this goes out at seven", the next approval
 * has to keep clear of the times already given out, and when the run that is
 * holding it wakes up it has to know what time it was told.
 *
 * One file per approval, named for the run that is holding it —
 * data/held/<run>.json — so two approvals a minute apart never write to the
 * same file. And one index, data/held.json, which is only ever rebuilt from
 * those files: the app is a static page and cannot list a directory.
 *
 * What is in here decides WHEN something is posted and never WHAT. The posts
 * themselves are worked out, again, from the owner's own words by the run
 * that publishes them. A file here that nobody approved has no run behind
 * it, and nothing reads it but the clock on a screen.
 *
 * Posts go out an hour apart now, so one approval can take all day, and the
 * run that holds it posts ONE POST A TURN: each turn takes the next post
 * still lined up, waits for its time, says it is taking it, posts it, and
 * writes down how that went. So a post in here has a state:
 *
 *   (none)    lined up
 *   started   a turn has taken it. Whatever happens next, no other turn
 *             will: a post that may have gone out is never sent again.
 *   posted    Instagram gave a receipt
 *   failed    it was started, and no receipt came back
 *   withdrawn its story was taken back before its time: passed over, and its
 *             place is free again
 *   moved     the owner gave it another time, or sent it now: the newer
 *             approval has it
 *
 * Pure. Entries in, entries out.
 */

const MIN = 60000;
const ms = t => new Date(t).getTime();

/* The record of one held approval. */
export function entryFor({ run, runUrl = null, issue = null, from = 'offer', edition, sha = null,
                           words = '', now = Date.now(), posts = [] }) {
  return {
    run: String(run), runUrl, issue: issue == null ? null : Number(issue), from,
    edition, sha, words: String(words).trim().slice(0, 300),
    heldAt: new Date(now).toISOString(),
    posts: posts.map(p => ({ id: p.id, label: p.label || p.id, due: p.due,
      ...(p.state ? { state: p.state, by: p.by || null, at: p.at || null } : {}) })),
  };
}

/* When the last post of an entry is due. */
export const lastDue = e => Math.max(0, ...(e?.posts || []).map(p => ms(p.due)).filter(Number.isFinite));

/* One turn waits for at most this long: its job may not run six hours. */
export const TURN_MS = 5 * 60 * MIN;
/* How many turns the posts of an approval need, the publishing starting at
   `start`: one each, and one more for every five hours a post is further off
   than a turn can wait — the night between one day's last place and the
   next day's first is ten and a half. */
export function turnsFor(dues, start) {
  let t = ms(start), n = 0;
  for (const d of dues.map(ms).sort((a, b) => a - b)) {
    while (d - t > TURN_MS) { n++; t += TURN_MS; }
    n++; t = Math.max(t, d);
  }
  return n;
}

/* Entries that are no longer anybody's business: every post in them was due
   hours ago. Whether they went out is the ledger's to say, not this file's. */
export function isStale(entry, now = Date.now(), afterHours = 6) {
  return lastDue(entry) < ms(now) - afterHours * 3600000;
}

/* Every time already spoken for: what is being held, and what went out in
   the last little while — or since `since`, for the day's six (timing.mjs).
   The next approval keeps clear of all of them. */
export function takenTimes(entries = [], ledgerRows = [], { now = Date.now(), gapMinutes = 20, except = null, since = null } = {}) {
  const from = Math.min(ms(now) - gapMinutes * MIN, since == null ? Infinity : ms(since));
  /* Not the round-up's. It goes to Stories, and a story is not in the feed:
     a post approved the minute the round-up went out would otherwise be
     made to wait half an hour for something that is not beside it. */
  const inTheLine = e => !/-roundup$/.test(String(e.edition || ''));
  /* A place kept for a post that has gone out another way, or whose story was
     withdrawn, is free. On 2026-12-23 three of the day's six were kept so — two
     posted in the night with `now`, one taken back — and what the owner approved
     next was put off to the 25th and the 26th. (One that went out is counted once, by the record.) */
  const held = entries
    .filter(e => e && String(e.run) !== String(except) && inTheLine(e))
    .flatMap(e => (e.posts || []).filter(p => p.state !== 'withdrawn' && p.state !== 'moved' && !alreadyPosted(p, e.edition, ledgerRows)).map(p => ms(p.due)));
  const posted = (ledgerRows || []).filter(r => r && r.as !== 'story').map(r => ms(r.posted));
  return [...held, ...posted].filter(t => Number.isFinite(t) && t >= from)
    .map(t => new Date(t).toISOString());
}

/* The index the app reads. */
export function indexOf(entries = [], now = Date.now(), ledgerRows = []) {
  // Nothing in here but the entries: an index that carried the time it was
  // written would differ every time it was rebuilt, and every approval would
  // push a commit to say that nothing had changed.
  return {
    // What has gone out is the record's to show, not this list's. What was
    // started and did not go out stays, marked, so the screen can say so.
    held: entries.filter(e => e && !isStale(e, now))
      .map(e => ({ run: e.run, runUrl: e.runUrl, issue: e.issue, edition: e.edition,
                   heldAt: e.heldAt,
                   posts: (e.posts || []).filter(p => !finished(p, e.edition, ledgerRows))
                     .map(p => ({ id: p.id, label: p.label, due: p.due,
                                  ...(p.state === 'failed' ? { failed: true } : {}) })) }))
      .filter(e => e.posts.length)
      .sort((a, b) => lastDue(a) - lastDue(b)),
  };
}

/* Has this post already gone out? By the edition and the post's id, which is
   what the record keeps; and by the story's headline, for a record written
   before it kept those. */
export function alreadyPosted(post, edition, ledgerRows = []) {
  return (ledgerRows || []).some(r =>
    (r.edition && r.edition === edition && r.post === post.id)
    || (!r.edition && r.title && post.label && r.title === post.label));
}

/* Nothing more will come of it: out, by this approval or another, or taken back. */
export const finished = (p, edition, ledgerRows = []) =>
  p.state === 'posted' || p.state === 'withdrawn' || p.state === 'moved' || alreadyPosted(p, edition, ledgerRows);

/* The story of a post was withdrawn: it, and anything made from it, is passed
   over wherever it is lined up. The entries that change, changed. */
export function takeBack(entries, edition, postId, now = Date.now(), ledgerRows = []) {
  const its = p => !p.state && (p.id === postId || String(p.id).startsWith(postId + '-')) && !alreadyPosted(p, edition, ledgerRows);
  return (entries || []).filter(e => e && e.edition === edition && (e.posts || []).some(its))
    .map(e => ({ ...e, posts: e.posts.map(p => !its(p) ? p
      : { ...p, state: 'withdrawn', at: new Date(now).toISOString() }) }));
}

/* Approved posts lined up for later, brought forward (the owner, 2026-12-23:
   "whatever comes today we post today"). `at` is when each run next looks, by
   its number, or by "run/post" for one post of it; a run not named is left as it is. In the order they stood, none
   nearer the one before it than `gapMinutes`, whichever run it is in, and none
   ever made later. The entries that change, changed. */
export function bringForward(entries, at, ledgerRows = [], { gapMinutes = 5 } = {}) {
  const when = (e, p) => at[e.run + '/' + p.id] ?? at[e.run];
  const open = (entries || []).filter(Boolean).flatMap(e => (e.posts || []).filter(p => !finished(p, e.edition, ledgerRows) && !p.state)
    .map(p => ({ run: e.run, id: p.id, was: ms(p.due), from: ms(when(e, p)) }))).filter(p => Number.isFinite(p.from))
    .sort((a, b) => a.from - b.from || a.was - b.was);
  let last = -Infinity;
  const due = new Map();
  for (const p of open) { const t = Math.max(p.from, last + gapMinutes * MIN); last = t; if (t < p.was) due.set(p.run + '|' + p.id, new Date(t).toISOString()); }
  return (entries || []).filter(e => e && (e.posts || []).some(p => due.has(e.run + '|' + p.id)))
    .map(e => ({ ...e, posts: e.posts.map(p => due.has(e.run + '|' + p.id) ? { ...p, due: due.get(e.run + '|' + p.id) } : p) }));
}

/* A post approved again — another time picked, or "post now" on one that was waiting — belongs to the newer approval,
   and the older one passes it over: without this, one put back from seven to nine went out at seven. One already being
   sent is left alone. The entries that change, changed. */
export function movedOn(entries, edition, ids, run, now = Date.now()) {
  const its = p => !p.state && ids.includes(p.id);
  return (entries || []).filter(e => e && String(e.run) !== String(run) && e.edition === edition && (e.posts || []).some(its))
    .map(e => ({ ...e, posts: e.posts.map(p => (its(p) ? { ...p, state: 'moved', by: String(run), at: new Date(now).toISOString() } : p)) }));
}

/* ── One post a turn ──────────────────────────────────────────── */

const byDue = (a, b) => ms(a.due) - ms(b.due);
const stillOpen = (entry, edition, ledgerRows) => (entry?.posts || [])
  .filter(p => !p.state && !alreadyPosted(p, edition, ledgerRows));

/* What this turn should post: the next post still lined up.
 *
 *   plan   what the owner's words mean, worked out again just now
 *   entry  this run's own file, as it stands on main — null if it is gone
 *
 * No file means there is nothing for this turn to do: the approval was
 * called off, or the turns before this one finished it. A post that went out
 * another way meanwhile — approved again with `now` — is passed over. Only a
 * post the owner's words still name is ever taken: the file says when, and
 * cannot add a post.
 */
export function next({ plan, entry = null, edition, ledgerRows = [] }) {
  if (!entry) return { go: false, reason: 'nothing left', posts: [], schedule: [] };
  const planned = plan?.posts || [];
  const open = stillOpen(entry, edition, ledgerRows)
    .filter(p => planned.some(x => x.id === p.id && x.kind !== 'reel'))
    .sort(byDue);
  if (!open.length) return { go: false, reason: 'nothing left', posts: [], schedule: [] };

  const first = open[0];
  const i = planned.findIndex(x => x.id === first.id);
  // A reel has no time of its own: it goes with the post it was made from,
  // which is the one before it in the plan.
  const posts = [planned[i]];
  if (planned[i + 1]?.kind === 'reel' && planned[i + 1].section === planned[i].section)
    posts.push(planned[i + 1]);
  return { go: true, reason: '', post: first.id, label: first.label, due: first.due,
           posts, schedule: posts.map(p => ({ id: p.id, due: first.due })), left: open.length - 1 };
}

/* Take a post, the moment before it is sent.
 *
 * Checked against main as it is this second, and pushed before the secrets
 * are read. After this no other turn will take the post, whatever happens to
 * this one — which is the point: if the sending fails half-way, nobody can
 * know whether Instagram has it, and the one thing a publisher must never do
 * is send it again to find out. `by` names the turn, so the same turn asking
 * twice (a push that had to be retried) is told yes both times.
 */
/* A post another approval is about to send: due within three minutes, or
   up to five minutes ago and not yet settled. */
const IMMINENT_BEFORE = 3 * MIN, IMMINENT_AFTER = 5 * MIN;

export function claim(entry, postId, { by, edition = entry?.edition, ledgerRows = [], now = Date.now(),
                                       others = [] } = {}) {
  if (!entry) return { ok: false, why: 'called off' };
  const p = (entry.posts || []).find(x => x.id === postId);
  if (!p) return { ok: false, why: 'not part of this approval' };
  if (alreadyPosted(p, edition, ledgerRows)) return { ok: false, why: 'already posted' };
  /* The same post, approved twice — lined up for its time, and then sent
     "now" because it had not gone out. Each approval has its own file, and
     the record only shows a post once it is OUT: for the minute between one
     run taking a post and writing it down, the other could take it too, and
     the story would go out twice. So before taking a post, look at every
     other approval of this edition: if one has taken it, or is about to —
     it is due within minutes — leave it to that one. */
  const theirs = (others || [])
    .filter(o => o && String(o.run) !== String(entry.run) && o.edition === edition)
    .flatMap(o => (o.posts || []).filter(x => x.id === postId));
  if (theirs.some(x => x.state === 'started' || x.state === 'posted'))
    return { ok: false, why: 'another approval is sending it' };
  if (theirs.some(x => !x.state && ms(x.due) - ms(now) <= IMMINENT_BEFORE && ms(now) - ms(x.due) <= IMMINENT_AFTER))
    return { ok: false, why: 'another approval is about to send it' };
  if (p.state === 'started' && by && p.by === by) return { ok: true, entry };
  if (p.state) return { ok: false, why: `already ${p.state}` };
  return { ok: true, entry: { ...entry, posts: entry.posts.map(x => x.id !== postId ? x
    : { ...x, state: 'started', by: by || null, at: new Date(now).toISOString() }) } };
}

/* Write down how a turn went, and whether the approval is finished.
 *
 * `receipt` is whether Instagram gave one. Finished means nothing is still
 * lined up — and then the file has done its job and is removed.
 */
export function settled(entry, postId, { receipt = false, edition = entry?.edition,
                                         ledgerRows = [], now = Date.now() } = {}) {
  if (!entry) return { entry: null, done: true, posted: [], failed: [] };
  const posts = (entry.posts || []).map(x => x.id !== postId ? x
    : { ...x, state: receipt ? 'posted' : 'failed', at: new Date(now).toISOString() });
  const after = { ...entry, posts };
  return {
    entry: after,
    done: stillOpen(after, edition, ledgerRows).length === 0,
    posted: posts.filter(p => p.state === 'posted').map(p => p.label || p.id),
    failed: posts.filter(p => p.state === 'failed').map(p => p.label || p.id),
  };
}
