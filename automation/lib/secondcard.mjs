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

import { sameStory } from './select.mjs';
import { makeHeadline } from './headline.mjs';
import { standfirstFor, plainText, citesANewsroom } from './voice.mjs';
import { detailsFor, fromTheArticle, withoutDateline, isFurniture } from './detail.mjs';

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
function reportsOf(c) {
  const items = (c.items || []).filter(i => i === c.lead || sameStory(i.title, c.lead.title, 0.2));
  const avoid = [...(c.sourceNames || []), ...(c.items || []).map(i => i.source)];
  // A wire's dateline at the head of a summary is taken off before
  // anything is chosen from it: "BANJUL, Dec 5 -" went onto a card.
  const texts = [c.lead.summary, ...items.map(i => i.summary)].map(t => withoutDateline(plainText(t)));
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
export function secondCardFor(c, headline) {
  const { items, avoid, texts } = reportsOf(c);
  const article = c.article?.paragraphs?.length ? c.article : null;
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
  const fit = line => (line && !citesANewsroom(line) && !isFurniture(line) ? line : null);
  const own = fit(standfirstFor(texts, headline, { avoid }))
    /* The line the page sets under its own headline: a standfirst too, and
       for a story whose feed carried none it is the first one found. Held
       to the higher bar a second headline is, because that is what a page's
       description very often is — the headline again in other words. */
    || fit(article?.description
        ? standfirstFor([withoutDateline(article.description)], headline, { avoid, statements: true }) : null);
  if (own) return { summary: own, summaryFrom: 'standfirst', details: more(own), ...read };
  const theirs = fit(standfirstFor(
    items.filter(i => i !== c.lead).map(i => makeHeadline(i.title).display),
    headline, { avoid, statements: true }));
  if (theirs) return { summary: theirs, summaryFrom: 'headline', details: more(theirs), ...read };
  // Neither: the article's own opening, past the sentence that says the
  // headline again. Until it was read, this story had no second card.
  const lines = article ? fromTheArticle(article, headline, { avoid }) : [];
  return lines.length ? { summary: lines[0], summaryFrom: 'article', details: lines, ...read }
                      : { summary: null, summaryFrom: null, details: [] };
}
