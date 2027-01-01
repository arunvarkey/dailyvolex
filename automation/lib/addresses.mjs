/* Is the address behind a fact really there?
 *
 * A fact the reports leave out is looked up by hand and kept with the two addresses it came from (told.mjs --fact). Twice in two
 * days an address was written as it would most likely be and not as it was read: no newsroom had such a page (31 December 2026
 * and 1 January 2027, both seen before anything went out). The machine that makes the Reels can reach the newsrooms, where the
 * one the facts are written on cannot, so it asks for each address as it makes the Reel, and one that is not there stops it from
 * being passed (motion.mjs, --review and --checked). A page that refuses us, or is slow, says nothing either way.
 */
export const addressesOf = story => [...new Set((story?.looked || []).flatMap(f => f?.from || []))].filter(u => /^https?:\/\//i.test(String(u)));

/* Not there: the newsroom says so, or sends whoever asks to its front page, or there is no such newsroom. Pure. */
export function isGone(asked, { status = null, url = null, code = null } = {}) {
  if (code) return code === 'ENOTFOUND';
  if (status === 404 || status === 410) return true;
  try { return status >= 200 && status < 300 && !!url && new URL(url).pathname.length <= 1 && new URL(asked).pathname.length > 1; } catch { return false; }
}

async function askFor(u) {
  try {
    const r = await fetch(u, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; newsreader)' }, signal: AbortSignal.timeout(15000) });
    await r.body?.cancel().catch(() => {});
    return { status: r.status, url: r.url };
  } catch (e) { return { code: e?.cause?.code || e?.name || 'failed' }; }
}

/* The addresses of a story's facts that are not there, each asked for twice before it is said. */
export async function goneOf(story, ask = askFor) {
  const out = await Promise.all(addressesOf(story).map(async u => (isGone(u, await ask(u)) && isGone(u, await ask(u)) ? u : null)));
  return out.filter(Boolean);
}
/* Of those, the ones the story still rests on: a fact put right since is not held against it. Pure. */
export const stillGone = (motion, story) => { const on = addressesOf(story); return (motion?.gone || []).filter(u => on.includes(u)); };
