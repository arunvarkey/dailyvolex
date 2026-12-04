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
    posts: posts.map(p => ({ id: p.id, label: p.label || p.id, due: p.due })),
  };
}

/* When the last post of an entry is due. */
export const lastDue = e => Math.max(0, ...(e?.posts || []).map(p => ms(p.due)).filter(Number.isFinite));

/* Entries that are no longer anybody's business: every post in them was due
   hours ago. Whether they went out is the ledger's to say, not this file's. */
export function isStale(entry, now = Date.now(), afterHours = 6) {
  return lastDue(entry) < ms(now) - afterHours * 3600000;
}

/* Every time already spoken for: what is being held, and what went out in
   the last little while. The next approval keeps clear of all of them. */
export function takenTimes(entries = [], ledgerRows = [], { now = Date.now(), gapMinutes = 20, except = null } = {}) {
  const from = ms(now) - gapMinutes * MIN;
  const held = entries
    .filter(e => e && String(e.run) !== String(except))
    .flatMap(e => (e.posts || []).map(p => ms(p.due)));
  const posted = (ledgerRows || []).map(r => ms(r.posted));
  return [...held, ...posted].filter(t => Number.isFinite(t) && t >= from)
    .map(t => new Date(t).toISOString());
}

/* The index the app reads. */
export function indexOf(entries = [], now = Date.now()) {
  // Nothing in here but the entries: an index that carried the time it was
  // written would differ every time it was rebuilt, and every approval would
  // push a commit to say that nothing had changed.
  return {
    held: entries.filter(e => e && !isStale(e, now))
      .sort((a, b) => lastDue(a) - lastDue(b))
      .map(e => ({ run: e.run, runUrl: e.runUrl, issue: e.issue, edition: e.edition,
                   heldAt: e.heldAt, posts: e.posts })),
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

/* What the run that held an approval should do when it wakes.
 *
 *   plan     what the owner's words mean, worked out again just now
 *   entry    this run's own file, as it stands on main — null if it is gone
 *   wasHeld  whether this run held anything at all
 *
 * A held approval whose file is gone was called off, and posts nothing. A
 * post that went out meanwhile — approved again with `now` — is not posted a
 * second time.
 */
export function wake({ plan, entry = null, wasHeld = false, edition, ledgerRows = [], now = Date.now() }) {
  const posts = plan?.posts || [];
  if (wasHeld && !entry)
    return { go: false, reason: 'called off', posts: [], schedule: [] };

  const dueOf = new Map((entry?.posts || []).map(p => [p.id, p.due]));
  const remaining = posts.filter(p => !alreadyPosted(p, edition, ledgerRows));
  if (!remaining.length)
    return { go: false, reason: 'already posted', posts: [], schedule: [] };

  const at = new Date(now).toISOString();
  // A reel has no time of its own: it goes with the post it was made from,
  // which is the one before it in the plan.
  let last = at;
  const schedule = remaining.map(p => {
    const due = dueOf.get(p.id) || (p.kind === 'reel' ? last : at);
    last = due;
    return { id: p.id, due };
  });
  return { go: true, reason: '', posts: remaining, schedule };
}
