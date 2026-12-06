/* Everything the run was unsure about, in the owner's words.
 *
 * This was inside offer.mjs, which built the approval issue. It is out here
 * because there are two places the owner decides from now — the issue, and the
 * app on their phone — and the second one was recomputing a shorter, more
 * confident version of this list in page JavaScript nobody tested. The app
 * said "some of these are carried by only one outlet"; the issue said which
 * ones, that two of them share an owner, that a photograph is missing and that
 * the pictures are unlicensed. Two screens disagreeing about how sure the
 * pipeline is, is worse than either of them alone.
 *
 * So the doubts are computed once, by this function, and stored on the edition
 * at save. The issue renders them and the app renders them. Neither decides
 * anything, and they cannot drift apart.
 *
 * Pure. An edition in, lines out.
 */

/* What a shortened headline lost, in the outlet's own words.
 *
 * "was shortened to fit the card" told the owner that something had been
 * removed and not what, which is the only part that matters. One went into
 * an approval issue having lost "to slow" from "wage growth continued to
 * slow" — two words, and the sentence that was left said the opposite. Seeing
 * the two words is what would have caught it; being told that some words
 * were missing did not. */
function shortenedHow(story) {
  const shown = String(story.display || story.headline || '').trim();
  const whole = String(story.original || '').replace(/\s+/g, ' ').trim();
  const at = shown ? whole.indexOf(shown) : -1;
  if (at < 0) return 'was shortened to fit the card.';
  const before = whole.slice(0, at).trim(), after = whole.slice(at + shown.length).trim();
  const lost = [before, after].filter(Boolean).join(' … ').replace(/^[\s,;:–—-]+/, '');
  if (!lost) return 'was shortened to fit the card.';
  return `was shortened — it lost “${lost.length > 90 ? lost.slice(0, 88) + '…' : lost}”.`;
}

/* The rule the whole list exists for: the pipeline's confidence is not
   evidence, and the owner is the one deciding. Nothing here is a blocker —
   every one of these posts can still go out. They are stated so that the
   person approving knows what they are approving. */
export function doubtsAbout(edition) {
  const out = [];
  for (const s of edition?.sections || []) {
    const many = (edition.sections || []).length > 1 || (s.stories || []).length > 1;
    const tag = many ? `${s.label}: ` : '';
    for (const story of s.stories || []) {
      // A story taken off offer is nothing to be unsure about any more.
      if (story.kind === 'correction' || story.withdrawn) continue;
      const who = `${tag}"${String(story.display || story.headline || '').slice(0, 44)}…"`;
      if ((story.corroboration ?? 0) < 2) out.push(`${who} has only ONE newsroom behind it.`);
      if (story.republishers?.length)
        out.push(`${tag}also carried by ${story.republishers.join(', ')}`
          + ' — not counted as corroboration.');
      for (const c of (story.concentration || [])) out.push(`${tag}${c}`);
      if (story.truncated) out.push(`${who} ${shortenedHow(story)}`);
      /* The one shortening that changes what is asserted. "…, police say"
         sits at the end of a sentence, which is where a cut for length
         lands, and without it the card is the channel saying so itself. */
      if (story.lostAttribution) out.push(
        `${who} lost the words that said WHO claims this when it was shortened.`
        + ' As it stands the card states it as fact.');
      /* How it was told. Each of these is a difference between the outlets'
         own wordings of this one event — a loaded word, a claim one of them
         attributes and another asserts, a figure they do not agree on, an
         outlet whose owner is the subject. lib/narrative.mjs finds them; the
         story's own block lists every wording so they can be read. */
      for (const n of (story.framing?.notes || [])) out.push(`${who} — ${n}`);
      /* Two editions a day means the second can come round to something the
         first already put out, under a later headline. It may be a real
         development; it may be the same news again. Only the owner can tell,
         so the owner is told. */
      if (story.followsUp) out.push(
        `${who} looks like a story you already posted today (“${story.followsUp}”).`
        + ' Posting it would be a second post about the same thing.');
      if (story.photoError) out.push(`${tag}no photo — ${story.photoError}`);
      // Used anyway, because a small photograph beats none — but said, because
      // it will look soft on the card and the owner is the one approving it.
      if (story.photoSmall)
        out.push(`${tag}the only picture any outlet offered is ${story.photoSmall}`
          + ' — smaller than the card, so it will look soft.');
    }
  }
  if (edition?.feedErrors?.length) out.push(`Feeds that failed: ${edition.feedErrors.join('; ')}`);

  /* What the posts that already went out have taught the ranking.
   *
   * Stated here rather than left in a file, because it is an editorial rule
   * nobody wrote down: the order of today's stories was decided partly by how
   * last month's performed. Whoever approves should be told that, and be able
   * to disagree with it. */
  if (edition?.learned) out.push(`Reach, learned from posts so far: ${edition.learned}`);

  /* Said once, at the top, rather than on every card. The outlets' own
     photographs are used without a licence — a deliberate decision, and one
     the person approving the post should see stated every time rather than
     have to remember. */
  const all = (edition?.sections || []).flatMap(s => s.stories || []).filter(st => !st.withdrawn);
  const fromArticle = all.filter(s => s.photo?.from === 'article').length;
  /* It used to add "and credited to them by name". That stopped being true
     the day the credits came off the cards, and the sentence went on saying
     it — in the one list whose whole purpose is to tell the owner the truth
     about what they are approving. */
  if (fromArticle) out.push(
    `${fromArticle} of ${all.length} pictures are the outlets' own photographs,`
    + ' used without a licence and with no credit on the card.'
    + ' A rights holder can issue a takedown against these.');
  return out;
}
