/* The channel's beat: what it leads with.
 *
 * Every newsroom has one. A business paper leads with markets and a sports
 * paper with the match, and nobody calls either of them biased for it: it
 * is who they are for. This channel's owner said who it is for — young
 * people in India — and what they come for: work, exams, campuses, what
 * things cost, their rights, and those in power being asked to answer for
 * what they do. Until that was written down, the India desk was filled by
 * importance alone, as a wire editor would fill it, and a story about a
 * paper leak stood behind three about what ministers had said.
 *
 * WHAT THE BEAT DOES. On the desks it is for, a share of the places is kept
 * for stories on it — best first, by the same ranking as everything else.
 * The rest of the desk is filled as it always was. A story on the beat that
 * would have been chosen anyway is marked as on it and takes no kept place.
 *
 * WHAT IT DOES NOT DO, and must not be made to. It does not lower the bar:
 * a story on the beat still needs its two independent newsrooms and
 * everything else a story needs. It does not write, reword or shorten
 * anything — the channel prints what was published, and that rule has no
 * exception for a story the channel cares about. It does not keep any story
 * off the desk: what is not on the beat competes for the other places
 * exactly as before. And it is not hidden from the one person who approves:
 * every story says which subject put it where it is, on the owner's screens
 * and nowhere else.
 *
 * The subjects themselves are in automation/beat.json, in plain words, so
 * that changing what the channel leads with is editing a list.
 *
 * Pure. A headline in, the subjects it is on out.
 */

const escape = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* A word or phrase as something to look for. Written in capitals in the
   list ("NEET", "ED", "IIT") it is matched as written: "ed" and "net" are
   in a great many words and a few names. Otherwise case is ignored. Either
   way it is a whole word — "rent" is not in "parents". */
function finder(entry) {
  const phrase = String(entry || '').trim();
  if (!phrase) return null;
  const exact = /[A-Z]/.test(phrase) && phrase === phrase.toUpperCase();
  const body = escape(phrase).replace(/\\?[-\s]+/g, '[-\\s]+');
  return new RegExp(`(^|[^A-Za-z0-9])${body}(?![A-Za-z0-9])`, exact ? '' : 'i');
}

/* The beat, read once: each subject with its lists turned into finders. */
export function readBeat(raw) {
  const subjects = [];
  for (const s of raw?.subjects || []) {
    const name = String(s?.name || '').trim();
    if (!name) continue;
    const list = xs => (Array.isArray(xs) ? xs.map(finder).filter(Boolean) : []);
    const any = list(s.any);
    const both = Array.isArray(s.both) && s.both.length === 2 ? s.both.map(list) : null;
    if (!any.length && !(both && both.every(l => l.length))) continue;
    subjects.push({ name, any, both, not: list(s.not) });
  }
  const share = Number(raw?.share);
  return {
    desks: new Set((raw?.desks?.length ? raw.desks : ['india']).map(String)),
    // Never more than half a desk: the other half is the day's news.
    share: Number.isFinite(share) ? Math.max(0, Math.min(0.5, share)) : 0,
    subjects,
  };
}

/* The subjects a headline is on, by name. [] for most. */
export function onBeat(title, beat) {
  const text = String(title || '');
  if (!text || !beat?.subjects?.length) return [];
  const out = [];
  for (const s of beat.subjects) {
    // What a phrase on the list is NOT: "rescue centre" is not the Centre.
    let rest = text;
    for (const n of s.not) rest = rest.replace(new RegExp(n.source, n.flags + 'g'), ' ');
    const hit = s.any.some(f => f.test(rest))
      || (!!s.both && s.both.every(side => side.some(f => f.test(rest))));
    if (hit) out.push(s.name);
  }
  return out;
}

/* How many of a desk's places are kept for the beat. None on a desk the
   beat is not for, and none on a desk too small to have a front as well. */
export function placesFor(deskId, want, beat) {
  if (!beat || !beat.desks?.has(deskId) || want < 3) return 0;
  return Math.floor(want * beat.share);
}

/* Said to the owner beside the story. */
export const beatLine = names => (names?.length ? `on our beat: ${names.join(' · ')}` : '');
