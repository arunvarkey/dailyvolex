/* Sorting the day into sections.
 *
 * The feeds carry a `topic`, which is really just "which feed did this come
 * from". A section is the editorial shape a reader expects: Top stories first,
 * then India, World, Business, Technology — the taxonomy every news front has
 * used since long before Google News, and the one people already know how to
 * scan.
 *
 * Topics map many-to-one onto sections. Four of ours are all markets of one
 * kind or another, and to a reader they are one section, Business; splitting
 * them into "India markets" and "crypto" is an editorial distinction that only
 * means something to somebody already inside the subject.
 */

import { passedOn as hasReason } from './share.mjs';
import { onBeat, placesFor } from './beat.mjs';
import { documentFrequency, sharesSubject, oneStoryToldTwice, isSomebodysSaying } from './select.mjs';

/* Ordered by prominence, the way a front page is: Top first, then home news,
   then the world, then the rest. The order here is the order the posts are
   offered in. */
export const SECTIONS = [
  { id: 'top',      label: 'TOP STORIES', topics: null },   // drawn from everything
  { id: 'india',    label: 'INDIA',       topics: ['india'] },
  { id: 'world',    label: 'WORLD',       topics: ['world'] },
  // Crypto is a vertical inside Business, not a section. It was never a beat
  // this channel covers; it only looked like one because five of nineteen
  // feeds were crypto feeds.
  { id: 'business', label: 'BUSINESS',    topics: ['business', 'markets-india', 'markets-world', 'crypto'] },
  { id: 'tech',     label: 'TECHNOLOGY',  topics: ['tech'] },
  { id: 'science',  label: 'SCIENCE',     topics: ['science'] },
  { id: 'health',   label: 'HEALTH',      topics: ['health'] },
  { id: 'sports',   label: 'SPORTS',      topics: ['sports'] },
  { id: 'entertainment', label: 'ENTERTAINMENT', topics: ['entertainment'] },
];

const BY_TOPIC = new Map();
for (const s of SECTIONS) for (const t of s.topics || []) BY_TOPIC.set(t, s.id);

/* A feed's topic is where a story arrived from, not what it is about.
 *
 * "Kenyan cult leader convicted of killing 190 children" came through an
 * Indian feed and was filed under INDIA. An Indian outlet reporting a Kenyan
 * conviction is world news; the only thing Indian about it is which website
 * we read it on.
 *
 * Only the india/world boundary is corrected, because that is where the
 * mistake is both common and obvious. Deciding that a business story is
 * "really" technology is an editorial call this has no business making. */
/* Places and names, as word lists rather than one long expression.
 *
 * These decide which of the two desks a story is offered on, and they were
 * one line each that nobody could read. "Trump" was not in the first, so a
 * story about an American trade order that arrived on an Indian feed went out
 * headed INDIA; "crore" was not in the second, so a story counted in crores
 * that arrived on a world feed went out headed WORLD NEWS.
 *
 * Nothing here is a judgement about importance. It is only where the thing
 * happened, or whose it is. */
const ABROAD = [
  // countries and peoples
  'kenya', 'kenyan', 'nigeria\\w*', 'china', 'chinese', 'japan', 'japanese', 'korea', 'korean',
  'north korea\\w*', 'south korea\\w*', 'russia', 'russian', 'ukraine', 'ukrainian',
  'israel', 'israeli', 'gaza', 'palestin\\w+', 'iran', 'iranian', 'iraq\\w*', 'syria\\w*',
  'afghan\\w*', 'pakistan\\w*', 'bangladesh\\w*', 'sri lanka\\w*', 'nepal\\w*', 'myanmar',
  'maldiv\\w+', 'bhutan\\w*', 'france', 'french', 'germany', 'german', 'britain', 'british',
  'uk', 'england', 'scotland', 'scottish', 'wales', 'ireland', 'irish', 'spain', 'spanish',
  'italy', 'italian', 'portugal', 'portuguese', 'greece', 'greek', 'netherlands', 'dutch',
  'belgium', 'belgian', 'sweden', 'swedish', 'norway', 'norwegian', 'denmark', 'danish',
  'finland', 'finnish', 'poland', 'polish', 'switzerland', 'swiss', 'austria\\w*',
  'hungar\\w+', 'romania\\w*', 'serbia\\w*', 'czech', 'canada', 'canadian', 'australia\\w*',
  'new zealand', 'brazil\\w*', 'mexico', 'mexican', 'venezuela\\w*', 'colombia\\w*',
  'argentin\\w+', 'chile\\w*', 'peru\\w*', 'cuba\\w*', 'egypt\\w*', 'turkey', 'turkish',
  'saudi', 'qatar\\w*', 'uae', 'yemen\\w*', 'oman\\w*', 'kuwait\\w*', 'bahrain\\w*',
  'leban\\w+', 'libya\\w*', 'tunisia\\w*', 'morocc\\w+', 'algeria\\w*', 'sudan\\w*',
  'ethiopia\\w*', 'somalia\\w*', 'congo\\w*', 'ghana\\w*', 'uganda\\w*', 'tanzania\\w*',
  'south africa\\w*', 'indonesia\\w*', 'vietnam\\w*', 'thailand', 'thai', 'philippines',
  'filipino', 'malaysia\\w*', 'singapore\\w*', 'taiwan\\w*', 'hong kong', 'cambodia\\w*',
  'mongolia\\w*', 'kazakh\\w+', 'uzbek\\w+',
  // …and these, found missing on 2026-12-26, when Ecuador's landslides were nobody's news
  'ecuador\\w*', 'bolivia\\w*', 'paragua\\w+', 'uruguay\\w*', 'haiti\\w*', 'jamaica\\w*', 'guatemala\\w*', 'hondura\\w+',
  'nicaragua\\w*', 'el salvador', 'panama', 'costa rica', 'dominican republic', 'trinidad', 'estonia\\w*', 'latvia\\w*',
  'lithuania\\w*', 'croatia\\w*', 'bulgaria\\w*', 'slovak\\w+', 'slovenia\\w*', 'bosnia\\w*', 'albania\\w*', 'kosovo', 'moldova\\w*',
  'belarus\\w*', 'armenia\\w*', 'azerbaijan\\w*', 'iceland\\w*', 'greenland\\w*', 'cyprus', 'laos', 'papua new guinea', 'fiji\\w*',
  'mozambi\\w+', 'malawi\\w*', 'zambia\\w*', 'zimbabwe\\w*', 'angola\\w*', 'cameroon\\w*', 'senegal\\w*', 'burkina faso',
  'rwanda\\w*', 'burundi\\w*', 'madagascar', 'chadian\\w*', 'kinshasa', 'havana', 'caracas',
  'america', 'american', 'americans', 'united states', 'u\\.s\\.',
  // blocs and bodies
  'europe', 'european', 'european union', 'eu', 'nato', 'united nations',
  'un security council', 'federal reserve',
  // …and America's own institutions: "Ex-NASA contractor stole $40,000
  // rover wheel" was on the India desk under the word INDIA.
  'nasa', 'ex-nasa', 'fbi', 'cia', 'us navy', 'us army', 'us air force', 'us senate', 'us congress', 'nhs',
  // capitals and cities that stand for a government or a place
  'washington', 'white house', 'pentagon', 'capitol hill', 'wall street', 'new york',
  'california', 'texas', 'florida', 'los angeles', 'chicago', 'silicon valley', 'hollywood',
  'kremlin', 'beijing', 'shanghai', 'moscow', 'kyiv', 'london', 'paris', 'berlin', 'rome',
  'madrid', 'tokyo', 'seoul', 'pyongyang', 'geneva', 'brussels', 'vatican', 'jerusalem',
  'tel aviv', 'tehran', 'riyadh', 'dubai', 'abu dhabi', 'doha', 'kabul', 'islamabad',
  'karachi', 'lahore', 'dhaka', 'colombo', 'kathmandu', 'cairo', 'nairobi', 'lagos',
  'johannesburg', 'sydney', 'melbourne', 'toronto', 'ottawa', 'bangkok', 'jakarta',
  'manila', 'hanoi', 'kuala lumpur', 'istanbul', 'ankara',
  // people and movements a headline names instead of a country
  'trump', 'biden', 'putin', 'xi jinping', 'zelensky', 'zelenskyy', 'netanyahu',
  'starmer', 'macron', 'erdogan', 'hamas', 'hezbollah', 'houthi\\w*', 'taliban',
];

const AT_HOME = [
  // the country
  'india', 'indians', 'indian(?! ocean| wells)', 'bharat',
  // states and territories
  'kerala', 'punjab', 'gujarat', 'maharashtra', 'tamil nadu', 'karnataka', 'bihar',
  'assam', 'uttar pradesh', 'madhya pradesh', 'andhra pradesh', 'telangana',
  'west bengal', 'odisha', 'rajasthan', 'haryana', 'jharkhand', 'chhattisgarh',
  'uttarakhand', 'himachal', 'manipur', 'meghalaya', 'mizoram', 'nagaland', 'tripura',
  'sikkim', 'arunachal', 'ladakh', 'kashmir', 'goa', 'puducherry', 'lakshadweep',
  // cities
  'delhi', 'mumbai', 'bengaluru', 'bangalore', 'chennai', 'kolkata', 'hyderabad', 'pune',
  'ahmedabad', 'jaipur', 'lucknow', 'kanpur', 'nagpur', 'indore', 'bhopal', 'patna',
  'surat', 'kochi', 'thiruvananthapuram', 'kozhikode', 'coimbatore', 'madurai',
  'visakhapatnam', 'guwahati', 'chandigarh', 'srinagar', 'noida', 'gurugram', 'gurgaon',
  'varanasi', 'ayodhya', 'amritsar', 'ranchi', 'raipur', 'bhubaneswar', 'dehradun',
  'shimla', 'mangaluru', 'mysuru', 'nashik', 'prayagraj',
  /* The state's new spelling, and the places of pilgrimage a headline names without a state: "TDB Board chief K Jayakumar … dies while
     reviewing Sabarimala preparation" was broken as WORLD NEWS (2026-12-27). */
  'keralam', 'malayalam', 'sabarimala', 'devaswom', 'tirupati', 'tirumala', 'vaishno devi', 'kedarnath', 'badrinath', 'kumbh mela', 'puri jagannath',
  // the names its courts still go by
  'bombay', 'madras', 'calcutta', 'allahabad',
  // parliament, government, courts
  'lok sabha', 'rajya sabha', 'vidhan sabha', 'supreme court of india', 'union cabinet',
  'union budget', 'union minister', 'union government', 'union home', 'niti aayog',
  'election commission of india', 'modi', 'amit shah', 'rajnath', 'jaishankar',
  'sitharaman', 'rahul gandhi', 'sonia gandhi', 'priyanka gandhi', 'kharge', 'kejriwal',
  'mamata', 'adityanath', 'nitish kumar', 'fadnavis', 'siddaramaiah', 'owaisi', 'tharoor',
  'gadkari', 'bjp', 'aiadmk', 'dmk', 'shiv sena', 'samajwadi', 'trinamool',
  // institutions and regulators
  'rbi', 'sebi', 'nse', 'bse', 'sensex', 'nifty', 'isro', 'drdo', 'aiims', 'icmr', 'upsc',
  'neet', 'cbse', 'aadhaar', 'upi', 'gst', 'irctc', 'indian railways', 'vande bharat',
  'dgca', 'trai', 'fssai', 'irdai', 'nhai', 'nclt', 'epfo', 'bcci', 'ipl',
  // money, the way only one country counts it
  'crore', 'crores', 'lakh', 'lakhs', 'rupee', 'rupees',
  // companies that are the story when they are named
  'tata', 'reliance', 'adani', 'ambani', 'infosys', 'tcs', 'wipro', 'hdfc', 'icici',
  'jio', 'airtel', 'air india', 'indigo', 'spicejet', 'zomato', 'swiggy', 'paytm',
  'flipkart', 'mahindra', 'maruti', 'bajaj', 'vedanta', 'ongc', 'ntpc', 'coal india',
];

const words = list => new RegExp(`\\b(?:${list.join('|')})\\b`, 'i');
const FOREIGN = words(ABROAD);
const HOME = words(AT_HOME);

/* Abbreviations that are only themselves in capitals. "us" is a pronoun and
   "US" is a country; "up" is a direction and "UP" is a state of two hundred
   million people. Matched with the case they are written in. */
const FOREIGN_CAPS = /\b(?:US|UN|EU|UK|UAE)\b/;
const HOME_CAPS = /\b(?:HC|CJI|CM|UP|J&K|AAP|TMC|RJD|NIA|IIT|IIM|LoC)\b|\bRs\.?\s?\d|₹/;

export const namesAbroad = h => FOREIGN.test(h) || FOREIGN_CAPS.test(h);
export const namesHome = h => HOME.test(h) || HOME_CAPS.test(h);

/* People killed or attacked. Deliberately about people and nothing wider: a
   rocket that explodes on the pad is a science story, and an outbreak is a
   health one — this is not a list of bad news, it is the point at which what
   happened outranks the desk it was filed under. */
const LIVES = /\b(kill(s|ed|ing)?|dead|dies|died|deaths?|death toll|wounded|injured|massacre|shooting|gunman|gunmen|airstrikes?|air strikes?|bombing|bombed|hostages?|terror(ist|ists|ism)?|militants?)\b/i;

/* Desks named for a subject rather than a place. Health is not one of them
   here: deaths are what a great deal of health reporting is about. */
const SUBJECT_DESKS = new Set(['tech', 'science']);

/* Technology or science, when the feed is both. Several outlets run one
   "sci-tech" feed: filed as science it put a chip-maker's missed filing on
   the Science desk, and filed as technology it put a shipping-emissions
   treaty on the Technology desk an hour later. Where a headline has the
   words of one and none of the other's, that is its subject, whichever of
   the two the feed was called. Nothing else is re-filed this way. */
const TECH_WORDS = /\b(ai|artificial intelligence|chatbots?|chips?|semiconductors?|software|apps?|smartphones?|iphone|android|google|apple|microsoft|meta|amazon|openai|nvidia|samsung|startups?|cyber\w*|hack(s|ed|ers?|ing)?|data breach|5g|6g|broadband|internet|social media|whatsapp|instagram|tesla|electric vehicles?|robots?|robotics|drones?|quantum comput\w+|cloud computing|streaming|data centres?|data centers?)\b/i;
const SCIENCE_WORDS = /\b(emissions?|climate|carbon|species|fossils?|researchers?|scientists?|study|spacecraft|space station|telescope|asteroids?|comets?|planets?|moon|mars|genome|dna|physics|chemistry|biology|oceans?|glaciers?|wildlife|biodiversity|eclipse|volcano\w*|vaccines?|virus(es)?|pollution|ozone|monsoon)\b/i;

const MONEY_WORDS = /\b(rbi|reserve bank|repo rate|rate (hikes?|cuts?)|interest rates?|inflation|sensex|nifty|rupee|gdp|bond yields?|federal reserve|the fed|ipo|quarterly (results|report|earnings)|sec (deadline|filing))\b/i;

export function sectionOf(topic, headline) {
  let base = BY_TOPIC.get(topic) || 'top';
  if (!headline) return base;

  const h = String(headline);
  if (base === 'tech' && SCIENCE_WORDS.test(h) && !TECH_WORDS.test(h)) base = 'science';
  else if (base === 'science' && TECH_WORDS.test(h) && !SCIENCE_WORDS.test(h)) base = 'tech';
  /* And interest rates are not science because El Niño is in the sentence.
     "El Niño, global inflation risks may push RBI to deliver two more rate
     hikes" came through a science feed and was offered on the Science desk
     under the label INDIA MARKETS. A headline about what a central bank or
     a market does is business, whichever of these feeds carried it. */
  if ((base === 'science' || base === 'health' || base === 'tech') && MONEY_WORDS.test(h)) base = 'business';
  /* A science feed carried "Munitions blast kills five at Russian nuclear
     research centre", so it was filed under SCIENCE and went out with that
     word printed above the headline. It arrived on that feed because of
     where it happened. Five people dying is not a development in science. */
  if (SUBJECT_DESKS.has(base) && LIVES.test(h))
    return namesHome(h) && !namesAbroad(h) ? 'india' : 'world';
  // A story filed under India that names a foreign place and nothing at home.
  if (base === 'india' && namesAbroad(h) && !namesHome(h)) return 'world';
  /* And the reverse: a world feed carrying an India story. A headline that
     names India and somewhere else — "India and China agree to resume
     flights" — is home news to the people this channel is for, whichever
     outlet's world page it was read on. */
  if (base === 'world' && namesHome(h)) return 'india';
  return base;
}

/* ── The two desks ────────────────────────────────────────────────
 *
 * The day used to open with TOP STORIES, drawn from everything, and then run
 * India, World, Business, Technology, Science, Health. On the morning the
 * first post went out, Top was three foreign stories and India had one: the
 * front page was chosen by rank alone, the wires out-rank everybody on
 * corroboration, and so the best-placed post of an Indian channel had no
 * India in it.
 *
 * So there are two desks now and no mixed front page. Every story is on
 * exactly one of them, India first. What a story is ABOUT — business,
 * technology, health — is still printed above its headline; which desk it is
 * on is only where it happened.
 *
 *   national   the outlet filed it in its own India section. That is the
 *              outlet's editorial call and it is taken as made: "Jaishankar
 *              meets Rubio in Washington" is India's news.
 *   otherwise  the headline decides where it can, and where it names nowhere
 *              the feed it came from does.
 */
export const DESKS = [
  { id: 'india', label: 'INDIA' },
  { id: 'world', label: 'INTERNATIONAL' },
  /* And a desk for each subject. The owner asked for more news and for
     categories, and two desks could only ever offer so much: business was
     held to a third of a desk and technology to two stories, so that India
     did not read like a markets feed. With desks of their own they need no
     holding back, and India and International are what their names say.
     A story is still on exactly one desk: a subject's, if it has one, and
     otherwise where it happened. */
  { id: 'business',      label: 'BUSINESS' },
  { id: 'tech',          label: 'TECHNOLOGY' },
  { id: 'sports',        label: 'SPORTS' },
  { id: 'entertainment', label: 'ENTERTAINMENT' },
  { id: 'science',       label: 'SCIENCE & HEALTH' },
];
export const PLACE_DESKS = new Set(['india', 'world']);

/* The subject desk a story belongs on, or null if it is news of a place.
   sectionOf() already knows what a story is about and when that is beside
   the point — five people killed at a research centre is not science. Health
   shares a desk with science. */
export function subjectDeskOf(topic, headline) {
  const s = sectionOf(topic, headline);
  if (s === 'health') return 'science';
  return (s === 'business' || s === 'tech' || s === 'science' || s === 'sports' || s === 'entertainment') ? s : null;
}

/* Topics whose feeds are Indian outlets writing for Indian readers, so a
   headline that names no place at all is taken to be about here. */
const HOME_TOPICS = new Set(['india', 'markets-india']);

export function deskOf(topic, headline, { national = false, leans = null } = {}) {
  if (national) return 'india';
  const h = String(headline || '');
  if (namesHome(h)) return 'india';
  if (namesAbroad(h)) return 'world';
  if (leans === 'india' || leans === 'world') return leans;
  return HOME_TOPICS.has(topic) ? 'india' : 'world';
}

/* What is printed above the headline, as a section id.
 *
 * Two different rules decide where a story goes and what it is called, and
 * they have to agree wherever they are talking about the same thing. A
 * subject — business, technology, health — is the subject whichever desk
 * the story is on. A place is the desk: a story the India desk carries is
 * not headed WORLD NEWS because of a word in its headline. */
export function kickerSection(topic, headline, desk) {
  const subject = sectionOf(topic, headline);
  return (subject === 'india' || subject === 'world' || subject === 'top') ? desk : subject;
}

/* Outlets that report sport and nothing else. */
const SPORT_ONLY = /^(?:the\s+)?(?:sportstar|bein\s?sports|espn\s?cricinfo|espn|cricbuzz|sky sports|bbc sport|wisden|sportskeeda|crictracker|olympics(?:\.com)?|the athletic|goal(?:\.com)?|chess\.com|chessbase|cricket\.com\.au|formula ?1|motorsport(?:\.com)?)(?:\s+(?:india|news))?$/i;
/* Words that are only ever sport. A headline with one of them is on the
   sports desk whichever feed carried it: "Gabriel equaliser earns Arsenal
   derby draw at Tottenham" was on the India desk under the word INDIA, and
   a college football coach's sacking was WORLD NEWS. Kept to words that
   mean nothing else — not "goal", "Test", "century", "Grand Prix" (a film
   wins one at Cannes), or the name of a city that has a club. And asked
   only of a story from a general feed: one that came in on the business
   or the entertainment feed is that desk's, whatever it mentions. */
const SPORT_WORDS = new RegExp('\\b(?:' + [
  'equali[sz]er', 'hat-trick', 'penalty shoot-?out', 'own goal', 'clean sheet', 'Premier League', 'La Liga', 'Serie A', 'Bundesliga',
  'Champions League', 'Europa League', 'FA Cup', 'ISL', 'IPL', 'WPL', 'BBL', 'WBBL', 'Ranji Trophy', 'ODIs?', 'T20Is?', 'T20', 'Test (?:match|series|cricket)',
  'wickets?', 'innings', 'Grand Slam', 'World Chess Championship', 'grandmaster', 'NFL', 'NBA', 'MLB', 'NHL',
  'college football', 'head coach', 'Arsenal', 'Tottenham', 'Man(?:chester)? (?:City|United|Utd)', 'Real Madrid', 'FC Barcelona',
  // 2026-12-20, "10-man Barca beat Sociedad" was on the India desk; over every list kept, these words are on no other story.
  'Bar[çc]a', 'Real Sociedad', 'Atl[eé]tico Madrid', 'LaLiga', 'Ligue 1', 'Eredivisie',
  // 2026-12-21, "New Zealand record first Test win in Australia … India's WTC hopes" was on the India desk;
  // over forty days of lists, these words were on cricket and nothing else.
  'Test (?:wins?|victory|victories|defeats?|loss|draw)', 'World Test Championship', 'WTC (?:final|table|standings|points|hopes|cycle)',
  'Kerala Blasters', 'Mohun Bagan', 'East Bengal FC', 'BCCI', 'FIFA', 'UEFA', 'ICC (?:rankings|event|trophy|tournament|chair)',
].join('|') + ')\\b');
export const isSport = headline => SPORT_WORDS.test(String(headline || ''));
const ONLY_TECH = /\b(?:OpenAI|ChatGPT|Sam Altman|Anthropic|Nvidia|SpaceX|Starlink|TikTok|iPhone|WhatsApp|YouTube|Instagram|artificial intelligence|AI (?:model|chip|chatbot|start-?up|boom|bubble|race|safety)s?)\b/;

/* Is a headline plainly of the desk it has been put on? Asked only of a
   story that stands on one newsroom (lib/select.mjs): two newsrooms earn a
   story its place whatever it is about. */
const TECH_TOO = /\b(tech|technology|technologies|digital|online|gaming|video ?games?|satellites?|batter(?:y|ies)|EVs?|telecom|browser|laptops?|processors?|data cent(?:re|er)s?|encryption|algorithm\w*|open[- ]source|coding|developers?|wearables?|headset|drone)\b/i;
const SCIENCE_TOO = /\b(science|scientific|NASA|ISRO|space|astronauts?|orbit\w*|rocket|launch(?:es|ed)? (?:satellite|rocket|mission)|research|birds?|animals?|snakes?|whales?|insects?|plants?|fossil|energy|solar|ocean|earthquake|eruption|health|hospitals?|doctors?|patients?|diseases?|medical|medicine|drugs?|cancer|outbreak|surger\w+|surgeons?|Nipah|Ebola|dengue|malaria|tuberculosis|diabetes|nutrition|mental health)\b/i;
const MARKET_REPORT = /\b(?:stocks?|shares?|equit(?:y|ies)|markets?|sensex|nifty|nasdaq|dow|wall street|bonds?|yields?|gold|oil|crude|rupee|dollar|earnings|fed (?:meeting|decision))\b.*\b(?:ease|eases|rise|rises|fall|falls|slip|slips|climb|climbs|gain|gains|drop|drops|steady|steadies|rally|rallies|surge|surges|retreat|retreats|ahead of|before)\b/i;
/* A headline whose subject IS a market: narrower than the above, which only
   has to keep such a report off two desks and may be wrong about a tanker. */
const MARKET_HEADLINE = /^(?:Gold|Silver|Oil|Crude|Brent|Stocks|Shares|Sensex|Nifty|Rupee|Dollar|Bitcoin|Markets?|Wall Street|Bond yields|(?:Asian|European|US|Indian|Global) (?:shares|stocks|markets))\b[^,;:]{0,30}\b(?:steady|steadies|eases?|rises?|falls?|slips?|climbs?|gains?|drops?|rall(?:y|ies)|surges?|retreats?|edges?|inch(?:es)?|holds?|flat|higher|lower|opens?|ends?|closes?)\b/;
export function onItsDesk(desk, headline) {
  const h = String(headline || '');
  // A market report is the business desk's, whichever company it mentions.
  if ((desk === 'tech' || desk === 'science') && MARKET_REPORT.test(h)) return false;
  if (desk === 'tech') return TECH_WORDS.test(h) || TECH_TOO.test(h);
  if (desk === 'science') return SCIENCE_WORDS.test(h) || SCIENCE_TOO.test(h);
  return true;
}

/* The desk a whole cluster belongs on. One outlet filing it as national
   news is enough; otherwise the wording that was chosen decides. */
export function deskOfCluster(c) {
  const items = c?.items || [];
  /* What a sports paper reports is sport, whoever else carried it and
     wherever they filed it. "Shaheen says he opted for domestic first-class
     matches on advice of father-in-law Shahid Afridi" — a Pakistani
     cricketer, from a wire's national feed and a sports magazine — was on
     the India desk under the word INDIA: its headline names no game and no
     country, and nothing else in it said what it was. */
  if (items.some(i => SPORT_ONLY.test(String(i?.source || '').trim()))) return 'sports';
  // …or what any of its newsrooms filed under sport, or what its headline
  // can only be.
  const general = t => !t || t === 'india' || t === 'world' || t === 'top';
  /* …and what is only about the technology companies, with no place here
     in it, is technology: "AI Smarter Than Humans Is Almost Here, Says
     OpenAI CEO Sam Altman" was on the India desk under the word INDIA,
     because the Indian site that carried it files everything there. */
  // (Not a market report that mentions one of them: "Stocks ease as caution
  // prevails before Nvidia earnings, Fed meeting" went to the technology
  // desk by this rule on the day it was written.)
  if (general(c?.lead?.topic) && ONLY_TECH.test(c?.lead?.title || '') && !namesHome(c?.lead?.title || '')
      && !MONEY_WORDS.test(c?.lead?.title || '') && !MARKET_REPORT.test(c?.lead?.title || '')) return 'tech';
  if (items.some(i => i?.topic === 'sports') || (general(c?.lead?.topic) && isSport(c?.lead?.title))) return 'sports';
  /* …and a market report is the business desk's: "Gold steady ahead of Fed
     rate call, US inflation data", from a wire's general feed, was WORLD
     NEWS on 2026-12-08. */
  if (general(c?.lead?.topic) && MARKET_HEADLINE.test(c?.lead?.title || '') && SECTIONS.some(s => s.id === 'business')) return 'business';
  const lean = items.find(i => i.leans)?.leans || null;
  /* One outlet filing it under India is enough — when that outlet is the
     lead, or at least half of those that carried it did the same. Not when
     it is one among several: an "India" feed is not always only India's
     news, and the first two-desk edition put a militant attack on a mine in
     Pakistan on the India desk because one outlet of three ran its video
     in that feed. */
  const filed = items.filter(i => i.national).length;
  /* …and not, either, when the headline that was chosen is another
     outlet's and names only places abroad: "Canada's Barrick suspends
     Pakistan mining operations after militants kill 8", from an American
     broadcaster, was India's news — labelled INDIA — because the one Indian
     outlet beside it had it in its India feed. An outlet's own filing
     decides for its own headline. */
  const title = c?.lead?.title || '';
  const abroadOnly = namesAbroad(title) && !namesHome(title);
  const national = filed > 0 && (!!c?.lead?.national || (filed * 2 >= items.length && !abroadOnly));
  // A subject's desk first, unless an outlet filed it as national news.
  const subject = national ? null : subjectDeskOf(c?.lead?.topic, c?.lead?.title);
  return subject || deskOf(c?.lead?.topic, c?.lead?.title, { national, leans: lean });
}

export function sectionLabel(id) {
  return (SECTIONS.find(s => s.id === id) || {}).label || 'NEWS';
}

/* Split already-ranked clusters into sections.
 *
 * Top stories are chosen first and then held back from their own sections, so
 * no story appears in two posts. A reader scrolling the account should not
 * meet the same headline twice in one morning, and a section post made of
 * stories they have just seen in Top is not worth the tap.
 *
 * `eligible` is supplied by the caller rather than reimplemented here: it is
 * what enforces corroboration and the no-repeats rule, and having two places
 * decide what may be published is how one of them ends up more permissive.
 */
export function sortIntoSections(ranked, {
  top = [],                       // clusters already taken for Top stories
  perSection = 3,
  // Business is crypto, India markets and world markets together, and on a
  // busy crypto day it came out as three Bitcoin stories — one subject told
  // three times, which is not a section, it is a feed.
  maxPerTopic = 2,
  eligible = () => true,
  allowRepeatsInSections = false,
} = {}) {
  const taken = new Set(allowRepeatsInSections ? [] : top);
  const titlesInTop = allowRepeatsInSections ? [] : top.map(c => c.lead.title);

  const out = [{ id: 'top', label: 'TOP STORIES', clusters: top }];

  /* One story per subject, per section.
   *
   * INDIA went out with three cards about the Jio IPO: the share sale, the
   * price band, and the subscription figure. Clustering cannot catch that —
   * their wording overlaps less than an unrelated Jio story does, so any
   * threshold that merged them would merge things that are not the same
   * story. Counting which words are rare across the day's headlines can:
   * "jio" in three of them is a subject, and a section does not need the
   * same subject three times. */
  const df = documentFrequency(ranked.map(c => c.lead.title));
  // Every headline already in the edition, whichever post it is in.
  const elsewhere = [...titlesInTop];

  for (const section of SECTIONS) {
    if (section.id === 'top') continue;
    const chosen = [];
    const perTopic = new Map();

    const consider = (capped) => {
      for (const c of ranked) {
        if (chosen.length >= perSection) break;
        if (taken.has(c)) continue;
        if (sectionOf(c.lead.topic, c.lead.title) !== section.id) continue;
        if (capped && (perTopic.get(c.lead.topic) || 0) >= maxPerTopic) continue;
        // Unlike the topic cap, this one is NOT dropped when filling the
        // remaining slots. A shorter section is better than the same story
        // told three times — that is what the second pass is for, and it is
        // how all three Jio cards got in.
        if (chosen.some(x => sharesSubject(c.lead.title, x.lead.title, df))) continue;
        /* And not a subject the edition already has, anywhere in it.
         *
         * This looked only at its own section. Top takes its stories first,
         * and they are held back from the sections by identity — the same
         * cluster cannot appear twice. A DIFFERENT cluster about the same
         * event could, and did: Top led with the blast at the research
         * centre, twice, and SCIENCE ran the explainer about it. Every post
         * in an edition goes to one account on one morning; a reader does
         * not experience them as sections. */
        if (elsewhere.some(t => sharesSubject(c.lead.title, t, df))) continue;
        // A minor story never publishes — not in Top, and not riding along in
        // a section either. The old rule only required one story above minor
        // per section, so a product launch still went out beside real news.
        if (c.tier === 'minor') continue;
        if (!eligible(c, chosen, titlesInTop)) continue;
        chosen.push(c);
        taken.add(c);
        elsewhere.push(c.lead.title);
        perTopic.set(c.lead.topic, (perTopic.get(c.lead.topic) || 0) + 1);
      }
    };

    consider(true);
    // Then fill any remaining slot without the cap, rather than running a
    // shorter section on a day when one subject genuinely is the news.
    consider(false);

    out.push({ id: section.id, label: section.label, clusters: chosen });
  }

  // A section with nothing in it is not a post. Nor is one where nothing rises
  // above minor: BUSINESS came out as three Bitcoin items, every one of them
  // a price or a purchase, and a post made entirely of those says the channel
  // thinks they are the day's business news. Top is kept even when thin,
  // because an empty Top means the whole run found nothing, and that should
  // be visible rather than quietly dropped.
  // Nothing minor gets this far now, so a section is worth posting when it
  // has anything in it at all.
  const worthPosting = s => s.clusters.length > 0;

  return out.filter(s => s.id === 'top' || worthPosting(s));
}

/* Split already-ranked clusters onto the two desks.
 *
 * `quota` is how many stories each desk may offer. India's is the larger:
 * the channel is Indian and so are the people reading it.
 *
 * The caps are about what a desk reads like, not about any one story. Seven
 * India posts of which five are the Sensex is a markets channel, so money
 * stories are held to a share of the desk — a firm one, kept on the second
 * pass, because a shorter desk is better than a finance feed. Technology,
 * science and health are each held to two for the same reason.
 *
 * Everything that decides whether a story may be published at all —
 * corroboration, repeats — is `eligible`, supplied by the caller, exactly as
 * it is for the sections above.
 *
 * The last third of a desk goes to stories people pass on. The owner asked
 * for more of them, and there are two ways to give it: let a shareable story
 * out-rank one that matters more, or keep the front of the desk for what
 * matters and hand the places AFTER it to the stories with a reason to be
 * forwarded (lib/share.mjs) — a figure, a first, somebody held to account, a
 * rescue, a price or a rule that changes something for the reader. This does
 * the second. A share place is still only given to a story that cleared
 * every bar the others did — the same newsrooms behind it, never a minor
 * one, never one written as outrage or a guess, which lib/share.mjs gives
 * no reason at all. When there are none, the places go by rank as before.
 */
export const SHARE_PLACES = 1 / 3;
/* Of those, how many go first to a story India is talking about
   (lib/trends.mjs): two on a desk of five or more, one on a desk of two to
   four — on a desk of two, its second place — and none on a desk of one. */
export const trendPlaces = want => (want >= 5 ? 2 : want >= 2 ? 1 : 0);
const MONEY_TOPICS = new Set(['business', 'markets-india', 'markets-world', 'crypto']);
const SUBJECT_TOPICS = new Set(['tech', 'science', 'health']);

/* On a subject's own desk, its routine news is news. A phone launch, a
   quarter's results and a share that fell are "minor" on a front page — one
   company's own business — and are exactly what a technology or a business
   desk is for. They are let on to their own desk, and only there, when
   THREE newsrooms carried them: a higher bar than the two a story needs
   anywhere else, because one company's announcement repeated by one more
   outlet is still an announcement. Crypto stays off: it is not a beat this
   channel covers. Entertainment needs two newsrooms like anything else, and
   what a star ate, wore or posted is refused before it gets here. */
export const SUBJECT_MINOR_SOURCES = 3;
export const ENTERTAINMENT_SOURCES = 2;   // two, now that what a star ate or wore is refused outright

export function sortIntoDesks(ranked, {
  quota = { india: 7, world: 5 },
  eligible = () => true,
  sharePlaces = SHARE_PLACES,
  already = [],
  // What the channel leads with (lib/beat.mjs), or null for a desk filled
  // by importance alone, as it was.
  beat = null,
  // A story → the trends it is (lib/trends.mjs, trendingOf), or null.
  trending = null,
} = {}) {
  const df = documentFrequency([...ranked.map(c => c.lead.title), ...already]);
  const taken = new Set();
  const elsewhere = [...already];  // every headline already in the edition
  // …and, of the stories taken in this run, every headline each was told
  // under (select.mjs, oneStoryToldTwice).
  const told = [];
  // The ones with a reason to be passed on, most reasons first; rank decides
  // between equals, because the sort is stable and `ranked` is in rank order.
  // Being about India is not such a reason — on this desk everything is.
  const passedOn = ranked.filter(c => (c.share || 0) > 0 && hasReason(c.shareReasons))
    .sort((a, b) => b.share - a.share);

  /* The stories on the channel's beat, in rank order — and each one told
     which subjects it is on, so that the reason goes with it to the owner. */
  const beatOf = new Map();
  if (beat) for (const c of ranked) {
    const names = onBeat(c.lead.title, beat);
    if (names.length) beatOf.set(c, names);
  }
  const onTheBeat = ranked.filter(c => beatOf.has(c));

  /* What India is talking about, of the stories that cleared every bar —
     each told which trends it is. A trend is people passing a story on
     now, so its places come out of those kept for what people pass on
     (TREND_PLACES): the front of the desk and the beat are not touched,
     and nothing the rules refused is let in by being talked about. */
  const trendOf = new Map();
  if (trending) for (const c of ranked) {
    let names = [];
    try { names = trending(c) || []; } catch { names = []; }
    if (names.length) trendOf.set(c, names);
  }
  const onTrend = ranked.filter(c => trendOf.has(c));

  return DESKS.map(desk => {
    const want = Math.max(0, quota[desk.id] ?? 0);
    const chosen = [];
    const perTopic = new Map();
    const money = () => chosen.filter(c => MONEY_TOPICS.has(c.lead.topic)).length;
    // A third of the desk, and never fewer than two.
    const moneyCap = Math.max(2, Math.floor(want / 3));

    // How many places are kept for what people pass on. None on a desk of
    // one or two: its only places are its lead's.
    const kept = want >= 3 ? Math.floor(want * Math.max(0, Math.min(1, sharePlaces))) : 0;
    /* And how many for the channel's beat. Never so many that, with the
       places above, the front of the desk — the day's news by importance —
       is left with fewer than a third of it. */
    const front = Math.max(1, Math.ceil(want / 3));
    const keptBeat = Math.max(0, Math.min(placesFor(desk.id, want, beat), want - kept - front));
    /* …and, of the places kept for what people pass on, how many go first
       to what is trending. A desk of two keeps none of those, and its
       second place may go to a trending story instead: on India's X most
       of what trends is cricket, and the sports desk has two places (the
       trial of 2026-12-12). Never its first place, and never so many that
       the front is left with less than a third. */
    const wantTrend = onTrend.length ? trendPlaces(want) : 0;
    const extraTrend = Math.max(0, Math.min(wantTrend - kept, want - kept - keptBeat - front));
    const keptTrend = Math.min(wantTrend, kept + extraTrend);

    const consider = (strict, from = ranked, upTo = want, why = null) => {
      for (const c of from) {
        if (chosen.length >= upTo) break;
        if (taken.has(c)) continue;
        if (deskOfCluster(c) !== desk.id) continue;
        const t = c.lead.topic;
        if (c.tier === 'minor' && !(!PLACE_DESKS.has(desk.id) && t !== 'crypto'
                                    && (c.sources || 0) >= SUBJECT_MINOR_SOURCES)) continue;
        if (desk.id === 'entertainment' && (c.sources || 0) < ENTERTAINMENT_SOURCES) continue;
        // What somebody said to an interviewer is not the desk's news.
        // (Which desk it is on decides how much counts as talk: select.mjs.)
        if (isSomebodysSaying(c.lead.title, desk.id)) continue;
        // The caps are for the desks named after places. A subject's own
        // desk is all that subject, which is the point of it.
        if (PLACE_DESKS.has(desk.id)) {
          if (MONEY_TOPICS.has(t) && money() >= moneyCap) continue;
          if (strict && SUBJECT_TOPICS.has(t) && (perTopic.get(t) || 0) >= 2) continue;
        }
        // One story per subject, across both desks: they go to one account
        // on one morning, and nobody reads them as desks.
        if (elsewhere.some(title => sharesSubject(c.lead.title, title, df))) continue;
        const under = (c.items || []).map(i => i.title).filter(Boolean);
        if (told.some(titles => oneStoryToldTwice(under, titles, df))) continue;
        if (!eligible(c, chosen, elsewhere, desk.id)) continue;
        // Said on the story, so the owner can see which places were given
        // for this and disagree: a reason nobody can see cannot be argued.
        const names = beat?.desks?.has(desk.id) ? beatOf.get(c) : null;
        chosen.push({
          ...c,
          ...(why === 'share' ? { sharePick: true } : {}),
          // On the beat, whichever way it got here; and whether it was
          // given one of the places kept for that.
          ...(names ? { beat: names } : {}),
          ...(why === 'beat' ? { beatPick: true } : {}),
          // Trending, whichever way it got here; and whether that is what
          // gave it its place.
          ...(trendOf.has(c) ? { trending: trendOf.get(c) } : {}),
          ...(why === 'trend' ? { trendPick: true } : {}),
        });
        taken.add(c);
        elsewhere.push(c.lead.title);
        told.push(under);
        perTopic.set(t, (perTopic.get(t) || 0) + 1);
      }
    };

    consider(true, ranked, want - kept - keptBeat - extraTrend);        // the front: what matters most
    /* The place the front lends to what is trending — and, where nothing
       trending cleared the bar, back to the front by rank. (In the trial
       of 2026-12-12 it was left for the places kept for sharing, and a
       one-newsroom story about a footballer's son took the sports desk's
       second place from a world title fight.) */
    if (extraTrend) {
      consider(true, onTrend, want - kept - keptBeat, 'trend');
      consider(true, ranked, want - kept - keptBeat);
    }
    if (keptBeat) consider(true, onTheBeat, want - kept, 'beat');   // then the channel's beat
    if (keptTrend > extraTrend) consider(true, onTrend, want - kept + keptTrend - extraTrend, 'trend');  // then what India is talking about
    consider(true, passedOn, want, 'share');               // then what people pass on
    consider(true);                               // then whatever is left, by rank
    consider(false);
    return { id: desk.id, label: desk.label, clusters: chosen };
  }).filter(d => d.clusters.length);
}
