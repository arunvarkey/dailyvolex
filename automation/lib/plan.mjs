/* What `/approve` means — the only thing in this repository that decides what
 * reaches the account.
 *
 * This lived inside approve.yml, which meant it could not be run anywhere but
 * GitHub and was tested by evaluating JavaScript out of a YAML file. A bug
 * here does not fail loudly; it posts the wrong thing under the channel's
 * name. So it is a module, it is pure, and it is tested directly.
 *
 * The vocabulary:
 *
 *   /approve                  the first post offered, and nothing else
 *   /approve india-2          that one story
 *   /approve india            every post on the India desk
 *   /approve india world      both desks
 *   /approve all              every post in the edition
 *   /approve india reel       those posts AND the reel that goes with them
 *   /approve india-2 now      that story, this minute rather than at the next
 *                             good time for the people reading
 *   /approve india-2 at:2026-12-23T14:30Z
 *                             that story, at the time the owner picked
 *   /approve india-2-clip     the Reel made from a clip of that story
 *                             (lib/clip.mjs) — by its own name, and only so
 *
 * Naming nothing posts one story: the conservative reading of an ambiguous
 * approval. (While editions still had a mixed TOP STORIES section, a bare
 * /approve meant that section; where an edition has one, it still does.)
 *
 * `reel` never posts a reel on its own. Instagram does not accept a
 * description on a reel, so a reel that went out without its carousel would
 * be a story published in a form a blind reader cannot read — which is the one
 * accessibility promise this channel makes. Asking for a reel therefore asks
 * for the carousel with it.
 *
 * An unrecognised word is refused rather than guessed at. "Post something
 * close to what they meant" is how the wrong thing gets published.
 */

import { posts as allPosts } from './edition.mjs';
import { dayOfRoundup, indiaDay, dateWords } from './roundup.mjs';

/* A post may be scheduled this far ahead, and no further. */
export const MOST_AHEAD_DAYS = 7;
const WORDS = { ALL: 'all', REEL: 'reel', NOW: 'now', EVENING: 'evening' };

/* A story that left a list by being carried into the next one (lib/edition.mjs, carryInto). */
export const movedOn = why => (/^Carried into (\d{4}-\d{2}-\d{2}[\w-]*) as /.exec(String(why || '')) || [])[1] || null;

/* …and where in it: { edition, post }, or null. */
export const carriedTo = why => { const m = /^Carried into (\d{4}-\d{2}-\d{2}[\w-]*) as ([a-z]+-\d+)$/.exec(String(why || '')); return m ? { edition: m[1], post: m[2] } : null; };

/* Decide what an approval comment asks for.
 *
 * Pure. `exists` is injected so the caller can check the files are really
 * there at the approved commit without this needing a disk.
 */
export function plan(edition, comment, {
  owner = null, repo = null, sha = null, exists = () => true, fromOffer = true,
  now = Date.now(), current = null, later = null,
} = {}) {
  const available = allPosts(edition);
  /* The posts that stand on their own: a story's cards, the round-up's
     frames, and the round-up's video. A `reel` is not one — it is the moving
     version of one story's cards and goes out with them or not at all. The
     round-up's video is a different thing: it is not OF a post, and it goes
     to Stories by itself. So it is named, approved and recorded like any
     other post. (The name `carousels` is older than it.) */
  const carousels = available.filter(p => p.kind === 'carousel' || p.kind === 'video');
  if (!carousels.length) return { error: 'this edition has nothing to post' };

  /* A round-up says "today" on its first frame, and is of one day. Approved
     the next morning — the app was left open, or the issue was — it would
     put yesterday's news out under that word. Refused, by the day in India. */
  const roundupDay = edition?.kind === 'roundup' ? (edition.day || dayOfRoundup(edition.id)) : null;
  if (roundupDay && indiaDay(now).day !== roundupDay) return {
    error: `this round-up is of ${dateWords(roundupDay)}, and that day is over in India —`
      + ' a story that says "today" is not put out on another day',
  };

  const asked = String(comment || '')
    .replace(/^\s*\/approve/i, '').trim().toLowerCase()
    .split(/[\s,]+/).filter(Boolean);

  const wantsReel = asked.includes(WORDS.REEL);
  const wantsAll  = asked.includes(WORDS.ALL);
  /* `now` — post this minute, whatever the hour is where the readers are.
     Without it an approval waits for the next good time (lib/timing.mjs).
     It says when, not what, so it is not one of the things being named. */
  const wantsNow  = asked.includes(WORDS.NOW);
  /* `evening` — wait for the evening in India (lib/timing.mjs, EVENING). It
     too says when, not what. */
  const wantsEvening = asked.includes(WORDS.EVENING);
  /* `at:…` — the time the owner picked in the app ("post at a scheduled time", 2026-12-23), in UTC to the minute.
     A time that cannot be read, or one too far off, is refused: nothing goes out at a time nobody chose. */
  const atWord = asked.find(a => a.startsWith('at:'));
  let at = null;
  if (atWord) {
    const t = /^at:(\d{4}-\d{2}-\d{2}t\d{2}:\d{2})(?::00)?z$/.exec(atWord), ms = t ? Date.parse(t[1].toUpperCase() + ':00Z') : NaN;
    if (!Number.isFinite(ms)) return { error: `“${atWord}” is not a time that can be read — pick the time again in the app` };
    if (ms - now > MOST_AHEAD_DAYS * 86400000) return { error: `${t[1].replace('t', ' ')} is more than ${MOST_AHEAD_DAYS} days off — news is not kept that long` };
    at = new Date(ms).toISOString();
  }
  const named     = asked.filter(a => a !== WORDS.REEL && a !== WORDS.ALL && a !== WORDS.NOW && a !== WORDS.EVENING && a !== atWord);

  /* A word is either a section — which approves every post in it — or a
     single post id like "top-2". A section is now several posts, one per
     story, and naming one of them has to be possible or a single bad story
     costs the whole section. */
  /* A Reel made from a clip (`of` the post it was made from) is a post on
     its desk, and is not one of "every post on the India desk": the owner
     asked for it to be made, watches it, and approves it by its own name.
     Words that name a desk, or everything, were written about the cards. */
  const matches = word => carousels.filter(p => p.id === word || (p.section === word && !p.of));

  // A word this edition does not have is a refusal, not a near-miss. The
  // owner may have meant yesterday's post.
  const unknown = named.filter(n => !matches(n).length);
  if (unknown.length) return {
    error: `no such section or post: ${unknown.join(', ')} — this edition has `
      + [...new Set(carousels.map(p => p.section))].join(', ')
      + ` (${carousels.length} posts: ${carousels.map(p => p.id).join(', ')})`,
  };

  let chosen;
  if (wantsAll)          chosen = carousels.filter(p => !p.of);
  // Deduplicated: naming a section and a post inside it is one post, not two.
  else if (named.length) chosen = [...new Set(named.flatMap(matches))];
  else                   chosen = carousels.filter(p => p.section === 'top');

  /* An edition with no section called "top" still has to be approvable by a
     bare /approve — and that is every edition now. The daily one is two
     desks, India and International, with no mixed front page; a correction
     and a breaking post never had one. A bare /approve there means the first
     post offered and nothing else: the most conservative thing the words
     can mean, which is what an approval that names nothing should get. */
  if (!chosen.length) chosen = [carousels.find(p => !p.of) || carousels[0]];

  if (wantsReel) {
    const sections = new Set(chosen.map(p => p.section));
    const reels = available.filter(p => p.kind === 'reel' && sections.has(p.section));
    if (!reels.length) return {
      error: `there is no reel for ${[...sections].join(', ')} in this edition`,
    };
    /* Once per section, not once per post. A section is several posts now,
       and appending the reel to each of them queued the same video three
       times — three identical reels on the account from one approval. */
    const added = new Set();
    chosen = chosen.flatMap(p => {
      const reel = reels.find(r => r.section === p.section && !added.has(r.id));
      if (!reel) return [p];
      added.add(reel.id);
      // After its carousel, so the cards are the post of record and land first.
      return [p, reel];
    });
  }

  /* Not what has been taken back, or changed, since this was offered.
   *
   * An approval posts what the offer showed — the edition at the commit the
   * offer was made at. That is right against a rebuild, and wrong against
   * the two things that are done to an edition on purpose after it is
   * offered: a story is withdrawn (lib/edition.mjs), or a post is drawn
   * again at the owner's word (lib/revise.mjs). The offer is rewritten when
   * either happens; an approval written against the old one — a page left
   * open, or the minute in between — would have posted the story that was
   * taken back, or the cards the owner had just asked to have changed.
   *
   * `current` is the same edition as it stands on main. A post whose story
   * is withdrawn there, or has been changed there since, is not posted by
   * these words; the rest are. A post that is another story there (the
   * edition was rebuilt under the same names) is left to the pin, as before.
   */
  const heldBack = [];
  if (current && current.id === edition.id) {
    const storiesOf = ed => (ed.sections || []).flatMap(sec => sec.stories || []);
    const storyOf = (ed, p) => storiesOf(ed).find(st => (st.display || st.headline) === p.story) || null;
    chosen = chosen.filter(p => {
      // A Reel made from a clip is of a story too, and goes when it does.
      const ofAStory = p.kind === 'carousel' || (p.kind === 'video' && p.of);
      if (!ofAStory) return true;
      const stands = storyOf(current, p), offered = storyOf(edition, p);
      if (!stands) return true;
      /* Moved into the day's next list is not taken back. The Buffalo 5 Ws was approved at 12:02 for
         13:30, the evening list took its story at 12:05, and at 13:29 its approval was refused as
         withdrawn (2026-12-22): what the owner approved goes out, whatever list the story is in. */
      if (movedOn(stands.withdrawn)) {
        // …unless it was taken back there: `later` reads that list as it stands.
        const to = movedOn(stands.withdrawn), there = later ? storiesOf(later(to) || {}).find(st => st.link && st.link === stands.link) : null;
        if (there?.withdrawn && !movedOn(there.withdrawn)) { heldBack.push({ id: p.id, why: `withdrawn since this was offered — ${there.withdrawn}` }); return false; }
        return true;
      }
      if (stands.withdrawn) { heldBack.push({ id: p.id, why: `withdrawn since this was offered — ${stands.withdrawn}` }); return false; }
      // What was drawn again is the cards; the Reel is as it was made.
      if (p.kind !== 'carousel') return true;
      if ((Number(stands.revised) || 0) !== (Number(offered?.revised) || 0)) {
        heldBack.push({ id: p.id, why: 'changed since this was offered — it is in the list as it is now; approve it there' });
        return false;
      }
      return true;
    });
    // And a reel goes with its cards or not at all.
    const kept = new Set(chosen.filter(p => p.kind === 'carousel').map(p => p.section + '/' + p.id));
    if (heldBack.length) chosen = chosen.filter(p => p.kind !== 'reel'
      || [...kept].some(k => k.startsWith(p.section + '/')));
    if (!chosen.length) return {
      error: `nothing to post: ${heldBack.map(h => `${h.id} was ${h.why}`).join('; ')}`,
    };
  }
  const heldBackNote = heldBack.length
    ? `Not posted: ${heldBack.map(h => `\`${h.id}\` — ${h.why}`).join('; ')}. ` : '';

  const missing = [];
  const out = chosen.map(p => {
    for (const f of [...p.files, p.caption, p.alts, p.commentFile, p.of ? p.cover : null].filter(Boolean))
      if (!exists(f)) missing.push(f);
    return {
      id: p.id,
      kind: p.kind,
      section: p.section,
      /* Named by the story, not the section. Seven posts all labelled "TOP
         STORIES" is a list nobody can read, and this label is what the
         approval comment reports back and what the record keeps. */
      label: (p.story || p.sectionLabel) + (p.kind === 'reel' || p.of ? ' (reel)' : ''),
      caption: p.caption,
      alts: p.alts || '',
      commentOn: p.commentOn || '',
      commentFile: p.commentFile || '',
      files: p.files,
      /* A post of many stories — the round-up — and the still that stands
         for it. The record keeps one row for a post, and for this one the
         row is the post itself, not whichever story happens to be first in
         it; and a video's first file is not a picture a list can show. */
      ...(p.digest ? { digest: true } : {}),
      ...(p.poster ? { poster: p.poster } : {}),
      // A Reel made from a clip: the post it was made from, and whose the
      // clip is. Recorded as itself (lib/ledger.mjs) — it going out does
      // not say the story's cards have.
      ...(p.of ? { of: p.of } : {}),
      // …and the still that stands for it on the profile, pinned to the
      // approved commit as the film is: the publisher is given an address.
      ...((p.of || p.own) && p.cover ? { cover: (owner && repo && sha)
        ? `https://raw.githubusercontent.com/${owner}/${repo}/${sha}/${p.cover}` : p.cover } : {}),
      // Where it goes, when that is not the feed: the round-up is Stories.
      ...(p.as ? { as: p.as } : {}),
      /* A moving Reel read by a voice made by a model (the owner, 2026-12-19:
         "AI voice with label"): Instagram is told, and labels it. */
      // …and the 5 Ws, read by the same voice (lib/explain.mjs).
      ...(p.motion?.voice || p.explain?.voice || p.ai ? { ai: true } : {}),
      // Pinned to the approved commit. What posts has to be what the issue
      // showed: the breaking watch rewrites the working files every fifteen
      // minutes, so approving an hour-old issue used to publish a different
      // post entirely.
      urls: (owner && repo && sha)
        ? p.files.map(f => `https://raw.githubusercontent.com/${owner}/${repo}/${sha}/${f}`)
        : p.files.slice(),
    };
  });

  if (missing.length) return {
    error: `missing at the approved commit: ${[...new Set(missing)].join(', ')}`,
  };

  /* What this approval leaves behind.
   *
   * A section used to be one post, so approving was always all-or-nothing and
   * the workflow closed the issue afterwards. With a post per story that is
   * wrong: approving `top-1` closed the issue and the other six posts became
   * unreachable, because a comment can only approve an issue that is still
   * open. The issue stays open while it still offers something. */
  const taken = new Set(out.map(p => p.id));
  const left = carousels.filter(p => !taken.has(p.id));

  return {
    posts: out, asked, now: wantsNow, evening: wantsEvening && !wantsNow && !at, at: wantsNow ? null : at, labels: out.map(p => p.label).join(', '),
    remaining: left.map(p => ({ id: p.id, label: p.story || p.sectionLabel })),
    /* Written here rather than in the workflow, because what `/approve`
       means is decided in this file and nowhere else. */
    ...(heldBack.length ? { heldBack } : {}),
    remainingNote: heldBackNote + (!left.length ? ''
      : fromOffer
        ? `Still offered — comment ${left.map(p => `\`/approve ${p.id}\``).join(' · ')}`
          + `, or \`/approve all\` for the rest.`
        /* An approval from the phone is a command, not the offer. Telling
           somebody to comment `/approve top-3` here would be telling them to
           comment on the wrong issue: the gate requires an open, labelled
           offer, so a comment on this one does nothing at all. */
        : `${left.length} post${left.length === 1 ? '' : 's'} still offered`
          + ` — tap another on the phone, or comment on the approval issue.`),

    /* Whether the issue this came from should be closed now.
     *
     * An approval issue is an OFFER, and it stays open while it still offers
     * something: approving one story used to close it, and because a comment
     * can only approve an open issue, the other six became unreachable.
     *
     * An issue the app opened is not an offer, it is a command — its title IS
     * the words `/approve top-2`. It offers nothing, nothing can be approved
     * by commenting on it, and leaving it open means seven taps leave seven
     * open issues on the owner's phone. So a command closes when it is done,
     * whatever is left to offer elsewhere. */
    closeAfter: fromOffer ? !left.length : true,
  };
}
