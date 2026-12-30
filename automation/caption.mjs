#!/usr/bin/env node
/* Build the Instagram caption from the rendered shortlist.
 *
 * Every claim in the caption is a sentence an outlet published — the
 * headline, and the line under it when there is one. Nothing is
 * characterised, predicted or editorialised: an account that starts
 * interpreting news is one bad inference away from a correction it cannot
 * issue. What the channel adds in its own voice is only what it asks of the
 * reader — a question, a share, a follow — and none of it says anything
 * about the story.
 */

import { IN_BIO, IN_BIO_LINE } from './lib/readmore.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { correctionCaption } from './correct.mjs';
import { writeFile } from 'node:fs/promises';
import { load, save, dirFor, attachPost, saveInPlace } from './lib/edition.mjs';
import { secondLineOf, detailLinesOf } from './lib/compose.mjs';
import { tagLine } from './lib/tags.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');

/* Hashtags: the story's own names and places, and where it is — five at
 * most (lib/tags.mjs).
 *
 * They used to follow the feed a story arrived on, so an India story read
 * from a world feed was tagged #worldnews, and every post carried eight of
 * them led by #breakingnews — on stories that were not breaking. Then every
 * post carried the same four, "#dailyvolex #news #india #indianews", which
 * sit on millions of posts a day and find nobody (2026-12-18). */
const tagsFor = stories => tagLine(stories);

/* Asking the reader something, where it is decent to.
 *
 * A post that is answered is shown to more people, and somebody who has
 * answered once comes back to see who replied. So the caption asks — one
 * plain question, the same kind a person would ask across a table, and
 * never one with the answer already in it. "Thoughts?" under a headline
 * about a policy invites an argument the question did not take a side in.
 *
 * Not under a story about people being killed or hurt. "What do you make
 * of this?" beneath a death toll is the channel treating a funeral as
 * content, and no amount of reach is worth reading like that.
 *
 * Which question is chosen by the headline itself, so the same story always
 * gets the same one and a morning's posts do not all end identically. */
const GRAVE = /\b(deadl(y|iest)|disasters?|griev(e|es|ed|ing)|bereaved|survivors?|tragedy|tragic|trapped|funerals?|missiles?|projectiles?|attacks?|kill(s|ed|ing)?|dead|dies|died|deaths?|death toll|wounded|injured|massacre|shooting|gunman|gunmen|airstrikes?|air strikes?|bombing|bombed|hostages?|terror(ist|ists|ism)?|militants?|rape[ds]?|murder(s|ed)?|suicide|crash(es|ed)?|drown(s|ed)?|funeral|mourns?|victims?|quake|earthquake|flood(s|ed|ing)?|cyclone|landslide|stampede|collapse[ds]?|fire|blaze|blast|explosion|abuse[ds]?|assault(s|ed)?|missing|kidnap\w*|abduct\w*|raping|rapists?|molest\w*|attack(s|ed|ers?)?|war|famine|hunger|starv\w+|refugees?|abortions?|slaughter\w*|critically(?!\s+endangered)|in critical|people critical|plough(s|ed)? into|(?<!\d\s)runs? over)\b/i;   // not a score: "won by 96 runs over New Zealand" (30 December 2026)
/* “Does this change anything for you?” is only asked where it could: a price,
 * a rule, a journey, an exam, the app in your hand. It was put under a
 * pelican, a batter's century and a football captaincy (2026-12-22). */
const YOURS = /\b(prices?|fares?|tolls?|tax(es)?|gst|fees?|interest rates?|repo rate|loans?|emi|salar(y|ies)|wages|pensions?|jobs?|recruitment|visas?|passports?|exams?|results|schools?|colleges?|universit(y|ies)|holidays?|trains?|railways?|metro|flights?|airports?|airlines?|trains|roads?|traffic|weather|rain|fog|heatwave|cold wave|power cuts?|electricity|water supply|petrol|diesel|lpg|gas cylinders?|gold|banks?|upi|aadhaar|ration|insurance|vaccines?|medicines?|facebook|instagram|whatsapp|youtube|passwords?|scams?|data (theft|breach)|foreigners|rules?)\b/i;
const QUESTIONS = [
  'What do you make of this? Tell us in the comments.',
  'Does this change anything for you? Tell us in the comments.',
  'Is this being talked about where you are? Tell us in the comments.',
];
/* `rest` is everything else the post says or its newsroom said — the headline
 * it had before ours, our own line, the lines on its cards. Our headlines are
 * plainer than the newsrooms' (2026-12-22), and one that leaves out the word
 * “killed” does not make the story one to ask about. */
export function questionFor(headline, rest = '') {
  const h = String(headline || '');
  if (!h || GRAVE.test(h) || GRAVE.test(String(rest || ''))) return '';
  let n = 0;
  for (const ch of h) n = (n * 31 + ch.codePointAt(0)) >>> 0;
  const from = YOURS.test(h) ? QUESTIONS : QUESTIONS.filter(q => !/for you\?/.test(q));
  return from[n % from.length];
}
/* What a story's Reel ends on: the question written for it, or the general one; nothing where none may be asked. */
export const endingOf = story => {
  const q = questionFor(story?.display || story?.headline, theRest(story || {}));
  return q ? story.ask || q.replace(/\s*Tell us in the comments\.$/, '') : null;
};
/** Everything a post's reader is told beside its headline, for questionFor. */
export const theRest = entry => [entry.theirHeadline, entry.original, entry.ours, entry.summary, entry.hook, ...(entry.told || []),
  ...[entry.details, entry.more, entry.more2].flat()].filter(x => typeof x === 'string').join(' ');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1] : fallback;
}
const FLAG = n => process.argv.includes(`--${n}`);

export function buildCaption(entry, { handle = '@dailyvolex' } = {}) {
  // A correction says what was wrong and what is right, and links the post it
  // corrects. It has its own shape because none of the rest applies: there is
  // no outlet to attribute and no topic hashtags to carry.
  if (entry.kind === 'correction') return correctionCaption(entry, { handle });

  const lines = [];

  // A carousel carries the same several stories as a digest; only the shape of
  // the image differs. Without this it fell through to the single-story branch
  // and the caption read "3 stories" instead of naming them.
  if (entry.kind === 'digest' || entry.kind === 'carousel') {
    // A section post says which section it is. "Today's top stories" over a
    // BUSINESS card claims a prominence those stories were not given — they
    // are the day's business news, which is a different statement.
    const label = entry.sectionLabel;
    lines.push(label && entry.section !== 'top'
      ? label[0] + label.slice(1).toLowerCase() + ' today'
      : `Today's top stories`, '');
    for (const s of entry.stories) lines.push(`• ${s.display || s.headline}`);
  } else {
    // No trailing blank: the share block below opens with one, and the
    // "Sources:" line that used to sit between them is gone.
    const headline = entry.display || entry.headline;
    lines.push(headline);
    // The line in our own words, where the post has one (lib/ours.mjs),
    // straight under the headline: it is what the post is about, said by us.
    if (entry.ours) lines.push('', entry.ours);
    /* The second line, when the post has one.
     *
     * The caption was the headline and then straight to "send it to
     * somebody" — the only thing under the picture was the thing already
     * printed on it. The line on the second card is a sentence somebody
     * published about the story, and it belongs here too: it is what a
     * reader who does not swipe gets, and it is the text the post is found
     * by. The same function chooses it for both, so the caption never
     * carries a line the card refused. */
    // Every line the second card carries, as one paragraph: the card's
    // own function chooses them, so the caption says what the card says.
    const second = detailLinesOf(entry).join(' ');
    if (second) lines.push('', second);
    const ask = questionFor(headline, theRest(entry));
    // The question written for this story, where there is one (told.mjs --ask), and never where none may be asked.
    if (ask) lines.push('', entry.ask ? `${entry.ask} Tell us in the comments.` : ask);
  }

  /* No outlet is named here.
   *
   * The caption used to end "Sources: BBC News, Al Jazeera" and the cards
   * used to carry the same line. The owner decided the channel names no
   * newsroom anywhere a reader can see, and this was the last published
   * place that still did.
   *
   * What goes in its place is nothing, not a substitute. The corroboration
   * promise is still made — on the third card of every post, where it is a
   * count rather than a list — and the count names nobody. Writing it here
   * as well would be making the removed line's argument in different words.
   *
   * The outlets are still recorded, and still shown to the one person who
   * decides: the approval issue and the phone app both name them, with who
   * owns them and how many are behind the story. That is where the
   * attribution does its work. Taking it off the published post does not
   * take it out of the record. */

  /* The two things a caption is actually for, after the story itself.
   *
   * "Follow for the day's news" describes a schedule. Somebody who has just
   * read one story is deciding whether there will be more like it, so that
   * is what it says now.
   *
   * The share line is first because a share reaches people who have never
   * seen the account, and a follow only reaches somebody already looking at
   * it. It asks for something specific — send it to one person — rather than
   * "share if you agree", which is the register this channel does not use. */
  lines.push('',
    // By the story where it says whom (told.mjs --send): "Know someone going to Kashmir?" is somebody you can think of.
    entry.send ? `Know ${entry.send}? Send it to them.` : 'Know someone who should see this? Send it to them.',
    // Where the rest of the story is — said only once the page's address
    // really is in the bio (lib/readmore.mjs).
    ...(IN_BIO ? [IN_BIO_LINE] : []),
    // Nothing about how it is made. This line has ended "with the outlets
    // named" and then "two or more newsrooms behind every story"; the owner's
    // instruction is that the channel does not describe its own production,
    // and what a reader is being offered is the stories.
    `Follow ${handle} for more stories like this, hour by hour.`,
    '');

  lines.push(tagsFor(entry.stories || [entry]));

  return lines.join('\n').slice(0, 2200);
}

/* A caption per post, written beside its slides.
 *
 * Named by the post rather than the section, because a section is no longer
 * one post: it is a post per story. Matching a caption to a post by index
 * was one more place for the wrong caption to end up on the right picture,
 * which is exactly what happened when sections landed and the breaking watch
 * kept reading caption-1.txt. The path is recorded on the post, so nothing
 * reconstructs it from a convention.
 */
function entryFor(section, post) {
  const story = (section.stories || []).find(
    s => (s.display || s.headline) === post.story) || (section.stories || [])[0] || {};
  return {
    kind: story.kind === 'correction' ? 'correction' : 'story',
    section: section.id,
    sectionLabel: section.label,
    ...story,
    sourceNames: story.sourceNames || (story.source ? [story.source] : []),
  };
}

async function main() {
  const edition = await load(ROOT, arg('edition'));
  const only = arg('section');

  for (const section of edition.sections) {
    if (only && section.id !== only) continue;
    for (const post of (section.posts || [])) {
      // The reel carries the caption of the post it belongs to; it is
      // written when that post is.
      if (post.kind !== 'carousel') continue;
      const rel = `${dirFor(edition.id)}/caption-${post.id}.txt`;
      const caption = buildCaption(entryFor(section, post));
      await writeFile(join(ROOT, rel), caption, 'utf8');
      attachPost(edition, section.id, { ...post, caption: rel });
      console.log(`${post.id.padEnd(14)} -> ${rel}`);
      // Its moving Reel says the same words (motion.mjs copies them when it
      // attaches the film), so it is written again with them.
      for (const film of (section.posts || []).filter(p => p.kind === 'video' && p.of === post.id && p.caption)) {
        // …and the 5 Ws open on their question, as motion.mjs wrote them (2026-12-22: the
        // question was lost when the captions were written again).
        const story = (section.stories || []).find(st => (st.display || st.headline) === post.story);
        const hook = film.explain && story?.fivew?.hook ? `${story.fivew.hook} The 5 Ws.\n\n` : '';
        await writeFile(join(ROOT, film.caption), hook + caption, 'utf8');
        console.log(`${film.id.padEnd(14)} -> ${film.caption}`);
      }
    }
    // A reel takes the caption of the story it was made from.
    const reel = (section.posts || []).find(p => p.kind === 'reel');
    if (reel) {
      const lead = (section.posts || []).find(p => p.kind === 'carousel');
      if (lead?.caption) attachPost(edition, section.id, { ...reel, caption: lead.caption });
    }
  }

  // `--in-place` for an edition that is being changed, not made: the phone
  // is not pointed at it (lib/edition.mjs, saveInPlace).
  await (FLAG('in-place') ? saveInPlace : save)(ROOT, edition);
}

if (process.argv[1] && process.argv[1].endsWith('caption.mjs')) {
  main().catch(err => { console.error('caption failed:', err.message); process.exit(1); });
}
