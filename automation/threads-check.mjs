#!/usr/bin/env node
/* Can the channel post to Threads?
 *
 * The owner asked for posts to go to Threads as well. Threads has a key of
 * its own (lib/threads.mjs), and whether the one that has been saved works
 * is a fact about that key: whose account it is for, what it was given
 * leave to do, and how long it has left. This asks, and says — in words a
 * person can act on, and with nothing in them that is a secret: not the
 * key, not an id. An account's name is on the account.
 *
 * IT READS. It posts nothing and changes nothing.
 *
 *   node automation/threads-check.mjs
 */

import { readiness, redact, NEEDS } from './lib/threads.mjs';

const THREADS = 'https://graph.threads.net/v1.0';
const token = process.env.THREADS_ACCESS_TOKEN;

async function get(path, params) {
  const res = await fetch(`${THREADS}/${path}?${new URLSearchParams(params)}`);
  const body = await res.text();
  let json; try { json = JSON.parse(body); } catch { json = { raw: body }; }
  if (!res.ok || json.error) throw new Error(redact(json.error?.message || `HTTP ${res.status}`, token));
  return json;
}

if (!token) {
  console.log('Threads: no key is saved here yet (the secret is THREADS_ACCESS_TOKEN), so there is nothing to ask.');
  console.log('Until there is one, every post goes to Instagram as it always has and says once "Threads: not set up".');
  process.exit(0);
}

let me = null, debug = null, quota = null;
const said = [];
try { me = await get('me', { fields: 'id,username', access_token: token }); }
catch (e) { said.push(`whose key it is could not be read: ${e.message}`); }
try { debug = (await get('debug_token', { input_token: token, access_token: token })).data || null; }
catch (e) { said.push(`what the key was given could not be read: ${e.message}`); }
if (me?.id) {
  try { quota = ((await get(`${me.id}/threads_publishing_limit`, { fields: 'quota_usage,config', access_token: token })).data || [])[0] || null; }
  catch (e) { said.push(`how many posts are left today could not be read: ${e.message}`); }
}

const verdict = readiness({ me, debug });
if (verdict.who) console.log(`It is the key of: ${verdict.who}.`);
if (Array.isArray(debug?.scopes)) for (const n of NEEDS)
  console.log(`  ${debug.scopes.includes(n) ? 'has   ' : 'LACKS '} ${n}`);
if (verdict.days != null) console.log(`It is good for another ${verdict.days} days.${verdict.days <= 21 ? ' Renew it before then.' : ''}`);
if (quota?.config?.quota_total != null) console.log(`Posts in the last day: ${quota.quota_usage ?? 0} of ${quota.config.quota_total} allowed.`);
for (const s of said) console.log(`  (${s})`);

console.log(verdict.ready
  ? '\nThreads: ready. The next post that goes to Instagram goes there too, after it.'
  : `\nThreads: not ready — ${verdict.why}. Posts go to Instagram as they always have.`);
