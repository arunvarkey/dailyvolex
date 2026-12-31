/* A story written by hand from newsrooms' reports, for the two tools that take one: automation/from-video.mjs (the
 * owner's own film) and automation/from-story.mjs (news the lists did not bring). It comes in one shape,
 *
 *   { headline, ours, details[], more[], hook, told[], news, matters, cover, ask, category, section, published,
 *     sources: [{ source, title, link }], facts: [{ say, from[] }], scenes[], pages[], plate }   (plate: a Reel drawn from end to end, lib/scenes.mjs)
 *
 * and is held to what a story read from a list is held to (lib/ours.mjs), and to two newsrooms at least. Pure.
 */
import { whyNotOurs, whyNotHeadline, whyNotTold, whyNotWhole, whyNotOpening, whyNotCover, whyNotAsk, whyNotSend, whyNotLooked } from './ours.mjs';
import { whyNotScenes, whyNotPlate } from './scenes.mjs';
import { pageOf, reelOut } from './better.mjs';
import { toldAlready } from './select.mjs';
import { detailLinesOf } from './compose.mjs';
import { questionFor, theRest } from '../caption.mjs';

const host = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.hostname.replace(/^(?:www|m|amp)\./, '') : ''; } catch { return ''; } };
export const outletsOf = s => [...new Set((s?.sources || []).map(x => String(x?.source || '').trim()).filter(Boolean))];

/* What has to be there before any of it is read: two newsrooms, each with the page it said it on, and every part of a telling. */
/* "Ask what a camera could have seen of it" stood in the skill from 28 December 2026, and three more were told on the 31st with nothing for one to
   see (bird flu at a farm nobody had photographed, rules for old cars, a bank's scheme): a morning's making, and library pictures. So it is asked
   here. `camera`: what a photograph of THIS news shows; or `cards`: why there is none, and it goes in as cards, with no Reel. Pure. */
export function whyNoCamera(s) {
  const seen = String(s?.camera || '').trim(), none = String(s?.cards || '').trim();
  if (none) return none.length < 15 ? ['cards: why no photograph of it can be had, in words'] : [];
  return seen.length < 15 ? ['what could a camera have seen of it? "camera": what a real photograph of this news shows. If nothing, "cards": why, and it goes in without a Reel'] : [];
}
export function whyNotComplete(s) {
  const why = [], src = s?.sources || [];
  if (outletsOf(s).length < 2 || new Set(src.map(x => host(x?.link)).filter(Boolean)).size < 2) why.push('two newsrooms at least, each with its own page (sources: source, title, link)');
  if (src.some(x => !host(x?.link) || !String(x?.title || '').trim())) why.push('a source without its title or its https:// page');
  for (const k of ['headline', 'ours', 'hook', 'cover']) if (!String(s?.[k] || '').trim()) why.push(`no ${k}`);
  if (!(s?.details || []).length) why.push('no details for its cards');
  if (!(s?.told || []).length || !s.told[s.news - 1] || !s.told[s.matters - 1]) why.push('no telling, or it does not say which sentence is the news and which is why it matters');
  if (s?.published != null && Number.isNaN(Date.parse(s.published))) why.push('its day (published) cannot be read');
  if (s?.development != null && (String(s.development).trim().length < 25 || !s.published)) why.push('development: what has happened since the Reel that went out, in a sentence, and when (published)');
  return why;
}

export function storyOf(s, now = new Date()) {
  const outlets = outletsOf(s), at = now.toISOString(), kicker = s.category || 'INDIA';
  return {
    headline: s.headline, display: s.headline, original: s.sources[0].title, truncated: false, lostAttribution: false, usable: true,
    category: kicker, desk: s.section || 'india', conflicts: [], followsUp: null, source: outlets.join(' · '), sourceNames: outlets, corroboration: outlets.length,
    link: s.sources[0].link, summary: s.details[0], summaryFrom: 'article', details: s.details, more: s.more?.length ? [s.more] : [], sources: s.sources,
    titles: s.sources.map(x => x.title), published: s.published || at, section: s.section || 'india', tier: 'lead', score: 10, addedAt: at, layout: 'breaking',
    alt: `A news card from @dailyvolex, headed ${kicker}. It reads: “${s.headline}”.`,
    ours: s.ours, ownHeadline: true, coverLine: s.cover, hook: s.hook, told: s.told, whole: { news: s.told[s.news - 1], matters: s.told[s.matters - 1] },
    ...(s.development ? { development: String(s.development).trim() } : {}),
    toldAt: at, looked: (s.facts || []).map(f => ({ say: f.say, from: f.from })), ...(s.ask ? { ask: s.ask } : {}), ...(s.send ? { send: s.send } : {}), ...(s.pages?.length ? { picturePages: s.pages } : {}),
    ...(s.scenes?.length ? { scenes: s.scenes } : {}), ...(s.plate ? { plate: s.plate } : {}), byHand: true,
  };
}

export function whyNotFit(s, story, { maps = {}, icons = {} } = {}) {
  const say = (what, list) => (list || []).map(w => `${what}: ${w}`);
  return [
    ...(detailLinesOf(story).length ? [] : ['the cards: no line of it would be drawn, only the cover and the last page']),
    ...(s.facts || []).flatMap(f => say(`the fact “${f.say}”`, whyNotLooked(f.say, f.from))),
    ...say('the headline', whyNotHeadline(s.headline, { ...story, headline: story.original, display: story.original })),
    ...say('our line', whyNotOurs(s.ours, story)), ...say('the telling', whyNotTold(s.told, story)), ...whyNotWhole(s.news, s.matters, s.told),
    ...say('the hook', whyNotOpening(s.hook, story)), ...say('the cover', whyNotCover(s.cover, story)),
    // (told.mjs asked nothing under somebody hurt; a story written by hand did, of a child taken to a hospital, 2026-12-26.)
    ...(s.ask ? say('the question', [...(questionFor(story.display || story.headline, theRest(story)) ? [] : ['people were hurt in this story, or worse: nothing is asked under it']), ...whyNotAsk(s.ask, story)]) : []), ...(s.send ? say('whom to send it to', whyNotSend(s.send, story)) : ['whom to send it to: nobody is named (send: “someone …”)']), ...(s.scenes?.length ? whyNotScenes(s.scenes, story, { maps, icons }) : []), ...(s.plate ? whyNotPlate(s.plate, story, { maps, icons }) : []),
  ];
}

/* Told already: a Reel of it is out ("dont remake old posted reels"), or it is on offer in a list the app shows, whose own story is told instead. */
/* …and never under the very headline of one taken off: a post finds its story by its headline, and the cards of a custody death told again with its count
   put right were drawn from the wrong one (2026-12-25). `off`: the stories taken off. */
export function whyNotNew(story, { posted = [], near = [], off = [] } = {}) {
  const same = off.find(x => [x.display, x.headline].some(h => h && h === (story.display || story.headline)));
  const out = reelOut(story, posted, toldAlready), pages = new Set(story.sources.map(x => pageOf(x.link)));
  /* A real new development of a story whose own Reel went out before it is not that story again: Cuba's answer was refused because the bombing it
     answers, posted three hours earlier, still stood in the day's list (2026-12-28). One not posted yet is told anew in its own place instead. */
  const before = x => story.development && posted.length && !!reelOut({ ...x, development: undefined }, posted.filter(r => Date.parse(r.posted) < Date.parse(story.published)), toldAlready);
  const twin = near.find(x => !before(x) && [x.link, ...(x.sources || []).map(y => y.link)].some(u => u && pages.has(pageOf(u)))
    || !before(x) && [story.headline, story.original].some(h => toldAlready(h, [x.headline, x.original, x.display].filter(Boolean).map(title => ({ title })))));
  return [...(out ? [`a Reel of it went out already: “${String(out.title).replace(/\s*\(reel\)$/, '')}”`] : []), ...(twin ? [`it is on offer already: “${twin.display || twin.headline}”`] : []), ...(same ? ['one taken off has this very headline, and its cards would be drawn from that one: word it another way'] : [])];
}
