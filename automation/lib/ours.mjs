/* A line in the channel's own words, on a post.
 *
 * The owner, 2026-12-16, after Meta's rule that an account whose posts are
 * mostly other people's work, lightly changed, is shown less and not paid:
 * "Yes start writing our own line make sure everything is credible". So a
 * post may carry one sentence written for it (story.ours), set first on its
 * second card and under the headline in its caption. The newsrooms' own
 * lines stay as they were published, word for word; this one is ours.
 *
 * CREDIBLE means it says nothing the newsrooms did not. It is written from
 * the post's own lines, by whoever read them, and refused here when:
 *   - a figure in it is not in the story's own text (the headline, its
 *     other newsrooms' headlines, its lines) — an invented or misremembered
 *     number is the likeliest way for a summary to be wrong;
 *   - a name in it is not there either — the next likeliest;
 *   - it takes a side or raises its voice (words an opinion is made of);
 *   - it is a quotation, or one of the newsrooms' own lines again — then it
 *     is not ours;
 *   - it is not one plain sentence of a readable length.
 * Pure: what is wrong with a line, or nothing.
 */
import { forSpeech } from './motion.mjs';

export const OURS_MIN = 40;
export const OURS_MAX = 180;

// Words a summary that takes a side, or shouts, is made of.
const LOADED = /\b(?:should|must|shocking(?:ly)?|outrageous|disgrace(?:ful)?|brutal|slams?|destroy(?:s|ed)?|epic|finally|sadly|thankfully|unfortunately|amazing|stunning|massive|huge|historic|landmark|bombshell|explosive|shameful|heroic|evil|corrupt|deserve[sd]?|clearly|obviously|of course)\b/i;
// Names that may start a sentence or stand without being in the story.
export const PLAIN = new Set(['A', 'An', 'The', 'Nobody', 'In', 'On', 'At', 'Of', 'For', 'As', 'By', 'It', 'Its', 'This', 'That', 'These', 'Those',
  'After', 'Before', 'With', 'Without', 'From', 'Over', 'Under', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'One', 'Police', 'Court', 'Government', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
  // Words a sentence starts with that are nobody's name.
  'They', 'Their', 'Them', 'He', 'His', 'Him', 'She', 'Her', 'There', 'Here', 'When', 'While', 'But', 'And', 'Also', 'So', 'Yet',
  'Some', 'Many', 'More', 'Most', 'All', 'Both', 'Each', 'Every', 'No', 'Not', 'Now', 'Still', 'Later', 'Earlier', 'Since', 'Until',
  'If', 'Who', 'What', 'Where', 'Why', 'How', 'Which', 'Whose', 'Could', 'Would', 'Workers', 'Drivers', 'Officials', 'Authorities', 'Rescuers', 'Residents', 'People',
  // Refused as names no report had: "Your train may have a new number" and "Nor is he alone" (2026-12-28).
  'You', 'Your', 'We', 'Our', 'Nor', 'Neither', 'Either', 'Only', 'Even', 'Just', 'Then', 'Once', 'Because', 'Though', 'Although', 'Unless', 'Instead', 'Another', 'Other', 'Others', 'Few', 'Several', 'Nothing', 'Nowhere', 'Somebody', 'Someone', 'Something', 'Everybody', 'Everyone', 'Anyone', 'Anybody']);

const MONTHS = new Set(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);

const flat = s => String(s || '').normalize('NFKC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

/* Everything the newsrooms said about the story, as one text. */
export function storyText(story) {
  return flat([
    story?.display, story?.headline, story?.original, story?.summary,
    ...(story?.framing?.versions || []).map(v => v?.title),
    ...(story?.details || []),
    ...(story?.more || []).flat(),
    // What was looked up to make it whole (whyNotLooked), and the full reports where told.mjs hands them over.
    ...(story?.looked || []).map(l => l?.say), ...(story?.read || []),
  ].filter(Boolean).join(' \n '));
}

// Figures as they would be compared: "1,456" and "1456" are one; "₹4.63" is "4.63".
const figures = s => (flat(s).match(/\d[\d,]*(?:\.\d+)?/g) || []).map(n => n.replace(/,/g, ''));

/* "An earthquake damages homes in Indonesia, and nobody is reported hurt" was true at nine in the morning and false by noon, when a woman of 70 lay
   badly hurt (31 December 2026): found because the count was looked up again, before anybody was sent it. A count of nobody is only ever a count so
   far, and a post waits hours, so it says by when: "By that afternoon nobody had been reported dead". What is over and known ("nobody was hurt") is
   not asked. Pure. */
const NONE_SO_FAR = /\b(?:nobody|no[- ]one|no (?:deaths?|injur(?:y|ies)|casualt(?:y|ies)|victims?))\b[^.;]{0,24}\breported\b|\breported\s+no\s+(?:deaths?|injur(?:y|ies)|casualt(?:y|ies))\b/i;
const BY_WHEN = /\b(?:by|until|up to|as of|within)\s+(?:the |that |late |early |mid-?)?(?:\d|noon|midnight|midday|morning|afternoon|evening|night|end|time|then|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|(?:Jan|Febr)uary|March|April|May|June|July|August|(?:Septem|Octo|Novem|Decem)ber)/i;
export const noneSoFar = line => NONE_SO_FAR.test(flat(line)) && !BY_WHEN.test(flat(line));
/* …and the newsrooms' own first lines, kept on the cards and in the caption, go on saying it after ours has been put right: "no casualties have been
   reported" stood under "badly hurts a woman of 70", twice, and both were found by eye (the same day). The lines of a story that say so still, where our
   headline, line or opening says that somebody is dead or hurt. Pure. */
const HARMED = /\b(?:dead|dies?|died|deaths?|kill(?:s|ed)|hurts?|injur(?:e[sd]?|ies)|wounded|bodies)\b/i;
export const stillNone = story => ([story?.display || story?.headline, story?.ours, story?.hook].filter(Boolean).some(l => !NONE_SO_FAR.test(flat(l)) && HARMED.test(flat(l)))
  ? [...(story?.details || []), ...(story?.more || []).flat()].map(l => flat(l?.text ?? l)).filter(noneSoFar) : []);

/* What is wrong with a line of ours for this story: a list of reasons, empty
   when there is nothing. */
export function whyNotOurs(line, story) {
  const why = [];
  const text = flat(line);
  const pool = storyText(story);
  if (!text) return ['there is no line'];
  if (text.length < OURS_MIN) why.push(`it is too short to say anything (${text.length} characters, ${OURS_MIN} at least)`);
  if (text.length > OURS_MAX) why.push(`it is too long for one plain sentence (${text.length} characters, ${OURS_MAX} at most)`);
  if (!/[.]$/.test(text)) why.push('it does not end as a sentence does, with a full stop');
  if (/[!?]/.test(text)) why.push('it asks or exclaims; a summary states');
  // (Not a plural's apostrophe: "families' patience", refused 2026-12-22.)
  if (/[“”"]|(?:^|\s)'|(?<!s)'(?:\s|$)/.test(text)) why.push('it quotes somebody; a quotation is not our own words');
  if ((text.match(/[.](?=\s+[A-Z])/g) || []).length) why.push('it is more than one sentence');
  if (noneSoFar(text)) why.push('nobody reported dead or hurt is only a count so far, and this waits hours before it goes out: say by when (“By that afternoon nobody had been reported dead”)');
  const loaded = text.match(LOADED);
  if (loaded) why.push(`“${loaded[0]}” takes a side or raises the voice`);
  if (/\b(?:[Ww]e|[Oo]urs?|[Uu]s)\b|\bI\b/.test(text)) why.push('it speaks for the channel; it should speak about the story');
  // Every figure in it is one the newsrooms printed.
  const theirs = new Set(figures(pool));
  const strayFigures = figures(text).filter(n => !theirs.has(n));
  if (strayFigures.length) why.push(`${strayFigures.join(', ')} ${strayFigures.length === 1 ? 'is' : 'are'} not in the story's own reports`);
  // Every name in it is one they printed: a capitalised word not at the start.
  const words = text.replace(/[.,;:()]/g, ' ').split(/\s+/).filter(Boolean);
  const strayNames = [...new Set(words.map(w => w.replace(/'s$|(?<=s)'$/, '')).filter(w => /^[A-Z][a-zA-Z'-]+$/.test(w) && !PLAIN.has(w)
    && !new RegExp(`\\b${w.replace(/[-']/g, m => '\\' + m)}`, 'i').test(pool)
    // A month they wrote short: "Dec 12" is December.
    && !(MONTHS.has(w) && new RegExp(`\\b${w.slice(0, 3)}t?\\b`).test(pool))))];
  if (strayNames.length) why.push(`${strayNames.join(', ')} ${strayNames.length === 1 ? 'is' : 'are'} not named in the story's own reports`);
  // Ours, not theirs again.
  const lower = text.toLowerCase().replace(/[.]$/, '');
  if (lower.length >= OURS_MIN && pool.toLowerCase().includes(lower)) why.push('it is one of the newsrooms\' own lines, not ours');
  return why;
}

/* What is wrong with a headline of our own (story.display, set by
   headline.mjs, story.ownHeadline). The owner, 2026-12-22, told that
   Instagram stops recommending pages that mostly post other people's work,
   and that 79 of the last hundred posts carried a newsroom's headline word
   for word: "yes … write our own headlines". So it is ours: said in our
   words, never theirs again — and held to what they reported as every line
   of ours is: no name, figure or claim they did not print, no side taken,
   nothing asked or shouted. No full stop. */
export const HEADLINE_MIN = 20, HEADLINE_MAX = 78;
export function whyNotHeadline(line, story) {
  const text = flat(line);
  if (!text) return ['there is no headline'];
  const why = [], plain = s => flat(s).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
  if (text.length < HEADLINE_MIN) why.push(`it is too short (${text.length} characters, ${HEADLINE_MIN} at least)`);
  if (text.length > HEADLINE_MAX) why.push(`it is too long for a card (${text.length} characters, ${HEADLINE_MAX} at most)`);
  if (/[.]$/.test(text)) why.push('a headline does not end in a full stop');
  if (/^[a-z]/.test(text)) why.push('it does not begin with a capital');
  const theirs = [story?.original, story?.headline, ...(story?.framing?.versions || []).map(v => v?.title), ...(story?.sources || []).map(s => s?.title)].filter(Boolean).map(plain);
  const mine = plain(text);
  if (theirs.some(t => t === mine || t.includes(mine) || mine.includes(t))) why.push('it is a newsroom\'s headline again, not ours');
  const first = text.split(/\s+/)[0];
  why.push(...whyNotOurs(`${text}.`, story)
    .filter(w => !/^it is too (?:short|long)|newsrooms' own lines|^there is no line/.test(w))
    // The first word begins with a capital because it is first; a name there is still looked for among theirs.
    .flatMap(w => {
      const m = /^(.*) (?:is|are) not named in the story's own reports$/.exec(w);
      if (!m) return [w];
      const left = m[1].split(', ').filter(n => !(n === first.replace(/'s$/, '') && STARTERS.has(n)));
      return left.length ? [`${left.join(', ')} ${left.length === 1 ? 'is' : 'are'} not named in the story's own reports`] : [];
    }));
  return why;
}

/* What is wrong with the short line for a Reel's cover (story.coverLine,
   told.mjs --cover): a headline is written for a page, and at the size of a
   thumb on the channel's page nine words are read and twenty are not. Ours,
   held to what our line is held to; it does not end in a full stop. */
export const COVER_MIN = 12, COVER_MAX = 52;
export function whyNotCover(line, story) {
  const text = flat(line);
  if (!text) return ['there is no line'];
  const why = [];
  if (text.length < COVER_MIN) why.push(`it is too short (${text.length} characters, ${COVER_MIN} at least)`);
  if (text.length > COVER_MAX) why.push(`it is too long to read on a cover (${text.length} characters, ${COVER_MAX} at most)`);
  if (/[.]$/.test(text)) why.push('a cover line does not end in a full stop');
  // The rest as our own line is judged, less what is about being a whole sentence.
  why.push(...whyNotOurs(`${text}.`, story).filter(w => !/^it is too (?:short|long)|newsrooms' own lines/.test(w)));
  return why;
}

/* What is wrong with a Reel's hook (story.hook, told.mjs --hook): the first
   thing said and the only thing on the screen for its first two or three
   seconds. The owner, 2026-12-22: "we dont have a hook so people wont watch
   the video". One short sentence — a plain fact that surprises, or a question
   the Reel then answers — held to what they reported as every line of ours
   is, and never bait: it may not promise what the story does not tell. */
export const HOOK_LEAST = 18, HOOK_MOST = 80, HOOK_WORDS = 14, HOOK_SAID = 15; // …and as it is said: “17,865” is one word printed and six aloud, and that opening held one drawing for seven seconds (2026-12-25)
const BAIT = /\b(?:you won't believe|wait for it|wait till|watch till|till the end|what happened next|nobody is talking|no one is talking|here's why|this is why|you need to know|gone wrong|the truth about|mind-?blowing|insane|crazy|viral)\b/i;
export function whyNotOpening(line, story) {
  const text = flat(line);
  if (!text) return ['there is no hook'];
  const why = [], plain = s => flat(s).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();
  if (text.length < HOOK_LEAST || text.length > HOOK_MOST) why.push(`a hook is ${HOOK_LEAST} to ${HOOK_MOST} characters (it is ${text.length})`);
  const n = text.split(' ').length;
  if (n > HOOK_WORDS) why.push(`it is ${n} words; ${HOOK_WORDS} at most, said in three seconds`);
  const aloud = forSpeech(text).split(/[\s-]+/).filter(Boolean).length;
  if (n <= HOOK_WORDS && aloud > HOOK_SAID) why.push(`it is ${aloud} words said aloud; ${HOOK_SAID} at most: a long number takes as long as a sentence, so say it round, or later`);
  if (!/[.?]$/.test(text)) why.push('it ends in a full stop or a question mark');
  const bait = text.match(BAIT);
  if (bait) why.push(`“${bait[0]}” is bait`);
  if (plain(text) === plain(story?.display || story?.headline)) why.push('it is the headline, which is on the screen already');
  const first = (text.match(/^[A-Z][a-z]+/) || [''])[0];
  const said = first && (STARTERS.has(first) || new RegExp(`\\b${first.toLowerCase()}\\b`).test(storyText(story))) ? first.toLowerCase() + text.slice(first.length) : text;
  why.push(...whyNotOurs(said.replace(/\?$/, '.'), story).filter(w => !/^it is too (?:short|long)|newsrooms' own lines/.test(w)));
  return why;
}

/* Where an opening line is like the ones people left. Counted on the 57 photographed Reels of 24 to 28 December 2026 whose numbers could be
   read: with none of these signs 45 in 100 had gone by the third second (24 Reels); with one or more, 57 (33). "They dug in Tamil Nadu, and found stairs going down" (33 left; 1,367 views); "How do you get out of Kashmir today?" (72 left).
   The signs were chosen with the numbers in view, so they are measured again on what comes after (docs/HOURLY.md, EVERY MORNING).
   A question about something strange in itself may still be right (the insect in the 700-year-old book: 36 left): said by hand, `--strange`. Pure. */
const HAPPENS = /\b(?:(?!need|speed|seed|feed|weed|breed|hundred|indeed)\p{L}{2,}ed|came|went|found|took|fell|broke|left|ran|won|lost|hit|dug|saw|gave|held|shot|sent|built|rose|cut|drove|swam|threw|caught|bought|sold|kept|made|got|said|told|let|put|blew|flew|grew|woke|died|stood|sank|set|beat|bit|burst|shook|stole|struck|swept|tore|wore|wrote|fought|froze|hid|led|met|paid|read|rode|sang|sat|spent|spoke|taught|thought|brought|began|became|chose|drew|ate|slid|spun|stuck|swung|wept|wound|had)\b/iu;
export const HOOK_LONG_ENOUGH = 9;
export function weakOpening(line) {
  const text = flat(line), n = text.split(' ').filter(Boolean).length, why = [];
  if (/\?$/.test(text)) why.push('it asks (59 in 100 left those, 50 the rest)');
  if (/\b(?:you|your)\b/i.test(text)) why.push('it is about “you”, not about what happened (59 and 51)');
  if (n < HOOK_LONG_ENOUGH) why.push(`it is ${n} words; ${HOOK_LONG_ENOUGH} to 11 say who and what (57 and 52)`);
  if (!HAPPENS.test(text)) why.push('nothing happens in it (58 and 48)');
  const points = text.match(/^(?:its?|these|those|this|there (?:was|were|is|are)|some|until)\b/i);
  if (points) why.push(`it begins on “${points[0]}”, which points at something not seen yet (61 and 52)`);
  return why;
}

/* What is wrong with the question a Reel ends on (story.ask): about this story
   and nobody else's — "Would you have turned the plane around?" — where every
   post ended on "What do you make of this?" (the owner, 2026-12-22: five
   things better in every video). Short enough to read as it closes, open, and
   never one with the answer in it. Whether a story may be asked about at all
   is caption.mjs's to say (questionFor): not one where people were hurt. */
export const ASK_LEAST = 14, ASK_MOST = 70, ASK_WORDS = 13;
const LEADING = /^(?:don't|isn't|aren't|wasn't|shouldn't|doesn't|won't|why (?:do|does|did|won't|don't)|how (?:could|dare)|is it not)\b|\b(?:agree|disagree|shameful|disgrace|too far|enough is enough)\b/i;
export function whyNotAsk(line, story) {
  const text = flat(line);
  if (!text) return ['there is no question'];
  const why = [];
  if (text.length < ASK_LEAST || text.length > ASK_MOST) why.push(`a question is ${ASK_LEAST} to ${ASK_MOST} characters (it is ${text.length})`);
  if (text.split(' ').length > ASK_WORDS) why.push(`it is ${text.split(' ').length} words; ${ASK_WORDS} at most`);
  if (!/^[^?]+\?$/.test(text)) why.push('it is one question, and ends in a question mark');
  if (LEADING.test(text)) why.push('it has its answer in it');
  // Its first word is a question's, not a name: "Would", "Did", "Is".
  why.push(...whyNotOpening(text[0].toLowerCase() + text.slice(1), story).filter(w => !/^a hook is|^it is \d+ words|full stop or a question mark/.test(w)));
  return why;
}

/* Whom its last page and its caption ask for it to be sent to (story.send, told.mjs --send): "someone going to Kashmir".
   Being sent on is what brings people who do not follow us, and a person thinks of somebody sooner than of "a friend"
   (form 18, 2026-12-25). Somebody plain, never a side or a party, and no name the newsrooms did not print. */
export const SEND_MOST = 34;
const SIDES = /\b(?:vot|support|suppport|party|bjp|congress|muslim|hindu|christian|caste|believ|idiot|stupid|fool|guilty)\w*/i;
export function whyNotSend(line, story) {
  const text = flat(line);
  if (!text) return ['there is nobody'];
  const why = [];
  if (!/^someone [\p{L}\p{N}'’ -]+$/u.test(text)) why.push('it is “someone …”, in plain words with no stop: “someone going to Kashmir”');
  if (text.length > SEND_MOST) why.push(`it is ${text.length} characters; ${SEND_MOST} at most`);
  if (SIDES.test(text)) why.push('it picks people out by what they believe or whom they stand with');
  const names = (text.slice(8).match(/\b\p{Lu}[\p{L}'’-]+/gu) || []), pool = JSON.stringify([story?.headline, story?.display, story?.original, story?.summary, story?.details, story?.more, story?.looked, story?.sources]);
  for (const n of names) if (!pool.includes(n)) why.push(`${n} is not named in the story's own reports`);
  return why;
}

/* What is wrong with our telling of a story for its Reel (story.told): two
   to six sentences, about sixty words at most (lib/motion.mjs, MOST_WORDS),
   told as a reporter tells it — what happened, then who and how, then what
   is known now and what comes next. Each sentence is held to what our own
   line is held to (whyNotOurs): nothing quoted, nothing that takes a side,
   no name or figure the newsrooms did not report. It may say again what one
   of them said. A list of reasons, empty when there is nothing. */
export const STARTERS = new Set(['Among', 'Whether', 'What', 'When', 'Where', 'Who', 'Why', 'How', 'After', 'Before', 'Just', 'Around', 'About',
  'Once', 'Since', 'Until', 'While', 'Then', 'Now', 'Later', 'Earlier', 'Meanwhile', 'Still', 'But', 'And', 'So', 'Yet', 'Here', 'There',
  'Both', 'Each', 'All', 'Some', 'Many', 'Most', 'Few', 'None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Officials', 'Police', 'Investigators', 'Rescuers', 'Doctors', 'Witnesses', 'Residents', 'Hours', 'Days', 'By', 'With', 'Without', 'Despite',
  'During', 'Over', 'Under', 'Inside', 'Outside', 'Near', 'Across', 'Within', 'Last', 'Next', 'Late', 'Early', 'Overnight', 'Later', 'Soon', 'Everyone', 'Everybody', 'Nobody', 'Others', 'Another', 'Only', 'Even',
  'Anyone', 'Someone', 'People', 'Crowds', 'Families', 'Prosecutors', 'Judges', 'Scientists', 'Thousands', 'Hundreds', 'Dozens', 'Nearly', 'Almost', 'More', 'Instead', 'Because', 'If', 'That',
  'Can', 'Could', 'Did', 'Do', 'Does', 'Is', 'Are', 'Was', 'Were', 'Would', 'Will', 'Has', 'Have']);
/* 60 words, and a Reel under thirty seconds, until the owner asked of the soldier's "why was he in prison", and:
   "all these details should be in the reel am i right … and you need to narrate everything" (2026-12-22). */
export const TOLD_MOST_WORDS = 110, TOLD_LEAST = 2, TOLD_MOST = 7, TOLD_SENTENCE_MAX = 220;
/* Written to be heard (the owner, 2026-12-22: "script and things like that are
   also important"): the listener has one go at it. */
export const TOLD_WORDS_AT_MOST = 32;
/* And told, not listed. The owner, 2026-12-22, of Reels whose every sentence was one short fact, as the rule here
   had been since that afternoon (14 words on average, 20 at most): "the script is shit its like a child reading each
   sentence and full stop". A person telling a story runs one thing into the next — who, which, because, so, until —
   and stops short once, for weight. Reasons it does not flow; empty where it does. Pure. */
export const FLOW_LEAST = 13, SHORT_LINE = 8;
const JOINS = /\b(?:who|whose|which|where|when|while|because|so|since|until|after|before|although|though|if|as|but|and|yet|that)\b/i;
export function whyChoppy(sentences) {
  const list = (sentences || []).map(flat).filter(Boolean), n = list.map(s => s.split(/\s+/).length), why = [];
  if (!list.length) return why;
  const average = n.reduce((a, b) => a + b, 0) / n.length, short = n.filter(x => x <= SHORT_LINE).length;
  if (average < FLOW_LEAST) why.push(`it stops too often: ${average.toFixed(0)} words between full stops, ${FLOW_LEAST} at least on average — run one thing into the next (who, which, because, so, until)`);
  if (short > 1) why.push(`${short} of its sentences are ${SHORT_LINE} words or fewer: one, for weight`);
  // The word that joins stands inside the sentence, not at its head.
  const joined = list.filter(s => JOINS.test(s.replace(/^\S+\s+/, ''))).length;
  if (joined < Math.ceil(list.length / 2)) why.push(`${joined} of ${list.length} sentences join two things; half at least`);
  const opens = list.map(s => s.split(/\s+/)[0].toLowerCase());
  for (let i = 1; i < opens.length; i++) if (opens[i] === opens[i - 1] && /^(?:he|she|it|they|the|this|his|her|its|their)$/.test(opens[i])) { why.push(`two sentences running begin with “${opens[i]}”`); break; }
  return why;
}
export function whyNotTold(sentences, story) {
  const list = (sentences || []).map(flat).filter(Boolean);
  if (list.length < TOLD_LEAST) return [`it is ${list.length} sentence${list.length === 1 ? '' : 's'}; a story told is ${TOLD_LEAST} at least`];
  const why = [];
  if (list.length > TOLD_MOST) why.push(`it is ${list.length} sentences; ${TOLD_MOST} at most`);
  const words = list.join(' ').split(/\s+/).length;
  why.push(...whyChoppy(list));
  if (/^It (?:happened|took place|occurred) (?:on|in|at)\b/.test(list[0] || '')) why.push('it opens on the day and the place; the first sentence takes the hook further');
  if (words > TOLD_MOST_WORDS) why.push(`it is ${words} words; ${TOLD_MOST_WORDS} at most, so that the Reel is under fifty seconds`);
  const pool = storyText(story).toLowerCase();
  list.forEach((s, i) => {
    /* A sentence's first word is a capital by place, not by name: "Among
       them…", "Whether…". It is taken as a name only where it is not a
       word that opens sentences, nor one the reports use in lower case. */
    const first = (s.match(/^[A-Z][a-z]+/) || [''])[0];
    const asWord = first && (STARTERS.has(first) || new RegExp(`\\b${first.toLowerCase()}\\b`).test(pool.replace(/(?:^|[.!?]\s+)\S+/g, ' ')));
    const own = whyNotOurs(asWord ? first.toLowerCase() + s.slice(first.length) : s, story).filter(w => !/^it is too (?:short|long)|newsrooms' own lines/.test(w));
    if (s.split(/\s+/).length > TOLD_WORDS_AT_MOST) own.push(`it is ${s.split(/\s+/).length} words; ${TOLD_WORDS_AT_MOST} at most`);
    if (s.length > TOLD_SENTENCE_MAX) own.push(`it is too long to say in one breath (${s.length} characters, ${TOLD_SENTENCE_MAX} at most)`);
    if (s.length < 15) own.push('it is too short to say anything');
    for (const w of own) why.push(`sentence ${i + 1}: ${w}`);
  });
  return why;
}

/* A story told whole. The owner, 2026-12-22, of the Chinese soldier's Reel —
   who he was, and that his grandchildren have a certificate, and not a word
   on what it is for or why it was news: "we need the story to be complete …
   what is the relevance", and "apply this in every reel". So whoever tells a
   story says which of its sentences is the news and which says why it
   matters, or answers the hook; a telling that has neither is not set, and a
   Reel made from one is not passed (motion.mjs --checked). Pure. */
export function whyNotWhole(news, matters, told) {
  const n = (told || []).length, why = [];
  const at = (k, what) => { if (!Number.isInteger(k) || k < 1 || k > n) why.push(`which sentence ${what}? 1 to ${n}`); };
  at(news, 'is the news (--news)');
  at(matters, 'says why it matters to somebody who has never heard of it, or answers the hook (--matters)');
  if (!why.length && news === matters) why.push('one sentence is given as the news and as why it matters: say why it matters in one of its own');
  return why;
}
/* The two sentences, or null where the telling is not whole, or was changed since. */
export function wholeOf(story) {
  const w = story?.whole, told = (story?.told || []).map(flat);
  return w?.news && w?.matters && told.includes(flat(w.news)) && told.includes(flat(w.matters)) ? w : null;
}
/* A fact the story's own reports leave out — what a certificate is for, the
   record that was broken — looked up elsewhere, with the two pages it was
   found on. Kept with the story (story.looked), never shown. Pure. */
export function whyNotLooked(say, from) {
  const why = [], text = flat(say), hosts = new Set();
  if (text.length < 20 || text.length > 220) why.push(`it is ${text.length} characters; 20 to 220`);
  for (const u of from || []) { try { const x = new URL(u); if (x.protocol === 'https:') hosts.add(x.hostname.replace(/^(?:www|m|amp)\./, '')); } catch { why.push(`${u} is not an address`); } }
  if (hosts.size < 2) why.push('two pages of two newsrooms are wanted for a fact looked up (--from "https://…,https://…")');
  return why;
}
/* Letters that stand for something — OBC, BBL — which a listener may not know. */
const KNOWN = new Set(['US', 'UK', 'EU', 'UN', 'PM', 'AI', 'TV', 'USA', 'NASA', 'FIFA', 'IPL', 'ICC', 'BBC', 'COVID', 'WHO', 'NATO', 'II']);
export const lettersIn = text => [...new Set((String(text || '').match(/\b[A-Z]{2,6}\b/g) || []).filter(w => !KNOWN.has(w)))];

/* What in a script is looked up outside its own reports before it is set: the words that cannot bend (one newsroom's "never
   returned" was not so: Wang Qi, 2026-12-22), and a count of years, with the year it would mean. "For 45 years, nobody from
   New Zealand had matched him" was a newspaper's headline, and Hadlee had done it in 1979; another paper said 49
   (2026-12-26, found the hour before the Reel was passed). The year itself is said instead, where the reports give it. Pure. */
export function toLookUp(text, year = new Date().getUTCFullYear()) {
  const t = String(text || '');
  const flat = [...new Set((t.match(/\b(?:never|nobody|no one|first(?: ever| time)?|only|last|always|oldest|youngest|biggest|largest|fastest|slowest|coldest|hottest|warmest|wettest|driest|highest|lowest|longest|shortest|tallest|deepest|deadliest|worst|heaviest)\b/gi) || []).map(x => x.toLowerCase()))];
  const spans = [...t.matchAll(/\b([1-9]\d{1,2})[ -]years?\b(?![ -]old (?:man|woman|boy|girl|student|farmer|driver))/gi)].filter(m => +m[1] >= 10 && (/\b(?:for|in|after|since|over|than|lasted|stood)\s+(?:more than |over |nearly |almost |about |the last |the past )?$/i.test(t.slice(0, m.index)) || /^\s*(?:ago|on|later|record|-old record|[ -]old record)/i.test(t.slice(m.index + m[0].length))));
  return [...flat, ...new Set(spans.map(m => `${m[1]} years (since ${year - +m[1]}?)`))];
}
