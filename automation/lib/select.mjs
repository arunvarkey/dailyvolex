/* Deciding what is worth posting.
 *
 * The ranking rests on one idea: a story carried by several independent
 * outlets within a few hours is far more likely to be real and to matter than
 * a single outlet's piece. That is also the cheapest available defence against
 * putting something false out under the channel's name.
 */

import { independentSources, concentrationWarnings, ownerOf, canonicalSource } from './outlets.mjs';
import { sortIntoSections, sortIntoDesks, deskOfCluster, onItsDesk, namesAbroad, namesHome } from './sections.mjs';
import { isPublicity, NAMES as UNION_NAMES } from './publicity.mjs';
import { plainestWording, conflictsOfInterest, figuresByKind } from './narrative.mjs';
import { tierOf, TIER_POINTS, TIERS } from './importance.mjs';
import { shareScore, MAX_SHARE_POINTS } from './share.mjs';

const STOP = new Set(('a an the and or but of for to in on at by with from as is are was were be been '
  + 'has have had will would could should may might can says said after before over under new '
  /* ("All 30 under quarantine test negative for Nipah; no new cases
     reported: Telangana Health Minister" and "All cost and no living in
     Telangana" were one story on 2026-12-09 — they share "all" and the
     State — and the Nipah headline went out over a feature on prices.) */
  + 'this that these those it its his her their our your up down out off than then now all no not').split(' '));

/* Outlets write the same fact differently, and the differences are
   predictable. Without folding these together, "Fed cuts rates 25bps" and
   "Federal Reserve cuts rates by 25 basis points" look like two separate
   stories — which would wreck the corroboration count that everything here
   depends on. */
/* A people is its country, for counting words. "Belgian government
   collapses, Premier De Wever quits amid budget spat" was on offer at 3 pm
   on 2026-12-12 and "Belgium government collapses, PM resigns after budget
   talks fail" was added beside it at 4; "At least 7 dead … blasts at
   Serbian explosives factory" and "Several killed in Serbia explosions"
   likewise — each pair one word apart, and that word the country. Not
   "Indian" or "American": on this channel nearly every headline is one or
   the other, and the word would join stories that only share a country. */
const PEOPLES = {
  afghan: 'afghanistan', armenian: 'armenia', australian: 'australia', austrian: 'austria', azerbaijani: 'azerbaijan',
  bangladeshi: 'bangladesh', belarusian: 'belarus', belgian: 'belgium', bhutanese: 'bhutan', brazilian: 'brazil',
  burmese: 'myanmar', cambodian: 'cambodia', canadian: 'canada', chilean: 'chile', chinese: 'china', colombian: 'colombia',
  cuban: 'cuba', danish: 'denmark', dutch: 'netherlands', egyptian: 'egypt', emirati: 'uae', ethiopian: 'ethiopia',
  filipino: 'philippines', finnish: 'finland', french: 'france', german: 'germany', greek: 'greece', haitian: 'haiti',
  hungarian: 'hungary', indonesian: 'indonesia', iranian: 'iran', iraqi: 'iraq', irish: 'ireland', israeli: 'israel',
  italian: 'italy', japanese: 'japan', jordanian: 'jordan', kenyan: 'kenya', korean: 'korea', kuwaiti: 'kuwait',
  lankan: 'lanka', lebanese: 'lebanon', libyan: 'libya', malaysian: 'malaysia', maldivian: 'maldives', mexican: 'mexico',
  mongolian: 'mongolia', nepali: 'nepal', nepalese: 'nepal', nigerian: 'nigeria', norwegian: 'norway', pakistani: 'pakistan',
  peruvian: 'peru', polish: 'poland', portuguese: 'portugal', qatari: 'qatar', romanian: 'romania', russian: 'russia',
  saudi: 'saudi', serbian: 'serbia', singaporean: 'singapore', spanish: 'spain', sudanese: 'sudan', swedish: 'sweden',
  swiss: 'switzerland', syrian: 'syria', taiwanese: 'taiwan', thai: 'thailand', tibetan: 'tibet', turkish: 'turkey',
  ukrainian: 'ukraine', venezuelan: 'venezuela', vietnamese: 'vietnam', yemeni: 'yemen',
};
const A_PEOPLE = new RegExp('\\b(' + Object.keys(PEOPLES).join('|') + ')s?\\b', 'g');

function normalise(title) {
  return String(title).toLowerCase()
    .replace(A_PEOPLE, (_, w) => PEOPLES[w])
    .replace(/(\d)([a-z])/g, '$1 $2')             // 25bps -> 25 bps
    .replace(/\bbasis points?\b/g, 'bps')
    .replace(/\bpercentage points?\b/g, 'pct')
    .replace(/\bper cent\b|\bpercent\b/g, 'pct')
    .replace(/\bfederal reserve\b/g, 'fed')
    .replace(/\breserve bank of india\b/g, 'rbi')
    // The same institution, written the way a foreign wire writes it. Without
    // this, "India central bank hikes policy rate to 6.00%" and "Reserve Bank
    // of India MPC hikes repo rates … to 6%" had one word in common, and the
    // rate rise went out as two posts.
    .replace(/\bindia(n|'s|’s)? central bank\b/g, 'rbi')
    .replace(/\b(us|u\.s\.|american) central bank\b/g, 'fed')
    .replace(/\bsecurities and exchange commission\b/g, 'sec')
    .replace(/\bexchange[- ]traded funds?\b/g, 'etf')
    .replace(/[^a-z0-9$%. ]/g, ' ');
}

/* Being in a finance outlet's feed does not make a story finance news: a
   crypto site's tech section put "Claude cracks a 25-year NSA number mystery"
   straight into the shortlist. A story has to actually be about markets,
   money, companies or policy to belong on this channel. */
const TOPICAL = [
  // markets and instruments
  'market','markets','stock','stocks','share','shares','equity','equities','index','indices',
  'bond','bonds','yield','yields','commodity','commodities','oil','gold','futures','etf','ipo',
  'nasdaq','dow','s&p','sensex','nifty','ftse','nikkei','forex','currency','dollar','rupee','euro','yen',
  // The rejection log caught this gate refusing "Korea's KOSPI crashes
  // another 5%" — a stock index it had never heard of. Indices and exchanges
  // the original list missed:
  'kospi','hang seng','dax','cac','asx','moex','bovespa','tsx','sse','nse','bse','sensex',
  // and the vocabulary of the economy, which it also lacked entirely:
  'economy','economic','economist','quarterly','results','housing','property','realty',
  'real estate','trade','exports','imports','manufacturing','output','jobs','unemployment',
  'wages','consumer','retail','sales','growth','demand','supply','capex','spending',
  // crypto
  'bitcoin','btc','ethereum','eth','crypto','cryptocurrency','blockchain','token','tokens','stablecoin',
  'defi','exchange','mining','miner','wallet','altcoin','solana','xrp','binance','coinbase','custody',
  // money and policy
  'fed','federal reserve','rbi','ecb','central bank','rate','rates','inflation','cpi','gdp','recession',
  'tariff','tax','budget','stimulus','debt','deficit','regulator','regulation','sec','cftc','lawsuit',
  'settlement','fine','ban','approval','approves','licence','license',
  // corporate and money flows
  'earnings','revenue','profit','loss','losses','merger','acquisition','acquires','funding','raise',
  'raises','valuation','billion','million','trillion','investor','investors','fund','bank','banking',
  'price','prices','surge','plunge','rally','rallies','slump','soars','tumbles','jumps','falls',
];

/* Stock tips are not news. "Analyst recommends 3 stocks to buy" is somebody's
   advice with a price target attached, and putting it out under a news
   channel's name is both weak editorially and uncomfortably close to passing
   on financial advice. */
const TIPS = /\b(recommends?|top picks?|stocks? to (buy|watch|sell)|buy or sell|target price|should you (buy|invest)|multibagger|best stocks?|these \d+ stocks?)\b/i;

/* Price speculation is not news either. "Can ETH get back to $3,000?" reports
   nothing that happened — it is a guess with a question mark, and a news
   channel that runs guesses starts being read as one.

   Deliberately narrow: an institution forecasting something IS news ("Fed
   forecasts two more cuts"), so only speculative framing is caught, not the
   word "forecast". */
const SPECULATION = [
  /\bprice prediction\b/i,
  /\bprediction[s]?\s*[:?]/i,
  /\bcan \w+ (hit|reach|get back to|break|top|return to)\b/i,
  /\bwill \w+ (hit|reach|crash|soar|rally|double|plunge|moon)\b/i,
  /\b(could|might|may) (hit|reach|soar|crash|plunge|double|rally to)\b/i,
  /\bwhat'?s next for\b/i,
  /\bwhere (is|will) \w+ (headed|head|go)\b/i,
  /\bhow (high|low) (can|will|could)\b/i,
  /\bwhy (is|are|did|has) \w+ (stock|share|price)?\s*(gaining|falling|rising|dropping|surging|crashing)\b/i,
  /\bby (the end of )?20\d\d\?/i,
  // Reported intention is not a reported event. "Elon Musk considering
  // Tesla-SpaceX merger" led the post; nothing had happened. Kept
  // narrow to the deal words, because a government considering a policy
  // is ordinary news and this channel should carry it.
  /\b(considering|mulling|weighing|exploring|eyeing)\b[^.]*\b(merger|acquisition|takeover|buyout|bid for|stake in|ipo|listing|sale of)\b/i,
  // "AI-powered personal assistants could reshape the digital economy"
  // is an essay's thesis, not something that happened.
  /\b(could|might|may|set to|poised to)\s+(reshape|transform|disrupt|upend|revolutionise|revolutionize|change everything)\b/i,
  // Not "outlook for 2027": an institution revising its outlook is news, and
  // "IMF cuts global growth outlook for 2027" is exactly the kind of story
  // this channel exists to carry.
];

export function isSpeculation(title) {
  return SPECULATION.some(re => re.test(String(title)));
}

export function isAdvice(title) {
  return TIPS.test(String(title)) || isSpeculation(title);
}

/* Not news, whatever section it came from. Broadening the feeds means taking
   whatever a front page carries, and a front page carries a lot of this. */
const JUNK = [
  /\bhoroscope|astrology|zodiac|rashifal\b/i,
  /\brecipe|how to (cook|make)\b/i,
  /\b(deals?|offers?|discount|sale) (on|of|live|today)\b/i,
  // A shopping guide is not news. "We tested five power banks to see which
  // charges fastest" was offered on the Technology desk.
  /\b(we (tested|tried|reviewed|compared|ranked)|hands[- ]on|buying guide|buyer'?s guide|worth (buying|it)\b|should you buy|best .{0,30} to buy|\breview:|\btop \d+ \w+ (to|for|under)\b)/i,
  /\bbest \d+ (phones?|laptops?|gadgets?|gifts?)\b/i,
  // …nor is a catalogue of what is on sale this year: "Wi-Fi 6 Routers in
  // India (2026) From TP-Link, Tenda And D-Link For High Speed Home
  // Broadband Internet" was offered on the Technology desk on 2026-12-09,
  // its card telling the reader which was "the safest buy". The year in
  // brackets after the goods is the catalogue's mark.
  /\b\w+s(?: in [A-Z][\w-]+)? \(20\d\d\)\s+(?:from|under|to buy)\b/i,
  /\bbest\b[^.]*\(20\d\d\)/i,
  /\b(photos?|pics?|images?|in pictures)\s*[:|]/i,
  /\bviral video|watch:|caught on camera\b/i,
  /\b(wedding|birthday|dating|girlfriend|boyfriend|divorce) (photos?|pics?|rumou?rs?)\b/i,
  // What a famous person ate, wore, posted or was seen doing. The first
  // entertainment story ever offered was an actor sending a co-star sixty
  // dishes; this is the rule that should have been there.
  /\b(airport look|gym look|spotted (at|in|with)|was seen|steps out|turns heads|net worth|diet|workout|vacation|holiday(ing)? (pics?|photos?)|birthday (wish|bash|post)|wishes|trolled|trolls|fans (react|go|can'?t)|reacts? to|breaks? (the )?silence|opens? up (on|about)|shares? (a |an )?(pic|photo|video|post|glimpse|selfie)|glimpse|unseen (pics?|photos?)|throwback|ootd|outfit|lehenga|saree look|baby bump|dating rumou?rs?)\b/i,
  /\bquiz|crossword|puzzle\b/i,
  /\bdaily (digest|briefing) for\b/i,
  // A page of notes on the news, not the news: "FM Sitharaman on Indian
  // Economy: Key Insights".
  /\b(?:key (?:insights|takeaways|highlights|points|facts)|all you need to know|everything you need to know|check details|details (?:here|inside))\b/i,
  // …or a list of them: "Manchester City financial rule breaches: The 10
  // most interesting findings" was offered as SPORTS on 2026-12-09. The
  // finding was the news, a day before; this is a newsroom counting.
  /\b(?:the\s+)?(?:\d+|five|six|seven|eight|nine|ten)\s+(?:most\s+\w+|biggest|key|main|major|top)\s+(?:findings|takeaways|things|points|moments|questions|lessons|revelations|highlights|facts)\b/i,
  // A digest is several stories under one label, and its headline is a list:
  // "World in Brief: OpenAI and Anthropic restrict encryption research; US
  // Army completes execution by firing squad" was offered as one story.
  /^(?:the )?(?:world|news|india|nation|morning|evening|business|markets?|week|day|sports?) in brief\b/i,
  /\bin brief\s*[:|–—-]/i,
  // A market report from one hour of the day is wrong by the next: "Markets
  // climb in early trade on buying in IT stocks", on offer at noon.
  /\b(?:in|at|during) (?:early|opening|morning|mid-?day|noon|afternoon|late|closing) (?:trade|deals|session)\b/i,
  // …or one story and a wave at the rest: "US military hits tanker trying
  // to evade its blockade of Iranian ports, and other Mideast news".
  /,? and (?:other|more) [\w’' -]{2,30} news\s*$/i,
  /^(?:morning|evening|daily|weekly|weekend|sunday) (?:briefing|brief|digest|wrap|round-?up|newsletter)\b/i,
  /\b(?:news wrap|top (?:stories|headlines) (?:of|today|this)|headlines (?:of the day|today|this (?:morning|evening)))\b/i,
  // An episode listing is not a story. "PODCAST: Ukraine intelligence
  // sharing, France reels and Alberta's vote" went out in a WORLD section —
  // three unrelated subjects and a running order, which is a programme, not
  // something that happened.
  // The separator has to include a full stop. "Video. Latest news
  // bulletin | October 21st, 2026 – Morning" went out as a WORLD story:
  // it is a line in a broadcaster's video index, and the rule missed it
  // only because the word was followed by "." rather than ":".
  /^\s*(podcast|listen|watch|video|live blog|liveblog|in charts?|explained)\s*[:|.-]/i,
  /\bnews bulletin\b/i,
  /\b(episode \d+|full episode|catch up on)\b/i,
  // A fixture listing is not a story. "India Women vs Zimbabwe Women 2026 -
  // 3rd T20I" was published as news; it is a line in a schedule.
  /\bvs\.?\b[^.]*\b(\d+(st|nd|rd|th)\s+)?(t20i?|odi|test|match|leg|round|final|semi|quarter)\b/i,
  /\b(live\s+(score|blog|updates)|scorecard|playing\s+xi|match\s+(preview|report)|day\s+[1-5]\b)/i,
  // The toss is where a match begins, and a card that says who bats first
  // is out of date before it is approved: "South Africa field six
  // debutants, ask India to bowl in Gqeberha" was offered on 2026-12-09.
  /\b(?:wins?|won) (?:the )?(?:coin )?toss\b|\b(?:opts?|opted|elects?|elected|chooses?|chose) to (?:bat|bowl|field)\b/i,
  /\b(?:asks?|asked|invites?|invited) \w+(?: \w+)? to (?:bat|bowl|field)(?: first)?(?=\s*(?:$|[,;:]|(?:in|at|on|after|as)\b))/i,
  /\bput(?:s)? \w+(?: \w+)? in to bat\b/i,
  // …and so is what two fighters say of each other beforehand: "Tyson Fury
  // and Anthony Joshua trade barbs at press conference and ring walk settled
  // with coin toss" was offered on 2026-12-10, three days before the fight.
  /\btrade[sd]? barbs\b|\bweigh[- ]in\b/i,
  // …and a speech that is "set to" be made: "Putin is set to hold his annual
  // year-end news conference" (2026-12-10).
  /\bset to (?:hold|host|address|deliver|give)\b[^.]{0,60}\b(?:news conference|press conference|speech|address|rally|summit|briefing)\b/i,
  // …and a piece that explains instead of reporting: "Germany's far-right
  // AfD now has a state government: What's next?" was offered as WORLD on
  // 2026-12-10, two days after the swearing-in, with a newspaper's morning
  // briefing counted as its second newsroom.
  /\bwhat(?:'|’)?s next\??\s*$|\bwhat (?:happens|comes) next\??\s*$|\bwhat (?:we know(?: so far)?|to know|you need to know)\b|^(?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|Morning|Evening|Daily|Weekend) briefing\b/i,
  // …or says of itself that it explains: "Yogi announces CM Kamal Yojana
  // for UP women; eligibility and benefits - explained" was offered an hour
  // after the announcement itself (2026-12-11), as a second story.
  /[-–—:;|,]\s*explained\s*$|\b(?:eligibility|benefits|rules|timeline|controversy|row)\s+explained\s*$|^what is\b.*\bexplained\s*$/i,
  // …and the day's markets, told as they stand at one hour: "Stocks slide on
  // AI financing worries, boosting US bonds" came with a second newsroom's
  // report of Hong Kong's close under it (2026-12-11).
  /^(?:(?:Asian?|Global|World|Wall Street|Hong Kong|US|European|Indian|Japanese|Chinese)\s+)?(?:stocks|shares|equities|markets|bourses)\s+(?:slide|slip|fall|drop|sink|tumble|dip|rise|gain|rally|climb|jump|surge|edge|open|close|end)\b/i,
  // …and a ruling a court has not yet given: "US Court To Decide Today If
  // Luigi Mangione's State Trial Can Go Forward" and "Salman Rushdie stabber
  // to get federal sentence in US court" were both offered at noon on
  // 2026-12-10 for cards that would be read after the court had sat. The
  // news is the ruling. Eight headlines in 608 said so, all of them
  // previews. (Not "refuses to rule", "asks the court to decide".)
  /^(?!.*\b(?:asks?|asked|urg(?:es|ed)|wants?|seeks?|sought|mov(?:es|ed)|requests?|requested|tells?|told)\b[^.]{0,40}\b(?:court|judge|bench|tribunal|SC|HC)\s+to\b).*\b(?:court|judge|bench|tribunal|jury|HC|SC|justices?)\b[^.]*?(?<!\b(?:refus(?:es|ed|ing)|declin(?:es|ed|ing)|fail(?:s|ed)|ask(?:s|ed)|urg(?:es|ed)|want(?:s|ed)|seeks?|sought|mov(?:es|ed)|unable|yet|not|how|whether|right|power|jurisdiction|authority)\s)\b(?:set to|expected to|due to|scheduled to|likely to|to|will)\s+(?:decide|rule|sentence|pronounce|deliver (?:its |the |a )?(?:verdict|judg))/i,
  /\b(?:to get|to receive)\s+(?:\w+\s+){0,2}sentence\b|\b(?:to be sentenced|faces sentencing|awaits sentencing|awaiting sentencing|set for sentencing)\b|\bverdict\s+(?:today|tomorrow|on (?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day)\b/i,
  // A market at one hour of the day: "Asia markets choppy after Fed hikes,
  // Nvidia files 10-Q" (2026-12-10).
  /\bmarkets? (?:choppy|mixed|volatile|subdued|flat|muted|cautious|jittery|wobbles?|wavers?)\b/i,
  /* A live blog is not a story.
   *
   * "Brazil election results 2026 live: Lula-Bolsonaro voting extended by 2
   * hours" went out on a card. It is a page that is still being written: what
   * it says now is not what it will say in an hour, and this channel pins a
   * card to a commit and posts it later. The headline above it is a running
   * state, not something that happened.
   *
   * The rule above wanted the words "live blog" or "live updates" together.
   * An outlet more often writes "live" on its own, as a label in front of a
   * separator, which is why that one missed it.
   *
   * Narrow, because "live" is an ordinary word. It counts only as a label —
   * immediately before a colon, pipe or spaced dash, or bracketed — or in
   * front of the words a live page actually uses. "Residents live in fear
   * after the blast" and "Live music returns to the city" keep their place. */
  /\blive\s*[:|]/i,
  /\blive\s+[-–—]\s/i,
  // …or as the tail a live page puts on whatever its latest line is:
  // "Russia wants to ‘destroy’ Britain’s financial markets, Ukrainian
  // president warns ahead of meeting with Burnham – UK politics live".
  /\s[-–—]\s[^–—]{0,40}\blive\s*$/i,
  /\blive\s+(updates?|blog|coverage|tracker|reporting|stream)\b/i,
  /[[(]\s*live\s*[\])]/i,
  /\bas it happened\b/i,
  /\blatest updates\b/i,
  /\b(full\s+squad|probable\s+xi|head\s+to\s+head|points\s+table|fixtures?)\b/i,
  // A machine printing prices is not reporting. "Bitcoin End Price (Previous
  // Epoch): $64,990 Current Price (C…" went out in a BUSINESS section.
  /\b(end price|current price|previous epoch|price update)\b/i,
  /^[A-Z]{2,5}\/[A-Z]{2,5}\s*[:=]/,                    // "BTC/USD: 64,990"
  // A roundup of the day is what this account publishes, not a story it
  // carries. "Here's what happened in crypto today" is somebody else's digest.
  /^\s*here'?s what happened\b/i,
  /\bwhat happened in \w+ (today|this week)\b/i,
  /^\s*(morning|evening|weekly|daily) (wrap|roundup|round-up|brief)\b/i,
];

/* Marketing written to look like news. A company announcing its own product
   is a press release however many outlets reprint it, and a news channel that
   carries them is doing the announcing for free. The tells are specific
   enough to match without catching real corporate news: "Microsoft exits UK's
   largest AI data centre project" is a story, "Introducing Bulbul V4 Flash"
   is a launch notice. */
const PRESS_RELEASE = [
  /^\s*introducing\b/i,
  /^\s*(meet|say hello to|announcing)\b/i,
  /\bpartners? with\b[^.]*\bto (advance|accelerate|deliver|transform|drive|power|enable)\b/i,
  // "Digital Science and Sunmedia partner on research impact" — the "with"
  // rule missed it because the phrasing is "partner on".
  /\bpartners?\s+on\b/i,
  /\b(is|are|now) (generally )?available (now|today)\b/i,
  /\bannounces the (launch|availability|release|general availability)\b/i,
  /\b(unveils|launches|debuts|rolls out) (its|their|the) new\b/i,
  /\bpress release\b/i,
  // A headline does not open by setting a date — a company's own
  // write-up of its own event does. "On October 20, the 2026 Chery
  // Global Innovation Conference was held in Wuhu" was ranked
  // significant and put in TECHNOLOGY.
  /^\s*on\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}\b/i,
  // Past passive is the voice of a press release, not of a headline.
  /\bwas\s+(successfully\s+)?(held|hosted|showcased|unveiled|launched)\b/i,
  // A company's own event. A climate or security summit is news; an
  // innovation, developer or user conference is a marketing occasion.
  /\b(innovation|developer|user|partner|investor)\s+(conference|summit|day|forum)\b/i,
  // No newsroom writes "Hon'ble" in a headline; whoever sent it out does.
  // "Hon'ble Prime Minister Narendra Modi Visits the Godrej Pavilion at
  // India Biennale 2026" was offered as INDIA (2026-12-08): a company's
  // release, from a wire's paid service and a site that reprinted it.
  /\bHon['’]?ble\b/i,
  // Nor "Reaffirms Long-Term Commitment": what a company says of itself.
  /\breaffirms?\s+(?:its\s+|their\s+)?(?:long[- ]term|strong|continued|unwavering|deep|steadfast)\s+commitment\b/i,
];

export function isPressRelease(title) {
  return PRESS_RELEASE.some(re => re.test(String(title)));
}

/* A rumour is not a story this channel can carry.
 *
 * "North Korea's 'Proof Of Life' Amid Kim Jong Un 'Brain Haemorrhage Death'
 * Rumour" was graded a LEAD and put second in the post, because it contains
 * the word "death". It is a story about an unverified rumour. This channel
 * has no reporters and cannot check it, and running it — even to report that
 * it is denied — puts the rumour in front of people under our name. */
const UNVERIFIED = [
  /\brumou?rs?\b/i,
  /\bunconfirmed\b/i,
  /\bproof of life\b/i,
  /\bspeculation (mounts|grows|swirls|is rife)\b/i,
  /\bconspiracy theor(y|ies)\b/i,
  /\b(claim|post|video)s? (go|goes|going|went) viral\b/i,
  /\bno official confirmation\b/i,
];

export function isUnverified(title) {
  return UNVERIFIED.some(re => re.test(String(title)));
}

/* Comment, not reporting.
 *
 * "Global Health Research in the America First Era" is an essay title: it has
 * no verb and reports nothing that happened. Note that `tidy` used to strip a
 * leading "Opinion:" — which laundered an op-ed into looking like news — so
 * these are refused here instead of being tidied into disguise. */
const OPINION = [
  /^\s*(opinion|comment|analysis|viewpoint|perspective|editorial|column)\s*[:|–—-]/i,
  /\bin the .{3,24} era\b/i,
  /\bthe case (for|against)\b/i,
  /\bwhy .{3,40} matters\b/i,
  /\b(rethinking|reflections on|lessons from|a tribute to)\b/i,
  /\bwhat .{3,40} means for\b/i,
  // …and whoever it is for: "'Ayodhya Of The South': What PM's Visit To
  // Madurai Temple Means Amid 'Deepam' Row" was the headline over a card
  // that said what he wore. The two newsrooms beside it had reported the
  // visit, and theirs is the headline when this one is not in the running.
  /(?:^|[:|–—-]\s*)["'‘“]?what .{3,60} means?\b/i,
  /\bis it time to\b/i,
  // An argument for what somebody ought to do: "How India can build an
  // ecosystem of lifelong health care learning".
  /^(?:how|why) .{2,40} (?:can|should|must|needs? to|ought to)\b/i,
  // …with or without the "how": "Labour should be bolder than the Tories
  // with stamp duty on shares – just abolish it" was a card's headline on
  // 2026-12-09, a columnist's, over the news report's lines. Who says
  // somebody should is the news; "should", said by nobody, is the paper.
  /^(?![\s\S]*\b(?:says?|said|told|tells|urges?|asks?|according to|rules?|orders?)\b)[^"“”‘’:]*\bshould\b[^"“”‘’:]*$/i,
  // …or the history of a thing: "Banga to Paschim Banga: The history of West
  // Bengal’s name, and the bids to rename it" was offered on 2026-12-09
  // beside a newsroom's question about identity cards, the proposal itself
  // not yet tabled.
  /(?:^|[:|–—-]\s*)(?:the|a brief|a short) (?:history|evolution|origins?|backstory) of\b/i,
  // …or one that opens on what ought to be done, with nobody doing it:
  // "Giving Indian research room to lead" was offered as SCIENCE on
  // 2026-12-09 from one newsroom, its cards the essay's first lines.
  /^(?:giving|reimagining|unlocking|bridging|towards?|navigating|decoding|harnessing|empowering)\s+(?![\s\S]*(?:[:;,]|\b(?:says?|said|is|are|was|were|has|have|will|cuts?|kills?|wins?|records?|finds?)\b))/i,
  // …or a reckoning somebody is said to face, or a first person's own
  // account: "India’s cyber systems are facing a reckoning driven by AI
  // agents" and "Women's Health Action Plan: I collected labels like Pokemon
  // cards before PMDD diagnosis" were both offered on 2026-12-10.
  /\bfac(?:es|ing|ed) a reckoning\b/i,
  /(?:^|[:|–—-]\s+)I (?:was|am|had|have|collected|lost|found|spent|thought|never|did|felt|feel|want|wanted|couldn['’]t|can['’]t|didn['’]t)\b/,
  // …or "must", or what a country "needs, not just": "India needs better
  // PhD research, not just more scholars. Industry must step in" was
  // offered as SCIENCE on 2026-12-09 with nothing under it.
  /^(?![\s\S]*(?:[:"“”‘’]|\b(?:says?|said|told|tells|urges?|asks?|according to|rules?|orders?|warns?)\b))[\s\S]*\b(?:must|needs?)\b[\s\S]*\b(?:not just|not merely|not only|step in|step up|do more|act now|rethink|wake up)\b/i,
];

/* A headline that asks something, or promises to explain it. Some of those
   are reports — "How a paper leak reached 1,500 students in Patna" — and
   stay. But the card is a headline, and one that opens on How or Why with
   nothing under it leaves the question standing: "Why the Trump
   administration has barred South Africa from the G20 summit in Florida"
   was offered with no second card, and "How an exact diagnosis, expertise
   and the right donor are giving patients a fresh start at [a hospital]"
   was an advertisement with none. Such a story is offered only with the
   card that answers it (shortlist.mjs). */
// (…or turns to it half way: "Rs 1 Crore Health Cover, No Room-Rent Limit.
// Why A Hospital Can Still Refuse You A Cashless Suite" was offered with
// nothing under it.)
export const promisesAnAnswer = title =>
  /^\s*["'‘“]?(?:how|why|what|who|where|when)\b/i.test(String(title || '')) || /\?\s*["'’”]?\s*$/.test(String(title || ''))
  || /[.:!]\s+["'‘“]?(?:How|Why|What|Here(?:’|')s (?:how|why|what))\b/.test(String(title || ''))
  // "…, here's one tech job that is booming": whatever "here's" points at
  // is on the newsroom's page and not in the headline.
  || /(?:^|[,:;–—-]\s+)here(?:(?:’|')?s| is| are)\b/i.test(String(title || ''));


export function isOpinion(title) {
  return OPINION.some(re => re.test(String(title)));
}

/* Too thin to be a headline at all.
 *
 * A SCIENCE section went out carrying "Middle East", and a TECHNOLOGY one
 * carried "Cognizant Technology Solutions Chosen" — a feed title truncated
 * into meaninglessness. Five words is the threshold because real headlines
 * clear it easily ("Earthquake kills 40 in Afghanistan" is five) and
 * fragments rarely do. */
export function isTooThin(title) {
  const t = String(title || '').trim();
  if (t.length < 28) return true;
  return t.split(/\s+/).filter(Boolean).length < 5;
}

/* A headline its feed cut off: one that opens a quotation and never closes
   it. "…Amazon starts removing them for saying ‘inappropriate, or dan" was
   offered on the Technology desk, stopped in the middle of a word. */
export function isCutOff(title) {
  const t = String(title || '').trim();
  const count = re => (t.match(re) || []).length;
  if (count(/“/g) > count(/”/g) || count(/"/g) % 2 === 1) return true;
  // A single mark that opens — after a space, before a letter — with none
  // after it that could close it. An apostrophe is not one.
  const at = t.search(/(?:^|\s)[‘'](?=[A-Za-z])/);
  return at >= 0 && !/[’'](?![A-Za-z])|[’'](?:s|t|d|re|ve|ll|m)?(?:[\s,.;:!?]|$)/.test(t.slice(at + 2));
}

export function isJunk(title) {
  return JUNK.some(re => re.test(String(title))) || isPressRelease(title);
}

export function isTopical(title) {
  const t = ' ' + String(title).toLowerCase().replace(/[^a-z0-9$&. ]/g, ' ').replace(/\s+/g, ' ') + ' ';
  // A currency amount is itself a strong signal: "$5M settlement", "₹2,000 crore".
  if (/[$€£₹]\s?\d/.test(title)) return true;
  return TOPICAL.some(w => t.includes(' ' + w + ' '));
}

/* Words that carry meaning, for comparing two headlines. */
/* A newsroom's label for the KIND of item, set in capitals at the front, is
   not a word of the headline: "EXCLUSIVE: India market regulator probing
   SpiceJet…" was marked to the owner as already posted, under "EXCLUSIVE:
   Russian nuclear plant blast killed scientists…" (2026-12-11) — the label
   was in three of the day's headlines, which is what a subject looks like. */
const A_LABEL = /^(?:EXCLUSIVE|BREAKING|WATCH|EXPLAINED|LIVE|UPDATE|ANALYSIS|OPINION|INTERVIEW|FACT CHECK|IN PICS|VIDEO)\s*[:|–—-]\s*/i;
/* An age is not what a story is about: "Four-year-old boy dies in hit-and-run
   crash in Bengaluru" was marked to the owner as already posted, under
   "Congress leader arrested in Keralam for sexually assaulting 16-year-old
   boy" (2026-12-20), on "year" and "old". 3 of the 24 such marks in the kept
   lists were an age and nothing else, and all 3 were wrong. */
const AN_AGE = /\b[\p{L}\d]+-(?:year|month|week|day)s?-olds?\b/giu;
export function keyWords(title) {
  title = String(title || '').replace(A_LABEL, '').replace(AN_AGE, ' ');
  return new Set(
    normalise(title)
      .split(/\s+/)
      // Numbers are kept whatever their length: "25" and "$90,000" are often
      // the most identifying part of a market headline.
      .filter(w => (w.length > 2 || /\d/.test(w)) && !STOP.has(w))
  );
}

/* A Hindi headline has no words here but its figures: "40 बैगा परिवारों के घर" was a village's first light, and matched "About 40 Santas
   cross a bay in Greece" on the 40 alone (2026-12-27). Two that cannot be read word by word are alike only if they are one. */
const readable = t => { const s = String(t || ''), all = (s.match(/\p{L}/gu) || []).length; return !all || (s.match(/\p{Script=Latin}/gu) || []).length >= all / 2; };
export function similarity(a, b) {
  if (!readable(a) || !readable(b)) return a === b ? 1 : 0;
  const A = keyWords(a), B = keyWords(b);
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared / Math.min(A.size, B.size);      // overlap, not Jaccard:
}                                                // a short headline inside a
                                                 // long one still counts.

import { looksLikeNews, NEWS_VERBS } from './verbs.mjs';
import { elsewhereThan } from './countries.mjs';
import { hasWireSlug, namesAnOutlet, citesANewsroom } from './voice.mjs';

/* What a headline is ABOUT, as far as word counting can tell.
 *
 * A word that appears in two or three headlines out of a hundred is naming
 * something — "Jio", "Starlink", "Rubio". A word in forty of them is not.
 * This is document frequency and nothing cleverer, which is enough: the point
 * is only to notice that three headlines are about the same subject.
 *
 * Numbers are excluded. "2" being rare says nothing about what a story is.
 */
export function documentFrequency(titles) {
  const df = new Map();
  for (const t of titles)
    for (const w of keyWords(t)) df.set(w, (df.get(w) || 0) + 1);
  // How many headlines that was, so "common" can be a proportion rather
  // than a number that is only right for one size of day.
  df.total = titles.length;
  /* Words some outlet wrote in lower case, in the middle of a headline.
   *
   * "One rare word in common" was written for names — "lula" in three
   * headlines out of three hundred is a subject. Rarity alone cannot tell a
   * name from a noun, though, and on a day when "scheme" is in exactly two
   * headlines, a cabinet's port scheme and a court striking down a bonds
   * scheme were taken for one story and the second was dropped without a
   * word. Nobody writes "lula" in lower case; everybody who sets headlines
   * in sentence case writes "scheme" that way. So a word seen in lower case
   * anywhere in the day is a common noun, and sharing it is not sharing a
   * subject — it can still count as one of three, below. */
  df.plain = new Set();
  for (const t of titles) {
    const tokens = String(t || '').split(/\s+/).slice(1);
    for (const raw of tokens) {
      const word = raw.replace(/^[^A-Za-z0-9]+/, '');
      if (/^[a-z]/.test(word)) for (const w of keyWords(word)) df.plain.add(w);
    }
  }
  return df;
}

// Capitalised everywhere and the subject of nothing.
const CALENDAR = new Set(('monday tuesday wednesday thursday friday saturday sunday january'
  + ' february march april june july august september october november december').split(' '));

export function subjectsOf(title, df, { min = 2, max = 4 } = {}) {
  const out = new Set();
  for (const w of keyWords(title)) {
    if (/^\d+$/.test(w)) continue;
    /* A verb is what happened, not what it happened to. "rules" turning up
       in two headlines out of three hundred is rare, and says nothing: a
       court ruling and a football federation's are not one story. Left in,
       any two unrelated stories that shared an uncommon verb were taken for
       the same subject, and the second was dropped without a word. */
    if (NEWS_VERBS.has(w)) continue;
    // A common noun, by the evidence of how the day's headlines wrote it.
    if (df.plain?.has(w) || CALENDAR.has(w)) continue;
    /* Nor is where it happened. "Russian" was in three headlines of
       2026-12-10 — rare enough to pass for a subject — and so "Russian
       investigative journalist sentenced to 5 years and 10 months in
       prison" was marked to the owner as a story "already posted today",
       under "Russian nuclear plant blast killed scientists…". A country is
       the frame of a story (as `sharesMoreThanAnInstitution` already
       holds); two reports of one thing share the thing. */
    if (A_COUNTRY.has(w)) continue;
    const n = df.get(w) || 0;
    if (n >= min && n <= max) out.add(w);
  }
  return out;
}

/* The words a headline is about rather than what happened in it: not a
   number, not a verb, and not so common across the day that sharing it says
   nothing. "india" is in a quarter of the headlines; "nuclear" is in eight. */
/* What happened, when it is a thing as well as a verb. "attack" and "fire"
   are verbs to the list above, and that is why "attack at Pakistan mine" and
   "militants hold 30 hostage in attack on mine" shared only two words and
   were offered as two stories — as "tunnel fire" and "catches fire in
   tunnel" were. Two headlines that name the same kind of event are that
   much more likely to be about the same one, so these count. */
const EVENTS = new Set(('attack attacks fire fires blast blasts explosion explosions crash crashes quake'
  + ' earthquake flood floods collapse shooting strike strikes raid raids stampede derailment cyclone'
  + ' landslide riot riots coup verdict election elections hostage hostages siege ambush hijack').split(' '));

function topicWords(title, df) {
  const ceiling = Math.max(6, Math.round((df.total || 0) * 0.08));
  const out = new Set();
  for (const w of keyWords(title)) {
    if (/\d/.test(w)) continue;
    if (NEWS_VERBS.has(w) && !EVENTS.has(w)) continue;
    if ((df.get(w) || 0) > ceiling) continue;
    // "rate" and "rates" are one word for this purpose. Nothing cleverer than
    // a plural: this is counting what two headlines have in common, and a
    // stemmer that turned "policy" and "police" into one word would count
    // things they do not.
    out.add(w.length > 3 && !/ss$/.test(w) ? w.replace(/ies$/, 'y').replace(/s$/, '') : w);
  }
  return out;
}

/* The figures a headline states, as numbers rather than as text, so that
   "6.00%" and "6%" are the same figure and "6,000" is six thousand.
 *
 * Only figures specific enough to mean something when two headlines share
 * one: a percentage, or a number of three digits or more. A bare "5" is in
 * a dozen unrelated headlines a day, and a year is in more. */
function figuresIn(title) {
  const out = new Set();
  for (const m of String(title || '').matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(%|percent|per cent)?/gi)) {
    const n = parseFloat(m[1].replace(/,/g, ''));
    if (!Number.isFinite(n)) continue;
    if (m[2]) { out.add(`${n}%`); continue; }
    if (n >= 100 && !(n >= 1900 && n <= 2100 && Number.isInteger(n))) out.add(String(n));
  }
  return out;
}

/* Are these two headlines about the same thing?
 *
 * One rare word in common is enough: "lula" in three headlines out of a few
 * hundred is a subject. That rule is the original one and it still stands.
 *
 * But it has a hole exactly where it matters most. The bigger a story is,
 * the more outlets write it up in words too different to cluster, and the
 * more headlines its vocabulary turns up in — until none of its words is
 * rare any more and the rule concludes there is no subject at all. On
 * 2026-12-04 the lead story went out three times:
 *
 *     "Munitions blast kills five at Russian nuclear research centre"
 *     "Russia says spontaneous propellant detonation killed 5 at nuclear
 *      research centre"
 *     "What is Russia's Sarov nuclear arms research centre, where five staff
 *      were killed?"
 *
 * "nuclear", "research" and "centre" were each in more than four headlines
 * that day, because it was the biggest story of the day.
 *
 * What stays rare when the words stop being rare is the COMBINATION. So the
 * second test is three things in common — nouns, not verbs: two court
 * rulings share "supreme", "court" and "rules", and only two of those say
 * what the story is about. Two prime ministers share two. A blast at a
 * nuclear research centre shares three with itself and with nothing else.
 *
 * A figure counts as one of the three, because two newsrooms describing one
 * event choose different words and are handed the same number:
 *
 *     "India central bank hikes policy rate to 6.00% on inflation risks"
 *     "Reserve Bank of India MPC hikes repo rates by 50 basis points to 6%"
 *
 * went out as two posts on 2026-12-04. Between them they agree on "bank",
 * "rate", and six per cent — and on nothing else, since one says central and
 * the other Reserve, one policy and the other repo. It must be the figure
 * AND two words, never the figure alone: plenty of unrelated things happen
 * at six per cent.
 */
export function sharesSubject(a, b, df, opts) {
  const A = subjectsOf(a, df, opts);
  for (const w of subjectsOf(b, df, opts)) if (A.has(w)) return true;

  const TA = topicWords(a, df);
  let words = 0;
  for (const w of topicWords(b, df)) if (TA.has(w)) words++;
  if (words >= 3) return true;
  /* And a number. "China tunnel fire kills 26" and "26 Dead After Truck
     Catches Fire In Tunnel In China" were offered as two stories. "fire"
     reads as a verb and "china" is in too many headlines to count, which
     leaves one word in common — "tunnel", a rare word but a common noun, so
     not a subject by itself (that rule is what stops a port scheme and a
     bonds scheme being one story). A rare word AND the same number is
     another matter: two words in common and the same figure always was. */
  const sameNumber = () => {
    const FA = figuresIn(a), CA = countsIn(a);
    for (const f of figuresIn(b)) if (FA.has(f)) return true;
    for (const f of countsIn(b)) if (CA.has(f)) return true;
    return false;
  };
  if (words >= 2) return sameNumber();
  const RA = rareWords(a, df);
  for (const w of rareWords(b, df)) if (RA.has(w)) return sameNumber();
  return false;
}

/* Two STORIES, each told by several newsrooms: are they one?
 *
 * "Influencer arrested for parachute stunt from NCR's tallest skyscraper"
 * and "23-year-old detained over video of parachute jump from Noida
 * skyscraper" were offered as two posts in one update on 2026-12-10. No one
 * headline of the first shares three things with any one headline of the
 * second — but the first story's headlines, taken together, and the
 * second's share "parachute", "skyscraper" and the building's name. What a
 * story is about is what all its newsrooms say of it.
 */
/* …but not by the words every story of a parliament or a court shares.
   Measured on thirteen editions: without this, "US Senate fails to advance
   its own government funding bill" and "US House passes bill to ban imports
   of Chinese vehicles" were one story, on "house", "senate" and "bill". */
const SAID_OF_ANYTHING = new Set(('bill bills house senate parliament congress assembly court courts govt government minister ministers '
  + 'police case plea order report decision ahead amid passes pass passed says said state states centre india us uk china '
  + 'man woman people year day week new first').split(' '));
export function oneStoryToldTwice(titlesA = [], titlesB = [], df) {
  for (const a of titlesA) for (const b of titlesB) if (sharesSubject(a, b, df)) return true;
  const A = new Set();
  for (const a of titlesA) for (const w of topicWords(a, df)) A.add(w);
  const shared = new Set();
  for (const b of titlesB) for (const w of topicWords(b, df)) if (A.has(w) && !SAID_OF_ANYTHING.has(w)) shared.add(w);
  return shared.size >= 3;
}

/* Has something been struck, or somebody been killed, that the story on offer
 * did not have?
 *
 * On 2026-12-25 "Christmas truce between Russia and Ukraine ends with no
 * reports of major strikes" was offered as breaking. Moments later Kyiv was
 * hit by missiles, and for a day every newsroom's report of it was the story
 * already on offer, told again — so the channel said the truce had ended
 * quietly and never said that it had not. A story on offer stands for its
 * subject until something is done to people that it does not tell.
 *
 * Asked of most of the new story's headlines, not of one: "Tiger that killed
 * five is recaptured" beside four that only say it was caught is the same
 * story. And "no reports of major strikes" is not a strike. */
const STRUCK = /\b(?:attack(?:s|ed)?|air ?strikes?|strikes?|struck|missiles?|bomb(?:s|ed|ing)?|shell(?:ed|ing)|kill(?:s|ed|ing)?|dead|dies|died|deaths?|wounded|injured|explosions?|blasts?)\b/i;
const NONE_OF = /\b(?:no|without|not any|zero)\b[^,;:]{0,45}/gi;
export function aNewAttack(mine = [], theirs = []) {
  const has = t => STRUCK.test(String(t || '').replace(NONE_OF, ' '));
  if (theirs.some(has)) return false;
  const n = mine.filter(has).length;
  return n > 0 && n * 2 >= mine.length;
}

/* The words of a headline that few of the day's headlines use — names and
   common nouns alike, which is the difference from subjectsOf. */
function rareWords(title, df, { min = 2, max = 4 } = {}) {
  const out = new Set();
  for (const w of keyWords(title)) {
    if (/\d/.test(w) || NEWS_VERBS.has(w) || CALENDAR.has(w)) continue;
    const n = df.get(w) || 0;
    if (n >= min && n <= max) out.add(w);
  }
  return out;
}

/* The small whole numbers a headline counts with — "26 dead", "3 siblings".
   Not part of a date ("December 21"), an age or a name ("26-year-old",
   "G-20", "Class 12"), and not one, which every headline has. Only ever
   used beside two words in common. */
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*';
function countsIn(title) {
  const out = new Set();
  const t = String(title || '');
  // Not a piece of a longer figure ("1,260", "2.6"), and not glued to a word.
  for (const m of t.matchAll(/(?<![\w-]|\d[.,])(\d{1,2})(?![\w-]|[.,]\d|\s*(?:%|percent|per cent|am\b|pm\b))/gi)) {
    const n = Number(m[1]);
    if (n < 2) continue;
    const before = t.slice(Math.max(0, m.index - 12), m.index);
    const after = t.slice(m.index + m[1].length, m.index + m[1].length + 12);
    if (new RegExp(`${MONTH}\\.?\\s*$`, 'i').test(before) || new RegExp(`^\\s*${MONTH}\\b`, 'i').test(after)) continue;
    if (/\b(?:class|section|article|day|week|round|phase|no\.?|u|g)\s*$/i.test(before)) continue;
    out.add(String(n));
  }
  return out;
}

/* Who a headline is quoting, when it says so in the usual places: a trailing
   ": Marco Rubio", or "…, says Marco Rubio". Null when nobody is named. */
export function attributionOf(title) {
  const t = String(title || '').trim().replace(/\s+/g, ' ');
  const m = t.match(/:\s*([A-Z][\w.'-]*(?:\s+[A-Z][\w.'-]*){0,3})\s*$/)
         || t.match(/\bsays?\s+([A-Z][\w.'-]*(?:\s+[A-Z][\w.'-]*){0,3})\s*$/);
  if (!m) return null;
  const who = m[1].toLowerCase().replace(/[^a-z ]/g, '').trim();
  // A single short word after a colon is usually a place or a desk, not a
  // person: "Markets: Sensex" names nobody.
  return who.split(' ').length >= 2 ? who : null;
}

/* Group items that are plainly the same story.
 *
 * Two headlines quoting the same person are usually one briefing reported
 * twice. "Team Trump's Tariffs, Visa Curbs Not Targeted At India: Marco
 * Rubio" and "U.S.-India perfectly aligned on core issues: Marco Rubio" went
 * out as two separate cards in the same section — they share almost no words,
 * so the overlap score could never have merged them, but they are one press
 * conference. When the speaker matches, far less wording has to. */
/* Words that say WHERE a kind of thing happens, or who by office, and not
 * what happened.
 *
 * Two headlines were one story when half the words of the shorter were in
 * the longer. On 2026-12-05 that made one story of these:
 *
 *     "Five-judge Supreme Court Bench to hear on December 8 pleas
 *      challenging 2023 law on CEC, EC appointments"
 *     "'Encounter Philosophy Is Criminal Philosophy': Supreme Court Judge"
 *
 * The second is six words long and three of them are "supreme", "court" and
 * "judge". The post went out with the first as its headline and, on its
 * second card, a judge's remarks about police killings — a line about
 * another story, under a headline about the Election Commission — and with
 * each of two unrelated reports counted as the other's corroboration.
 *
 * An institution is in the news every day for a dozen unrelated things. So
 * sharing its name, however much of a short headline that name is, is not
 * sharing a story: there has to be something else in common as well — a
 * person, a place, a figure, the thing that happened. */
const INSTITUTIONS = new Set(('supreme court courts high judge judges bench justice justices cji tribunal'
  + ' police cops cbi ed nia government govt centre central state states cabinet ministry minister ministers'
  + ' parliament lok sabha rajya assembly house senate congress president prime chief cm pm mp mps mla mlas'
  + ' governor party leader leaders official officials india indian us uk china world bank company firm'
  + ' report reports news').split(' '));

/* Do two headlines have anything in common that says what happened? A word
   that is not an institution's name and not just a verb — or a figure of
   two digits or more, which two reports of one event are both handed. */
/* Where and when are the frame of a story, not its subject. "Japan's
   biggest IPO of 2026 suspended after cyberattack" and "Japan's biggest
   retail hit of 2026? Collectible toys packaged with sweets" share a
   country, a year and a superlative — and were one story, with the toys
   printed under the IPO. Two reports of one thing share the thing. */
const A_YEAR = /^(?:19|20)\d{2}$/;
const A_COUNTRY = new Set(('india china japan russia ukraine pakistan bangladesh nepal lanka bhutan myanmar afghanistan iran iraq israel'
  + ' gaza syria lebanon turkey egypt saudi qatar uae britain england scotland ireland france germany italy spain portugal poland'
  + ' netherlands sweden norway denmark finland greece hungary canada mexico brazil argentina chile colombia peru venezuela cuba'
  + ' australia zealand indonesia malaysia singapore thailand vietnam philippines korea taiwan nigeria kenya ethiopia sudan congo'
  + ' ghana uganda tanzania africa europe asia america american british chinese japanese russian indian pakistani french german'
  /* …and a state or a city is as much a frame as a country is. "Bihar
     children appeal to PM Modi to build a school in their Darbhanga
     village" was marked to the owner as already posted, under "Khan Sir
     seriously injured in Bihar road accident" (2026-12-11). */
  + ' bihar kerala karnataka punjab gujarat maharashtra tamil nadu bengal odisha assam delhi mumbai bengaluru chennai kolkata'
  + ' hyderabad pune rajasthan haryana telangana andhra kashmir jharkhand chhattisgarh uttarakhand himachal goa manipur tripura'
  + ' meghalaya nagaland mizoram sikkim ladakh jammu noida gurugram lucknow patna jaipur ahmedabad kochi indore bhopal nagpur surat'
  + ' chandigarh amritsar varanasi madurai london washington california texas florida paris berlin moscow beijing tokyo dubai').split(' '));
export function sharesMoreThanAnInstitution(a, b) {
  const A = keyWords(a);
  /* Unless they are nearly the same headline: "Four killed by Russian
     attacks on Ukraine, Zelenskiy says" and "At least four people killed in
     Russian attack on Ukraine" share little but the two countries, and are
     one report. Measured on 409 pairs of reports inside one story: with
     this, the frame parts the toys from the IPO and nothing else. */
  const framed = similarity(a, b) < 0.6;
  for (const w of keyWords(b)) {
    if (!A.has(w) || INSTITUTIONS.has(w)) continue;
    if (framed && (A_YEAR.test(w) || A_COUNTRY.has(w))) continue;
    // Nor a word that is in every other headline and names nothing:
    // "illegal" and "held" put a former police officer's arrest in Pakistan
    // and a parking-fee racket in Chandni Chowk together as one story.
    if (NOT_A_SUBJECT.has(w) || DESCRIBES.has(w)) continue;
    if (/^\d+$/.test(w)) { if (w.length >= 2) return true; continue; }
    if (NEWS_VERBS.has(w) && !EVENTS.has(w)) continue;
    return true;
  }
  return false;
}

/* Do two headlines name the same thing — not only the same kind of thing
 * happening?
 *
 * "Killed", "rams" and "two" are in every report of a road crash, and a
 * second crash on the same day shares all three with the first. A person, a
 * place, a company, the thing itself — "firing squad", "United", "soil" —
 * is in the reports of one story and not the other's. What is asked before
 * one newsroom's headline is printed as the line under another's: there
 * the headline is all there is of the report it came from, and nothing
 * else to check it against.
 */
const NOT_A_SUBJECT = new Set(('one two three four five six seven eight nine ten dozen hundred thousand lakh crore'
  + ' several many few people persons man men woman women child children others'
  + ' rams ram rammed hit hits collides collided overturns overturned plunges plunged mows mowed'
  + ' killed dead dies died death deaths injured hurt critical arrested held booked'
  + ' day days week hours hour today tonight morning evening night'
  // …and the small words a headline is held together with.
  + ' into onto near within amid against among across around between through without about while when where'
  + ' what which who more most also just still again first last next top big major key latest live update'
  + ' updates reported amid ahead back away along least over nearly almost another other').split(' '));
/* Words that describe and do not name. */
const DESCRIBES = new Set(('illegal legal alleged fake false new old former senior junior big huge massive fresh final'
  // How big a thing is said to be is not what it is: "Japan's biggest IPO
  // of 2026 suspended after cyberattack" and "Japan's biggest retail hit of
  // 2026? Collectible toys packaged with sweets" were one story, and the
  // toys were printed under the IPO.
  + ' biggest largest smallest highest lowest best worst first last latest top major key record'
  + ' high low special public private national international local foreign political official young small'
  + ' second third fourth fifth early late recent long short full free open close closed').split(' '));
export function sharesASubject(a, b) {
  const A = keyWords(a);
  for (const w of keyWords(b)) {
    if (!A.has(w) || INSTITUTIONS.has(w) || NOT_A_SUBJECT.has(w) || DESCRIBES.has(w) || NEWS_VERBS.has(w) || /^\d+$/.test(w)) continue;
    return true;
  }
  return false;
}

/* Two headlines that each name an Indian state, and not the same one.
 *
 * The same thing happens in several states on the same day — an Assembly
 * sits, a river floods, a result is declared — and the headlines for them
 * are the same words with a different name in them: "Bihar to ratify
 * delimitation, women's quota bills in special session on Dec 7" and
 * "Manipur Assembly to meet on Dec 7 to ratify women's quota-linked
 * delimitation Bill" were put together as one story, and the second was
 * about to be the line under the first. They share a great deal and are
 * two stories.
 *
 * States by their full names, and the larger cities as the state they are
 * in. Not Delhi, which is as often the government as the city; not Punjab,
 * which is also a province of Pakistan; not the two-letter forms, of which
 * MP is a member of Parliament. A headline that names two states is a story
 * about both, and matches a report that names either.
 */
const STATES = ['andhra pradesh', 'arunachal pradesh', 'assam', 'bihar', 'chhattisgarh', 'goa', 'gujarat', 'haryana',
  'himachal pradesh', 'jharkhand', 'karnataka', 'kerala', 'madhya pradesh', 'maharashtra', 'manipur', 'meghalaya',
  'mizoram', 'nagaland', 'odisha', 'rajasthan', 'sikkim', 'tamil nadu', 'telangana', 'tripura', 'uttar pradesh',
  'uttarakhand', 'bengal', 'kashmir', 'ladakh', 'puducherry'];
/* A city is in a state, and says which: a crash "in Patna" and one "on the
   Second Hooghly Bridge" are in Bihar and in Bengal. They went out to the
   owner as one story on 2026-12-05 — "Three killed as trailer rams into
   bikes on Second Hooghly Bridge" over "Two women killed as bus rams into
   e-rickshaw in Patna". Not Delhi, for the reason above. */
const CITIES = {
  patna: 'bihar', gaya: 'bihar', kolkata: 'bengal', howrah: 'bengal', hooghly: 'bengal', siliguri: 'bengal',
  darjeeling: 'bengal', mumbai: 'maharashtra', pune: 'maharashtra', nagpur: 'maharashtra', thane: 'maharashtra',
  nashik: 'maharashtra', chennai: 'tamil nadu', madurai: 'tamil nadu', coimbatore: 'tamil nadu',
  bengaluru: 'karnataka', bangalore: 'karnataka', mysuru: 'karnataka', mangaluru: 'karnataka',
  hyderabad: 'telangana', visakhapatnam: 'andhra pradesh', vijayawada: 'andhra pradesh', tirupati: 'andhra pradesh',
  amaravati: 'andhra pradesh', ahmedabad: 'gujarat', surat: 'gujarat', vadodara: 'gujarat', rajkot: 'gujarat',
  jaipur: 'rajasthan', jodhpur: 'rajasthan', udaipur: 'rajasthan', kota: 'rajasthan', lucknow: 'uttar pradesh',
  kanpur: 'uttar pradesh', varanasi: 'uttar pradesh', noida: 'uttar pradesh', agra: 'uttar pradesh',
  prayagraj: 'uttar pradesh', ayodhya: 'uttar pradesh', ghaziabad: 'uttar pradesh', meerut: 'uttar pradesh',
  bhopal: 'madhya pradesh', indore: 'madhya pradesh', gwalior: 'madhya pradesh', jabalpur: 'madhya pradesh',
  kochi: 'kerala', thiruvananthapuram: 'kerala', kozhikode: 'kerala', thrissur: 'kerala', guwahati: 'assam',
  ranchi: 'jharkhand', jamshedpur: 'jharkhand', raipur: 'chhattisgarh', bhubaneswar: 'odisha', cuttack: 'odisha',
  puri: 'odisha', dehradun: 'uttarakhand', haridwar: 'uttarakhand', shimla: 'himachal pradesh',
  manali: 'himachal pradesh', srinagar: 'kashmir', jammu: 'kashmir', imphal: 'manipur', shillong: 'meghalaya',
  aizawl: 'mizoram', kohima: 'nagaland', agartala: 'tripura', gangtok: 'sikkim', panaji: 'goa', leh: 'ladakh',
  gurugram: 'haryana', gurgaon: 'haryana', faridabad: 'haryana',
  // The mountains, by their valleys: "Heavy snowfall brings GB to a standstill" (Gilgit-Baltistan, across the line) was made one story
  // with the snow of Lahaul-Spiti, and the card read as Great Britain's (2026-12-26).
  lahaul: 'himachal pradesh', spiti: 'himachal pradesh', kullu: 'himachal pradesh', kinnaur: 'himachal pradesh', dharamshala: 'himachal pradesh', chamba: 'himachal pradesh', kufri: 'himachal pradesh',
  gulmarg: 'kashmir', pahalgam: 'kashmir', bandipora: 'kashmir', gurez: 'kashmir', kupwara: 'kashmir', pulwama: 'kashmir', anantnag: 'kashmir', baramulla: 'kashmir', kargil: 'ladakh', dras: 'ladakh', drass: 'ladakh',
  auli: 'uttarakhand', badrinath: 'uttarakhand', kedarnath: 'uttarakhand', chamoli: 'uttarakhand', nainital: 'uttarakhand',
  gb: 'gilgit-baltistan', gilgit: 'gilgit-baltistan', baltistan: 'gilgit-baltistan', skardu: 'gilgit-baltistan', hunza: 'gilgit-baltistan',
};
const statesIn = title => {
  const t = ` ${String(title || '').toLowerCase().replace(/[^a-z]+/g, ' ')} `;
  const named = STATES.filter(st => t.includes(` ${st} `));
  for (const word of t.split(' ')) if (CITIES[word] && !named.includes(CITIES[word])) named.push(CITIES[word]);
  return named;
};
export function differentStates(a, b) {
  const A = statesIn(a), B = statesIn(b);
  return A.length > 0 && B.length > 0 && !A.some(st => B.includes(st));
}

/* Enough in common to be one story: two things, or one that is a name.
 *
 * Likeness is measured against the shorter headline, so a short one is like
 * almost anything that shares two of its words. "Growth is up, but so is
 * India's cost of living" and "Reckitt's India business posts double-digit
 * growth in Q3" share "India" and "growth": half of the first headline's
 * words, and one story to this channel on 2026-12-06 — the second was the
 * first's second newsroom, and its headline was the first's second card.
 *
 * One shared word is enough when it is a name — "Manipur", "Hormuz",
 * "Sitharaman" — or a figure. A word any headline might use is not: it
 * takes two.
 */
function sharedWords(a, b) {
  const A = keyWords(a), out = [];
  for (const w of keyWords(b)) {
    if (!A.has(w) || INSTITUTIONS.has(w) || NOT_A_SUBJECT.has(w) || DESCRIBES.has(w)) continue;
    if (/^\d+$/.test(w)) { if (w.length >= 2) out.push(w); continue; }
    if (NEWS_VERBS.has(w) && !EVENTS.has(w)) continue;
    out.push(w);
  }
  return out;
}
/* Is this word a name in that headline: capitalised where it need not be?
   A headline set with every word capitalised cannot say. */
function isANameIn(word, title) {
  const words = String(title || '').split(/\s+/).filter(Boolean);
  const capitals = words.filter(x => /^["'‘“(]?[A-Z]/.test(x)).length;
  if (words.length < 4 || capitals / words.length > 0.6) return false;        // set in title case
  const at = words.findIndex((x, i) => i > 0 && x.toLowerCase().replace(/[^a-z0-9]+/g, '').startsWith(word.slice(0, 5)));
  return at > 0 && /^["'‘“(]?[A-Z]/.test(words[at]);
}
export function enoughInCommon(a, b) {
  const shared = sharedWords(a, b);
  if (shared.length >= 2) return true;
  if (shared.length === 0) return false;
  const w = shared[0];
  return /^\d+$/.test(w) || isANameIn(w, a) || isANameIn(w, b);
}

/* Two headlines about two different kinds of thing that move.
 *
 * "Five oil tankers catch fire in Strait of Hormuz, Iran says" and "Iran's
 * military blames friendly fire for US F-16 crash in the Strait of Hormuz"
 * share Iran, the Strait, Hormuz and the word "fire", and were one story to
 * this channel on 2026-12-06: the tankers' second card opened on the jet.
 * The same water, the same day, the same word in two senses — and a ship is
 * not an aircraft. A headline that names both is about both, and matches a
 * report of either.
 */
const THINGS = {
  aircraft: ['jet', 'jets', 'plane', 'planes', 'aircraft', 'f-16', 'f16', 'fighter', 'helicopter', 'chopper', 'drone',
    'drones', 'flight', 'flights', 'airliner', 'pilot', 'pilots'],
  ship: ['tanker', 'tankers', 'ship', 'ships', 'vessel', 'vessels', 'boat', 'boats', 'ferry', 'trawler', 'warship',
    'freighter', 'carrier', 'submarine'],
  road: ['bus', 'buses', 'truck', 'trucks', 'lorry', 'trailer', 'car', 'cars', 'suv', 'bike', 'bikes', 'motorcycle',
    'autorickshaw', 'rickshaw', 'e-rickshaw', 'tempo', 'van', 'tractor', 'scooter'],
  rail: ['train', 'trains', 'coach', 'coaches', 'metro', 'railway', 'derailment', 'locomotive'],
};
const thingsIn = title => {
  const words = new Set(String(title || '').toLowerCase().replace(/[^a-z0-9-]+/g, ' ').split(' '));
  return Object.keys(THINGS).filter(kind => THINGS[kind].some(w => words.has(w)));
};
export function differentThings(a, b) {
  const A = thingsIn(a), B = thingsIn(b);
  return A.length > 0 && B.length > 0 && !A.some(k => B.includes(k));
}

/* Two headlines about two different people.
 *
 * "Interpol issues Red Corner Notice against gangster Ravi Rathi over Rohtak
 * shooting that killed four" and "India moves Interpol for Red Corner
 * Notice against Pakistani gangster Shahzad Bhatti" were one story to this
 * channel on 2026-12-07 — Interpol, a notice, a gangster — and went on
 * offer as a lead: one man named as wanted on one newsroom's word, the
 * other newsroom counted beside it, and the picture from the other man's
 * story on the card.
 *
 * When each headline names somebody after the same word for what they are
 * ("gangster", "minister", "actor"), and neither headline has any part of
 * the other's name anywhere in it, they are about two people. A headline
 * that names both is about both, and matches a report of either.
 */
const WHAT_THEY_ARE = ['gangster', 'minister', 'leader', 'actor', 'actress', 'singer', 'rapper', 'comedian', 'cricketer', 'footballer',
  'player', 'captain', 'coach', 'judge', 'justice', 'activist', 'journalist', 'lawyer', 'advocate', 'doctor', 'professor', 'student',
  'officer', 'cop', 'inspector', 'commissioner', 'collector', 'mayor', 'governor', 'founder', 'chairman', 'businessman', 'industrialist',
  'billionaire', 'accused', 'convict', 'suspect', 'fugitive', 'terrorist', 'militant', 'spokesperson', 'candidate', 'director',
  'filmmaker', 'author', 'writer', 'youtuber', 'influencer', 'mla', 'mp', 'ceo'];
// The word in small letters or with a capital ("Gangster", "MLA"); the
// name as a name is written, which is why this cannot simply ignore case.
const NAMED_AS = new RegExp(`\\b(${WHAT_THEY_ARE.map(w => `[${w[0].toUpperCase()}${w[0]}]${w.slice(1)}|${w.toUpperCase()}`).join('|')})\\s+([A-Z][a-z]+(?:\\s+[A-Z][a-z]+){1,2})`, 'g');
function namedAs(title) {
  const out = new Map();
  for (const m of String(title || '').matchAll(NAMED_AS)) {
    // The words after it have to be a name as written: capitals, in a
    // headline that is not capitals throughout.
    if (!/^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}$/.test(m[2])) continue;
    if (!out.has(m[1].toLowerCase())) out.set(m[1].toLowerCase(), m[2].toLowerCase().split(/\s+/));
  }
  return out;
}
export function differentPeople(a, b) {
  const A = namedAs(a), B = namedAs(b);
  const la = ` ${String(a || '').toLowerCase().replace(/[^a-z]+/g, ' ')} `, lb = ` ${String(b || '').toLowerCase().replace(/[^a-z]+/g, ' ')} `;
  for (const [what, nameA] of A) {
    const nameB = B.get(what);
    if (!nameB) continue;
    if (!nameA.some(p => lb.includes(` ${p} `)) && !nameB.some(p => la.includes(` ${p} `))) return true;
  }
  return false;
}

/* Are these two reports of the same thing? What clustering asks of an item
   and a cluster's lead, and what the second card asks of a line's own
   headline and the one it would sit under. */
export function sameStory(a, b, threshold = 0.5, { loose = false } = {}) {
  return similarity(a, b) >= threshold && sharesMoreThanAnInstitution(a, b) && !differentStates(a, b)
    && !differentThings(a, b) && !differentPeople(a, b)
    /* …and, where two headlines are being called one story outright (not
       where a report already in a story is asked whether it may lend a
       line, which has its own checks), enough in common: unless they are
       all but the same headline, which needs no second opinion.
       `loose` is for measuring what this rule changes (the probe does). */
    && (loose || threshold < 0.5 || similarity(a, b) >= 0.75 || enoughInCommon(a, b));
}

export function cluster(items, threshold = 0.5, { quotedThreshold = 0.2, loose = false } = {}) {
  const clusters = [];
  for (const item of items) {
    let placed = false;
    const who = attributionOf(item.title);
    for (const c of clusters) {
      const lead = c.items[0].title;
      const same = who && who === attributionOf(lead);
      if (sameStory(item.title, lead, same ? quotedThreshold : threshold, { loose })) {
        c.items.push(item);
        placed = true;
        break;
      }
    }
    if (!placed) clusters.push({ items: [item] });
  }
  return clusters;
}

/* How many genuinely different newsrooms carry a story. Counting distinct
   source strings was not enough: "Times of India" and "The Times of India"
   counted as two, Mint and Livemint are one newsroom, and Yahoo Finance
   carrying a wire story is not a second outlet standing behind it. */
function distinctSources(cluster) {
  return independentSources(oneReportOnce(cluster.items).reporting.map(i => i.source)).count;
}

/* One report, printed twice, is one report.
 *
 * The bar is two independent newsrooms, and independence was judged by who
 * owns the outlet. But a wire's report on another site, under the wire's
 * own headline to the letter, is the wire's report: nobody at the second
 * site checked it, and most did not read it. Counted as a second newsroom,
 * it let through whatever a wire's PAID service carried — "PrettyJobs Opens
 * a Video-First Job Portal…", "How an exact diagnosis… at [a hospital]",
 * a company's funding round, an award — each "corroborated" by a site that
 * prints that service whole. Measured on 294 two-newsroom stories: 32
 * rested on a reprint alone, every advertisement among them.
 *
 * So where one of India's wires is among a story's reports, any other
 * site's item under that wire's headline, letter for letter, is the wire's
 * report: the wire's is the one that counts, and the others are named as
 * having carried it (`reprints`), as aggregators are. A newsroom that
 * wrote its own headline wrote, at the least, that.
 *
 * India's wires, and since 2026-12-12 the world's too — and any one
 * headline, letter for letter, whoever printed it. Measured that morning
 * on 235 stories with two newsrooms: 19 had one headline between them —
 * The Straits Times, Dawn or CNA printing Reuters, two Indian papers
 * printing one agency's copy, The Wire and The Tribune printing one
 * company's release. One report, counted twice. Asked whether to count a
 * word-for-word reprint once, knowing it would take about one world story
 * in eight with it, the owner said: "Count reprints once." The wire's own
 * item is the one kept where it is among them; otherwise the first.
 */
const A_WIRE = /^(?:press trust of india|pti|ani|ani news|ians|uni|united news of india|reuters|associated press|ap|ap news|afp|agence france[- ]presse)$/i;
const letters = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function oneReportOnce(items = []) {
  const byTitle = new Map();
  for (const i of items) {
    // …whatever each site did to its punctuation: one printed "Hon'ble"
    // and the other "Honble", and that was two reports.
    const key = letters(i?.title).replace(/ /g, '');
    // A few words can be two newsrooms' own: "Sensex ends higher".
    if (letters(i?.title).length < 30) { byTitle.set(Symbol('own'), [i]); continue; }
    byTitle.set(key, [...(byTitle.get(key) || []), i]);
  }
  const reporting = [], reprints = [];
  for (const group of byTitle.values()) {
    // The wire's own item where it is among them; otherwise the first. One
    // headline, letter for letter, is one report whoever printed it.
    const first = group.find(i => A_WIRE.test(String(i?.source || '').trim())) || group[0];
    reporting.push(first);
    for (const i of group) {
      if (i === first) continue;
      // The same outlet twice is not a reprint of itself.
      if (canonicalSource(i.source) === canonicalSource(first.source)) continue;
      reprints.push(i);
    }
  }
  return { reporting, reprints };
}

function freshnessScore(ts, now) {
  if (!ts) return 0;                       // unknown date: no freshness credit
  const hours = (now - ts) / 3600000;
  if (hours < 0) return 0.5;               // future-dated: treat with suspicion
  if (hours <= 2)  return 1;
  if (hours <= 6)  return 0.8;
  if (hours <= 12) return 0.5;
  if (hours <= 24) return 0.25;
  return 0;
}

/* A headline that withholds what it knows.
 *
 *     "Plastic notes from April next year? What RBI governor Malhotra said"
 *     "What is Russia's Sarov nuclear arms research centre, where five staff
 *      were killed?"
 *
 * On the outlet's own page that is a link, and the answer is one tap away.
 * On a card it is a question put to somebody who cannot ask it back: there
 * is nothing to tap, so the card has told them nothing.
 */
export function isTeaser(title) {
  const t = String(title || '').trim();
  // A wire's label for the kind of item — "VIEW …", "FACTBOX-…" — marks a
  // roundup or a sidebar, not the report of the event.
  if (hasWireSlug(t)) return true;
  // A word set in capitals to be clicked on: "…eyes NEW release date",
  // "Ayushmann ADMITS…". What is new, or admitted, is on the other side of it.
  if (/\b(?:NEW|ADMITS?|REVEALS?|REVEALED|SHOCKING|REACTS?|BREAKS SILENCE|FINALLY|HUGE|BIG|CONFIRMS?|SLAMS|WATCH)\b/.test(t)) return true;
  // A comparison that keeps the figure back: "11 Days As Nvidia CEO, Colette
  // Kress Earned More Than Most Earn In A Lifetime" (2026-12-10).
  if (/\bmore than (?:most|many)\b[^.]{0,30}\bin a (?:lifetime|year|decade)\b/i.test(t)) return true;
  if (/\?\s*$/.test(t)) return true;                       // ends by asking
  if (/\?\s+\S/.test(t)) return true;                      // asks, then dangles
  if (/^(what|why|how|who|when|where|which)\b/i.test(t)) return true;
  if (/\b(here'?s|here is) (what|why|how)\b/i.test(t)) return true;
  if (/\bwhat\b.{0,50}\b(said|says|means|to know|we know)\s*$/i.test(t)) return true;
  return false;
}

/* Whose wording goes on the card.
 *
 * It was whichever outlet published last, which is a fact about a clock. A
 * cluster is several newsrooms' headlines for one event, and when one of
 * them states it and another teases it, the statement is the one to print.
 * Among statements the newest still wins, since it is the likeliest to
 * carry the latest figure. When every outlet teased, the newest goes out as
 * before — this chooses between what was published and never refuses it. */
export const lostItsApostrophes = title =>
  /\b(?:Indias|Pakistans|Chinas|Russias|Irans|Israels|Ukraines|Trumps|Modis|Bidens|Putins|Honble|Dont|Doesnt|Didnt|Isnt|Arent|Wasnt|Werent|Couldnt|Shouldnt|Wouldnt|Hasnt|Havent)\b/
    .test(String(title || ''))
  /* …or whoever's it was, by what follows: "…Questions BJP-Led Bihar Govts
     Decision to Close Urdu Schools…" (2026-12-09), "…Questions Ministers
     Remarks". A plural is not followed, in a headline set in capitals, by
     the thing that is somebody's. */
  || /\b(?:Govts|Governments|Ministers|Ministrys|Partys|Centres|Leaders|Presidents|Courts|Companys|Officers|Polices) (?:Decision|Remarks?|Allegations?|Statement|Order|Plea|Arrest|Bail|Office|Residence|Aide|Claim|Demand|Resignation|Death|Visit|Speech|Reply|Notice|Verdict|Ruling)\b/
    .test(String(title || ''));
export function bestWording(items) {
  const byNewest = (a, b) => (b.published || 0) - (a.published || 0);
  const newestFirst = (items || []).slice().sort(byNewest);
  // Not the headline that tells it as a government's ceremony, where
  // another newsroom told it as something else (lib/publicity.mjs).
  /* Nor one that has lost its apostrophes on the way — "India Rejects
     Pakistans Allegations Over Balochistan Attack Again, Questions Ministers
     Remarks" was a card's headline on 2026-12-09, with another newsroom's
     "…rejects Pakistan’s allegations…" beside it. */
  const whole = newestFirst.filter(i => !lostItsApostrophes(i.title));
  const told = (whole.length ? whole : newestFirst).filter(i => !isTeaser(i.title));
  const notTheirs = told.filter(i => !publicity(i.title));
  /* Nor one that names another newsroom as where it heard it — "…breached
     in hack: NBC News" was a card's headline on 2026-12-08, with a second
     newsroom's "…Shuts Down After Hack: Report" beside it. Nothing this
     channel publishes names a newsroom. */
  const unnamed = (notTheirs.length ? notTheirs : told).filter(i => !citesANewsroom(i.title));
  const real = unnamed.length ? unnamed : notTheirs.length ? notTheirs : told;
  /* And among the real ones, the plainest — not simply the latest.
   *
   * The newest wording won, whatever it said. So when one outlet wrote
   * "Opposition leader slams government over prices" a minute after another
   * wrote "Opposition leader criticises government over prices", the card
   * said "slams": the channel took its verb from whoever published last.
   * lib/narrative.mjs chooses between them — no loaded word over a loaded
   * one, an outlet with no stake over one whose owner is the story, a
   * wording that says who is claiming a thing over one that asserts it —
   * and the newest only breaks the tie that is left. */
  /* And from a newsroom on record, where there is one. A story carried by
     the Hindustan Times and by a coaching institute's website went out on
     offer under the institute's page title — "FM Sitharaman on Indian
     Economy: Key Insights" — because it was the plainer of the two. Whose
     words the channel prints is not decided by a site nobody can name the
     owner of while a newsroom's are there to print. */
  const pool = real.length ? real : newestFirst;
  const onRecord = pool.filter(i => ownerOf(i.source)?.owner);
  /* And where two of them count the dead differently, the one that says
     what is confirmed. "Telangana On High Alert As Nipah Cases Rise: 5
     Deaths, 2 Confirmed Cases So Far" was a card's headline on 2026-12-09
     with "Four Nipah deaths confirmed in Telangana, surveillance stepped
     up" beside it. A count moves through a day and nobody here can say
     which is the latest; what a newsroom says is confirmed is true
     whichever it is. */
  const from = onRecord.length ? onRecord : pool;
  const sure = countsDiffer(from.map(i => i.title)) ? from.filter(i => confirmedCount(i.title)) : [];
  return plainestWording(sure.length ? sure : from, { prefer: byNewest })
    || newestFirst[0];
}

/* Do two headlines count the dead (or the hurt) differently? */
export function countsDiffer(titles = []) {
  const all = (titles || []).map(t => figuresByKind(t));
  return ['killed', 'injured'].some(kind => all.some((a, i) => a[kind]?.length
    && all.slice(i + 1).some(b => b[kind]?.length && !a[kind].some(n => b[kind].includes(n)))));
}

/* Does this headline say its count is the confirmed one? "Four Nipah deaths
   confirmed", "12 confirmed dead", "officials confirm nine deaths" — and not
   "5 Deaths, 2 Confirmed Cases", where it is the cases that are. */
const A_COUNT = '(?:\\d[\\d,]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozens?|scores?|hundreds?)';
const THE_DEAD = '(?:deaths?|dead|killed|fatalit(?:y|ies)|injured|hurt|wounded)';
const CONFIRMED_COUNT = new RegExp(
  `\\b${A_COUNT}\\s+(?:\\w+\\s+){0,2}?${THE_DEAD}\\s+(?:are |is |have been |has been )?confirmed\\b`
  + `|\\b${A_COUNT}\\s+confirmed\\s+${THE_DEAD}\\b`
  + `|\\bconfirm(?:s|ed)?\\s+(?:the\\s+)?${A_COUNT}\\s+(?:\\w+\\s+){0,2}?${THE_DEAD}\\b`, 'i');
export function confirmedCount(title) {
  return CONFIRMED_COUNT.test(String(title || ''));
}

export function rankClusters(clusters, { now = Date.now(), weights = null } = {}) {
  return clusters.map(c => {
    const newest = Math.max(...c.items.map(i => i.published || 0));
    const once = oneReportOnce(c.items);
    const outlets = independentSources(once.reporting.map(i => i.source));
    // Named, not counted — with the aggregators, which is what they were.
    for (const i of once.reprints)
      if (i.source && !outlets.names.includes(i.source) && !outlets.republishers.includes(i.source)) outlets.republishers.push(i.source);
    const weight = Math.max(...c.items.map(i => i.weight || 1));
    const lead = bestWording(c.items);
    /* An outlet whose owner is the subject is not a second opinion.
     *
     * A story about a share sale by Reliance, carried by The Hindu and by
     * Moneycontrol, counted as two independent newsrooms. Moneycontrol is
     * Reliance. It carried the story and is named as having carried it; it
     * does not count toward the number that decides whether the story is
     * corroborated enough to publish. */
    const conflicts = conflictsOfInterest(outlets.names, lead.title);
    for (const own of itsOwnVoiceOn(outlets.names, lead.title))
      if (!conflicts.some(x => x.key === own.key)) conflicts.push(own);
    const sources = Math.max(0, outlets.count - conflicts.length);

    // What the story IS now leads the ranking. The old score knew only how
    // well covered a story was, how fresh, and how much its feed was
    // weighted — nothing about the story — so a heavily syndicated piece on a
    // firm buying $22m of Bitcoin outranked a court ruling. Corroboration
    // still carries real weight because it is the safety check, but it is no
    // longer what decides the lead.
    const tier = tierOf(lead.title, { topic: lead.topic });
    /* How likely a reader is to pass it on — a tie-breaker inside the tier.
     *
     * Capped at 2.5, which is less than the gap between any two tiers, so a
     * shareable minor story still cannot out-rank a lead. It decides which of
     * two stories that matter equally goes first, and nothing else. The
     * reasons are kept so the ordering can be argued with. */
    const share = shareScore(lead.title, { ...lead, desk: deskOfCluster({ ...c, lead }) }, { weights });
    const score = TIER_POINTS[tier]
      + share.points
      + (sources * 1.5)
      + (freshnessScore(newest, now) * 1.5)
      + ((weight - 1) * 1.5);

    return {
      ...c,
      lead,
      tier,
      share: share.points,
      shareReasons: share.reasons,
      sources,
      // How many of those newsrooms this channel can actually name an owner
      // for. Two sites nobody has heard of agreeing with each other is not
      // corroboration.
      knownSources: Math.max(0, outlets.known - conflicts.filter(x => x.owner).length),
      conflicts,
      // One name per newsroom. Printing both "Times of India" and "The Times
      // of India" on a card does not just look careless, it is the inflated
      // count written out in words.
      sourceNames: outlets.names,
      republishers: outlets.republishers,
      // Who owns the newsrooms that carried it. Three mastheads owned by
      // three conglomerates in one country is not the check on a story that
      // three owners across three countries and three funding models is.
      owners: outlets.owners,
      ownerCount: outlets.ownerCount,
      countries: outlets.countries,
      fundings: outlets.fundings,
      unknownOwners: outlets.unknownOwners,
      concentration: concentrationWarnings(c.items.map(i => i.source)),
      newest,
      score: Math.round(score * 1000) / 1000,
    };
  }).sort((a, b) => b.score - a.score);
}

/* Stories already posted, or already offered for approval, must not come back.
   Matching is by similarity rather than by URL: the same story reappears under
   a different link constantly. */
export function isRepeat(title, history, threshold = 0.6) {
  return history.some(h => similarity(title, h.title) >= threshold);
}

/* Told already, in other words.
 *
 * isRepeat wants six words in ten in common, which two newsrooms' headlines
 * for one story often have not: "PM Modi's '2026 Wrapped' features 7.9% GDP
 * growth, women empowerment, clean energy" and "'India First': PM Modi
 * joins 2026 Wrapped trend, highlights GDP to women's reservation" are one
 * story, and were on offer at once on 2026-12-06. So were a tunnel fire in
 * China and the same fire a day earlier.
 *
 * Less alike is enough — four words in ten — when three of the words they
 * share are the story's own: names, things, figures, and not the verbs and
 * small words every headline has.
 *
 * And never when each says where it was and the two are different countries: Ecuador's landslides were
 * "told already" by Peru's (lib/countries.mjs, 2026-12-26).
 */
export function toldAlready(title, history) {
  return (history || []).some(h => {
    const sim = similarity(title, h.title);
    if (sim < 0.4 || elsewhereThan(title, h.title)) return false;
    return sim >= 0.6 || (!h.talk && sim >= 0.4 && sharedWords(title, h.title).length >= 3);
  });
}
/* Politicians talking about a thing is not the thing told. On 2026-12-22 Lakshadweep was offered only as "Congress MPs
   protest against Lakshadweep cargo restrictions" and rightly taken back as party talk; for a day and a half that headline
   stood in the record as told, and the islanders' own story — no food boats, arrests, an island shut down — was a repeat of
   it. The owner had to ask (2026-12-24). So what was taken back as talk stops only its own headline coming back. Pure. */
const TALK = /\b(?:part(?:y|ies)|politic\w*|opposition|ministers?|one side|rally|leaders?)\b/i, TOLD = /\b(?:told|repeat|duplicate|same (?:story|news)|already|twice|older|posted)\b/i;
export const takenAsTalk = why => typeof why === 'string' && TALK.test(why) && !TOLD.test(why);
export function talkMarked(history, editions = []) {
  const talk = new Set(editions.flatMap(e => e?.sections || []).flatMap(s => s.stories || []).filter(x => takenAsTalk(x.withdrawn)).flatMap(x => [x.headline, x.original, x.display, x.summary]).filter(Boolean));
  return talk.size ? (history || []).map(h => (talk.has(h?.title) ? { ...h, talk: true } : h)) : history || [];
}

/* Enough alike for the app to tell the owner "You already posted this story": two of the story's own words, not
   places and bodies every other headline has. Pure. */
const EVERYWHERE = /^(?:india|indian|indians|delhi|bengal|mumbai|court|high|supreme|parliament|minister|government|govt|police|killed|dead|death|people|family|families|jobs|bill|case|china|chinese|pakistan|russia|russian|america|american|israel|israeli|iran|iranian|gaza|centre|state|assembly|protest|fire|gold|first|says|after|over|year|years|report)s?$/i;
export const sameWarned = (titles, posted) => (titles || []).some(t => sharedWords(t, posted).filter(w => !EVERYWHERE.test(w)).length >= 2);

/* Crypto, India markets and world markets are three topics but one beat: to
   anyone scrolling, a post made of all three is a finance post. Capping by
   topic alone let that happen — INDIA MARKETS, INDIA MARKETS, CRYPTO NEWS —
   so beats are capped too. */
const BEATS = {
  crypto: 'markets', 'markets-india': 'markets', 'markets-world': 'markets',
  // Business sits with the markets beat for capping: a post of three money
  // stories reads as a finance post whichever desk they came from, and this
  // is a general news channel.
  business: 'markets',
  india: 'general', world: 'general', tech: 'general',
  science: 'general', health: 'general',
};
const beatOf = topic => BEATS[topic] || 'general';

/* Everything that survives the editorial filters, clustered and ranked.
   Shared so that Top stories and the sections are chosen from one list by one
   set of rules — two code paths deciding what may be published is how one of
   them ends up more permissive than the other. */
/* Why an item was refused, or null if it was not.
 *
 * One run read 582 articles and published 17. The other 565 were dropped by
 * the rules in this file, silently, with no record of which rule did it — so
 * a regex that was quietly eating real news would never have been noticed.
 * Every refusal is named here and the names are written out with the run.
 *
 * The order matters: it is the order the filters actually applied, so the
 * reason returned is the one that really dropped the item rather than the
 * first rule that happens to match.
 */
/* What a report from abroad is given to be found in: a day, at every edition.
 *
 * The midday list looks back ten hours and the evening's twelve, which suits
 * India: its newsrooms work the hours the list is made in. The rest of the
 * world does not. A flood in Kinshasa or a landslide in Ecuador is reported
 * through an Indian night, by one newsroom first and by the second hours
 * later, and by then the first was "older than the window" and the story had
 * one newsroom again. On 2026-12-26 the midday list read 1,968 headlines and
 * kept two stories from abroad, and the owner asked where the international
 * news was. What was already offered is not offered twice whatever the
 * window is (toldAlready), so a longer one brings only what was missed. */
export const WORLD_HOURS = 24;

export function rejectionReason(item, { now = Date.now(), maxAgeHours = 24, worldHours = 0 } = {}) {
  const title = item?.title || '';
  const hours = item?.topic === 'world' ? Math.max(maxAgeHours, worldHours || 0) : maxAgeHours;
  if (item?.published && item.published < now - hours * 3600000)
    return 'older than the window';
  // The finance gate belongs only on finance feeds, whose tech and lifestyle
  // sections would otherwise leak in. A general news feed carries general
  // news by definition, and gating it on market words would throw away most
  // of what it is there for.
  if (item?.requireTopical && !isTopical(title)) return 'finance feed, not a finance story';
  if (isAdvice(title))     return 'tips or price speculation';
  // Split out from "not news" so the log distinguishes four quite different
  // judgements. A catch-all bucket is the granularity at which a wrong rule
  // hides.
  if (isPressRelease(title)) return 'marketing, not reporting';
  if (isJunk(title))       return 'not news';
  if (isUnverified(title)) return 'unverified or rumour';
  if (isOpinion(title))    return 'comment, not reporting';
  if (isTooThin(title))    return 'too thin to be a headline';
  if (isCutOff(title))     return 'cut off by its feed';
  /* A newsroom on itself. "State-level finale of The Hindu In School
     Science Fest and Maths Olympiad in Moodubidire" was offered on the
     Science desk, from that newspaper alone: its own event, and its own
     name in a headline of a channel that prints no outlet's name. */
  if (item?.source && namesAnOutlet(title, [item.source])) return 'a newsroom on itself';
  /* One newspaper's feed stops every headline at 105 characters, in the
     middle of a word if that is where it falls: "…Harvard physician Vamsi
     Mootha join", "…for saying ‘inappropriate, or dan". Three were offered
     in a day. A headline of exactly that length from that paper has been
     cut, and there is no telling where its sentence was going. */
  if (/times of india/i.test(item?.source || '') && [104, 105].includes(String(item?.title || '').trim().length))
    return 'cut off by its feed';
  /* Last, and the only rule that works the other way round.
   *
   * Everything above says no to something specific, and three live runs
   * produced three different batches of non-stories, each answered with
   * another regex. A blocklist never converges — there is no end to the ways
   * a thing can fail to be a story. This one asks the headline to say that
   * something happened, which a feature title never does: "Future of
   * Sustainable Aviation Fuel (SAF) Technology" is a noun phrase with no
   * verb in it anywhere.
   *
   * Last, so that a headline refused for a specific reason is logged under
   * that reason rather than under this one. */
  if (!looksLikeNews(title, { quoted: attributionOf(title) !== null }))
    return 'says nothing happened';
  return null;
}

/* News of the world on a money feed. "Israel Kills Hezbollah Military Chief as Mideast Tensions Flare", "Srinagar sees
   heaviest single-day snowfall in over a decade; … 7 dead" and "Trump announces US attack on Havana military facilities"
   were all in hand on 27 and 28 December 2026, from a business paper's news feed, and all three were thrown away as "not a
   finance story": the first was never offered at all, and the owner had to ask for the third. The gate is there for a money
   feed's lifestyle pages. Where people were killed, a place was struck or something gave way, the story is let through, on
   the desk its place says: every other rule still judges it. Pure. */
const HARD_EVENT = /\b(?:kill(?:s|ed|ing)?|dead|dies|died|deaths?|death toll|air ?strikes?|strikes? on|attacks? on|attacked|bomb(?:s|ed|ing)|missiles?|troops|ceasefire|coup|avalanches?|earthquakes?|quake|landslides?|cyclone|hurricane|typhoon|tsunami|eruption|erupts|wildfires?|floods?|explosion|blast|collapses?|collapsed|derail(?:s|ed|ment)|stampede|crush|shooting|gunm[ae]n|hostages?|trapped|evacuat(?:e|es|ed|ion))\b/i;
export function refiled(item) {
  const title = item?.title || '';
  if (!item?.requireTopical || isTopical(title) || !HARD_EVENT.test(title)) return item;
  return { ...item, requireTopical: false, topic: namesAbroad(title) && !namesHome(title) ? 'world' : 'india', from: item.topic };
}

/* `rejected` is an optional array to collect what was refused, so a caller
   can report it without running the filters twice. */
export function rankEligible(items, { now = Date.now(), maxAgeHours = 24, worldHours = 0,
                                      rejected = null, weights = null } = {}) {
  const fresh = [];
  for (const raw of items) {
    const item = refiled(raw), why = rejectionReason(item, { now, maxAgeHours, worldHours });
    if (why) {
      if (rejected) rejected.push({ reason: why, title: item.title, source: item.source });
      continue;
    }
    fresh.push(item);
  }

  /* A government's publicity is not offered (lib/publicity.mjs) — decided of
     the story, not of each headline. One newsroom's "PM offers prayers at
     temple" beside another's "PM's temple visit draws criticism" is a story
     with two newsrooms behind it, and the second is what it is about; taken
     out headline by headline, it would have lost the one and been left
     standing on the other alone. So a story goes when EVERY newsroom told
     it as the ceremony; and where one did not, that one's headline is the
     one shown (bestWording). */
  const stories = [];
  for (const c of cluster(fresh)) {
    /* A price that one newsroom has rising and another falling is a price
       still moving: "Oil prices rise as Hormuz shipping risk outweighs
       surplus concern" and "Oil extends decline as surplus concern outweighs
       Hormuz shipping risk" were one story with two newsrooms behind it
       (2026-12-08). They are the same market at two times of day, and a
       card pinned now is wrong by the time it is read. */
    if (movesBothWays(c.items.map(i => i.title))) {
      if (rejected) for (const i of c.items) rejected.push({ reason: 'a price still moving', title: i.title, source: i.source });
      continue;
    }
    if (twoMarkets(c.items.map(i => i.title))) {
      if (rejected) for (const i of c.items) rejected.push({ reason: 'two markets put together', title: i.title, source: i.source });
      continue;
    }
    if (figuresDisagree(c.items.map(i => i.title))) {
      if (rejected) for (const i of c.items) rejected.push({ reason: 'the newsrooms give different figures', title: i.title, source: i.source });
      continue;
    }
    /* Most of its newsrooms telling it as the government's own voice is
       enough (2026-12-18, "we dont speak for the ruling party"): the Rohtak
       fugitives were Amit Shah's words in two headlines of three. */
    if (mostlyPublicity(c.items.map(i => i.title))) {
      if (rejected) for (const i of c.items) rejected.push({ reason: 'a government’s publicity', title: i.title, source: i.source });
      continue;
    }
    stories.push(c);
  }
  return rankClusters(stories, { now, weights });
}
export const publicity = title => isPublicity(title, { abroad: namesAbroad, home: namesHome });
export const mostlyPublicity = titles => { const all = (titles || []).filter(Boolean); return all.length > 0 && all.filter(publicity).length * 2 > all.length; };

const A_PRICE = /\b(?:oil|crude|brent|gold|silver|copper|prices?|shares?|stocks?|equities|sensex|nifty|rupee|dollar|yen|euro|pound|bitcoin|crypto|yields?|bonds?|index|indices|markets?|futures)\b/i;
const GOES_UP = /\b(?:rises?|rose|climbs?|climbed|gains?|gained|jumps?|jumped|surges?|surged|rall(?:y|ies|ied)|rebounds?|rebounded|higher|advances?|soars?|soared|extends?\s+(?:gains|rally|rise))\b/i;
const GOES_DOWN = /\b(?:falls?|fell|declines?|declined|drops?|dropped|slips?|slipped|slides?|slid|sinks?|sank|tumbles?|tumbled|lower|retreats?|eases?|eased|dips?|dipped|plunges?|plunged|extends?\s+(?:decline|losses|fall|slide))\b/i;
/* …and two markets are two stories. "Oil edges lower as US crude and fuel
   inventories rise" and "Sensex, Nifty rise for third straight day on firm
   Asian market cues, lower crude oil prices" were one story on 2026-12-09,
   because each has crude, oil, lower and rise in it — an oil headline over
   the stock market's opening trade of the day before. What a market
   headline is about is the market it opens on. */
const MARKETS = [/^(?:oil|crude|brent|wti)\b/i, /^(?:gold|silver|copper)\b/i, /^(?:sensex|nifty|stocks?|shares?|equities|wall st(?:reet)?|dow|nasdaq|s&p|markets?|asian (?:stocks|shares|markets))\b/i,
  /^(?:rupee|dollar|yen|euro|pound|sterling)\b/i, /^(?:bitcoin|crypto\w*|ether\w*)\b/i];
const marketOf = t => MARKETS.findIndex(re => re.test(String(t || '').trim()));
export function twoMarkets(titles = []) {
  const which = new Set((titles || []).map(marketOf).filter(n => n >= 0));
  return which.size > 1;
}
/* …and so is a figure two newsrooms give differently. "‘Tax the rich’: New
   York’s leftist mayor Mamdani seeks $10.35 billion tax hike" and "…Mamdani
   Seeks $8 Billion Tax Hike On New York's Richest" were one story on
   2026-12-09, and the card would have carried one of them as the fact.
   Only where each headline has one sum of money in it, in the same money
   and the same thousands, and they are more than a twentieth apart. */
const A_SUM = /(₹|rs\.?|us\$|\$|£|€)\s?(\d+(?:[.,]\d+)?)[\s-]?(trillion|billion|million|crore|lakh|bn|mn|tn)\b/gi;
const UNIT = { bn: 'billion', mn: 'million', tn: 'trillion' };
function theSumIn(title) {
  const all = [...String(title || '').matchAll(A_SUM)];
  if (all.length !== 1) return null;
  const [, money, n, unit] = all[0];
  return { money: money.toLowerCase().replace(/^us\$/, '$').replace(/^rs\.?$/, '₹'), unit: UNIT[unit.toLowerCase()] || unit.toLowerCase(), n: Number(n.replace(',', '')) };
}
export function figuresDisagree(titles = []) {
  const sums = (titles || []).map(theSumIn).filter(Boolean);
  return sums.some((a, i) => sums.slice(i + 1).some(b =>
    a.money === b.money && a.unit === b.unit && Math.abs(a.n - b.n) / Math.max(a.n, b.n) > 0.05));
}
export function movesBothWays(titles = []) {
  const way = t => (A_PRICE.test(t) ? (GOES_UP.test(t) ? 1 : 0) - (GOES_DOWN.test(t) ? 1 : 0) : 0);
  const ways = (titles || []).map(t => way(String(t || '')));
  return ways.includes(1) && ways.includes(-1);
}

export function selectStories(items, { history = [], count = 3, now = Date.now(),
                                       minSources = 1, maxAgeHours = 24,
                                       maxPerTopic = 2, maxPerBeat = 2,
                                       allowMinorInTop = false,
                                       weights = null } = {}) {
  const ranked = rankEligible(items, { now, maxAgeHours, weights });
  const chosen = [];
  const takenTitles = [];
  const perTopic = new Map();
  const perBeat = new Map();

  /* One story per subject, on the front page too.
   *
   * The sections have had this since the INDIA post went out with three Jio
   * cards; Top never did, and Top is the post people actually see. It went
   * out with three:
   *     "Lula wins fourth term as Brazil president after historic upset"
   *     "Brazil's Lula wins re-election, defeating Trump ally Bolsonaro"
   *     "Lula beats Bolsonaro in Brazil runoff, securing fourth term"
   * One election, three cards. Clustering cannot catch it — the three share
   * 0.38 to 0.44 of their words, less than two genuinely different Brazil
   * stories would, so no threshold merges these without merging those. What
   * they do share is a name that is rare across the day: "lula" in three
   * headlines out of a few hundred is a subject. */
  const df = documentFrequency(ranked.map(c => c.lead.title));

  // Top stories is the front page. A product launch or a coin moving does
  // not belong on it however many outlets carried it and however fresh it is
  // — that was exactly how two of three top stories came out crypto.
  const eligible = c =>
    c.sources >= minSources
    // At least one outlet whose owner is recorded. A HEALTH story went out
    // corroborated by a university comms page and the organisation writing
    // about its own officer — two sources, nothing checked. Enumerating
    // sites that are not newsrooms never converges either; asking for one
    // that IS a newsroom does.
    && c.knownSources >= 1
    && (allowMinorInTop || c.tier !== TIERS.MINOR)
    && !isRepeat(c.lead.title, history)
    && !isRepeat(c.lead.title, takenTitles.map(t => ({ title: t })))
    // Not dropped on the second pass, the same as in the sections: a shorter
    // Top is better than one story told three times.
    && !takenTitles.some(t => sharesSubject(c.lead.title, t, df));

  const take = c => {
    chosen.push(c);
    takenTitles.push(c.lead.title);
    perTopic.set(c.lead.topic, (perTopic.get(c.lead.topic) || 0) + 1);
    const b = beatOf(c.lead.topic);
    perBeat.set(b, (perBeat.get(b) || 0) + 1);
  };

  // First pass caps each topic, so a busy day in crypto does not push India
  // and world markets off a post that covers all three. Three stories about
  // the same subject read as one story told three times.
  for (const c of ranked) {
    if (chosen.length >= count) break;
    if ((perTopic.get(c.lead.topic) || 0) >= maxPerTopic) continue;
    if ((perBeat.get(beatOf(c.lead.topic)) || 0) >= maxPerBeat) continue;
    if (eligible(c)) take(c);
  }

  // Then fill any remaining slots without the cap, rather than posting fewer
  // stories than asked for on a quiet day.
  for (const c of ranked) {
    if (chosen.length >= count) break;
    if (chosen.includes(c)) continue;
    if (eligible(c)) take(c);
  }

  return chosen;
}

/* The whole day, sorted: Top stories, then India, World, Business,
   Technology. Top is picked first by exactly the rules it always used, and
   what it takes is then held back from the sections, so no story appears in
   two posts. */
export function selectSections(items, { history = [], count = 3, perSection = 3,
                                        now = Date.now(), minSources = 1,
                                        // Sections hold a higher bar than Top.
                                        // Top is three stories somebody reads
                                        // closely before approving; sections
                                        // add a dozen more, and nobody
                                        // scrutinises fifteen headlines every
                                        // morning. A single outlet's piece
                                        // should not ride along unexamined.
                                        sectionMinSources = 2,
                                        maxAgeHours = 24, maxPerTopic = 2,
                                        maxPerBeat = 2,
                                        allowRepeatsInSections = false,
                                        rejected = null,
                                        // What the posts that went out taught
                                        // the ranking. Null until there are
                                        // enough measured ones to say.
                                        weights = null } = {}) {
  // Collected once here; selectStories below screens the same items again,
  // so it must not also collect or every refusal would be logged twice.
  const ranked = rankEligible(items, { now, maxAgeHours, rejected, weights });
  const top = selectStories(items, { history, count, now, minSources,
                                     maxAgeHours, maxPerTopic, maxPerBeat, weights });

  const eligible = (c, chosenHere, titlesInTop) =>
    c.sources >= Math.max(minSources, sectionMinSources)
    // Sections run with less scrutiny than Top, so the same rule matters
    // more here, not less.
    && c.knownSources >= 1
    && !isRepeat(c.lead.title, history)
    && !isRepeat(c.lead.title, titlesInTop.map(t => ({ title: t })))
    && !isRepeat(c.lead.title, chosenHere.map(x => ({ title: x.lead.title })));

  return sortIntoSections(ranked, { top, perSection, eligible, allowRepeatsInSections });
}

/* The whole day on two desks: India, then International.
 *
 * This replaces the mixed front page for the daily edition. One list is
 * ranked by one set of rules, as before; what changed is that there is no
 * post drawn from everything, because "everything" meant whoever the wires
 * were writing about, and a channel for Indian readers opened with three
 * foreign stories.
 *
 * The bar is the one the sections held, and it is not lowered to fill a
 * desk: two independent newsrooms, at least one of them a newsroom whose
 * owner is on record, nothing minor, nothing already posted or offered.
 */

/* Who is playing and who is not: "Sri Lanka dealt double injury blow ahead of final T20I against India" went to the owner's phone as
   breaking, 2026-12-27. Three newsrooms had it within the hour, because it came from the board. It is team news before a match; the
   result is the news. By most of its headlines; never where somebody in the ground is hurt. Of the titles in the lists kept, it takes
   only such ones. Pure. */
const WHO_PLAYS = /\bruled out (?:of|for)\b|\b(?:to|will|set to|could|may) miss\b|\bmisses (?:out|\w+ (?:test|odi|t20|match|series))|\b(?:sidelined|doubtful|unavailable) (?:for|from)\b|\binjury (?:blow|scare|concern|setback|update|list)\b|\b(?:playing (?:xi|11)|squads?) (?:named|announced|for|vs|against)\b|\b(?:names?|announces?) (?:\S+ ){0,3}(?:squad|playing xi)\b/i;
const A_MATCH = /\b(?:T20Is?|T20|ODIs?|IPL|WPL|Tests?|World Cup|Asia Cup|Grand Slam|series|finals?|semi-?finals?|quarter-?finals?|match(?:es)?|opener|clash|tour|league)\b/;
const IN_THE_GROUND = /\b(?:fans?|spectators?|crowds?|stampede|stands?|killed|dead|dies|died|death|collaps\w+|blast|fire|attack|shot|crash)\b/i;
export function teamNews(titles) {
  const all = (titles || []).map(t => String(t || '')).filter(Boolean);
  return all.length > 0 && !all.some(t => IN_THE_GROUND.test(t)) && all.filter(t => WHO_PLAYS.test(t) && A_MATCH.test(t)).length >= all.length / 2;
}
/* One party's words about what another did: "Britain voices concern over US strikes on Cuba, urges respect for international law" went to
   the owner's phone as breaking on 28 December 2026 with France's president on its picture and in its lines, because "condemns", "voices
   concern" and "calls … a violation" are three newsrooms' reports of three different countries. It was the third of that day, and each had
   to be read and taken off or cut down; an hour after the rule was made came the striker's own defence of it ("Trump claims Cuba posed
   'direct threat' to US as he defends airstrikes"), and it is held to it too. What was done is the news, and was told; who said what of it is for the day's list to weigh. By
   most of its headlines; never where one of them says that something was done, or somebody died. Pure. */
const WORDS_ONLY = /\b(?:voices?|expresses|express|raises) (?:\w+ )?(?:concerns?|alarm|shock|outrage|regret|solidarity|support)\b|\b(?:condemns?|condemnation|denounces?|slams?|decries|hails?|deplores?)\b|\bcalls (?:\S+ ){1,8}['‘“"]?(?:violation|unjustified|illegal|unlawful|unacceptable|aggression|(?:direct )?threat)\b|\bclaims?\b.*\b(?:threat|weapons?|plot|plotting|conspiracy)\b|\bdefends? (?!(?:his|her|their|the|its)? ?(?:\w+ )?(?:titles?|crown|trophy|cup)\b)|\baccuses?\b.*\b(?:unjustified|illegal|aggression|violat\w+)|\b(?:urges?|calls? for)\b.*\b(?:restraint|respect|de-?escalation|dialogue|calm)\b/i;
const SOMETHING_DONE = /\b(?:kill(?:s|ed)?|dead|dies|died|deaths?|wounded|injured|hurt|sever(?:s|ed)?|cuts?|expel(?:s|led)?|recalls?|summons?|clos(?:es|ed)|bans?|banned|suspends?|suspended|imposes?|sanctions?|retaliat\w+|launch(?:es|ed)|invad\w+|arrest\w*|evacuat\w+|deploys?|deployed|resigns?|quits?|votes?|voted|court|sentenced|jailed)\b/i;
/* …or a letter: "CM Vijay writes to Jaishankar seeking early release of 26 Tamil Nadu fishermen arrested by Sri Lankan Navy" (31 December
   2026). "Arrested" is in it, and it was the news of the day before, told already; that a politician wrote about it is not. */
const A_LETTER = /\b(?:[A-Z][\w.]*|minister|leader|party) (?:\w+ ){0,3}(?:writes? (?:a letter )?to|urges?|appeals? to|demands? (?:that )?(?:the )?)\s*(?:the )?(?:Centre|Union|PM|Prime Minister|Modi|S?\.? ?Jaishankar|EAM|(?:Amit )?Shah|govt|government|President|Governor|Speaker|EC|Election Commission)\b/;
export function wordsOnly(titles) {
  const all = (titles || []).map(t => String(t || '')).filter(Boolean);
  if (all.length > 0 && all.filter(t => A_LETTER.test(t)).length > all.length / 2) return true;
  return all.length > 0 && !all.some(t => SOMETHING_DONE.test(t)) && all.filter(t => WORDS_ONLY.test(t)).length > all.length / 2;
}
/* The desks where one newsroom on record is enough. See selectDesks. */
export const SOLO_DESKS = new Set(['sports', 'tech', 'science']);

/* A breaking story is something that has happened. When every newsroom's
   headline for it is about what may — "India-US May Announce 'Substantial
   Completion' Of Trade Deal At G20…", "Good chance of India-US trade deal
   announcement at G20: Senior US official", "…breakthrough likely at G20?"
   (raised at 17:00 on 2026-12-12) — it is a forecast, and the day's edition
   is where it is weighed. Measured on all 31 breaking stories made: this
   one and "Russia Unlikely to Weigh Deal to End Ukraine War Until Spring,
   CIA Chief Says", both not news yet, and nothing else. "May" before a
   number is the month. */
const MAY_HAPPEN = /\b(?:could|might|may(?!\s+\d)|set to|expected to|(?:un)?likely|poised to|on track to|chance of|hints?|mulls?|weighs?|considers?|plans? to)\b|\?/i;
export const aboutWhatMayHappen = (titles = []) =>
  titles.filter(Boolean).length > 0 && titles.filter(Boolean).every(t => MAY_HAPPEN.test(String(t)));
/* …and one that is still before it, for the watch: “Oil prices spike after reports Trump considering new strikes on Iran” would
   have kept “Trump orders strike on Iran nuclear site” from being raised at all, and “hours before a New Year truce” the news
   that it was broken (tried 2026-12-31). What was only expected does not make the thing itself told already. Pure. */
export const beforeIt = title => aboutWhatMayHappen([title])
  || /\b(?:considering|mulling|weighing|planning|preparing|threatens?|threatening|vows?|warns?|warning|fears?|calls? for|urges?|speculation|ahead of|eve of|(?:hours|days|weeks) before)\b/i.test(String(title || ''));

/* What one newsroom is NOT enough for, even there: something that has not
   happened. A result, a launch, a finding stands on one report. What a
   manager is "confident" of, what a bank's research says "may" happen, a
   quotation set as a headline — those are one person's view carried by one
   outlet, which is the thing the second newsroom exists to check. The first
   hour of the rule let in "O'Neill 'confident' NI will qualify for Euro
   2028" and "risks may push RBI to deliver two more rate hikes: Bank of
   Baroda Research". */
const NOT_ON_ONE_SAY_SO = new RegExp([
  '\\b(could|might|may|will|would|should|set to|expected to|likely to|poised to|on track to|to (?:open|launch|debut|host|convene|hold|unveil)\\b)\\b',
  // (…"sees", too: "Quantum technology: Ex DRDO chief sees major change in
  // India's defence landscape" was offered as TECHNOLOGY on 2026-12-09 —
  // what a speaker at a summit expects.)
  '\\b(hopes?|confident|optimistic|believes?|thinks?|wants?|vows?|warns?|urges?|predicts?|forecasts?|expects?|foresees?|envisions?|envisages?|anticipates?)\\b',
  '\\bsees\\s+(?:a\\s+|an\\s+|the\\s+)?(?:major|big|huge|bright|strong|rapid|significant|fundamental|sea|more|no)\\b',
  // What one newsroom judges a thing to be: "Open sewage poses health and
  // safety hazard near Hosur bus stand" was offered as SCIENCE (2026-12-09).
  '\\bposes?\\b.{0,40}\\b(hazard|risk|threat|danger)s?\\b',
  '\\b(says?|said|claims?|tells?|according to)\\b',
  '[\u2018\u201c"\'][^\u2019\u201d"\']{2,40}[\u2019\u201d"\']',     // a quotation
  ':\\s*[A-Z][\\w.&\'-]*(\\s+[A-Z][\\w.&\'-]*){0,4}\\s*$',            // "…: Bank of Baroda Research"
  // A question, wherever in the headline it is: "Dead-ball law ignored?
  // Handkerchief falls during delivery, Pak batter still given out".
  '\\?',
].join('|'), 'i');

/* Nor for what a government did or said, or what somebody is calling for.
   The desks where one newsroom is enough are the ones whose news is a
   result, a product, a finding — and their feeds carry a great deal that is
   none of those. Offered on them in two days, each from one newsroom:
   "Keralam govt sanctions additional ₹44.16 crore…" as TECHNOLOGY, "Govt to
   launch 1,000 soil health entrepreneurs…" as HEALTH from the government's
   own broadcaster, "Jamie Dimon calls for new ranking for schools and
   colleges in America" as TECHNOLOGY. Who governs, and who wants what, is
   the news a second newsroom is there to check. */
// (…down to the district: "Pune Zilla Parishad Takes 27 Rural Students To
// European Science Centres" was offered as SCIENCE on 2026-12-09.)
const WHO_GOVERNS = new RegExp('\\b(?:Govt|Government|Ministers?|Ministry|Dept|Department|Zilla Parishad|Panchayat|Municipal Corporation|Municipality|Collector|District Administration|CM|Chief Minister|PM|Prime Minister|President|Centre|Cabinet|NITI Aayog|Parliament|MPs?|MLAs?|Lok Sabha|Rajya Sabha|Assembly'
  /* …or what a court was asked, and by whom: "HC seeks NCTE affidavit on
     Haryana PGT Computer Science eligibility norms" was offered as SCIENCE
     from one newsroom — "court" was here, in small letters, and a headline
     writes HC. */
  + '|HC|SC|High Court|Supreme Court|Court|Tribunal|NGT|Police|CBI|ED|NIA|EC|ECI|Election Commission|Lokpal|CAG)\\b'
  // ("Sri Lanka Cricket Bill to end sports ministers' influence on team
  // selection…" stood on one newsroom: the rule knew one minister, not two.)
  + '|\\b(?:govt|governments?|ministers?|ministry|ministries|lawmakers?|scheme|yojana|court|police|tribunal|affidavit|petition|plea)\\b');
/* (…and a death by violence or by one's own hand, or somebody named as a
   suspect: "Steeplechase runner found dead, husband commits suicide after
   being named suspect" was offered as SPORTS, a lead, on one newsroom's
   word — 2026-12-09.) */
const WHO_WANTS_WHAT = /\b(?:calls? for|demands?|flags|slams?|accuses?|alleges?|sacked|suspended|arrested|booked|deaths?|killed|dies|dead|murder\w*|suicide|suspects?|rap(?:e|ed|ist)|molest\w*|assault\w*|stabb\w*|shot dead)\b/i;
/* Nor what somebody announces about itself. "…; Pacific OneHealth launches
   Till the Air Clears" was offered as HEALTH from one site that prints such
   announcements: on one newsroom's word a launch is the launcher speaking.
   A launch that is news has a second newsroom. */
const ITS_OWN_NEWS = new RegExp('\\b(?:launch(?:es|ed)?|unveil(?:s|ed)?|announc(?:es|ed)|introduc(?:es|ed)|rolls? out|debuts?|inaugurat(?:es|ed)|partners? with|ties? up with|raises? (?:funds|\\$|rs|₹)|conferred|felicitated|honou?red with'
  // "NIMS, Stanford University sign MoU to explore collaboration in genetics research".
  + '|sign(?:s|ed)?\\s+(?:an?\\s+|the\\s+)?(?:mous?|memorandum|letter of intent))\\b'
  /* …or whom it has taken on: "Nishant Batra, Founding Managing Partner of
     Dajji Capital and Former Chief Strategy and Technology Officer of Nokia,
     Joins FreeStream as Strategic Advisor" was offered as TECHNOLOGY from a
     wire's paid service — and, cut to fit, as a name and two job titles. */
  + '|\\bjoins?\\b.{1,60}\\bas (?:an? |its |the )?(?:\\w+ ){0,2}(?:advis[eo]r|director|partner|ceo|cto|cfo|coo|chair\\w*|president|head|member|officer|ambassador)\\b'
  + '|\\b(?:appoints?|names?|ropes in|onboards?|elevates?)\\b.{1,60}\\bas (?:an? |its |the )?(?:\\w+ ){0,3}(?:advis[eo]r|director|partner|ceo|cto|cfo|coo|chair\\w*|president|head|member|officer|ambassador)\\b'
  /* …or where it means to sell next: "PierSight expands radar technology
     into defence, targets global satellite surveillance market" was offered
     as TECHNOLOGY from one newsroom (2026-12-09), its card the company's
     account of its own product. */
  + '|\\b(?:targets?|eyes?|taps?)\\b.{1,50}\\bmarkets?\\b|\\bexpands?\\b.{1,50}\\binto\\b', 'i');
/* Nor a job somebody is advertising: "Anthropic offering Indians up to Rs
   7.7 crore for AI research role, H-1B sponsorship possible" was offered as
   TECHNOLOGY on one newsroom's word (2026-12-08). It is a vacancy, read off
   the employer's own page. */
const A_VACANCY = new RegExp('\\b(?:offer(?:s|ing|ed)?|pay(?:s|ing)?)\\b.{0,60}\\b(?:for|to)\\b.{0,40}\\b(?:roles?|jobs?|positions?|posts?|engineers?|interns?|freshers|graduates)\\b'
  + '|\\b(?:is|are|now)\\s+hiring\\b|\\bhiring\\s+(?:for|in|across)\\b|\\bjob\\s+openings?\\b|\\bopenings?\\s+for\\b|\\b(?:salary|package)\\s+(?:of|up\\s+to)\\b', 'i');
/* Nor a notice of something held: "Health camp, mass feeding organised to
   mark Kamala Haris’s mother’s birthday" was offered as HEALTH. */
const A_NOTICE = /\b(?:organi[sz]ed|held|conducted|observed|celebrated|distributed)\b.{0,40}\b(?:to mark|on the occasion of|in memory of)\b|\b(?:to mark|on the occasion of)\b.{0,60}\b(?:birthday|birth anniversary|anniversary|jayanti)\b/i;
/* Nor an essay: "When the research is fake, the patient suffers: what’s
   ailing health science publications" was offered as SCIENCE. A headline
   that sets out to explain is one writer's account of why. */
const EXPLAINS = /\bthe (?:missing|forgotten|hidden|untold|overlooked|neglected|unfinished) (?:conversation|story|piece|link|crisis|dimension|debate|agenda|question)\b|\bwhat(?:’|')?s (?:ailing|behind|wrong with|driving|next for|at stake)\b|\bwhat (?:is|are) (?:ailing|behind|driving|at stake)\b|\b(?:explained|explainer|decoded|deep dive|the story of|a look at|lessons from)\b|^when\b.*,/i;
/* …and never the government's own broadcaster on its own. */
const ITS_OWN_VOICE = new Set(['Government of India']);
/* …nor the name under which a newsroom's site carries companies'
   announcements beside its reporting. In two days the feeds gave five
   stories as "TheWire.in" and four were announcements, each offered on one
   newsroom's word: a hospital on its own transplant centre as HEALTH, a job
   site on its own opening as TECHNOLOGY, a campaign on its own launch, and
   "Carelon Global Solutions Lifts 2nd Annual MAHE Corporate Cricket
   Championship" as SPORTS. What the newsroom reports has a second newsroom
   or its own name ("The Wire"); under this one, alone, it is not told
   apart from what it was sent. */
const PRINTS_ANNOUNCEMENTS = /^(?:thewire\.in)$/i;
/* …nor a tournament companies play among themselves, whoever reports it. */
const AMONG_THEMSELVES = /\b(?:corporate|inter[- ]?(?:office|company|corporate|bank|department\w*)|employees?|staff|alumni) (?:\w+ ){0,2}(?:championship|tournament|league|cup|trophy|meet)\b/i;
/* Nor what a thing is hoped to do: "Research park to strengthen IIT
   Palakkad’s industry links" was offered as SCIENCE. It has not
   strengthened anything yet, and who says it will is who built it. */
const WHAT_IT_IS_HOPED = /\bto (?:strengthen|boost|enhance|promote|improve|benefit|transform|empower|foster|bolster|accelerate|revolutioni[sz]e|pave the way)\b/i;
/* Nor the year looked back on: "A bee that makes plastic & a cosmic
   treasure trove: The scientific wonders of 2026" was offered as SCIENCE in
   December, with nothing under it. Every newsroom writes one; none is news. */
const THE_YEAR_LOOKED_BACK_ON = /\b(?:wonders|moments|stories|highlights|discoveries|breakthroughs|trends|lessons|winners|losers|best|worst|biggest|searches|words?|names|songs|films|movies|books|shows|memes|gadgets|top\s+\d+|\d+\s+(?:things|ways|moments|stories))\b[^.]{0,40}\bof\s+(?:the\s+year|20\d\d)\b|\b(?:year[- ]ender|year in review|yearender|looking back at 20\d\d|20\d\d in review|rewind 20\d\d)\b|\b(?:Google|IMDb|Spotify|YouTube|Forbes|Time)(?:'|’)s\s+(?:20\d\d|annual|year[- ]end)\b[^.]{0,40}\b(?:list|rankings?|wrapped|search(?:es)?)\b|\b20\d\d\s+list\b/i;
/* On the sports and entertainment desks, a headline that is what somebody
   said to an interviewer is talk, however many newsrooms carried the
   interview: "The natural landscape has changed to T20 cricket: Jonny
   Bairstow", "‘When you fail, you learn and move on’: Kuldeep Yadav on
   dealing with setbacks", "Suriya is Tamil cinema's biggest star…, says
   producer Elred" were all offered on 2026-12-10. Seven of the 47 stories
   those desks had offered were this, and all seven were talk. (Not "…:
   Report", and not a headline with every word capitalised, where a colon
   is followed by capitals whatever it says. ", says" counts only on the
   entertainment desk: in sport it is as often a coach on an injury.) */
const NOT_A_SPEAKER = 'Reports?|Sources?|Police|Court|Officials?|Study|Survey|Poll|Data|Watch|Video|Photos|Pics|Explained|Live|Updates?';
const ENDS_ON_A_NAME = new RegExp(':\\s*(?!(?:' + NOT_A_SPEAKER + ')\\b)(?:[A-Z][\\w.\'’-]+\\s+){1,2}[A-Z][\\w.\'’-]+\\s*$');
const A_QUOTE_AND_WHO = /^[‘'"“][^‘'"“”’]{12,}[’'"”]\s*:\s*(?:[A-Z][\w.'’-]+\s+){1,3}on\s/;
const inTitleCase = t => { const w = String(t).split(/\s+/).filter(x => /^[A-Za-z]/.test(x)); return w.filter(x => /^[A-Z]/.test(x)).length / Math.max(1, w.length) > 0.7; };
/* …and on any desk, a quotation and then who "reveals" or "recalls" it:
   "‘An eye-opening experience’: Gukesh reveals secret phone call with
   Virat Kohli helped him in tough times" was offered as INDIA on
   2026-12-11. (Not "…: Rahul Gandhi on…" off the sports desk, which is
   as often a politician on the day's news; and not "…’: Bhullar's Wife
   Accuses…", which is something done.) On the entertainment desk so is a
   headline that opens on a name and "says": "Shahid Kapoor says boundaries
   between OTT and theatres are not real…", from a company's summit.
   The verb may be in capitals as well: "‘I Was A Wreck’: Seema Sajdeh
   Recalls Son Yohan Distancing Himself After Her Divorce…" was offered as
   ENTERTAINMENT on 2026-12-11. And on the sports and entertainment desks
   a headline that opens on a name and "reveals" or "recalls" is the same
   interview without the quotation: "Seema Sajdeh reveals how an argument
   with son Yohan led to him moving out…", "Ben Stokes reveals he delayed
   IPL 2027 auction decision…" (measured: these two of 272 headlines, and
   nothing else). */
const CONFIDES = String.raw`(?:[Rr]eveals|[Rr]ecalls|[Oo]pens [Uu]p|[Ss]hares|[Ll]ooks [Bb]ack|[Rr]eflects)`;
const A_QUOTE_AND_A_CONFIDENCE = new RegExp(String.raw`^[‘'"“][^‘'"“”’]{12,}[’'"”]\s*:\s*(?:[A-Z][\w.'’-]+\s+){1,3}` + CONFIDES + String.raw`\b`);
const A_NAME_CONFIDES = new RegExp(String.raw`^(?:[A-Z][\w.'’-]+\s+){1,3}(?:[Rr]eveals|[Rr]ecalls|[Oo]pens [Uu]p|[Ll]ooks [Bb]ack|[Rr]eflects)\b`);
const A_NAME_SAYS = /^(?:[A-Z][\w.'’-]+\s+){1,3}says\s/;
/* …and on those two desks, a quotation and then who "claims", "says",
   "admits" or "insists" it: "‘Nobody listened, so I told MS Dhoni’: Deepak
   Chahar claims cricket balls exceed written weight limit…" was offered as
   SPORTS on 2026-12-12 — a podcast, carried by two newsrooms. Measured on
   2,023 headlines offered or posted: three on these desks (that one, the
   same podcast from the other newsroom, and "‘Bajrangi Bhaijaan 2’: Kabir
   Khan says Salman Khan sequel needs the right story"), all three talk.
   Elsewhere it is not used: "‘No nuclear fatwa’: Araghchi says…" is the
   news. And in sport "claims" is as often a win — "…: Sindhu claims maiden
   title", "…: Mumbai claims the Ranji Trophy" — and is not refused when
   what is claimed is a prize or has a name. */
const A_QUOTE_AND_A_CLAIM = new RegExp(String.raw`^[‘'"“][^‘'"“”’]{12,}[’'"”]\s*:\s*(?:[A-Z][\w.'’-]+\s+){1,3}`
  + String.raw`(?:says|admits|insists|feels|believes|claims(?!\s+(?:(?:a|an|the|her|his|their|its)\s+)?(?:[A-Z]|\d|gold|silver|bronze|titles?|crown|victory|wins?|wickets?|maiden|first|second|third|record|top|spot|place|medals?|trophy|series|pole|lead)))\b`);
export function isSomebodysSaying(title, desk = '') {
  const t = String(title || '');
  if (A_QUOTE_AND_A_CONFIDENCE.test(t)) return true;
  if (desk !== 'sports' && desk !== 'entertainment') return false;
  if (A_QUOTE_AND_WHO.test(t) || A_NAME_CONFIDES.test(t) || A_QUOTE_AND_A_CLAIM.test(t)) return true;
  if (desk === 'entertainment' && (/,\s*says\s/.test(t) || A_NAME_SAYS.test(t))) return true;
  return !inTitleCase(t) && ENDS_ON_A_NAME.test(t);
}

/* What a hospital's board, a council or a committee was told at its
   meeting is the local paper's beat: "Hospital gynaecology service
   problematic, board told" was offered as HEALTH on 2026-12-10, from one
   newsroom's county page. */
const TOLD_TO_A_BOARD = /,\s*(?:the\s+)?(?:board|council|councillors|committee|meeting|panel|governors|trustees)\s+(?:is\s+|was\s+|are\s+|were\s+)?(?:told|hears?|heard)\s*$/i;
export function standsOnOneNewsroom(title, sources = []) {
  const t = String(title || '');
  if (TOLD_TO_A_BOARD.test(t)) return false;
  if (NOT_ON_ONE_SAY_SO.test(t) || WHO_GOVERNS.test(t) || WHO_WANTS_WHAT.test(t) || ITS_OWN_NEWS.test(t) || EXPLAINS.test(t)
      || AMONG_THEMSELVES.test(t) || A_NOTICE.test(t) || WHAT_IT_IS_HOPED.test(t) || THE_YEAR_LOOKED_BACK_ON.test(t)
      || A_VACANCY.test(t)
      /* Nor a headline that keeps the answer back: "As blamed AI for over
         208,000 job cuts in the US, here's one tech job that is booming"
         was offered as TECHNOLOGY from one newsroom (2026-12-08). With a
         second newsroom there is a headline that says it; with one, there
         is only the hook. */
      || promisesAnAnswer(t)
      // …or dresses it to be clicked on (isTeaser): with one newsroom there
      // is no other wording to show in its place.
      || isTeaser(t)) return false;
  if ((sources || []).some(n => PRINTS_ANNOUNCEMENTS.test(String(n || '').trim()))) return false;
  return !(sources || []).some(n => ITS_OWN_VOICE.has(ownerOf(n)?.owner));
}

/* What the government did is not corroborated by the government's
   broadcaster. "Health Minister JP Nadda launches Swasthya Sangam digital
   system…" was offered with two newsrooms behind it: the broadcaster, and a
   site nobody here can name an owner for (the press office, the third, was
   already not counted). The rule that an outlet whose owner is the subject
   is not a second opinion knew the broadcaster's interest only by a few
   names — "Union Cabinet", "Modi". A minister, a ministry, a scheme is the
   same owner speaking. Not abroad: another country's minister is not its
   subject. */
const THE_STATE_ACTS = new RegExp('\\b(?:Govt|Government|Minister|Ministry|PM|Prime Minister|Centre|Cabinet|NITI Aayog)\\b'
  + '|\\b(?:govt|government|minister|ministry|scheme|yojana)\\b');
/* …but a minister of the Union named is its subject wherever he is: "Nitin
   Gadkari meets Nepal PM Balendra Shah, reaffirms India's commitment to
   infrastructure partnership" was offered on 2026-12-09 with a newspaper
   and the broadcaster behind it, because the headline named Nepal. */
const A_UNION_MINISTER = new RegExp('\\b(?:' + UNION_NAMES.join('|') + '|PM Modi|Narendra Modi)\\b');
export function itsOwnVoiceOn(sourceNames = [], headline = '') {
  const h = String(headline || '');
  const who = A_UNION_MINISTER.exec(h) || (!namesAbroad(h) && THE_STATE_ACTS.exec(h));
  if (!who) return [];
  return (sourceNames || []).filter(n => ITS_OWN_VOICE.has(ownerOf(n)?.owner)).map(n => ({
    source: n, key: canonicalSource(n), owner: ownerOf(n).owner, about: who[0],
    why: `${n} is owned by ${ownerOf(n).owner}, and this story is about what the government did`,
  }));
}

/* Is this about somebody who governs here — the Prime Minister, a minister,
   a chief minister, a governor, of any party? A trend about one of them is
   the easiest kind to buy: on 2026-12-12 "#PMModiInCanada", "We Dream" and
   "We Deliver" trended on X for hours, and "#BiharThanksAmitShahji" beside
   them. Such a story is offered or not by every other rule; a trend gives
   it no place (lib/trends.mjs). Not abroad: India's X is not where another
   country's leader is pushed. */
const A_LEADER = /\b(?:PM|CM|Dy\.? CM|Deputy CM|Prime Minister|Chief Minister|Deputy Chief Minister|Ministers?|MoS|Governor)\b/;
// …and these are India's wherever the story is.
const OURS_ANYWHERE = /\b(?:Union Ministers?|Union Cabinet|MoS|CM|Chief Ministers?|Deputy CM|Dy\.? CM)\b/;
export function aLeaderAtHome(headline) {
  const h = String(headline || '');
  return A_UNION_MINISTER.test(h) || OURS_ANYWHERE.test(h) || (A_LEADER.test(h) && !namesAbroad(h));
}

export function selectDesks(items, { history = [], quota = { india: 7, world: 5 },
                                     now = Date.now(), minSources = 2,
                                     maxAgeHours = 24, worldHours = 0, rejected = null,
                                     weights = null, already = [], beat = null,
                                     // What India is talking about (lib/trends.mjs,
                                     // trendingOf): a story → the trends it is.
                                     trending = null,
                                     /* The breaking stories on offer, each as every
                                        newsroom's headline for it, and how common each
                                        word is across all that has been offered. */
                                     onOffer = [], dfWide = null } = {}) {
  const ranked = rankEligible(items, { now, maxAgeHours, worldHours, rejected, weights });
  const need = Math.max(2, minSources);
  /* Two independent newsrooms, for anything on the India, International,
     Business or Entertainment desks: that is where what a story is made to
     mean is decided by who tells it, and the second newsroom is the check.
     A cricket score, a product, a paper in a journal are not like that — and
     requiring a second outlet to have written a similar enough headline
     within hours left those three desks all but empty. There, one newsroom
     is enough when it is one whose owner is on record, for at most half the
     desk, and the owner is told it is one (lib/doubts.mjs says so on every
     such story). The corroborated ones still rank first. */
  /* Told already under any of its newsrooms' headlines — by a story that had what this one has. The card that
     said the Christmas truce had ended "with no reports of major strikes" is in the record of what was offered
     as well as in the breaking stories, and there too it stood for the strikes (aNewAttack). */
  const told = c => {
    const titles = (c.items?.length ? c.items : [c.lead]).map(i => i.title).filter(Boolean);
    return titles.some(t => history.some(h => toldAlready(t, [h]) && !aNewAttack(titles, [h.title])));
  };
  const eligible = (c, chosenHere, elsewhere, desk = null) => {
    const solo = SOLO_DESKS.has(desk) && c.sources === 1 && c.knownSources >= 1
      && standsOnOneNewsroom(c.lead.title, c.sourceNames || (c.items || []).map(i => i.source))
      /* …and is plainly of the desk it is on. A feed called technology
         carries whatever its site files there: "Canadian influencer's LA
         River stunt draws fire dept ire" was offered as TECHNOLOGY, and a
         hospice's funding as science. With a second newsroom a story has
         earned its place whatever it is about; on one newsroom's word it
         has to be the desk's own subject. */
      && onItsDesk(desk, c.lead.title)
      && chosenHere.filter(x => (x.sources || 0) < 2).length < Math.max(1, Math.floor((quota[desk] || 0) / 2));
    /* …nor a breaking story already on offer, told again. On 2026-12-13 the
       tiger's recapture and Vinesh Phogat's court day were each on offer as
       breaking stories and were added to the midday edition an hour or six
       later under other headlines: a breaking story is not in the edition,
       so the rule of one story per subject never saw it. Asked of every
       headline of both, with how common each word is taken from all that has
       been offered — a single edition makes "Trump" or "TMC" look rare, and
       joined stories that only shared one (measured on every edition: nine
       caught that way, eight of them the same story told again). */
    if (onOffer.length && dfWide) {
      const mine = (c.items?.length ? c.items : [c.lead]).map(i => i.title).filter(Boolean);
      if (onOffer.some(g => oneStoryToldTwice(mine, g, dfWide) && !aNewAttack(mine, g))) return false;
    }
    return (c.sources >= need || solo)
      && c.knownSources >= 1
      /* Not told already — under ANY of its newsrooms' headlines. The check
         was on the wording that was chosen, and the wording chosen at noon
         is another newsroom's than the morning's: on 2026-12-06 three
         stories were on offer twice, the second time with the very report
         that had led the first sitting inside it. */
      && !told(c)
      /* …nor already in this edition, under any of its newsrooms' headlines
         — asked the way the history is. "Britain’s social media ban for
         under-16s set for May 2027" and "UK To Ban Social Media Use For
         Under-16s From May Next Year" were two posts of one morning: less
         alike than a repeat has to be, and plainly the one story. */
      && !(c.items?.length ? c.items : [c.lead]).some(i => toldAlready(i.title, elsewhere.map(t => ({ title: t }))));
  };
  // `already` is the headlines of an edition being added to. One story per
  // subject holds across the whole edition, not only across what this run
  // adds: the first time stories were added, a tunnel fire in China went in
  // beside the tunnel fire in China that was already there.
  return sortIntoDesks(ranked, { quota, eligible, already, beat, trending });
}
