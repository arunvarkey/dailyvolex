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

import { plainText, splitSentences, overlap, sameThing, namesAnOutlet, citesANewsroom, isPaidRelease } from './voice.mjs';
import { figuresByKind } from './narrative.mjs';

export const MOST_LINES = 3;
/* How much a card will hold and still be read rather than looked at. About
   seventy words: what the newspaper's own card ran to. */
export const ROOM = 520;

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
  // …and the country after the town, as one wire writes it: "MANJUNG,
  // Malaysia — Malaysia deported Monday 1,450…" was a line on a card.
  const country = '(?:,\\s+[A-Z][A-Za-z.]+(?: [A-Z][A-Za-z.]+){0,2})';
  const dashed = new RegExp(`^${place}${country}?${date}?${agency}?\\s+[-–—]\\s+(?=["“'‘(]?[A-Z0-9])`);
  const coloned = new RegExp(`^${place}(?:${date}${agency}?|${agency})\\s*:\\s+(?=["“'‘(]?[A-Z0-9])`);
  // And the date by itself, where the place has been taken off already or
  // was never there: "Dec 5 - ", "Dec 5 (Reuters) - ".
  const dated = new RegExp(`^(?:[A-Z][a-z]{2,8}\\.?\\s+\\d{1,2}|\\d{1,2}\\s+[A-Z][a-z]{2,8}\\.?)(?:,?\\s+\\d{4})?${agency}?\\s+[-–—]\\s+(?=["“'‘(]?[A-Z0-9])`);
  // And who wrote it, run into the sentence: "By Gao Yuan Singapore is bringing criminal charges…" was a line on a card
  // (2026-12-24). Two names, then a subject of its own and its verb; "By Monday…", "By New Year…" are when, not who.
  const by = /^By (?!(?:New|Christmas|Easter|Good|Boxing|Independence|Republic|Eid|Early|Late|Mid|Next|Last|January|February|March|April|May|June|July|August|September|October|November|December|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day)\b)[A-Z][\p{L}'’.-]+ [A-Z][\p{L}'’.-]+ (?=(?:[A-Z][\p{L}'’.-]+ ){1,4}(?:is|are|was|were|has|have|had|will|would|said|says)\b)/u;
  return t.replace(dashed, '').replace(coloned, '').replace(dated, '').replace(by, '');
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

/* ── A sentence that can stand on a card ──────────────────────────
 *
 * The sentences now come from the article as well as from the feed, and an
 * article's page has things between its paragraphs that are not the story.
 * lib/articletext.mjs keeps to the article's own paragraphs; this is the
 * second look, a sentence at a time, at what is about to be printed.
 */
const NOT_THE_STORY = new RegExp('(?:' + [
  'also read', 'read more', 'read also', 'read\\s*[:|]', 'watch\\s*[:|]', 'see also', 'click here', 'tap here',
  'click to', 'subscribe', 'newsletter', 'sign up', 'sign in', 'log in', 'follow us', 'follow our', 'whatsapp',
  'telegram', 'download (?:the|our)', 'our app', 'google news', 'published(?: on)?\\s*[-:–]', 'updated(?: on)?\\s*[-:–]',
  'first published', 'last updated', 'with inputs from', 'agency inputs', 'inputs from agenc', 'not been edited',
  'syndicated feed', 'auto-?generated', 'file photo', 'photo credit', 'image credit', 'photo\\s*:', 'image\\s*:',
  'representative image', 'representational', 'getty images', 'advertisement', 'story continues', 'continue reading',
  'catch all the', 'stay tuned', 'disclaimer', 'all rights reserved', 'terms of use', 'privacy policy', 'cookies',
  'share this', 'comments? below',
  'this (?:article|story|report|copy|piece|page|newspaper|correspondent|reporter|website|channel|publication|portal)', "editor['’]s note", 'live updates',
  'top stories', 'trending', 'you may also', 'recommended', 'sponsored', 'in pics', 'explained\\s*:',
  // The newsroom on its own asking: who it rang, and who did not ring back.
  'for comment', 'did not (?:immediately )?(?:respond|reply)', 'could not (?:immediately |be )?(?:be )?reached',
  'declined to comment', 'when contacted', 'reached out to', 'independently (?:verify|confirm)',
  'no immediate (?:comment|response|reaction|reply)',
  // ("The NSA and Anthropic did not return messages seeking comment on Dec
  // 8." was on a card, 2026-12-09.)
  'did not return (?:messages|calls|requests|emails)', 'seeking comment',
  // Who paid for the reporter's journey: "The writer is in Hanoi on
  // invitation from Vinhomes, part of Vingroup." was a card's last line.
  'The (?:writer|reporter|author|correspondent) (?:is|was) (?:in|at)\\b', 'on (?:an |the )?invitation (?:from|of|by)', 'at the invitation of',
  // Whom somebody talked to: "In a recent chat with [an interviewer], …".
  'in a (?:recent |candid |freewheeling )?(?:chat|conversation|interaction|interview) with',
  // A news agency, named or not: "Iran's semi-official Mehr news agency
  // withdrew its report" is a newsroom's name on the card all the same.
  'news agenc', 'wire service', 'newswire',
  // …and on its own scoop: "in an exclusive interview with our Group Editor".
  'exclusiv', 'editor-in-chief', 'in an interview (?:with|to)', 'in conversation with',
].join('|') + ')', 'i');
/* An address: "straitstimes.com", "bbc.co.uk/news". */
const AN_ADDRESS = /(?:^|[^a-z0-9@])[a-z0-9-]{3,}\.(?:com|in|org|net|news|tv|co\.[a-z]{2})(?![a-z])/i;

/* What a page — or a feed — puts round a story that is not the story: a
   pointer to somewhere else, an address, a mark that is furniture. Asked of
   every line, the first included, because a page's description can end
   "Read more at …" and a feed's summary can too. */
export const isFurniture = line => {
  const t = String(line || '');
  return /[|»›•→←©\\]|https?:|www\.|\S@\S|(?:^|\s)[@#]\w/.test(t) || AN_ADDRESS.test(t) || NOT_THE_STORY.test(t)
    // A page's own marker for a link, read into the sentence it was in.
    || /,\s*(?:external|opens in (?:a )?new (?:tab|window))\s*[,.;)]/i.test(t);
};

export function balanced(s) {
  const count = re => (String(s).match(re) || []).length;
  // Every quotation mark that opens has one that closes — whichever shape
  // each was typed in: a newsroom closed “risky proposition" with a straight
  // one, and that is a whole quotation.
  return count(/[“”"]/g) % 2 === 0 && count(/“/g) <= count(/[”"]/g) && count(/\(/g) === count(/\)/g);
}

const A_PASSER_BY = new RegExp('^["“‘\'(]?(?:(?:One|Another|A|Some|Several|Many|Most|Other|Few|A few)\\s+'
  + '(?:(?:social[- ]media|internet|online|X|Twitter|Instagram|Reddit|Facebook|YouTube|TikTok)\\s+)?(?:users?|netizens?|commenters?)'
  + '|Netizens|Social[- ]media users|Internet users)\\s+(?:also\\s+|even\\s+|have\\s+|had\\s+)?'
  + '(?:wrote|said|commented|warned|added|joked|quipped|asked|pointed|reacted|remarked|posted|tweeted|questioned|criticised|criticized'
  + '|praised|called|felt|noted|claimed|argued|demanded|wondered|slammed|hailed|were quick|was quick|expressed|urged|shared|replied)\\b');
/* Whole, plain, and the story's own. */
/* A weekday and a date that cannot both be right: "…razed down his house
   with a bulldozer on Tuesday (December 10)." was on an extra card on
   Thursday 10 December 2026. One of the two is the newsroom's slip, the
   card cannot tell which, and it is not the card's to mend. The year is
   the one given, or else whichever of this year and its neighbours the
   weekday fits — only a date that fits none of them is refused. */
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY_AND_DATE = /\b(Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day,?\s*\(\s*(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})|(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?)(?:,?\s*((?:19|20)\d{2}))?\s*\)/g;
export function dayAndDateDisagree(s, now = new Date()) {
  for (const m of String(s || '').matchAll(DAY_AND_DATE)) {
    const day = DAYS.findIndex(d => d.startsWith(m[1].toLowerCase()));
    const month = MONTHS.indexOf((m[2] || m[5]).toLowerCase());
    const date = Number(m[3] || m[4]);
    const years = m[6] ? [Number(m[6])] : [0, -1, 1].map(d => now.getUTCFullYear() + d);
    if (!years.some(y => new Date(Date.UTC(y, month, date)).getUTCDay() === day)) return true;
  }
  return false;
}

export function standsOnACard(s, { min = 40, max = 240 } = {}) {
  const t = String(s || '');
  if (t.length < min || t.length > max) return false;
  if (dayAndDateDisagree(t)) return false;
  if (/(…|\.\.\.)["”’')\]]*$/.test(t) || /\?["”’')\]]*$/.test(t)) return false;   // a teaser; a hook
  if (!/^["“‘'(]?[A-Z0-9₹$£€]/.test(t)) return false;                              // starts like a sentence
  if (t.split(/\s+/).length < 7) return false;
  if (!balanced(t)) return false;                       // half of a quotation
  if (isFurniture(t)) return false;                     // furniture, links, handles, pointers elsewhere
  // A sentence that lost its verb on the way: "They briefly flirting with
  // the prospect of relegation before ending the season in seventh…" was on
  // an extra card on 2026-12-10. (Not "They bring", "He sings".)
  if (/^(?:They|He|She|We|It)\s+(?:[a-z]+ly\s+)?(?!(?:string|during|evening|morning|nothing|anything|something|everything)\b)[a-z]{3,}ing\b/.test(t)
      && !/^(?:They|He|She|We|It)\s+(?:[a-z]+ly\s+)?(?:bring|spring|cling|fling|swing|sting|wring|sling)\b/.test(t)) return false;
  // Two sentences run together by the page: "…in Indian football.The ceremony
  // was held in…". Not one sentence, and not as anybody wrote it.
  // (…or an acronym after the stop: "…for president's role.AITA communicated
  // the appointment…" was a card on 2026-12-09.)
  if (/[a-z]{2}[.!?][A-Z][A-Za-z]/.test(t)) return false;
  // A quotation closed that nobody opened — the line begins inside a title:
  // "The Revenge' has claimed the number one spot among films, while 'Pritam
  // and Pedro' leads the streaming chart." was a card on 2026-12-09. (Not a
  // plural's apostrophe: "the players' union".)
  if (/^[^'‘’"“”]*[A-Za-rt-z0-9]['’]\s/.test(t)) return false;
  // Signed by the service a company paid to carry it.
  if (isPaidRelease(t)) return false;
  // Handed on from reports it does not name: "Per the news report, unidentified
  // person allegedly trespassed into official residence of the Judge…" was the
  // one line under a High Court's order (2026-12-22).
  if (/^(?:as\s+)?(?:per|according\s+to)\s+(?:the\s+|a\s+|some\s+|local\s+)*(?:news|media|press)\s+reports?\b/i.test(t)) return false;
  /* How somebody took their own life is not printed, whoever published it:
     "…said that Bhullar hanged himself inside the jail." was a line on a
     breaking card on 2026-12-10. That a person died, where, and what is
     being inquired into is the news; the method is what every guideline on
     reporting suicide asks a publisher to leave out. */
  // (…or of an attempt at it: "While speaking, Lande tried to strangle
  // himself with a black scarf…" was on an extra card on 2026-12-10.)
  if (/\b(?:strangl(?:e|ed|ing)|hang(?:ing)?|chok(?:e|ed|ing)|immolat(?:e|ed|ing)|stab(?:bed|bing)?|poison(?:ed|ing)?)\s+(?:himself|herself|themselves)\b/.test(t)) return false;
  if (/\b(?:hanged|hung)\s+(?:himself|herself|themselves)\b|\bfound\s+hanging\b|\b(?:died|death|suicide)\s+by\s+hanging\b|\bconsum(?:ed|ing)\s+(?:poison|pesticide)\b|\bjumped\s+to\s+(?:his|her|their)\s+death\b|\bshot\s+(?:himself|herself)\b|\bslit\s+(?:his|her)\s+(?:wrists?|throat)\b|\bset\s+(?:himself|herself)\s+(?:on\s+fire|ablaze)\b/i.test(t)) return false;
  // A whole sentence in quotation marks and nobody saying it: a pull-quote.
  if (/^["“][^"“”]*["”]$/.test(t)) return false;
  const letters = t.replace(/[^A-Za-z]/g, '');
  if (letters && t.replace(/[^A-Z]/g, '').length / letters.length > 0.4) return false;   // set in capitals
  // The newsroom speaking for itself — "we asked", "our reporter" — or to
  // its reader — "not the word you'd expect" — outside anybody's quotation.
  // On this channel's card that "we" would be this channel.
  if (!/["“”]/.test(t) && /\b(?:I|We|we|Our|our|us|My|my|You|you|Your|your)\b/.test(t)) return false;
  // A sentence its feed cut off: "…as it scrambles to conserve natural gas
  // amid" was a card's only line (2026-12-09).
  if (/\b(?:amid|and|or|of|the|to|with|as|in|on|for|a|an|by|at|from|that|which|but|after|before|over|into|than|its|their|his|her)\s*$/i.test(t)) return false;
  // A list, not a sentence: "The award winners: Lifetime Achievement Award:
  // Sandeep Patil & Steve Waugh." and "Women: International Batter of the
  // Year: Laura Wolvaardt; …" were a card's lines.
  if (!/["“”]/.test(t) && (t.match(/:\s+[A-Z]/g) || []).length >= 2) return false;
  // What somebody "is said to have" done, by nobody: "…the Opposition
  // leader is said to have made it clear that…" was a card's first line
  // (2026-12-09). Who says so is not in the sentence, and the card cannot add it.
  if (/\b(?:is|are|was|were) (?:said|learnt|learned|understood) to (?:have|be)\b/.test(t)) return false;
  // A sentence the page lost the middle of: "The network a former Ukrainian
  // local government official turned Russian national." was a card's first
  // line (2026-12-08) — a subject, and then what should have followed its
  // verb. Whatever was between them (a name, in a link) did not come with
  // the text, and from here only the join shows.
  if (/^["“‘(]?(?:The|This|That)\s+[a-z]+\s+(?:a|an)\s+[a-z]+/.test(t)) return false;
  // An introduction made to the reader: "Meet Bryn and Beti, two adorable
  // young beavers who have found a new home…" opened a card (2026-12-08).
  if (/^["“‘'(]?(?:Meet|Say hello to|Introducing)\s+[A-Z]/.test(t)) return false;
  // Somebody nobody can name, saying something on social media: "One user
  // warned that…" and "Another user wrote, “Because just looking at it was
  // making my heart race."" were the whole of a card (2026-12-08). That a
  // stranger said it is not the news, and the card cannot say who.
  if (A_PASSER_BY.test(t)) return false;
  // One of a list: "First, urged him to…" was printed with nothing before it
  // and no subject in it.
  if (/^(?:(?:First|Second|Third|Fourth|Firstly|Secondly|Thirdly|Lastly|Finally),|[A-Da-d1-9][.)]\s)/.test(t)) return false;
  return true;
}

/* A sentence that leans on the one before it: it opens on a word that
   points back, or it quotes somebody it calls only "he". Printed without
   that sentence it is about nobody. */
const POINTS_BACK = new RegExp('^["“‘\'(]?(?:' + [
  'He', 'She', 'They', 'It', 'Its', 'His', 'Her', 'Hers', 'Their', 'Them', 'This', 'That', 'These', 'Those', 'Such',
  'Both', 'Neither', 'Either', 'Another', 'Others?',
  'The (?:former|latter|same|move|decision|statement|remarks?|comments?|announcement|development|incident|duo|trio|pair|two|three|four|five)',
  // …or says why the thing matters, of a thing the card may not have: "The
  // meeting assumes significance as the Youth Congress campaign had
  // targeted MPs…" stood under a headline with no meeting in it (2026-12-09).
  'The [a-z]+ (?:assumes?|gains?|acquires?|holds?) (?:added |greater |special )?significance',
  // …or names a thing only by what kind of thing it is: "The exchange
  // reportedly began after…" opened a card on which nobody had exchanged
  // anything, and "The phrase is a common euphemism for corruption." stood
  // on one whose phrase had been left behind.
  'In (?:another|a separate|a second|the same|a later|an earlier) (?:post|tweet|statement|letter|message|interview|incident|case|development|video|clip)',
  // …or says somebody "also" did, of somebody the card has not met: "The
  // officer also reported that steps had been taken…" opened an extra card.
  'The (?:officer|official|officials|minister|spokesperson|spokesman|judge|bench|court|company|firm|agency|ministry|department|panel|committee|police|report|study|survey|order|teams?) (?:also|further|then|later|added|had also|has also)',
  // (Not "The exchange rate", "The post of Lokpal", "The video game".)
  'The (?:phrase|term|word|expression|exchange|conversation|discussion|message|post|tweet|letter|clip|video|footage)(?! (?:of|rates?|games?|between|office)\\b)',
  'However', 'But', 'And', 'Or', 'Nor', 'So', 'Yet', 'Still', 'Also', 'Then', 'Thus', 'Hence', 'Therefore',
  'Meanwhile', 'Moreover', 'Furthermore', 'Further', 'Additionally', 'Besides', 'Instead', 'Otherwise',
  'Afterwards?', 'Thereafter', 'Subsequently', 'Similarly', 'Likewise', 'Nevertheless', 'Nonetheless',
  'Accordingly', 'Consequently', 'In addition', 'In response', 'In turn', 'In contrast', 'In fact', 'Indeed',
  'As a result', 'As such', 'At the same time', 'On the other hand', 'For (?:this|that|his|her|their)',
  'With (?:this|that)', 'After (?:this|that|which)', 'Following (?:this|that|which)', 'Of (?:these|them|those)',
  'Among (?:them|these|those)', 'According to (?:him|her|them|it|another|the same)', 'Since then', 'By then', 'Until then',
  'Even so', 'Even then', 'That said', 'To this', 'On (?:this|his|her|their)',
  // A time counted from something the card does not say: "Three months
  // later, the administration deported her…" was a first line.
  '(?:A|An|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Several|Some|Many|\\d+) (?:minutes?|hours?|days?|weeks?|months?|years?) (?:later|earlier|after|before|on)',
  '(?:Hours|Days|Weeks|Months|Years|Moments|Minutes) (?:later|earlier|after|before)',
  'The (?:next|following|previous|same) (?:day|night|week|month|year|morning|evening)', 'That (?:day|night|week|month|year|morning|evening)',
  'At (?:the|that) time', 'Later that', 'Despite (?:this|that|these|those)', 'By (?:this|that) time',
].join('|') + ')\\b');
const SPEAKER_UNNAMED = /\b(?:he|she|they)\s+(?:also\s+)?(?:said|added|told|noted|stated|claimed|alleged|wrote|posted|tweeted|argued|warned|asked|explained|recalled|maintained|remarked|observed|stressed|says|adds)\b/i;
/* …or points back from its middle: "Zelenskiy said that because of that
   shift, Washington should abandon “soft steps”…" opened a card on which
   nothing had shifted. */
const POINTS_BACK_INSIDE = new RegExp(
  '\\b(?:because of|due to|after|following|despite|given|in light of|in view of|as a result of) (?:that|this|these|those) (?!year|week|month|season|time|morning|evening|weekend)[a-z]+'
  // …or set off by commas after the subject: "BJP national spokesperson
  // C.R. Kesavan, meanwhile, accused…" opened a card that had no "while".
  + '|,\\s+(?:meanwhile|however|too|in turn|for (?:his|her|its|their) part|on the other hand),'
  // …or answers something: "Israel rejected the UN findings…", "Myanmar’s
  // government has denied genocide…" each stood on a card that had made no
  // finding and no charge. And "…was then the first service to…".
  + '|\\b(?:denied|denies|rejected|rejects|dismissed|dismisses|refuted|refutes)\\s+(?:the\\s+|those\\s+|these\\s+|such\\s+)?(?:UN\\s+|report’s\\s+)?(?:findings|allegations?|claims?|charges?|accusations?|genocide|wrongdoing)\\b'
  + '|\\b(?:was|were)\\s+then\\s+the\\b', 'i');
export const leansOnTheLast = s => POINTS_BACK.test(String(s || '')) || SPEAKER_UNNAMED.test(String(s || ''))
  || POINTS_BACK_INSIDE.test(String(s || ''));
/* …and on a person in it, whom this sentence does not name. */
const leansOnAPerson = s => /^["“‘'(]?(?:He|She|They|His|Her|Hers|Their|Them)\b/.test(String(s || ''))
  || SPEAKER_UNNAMED.test(String(s || ''));

/* …or whom it names by one name only, after their words: "“Let him not
   politicise worship,” Tagore said." was the third line of a card that had
   not said who Tagore is. That is a second mention, and the first — where
   the report gave the name in full and said who he is — is not on the card
   unless the headline or a line above has the name in it. */
const SAYS = '(?:said|added|told|noted|stated|claimed|alleged|wrote|posted|tweeted|argued|warned|asked|explained|recalled|maintained|remarked|observed|stressed|says|adds'
  + '|reiterated|clarified|asserted|insisted|emphasised|emphasized|indicated|announced|confirmed|denied|admitted|acknowledged)';
/* (…with or without what he is between the name and the verb: "…so to
   speak,” Johnson, a Louisiana Republican, said." opened a card whose
   headline named no Johnson, 2026-12-09.) */
const BY_ONE_NAME = new RegExp('(?:[,?!.]["”’\']|["”’\'],)\\s+(?:(?:Mr|Ms|Mrs|Dr|Prof)\\.?\\s+)?([A-Z][a-z]+(?:-[A-Z][a-z]+)?)(?:,\\s+[^,“”"]{3,50},)?\\s+(?:also\\s+)?' + SAYS + '\\b');
/* The same at the head of a sentence: "Mandal reiterated that the RJD
   supported women's reservation…" was the third line of a card that had
   named no Mandal. Not everything capitalised there is a person — "Police
   said", "Officials said" are nobody's second mention. */
// At the head of the sentence, or of a clause in it ("On November 7, Pandey
// had announced that…"), and with or without a "had".
const OPENS_BY_ONE_NAME = new RegExp('(?:^|[,;]\\s+)([A-Z][a-z]+(?:-[A-Z][a-z]+)?)\\s+(?:had\\s+|has\\s+)?(?:also\\s+|further\\s+|later\\s+|then\\s+)?' + SAYS + '\\b');
const NOBODY_IN_PARTICULAR = new RegExp('^(?:' + [
  'He', 'She', 'They', 'It', 'We', 'I', 'Police', 'Officials', 'Authorities', 'Investigators', 'Prosecutors', 'Doctors',
  'Witnesses', 'Residents', 'Sources', 'Rescuers', 'Analysts', 'Experts', 'Scientists', 'Researchers', 'Organisers',
  'Organizers', 'Protesters', 'Protestors', 'Activists', 'Critics', 'Villagers', 'Locals', 'Relatives', 'Students',
  'Teachers', 'Farmers', 'Workers', 'Firefighters', 'Survivors', 'Soldiers', 'Rebels', 'Militants', 'Diplomats',
  'Economists', 'Traders', 'Investors', 'Lawyers', 'Parents', 'Families', 'Neighbours', 'Neighbors', 'Passengers',
  'Many', 'Some', 'Several', 'Most', 'Others', 'Both', 'Nobody', 'Everyone', 'Reports', 'Opposition', 'Government',
  // Nor is a country, or the capital that speaks for it.
  'India', 'Pakistan', 'China', 'Russia', 'Ukraine', 'Israel', 'Iran', 'Britain', 'France', 'Germany', 'Japan',
  'Bangladesh', 'Nepal', 'Canada', 'Australia', 'Washington', 'Moscow', 'Beijing', 'Delhi', 'Islamabad', 'Tehran',
  'Kyiv', 'London', 'Dhaka', 'Hamas', 'Hezbollah', 'Congress', 'Parliament',
].join('|') + ')$');
/* And wherever in a sentence a title stands in for the first name: "On
   Priyanka Gandhi Vadra, Mr. Kesavan said she…" and "Mr. Gandhi said this
   was the verdict of Ladakh's youth" were each to be a card's line, of a
   Kesavan and a Gandhi the card had not said one word about. A newspaper
   that writes "Mr." writes it on the second mention. */
const BY_TITLE_AND_NAME = new RegExp('\\b(?:Mr|Ms|Mrs|Dr|Prof)\\.?\\s+([A-Z][a-z]+(?:-[A-Z][a-z]+)?)\\s+(?:also\\s+|further\\s+|then\\s+)?' + SAYS + '\\b');
export function speakerByOneName(s) {
  const t = String(s || '');
  const who = BY_ONE_NAME.exec(t)?.[1] || OPENS_BY_ONE_NAME.exec(t)?.[1] || BY_TITLE_AND_NAME.exec(t)?.[1] || null;
  return who && !NOBODY_IN_PARTICULAR.test(who) ? who : null;
}
/* …and whichever verb follows, where the report has two people of that
   family name. "Mr. Mahanta was organiser of the North East India Festival"
   and "Four of them are facing murder charges, including Mr. Mahanta" were
   on a post (2026-12-08) whose only Mahanta was "Amritprava Mahanta" — one
   of "the other accused", and not the Mahanta the sentences are about. The
   report's first mention, "Shyamkanu Mahanta", was the headline in other
   words and so not on the card. A reader had every reason to take the one
   for the other, in a murder case. */
const TITLED = /\b(?:Mr|Ms|Mrs|Dr|Prof)\.?\s+([A-Z][a-z]+(?:-[A-Z][a-z]+)?)\b(?!\s+[A-Z][a-z])/g;
export const namedByTitle = s => [...String(s || '').matchAll(TITLED)].map(m => m[1]);
/* What stands before a family name and is not a first name: the word a
   sentence opened on, a title, an office. */
const NOT_A_FIRST_NAME = new Set(('The A An In On At By For To Of From With After Before When While But And Or As If Since Though'
  + ' Although However Meanwhile Later Earlier Then Both Also Yet So That This These Those It He She They We His Her Their Its'
  + ' Says Said According Under Over Against Like Unlike Even Only Now Today Yesterday Tomorrow Monday Tuesday Wednesday Thursday'
  + ' Friday Saturday Sunday January February March April May June July August September October November December'
  + ' Mr Ms Mrs Dr Prof Shri Smt Sir Lord Lady Dame Justice Judge Minister President Premier Chancellor Senator Governor Mayor'
  + ' Speaker Secretary General Gen Colonel Col Major Maj Captain Capt Commander Admiral Marshal Inspector Commissioner'
  + ' Superintendent Constable Officer Director Chairman Chairperson Chair Chief Leader King Queen Prince Princess Pope Bishop'
  + ' Father Sister Brother Advocate Counsel Coach Skipper Manager Singer Actor Actress Accused Late'
  // …or says whose side, or which of several, somebody is: "Former Modi aide".
  + ' Former Then Ex Senior Junior Veteran Young Younger Elder Rival Fellow Incumbent Outgoing Acting Interim Deputy Vice'
  + ' Republican Democrat Democratic Conservative Labour Congress Opposition Union State Home Finance Defence Defense Foreign').split(' '));
/* The family names a report gives to two people: "Shyamkanu Mahanta" and
   "Amritprava Mahanta". Not two when the report itself runs the first names
   together somewhere — "Himanta Biswa Sarma" and then "Himanta Sarma" is one
   man. */
export function sharedFamilyNames(paragraphs) {
  const text = (paragraphs || []).filter(Boolean).join(' \n ');
  const before = new Map();
  for (const m of text.matchAll(/\b([A-Z][a-z]+)[ \t]+(?=([A-Z][a-z]+(?:-[A-Z][a-z]+)?)\b)/g)) {
    if (NOT_A_FIRST_NAME.has(m[1])) continue;
    if (!before.has(m[2])) before.set(m[2], new Set());
    before.get(m[2]).add(m[1]);
  }
  const oneMan = (a, b) => before.get(a)?.has(b) || before.get(b)?.has(a);
  const out = new Set();
  for (const [family, firsts] of before) {
    const names = [...firsts];
    if (names.some((a, i) => names.slice(i + 1).some(b => !oneMan(a, b)))) out.add(family);
  }
  return out;
}
const namedOn = (who, texts) => texts.some(t => new RegExp('(^|[^A-Za-z])' + who + '([^a-z]|$)').test(String(t || '')));

const ENDS = /[.!?]["”’')\]]*$/;
/* How far down an article the card reads. The top of a report is the news;
   further down is background, and then other people's reactions. */
const LOOK = 5;
/* Where an article's text came as one run of words with no paragraph ends
   (lib/articletext.mjs says so), only its opening is certain to be free of
   a cross-head run into a sentence. */
const LOOK_UNCUT = 3;
/* And where nothing but the page's layout says the paragraphs are the
   article (the newsroom declared no text), not as far — and each sentence
   has to be on the story's own thread: it shares a word that matters with
   the headline, with the article's opening, or with a line already on the
   card. A teaser for another story at the foot of a page shares none. */
const LOOK_UNSURE = 4;
/* A newspaper's sentence runs longer than a feed's line. */
const BODY_MAX = 300;

const SMALL = new Set(('that this with from have been were will said would could should their there after before'
  + ' about which where when over into than they them also more most year years people last first what while'
  + ' against between because during under other some such only just very much many each every being does did'
  + ' told says made make take took week month today monday tuesday wednesday thursday friday saturday sunday').split(' '));
const threadWords = text => new Set(String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ')
  .filter(w => w.length > 3 && !SMALL.has(w)).map(w => w.replace(/(?:es|s|ed|ing)$/, '')));

/* The place an article's paragraph opens on: "NEW DELHI: ", "QUETTA,
   Pakistan: ". In a headline, capitals and a colon may be the subject
   ("RBI: rates held") and are left alone; at the head of a paragraph of an
   article they are where it was filed from. */
/* …and so is the same in ordinary letters, where it is a place a report is
   filed from: "New Delhi: India on Tuesday (December 8) reiterated…" was a
   card's line, dateline and all (2026-12-09). Only places — "Analysis: " or
   a speaker's name before a colon is not where anything was filed from. */
const FILED_FROM = '(?:New Delhi|Delhi|Mumbai|Kolkata|Chennai|Bengaluru|Bangalore|Hyderabad|Lucknow|Patna|Jaipur|Bhopal|Chandigarh|Srinagar|Jammu|Guwahati'
  + '|Ahmedabad|Pune|Thiruvananthapuram|Kochi|Bhubaneswar|Ranchi|Raipur|Dehradun|Shimla|Imphal|Islamabad|Lahore|Karachi|Dhaka|Kathmandu|Colombo|Kabul'
  + '|Washington|New York|United Nations|London|Paris|Berlin|Brussels|Geneva|Moscow|Kyiv|Beijing|Tokyo|Seoul|Singapore|Dubai|Tehran|Jerusalem|Cairo)';
const withoutBodyDateline = text => String(text || '')
  .replace(/^[A-Z][A-Z .'’-]{2,30}(?:,\s+[A-Z][A-Za-z .]{2,24})?\s*:\s+(?=["“'‘(]?[A-Z0-9])/, '')
  .replace(new RegExp('^' + FILED_FROM + '(?:,\\s+[A-Z][a-z]+\\.?\\s+\\d{1,2})?(?:\\s*\\((?:PTI|ANI|IANS|UNI|AP|AFP|Reuters)\\))?\\s*[:–—]\\s+(?=["“\'‘(]?[A-Z0-9])'), '');

/* The sentences of one paragraph that are not inside somebody's words.
 *
 * A quotation runs on for several sentences and its marks are only at the
 * two ends: “Bangladesh is now becoming a new centre. Pakistan’s back has
 * been broken, and Bangladesh has emerged as the new epicentre of terrorism
 * in this region. We will eliminate this centre soon,” the Chief Minister
 * told reporters. Cut into sentences, the first and last are visibly half a
 * quotation and were always refused. The one in the middle has no mark on
 * it at all — and on 2026-12-06 it was on a card, as a plain statement, in
 * the channel's own voice. It is a claim; it was somebody's; and nothing on
 * the card said so.
 *
 * So the marks are followed through the paragraph, and a sentence that
 * begins inside a quotation, or leaves one open, is not a sentence that can
 * be printed by itself: it is a break in the run, like a cross-head. A
 * sentence that opens and closes its own quotation is whole, and stays.
 */
export function outsideSpeech(sentences) {
  let open = false;
  return (sentences || []).map(s => {
    if (s === null) { open = false; return null; }
    const began = open;
    for (const ch of String(s)) {
      if (ch === '“') open = true;
      else if (ch === '”') open = false;
      else if (ch === '"') open = !open;
    }
    return began || open ? null : s;
  });
}

/* An article's sentences, top first, with a null wherever the run is
   broken: a paragraph that is not prose — a cross-head, a caption. */
function sentencesOfBody(body, further = 0) {
  const out = [];
  const look = further || (body?.whole === false ? LOOK_UNCUT : body?.sure === false ? LOOK_UNSURE : LOOK);
  for (const paragraph of body?.paragraphs || []) {
    if (out.filter(Boolean).length >= look) break;
    const text = withoutBodyDateline(withoutDateline(String(paragraph || '').trim()));
    if (!ENDS.test(text)) { out.push(null); continue; }
    for (const s of outsideSpeech(splitSentences(text))) out.push(s);
  }
  let n = 0;
  return out.filter(s => s === null || ++n <= look);
}

/* What an unsure article's sentences have to share a word with: the
   headline and the article's own opening paragraph. Null when the newsroom declared
   the text itself — then it is the article, and is not asked to prove it. */
function threadOf(body, headline) {
  if (body?.sure !== false) return null;
  const opening = (body.paragraphs || []).find(Boolean) || '';
  return threadWords(`${headline} ${opening}`);
}

const PRIVATE_LIFE = /\b(?:had|having|has|have)\s+an\s+(?:extramarital\s+)?affair\b|\bextramarital\b|\bmistress\b|\blove child\b|\bsex tape\b/i;

/* The one loop every source goes through. Reads sentences in the order they
   were written and puts on the card the ones that add to it — keeping track
   of whether the sentence before is on the card (or says what the card
   already says), because some sentences cannot be printed without it. */
function taking({ chosen, headline, avoid, most, room, earlier = [], twins = new Set() }) {
  const used = () => chosen.reduce((n, c) => n + c.length, 0);
  const same = (c, s) => c === s || overlap(c, s) > 0.6 || norm(c).includes(norm(s)) || norm(s).includes(norm(c));
  /* `again`: how much of a sentence can be on the card already before it is
     the card saying itself twice. An article's opening very often is its
     own standfirst in more words, and the headline in more words again —
     so for an article the bar is lower than for a feed's next sentence. */
  return (sentences, { limit = Infinity, max = 240, firstMax = max, thread = null,
                       again = 2, againHeadline = 2 } = {}) => {
    /* What the sentence before this one is to the card:
         PRINTED  it is the line just above where this one would go;
         SAID     the card says it already — the headline does, or a line;
         nothing  it is not on the card.
       A sentence that points back at a thing ("It also…", "The move…",
       "However…") can follow either. One that points back at a person
       ("He said…", "…, she added.") needs that person printed on the line
       above: a headline says what happened, and often not who said so. */
    const PRINTED = 2, SAID = 1;
    let before = 0, got = 0;
    for (const s of sentences) {
      if (chosen.length >= most || got >= limit) break;
      if (s === null) { before = 0; continue; }
      if (thread) {
        const on = new Set([...thread, ...chosen.flatMap(c => [...threadWords(c)])]);
        if (![...threadWords(s)].some(w => on.has(w))) { before = 0; continue; }
      }
      // Said already on a card before this one (`earlier`): it is not said
      // again, and it is not the line above either — a card is read alone.
      if (earlier.some(c => same(c, s) || overlap(c, s) >= again)) { before = SAID; continue; }
      // Said already — by a line that is on the card, or by the headline.
      const twin = chosen.findIndex(c => same(c, s) || overlap(c, s) >= again);
      if (twin >= 0) { before = twin === chosen.length - 1 ? PRINTED : SAID; continue; }
      if (sameThing(s, headline) || overlap(s, headline) >= againHeadline) { before = SAID; continue; }
      if (!standsOnACard(s, { max: chosen.length ? max : Math.min(max, firstMax) })
          || namesAnOutlet(s, avoid) || citesANewsroom(s)
          || disagrees(s, [headline, ...earlier, ...chosen])) { before = 0; continue; }
      /* And the first line on a card leans on nothing, whatever came before
         it in the article: "However, artists from abroad get no such
         restrictions." was a card's only line. */
      if (leansOnAPerson(s) ? before < PRINTED : leansOnTheLast(s) && (before < SAID || chosen.length === 0)) { before = 0; continue; }
      // Somebody's private life, where that is not what the headline is
      // about: "…following revelations that [a named man] had an affair
      // with…" was the second line of a card about an indictment of
      // somebody else (2026-12-09).
      if (PRIVATE_LIFE.test(s) && !PRIVATE_LIFE.test(headline)) { before = 0; continue; }
      const who = speakerByOneName(s);
      if (who && !namedOn(who, [headline, ...chosen])) { before = 0; continue; }
      // Which of the two, the card cannot say (sharedFamilyNames, above).
      // Asked only of a name a title stands before: that is certainly a
      // person, where a capital and "said" may be "Former Trump aide said".
      if (twins.size && namedByTitle(s).some(w => twins.has(w))) { before = 0; continue; }
      if (used() + s.length > room) { before = 0; continue; }
      chosen.push(s);
      got++;
      before = PRINTED;
    }
    return got;
  };
}

/* The lines of the second card.
 *
 *   texts     every summary the story's newsrooms published — raw, as the
 *             feeds gave them — from reports that are about this headline
 *   headline  the one on the first card
 *   first     the line the card already carries (lib/voice.mjs chose it)
 *   avoid     the newsrooms' names
 *   body      the article, read: { paragraphs, whole } (lib/articletext.mjs)
 *
 * Returns `first` and then up to two more. Always `first` first, unchanged:
 * this adds to the card and does not re-decide it.
 *
 * Where the rest come from, in order:
 *   1. the summary `first` came from — its next sentence follows it;
 *   2. the article, from the top, in the order it was written;
 *   3. failing an article, one sentence from another newsroom's summary.
 *
 * So a card carries at most two newsrooms' words, and whatever it takes from
 * one of them it takes in the order that newsroom wrote it. More than that
 * is the channel assembling an account of its own out of other people's
 * sentences, with nobody having written it in that order.
 */
export function detailsFor(texts, headline, { first = '', avoid = [], most = MOST_LINES, room = ROOM,
                                                 fromOthers = 1, body = null } = {}) {
  const chosen = first ? [first] : [];
  if (!first) return chosen;
  const take = taking({ chosen, headline, avoid, most, room, twins: sharedFamilyNames(body?.paragraphs) });
  const head = norm(first).slice(0, 40);
  const itsOwn = t => norm(withoutDateline(plainText(t))).includes(head);
  const summaries = [...new Set((texts || []).map(t => String(t || '')).filter(Boolean))];
  // A feed's summary is a paragraph too, and a quotation in it is as long.
  const sentences = t => outsideSpeech(splitSentences(withoutDateline(plainText(t))));

  for (const text of summaries.filter(itsOwn)) take(sentences(text));
  const fromArticle = body ? take(sentencesOfBody(body), { max: BODY_MAX, thread: threadOf(body, headline), again: 0.5, againHeadline: 0.6 }) : 0;
  if (!fromArticle) {
    let borrowed = 0;
    for (const text of summaries.filter(t => !itsOwn(t)).sort((a, b) => b.length - a.length)) {
      if (borrowed >= fromOthers) break;
      borrowed += take(sentences(text), { limit: fromOthers - borrowed });
    }
  }
  return chosen;
}

/* A second card for a story whose feeds gave it none: the article's own
   opening, past the sentence that only says the headline again. The first
   of these is held to what a first line always was — short enough to be
   read as one. Returns [] when the article has nothing to add. */
export function fromTheArticle(body, headline, { avoid = [], most = MOST_LINES, room = ROOM } = {}) {
  const chosen = [];
  if (!body?.paragraphs?.length) return chosen;
  taking({ chosen, headline, avoid, most, room, twins: sharedFamilyNames(body.paragraphs) })(sentencesOfBody(body),
    { max: BODY_MAX, firstMax: 240, thread: threadOf(body, headline), again: 0.5, againHeadline: 0.6 });
  return chosen;
}
const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* ── More, when the owner asks for it ─────────────────────────────
 *
 * A post says two things: the headline, and up to three sentences under
 * it. For most stories that is the post. For some the owner wants the
 * reader to have more of it — and the article has more.
 *
 * So, asked, a card is added after the second: the next sentences of the
 * same article, further down than the second card looked, by the same
 * rules and through the same loop — nothing an outlet did not publish,
 * nothing that names one, nothing that leans on a sentence the card does
 * not carry. A card is read alone (it is sent on alone), so its first line
 * leans on nothing, however the article ran.
 *
 * From an article the newsroom itself declared the text of — or, where
 * the paragraphs were found by the page's layout alone, from the run of
 * prose at the top of the article (lib/articletext.mjs stops it at the
 * first cross-head), and then only sentences on the story's own thread:
 * each shares a word that matters with the headline, the article's
 * opening, or a line the post already carries. Three of the newsrooms most
 * of the world desk is read from declare no text, and "more of every
 * story" that left the world out was half an answer. Not from text that
 * came as one unbroken run: a cross-head run into a sentence cannot be
 * seen from here.
 *
 *   printed   every line the post's cards already carry
 * Returns the new card's lines, or [] when the article has no more to give.
 */
export const LOOK_FURTHER = 18;
export const LOOK_FURTHER_UNSURE = 12;
export function moreFromTheArticle(body, headline, { printed = [], avoid = [], most = MOST_LINES, room = ROOM } = {}) {
  const chosen = [];
  if (!body?.paragraphs?.length || body.whole === false) return chosen;
  const earlier = (printed || []).map(l => String(l || '').trim()).filter(Boolean);
  const unsure = body.sure === false;
  // An unsure page is read less far, and only along the thread.
  const thread = unsure ? new Set([...threadOf(body, headline), ...earlier.flatMap(l => [...threadWords(l)])]) : null;
  taking({ chosen, headline, avoid, most, room, earlier, twins: sharedFamilyNames(body.paragraphs) })(sentencesOfBody(body, unsure ? LOOK_FURTHER_UNSURE : LOOK_FURTHER),
    { max: BODY_MAX, again: 0.5, againHeadline: 0.6, thread });
  return chosen;
}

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
const FIGURE = /(?:₹\s?|Rs\.?\s?|US\$\s?|\$\s?|£\s?|€\s?)?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?(?:\s?%|(?:m|bn|tn|k)\b|\s(?:per cent|percent|crore|lakh|million|billion|trillion|bps|basis points)\b)?/g;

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
      // Half of a time of day: "15:00" is not a 15 and a 00.
      if (/^:\d/.test(text.slice(at + f[0].length)) || /\d:$/.test(text.slice(0, at))) continue;
      add(raw);
    }
  }
  return out.slice(0, most);
}
