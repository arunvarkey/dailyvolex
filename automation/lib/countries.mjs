/* Which countries a headline is about.
 *
 * On 2026-12-26 seventeen people were killed by landslides in Ecuador, three newsrooms had it, and it was never offered:
 * "Ecuador landslides triggered by heavy rains kill 17" was taken for "Death toll in Peru rises to 73 after mudslide
 * triggered by heavy rains", offered that morning. The words of a disaster are the same everywhere. Where it was is not,
 * and two headlines that each say where, and say different countries, are two stories (lib/select.mjs, toldAlready).
 *
 * A country is known by its name, its people and the cities that stand for it. What is not here is not guessed at: a
 * headline that names no country known here is judged by its words alone, as before.
 */
import { COUNTRY_OF } from './tags.mjs';

const ALSO = {
  'United States': ['US', 'U.S.', 'USA', 'America', 'American', 'Americans', 'Washington', 'White House', 'Pentagon', 'Trump', 'California', 'Texas', 'Florida', 'New York', 'Los Angeles', 'Tennessee', 'Alaska', 'Hawaii', 'Chicago'],
  UK: ['Britain', 'Britons', 'England', 'English', 'Scotland', 'Scottish', 'Wales', 'Welsh', 'London', 'U.K.', 'King Charles'],
  India: ['Indian', 'Indians', 'Delhi', 'New Delhi', 'Mumbai', 'Modi'],
  China: ['Beijing', 'Shanghai', 'Xi Jinping'], Russia: ['Moscow', 'Kremlin', 'Putin'], Ukraine: ['Kyiv', 'Kharkiv', 'Odesa', 'Zelensky', 'Zelenskyy'],
  Israel: ['Tel Aviv', 'Jerusalem', 'Netanyahu', 'Eisenkot'], Iran: ['Tehran'], Pakistan: ['Islamabad', 'Karachi', 'Lahore'], Bangladesh: ['Dhaka', 'Hasina'],
  Nepal: ['Kathmandu'], 'Sri Lanka': ['Colombo'], Japan: ['Tokyo'], 'South Korea': ['Seoul'], 'North Korea': ['Pyongyang', 'Kim Jong Un'], Congo: ['Kinshasa', 'DRC'],
  France: ['Paris'], Germany: ['Berlin'], Italy: ['Rome'], Spain: ['Madrid'], Turkey: ['Istanbul', 'Ankara', 'Türkiye'], Egypt: ['Cairo'], Kenya: ['Nairobi'], Nigeria: ['Lagos', 'Abuja'],
  Australia: ['Sydney', 'Melbourne', 'Brisbane', 'Queensland'], Canada: ['Toronto', 'Ottawa'], Indonesia: ['Jakarta', 'Sulawesi', 'Sumatra', 'Bali'], Philippines: ['Manila'], Afghanistan: ['Kabul'],
  Cuba: ['Havana'], Venezuela: ['Caracas'], Maldives: ['Maldivian'], Yemen: ['Houthi', 'Houthis'], Lebanon: ['Beirut', 'Hezbollah'], Syria: ['Damascus'], Iraq: ['Baghdad'], UAE: ['Dubai', 'Abu Dhabi'],
  Chad: ['Chadian', 'Chadians'], Palestine: ['Gaza', 'Palestinian', 'Palestinians', 'West Bank', 'Hamas'], Kuwait: ['Kuwaiti'], Qatar: ['Qatari', 'Doha'], Oman: ['Omani'], Bahrain: ['Bahraini'], Guatemala: ['Guatemalan'],
  Honduras: ['Honduran'], Panama: [], 'Costa Rica': [], 'El Salvador': [], Nicaragua: [], Uruguay: [], Jamaica: ['Jamaican'], Trinidad: [], 'Dominican Republic': [], Mozambique: [], Malawi: [], Zambia: [], Zimbabwe: [],
  Angola: [], Cameroon: [], Senegal: [], Mali: [], Niger: [], 'Burkina Faso': [], Rwanda: [], Burundi: [], Madagascar: [], Botswana: [], Namibia: [], Bhutan: [], Laos: [], Cambodia: ['Cambodian'], Mongolia: [], Kazakhstan: [],
  Uzbekistan: [], Azerbaijan: [], Belarus: [], Moldova: [], Bosnia: [], Albania: [], Kosovo: [], Montenegro: [], Slovenia: [], Cyprus: [], Malta: [], Luxembourg: [], Greenland: [], Fiji: [], 'Papua New Guinea': [], Tonga: [], Samoa: [],
};
const NAMES = new Map();
for (const [people, country] of Object.entries(COUNTRY_OF)) {
  const it = { Scotland: 'UK', Wales: 'UK' }[country] || country;
  for (const w of [people, `${people}s`, country]) NAMES.set(w, it);
}
for (const [country, words] of Object.entries(ALSO)) for (const w of [country, ...words]) NAMES.set(w, country);
const LONGEST = [...NAMES.keys()].sort((a, b) => b.length - a.length).map(w => w.replace(/[.]/g, '\\.'));
const FIND = new RegExp(`(?<![\\p{L}\\p{N}])(?:${LONGEST.join('|')})(?![\\p{L}\\p{N}])`, 'gu');

export function countriesIn(headline) {
  return new Set((String(headline || '').normalize('NFC').match(FIND) || []).map(w => NAMES.get(w)));
}

/* Each says where, and no country is in both. */
export function elsewhereThan(a, b) {
  const A = countriesIn(a), B = countriesIn(b);
  return A.size > 0 && B.size > 0 && ![...A].some(c => B.has(c));
}

/* A picture whose own name says another country: "Displaced Palestinians gather to receive a hot meal …" stood three times in a Reel of a
   market struck in Yemen, off a live page named by hand (2026-12-28, seen before it was sent). Only where the story says a country of its own,
   and only in the file's own name, not its page's. Of 499 pictures of the lists kept it says two: that one, and a deer in Jerusalem's zoo, a file
   picture, which is not asked. Left out: names that are people's or things' as well. The countries it names, or null. It is here
   and not in lib/motion.mjs, which lib/tags.mjs waits for: put there, half the tools would not start for a quarter of an hour. Pure. */
const ALSO_NAMES = /^(?:India|Chad|Turkey|Jordan|Georgia|Niger|Mali)$/;
export function fromElsewhere(url, story) {
  let file = String(url || '').split(/[?#]/)[0].split('/').pop() || ''; try { file = decodeURIComponent(file); } catch {}
  const slugOf = x => String(x || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const title = slugOf(file.replace(/\.[a-z]{3,4}$/i, '').replace(/([a-z])([A-Z])/g, '$1 $2')).replace(/-/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase());
  const there = [...countriesIn(title)].filter(c => !ALSO_NAMES.test(c)); if (!there.length) return null;
  const own = countriesIn([story?.headline, story?.display, story?.original, story?.summary, story?.hook, story?.ours, ...(story?.told || []), ...(story?.details || []), ...(story?.more || []).flat(), ...(story?.looked || []).map(f => f?.say || ''), ...(story?.sources || []).map(x => x?.title || '')].join('. '));
  return own.size && !there.some(c => own.has(c)) ? there : null;
}
