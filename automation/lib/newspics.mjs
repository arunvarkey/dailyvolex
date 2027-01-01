/* More of the news's own pictures for a Reel.
 *
 * The owner, 2026-12-20: "the pictures should be part of the news you can
 * always collect more pictures am i right make sure it matches the news".
 * Of the 21 pictures in that afternoon's eight Reels, 11 were the
 * newsrooms' photographs of the event; the other ten were file pictures —
 * a stepwell for "Gujarat" in the Surat fire, the Gateway of India for
 * "Maharashtra" in a derailment, Mbappé in a France shirt for a LaLiga
 * match he was not in. Most stories had two to four newsrooms, and their
 * photographs were not reached: three of the Bangladesh story's four came
 * through an aggregator's address, which opens no article, so nothing in
 * them was looked at.
 *
 * So a Reel's pictures are now the news's own, from three places, in turn:
 *   1. the story's newsrooms, each article opened — through the aggregator
 *      too (lib/roundabout.mjs), as the cards already do;
 *   2. the other newsrooms reporting the same event, found by asking Google
 *      News for it (lib/findstory.mjs, searchFeeds) — a report counts only
 *      when its headline names the same things: four of our words, two of
 *      them names, within two days of ours;
 *   3. a file picture only of the person the story is about — named in its
 *      headline or our own line — and never of a place: a city's skyline is
 *      not the news. The place is still said on the first shot, in words.
 *
 * Pure, but for the asking, which motion.mjs does.
 */

import { keyWords } from './select.mjs';
import { namingWords, postWords } from './findstory.mjs';

export const MORE_REPORTS = 12;            // other newsrooms' reports looked at, at most
export const REPORT_HOURS = 48;           // how far from ours a report of the same event may be

/* What to ask for the same event. A post's words are not a headline's:
   asked as a post, the Surat fire was "Textile Ichhapore Gujarat Sunday" —
   our line's capitals, a weekday among them — which no newsroom's headline
   holds all of. Asked instead: the headline's names with its two longest
   other words ("furniture warehouse Surat"), and the names of the headline
   and our line together, with the headline's longest word. Each ask two to
   five words; a search with more finds nothing. */
const NOT_A_NAME = /^(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|police|government|court|nine|seven|three|four|five|six|eight|ten|two)$/i;
/* A name is what our own line — written in sentence case, unlike a Title
   Case headline ("Man Arrested For Smashing CCTV") — writes with a capital
   where no sentence starts, or a headline's acronym. */
export function coverageAsks(story) {
  const head = String(story?.display || story?.headline || '');
  const ours = String(story?.line ?? story?.ours ?? '');
  const clean = w => w.raw.replace(/['’]s$/i, '');
  const ok = w => /^[\p{L}][\p{L}'’.-]{2,}$/u.test(w.raw) && !NOT_A_NAME.test(clean(w));
  const ow = postWords(ours).filter(ok);
  const named = new Set(ow.filter(w => w.score === 3).map(w => w.word));
  const theirs = keyWords(ours);
  const hw = postWords(head).filter(ok).map((w, i) => ({ ...w, i, name: named.has(w.word) || /^[A-Z]{2,5}$/.test(w.raw) }));
  const seen = new Set(), uniq = list => list.filter(w => { const k = clean(w).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  const inOrder = list => [...list].sort((a, b) => a.i - b.i).map(clean).join(' ');
  // ask 1: the headline's names, and its two longest other words that our line has too
  const hNames = hw.filter(w => w.name).slice(0, 2);
  const events = hw.filter(w => !w.name && theirs.has(w.word)).sort((a, b) => b.raw.length - a.raw.length || a.i - b.i).slice(0, 2);
  seen.clear();
  const asks = [inOrder(uniq([...hNames, ...events]))];
  // ask 2: the names, the headline's first, then our line's, three at most
  seen.clear();
  const names = uniq([...hw.filter(w => w.name), ...ow.filter(w => w.score === 3)]).slice(0, 3);
  if (names.length >= 2) asks.push(names.map(clean).join(' '));
  return [...new Set(asks)].filter(q => { const n = q.split(' ').length; return n >= 2 && n <= 5; });
}

/* Those asks as feeds: Google News, in India, over three days. */
export function coverageFeeds(story) {
  return coverageAsks(story).map((q, i) => ({
    id: `reel-pictures-${i + 1}`, name: 'Google News', topic: 'india', weight: 1, aggregator: true,
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(q).replace(/%20/g, '+')}+when:3d&hl=en-IN&gl=IN&ceid=IN:en`,
  }));
}

const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const named = s => String(s || '').trim().toLowerCase();

/* What kind of thing happened, where a headline says so. "Fire breaks out at coffee shop in Kyiv's Podil, one person dead" was
   taken for another newsroom's report of "Missiles kill one person in Kyiv", with four words in common, and the burning coffee
   shop was in the Reel of the attack (2026-12-26, seen before it was sent). A fire is not a missile, nor a crash a flood: two
   headlines that each say what it was, and agree on nothing, are of two events. "Missile sets flats on fire" is both. Pure. */
const KINDS = [
  ['strike', /\b(?:missiles?|air ?strikes?|strikes?|struck|shell(?:ed|ing)|drones?|bomb\w*|rockets?|attack(?:s|ed)?|ballistic)\b/i],
  ['fire', /(?<!\b(?:opens?|opened|under|cease|return(?:s|ed)?|friendly|gun) ?)\b(?:fires?|blaze|inferno|gutted|burn(?:s|t|ed|ing)?)\b/i],
  ['crash', /\b(?:crash\w*|collision|collid\w+|derail\w*|overturn\w*|ramm?(?:s|ed)|plung\w+)\b/i],
  ['weather', /\b(?:flood\w*|landslides?|mudslides?|avalanches?|cyclone|hurricane|typhoon|storms?|snow\w*|rains?|downpours?)\b/i],
  ['quake', /\b(?:earthquakes?|quakes?|tremors?)\b/i],
  ['crush', /\b(?:stampedes?|crowd crush|crush)\b/i],
  ['crime', /\b(?:murder\w*|stabb\w+|shot dead|gunm[ae]n|shooting|rap(?:e|ed|ist)|robb\w+|kidnap\w*|strangl\w+)\b/i],
];
export const kindsOf = text => new Set(KINDS.filter(([, re]) => re.test(String(text || ''))).map(([k]) => k));

/* A name that any number of stories carry names none of them: a phone that "earns a Guinness World Record before launch" and a
   ball of rubber bands with "Guinness World Records title" in its headline were taken for reports of the Emirates' record firework, and the phone's
   advert opened its Reel (1 January 2027, seen before it was sent). Of such a name alone, no two stories are one: where ours names
   anything else, something else of it has to be there too. Pure. */
const ANYBODYS = /\b(?:guinness(?: book of)?(?: world)? records?|world records?|nobel (?:\w+ )?prizes?|supreme court|high court|prime minister|chief minister|white house|united nations|security council|world cup|new year(?:['’]?s)?(?: eve| day)?|happy new year)\b/gi;
export const itsOwnNames = text => namingWords(String(text || '').replace(ANYBODYS, ' , '));

/* Is this report of the same event as the story? Four of the words of our
   headline and line in its headline, one of them a word that names
   something, and published within REPORT_HOURS of ours. "Fire at Surat
   textile market" shares three — and is another fire. */
export function sameEvent(story, item, { hours = REPORT_HOURS } = {}) {
  const text = `${story?.display || story?.headline || ''}. ${story?.ours || ''}`;
  const mine = keyWords(text), own = itsOwnNames(text), names = own.size ? own : namingWords(text);
  let shared = 0, byName = 0;
  for (const w of keyWords(item?.title || '')) if (mine.has(w)) { shared++; if (names.has(w)) byName++; }
  const ourKind = kindsOf(`${text} ${story?.summary || ''}`), theirKind = kindsOf(item?.title);
  const enough = shared >= 4 && byName >= 1 && !(ourKind.size && theirKind.size && ![...theirKind].some(k => ourKind.has(k)));
  const ours = Date.parse(story?.published || '') || 0, theirs = Number(item?.published) || 0;
  const near = !ours || !theirs || Math.abs(theirs - ours) <= hours * 3600_000;
  return { same: enough && near, shared, byName };
}

/* The other newsrooms' reports of the story, one each, the closest first —
   none from a newsroom already among its own, nor at an address it has. */
export function otherReports(story, items, { most = MORE_REPORTS } = {}) {
  const have = new Set((story?.sources || []).map(c => named(c.source)).filter(Boolean));
  if (story?.source) have.add(named(story.source));
  const links = new Set((story?.sources || []).flatMap(c => [c.link, c.article]).filter(Boolean));
  const out = [], took = new Set();
  for (const it of items || []) {
    const who = named(it?.source);
    if (!it?.link || !who || have.has(who) || took.has(who) || links.has(it.link)) continue;
    const m = sameEvent(story, it);
    if (!m.same) continue;
    took.add(who);
    out.push({ ...it, shared: m.shared });
  }
  return out.sort((a, b) => b.shared - a.shared).slice(0, most);
}

/* A picture a stock library sold, or one a newsroom says stands for the
   story rather than shows it, by its address. ("Representational image"
   is how Indian newsrooms caption a stock fire or a stock police car.) */
export const STOCKISH = /istock|gettyimages|getty-images|shutterstock|depositphotos|dreamstime|123rf|alamy|adobestock|stock-?photo|pexels|unsplash|freepik|pixabay|representa(?:tive|tional)|file-?photo|symbolic|-g[0-9a-f]{8,10}_(?:640|1280|1920)\./i;   // …and the name a free picture library gives its downloads: "fireworks-g1965bda03_1920.jpg" stood in a Reel about dogs (30 December 2026)
/* A picture named for what it shows in general, not for its story: a
   newsroom's library picture. The Hindu's "…/LANDSCAPE_1200/Fire.jpg" for
   the Surat fire was firefighters in silhouette against a wall of flame —
   no fire of that day. Of the 194 pictures in the kept lists, it is the one
   so named. …and a newsroom's own banner: "breaking-17.jpg", the word BREAKING over a picture of the site's front page, opened the Reel
   of the avalanche at Dras (2026-12-26, seen before it was sent). */
const GENERIC_NAME = /^(?:breaking(?:[-_ ]?news)?|live[-_ ]?updates?|fire|fires|blaze|flames?|accident|crash|road-?accident|police|cops?|court|courtroom|judge|gavel|hospital|ambulance|arrest|arrested|handcuffs?|rain|rains|flood|floods|generic|crime|murder|death|dead|body|dead-?body|suicide|rape|money|currency|rupee|notes|cash|school|students|exam|doctor|doctors|patients?|vaccine|virus|bank|banks|stock-?market|sensex|gold|petrol|fuel|train|railway|flight|plane|aircraft|airport|paper|papers|documents?|answer-?sheets?|exam-?hall)$/i;
/* And one named for a building that stands for an institution, numbered
   as a library numbers it: "…/U.S._Capitol_21351.jpg" in the Senate's Reel,
   no vote of that night. */
const INSTITUTION_NAME = /^(?:the-)?(?:u-?s-?)?(?:capitol(?:-building|-hill|-dome)?|parliament(?:-house|-building)?|sansad(?:-bhavan)?|new-parliament|supreme-court(?:-of-india)?|high-court|white-house|kremlin|downing-street|10-downing-street|senate(?:-chamber)?|house-of-commons|lok-sabha|rajya-sabha|rashtrapati-bhavan|election-commission(?:-of-india)?|reserve-bank(?:-of-india)?|rbi(?:-headquarters|-building)?|pentagon|un-headquarters|united-nations)$/;
export function isGenericName(url) {
  let path;
  try { path = new URL(String(url)).pathname; } catch { return false; }
  const stem = decodeURIComponent(path.split('/').pop() || '').replace(/\.(?:jpe?g|png|webp|avif|cms|gif)$/i, '')
    .replace(/[-_](?:\d+x\d+|\d{2,4}w|scaled|large|small|medium|thumb|crop|copy|\d{1,2})$/i, '')
    // the moment it was put up, in front of the word: "20261218065438_paper" (the CLAT Reel, 21 December)
    .replace(/^\d{8,14}[-_]/, '');
  if (GENERIC_NAME.test(stem)) return true;
  const plain = stem.toLowerCase().replace(/[._\s]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').replace(/(?:-\d+)+$/, '');
  return INSTITUTION_NAME.test(plain);
}
/* A PNG is what a page saves a drawing as. Of the 24 found for Reels to 23 December, 19 were taken off by hand: a thermometer with
   green words on it, a judge's hammer from a box about another story, an envelope, a studio's name. A photograph now and then is
   one, so they are opened last, and only while there are too few of the others. */
export const PNG_WHILE = 5;
export const isPng = u => /\.png(?:$|[?&#])/i.test(String(u || ''));
export const pngsLast = groups => [...groups.filter(g => !isPng(g.tries?.at(-1))), ...groups.filter(g => isPng(g.tries?.at(-1)))];
// Several pictures made into one is no photograph of anything: "…/MixCollage-21-Dec-2026-…" in the Gurugram fire's Reel.
// (Not "mosaic": one was the news itself, found at Alexander's school, 24 December.)
const MADE_UP = /collage|fotojet|^interactive[-_]|montage|composite|split-?screen|side-?by-?side/i;   // fotojet: a maker of collages, two moments of Lakshadweep's protest in one (24 December)
/* What a newsroom shows where it has no picture: its own name. "abc_news_default_2000x2000_…" opened the Reel of a novelist in
   Mexico, came back twice and ended it (24 December, seen before it was sent). */
/* …and a card its page is shared with, or a graphic made for the day's weather, by the folder it is kept in. */
const MADE_FOLDER = /\/(?:template\/images?|og(?:-images?)?|opengraph(?:-image)?|social-cards?|share-cards?|_share(?:s|d)?|share-images?)\//i;   // "…/_share/ai_df2f69…_en.jpg": a drawing with the page's title on it, in the robots' Reel (26 December)
const DRAWN_BY_AI = /^ai[-_][0-9a-f]{8,}|(?:^|[-_ ])(?:ai[-_ ]?generated|chatgpt[-_ ]?image|gemini[-_ ]?generated|midjourney|dall[-_]?e)(?:[-_. \d]|$)/i;
const STAND_IN = /^playlist_|news[-_]?default|(?:^|[-_])default[-_](?:image|img|thumb|og|share|social|logo|\d{3,4}x\d{3,4})|place-?holder|fall-?back|no[-_]?image|(?:^|[-_])(?:site|share|social|og)[-_](?:logo|image|default)|(?:^|[-_])(?:card|link|page)[-_]share(?:[-_.]|$)|(?:^|[-_])share[-_]card/i;   // …and a library's advert for itself: "pmc-card-share.jpg", two strangers at a laptop, opened the Reel of a hoofed animal 45 million years old (27 December, seen before it was sent)
// (…and "playlist_79de7344-…": the front of a station's own video, its reporter talking to a telephone, in the Artemis rocket's Reel, 28 December.)
/* Somebody hurt, or the dead, by the name the newsroom gave the picture: "…_manipur-attack-injured_625x300_…", the face of a wounded
   survivor asleep in a hospital bed, was the first card of seven people shot dead in Kamjong (28 December 2026, seen before it was offered). */
const HURT_OR_DEAD = /(?:^|[-_ ])(?:injured|wounded|mortuary|morgue|dead-?bod(?:y|ies)|corpses?|coffins?)(?:[-_. \d]|$)/i;
/* A card to send to friends, in the name of the day: "Happy-New-Year-2027-Messages.webp", four smiling people a machine had drawn behind a
   greeting card, stood under "But in Kashmir the celebrations were called off" (1 January 2027, seen before it was sent). */
const GREETING = /(?:^|[-_ ])(?:happy|merry|shubh)[-_ ].*(?:messages?|wishes|greetings?|quotes|images|status)(?:[-_. \d]|$)/i;
// (…and by the folder: ".../playlist_79de7344-…/thumbnail-1080.webp", the same station's presenter walking down his own street, stood under Trump's order
// of 31 December: 1 January 2027, seen before it was sent.)
const MADE_BY_PLAYLIST = /\/playlist_[0-9a-f]{6,}[^/]*\//i;
export const isStockish = url => STOCKISH.test(String(url || '')) || MADE_BY_PLAYLIST.test(String(url || '').split('?')[0]) || isGenericName(url) || MADE_FOLDER.test(String(url || '').split('?')[0]) || [MADE_UP, STAND_IN, DRAWN_BY_AI, HURT_OR_DEAD, GREETING].some(x => x.test(String(url || '').split('?')[0].split('/').pop() || ''));

/* A picture its newsroom put up a week or more before the story: a file
   picture, whatever it shows. Many addresses say when ("…/uploads/2026/11/
   us-senate-…" for the Senate's confirmations of 19 December — a chamber
   that was not even the Senate's). A month alone is taken at its last day.
   Of the 194 pictures kept, three were so: that chamber, a company's July
   picture, and a November election graphic — all file pictures. */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const monthNo = w => String(MONTHS.indexOf(w.slice(0, 3).toLowerCase()) + 1).padStart(2, '0');
function inLetters(path) {
  const M = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*', a = path.match(new RegExp(`/(20\\d\\d)/${M}/(?:(0[1-9]|[12]\\d|3[01])/)?`, 'i'));
  if (a) return [a[0], a[1], monthNo(a[2]), a[3]];
  const b = path.match(new RegExp(`[_-](0?[1-9]|[12]\\d|3[01])[_-]${M}[_-](?:20)?(\\d\\d)(?=[._-]|$)`, 'i'));
  return b ? [b[0], '20' + b[3], monthNo(b[2]), b[1]] : null;
}
export function fileByAddress(url, published, { days = 7 } = {}) {
  let path;
  /* A site built one way serves every picture through one address, "/_next/image?url=…", and the picture's own is inside it: a car
     burning in Zaporizhzhia on 10 December was under Kyiv's missiles of the 25th, its day in its name (2026-12-26). */
  try { const u = new URL(String(url)), own = u.searchParams.get('url'); path = (own && /^https?:/.test(own) ? new URL(own) : u).pathname; } catch { return false; }
  /* Many Indian newsrooms' pictures come from one store that writes its slashes as "%2F": "…/hollywoodreporterindia%2F2026-10-06%2F…", a
     singer on a stage in October, opened a Reel of his scooter ride in December unmarked (2026-12-30, seen before it was sent). */
  path = path.replace(/%2F/gi, '/');
  // "/2026/11/" or "/2026/11/24/" (or with the time after the day, "/2026/12/04154146/": Ronaldo of three weeks before the final), and Deccan Herald's "/2026-11-24/"
  // and Business Standard's "/2026-09/11/"
  const m = path.match(/\/(20\d\d)\/(0[1-9]|1[0-2])(?:\/(0[1-9]|[12]\d|3[01])(?:[01]\d|2[0-3])?(?:[0-5]\d[0-5]\d)?)?\//) || path.match(/\/(20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\//)
    || path.match(/\/(20\d\d)-(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])\//)
    // and WION's, one word: "/2026/20260409/", a missile of April under Finland's drone (2026-12-23)
    || path.match(/\/(20\d\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\//)
    // and an agency's file name, the moment it was taken: "/2026-06-09T050542Z", "/2026-12-08t150725z-…"
    || path.match(/\/(20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T\d{4,6}Z?(?:[/._-]|$)/i)
    // …wherever it stands in the name: CNBC's "…17939031852025-04-11t081630z_…", a soldier of April 2025 under this December's news
    || path.match(/(20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T\d{6}Z/i)
    // and the month in letters: rediff's "/2026/apr/" (April's Royals, 2026-12-24), NDTV's "_23_September_26."
    || inLetters(path) || path.match(/\/(20\d\d)-(0[1-9]|1[0-2])\//);
  const at = typeof published === 'number' ? published : Date.parse(published || '');
  /* Indian agencies name theirs month first, in the name itself: "PTI12_20_2025_000052B", border guards of a year before
     under trains stopped this week; AP's "AP12_24_2026_000001B" was of the day. It is the picture's own day, so it is asked first. */
  const own = path.match(/(?:PTI|AP|ANI|AFP|UNI)[ _-]?(0[1-9]|1[0-2])[_-](0[1-9]|[12]\d|3[01])[_-](20\d\d)(?!\d)/i);
  if (own && at) return at - Date.UTC(+own[3], +own[1] - 1, +own[2], 23, 59) > days * 86_400_000;
  // …and a photograph named by its day, "…/2026/12/2026-12-10-17_16_21_…": its own day, not the month of the folder it is in;
  // and the wire's own number, "AP26357481254003": the 357th day of 2026.
  const day0 = path.match(/\/(20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])[-_][^/]*$/), ap = path.match(/(?:^|[^a-z])AP(\d\d)([0-3]\d\d)\d{6,}/i);
  if (day0 && at) return at - Date.UTC(+day0[1], +day0[2] - 1, +day0[3], 23, 59) > days * 86_400_000;
  if (ap && +ap[2] > 0 && +ap[2] <= 366 && at) return at - Date.UTC(2000 + +ap[1], 0, +ap[2], 23, 59) > days * 86_400_000;
  /* And the year alone, in the name somebody gave it: "atacames-ecuador-beach-street-2005.jpg", a sunny street twenty-one years
     before the landslides it was shown under (2026-12-26). Not a size ("photo-2000-1500", "1920x1080") nor part of a longer number. */
  const year = (path.split('/').pop() || '').match(/(?:^|[-_ ])(19[5-9]\d|20[0-4]\d)(?=[-_ .]|$)(?![-_ .]\d{3,4}(?!\d))/);
  if (year && at && !/[-_ ]\d{3,4}[-_ ]$/.test(path.split('/').pop().slice(0, year.index + 1)) && +year[1] < new Date(at).getUTCFullYear() - (new Date(at).getUTCMonth() < 1 ? 1 : 0)) return true;
  if (!m || !at) return false;
  const day = m[3] ? +m[3] : new Date(Date.UTC(+m[1], +m[2], 0)).getUTCDate();
  return at - Date.UTC(+m[1], +m[2] - 1, day, 23, 59) > days * 86_400_000;
}

/* What is done with a photograph older than the story: of a page named for it by hand ("now:https://…" of October's article, in January's Reel) it is
   kept and says FILE; of any other page it is passed over. The blind fish of Assam had 17 good photographs, on pages wrongly said to be of this
   week, and every one was thrown away: no Reel was made, and nothing said so (1 January 2027). Pure. */
export function agedAs(group, tries, published) {
  if (group?.file || !(tries || []).some(u => fileByAddress(u, published))) return null;
  return group?.named ? 'file' : 'over';
}

/* Who a file picture may be of: someone the story is about — named in its
   headline or our own line, by the name the page goes by or its last word —
   and never a place. */
export function fileWanted(f, story) {
  if (!f || f.place) return false;
  const text = `${story?.display || story?.headline || ''} ${story?.line ?? story?.ours ?? ''}`.toLowerCase();
  const name = String(f.name || f.title || '').toLowerCase().replace(/\s*\(.*\)\s*$/, '').trim();
  if (!name) return false;
  if (text.includes(name)) return true;
  const last = name.split(/\s+/).filter(w => w.length >= 4).pop();
  return !!last && new RegExp(`\\b${last.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text);
}

export { hostOf };

/* A plate out of a science journal: "rspb.2026.2269.f004.webp", "41586_2026_1_Fig2_HTML.png". Small letters, scale bars and several
   things side by side, a map or a family tree as often as a photograph: a geologist's map stood under "weighs a kilo or two" (27 December).
   Where one of them does show the thing, it is named (scenes.mjs --only or --crop, the part of it that shows). Pure. */
export const isPlate = url => /(?:\.[fg]\d{3,4}|[._-]fig(?:ure)?[-_]?\d{1,2}(?:[-_]html)?)(?:[-_](?:lg|large|full|o))?\.(?:webp|jpe?g|png|gif)$/i.test(String(url || '').split('?')[0]);
/* A print or a painting of long ago, off the page of an old hospital: Hogarth's wall painting at Barts, an engraving of 1844 with
   "foundation stone laid 11th June, 1844" in its name, stood in a Reel of this week's heart attacks as though they were photographs of the
   place (30 December 2026, seen before it was sent). By the file's own name: how it was made, or a date before 1900 said as a date —
   not a camera's number ("IMG_1765"), not a width ("1844px"). What it is, or null. One asked for by name is kept (plateAsked). Pure. */
const OLD_ART = /(?<![a-z])(?:engraving|engraved|etching|lithograph|woodcut|aquatint|mezzotint|watercolou?r|oil[ _-]on[ _-]canvas|painting|painted[ _-]by|fresco|mural|wellcome[ _-]?[lmv]\d{5,})(?![a-z])/i;
const OLD_DATE = /(?:january|february|march|april|may|june|july|august|september|october|november|december|circa|c\.|\bin|\bof|,)[ _,.-]+(1[5-8]\d\d)(?!\d|px)/i;
export function oldPrint(url) {
  let file = String(url || '').split(/[?#]/)[0].split('/').pop() || ''; try { file = decodeURIComponent(file); } catch {}
  file = file.replace(/^\d+px-/, '').replace(/\.[a-z]{3,4}$/i, '');
  const made = file.match(OLD_ART); if (made) return made[0].toLowerCase().replace(/[_-]+/g, ' ');
  const year = file.match(OLD_DATE); return year ? `of ${year[1]}` : null;
}
export const plateAsked = (story, url) => [...(story?.onlyPictures || []), ...(story?.pictureCut || []).map(x => x.match)].some(x => x && String(url || '').includes(x));
