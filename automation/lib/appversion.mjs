/* Which version of the app a phone is running, and whether it is the latest.
 *
 * The app is installed to the owner's home screen and stays alive there for
 * days. A fix that is pushed does not reach it until the page is loaded
 * again, and nothing made that happen: the owner went on using, and sending
 * screenshots of, a screen that had already been replaced.
 *
 * So the page carries a version, looks now and then at the copy on the
 * server, and reloads itself when the server's is different. That only works
 * if the version actually changes whenever the app does — and "remember to
 * bump it" is exactly the kind of rule that is kept until the day it
 * matters. So it is not a rule. A fingerprint of the page is kept beside the
 * version it was taken at (automation/app.lock.json), a test fails when the
 * page no longer matches it, and one command — `node automation/dv.mjs
 * stamp` — raises the version and takes a new one.
 *
 * Pure. Text in, text out.
 */

import { createHash } from 'node:crypto';

export const BUILD_RE = /window\.BUILD='([^']*)'/;

export function buildOf(html) {
  const m = String(html || '').match(BUILD_RE);
  return m ? m[1] : null;
}

/* The page with its own version taken out, hashed — so raising the version
   does not itself look like a change to the page. */
export function fingerprint(html) {
  return createHash('sha256')
    .update(String(html || '').replace(BUILD_RE, "window.BUILD=''"))
    .digest('hex');
}

/* The day, then a letter: 2026-12-05-a, 2026-12-05-b … and on a day with
   more than twenty-six, a number after the z. */
export function nextBuild(current, today) {
  const m = String(current || '').match(/^(\d{4}-\d{2}-\d{2})-([a-z])(\d*)$/);
  // Never backwards: a version stamped late in the evening in one time zone
  // is tomorrow's in another, and the next one must still come after it.
  if (!m || m[1] < today) return `${today}-a`;
  const day = m[1];
  if (m[2] !== 'z') return `${day}-${String.fromCharCode(m[2].charCodeAt(0) + 1)}`;
  return `${day}-z${(parseInt(m[3] || '1', 10) || 1) + 1}`;
}

/* Is the page the one the lock was taken from? */
export function isStamped(html, lock) {
  return !!lock && lock.build === buildOf(html) && lock.sha256 === fingerprint(html);
}

/* Raise the version if the page has changed since the lock; leave both
   alone if it has not. */
export function stamp(html, lock, today) {
  if (isStamped(html, lock)) return { html, lock, changed: false };
  const build = nextBuild(buildOf(html), today);
  const out = String(html).replace(BUILD_RE, `window.BUILD='${build}'`);
  return { html: out, lock: { build, sha256: fingerprint(out) }, changed: true };
}
