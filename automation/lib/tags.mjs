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
  'First', 'Last', 'Next', 'House', 'Senate', 'Rs', 'MLAs', 'MPs', 'Today', 'Yesterday', 'Tomorrow', 'Everyone', 'Nobody', 'Experts',
  'Children', 'Women', 'Men', 'Students', 'Farmers', 'Workers', 'Doctors', 'Teachers', 'Voters']);
// A people by itself is not a story's name ("#Indian"), though it may begin one ("Indian Navy").
const PEOPLES = new Set(['Indian', 'Indians', 'Chinese', 'Israeli', 'Israelis', 'French', 'British', 'American', 'Americans', 'Pakistani',
  'Russian', 'Ukrainian', 'Venezuelan', 'Yemeni', 'Japanese', 'Iranian', 'Afghan', 'Bangladeshi', 'Nepali', 'Nepalese', 'European',
  'African', 'Arab', 'Muslim', 'Hindu', 'Sikh', 'Christian', 'Telugu', 'Tamil', 'Bengali', 'Punjabi', 'German', 'Italian', 'Spanish']);
// A title before a name is not part of it: "MLA Tharahai Cuthbert" is #TharahaiCuthbert.
const TITLES = new Set(['MLA', 'MP', 'President', 'Senator', 'Justice', 'Judge', 'Minister', 'Mayor', 'Governor', 'Dr', 'Mr', 'Ms',
  'Mrs', 'Sir', 'Comedian', 'Actor', 'Producer', 'Director', 'General', 'Gen', 'Colonel', 'Captain', 'Professor', 'Prof', 'Chief']);
const OUTLETS = /^(?:The\s+)?(?:Hindu|Indian Express|Hindustan Times|Times of India|NDTV|India Today|News18|Deccan Herald|Tribune|Reuters|AP|AFP|PTI|ANI|IANS|BBC|CNN|Al Jazeera|Guardian|Straits Times|CNA|LiveLaw|Live Law|Bar and Bench|Scroll|Mint|Livemint|Economic Times|Business Standard|Moneycontrol|Firstpost|Wion|DW|France 24|South China Morning Post|SCMP|Dawn|Sportstar|ESPNcricinfo|Cricbuzz|Mongabay)$/i;
// The few words that join the parts of one name: "Strait of Hormuz", "Bank of America".
const JOIN = new Set(['of', 'de', 'da', 'van', 'von', 'bin', 'al', 'el']);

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
    const close = () => {
      while (run.length && JOIN.has(run[run.length - 1])) run.pop();
      while (run.length && (JOIN.has(run[0]) || NOT_NAMES.has(run[0]) || TITLES.has(run[0]))) run.shift();
      if (run.length && !(run.length === 1 && PEOPLES.has(run[0]))) out.push(run.join(' '));
      run = [];
    };
    words.forEach((raw, i) => {
      let w = raw.replace(/[.!?]+$/, '').replace(/'s$/, '');
      w = w.replace(/^([A-Z][\p{L}]+)-\p{Ll}[\p{L}-]*$/u, '$1');
      const first = i === 0;
      // "Japan's five-year plan": a possessive is somebody's, so a name.
      const owns = /'s$/.test(raw);
      if (word(w) && !(first && (NOT_NAMES.has(w) || (!/^[A-Z]{2,}/.test(w) && !owns && !word(words[1] || '') && !elsewhere(w))))) {
        run.push(w);
      } else if (run.length && JOIN.has(w)) run.push(w);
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

/* Up to MOST_OWN tags of the story's own. */
export function ownTags(story) {
  const seen = new Set(), out = [];
  // Every line the newsrooms wrote, each ended as a sentence so that the
  // first word of one is never read as the middle of another.
  const text = [...(story.framing?.versions || []).map(v => v.title), story.original, story.headline, story.summary,
    ...(story.details || []), ...(story.more || []).flat()].filter(Boolean).map(l => flat(l).replace(/[.!?]?$/, '.')).join(' ');
  for (const name of sentencesOf(story).flatMap(l => namesIn(l, text))) {
    if (NOT_NAMES.has(name) || PARTIES.has(name) || OUTLETS.test(name)) continue;
    if (name.split(' ').every(w => NOT_NAMES.has(w) || JOIN.has(w))) continue;
    const tag = asTag(name);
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
  const tags = ['#dailyvolex', ...own, ...where];
  const seen = new Set();
  return tags.filter(t => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase())).slice(0, MOST_TAGS).join(' ');
}
