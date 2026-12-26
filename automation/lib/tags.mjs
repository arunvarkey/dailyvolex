/* A post's hashtags: the story's own names and places, not the same four on
 * every post.
 *
 * Every post carried "#dailyvolex #news #india #indianews" (2026-12-18).
 * Tags like #news and #india sit on millions of posts a day, so nobody
 * finds a post through them. Somebody searching #Asansol or #BilkisBano is
 * looking for exactly that story. The owner: "focus on tags… make
 * everything viral".
 *
 * Where the names come from: our own line (story.ours). It is ours, it is
 * written in sentence case, and it has been checked so that every name in
 * it is in the newsrooms' reports (lib/ours.mjs). A headline in Title Case
 * capitalises every word and cannot say which are names. With no line of
 * ours, a newsroom's line written in sentence case is used instead.
 *
 * Not a tag:
 *   - a party's name: the channel speaks for no party (2026-12-18);
 *   - a newsroom's name: no outlet is named on anything published;
 *   - a day, a month, a number word, or a word that only starts a sentence;
 *   - a title with no name in it ("Prime Minister", "High Court" alone).
 *
 * At most five tags in all: Instagram reads no more than five, and a long
 * string of them is what a spam account posts. Ours, up to three of the
 * story's own, and where it happened or what it is about.
 *
 * Pure.
 */
import { PLAIN } from './ours.mjs';

export const MOST_TAGS = 5;
export const MOST_OWN = 3;

const PARTIES = new Set(['BJP', 'Congress', 'INC', 'AAP', 'TMC', 'Trinamool', 'DMK', 'AIADMK', 'TVK', 'SP', 'BSP', 'RJD', 'JDU', 'JD(U)',
  'NCP', 'Shiv Sena', 'CPI', 'CPI(M)', 'CPM', 'YSRCP', 'TDP', 'BRS', 'JMM', 'AIMIM', 'RSS', 'NDA', 'UPA', 'INDIA bloc', 'Akali Dal', 'SAD',
  'Samajwadi Party', 'Republican', 'Republicans', 'Democrat', 'Democrats', 'Labour', 'Conservative', 'Conservatives', 'Tory', 'Tories',
  'Nishad Party', 'PMK', 'VCK', 'IUML', 'NPP', 'MNS', 'BJD', 'JDS', 'JD(S)', 'Reform UK', 'Vox', 'RN']);
const NOT_NAMES = new Set([...PLAIN, 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
  'November', 'December', 'Jan', 'Feb', 'Mar', 'Apr', 'Jun', 'Jul', 'Aug', 'Sep', 'Sept', 'Oct', 'Nov', 'Dec', 'Christmas', 'New Year',
  'Prime Minister', 'Chief Minister', 'Minister', 'President', 'Governor', 'Deputy', 'Union', 'State', 'Centre', 'Govt', 'Mr', 'Ms', 'Dr',
  'High Court', 'Court', 'Police', 'Army', 'Twenty', 'Hundred', 'Thousand', 'Million', 'Billion', 'Lakh', 'Crore', 'I', 'We', 'You',
  'Our', 'Your', 'My', 'Former', 'New', 'Old', 'North', 'South', 'East', 'West', 'Senior', 'Top', 'Fourth', 'Fifth', 'Second', 'Third',
  'First', 'Last', 'Next', 'Part', 'AK', 'DSP', 'DCP', 'ACP', 'SSP', 'SHO', 'DIG', 'IGP', 'DGP', 'ASI', 'SDPO', 'Says', 'Said', 'House', 'Senate', 'Assembly', 'Parliament', 'Cabinet', 'Opposition', 'Rs', 'MLAs', 'MPs', 'Today', 'Yesterday', 'Tomorrow', 'Everyone', 'Nobody', 'Experts',
  'Children', 'Women', 'Men', 'Students', 'Farmers', 'Workers', 'Doctors', 'Teachers', 'Voters',
  // A thing in capitals is not a name: "smashing CCTV" gave #CCTV, "an FIR" #FIR.
  'CCTV', 'FIR', 'FIRs', 'SIM', 'OTP', 'ATM', 'ATMs', 'PDF', 'GPS', 'SOS']);
// A people by itself is not a story's name ("#Indian"), though it may begin one ("Indian Navy").
const PEOPLES = new Set(['Indian', 'Indians', 'Chinese', 'Israeli', 'Israelis', 'French', 'British', 'American', 'Americans', 'Pakistani',
  'Russian', 'Ukrainian', 'Venezuelan', 'Yemeni', 'Japanese', 'Iranian', 'Afghan', 'Bangladeshi', 'Nepali', 'Nepalese', 'European',
  'African', 'Arab', 'Muslim', 'Hindu', 'Sikh', 'Christian', 'Telugu', 'Tamil', 'Bengali', 'Punjabi', 'German', 'Italian', 'Spanish',
  'Korean', 'Koreans', 'Australian', 'Canadian', 'Mexican', 'Brazilian', 'Turkish', 'Saudi', 'Emirati', 'Romanian',
  'Somali', 'Somalis', 'Sudanese', 'Syrian', 'Syrians', 'Iraqi', 'Iraqis', 'Palestinian', 'Palestinians', 'Lebanese', 'Egyptian',
  'Nigerian', 'Kenyan', 'Ethiopian', 'Vietnamese', 'Thai', 'Filipino', 'Indonesian', 'Malaysian', 'Polish', 'Dutch', 'Swiss',
  'Swedish', 'Norwegian', 'Greek', 'Cuban', 'Cubans', 'Haitian', 'Colombian', 'Argentine', 'Chilean', 'Peruvian', 'Kashmiri', 'Kashmiris',
  // A community is no tag either: on a killing in Manipur #Kuki reads as
  // taking a side, and #Hindus or #Maratha on a quota row the same. The
  // community may still begin a name ("World Hindu Congress", "Naga Chaitanya").
  'Muslims', 'Hindus', 'Sikhs', 'Christians', 'Buddhist', 'Buddhists', 'Jain', 'Jains', 'Parsi', 'Parsis', 'Jew', 'Jews', 'Jewish',
  'Catholic', 'Catholics', 'Kuki', 'Kukis', 'Kuki-Zo', 'Meitei', 'Meiteis', 'Naga', 'Nagas', 'Mizo', 'Mizos', 'Dalit', 'Dalits',
  'Adivasi', 'Adivasis', 'Tribal', 'Tribals', 'Rohingya', 'Rohingyas', 'Uyghur', 'Uyghurs', 'Kurd', 'Kurds', 'Kurdish', 'Druze',
  'Alawite', 'Alawites', 'Yazidi', 'Yazidis', 'Tutsi', 'Hutu', 'Shia', 'Shias', 'Shiite', 'Shiites', 'Sunni', 'Sunnis', 'Ahmadi',
  'Ahmadis', 'Jat', 'Jats', 'Maratha', 'Marathas', 'Patidar', 'Patidars', 'Lingayat', 'Lingayats', 'Vokkaliga', 'Vokkaligas',
  'Brahmin', 'Brahmins', 'Bodo', 'Bodos', 'Santhal', 'Santhals', 'Gorkha', 'Gorkhas', 'Pashtun', 'Pashtuns', 'Baloch', 'Sindhi',
  'Tamils', 'Sinhalese', 'Hazara', 'Hazaras', 'Copt', 'Copts', 'Coptic', 'Bedouin', 'Romani']);
/* The country of a people. Nobody searches #Finnish; they search #Finland (2026-12-23, the Finnish drone's Reel). India's is left
   out, as every Indian post would carry it, and America's ("South American", "an American born in Afghanistan"), and so is any people with no one country, or whose side is part of the story. */
export const COUNTRY_OF = { Finnish: 'Finland', Swedish: 'Sweden', Norwegian: 'Norway', Danish: 'Denmark', Icelandic: 'Iceland', Estonian: 'Estonia', Latvian: 'Latvia', Lithuanian: 'Lithuania',
  Polish: 'Poland', Czech: 'Czechia', Slovak: 'Slovakia', Hungarian: 'Hungary', Austrian: 'Austria', German: 'Germany', Dutch: 'Netherlands', Belgian: 'Belgium', French: 'France', Swiss: 'Switzerland',
  Italian: 'Italy', Spanish: 'Spain', Portuguese: 'Portugal', Greek: 'Greece', Turkish: 'Turkey', Irish: 'Ireland', Scottish: 'Scotland', Welsh: 'Wales', British: 'UK', Serbian: 'Serbia', Croatian: 'Croatia',
  Romanian: 'Romania', Bulgarian: 'Bulgaria', Ukrainian: 'Ukraine', Russian: 'Russia', Georgian: 'Georgia', Armenian: 'Armenia', Chinese: 'China', Japanese: 'Japan', 'South Korean': 'South Korea',
  'North Korean': 'North Korea', Taiwanese: 'Taiwan', Vietnamese: 'Vietnam', Thai: 'Thailand', Filipino: 'Philippines', Indonesian: 'Indonesia', Malaysian: 'Malaysia', Singaporean: 'Singapore', Burmese: 'Myanmar',
  Pakistani: 'Pakistan', Bangladeshi: 'Bangladesh', Nepali: 'Nepal', Nepalese: 'Nepal', 'Sri Lankan': 'Sri Lanka', Afghan: 'Afghanistan', Iranian: 'Iran', Iraqi: 'Iraq', Syrian: 'Syria', Lebanese: 'Lebanon',
  Israeli: 'Israel', Saudi: 'Saudi Arabia', Emirati: 'UAE', Yemeni: 'Yemen', Egyptian: 'Egypt', Sudanese: 'Sudan', 'South Sudanese': 'South Sudan', Somali: 'Somalia', Kenyan: 'Kenya', Ethiopian: 'Ethiopia', Ugandan: 'Uganda',
  Tanzanian: 'Tanzania', Nigerian: 'Nigeria', Ghanaian: 'Ghana', 'South African': 'South Africa', Congolese: 'Congo', Moroccan: 'Morocco', Tunisian: 'Tunisia', Algerian: 'Algeria', Libyan: 'Libya', Canadian: 'Canada',
  Mexican: 'Mexico', Cuban: 'Cuba', Haitian: 'Haiti', Venezuelan: 'Venezuela', Colombian: 'Colombia', Ecuadorian: 'Ecuador', Peruvian: 'Peru', Brazilian: 'Brazil', Argentine: 'Argentina', Chilean: 'Chile', Bolivian: 'Bolivia',
  Paraguayan: 'Paraguay', Australian: 'Australia', 'New Zealander': 'New Zealand' };
/* Where a world story is: the first country its line names, or names the people of. */
export function countryIn(line) {
  const t = flat(line), us = t.search(/(?<![\p{L}-])(?:US|United States)(?![\p{L}])/u); let best = us < 0 ? null : { at: us, w: 2, country: null };
  for (const [people, country] of Object.entries(COUNTRY_OF)) for (const w of [people, country]) {
    const m = new RegExp(`(?<![\\p{L}-])${w}(?:s)?(?![\\p{L}])`, 'u').exec(t);
    if (m && (!best || m.index < best.at || (m.index === best.at && w.length > best.w))) best = { at: m.index, w: w.length, country };
  }
  return best?.country || null;
}
// A title before a name is not part of it: "MLA Tharahai Cuthbert" is #TharahaiCuthbert.
const TITLES = new Set(['MLA', 'MP', 'PM', 'CM', 'President', 'Senator', 'Justice', 'Judge', 'Minister', 'Mayor', 'Governor', 'Dr', 'Mr', 'Ms',
  'Mrs', 'Sir', 'Comedian', 'Actor', 'Producer', 'Director', 'General', 'Gen', 'Colonel', 'Captain', 'Professor', 'Prof', 'Chief',
  'Secretary', 'Ambassador', 'Envoy', 'Spokesperson', 'Defender', 'Midfielder', 'Striker', 'Goalkeeper', 'Batter', 'Bowler', 'Coach']);
const OUTLETS = /^(?:The\s+)?(?:Hindu|Indian Express|Hindustan Times|Times of India|NDTV|India Today|News18|Deccan Herald|Tribune|Reuters|AP|AFP|PTI|ANI|IANS|BBC|CNN|Al Jazeera|Guardian|Straits Times|CNA|LiveLaw|Live Law|Bar and Bench|Scroll|Mint|Livemint|Economic Times|Business Standard|Moneycontrol|Firstpost|Wion|DW|France 24|South China Morning Post|SCMP|Dawn|Sportstar|ESPNcricinfo|Cricbuzz|Mongabay)$/i;
// The few words that join the parts of one name: "Strait of Hormuz", "Bank of America".
// "the" joins only after one of them: "Anne of the Thousand Days".
const JOIN = new Set(['of', 'de', 'da', 'van', 'von', 'bin', 'al', 'el']);
const joins = w => JOIN.has(w) || w === 'the';
// Words that are no name alone but begin a place's: "New York", "West Bengal",
// "South Africa", "Old Delhi" (2026-12-19: "A New York jury" gave #York).
const PLACE_START = new Set(['New', 'North', 'South', 'East', 'West', 'Old']);
const NEW_PLACES = /^(?:York|Delhi|Zealand|Jersey|Orleans|Mexico|Hampshire|South Wales|Guinea|England|Caledonia|Haven|Town|Jalpaiguri|Brunswick|Year)\b/;
// Words that make a post with the title after them: "Prime Minister", "Coal Minister".
const POST_WORDS = new Set(['Prime', 'Home', 'Lieutenant', 'District', 'Sessions', 'Principal', 'Additional', 'Union', 'Deputy',
  'Foreign', 'Finance', 'Defence', 'Defense', 'External', 'Affairs', 'Coal', 'Shipping', 'Cooperation', 'Parliamentary', 'Commerce',
  'Education', 'Health', 'Railway', 'Railways', 'Interior', 'Labour', 'Law', 'Agriculture', 'Revenue', 'Power', 'Energy', 'Civil',
  'Former', 'Vice', 'Assistant', 'Associate', 'Attorney', 'Solicitor', 'Inspector', 'Superintendent', 'Sub', 'Station',
  'Security', 'Treasury', 'Transport', 'Housing', 'Trade', 'Industry', 'Culture', 'Environment', 'Information', 'Communications']);
// A title before one of these names an office, not a person: "Justice Department".
const OFFICES = new Set(['Department', 'Ministry', 'Court', 'Committee', 'Commission', 'Office', 'Council', 'Bench', 'League', 'Party']);

const flat = s => String(s || '').normalize('NFKC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

/* A name's words with a capital, an acronym, or a word joining two of them. */
const word = w => /^[A-Z][\p{L}\p{N}.&'-]*$/u.test(w) || /^[A-Z]{2,}[\p{N}]*$/u.test(w);

/* The names in a sentence, in the order they come: runs of capitalised words
   (joined by "of"), the possessive taken off, "Singapore-flagged" read as
   Singapore, and a short number kept with the word it names ("Live 8").
   A sentence's first word starts a name only when the story itself writes
   it with a capital somewhere other than at the start of a sentence, on its
   own: "Gold fell" and "Hackers broke into" are not names, "Puducherry
   police" is. */
export function namesIn(sentence, text = '') {
  const out = [];
  const elsewhere = w => new RegExp(`[\\p{Ll},]\\s+${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:'s)?(?=\\s+[\\p{Ll}\\d]|[,.;:)]|$)`, 'u').test(text);
  for (const s of flat(sentence).split(/(?<=[.!?])\s+/)) {
    // A comma, a colon or a bracket ends a name: "Deepak Birua, Jharkhand's minister" is two.
    const words = s.replace(/[,;:()"“”]/g, ' | ').split(/\s+/).filter(Boolean);
    let run = [];
    const placeStart = r => PLACE_START.has(r[0]) && r.length > 1 && !NOT_NAMES.has(r.slice(0, 2).join(' '));
    const close = () => {
      while (run.length && joins(run[run.length - 1])) run.pop();
      while (run.length > 1 && NOT_NAMES.has(run.slice(0, 2).join(' '))) run.splice(0, 2);
      while (run.length && (joins(run[0]) || TITLES.has(run[0]) || (NOT_NAMES.has(run[0]) && !placeStart(run)))) run.shift();
      // A people is not a name, alone or with its side: "Indian", "South Korean".
      // A word made from a country is a people too: Ecuadorian, Chilean, Sudanese.
      const peopleWord = w => PEOPLES.has(w) || w in COUNTRY_OF || /^[A-Z][a-z]{3,}(?:ian|ean|ese)$/.test(w);
      const people = run.length && run.every(w => peopleWord(w) || PLACE_START.has(w));
      if (run.length && !people) out.push(run.join(' '));
      run = [];
    };
    words.forEach((raw, i) => {
      let w = raw.replace(/[.!?]+$/, '').replace(/'s$/, '');
      // "Singapore-flagged" is Singapore; "Jaish-e-Mohammad" is a name whole.
      w = w.replace(/^([A-Z][\p{L}]+)-\p{Ll}[\p{Ll}-]*$/u, '$1');
      // Money is no name: "RM10,000", "Rs500".
      if (/^(?:RM|Rs|INR|USD|GBP|EUR|AUD|SGD|CAD|HKD|NZD|MYR)\d/.test(w)) w = '';
      const first = i === 0;
      // "Japan's five-year plan": a possessive is somebody's, so a name.
      const owns = /'s$/.test(raw);
      const startsPlace = PLACE_START.has(w) && word(words[1] || '');
      if (word(w) && !(first && ((NOT_NAMES.has(w) && !startsPlace) || (!/^[A-Z]{2,}/.test(w) && !owns && !word(words[1] || '') && !elsewhere(w))))) {
        // A title inside a run starts a new name: "US President Donald Trump" is US and Donald Trump.
        // What comes before it is a place only when it is not part of the post
        // ("Prime Minister", "Home Minister", "US District Judge" leave nothing),
        // and a title before an office is the office's name ("Justice Department").
        const next = (words[i + 1] || '').replace(/[.!?]+$/, '').replace(/'s$/, '');
        if (run.length && TITLES.has(w) && !TITLES.has(run[run.length - 1]) && word(next) && !OFFICES.has(next)) {
          if (run.some(r => POST_WORDS.has(r))) run = []; else close();
        }
        // "Drew Taggart of The Chainsmokers" is two names: a name that begins "The" is not joined by "of" (2026-12-21).
        if (w === 'The' && run[run.length - 1] === 'of') close();
        run.push(w);
      } else if (run.length && (JOIN.has(w) || (w === 'the' && JOIN.has(run[run.length - 1])))) run.push(w);
      else if (run.length === 1 && /^\d{1,3}$/.test(w)) run.push(w);
      else close();
      if (/'s$/.test(raw) || /[.!?]$/.test(raw)) close();
    });
    close();
  }
  return out;
}

/* "Strait of Hormuz" → "#StraitOfHormuz"; "Jacky Liang" → "#JackyLiang". */
export function asTag(name) {
  const body = flat(name).split(/\s+/).map(w => w.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean).map(w => (w === w.toUpperCase() ? w : w[0].toUpperCase() + w.slice(1))).join('');
  return body.length >= 2 && body.length <= 30 && /\p{L}/u.test(body) ? '#' + body : null;
}

const isTitleCase = s => {
  const ws = flat(s).split(/\s+/).filter(w => /^\p{L}/u.test(w));
  return ws.length >= 4 && ws.filter(w => /^\p{Lu}/u.test(w)).length / ws.length > 0.7;
};

/* Where the names are read from: our line, or else a newsroom's line in
   sentence case. */
function sentencesOf(story) {
  const lines = [story.ours, ...(story.details || []), story.summary].map(flat).filter(Boolean);
  return lines.filter(l => !isTitleCase(l)).slice(0, story.ours ? 1 : 2);
}

/* A child is never a tag. A name the story gives with an age under 18
   ("Nine-year-old Manya", "Manya, 9,", "Manya (9)") is left out, whatever
   our line says (2026-12-19). */
const UNDER18 = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen'];
const young = a => (/^\d+$/.test(a) ? Number(a) < 18 : UNDER18.includes(a.toLowerCase()));
export function aChild(name, text) {
  const esc = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return flat(name).split(' ').some(w => {
    const n = esc(w);
    const before = new RegExp(`\\b(\\d{1,2}|[a-z]+)-year-old\\s+(?:(?:girl|boy|child|daughter|son|student|minor)\\s+)?${n}\\b`, 'gi');
    const after = new RegExp(`\\b${n}\\s*(?:,\\s*|\\(\\s*)(\\d{1,2})\\s*[,)]`, 'g');
    return [...text.matchAll(before), ...text.matchAll(after)].some(m => young(m[1]));
  });
}

/* Up to MOST_OWN tags of the story's own. */
export function ownTags(story) {
  const seen = new Set(), out = [];
  // Every line the newsrooms wrote, each ended as a sentence so that the
  // first word of one is never read as the middle of another.
  const text = [...(story.framing?.versions || []).map(v => v.title), story.original, story.headline, story.summary,
    ...(story.details || []), ...(story.more || []).flat()].filter(Boolean).map(l => flat(l).replace(/[.!?]?$/, '.')).join(' ');
  // A joined name too long for a tag is its parts: "Division Bench of the
  // Kerala High Court" is #DivisionBench and #KeralaHighCourt. A part of one
  // word is no name by itself ("Consortium of National Law Universities").
  const fit = name => (asTag(name) || !/\s(?:of|the)\s/.test(name) ? [name]
    : name.split(/\s+(?:of\s+the|of|the)\s+/).filter(p => /\s/.test(p) || /^[A-Z]{2,}$/.test(p)));
  /* "New Reserve Bank rules let…" gave #NewReserveBank (2026-12-24): a line that opens on what is new about something it names. The
     word goes where the story writes the rest of the name without it; New York and New Delhi keep theirs. */
  const newly = name => { const m = /^New (\p{Lu}.*)$/u.exec(name); return m && !NEW_PLACES.test(m[1]) && new RegExp(`(?<!\\bNew )\\b${m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'u').test(text) ? m[1] : name; };
  for (const name of sentencesOf(story).flatMap(l => namesIn(l, text)).flatMap(fit).map(newly)) {
    if (NOT_NAMES.has(name) || PARTIES.has(name) || OUTLETS.test(name) || aChild(name, text)) continue;
    if (name.split(' ').every(w => NOT_NAMES.has(w) || joins(w))) continue;
    // "Chinakuri No. 3 coal mine": the full stop of "No." ended the name there,
    // which gave #ChinakuriNo. The place is the name.
    const tag = asTag(name.replace(/\s+No$/, ''));
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
    if (out.length >= MOST_OWN) break;
  }
  return out;
}

const DESK = { india: '#IndiaNews', world: '#WorldNews' };
const SUBJECT = { business: '#Business', crypto: '#Business', 'markets-india': '#Markets', 'markets-world': '#Markets', tech: '#Tech',
  science: '#Science', health: '#Health', sports: '#Sports', entertainment: '#Entertainment' };
const DESK_OF_TOPIC = { india: 'india', 'markets-india': 'india', world: 'world' };

/* The line of tags under a caption. One story: ours, its own names, and its
   desk or subject. More than one (the round-up): ours and their desks. */
export function tagLine(stories) {
  const all = (stories || []).filter(Boolean);
  const where = [];
  for (const s of all) {
    const t = DESK[s.desk || DESK_OF_TOPIC[s.topic]] || SUBJECT[s.topic] || SUBJECT[s.desk];
    if (t && !where.includes(t)) where.push(t);
  }
  const own = all.length === 1 ? ownTags(all[0]) : [];
  // A world story says where it is, by the country's name.
  if (all.length === 1 && where.includes('#WorldNews')) {
    const c = countryIn(all[0].ours || ''), t = c && asTag(c);
    if (t && !own.some(o => o.toLowerCase() === t.toLowerCase())) own.splice(own.length < MOST_OWN ? own.length : MOST_OWN - 1, own.length < MOST_OWN ? 0 : 1, t);
  }
  const tags = ['#dailyvolex', ...own, ...where];
  const seen = new Set();
  return tags.filter(t => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase())).slice(0, MOST_TAGS).join(' ');
}

/* Who a headline is about, when it begins with their name — two words at least — and the other names in it. Pure. */
export function whoLeads(headline) {
  const names = namesIn(headline), name = names[0];
  return name && name.split(' ').length > 1 && flat(headline).startsWith(name) ? { name, others: names.slice(1) } : null;
}
