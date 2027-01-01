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
    13: { on: '2026-12-22', what: [
      'The opening picture fills the whole screen, where the foot of it was black',
      'No empty moment: the opening line stays until the next words come',
      'Numbers stand out: half as big again as the words round them, as they are said',
      'A picture that comes back is a new, nearer shot, not the same one again',
      'The person in a picture stays in it while the shot moves',
    ] },
    14: { on: '2026-12-23', what: [
      'A number is right from the moment it shows, where it counted up through wrong ones',
      'What is drawn comes in as the voice says it: a year, a name, a place',
      'A line by the picture fills as the story is told, so you see how little is left',
      'A drawing moves closer while you read it, where it stood still',
      'The last page has a bigger picture, and what happened or a question under it',
    ] },
    15: { on: '2026-12-24', what: [
      'Every picture is seen once before any of them comes back',
      'The opening picture comes a step closer with every word',
      'Drawings stand on the story\'s own photograph, where they stood on blank paper',
      'The words still to come are lighter, so you can read on with the sound off',
      'A time of day is said as people say it: five sixteen',
    ] },
    16: { on: '2026-12-24', what: [
      'No shot waits: none is on for more than three and a half seconds',
      'Where and when it happened is on the first picture',
      '“What’s new” and “Why it matters” are marked as they are told',
      'A dark picture is lifted, so that it can be seen on a phone in daylight',
      'The last page says how many newsrooms it was checked against',
    ] },
    /* The owner, 2026-12-24: "check in the internet what we need to do in each reel to get more reach and engagement". */
    17: { on: '2026-12-24', what: [
      'It moves from the very first moment, where the first second stood almost still',
      'The opening line has two shots, the second one closer',
      'Each word of the opening line lands as it is said',
      'The end runs back into the beginning, so that it plays round again',
      'Every last page asks people to send it on, which is what brings new people',
    ] },
    18: { on: '2026-12-25', what: [
      'More picture, up into empty space, and bigger words under it',
      'The word that matters jumps as the voice says it',
      'The last page says who to send it to, by the story',
      'The opening stays on the person, not on the ground beside them',
      'A bank or a board known by its letters is said letter by letter',
    ] },
    19: { on: '2026-12-26', what: [
      'The camera finds the face, turned aside or not, and never cuts it off',
      'Who is spoken of stays on the screen while they are spoken of',
      'A drawing stands on the picture just seen, not always on the first one',
      'In a list, the line being said is the one that stands out',
      'Things to do one after another are numbered: one, two, three',
    ] },
    20: { on: '2026-12-27', what: [
      'A map fills the screen with the country, then comes in to the place, its name beside it',
      'The title over a list is large enough to read',
      'An animal or a thing stays in the shot, as a person does',
      'A picture with blurred sides is cut to the picture itself',
      'The voice asks the last question aloud, so that people answer it',
    ] },
    // Each from a Reel stopped before it was sent, the evening before: Jayakumar's, the hoofed animal's, one voter in three, Serbia's president, the hockey champions'.
    21: { on: '2026-12-28', what: [
      'The opening comes closer to a face and keeps the whole of it, hair to chin',
      'An animal, a building or a thing that is named is shown as it is named',
      'A few people counted stand in a row, and no date runs off the page',
      'Nobody\'s face is on the screen under words about a crime',
      'No advert, no logo and no chart is taken for a photograph',
    ] },
    // From what kept people on ours and on 35 big pages (the owner, the night before: "learn from them", "learn every trick"): lib/freefilm.mjs, lib/ours.mjs weakOpening.
    22: { on: '2026-12-29', what: [
      'Real film of the news opens it, wherever there is any that everybody may use',
      'Film goes on where it was under a closer shot, and does not begin again',
      'Film is held on what it shows, not on the middle of the screen',
      'The opening line says one thing that happened, never a question for its own sake',
      'Where people die the music is quiet, however the headline puts it',
    ] },
    // From an evening of Reels looked at before they were sent (29 to 30 December): lib/motion.mjs toneFor, lib/countries.mjs fromElsewhere, lib/newspics.mjs oldPrint, lib/articleimage.mjs biggerVariants, motion.mjs freeFilms.
    23: { on: '2026-12-30', what: [
      'The voice is softer for sad news and brighter for good news',
      'A file picture named for another country than the story\'s is not shown',
      'An engraving or a painting of long ago is not shown as the place today',
      'Wikipedia\'s photographs are shown whole and sharp, not as small copies',
      'Film that anybody may use is fetched whole first, so it runs smoothly',
    ] },
    // From the Reels looked at in the night to 31 December, and what was put right in them: lib/motion.mjs staysFor and somebody, lib/newspics.mjs, lib/articleimage.mjs.
    24: { on: '2026-12-31', what: [
      'A drawing that names somebody stays up until the voice has finished with them',
      'An app or a company is not taken for a person, so its own photographs can be shown',
      'A picture library\'s photograph is not taken for one of the news',
      'An old photograph is marked FILE even where its address hides its date',
      'An encyclopaedia gives only the photograph it leads with, never its maps and drawings',
    ] },
    // From the Reels of 31 December, each put right the day it was found: lib/motion.mjs shotPlan and strapTrue, lib/ours.mjs stillNone, lib/named.mjs, lib/scenes.mjs listPage, timing.mjs.
    25: { on: '2027-01-01', what: [
      'A photograph set on a sentence is never held back into the next one',
      'A place is written only on a photograph known to be of there',
      'That nobody was reported hurt is said with by when, on the cards and in the caption too',
      'The opening line says where it was, or who it is about',
      'A page that is a list of many things gives no photograph',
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

/* And every Reel against the last one posted. The owner, the same day: "every
   reel should be better than the old reel in 5 points until you run out of
   points". So a Reel is measured as it is made (measure), and when it is
   looked at (motion.mjs --checked) it is set beside the last of its kind that
   went out: it is passed if it is better in five of these, or if each one it
   is not better in is already at its best — which is what running out is.
   One that is neither is not offered: more pictures are found for it, its
   hook or its telling is made shorter, or it is left out.
   `best` is where a point is as good as it need be; `step` the least that
   counts as better. Pure. */
export const MINE = 0.33;
export const POINTS = [
  { key: 'seconds', say: 'Shorter', lower: true, step: 1, best: { news: 48, five: 48 } },
  { key: 'hook', say: 'A quicker opening line', lower: true, step: 1, best: { news: 11, five: 11 } },
  { key: 'pictures', say: 'More pictures', step: 1, best: { news: 4, five: 4 } },
  { key: 'size', say: 'Bigger pictures', step: 20, best: { news: 880, five: 590 } },
  { key: 'sharp', say: 'Sharper pictures', step: 50, best: { news: 1000, five: 1000 } },
  { key: 'shot', say: 'Quicker cuts', lower: true, step: 0.2, best: { news: 3.4, five: 5 } },
  { key: 'type', say: 'Bigger words', step: 4, best: { news: 102, five: 88 } },
  { key: 'heard', say: 'A clearer voice', step: 0.01, best: { news: 0.95, five: 0.95 } },
  { key: 'pace', say: 'A steadier speaking pace', lower: true, step: 3, best: { news: 14, five: 14 } },
  { key: 'cover', say: 'Fewer words on the cover', lower: true, step: 1, best: { news: 8, five: 9 } },
  { key: 'ask', say: 'A better ending', step: 1, best: { news: 2, five: 2 } },
  // The script (the owner, the same day: "script and things like that are also important"): scriptMarks.
  // A news Reel's sentences were best at 12 words until the evening of that day: "like a child reading each sentence and
  // full stop". They are measured now by how far they are from a teller's, near 19 (lib/ours.mjs, whyChoppy).
  { key: 'sentence', say: 'Told as a story, one thing running into the next', lower: true, step: 1, best: { news: 6, five: 13 } },
  { key: 'breath', say: 'Nothing too long for one breath', lower: true, step: 1, best: { news: 32, five: 19 } },
  { key: 'plain', say: 'Plainer words', lower: true, step: 0.02, best: { news: 0.07, five: 0.07 } },
  { key: 'fresh', say: 'An opening line that is not the headline again', lower: true, step: 0.05, best: { news: 0.34, five: 0.5 } },
  { key: 'twice', say: 'Nothing said twice', lower: true, step: 0.03, best: { news: 0.12, five: 0.15 } },
  // Five more, the same day, once a Reel had been at its best in all sixteen (Wales, world-2). A news Reel's only.
  { key: 'open', say: 'An opening that fills the screen', step: 100, best: { news: 1920 } },
  { key: 'blank', say: 'No empty moment after the opening line', lower: true, step: 0.2, best: { news: 0.15 } },
  { key: 'figure', say: 'Numbers that stand out', step: 10, best: { news: 147 } },
  { key: 'again', say: 'No shot seen twice', lower: true, step: 1, best: { news: 0 } },
  { key: 'person', say: 'The person stays in the picture', step: 1, best: { news: 1 } },
  // "We need the story to be complete … what is the relevance" (the owner, the same evening): lib/ours.mjs, wholeOf.
  { key: 'whole', say: 'A whole story: what is new, and why it matters', step: 1, best: { news: 1 } },
  // Five more, the next day (form 14).
  { key: 'exact', say: 'Numbers right from the moment they show', step: 1, best: { news: 1 } },
  { key: 'cued', say: 'Drawings that come in as they are said', step: 1, best: { news: 1 } },
  { key: 'line', say: 'A line that shows how little is left', step: 1, best: { news: 1 } },
  { key: 'closer', say: 'Drawings that move', step: 1, best: { news: 1 } },
  { key: 'last', say: 'A last page that says what happened', step: 1, best: { news: 1 } },
  // And five the day after (form 15).
  { key: 'once', say: 'Every picture seen before one comes back', step: 1, best: { news: 1 } },
  { key: 'nearer', say: 'An opening that comes closer with each word', step: 1, best: { news: 1 } },
  { key: 'ground', say: 'Drawings on the story\'s own photograph', step: 1, best: { news: 1 } },
  { key: 'ahead', say: 'Words you can read ahead of the voice', step: 1, best: { news: 1 } },
  { key: 'clock', say: 'Times said as people say them', step: 1, best: { news: 1 } },
  // Five more, the same afternoon (form 16): the Reels of the morning had used up the last five.
  { key: 'swift', say: 'No shot that waits', step: 1, best: { news: 1 } },
  { key: 'dated', say: 'Where and when, on the first picture', step: 1, best: { news: 1 } },
  { key: 'marked', say: 'What is new and why it matters, marked', step: 1, best: { news: 1 } },
  { key: 'lifted', say: 'No picture too dark to see', step: 1, best: { news: 1 } },
  { key: 'vouched', say: 'How many newsrooms it was checked against', step: 1, best: { news: 1 } },
  // Five for the first seconds and the last (form 17). The first is measured on the finished film, not taken as read.
  { key: 'alive', say: 'A first second that moves', step: 1, best: { news: 1 } },
  { key: 'twoshot', say: 'A second, closer shot in the opening', step: 1, best: { news: 1 } },
  { key: 'landing', say: 'Opening words that land as they are said', step: 1, best: { news: 1 } },
  { key: 'round', say: 'An end that runs into the beginning', step: 1, best: { news: 1 } },
  { key: 'sent', say: 'Asked for to be sent on', step: 1, best: { news: 1 } },
  // And three of the five of 25 December (form 18); the other two are the bigger picture and the bigger words, above.
  { key: 'jump', say: 'The word that matters jumps as it is said', step: 1, best: { news: 1 } },
  { key: 'whom', say: 'Who to send it to, by the story', step: 1, best: { news: 1 } },
  { key: 'steady', say: 'An opening held on the person', step: 1, best: { news: 1 } },
  // Two of the five of 28 December (form 21); the other three are looked for by the review and the picture finder.
  { key: 'brow', say: 'A whole face in the opening', step: 1, best: { news: 1 } },
  { key: 'inrow', say: 'Counts and dates that fit the page', step: 1, best: { news: 1 } },
  /* How much of its time is of our own making: drawn by us, or the owner's film. The owner sent Facebook's own page the same
     evening: "Creators receive the greatest distribution when they primarily post content that is created by them." Of
     the 24 Reels out in two days it was a quarter; four drawings make it two fifths. */
  { key: 'mine', say: 'More of it our own work', step: 0.05, best: { news: MINE } },
];
export const SWIFT = 3.6;
/* How much the first second of a Reel moves: how far, of 255, the picture has changed from each tenth of a second to the
   next (motion.mjs, stirOf). Eleven of ours of 2026-12-24 had 0.6 to 4.1 and some 5 in their middles; most of those who
   leave do so then. Under this it is refused, and made again. Where somebody died it may be quieter. */
export const STIRS = 3, STIRS_QUIET = 2;
export function whyStill(m) {
  const x = m?.measured || {}, least = x.quiet ? STIRS_QUIET : STIRS;
  return (m?.form || 1) >= 17 && x.stir != null && x.stir < least ? `its first second hardly moves (${x.stir}; ${least} at least): open on another picture (scenes.mjs --open)` : null;
}
/* Three photographs at least, or a film of the thing: one portrait of Siyad Koker stood on the screen eleven times in 42 seconds, better than the last
   Reel in six points, as four drawings and it count for five "pictures" (28 December 2026, passed and taken back). "try to get more pictures" is the
   owner's (22 December); and what is drawn, or shows little, was watched least (27 December). Not of a Reel drawn end to end, which has none. Pure. */
export const PHOTOS_LEAST = 3;
/* …nor one drawn from end to end, since the first day Instagram's own numbers could be read (28 December 2026): of 78 Reels, 77 people in a
   hundred had left the 21 drawn ones within three seconds, 53 the photographed; and none of the drawn was shown to more than its first hundred. */
export const whyDrawn = story => (story?.plate ? 'it is drawn from end to end: 77 in 100 people left such Reels in the first three seconds, and none was ever shown to more than its first hundred — words on cards, or real photographs' : null);
export function whyFew(m, story) {
  if (whyDrawn(story)) return whyDrawn(story);
  const shown = m?.pictures || []; if (!shown.length || shown.some(x => x?.clip || x?.own)) return null;
  return shown.length < PHOTOS_LEAST ? `only ${shown.length} photograph${shown.length > 1 ? 's' : ''} in it, where ${PHOTOS_LEAST} are wanted: more pages to look on (scenes.mjs --pages), or no Reel (motion.mjs --drop --all)` : null;
}
/* What a script is like to listen to, from its words alone: how long its
   sentences run, how many of its words are long ones, how much of the opening
   line the headline has said already, and how much is said a second time.
   The Reels posted before 2026-12-22 ran to 18 words a sentence and 29 in the
   longest, and opened on the headline's own words. Pure. */
const LITTLE = new Set('the a an of to in on at by for from and or but with into its his her their as that than it is was were are has have had be been he she they who which after before now last one not this over then when where why what how'.split(' '));
const telling = s => [...new Set((String(s || '').toLowerCase().match(/[\p{L}\p{N}'’-]+/gu) || []).filter(w => w.length > 2 && !LITTLE.has(w)))];
export const TELLER = 19;
export function scriptMarks(hook, narration, headline, kind = 'five') {
  const asks = /^(?:who|what happened|when and where|why|and now)\?$/i;
  const all = String(narration || '').split(/(?<=[.?!])\s+(?=[\p{Lu}\d£₹$])/u).map(s => s.trim()).filter(s => s && s !== hook && !asks.test(s) && !/^Follow (?:Daily Volex|us)\b/.test(s));
  if (!all.length) return { sentence: null, breath: null, plain: null, fresh: null, twice: null };
  const long = all.map(count), words = all.flatMap(telling), head = new Set(telling(headline)), open = telling(hook), seen = new Set(open);
  let again = 0, n = 0;
  for (const s of all) { const w = telling(s); for (const x of w) { n++; if (seen.has(x)) again++; } w.forEach(x => seen.add(x)); }
  const r = x => Math.round(x * 100) / 100;
  const average = long.reduce((a, b) => a + b, 0) / long.length;
  return { sentence: r(kind === 'news' ? Math.abs(average - TELLER) : average), breath: Math.max(...long),
    plain: r(words.filter(w => w.replace(/['’-]/g, '').length >= 10).length / Math.max(1, words.length)),
    fresh: open.length ? r(open.filter(w => head.has(w)).length / open.length) : 1, twice: r(again / Math.max(1, n)) };
}
/* What a telling falls short in, said as it is written and not when its Reel has been made: the bank refunds' was made
   twice, for a word too many said again (2026-12-24). Each point of the script that is not at its best, and the words
   it says more than once. Pure. */
export function scriptShort(hook, told, headline) {
  const m = scriptMarks(hook, [hook, ...(told || [])].filter(Boolean).join(' '), headline, 'news'), out = [];
  for (const k of ['sentence', 'breath', 'plain', 'fresh', 'twice']) { const p = POINTS.find(x => x.key === k); if (m[k] != null && m[k] > p.best.news + 1e-9) out.push({ key: k, say: p.say, is: m[k], best: p.best.news }); }
  const seen = new Map(); for (const s of [hook, ...(told || [])]) for (const w of telling(s)) seen.set(w, (seen.get(w) || 0) + 1);
  return { out, again: [...seen].filter(([, n]) => n > 1).map(([w]) => w) };
}
export const saidShort = ({ out, again }) => out.map(x => `🟠 the script: not at its best in “${x.say}” (${x.is}; ${x.best})${x.key === 'twice' ? ` — said again: ${again.join(', ')}` : ''}`);
export const NEWSREADER = 171;          // words a minute with its rests; 148 until the owner's "a bit faster" (2026-12-22)
const count = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const SIZES = { news: f => ({ ...(f >= 18 ? { size: 880, type: 102 } : f >= 12 ? { size: 850, type: 98 } : { size: 620, type: 78 }),
  ...(f >= 13 ? { open: 1920, figure: 147, person: 1, blank: 0 } : { open: 1180, figure: f >= 12 ? 98 : 78, person: 0, blank: 0.35 }),
  ...Object.fromEntries(['exact', 'cued', 'line', 'closer', 'last'].map(k => [k, f >= 14 ? 1 : 0])),
  ...Object.fromEntries(['once', 'nearer', 'ground', 'ahead', 'clock'].map(k => [k, f >= 15 ? 1 : 0])), ...Object.fromEntries(['marked', 'lifted'].map(k => [k, f >= 16 ? 1 : 0])), ...Object.fromEntries(['jump', 'steady'].map(k => [k, f >= 18 ? 1 : 0])), ...Object.fromEntries(['brow', 'inrow'].map(k => [k, f >= 21 ? 1 : 0])), ...Object.fromEntries(['landing', 'round', 'sent'].map(k => [k, f >= 17 ? 1 : 0])) }), five: f => (f >= 5 ? { size: 590, type: 88 } : { size: 500, type: 64 }) };

/* What only the making knows, kept with the Reel (motion.measured). `asks`:
   2 a question written for it, or none allowed (people were hurt); 1 the general one. */
export function measure(kind, { tl, words, widths = [], asks = 1, where = null, checked = 0, ours = null, drawn = false }) {
  let shots, spoken, more = {};
  if (kind === 'five') {
    const parts = tl.parts.filter(p => !['intro', 'when', 'end'].includes(p.w)).map(p => p.end - p.at);
    shots = parts.map(s => (s > 4 ? s * 0.52 : s)); spoken = tl.total - 1.2;
  } else {
    const at = [...tl.cuts.map(c => c.at).filter(x => x < tl.endAt), tl.endAt];
    shots = at.slice(1).map((x, i) => x - at[i]).slice(1); spoken = tl.endAt - (tl.voice?.lineAt || 0) - 0.45;
    // The shots a viewer sees: not the one under the opening line. The same picture framed the same way is the same shot.
    // A drawing of ours stands on another photograph at each cut, as long as there are so many (motion-frame.html, groundFor).
    const others = new Set(tl.cuts.map(c => c.pic).filter(x => ![...(ours || [])].includes(x))).size;
    const seen = tl.cuts.filter(c => c.at >= tl.hookEnd - 1e-6 && c.at < tl.endAt).map(c => `${c.pic} ${c.move}${(drawn || (ours && others > c.ground)) && c.ground ? ' ' + c.ground : ''}`);   // (a drawn Reel's page changes its ground at every cut: it is not the same shot)
    more = { ...(ours ? { mine: mineOf(tl, ours) } : {}), ...(tl.hook?.cut != null ? { twoshot: 1 } : {}), dated: where ? 1 : 0, vouched: checked >= 2 ? 1 : 0, again: seen.length - new Set(seen).size, ...(tl.hook && tl.captions[0] ? { blank: +Math.max(0, tl.captions[0].at - tl.hookEnd - 0.35).toFixed(2) } : {}) };
  }
  return { shot: +Math.max(0, ...shots).toFixed(2), wpm: Math.round(words / Math.max(1, spoken) * 60),
    sharp: widthsSeen(widths, tl).length ? Math.min(...widthsSeen(widths, tl)) : null, asks, ...more };
}

/* The widths of the photographs somebody sees. One fetched and never shown, 915 across, made the sharpest Reel of the day count as its least
   sharp (Dracula's, 1 January 2027); a soft one that is shown still holds the whole Reel back. `tl.cuts` name each picture by its number;
   where they do not (a 5 Ws), every one is counted. Pure. */
export function widthsSeen(widths, tl) {
  const shown = new Set((tl?.cuts || []).map(c => c.pic).filter(Number.isInteger)), kept = (widths || []).filter((w, i) => w && shown.has(i));
  return kept.length ? kept : (widths || []).filter(Boolean);
}

/* The share of the story's time under a picture of our own: `ours`, the numbers of those drawn by us or filmed by the
   owner. The last page is not counted. Pure. */
export function mineOf(tl, ours) {
  const cuts = (tl.cuts || []).filter(c => c.at < tl.endAt), long = cuts.map((c, i) => (cuts[i + 1]?.at ?? tl.endAt) - c.at), all = long.reduce((a, b) => a + b, 0);
  return all > 0 ? +(long.reduce((a, x, i) => a + (ours.includes(cuts[i].pic) ? x : 0), 0) / all).toFixed(2) : null;
}

/* The pictures somebody watching sees: photographs and drawings that come on the screen, each once. Until 1 January 2027 every one fetched
   was counted, and in 6 of 20 Reels some were never shown ("india-17" of the 30th had ten photographs and showed four): a Reel passed for
   "More pictures" it did not have. Pure. */
export const onScreen = m => {
  const all = (m?.pictures || []).length + (m?.scenes || []).length, seen = new Set((m?.shown || []).map(x => x?.[1]).filter(i => Number.isInteger(i) && i >= 0 && i < all));
  return seen.size || all;
};
/* A Reel's own numbers, from its post; null where nothing was measured (one made before this). */
export function marksOf(post) {
  const kind = post?.explain ? 'five' : 'news', m = post?.motion || post?.explain || {}, x = m.measured || {};
  return { kind, seconds: post?.seconds ?? null, hook: m.hook ? count(m.hook) : 99, pictures: onScreen(m),
    ...SIZES[kind](m.form || 1), ...(kind === 'news' ? { dated: x.dated ?? 0, vouched: x.vouched ?? 0, whom: m.send ? 1 : 0, swift: x.shot == null ? null : +((m.form || 1) >= 16 && x.shot <= SWIFT), alive: x.stir == null ? ((m.form || 1) >= 17 ? null : 0) : +!whyStill(m), twoshot: (m.form || 1) >= 17 ? x.twoshot ?? null : 0 } : {}), ...(kind === 'news' && x.blank != null ? { blank: x.blank } : {}), again: kind === 'news' ? x.again ?? null : null, whole: kind === 'news' ? (m.whole ? 1 : 0) : null, mine: kind === 'news' ? x.mine ?? null : null, sharp: x.sharp ?? null, shot: x.shot ?? null, heard: m.ear?.heard ?? m.heard ?? null,
    pace: x.wpm != null ? Math.abs(x.wpm - NEWSREADER) : null,
    ...scriptMarks(m.hook, m.narration, m.headline || post?.story, kind),
    cover: post?.coverKey ? count(String(post.coverKey).split('|').slice(1).join(' ')) : null, ask: x.asks ?? 0 };
}

/* One Reel beside the one before it (null: the first of its kind). */
export function against(now, before) {
  const a = marksOf(now), b = before ? marksOf(before) : null, better = [], best = [], behind = [];
  for (const p of POINTS) {
    const x = a[p.key], y = b?.[p.key], top = p.best[a.kind], sign = p.lower ? -1 : 1;
    if (x == null) continue;                                   // nothing known of it: neither for nor against
    if (y != null && sign * (x - y) >= p.step - 1e-9) better.push(p.say);
    else if (sign * (x - top) >= -1e-9) best.push(p.say);
    else behind.push(p.say);
  }
  return { better, best, behind, ok: better.length >= FIVE || !behind.length };
}

/* The page an address is of, without what says only where the reader came from (?utm_source=rss). What names the page itself is kept: every
   story of Daijiworld's is newsDisplay?newsID=…, and the street cleaners' helicopter was refused as "on offer already", for a leopard (2026-12-24). Pure. */
const NAMES_THE_PAGE = /^(?:id|n|p|v|no|idx|[a-z]{0,2}id|(?:news|story|article|post)[-_]?(?:id|no))$/i;
export function pageOf(url) {
  const [path, query = ''] = String(url || '').split('#')[0].split('?');
  const kept = query.split('&').filter(x => { const [k, v] = x.split('='); return v && NAMES_THE_PAGE.test(k) && !/^n?cid$/i.test(k); }).sort();
  return path + (kept.length ? `?${kept.join('&')}` : '');
}

/* The Reel of a story that has gone out already, in whatever list and under
   whatever headline: null when there is none. The owner, 2026-12-22: "dont
   remake old posted reels". The mine families' Reel was posted at 07:43 from
   the midday list; the evening list carried the story, under our headline by
   then, and its Reel was made again and sent to the owner as new. Every
   headline the story has had is tried against what was posted (`same`:
   select.mjs, toldAlready), and its reports' addresses.
   "A real new development (a verdict, a rescue, a new death toll) is a new story" (CLAUDE.md): one written by hand may say what has changed
   (`development`), and then no Reel that went out before it happened stands in its way; one that went out after it does. Sheikh Hasina at the
   border could not be told, as her plan to come had been (28 December 2026). Pure. */
export function reelOut(story, posted, same) {
  const since = story?.development ? Date.parse(story.published) : NaN;
  const page = pageOf;
  const heads = [story?.headline, story?.original, story?.display, ...(story?.framing?.versions || []).map(v => v?.title)].filter(Boolean);
  const pages = new Set([story?.link, ...(story?.sources || []).map(s => s?.link)].filter(Boolean).map(page));
  return (posted || []).filter(r => r?.kind === 'video' && r.section !== 'roundup' && !(Date.parse(r.posted) < since)).find(r => {
    const title = String(r.title || '').replace(/\s*\(reel\)$/, '');
    return (r.more && pages.has(page(r.more))) || (title && heads.some(h => same(h, [{ title }])));
  }) || null;
}

/* The last Reel of a kind that went out: its ledger row, or null. */
export function lastOut(posted, kind, { not = null } = {}) {
  const end = kind === 'five' ? /-5w$/ : /-moving$/;
  return (posted || []).filter(r => r?.posted && end.test(String(r.post || '')) && r.post + r.edition !== not)
    .sort((a, b) => Date.parse(b.posted) - Date.parse(a.posted))[0] || null;
}
