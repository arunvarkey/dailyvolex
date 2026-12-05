/* Who this channel says it is when it fetches something.
 *
 * There are two answers, and which one a request gets is a decision rather
 * than a detail.
 *
 * ── The bot ──────────────────────────────────────────────────────
 *
 * Wikimedia and Openverse are open APIs run on somebody's budget. Wikimedia
 * asks clients to identify themselves and is strict about it; a request
 * pretending to be a browser is the kind they block, and rightly. Those
 * requests say what they are and where to complain.
 *
 * ── The browser ──────────────────────────────────────────────────
 *
 * Publishers are different, and this is the part worth being honest about in
 * a comment rather than burying.
 *
 * This file used to send the identified agent to everybody, with a note
 * beside it reading "Identified, not disguised. A site that would rather this
 * did not happen can say so, and several do." Several did: a handful of
 * outlets answer 403 to anything that is not a browser, and their stories
 * went out over a gradient while the photograph sat on a page we had
 * politely declined to read.
 *
 * The owner's instruction is to fetch them anyway. That is the same call they
 * already made about the licence — these are the outlets' own photographs,
 * used without one, knowingly — and this is the request that makes the rest
 * of it work. It is their channel and their exposure.
 *
 * What it is NOT, and what this file will not quietly become: it is one
 * header. Nothing here solves a CAPTCHA, logs in, pays for anything, or goes
 * around a paywall — a page behind one has no og:image to read, so there is
 * nothing to gain by trying. It does not touch robots.txt handling or the
 * rate at which anything is fetched. A publisher who wants this stopped can
 * still stop it, by takedown, which is the lever that was always the real
 * one. The approval issue still says, every single run, that these pictures
 * are the outlets' own and used without a licence.
 *
 * It is one constant in one file so that reversing the decision is one line.
 *
 * The same request now reads what the article says as well as the picture
 * it declares (lib/pages.mjs, lib/articletext.mjs) — the page is opened
 * once and both are read from it. Nothing about the request changed, and
 * the limits above are the same ones: a page that serves a teaser and a
 * wall gives the teaser, and a page that refuses is not read.
 */

/* Said plainly, for the APIs that ask to be told. No contact details beyond
   the repository: a user agent is sent to every host, and an address in one
   is an address published to all of them. */
export const BOT_AGENT = 'DailyVolex/1.0 (+https://github.com/arunvarkey/dailyvolex)';

/* For publishers' own pages and their image servers. */
export const BROWSER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
  + ' AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/* A user agent on its own is often not enough: the same edge rules look at
   whether anything else about the request resembles a browser, and a bare
   fetch sends no accept-language at all. These are the headers a browser
   sends asking for a page, and nothing more — no cookies, no fingerprint. */
export function browserHeaders({ accept = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                                 referer = null } = {}) {
  return {
    'user-agent': BROWSER_AGENT,
    accept,
    'accept-language': 'en-GB,en;q=0.9',
    // Hotlink protection answers 403 to an image requested from nowhere. The
    // article the picture was published on is where a browser would be
    // loading it from, and it is a page this run has already read.
    ...(referer ? { referer } : {}),
  };
}

/* The headers for fetching an image file.
 *
 * Deliberately NOT advertising AVIF, which a browser does. An accept header
 * is a request, and a modern CDN honours it: the first live run after this
 * file landed lost two photographs to "not an image (image/avif)", because
 * we had asked for a format the pipeline cannot read. pixels.mjs measures
 * JPEG, PNG, WebP and GIF, and an unmeasurable picture is one that cannot be
 * rejected for being too small.
 *
 * Saying what we can actually use is both more honest and more effective
 * than copying a browser's list wholesale. */
export const imageHeaders = (referer = null) =>
  browserHeaders({ accept: 'image/webp,image/apng,image/jpeg,image/png,image/*;q=0.8', referer });

export const botHeaders = () => ({ 'user-agent': BOT_AGENT });
