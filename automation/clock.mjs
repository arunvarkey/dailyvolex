#!/usr/bin/env node
/* The clock's hands. lib/clock.mjs decides when; this sleeps until then and
 * asks GitHub to start a workflow.
 *
 *   node automation/clock.mjs --for 320         keep time for 320 minutes
 *   node automation/clock.mjs --start clock.yml start one workflow, and stop
 *
 * The token is the run's own (GITHUB_TOKEN). A run may start a workflow that
 * can be started by hand; the publisher cannot be, and is never named here.
 * On the hour it also starts the reading of comments, which only reads, and
 * twice a day the measuring of what was posted.
 */
import { nextTick, awake, measures } from './lib/clock.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const sleep = msec => new Promise(r => setTimeout(r, msec));

// The only workflows this may start: the watch, its own successor, and the
// reading of comments — which, started this way, only reads: it sends a
// comment only on an issue the owner opened (comments.yml, lib/comments.mjs).
// And auto-post, started by the watch when an hour of it is near: it does
// nothing unless the owner's own "/auto on" stands (auto.yml, lib/auto.mjs).
// And the measuring of what was posted, twice a day: it asks for numbers, and posts nothing (insights.yml).
const MAY_START = new Set(['watch.yml', 'clock.yml', 'comments.yml', 'auto.yml', 'insights.yml']);

async function start(workflow) {
  if (!MAY_START.has(workflow)) throw new Error(`the clock does not start ${workflow}`);
  const repo = process.env.GITHUB_REPOSITORY, token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!repo || !token) { console.log(`(would start ${workflow} — no repository or token here)`); return true; }
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
                   'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json',
                   'User-Agent': 'dailyvolex-clock' },
        body: JSON.stringify({ ref: 'main' }),
      });
      if (r.status === 204) { console.log(`started ${workflow}`); return true; }
      console.log(`${workflow}: GitHub answered ${r.status} (attempt ${attempt})`);
      // Refused is refused: asking again changes nothing.
      if (r.status === 401 || r.status === 403 || r.status === 404 || r.status === 422) return false;
    } catch (e) { console.log(`${workflow}: ${e.message} (attempt ${attempt})`); }
    await sleep(attempt * 5000);
  }
  return false;
}

async function main() {
  const one = arg('start', null);
  if (one) { process.exit(await start(one) ? 0 : 1); }

  const minutes = Math.max(1, parseFloat(arg('for', '320')) || 320);
  const until = Date.now() + minutes * 60000;
  console.log(`keeping time for ${minutes} minutes`);
  for (;;) {
    const tick = nextTick(Date.now());
    if (tick.getTime() > until) break;
    await sleep(Math.max(0, tick.getTime() - Date.now()));
    const hhmm = tick.toISOString().slice(11, 16);
    if (awake(tick)) { console.log(`${hhmm} UTC — tick`); await start('watch.yml'); }
    else console.log(`${hhmm} UTC — night in India; the watch is not started`);
    /* What people said under the posts, on the hour, day and night: GitHub
       started the hourly reading not once in its first three hours. */
    if (tick.getUTCMinutes() === 0) await start('comments.yml');
    if (measures(tick)) await start('insights.yml');
  }
  console.log('time to hand over');
}

main().catch(e => { console.error(`clock failed: ${e.message}`); process.exit(1); });
