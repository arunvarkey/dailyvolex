/* What makes a reader pass a story on.
 *
 * The owner asked for stories people tend to share. The obvious way to do
 * that is the wrong one: rank by outrage, celebrity and speculation, and the
 * account stops being a news channel within a week. Reach bought that way is
 * not reach this channel can keep, because the only thing it has is being
 * believed.
 *
 * So this is deliberately WEAK and deliberately BOUNDED. It is a tie-breaker
 * INSIDE a tier, never a promoter across one: a minor story cannot out-score
 * a lead however shareable it is. TIER_POINTS are 10/6/3/0 and the most this
 * can add is 2.5, which is less than the gap between any two tiers. The front
 * page is still decided by what matters; this only decides which of two
 * stories that matter equally goes first.
 *
 * What it rewards is what actually gets a news post forwarded, and each of
 * these is defensible as journalism rather than as engagement bait:
 *
 *   a figure        one repeatable fact — "$25bn", "40 dead". The thing
 *                   somebody retells in a sentence.
 *   scale           how many people it happened to.
 *   a first         a record, a largest, a first time. Genuinely novel.
 *   accountability  somebody convicted, fined, resigning, ordered to pay.
 *                   People share consequences.
 *   relief          a rescue, a release, a recovery. Good news travels and
 *                   this channel refuses almost all of it by default.
 *   proximity       it happened here, to this audience.
 *   use             it changes something for the reader: a price, a rule, a
 *                   deadline, a warning. The thing a family group is sent.
 *   a win           a medal, a title, a launch that worked. People pass on
 *                   what they are glad of.
 *
 * Since the owner asked for more of this (December 2026) it does one thing
 * more, and it does it in lib/sections.mjs, not here: the LAST THIRD of each
 * desk goes to the stories with a reason on this list, from among the ones
 * that cleared every bar the others did. The front of a desk is still what
 * matters most. What changed is who gets the places after it.
 *
 * And what it refuses to reward, explicitly, because every one of them is
 * how a news account turns into a content account:
 *
 *   outrage, celebrity, speculation about what might happen, anything
 *   phrased as a question, anything about what someone said rather than
 *   what someone did.
 *
 * Pure. A headline in, points and the reasons out — the reasons so the
 * ranking can be argued with rather than just trusted.
 */

/* The most this may add. Less than the smallest gap between two tiers
   (notable 3 → significant 6), so it can reorder within a tier and never
   across one. */
export const MAX_SHARE_POINTS = 2.5;

/* Being about India is a reason to go first among equals, and it is not a
   reason to be given a place: on the India desk every story has it. A story
   is one "people pass on" when it has a reason besides where it happened. */
export const PROXIMITY = 'it happened where the readers are';
export const passedOn = reasons => (reasons || []).some(r => r !== PROXIMITY);

const SIGNALS = [
  { why: 'carries a figure people can repeat', points: 0.8,
    // A number with a unit or a currency: "$25bn", "40 killed", "1,000
    // arrested". A bare year is not a fact about the story.
    test: h => /[$€£₹]\s?\d|\b\d[\d,.]*\s?(bn|billion|m\b|million|crore|lakh|per cent|%|people|killed|dead|injured|arrested|jobs?|years?)\b/i.test(h)
            && !/\b(19|20)\d\d\b(?!\s?(bn|billion|crore|lakh|%))/.test(h.replace(/[$€£₹]\s?\d[\d,.]*/g, '')) },

  { why: 'says how many people it happened to', points: 0.6,
    test: h => /\b(thousands|millions|hundreds of|lakh|crore|nationwide|across the country|worldwide)\b/i.test(h) },

  { why: 'a first, a record or a largest', points: 0.6,
    test: h => /\b(first (ever|time|woman|man|country|state)|record|biggest|largest|highest|worst|deadliest|fastest|youngest|oldest)\b/i.test(h) },

  { why: 'somebody is held to account', points: 0.5,
    test: h => /\b(convicted|sentenced|jailed|fined|resigns?|resigned|steps down|ordered to pay|struck down|strikes down|overturn\w+|impeach\w+|arrested|charged|guilty)\b/i.test(h) },

  { why: 'a rescue, a release or a recovery', points: 0.5,
    test: h => /\b(rescued?|freed|released|survivors?|reunited|cured|recovers?|saved|evacuat\w+|cleared of|acquitted)\b/i.test(h) },

  { why: 'it changes something for the reader', points: 0.7,
    // A price, a rule, a deadline or a warning — said as something that has
    // happened or been decided, not as something that might.
    test: h => /\b(prices? (cut|hiked?|raised|slashed|reduced|rise|rises|fall|falls|drop|drops)|(cuts?|hikes?|raises?|slash(es)?|reduces?) (the )?(repo rate|interest rates?|fuel prices?|petrol|diesel|lpg|fares?|tolls?|tax(es)?|gst|fees?|tariffs?)|(petrol|diesel|lpg|gold|onion|tomato|fuel|ticket|fare|toll|tariff|gst|tax|emi|loan|power|electricity|water|milk)\b[^.]{0,30}\b(cheaper|costlier|dearer|cut|hiked?|raised|slashed|waived|scrapped|capped|free)|deadline (extended|ends|set)|last date|new rules?|rule changes?|comes? into (force|effect)|from (january|february|march|april|may|june|july|august|september|october|november|december|today|tomorrow|monday|next (week|month))|made (mandatory|compulsory|free)|bans?|banned|recalled|holiday declared|schools? (shut|closed|to (remain )?close)|(red|orange|yellow) alert|cyclone (warning|alert)|heat ?wave (warning|alert)|advisory issued|results? (declared|announced|out)|exam (dates?|schedule) (announced|out|released)|flights? (cancelled|suspended)|trains? (cancelled|diverted))\b/i.test(h) },

  { why: 'a win people are glad of', points: 0.5,
    test: h => /\b(wins? (gold|silver|bronze|the|a|an|first|maiden|\d)|won (gold|silver|bronze|the)|clinch(es|ed)?|gold medal|silver medal|bronze medal|lifts? the (trophy|cup|title)|crowned|champions?\b(?! league)|world cup (win|title)|qualif(y|ies|ied) for|maiden (title|century|win)|launch(es|ed)? successfully|successfully (launches|launched|lands|landed|docks|docked|tests|tested)|lands? on the (moon|mars)|nobel|booker prize|oscar for|unesco (tag|status|list))\b/i.test(h) },

  { why: PROXIMITY, points: 0.4,
    // By the desk it is on when that is known, not by which feed carried
    // it: an Indian outlet's report of a fire in China did not happen here.
    test: (h, story) => /\b(india|indian|delhi|mumbai|bengaluru|chennai|kolkata|kerala|punjab|gujarat|maharashtra|tamil nadu)\b/i.test(h)
                     || (story?.desk ? story.desk === 'india'
                         : (story?.topic === 'india' || /india/i.test(String(story?.countries || '')))) },
];

/* The things this will not pay for, whatever else the headline does.
 *
 * Checked first and separately from the editorial filters in select.mjs,
 * which refuse these outright. This exists for the ones that get through:
 * a real story told in the register of a tabloid still should not be
 * promoted for being told that way. */
const NOT_PAID_FOR = [
  /\?\s*$/,                                              // asks rather than reports
  /\b(slams?|blasts?|hits? out|lashes? out|destroys?|shocking|stunning|unbelievable|you won'?t believe)\b/i,
  /\b(could|might|may|set to|expected to|likely to|poised to|on track to)\b/i,
  /\b(says|said|claims?|tells?|slams?)\b[^.]*$/i,        // somebody talking
];

/* How likely a story is to be passed on, and why.
 *
 * Returns { points, reasons }. Points are capped at MAX_SHARE_POINTS so no
 * combination of signals can carry a story out of its tier. */
/* `weights` is what lib/performance.mjs learned from posts that actually went
 * out: a multiplier per signal, keyed by the same `why` string. Absent — or
 * absent for one signal — means the judgement above stands, which is the
 * state this starts in and stays in until enough posts have been measured to
 * say otherwise.
 *
 * The cap is applied AFTER the weights. No amount of learning can carry a
 * story out of its tier; the loop can only reorder within one. That is the
 * property of this file that must not change, and it is tested. */
export function shareScore(headline, story = {}, { weights = null } = {}) {
  const h = String(headline || '');
  if (!h.trim()) return { points: 0, reasons: [] };

  if (NOT_PAID_FOR.some(re => re.test(h)))
    return { points: 0, reasons: [], refused: 'written as comment, speculation or a question' };

  const reasons = [];
  let points = 0;
  for (const s of SIGNALS) {
    if (!s.test(h, story)) continue;
    reasons.push(s.why);
    const w = Number(weights?.[s.why]);
    points += s.points * (Number.isFinite(w) && w > 0 ? w : 1);
  }
  return { points: Math.min(MAX_SHARE_POINTS, Math.round(points * 100) / 100), reasons };
}

export function sharePoints(headline, story, opts) {
  return shareScore(headline, story, opts).points;
}
