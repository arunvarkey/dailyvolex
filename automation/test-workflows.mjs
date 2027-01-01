#!/usr/bin/env node
/* Tests for the workflows themselves.
 *
 * The scripts inside a workflow only ever run on GitHub, which means they are
 * usually first executed in production — and a throw there fails the job after
 * it has already done all the work. These parse the workflow files, run their
 * embedded scripts against the real data with the GitHub API stubbed, and
 * check the safety conditions that keep publishing gated.
 *
 * Requires a rendered shortlist:
 *   node automation/shortlist.mjs --fixtures && node automation/render.mjs --carousel
 *   node automation/caption.mjs --index 0
 *   node automation/test-workflows.mjs
 */

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const fs = require('node:fs');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

let yaml;
try { yaml = require('js-yaml'); }
catch {
  console.log('SKIP  js-yaml is not installed — `npm i -D js-yaml` to run these');
  process.exit(0);
}

let passed = 0, failed = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { passed++; console.log(`PASS  ${name}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? `  [${detail}]` : ''}`); }
};

const load = f => yaml.load(fs.readFileSync(join(ROOT, '.github/workflows', f), 'utf8'));
const docs = {};
for (const f of ['daily.yml', 'approve.yml', 'token-check.yml', 'watch.yml',
                 'correct.yml', 'insights.yml', 'roundup.yml', 'motion.yml', 'probe-voice.yml', 'comments.yml', 'auto.yml']) {
  try { docs[f] = load(f); ok(`${f} parses`, true); }
  catch (e) { ok(`${f} parses`, false, e.message); }
}
// YAML 1.1 reads a bare `on:` as boolean true, so accept either.
const on = d => d?.on ?? d?.[true];

/* ── Nothing can publish except an approved comment ───────────── */

const a = docs['approve.yml'];
const cond = a?.jobs?.publish?.if || '';
/* The property that matters is not how many triggers there are, it is that
   none of them can fire without a person: no schedule, no push, no dispatch.
   Approving from the app added a second trigger, and a test pinned to the
   exact list would have read as a safety failure when nothing unsafe had
   changed. */
ok('publishing can only be triggered by a person', (() => {
  const triggers = Object.keys(on(a) || {});
  const machine = ['schedule', 'push', 'workflow_dispatch', 'repository_dispatch',
                   'workflow_run', 'pull_request', 'pull_request_target'];
  return triggers.length > 0 && !triggers.some(t => machine.includes(t));
})(), JSON.stringify(Object.keys(on(a) || {})));
ok('publishing requires the repository owner',
  /comment\.user\.login == github\.repository_owner/.test(cond));
ok('publishing requires the word /approve',
  /startsWith\(github\.event\.comment\.body, '\/approve'\)/.test(cond));
ok('publishing requires the approval label', /awaiting-approval/.test(cond));
ok('publishing requires an open issue', /issue\.state == 'open'/.test(cond));

const secretSteps = (a?.jobs?.publish?.steps || [])
  .filter(s => JSON.stringify(s.env || {}).includes('IG_'));
ok('exactly one step is given the Instagram secrets', secretSteps.length === 1, `${secretSteps.length}`);
/* Facebook is posted to by that same step, after Instagram (lib/facebook.mjs;
   automation/test-publish.mjs holds the order). It began with no secret of
   its own; it has one now (2026-12-11), so that making a key for the Page
   can never be what breaks Instagram's — and still no second place that can
   post: the key is handed to the one step, written once. */
ok('the Facebook Page has a key of its own and no step of its own: the one step that posts is handed it, and nothing else in this workflow is', (() => {
  const text = fs.readFileSync(join(ROOT, '.github/workflows/approve.yml'), 'utf8');
  const named = [...text.matchAll(/secrets\.([A-Z_]+)/g)].map(m => m[1]).filter(n => n !== 'GITHUB_TOKEN');
  const withFb = Object.values(a?.jobs || {}).flatMap(j => j.steps || []).filter(st => JSON.stringify(st.env || {}).includes('FB_'));
  return [...new Set(named)].filter(n => !n.startsWith('THREADS_')).sort().join() === 'FB_ACCESS_TOKEN,IG_ACCESS_TOKEN,IG_USER_ID'
    && (text.match(/secrets\.FB_/g) || []).length === 1 && !/FACEBOOK_/.test(text)
    && withFb.length === 1 && withFb[0] === secretSteps[0]
    && secretSteps.length === 1 && /publish\.mjs --plan/.test(secretSteps[0].run || '');
})());
/* 2026-12-20, "how will you be able to see all the insights from insta facebook and threads":
   the morning's measuring is handed the Facebook and Threads keys too — in the one step that
   asks how the posts did, and that step's script asks and never posts. */
const measuringOnly = key => {
  const doc = docs['insights.yml'];
  const steps = Object.values(doc?.jobs || {}).flatMap(j => j.steps || []);
  const given = steps.filter(st => JSON.stringify(st.env || {}).includes(key));
  const script = fs.readFileSync(join(ROOT, 'automation/insights.mjs'), 'utf8');
  return given.length === 1 && /node automation\/insights\.mjs --after-hours/.test(given[0].run || '') && !/--apply/.test(given[0].run || '')
    && !/method:\s*['"]POST/.test(script) && !/import[^;]*publish/.test(script);
};
ok('the morning\'s measuring is given the Facebook and Threads keys in its one asking step, which never posts',
  measuringOnly('FB_ACCESS_TOKEN') && measuringOnly('THREADS_ACCESS_TOKEN'));
ok('no other workflow is given the Facebook key, and its check reads it and nothing more', fs.readdirSync(join(ROOT, '.github/workflows'))
  .filter(f => !['approve.yml', 'auto.yml', 'facebook-check.yml', 'token-check.yml', 'insights.yml', 'comments.yml', 'still-up.yml'].includes(f))
  .every(f => !/FB_ACCESS_TOKEN/.test(fs.readFileSync(join(ROOT, '.github/workflows', f), 'utf8')))
  && (fs.readFileSync(join(ROOT, '.github/workflows/facebook-check.yml'), 'utf8').match(/secrets\.FB_ACCESS_TOKEN/g) || []).length === 1);
/* Threads is another service with a key of its own (lib/threads.mjs), so it
   did add a secret — and no step: its key is handed to the one step that is
   handed Instagram's, written once, and to nothing else in this workflow. */
ok('posting to Threads added its own key and no step: the one step that reads Instagram’s reads it, and nothing else does', (() => {
  const text = fs.readFileSync(join(ROOT, '.github/workflows/approve.yml'), 'utf8');
  const named = [...new Set([...text.matchAll(/secrets\.([A-Z_]+)/g)].map(m => m[1]).filter(n => n !== 'GITHUB_TOKEN'))].sort().join();
  const withThreads = Object.values(a?.jobs || {}).flatMap(j => j.steps || []).filter(st => JSON.stringify(st.env || {}).includes('THREADS_'));
  return named === 'FB_ACCESS_TOKEN,IG_ACCESS_TOKEN,IG_USER_ID,THREADS_ACCESS_TOKEN,THREADS_USER_ID'
    && (text.match(/secrets\.THREADS_/g) || []).length === 2
    && withThreads.length === 1 && withThreads[0] === secretSteps[0];
})());
ok('the Threads check reads and cannot post', (() => {
  const text = fs.readFileSync(join(ROOT, '.github/workflows/threads-check.yml'), 'utf8');
  const script = fs.readFileSync(join(ROOT, 'automation/threads-check.mjs'), 'utf8');
  return !/publish\.mjs/.test(text) && !/IG_/.test(text) && /contents: read/.test(text) && !/contents: write|issues: write/.test(text)
    && (text.match(/secrets\./g) || []).length === 1 && /secrets\.THREADS_ACCESS_TOKEN/.test(text)
    && !/method:\s*'POST'|postToThreads|\bpost\(|threads_publish\b|\/threads['`]/.test(script);
})());
ok('no other workflow is given the Threads key', fs.readdirSync(join(ROOT, '.github/workflows'))
  .filter(f => !['approve.yml', 'auto.yml', 'threads-check.yml', 'token-check.yml', 'insights.yml', 'comments.yml', 'still-up.yml'].includes(f))
  .every(f => !/THREADS_/.test(fs.readFileSync(join(ROOT, '.github/workflows', f), 'utf8'))));
/* The weekly check watches the Page's key as it watches Instagram's: it asks
   how long the key lasts and opens a reminder, and it can write to issues
   and to nothing else. */
ok('the weekly check is handed the Facebook key to ask how long it lasts, and cannot post or write to the repository', (() => {
  const text = fs.readFileSync(join(ROOT, '.github/workflows/token-check.yml'), 'utf8');
  const script = fs.readFileSync(join(ROOT, 'automation/token-check.mjs'), 'utf8');
  return (text.match(/secrets\.FB_ACCESS_TOKEN/g) || []).length === 1 && /--key FB_ACCESS_TOKEN/.test(text)
    && !/publish\.mjs/.test(text) && !/contents:\s*write/.test(text) && /issues: write/.test(text)
    && /facebook-key-expiry/.test(text) && /Instagram is not affected/.test(text)
    && !/method:\s*'POST'/.test(script) && /KEYS\.includes/.test(script);
})());
/* And the Threads key, asked of Threads, with a reminder of its own — the
   key the weekly check is handed, once, and nothing it can post with. */
ok('the weekly check is handed the Threads key to ask how long it lasts, and cannot post or write to the repository', (() => {
  const text = fs.readFileSync(join(ROOT, '.github/workflows/token-check.yml'), 'utf8');
  return (text.match(/secrets\.THREADS_ACCESS_TOKEN/g) || []).length === 1 && /--key THREADS_ACCESS_TOKEN/.test(text)
    && !/secrets\.THREADS_USER_ID/.test(text)
    && /threads-key-expiry/.test(text) && /Only Threads is missing them/.test(text)
    && !/publish\.mjs/.test(text) && !/contents:\s*write/.test(text);
})());
ok('the Facebook check reads and cannot post', (() => {
  const text = fs.readFileSync(join(ROOT, '.github/workflows/facebook-check.yml'), 'utf8');
  const script = fs.readFileSync(join(ROOT, 'automation/facebook-check.mjs'), 'utf8');
  return !/publish\.mjs/.test(text) && !/IG_USER_ID/.test(text) && /contents: read/.test(text) && !/contents: write|issues: write/.test(text)
    && !/method:\s*'POST'|postToPage|\bpost\(/.test(script);
})());

/* ── An approval waits for a good time, inside its own run ───────
 *
 * Approving means "post at the next good time for the people reading". The
 * easy way to build that is a queue and a second workflow on a timer that
 * drains it — and then something other than the owner's approval can cause
 * a post, which is the one thing this repository exists to prevent. So the
 * waiting is done by the run the approval started. These are the properties
 * that make that true, and keep it true. */
const jobsOfApprove = Object.entries(a?.jobs || {});
const oneLine = v => String(v || '').replace(/\s+/g, ' ').trim();
ok('across every job, still exactly one step is given the Instagram secrets', (() => {
  const all = jobsOfApprove.flatMap(([name, j]) => (j.steps || [])
    .filter(st => JSON.stringify(st.env || {}).includes('IG_')).map(() => name));
  return all.length === 1 && all[0] === 'publish';
})());
ok('nothing in the publisher is a timer, a queue-drainer or a dispatch', (() => {
  const text = JSON.stringify(a);
  return !/schedule|workflow_dispatch|repository_dispatch|workflow_run/.test(JSON.stringify(Object.keys(on(a) || {})))
    && !/createWorkflowDispatch|createDispatchEvent/.test(text);
})());
ok('the job that decides and the job that posts are behind the same gate', (() => {
  const gate = oneLine(a?.jobs?.decide?.if);
  return gate.length > 100 && oneLine(a?.jobs?.publish?.if).includes(gate)
    && /repository_owner/.test(gate) && /awaiting-approval/.test(gate);
})(), 'the job with the secrets does not post on another job’s say-so');
ok('they read the approval with the very same steps', (() => {
  const reading = j => JSON.stringify((j?.steps || []).slice(0, 5));
  const names = (a?.jobs?.decide?.steps || []).slice(0, 5).map(st => st.name || st.uses);
  return reading(a?.jobs?.decide) === reading(a?.jobs?.publish)
    && names.includes('Work out what is being approved') && names.includes('Work out what was approved');
})(), 'what is posted is worked out again from the owner’s words, not carried across');
ok('the waiting jobs wait and do nothing else', (() => {
  return ['wait', 'wait-more'].every(name => {
    const j = a?.jobs?.[name];
    const steps = j?.steps || [];
    return steps.length === 1 && /sleep/.test(steps[0].run || '') && !steps[0].uses
      && !/git |node |curl/.test(steps[0].run || '');
  });
})());
ok('no job is asked to run longer than a job may', (() => {
  return jobsOfApprove.every(([, j]) => (j['timeout-minutes'] || 360) < 360);
})(), 'six hours is the limit; a job cut off by it posts nothing and says nothing');
ok('the wait is split, because the night is longer than one job', (() => {
  return oneLine(a?.jobs?.wait?.if).includes("needs.decide.outputs.go == 'held'")
    && oneLine(a?.jobs?.['wait-more']?.if).includes('wait2')
    && JSON.stringify(a?.jobs?.['wait-more']?.needs) === JSON.stringify(['decide', 'wait']);
})());
ok('posting runs after the waits, and not at all if the run was cancelled', (() => {
  const c = oneLine(a?.jobs?.publish?.if);
  return JSON.stringify(a?.jobs?.publish?.needs) === JSON.stringify(['decide', 'wait', 'wait-more'])
    && /!cancelled\(\)/.test(c) && /^needs\.decide\.result == 'success'/.test(c)
    && /needs\.wait\.result == 'success' \|\| needs\.wait\.result == 'skipped'/.test(c);
})(), 'cancelling the run is how the owner calls a held post off');
ok('on waking it checks the post is still wanted before the secrets are read', (() => {
  const steps = a?.jobs?.publish?.steps || [];
  const due = steps.findIndex(st => /dv\.mjs due/.test(st.run || ''));
  const until = steps.findIndex(st => /dv\.mjs until/.test(st.run || ''));
  const post = steps.findIndex(st => JSON.stringify(st.env || {}).includes('IG_'));
  return due > 0 && until > due && post > until
    && /steps\.due\.outputs\.go == 'yes'/.test(steps[post].if || '')
    && /origin\/main:data\/held\//.test(steps[due].run) && /origin\/main:data\/ledger\.json/.test(steps[due].run)
    && /--schedule work\/schedule\.json/.test(steps[post].run);
})(), 'a post called off, or already out, must not go out when the run wakes');
ok('what went out is recorded even when posting failed part-way', (() => {
  const st = (a?.jobs?.publish?.steps || []).find(x => /dv\.mjs settle/.test(x.run || ''));
  return st && /always\(\)/.test(st.if || '') && /push-shared\.sh/.test(st.run);
})(), 'posts go out minutes apart; three out and two not is a real outcome');
/* One post an hour. A day's posts are longer than any one job may run, so
   the job that posts runs once for each post — a turn — one after another.
   The step with the secrets is still written once. */
ok('posting is one post a turn, and never two turns at once', (() => {
  const st = a?.jobs?.publish?.strategy || {};
  return st['max-parallel'] === 1 && st['fail-fast'] === false
    && /fromJSON\(needs\.decide\.outputs\.turns/.test(String(st.matrix?.turn || ''))
    && /steps\.hold\.outputs\.turns/.test(String(a?.jobs?.decide?.outputs?.turns || ''));
})(), 'a turn decides what to post from what the turns before it wrote down');
ok('a turn takes its post on main before the secrets are read', (() => {
  const steps = a?.jobs?.publish?.steps || [];
  const until = steps.findIndex(st => /dv\.mjs until/.test(st.run || ''));
  const claim = steps.findIndex(st => /dv\.mjs claim/.test(st.run || ''));
  const post = steps.findIndex(st => JSON.stringify(st.env || {}).includes('IG_'));
  return claim > until && post === claim + 1 && steps[claim].id === 'claim'
    && /push-shared\.sh/.test(steps[claim].run) && /--by /.test(steps[claim].run)
    && /steps\.claim\.outputs\.go == 'yes'/.test(steps[post].if || '')
    && !/always\(\)|failure\(\)/.test(steps[post].if || '');
})(), 'a post that may have gone out must never be sent again to find out');
ok('how a turn went is written down only if it took a post, and even if the sending failed', (() => {
  const st = (a?.jobs?.publish?.steps || []).find(x => /dv\.mjs settle/.test(x.run || ''));
  return /always\(\)/.test(st?.if || '') && /steps\.claim\.outcome == 'success'/.test(st.if)
    && /steps\.claim\.outputs\.go == 'yes'/.test(st.if) && /--post /.test(st.run);
})());
ok('a turn posts exactly what it took', (() => {
  const steps = a?.jobs?.publish?.steps || [];
  const post = steps.find(st => JSON.stringify(st.env || {}).includes('IG_'));
  return /^node automation\/publish\.mjs --plan work\/plan\.json --schedule work\/schedule\.json$/.test((post?.run || '').trim());
})());
/* A headline is somebody else's words. Pasted into a script it is code. */
ok('no headline is ever pasted into a script', (() => {
  const dir = join(ROOT, '.github/workflows');
  return fs.readdirSync(dir).filter(f => /\.ya?ml$/.test(f)).every(f => {
    const doc = yaml.load(fs.readFileSync(join(dir, f), 'utf8'));
    return Object.values(doc?.jobs || {}).flatMap(j => j.steps || [])
      .every(st => !/\$\{\{[^}]*outputs\.(labels?|posted|failed|title|headline)/.test(st.with?.script || ''));
  });
})(), 'they reach the script through the environment');
ok('there is no lock a waiting run could hold against the next approval',
  a?.concurrency === undefined && jobsOfApprove.every(([, j]) => j.concurrency === undefined),
  'GitHub keeps one run waiting behind a lock and cancels the rest');
ok('the record and the held list are only pushed by the helper that starts again from main', (() => {
  const runs = jobsOfApprove.flatMap(([, j]) => (j.steps || []).map(st => st.run || ''));
  return runs.filter(r => /dv\.mjs (hold|settle|release|claim)/.test(r)).every(r => /push-shared\.sh/.test(r))
    && runs.filter(r => /dv\.mjs (hold|settle|release|claim)/.test(r)).length === 4
    && !runs.some(r => /push-data\.sh/.test(r));
})(), 'push-data.sh lets this run’s copy win, which is wrong for a file every approval writes');
ok('cancelling a waiting run lets go of what it held, and says so', (() => {
  const j = a?.jobs?.['called-off'];
  return /^cancelled\(\) && needs\.decide\.result == 'success'$/.test(oneLine(j?.if))
    && (j?.steps || []).some(st => /dv\.mjs release/.test(st.run || ''))
    && !JSON.stringify(j).includes('IG_') && !JSON.stringify(j).includes('publish.mjs');
})());
ok('the helper for shared files never force-pushes and never carries a copy across', (() => {
  const sh = fs.readFileSync(join(ROOT, 'automation/push-shared.sh'), 'utf8');
  return !/--force|\+HEAD/.test(sh) && /git reset -q --mixed origin\/main/.test(sh)
    && /git checkout -q origin\/main -- /.test(sh);
})());
ok('measuring how posts did does not write back an older copy of the record', (() => {
  const steps = docs['insights.yml']?.jobs?.measure?.steps || [];
  const measure = steps.find(st => JSON.stringify(st.env || {}).includes('IG_'));
  const keep = steps.find(st => /--apply work\/measured\.json/.test(st.run || ''));
  return measure && /--out work\/measured\.json/.test(measure.run || '')
    && keep && /push-shared\.sh/.test(keep.run) && !JSON.stringify(keep.env || {}).includes('IG_')
    && !steps.some(st => /push-data\.sh/.test(st.run || ''));
})(), 'it runs in the hour approved posts go out');
ok('a run re-stages only what it changed when main has moved', (() => {
  const sh = fs.readFileSync(join(ROOT, 'automation/push-data.sh'), 'utf8');
  return /git diff --name-only -z HEAD~1 HEAD/.test(sh) && /restage_and_commit/.test(sh);
})(), 'its twenty-minute-old copy of the record was overwriting a newer one');
ok('the daily job is never given the Instagram secrets',
  !JSON.stringify(docs['daily.yml']).includes('IG_'));
/* 2026-12-14: Reels of the videos going round, made after each build. The
   owner's X key is read by that one step, which searches and cannot post;
   the step can fail without costing the build. */
ok('the build makes Reels of the videos going round in one step, which alone reads the X key, cannot post, and cannot cost the run', (() => {
  const steps = docs['daily.yml']?.jobs?.build?.steps || [];
  const st = steps.find(x => x.name === 'Make Reels of the videos going round');
  const keyed = steps.filter(x => JSON.stringify(x).includes('X_BEARER_TOKEN'));
  const everywhere = fs.readdirSync(join(ROOT, '.github/workflows'))
    .filter(f => fs.readFileSync(join(ROOT, '.github/workflows', f), 'utf8').includes('X_BEARER_TOKEN'));
  const at = steps.indexOf(st), pub = steps.findIndex(x => x.name === 'Publish the graphic so Instagram can fetch it');
  return !!st && st['continue-on-error'] === true && st.env?.X_BEARER_TOKEN === '${{ secrets.X_BEARER_TOKEN }}'
    && /node automation\/autoreel\.mjs/.test(st.run) && !/publish\.mjs|approve|IG_|FB_|THREADS_/.test(JSON.stringify(st))
    && keyed.length === 1 && everywhere.join() === 'daily.yml' && at > 0 && at < pub;
})());
{ /* 2026-12-25: the files took an hour and three minutes to be fetched, and every Reel behind it waited. */
  ok('fetching the files for a Reel is given up on after six minutes and tried once more, from main both times', ['plan', 'motion'].every(j => {
    const st = docs['motion.yml']?.jobs?.[j]?.steps || [], [a, b] = st;
    return /checkout/.test(a?.uses || '') && a.id === 'files' && a['timeout-minutes'] === 6 && a['continue-on-error'] === true && a.with?.ref === 'main'
      && /checkout/.test(b?.uses || '') && b.if === "steps.files.outcome != 'success'" && b['timeout-minutes'] > 6 && !b['continue-on-error'] && b.with?.ref === 'main';
  }));
}
ok('one Reel that hangs is given up on within the hour, and what its builder had made goes in all the same', (() => { /* 2026-12-27: 36 minutes, and two Reels behind it. */
  const j = docs['motion.yml']?.jobs?.motion, make = (j?.steps || []).find(x => /open_say/.test(x.env?.DV_SAY || '')), put = (j?.steps || []).find(x => /motion\.mjs --attach/.test(x.run || ''));
  return make?.['timeout-minutes'] <= 50 && j['timeout-minutes'] <= 90 && put?.if === '${{ !cancelled() }}';
})());
/* 2026-12-19: moving Reels with a voice ("Use Onyx"), made by their own job
   after a list is read, never by a build or the watch — a voice reads only
   what has been read — never posting, holding no key, and putting each Reel
   into the newest copy of its list so nothing changed meanwhile is undone. */
ok('moving Reels are made by their own job, started by a push that changes a list, and by hand', (() => {
  const doc = docs['motion.yml'], on = doc?.on || doc?.true || {};
  const paths = on.push?.paths || [];
  return !!doc && paths.includes('data/editions/**/edition.json') && 'workflow_dispatch' in on
    && doc.concurrency?.group === 'dailyvolex-motion' && doc.concurrency['cancel-in-progress'] === false;
})());
ok('the job plans first, and fetches a voice only when there is a Reel to make', (() => {
  const doc = docs['motion.yml'], steps = doc?.jobs?.motion?.steps || [];
  const plan = (doc?.jobs?.plan?.steps || []).some(x => /motion\.mjs --plan/.test(x.run || '')) && doc.jobs.motion.needs === 'plan';
  const makes = steps.filter(x => /motion\.mjs --make/.test(x.run || ''));
  const onyx = makes.find(x => /voice-setup(-cosy)?\.sh/.test(x.run || '')), eleven = makes.find(x => /eleven_say/.test(x.env?.DV_SAY || ''));
  return plan && makes.length === 2 && !!onyx && !!eleven
    // Several builders at once, on the one plan, each its own share.
    && /fromJSON\(needs\.plan\.outputs\.builders\)/.test(doc.jobs.motion.strategy?.matrix?.builder || '') && doc.jobs.motion.strategy['fail-fast'] === false
    && doc.jobs.motion.env?.DV_PLAN === '${{ needs.plan.outputs.plan }}' && doc.jobs.motion.env?.DV_SHARE === '${{ matrix.builder }}/${{ strategy.job-total }}'
    && makes.every(x => String(x.if || '').startsWith("needs.plan.outputs.make == 'yes'") && x.env?.DV_SAY && x.env?.DV_NET === '1')
    // The open voice when there is no ElevenLabs key, or when ElevenLabs could not say them: a Reel rather than none.
    // Since the evening of 2026-12-22 it is Chatterbox after the presenter, the voice of the Reel most watched on our own
    // account, and the maker's own default is the same one.
    && /process\.env\.DV_VOICE \|\| 'presenter-whole-feel'/.test(fs.readFileSync(join(ROOT, 'automation/motion.mjs'), 'utf8')) && /automation\/voice-setup\.sh/.test(onyx.run)
    && /env\.DV_VOICE == 'presenter-whole-feel'/.test(onyx.if) && /open_say\.py presenter-whole-feel/.test(onyx.env.DV_SAY) && /steps\.eleven\.outcome == 'failure'/.test(onyx.if)
    && eleven.id === 'eleven' && eleven['continue-on-error'] === true && steps.indexOf(eleven) < steps.indexOf(onyx);
})());
/* A download hung for 24 minutes and every film behind it waited (28 December). */
ok('setting the voice up is given up on after six minutes, and tried once more', (docs['motion.yml']?.jobs?.motion?.steps || []).some(st =>
  /timeout -k 10 360 automation\/voice-setup\.sh \|\| timeout -k 10 900 automation\/voice-setup\.sh/.test(st.run || '') && (st.run || '').indexOf('voice-setup') < (st.run || '').indexOf('--make')));
/* Ten minutes to put one Reel in, 28 December: `git fetch` in a run's one-commit copy went back through the whole history because a merge had landed. */
ok('a run that puts its work on the newest main fetches that one commit, not the history', (() => {
  const runs = Object.values(docs).flatMap(d => Object.values(d?.jobs || {})).flatMap(j => j.steps || []).map(st => st.run).filter(r => typeof r === 'string');
  return runs.filter(r => /git reset -q --hard origin\/main/.test(r) && /git push/.test(r)).every(r => /git fetch -q --depth=1 origin main/.test(r) && !/git fetch -q origin main/.test(r))
    && /is-shallow-repository.*--depth=1/.test(fs.readFileSync(join(ROOT, 'automation/push-data.sh'), 'utf8'));
})());
ok('each Reel is put into the newest copy of its list: main fetched again just before, every time it tries', (() => {
  const steps = ['plan', 'motion'].flatMap(j => docs['motion.yml']?.jobs?.[j]?.steps || []);
  const safe = (cmd, says) => { const st = steps.find(x => cmd.test(x.run || '')), run = st?.run || '';
    return !!st && /for i in/.test(run) && run.indexOf('git reset -q --hard origin/main') < run.search(cmd)
      && run.indexOf('git fetch') < run.indexOf('git reset') && says.test(run) && !/--force|-f\b/.test(run); };
  return safe(/motion\.mjs --attach\s/, /git commit -q -m "Moving Reel/) && safe(/motion\.mjs --attach-covers/, /git commit -q -m "Covers/);
})());
ok('the covers are drawn before the voices are fetched, and cannot stop a Reel being made', (() => {
  const steps = ['plan', 'motion'].flatMap(j => docs['motion.yml']?.jobs?.[j]?.steps || []);
  const at = f => steps.findIndex(f), c = at(x => /motion\.mjs --covers/.test(x.run || ''));
  return c > at(x => /motion\.mjs --plan/.test(x.run || '')) && c < at(x => /motion\.mjs --make/.test(x.run || ''))
    && steps[c]['continue-on-error'] === true && steps[c].if === "steps.plan.outputs.covers == 'yes'" && !steps[c].env;
})());
ok('the study only reads: it may not write to the repository, commits nothing, and keeps what it read for three days', (() => {
  const d = load('study.yml'), steps = d?.jobs?.study?.steps || [], all = JSON.stringify(d);
  const src = require('node:fs').readFileSync(join(ROOT, 'automation/study.mjs'), 'utf8');
  return d?.permissions?.contents === 'read' && Object.keys(d.permissions).length === 1 && !/git (?:push|commit)|publish\.mjs/.test(all)
    && steps.some(x => x.with?.['retention-days'] === 3) && !/method:\s*'(?:POST|DELETE)'|media_publish/.test(src);
})());
ok('the moving Reels job and its trial hold no key but the voice\'s, given to the step that says the lines, and post nothing; the build and the watch no longer make them', (() => {
  const both = JSON.stringify(docs['motion.yml']) + JSON.stringify(docs['probe-voice.yml']);
  const named = [...both.matchAll(/secrets\.([A-Z_]+)/g)].map(m => m[1]);
  const handed = wf => (docs[wf]?.jobs ? Object.values(docs[wf].jobs) : []).flatMap(j => j.steps || [])
    .filter(st => /secrets\.ELEVENLABS_API_KEY/.test(JSON.stringify(st.env || {})));
  const jobEnv = wf => JSON.stringify(Object.values(docs[wf]?.jobs || {}).map(j => j.env || {}));
  return !/publish\.mjs|approve|IG_|FB_|THREADS_|X_BEARER/.test(both)
    && named.length > 0 && named.every(n => n === 'ELEVENLABS_API_KEY')
    && handed('motion.yml').length === 1 && /eleven_say/.test(handed('motion.yml')[0].env.DV_SAY)
    // The job knows only whether there is a key, never the key.
    && !/ELEVENLABS_API_KEY\s*}}/.test(jobEnv('motion.yml')) && /secrets\.ELEVENLABS_API_KEY != ''/.test(jobEnv('motion.yml'))
    && !/motion\.mjs/.test(JSON.stringify(docs['daily.yml'])) && !/motion\.mjs/.test(JSON.stringify(docs['watch.yml']));
})());
/* The watch runs every fifteen minutes. If it could reach the account
   directly, a bad rule would post ninety-six times a day. */
ok('the breaking watch is never given the Instagram secrets',
  !JSON.stringify(docs['watch.yml']).includes('IG_'));
ok('the breaking watch only renders and opens an issue',
  !JSON.stringify(docs['watch.yml']).includes('publish.mjs'));
ok('the breaking watch backs off while breaking stories are waiting (three: lib/offer.mjs) — and only then',
  /labels: 'awaiting-approval,breaking'/.test(JSON.stringify(docs['watch.yml']).replace(/\\/g, ''))
  && (docs['watch.yml']?.jobs?.watch?.steps || [])
       .some(st => /busy == 'no'/.test(st.if || '')),
  'the day’s edition is open all day now; stopping for it would stop the watch for good');
ok('whether one is still waiting is decided by lib/offer.mjs, which also says which are finished with', (() => {
  const steps = docs['watch.yml']?.jobs?.watch?.steps || [];
  const decide = steps.find(st => st.id === 'pending');
  const close = steps.find(st => /work\/breaking\.json/.test(st.with?.script || ''));
  return /dv\.mjs breaking/.test(decide?.run || '') && close?.['continue-on-error'] === true
    && /state: 'closed'/.test(close.with.script);
})(), 'an offer answered from the app stayed open, and the watch would never have looked again');
ok('the watch and the daily run cannot write data at the same time',
  docs['watch.yml']?.concurrency?.group === docs['daily.yml']?.concurrency?.group,
  `${docs['watch.yml']?.concurrency?.group} vs ${docs['daily.yml']?.concurrency?.group}`);
/* ── Corrections ──────────────────────────────────────────────── */
const corr = docs['correct.yml'];
const corrIf = corr?.jobs?.correct?.if || '';
ok('a correction can only be raised by the repository owner',
  /comment\.user\.login == github\.repository_owner/.test(corrIf));
ok('a correction needs the word /correct',
  /startsWith\(github\.event\.comment\.body, '\/correct'\)/.test(corrIf));
/* The correction workflow renders and opens an issue. It must not be able to
   reach the account directly, or "/correct" becomes a way to post anything. */
ok('raising a correction cannot post to Instagram',
  !JSON.stringify(corr).includes('IG_') && !JSON.stringify(corr).includes('publish.mjs'));
/* The label is what approve.yml gates on, and it is now set by
   lib/offer.mjs rather than written into this file — so what this checks is
   that the correction goes out as an issue built by that module, and that
   test.mjs proves the module always labels it. */
ok('a correction still goes through the approval gate', (() => {
  const steps = Object.values(corr?.jobs || {}).flatMap(j => j.steps || []);
  return steps.some(st => /dv\.mjs offer/.test(st.run || ''))
    && steps.some(st => /issues\.create/.test(st.with?.script || ''));
})(), 'and lib/offer.mjs labels every approval issue — see test.mjs');
ok('the correction text never passes through a shell', (() => {
  const steps = Object.values(corr?.jobs || {}).flatMap(j => j.steps || []);
  const shellSteps = steps.filter(st => typeof st.run === 'string');
  // No step may interpolate the comment body, and the build step reads a file.
  return !shellSteps.some(st => /github\.event\.comment\.body/.test(st.run))
    && shellSteps.some(st => /--text-file/.test(st.run));
})());
ok('a correction shares the data lock with the daily run',
  corr?.concurrency?.group === docs['daily.yml']?.concurrency?.group);

/* ── Publishing the run's output ──────────────────────────────── */
/* The daily run takes about twenty minutes and the watch fires every
   fifteen, so one of them will eventually push from a base that is no longer
   the tip. A rejected push at the last step throws away the whole run. */
ok('every workflow publishes through the retrying push helper', (() => {
  const runs = Object.values(docs)
    .flatMap(d => Object.values(d?.jobs || {}))
    .flatMap(j => j.steps || [])
    .map(st => st.run).filter(r => typeof r === 'string');
  /* No workflow may call git push directly — except where the run's change
     is made again on the newest main each time it tries (the moving Reels
     job: re-parenting a changed list onto a newer one, as the helper does,
     would put back the copy it started from). */
  const redoes = r => /for i in/.test(r) && /git fetch -q --depth=1 origin main && git reset -q --hard origin\/main/.test(r)
    && r.indexOf('git reset') < r.indexOf('git push');
  const pushes = runs.filter(r => /git push/.test(r) && !redoes(r));
  return pushes.length === 0 && runs.some(r => /push-data\.sh/.test(r));
})(), 'a bare `git push` loses the run when main moved underneath it');

ok('the push helper never force-pushes', (() => {
  const sh = fs.readFileSync(join(ROOT, 'automation/push-data.sh'), 'utf8');
  return !/--force|-f\b|\+HEAD/.test(sh);
})());

/* A soft reset keeps the index — a whole tree from the stale base — so
   committing it deletes whatever landed upstream. A test of that scenario
   caught it wiping another run's file while still showing that run's commit
   as a parent. */
ok('the push helper re-parents without discarding upstream work', (() => {
  const sh = fs.readFileSync(join(ROOT, 'automation/push-data.sh'), 'utf8');
  return /git reset -q --mixed origin\/main/.test(sh) && !/reset[^\n]*--soft/.test(sh);
})(), 'must be --mixed, never --soft');

/* ── File contracts between the scripts and the workflows ─────── */
/* Captions moved from caption-1.txt to caption-<section>.txt when sections
   landed, and the breaking watch kept reading the old name — so it crashed
   on every story it actually found, which is every time it mattered. */
ok('no workflow reads a caption by the old numbered name alone', (() => {
  const scripts = Object.entries(docs).flatMap(([file, d]) =>
    Object.values(d?.jobs || {}).flatMap(j => (j.steps || [])
      .map(st => [file, st.with?.script || st.run || ''])));
  return scripts.every(([file, body]) =>
    !/caption-1\.txt/.test(body) || /caption-\$\{[^}]*section/.test(body));
})(), 'a sectioned post has no caption-1.txt');

/* Sections moved the slides into data/pending/<section>/, which left the
   CI size check globbing a path that no longer matches anything. */
ok('CI looks for graphics where the edition actually writes them', (() => {
  const t = fs.readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8');
  return /find data\/editions/.test(t) && !/data\/pending/.test(t);
})());
ok('CI fails when nothing was rendered at all', (() => {
  const t = fs.readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8');
  return /no graphics were rendered at all/.test(t);
})(), 'an empty loop used to pass silently');

/* ── Work is never committed ──────────────────────────────────── */
/* Source photographs are an input to the renderer. They are downloaded at up
   to 1600 pixels, baked into a slide within seconds, and never published —
   and they were being written under data/, which is what gets pushed. The
   repository was carrying about 290 MB of throwaway JPEGs after a handful of
   days, which is the free hosting this channel depends on running out. */
ok('work is git-ignored', (() => {
  const gi = fs.readFileSync(join(ROOT, '.gitignore'), 'utf8');
  return /^work\/$/m.test(gi);
})(), 'without this the next run commits every source photograph again');

ok('no source photograph is written where it would be committed', (() => {
  const r = fs.readFileSync(join(ROOT, 'automation/render.mjs'), 'utf8');
  // The download destination and the path recorded on the story must both be
  // under work/, and neither may name data/pending.
  // Holding a candidate while a bigger one is looked for added a second
  // write, so this checks every destination, not just the download's.
  // `dest` is what matters, not the shape of the call — it takes options now
  // (which agent to fetch as, and the article to name as the referer).
  return /const dest = join\(WORK_PHOTOS/.test(r)
    && /downloadImage\(url, dest\b/.test(r)
    && /path: `work\/photos\//.test(r)
    && !/renameSync\([^)]*data\//.test(r)
    && !/photo-\$\{index\}[^\n]*data\/pending/.test(r);
})());

ok('the 1600-pixel rendition is downloaded, not the master', (() => {
  const r = fs.readFileSync(join(ROOT, 'automation/render.mjs'), 'utf8');
  return /\[cand\.smallerUrl, cand\.url\]/.test(r);
})(), 'an 18 MB JPEG for 1080 pixels of card');

ok('the architecture is written down', (() => {
  const a = fs.readFileSync(join(ROOT, 'docs/ARCHITECTURE.md'), 'utf8');
  // The invariants are the reason the channel is worth running; a doc that
  // has lost them is not the contract any more.
  // Whitespace-tolerant: a doc is wrapped prose and a phrase can straddle a
  // line break, which is how this test first failed on a doc that said it.
  const flat = a.replace(/\s+/g, ' ');
  return /Nothing posts without the owner/.test(flat)
    && /only ever removes/.test(flat)
    && /Corrections are posted, never deleted/.test(flat);
})());

/* ── A day with no news is not a failure ─────────────────────────
   The editorial rules refuse most of what the feeds carry, and on a thin day
   they can refuse all of it. That used to write an edition with no sections,
   exit 0, and leave the render to die on it one second later — so the run
   looked like a crash and opened a failure issue, which is the opposite of
   what happened. */
ok('an empty day stops the run without failing it', (() => {
  const steps = docs['daily.yml']?.jobs?.build?.steps || [];
  const pick = steps.find(st => /shortlist\.mjs/.test(st.run || ''));
  const gated = steps.filter(st => /steps\.pick\.outputs\.empty != 'yes'/.test(st.if || ''));
  // Everything between picking the stories and opening the issue.
  return pick?.id === 'pick' && gated.length >= 6;
})());
/* Two editions a day, and the workflow does not know which it is building.
   If it did, it would be deciding something: the shortlist reads the clock
   in India and names the edition itself. */
ok('the daily workflow asks to be started for the morning and for the evening', (() => {
  const crons = (docs['daily.yml']?.on?.schedule || docs['daily.yml']?.true?.schedule || [])
    .map(x => x.cron);
  return crons.includes('30 2 * * *') && crons.includes('0 12 * * *');
})());
/* GitHub's schedule is not a clock — hours late, and some days not at all.
   A run GitHub starts must not build whatever the clock names when it
   happens to arrive: it builds an edition that is overdue, or nothing. */
ok('a run GitHub started builds only an edition that is overdue', (() => {
  const steps = docs['daily.yml']?.jobs?.build?.steps || [];
  const pick = steps.find(st => /shortlist\.mjs/.test(st.run || ''));
  return /github\.event_name == 'schedule'/.test(String(pick?.env?.ONLY_IF_DUE || ''))
    && /inputs\.only_if_due/.test(String(pick?.env?.ONLY_IF_DUE || ''))
    && /--only-if-due/.test(pick.run)
    && /git ls-tree -d --name-only origin\/main data\/editions\//.test(pick.run);
})(), 'a morning run delivered at one the next morning rebuilt an edition already posted from');
ok('it asks more than once for each edition, because the first asking is often ignored', (() => {
  const crons = (docs['daily.yml']?.on?.schedule || []).map(x => x.cron);
  return crons.length >= 4 && new Set(crons).size === crons.length;
})());
ok('the builder works from main as it is when it starts, not as it was when asked for',
  (docs['daily.yml']?.jobs?.build?.steps || [])
    .some(st => /actions\/checkout/.test(st.uses || '') && st.with?.ref === 'main'));
ok('the watch starts the builder when an edition is overdue, and lib/edition.mjs decides', (() => {
  const steps = docs['watch.yml']?.jobs?.watch?.steps || [];
  const asks = steps.find(st => /dv\.mjs catchup/.test(st.run || ''));
  const starts = steps.find(st => /createWorkflowDispatch/.test(st.with?.script || ''));
  return asks?.id === 'overdue'
    && /steps\.overdue\.outputs\.start == 'yes'/.test(starts?.if || '')
    && /workflow_id: 'daily\.yml'/.test(starts.with.script)
    && /only_if_due: 'true'/.test(starts.with.script)
    && steps.indexOf(starts) > steps.findIndex(st => /push-data\.sh/.test(st.run || ''))
    && docs['watch.yml']?.permissions?.actions === 'write';
})());
ok('a failure to start the builder cannot fail the watch', (() => {
  const steps = docs['watch.yml']?.jobs?.watch?.steps || [];
  return steps.filter(st => /catchup|createWorkflowDispatch|listWorkflowRuns/.test((st.run || '') + (st.with?.script || '')))
    .every(st => st['continue-on-error'] === true);
})());
/* What may start what. The watch starts the two builders — the day's
   editions, and the evening round-up; the clock starts the watch and its
   own successor. None of them posts anything. The publisher has no trigger
   a machine can pull — tested above — and nothing anywhere tries. */
ok('nothing starts any workflow but the builders, the watch and the clock — and the asking again of a change the line dropped', (() => {
  const dir = join(ROOT, '.github/workflows');
  // askagain.yml starts "Change a post on offer", which cannot post (2026-12-14).
  const allowed = { 'watch.yml': ['daily.yml', 'roundup.yml'], 'clock.yml': [], 'askagain.yml': ['revise.yml'] };
  const filesOk = fs.readdirSync(dir).filter(f => /\.ya?ml$/.test(f)).every(f => {
    const text = fs.readFileSync(join(dir, f), 'utf8');
    const starts = text.match(/createWorkflowDispatch[\s\S]{0,200}|actions\/workflows\/[^\s'"]+\/dispatches|gh workflow run[^\n]*|createDispatchEvent/g) || [];
    if (!(f in allowed)) return starts.length === 0;
    return starts.every(m => allowed[f].some(w => m.includes(w)) && !/approve|correct|insights|token/.test(m));
  });
  // The clock's starting is in its script, which names what it may start.
  const clock = fs.readFileSync(join(ROOT, 'automation/clock.mjs'), 'utf8');
  const may = (clock.match(/MAY_START = new Set\(\[([^\]]*)\]\)/) || [])[1] || '';
  const named = (fs.readFileSync(join(dir, 'clock.yml'), 'utf8').match(/--start (\S+)/g) || []).map(x => x.slice(8));
  /* 2026-12-21: and the reading of comments on the hour — GitHub's schedule
     did not start it once in three hours. Started by hand, comments.yml runs
     its reading and nothing else: its sending answers only an issue. */
  const cm = docs['comments.yml']?.jobs || {};
  const readsOnly = /workflow_dispatch/.test(cm.read?.if || '')
    && ['send', 'drop'].every(j => /github\.event_name == 'issues'/.test(cm[j]?.if || '') && !/workflow_dispatch/.test(cm[j]?.if || ''));
  /* 2027-01-01: and the measuring, twice a day: GitHub started it seven and a half hours late three days running. It asks for numbers and
     writes them down: it has not the account's id, without which nothing can be posted, and it names no script that posts. */
  const mt = fs.readFileSync(join(dir, 'insights.yml'), 'utf8'), measuresOnly = /workflow_dispatch/.test(mt) && !/IG_USER_ID|publish\.mjs|auto\.mjs|comment\.mjs/.test(mt.replace(/^\s*#.*$/gm, ''));
  return filesOk && may.replace(/\s/g, '') === "'watch.yml','clock.yml','comments.yml','auto.yml','insights.yml'" && readsOnly && measuresOnly
    && /if \(!MAY_START\.has\(workflow\)\) throw/.test(clock)
    && named.join() === 'clock.yml' && /start\('watch\.yml'\)/.test(clock) && /start\('comments\.yml'\)/.test(clock);
})());

/* ── The clock ──────────────────────────────────────────────────
 *
 * GitHub's schedule is not a clock, so the repository keeps its own time:
 * one job that sleeps, starts the watch on the half hours, and starts its
 * successor before a job's six hours are up. */
try { docs['clock.yml'] = load('clock.yml'); ok('clock.yml parses', true); }
catch (e) { ok('clock.yml parses', false, e.message); }
ok('the clock is given nothing but leave to start a workflow', (() => {
  const c = docs['clock.yml'];
  const text = JSON.stringify(c);
  return JSON.stringify(c?.permissions) === JSON.stringify({ actions: 'write', contents: 'read' })
    && !text.includes('IG_') && !/secrets\./.test(text) && !text.includes('publish.mjs')
    && !/git push|push-data|push-shared/.test(text);
})());
ok('there is one clock: a second waits its turn and is never cut short', (() => {
  const c = docs['clock.yml']?.concurrency;
  return c?.group === 'dailyvolex-clock' && c['cancel-in-progress'] === false;
})());
ok('it hands over before a job’s six hours are up, even if keeping time failed', (() => {
  const j = docs['clock.yml']?.jobs?.['keep-time'];
  const keep = (j?.steps || []).find(st => /clock\.mjs --for (\d+)/.test(st.run || ''));
  const mins = Number((keep?.run.match(/--for (\d+)/) || [])[1]);
  const hand = (j?.steps || []).find(st => /clock\.mjs --start clock\.yml/.test(st.run || ''));
  return mins > 0 && mins + 15 < j['timeout-minutes'] && j['timeout-minutes'] < 360
    && /always\(\)/.test(hand?.if || '') && /!cancelled\(\)/.test(hand.if);
})(), 'cancelling the run is how the clock is stopped');
ok('GitHub’s schedule is still asked — to restart the clock if it ever stops', (() => {
  const o = on(docs['clock.yml']) || {};
  return (o.schedule || []).length >= 1 && 'workflow_dispatch' in o && !!o.push?.paths?.includes('.github/clock-start');
})());
ok('the watch can be started by the clock', 'workflow_dispatch' in (on(docs['watch.yml']) || {}));

ok('and does not decide which edition a run is', (() => {
  const steps = docs['daily.yml']?.jobs?.build?.steps || [];
  const pick = steps.find(st => /shortlist\.mjs/.test(st.run || ''));
  return pick && !/github\.event\.schedule/.test(JSON.stringify(docs['daily.yml']))
    && /--slot "\$\{\{ inputs\.slot \}\}"/.test(pick.run);
})(), 'which edition is built is lib/edition.mjs slotFor, by the clock');
ok('the reporter still runs on an empty day', (() => {
  const step = (docs['daily.yml']?.jobs?.build?.steps || [])
    .find(st => st.uses === './.github/actions/report-run');
  return /always\(\)/.test(step?.if || '');
})(), 'it closes the issue from the day it really did break');

/* ── Editions, not a shared folder ────────────────────────────── */
/* Every run used to rewrite data/pending. The watch fires every fifteen
   minutes, so an approval from an hour ago pointed at files that had since
   been replaced, and the only thing between that and the account was a
   commit hash parsed out of an issue body. */
ok('nothing writes to the old shared folder any more', (() => {
  const all = Object.values(docs).map(d => JSON.stringify(d)).join(' ');
  return !/data\/pending/.test(all);
})());

ok('an approval pins the edition as well as the commit', (() => {
  const steps = docs['approve.yml']?.jobs?.publish?.steps || [];
  const pin = steps.find(st => /data\\\\\.githubusercontent|raw\\\\\./.test(st.with?.script || '')
    || /setOutput\('edition'/.test(st.with?.script || ''));
  const plan = steps.find(st => /dv\.mjs plan/.test(st.run || ''));
  return /setOutput\('edition'/.test(pin?.with?.script || '')
    && /--edition/.test(plan?.run || '');
})(), 'approving an hour-old issue must not publish whatever is newest');

ok('the working tree is kept to the last few editions', (() => {
  const steps = docs['daily.yml']?.jobs?.build?.steps || [];
  return steps.some(st => /dv\.mjs prune/.test(st.run || ''));
})(), 'the history keeps them; a fresh checkout has no use for them');

ok('the ledger is what gets committed, not the receipts', (() => {
  const all = Object.values(docs).map(d => JSON.stringify(d)).join(' ');
  return /data\/ledger\.json/.test(all) && !/data\/posted\.json/.test(all);
})());

/* ── Failure notification ─────────────────────────────────────── */
/* The 09:03 run died at its last step and nothing said so. Unattended
   automation that fails quietly is not automation. */
const REPORTED = ['daily.yml', 'watch.yml', 'correct.yml', 'roundup.yml'];
ok('every unattended workflow reports how its run went', REPORTED.every(f => {
  const steps = Object.values(docs[f]?.jobs || {}).flatMap(j => j.steps || []);
  return steps.some(st => st.uses === './.github/actions/report-run');
}), REPORTED.filter(f => !JSON.stringify(docs[f]).includes('report-run')).join(','));

ok('the report runs even when the job failed', REPORTED.every(f => {
  const step = Object.values(docs[f]?.jobs || {}).flatMap(j => j.steps || [])
    .find(st => st.uses === './.github/actions/report-run');
  return /always\(\)/.test(step?.if || '');
}), 'if: failure() alone would never close a recovered issue');

// `write` includes reading. Only the watch has it: it starts the builder.
ok('reporting can name the step that failed', REPORTED.every(f =>
  (docs[f]?.permissions || {})['actions'] === (f === 'watch.yml' ? 'write' : 'read')),
  'an explicit permissions block denies everything it does not list');

const reporter = fs.readFileSync(join(ROOT, '.github/actions/report-run/action.yml'), 'utf8');

/* GitHub templates an action manifest's descriptions as well as its steps,
   and a manifest has no `job` context. Writing the caller's usage into a
   description as an example broke the action at load time — and because the
   reporter runs on always(), it marked a wholly successful run as failed. */
ok('an action manifest has no expressions in its descriptions', (() => {
  const doc = yaml.load(reporter);
  const descs = [doc.description, ...Object.values(doc.inputs || {}).map(i => i.description)];
  return descs.filter(Boolean).every(d => !/\$\{\{/.test(d));
})(), 'the manifest fails to load, whatever the expression is');

/* The note is handed over as data. Pasted into the script it ended a string at the apostrophe in "Instagram's numbers", so the issue
   that says the reading key is dead was never opened (30 December 2026). The script is run here, with such a note. */
{ const step = yaml.load(reporter).runs.steps[0], script = step.with.script, made = [];
  const note = "The key that reads Instagram's numbers needs `renewing`: ${now} \\ \"soon\"";
  const rest = { issues: { listForRepo: async () => ({ data: [] }), create: async x => { made.push(x); return { data: { number: 1 } }; } }, actions: { listJobsForWorkflowRun: async () => ({ data: { jobs: [] } }) } };
  const was = { ...process.env }; process.env.RUN_STATUS = 'failure'; process.env.RUN_NOTE = note;
  let said = '';
  try {
    await new (Object.getPrototypeOf(async () => {}).constructor)('github', 'context', 'core', script)({ rest }, { workflow: 'Measure', serverUrl: 'https://x', repo: { owner: 'a', repo: 'b' }, runId: 1, sha: 'abcdef123' }, { notice() {} });
  } catch (e) { said = e.message; }
  for (const k of ['RUN_STATUS', 'RUN_NOTE']) if (was[k] == null) delete process.env[k]; else process.env[k] = was[k];
  ok('a warning with an apostrophe in it still reaches the owner', !/\$\{\{/.test(script) && step.env.RUN_NOTE === '${{ inputs.note }}' && made.length === 1 && made[0].body.includes(note), said);
}

ok('the reporter cannot fail the run it reports on', REPORTED.every(f => {
  const step = Object.values(docs[f]?.jobs || {}).flatMap(j => j.steps || [])
    .find(st => st.uses === './.github/actions/report-run');
  return step?.['continue-on-error'] === true;
}), 'a typo in it marked a successful run as failed');
/* The watch fires ninety-six times a day. If the feeds go down, ninety-six
   issues — or ninety-six comments on one issue — is not a notification. */
ok('a workflow failing all day leaves one issue, not a hundred',
  /issues\.update/.test(reporter) && /existing/.test(reporter));
ok('recovery closes the issue it opened',
  /state: 'closed'/.test(reporter) && /Recovered/.test(reporter),
  'being told it broke is only half of what is needed to trust it');
ok('one issue per workflow, not one per repository',
  /i\.title === title/.test(reporter) && /context\.workflow/.test(reporter));

ok('the token check cannot push code',
  docs['token-check.yml']?.permissions?.contents === undefined,
  JSON.stringify(docs['token-check.yml']?.permissions));

const actions = [];
for (const doc of Object.values(docs))
  for (const job of Object.values(doc?.jobs || {}))
    for (const step of job.steps || []) if (step.uses) actions.push(step.uses);
/* A third-party action has to name a version or it drifts under us. A local
   one (./.github/actions/...) lives in this repo at this commit, so it is
   already pinned by definition. */
const thirdParty = actions.filter(u => !u.startsWith('./'));
ok('every third-party action is version-pinned',
  thirdParty.length > 0 && thirdParty.every(u => /@v\d+$/.test(u)),
  thirdParty.join(' '));
ok('local actions are referenced by path, not by a version that cannot exist',
  actions.filter(u => u.startsWith('./')).every(u => !u.includes('@')));

/* ── The embedded scripts actually run ────────────────────────── */

function runScript(doc, stepName, { github, context, env = {} }) {
  const step = Object.values(doc.jobs)
    .flatMap(j => j.steps || [])
    .find(s => s.name === stepName);
  if (!step?.with?.script) throw new Error(`no script step named "${stepName}"`);
  Object.assign(process.env, env);
  const fn = new Function('github', 'context', 'core', 'require', 'process',
    `return (async () => { ${step.with.script} })()`);
  return fn(github, context, { info() {}, warning() {} }, require, process);
}

const context = { repo: { owner: 'arunvarkey', repo: 'dailyvolex' }, issue: { number: 7 },
                  serverUrl: 'https://github.com', runId: 1 };


/* ── No workflow decides anything ─────────────────────────────────
   The decisions — how the approval issue reads, what `/approve top reel`
   posts — are modules now, with tests of their own in test.mjs, run against
   the functions themselves rather than against JavaScript pulled out of a
   YAML string. A workflow may contain checkout, node, one command and a
   push. These tests exist so that logic cannot creep back into YAML, where
   it can only ever be first executed in production. */

const allSteps = Object.entries(docs).flatMap(([file, d]) =>
  Object.values(d?.jobs || {}).flatMap(j => (j.steps || []).map(st => [file, st])));
const scriptBodies = allSteps.map(([file, st]) => [file, st.with?.script || '']);

ok('no workflow works out what /approve means',
  scriptBodies.every(([, b]) => !/\/approve/i.test(b) && !/setOutput\('plan'/.test(b)),
  scriptBodies.filter(([, b]) => /\/approve/i.test(b)).map(([f]) => f).join(','));

ok('no workflow builds the approval issue body',
  scriptBodies.every(([, b]) => !/raw\.githubusercontent/.test(b)),
  scriptBodies.filter(([, b]) => /raw\.githubusercontent/.test(b)).map(([f]) => f).join(','));

ok('the approval issue comes from a module', (() => {
  const steps = docs['daily.yml']?.jobs?.build?.steps || [];
  return steps.some(st => /dv\.mjs offer/.test(st.run || ''))
    && steps.some(st => /issue\.json/.test(st.with?.script || ''));
})());

/* Withdrawing a stale offer is a decision — which ones, and what to say —
   so it belongs in a module like every other one. The workflow may read the
   list and carry the answer out. */
ok('no workflow decides which offers are stale', (() => {
  // Not a ban on the word "edition" — approve.yml has to read one out of the
  // issue to pin the commit. The rule is that the step which closes an issue
  // does not work out WHICH, and does not write what gets said on it: both
  // come out of the file the module wrote.
  const steps = docs['daily.yml']?.jobs?.build?.steps || [];
  const closer = steps.find(st => /supersede\.json/.test(st.with?.script || ''));
  const body = closer?.with?.script || '';
  return /body:\s*old\.comment/.test(body)
    && !/kindOfEdition|data\/editions/.test(body);
})(), 'the withdrawal goes on somebody’s issue — a workflow must not compose it');

ok('a new offer withdraws the older ones', (() => {
  const steps = docs['daily.yml']?.jobs?.build?.steps || [];
  return steps.some(st => /dv\.mjs supersede/.test(st.run || ''))
    && steps.some(st => /supersede\.json/.test(st.with?.script || ''))
    && steps.some(st => /listForRepo/.test(st.with?.script || ''));
})(), 'three runs in one evening left three live invitations to post');

ok('tidying up yesterday cannot fail today', (() => {
  const steps = docs['daily.yml']?.jobs?.build?.steps || [];
  const closer = steps.find(st => /supersede\.json/.test(st.with?.script || ''));
  return closer?.['continue-on-error'] === true;
})(), 'today’s offer is open and correct whatever happens to the old ones');

ok('the open offers are read before the new one joins them', (() => {
  const steps = docs['daily.yml']?.jobs?.build?.steps || [];
  const list = steps.findIndex(st => /listForRepo/.test(st.with?.script || ''));
  const ask = steps.findIndex(st => /issues\.create/.test(st.with?.script || ''));
  return list > 0 && ask > list && !/listForRepo/.test(steps[ask].with.script);
})(), 'listing afterwards finds the new issue and closes it immediately');
/* An edition is added to through the day. More stories for an edition whose
   offer is still open are not a new issue every hour. */
ok('stories added to an edition go into its open offer, and lib/offer.mjs says which', (() => {
  const steps = docs['daily.yml']?.jobs?.build?.steps || [];
  const write = steps.find(st => /dv\.mjs offer/.test(st.run || ''));
  const ask = steps.find(st => /issues\.create/.test(st.with?.script || ''));
  return /steps\.pick\.outputs\.topup == 'yes' && '--add-to work\/open-issues\.json'/.test(write?.run || '')
    && /const \{ update, \.\.\.issue \}/.test(ask?.with?.script || '')
    && /issues\.update/.test(ask.with.script)
    && ask.with.script.indexOf('issues.update') < ask.with.script.indexOf('issues.create');
})());

/* A section used to be one post, so an approval was the whole issue. With a
   post per story, closing it on a partial approval made the rest
   unreachable: a comment can only approve an issue that is still open. */
ok('an issue that still offers something stays open', (() => {
  const steps = docs['approve.yml']?.jobs?.publish?.steps || [];
  const say = steps.find(st => /issues\.update/.test(st.with?.script || ''));
  const body = say?.with?.script || '';
  return /remaining/.test(body) && /work\/plan\.json/.test(body);
})(), 'approving one story must not withdraw the other six');

ok('what is left to approve is decided by the planner', (() => {
  const steps = docs['approve.yml']?.jobs?.publish?.steps || [];
  // The workflow may read `remaining`; it may not work out what it is.
  return steps.every(st => !/carousels|allPosts|kind === /.test(st.with?.script || ''));
})());

ok('publishing is driven by the plan the module wrote', (() => {
  const steps = docs['approve.yml']?.jobs?.publish?.steps || [];
  return steps.some(st => /dv\.mjs plan/.test(st.run || ''))
    && steps.some(st => /publish\.mjs --plan work\/plan\.json/.test(st.run || ''));
})());

ok('the approval words never pass through a shell', (() => {
  const steps = docs['approve.yml']?.jobs?.publish?.steps || [];
  // github-script writes them to a file; the planner reads that file. True
  // of an issue title as well as a comment body now.
  return !steps.some(st => /github\.event\.(comment\.body|issue\.title)/.test(st.run || ''))
    && steps.some(st => /--comment-file/.test(st.run || ''));
})());

/* ── Approving from the app ───────────────────────────────────────
   A page served from GitHub Pages holds no credential and must not pretend
   to. It hands GitHub a prefilled issue and the owner taps Submit; the gate
   is the same one, and authorship is what enforces it. */
ok('an issue the owner opens can approve', (() => {
  const on = Object.keys(a?.on ?? a?.[true] ?? {});
  return on.includes('issues') && on.includes('issue_comment');
})());
ok('only the owner can approve, by either route', (() => {
  const c = a?.jobs?.publish?.if || '';
  return /github\.event\.comment\.user\.login == github\.repository_owner/.test(c)
    && /github\.event\.issue\.user\.login == github\.repository_owner/.test(c);
})(), 'authorship IS the gate when there is no approval issue to label');
ok('a comment still needs an open, labelled approval issue', (() => {
  const c = a?.jobs?.publish?.if || '';
  return /awaiting-approval/.test(c) && /issue\.state == 'open'/.test(c);
})());
ok('an approval from the app still pins the commit it was offered at', (() => {
  const steps = a?.jobs?.publish?.steps || [];
  return steps.some(st => /git log -1 --format=%H -- "data\/editions/.test(st.run || ''))
    && (steps[0]?.with || {})['fetch-depth'] === 0;
})(), 'a re-run can rebuild the same edition id with different stories');
ok('the app sends the edition, and a hand-written approval without one is refused', (() => {
  const pin = (a?.jobs?.publish?.steps || []).find(st => /setOutput\('edition'/.test(st.with?.script || ''));
  return /names no edition/.test(pin?.with?.script || '');
})());
/* ── A card with no photograph behind it ─────────────────────────
   The headline block is anchored to the bottom because in 9:16 the foot of a
   Reel is covered by Instagram's own caption and audio row. That is right
   over a photograph, which fills everything above it, and wrong over a
   gradient: the first reel came out as a headline in the bottom third of a
   frame that was otherwise empty.

   A source check, not a pixel one — it proves the branch exists and that a
   photo card still takes the original numbers. What it looks like was
   checked by rendering it at both ratios and looking. */
/* The type scale used to be six numbers spread through the drawing code,
   each changed on its own when a card looked wrong, and they had drifted into
   five lines of 108px caps filling a 4:5 frame edge to edge. It is one table
   now, so these read it out and check the claims rather than the spelling of
   the code that used to hold them. */
function headlineScale() {
  const html = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
  const m = html.match(/const HEADLINE = \{[\s\S]*?\n\};/);
  if (!m) return null;
  try { return new Function(`${m[0]} return HEADLINE;`)(); } catch { return null; }
}
const SCALE = headlineScale();

ok('the type scale is in one table, not scattered through the drawing',
  SCALE && SCALE.bare && SCALE.photo && SCALE.gutter,
  'six numbers in six places is how it drifted into a wall of type');

ok('a card with no photograph sets its headline larger and higher', (() => {
  const html = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
  const bare = /const bare\s*=\s*!S\.bgImage\s*&&\s*!S\.videoLoaded/.test(html);
  const lift = /const lift\s*=\s*bare/.test(html);
  if (!bare || !lift || !SCALE) return false;
  // Larger and allowed more lines than the same card with a picture on it.
  return ['4:5', '9:16'].every(r =>
    SCALE.bare[r].size > SCALE.photo[r].size && SCALE.bare[r].max >= SCALE.photo[r].max);
})());

ok('a headline does not fill the frame edge to edge', (() => {
  if (!SCALE) return false;
  // 4 lines of 96px at 1.03 is 395px of a 1350px card — a third of it, which
  // leaves the picture, the kicker and the attribution somewhere to be.
  const h = SCALE.bare['4:5'];
  return h.size * h.leading * h.max < 1350 * 0.45;
})(), 'five lines of 108px read as shouting, not as a newsroom');

ok('the leading is tight enough to read as one block', (() => SCALE
  && [SCALE.bare['4:5'], SCALE.bare['9:16'], SCALE.photo['4:5'], SCALE.photo['9:16']]
     .every(h => h.leading <= 1.06))(),
  'loose leading turns a stack of large type into several separate lines');

ok('a headline is never dropped, only shrunk then visibly cut', (() => {
  const html = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
  return /while\(hlLines\.length>MAXL&&hlSz>MINSZ\)/.test(html) && /\+'…'/.test(html);
})());

ok('the backdrop’s rule sits on the headline’s own gutter', (() => {
  const html = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
  return /const mx = HEADLINE\.gutter\[S\.ratio\]/.test(html);
})(), 'two bars on a margin of their own read as a rendering fault');

ok('case is applied when the card is drawn, not on the way in', (() => {
  const html = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
  return /set\('headline', v => S\.breaking\.headline = v\.slice\(0,160\)\);/.test(html)
    && /d\.headline\.toUpperCase\(\)/.test(html);
})(), '"NDTV" does not survive being uppercased and then lowercased again');

ok('a headline is set in sentence case, as a newspaper sets one', (() => {
  const html = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
  // The default, and the switch back, both have to be there: caps at the size
  // a headline is set reads as shouting, but the old way must stay renderable.
  return /textCase: 'sentence'/.test(html)
    && /v === 'upper' \? 'upper' : 'sentence'/.test(html);
})());

ok('the outlet’s own capitalisation reaches the card', (() => {
  const html = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
  // Nothing may uppercase or lowercase a headline on its way through the app.
  return !/breaking\.headline = [^\n]*\.toUpperCase\(\)/.test(html)
    && !/breaking\.headline = [^\n]*\.toLowerCase\(\)/.test(html);
})(), 'sentence case is only honest if "BJP" and "NDTV" survive it');
ok('a card WITH a photograph keeps the numbers it had', (() => {
  const html = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
  // The photo branch of each ternary has to be the original value, or this
  // "fix" quietly restyled every card in every carousel.
  return /\?\s*\(S\.ratio==='9:16'\s*\?\s*0\.26\s*:\s*0\.16\)\s*:\s*\(S\.ratio==='9:16'\s*\?\s*0\.20\s*:\s*0\.12\)/.test(
           html.replace(/\s+/g, ' ').replace(/ \?/g, '?').replace(/\? /g, '?'))
    || /0\.20 : 0\.12/.test(html);
})(), 'the photo card was correct and must not move');

/* The closing card. Its rows share the band evenly and stop at 80% of the
   height, where Instagram's caption and audio row begin — that part was
   right and is not a gap to close. What was wrong is that its body text was
   sized for a 4:5 card and read as a smaller, weaker frame beside story
   cards carrying a 132px headline. */
ok('the closing card sizes its text per ratio', (() => {
  const html = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
  return /const bodyCap=S\.ratio==='9:16' \? 54 : 38/.test(html)
    && /Math\.min\(bodyCap,/.test(html);
})());
ok('the band still stops clear of Instagram’s caption UI', (() => {
  const html = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
  // 0.20 of the height reserved at the foot of a 9:16 frame. Measured on a
  // rendered card: content ends at 75%, the reserved band starts at 80%.
  return /'9:16':\s*\{\s*top:0\.10,\s*bottom:0\.20/.test(html)
    && /bottom:\s*Math\.min\(H\*\(1-z\.bottom\)/.test(html);
})(), 'filling that space would put text under the caption');

/* The photo credit. Caught on a live run: it was drawn right after the
   background, and the Breaking layout then painted a scrim over the bottom
   half ending at 96% black, so the credit rendered at about 3% white. The
   pictures are the outlets' own and the credit is what names them, so an
   unreadable one is no attribution at all. */
/* The only workflow that looks backwards. It reads the account's own numbers
   with the same credential publish.mjs writes with, and must never post. */
ok('measuring what was posted cannot post', (() => {
  const steps = docs['insights.yml']?.jobs?.measure?.steps || [];
  const bodies = steps.map(st => `${st.run || ''}${st.with?.script || ''}`).join('\n');
  return steps.length > 0
    && /insights\.mjs/.test(bodies)
    && !/publish\.mjs/.test(bodies)
    && !/IG_USER_ID/.test(JSON.stringify(docs['insights.yml']));
})(), 'the loop reads; only approve.yml and auto.yml write to the account');

/* 28 December 2026: the first Instagram numbers were waited for while the job copied a gigabyte of films it never opens, for eight minutes. */
ok('measuring and the reading of comments copy neither films nor pictures', [docs['insights.yml']?.jobs?.measure, docs['comments.yml']?.jobs?.read].every(j => {
  const w = (j?.steps || []).find(st => /actions\/checkout/.test(st.uses || ''))?.with || {};
  return w['sparse-checkout-cone-mode'] === false && /^\/\*$/m.test(w['sparse-checkout']) && /^!\/data\/editions\/\*\*\/\*\.mp4$/m.test(w['sparse-checkout']) && !/edition\.json|ledger/.test(w['sparse-checkout']);
}));
ok('what the numbers mean is decided by a module, not the workflow', (() => {
  const steps = docs['insights.yml']?.jobs?.measure?.steps || [];
  const bodies = steps.map(st => `${st.run || ''}${st.with?.script || ''}`).join('\n');
  /* Naming data/weights.json is fine — the step has to commit it. Working out
     what goes IN it is not: these weights reorder a front page, so they have
     to live where they can be tested and argued with. The way that rule gets
     broken is a `node -e` one-liner, so that is what is banned. */
  const nodeCalls = [...bodies.matchAll(/node\s+(\S+)/g)].map(m => m[1]);
  return steps.length > 0
    && nodeCalls.length > 0
    && nodeCalls.every(c => c.endsWith('.mjs'));
})(), 'every expensive bug in this repo’s history was logic inside YAML');

ok('a post is left to settle before it is measured', (() => {
  const steps = docs['insights.yml']?.jobs?.measure?.steps || [];
  return steps.some(st => /--after-hours/.test(st.run || ''));
})(), 'an hours-old reach figure is how far a post has got, not how far it went');

/* 29 December 2026: Instagram refused all 120 questions because the reading key had run out, and the run ended green. */
ok('a dead or nearly dead reading key fails the measuring, after what was learnt is kept and before the run is reported', (() => {
  const steps = docs['insights.yml']?.jobs?.measure?.steps || [];
  const kept = steps.findIndex(st => /--apply/.test(st.run || '')), key = steps.findIndex(st => /token-check\.mjs --key IG_STATS_TOKEN/.test(st.run || '')), told = steps.findIndex(st => /report-run/.test(st.uses || ''));
  return kept >= 0 && key > kept && told > key && /exit 1/.test(steps[key].run) && /"\$CODE" = 2/.test(steps[key].run) && /"\$CODE" = 3/.test(steps[key].run) && !/"\$CODE" = 4/.test(steps[key].run)
    && /steps\.key\.outputs\.note/.test(String(steps[told].with?.note)) && steps[told].if === 'always()';
})(), 'a key that stops reading is the owner’s to renew, and only an issue tells them');

ok('the insights run reports itself like every other', (() => {
  const steps = docs['insights.yml']?.jobs?.measure?.steps || [];
  return steps.some(st => /report-run/.test(st.uses || ''));
})());

/* The strip along the foot of every card is gone.
   It was a fake scrolling ticker on a still image — broadcast furniture
   pretending to be a live feed, and the least honest thing on the card. The
   follow it carried has a card of its own now, which is a better place to
   ask than a strip nobody reads. */
ok('no card carries a fake ticker', (() => {
  const r = fs.readFileSync(join(ROOT, 'automation/render.mjs'), 'utf8');
  const c = fs.readFileSync(join(ROOT, 'automation/lib/compose.mjs'), 'utf8');
  return /ticker: arg\('ticker', ''\)/.test(r) && !/ticker:/.test(c);
})());

ok('the ask has a card of its own instead', (() => {
  const c = fs.readFileSync(join(ROOT, 'automation/lib/compose.mjs'), 'utf8');
  return /export function composeFollow/.test(c)
    && /composeFollow\(opts\)/.test(c);
})());

ok('the photo credit is drawn over the layout, not under its scrim', (() => {
  const html = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
  const scene = html.slice(html.indexOf('function drawScene('));
  const body = scene.slice(0, scene.indexOf('\n}'));
  const credit = body.indexOf('drawPhotoCredit(theme)');
  const layout = body.indexOf("case 'breaking':");
  return credit > 0 && layout > 0 && credit > layout;
})(), 'a credit nobody can read is not a credit');

ok('the app offers an approve link rather than a credential', (() => {
  const html = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
  return /issues\/new/.test(html) && /encodeURIComponent\('\/approve /.test(html)
    && !/IG_ACCESS_TOKEN/.test(html);
})(), 'a static page cannot hold a secret and must not look as though it does');

ok('every third-party action used by the reel is pinned too', (() => {
  const steps = docs['daily.yml']?.jobs?.build?.steps || [];
  return steps.filter(st => st.uses && !st.uses.startsWith('./'))
    .every(st => /@v\d+$/.test(st.uses));
})());
ok('the voice model is cached rather than fetched every run', (() => {
  const steps = docs['daily.yml']?.jobs?.build?.steps || [];
  return steps.some(st => /actions\/cache@/.test(st.uses || '') && /piper/.test(JSON.stringify(st.with || {})));
})(), 'it is 63 MB and it does not change');
ok('a reel still speaks when the neural voice cannot be fetched', (() => {
  const step = (docs['daily.yml']?.jobs?.build?.steps || [])
    .find(st => /automation\/reel\.mjs/.test(st.run || ''));
  // piper when the model arrived, espeak-ng when it did not.
  return /--voice piper/.test(step?.run || '') && /--voice espeak/.test(step?.run || '');
})());
ok('a reel is built where it cannot cost the run', (() => {
  const step = (docs['daily.yml']?.jobs?.build?.steps || [])
    .find(st => /automation\/reel\.mjs/.test(st.run || ''));
  // A day with no reel is a day with a carousel, which is the post that
  // matters, so an ffmpeg problem must not fail the run.
  return step?.['continue-on-error'] === true;
})());

ok('publishing has time for Meta to transcode a reel',
  (docs['approve.yml']?.jobs?.publish?.['timeout-minutes'] || 0) >= 20,
  `${docs['approve.yml']?.jobs?.publish?.['timeout-minutes']} minutes`);

ok('the whole day can be run without GitHub or Instagram', (() => {
  const pkg = JSON.parse(fs.readFileSync(join(ROOT, 'package.json'), 'utf8'));
  return /dv\.mjs day/.test(pkg.scripts?.day || '');
})(), 'npm run day is the thing that never existed');

// The token reminder — must stay silent when there is nothing wrong.
for (const [state, shouldOpen] of [['ok', false], ['skipped', false], ['unknown', false],
                                   ['expiring', true], ['invalid', true]]) {
  let opened = false, closed = false;
  try {
    await runScript(docs['token-check.yml'], 'Open or update the reminder', {
      github: { rest: { issues: {
        listForRepo: async () => ({ data: [] }),
        create: async () => { opened = true; return { data: { number: 2 } }; },
        update: async () => { closed = true; },
        createComment: async () => {},
      } } },
      context, env: { STATE: state, MESSAGE: 'test message' },
    });
    ok(`token state "${state}" ${shouldOpen ? 'opens' : 'does not open'} an issue`,
      opened === shouldOpen, `opened=${opened}`);
  } catch (e) {
    ok(`token state "${state}" handled`, false, e.message);
  }
  void closed;
}

/* ── The owner's screen ───────────────────────────────────────────
 *
 * The Today tab of index.html, which is the page at the root of the site and
 * the one the owner opens every morning. It is where posts are read and
 * approved, so what it shows has to be what the approval issue shows.
 *
 * These checks were first written against preview.html — an older page that
 * nothing links to. It was rebuilt at some length before anybody noticed the
 * owner's screenshots were of a different app. preview.html only forwards
 * now, and there is a check for that too: two approval screens are two
 * things to keep honest, and they had already drifted apart once.
 *
 * Source checks. What it looks like was checked by rendering it at phone
 * width, light and dark, with a story marked as posted, and looking. */
const app = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
const today = app.slice(app.indexOf('async function loadToday('));

ok('the owner’s screen is built for the device it is read on',
  /<meta name="viewport"[^>]*width=device-width/.test(app));

ok('it offers every post in every section', (() => {
  return /\(data\.sections \|\| \[\]\)\.flatMap\(sec =>/.test(today)
    && /filter\(p => p\.kind === 'carousel'\)/.test(today);
})(), 'a section stopped being one post when the channel went to a post per story');

ok('it states the doubts the pipeline had rather than its own', (() => {
  // The list lib/doubts.mjs computed and the edition carries — the same one
  // the approval issue prints. Working its own out came to a shorter and
  // calmer answer than the issue's, on the screen the owner approves from.
  return /Array\.isArray\(data\.warnings\) \? data\.warnings\.slice\(\)/.test(today);
})(), 'two screens disagreeing about how sure the pipeline is, is worse than either');

ok('a story can be posted without typing anything', (() => {
  return /issues\/new`/.test(today)
    && /encodeURIComponent\('\/approve ' \+ words\)/.test(today)
    // The body has to name the edition, or the publisher cannot pin what
    // the post was offered at and would publish whatever is newest.
    && /encodeURIComponent\(`edition: \$\{data\.id\}/.test(today);
})(), 'the alternative is typing a command into a phone keyboard');

ok('the page holds no credential',
  !/ghp_|github_pat_|IG_ACCESS_TOKEN|access_token=/.test(app),
  'a page served from Pages is public; a token in it is a published token');

// As values, not as mentions: comments in that file say which colours these
// replaced, and a test that cannot tell a declaration from a sentence about
// one would be satisfied by deleting the explanation.
ok('it is the colour of the cards it makes',
  /--ui-bg:\s*#F4F1EA/i.test(app)
  && !/:\s*#060608\b/i.test(app.slice(0, app.indexOf('</style>'))),
  'the cards are paper and the app around them was an alarm panel');

ok('and has a night version that is warm rather than black',
  /@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{[^}]*--ui-bg:\s*#15130F/i.test(app));

ok('every card the post would carry is shown', (() => {
  // Not just the cover: the owner is approving what they can see, and a card
  // nobody looked at is a card nobody checked.
  return /slides\.map\(\(p,i\)=>/.test(today) && /post\.files \|\| \[\]/.test(today);
})());

ok('a card is large enough to proofread on a phone', (() => {
  // It was a 138-pixel thumbnail of a 1080-pixel design.
  return /\.today-slides img\{width:min\(7\dvw,3\d\dpx\)/.test(app);
})(), 'the owner is approving what is written on it');

ok('a story that has been posted stops being offered', (() => {
  return /data\/ledger\.json/.test(today) && /today-done/.test(today)
    // By the article's link, not the post id: "top-1" is a position, and
    // tomorrow's top-1 is a different story.
    && /posted\.get\(st\.link\)/.test(today);
})(), 'a button that stays put after it is tapped reads as "it did not work"');

ok('the studio opens on the design that is posted', (() => {
  const m = app.match(/const S = \{[\s\S]{0,600}?theme:\s*'(\w+)',\s*ratio:\s*'([\d:]+)'/);
  return m && m[1] === 'paper' && m[2] === '4:5';
})(), 'it opened on a dark theme nobody has been sent since the cards went to paper');

ok('and the theme picker can pick it',
  /data-theme="paper"/.test(app) && /data-theme="ivory"/.test(app) && /data-theme="slate"/.test(app));

ok('there is one owner’s screen, and the old one forwards to it', (() => {
  const old = fs.readFileSync(join(ROOT, 'preview.html'), 'utf8');
  return /http-equiv="refresh"/.test(old) && old.length < 1500
    && !/issues\/new/.test(old);
})(), 'two approval screens are two things to keep honest');

/* ── Approving from the phone ─────────────────────────────────── */
ok('a phone’s capital A still approves', (() => {
  const c = a?.jobs?.publish?.if || '';
  // GitHub's expression language has no lowercase function, so both
  // spellings are written out. The planner that reads the words is already
  // case-insensitive; this gate was not, and the mismatch failed in silence.
  return /startsWith\(github\.event\.comment\.body, '\/Approve'\)/.test(c)
    && /startsWith\(github\.event\.issue\.title, '\/Approve'\)/.test(c);
})(), 'a phone keyboard capitalises the first letter of a comment');

ok('whether to close the issue is the planner’s answer', (() => {
  const steps = a?.jobs?.publish?.steps || [];
  const say = steps.find(st => /issues\.update/.test(st.with?.script || ''));
  const body = say?.with?.script || '';
  // An offer stays open while it still offers something; an issue the app
  // opened is a command and closes when it is done. Which of the two this is
  // is decided in lib/plan.mjs, not here.
  return /left\.closeAfter/.test(body) && !/remaining \|\| \[\]\)\.length\)\s*\{/.test(body);
})(), 'seven taps would otherwise leave seven open issues on the owner’s phone');

ok('the workflow reads where the approval came from and carries it', (() => {
  const steps = a?.jobs?.publish?.steps || [];
  return steps.some(st => /setOutput\('from', byComment/.test(st.with?.script || ''))
    && steps.some(st => /--from "\$\{\{ steps\.pin\.outputs\.from \}\}"/.test(st.run || ''));
})(), 'reading the event is plumbing; what it means is a decision');

/* ── Every layout a post can use has a paper version ──────────────
 *
 * The cards are drawn on paper now, and the light layouts were written one
 * at a time — breaking, detail, follow. `quote`, the card that shows a
 * figure, never got one, and nothing noticed: drawQuote has no light branch,
 * so a story with a number in it drew the DARK card onto a cream frame. A
 * grey radial smudge where the scrim should be, the figure in the old
 * typeface, the label and the headline in white on paper — invisible — and
 * the bottom ticker bar, taken off every other card weeks ago, back again.
 * Two of the twelve posts in the live run of 2026-12-04 were that card.
 *
 * So: every layout composeStoryPost can emit must branch to a light one. */
{
  const page = fs.readFileSync(join(ROOT, 'index.html'), 'utf8');
  for (const layout of ['Breaking', 'Quote', 'Detail', 'Follow']) {
    const fn = page.slice(page.indexOf(`function draw${layout}(theme)`));
    const body = fn.slice(0, fn.indexOf('\n}'));
    ok(`the ${layout.toLowerCase()} layout has a paper version`,
      new RegExp(`isLight\\(theme\\)\\s*\\)\\s*\\{\\s*draw${layout}Light`).test(body)
      && page.includes(`function draw${layout}Light(theme)`),
      'without it the dark card is drawn onto a cream frame');
  }
  ok('and no paper card draws the ticker bar', (() => {
    // The thing along the bottom, which the owner asked to be rid of. The
    // light functions must not call it.
    return ['BreakingLight', 'QuoteLight', 'DetailLight', 'FollowLight'].every(name => {
      const at = page.indexOf(`function draw${name}(theme)`);
      if (at < 0) return false;
      const body = page.slice(at, at + page.slice(at).indexOf('\n}'));
      return !/drawTicker/.test(body);
    });
  })());
}

/* ── The commit the offer points at ───────────────────────────────
 *
 * The bug this exists to stop was in every approval issue this channel ever
 * opened, from the first one, and it is why nothing was ever posted.
 *
 * The issue pins the commit its card images are fetched from, and it was
 * pinning $GITHUB_SHA — the commit that TRIGGERED the run. The edition is
 * rendered and committed during the run, after that commit, so the paths did
 * not exist at it: raw.githubusercontent answered 404 to every card, the
 * owner opened an issue of broken images, and approving it would have been
 * refused anyway, because the publisher checks the files exist at the pinned
 * commit before posting. Checked on a live issue: all three images 404.
 *
 * The commit that carries the cards is the one push-data.sh made, and only
 * that script knows it — when main has moved under a long run it re-parents
 * the staged tree onto the new tip. So it reports the sha and the workflow
 * carries it to the offer, which is plumbing, not a decision. */
for (const [file, job] of [['daily.yml', 'build'], ['watch.yml', null], ['correct.yml', null],
                           ['roundup.yml', 'build']]) {
  const jobs = docs[file]?.jobs || {};
  const steps = Object.values(job ? { j: jobs[job] } : jobs).flatMap(j => j?.steps || []);
  const offer = steps.find(st => /dv\.mjs offer/.test(st.run || ''));
  if (!offer) { ok(`${file} offers something to approve`, false, 'no offer step'); continue; }

  ok(`${file} does not pin the offer to the commit that triggered the run`,
    !/GITHUB_SHA/.test(offer.run || ''),
    'the edition does not exist at that commit — every card 404s');

  ok(`${file} pins it to the commit that carries the cards`,
    /steps\.published\.outputs\.sha/.test(offer.run || ''), offer.run);

  ok(`${file} takes that sha from the step that pushed them`, (() => {
    const pub = steps.find(st => st.id === 'published');
    return Boolean(pub) && /push-data\.sh/.test(pub.run || '');
  })(), 'only push-data.sh knows which commit the data landed on');
}

ok('push-data.sh reports the commit it pushed', (() => {
  const sh = fs.readFileSync(join(ROOT, 'automation/push-data.sh'), 'utf8');
  // On every exit that leaves the data published, including the two where
  // another run got there first.
  return /report_sha\(\)/.test(sh)
    && (sh.match(/^\s*report_sha$/gm) || []).length >= 3
    && /GITHUB_OUTPUT/.test(sh);
})(), 'a run whose sha is not reported opens an issue of broken images');

/* ── The second wave of pictures ──────────────────────────────────
 *
 * Which photograph goes on a card is decided in imageFor, which downloads
 * files and measures them, so the decision itself is covered by tests in
 * test.mjs against articlePhotos and findPhoto. What cannot be reached from
 * there is the glue: that when every candidate came back too small, the
 * article pages are read BEFORE the small one is accepted.
 *
 * That gap is the whole bug. A feed names a 240-pixel thumbnail, the guessed
 * larger renditions do not exist, and the story went out blocky with the
 * approval issue noting it would look soft — while the outlet's own article
 * page declared the full-size photograph of that same story and nothing had
 * ever asked. Verified end to end against a local server, on this code and
 * on the previous commit, which published the thumbnail.
 *
 * A source check, so deleting the glue cannot pass quietly. */
const render = fs.readFileSync(join(ROOT, 'automation/render.mjs'), 'utf8');

ok('a picture too small for the card is not accepted until the articles are read',
  /if \(held && !found\.triedArticles && !opts\.noArticlePhotos\)/.test(render),
  'a 240px thumbnail beat the full-size photograph on the outlet’s own page');

ok('and the articles are not read while a feed picture is still in play',
  /query: '\(the feed\)', error: null, triedArticles: false/.test(render),
  'an article page costs a request per outlet; the feed cost nothing');

ok('reaching the library reports the articles as read', (() => {
  // Otherwise every outlet is fetched a second time, to no purpose, whenever
  // the library picture also turns out too small.
  return /triedArticles: !opts\.noArticlePhotos/.test(render);
})());

/* ── The evening round-up ──────────────────────────────────────────
 *
 * A third builder: the day's headlines, as Instagram Stories. It is held to
 * what the other two are — it makes something and asks; it holds no secret;
 * what it decides is decided in a module — and to one thing of its own: it
 * goes to Stories, which is the publisher's doing and nobody else's. */
{
  const r = docs['roundup.yml'];
  const steps = r?.jobs?.build?.steps || [];
  const text = fs.readFileSync(join(ROOT, '.github/workflows/roundup.yml'), 'utf8');
  ok('the round-up’s builder is never given the Instagram secrets',
    !JSON.stringify(r).includes('IG_') && !/secrets\.(?!GITHUB_TOKEN)/.test(text));
  ok('it only draws and opens an issue',
    !JSON.stringify(r).includes('publish.mjs') && !/media_publish|graph\.facebook/.test(text));
  ok('a run nobody started by hand makes one only if one is due', (() => {
    const make = steps.find(st => st.id === 'make');
    return /github\.event_name == 'schedule' \|\| inputs\.only_if_due == true/.test(make?.env?.ONLY_IF_DUE || '')
      && /--only-if-due "\$RUNNER_TEMP\/editions\.txt"/.test(make.run)
      && /git ls-tree -d --name-only origin\/main data\/editions\//.test(make.run)
      && /^\s*node automation\/roundup\.mjs "\$\{DUE\[@\]\}"$/m.test(make.run);
  })(), 'a run delivered at one in the morning would make a round-up of a day that had not happened');
  ok('a day with nothing to round up is not a failure',
    steps.filter(st => /push-data|dv\.mjs (offer|supersede)|issues\.create/.test((st.run || '') + (st.with?.script || '')))
      .every(st => /steps\.make\.outputs\.empty != 'yes'/.test(st.if || '')));
  ok('it can be made on demand by a push, as an edition can',
    (on(r)?.push?.paths || []).join() === '.github/roundup-now' && 'workflow_dispatch' in (on(r) || {}));
  ok('it is asked for more than once, because the schedule is not a clock',
    (on(r)?.schedule || []).length >= 3);
  ok('it starts from main as it is, not as it was when the run was asked for',
    steps.some(st => /actions\/checkout/.test(st.uses || '') && st.with?.ref === 'main'));
  ok('it does not wait in the builder’s queue, where a waiting run is dropped',
    r?.concurrency?.group && r.concurrency.group !== docs['daily.yml']?.concurrency?.group
    && r.concurrency['cancel-in-progress'] === false,
    'GitHub keeps one run waiting behind a lock and cancels the rest');
  ok('a machine with nothing to encode a video with still makes the frames', (() => {
    const ff = steps.find(st => /ffmpeg/.test(st.run || '') && !/roundup\.mjs/.test(st.run || ''));
    return ff?.['continue-on-error'] === true && steps.indexOf(ff) < steps.findIndex(st => st.id === 'make');
  })());
  ok('made again the same evening, it rewrites the offer that is open', (() => {
    const offer = steps.find(st => /dv\.mjs offer/.test(st.run || ''));
    const ask = steps.find(st => st.id === 'ask');
    return /--add-to work\/open-issues\.json/.test(offer?.run || '')
      && /--edition "\$\{\{ steps\.make\.outputs\.edition \}\}"/.test(offer.run)
      && /issues\.update/.test(ask?.with?.script || '') && /issues\.create/.test(ask.with.script);
  })());
  ok('the watch starts it when it is due, and lib/roundup.mjs decides', (() => {
    const w = docs['watch.yml']?.jobs?.watch?.steps || [];
    const asks = w.find(st => /dv\.mjs roundupdue/.test(st.run || ''));
    const starts = w.find(st => /workflow_id: 'roundup\.yml'[\s\S]*only_if_due: 'true'/.test(st.with?.script || '')
      && /createWorkflowDispatch/.test(st.with.script));
    return asks?.id === 'roundup' && asks['continue-on-error'] === true
      && /steps\.roundup\.outputs\.start == 'yes'/.test(starts?.if || '') && starts['continue-on-error'] === true
      && /roundupCatchUp/.test(fs.readFileSync(join(ROOT, 'automation/dv.mjs'), 'utf8'));
  })());

  /* Where it goes. The publisher is the only thing that can send a story,
     and it sends one only for a post the plan marks as one. */
  const pub = fs.readFileSync(join(ROOT, 'automation/publish.mjs'), 'utf8');
  ok('a story is sent only for a post that was approved as one',
    /const asStory = spec\.as === 'story';/.test(pub)
    && /if \(asStory\) return publishStory\(/.test(pub)
    && (pub.match(/media_type: 'STORIES'/g) || []).length === 2);
  ok('every frame is made ready before any is published', (() => {
    const fn = pub.slice(pub.indexOf('async function publishStory('));
    const body = fn.slice(0, fn.indexOf('\n}\n'));
    return body.indexOf('waitForContainer(frame.id') > 0
      && body.indexOf('waitForContainer(frame.id') < body.indexOf('media_publish');
  })(), 'half a round-up on the account is worse than none');
  ok('what did go out is written down even when the rest did not', (() => {
    const fn = pub.slice(pub.indexOf('async function publishStory('));
    const body = fn.slice(0, fn.indexOf('\n}\n'));
    return body.indexOf('await recordPublished(') > 0
      && body.indexOf('await recordPublished(') < body.indexOf('if (failure) throw');
  })(), 'or the next approval sends the first frames a second time');
  ok('a story is sent no caption and no description',
    (() => { const fn = pub.slice(pub.indexOf('async function publishStory('));
      const body = fn.slice(0, fn.indexOf('\n}\n'));
      return !/alt_text/.test(body) && !/caption:\s*(spec|caption)/.test(body); })());
  ok('a video is fetched from the site only when it is the approved file, byte for byte',
    /pinned\.hash !== onSite\.hash\) return null/.test(pub) && /createHash\('sha256'\)/.test(pub));

  /* The owner's page for it. */
  const sp = app.slice(app.indexOf('async function loadSpecials()'), app.indexOf('async function markSpecialsTab()'));
  ok('the round-up has a page of its own in the app',
    /data-panel="specials"/.test(app) && /id="specialsPanel"/.test(app) && sp.length > 2000);
  ok('it is approved the way everything is: the owner opens the issue', (() => {
    return /issues\/new`/.test(sp) && /encodeURIComponent\('\/approve ' \+ words\)/.test(sp)
      && /encodeURIComponent\(`edition: \$\{data\.id\}/.test(sp);
  })());
  ok('it reads its own pointer, not the one every edition rewrites',
    /data\/specials\.json/.test(sp) && !/data\/today\.json|data\/latest\.json/.test(sp));
  ok('it does not offer a round-up on any day but its own',
    /const tonight = !!data && data\.day === today;/.test(sp) && /if \(!tonight\) return/.test(sp));
  ok('it asks the publisher’s own rule when it would go out',
    /T\.decide\(\[id\], \{ now: Date\.now\(\), kind: 'roundup'/.test(sp));
  // …but for one the site has not got yet, which is handed over in pieces (2026-12-23; tried in test.mjs).
  ok('the offline cache leaves a video to the browser, and keeps none',
    /url\.pathname\.endsWith\('\.mp4'\)\) \{\s*if \(REPO && marked\(url\)\) event\.respondWith\(film\([^\n]+\n\s*return;\s*\}/.test(fs.readFileSync(join(ROOT, 'sw.js'), 'utf8')));
  ok('the page can draw every frame the round-up is made of',
    ['rucover', 'rustory', 'ruclose', 'rureel'].every(l => app.includes(`case '${l}':`))
    && /'rucover','rustory','ruclose','rureel'\]\.includes\(v\)/.test(app)
    // …and the video in the Reels' full-screen look (2026-12-13).
    // …now in the channel's signature, drawn by the theme it is given (2026-12-14).
    && /function drawRuReelFull\(theme\)/.test(app) && /if \(S\.roundup\.look==='full'\) return drawRuReelFull\(theme\);/.test(app)
    && /set\('look', v => R\.look = v === 'full' \? 'full' : ''\)/.test(app));
  ok('and no frame of it draws the ticker bar or a photograph — nor does the full-screen look, whose ground is light, not a film', (() => {
    return ['RuCover(theme)', 'RuStory(theme)', 'RuClose(theme)', 'RuReel(theme)', 'RuReelFull(theme)'].every(name => {
      const at = app.indexOf(`function draw${name}`);
      if (at < 0) return false;
      const body = app.slice(at, at + app.slice(at).indexOf('\n}'));
      return !/drawTicker|drawPhoto|bgImage|drawImage/.test(body);
    }) && !/drawImage|bgImage/.test(app.slice(app.indexOf('function ruGround('), app.indexOf('function drawRuReelFull(')));
  })());
}

/* ── The public page ───────────────────────────────────────────────
 *
 * read/index.html is the one page of this site a stranger is sent to. It
 * shows what was posted and sends the reader on to the article. It is held
 * to the owner's rules for everything published, and to one of its own: it
 * is made from the record, so nothing reaches it that was not approved. */
{
  const page = fs.readFileSync(join(ROOT, 'read/index.html'), 'utf8');
  const shared = fs.readFileSync(join(ROOT, 'automation/push-shared.sh'), 'utf8');
  const dv = fs.readFileSync(join(ROOT, 'automation/dv.mjs'), 'utf8');
  const lib = fs.readFileSync(join(ROOT, 'automation/lib/readmore.mjs'), 'utf8');

  ok('the public page reads the feed made for it, and not the record',
    /const FEED = '\.\.\/data\/read\.json';/.test(page)
    && !/ledger\.json|held\.json|today\.json|latest\.json|specials\.json|edition\.json/.test(page),
    'the record carries what Instagram calls a post and how far it reached');
  ok('the feed is made from the record alone, by the step that writes the record', (() => {
    const fn = dv.slice(dv.indexOf('async function cmdRecord('), dv.indexOf('async function cmdPrune('));
    return /readFeed\(after\.posted\)/.test(fn) && /join\(ROOT, FEED\)/.test(fn)
      && fn.indexOf('readFeed(after.posted)') > fn.indexOf('writeFile(path, JSON.stringify(after');
  })(), 'nothing is on the page that is not in the record');
  ok('and it travels with the record when the record is pushed',
    /SHARED=\(data\/ledger\.json [^)]*data\/read\.json[^)]*\)/.test(shared));
  ok('the watch makes the feed again from the record, so the page cannot drift from it', (() => {
    const steps = docs['watch.yml']?.jobs?.watch?.steps || [];
    const st = steps.find(x => /dv\.mjs readfeed/.test(x.run || ''));
    return /^automation\/push-shared\.sh "[^"]+" -- node automation\/dv\.mjs readfeed --fill$/.test((st?.run || '').trim())
      && st['continue-on-error'] === true && /always\(\)/.test(st.if || '');
  })(), 'the record is a file every approval writes: it is changed only through the helper');
  ok('making the feed again decides nothing: it reads the record and the editions, and no feed of news', (() => {
    const fn = dv.slice(dv.indexOf('async function cmdReadFeed('), dv.indexOf('/* Raise the app'));
    return /readFeed\(ledger\.posted/.test(fn) && !/fetch\(|shortlist|select/.test(fn);
  })());
  ok('the page prints no outlet’s name and no photograph', (() => {
    const names = ['Reuters', 'BBC', 'NDTV', 'The Hindu', 'Times of India', 'Hindustan Times', 'Indian Express',
      'PTI', 'ANI', 'AFP', 'Al Jazeera', 'Guardian', 'Bloomberg', 'CNN', 'News18', 'India Today'];
    return names.every(n => !new RegExp(`\\b${n}\\b`).test(page)) && !/<img\b/i.test(page)
      && !/s\.source|\.sourceNames|\.owner\b/.test(page);
  })());
  ok('it says nothing about how the channel is made',
    !/automat|\bAI\b|\bbot\b|generated|algorithm|pipeline|GitHub|workflow|approv/i.test(
      page.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')));
  ok('it leads nowhere else on this site', (() => {
    const hrefs = [...page.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
    return hrefs.every(h => /^https:\/\/(www\.instagram\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)/.test(h)
      || /^\.\.\/icon-\d+\.png$/.test(h) || /^\$\{esc\((url|post)\)\}$/.test(h));
  })(), 'the owner’s app is next door, and is not a reader’s business');
  ok('whatever it is handed is written out as text, never as markup',
    /const esc = v => String/.test(page) && !/innerHTML\s*=\s*[^`'"]*s\.(headline|line|label)\b(?!\))/.test(page)
    && (page.match(/\$\{esc\(s\.(headline|line|label|id|at)\)\}/g) || []).length >= 5);
  ok('only a web address is made into a link',
    /const web = u => \/\^https\?:/.test(page) && /const insta = u => \/\^https:\\\/\\\/\(www\\\.\)\?instagram\\\.com/.test(page));
  ok('the page holds no credential',
    !/ghp_|github_pat_|IG_ACCESS_TOKEN|access_token=/.test(page));
  ok('a caption sends nobody to the bio until the owner says the link is there',
    /export const IN_BIO = (true|false);/.test(lib)
    && /\.\.\.\(IN_BIO \? \[IN_BIO_LINE\] : \[\]\)/.test(fs.readFileSync(join(ROOT, 'automation/caption.mjs'), 'utf8')));
  ok('the owner’s app has the way to the page, and its address for the bio',
    /href="read\/"/.test(app) && /new URL\('read\/', location\.href/.test(app) && /id="copyRead"/.test(app));
}

/* ── Changing a post that is on offer ────────────────────────────
 *
 * The owner can ask for one post to be changed before it is posted — more
 * of the story, another picture, no picture. That is a workflow that
 * writes to an edition at a person's word, so it is held to what the
 * correction is held to: the owner only, the words never in a shell, no
 * way to reach the account — and it must leave the offer showing what it
 * made, or an approval would post the cards it had just replaced. */
try { docs['revise.yml'] = load('revise.yml'); ok('revise.yml parses', true); }
catch (e) { ok('revise.yml parses', false, e.message); }
try { docs['reoffer.yml'] = load('reoffer.yml'); ok('reoffer.yml parses', true); }
catch (e) { ok('reoffer.yml parses', false, e.message); }
{
  const rev = docs['revise.yml'], job = rev?.jobs?.revise, gate = job?.if || '';
  const steps = job?.steps || [];
  const runs = steps.filter(st => typeof st.run === 'string');
  ok('a post is changed only at the owner’s word', (() => {
    // Both ways of asking name the owner. The third, asking again by an
    // issue's number (2026-12-14), can be started only by someone with
    // write access — askagain.yml, or the owner — and the issue it names is
    // read again and must be the owner's own, open request.
    const text = fs.readFileSync(join(ROOT, '.github/workflows/revise.yml'), 'utf8');
    return /github\.event\.comment\.user\.login == github\.repository_owner/.test(gate)
      && /github\.event\.issue\.user\.login == github\.repository_owner/.test(gate)
      && Object.keys(on(rev) || {}).sort().join() === 'issue_comment,issues,workflow_dispatch'
      && /issue\.user\?\.login !== context\.repo\.owner/.test(text) && /issue\.state !== 'open'/.test(text);
  })());
  ok('by comment, only on an open approval issue',
    /issue\.state == 'open'/.test(gate) && /awaiting-approval/.test(gate));
  ok('it answers to its own three words and not to /approve',
    ['/more', '/picture', '/nopicture'].every(w => gate.includes(`'${w}'`)) && !/approve'/.test(gate));
  ok('changing a post cannot post to Instagram',
    !JSON.stringify(rev).includes('IG_') && !JSON.stringify(rev).includes('publish.mjs')
    && !JSON.stringify(rev).includes('secrets.'));
  ok('the owner’s words never pass through a shell',
    !runs.some(st => /github\.event\.(comment\.body|issue\.title|issue\.body)/.test(st.run))
    && runs.some(st => /revise\.mjs .*--words-file work\/words\.txt/.test(st.run))
    && !runs.some(st => /\$\{\{\s*steps\.ask\.outputs/.test(st.run)));
  ok('the edition’s name is checked before it is used as one',
    steps.some(st => /\^\[A-Za-z0-9_\.-\]\+\$/.test(st.with?.script || '')));
  ok('it pushes only the edition it changed, through the retrying helper',
    runs.some(st => /push-data\.sh "[^"]+" "data\/editions\/\$EDITION"/.test(st.run))
    && !runs.some(st => /git push/.test(st.run)));
  ok('it waits its turn with the builds, and a skipped run does not',
    job?.concurrency?.group === docs['daily.yml']?.concurrency?.group && !rev?.concurrency);
  ok('the offer is rewritten to show what was made', (() => {
    const at = n => steps.findIndex(st => n.test(st.run || st.with?.script || ''));
    const pushed = at(/push-data\.sh/), worked = at(/dv\.mjs reoffer/), wrote = at(/issues\.update\(\{[^}]*u\.number/);
    return pushed >= 0 && worked > pushed && wrote > worked;
  })());
  ok('the owner is answered whichever way it went, from the file the stage wrote', (() => {
    const say = steps.find(st => /Say what was done/.test(st.name || ''));
    return say?.if === 'always()' && /work\/revise\.json/.test(say.with?.script || '')
      && /Nothing was posted/.test(say.with?.script || '');
  })());

  const re = docs['reoffer.yml'];
  ok('an edition changed by hand rewrites its offer',
    (on(re)?.push?.paths || []).includes('data/editions/**/edition.json')
    && Object.values(re?.jobs || {}).flatMap(j => j.steps || []).some(st => /dv\.mjs reoffer/.test(st.run || '')));
  ok('keeping the offer true writes nothing to the repository and cannot post',
    re?.permissions?.contents === 'read' && !JSON.stringify(re).includes('IG_')
    && !JSON.stringify(re).includes('secrets.') && !JSON.stringify(re).includes('git push')
    && !JSON.stringify(re).includes('push-data'));

  /* And the approval itself: words written against an offer that has since
     had a story withdrawn, or a post changed, do not post that post. */
  ok('an approval is read against the edition as it stands on main', (() => {
    const both = ['decide', 'publish'].map(j => a?.jobs?.[j]?.steps || []);
    return both.every(st => st.some(x => /git show "origin\/main:data\/editions\/\$EDITION\/edition\.json" > work\/edition-now\.json/.test(x.run || ''))
      && st.some(x => /dv\.mjs plan[\s\S]*--current work\/edition-now\.json/.test(x.run || '')));
  })());
}

/* ── What the owner said about a post (2026-12-08) ──────────────
 * A remark is written down and answered. It must not be able to post, or
 * to change a post; the owner's words must never reach a shell; and the
 * two workflows that act on an issue's title must not take it for theirs. */
try { docs['feedback.yml'] = load('feedback.yml'); ok('feedback.yml parses', true); }
catch (e) { ok('feedback.yml parses', false, e.message); }
{
  const fb = docs['feedback.yml'], job = fb?.jobs?.feedback, gate = job?.if || '';
  const steps = job?.steps || [];
  const runs = steps.filter(st => typeof st.run === 'string');
  ok('a remark is taken only from the owner, by an issue or on an open offer',
    /github\.event\.comment\.user\.login == github\.repository_owner/.test(gate)
    && /github\.event\.issue\.user\.login == github\.repository_owner/.test(gate)
    && /issue\.state == 'open'/.test(gate) && /awaiting-approval/.test(gate)
    && Object.keys(on(fb) || {}).sort().join() === 'issue_comment,issues');
  ok('it answers to its own word and to a request for a change, never to an approval; and only it answers to /feedback',
    ['/feedback', '/Feedback', '/more', '/picture', '/nopicture', '/remove', '/Remove'].every(w => gate.includes(`'${w}'`))
    && !/approve'|clip'/i.test(gate)
    && !JSON.stringify(docs['revise.yml']?.jobs?.revise?.if || '').includes('feedback')
    && !fs.readFileSync(join(ROOT, '.github/workflows/approve.yml'), 'utf8').includes('/feedback')
    && !fs.readFileSync(join(ROOT, '.github/workflows/approve.yml'), 'utf8').includes('/remove'));
  ok('a post is taken off the list by the workflow that changes posts, which cannot post',
    ['/remove', '/Remove'].every(w => (docs['revise.yml']?.jobs?.revise?.if || '').includes(`'${w}'`)));
  /* 2026-12-12: a Reel from a post on X, by its link — asked of the
     workflow that changes posts, which cannot post; ffmpeg fetched for it as
     for /clip; and the edition it lands in, named by the stage, checked
     letter by letter before it is pushed. */
  ok('a Reel from a link is asked of the workflow that changes posts, by the owner, and cannot post', (() => {
    const gate = docs['revise.yml']?.jobs?.revise?.if || '';
    const text = fs.readFileSync(join(ROOT, '.github/workflows/revise.yml'), 'utf8');
    const steps = docs['revise.yml']?.jobs?.revise?.steps || [];
    const ff = steps.find(st => /ffmpeg/.test(st.name || ''))?.run || '';
    const pub = steps.find(st => st.name === 'Publish the change')?.run || '';
    return (gate.match(/'\/reel'|'\/Reel'/g) || []).length === 4 && /repository_owner/.test(gate)
      && /\(clip\|reel\)/.test(ff) && /grep -qE '\^\[A-Za-z0-9_\.-\]\+\$'/.test(pub)
      && !/secrets\.IG_|publish\.mjs/.test(text) && !fs.readFileSync(join(ROOT, '.github/workflows/approve.yml'), 'utf8').includes('/reel');
  })());
  /* 2026-12-13: a Reel whose story is not on offer has it looked for in the
     news and added to the edition the app shows — so the record of what was
     offered and the phone's pointers are published with the edition, and
     the job has the time to read and draw it. Still no key, still no post. */
  ok('a Reel’s story found in the news is published with the record of what was offered, and time is given for it', (() => {
    const job = docs['revise.yml']?.jobs?.revise || {};
    const pub = (job.steps || []).find(st => st.name === 'Publish the change')?.run || '';
    const text = fs.readFileSync(join(ROOT, '.github/workflows/revise.yml'), 'utf8');
    return /push-data\.sh "Changed at the owner's word" "data\/editions\/\$EDITION"/.test(pub)
      && ['data/offered.json', 'data/today.json', 'data/latest.json'].every(f => pub.includes(f))
      && !/data\/ledger\.json|data\/held\.json/.test(pub)
      && job['timeout-minutes'] >= 20 && !/secrets\./.test(text);
  })());
  ok('saying something about a post cannot post it, and cannot change it',
    !JSON.stringify(fb).includes('IG_') && !JSON.stringify(fb).includes('publish.mjs') && !JSON.stringify(fb).includes('secrets.')
    && !JSON.stringify(fb).includes('revise.mjs') && !JSON.stringify(fb).includes('render'));
  const keeper = fs.readFileSync(join(ROOT, 'automation/keep-feedback.sh'), 'utf8');
  ok('the owner’s words never pass through a shell',
    !runs.some(st => /github\.event\.(comment\.body|issue\.title|issue\.body)/.test(st.run))
    && runs.some(st => /^automation\/keep-feedback\.sh "\$EDITION" "\$ISSUE" "\$REF"$/.test(st.run.trim()))
    && /feedback\.mjs --edition "\$EDITION" --words-file work\/words\.txt --extra-file work\/extra\.txt/.test(keeper)
    && !runs.some(st => /\$\{\{\s*steps\.ask\.outputs/.test(st.run))
    && steps.some(st => /\^\[A-Za-z0-9_\.-\]\+\$/.test(st.with?.script || '')));
  ok('it keeps the one file it wrote, starting again from main when main has moved — and waits in nobody’s line',
    /git reset -q --hard origin\/main/.test(keeper) && /git add -- data\/feedback\.json/.test(keeper)
    && /git push -q origin HEAD:main/.test(keeper) && !/git add -A|data\/editions|ledger|held/.test(keeper)
    && keeper.indexOf('git reset -q --hard origin/main') < keeper.indexOf('feedback.mjs --edition')
    && /--ref "\$REF"/.test(keeper)
    && !runs.some(st => /git push|push-data|push-shared/.test(st.run))
    && job?.concurrency === undefined && fb?.concurrency === undefined);
  ok('the owner is told a remark was heard, from the file the stage wrote, and the issue is closed — and a request is answered by the workflow that makes the change', (() => {
    const say = steps.find(st => /Say it was heard/.test(st.name || ''));
    return say?.if === "always() && steps.ask.outputs.asking == 'no'" && /work\/feedback\.json/.test(say.with?.script || '')
      && /Nothing was posted or changed/.test(say.with?.script || '') && /state: 'closed'/.test(say.with?.script || '')
      && steps.some(st => /core\.setOutput\('asking'/.test(st.with?.script || ''));
  })());
  ok('the script that writes a remark down holds no credential and writes one file', (() => {
    const src = fs.readFileSync(join(ROOT, 'automation/feedback.mjs'), 'utf8') + fs.readFileSync(join(ROOT, 'automation/lib/feedback.mjs'), 'utf8');
    return !/IG_|ACCESS_TOKEN|graph\.facebook|fetch\(/.test(src) && (src.match(/writeFile\(/g) || []).length === 2
      && /data', 'feedback\.json'/.test(src);
  })());
}

/* The trial of trending places measures and nothing else: it reads the
   repository, is given no key, records nothing as offered and pushes
   nothing (docs/ARCHITECTURE.md item 28). */
{
  const text = fs.readFileSync(join(ROOT, '.github/workflows/trial-trends.yml'), 'utf8');
  const doc = yaml.load(text);
  const runs = Object.values(doc?.jobs || {}).flatMap(j => j.steps || []).map(st => st.run || '').join('\n');
  ok('the trial of trending places only reads, holds no key and offers nothing',
    doc?.permissions?.contents === 'read' && !text.includes('secrets.') && !/git push|publish\.mjs|approve/.test(runs)
    && (runs.match(/shortlist\.mjs[^\n]*--no-record/g) || []).length === 2 && /--no-trends/.test(runs)
    && JSON.stringify(doc?.on?.push?.paths) === '[".github/trial-trends-now"]');
}

/* ── What the line dropped, asked again (2026-12-14) ─────────────────
 *
 * The builds, the watch, a correction and the owner's changes share one
 * line, and GitHub keeps one run waiting in it: a third cancels the one
 * waiting. The owner's link (#270) was cancelled that way at 15:00, never
 * run, never answered. askagain.yml asks again for such a request when the
 * line is clear; revise.yml can be asked again for an issue by its number. */
{
  const ask = load('askagain.yml'), rev = load('revise.yml');
  const revText = fs.readFileSync(join(ROOT, '.github/workflows/revise.yml'), 'utf8');
  const askText = fs.readFileSync(join(ROOT, '.github/workflows/askagain.yml'), 'utf8');
  // The workflows in the line, read from the files themselves.
  const inLine = fs.readdirSync(join(ROOT, '.github/workflows')).filter(f => /\.ya?ml$/.test(f)).map(f => ({ f, d: load(f) }))
    .filter(({ d }) => JSON.stringify(d).includes('"group":"dailyvolex-daily"')).map(({ d }) => d.name).sort();
  const { LINE } = await import('./lib/askagain.mjs');
  ok('the line it watches is the line the files share — every workflow in it, and no other',
    JSON.stringify(inLine) === JSON.stringify([...LINE].sort())
    && JSON.stringify([...(ask.on?.workflow_run?.workflows || [])].sort()) === JSON.stringify([...LINE].sort())
    && JSON.stringify(ask.on.workflow_run.types) === '["completed"]', JSON.stringify({ inLine, LINE }));
  ok('it holds no secret, may start runs and read issues, and starts only the change to a post',
    !/secrets\./.test(askText) && ask.permissions?.actions === 'write' && ask.permissions?.issues === 'read'
    && ask.permissions?.contents === 'read' && !('pull-requests' in (ask.permissions || {}))
    && (askText.match(/createWorkflowDispatch/g) || []).length === 1 && /workflow_id: 'revise\.yml'/.test(askText)
    && !/approve|publish/i.test(askText.replace(/^#.*$/gm, '')));
  ok('it looks in a line of its own, and decides with the helper, not in the file',
    ask.concurrency?.group === 'dailyvolex-askagain' && ask.concurrency?.['cancel-in-progress'] === false
    && /node automation\/dv\.mjs askagain --issues work\/requests\.json --runs work\/line\.json --asked work\/asked\.json --owner "\$OWNER"/.test(askText)
    && /if: steps\.decide\.outputs\.issue != ''/.test(askText));
  ok('the change to a post can be asked again by an issue’s number, and says so in its name',
    rev.on?.workflow_dispatch?.inputs?.issue?.required === true
    && /github\.event_name == 'workflow_dispatch'\s*$/m.test(rev.jobs.revise.if)
    && /format\('Asked again: #\{0\}', inputs\.issue\)/.test(rev['run-name'] || '') && /github\.event\.issue\.title/.test(rev['run-name'] || ''));
  ok('asked again, the request is read from its issue and held to the gate’s rules: open, the owner’s, one of the words',
    /issue\.state !== 'open'/.test(revText) && /issue\.user\?\.login !== context\.repo\.owner/.test(revText)
    && /\(more\|picture\|nopicture\|clip\|reel\|remove\)/.test(revText) && /core\.setOutput\('issue', String\(issue\.number\)\)/.test(revText));
  ok('and the answer goes to that request, which is closed, as one just opened is',
    /const number = Number\('\$\{\{ steps\.ask\.outputs\.issue \}\}'\)/.test(revText)
    && /createComment\(\{ \.\.\.context\.repo, issue_number: number, body \}\)/.test(revText)
    && /issues\.update\(\{ \.\.\.context\.repo, issue_number: number,/.test(revText) && !/issue_number: context\.issue\.number/.test(revText));
}

/* The reporter's trial makes a film and nothing else: no secret of the
   accounts is given to it, and it pushes only its own folder. */
{
  const y = fs.readFileSync(join(ROOT, '.github/workflows/probe-reporter.yml'), 'utf8');
  ok('the reporter’s trial is given no account’s key and pushes only trial/reporter',
    !/secrets\./.test(y) && /push-data\.sh "A trial reporter's Reel — not on offer" "trial\/reporter"/.test(y)
    && /paths: \['\.github\/probe-reporter-now'\]/.test(y) && !/publish\.mjs|approve/.test(y));
}

/* 2026-12-20: the evening list's carry failed on "spawnSync convert ENOENT": the builder has no ImageMagick. */
ok('nothing that runs on the builder crops with ImageMagick\'s convert, which the builder does not have',
  ['automation/carry-reels.mjs', 'automation/revise.mjs', 'automation/motion.mjs'].every(f => !/execFileSync\('convert'/.test(fs.readFileSync(join(ROOT, f), 'utf8'))));
/* 2026-12-21, "Build it": comments under our own posts. The keys go to two
   steps — the hourly reading, and the sending — and the sending runs only on
   an issue the OWNER opened, after the comment is taken on main. */
{
  const c = docs['comments.yml'];
  const jobs = c?.jobs || {};
  const steps = Object.entries(jobs).flatMap(([name, j]) => (j.steps || []).map(st => ({ name, st })));
  const keyed = steps.filter(({ st }) => /IG_ACCESS_TOKEN|FB_ACCESS_TOKEN|THREADS_ACCESS_TOKEN/.test(JSON.stringify(st.env || {})));
  ok('comments: the keys go to the reading step and the sending step, and nothing else',
    keyed.length === 2
    && keyed.some(({ name, st }) => name === 'read' && /^node automation\/comment\.mjs --read /.test(st.run || ''))
    && keyed.some(({ name, st }) => name === 'send' && /^node automation\/comment\.mjs --send /.test(st.run || '')),
    JSON.stringify(keyed.map(k => [k.name, k.st.run])));
  const gate = jobs.send?.if || '';
  ok('comments: one is sent only on an issue the owner opened, titled /comment',
    /issue\.user\.login == github\.repository_owner/.test(gate) && /startsWith\(github\.event\.issue\.title, '\/comment '\)/.test(gate)
    && /github\.event_name == 'issues'/.test(gate) && !/schedule|workflow_dispatch/.test(gate)
    && /schedule|workflow_dispatch/.test(jobs.read?.if || '') && !/issues/.test(jobs.read?.if || ''));
  const sendSteps = jobs.send?.steps || [];
  const at = re => sendSteps.findIndex(st => re.test(st.run || ''));
  ok('comments: it is taken on main before a key is read, and how it went is written down even when sending failed',
    at(/push-shared\.sh[\s\S]*--claim/) >= 0 && at(/push-shared\.sh[\s\S]*--claim/) < at(/--send /)
    && /steps\.claim\.outputs\.go == 'yes'/.test(sendSteps[at(/--send /)]?.if || '')
    && /always\(\)/.test(sendSteps[at(/--settle/)]?.if || '') && /push-shared\.sh/.test(sendSteps[at(/--settle/)]?.run || ''));
  ok('comments: "Don\'t post" reads no key', !/secrets\.(?!GITHUB)/.test(JSON.stringify(jobs.drop || {})));
  const script = fs.readFileSync(join(ROOT, 'automation/comment.mjs'), 'utf8');
  const readFn = script.slice(script.indexOf('async function read()'), script.indexOf('async function hear()'));
  ok('comments: the reading sends nothing, and nothing here can make a post',
    readFn.length > 100 && !/sendOne|'POST'/.test(readFn)
    && !/publish\.mjs|media_publish|threads_publish/.test(script)
    && !/media_publish|\/media['`]/.test(fs.readFileSync(join(ROOT, 'automation/lib/commentask.mjs'), 'utf8')));
}

/* 2026-12-21, "can you check which all post were deleted or reviewed by meta": the asking reads, and only reads. */
{
  const text = fs.readFileSync(join(ROOT, '.github/workflows/still-up.yml'), 'utf8');
  const script = fs.readFileSync(join(ROOT, 'automation/still-up.mjs'), 'utf8');
  ok('whether our posts are still up is asked with the keys, and nothing can be posted, changed or written',
    /contents: read/.test(text) && !/contents: write|issues: write|actions: write/.test(text)
    && !/push-shared|git push|publish\.mjs/.test(text)
    && !/method:\s*['"](POST|DELETE)|['"]POST['"]|['"]DELETE['"]|writeFile|publish/.test(script));
}

/* ── Auto-post ──────────────────────────────────────────────────
 * The owner, 2026-12-23: "can you start posting by yourself", "Build auto-post switch". The second and last path to the
 * account. What the owner was told it would be is held here, line by line. */
{
  const au = docs['auto.yml'], J = au?.jobs || {}, text = fs.readFileSync(join(ROOT, '.github/workflows/auto.yml'), 'utf8');
  const steps = J.publish?.steps || [], i = re => steps.findIndex(st => re.test(`${st.run || ''}${st.with?.script || ''}`));
  const say = st => `${st?.run || ''}${st?.with?.script || ''}`;
  ok('two workflows can post and no third: the owner\'s approval, and the switch the owner turned on', (() => {
    const can = fs.readdirSync(join(ROOT, '.github/workflows')).filter(f => /node automation\/publish\.mjs/.test(fs.readFileSync(join(ROOT, '.github/workflows', f), 'utf8')));
    return can.sort().join() === 'approve.yml,auto.yml';
  })());
  ok('only an issue the owner opens can turn auto-post on or off', /github\.event\.issue\.user\.login == github\.repository_owner/.test(J.switch?.if || '')
    && /startsWith\(github\.event\.issue\.title, '\/auto'\)/.test(J.switch?.if || '') && Object.keys(on(au)).sort().join() === 'issues,workflow_dispatch'
    && !/auto\.mjs switch/.test(JSON.stringify([J.choose, J.publish, J.tidy])));
  ok('nothing in the repository turns it on by itself: no script opens an "/auto" issue', (() => {
    const files = [...fs.readdirSync(join(ROOT, 'automation')).filter(f => /\.(mjs|sh)$/.test(f) && !/^test/.test(f)).map(f => 'automation/' + f), ...fs.readdirSync(join(ROOT, '.github/workflows')).map(f => '.github/workflows/' + f)];
    return files.every(f => !/title:\s*[`'"]\/auto/i.test(fs.readFileSync(join(ROOT, f), 'utf8')));
  })());
  ok('the hour is taken up, and the owner told of each Reel, before the job that can post begins', (() => {
    const c = (J.choose?.steps || []).map(say), take = c.findIndex(x => /auto\.mjs take/.test(x)), tell = c.findIndex(x => /issues\.create\(/.test(x));
    return take >= 0 && /^automation\/push-shared\.sh/.test(c[take].trim()) && tell > take && /assignees: \[context\.repo\.owner\]/.test(c[tell]) && J.publish?.needs === 'choose'
      && /needs\.choose\.result == 'success'/.test(J.publish?.if || '') && !JSON.stringify(J.choose).includes('secrets.');
  })());
  ok('after the wait, and before the keys are read, the switch, the message and the story are looked at again', (() => {
    const wait = i(/dv\.mjs until/), read = i(/listForRepo/), still = i(/auto\.mjs still/), claim = i(/dv\.mjs claim/), post = i(/publish\.mjs --plan/);
    const r = say(steps[read]);
    return wait >= 0 && wait < read && read < still && still < claim && claim < post && /creator: context\.repo\.owner/.test(r) && /origin\/main:\$\{p\}/.test(r)
      && /steps\.still\.outputs\.go == 'yes'/.test(steps[claim].if) && /steps\.still\.outputs\.go == 'yes'/.test(steps[post].if) && /steps\.claim\.outputs\.go == 'yes'/.test(steps[post].if);
  })());
  ok('the keys are given to its posting step alone, the same ones as an approval\'s', (() => {
    const keyed = Object.values(J).flatMap(j => j.steps || []).filter(st => /secrets\./.test(JSON.stringify(st)));
    return keyed.length === 1 && JSON.stringify(keyed[0].env) === JSON.stringify(secretSteps[0].env) && keyed[0].run === secretSteps[0].run && !/secrets\./.test(JSON.stringify({ ...J.publish, steps: [] }));
  })());
  ok('one that does not go out stops the rest, and turns auto-post off', J.publish?.strategy?.['fail-fast'] === true && J.publish?.strategy?.['max-parallel'] === 1 && (() => {
    const stop = steps.find(st => /auto\.mjs stop/.test(st.run || ''));
    return /failure\(\)/.test(stop?.if || '') && /settle\.outputs\.failed != ''/.test(stop?.if || '') && /auto\.mjs tidy/.test(JSON.stringify(J.tidy)) && /always\(\)/.test(J.tidy?.if || '');
  })());
  ok('it posts by the steps an approval posts by, in the same order', (() => {
    const order = list => list.map(st => (/(?:dv\.mjs (?:plan|due|until|claim|settle)|publish\.mjs)/.exec(st.run || '') || [])[0]).filter(Boolean).join();
    return order(steps) === order(docs['approve.yml'].jobs.publish.steps);
  })());
  ok('no words anybody wrote are pasted into its scripts', !/\$\{\{[^}]*(?:issue\.(?:title|body)|comment\.body|label|posted|failed|outputs\.said|outputs\.why)[^}]*\}\}/.test(
    Object.values(J).flatMap(j => j.steps || []).map(say).join('\n')));
  ok('the watch starts it when an hour of it is near, and it can hold nothing up', (() => {
    const w = docs['watch.yml'].jobs.watch.steps, near = w.findIndex(st => /auto\.mjs near/.test(st.run || '')), start = w.findIndex(st => /--start auto\.yml/.test(st.run || ''));
    return near >= 0 && start === near + 1 && w[near]['continue-on-error'] === true && w[start]['continue-on-error'] === true && /near == 'yes'/.test(w[start].if) && near < w.findIndex(st => /shortlist\.mjs/.test(st.run || ''));
  })());
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
