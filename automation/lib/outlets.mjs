/* Who actually reported a story.
 *
 * Everything on this channel rests on one number: how many independent outlets
 * carried a story. It is the corroboration check, it is printed on the card,
 * and it is the reader's reason to believe a headline from an account that
 * does no reporting of its own. So it has to be honest, and it was not.
 *
 * Real source lists from live runs:
 *
 *   5 sources  Economic Times · The Times of India · NDTV · Deccan Herald · Times of India
 *   2 sources  BBC News · BBC
 *   6 sources  Economic Times · Mint · Moneycontrol.com · Livemint · Yahoo Finance · Univest
 *
 * The same outlet under two spellings counted twice. Two mastheads owned by
 * one newsroom counted twice. Sites that republish other people's copy counted
 * as though they had confirmed anything. Three things are therefore folded
 * together here: spellings, ownership, and republishers.
 */

/* Spelling variants and group ownership, folded to one key per newsroom.
   Deliberately conservative: where two titles share a newsroom, they are one
   source, because one newsroom making one mistake is one mistake. */
const ALIASES = {
  // Bennett, Coleman & Co
  'times of india': 'times group', 'toi': 'times group',
  'economic times': 'times group', 'et now': 'times group',
  'etmarkets': 'times group', 'et': 'times group',
  // HT Media
  'mint': 'ht media', 'livemint': 'ht media', 'hindustan times': 'ht media',
  // Network18
  'moneycontrol': 'network18', 'news18': 'network18', 'cnn news18': 'network18',
  'firstpost': 'network18', 'cnbctv18': 'network18', 'cnbc tv18': 'network18',
  // Prasar Bharati, the state broadcaster: one newsroom, several outlets
  'news on air': 'prasar bharati', 'newsonair': 'prasar bharati',
  'dd india': 'prasar bharati', 'dd': 'prasar bharati',
  'all india radio': 'prasar bharati', 'air': 'prasar bharati',
  // The rest, spelling only
  'bbc': 'bbc', 'bbc sport': 'bbc', 'ndtv': 'ndtv', 'ndtv profit': 'ndtv', 'ndtv sports': 'ndtv',
  'espn cricinfo': 'espncricinfo', 'cricinfo': 'espncricinfo', 'espn': 'espncricinfo',
  // …and its Indian front page, which carries the same report under the
  // same headline: "ESPNcricinfo" and "ESPN India" were two newsrooms.
  'espn india': 'espncricinfo', 'espn in': 'espncricinfo',
  'hindu': 'the hindu', 'thehindu': 'the hindu',
  'indian express': 'indian express', 'financial express': 'indian express',
  'wsj': 'wall street journal', 'ft': 'financial times',
  'ap': 'associated press', 'pti': 'press trust of india',
  // Spellings that were landing outside the register and so counted as an
  // outlet nobody can identify. Deutsche Welle is in the register; "DW.com"
  // canonicalises to "dw" and never reached it.
  'dw': 'deutsche welle', 'afp': 'agence france presse',
  'nyt': 'new york times', 'ny times': 'new york times',
  'wapo': 'washington post', 'ians': 'indo asian news service',
  'cnbc tv': 'cnbc', 'aljazeera': 'al jazeera',
  /* "The Wire" loses its article on the way in and arrived here as "wire",
     which matched nothing: a reader-funded outlet that is in the register
     was being reported as one whose owner nobody knows. */
  'wire': 'the wire', 'wire in': 'the wire', 'thewire': 'the wire',
  'al jazeera english': 'al jazeera',
  // More mastheads of groups already here
  'times now': 'times group', 'mirror now': 'times group', 'navbharat times': 'times group',
  'aaj tak': 'india today', 'business today': 'india today', 'india today tv': 'india today',
  'zee news': 'zee', 'wion': 'zee', 'dna india': 'zee', 'dna': 'zee',
  'forbes india': 'network18', 'cnn news 18': 'network18',
  'hindu businessline': 'the hindu', 'businessline': 'the hindu', 'frontline': 'the hindu',
  'thehindubusinessline': 'the hindu',
  'abp live': 'abp', 'abp news': 'abp',
  'week': 'the week', 'onmanorama': 'the week', 'manorama': 'the week',
  'print': 'theprint', 'news minute': 'the news minute', 'thenewsminute': 'the news minute',
  'quint': 'the quint', 'thequint': 'the quint',
  'tribune': 'the tribune', 'tribune india': 'the tribune', 'tribuneindia': 'the tribune',
  // Read directly since 2026-12-11 (docs/ARCHITECTURE.md item 25).
  // "Alt News" loses its " news" on the way in and would be "alt".
  'alt': 'alt news', 'altnews': 'alt news',
  'mongabay': 'mongabay india', 'india mongabay': 'mongabay india',
  'scroll in': 'scroll', 'livelaw in': 'livelaw', 'barandbench': 'bar and bench', 'bar bench': 'bar and bench',
  'newindianexpress': 'new indian express',
  'republic world': 'republic', 'republic tv': 'republic',
  'jagran english': 'jagran', 'english jagran': 'jagran', 'dainik jagran': 'jagran',
  'pti': 'press trust of india', 'ptinews': 'press trust of india',
  // International
  'france24': 'france 24', 'channel newsasia': 'cna', 'channel news asia': 'cna',
  'channelnewsasia': 'cna', 'scmp': 'south china morning post',
  'straits times': 'straits times', 'straitstimes': 'straits times',
  'sky': 'sky news', 'nbc': 'nbc news', 'abc': 'abc news', 'cbs': 'cbs news', 'fox': 'fox',
  'fox business': 'fox', 'voa': 'voice of america', 'voanews': 'voice of america',
  'rferl': 'radio free europe', 'radio free europe radio liberty': 'radio free europe',
  'nikkei': 'nikkei asia', 'kyodo': 'kyodo news', 'japantimes': 'japan times',
  'dawn com': 'dawn', 'geo tv': 'geo', 'tribune com pk': 'express tribune',
  'hkfp': 'hong kong free press', 'smh': 'sydney morning herald',
  'cgtn': 'cgtn', 'xinhuanet': 'xinhua', 'rt com': 'rt', 'aa': 'anadolu',
  'anadolu agency': 'anadolu', 'anadolu ajansi': 'anadolu', 'trt': 'trt world',
};

/* ── Who owns the newsroom ─────────────────────────────────────
 *
 * Counting newsrooms was the first half. The second half is that three Indian
 * mastheads owned by three conglomerates, all of them with large businesses
 * the government regulates, are not three independent checks on a story in the
 * way Reuters, the Associated Press and a trust-owned paper are. Ownership is
 * a fact about a source, and the reader is entitled to it.
 *
 * `funding` is the part that actually matters for independence:
 *   conglomerate  owned inside a large commercial group with other interests
 *   commercial    a media company, listed or private, media is the business
 *   trust         a trust or foundation holds it, structurally insulated
 *   cooperative   owned by its members, who are other newsrooms
 *   state         funded by a government, at whatever arm's length
 *   reader        subscriptions and donations, no large owner
 *
 * None of these labels is a verdict. A state broadcaster can be excellent and
 * a reader-funded site can be careless. They are stated so the reader can
 * weigh a story carried by one kind of outlet only.
 *
 * Sourced from company filings and Reporters Without Borders' India country
 * profile. Ownership moves — this register needs checking, not trusting.
 */
export const OWNERS = {
  // ── India ──
  'times group':      { owner: 'Bennett, Coleman & Co',      funding: 'conglomerate', country: 'IN' },
  'ht media':         { owner: 'HT Media / KK Birla family', funding: 'conglomerate', country: 'IN' },
  'network18':        { owner: 'Reliance Industries',        funding: 'conglomerate', country: 'IN' },
  'ndtv':             { owner: 'Adani Group',                funding: 'conglomerate', country: 'IN' },
  'zee':              { owner: 'Essel Group',                funding: 'conglomerate', country: 'IN' },
  'india today':      { owner: 'Living Media',               funding: 'commercial',   country: 'IN' },
  'the hindu':        { owner: 'The Hindu Group (family-held)', funding: 'commercial', country: 'IN' },
  'indian express':   { owner: 'Indian Express Group',       funding: 'commercial',   country: 'IN' },
  'deccan herald':    { owner: 'Printers (Mysore)',          funding: 'commercial',   country: 'IN' },
  'telegraph india':  { owner: 'ABP Group',                  funding: 'commercial',   country: 'IN' },
  'business standard':{ owner: 'Business Standard Pvt Ltd',  funding: 'commercial',   country: 'IN' },
  'prasar bharati':   { owner: 'Government of India',        funding: 'state',        country: 'IN' },
  'press trust of india': { owner: 'PTI (newspaper cooperative)', funding: 'cooperative', country: 'IN' },
  'ani':              { owner: 'ANI Media Pvt Ltd',          funding: 'commercial',   country: 'IN' },
  'the wire':         { owner: 'Foundation for Independent Journalism', funding: 'reader', country: 'IN' },
  'scroll':           { owner: 'Scroll Media',               funding: 'reader',       country: 'IN' },
  'newslaundry':      { owner: 'Newslaundry Media',          funding: 'reader',       country: 'IN' },
  'theprint':         { owner: 'Printline Media',            funding: 'commercial',   country: 'IN' },
  'the news minute':  { owner: 'Spunklane Media',            funding: 'commercial',   country: 'IN' },
  'the quint':        { owner: 'Quint Digital',              funding: 'commercial',   country: 'IN' },
  'new indian express': { owner: 'Express Publications (Madurai)', funding: 'commercial', country: 'IN' },
  'the tribune':      { owner: 'The Tribune Trust',          funding: 'trust',        country: 'IN' },
  'abp':              { owner: 'ABP Group',                  funding: 'commercial',   country: 'IN' },
  'the week':         { owner: 'Malayala Manorama Co',       funding: 'commercial',   country: 'IN' },
  'mathrubhumi':      { owner: 'Mathrubhumi Printing & Publishing', funding: 'commercial', country: 'IN' },
  'outlook india':    { owner: 'Rajan Raheja Group',         funding: 'conglomerate', country: 'IN' },
  'republic':         { owner: 'Republic Media Network',     funding: 'commercial',   country: 'IN' },
  'india tv':         { owner: 'Independent News Service',   funding: 'commercial',   country: 'IN' },
  'jagran':           { owner: 'Jagran Prakashan',           funding: 'commercial',   country: 'IN' },
  'dainik bhaskar':   { owner: 'DB Corp',                    funding: 'commercial',   country: 'IN' },
  'lokmat':           { owner: 'Lokmat Media',               funding: 'commercial',   country: 'IN' },
  'opindia':          { owner: 'Aadhyaasi Media',            funding: 'commercial',   country: 'IN' },
  'swarajya':         { owner: 'Kovai Media',                funding: 'commercial',   country: 'IN' },
  'livelaw':          { owner: 'LiveLaw Media',              funding: 'commercial',   country: 'IN' },
  'bar and bench':    { owner: 'Bar & Bench',                funding: 'commercial',   country: 'IN' },
  'alt news':         { owner: 'Pravda Media Foundation',    funding: 'reader',       country: 'IN' },
  'mongabay india':   { owner: 'Mongabay (non-profit)',      funding: 'reader',       country: 'IN' },
  // The agency a great many Indian mastheads take their copy from changed
  // hands: it is inside a conglomerate now, not beside one.
  'indo asian news service': { owner: 'Adani Group',         funding: 'conglomerate', country: 'IN' },

  // ── International ──
  'reuters':          { owner: 'Thomson Reuters (Trust Principles)', funding: 'trust', country: 'GB' },
  'associated press': { owner: 'AP (member cooperative)',    funding: 'cooperative',  country: 'US' },
  'agence france presse': { owner: 'AFP',                    funding: 'cooperative',  country: 'FR' },
  'bbc':              { owner: 'BBC (licence fee)',          funding: 'state',        country: 'GB' },
  'espncricinfo':     { owner: 'The Walt Disney Company (ESPN)', funding: 'conglomerate', country: 'US' },
  'al jazeera':       { owner: 'Government of Qatar',        funding: 'state',        country: 'QA' },
  'deutsche welle':   { owner: 'Government of Germany',      funding: 'state',        country: 'DE' },
  'guardian':         { owner: 'Scott Trust',                funding: 'trust',        country: 'GB' },
  'the guardian':     { owner: 'Scott Trust',                funding: 'trust',        country: 'GB' },
  'financial times':  { owner: 'Nikkei',                     funding: 'commercial',   country: 'GB' },
  'wall street journal': { owner: 'News Corp',               funding: 'conglomerate', country: 'US' },
  'new york times':   { owner: 'New York Times Company',     funding: 'commercial',   country: 'US' },
  'bloomberg':        { owner: 'Bloomberg LP',               funding: 'conglomerate', country: 'US' },
  'cnbc':             { owner: 'Comcast / NBCUniversal',     funding: 'conglomerate', country: 'US' },
  'cnn':              { owner: 'Warner Bros. Discovery',     funding: 'conglomerate', country: 'US' },
  'washington post':  { owner: 'Jeff Bezos (Nash Holdings)', funding: 'commercial',   country: 'US' },
  'npr':              { owner: 'NPR (non-profit, member stations)', funding: 'reader', country: 'US' },
  'pbs':              { owner: 'PBS (non-profit, member stations)', funding: 'reader', country: 'US' },
  'nbc news':         { owner: 'Comcast / NBCUniversal',     funding: 'conglomerate', country: 'US' },
  'abc news':         { owner: 'The Walt Disney Company',    funding: 'conglomerate', country: 'US' },
  'cbs news':         { owner: 'Paramount Skydance',         funding: 'conglomerate', country: 'US' },
  'fox':              { owner: 'Fox Corporation',            funding: 'conglomerate', country: 'US' },
  'politico':         { owner: 'Axel Springer',              funding: 'commercial',   country: 'US' },
  'los angeles times':{ owner: 'Patrick Soon-Shiong',        funding: 'commercial',   country: 'US' },
  'voice of america': { owner: 'Government of the United States', funding: 'state',   country: 'US' },
  'radio free europe':{ owner: 'Government of the United States', funding: 'state',   country: 'US' },
  'sky news':         { owner: 'Comcast (Sky Group)',        funding: 'conglomerate', country: 'GB' },
  'economist':        { owner: 'The Economist Group',        funding: 'commercial',   country: 'GB' },
  'france 24':        { owner: 'Government of France (France Médias Monde)', funding: 'state', country: 'FR' },
  'cbc':              { owner: 'Government of Canada (Crown corporation)', funding: 'state', country: 'CA' },
  'globe and mail':   { owner: 'The Woodbridge Company',     funding: 'commercial',   country: 'CA' },
  'sydney morning herald': { owner: 'Nine Entertainment',    funding: 'conglomerate', country: 'AU' },
  'cna':              { owner: 'Mediacorp (Temasek, Singapore state investor)', funding: 'state', country: 'SG' },
  'straits times':    { owner: 'SPH Media Trust (government-funded)', funding: 'state', country: 'SG' },
  'south china morning post': { owner: 'Alibaba Group',      funding: 'conglomerate', country: 'HK' },
  'hong kong free press': { owner: 'Hong Kong Free Press (non-profit)', funding: 'reader', country: 'HK' },
  'japan times':      { owner: 'News2u Holdings',            funding: 'commercial',   country: 'JP' },
  'nikkei asia':      { owner: 'Nikkei',                     funding: 'commercial',   country: 'JP' },
  'kyodo news':       { owner: 'Kyodo (newspaper cooperative)', funding: 'cooperative', country: 'JP' },
  'dawn':             { owner: 'Pakistan Herald Publications', funding: 'commercial', country: 'PK' },
  'geo':              { owner: 'Jang Media Group',           funding: 'commercial',   country: 'PK' },
  'express tribune':  { owner: 'Lakson Group',               funding: 'conglomerate', country: 'PK' },
  'kathmandu post':   { owner: 'Kantipur Media Group',       funding: 'commercial',   country: 'NP' },
  'kyiv independent': { owner: 'Kyiv Independent (reader-funded)', funding: 'reader', country: 'UA' },
  // State-controlled, which is a different thing from state-funded: these
  // answer to the government they report on.
  'xinhua':           { owner: 'Government of China',        funding: 'state',        country: 'CN' },
  'global times':     { owner: 'Government of China (People’s Daily)', funding: 'state', country: 'CN' },
  'cgtn':             { owner: 'Government of China',        funding: 'state',        country: 'CN' },
  'rt':               { owner: 'Government of Russia',       funding: 'state',        country: 'RU' },
  'tass':             { owner: 'Government of Russia',       funding: 'state',        country: 'RU' },
  'anadolu':          { owner: 'Government of Türkiye',      funding: 'state',        country: 'TR' },
  'trt world':        { owner: 'Government of Türkiye',      funding: 'state',        country: 'TR' },
};

const UNKNOWN_OWNER = { owner: null, funding: 'unknown', country: null };

export function ownerOf(name) {
  return OWNERS[canonicalSource(name)] || UNKNOWN_OWNER;
}

/* Sites that carry other outlets' copy rather than reporting, and wires that
   print whatever was paid for. A story appearing on all of them is one story
   that syndicated well, not a story several newsrooms stood behind. They are
   still named in the attribution — they did carry it — but they do not count
   as corroboration. */
const NOT_NEWSROOMS = [
  'yahoo finance', 'yahoo', 'msn', 'google news', 'news break', 'newsbreak',
  'sarkaritel', 'univest', 'investing', 'tradingview', 'stocktwits',
  'daijiworld', 'devdiscourse', 'latestly', 'zee business', 'bing news',
  'marketscreener', 'simply wall st', 'insider monkey', 'aol',
  'prnewswire', 'pr newswire', 'businesswire', 'business wire',
  'globenewswire', 'globe newswire', 'accesswire', 'einpresswire', 'prweb',
  // Platforms. "India's festive ecommerce season is off to a strong start"
  // was corroborated by "NDTV · Instagram" — a post is not a newsroom, and
  // whoever wrote it is the subject, not a second check on the story.
  'instagram', 'facebook', 'x', 'twitter', 'youtube', 'reddit', 'tiktok',
  'threads', 'linkedin', 'telegram', 'whatsapp', 'medium', 'substack',
  // The subject's own office. "PM to inaugurate The India Biennale'26" was
  // on offer with two newsrooms behind it: the Prime Minister's website and
  // the state broadcaster. An announcement is not corroborated by whoever
  // made it.
  'pm india', 'pmindia', 'pmo india', 'pib', 'press information bureau', 'mygov', 'narendra modi',
  // Coaching and study-notes sites, which rewrite the news as revision
  // material and are not reporting it.
  'vajiram & ravi', 'vajiram and ravi', 'vajiram ravi', 'drishti ias', 'insights ias', 'insightsias', 'vision ias',
  'studyiq', 'testbook', 'adda247', 'byjus', "byju's", 'unacademy', 'jagran josh', 'gktoday', 'affairscloud',
  /* Sites that print the wires' reports under the wires' headlines, apps
     that shorten other people's, a shop for magazines, and supporters'
     blogs. "Gabriel equaliser earns Arsenal derby draw at Tottenham" had
     two newsrooms: a newspaper, and "Pain in the Arsenal". */
  'u.s. news & world report', 'us news & world report', 'usnews', 'inshorts', 'dailyhunt', 'magzter', 'flipboard', 'smartnews',
  'pain in the arsenal', 'bavarian football works', 'cartilage free captain', 'the busby babe', 'we ain\'t got no history',
];

/* Strip a masthead down to something comparable: "The Times of India",
   "Times of India" and "timesofindia.com" all have to land on one key. */
export function canonicalSource(name) {
  let s = String(name || '').toLowerCase().trim()
    .replace(/\.(com|in|co\.in|co\.uk|org|net|news)\b.*$/, '')
    .replace(/^the\s+/, '')
    .replace(/\s+news$/, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return '';
  // One group under many addresses: bfsi.economictimes.indiatimes.com was
  // counted beside the Economic Times as another newsroom.
  if (/indiatimes|economictimes|timesofindia/.test(s.replace(/\s+/g, ''))) return 'times group';
  // …and under the names it gives its trade pages: "ETHRWorld.com" beside
  // "bfsi.economictimes.indiatimes.com" was two newsrooms on 2026-12-09, and
  // "ET Government" a second one beside The Hindu.
  if (/^et ?(?:hr|bfsi|energy|auto|telecom|retail|health|realty|travel|legal|hospitality|cio|ciso|cfo|infra|government|brandequity|brand equity|edge|pharma|education|manufacturing|b2b)[a-z ]*$/.test(s)) return 'times group';
  return ALIASES[s] || s;
}

/* Held in canonical form, which is the whole point: canonicalSource strips a
   trailing " news", so "Google News" became "google" and never matched the
   entry spelled "google news". Google News was being counted as an
   independent newsroom standing behind stories — silently inflating the one
   number this channel is built on. Canonicalising the list fixes it for
   "Bing News" too, and for whatever is added later in whichever spelling.
   Built after canonicalSource is declared, because it calls it. */
const REPUBLISHERS = new Set(NOT_NEWSROOMS.map(canonicalSource));

export function isRepublisher(name) {
  const key = canonicalSource(name);
  if (REPUBLISHERS.has(key)) return true;
  // A company's blog reporting on that company is not a second newsroom
  // agreeing — it is the subject speaking. blog.google was corroborating a
  // story about a Google report.
  if (/^blog\b/.test(key) || /\bnewsroom$/.test(key)) return true;
  // Nor a ministry by its name: "Ministry of External Affairs" was the
  // third newsroom behind a breaking story about that ministry's statement.
  if (/^(?:ministry|department|government|office|embassy|high commission|consulate|secretariat) of\b/.test(key)
      || /\b(?:ministry|secretariat|commission of india|government of india)$/.test(key)) return true;
  /* Nor is a government's own website. "www.pib.gov.in" stood behind a
     ministry's announcement as its second newsroom: the list above had the
     Press Information Bureau by its name, and an aggregator gives it by its
     address. Any address under gov.in, nic.in, .gov or .gov.uk is the
     subject speaking. */
  return /(^|[.\s])(?:gov|nic)\.in$|(^|\.)gov(?:\.[a-z]{2})?$/.test(String(name || '').toLowerCase().trim().replace(/\/.*$/, ''));
}

/* The corroboration figure: how many independent newsrooms carried this.
   Returns the republishers separately rather than hiding them — they belong
   in the attribution, just not in the count. */
export function independentSources(names = []) {
  const reporting = new Map();      // canonical key -> name as first seen
  const carried = [];

  for (const name of names) {
    if (!name) continue;
    const key = canonicalSource(name);
    if (!key) continue;
    // Through isRepublisher, not the set directly: the set cannot know about
    // a corporate blog or a company newsroom, and asking the set was how
    // blog.google came to corroborate a story about a Google report.
    if (isRepublisher(name)) { if (!carried.includes(name)) carried.push(name); continue; }
    if (!reporting.has(key)) reporting.set(key, name);
  }

  const profiles = [...reporting.keys()].map(k => ({ key: k, ...(OWNERS[k] || UNKNOWN_OWNER) }));
  // Distinct owners, not distinct mastheads. Three Indian conglomerates are
  // three owners; three titles belonging to one of them is one.
  const owners = new Set(profiles.map(p => p.owner).filter(Boolean));
  const countries = new Set(profiles.map(p => p.country).filter(Boolean));
  const fundings = new Set(profiles.map(p => p.funding).filter(f => f && f !== 'unknown'));

  return {
    count: reporting.size,
    names: [...reporting.values()],     // one name per newsroom, as written
    republishers: carried,
    // How many of them this channel can actually identify. "2 newsrooms"
    // where neither is in the register means two sites nobody has heard of
    // agreeing with each other, which is not corroboration — it is how a
    // university comms page and an organisation writing about its own
    // officer came to carry a HEALTH story between them.
    known: profiles.filter(p => p.owner).length,
    // ── Ownership, as a fact about the sources rather than a verdict ──
    owners: [...owners],
    ownerCount: owners.size,
    countries: [...countries],
    fundings: [...fundings],
    unknownOwners: profiles.filter(p => !p.owner).length,
  };
}

/* Is the corroboration all of one kind?
 *
 * Three mastheads owned by three conglomerates in one country, every one of
 * them with large businesses that government regulates, is not the same check
 * on a story as Reuters, the Associated Press and a trust-owned paper. This
 * does not say the story is wrong — it says what the agreement is worth, and
 * it belongs in front of whoever is approving the post.
 *
 * Says nothing at all when only one or two outlets carry a story: that is
 * already flagged as thin corroboration, and two more warnings about the same
 * two outlets is noise.
 */
export function concentrationWarnings(sources = []) {
  const s = independentSources(sources);
  const out = [];
  if (s.count < 2) return out;             // thin corroboration is flagged already

  const known = s.count - s.unknownOwners;

  if (known >= 2 && s.ownerCount === 1)
    out.push(`All ${known} outlets carrying this share one owner (${s.owners[0]}).`);

  if (known >= 3 && s.countries.length === 1 && s.fundings.length === 1
      && s.fundings[0] === 'conglomerate')
    out.push(`Every outlet carrying this is a ${s.countries[0]} conglomerate-owned newsroom —`
      + ` no wire service, trust-owned or reader-funded outlet has it.`);

  // Two governments' broadcasters agreeing is corroboration; one government's
  // outlets agreeing with themselves is not.
  if (known >= 2 && s.fundings.length === 1 && s.fundings[0] === 'state'
      && s.countries.length === 1)
    out.push(`Only ${s.countries[0]} state-funded outlets are carrying this`
      + ` (${s.names.join(', ')}).`);

  if (s.count >= 3 && s.unknownOwners === s.count)
    out.push(`No ownership is recorded for any outlet carrying this —`
      + ` the corroboration cannot be checked for independence.`);

  return out;
}
