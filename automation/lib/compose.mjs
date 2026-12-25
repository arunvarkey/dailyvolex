/* What each card says, and what it looks like — decided in one pure place.
 *
 * These choices were buried inside render.mjs's URL builder, mixed in with a
 * headless Chrome and a local HTTP server, which meant the only way to ask
 * "does this headline get the stat layout, and what will the blind reader be
 * told?" was to render it and look. They are decisions, not drawing: the
 * layout, the figure, the backdrop and the description are all functions of
 * the story.
 *
 * Pure. No network, no disk, no clock. A card spec goes in one end and the
 * renderer turns it into pixels; nothing here knows how.
 *
 * It mutates the story it is given — `layout`, `stat`, `backdrop` and `alt`
 * are recorded on it — because those choices belong to the edition. The
 * approval issue has to be able to say what is behind a headline, and the
 * description has to match what was actually drawn. Before this, alt text
 * called every card "a plain brand design" because nothing wrote the choice
 * down.
 */

import { backdropFor } from './imagery.mjs';
import { statFor, prefersStat } from './statcard.mjs';
import { altForStory, altForCover, altForClosing } from './alttext.mjs';
import { creditToShow } from './credit.mjs';

const PAPER_THEMES = new Set(['paper', 'ivory', 'slate', 'sweep']);
import { standfirst, sameThing, namesAnOutlet, citesANewsroom, cutMidWord } from './voice.mjs';
import { marksFor, MOST_LINES } from './detail.mjs';

/* What goes behind this card when there is no photograph. */
export function backdropOf(story, opts = {}) {
  // A correction is never illustrated. The first one rendered came out over a
  // market chart, because the text it was correcting said "Sensex" and
  // "points" — a chart behind an apology is decoration, and a chart that
  // looks like the figure we got wrong is worse than decoration.
  if (story.kind === 'correction') return 'editorial';
  // An explicit --bg is an instruction and overrides the per-story choice;
  // the default must not, or every card gets the chart again.
  if (opts.bgExplicit) return opts.bg;
  return backdropFor(story.display || story.headline, story.topic);
}

/* One story card.
 *
 * A headline that is really about a number gets the stat layout: one huge
 * figure, with the headline underneath in full. Every card in a post being
 * the same shape is most of why a long post reads flat.
 *
 * Everything on the card is lifted verbatim — the figure is a substring of
 * the headline and so is the label. Rewriting a headline to fit a layout
 * would be inventing, and this channel only ever removes.
 */
export function composeStory(story, opts = {}) {
  // `noStat` is for callers that show the figure somewhere else — the post
  // that gives it a card of its own, and the reel, which has one card for the
  // whole duration and wants the headline on it.
  const stat = !opts.noStat && prefersStat(story)
    ? statFor(story.display || story.headline) : null;
  story.layout = stat ? 'quote' : (opts.layout || 'breaking');
  story.stat = stat;
  // A photograph covers the whole frame, so the backdrop behind it never
  // shows; without one, the choice of backdrop is part of what the card says.
  story.backdrop = story.photo ? null : backdropOf(story, opts);

  const params = {
    auto: '1',
    layout: story.layout,
    theme: opts.theme,
    ratio: opts.ratio,
    category: story.category,
    // The outlet's own capitalisation. The card decides whether to shout it.
    headline: story.display || story.headline,
    /* No `source`. Other newsrooms are not named on the cards — the owner's
       instruction. They are still on the story, still counted for
       corroboration, and still in the approval issue; this is about the
       published graphic, not the record. */
   
    bg: story.backdrop || opts.bg,
  };
  if (stat) {
    params.stat = stat.stat;
    params.statlabel = stat.label;
    // The headline in full, below the figure. The card never shows a number
    // without the sentence that explains it.
    params.context = story.display || story.headline;
  }
  if (opts.posy != null) params.posy = String(opts.posy);
  /* The photograph, credited only where a licence requires it.
   *
   * An outlet's own picture used to carry "Photo: Reuters" along its bottom
   * edge. That is a newsroom's name on a published card and it is gone. A
   * Commons picture still carries "File photo: Jane Doe / CC BY 2.0",
   * because that is a photographer and a licence rather than a news agency,
   * and the licence requires it. lib/credit.mjs holds the rule.
   *
   * What the outlet credit was FOR has not gone away with it: those pictures
   * are used without a licence. The approval issue still says so, in those
   * words, on every run, before the owner approves anything. */
  if (story.photo) {
    params.img = story.photo.path;
    const credit = creditToShow(story.photo);
    if (credit) params.credit = credit;
  }

  // The house themes are paper; so is the renderer's default when none is
  // named. Only the old dark themes have a backdrop worth describing.
  story.alt = altForStory(story, { paper: !opts.theme || PAPER_THEMES.has(opts.theme) });
  return { kind: 'story', story, params, alt: story.alt };
}

/* The cover: one card carrying every headline — the classic daily-roundup
   format, and a better fit than a single Breaking card when there is no video
   behind it. */
export function composeCover(stories, opts = {}) {
  const params = {
    auto: '1', layout: 'stories', theme: opts.theme, ratio: opts.ratio,
    label: opts.label, date: opts.date, bg: opts.bg,
    // The outlet's own capitalisation, untouched.
    item: stories.map(s => s.display || s.headline),
  };
  return { kind: 'cover', params,
           alt: altForCover({ stories, sectionLabel: opts.label }) };
}

/* The last slide of every carousel.
 *
 * A post used to stop dead on its final story, which is the moment someone
 * has just given you their whole attention and is deciding whether to follow.
 * It says what the channel does rather than shouting FOLLOW, because what
 * this channel does is the reason to follow it. */
export function composeClosing(opts = {}) {
  const params = {
    auto: '1', layout: 'stories', theme: opts.theme, ratio: opts.ratio,
    label: 'FOR MORE LIKE THIS', date: opts.date, bg: 'editorial',
    // Each of these has to be checkable by a reader. Two were not: the cards
    // no longer name the outlets, and the pictures are not openly licensed.
    item: [
      'India and the world',
      'Business, technology and science',
      'The day\u2019s news, hour by hour',
      `Follow ${opts.handle || '@dailyvolex'}`,
    ],
  };
  return { kind: 'closing', params, alt: altForClosing(opts) };
}

/* Every card of one section's post, in slide order: a cover, a card per
   story, then the closing card. The renderer walks this list and draws it. */
export function composeSection(stories, opts = {}) {
  return [
    composeCover(stories, opts),
    ...stories.map(s => composeStory(s, opts)),
    composeClosing(opts),
  ];
}

/* The card specs for a reel: the same cards, upright. The stories keep the
   layout and backdrop they were already given, so a reel can never show a
   different card from the carousel it belongs to. */
export function composeReel(stories, opts = {}) {
  /* No contents page.
   *
   * The carousel opens on a cover listing every headline, which is what
   * earns the tap: you can see what you are about to swipe through. A reel
   * is not swiped, it is scrolled past, and the opening seconds are the only
   * ones most people see. A list of three headlines held for four and a half
   * seconds is a setup before the payoff, and four and a half seconds is a
   * long time to show somebody a contents page.
   *
   * So the reel opens on the lead story — the actual news, in the editorial
   * order the section already decided. Dropping the cover also takes the
   * whole thing from about nineteen seconds to about fourteen, which is
   * where short video completes best. */
  return composeSection(stories, { ...opts, ratio: '9:16' })
    .filter(spec => spec.kind !== 'cover');
}

/* A spec's parameters as a query string. `item` repeats, which is how the
   cover and closing cards carry a list. */
export function toQuery(params) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v == null) continue;
    if (Array.isArray(v)) for (const one of v) q.append(k, one);
    else q.set(k, String(v));
  }
  return q;
}

/* ── One story, one post ──────────────────────────────────────────
 *
 * A section carousel put six unrelated stories behind one cover: you tapped
 * for the first and swiped past five you had not chosen. A post about one
 * thing can be judged on its own, shared on its own, and corrected on its
 * own.
 *
 * One card is the normal case — a headline over a photograph is a complete
 * post. More only when the story has more IN IT: a figure worth showing at
 * the size of the frame, and then the provenance that figure should be read
 * with. Never two, because a second card with no third reads as a post that
 * was cut short.
 */

/* composeProvenance is gone.
 *
 * It built a card headed WHO REPORTED THIS: the outlets by name, who owns
 * them, and the photograph's credit. It was written when naming the
 * newsrooms was the point of the channel, and nothing has called it since
 * the post became three cards — the follow card took its place.
 *
 * It is deleted rather than left sitting there because it is now the one
 * function in this file that would put a newsroom's name on a published
 * card, and an unused function is one import away from being a used one.
 * The git history has it if the decision is ever reversed. */

/* Is there a figure in this headline worth a card of its own? */
export function figureIn(story) {
  return prefersStat(story) ? statFor(story.display || story.headline) : null;
}

/* The figure, at the size of the frame, with the headline under it. */
export function composeFigure(story, opts = {}) {
  const stat = figureIn(story);
  if (!stat) return null;
  return {
    kind: 'figure',
    params: {
      auto: '1', layout: 'quote', theme: opts.theme, ratio: opts.ratio,
      bg: story.backdrop || opts.bg || 'editorial',
      // The kicker the lead card carries. Without it this card printed the
      // app's sample text — BREAKING NEWS — over every figure.
      category: story.category || opts.label || 'NEWS',
      stat: stat.stat, statlabel: stat.label,
      context: story.display || story.headline,
    },
    alt: `A card from ${opts.handle || '@dailyvolex'} showing the figure ${stat.stat}`
       + `${stat.label ? ' ' + stat.label : ''} very large, above the headline`
       + ` “${story.display || story.headline}”.`,
  };
}

/* Card 2: the detail.
 *
 * The first card is a headline over a photograph — it earns the swipe. This
 * is what the swipe is FOR, so it has to pay. In order of what pays best:
 *
 *   1. a line an outlet published about the story — a standfirst, or
 *      failing that a second newsroom's own headline for the same event,
 *      which nearly always adds a fact the first one left out;
 *   2. the figure, when the story is really about a number.
 *
 * And when there is neither, nothing. This used to insist on returning
 * something, on the grounds that two cards looks broken rather than brief;
 * what it returned was the photograph from card one over half a card of
 * blank paper, which looks broken rather than anything else.
 */
/* The second thing a post says, or nothing.
 *
 * One function, because two places print it — the second card and the
 * caption — and a line that was refused for the card (it names an outlet,
 * or only says the headline again) must not turn up under the picture
 * instead. */
export function secondLineOf(story) {
  const headline = story?.display || story?.headline || '';
  /* The outlet's own line — a standfirst as well as a full sentence, since
     that is how a newspaper sets one and refusing it left the stories that
     had a real second line with a blank second card.
   *
   * Checked once more here for an outlet's name, because this is the last
   * place before it is drawn: the summary may have come from an older
   * edition, or from a correction, that never went through the choosing. */
  const names = story?.sourceNames?.length ? story.sourceNames
    : String(story?.source || '').split('·');
  const sentence = standfirst(story?.summary, { headline });
  if (!sentence || namesAnOutlet(sentence, names)) return '';
  // Nor one that names a newsroom that did not carry it: "…, Xinhua
  // reported" is an agency's name on the card all the same.
  if (citesANewsroom(sentence)) return '';
  // Not when it only says the headline again. A second card that repeats the
  // first is the swipe not paying.
  return sameThing(sentence, headline) ? '' : sentence;
}

/* Every line the second card carries: the one above, and then what the
 * story's newsrooms published that adds to it (lib/detail.mjs chose them
 * when the story was picked, and they are stored on it).
 *
 * Checked again here, each of them, for the same reason the first is: this
 * is the last place before a line is drawn, and a story may have come from
 * an edition made before a rule existed. The first line is never dropped
 * for the sake of the others; the others are dropped one by one.
 */
export function detailLinesOf(story) {
  const first = secondLineOf(story);
  // One written by hand here, whose first line says the headline again, loses that line and not the rest of them: the Bank of India's post was a
  // cover and "Follow", with three good lines never drawn (2026-12-25).
  if (!first && !story?.byHand) return [];
  const headline = story?.display || story?.headline || '';
  const names = story?.sourceNames?.length ? story.sourceNames
    : String(story?.source || '').split('·');
  const out = first ? [first] : [];
  for (const raw of (Array.isArray(story?.details) ? story.details.slice(1) : [])) {
    const line = String(raw || '').trim();
    if (!line || out.length >= MOST_LINES) continue;
    if (namesAnOutlet(line, names) || citesANewsroom(line)) continue;
    // Not one a feed cut off in the middle of a word (lib/voice.mjs).
    if (cutMidWord(line, headline)) continue;
    if (sameThing(line, headline) || out.some(l => l === line || sameThing(l, line))) continue;
    out.push(line);
  }
  return out;
}

/* The cards after the second, when the owner asked for more of a story
 * (lib/revise.mjs; the lines are chosen by lib/detail.mjs and stored on the
 * story as `more`, a list of cards, each a list of lines).
 *
 * Checked here once more, line by line, like the second card's: nothing
 * that names an outlet, nothing a card before it already says. A card left
 * with no line is not drawn. Two at most — a post is a story, not the
 * article.
 */
export const MOST_MORE = 3;
export function moreLinesOf(story) {
  const second = detailLinesOf(story);
  if (!second.length) return [];
  const headline = story?.display || story?.headline || '';
  const names = story?.sourceNames?.length ? story.sourceNames
    : String(story?.source || '').split('·');
  const said = [...second];
  const cards = [];
  for (const card of (Array.isArray(story?.more) ? story.more : [])) {
    if (cards.length >= MOST_MORE) break;
    const out = [];
    for (const raw of (Array.isArray(card) ? card : [])) {
      const line = String(raw || '').trim();
      if (!line || out.length >= MOST_LINES) continue;
      if (namesAnOutlet(line, names) || citesANewsroom(line) || cutMidWord(line, headline)) continue;
      if (sameThing(line, headline) || said.some(l => l === line || sameThing(l, line))) continue;
      out.push(line);
      said.push(line);
    }
    if (out.length) cards.push(out);
  }
  return cards;
}

export function composeMore(story, opts = {}) {
  const headline = story.display || story.headline || '';
  return moreLinesOf(story).map(lines => {
    const marks = marksFor(lines);
    return {
      kind: 'more',
      params: {
        auto: '1', layout: 'detail', theme: opts.theme, ratio: opts.ratio,
        kicker: story.category || opts.label || 'NEWS',
        detail: lines.join('\n'),
        ...(marks.length ? { mark: marks } : {}),
        bg: story.backdrop || opts.bg || 'editorial',
        foot: headline,
      },
      alt: `A text card from ${opts.handle || '@dailyvolex'}. It reads: “${lines.join(' ')}”`
         + ` Underneath, in small type, the headline: “${headline}”.`,
    };
  });
}

export function composeDetail(story, opts = {}) {
  const headline = story.display || story.headline || '';
  const lines = detailLinesOf(story);
  const sentence = lines.join(' ');

  if (sentence) {
    const marks = marksFor(lines);
    return {
      kind: 'detail',
      params: {
        auto: '1', layout: 'detail', theme: opts.theme, ratio: opts.ratio,
        kicker: story.category || opts.label || 'NEWS',
        // A paragraph a line: each is a sentence somebody published whole.
        detail: lines.join('\n'),
        // And first, set apart, a line in the channel's own words, where the
        // post has one (lib/ours.mjs: checked against these lines).
        ...(story.ours ? { ours: story.ours } : {}),
        // The dates and figures in them, to be picked out in the accent.
        ...(marks.length ? { mark: marks } : {}),
        bg: story.backdrop || opts.bg || 'editorial',
        /* No photograph. It carried the same one as card one — "the same
           scene, read twice" — and the owner's answer to that was that it is
           the same image twice. The picture is on the first card, once. This
           one is a page of type, with the story's headline as its running
           foot so that it still says what it is about when it is sent on by
           itself. */
        foot: headline,
      },
      // What is on the card and nothing about where it came from: the line,
      // and the headline it sits under.
      alt: `A text card from ${opts.handle || '@dailyvolex'}. It reads: “${story.ours ? story.ours + ' ' : ''}${sentence}”`
         + ` Underneath, in small type, the headline: “${headline}”.`,
    };
  }

  const figure = composeFigure(story, opts);
  if (figure) return figure;

  /* Nothing published to quote and no figure to show: no second card.
   *
   * There was a fallback here — "the photograph, given the whole frame" — and
   * on the paper cards it was never the whole frame. It was the same picture
   * in the same band as card one, with the headline taken away and nothing
   * put in its place: half a card of blank paper, on five of the ten posts in
   * the live run of 2026-12-04. A swipe that lands on the photograph you have
   * just looked at, with less on it, is the swipe not paying.
   *
   * A post is two cards when there are two things to say. */
  return null;
}

/* Card 3: the ask.
 *
 * A post that stops dead on its last fact wastes the one moment somebody has
 * given it their whole attention. The three lines are the channel's actual
 * difference rather than the word "follow" said louder — somebody deciding
 * whether to follow a news account is deciding whether to believe it.
 */
export function composeFollow(opts = {}) {
  const handle = opts.handle || '@dailyvolex';
  /* Nothing here about how the channel is made.
   *
   * These were three lines of process — how many newsrooms stand behind a
   * story, who reads it before it goes out, what happens to mistakes. They
   * were true, and the owner's instruction is that the channel does not
   * describe its own production anywhere a reader can see. A reader deciding
   * whether to follow is not asking how it is made; they are asking what
   * they will get, and what to do. So that is what the card says. */
  // One an hour now, and the card says so: a promise of "morning and
  // evening" on a post that went out at one in the afternoon is the channel
  // contradicting itself on its own closing card.
  const promise = 'The day\u2019s news, hour by hour';
  const share = 'Know someone who should see this? Send it to them.';
  const beats = 'India · World · Business · Technology · Science';
  return {
    kind: 'follow',
    params: {
      auto: '1', layout: 'follow', theme: opts.theme, ratio: opts.ratio,
      handle, promise, share, beats,
      // The dark layout still draws a short list; it gets the same subjects.
      point: ['India and the world', 'Business, technology and science'],
      bg: 'editorial',
    },
    alt: `A closing card. It reads: For more like this, follow ${handle}`
       + ` — the day's news, hour by hour. ${share}`
       + ` Along the foot: ${beats.replace(/ · /g, ', ')}.`,
  };
}

/* The whole post for one story: three cards, always.
 *
 * It used to be one card, or three when the story had a figure in it. One
 * card gives a reader nothing to do and gives the account nowhere to ask for
 * anything; three is the shape the owner asked for and the shape a carousel
 * is good at — the hook, the substance, the ask.
 *
 * Always three, never a variable number: a post that is sometimes one card
 * and sometimes three has no form, and an account whose posts have no form
 * reads as a feed rather than as a publication.
 */
export function composeStoryPost(story, opts = {}) {
  /* A correction is one card and stays one card. Appending "follow us for
     more" to an apology is the single tackiest thing this channel could do,
     and a correction has no second card to offer: the whole content is that
     we got something wrong. */
  if (story.kind === 'correction') return [composeStory(story, opts)];

  // Composed first because it records the backdrop and the layout on the
  // story, which cards 2 and 3 read. It also takes `noStat` because the
  // figure, when there is one, belongs on card 2 at the size of the frame —
  // not shrunk onto the card that is carrying the photograph.
  const lead = composeStory(story, { ...opts, noStat: Boolean(figureIn(story)) });
  const detail = composeDetail(story, opts);
  // Two cards when the story genuinely has no second thing to show. A card
  // invented to reach three would be padding, and padding is visible.
  // And one or two more after the second, only where the owner asked.
  return detail ? [lead, detail, ...composeMore(story, opts), composeFollow(opts)] : [lead, composeFollow(opts)];
}
