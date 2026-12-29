/* The mood of a story, from its own words: grief, justice, conflict, alarm,
 * hope, economy, science, sport or serious. It sets how intense the news
 * bed under a moving Reel is (lib/newsbed.mjs, variantFor) — not which
 * music: the sound is the channel's, the same every time.
 *
 * History (2026-12-19). First each mood had its own film cues (Kevin
 * MacLeod's, CC0), and the owner: "the music I did not feel was matching",
 * then, of the cues chosen by mood, "You have no idea how music works with
 * news … I think you should learn". News music is a signature, not a
 * soundtrack; the mood only says how much motion it has.
 *
 * Pure.
 */

const COURT = /\b(?:courts?|judges?|jailed|jail|prison|sentenc\w*|convict\w*|verdict|acquit\w*|bail|trial|guilty|tribunal|compensation|lawsuit|ruling|ruled)\b/i;
const COURT_SHORT = /\b(?:HC|SC)\b/;   // "Gauhati HC orders…" — capitals only
const DEATH = /\b(?:kill(?:s|ed|ing)?|dead|deaths?|died|dies|die(?!-| down| hard| for)|death toll|bodies|drown(?:s|ed|ing)?|massacre|mourn\w*|funeral|tragedy|perish\w*|fatal\w*|casualt(?:y|ies)|lost (?:their|his|her) lives)\b/i;
const CONFLICT = /\b(?:war|wars|airstrikes?|strikes? on|missiles?|troops|army|military|defen[cs]e|attacks?|attacked|bomb\w*|shelling|drones?|ceasefire|soldiers?|navy|militants?|terror\w*|insurgen\w*|invasion|nuclear|weapons?|warships?)\b/i;
const CRIME = /\b(?:arrest\w*|police|charged|fraud|scam|brib\w*|smuggl\w*|raids?|seized|probe|investigat\w*|stolen|theft|robbery|custody)\b/i;
const ALARM = /\b(?:storms?|floods?|flooding|cyclone|hurricane|typhoon|earthquake|quake|wildfires?|fire|blaze|landslides?|evacuat\w*|warning|alert|outbreak|epidemic|heatwave|drought|eruption|tsunami|crash\w*|collapse\w*|derail\w*|explosion|blast|missing|protests?|riots?|crisis)\b/i;
const HOPE = /\b(?:rescued|saved|freed|reunited|recovered|survivors? found|honou?red|awarded|breakthrough|cured|celebrat\w*|first ever|historic win|kindness|charity|volunteers?|santas?|rescue cent(?:re|er)|homecoming)\b/i;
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
