/* The second card, with more on it.
 *
 * The first card is a headline. The second was one sentence — the line an
 * outlet set under its headline — and the owner, looking at the same story
 * on a newspaper's own account, said what was missing: theirs told you who
 * the judges were and when the hearing was, and ours told you one thing and
 * stopped. "We need a little bit more details."
 *
 * More is here to be had without writing a word. A story is, by design,
 * several newsrooms' reports of one event, and each of them published a
 * summary of it: two sentences, sometimes three, of which the channel was
 * using the first sentence of one. So the second card is now up to three
 * published sentences — the line it always carried, and then the sentences
 * that add something to it: the rest of that same summary first, because a
 * sentence follows the one it was written after, and then what another
 * newsroom said that the first did not.
 *
 * Each has to pass what the first always had to: a whole sentence, not a
 * teaser; not the headline again, and not something already said; naming no
 * outlet; and — new, because sentences are now being set beside each other —
 * not giving a different figure for the same thing. One report's "37 dead"
 * and another's "32" are both published. Side by side on a card they are a
 * contradiction the channel has made.
 *
 * And the things a reader's eye goes looking for are picked out in the one
 * accent: dates, and figures. Mechanically, and only those — which words of
 * a sentence matter is an opinion, and a date is a date.
 *
 * Pure. Published text in, published text out: nothing here writes, joins
 * or shortens a sentence.
 */

import { plainText, splitSentences, overlap, sameThing, namesAnOutlet, citesANewsroom } from './voice.mjs';
import { figuresByKind } from './narrative.mjs';

export const MOST_LINES = 3;
/* How much a card will hold and still be read rather than looked at. About
   seventy words: what the newspaper's own card ran to. */
export const ROOM = 430;

/* A wire's dateline — "BANJUL, Dec 5 -", "NEW DELHI (Reuters) –" — is
   addressed to a sub-editor, and one went onto a card at the head of a
   sentence. Taken off; nothing else is. With a dash it is unmistakable.
   With a colon it has to carry a date or an agency as well, or "RBI: rates
   held" would lose its subject. */
export function withoutDateline(text) {
  const t = String(text || '').trim();
  const place = "[A-Z][A-Z .'’/-]{2,40}";
  const date = '(?:,\\s*[A-Z][a-z]{2,8}\\.?\\s+\\d{1,2})';
  const agency = '(?:\\s*\\((?:Reuters|AP|AFP|PTI|ANI|IANS|Xinhua|Bloomberg)\\))';
  const dashed = new RegExp(`^${place}${date}?${agency}?\\s+[-–—]\\s+(?=["“'‘(]?[A-Z0-9])`);
  const coloned = new RegExp(`^${place}(?:${date}${agency}?|${agency})\\s*:\\s+(?=["“'‘(]?[A-Z0-9])`);
  return t.replace(dashed, '').replace(coloned, '');
}

/* Every whole sentence of a summary, each one fit to stand by itself: long
   enough to say something, short enough to set, and neither a teaser nor a
   question. lib/voice.mjs knows where a sentence ends — and that it is not
   after "M.M." */
export function sentencesOf(text, { min = 40, max = 240 } = {}) {
  return splitSentences(withoutDateline(plainText(text))).filter(s => s.length >= min && s.length <= max
    && !/(…|\.\.\.)["”’')\]]*$/.test(s)            // a teaser
    && !/\?["”’')\]]*$/.test(s));                   // a hook, not a fact
}

/* Does this sentence give a different figure for something another one
   counts? Deaths, injuries, arrests, a percentage — the things two reports
   of one event disagree about, and that a card must not say twice. */
export function disagrees(line, others = []) {
  const mine = figuresByKind(line);
  for (const other of others) {
    const theirs = figuresByKind(other);
    for (const kind of Object.keys(mine))
      if (theirs[kind]?.length && !mine[kind].some(n => theirs[kind].includes(n))) return true;
  }
  return false;
}

/* The lines of the second card.
 *
 *   texts     every summary the story's newsrooms published — raw, as the
 *             feeds gave them — from reports that are about this headline
 *   headline  the one on the first card
 *   first     the line the card already carries (lib/voice.mjs chose it)
 *   avoid     the newsrooms' names
 *
 * Returns `first` and then up to two more. Always `first` first, unchanged:
 * this adds to the card and does not re-decide it.
 */
export function detailsFor(texts, headline, { first = '', avoid = [], most = MOST_LINES, room = ROOM,
                                                 fromOthers = 1 } = {}) {
  const chosen = first ? [first] : [];
  if (!first) return chosen;
  let used = first.length, borrowed = 0;
  // The summary the first line came from, first: its next sentence follows.
  const head = norm(first).slice(0, 40);
  const itsOwn = t => norm(withoutDateline(plainText(t))).includes(head);
  const ordered = [...new Set((texts || []).map(t => String(t || '')).filter(Boolean))]
    .sort((a, b) => (itsOwn(b) ? 1 : 0) - (itsOwn(a) ? 1 : 0) || b.length - a.length);
  for (const text of ordered) {
    /* Sentences one newsroom wrote one after another belong together. One
       from somebody else's report adds what the first left out; two is the
       channel assembling an account of its own out of other people's
       sentences, with nobody having written it in that order. */
    const other = !itsOwn(text);
    for (const s of sentencesOf(text)) {
      if (chosen.length >= most) return chosen;
      if (other && borrowed >= fromOthers) break;
      if (used + s.length > room) continue;
      if (chosen.some(c => c === s || overlap(c, s) > 0.6 || norm(c).includes(norm(s)) || norm(s).includes(norm(c)))) continue;
      if (sameThing(s, headline)) continue;
      if (namesAnOutlet(s, avoid) || citesANewsroom(s)) continue;
      if (disagrees(s, [headline, ...chosen])) continue;
      chosen.push(s);
      used += s.length;
      if (other) borrowed++;
    }
  }
  return chosen;
}
const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* ── What is picked out ───────────────────────────────────────────
 *
 * Dates and figures, exactly as they are written in the line, so the page
 * that draws the card can find them again. A year by itself is not picked
 * out — it is rarely the news — and nor is a lone digit, which is in every
 * other sentence. At most five a card: a page with everything picked out
 * has nothing picked out.
 */
const MONTH = '(?:January|February|March|April|May|June|July|August|September|October|November|December'
  + '|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\\.?';
const DAY = '\\d{1,2}(?:st|nd|rd|th)?';
const DATE = new RegExp(`\\b(?:${DAY}\\s+${MONTH}|${MONTH}\\s+${DAY})(?:,?\\s+\\d{4})?(?![\\w-])`, 'g');
// A comma is part of a figure only between its digits: "4,490", not "30,".
const FIGURE = /(?:₹\s?|Rs\.?\s?|US\$\s?|\$\s?|£\s?|€\s?)?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?(?:\s?%|\s(?:per cent|percent|crore|lakh|million|billion|trillion|bps|basis points)\b)?/g;

export function marksFor(lines, { most = 5 } = {}) {
  const out = [];
  const add = m => { const s = m.trim(); if (s && !out.includes(s) && !out.some(o => o.includes(s))) out.push(s); };
  for (const line of lines || []) {
    const text = String(line || '');
    const dates = [...text.matchAll(DATE)];
    for (const d of dates) add(d[0]);
    for (const f of text.matchAll(FIGURE)) {
      const raw = f[0].trim();
      const at = f.index;
      // Part of a date already picked out, or of a word ("Covid-19", "G20").
      if (dates.some(d => at >= d.index && at < d.index + d[0].length)) continue;
      if (/[A-Za-z-]$/.test(text.slice(0, at)) || /^[A-Za-z]/.test(text.slice(at + f[0].length))) continue;
      const bare = raw.replace(/,/g, '');
      if (/^\d$/.test(bare)) continue;                                   // a lone digit
      if (/^(19|20)\d{2}$/.test(bare)) continue;                         // a year
      add(raw);
    }
  }
  return out.slice(0, most);
}
