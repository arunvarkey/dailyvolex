/* Five things better in every video.
 *
 * The owner, 2026-12-22: "from next time onwards you need to improve in
 * every video, 5 improvements in every video". So a new form of a Reel
 * (lib/motion.mjs, FORM; lib/explain.mjs, FIVE_FORM) is not made without
 * five things that are better in it than in the one before, written here in
 * the owner's words, and each something a viewer sees or hears. The app shows
 * them under the video (index.html, clipHtml); the tests refuse a form with
 * fewer; and the hourly reading says when the last five are a day old
 * (automation/feedback.mjs --waiting).
 *
 * Pure.
 */
export const BETTER = {
  news: {
    12: { on: '2026-12-22', what: [
      'Bigger pictures: they fill nearly half the screen, a third more than before',
      'Shorter: under 30 seconds, where they ran to 40',
      'Bigger words, and only the word that matters is in colour',
      'A new shot every two to three seconds, each landing with a snap',
      'It ends on a question about this story, or on our name where people were hurt',
    ] },
  },
  five: {
    4: { on: '2026-12-22', what: [
      'It opens on a hook, not on the date',
      'The voice reads it in one go, not line by line',
      'Each question is asked aloud, with time to think before the answer',
      'Slower, near the pace of a newsreader',
      'The voice is listened to and said again where it drops a word',
    ] },
    5: { on: '2026-12-22', what: [
      'No empty page: a picture on every question, where one stood bare for five seconds',
      'Bigger pictures, labels and words, filling the page',
      'Two shots of each picture, the second closer',
      'Shorter: about 40 seconds, where it ran to 51',
      'It ends on a question about the story, or on our name where people were hurt',
    ] },
  },
};
export const FIVE = 5;
export const betterOf = (kind, form) => BETTER[kind]?.[form]?.what || null;

/* What is wrong with the five of a form. A list of reasons, empty when there is nothing. */
export function whyNotBetter(kind, form) {
  const b = BETTER[kind]?.[form];
  if (!b) return [`form ${form} of the ${kind} Reel says nothing of what is better in it`];
  const why = [], before = new Set(Object.entries(BETTER[kind]).filter(([f]) => +f < +form).flatMap(([, x]) => x.what.map(w => w.toLowerCase())));
  if (new Set(b.what).size < FIVE) why.push(`it names ${new Set(b.what).size} things; ${FIVE} at least`);
  for (const w of b.what) {
    if (w.length < 15 || w.length > 90) why.push(`“${w}” is ${w.length} characters; 15 to 90`);
    if (before.has(w.toLowerCase())) why.push(`“${w}” was said of an earlier form`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.on || '')) why.push('it has no day');
  return why;
}

/* Owed when neither kind of Reel has had its five today. */
export function owedBetter(now = Date.now()) {
  const last = Object.values(BETTER).flatMap(k => Object.values(k).map(x => x.on)).sort().pop();
  return last >= new Date(now).toISOString().slice(0, 10) ? null
    : `the next five improvements to the videos (lib/better.mjs; the last were on ${last})`;
}
