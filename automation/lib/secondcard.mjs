/* The second thing a post says, after its headline.
 *
 * First choice is a standfirst: the line an outlet set under its own
 * headline. Most clusters have one somewhere, now that every item is asked
 * and not only the one whose wording won.
 *
 * When none of them published one, there is still something real to say,
 * because a story here is by design several newsrooms' reports of one
 * event — and each wrote its own headline for it. The others are not
 * repeats: one says a blast killed five, another says Russia called it a
 * spontaneous propellant detonation. That is a second published line that
 * adds a fact, names nobody, and was thrown away on every story until now.
 *
 * And then the article. A feed gives a story one sentence, and a third of
 * them none; the page the story was published on has the rest. So the
 * article of each chosen story is read (lib/reading.mjs), and what its
 * opening adds goes on the card after the first line — or, for a story no
 * feed gave a line to, is the card.
 *
 * It is recorded which of these the first line was, so the description
 * written for blind readers does not call a headline "the opening line of
 * the report". And when there is none of them, there is no second line: the
 * post is two cards, not three with one of them padding.
 *
 * This lived inside the stage that picks the stories (shortlist.mjs) until
 * it had two questions to answer — whose article to open, and what to make
 * of what came back — and had to be tested for both without a network.
 *
 * Pure. A cluster in; who to read, or what the card says, out.
 */

import { sameStory, sharesASubject } from './select.mjs';
import { makeHeadline } from './headline.mjs';
import { standfirstFor, plainText, citesANewsroom } from './voice.mjs';
import { canonicalSource } from './outlets.mjs';
import { detailsFor, fromTheArticle, moreFromTheArticle, withoutDateline, isFurniture, disagrees, balanced, speakerByOneName } from './detail.mjs';

/* A headline that gives a claim as somebody's: "Pakistan says it killed…",
   "…, police say", "… : officials". */
export const saysWhoSays = t => /\b(?:says?|said|claims?|claimed|alleges?|alleged|according to|reportedly)\b|:\s*(?:reports?|officials?|police|sources?|army|military|ministry|minister|govt|government)\s*$/i
  .test(String(t || ''));

/* More of every story, without being asked.
 *
 * The owner brought it back from the people who read the channel: "need
 * more details of each stories". A post said a headline and up to three
 * sentences; the article has more, and the owner could ask for it one post
 * at a time (lib/revise.mjs). Now every story whose article was read, and
 * has more to give, is built with a card after the second — the article's
 * next sentences, by the same rules, chosen by the same loop. The owner can
 * still ask for one more on top.
 *
 * Nothing is written for it. And a story whose article could not be read
 * surely (lib/detail.mjs, moreFromTheArticle) has no such card: three
 * sentences that are right are worth more than six that may not be the
 * article's.
 */
export const MORE_BY_DEFAULT = 1;
/* Is there anything under the headline? Not when there is no line at all —
   and not when the one line is another newsroom's headline for the same
   thing, with nothing read from an article after it: the post is then the
   headline twice in two newsrooms' words. Measured on 294 stories
   (2026-12-12): five were offered so, and each was withdrawn or would have
   been — a court ruling over AP's own headline for it, two state outlets
   that disagreed on whether there had been an offer at all. A headline line
   with an article's lines after it is a second card and stays. */
export function nothingUnder(card) {
  if (!card?.summary) return true;
  return card.summaryFrom === 'headline' && !(card.more || []).length && (card.details || []).length <= 1;
}

function withMore(card, article, headline, avoid) {
  if (!article || !card.details?.length) return card;
  const more = [];
  let printed = [...card.details];
  for (let k = 0; k < MORE_BY_DEFAULT; k++) {
    const lines = moreFromTheArticle(article, headline, { printed, avoid });
    if (!lines.length) break;
    more.push(lines);
    printed = [...printed, ...lines];
  }
  return more.length ? { ...card, more } : card;
}

/* The reports a story's second card may draw on.
 *
 * Only a report of the same thing as the headline it will sit under. A
 * cluster is built round its first item, and the headline that is shown may
 * be another's wording: an item can be near enough to the first to be in
 * the cluster and still be about something the shown headline is not. Its
 * line under that headline is a sentence about another story — which is
 * exactly what went out on 2026-12-05, when clustering was looser than it
 * is now. Checked here as well, because this is the last place before the
 * line is on a card. */
/* A report from before the thing was settled, under a headline from
   after. "Gambia's president clinches controversial third term" was
   printed over "Polls show incumbent Adama Barrow is on course for a third
   election victory" — the day before's report, in the same cluster because
   it is the same election. What it says was true when it was written and
   is not what the headline says now. */
const BEFORE_IT = /\b(?:seeks?|seeking|bids? for|bidding for|eyes|eyeing|hop(?:es|ing) (?:for|to)|aims? (?:for|to)|set to|poised to|on course|heads? to (?:the )?polls|go(?:es)? to (?:the )?polls|vot(?:es|ing) (?:begins|under ?way|opens)|polls open|ahead of|faces? (?:a )?(?:deadline|vote|run-?off)|has until|clock ticking)\b/i;
const AFTER_IT = /\b(?:wins?|won|clinch(?:es|ed)?|re-?elected|elected|secur(?:es|ed)|declared (?:the )?(?:winner|elected)|sworn in|loses|lost|defeat(?:s|ed)?|concedes?|has formed|formed|announces formation)\b/i;
export const fromBeforeTheResult = (title, lead) =>
  AFTER_IT.test(lead) && !BEFORE_IT.test(lead) && BEFORE_IT.test(title) && !AFTER_IT.test(title);

function reportsOf(c) {
  /* …and not one whose own headline counts the same thing differently.
     "Two women killed as bus rams into e-rickshaw in Patna" was in a
     cluster led by "Three killed as trailer rams into bikes on Second
     Hooghly Bridge", and was printed under it: two crashes, and the tolls
     said so. Two reports of one event can differ on a toll as well — and
     then the card does not set them side by side either. */
  const items = (c.items || []).filter(i => i === c.lead
    || (sameStory(i.title, c.lead.title, 0.2) && !disagrees(i.title, [c.lead.title]) && !disagrees(c.lead.title, [i.title])
        && !fromBeforeTheResult(i.title, c.lead.title)));
  const avoid = [...(c.sourceNames || []), ...(c.items || []).map(i => i.source)];
  // A wire's dateline at the head of a summary is taken off before
  // anything is chosen from it: "BANJUL, Dec 5 -" went onto a card.
  /* …and a summary that is only a headline is not a summary. A television
     clip's feed gives its title twice, and "Andhra Pradesh assembly
     approves delimitation with 33 percent women's reservation" became the
     first line of a card about a party's demand in Telangana — a second
     headline, let in as a standfirst and so never asked what a second
     headline is asked (below). */
  const bare = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const titles = (c.items || []).map(i => bare(i.title)).filter(t => t.length > 20);
  const onlyATitle = t => { const b = bare(t); return b.length > 20 && titles.some(x => x === b || x.includes(b) || (b.startsWith(x) && b.length - x.length < 30)); };
  const texts = [c.lead.summary, ...items.map(i => i.summary)].map(t => withoutDateline(plainText(t))).map(t => (onlyATitle(t) ? '' : t));
  return { items, avoid, texts };
}

/* Whose article to open for a story, best first: the newsroom whose line
   the card already carries — its article goes on from that line — then the
   one whose headline it is, then the others. Each with the headline its own
   feed gave it, which is what its page has to be about. */
export function whoToRead(c) {
  if (!c?.lead) return [];
  const { items, avoid } = reportsOf(c);
  const headline = makeHeadline(c.lead.title).display;
  const clean = i => withoutDateline(plainText(i.summary));
  const line = standfirstFor(items.map(clean), headline, { avoid });
  const mine = line ? items.find(i => clean(i).includes(line)) : null;
  const seen = new Set();
  return [mine, c.lead, ...items].filter(Boolean)
    .filter(i => i.link && !seen.has(i.link) && seen.add(i.link))
    .map(i => ({ link: i.link, title: i.title, source: i.source }));
}

/* What the second card says.
 *
 *   c         the cluster; c.article is its article if one was read —
 *             { paragraphs, description, whole, source }
 *   headline  the headline as it is shown on the first card
 *
 * Returns { summary, summaryFrom, details, readFrom? }:
 *   summary      the first line, or null
 *   summaryFrom  'standfirst' | 'headline' | 'article' | null
 *   details      every line of the card, the first included
 *   readFrom     whose article was read, when one was
 */
/* Is this article about this headline?
 *
 * A story is several newsrooms' reports, and the article that gets read is
 * whichever of them would open. When two reports were put together that are
 * not one story, the card took its headline from one and its lines from the
 * other: "All 30 under quarantine test negative for Nipah; no new cases
 * reported: Telangana Health Minister" went out over a feature on the price
 * of breakfast in Hyderabad (2026-12-09). The headline's own newsroom's
 * article is its article. Anybody else's has to say, near its top, a fair
 * part of what the headline says: a third of its words that matter, and
 * never fewer than two.
 */
const NOT_A_SUBJECT = new Set(('that this with from have been were will said says would could should their there after before about which'
  + ' where when over into than they them also more most year years people last first what while against between because during under'
  + ' other some such only just very much many each every being does made make take took week month today amid among seeks seek calls').split(' '));
const wordsThatMatter = text => [...new Set(String(text || '').toLowerCase().replace(/[’']s\b/g, '').replace(/[^a-z0-9]+/g, ' ').split(' ')
  .filter(w => (w.length > 3 || /^\d{2,}$/.test(w)) && !NOT_A_SUBJECT.has(w)).map(w => w.replace(/(?:es|s|ed|ing)$/, '')))];
export function isAbout(headline, article) {
  const want = wordsThatMatter(headline);
  if (want.length < 3) return true;                 // too little to judge by
  const top = `${article?.description || ''} ${(article?.paragraphs || []).slice(0, 6).join(' ')}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  const has = want.filter(w => top.includes(w)).length;
  return has >= Math.max(2, Math.ceil(want.length / 3));
}

export function secondCardFor(c, headline) {
  const { items, avoid, texts } = reportsOf(c);
  const wasRead = c.article?.paragraphs?.length ? c.article : null;
  const itsOwn = wasRead && c.lead?.source && canonicalSource(wasRead.source) === canonicalSource(c.lead.source);
  const article = wasRead && (itsOwn || isAbout(c.lead?.title || headline, wasRead)) ? wasRead : null;
  /* What more there is to say. The card carried one sentence; it carries up
     to three, all of them published — lib/detail.mjs. The first is the one
     it always was. */
  const more = first => detailsFor(texts, headline, { first, avoid, body: article });
  const read = article ? { readFrom: article.source || null } : {};
  /* A line that cites a newsroom by name is refused where the card is drawn
     (lib/compose.mjs), and the whole second card went with it. It is
     refused here instead, so that the next thing — another line, or the
     article — gets its turn. So is one that is a pointer to somewhere
     else: a page's description ended "Read more at straitstimes.com". */
  // …and so is half of a quotation: a first line is the first sentence of
  // a summary, and a summary can open on somebody's words that run on.
  // Nor is it the newsroom on itself: "These are the games that caught our
  // attention, and what they told us…" was a first line, from a feed.
  const itsOwnVoice = line => !/["“”]/.test(line) && /\b(?:I|We|we|Our|our|us|My|my)\b/.test(line);
  // Nor one that goes on from something: "He added that while Russia
  // occupied 1,700 sq km…" opened a card. Under its headline a first line
  // may say "He" — the headline is who — but not that he said more.
  const goesOn = line => /^["“‘']?(?:(?:He|She|They|It)\b|[A-Z][\w’'-]+)\s+(?:also\s+|further\s+)?(?:added|continued|went on)\b/.test(line)
    || /\b(?:he|she|they)\s+(?:also\s+)?added\b/.test(line);
  // Nor one that quotes somebody by one name whom the headline has not
  // named: "Bhinda said the attackers fired 11 bullets…" opened a card
  // under a headline about "SAD district president's office".
  const stranger = line => { const who = speakerByOneName(line); return !!who && !new RegExp(`(^|[^A-Za-z])${who}([^a-z]|$)`).test(headline); };
  // Nor a question: "Will Akhilesh Yadav visit Ayodhya's Ram Mandir amid
  // objections from Muslim organisations?" was a card's only line — a
  // programme's trailer for itself, under that programme's headline.
  const asks = line => /\?\s*["”’']?\s*$/.test(line);
  const fit = line => (line && !citesANewsroom(line) && !isFurniture(line) && balanced(line) && !itsOwnVoice(line)
    && !goesOn(line) && !stranger(line) && !asks(line) ? line : null);
  const own = fit(standfirstFor(texts, headline, { avoid }))
    /* The line the page sets under its own headline: a standfirst too, and
       for a story whose feed carried none it is the first one found. Held
       to the higher bar a second headline is, because that is what a page's
       description very often is — the headline again in other words. */
    || fit(article?.description
        ? standfirstFor([withoutDateline(article.description)], headline, { avoid, statements: true }) : null);
  if (own) return withMore({ summary: own, summaryFrom: 'standfirst', details: more(own), ...read }, article, headline, avoid);
  /* Another newsroom's headline as the line. Held to more than a summary
     is: a summary sits under its own headline and can be checked against
     it, and a headline is all there is of the report it came from. So only
     one that names something the shown headline names — a person, a place,
     the thing itself — and not merely the same kind of event
     (`sharesASubject`). It cannot be asked to be mostly the same words:
     one that is, is the first card again, and is refused for that. */
  /* The article's own opening, past the sentence that says the headline
     again — before another newsroom's headline, which was tried first until
     2026-12-07: "India's SpiceJet auditor quits, citing persistent lack of
     information" opened the card under "SpiceJet auditors resign citing
     delays and lack of audit information", with the article read and two
     sentences of it waiting underneath. A second headline is for the story
     nothing more could be read of. */
  const lines = article ? fromTheArticle(article, headline, { avoid }) : [];
  if (lines.length) return withMore({ summary: lines[0], summaryFrom: 'article', details: lines, ...read }, article, headline, avoid);
  /* …and not one that says as fact what the shown headline says somebody
     says: under "Pakistan says it killed dozens in Afghanistan after Barrick
     mine attack" the card's one line was "Pakistan airstrike in Afghanistan
     kills dozens of terrorists, including high-value targets ‘linked’ to
     Reko Diq attack" (2026-12-08) — the claim, with whose claim it is taken
     off, in the channel's own voice. */
  const asFact = line => saysWhoSays(headline) && !saysWhoSays(line);
  const theirs = (t => (t && !asFact(t) ? t : null))(fit(standfirstFor(
    items.filter(i => i !== c.lead && sharesASubject(i.title, c.lead.title)).map(i => makeHeadline(i.title).display),
    headline, { avoid, statements: true })));
  if (theirs) return withMore({ summary: theirs, summaryFrom: 'headline', details: more(theirs), ...read }, article, headline, avoid);
  return { summary: null, summaryFrom: null, details: [] };
}
