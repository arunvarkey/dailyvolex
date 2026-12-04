/* Describing a card for someone who cannot see it.
 *
 * A news account that publishes images without alt text excludes blind
 * readers from the news. Instagram takes `alt_text` when an image container
 * is created, and we already hold everything needed to write a good one: the
 * category, the headline, who reported it, and what is behind the text.
 *
 * What makes this different from decorative alt text is that the headline IS
 * the content. A sighted reader gets the whole story from the card; so should
 * everyone else. The description therefore leads with the words on the card,
 * not with "an image of".
 *
 * The imagery is described last and briefly. It matters — a photograph is
 * part of what the card communicates, and a reader is entitled to know a
 * library picture is not a photograph of the event — but it is not the story.
 */

import { creditToShow } from './credit.mjs';

const MAX = 1000;          // Instagram's limit for alt_text

function clip(s, n) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…';
}

/* What is behind the headline, in words. */
function backdropPhrase(story) {
  /* A photograph, credited aloud only where it is credited on the card.
   *
   * This used to end "credited to Reuters" whatever the picture was, because
   * it read whatever credit the card carried. An outlet's picture carries no
   * credit now, so neither does its description; a Commons picture still
   * carries the photographer and the licence, and a blind reader is told the
   * same thing a sighted one is shown. lib/credit.mjs decides which.
   *
   * What stays either way is the part that could otherwise mislead: that it
   * is a file picture, not a photograph of the event. */
  if (story?.photo) {
    /* Two different pictures, and for a long time one sentence for both.
     *
     * "A library photograph. It is not a photograph of this event" was
     * written when every picture came from Wikimedia, and it was true of
     * every one of them. It went on being said after the pictures started
     * coming from the outlets' own reports — so a blind reader was told that
     * a photograph of the man walking back into his country, taken that day
     * and published with the story, was not a photograph of the event.
     *
     * What can be said of an outlet's picture is where it came from, and
     * nothing about what it shows: that is not known from here, and some of
     * them are file pictures too. */
    if (story.photo.from === 'article')
      return 'The card carries the photograph published with the report.';

    const subject = story.photo.title ? clip(story.photo.title, 70) : null;
    const credit = creditToShow(story.photo);
    return `The card carries a library photograph`
      + (subject ? ` captioned “${subject}”` : '')
      + (credit ? `, ${credit.replace(/^File photo:\s*/i, 'credited to ')}` : '')
      + `. It is not a photograph of this event.`;
  }
  // What render.mjs actually chose. Saying "a plain brand design" for every
  // card was both vague and wrong — a generated market chart is a thing a
  // reader is entitled to know is generated, and the editorial backdrop is
  // not plain.
  switch (story?.backdrop) {
    case 'chart':
      return 'Behind the text is a generated market chart. It is decorative, not real data.';
    case 'editorial':
      return 'Behind the text is a brand graphic of concentric rings and a halftone pattern.';
    case 'particles':
      return 'Behind the text is a dark background with a faint particle pattern.';
    default:
      return 'Behind the text is a plain dark background.';
  }
}

/* A single story card. */
export function altForStory(story, { handle = '@dailyvolex' } = {}) {
  if (!story) return '';
  const headline = clip(story.display || story.headline, 320);
  const parts = [];

  parts.push(story.kind === 'correction'
    ? `A correction card from ${handle}.`
    : `A news card from ${handle}${story.category ? `, headed ${story.category}` : ''}.`);

  // A stat card puts one figure at the size of the whole frame. Someone who
  // cannot see it should be told that is the shape of the card, not just
  // handed the sentence.
  if (story.layout === 'quote' && story.stat?.stat)
    parts.push(`The figure ${story.stat.stat}${story.stat.label ? ' ' + story.stat.label : ''}`
      + ` is shown very large, above the headline.`);

  parts.push(`It reads: “${headline}”.`);

  /* Nothing about who reported it.
   *
   * This used to read "Reported by BBC News — 2 independent newsrooms",
   * which was a description of the attribution line printed on the card.
   * That line is gone from the card, and the outlets are not named on a
   * published post at all now. Describing one here would hand a blind
   * reader something no sighted reader is shown, which is the mirror of
   * the failure this file exists to prevent. */

  parts.push(backdropPhrase(story));
  return clip(parts.join(' '), MAX);
}

/* The cover of a carousel: the list of what is inside. */
export function altForCover(entry, { handle = '@dailyvolex' } = {}) {
  const stories = entry?.stories || [];
  const label = entry?.sectionLabel || 'Top stories';
  const heads = stories.map(s => clip(s.display || s.headline, 150));

  // The cover's whole job is to list the headlines, so the description does
  // the same rather than saying "a cover image".
  const lead = `The cover card of a ${handle} post headed ${label},`
    + ` listing ${heads.length} ${heads.length === 1 ? 'headline' : 'headlines'}:`;
  return clip([lead, heads.map((h, i) => `${i + 1}. ${h}`).join(' ')].join(' '), MAX);
}

/* The closing card, which carries no story — it says how the channel works. */
export function altForClosing({ handle = '@dailyvolex' } = {}) {
  /* Two of the four claims here were false. The cards do not name the
     outlets any more, and the pictures are not openly licensed — they are
     the outlets' own photographs, used without one. Omitting a credit is a
     decision the owner made; telling a reader the picture is licensed when
     it is not would be a different thing entirely. */
  return `The closing card of a ${handle} post. It lists how these posts are made:`
    + ' every story is carried by two or more independent newsrooms; nothing is'
    + ' posted without a person reading it first; and corrections are posted in'
    + ' the open rather than deleted.';
}

/* Alt text for every slide of a rendered entry, in slide order. */
export function altForEntry(entry, opts = {}) {
  if (!entry) return [];
  const stories = entry.stories || [entry];
  const slides = entry.images || (entry.image ? [entry.image] : []);
  if (!slides.length) return [];

  // A carousel is a cover, a card per story, then the closing card; a single
  // card has neither. Built to the slide count rather than to `kind`, so the
  // breaking watch and corrections stay right — and so a slide can never go
  // out undescribed because the shape changed underneath this.
  const out = slides.length === stories.length
    ? stories.map(s => altForStory(s, opts))
    : [altForCover(entry, opts), ...stories.map(s => altForStory(s, opts))];

  while (out.length < slides.length) out.push(altForClosing(opts));
  return out.slice(0, slides.length);
}
