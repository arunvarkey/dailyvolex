/* Turning a news title into a headline that fits the Breaking layout.
 *
 * Rules only, no AI: this runs free and offline, and the result is reviewed
 * before anything is posted. The one firm rule is that it only ever REMOVES
 * from what the outlet wrote — it never adds a word, never sharpens a claim,
 * and never turns a hedge into a fact. A shortener that editorialises is how
 * an automated news account ends up asserting something nobody reported.
 */

/* How long a headline may be before anything is taken out of it.
 *
 * This was 90, "comfortable for three lines in the Breaking layout" — the dark
 * one, which set type at a fixed size. The paper cards size the headline to
 * the space it has, and a 142-character headline was rendered on both forms
 * of the card and fits with room to spare. So for months this was removing
 * words that never needed removing, and removal is not free: "wage growth
 * continued to slow" lost its last two words to this number and went into an
 * approval issue saying wage growth continued.
 *
 * The right amount of shortening is none. This is the length past which the
 * card genuinely cannot hold it. */
const MAX = 140;

import { hasNewsVerb } from './verbs.mjs';
import { losesAttribution } from './narrative.mjs';

/* Outlet furniture that carries no information. */
const TRAILING_SOURCE = /\s*[|–—-]\s*(reuters|bloomberg|cnbc|coindesk|cointelegraph|decrypt|the block|economic times|moneycontrol|mint|livemint|business standard|ndtv profit|et now|the hindu|times of india|investing\.com|cryptoticker|yahoo finance|bbc news|al jazeera|ndtv)\s*$/i;

/* Some outlets append their own byline: "… today? By Investing.com".
 *
 * Only after the headline has ended — a full stop, a question mark, a dash
 * — and only a name: one to three capitalised words. It used to be any
 * "By" and thirty characters, and "Who Is Neal Katyal, Indian-Origin Lawyer
 * Roped In By Nvidia To Defend Jensen Huang" was offered as "…Lawyer Roped
 * In": the end of the sentence, taken for its author. */
const TRAILING_BYLINE = /(?<=[?!.:|–—-])\s+[Bb]y\s+[A-Z][\w.&'’-]*(?:\s+[A-Z][\w.&'’-]*){0,2}\s*$/;

/* Furniture that carries no information and can go.
 *
 * "Opinion" and "Analysis" are deliberately NOT here. Stripping them turned
 * an op-ed into something that read like reporting — the label is the most
 * important word in the headline, not noise. Those pieces are refused in
 * select.mjs instead. */
const PREFIXES = [
  /^(breaking|exclusive|just in|update|live|watch|explained)\s*[:–—-]\s*/i,
];

/* A desk label the outlet pinned to the front with a colon or a dash rather
 * than a pipe. Both of these went out on a card with the furniture still
 * attached:
 *     "India news: India-US trade deal 'pretty close,' says Trump"
 *     "Business - French bond yields hit 24-year high after unrest"
 *
 * A function rather than one more regex in the list above, for the same
 * reason the pipe rule is one: the capital-letter test has to be case
 * SENSITIVE while the label itself is matched case-insensitively, and a
 * single /i regex cannot do both. The first version was one regex, and the /i
 * quietly defeated the guard — it turned "Health - care costs have risen
 * every year since 2019" into "care costs have risen every year since 2019",
 * a sentence no newsroom published.
 */
const DESKS = /^(india|world|business|tech(nology)?|science|health|sports?|markets?|top)(\s+news)?(\s*:\s*|\s+[–—-]\s+)/i;

function stripLeadingDesk(t) {
  const m = t.match(DESKS);
  if (!m) return t;
  const rest = t.slice(m[0].length);
  // Long enough to be the story rather than the other half of it, and opening
  // the way a headline opens.
  if (rest.length < 24) return t;
  if (!/^['"“‘]?[A-Z0-9]/.test(rest)) return t;
  return rest;
}

/* A section label the outlet pinned to the front of its own headline:
   "Bitcoin News | Strategy Bought $22 Million of Bitcoin Last Week". It is
   furniture from their page, not part of what they reported, and it went out
   on a card.
 *
 * The first attempt at this was a loose regex, and it turned "Sensex falls
 * 900 points | markets update" into "markets update" — it threw away the
 * headline and kept the furniture. So the test is narrow and spelled out: a
 * label is two or three words, carries no digits, and is much shorter than
 * what follows it. Anything else keeps its pipe. */
function stripLeadingSection(t) {
  const i = t.indexOf('|');
  if (i < 0) return t;
  const head = t.slice(0, i).trim();
  const rest = t.slice(i + 1).trim();
  if (!head || !rest) return t;

  const words = head.split(/\s+/);
  const looksLikeLabel =
    words.length >= 2 && words.length <= 3
    && head.length <= 24
    && !/\d/.test(head)
    && /^[A-Z]/.test(head)
    && rest.length >= head.length * 2;       // the story, not the other half

  return looksLikeLabel ? rest : t;
}

/* A kicker the outlet's page set ABOVE its headline, run into it.
 *
 *     "A weakening labor market The economy lost 6,000 jobs in November…"
 *
 * On their page those were two lines in two sizes. Their feed joined them
 * with a space, and it went onto a card as one sentence that is not one.
 *
 * The seam is findable because sentence case gives it away: a lowercase word,
 * then "The" or "A" with a capital, then another lowercase word. Inside a
 * sentence that capital has no business being there — unless it opens a
 * name, and a name's next word is capitalised too ("sues The New York
 * Times", "court in The Hague"), which is what the third condition rules
 * out. A Title Case Headline never matches at all, since it has no
 * lowercase word before the article.
 *
 * Which half is the headline is not guessed from position: it is the half
 * that reports something. If both do, or neither, nothing is removed — two
 * sentences run together is the outlet's own headline, and cutting one of
 * them would be this file deciding which claim they meant. */
function stripRunInKicker(t) {
  const m = t.match(/^(.{8,60}?\b[a-z][a-z'’-]*) ((?:The|A|An) [a-z].*)$/);
  if (!m) return t;
  const [, kicker, rest] = m;
  if (rest.length < 24) return t;
  // A label is a few words and much shorter than the story under it.
  if (kicker.split(/\s+/).length > 6 || rest.length < kicker.length * 1.5) return t;
  /* "A weakening labor market" contains a word off the verb list, and reports
     nothing: after an article an -ing form is describing, not happening. So
     the label is judged on its finite verbs alone. Getting this wrong in the
     other direction would be worse than leaving the kicker on — "Trump fires
     the chief The decision came after…" has a real sentence in front, and
     that one must never be the half that is thrown away. */
  const finite = x => hasNewsVerb(x.split(/\s+/).filter(w => !/ing$/i.test(w)).join(' '));
  return !finite(kicker) && hasNewsVerb(rest) ? rest : t;
}

/* Phrases that can go without changing what is being claimed.
 *
 * "sources say", "report says" and "according to sources" were on this
 * list, and they are not that: they are the newsroom saying that it has
 * not confirmed the thing itself. "EXCLUSIVE: Carney plans to attend Modi
 * rally in Toronto, sources say" was offered as "Carney plans to attend
 * Modi rally in Toronto" — the channel stating as settled what its only
 * report attributed to people it would not name. An attribution is part of
 * the claim, and stays. */
const FILLER = [
  /\b(here'?s (what|why|how)|what to know|here is what)\b[,:]?\s*/gi,
  /\s*\((reuters|ap|pti|ani|bloomberg)\)\s*/gi,
];

/* Characters that print as nothing. "Wall St set for muted open as AI
   sector wobbles after losses" came from its feed on 2026-12-14 with ten
   zero-width spaces after it — invisible on the card, but carried into the
   caption and counted in every length. One headline in fifteen editions
   had them; taking them out changes no word. */
const INVISIBLE = /[\u200B-\u200D\u2060\uFEFF]/g;

export function tidy(raw) {
  let t = String(raw || '').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
  t = t.replace(TRAILING_SOURCE, '');
  t = t.replace(TRAILING_BYLINE, '');
  t = stripLeadingSection(t);
  t = stripLeadingDesk(t);
  t = stripRunInKicker(t);
  for (const p of PREFIXES) t = t.replace(p, '');
  for (const f of FILLER) t = t.replace(f, ' ');
  // …and a mark at the very end that a headline does not end on: "…after
  // corruption allegations;" went onto a card as its feed had cut it.
  return t.replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').trim().replace(/[;,:–—-]+$/, '').trim();
}

/* Words a headline must not end on. "Stock market holiday tomorrow on
   Dussehra: Are BSE" is not a shorter headline, it is half of one — and it
   went out on a card. */
const DANGLING = new Set(('a an the and or but of for to in on at by with from as is are was were '
  + 'be been has have had will would could should may might can could its his her their our your '
  + 'this that these those into onto over under after before between about than then').split(' '));

/* `figureOk` is for a cut made at the outlet's own punctuation.
 *
 * Stripping everything but letters turned "…to Aero India 2027" into an
 * empty last word, which read as "does not end well" — so the clean cut at
 * that headline's comma was refused, and it fell through to a blind cut that
 * left it hanging on "calls for stronger". A clause the outlet closed with a
 * figure is closed.
 *
 * A blind cut is different, and stays strict: "…hikes repo rates by 50" ends
 * on a figure too, and is half a claim. */
function endsWell(head, { figureOk = false } = {}) {
  const word = head.split(' ').pop();
  if (figureOk && /\d/.test(word)) return true;
  const last = word.toLowerCase().replace(/[^a-z']/g, '');
  return !!last && !DANGLING.has(last);
}

/* The same question for any line of an outlet's text, not only a headline:
   does it stop on a word that cannot be the end of anything? Used to tell a
   standfirst from one a feed cut off mid-phrase. */
export function endsDangling(text) {
  return !endsWell(String(text || '').trim());
}

/* Drop a trailing clause when that alone gets it under the cap, and only if
   what remains still reads as a complete statement of reasonable length. */
function trimClause(t, max) {
  if (t.length <= max) return t;

  // A colon, semicolon or full stop closes a thought; a comma is as likely to
  // be sitting in the middle of a list. Strong boundaries are tried first, so
  // the Dussehra headline loses its whole question rather than half of it.
  const strong = [], weak = [], loose = [];
  const digit = c => c >= '0' && c <= '9';
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === ':' || c === ';' || c === '?' || c === '!' || (c === '.' && t[i+1] === ' ')) strong.push(i);
    // Not the comma in "6,000": that is the middle of a number, and cutting
    // there offers "…the economy lost 6" as a candidate.
    else if (c === ',' && digit(t[i-1] || '') && digit(t[i+1] || '')) continue;
    else if (c === ',' || c === '—' || c === '–' || (c === '-' && t[i-1] === ' ')) weak.push(i);
  }

  /* Last, where the outlet hung context on the claim: "…as wage growth
     slows", "…after talks collapse". Dropping that loses the circumstance and
     leaves the claim exactly as they made it.
   *
   * "but", "despite" and "although" are deliberately absent. What follows
   * those does not add context, it QUALIFIES — "Vaccine works in trial but
   * safety concerns halt rollout" is a different story with its second half
   * removed, and every word left would still be theirs. */
  const HANGS = /\s(as|after|amid|while|because|following|since|until|before|when)\s/g;
  for (let m; (m = HANGS.exec(t)); ) {
    // "twice as fast as rivals" is a comparison, not a clause.
    if (m[1] === 'as' && /\bas\s+\S+$/.test(t.slice(0, m.index))) continue;
    loose.push(m.index);
  }

  for (const cuts of [strong, weak, loose]) {
    for (let i = cuts.length - 1; i >= 0; i--) {
      const head = t.slice(0, cuts[i]).trim();
      if (head.length <= max && head.length >= max * 0.45
          && head.split(' ').length >= 4 && endsWell(head, { figureOk: true })
          /* Never the cut that removes who said it. "Twelve militants were
             killed in an overnight operation in the border district, the
             army says" loses four words at its last comma and becomes this
             channel's own statement that twelve militants were killed. Every
             word left is still the outlet's, and the sentence is no longer
             the one it published. */
          && !losesAttribution(t, head)) return head;
    }
  }
  return t;
}

/* Last resort: cut at a word boundary. Never mid-word, never mid-number, and
   never leaving the headline hanging on "to" or "and". */
function hardTrim(t, max) {
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  let out = (sp > max * 0.5 ? cut.slice(0, sp) : cut).replace(/[\s,;:.–—-]+$/, '');
  while (out.includes(' ') && !endsWell(out)) {
    out = out.slice(0, out.lastIndexOf(' ')).replace(/[\s,;:.–—-]+$/, '');
  }
  return out;
}

export function makeHeadline(raw, { max = MAX } = {}) {
  const tidied = tidy(raw);
  if (!tidied) return { headline: '', truncated: false, usable: false };

  let out = tidied;

  if (out.length > max) {
    out = trimClause(out, max);
    if (out.length > max) out = hardTrim(out, max);
  }
  // Anything shorter than what the outlet wrote has been shortened, clause cut
  // or not. Reporting only hard trims meant a card that had lost a whole
  // question was listed for approval as untouched.
  const truncated = out !== tidied;

  return {
    /* As the outlet wrote it. Re-casing destroys proper nouns — "Federal
     * Reserve" became "Federal reserve", "SEC" became "Sec" — and guessing at
     * capitalisation is one more way to misrepresent a source.
     *
     * This used to be uppercased here, because the Breaking layout set
     * headlines in caps. Case is a decision the card makes when it draws, and
     * carrying a pre-shouted copy through the whole pipeline meant that when
     * the card was switched to sentence case it kept rendering caps — it was
     * handed caps and had nothing left to go back to. Nothing downstream
     * needs it: the only thing that ever wanted caps is the one thing that
     * can still apply them. */
    headline: out,
    // The same string. Kept because the edition schema, the ledger and the
    // approval issue all name it, and a field that quietly changes meaning is
    // worse than one that is briefly redundant.
    display: out,
    original: raw,
    truncated,
    /* The shortening removed who said it. trimClause refuses such a cut
       when any other will do; when none will, the hard trim takes the end
       of the sentence regardless, and the end is where "…, police say"
       lives. Not refused — the owner may know it to be established — but
       it is the one shortening that has to be said in so many words. */
    lostAttribution: truncated && losesAttribution(tidied, out),
    // A headline cut so hard it lost its verb is not worth posting; flag it
    // for review rather than quietly publishing a fragment.
    // Nor is one its own newsroom left unfinished: "Microsoft AI chief
    // Mustafa Suleyman to AI labs: Stop building models if you cannot…"
    // was on offer, three dots and all. The rest is on their page, not here.
    usable: out.split(' ').length >= 4 && out.length >= 20 && !/(?:…|\.{3})\s*["”’']?\s*$/.test(out),
  };
}

/* The small label above the headline. Derived from the topic, never invented
   from the story's content. */
/* The feed a story arrived through is not always what it is about: a Google
   News markets search carried an NSE/BSE story, which printed WORLD MARKETS on
   the card. Where the headline plainly says otherwise, it wins. */
/* No CRYPTO NEWS label. This is a general news channel, and a card headed
   CRYPTO NEWS tells a reader it is a crypto channel — which is what the feed
   mix had quietly made it. A crypto story that earns a place is business
   news, and says so. */
const BY_CONTENT = [
  [/\b(sensex|nifty|nse|bse|rupee|rbi|dalal street)\b/i, 'INDIA MARKETS'],
  [/\b(bitcoin|btc|ethereum|crypto|blockchain|stablecoin|solana|xrp)\b/i, 'BUSINESS'],
];

/* `section` is where sections.mjs decided the story belongs, when the caller
 * knows it. It matters when that is not where the feed filed it.
 *
 * The label used to come from the feed's topic alone, while the section was
 * worked out separately and could move the story: an India feed carrying a
 * story about Kenya is sent to WORLD, a science feed carrying five deaths is
 * sent to WORLD. The story moved and its label stayed behind — so a card
 * could sit in one section with another section's name printed on it, and a
 * blast that killed five went out headed SCIENCE. A story that has been
 * moved to a place takes that place's name. */
export function categoryFor(topic, headline, section = null) {
  if (headline) for (const [re, label] of BY_CONTENT) if (re.test(headline)) return label;
  if (section === 'world' && topic !== 'world') return 'WORLD NEWS';
  if (section === 'india' && topic !== 'india') return 'INDIA';
  // Moved to the sports desk by who reported it: the word follows the desk.
  if (section === 'sports' && topic !== 'sports') return 'SPORTS';
  // …and so for any subject's desk a story from a general feed was moved
  // to: "Anthropic boss backs global AI pause…" was on the technology desk
  // under the words WORLD NEWS.
  const general = topic === 'india' || topic === 'world' || topic === 'top' || !topic;
  if (general && section === 'tech') return 'TECHNOLOGY';
  if (general && section === 'science') return 'SCIENCE';
  if (general && section === 'business') return 'BUSINESS';
  if (general && section === 'entertainment') return 'ENTERTAINMENT';
  // Re-filed between technology and science by what it is about: the word
  // above the headline follows the desk, not the feed.
  if (section === 'science' && topic === 'tech') return 'SCIENCE';
  if (section === 'tech' && topic === 'science') return 'TECHNOLOGY';
  return categoryForTopic(topic);
}

function categoryForTopic(topic) {
  switch (topic) {
    case 'crypto':        return 'BUSINESS';
    case 'markets-india': return 'INDIA MARKETS';
    case 'markets-world': return 'WORLD MARKETS';
    case 'business':      return 'BUSINESS';
    case 'india':         return 'INDIA';
    case 'world':         return 'WORLD NEWS';
    case 'tech':          return 'TECHNOLOGY';
    case 'science':       return 'SCIENCE';
    case 'health':        return 'HEALTH';
    case 'sports':        return 'SPORTS';
    case 'entertainment': return 'ENTERTAINMENT';
    default:              return 'BREAKING NEWS';
  }
}

/* Attribution line. Names every outlet that carried it, which is both honest
   and a visible signal of how well corroborated the story is. */
export function sourceLine(sourceNames = []) {
  const names = sourceNames.filter(Boolean).slice(0, 3);
  if (!names.length) return 'DailyVolex';
  return names.join(' · ');
}
