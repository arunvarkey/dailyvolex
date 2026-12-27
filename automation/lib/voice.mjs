/* What the reel says out loud.
 *
 * A reel of still cards crossfading is a slideshow. A voice reading the news
 * over footage is a bulletin, and that is the difference the owner asked for.
 *
 * The rule that does not bend here either: every spoken word was published by
 * an outlet. The script is the headline, then the outlet's own opening
 * sentence from the feed summary, then who reported it. Nothing is written to
 * join them up, nothing is characterised, and nothing is explained in words
 * this channel invented — a synthetic voice saying something no newsroom said
 * is the same invention as printing it, and harder to catch because it is
 * gone in a second.
 *
 * Splitting the script from the speaking is deliberate: what gets said is
 * checkable in a test, and only the saying needs a binary.
 */

import { endsDangling } from './headline.mjs';

/* Feed summaries arrive as HTML with the outlet's own furniture in them. */
export function plainText(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&#x27;/gi, "'")
    .replace(/&hellip;/g, '…').replace(/&[a-z]+;/gi, ' ')
    // A feed that escaped its text twice hands over \" for a quotation
    // mark, and a card printed it: warned of \"some difficult times ahead\".
    // A backslash before a quotation mark is never the newsroom's.
    .replace(/\\+(["'“”‘’])/g, '$1')
    // Characters with no width, which an agency scatters through its text to
    // mark it. Nobody typed them and no reader sees them; a card's line
    // breaks did.
    .replace(/[\u00ad\u200b-\u200f\u2060-\u2064\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/* The first whole sentence, and only if it is one.
 *
 * A feed summary is often a teaser that trails off, or the first clause of
 * the standfirst, or the headline again. A half sentence read aloud sounds
 * like a fault, so anything that does not end in a full stop is left out
 * rather than tidied into sounding finished. */
/* Words a full stop follows without ending anything. */
const ABBREVIATIONS = new Set(('mr mrs ms dr prof sen rep gen col lt capt sgt st rs no nos vs jr sr inc ltd co corp'
  + ' govt dept hon shri smt adv retd maj cmdr justice u.s u.k u.n e.g i.e a.m p.m').split(' '));

const MONTHS = new Set('jan feb mar apr jun jul aug sep sept oct nov dec'.split(' '));

/* The whole sentences of a piece of plain text, in order.
 *
 * A sentence ends at a full stop that is followed by a space and a capital
 * — unless the word before the stop is an initial ("M.M. Sundresh",
 * "S. Jaishankar") or a title ("Dr. Rao"). The first version of this cut at
 * the first full stop with a space after it, and the line it put on a card
 * for a report about a court read "…comprising Justices M.M." and stopped.
 *
 * What is left at the end with no full stop on it is not a sentence — it is
 * where a feed cut the text off — and is not returned.
 */
export function splitSentences(text) {
  const t = String(text || '').trim();
  if (!t) return [];
  const out = [];
  let from = 0;
  const boundary = /([.!?])(["”’')\]]*)\s+(?=["“‘'(]?[A-Z0-9])/g;
  let m;
  while ((m = boundary.exec(t))) {
    const before = t.slice(from, m.index).split(/\s+/).pop() || '';
    // (The word, and not what a dash has joined it to: "…across all
    // models—U.S. AI labs went from…" was cut at "U.S." on 2026-12-09, and
    // each half went onto a card.)
    const word = before.replace(/^.*[—–/]/, '').replace(/^[("“‘']+/, '').toLowerCase();
    // An initial, a run of them, or a title: the sentence goes on.
    if (m[1] === '.' && (/^[a-z]$/.test(word) || /^(?:[a-z]\.)+[a-z]$/.test(word) || ABBREVIATIONS.has(word))) continue;
    // A month, shortened, before its day: "…a year earlier, on Dec. 7, 2025"
    // was cut at "on Dec." and went onto a card like that.
    if (m[1] === '.' && MONTHS.has(word) && /^\d/.test(t.slice(boundary.lastIndex))) continue;
    out.push(t.slice(from, m.index + 1 + m[2].length).trim());
    from = boundary.lastIndex;
  }
  const rest = t.slice(from).trim();
  if (/[.!?]["”’')\]]*$/.test(rest)) out.push(rest);
  return out;
}

export function firstSentence(text, { min = 40, max = 240 } = {}) {
  const t = plainText(text);
  if (!t) return '';
  // The first sentence — with the next one too if it is only a few words:
  // "He is out." is not something to set on a card by itself.
  let s = '';
  for (const part of splitSentences(t)) {
    s = s ? `${s} ${part}` : part;
    if (s.length >= 20) break;
  }
  if (!s || s.length < 20) return '';
  if (s.length < min || s.length > max) return '';
  // A sentence ending in an ellipsis is a teaser, not a sentence.
  if (/[…]$|\.\.\.$/.test(s)) return '';
  return s;
}

/* The line a CARD can carry, which is a slightly different thing.
 *
 * A newspaper standfirst is a sentence with no full stop:
 *
 *     ‘Unrest’ in Bangladesh is linked to developments that are “internal”
 *     to that country, says MEA spokesperson Randhir Jaiswal
 *
 * firstSentence refuses that, rightly for a voice — a line with no ending
 * read aloud sounds like a fault. On a card it is exactly how the outlet set
 * it. Refusing it there meant that the stories which DID carry a real
 * standfirst got a second card with nothing on it but the photograph again.
 *
 * What is still refused is a line the feed cut off: one that trails into an
 * ellipsis, stops on punctuation that promises more, or ends on a word that
 * cannot end anything. A feed that truncates mid-word with no mark at all
 * cannot be told apart from here, which is why the unterminated case is held
 * to a shorter length than a feed's cut-off point tends to be. */
/* A line a feed cut off in the middle of a word, with no mark to say so.
 *
 * On its own it cannot be told from a line that ends without a full stop —
 * which is how a newspaper sets a standfirst. Beside the headline it can:
 * the feed stopped in the middle of a word the headline has whole. On
 * 2026-12-15 three second cards were cut so: "…against Congress leader
 * Mallika" under "…Mallikarjun Kharge…", "…a Public Interest Litigation
 * challengi" under "Plea Challenging…", and "…refused to interfere with an
 * o". Of 1,341 lines in the record, these were all it found.
 *
 * The last word is a letter that is not a word ("o"), or the start of a
 * longer word in the headline — unless what the headline adds is only an
 * ending ("India" under "Indian", "protest" under "protesters"), which makes
 * it a whole word of its own. */
const WHOLE_BUT_FOR = /^(?:s|es|ed|d|er|ers|n|an|ian|ns|ly|al|ic|ing|ings|ism|ist|ists)$/;
export function cutMidWord(line, headline = '') {
  const t = String(line || '').trim();
  if (!t || /[.!?…"”’'):;\]]$/.test(t)) return false;
  const last = (t.split(/\s+/).pop() || '').replace(/[^A-Za-z]/g, '');
  if (!last) return false;
  if (last.length === 1) return !/^[aAI]$/.test(last);
  const l = last.toLowerCase();
  if (l.length < 3) return false;
  const words = String(headline || '').split(/[^A-Za-z]+/).filter(Boolean).map(w => w.toLowerCase());
  if (words.includes(l)) return false;
  return words.some(w => w.length > l.length && w.startsWith(l) && !WHOLE_BUT_FOR.test(w.slice(l.length)));
}

const LEANS_AS_A_FIRST_LINE = /^(?:["“‘'(]?\S+\s+){1,5}(?:also\b|(?:added|adds)(?:\s+that\b|,))/;
export function standfirst(text, { min = 40, max = 240, headline = '' } = {}) {
  // Cut off in the middle of a word the headline has whole (cutMidWord).
  if (headline && cutMidWord(plainText(text), headline)) return '';
  /* A standfirst that opens "It underscored…" is leaning on the headline
     above it — its own newsroom's, which is not always the one on the card.
     "It underscored the uncertainty among military leaders…" was the whole
     of a second card on 2026-12-10, under another newsroom's headline that
     never said what "it" was. */
  if (/^["“‘'(]?(?:It|This|That|These|Those)\s+(?:also\s+)?(?:underscored|underlined|highlighted|showed|shows|reflected|reflects|illustrated|suggested|suggests|marked|marks|followed|follows|came|comes|means|meant)\b/.test(plainText(text))) return '';
  /* …and so is one that says somebody "also" did a thing, or "added" it:
     the sentence it adds to was left in the article. "The obituaries also
     revealed that six people were killed…" opened a second card on
     2026-12-10 that had not yet said there were obituaries, and "The
     framework added that the relationship…" another. Five first lines in
     275 opened so, and every one of the five leaned. */
  if (LEANS_AS_A_FIRST_LINE.test(plainText(text))) return '';
  const whole = firstSentence(text, { min, max });
  if (whole) return whole;
  const t = plainText(text);
  if (!t || t.length < min || t.length > Math.min(max, 200)) return '';
  if (/[.!?…:;,–—-]$/.test(t)) return '';     // a teaser, or cut at a join
  if (/[.!?]\s/.test(t)) return '';           // more than one thought; not a standfirst
  if (endsDangling(t)) return '';
  // Cut off in the middle of naming somebody: "…and Innovation: Dr" went onto
  // a card. A title is not a word a line can end on.
  if (/\b(dr|mr|mrs|ms|prof|sen|rep|gen|col|lt|capt|sgt|justice|hon|st|shri|smt)\.?$/i.test(t)) return '';
  return t;
}

/* A wire service's own label for the KIND of item this is, set in capitals
   at the front: "VIEW India raises policy rate…", "FACTBOX-…", "UPDATE 2-…".
   It is addressed to subscribers' terminals. On a card it reads as a typo. */
export function hasWireSlug(title) {
  return /^(INSTANT VIEW|VIEW|FACTBOX|EXPLAINER|ANALYSIS|WRAPUP|UPDATE|RPT|REFILE|CORRECTED|TIMELINE|BREAKINGVIEWS|COLUMN|GRAPHIC|TAKE FIVE|LIVE MARKETS)\b[\s:\-–—0-9]/.test(String(title || '').trim());
}

/* A company's own announcement, carried for a fee: the service that was
 * paid signs the first line. "…complete and balanced pet nutrition in
 * IndiaHyderabad, Telangana, India (NewsVoir)" was a card on 2026-12-09,
 * under "Mars Reaffirms Long-Term Commitment to the state…", graded
 * significant. Read off the article once it has been opened
 * (shortlist.mjs): the headline alone did not say so.
 */
const PAID_WIRE = /\((?:NewsVoir|PRNewswire|PR Newswire|Business ?Wire(?: India)?|PNN|SRV|VMPL|GPRC|ATK|NewsReach|HT Syndication|Globe ?Newswire|ANI[- ]PR|PTI[- ]PR)\)|\b(?:NewsVoir|PRNewswire|Business Wire India)\b/;
export function isPaidRelease(text) {
  return PAID_WIRE.test(String(text || ''));
}
export function aPaidRelease(article) {
  if (!article) return false;
  return isPaidRelease(article.description) || (article.paragraphs || []).slice(0, 4).some(isPaidRelease);
}

/* The best line any outlet in the cluster published about the story.
 *
 * A story is several newsrooms' reports of one event, and the summary used
 * to be taken from whichever item's wording won the headline. That is very
 * often the aggregator's, whose "description" is the headline again with the
 * outlet's name after it — so most stories had no second line at all, while
 * a real standfirst sat two items along in the same cluster.
 *
 * `avoid` is the outlets' own names. "…, he told Reuters" is a fine sentence
 * and would put a newsroom's name on a published card, which this channel
 * does not do; another outlet's line without one is preferred to it.
 *
 * The longest wins: of two lines that both pass, the one that says more. */
/* Does this line name one of these newsrooms?
 *
 * A feed calls it "BBC News"; a reporter writes "told the BBC". "The
 * Guardian" becomes "the Guardian understands". So each name is also tried
 * without its article and without the word that says what kind of thing it
 * is — and matched as whole words, or "Mint" would refuse every sentence
 * about a government minting coins and "Open Magazine" every door that
 * opened. Where the short form is an ordinary word ("The Hindu" → "Hindu")
 * this will sometimes pass over a line it need not have. That is the right
 * way round: the cost is a second card that says a little less. */
export function namesAnOutlet(line, names = []) {
  const text = String(line || '');
  for (const raw of names) {
    const full = String(raw || '').trim().toLowerCase();
    if (full.length < 3) continue;
    const bare = full.replace(/^the\s+/, '');
    const short = bare.replace(/\s+(news|online|tv|live|digital)$/, '');
    // …and run together, as it is in the outlet's address: "straitstimes".
    const joined = bare.replace(/[^a-z0-9]+/g, '');
    for (const form of new Set([full, bare, short, ...(joined.length >= 6 ? [joined] : [])])) {
      if (form.length < 3) continue;
      const re = new RegExp(`(^|[^a-z0-9])${form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i');
      if (re.test(text)) return true;
    }
  }
  return false;
}

/* Does this line cite a newsroom by name — "…, Xinhua reported", "according
 * to Reuters"?
 *
 * namesAnOutlet above is asked about the outlets that carried THIS story.
 * A sentence can name one that did not: a paper quoting a wire agency names
 * the agency, and that is still another newsroom's name on a published card,
 * which is the thing the owner asked not to see. So this is a list — the
 * agencies and the broadcasters that get quoted — matched as written, capital
 * letters and all, and as whole words: "Dawn" the paper is not on it, because
 * a day also has one, and nor is anything else that is an ordinary word.
 *
 * A line that is refused costs a card its second sentence. That is the right
 * way round. */
const CITED = ['Xinhua', 'Reuters', 'AFP', 'Agence France-Presse', 'Associated Press',
  // Not "PTI": it is also a party in Pakistan, and in the news more often.
  'Press Trust of India', 'ANI', 'IANS', 'Bloomberg', 'BBC', 'CNN', 'CNBC', 'NDTV', 'Al Jazeera',
  'TASS', 'Kyodo', 'Yonhap', 'CGTN', 'Global Times', 'Anadolu', 'Deutsche Welle', 'NPR',
  'NBC News', 'ABC News', 'CBS News', 'Fox News', 'Sky News', 'New York Times', 'Washington Post',
  'Wall Street Journal', 'Financial Times', 'The Guardian', 'The Hindu', 'Indian Express',
  'Hindustan Times', 'Times of India', 'India Today', 'Politico', 'Axios', 'Geo News',
  // Named in the second and third paragraphs of articles, which nothing read
  // until 2026-12-05: a paper's own group ("Network18"), and whoever it
  // took the story from.
  'Network18', 'News18', 'CNBC-TV18', 'Moneycontrol', 'Firstpost', 'Times Now', 'Aaj Tak', 'Zee News', 'WION',
  'ThePrint', 'Deccan Herald', 'Economic Times', 'Business Standard', 'Livemint', 'Republic TV',
  'Straits Times', 'Channel NewsAsia', 'South China Morning Post', 'SCMP', 'France 24', 'NHK', 'Nikkei',
  'Haaretz', 'Times of Israel', 'Jerusalem Post', 'Kyiv Independent', 'Interfax', 'RIA Novosti', 'IRNA',
  'Tasnim', 'Press TV', 'Al Arabiya', 'Arab News', 'Gulf News', 'Khaleej Times', 'The Telegraph',
  'The Independent', 'Daily Mail', 'MSNBC', 'USA Today', 'Los Angeles Times', 'The Economist', 'Der Spiegel',
  'Le Monde', 'Semafor', 'The Atlantic', 'ProPublica',
  // The trade press an article is retold from: "Microsoft told ARSTechnica
  // that the company expects suppliers…" was on an extra card, 2026-12-10.
  'Ars Technica', 'ArsTechnica', 'ARSTechnica', 'The Verge', 'TechCrunch', 'Engadget', '404 Media',
  'Business Insider', 'Gizmodo', 'ZDNet', 'CNET', 'The Hollywood Reporter', 'ESPNcricinfo', 'Cricbuzz', 'TMZ',
  // A newspaper's initials are its name: "…confirmed the development to HT."
  'HT', 'TOI', 'TNIE', 'TOISA',
  // …and abroad: "told FT that divers had observed oil pollution" was on a card of 27 December 2026.
  'FT', 'WSJ', 'NYT', 'WaPo'];
const CITED_RE = new RegExp(`(^|[^A-Za-z0-9])(${CITED
  .map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})([^A-Za-z0-9]|$)`);
/* The agencies whose names are also something else — PTI is a party in
   Pakistan, AP a state in India — are refused only where the sentence uses
   one as a source: "told PTI", "PTI reported", "news agency PTI", "(AP)".
   An article quotes its wire in the second paragraph more often than not,
   and until articles were read there was no second paragraph to quote it. */
const ALSO_A_WORD = '(?:PTI|AP|UNI|Wired|Forbes|Fortune|Variety|Deadline|Mint|The Athletic|The Information)';
const CITED_AS_A_SOURCE = new RegExp(
  /* ("According to PTI, Sharma said in a statement…" was a card's third
     line on 2026-12-09: the words were here, in small letters, and a
     sentence opens on a capital.) */
  `\\b(?:told|tells|informed|quoted by|cited by|reported by|[Aa]ccording to|[Cc]iting|news agency|wire service)\\s+(?:the\\s+)?(?:news agency\\s+)?${ALSO_A_WORD}\\b`
  + `|\\b${ALSO_A_WORD}\\s+(?:reported|reports|quoted|said|says|news|videos?|photo|file)\\b`
  + `|\\(${ALSO_A_WORD}\\)`);
/* A newsroom that is on no list, cited by what it is: "…, daily Aftenposten
   reported", "the newspaper Le Monde said", "broadcaster NRK reported". */
const CITED_BY_KIND = new RegExp('\\b(?:daily|newspaper|broadcaster|news agency|news site|news website|news outlet|news channel|news portal|magazine|weekly|tabloid)\\s+'
  + '(?:the\\s+)?[A-Z][\\w’\'-]+(?:\\s+[A-Z][\\w’\'-]+){0,2}\\s+(?:reported|reports|said|says|quoted|cited|wrote|claimed)\\b'
  + '|\\b(?:reported|said|according to|told|quoted by)\\s+(?:the\\s+)?(?:\\w+\\s+)?(?:daily|newspaper|broadcaster|magazine|weekly|tabloid|news (?:agency|site|website|outlet|channel|portal))\\s+[A-Z]'
  // …or whom somebody was interviewed by: "Zelensky, interviewed by the
  // Finnish newspaper Helsingin Sanomat, also said…" was on a card.
  + '|\\b(?:interviewed by|interview with|speaking to|spoke to|speaking with)\\s+(?:the\\s+)?(?:\\w+\\s+){0,2}(?:newspaper|daily|magazine|weekly|broadcaster|tabloid|news (?:agency|site|website|outlet|channel|portal))\\s+[A-Z]'
  // …or the other way about: "told the Telegraph newspaper that…".
  + '|\\b(?:told|tells|according to|quoted by|cited by|reported by|interview with)\\s+(?:the\\s+)?[A-Z][\\w’\'-]+(?:\\s+[A-Z][\\w’\'-]+)?\\s+(?:newspaper|daily|magazine|weekly|broadcaster|news agency|news site|news website|news channel|tabloid)\\b');
/* …or by the kind of name only a newsroom has. The card after the second
   reads further down an article, to where a newsroom says whom it read:
   "according to the Taipei Times", "Taiwan News reported", "the Houston
   Chronicle reported", "Bar and Bench quoted Dhond as saying" were all on
   cards on 2026-12-07. A name that ends as a newspaper's does, beside a
   word of telling; or anybody at all who "quoted … as saying". */
const PAPER = '(?:Times|Post|News|Herald|Tribune|Chronicle|Journal|Express|Gazette|Mirror|Telegraph|Guardian|Observer|Standard|Review|Dispatch|Globe|Mail|Bulletin|Courier|Sentinel|Inquirer|Examiner|Daily|Weekly|Press|Wire|Shimbun|Zeitung)';
const NAMED = `(?:the\\s+)?(?:[A-Z][\\w’'&-]+\\s+){1,3}${PAPER}`;
const ON_AIR = '(?:NBC|CNN|ABC|CBS|MSNBC|CNBC|Fox|Sky|NPR|PBS|BBC|ITV|Al Jazeera|Reuters|AFP|AP|Bloomberg|Axios|Politico|Semafor|ANI|PTI|IANS|NDTV|Kyodo|Yonhap|Xinhua|TASS)(?:\\s+News)?';
const CITED_BY_ITS_NAME = new RegExp(
  `\\b(?:[Aa]ccording to|told|tells|reported by|quoted by|cited by|[Cc]iting|interview with|report (?:in|by))\\s+${NAMED}\\b`
  + `|\\b${NAMED}\\s+(?:reported|reports|quoted|said|wrote|cited)\\b`
  + '|\\bquoted\\s+(?:\\S+\\s+){1,4}as saying\\b'
  // "…, the Houston Chronicle reported." — whoever it is, it is telling.
  + '|,\\s+(?:the\\s+)?(?:[A-Z][\\w’\'&-]+\\s+){1,3}reported\\s*\\.?\\s*$'
  /* …or a broadcaster or a wire by the letters it goes by: "…payroll for US
     diplomats and employees, NBC said." was on a card on 2026-12-08, under
     a headline that ended ": NBC News". */
  + `|\\b${ON_AIR}\\s+(?:said|says|reported|reports|quoted|cited|wrote|learned|has learned|has reported)\\b`
  + `|\\b(?:[Aa]ccording to|told|tells|[Cc]iting|cited by|reported by|quoted by|interview with)\\s+(?:the\\s+)?${ON_AIR}\\b`
  + `|[:,–—-]\\s*${ON_AIR}(?:\\s+reports?)?\\s*$`);
/* …or by no name at all: "DataOne plans to switch from gas generators to
   fuel cells…, per the news outlet." closed an extra card on 2026-12-10.
   Whichever outlet it was, the line is somebody else's reporting retold.
   (Not "told the agency", which is as often the police; and not "The
   broadcaster said it would appeal", where the broadcaster is the story.) */
const CITED_AS_THE_OUTLET = new RegExp(
  '\\b(?:per|as per|[Aa]ccording to|told|quoted by|cited by|reported by)\\s+the\\s+(?:news\\s+)?(?:outlet|publication|portal|daily|newspaper|magazine|broadcaster)\\b'
  + '|\\b[Tt]he\\s+(?:news\\s+)?(?:outlet|publication|newspaper|daily|magazine|broadcaster)\\s+(?:reported|reports|quoted)\\b');
export function citesANewsroom(line) {
  const text = String(line || '');
  return CITED_RE.test(text) || CITED_AS_A_SOURCE.test(text) || CITED_BY_KIND.test(text) || CITED_BY_ITS_NAME.test(text)
    || CITED_AS_THE_OUTLET.test(text);
}

export function standfirstFor(candidates, headline, { avoid = [], statements = false } = {}) {
  let best = '';
  for (const c of candidates || []) {
    const line = standfirst(c);
    if (!line) continue;
    // A question is a hook, and the second card is where the hook pays off.
    if (statements && /\?\s*$/.test(line)) continue;
    if (statements && hasWireSlug(line)) continue;
    /* A second headline has to ADD something, and the bar is higher for it
       than for a standfirst. A standfirst was written to follow its headline;
       another newsroom's headline was written to replace it, so it is mostly
       the same words. "India moving beyond ‘assembling nation’ tag, emerging
       as global manufacturing hub" was followed on its second card by "India
       no longer an 'Assembling Nation'; Emerging as a Global Manufacturing
       Hub…" — the first card again, in a different order. */
    if (statements && overlap(line, headline) > 0.5) continue;
    if (sameThing(line, headline)) continue;
    if (namesAnOutlet(line, avoid)) continue;
    if (line.length > best.length) best = line;
  }
  return best || null;
}

/* Read as a presenter would: the outlets separated by "and" rather than by a
   middle dot, which a speech engine reads as nothing at all. */
export function sourceLine(source) {
  const names = String(source || '').split('·').map(s => s.trim()).filter(Boolean);
  if (!names.length) return '';
  if (names.length === 1) return `Reported by ${names[0]}.`;
  return `Reported by ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}.`;
}

/* The whole script, in the order it is spoken. */
export function scriptFor(story, { handle = 'Daily Volex' } = {}) {
  const headline = String(story?.display || story?.headline || '').trim();
  if (!headline) return { lines: [], text: '' };

  const lines = [`${handle}.`, headline.replace(/\s*[—–-]\s*$/, '') + '.'];

  // The outlet's own sentence, if it published one worth reading.
  const detail = firstSentence(story?.summary);
  // Not when it merely repeats the headline back — a voice saying the same
  // thing twice sounds broken.
  if (detail && !sameThing(detail, headline)) lines.push(detail);

  const credit = sourceLine(story?.source);
  if (credit) lines.push(credit);

  return { lines, text: lines.join(' ') };
}

/* How much of the shorter line's substance is in the other one, 0 to 1. */
export function overlap(a, b) {
  const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  const A = new Set(norm(a).split(' ').filter(w => w.length > 3));
  const B = new Set(norm(b).split(' ').filter(w => w.length > 3));
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared / Math.min(A.size, B.size);
}

/* Two strings saying the same thing, for the purpose of not saying it twice. */
export function sameThing(a, b) {
  return overlap(a, b) > 0.7;
}

/* Roughly how long the script takes to read, for pacing the pictures to it.
   A news read is about 165 words a minute. */
export function spokenSeconds(text, { wordsPerMinute = 165 } = {}) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  if (!words) return 0;
  return Math.round((words / wordsPerMinute) * 60 * 10) / 10;
}

/* The argv for a speech engine. Two are supported and they are not equal:
   piper is a neural voice and sounds like one, espeak-ng is offline,
   instant, and sounds like a screen reader from 1995. espeak is the
   fallback so that a reel still speaks when the model cannot be fetched. */
export function speakArgs(engine, { text, out, model, voice = 'en-gb', rate = 150 }) {
  if (engine === 'piper') {
    if (!model) throw new Error('piper needs a voice model');
    return { cmd: 'piper', args: ['-m', model, '-f', out], stdin: text };
  }
  return { cmd: 'espeak-ng',
           args: ['-v', voice, '-s', String(rate), '-w', out, text],
           stdin: null };
}
