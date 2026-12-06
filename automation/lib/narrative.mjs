/* How a story was told, and by whom.
 *
 * Everything this channel publishes was written by somebody else. Counting
 * how many newsrooms carried a story answers "did it happen"; it does not
 * answer "is this the way to say it". Outlets have owners, owners have
 * interests, and a headline is where an interest shows: in the verb chosen
 * for a quarrel, in whether a figure is the army's or a fact, in a word like
 * "regime" or "encounter" that arrives with a verdict already in it.
 *
 * So for every story this lays the outlets' own wordings side by side, with
 * who owns each one, and says what differs between them:
 *
 *   loaded words   a characterisation, where another outlet reports the act
 *   claims         one outlet says who is claiming it, another states it flat
 *   figures        the outlets do not agree on the number
 *   one report     several mastheads carrying one agency's sentence
 *   interests      the outlet's owner is the subject of the story
 *   one country    an international story told only from one capital
 *
 * None of it is a verdict on a story and none of it refuses one. It is put
 * in front of the person approving the post, who is the only one deciding,
 * and it steers one choice the pipeline has to make anyway — which outlet's
 * wording goes on the card — toward the plainest one on offer.
 *
 * Pure. Headlines and outlet names in; lists out. Nothing here writes a
 * word that is published: the only wordings there are, are the outlets'.
 */

import { canonicalSource, ownerOf, isRepublisher, OWNERS } from './outlets.mjs';

/* ── Loaded words ─────────────────────────────────────────────────
 *
 * Each entry is a word that tells the reader what to think of the thing
 * rather than what the thing was. Kept in groups because what is wrong with
 * them differs, and the note to the owner should say which.
 *
 * Deliberately short. A word is here because a wire service would have
 * written the sentence without it; "massive" and "historic" are on the list
 * and "protest" and "crackdown" are not.
 */
const LOADED = [
  { kind: 'a disagreement told as a fight', re: new RegExp('\\b(?:'
      + 'slams?(?! into)|slammed(?! into)|lashes out|lashed out|hits out|hit out'
      + '|hits back|hit back|fires back|fired back|tears into|tore into|rips into|ripped into'
      + '|lambasts?|lambasted|takes a (?:dig|swipe|jibe|potshot)|took a (?:dig|swipe|jibe|potshot)'
      + '|trains guns|mocks|mocked|fumes|fumed|snubs|snubbed|trolls|trolled|schooled'
      + '|war of words|slugfest|showdown|face-?off'
      + ')\\b', 'i') },
  // "blasts" is a verb here and a noun in "Twin blasts kill 12". It is the
  // verb when somebody does it to somebody.
  { kind: 'a disagreement told as a fight',
    re: /(?<=[a-z)] )blasts? (?=(?:the|his|her|its|their|govt|government|centre|opposition|critics|media|[A-Z][a-z]*(?:'s)?\s+(?:over|for|on|after|as)\b))/ },
  { kind: 'a verdict on the event', re: new RegExp('\\b(?:'
      + 'masterstroke|game-?changer|bombshell|shocking|shocker|stunning|stuns|stunned'
      + '|sensational|explosive (?:claim|charge|revelation|report|interview)|dramatic'
      + '|historic|landmark|epic|massive|mega|huge'
      + '|(?:big|major|huge|massive) (?:win|blow|setback|boost|relief|jolt|embarrassment|victory|defeat)'
      + '|body blow|setback for|blow to|boost for|jolt to|relief for|trouble for'
      + '|shot in the arm|humiliat\\w+|embarrass\\w+|red-faced|exposes|exposed|busted'
      + ')\\b', 'i') },
  { kind: 'a label, not a description', re: new RegExp('\\b(?:'
      + 'regime|so-called|anti-national\\w*|urban naxals?|tukde|\\w+ jihad|infiltrators?'
      + '|appeasement|freebies?|revdi|godi media|pseudo-?secular\\w*|strongman|firebrand'
      + '|hardliners?|thugs?|goons?|terrorists?|martyr(?:s|ed|dom)?'
      + ')\\b', 'i') },
  { kind: 'the authorities’ own word for it', re: new RegExp('\\b(?:'
      + 'encounter|neutrali[sz]ed|eliminated|miscreants?|anti-social elements?'
      + ')\\b', 'i') },
  { kind: 'written to be clicked', re: new RegExp('\\b(?:'
      + 'netizens?|goes viral|viral|internet reacts|breaks the internet|you won’t believe'
      + ')\\b', 'i') },
];

/* The loaded words in a line, with what kind each is. */
export function loadedWords(text) {
  const t = String(text || '');
  const out = [];
  for (const { kind, re } of LOADED) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    for (const m of t.matchAll(g)) {
      const word = m[0].trim().toLowerCase();
      if (word && !out.some(o => o.word === word)) out.push({ word, kind });
    }
  }
  return out;
}

/* ── Claims ───────────────────────────────────────────────────────
 *
 * Whether a headline says who is asserting the thing. "Army says 12
 * militants killed" and "12 militants killed" are different statements, and
 * the second one is this channel vouching for the army.
 */
const SAYS = new RegExp('\\b(?:'
  + 'says?|said|claims?|claimed|alleges?|alleged|allegedly|accuses?|accused'
  + '|according to|reportedly|reports? say|sources say|sources said'
  + '|denies|denied|blames?|blamed|vows?|vowed|warns?|warned|insists?|insisted'
  + '|suspected|purported(?:ly)?|rumou?red|tells|told'
  /* And the verbs that ARE somebody speaking. "Kharge criticises Modi" does
     not assert that the government failed; it reports that a man said so.
     Without these the comparison below called it "stated as fact" beside an
     outlet that had written "…, says govt has failed" — a difference
     between two ways of reporting one speech, which is no difference. */
  + '|criticis\\w+|criticiz\\w+|condemns?|condemned|urges?|urged|demands?|demanded'
  + '|calls? (?:for|on)|called (?:for|on)|appeals? (?:to|for)|questions?|questioned'
  + '|slams?|slammed|hits out|hit out|lashes out|lashed out|praises?|praised|hails?|hailed'
  + ')\\b', 'i');
// "…: Rubio", "Police: three held" — a speaker hung on a colon.
const COLON_SPEAKER = /^[A-Z][\w.'’-]*(?:\s+[A-Z&][\w.'’-]*){0,3}:\s|:\s*[A-Z][\w.'’-]*(?:\s+[A-Z][\w.'’-]*){0,3}\s*$/;
const QUOTED = /[‘“"'][^‘’“”"']{12,}[’”"']/;

export function isClaim(title) {
  const t = String(title || '');
  return SAYS.test(t) || COLON_SPEAKER.test(t) || QUOTED.test(t);
}

/* Would cutting `whole` down to `head` remove the part that says who is
 * claiming it? The shortener only ever removes words, and this is the one
 * removal that changes what the sentence asserts.
 *
 * Narrower than isClaim, on purpose. What matters here is a speaker hung on
 * the END of the sentence — "…, the army says", "…, according to police",
 * "…: Marco Rubio" — because the end is what a cut for length takes. A
 * second thing the same person did is not that: "Singh invites forty
 * countries to Aero India 2027, calls for stronger partnerships" loses a
 * clause at its comma and still says exactly what he did.
 */
const TAIL_SAYS = new RegExp('[,;:–—-]\\s*(?:'
  + '(?:the\\s+)?[\\w.\'’-]+(?:\\s+[\\w.\'’-]+){0,3}\\s+(?:says?|said|claims?|claimed|alleges?|alleged)'
  + '|(?:says?|said|claims?|claimed|alleges?|according to)\\s+[\\w.\'’&-]+(?:\\s+[\\w.\'’&-]+){0,4}'
  + ')\\s*$', 'i');
const TAIL_SPEAKER = /:\s*[A-Z][\w.'’-]*(?:\s+[A-Z][\w.'’-]*){0,3}\s*$/;
const STILL_SAYS = /\b(?:says?|said|claims?|claimed|alleges?|alleged|allegedly|according to|reportedly)\b/i;
const LEADS_WITH_SPEAKER = /^[A-Z][\w.'’-]*(?:\s+[A-Z&][\w.'’-]*){0,3}:\s/;

export function losesAttribution(whole, head) {
  const w = String(whole || '').trim(), h = String(head || '').trim();
  if (!h || h.length >= w.length) return false;
  if (!TAIL_SAYS.test(w) && !TAIL_SPEAKER.test(w)) return false;
  return !STILL_SAYS.test(h) && !LEADS_WITH_SPEAKER.test(h);
}

/* ── Figures ──────────────────────────────────────────────────────
 *
 * The number in a headline is the part most often wrong first. Outlets
 * reporting one event with different counts is ordinary — tolls rise — and
 * it is exactly when a card should not print one of them as settled.
 */
const NUMBER_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30,
  forty: 40, fifty: 50, hundred: 100,
};
const NUM = '(\\d[\\d,]*(?:\\.\\d+)?|' + Object.keys(NUMBER_WORDS).join('|') + ')';
const KINDS = [
  { what: 'killed',   re: new RegExp(`${NUM}\\s+(?:\\w+\\s+){0,2}?(?:killed|dead|die|dies|died|deaths?)\\b|\\b(?:kills?|killed|killing|toll (?:rises to|hits|reaches|at|climbs to)|claims?)\\s+(?:at least\\s+|over\\s+|nearly\\s+|more than\\s+)?${NUM}\\b`, 'gi') },
  { what: 'injured',  re: new RegExp(`${NUM}\\s+(?:\\w+\\s+){0,2}?(?:injured|hurt|wounded|hospitalised|hospitalized)\\b|\\b(?:injures?|injuring|wounds?|wounding)\\s+(?:at least\\s+|over\\s+|nearly\\s+|more than\\s+)?${NUM}\\b`, 'gi') },
  { what: 'arrested', re: new RegExp(`${NUM}\\s+(?:\\w+\\s+){0,2}?(?:arrested|detained|held|booked)\\b|\\b(?:arrests?|detains?)\\s+${NUM}\\b`, 'gi') },
  { what: 'per cent', re: /(\d+(?:\.\d+)?)\s?(?:%|per ?cent|percent)/gi },
  // A count that moves through a day of results: "leads in seven seats" at
  // noon and "wins 49 seats" by evening were on one card.
  { what: 'seats', re: new RegExp(`${NUM}\\s+(?:of\\s+(?:the\\s+)?\\d+\\s+)?seats?\\b`, 'gi') },
];

const toNumber = raw => {
  const s = String(raw || '').toLowerCase();
  if (s in NUMBER_WORDS) return NUMBER_WORDS[s];
  const n = parseFloat(s.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};

/* { killed: [5], 'per cent': [3.2] } — the figures a headline states, by
   what they count. */
export function figuresByKind(title) {
  const t = String(title || '');
  const out = {};
  for (const { what, re } of KINDS) {
    for (const m of t.matchAll(new RegExp(re.source, re.flags))) {
      const n = toNumber(m[1] ?? m[2]);
      if (n == null) continue;
      (out[what] || (out[what] = [])).push(n);
    }
  }
  return out;
}

/* ── Interests ────────────────────────────────────────────────────
 *
 * An outlet reporting on the company or the government that owns it is not
 * an independent check on that story. It may well be accurate. It is not a
 * second opinion.
 *
 * Keyed by the same newsroom keys as the ownership register. Kept narrow:
 * the owner by name, and for a state-controlled outlet, its own government.
 * A public broadcaster with statutory independence is not listed against
 * its whole country — that would flag every domestic story it ever ran.
 */
const INTERESTS = {
  'network18':       /\b(reliance|jio|ambani|network18)\b/i,
  'ndtv':            /\b(adani|ndtv)\b/i,
  'indo asian news service': /\badani\b/i,
  'zee':             /\b(zee|essel|subhash chandra)\b/i,
  'times group':     /\b(times group|bennett,? coleman|times internet)\b/i,
  'india today':     /\b(india today|aaj tak|tv today|living media)\b/i,
  // Its own government, named as such. Not "government" on its own, which
  // is every government there is, and not "centre", which is also a building.
  'prasar bharati':  /\b(modi|pmo|bjp|union (?:cabinet|government|govt|minister|budget)|government of india|nda government)\b/i,
  'bbc':             /\bbbc\b/i,
  'al jazeera':      /\b(qatar\w*|doha)\b/i,
  'reuters':         /\b(thomson reuters)\b/i,
  'bloomberg':       /\bbloomberg\b/i,
  'washington post': /\b(amazon|bezos|blue origin)\b/i,
  'wall street journal': /\b(news corp|murdoch)\b/i,
  'fox':             /\b(fox corp\w*|murdoch)\b/i,
  'cnn':             /\b(warner bros\w*|cnn)\b/i,
  'south china morning post': /\b(alibaba|jack ma)\b/i,
  'xinhua':          /\b(china|chinese|beijing|xi jinping|communist party)\b/i,
  'global times':    /\b(china|chinese|beijing|xi jinping|communist party)\b/i,
  'cgtn':            /\b(china|chinese|beijing|xi jinping|communist party)\b/i,
  'rt':              /\b(russia|russian|kremlin|putin|moscow)\b/i,
  'tass':            /\b(russia|russian|kremlin|putin|moscow)\b/i,
  'anadolu':         /\b(turkey|turkish|türkiye|erdogan|ankara)\b/i,
  'trt world':       /\b(turkey|turkish|türkiye|erdogan|ankara)\b/i,
};

/* Outlets, among those named, whose owner is what the headline is about. */
export function conflictsOfInterest(sourceNames = [], headline = '') {
  const out = [];
  const seen = new Set();
  for (const name of sourceNames) {
    const key = canonicalSource(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const re = INTERESTS[key];
    const m = re && String(headline).match(re);
    if (!m) continue;
    const owner = (OWNERS[key] || {}).owner || null;
    out.push({
      source: name, key, owner, about: m[0],
      why: owner
        ? `${name} is owned by ${owner}, and this story is about “${m[0]}”`
        : `${name} has an interest in “${m[0]}”`,
    });
  }
  return out;
}

/* ── The wordings, side by side ───────────────────────────────────── */

const DEMONYM = {
  IN: 'Indian', GB: 'British', US: 'American', QA: 'Qatari', DE: 'German',
  FR: 'French', SG: 'Singaporean', PK: 'Pakistani', CA: 'Canadian', JP: 'Japanese',
  HK: 'Hong Kong', CN: 'Chinese', RU: 'Russian', AU: 'Australian', TR: 'Turkish',
  BD: 'Bangladeshi', NP: 'Nepali', UA: 'Ukrainian',
};

const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…';
};

/* The same sentence, word for word. Six words or more: two desks can each
   arrive at "RBI keeps repo rate unchanged" on their own, and nobody arrives
   at a ten-word sentence twice by accident. */
const sameWords = (a, b) => {
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const x = norm(a), y = norm(b);
  return x === y && x.split(' ').length >= 6;
};

/* One row per newsroom: its own headline for this event, and who it is.
 *
 * `items`  every feed item in the cluster — { title, source, link, published }
 * `lead`   the one whose wording was chosen
 */
export function versionsOf(items = [], lead = null, { max = 8 } = {}) {
  const rows = new Map();
  const ordered = (items || []).slice()
    .sort((a, b) => (a === lead ? -1 : b === lead ? 1 : (b.published || 0) - (a.published || 0)));
  for (const i of ordered) {
    if (!i?.title || !i.source) continue;
    const key = canonicalSource(i.source);
    if (!key || rows.has(key)) continue;
    const o = ownerOf(i.source);
    rows.set(key, {
      source: i.source,
      title: clip(i.title, 220),
      link: i.link || null,
      owner: o.owner, funding: o.funding, country: o.country,
      used: i === lead,
      republisher: isRepublisher(i.source),
      loaded: loadedWords(i.title).map(w => w.word),
      claim: isClaim(i.title),
    });
  }
  return [...rows.values()].slice(0, max);
}

/* What differs between the wordings, said plainly.
 *
 * `desk` is which desk the story is on, because "every outlet is Indian"
 * is unremarkable for an India story and worth saying of a foreign one.
 */
export function framingNotes(versions = [], { headline = '', summary = '', desk = null } = {}) {
  const notes = [];
  const used = versions.find(v => v.used) || versions[0];
  if (!used) return notes;
  const others = versions.filter(v => v !== used && !v.republisher);

  // 1. A loaded word on the card itself.
  const onCard = loadedWords(headline || used.title);
  if (onCard.length) {
    const plain = others.filter(v => !v.loaded.length);
    for (const w of onCard) notes.push(
      `The headline says “${w.word}” — ${w.kind}.`
      + (plain.length
          ? ` ${plain[0].source} tells it without: “${clip(plain[0].title, 110)}”.`
          : others.length ? ' Every outlet carrying it uses wording like this.' : ''));
  }
  for (const w of loadedWords(summary)) notes.push(
    `The second card says “${w.word}” — ${w.kind}. It is the outlet’s word.`);

  // 2. Who is claiming it.
  const usedIsClaim = isClaim(headline || used.title);
  const claiming = others.filter(v => v.claim);
  const flat = others.filter(v => !v.claim);
  if (!usedIsClaim && claiming.length)
    notes.push(`The headline states this as fact; ${claiming[0].source} reports it as`
      + ` somebody’s claim: “${clip(claiming[0].title, 110)}”.`);
  else if (usedIsClaim && flat.length)
    notes.push(`The headline keeps this as somebody’s account; ${flat[0].source} states it`
      + ` as fact: “${clip(flat[0].title, 110)}”.`);

  // 3. Figures that do not agree.
  const mine = figuresByKind(headline || used.title);
  for (const [what, nums] of Object.entries(mine)) {
    const differing = others
      .map(v => ({ v, theirs: (figuresByKind(v.title)[what] || []) }))
      .filter(x => x.theirs.length && !x.theirs.some(n => nums.includes(n)));
    if (differing.length) notes.push(
      `The headline says ${nums.join(' / ')} ${what}; `
      + differing.slice(0, 2).map(x => `${x.v.source} says ${x.theirs.join(' / ')}`).join(', ')
      + '. Figures like this move — check which is latest.');
  }

  // 4. One report under several mastheads.
  const copies = others.filter(v => sameWords(v.title, used.title));
  if (copies.length && copies.length === others.length)
    /* Nobody else wrote a word of their own. Whatever the count beside the
       story says, this is a single report, and the rule that a story needs
       two newsrooms behind it has been met on paper only. */
    notes.push(`All ${copies.length + 1} outlets carry the same sentence word for word.`
      + ' That is ONE report — probably an agency’s — printed'
      + ` ${copies.length + 1} times, not ${copies.length + 1} newsrooms confirming it.`);
  else if (copies.length) notes.push(
    `${[used.source, ...copies.map(v => v.source)].join(' and ')} carry the same sentence`
    + ' word for word — probably one agency report, so that is one source, not'
    + ` ${copies.length + 1}.`);

  // 5. The owner is the subject.
  for (const c of conflictsOfInterest(versions.map(v => v.source), headline || used.title))
    notes.push(`${c.why}. It is not counted as an independent check.`);

  // 6. A foreign story told from one capital.
  const known = versions.filter(v => v.country && !v.republisher);
  const countries = [...new Set(known.map(v => v.country))];
  if (desk === 'world' && known.length >= 2 && countries.length === 1)
    notes.push(`Told only by ${DEMONYM[countries[0]] || countries[0]} outlets`
      + ` (${known.map(v => v.source).join(', ')}) — no outlet from any other country`
      + ' is among the sources.');

  return notes;
}

/* Everything about how one story was told, ready to store on it. */
export function framingOf(items, lead, { headline = '', summary = '', desk = null } = {}) {
  const versions = versionsOf(items, lead);
  return { versions, notes: framingNotes(versions, { headline, summary, desk }) };
}

/* Which wording to put on the card, when there is a choice.
 *
 * Not the most dramatic and not the first to arrive: the plainest. In order —
 * a wording with no loaded word in it over one that has; an outlet with no
 * stake in the story over one whose owner is its subject; and where the
 * outlets split between stating a thing and saying who claims it, the one
 * that says who claims it, because being more careful than the story needed
 * costs nothing and vouching for somebody's claim costs the channel's name.
 *
 * `prefer` breaks the remaining tie, and is the caller's: newest first.
 */
export function plainestWording(candidates = [], { prefer = (a, b) => 0 } = {}) {
  let pool = (candidates || []).filter(Boolean);
  if (pool.length <= 1) return pool[0] || null;

  const narrow = test => { const kept = pool.filter(test); if (kept.length) pool = kept; };
  narrow(i => !loadedWords(i.title).length);
  narrow(i => !conflictsOfInterest([i.source], i.title).length);

  const claims = pool.filter(i => isClaim(i.title));
  // A third of them or more attribute it: that is a split, not one outlet's
  // habit of writing "says".
  if (claims.length && claims.length < pool.length && claims.length * 3 >= pool.length)
    pool = claims;

  return pool.slice().sort(prefer)[0];
}
