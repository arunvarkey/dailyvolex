/* The music under a moving Reel, chosen for what the story is.
 *
 * The owner, 2026-12-19, of the second voice trial: "the music I did not
 * feel was matching — needs a bit more work". The trial gave three stories
 * three tense film cues in turn, so floods that killed eleven people ran
 * under a thriller's sting. A story of deaths wants something that grieves;
 * a sentence handed down wants something deliberate; a defence budget wants
 * weight; a match won wants drive.
 *
 * So each story is given a mood from its own words, and each mood has a
 * few pieces that fit it. All are Kevin MacLeod's, from his collection on
 * the Internet Archive (item "KevinMacLeod"), which is marked CC0 — nothing
 * to credit on a post. Chosen by their titles and the folder they are filed
 * in, then by ear (the owner's).
 *
 * The mood also says how the music comes in. Grief does not open on a hit:
 * no sting, no whoosh, and the music starts from where it swells rather than
 * where it is loudest. The rest open on the music's weight, with the hit.
 *
 * Pure.
 */

export const ITEM = 'KevinMacLeod';

/* For each mood: the pieces (folder/title, as the archive files them), how
   loud the sound effects sit (0: none), where the music starts (the first
   half-second as loud as this share of its loudest) and how loud it is
   under the voice. */
export const MOODS = {
  grief: {
    tracks: ['Soundtrack/Stages of Grief', 'Contemporary/Heartbreaking', 'Contemporary/Loss',
      'Soundtrack/Lamentation', 'Soundtrack/For the Fallen', 'Contemporary/Wounded'],
    fx: 0, from: 0.5, gain: 0.5,
  },
  justice: {
    tracks: ['Soundtrack/Investigations', 'Soundtrack/Deliberate Thought', 'Soundtrack/Unanswered Questions',
      'Soundtrack/Smoking Gun', 'Soundtrack/Plans in Motion', 'Soundtrack/Machinations'],
    fx: 0.45, from: 0.75, gain: 0.55,
  },
  conflict: {
    tracks: ['Soundtrack/Impending Boom', 'Soundtrack/Crisis', 'Soundtrack/Weight of Responsibility',
      'Soundtrack/Failing Defense', 'Soundtrack/Tectonic', 'Soundtrack/Darkening Developments'],
    fx: 0.45, from: 0.75, gain: 0.55,
  },
  alarm: {
    tracks: ['Soundtrack/Nerves', 'Soundtrack/Crisis', 'Soundtrack/Interloper',
      'Soundtrack/Long Note Three', 'Soundtrack/Ominous Intro', 'Soundtrack/Darkening Developments'],
    fx: 0.4, from: 0.7, gain: 0.55,
  },
  hope: {
    tracks: ['Soundtrack/Lasting Hope', 'Contemporary/Eternal Hope', 'Contemporary/Heartwarming',
      'Soundtrack/Touching Moments One - Pulse', 'Contemporary/Daybreak', 'Contemporary/Reaching Out'],
    fx: 0.2, from: 0.6, gain: 0.5,
  },
  economy: {
    tracks: ['Modern/Decisions', 'Modern/Finding the Balance', 'Modern/Rising',
      'Electronica/Thinking Out Loud', 'Electronica/Overriding Concern', 'Soundtrack/Deliberate Thought'],
    fx: 0.35, from: 0.7, gain: 0.5,
  },
  science: {
    tracks: ['Electronica/Shiny Tech', 'Contemporary/space explorers', 'Soundtrack/Stratosphere',
      'Soundtrack/At Launch', 'Soundtrack/Frozen Star', 'Soundtrack/Earth Prelude'],
    fx: 0.35, from: 0.7, gain: 0.5,
  },
  sport: {
    tracks: ['Soundtrack/Movement Proposition', 'Soundtrack/Rising Game', 'Soundtrack/Exciting Trailer',
      'Soundtrack/Achilles', 'Soundtrack/Action', 'Soundtrack/Power Restored'],
    fx: 0.5, from: 0.8, gain: 0.6,
  },
  serious: {
    tracks: ['Soundtrack/Weight of Responsibility', 'Soundtrack/Deliberate Thought', 'Modern/Decisions',
      'Soundtrack/Investigations', 'Soundtrack/Rumination', 'Soundtrack/Unanswered Questions'],
    fx: 0.4, from: 0.75, gain: 0.55,
  },
};

const COURT = /\b(?:courts?|judges?|jailed|jail|prison|sentenc\w*|convict\w*|verdict|acquit\w*|bail|trial|guilty|tribunal|compensation|lawsuit|ruling|ruled)\b/i;
const COURT_SHORT = /\b(?:HC|SC)\b/;   // "Gauhati HC orders…" — capitals only
const DEATH = /\b(?:kill(?:s|ed|ing)?|dead|deaths?|died|dies|death toll|bodies|drown(?:s|ed|ing)?|massacre|mourn\w*|funeral|tragedy|perish\w*|fatal\w*|casualt(?:y|ies)|lost (?:their|his|her) lives)\b/i;
const CONFLICT = /\b(?:war|wars|airstrikes?|strikes? on|missiles?|troops|army|military|defen[cs]e|attacks?|attacked|bomb\w*|shelling|drones?|ceasefire|soldiers?|navy|militants?|terror\w*|insurgen\w*|invasion|nuclear|weapons?|warships?)\b/i;
const CRIME = /\b(?:arrest\w*|police|charged|fraud|scam|brib\w*|smuggl\w*|raids?|seized|probe|investigat\w*|stolen|theft|robbery|custody)\b/i;
const ALARM = /\b(?:storms?|floods?|flooding|cyclone|hurricane|typhoon|earthquake|quake|wildfires?|fire|blaze|landslides?|evacuat\w*|warning|alert|outbreak|epidemic|heatwave|drought|eruption|tsunami|crash\w*|collapse\w*|derail\w*|explosion|blast|missing|protests?|riots?|crisis)\b/i;
const HOPE = /\b(?:rescued|saved|freed|reunited|recovered|survivors? found|honou?red|awarded|breakthrough|cured|celebrat\w*|first ever|historic win)\b/i;
/* Off the sports desk only a game's own words: "final" is also an answer key's
   and a budget's ("Macron's final budget"). */
const SPORT = /\b(?:match|matches|tournament|cricket|cricketer|football|footballer|tennis|hockey|olympic\w*|medal|innings|wickets?|batter|bowler|striker|midfielder)\b/i;
const PROTEST = /\b(?:protests?|protesters?|riots?|rioters?|mob|clashes|unrest|stormed|storming)\b/i;
const ECONOMY = /\b(?:markets?|stocks?|shares|sensex|nifty|rupee|inflation|interest rates?|repo rate|gdp|economy|economic|budget|taxe?s?|tariffs?|exports?|imports?|profits?|revenue|ipo|investment|investors?|jobs|unemployment|prices?|fuel|oil|banks?|rbi|central bank)\b/i;
const SCIENCE = /\b(?:space|nasa|isro|rocket|satellites?|moon|mars|planets?|telescope|scientists?|study|research\w*|discover\w*|species|fossils?|climate|robots?|quantum|vaccines?|asteroid|spacecraft)\b/i;

/* The mood of a story, from its headline and the lines a voice reads, and
   the desk it sits on. The order is the decision: a sentence for a killing
   is a court's story before it is a death's; a death is a death before it
   is a war's or a sport's. */
export function moodOf(story, desk = '') {
  const text = [story?.display || story?.headline, story?.ours, (story?.details || [])[0]].filter(Boolean).join(' . ');
  const d = String(desk || story?.category || story?.section || '').toLowerCase();
  if (COURT.test(text) || COURT_SHORT.test(text)) return 'justice';
  if (DEATH.test(text)) return 'grief';
  if (CONFLICT.test(text)) return 'conflict';
  if (/sport/.test(d) || (SPORT.test(text) && !/business|science/.test(d))) return HOPE.test(text) && !/sport/.test(d) ? 'hope' : 'sport';
  if (PROTEST.test(text)) return 'alarm';
  if (CRIME.test(text)) return 'justice';
  if (ALARM.test(text)) return 'alarm';
  if (HOPE.test(text)) return 'hope';
  if (/business|econom|market/.test(d) || ECONOMY.test(text)) return 'economy';
  if (/science|tech/.test(d) || SCIENCE.test(text)) return 'science';
  return 'serious';
}

const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };

/* The piece for a story: one of its mood's, the same every time it is made
   for the same headline, and not one already under another of today's
   Reels while its mood has others. `used` is the pieces already used. */
export function trackFor(story, mood, { used = [] } = {}) {
  const list = (MOODS[mood] || MOODS.serious).tracks;
  const start = hash(story?.display || story?.headline || '') % list.length;
  const taken = new Set(used);
  for (let i = 0; i < list.length; i++) {
    const t = list[(start + i) % list.length];
    if (!taken.has(t)) return t;
  }
  return list[start];
}

/* The archive's address of a piece, and a file name for it. */
export const trackUrl = t => `https://archive.org/download/${ITEM}/${t.split('/').map(encodeURIComponent).join('/')}.mp3`;
export const trackFileName = t => `${t.replace(/[^A-Za-z0-9]+/g, '_')}.mp3`;
