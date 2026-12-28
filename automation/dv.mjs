#!/usr/bin/env node
/* One way in.
 *
 * Until now a day existed only as a sequence of workflow steps, and the
 * decisions in the middle of it — how the approval issue reads, what
 * `/approve top reel` posts — lived inside YAML where they could not be run
 * on a laptop. So they were always first executed in production.
 *
 *   node automation/dv.mjs offer --sha <sha> [--out work/issue.json]
 *   node automation/dv.mjs supersede --open <path> --number <n> [--out work/supersede.json]
 *   node automation/dv.mjs plan  --comment-file <path> [--sha <sha>] [--out work/plan.json]
 *   node automation/dv.mjs record --issue <n> [--plan work/plan.json]
 *   node automation/dv.mjs prune [--keep 10]
 *   node automation/dv.mjs day                 what today's edition would offer
 *   node automation/dv.mjs stamp               raise the app's version after editing index.html
 *   node automation/dv.mjs catchup --have <listing> --runs <json>   is an edition overdue?
 *   node automation/dv.mjs roundupdue --have <listing> --runs <json>  is the evening round-up due?
 *   node automation/dv.mjs readfeed [--fill]   make the public page's feed again from the record
 *   node automation/dv.mjs askagain --issues <json> --runs <json> --owner <login>   a request the line dropped?
 *
 * `offer` and `plan` do the deciding and write JSON; the workflows just hand
 * that JSON to the GitHub API. A workflow may contain checkout, node, one
 * command and a push — see docs/ARCHITECTURE.md.
 *
 * `day` is the one that was missing: it reads whatever has been rendered and
 * prints exactly what would be posted and what the owner would be warned
 * about, without GitHub and without Instagram.
 */

import { readFile, writeFile, mkdir, readdir, rm, appendFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readJson } from './lib/store.mjs';
import { load, validate, posts, prune, KEEP_EDITIONS, catchUp, idsIn, regularId } from './lib/edition.mjs';
import { approvalIssue, warningsFor, superseded, openOfferFor, breakingOffers, outOfDate } from './lib/offer.mjs';
import { plan } from './lib/plan.mjs';
import { whatToAskAgain } from './lib/askagain.mjs';
import { record } from './lib/ledger.mjs';
import { decide, sayWhen, indiaClock, indiaMidnight, GAP_MINUTES } from './lib/timing.mjs';
import { entryFor, takeBack, movedOn, bringForward, takenTimes, indexOf, isStale, next, claim, settled, turnsFor, TURN_MS } from './lib/held.mjs';
import { sleepUntil } from './lib/wait.mjs';
import { roundupCatchUp } from './lib/roundup.mjs';
import { readFeed, fillIn, FEED } from './lib/readmore.mjs';
import { secondLineOf } from './lib/compose.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1] : fallback;
}

/* The repository, from the environment GitHub provides or from the remote. */
function repoSlug() {
  const env = process.env.GITHUB_REPOSITORY;
  if (env?.includes('/')) { const [o, r] = env.split('/'); return { owner: o, repo: r }; }
  return { owner: arg('owner', 'arunvarkey'), repo: arg('repo', 'dailyvolex') };
}

async function loadEdition() {
  const edition = await load(ROOT, arg('edition'));
  const wrong = validate(edition);
  // Refuse to offer a malformed edition rather than open an issue that
  // promises something the publisher cannot post.
  if (wrong.length) throw new Error(`this edition is not fit to offer:\n  ${wrong.join('\n  ')}`);
  return edition;
}

async function write(path, data) {
  if (!path) { console.log(JSON.stringify(data, null, 2)); return; }
  await mkdir(dirname(join(ROOT, path)), { recursive: true });
  await writeFile(join(ROOT, path), JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log(`written to ${path}`);
}

const read = p => {
  try { return p ? readFileSync(join(ROOT, p), 'utf8') : ''; } catch { return ''; }
};

async function cmdOffer() {
  const edition = await loadEdition();
  const sha = arg('sha', process.env.GITHUB_SHA);
  if (!sha) throw new Error('--sha is required: the issue has to pin the commit it is showing');
  /* The full forty, not an abbreviation.
   *
   * raw.githubusercontent serves a short sha perfectly well, so an issue
   * built with one LOOKS right — every card loads. But the edition id is
   * read back out of those URLs by a pattern that wants forty hex
   * characters, and two things read it: the publisher, to pin what it is
   * about to post, and the withdrawal of stale offers. With a short sha both
   * silently fail to recognise the issue. One was rebuilt by hand that way
   * and became an offer that could not be approved and could not be
   * superseded, while looking entirely normal. */
  if (!/^[0-9a-f]{40}$/i.test(sha))
    throw new Error(`--sha must be the full 40-character commit, not "${sha}":`
      + ' the edition is read back out of the image URLs, and a short one is'
      + ' unreadable to both the publisher and the withdrawal of old offers');
  const issue = approvalIssue(edition, {
    ...repoSlug(), sha, read,
    // The GitHub issue a correction was asked for on, so the draft can point
    // back at it. Only a correction has one.
    requestedBy: arg('requested-by', null),
  });
  if (issue.body.length >= 65536)
    throw new Error(`the issue body is ${issue.body.length} characters; GitHub takes 65536`);
  /* Stories added to an edition that already has an open offer go into that
     offer. `--add-to` is the list of open issues; the answer is the number
     of the one to rewrite, or nothing — and then this is a new issue. */
  const addTo = arg('add-to', null);
  const open = addTo ? await readJson(join(ROOT, addTo), []) : null;
  const update = open ? openOfferFor(edition, Array.isArray(open) ? open : []) : null;
  if (update) console.log(`more for an offer that is already open — #${update} is rewritten`);
  await write(arg('out'), update ? { ...issue, update } : issue);
}

/* Make the open offers say what main says: `dv.mjs reoffer --open
   work/open-issues.json --out work/reoffer.json`. Which of them are out of
   date is decided in lib/offer.mjs; this finds each edition's last commit
   and writes the issue again at it. The workflow carries the answer out. */
async function cmdReoffer() {
  const { execFileSync } = await import('node:child_process');
  const open = await readJson(join(ROOT, arg('open', 'work/open-issues.json')), []);
  const lastChange = id => {
    if (!/^[A-Za-z0-9_.-]+$/.test(String(id))) return null;
    try {
      return execFileSync('git', ['log', '-1', '--format=%H', '--', `data/editions/${id}`],
        { cwd: ROOT, encoding: 'utf8' }).trim() || null;
    } catch { return null; }
  };
  const update = [];
  for (const stale of outOfDate(Array.isArray(open) ? open : [], lastChange)) {
    let edition;
    try { edition = await load(ROOT, stale.edition); } catch { continue; }      // pruned: nothing to show
    // A correction's offer carries who asked for it, which is not on disk.
    if (edition.kind === 'correction' || validate(edition).length) continue;
    /* One offer that cannot be written must not leave the others showing
       what is no longer so: it is said, and the rest are rewritten. */
    let issue;
    try { issue = approvalIssue(edition, { ...repoSlug(), sha: stale.sha, read }); }
    catch (err) { console.log(`::warning::#${stale.number} (${stale.edition}) could not be rewritten: ${err.message}`); continue; }
    update.push({ number: stale.number, edition: stale.edition, sha: stale.sha, title: issue.title, body: issue.body });
    console.log(`#${stale.number} (${stale.edition}) is rewritten at ${stale.sha.slice(0, 7)}`);
  }
  if (!update.length) console.log('every open offer shows what main holds');
  await write(arg('out'), { update });
}

/* Which older offers this one replaces. The workflow lists the open issues
   and closes what this names; which ones are stale is decided here. */
async function cmdSupersede() {
  const edition = await loadEdition();
  const open = await readJson(join(ROOT, arg('open', 'work/open-issues.json')), []);
  const n = arg('number', null);
  const close = superseded(edition, Array.isArray(open) ? open : [], {
    number: n == null ? null : Number(n),
  });
  console.log(close.length
    ? `superseding ${close.map(c => `#${c.number} (${c.edition})`).join(', ')}`
    : 'nothing older is still open');
  await write(arg('out'), { close });
}

async function cmdPlan() {
  const edition = await loadEdition();
  // From a file, never from argv. The comment is written by a person in a
  // GitHub comment and has no business passing through a shell.
  const file = arg('comment-file');
  const comment = file ? await readFile(file, 'utf8') : arg('comment', '/approve');
  const sha = arg('sha', process.env.GITHUB_SHA);
  /* The same edition as it stands on main, when the workflow could get it:
     a story withdrawn or a post changed since the offer was made is not
     posted by words written against the offer (lib/plan.mjs). */
  const currentFile = arg('current', null);
  const current = currentFile ? await readJson(join(ROOT, currentFile), null) : null;
  const decided = plan(edition, comment, {
    ...repoSlug(), sha, current,
    // Another list as it stands on main: where a story of this one was moved to (lib/plan.mjs, movedOn).
    later: id => {
      try { return JSON.parse(execFileSync('git', ['show', `origin/main:data/editions/${id}/edition.json`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] })); }
      catch { return null; }
    },
    exists: f => existsSync(join(ROOT, f)),
    /* Where the approval came from: the offer itself, or an issue the app on
       the phone opened. The workflow reads that off the event and carries it
       here; what it MEANS — whether that issue closes afterwards, and what the
       reply tells the owner to do next — is decided in lib/plan.mjs.
       Spelled as a word rather than a flag because an empty argument is
       indistinguishable from an absent one. */
    fromOffer: arg('from', 'offer') !== 'command',
  });
  if (decided.error) { console.error(`refusing to publish: ${decided.error}`); process.exit(2); }
  console.log(`posting: ${decided.labels}`);
  await write(arg('out'), decided);
}

async function cmdDay() {
  const edition = await loadEdition();
  console.log(`edition ${edition.id} (${edition.kind}), built ${edition.builtAt}\n`);
  for (const s of edition.sections) {
    console.log(`── ${s.label} (${s.id}) ──`);
    for (const st of s.stories)
      console.log(`  ${(st.tier || '?').padEnd(12)} ${st.display || st.headline}`
        + `\n  ${''.padEnd(12)} ${st.source} · ${st.corroboration} newsroom(s)`
        + `${st.photo ? ' · photo' : ' · ' + (st.backdrop || 'backdrop')}`
        + `${st.stat ? ` · stat ${st.stat.stat}` : ''}`);
    for (const p of s.posts)
      console.log(`  → ${p.kind.padEnd(8)} ${p.files.length} file(s)`
        + `${p.kind === 'reel' || p.kind === 'video' ? ` · ${p.seconds}s` : ''}`
        + `${p.alts ? ' · described' : ' · NO DESCRIPTIONS'}`);
    console.log('');
  }

  const warnings = warningsFor(edition);
  if (warnings.length) {
    console.log('⚠️  what the owner would be warned about:');
    for (const w of warnings) console.log(`  - ${w}`);
    console.log('');
  }

  console.log('what each approval would post:');
  for (const words of ['/approve', '/approve all', '/approve top reel', '/approve all reel']) {
    const d = plan(edition, words, { exists: f => existsSync(join(ROOT, f)) });
    console.log(`  ${words.padEnd(18)} ${d.error ? 'refused — ' + d.error : d.labels}`);
  }
  console.log(`\n${posts(edition).length} post(s) offered. Nothing has been published.`);
}

/* What an approval actually published, written into the permanent record.
   Runs after publish.mjs, from the approval workflow only. */
async function cmdRecord({ strict = false } = {}) {
  const edition = await loadEdition();
  const planFile = arg('plan', 'work/plan.json');
  const decided = JSON.parse(await readFile(join(ROOT, planFile), 'utf8'));
  // What publish.mjs got back from Instagram. Missing on a dry run, and a
  // post that failed leaves nothing — the record must not invent an id.
  const receipts = await readJson(join(ROOT, arg('published', 'work/published.json')), []);

  const path = join(ROOT, arg('ledger', 'data/ledger.json'));
  const before = await readJson(path, { posted: [] });
  const after = record(before, {
    edition, plan: decided,
    published: Array.isArray(receipts) ? receipts : [],
    issue: arg('issue', null),
    onlyPublished: strict,
  });
  await writeFile(path, JSON.stringify(after, null, 2) + '\n', 'utf8');
  /* And the public page's feed, made from the record that was just written:
     a post is on the page within the minute it goes out, and nothing is
     ever on the page that is not in the record. */
  await writeFile(join(ROOT, FEED), JSON.stringify(readFeed(after.posted), null, 2) + '\n', 'utf8');
  const added = after.posted.length - (before.posted?.length || 0);
  console.log(`recorded ${added} stor${added === 1 ? 'y' : 'ies'} in ${arg('ledger', 'data/ledger.json')}`);
}

/* Keep the working tree from carrying every edition ever built. The history
   keeps them regardless — an approved post has to stay fetchable from the
   commit it was pinned to — but a fresh checkout has no use for three months
   of slides. */
async function cmdPrune() {
  const keep = Math.max(1, parseInt(arg('keep', String(KEEP_EDITIONS)), 10) || KEEP_EDITIONS);
  const gone = await prune(ROOT, keep);
  console.log(gone.length ? `removed ${gone.length}: ${gone.join(', ')}` : `nothing to remove (keeping ${keep})`);
}

/* ── Holding an approval until its time ───────────────────────────
 *
 * An approval goes out at once, and several together five minutes apart
 * (lib/timing.mjs); these commands are how the run that the owner's approval
 * started carries them out, one post a turn:
 *
 *   hold    work out the times and write them down
 *   due     this turn's post: the next one still lined up
 *   until   sleep to its time
 *   claim   say this turn is taking it, the moment before it is sent
 *   settle  afterwards: record what went out, and how the turn went
 *   release the run was cancelled: stop holding what is left
 *   sooner  bring what is lined up forward, to when its run next looks
 *   unline  the owner deleted one that was waiting: it is passed over
 *
 * The times are kept in data/held/. The posts are not: they are worked out
 * again from the owner's words by the job that publishes.
 */
const HELD_DIR = 'data/held';
const HELD_INDEX = 'data/held.json';
const WAIT_JOB_SECONDS = 5.5 * 3600;      // a job may run six hours; leave room

async function heldEntries() {
  let names = [];
  try { names = await readdir(join(ROOT, HELD_DIR)); } catch { return []; }
  const out = [];
  for (const n of names.filter(n => n.endsWith('.json')).sort()) {
    const e = await readJson(join(ROOT, HELD_DIR, n), null);
    if (e && e.run && Array.isArray(e.posts)) out.push(e);
  }
  return out;
}

/* Rebuild the index from the files, dropping the ones long past. */
async function writeHeldIndex(now = Date.now()) {
  for (const e of await heldEntries())
    if (isStale(e, now)) await rm(join(ROOT, HELD_DIR, `${e.run}.json`), { force: true });
  const index = indexOf(await heldEntries(), now, (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] }))?.posted || []);
  await writeFile(join(ROOT, HELD_INDEX), JSON.stringify(index, null, 2) + '\n', 'utf8');
  return index;
}

async function output(pairs) {
  if (!process.env.GITHUB_OUTPUT) return;
  await appendFile(process.env.GITHUB_OUTPUT,
    Object.entries(pairs).map(([k, v]) => `${k}=${String(v).replace(/[\r\n]+/g, ' ')}`).join('\n') + '\n');
}

async function cmdHold() {
  const edition = await loadEdition();
  const decided = JSON.parse(await readFile(join(ROOT, arg('plan', 'work/plan.json')), 'utf8'));
  const run = arg('run', process.env.GITHUB_RUN_ID || 'local');
  const now = Date.now();

  // One time per story: a reel goes with the post it was made from.
  const stories = decided.posts.filter(p => p.kind !== 'reel');
  const ledger = await readJson(join(ROOT, 'data/ledger.json'), { posted: [] });
  const taken = takenTimes(await heldEntries(), ledger.posted || [],
    { now, gapMinutes: GAP_MINUTES, except: run, since: indiaMidnight(now) });
  const times = decide(stories.map(p => p.id),
    { now, kind: edition.kind, rightNow: !!decided.now, evening: !!decided.evening, set: decided.at || null, taken });
  const dueOf = new Map(times.map(t => [t.id, t.due]));

  let last = new Date(now).toISOString();
  const posts = decided.posts.map(p => {
    const due = dueOf.get(p.id) || last;
    last = due;
    return { id: p.id, label: p.label, due };
  });
  const held = times.some(t => t.held);
  const first = Math.min(...posts.map(p => Date.parse(p.due)));
  const finalDue = Math.max(...posts.map(p => Date.parse(p.due)));

  // Written for every approval, not only one that waits. The turns that
  // post take one post each and have to agree on which: this file is where
  // each says what it has taken, and it is gone when the last is done.
  const file = join(ROOT, HELD_DIR, `${run}.json`);
  await mkdir(join(ROOT, HELD_DIR), { recursive: true });
  await writeFile(file, JSON.stringify(entryFor({
    run, runUrl: arg('run-url', null), issue: arg('issue', null), from: arg('from', 'offer'),
    edition: edition.id, sha: arg('sha', null), words: decided.asked?.join(' ') || '',
    now, posts: posts.filter(p => stories.some(st => st.id === p.id)),
  }), null, 2) + '\n', 'utf8');
  // Approved before, and waiting: this approval has it now (lib/held.mjs, movedOn).
  for (const e of movedOn(await heldEntries(), edition.id, stories.map(p => p.id), run, now))
    await writeFile(join(ROOT, HELD_DIR, `${e.run}.json`), JSON.stringify(e, null, 2) + '\n', 'utf8');
  await writeHeldIndex(now);

  // How long the waiting jobs sleep. The last stretch — under a minute and a
  // half — is left for the job that publishes, which waits to the second.
  const wait = Math.max(0, Math.floor((first - now) / 1000) - 90);
  const wait1 = Math.min(wait, WAIT_JOB_SECONDS);
  const wait2 = Math.min(Math.max(0, wait - wait1), WAIT_JOB_SECONDS);

  const several = posts.length > 1 && finalDue - first > 60000;
  const say = !held ? 'now'
    : sayWhen(new Date(first), now) + (several ? `, the last at ${indiaClock(new Date(finalDue))}` : '');
  await write(arg('out', 'work/when.json'), { held, posts, first: new Date(first).toISOString(), say });
  // One turn a story. A list, because that is what a workflow can count.
  // More where a post is further off than one turn can wait (lib/held.mjs).
  const dues = posts.filter(p => stories.some(st => st.id === p.id)).map(p => p.due);
  const turns = JSON.stringify(Array.from({ length: turnsFor(dues, now + (wait1 + wait2) * 1000) }, (_, i) => i + 1));
  await output({ go: held ? 'held' : 'now', wait1, wait2, say, turns });
  console.log(held ? `held: goes out at ${say}` : 'not held: goes out now');
}

async function cmdDue() {
  const edition = await loadEdition();
  const planFile = join(ROOT, arg('plan', 'work/plan.json'));
  const decided = JSON.parse(await readFile(planFile, 'utf8'));
  const run = arg('run', process.env.GITHUB_RUN_ID || 'local');
  // Both as they stand on main this minute, handed in as files: the working
  // tree's data/ is pinned to the commit that was approved.
  const entry = await readJson(join(ROOT, arg('held-file', 'work/held-now.json')), null);
  const ledger = await readJson(join(ROOT, arg('ledger', 'work/ledger-now.json')), { posted: [] });

  const n = next({
    plan: decided, entry: entry && String(entry.run) === String(run) ? entry : null,
    edition: edition.id, ledgerRows: ledger.posted || [],
  });
  /* Further off than this turn can wait: it waits what it can and ends, having
     taken nothing, and the next turn looks again. */
  const now = Date.now();
  if (n.go && Date.parse(n.due) - now > TURN_MS + 5 * 60000) {
    await write(arg('out', 'work/schedule.json'), { posts: [{ id: n.post, due: new Date(now + TURN_MS).toISOString() }] });
    await output({ go: 'later', reason: `${n.post} goes out at ${indiaClock(n.due)} IST; the next turn waits for it`, post: '', label: '', left: n.left ?? 0 });
    console.log(`not yet — ${n.post} is for ${indiaClock(n.due)} IST: this turn waits ${TURN_MS / 3600000} hours and hands over`);
    return;
  }
  if (n.go) {
    // The plan the publisher reads is this turn's post and nothing else.
    // What the whole approval was is kept beside it, for the issue.
    await writeFile(planFile, JSON.stringify({ ...decided, posts: n.posts,
      labels: n.posts.filter(p => p.kind !== 'reel').map(p => p.label).join(', '),
      approved: decided.approved || decided.labels }, null, 2) + '\n', 'utf8');
    await write(arg('out', 'work/schedule.json'), { posts: n.schedule });
  }
  await output({ go: n.go ? 'yes' : 'no', reason: n.reason, post: n.post || '',
                 label: n.label || '', left: n.left ?? 0 });
  console.log(n.go ? `this turn: ${n.post} at ${indiaClock(n.due)} IST — ${n.left} more after it`
                   : `nothing for this turn — ${n.reason}`);
}

/* Take the post, the moment before it is sent. Run through push-shared.sh,
   so it is decided against main as it is this second and is on main before
   the secrets are read. Says go=no, and changes nothing, when the post is no
   longer this turn's to send. */
async function cmdClaim() {
  const run = arg('run', process.env.GITHUB_RUN_ID || 'local');
  const file = join(ROOT, HELD_DIR, `${run}.json`);
  const entry = await readJson(file, null);
  const ledger = await readJson(join(ROOT, 'data/ledger.json'), { posted: [] });
  // Every approval in flight, as main has them this second: the same post
  // may be lined up in another, and must not be sent by both.
  const c = claim(entry, arg('post'), { by: arg('by', null), ledgerRows: ledger.posted || [],
                                        others: await heldEntries() });
  if (c.ok) {
    await writeFile(file, JSON.stringify(c.entry, null, 2) + '\n', 'utf8');
    await writeHeldIndex();
  }
  await output({ go: c.ok ? 'yes' : 'no', why: c.why || '' });
  console.log(c.ok ? `taken: ${arg('post')}` : `not sending ${arg('post')} — ${c.why}`);
}

async function cmdUntil() {
  const s = await readJson(join(ROOT, arg('schedule', 'work/schedule.json')), { posts: [] });
  const first = Math.min(...(s.posts || []).map(p => Date.parse(p.due)).filter(Number.isFinite));
  if (Number.isFinite(first)) await sleepUntil(first);
}

/* Stop holding an approval without posting it: the run was cancelled. */
async function cmdRelease() {
  const run = arg('run', process.env.GITHUB_RUN_ID || 'local');
  await rm(join(ROOT, HELD_DIR, `${run}.json`), { force: true });
  await writeHeldIndex();
  console.log(`no longer holding anything for run ${run}`);
}

/* The owner deletes a post that is approved and waiting: it is passed over when its time comes. The words are the
   owner's request ("/remove india-3 boring"), from a file; anything else asked for changes nothing here. */
async function cmdUnline() {
  const { asked } = await import('./lib/revise.mjs');
  const ask = asked(await readFile(join(ROOT, arg('words-file', 'work/words.txt')), 'utf8')), id = arg('edition');
  if (ask.what !== 'remove' || !ask.post || !/^[A-Za-z0-9_.-]+$/.test(String(id || ''))) { console.log('nothing to take out of the line'); return; }
  const changed = takeBack(await heldEntries(), id, ask.post);
  for (const e of changed) await writeFile(join(ROOT, HELD_DIR, `${e.run}.json`), JSON.stringify(e, null, 2) + '\n', 'utf8');
  if (changed.length) await writeHeldIndex();
  console.log(changed.length ? `${ask.post} is out of the line` : `${ask.post} was not lined up`);
}

/* Bring what is approved and lined up forward. A run asleep cannot be woken:
   it looks at this file each time a turn of it begins, five hours apart at
   most, and posts what is due. So a post is given the time its run next looks
   (--at "<run>=<iso>,…"), five minutes between one and the next; and a time is
   only ever made sooner. WHAT goes out is not touched: that is the approval's. */
async function cmdSooner() {
  const at = Object.fromEntries(String(arg('at', '')).split(',').filter(Boolean).map(x => { const i = x.indexOf('='); return [x.slice(0, i).trim(), x.slice(i + 1).trim()]; }));
  const ledger = (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];
  const out = bringForward(await heldEntries(), at, ledger, { gapMinutes: GAP_MINUTES });
  for (const e of out) {
    await writeFile(join(ROOT, HELD_DIR, `${e.run}.json`), JSON.stringify(e, null, 2) + '\n', 'utf8');
    for (const p of e.posts) if (!p.state) console.log(`${p.id}: ${indiaClock(p.due)} IST, ${p.due}`);
  }
  await writeHeldIndex();
  console.log(`${out.length} approval(s) brought forward`);
}

async function cmdSettle() {
  // What went out is recorded — only what went out, so a post that failed
  // is left free to be approved again.
  await cmdRecord({ strict: true });
  const run = arg('run', process.env.GITHUB_RUN_ID || 'local');
  const post = arg('post', null);
  const file = join(ROOT, HELD_DIR, `${run}.json`);
  const entry = await readJson(file, null);
  const receipts = await readJson(join(ROOT, arg('published', 'work/published.json')), []);
  const ledger = await readJson(join(ROOT, 'data/ledger.json'), { posted: [] });
  const out = settled(entry, post, {
    receipt: Array.isArray(receipts) && receipts.some(r => r.post === post && r.mediaId),
    ledgerRows: ledger.posted || [],
  });
  // Finished: the file has done its job. Otherwise it says what is left.
  if (out.done || !out.entry) await rm(file, { force: true });
  else await writeFile(file, JSON.stringify(out.entry, null, 2) + '\n', 'utf8');
  await writeHeldIndex();
  await output({ done: out.done ? 'yes' : 'no',
                 posted: out.posted.join(', '), failed: out.failed.join(', ') });
  console.log(out.done ? `finished: ${out.posted.length} posted, ${out.failed.length} did not go out`
                       : 'recorded; more to go out');
}

/* Is the watch busy — is a breaking story still waiting for an answer — and
   which open breaking offers are finished with. lib/offer.mjs decides. */
async function cmdBreaking() {
  const open = await readJson(join(ROOT, arg('open', 'work/open-breaking.json')), []);
  const ledger = await readJson(join(ROOT, 'data/ledger.json'), { posted: [] });
  const out = breakingOffers(Array.isArray(open) ? open : [], ledger.posted || []);
  await write(arg('out', 'work/breaking.json'), out);
  await output({ busy: out.busy ? 'yes' : 'no' });
  console.log(out.busy ? `${out.waiting} breaking stories are still waiting for an answer`
    : `${out.waiting ? `${out.waiting} breaking waiting, and the watch looks on` : 'nothing breaking is waiting'}${out.close.length ? ` — closing ${out.close.map(c => '#' + c.number).join(', ')}` : ''}`);
}

/* Is an edition overdue, and should whatever has just woken start the
   builder? Decided by lib/edition.mjs; this reads the two lists it needs —
   the editions that exist, and the builder's recent runs — and says. */
async function cmdCatchup() {
  const have = idsIn(read(arg('have', 'work/editions.txt')));
  let runs = [];
  try { runs = JSON.parse(read(arg('runs', 'work/daily-runs.json')) || '[]'); } catch { runs = []; }
  const now = arg('now') ? new Date(arg('now')) : new Date();
  /* The edition whose turn it is, as it stands on main: when it was made
     and when it was last added to. Read from main rather than from this
     checkout, which is the commit the run was started at. */
  const id = regularId({ at: now });
  let current = null;
  const given = arg('current', null);
  try {
    current = JSON.parse(given ? read(given) : execFileSync('git',
      ['show', `origin/main:data/editions/${id}/edition.json`],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }));
  } catch { try { current = JSON.parse(read(`data/editions/${id}/edition.json`)); } catch { current = null; } }
  const out = catchUp({ at: now, have, runs,
    current: current ? { id: current.id, builtAt: current.builtAt, toppedAt: current.toppedAt } : null });
  console.log(out.why);
  await output({ start: out.start ? 'yes' : 'no', slot: out.slot || '' });
}

/* A request of the owner's that the line dropped (lib/askagain.mjs): which
   one to ask again for, if any, now. The workflow gathers the open issues
   and the line's unfinished runs; this decides. */
async function cmdAskAgain() {
  const json = (path, fallback) => { try { return JSON.parse(read(path) || 'null') ?? fallback; } catch { return fallback; } };
  const out = whatToAskAgain({ issues: json(arg('issues', 'work/requests.json'), []), runs: json(arg('runs', 'work/line.json'), []),
    owner: arg('owner', ''), now: arg('now') ? Date.parse(arg('now')) : Date.now(), asked: json(arg('asked', 'work/asked.json'), []) });
  console.log(out.why);
  await output({ issue: out.issue ? String(out.issue) : '' });
}

/* Is the evening round-up due, and should whatever has just woken start its
   builder? Decided by lib/roundup.mjs; this reads the two lists it needs —
   the editions that exist, and that builder's recent runs — and says. */
async function cmdRoundupDue() {
  const have = idsIn(read(arg('have', 'work/editions.txt')));
  let runs = [];
  try { runs = JSON.parse(read(arg('runs', 'work/roundup-runs.json')) || '[]'); } catch { runs = []; }
  const now = arg('now') ? new Date(arg('now')) : new Date();
  const out = roundupCatchUp({ at: now, have, runs });
  console.log(out.why);
  await output({ start: out.start ? 'yes' : 'no' });
}

/* Make the public page's feed again from the record — and, with --fill,
   give the rows written before the record kept a line and a link the ones
   their editions still hold. The record is the only thing it reads that
   decides what is on the page. */
async function cmdReadFeed() {
  const path = join(ROOT, arg('ledger', 'data/ledger.json'));
  const ledger = await readJson(path, { posted: [] });
  if (process.argv.includes('--fill')) {
    const byId = new Map();
    let names = [];
    try { names = await readdir(join(ROOT, 'data/editions')); } catch { /* none */ }
    for (const n of names) {
      const ed = await readJson(join(ROOT, 'data/editions', n, 'edition.json'), null);
      if (ed?.id) byId.set(ed.id, ed);
    }
    const filled = fillIn(ledger.posted || [], byId, { secondLine: secondLineOf });
    if (filled) await writeFile(path, JSON.stringify(ledger, null, 2) + '\n', 'utf8');
    console.log(`${filled} row(s) given a line and a link from their editions`);
  }
  const feed = readFeed(ledger.posted || []);
  await writeFile(join(ROOT, FEED), JSON.stringify(feed, null, 2) + '\n', 'utf8');
  console.log(`${feed.stories.length} stor${feed.stories.length === 1 ? 'y' : 'ies'} on the public page`);
}

/* Raise the app's version when the app has changed. Run after editing
   index.html; a test fails until it has been. */
async function cmdStamp() {
  const { stamp } = await import('./lib/appversion.mjs');
  const page = join(ROOT, 'index.html'), lockFile = join(ROOT, 'automation/app.lock.json');
  const html = await readFile(page, 'utf8');
  const lock = await readJson(lockFile, null);
  const today = new Date().toISOString().slice(0, 10);
  const out = stamp(html, lock, today);
  if (!out.changed) { console.log(`the app is unchanged — still ${lock.build}`); return; }
  await writeFile(page, out.html, 'utf8');
  await writeFile(lockFile, JSON.stringify(out.lock, null, 2) + '\n', 'utf8');
  console.log(`the app is now ${out.lock.build}`);
}

/* Take a story off offer: `dv.mjs withdraw --edition <id> --post india-13
   --why "…"`. See withdraw() in lib/edition.mjs for what that does and why
   the story is left where it stands. Changes the edition on disk; whoever
   ran it commits and pushes. */
async function cmdWithdraw() {
  const { withdraw, saveInPlace } = await import('./lib/edition.mjs');
  const id = arg('edition'), post = arg('post'), why = arg('why'), expect = arg('expect');
  if (!id || !post || !why) throw new Error('usage: dv.mjs withdraw --edition <id> --post <id> --why "<reason>" [--expect "<words of its headline>"]');
  const edition = await load(ROOT, id);
  // Which headline it is, said — and, with --expect, checked — before it goes.
  const named = (edition.sections || []).flatMap(s => s.posts || []).find(p => p.id === post && p.kind === 'carousel');
  /* The owner has approved it and it is waiting its turn. That is theirs to take back, not whoever is tidying a list:
     on 2026-12-23 an older Reel was withdrawn for a newer one, and with it, unasked, went cards with an approval on
     them (they had gone out the night before, so nothing was lost). `--approved` when they have said so, or when it
     is wrong and must not go out. */
  const rows = (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];
  const back = takeBack(await heldEntries(), id, post, Date.now(), rows);
  if (back.length && !process.argv.includes('--approved')) throw new Error(`${post} is approved and waiting to go out (${back.map(e => e.runUrl || e.run).join(', ')}): only the owner takes it back — with their word, or if it is wrong, add --approved`);
  if (!withdraw(edition, post, why, { expect })) throw new Error(`${post} is not on offer in ${id}`);
  // The app is told to fetch this edition afresh; the phone is not pointed
  // at it (it may not be today's).
  edition.revisedAt = new Date().toISOString();
  await saveInPlace(ROOT, edition);
  // Lined up already: passed over, and its place in the day is free again.
  for (const e of back) await writeFile(join(ROOT, HELD_DIR, `${e.run}.json`), JSON.stringify(e, null, 2) + '\n', 'utf8');
  await writeHeldIndex();
  console.log(`${post} (“${named?.story || '?'}”) is withdrawn from ${id}: ${why}${back.length ? ' — it was lined up, and its place is free again' : ''}`);
  // Lakshadweep, 2026-12-22: the party's protest was taken back, and nobody asked what it was about (lib/select.mjs, takenAsTalk).
  if ((await import('./lib/select.mjs')).takenAsTalk(why)) console.log('  talk is taken back: now look up WHAT IT WAS ABOUT. If something is happening to people there, tell that (from-story.mjs)');
}
/* The list of what is lined up, written again from the files and the record. */
async function cmdHeldIndex() {
  const x = await writeHeldIndex();
  console.log(`${x.held.flatMap(e => e.posts).length} post(s) lined up`);
}

const COMMANDS = { offer: cmdOffer, reoffer: cmdReoffer, supersede: cmdSupersede, plan: cmdPlan, withdraw: cmdWithdraw, 'held-index': cmdHeldIndex,
                   record: cmdRecord, prune: cmdPrune, day: cmdDay, stamp: cmdStamp,
                   hold: cmdHold, due: cmdDue, until: cmdUntil, settle: cmdSettle,
                   release: cmdRelease, sooner: cmdSooner, unline: cmdUnline, catchup: cmdCatchup, claim: cmdClaim,
                   breaking: cmdBreaking, roundupdue: cmdRoundupDue, readfeed: cmdReadFeed, askagain: cmdAskAgain };

async function main() {
  const name = process.argv[2];
  const cmd = COMMANDS[name];
  if (!cmd) {
    console.error(`usage: dv.mjs <${Object.keys(COMMANDS).join('|')}> [options]`);
    process.exit(1);
  }
  await cmd();
}

main().catch(err => { console.error(`${process.argv[2] || 'dv'} failed: ${err.message}`); process.exit(1); });
