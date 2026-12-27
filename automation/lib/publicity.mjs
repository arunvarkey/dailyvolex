/* A government's publicity is not the news.
 *
 * The owner said who the channel is for and what it is against, and asked
 * for one thing by name (2026-12-07): that it stop offering the routine
 * publicity of those who govern — the inauguration, the launch, the
 * ceremonial speech, the story that is only that the Prime Minister said
 * something. "PM Modi inaugurates India Biennale, takes lighthearted dig at
 * oppn" was on offer that evening with two newsrooms behind it: every word
 * a newsroom's, and all of it an event staged to be reported.
 *
 * WHAT IS PUBLICITY. A headline whose subject is somebody who governs in
 * India — the Prime Minister, a minister, a chief minister, a governor,
 * "the Centre", "Govt" — and whose verb is a ceremony (inaugurates,
 * launches, flags off, lays the foundation stone, unveils, pays tribute,
 * greets, hails, addresses) or is only speech (says, asserts, takes a dig
 * at). It is whoever governs: a chief minister of any party cutting a
 * ribbon is cutting a ribbon.
 *
 * WHAT IS NOT, AND MUST STAY ON OFFER.
 *   What affects people. A law, an order, a ban, a price, a tax, a job, an
 *     exam, a death, a probe, an arrest, relief after a disaster: a speech
 *     with one of these in its headline is an announcement, not a ceremony.
 *     (A ceremony stays a ceremony whatever was said at it.)
 *   What somebody else did about it. "Opposition boycotts as PM inaugurates
 *     new Parliament" is about the boycott: the rule asks who the headline's
 *     subject is, and only a headline that opens on the one who governs is
 *     theirs.
 *   What a government launched against something: a probe, an inquiry, an
 *     operation.
 *   What happened abroad to another country's government.
 *
 * It is a choice of what to carry, which is every newsroom's to make. It
 * changes no word of any story, and what the owner is offered still says
 * why it is there. What it removes is counted in the run's log under its
 * own name, so a rule that is wrong can be seen being wrong.
 *
 * Pure. A headline in, yes or no out.
 */

const MINISTRIES = ['Home', 'Defence', 'Finance', 'External Affairs', 'Health', 'Education', 'Railway', 'Railways', 'Law', 'Commerce',
  'Agriculture', 'IT', 'I&B', 'Road Transport', 'Transport', 'Civil Aviation', 'Aviation', 'Labour', 'Power', 'Coal', 'Steel', 'Textiles',
  'Jal Shakti', 'Environment', 'Culture', 'Tourism', 'Sports', 'Housing', 'Petroleum', 'Oil', 'Telecom', 'Parliamentary Affairs',
  'Minority Affairs', 'Tribal Affairs', 'Women and Child Development', 'WCD', 'Food', 'Ayush', 'MSME', 'Skill Development', 'Cooperation',
  'Science', 'Fisheries', 'Mines', 'Shipping', 'Ports', 'Urban Development', 'Rural Development', 'Panchayati Raj', 'Electronics'];
export const NAMES = ['Amit Shah', 'Rajnath Singh', 'Rajnath', 'Jaishankar', 'Sitharaman', 'Nirmala Sitharaman', 'Gadkari', 'Nitin Gadkari', 'Nadda',
  'JP Nadda', 'Vaishnaw', 'Ashwini Vaishnaw', 'Piyush Goyal', 'Dharmendra Pradhan', 'Shivraj Singh Chouhan', 'Shivraj Chouhan', 'Rijiju',
  'Kiren Rijiju', 'Hardeep Puri', 'Hardeep Singh Puri', 'Scindia', 'Mandaviya', 'Bhupender Yadav', 'Sonowal', 'Meghwal', 'Yogi Adityanath',
  'Yogi', 'Adityanath', 'Jitendra Singh'];
const name = '(?:\\s+[A-Z][\\w.’\'-]+){0,3}';
/* Those who govern the Union — the Prime Minister and his ministers — and
   then everybody who governs anywhere: a chief minister, a governor. The
   rule about ceremonies is for all of them. The rule about attacking an
   opponent is for the first only: a State's government taking on the Centre
   is a contest between two that govern, and that is news. */
const UNION = [
  '(?:India\\s+)?(?:PM|Prime Minister)(?:\\s+Narendra)?(?:\\s+Modi)?', 'Narendra Modi', 'Modi',
  'President(?:\\s+Droupadi)?\\s+Murmu', 'Vice[- ]President' + name,
  `(?:Union\\s+)?(?:${MINISTRIES.join('|')})\\s+Minister${name}`, 'Union\\s+Minister' + name, 'MoS' + name,
  // (…with the office or the initial a headline sets before the name: "EAM
  // Jaishankar", "S Jaishankar".)
  ...NAMES.map(n => '(?:(?:EAM|FM|HM|RM|Dr\\.?|Shri|[A-Z]\\.?)\\s+)?' + n.replace(/\s+/g, '\\s+')),
  '(?:the\\s+)?Centre',
];
const WHO_UNION = '(?:' + UNION.join('|') + ')';
const WHO = '(?:' + [...UNION, 'Minister' + name,
  `(?:[A-Z][\\w.]+\\s+){0,2}(?:CM|Chief Minister|Dy CM|Deputy CM|Deputy Chief Minister|Minister)${name}`,
  // (…with the place before the office, as a headline writes it: "J&K LG pays tributes…".)
  '(?:[A-Z][\\w.&]+\\s+){0,2}Governor' + name, '(?:[A-Z][\\w.&]+\\s+){0,2}(?:L-?G|Lt\\.? Governor|Lieutenant Governor)' + name,
  '(?:[A-Z][\\w.]+\\s+){0,2}(?:Govt|Government|govt|government)',
].join('|') + ')';

/* A ceremony: the thing done is that it was seen to be done. */
const CEREMONY = '(?:' + [
  '(?:to\\s+)?inaugurat(?:e|es|ed|ing)', 'flags?\\s+off', 'to\\s+flag\\s+off', 'lays?\\s+(?:the\\s+)?foundation', 'laid\\s+(?:the\\s+)?foundation',
  'to\\s+lay\\s+(?:the\\s+)?foundation', 'dedicat(?:es|ed)\\b.{0,40}\\bto\\s+(?:the\\s+)?nation', '(?:to\\s+)?unveil(?:s|ed)?',
  '(?:to\\s+)?launch(?:es|ed)?', 'rolls?\\s+out', 'releas(?:es|ed)\\s+(?:a\\s+|the\\s+)?(?:book|stamp|coin|commemorative|postal|logo|anthem|report card|vision document|coffee table)',
  'pays?\\s+(?:floral\\s+)?(?:tribute|tributes|homage|respects|obeisance)', 'paid\\s+(?:floral\\s+)?(?:tribute|tributes|homage|respects)',
  'greets?', 'extends?\\s+(?:greetings|wishes|best wishes)', 'wishes', 'congratulat(?:es|ed)', 'lauds?', 'hails?', 'prais(?:es|ed)', 'applauds?', 'thanks?',
  // A visit to be seen making: a temple, a shrine, a memorial.
  '(?:to\\s+)?(?:visits?|pray|prays)\\b[^,;:]{0,60}\\b(?:temple|shrine|mandir|math|mutt|gurdwara|dargah|ashram|memorial|samadhi|statue'
    // …or a stand at a show: "…Visits the Godrej Pavilion at India Biennale".
    + '|pavilion|stall|expo|exhibition|biennale|trade fair|book fair)', '(?:to\\s+)?pray',
  // Their own post: "PM Modi shares 'India 2026 Wrapped' post", "…joins the trend".
  '(?:shares?|posts?)\\b[^,;:]{0,50}\\b(?:post|video|photos?|pics?|pictures?|reel|message|[Ww]rapped)', 'joins?\\b[^,;:]{0,40}\\btrend',
  'felicitat(?:es|ed)', 'offers?\\s+prayers', 'performs?\\s+(?:puja|pooja|aarti|bhoomi)', 'takes?\\s+(?:a\\s+)?holy\\s+dip',
  '(?:to\\s+)?address(?:es|ed)?', 'attends?\\s+(?:the\\s+)?(?:\\w+\\s+){0,3}(?:ceremony|function|convocation|celebrations?|wedding|festival|event|gala|conclave)',
  'highlights?', 'showcases?', 'hands?\\s+over\\s+(?:appointment\\s+letters|keys|certificates)', 'distribut(?:es|ed)\\s+(?:appointment\\s+letters|certificates|laptops|cycles)',
  'holds?\\s+(?:a\\s+)?(?:mega\\s+)?road\\s?show', 'interacts?\\s+with',
  // A call paid, and words for what came of it: "Nitin Gadkari meets Nepal PM
  // Balendra Shah, reaffirms India's commitment to infrastructure
  // partnership" (2026-12-09). A meeting that signed, agreed or raised
  // something says so, and is news.
  '(?:meets?|met|calls\\s+on|called\\s+on)\\b[^;:]{0,70}\\b(?:reaffirms?|reiterates?|underlines?|underscores?|stresses|emphasi[sz]es|assures?)\\b[^;:]{0,40}\\b(?:commitment|support|ties|partnership|cooperation|friendship|resolve)',
].join('|') + ')';
/* …but not what a government sets going against something. */
const NOT_A_CEREMONY = /\blaunch(?:es|ed)?\s+(?:a\s+|an\s+|the\s+|fresh\s+|massive\s+|major\s+|joint\s+)*(?:probe|inquiry|enquiry|investigation|crackdown|operation|manhunt|search|drive against|offensive|strikes?|attack|rescue|evacuation|helpline)/i;

/* Only speech: that it was said is the whole of the news. */
// ("2 sides of same coin: EAM Jaishankar links India's rise to changing world
// order" was offered on 2026-12-09: an address at a university's summit.)
const SPEAKS = '(?:says|said|asserts?|reiterates?|credits|claims?|vows|assures?|urges?|appeals?|calls\\s+(?:for|on|upon)|asks|tells|reminds|invites?|'
  // ("links" only where it is the whole of the headline: "Amit Shah links
  // Naxal funding to urban networks, NIA files chargesheet" is an agency acting.)
  + 'links?\\b(?=[^,;:]*$)|describes?|outlines?|underlines?|underscores?|stresses|emphasi[sz]es|bats\\s+for|pitches\\s+for|'
  + 'takes?\\s+(?:a\\s+)?(?:\\w+\\s+)?(?:dig|jibe|swipe|potshot|aim))';
/* …or an attack on an opponent, from those who govern the Union. */
const ATTACKS = '(?:slams?|attacks?|targets?|hits\\s+out|hits\\s+back|lashes\\s+out|mocks?|blames?|accuses?|tears\\s+into|rips\\s+into|fact[- ]?checks?|rebuts?|counters?|debunks?)';
/* A ceremony somebody else has made an issue of is that issue's news:
   "PM Modi To Visit Madurai Temple Today, Opposition Questions Timing". */
const QUESTIONED = new RegExp('\\b(?:Opposition|Oppn|oppn|Congress|INDIA bloc|critics?|activists?|court|Court|SC|HC)\\b[^.]{0,40}\\b(?:question|slam|criticis|criticiz|object|protest|boycott|walk\\s?out|challeng)'
  + '|\\b(?:draws?|sparks?|triggers?|faces?|stirs?|invites?)\\s+(?:sharp\\s+|fresh\\s+)?(?:criticism|row|flak|backlash|outrage|protests?|controversy)\\b'
  + '|\\b(?:amid|despite)\\s+(?:protests?|boycott|opposition|backlash|outrage)\\b', 'i');

/* What affects people: with one of these in it, a speech is an announcement. */
const AFFECTS_PEOPLE = new RegExp('\\b(?:' + [
  'Bill', 'Act', 'Ordinance', 'ordinance', 'law', 'laws', 'rules?', 'policy', 'order(?:s|ed)?', 'bans?', 'banned', 'curbs?', 'lifts?', 'scraps?', 'repeals?', 'withdraws?',
  'announc(?:es|ed)', 'approves?', 'clears?', 'sanctions?', 'hikes?', 'cuts?', 'slash(?:es|ed)?', 'waives?', 'prices?', 'tax(?:es)?', 'GST', 'duty', 'fuel', 'petrol',
  'diesel', 'LPG', 'subsid\\w+', 'MSP', 'DA', 'pension', 'salary', 'wages?', 'jobs?', 'vacanc\\w+', 'recruit\\w+', 'exams?', 'NEET', 'JEE', 'UPSC', 'paper leak',
  'scholarships?', 'fees?', 'quota', 'reservation', 'census', 'delimitation', 'elections?', 'polls?', 'probe', 'inquiry', 'SIT', 'CBI', 'ED', 'arrest\\w*', 'raids?',
  'suspend\\w*', 'sack\\w*', 'resign\\w*', 'quits?', 'dead', 'deaths?', 'dies', 'killed', 'injured', 'violence', 'riots?', 'clash\\w*', 'curfew', 'shutdown',
  'ex[- ]gratia', 'compensation', 'relief', 'evacuat\\w+', 'floods?', 'cyclone', 'earthquake', 'landslide', 'ceasefire', 'war', 'strikes?', 'visa', 'deport\\w+',
  'crore', 'lakh', 'budget', 'deadline', 'holiday', 'lockdown',
].join('|') + ')\\b');

// "‘Vote theft here too’: PM Modi inaugurates…" — the words quoted first
// are his; the headline's subject is who comes after the colon. And a place
// or a label set before the subject: "In Bihar, PM Modi…", "Watch: …".
const OPENING = /^\s*(?:(?:Watch|WATCH|Video|LIVE|Live|In pics|In Pics|Photos)\s*[:|]\s*)?(?:[‘'"“](?:[^’'"”]|[’'](?=[A-Za-z])){2,90}[’'"”]\s*[:,]\s*)?(?:(?:In|At)\s+[A-Z][\w .'’-]{1,30},\s*|[A-Z0-9][\w .'’-]{1,40}:\s*)?/;
/* …and two or three of them together: "Rajnath Singh, Adityanath inaugurate
   military drone technology facility at IIT-Kanpur" was offered on
   2026-12-13 — the rule stopped at the comma between them. Only those who
   govern may be listed: "Rajnath Singh, families of the dead attend…" is
   not this. */
const TOGETHER = `${WHO}(?:\\s*(?:,|&|\\band\\b)\\s*${WHO}){0,3}`;
const SUBJECT_DOES = new RegExp(`^${TOGETHER}\\b[^,;:]{0,60}?\\b${CEREMONY}\\b`, 'i');
// "PM Modi In Madurai Today: Temple Visit, Roadshow, Public Meeting In Focus"
const SUBJECT_AT_EVENT = new RegExp(`^${WHO}\\b[^.]{0,70}\\b(?:road\\s?show|temple visit|public meeting|mega rally)\\b`, 'i');
/* …and a campaign rally of theirs: "Modi At Moga Rally: BJP-SAD Alliance's
   First Big Show Ahead Of Punjab 2027 Elections" was a BREAKING offer on
   2026-12-08 — a speech asking for votes, its three lines all his. */
const UNION_AT_RALLY = new RegExp(`^${WHO_UNION}\\b[^.]{0,45}\\b(?:rally|rallies|jan\\s?sabha|sabha)\\b`, 'i');
/* A ceremony at which something happened is that thing's news. */
const SOMETHING_HAPPENED = /\b(?:dead|deaths?|dies|died|killed|injured|hurt|stampede|blast|explosion|attack(?:ed)?|clash\w*|violence|collapse[sd]?|fire|accident|arrest\w*|detain\w*|lathi\w*|black flags?|heckl\w+|shoe|security breach|cancel\w*|called off|postpon\w*)\b/i;
// "PM Modi’s ‘2026 Wrapped’ features 7.9% GDP growth…"
const THEIR_OWN = new RegExp(`^${WHO}[’']s\\s+[‘'"“]?[\\w ]{2,40}[’'"”]?\\s+(?:features?|highlights?|showcases?|lists?)\\b`, 'i');
const SUBJECT_SPEAKS = new RegExp(`^${WHO}\\b[^,;:]{0,25}?\\b${SPEAKS}\\b`, 'i');
const UNION_ATTACKS = new RegExp(`^${WHO_UNION}\\b[^,;:]{0,25}?\\b${ATTACKS}\\b`, 'i');
/* A headline that is a sentence and then who said it — "…, says PM Modi",
   "…: Piyush Goyal" — is theirs when they govern the Union. A State's
   minister named after a fact ("Escaped tiger spotted…: Forest Minister")
   is that fact's source, and it stays. */
const SAID_BY = new RegExp(`(?:,|:|\\bsays|\\bsaid)\\s*${WHO_UNION}\\s*(?:(?:[Aa]t|[Ii]n|[Oo]n|[Dd]uring)\\s+[^,;:]{2,40}|(?:tells|asks|urges|reminds)\\s+[^,;:]{2,40})?$`);
const QUOTE_THEN_WHO = new RegExp(`^\\s*[‘'"“](?:[^’'"”]|[’'](?=[A-Za-z])){2,90}[’'"”]\\s*[:,]\\s*${WHO_UNION}\\b`);
/* What is said to a court or a House is on the record, and is news. */
const ON_THE_RECORD = /\b(?:tells?|told|informs?|informed|submits?|assures?)\s+(?:the\s+)?(?:SC|HC|Supreme Court|High Court|court|Court|NGT|tribunal|Parliament|Lok Sabha|Rajya Sabha|House|Assembly|panel)\b|\bin\s+(?:the\s+)?(?:SC|HC|Supreme Court|High Court|Parliament|Lok Sabha|Rajya Sabha)\b/;

/* One party's attack on another, whichever of them makes it. The rule above knew only those who govern the Union, and
   "‘Modi ji, why are you silent?’ Rahul Gandhi targets BJP as former Uttar Pradesh MLA seeks ‘reservation-free’ India" was a
   breaking story on 2026-12-25. The owner's rule is for both sides ("we dont speak for the rulinv party", and the opposition's
   talk is taken off too). Something that happened is still that thing's news: "…leaders attack Odisha govt over 42 hooch deaths"
   was, and so is a court asked or a complaint made. Measured on every story offered and posted to that day: that one, and no
   other. Pure. */
const PARTY = `(?:(?:Congress|BJP|TMC|AAP|SP|BSP|RJD|JDU|JD\\(U\\)|DMK|AIADMK|CPI\\(M\\)|CPM|Shiv Sena|NCP|AIMIM|BRS|TDP|YSRCP|JMM|SAD|Left|INDIA bloc|Opposition|Oppn)(?:['’]s)?(?:\\s+(?:chief|leader|president|MPs?|MLAs?|spokesperson|general secretary))?(?:\\s+[A-Z][\\w.]+){0,3}|(?:Rahul|Priyanka|Sonia)(?:\\s+Gandhi)?(?:\\s+Vadra)?|(?:Mallikarjun\\s+)?Kharge|Jairam Ramesh|Pawan Khera|(?:Shashi )?Tharoor|KC Venugopal|(?:Akhilesh|Tejashwi)(?:\\s+Yadav)?|(?:Mamata|Abhishek)\\s+Banerjee|Mamata|(?:Arvind\\s+)?Kejriwal|Atishi|(?:Asaduddin\\s+)?Owaisi|Mayawati|(?:Uddhav|Aaditya|Raj)\\s+Thackeray|(?:Sharad\\s+)?Pawar|Supriya Sule|(?:MK\\s+|M\\s?K\\s+)?Stalin|Udhayanidhi|(?:KT Rama Rao|KTR|KCR)|Revanth Reddy|Siddaramaiah|DK Shivakumar|(?:Suvendu\\s+)?Adhikari|(?:Sanjay\\s+)?Raut|(?:Sukhbir\\s+)?Badal|Bhagwant Mann)`;
const PARTY_ATTACKS = new RegExp(`^${PARTY}\\b[^;:]{0,40}?\\b(?:slams?|attacks?|targets?|hits\\s+out|hits\\s+back|lashes\\s+out|mocks?|blames?|accuses?|tears\\s+into|rips\\s+into|corners?|takes?\\s+(?:a\\s+)?(?:\\w+\\s+)?(?:dig|jibe|swipe|potshot|aim)|calls\\s+out|dares?|taunts?|trains\\s+guns)\\b[^;:]{0,45}?\\b(?:BJP|Congress|Centre|Union (?:government|govt)|(?:Modi|state|central|NDA|TMC|AAP|DMK|Yogi)\\s+(?:government|govt)|govt|government|PM|Modi|Amit Shah|Shah|RSS|TMC|AAP|SP|RJD|DMK|NDA|INDIA bloc|Opposition|CM|Chief Minister|Rahul|Gandhi|Kejriwal|Mamata|Yogi|EC|Election Commission|rivals?|JDU|Nitish)\\b`);
/* Or on a judge, by name or not: "Judges turning into politicians not good for country: DMK leader slams HC judge" was a breaking story on
   2026-12-27, let by as a thing said to a court. What a court decides is news; what a party thinks of the judge is its talk. */
const PARTY_ON_A_JUDGE = new RegExp(`^${PARTY}\\b[^;:]{0,40}?\\b(?:slams?|attacks?|targets?|hits\\s+out\\s+at|lashes\\s+out\\s+at|mocks?|blames?|tears\\s+into|rips\\s+into|criticises|criticizes|calls\\s+out|takes\\s+(?:a\\s+)?(?:dig|jibe|swipe|potshot|aim)\\s+at)\\b[^;:]{0,45}?\\b(?:[Jj]udges?|Justice|CJI|[Jj]udiciary)\\b`);
const QUOTED_FIRST = /^\s*[‘'"“](?:[^’'"”]|[’'](?=[A-Za-z])){2,90}[’'"”]\s*[:,]?\s*/;
const COURT_OR_COMPLAINT = /\b(?:Supreme Court|High Court|SC|HC|FIR|complaint|petition)\b/;
export function isPartyAttack(title) {
  const t = String(title || '').trim();
  if ([t, t.replace(OPENING, ''), t.replace(QUOTED_FIRST, ''), t.slice(t.indexOf(':') + 1).trim()].some(o => PARTY_ON_A_JUDGE.test(o))) return true;
  return [t, t.replace(OPENING, ''), t.replace(QUOTED_FIRST, '')].some(o => PARTY_ATTACKS.test(o)) && !SOMETHING_HAPPENED.test(t.replace(/\battack(?:s|ed)?\b/gi, '')) && !COURT_OR_COMPLAINT.test(t);
}

/* A party's list of who stands for it: its own business, and a notice for it when printed whole. "Punjab Election 2027: Full List Of
   Congress Candidates And Their Constituencies" was a breaking story on 2026-12-25. What such a list set off — a leader who quits over
   it, a protest, somebody on it charged with a crime — is that thing's news. Measured on every story offered and posted to that day:
   that one, and no other. Pure. */
const PARTY_NAMED = /\b(?:Congress|BJP|TMC|AAP|SP|BSP|RJD|JD\(U\)|JDU|DMK|AIADMK|CPI\(M\)|CPM|Shiv Sena|NCP|AIMIM|BRS|TDP|YSRCP|JMM|SAD|Akali Dal|TVK|Jan Suraaj)\b/;
const LIST_OF_THEIRS = /\b(?:first|second|third|fourth|fifth|final|full|complete|\d+(?:st|nd|rd|th))\s+list\b|\blist of (?:\d+ )?(?:its )?(?:candidates|nominees|star campaigners)|\bcandidates?[’']? list\b|\bnames? \d+ candidates|\bstar campaigners\b/i;
const CAME_OF_THE_LIST = /\b(?:denied|quits?|resign\w*|protest\w*|criminal|murder|rape|accused|booked|arrest\w*|dead|dies|killed|court|HC|SC|riot|ticket row|suicide)\b/i;
export const isPartyList = title => PARTY_NAMED.test(String(title || '')) && LIST_OF_THEIRS.test(String(title || '')) && !CAME_OF_THE_LIST.test(String(title || ''));

// Another country's government is not this rule's: lib/sections.mjs knows
// what names abroad and what names home, and is handed in so that this file
// imports nothing. A headline that names both is India's.
/* …and the Union's own on a trip abroad: the trip itself as the headline —
   "PM Modi in Canada: ‘We Dream, We Deliver’ as India-Canada Relationship
   Gains Momentum", "Modi’s Canada visit marks new chapter in ties as
   countries seek trade deal", "PM Modi’s Canada Visit: $70 Billion Trade
   Ambition, Energy Security & AI In Focus" (2026-12-11/12, each with two
   newsrooms behind it, the last withdrawn by hand). Measured on 2,024
   headlines offered or posted: these three and "PM Modi's Canada Visit:
   Can India Reset Ties And Unlock $70 Billion Trade?", and nothing else.
   What came of
   a trip is not its publicity: a pact signed, something that affects
   people, somebody questioning it, something that happened. Only abroad:
   a visit at home is a temple visit or a rally, which the rules above
   already know, and "PM Modi’s Tirupparankundram visit … draws criticism"
   is about the criticism. */
const UNION_ABROAD = new RegExp(`^${WHO_UNION}(?:[’']s)?\\s+(?:(?:[A-Z][\\w-]+\\s+){1,2}(?:[Vv]isit|[Tt]rip|[Tt]our)\\b`
  + `|(?:visit|trip|tour)\\s+to\\b|(?:in|arrives\\s+in|lands\\s+in|reaches)\\s+[A-Z][\\w-]+(?:\\s+[A-Z][\\w-]+)?\\s*[:,–—]`
  + `|(?:kicks\\s+off|begins|starts|embarks\\s+on)\\b[^.]{0,30}\\b(?:visit|trip|tour)\\b)`);
const CAME_OF_IT = /\b(?:sign(?:s|ed)?|ink(?:s|ed)?|seal(?:s|ed)?|clinch(?:es|ed)?|criticis\w*|criticiz\w*|row|protest\w*|boycott\w*|black flags?)\b/i;
/* …and a remembrance: those who govern laying flowers. "Vice-President,
   Lok Sabha Speaker, Union Ministers offer floral tributes to victims of
   2001 Parliament attack" was offered on 2026-12-13 with three newsrooms
   behind it — the list of who governs ran past the comma the rule above
   stops at, "offer" was not "pay", and the attack it remembered, 25 years
   old, was read as something happening. A tribute is a ceremony whatever it
   remembers: what happened is in the past, and the news, if any, is
   elsewhere. */
const REMEMBRANCE = new RegExp(`^${WHO}\\b[^;:]{0,90}?\\b(?:pays?|paid|offers?|offered|lays?|laid)\\s+(?:a\\s+)?(?:floral\\s+)?(?:tributes?|homage|wreaths?|respects)\\b`, 'i');
export function isPublicity(title, { abroad = () => false, home = () => false } = {}) {
  const t = String(title || '').trim();
  if (isPartyAttack(t) || isPartyList(t)) return true;
  if (t && !(abroad(t) && !home(t)) && [t, t.replace(OPENING, '')].some(o => REMEMBRANCE.test(o)) && !QUESTIONED.test(t)) return true;
  if (t && abroad(t) && [t, t.replace(OPENING, '')].some(o => UNION_ABROAD.test(o)))
    return !CAME_OF_IT.test(t) && !AFFECTS_PEOPLE.test(t) && !QUESTIONED.test(t) && !SOMETHING_HAPPENED.test(t);
  if (!t || (abroad(t) && !home(t))) return false;
  // The headline as written, and without what is set before its subject:
  // either may open on the one who governs.
  const openings = [t, t.replace(OPENING, '')];
  const any = re => openings.some(o => re.test(o));
  const ceremony = (any(SUBJECT_DOES) && !NOT_A_CEREMONY.test(t)) || any(SUBJECT_AT_EVENT) || any(THEIR_OWN) || any(UNION_AT_RALLY);
  if (ceremony) return !QUESTIONED.test(t) && !SOMETHING_HAPPENED.test(t);
  // Speech: theirs, and nothing in the headline that changes anybody's day.
  const theirs = any(SUBJECT_SPEAKS) || any(UNION_ATTACKS) || SAID_BY.test(t) || QUOTE_THEN_WHO.test(t);
  // ("the world order" is not an order anybody gave.)
  const said = t.replace(/\b(?:world|global|international|rules[- ]based|new|old)\s+order\b/gi, '');
  // A Union minister's own words set before his name are his voice, whatever
  // fact follows them: only words in the quote itself make it an announcement.
  const quote = QUOTE_THEN_WHO.test(t) ? (t.match(/^\s*[‘'"“]((?:[^’'"”]|[’'](?=[A-Za-z])){2,90})[’'"”]/) || [])[1] || '' : null;
  const rhetoric = quote !== null && !AFFECTS_PEOPLE.test(quote);
  return ((theirs && !AFFECTS_PEOPLE.test(said)) || rhetoric) && !QUESTIONED.test(t) && !ON_THE_RECORD.test(t);
}
