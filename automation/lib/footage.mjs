/* The clips a story's own newsrooms point at.
 *
 * The owner asked for the videos that are going round — on X, Instagram,
 * TikTok — when they are the news. Nothing here can look at those places:
 * none of them lets a stranger ask what is travelling, and a page that
 * logs in to find out is an account waiting to be closed.
 *
 * But a clip that is the news does not stay there. Within the hour a
 * newsroom has written the story and set the post into its article — an
 * embedded tweet, a reel, a video — because that is how a newsroom shows
 * it. This channel already reads those articles (lib/reading.mjs). So the
 * clips it can find are the ones a newsroom has found first, which are also
 * the only ones it should want: a clip in a newsroom's report of a story
 * two newsrooms carry is a clip of something that happened.
 *
 * WHAT THIS DOES. It reads a page's markup and lists the posts set into it:
 * which place, whose, and the address. It fetches nothing and judges
 * nothing — whether a post holds a video at all is asked elsewhere, and
 * whether to use one is the owner's.
 *
 * Pure. Markup in, a list out.
 */

const uniq = list => { const seen = new Set(); return list.filter(c => !seen.has(c.url) && seen.add(c.url)); };

/* A newsroom's own accounts are on every page it publishes — "Follow us",
   the share buttons — and are not a clip of anything. A post has a number
   or a code; an account's page, a share button and a search do not. */
const X_POST = /https?:\/\/(?:www\.|mobile\.)?(?:twitter|x)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{6,25})/g;
const X_BY_ID = /<amp-twitter[^>]+data-tweetid=["'](\d{6,25})["']/g;
const IG_POST = /https?:\/\/(?:www\.)?instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]{5,40})/g;
const TIKTOK_POST = /https?:\/\/(?:www\.|m\.)?tiktok\.com\/@([A-Za-z0-9_.]{1,40})\/video\/(\d{6,25})/g;
const YOUTUBE = /https?:\/\/(?:www\.)?(?:youtube(?:-nocookie)?\.com\/(?:embed\/|shorts\/|watch\?v=)|youtu\.be\/)([A-Za-z0-9_-]{11})/g;
// Not a post: an intent to write one, a share, a search, the site's widget.
const NOT_A_PERSON = new Set(['intent', 'share', 'search', 'hashtag', 'i', 'home', 'explore', 'settings', 'login', 'signup']);

/* Every post set into, or linked from, a page.
 *
 *   returns [{ on, by, id, url }]
 *     on    'x' | 'instagram' | 'tiktok' | 'youtube'
 *     by    whose it is, where the address says ('' for a reel, a video)
 *     id    the post's number or code
 *     url   one address for it, the same however the page wrote it
 */
export function clipsIn(html) {
  const s = String(html || '').replace(/&amp;/g, '&').replace(/\\\//g, '/');
  const out = [];
  for (const m of s.matchAll(X_POST)) {
    if (NOT_A_PERSON.has(m[1].toLowerCase())) continue;
    out.push({ on: 'x', by: m[1], id: m[2], url: `https://x.com/${m[1]}/status/${m[2]}` });
  }
  for (const m of s.matchAll(X_BY_ID)) {
    if (out.some(c => c.on === 'x' && c.id === m[1])) continue;
    out.push({ on: 'x', by: '', id: m[1], url: `https://x.com/i/status/${m[1]}` });
  }
  for (const m of s.matchAll(IG_POST)) {
    const kind = m[1] === 'reels' ? 'reel' : m[1];
    out.push({ on: 'instagram', by: '', id: m[2], url: `https://www.instagram.com/${kind}/${m[2]}/` });
  }
  for (const m of s.matchAll(TIKTOK_POST))
    out.push({ on: 'tiktok', by: m[1], id: m[2], url: `https://www.tiktok.com/@${m[1]}/video/${m[2]}` });
  for (const m of s.matchAll(YOUTUBE))
    out.push({ on: 'youtube', by: '', id: m[1], url: `https://www.youtube.com/watch?v=${m[1]}` });
  return uniq(out);
}

/* Does a headline say there is something to watch? Not proof of a clip —
   a reason to look for one. */
const SAYS_FOOTAGE = /\b(?:videos?|viral|watch|footage|clip|cctv|caught on (?:camera|cam|tape)|on camera|dashcam|drone (?:video|footage)|visuals)\b/i;
export const saysFootage = headline => SAYS_FOOTAGE.test(String(headline || ''));

/* Whose a post is, as far as its account's name says.
 *
 *   'agency'    a wire. Its footage is what it sells, and it is the kind a
 *               page is struck for carrying: said beside the clip.
 *   'newsroom'  a newsroom's own account: its report, in another place.
 *   'other'     anybody else — the person who was there, a party, a
 *               minister, a club.
 */
const AGENCIES = new Set(['ani', 'ani_digital', 'anidigital', 'aninewsup', 'ani_hindinews', 'ani_mp_cg_rj', 'pti_news', 'ptivideos',
  'reuters', 'reutersworld', 'reutersindia', 'afp', 'afpphoto', 'ap', 'ap_news', 'ians_india', 'uniindianews', 'ddnewslive', 'airnewsalerts',
  'bloomberg', 'xhnews', 'tassagency_en']);
const NEWSROOMS = new Set(['ndtv', 'ndtvindia', 'httweets', 'htbreaking', 'the_hindu', 'indianexpress', 'timesofindia', 'toiindianews', 'indiatoday',
  'aajtak', 'news18india', 'cnnnews18', 'cnnnews18breaking', 'theprintindia', 'thewire_in', 'scroll_in', 'thequint', 'livemint', 'bsindia',
  'economictimes', 'republic', 'timesnow', 'wionews', 'mirrornow', 'abpnews', 'abplive', 'zeenews', 'firstpost', 'dna', 'deccanherald',
  'news9tweets', 'newindianxpress', 'tribuneindia', 'telegraphindia', 'bbcworld', 'bbcbreaking', 'bbcnews', 'bbcindia', 'bbchindi', 'cnn',
  'cnnbrk', 'ajenglish', 'aje_news', 'guardian', 'guardiannews', 'nytimes', 'washingtonpost', 'skynews', 'dawn_com', 'livelawindia', 'barandbench',
  'espncricinfo', 'cricbuzz', 'moneycontrolcom', 'thenewsminute', 'newslaundry', 'altnews', 'oneindia', 'india_today']);
/* …and a newsroom has more accounts than can be listed: one a city, one a
   desk. On 2026-12-08 a film by "THChennai" — a newspaper's city account —
   was on a story as somebody else's, with the button to make a Reel of it
   beside it. So an account is also a newsroom's when it is NAMED for one:
   the newsroom's letters, and then a place or a desk. */
// The newsroom's own name at the head of the account's: any case.
const NAMED_IN_FULL = ['thehindu', 'the_hindu', 'timesofindia', 'economictimes', 'hindustantimes', 'httweets', 'htweets', 'indianexpress', 'ndtv', 'news18',
  'cnnnews18', 'indiatoday', 'india_today', 'aajtak', 'theprint', 'thewire', 'scroll_in', 'thequint', 'livemint', 'bsindia', 'republic', 'timesnow', 'mirrornow',
  'firstpost', 'deccanherald', 'deccanchronicle', 'news9', 'newindianxpress', 'tribuneindia', 'telegraphindia', 'aljazeera', 'guardian', 'nytimes', 'washingtonpost',
  'skynews', 'msnbc', 'france24', 'livelaw', 'barandbench', 'cricbuzz', 'espncricinfo', 'moneycontrol', 'thenewsminute', 'newslaundry', 'altnews', 'oneindia', 'ddnews',
  'airnews', 'prasarbharati', 'mathrubhumi', 'manorama', 'onmanorama', 'dinamalar', 'eenadu', 'lokmat', 'jagran', 'bhaskar', 'amarujala', 'anandabazar', 'thestatesman',
  'outlookindia', 'theweek', 'bloomberg', 'cnbc', 'forbes', 'financialexpress', 'businesstoday', 'reuters'];
// …or its letters, in capitals, and then a place or a desk: "THChennai",
// "TOIMumbai", "BBCWorld", "PTI_News". In capitals, because "th", "et" and
// "sky" begin a great many names that are nobody's newsroom.
const LETTERS = ['TH', 'TOI', 'ET', 'HT', 'IE', 'BS', 'DH', 'DW', 'ABC', 'CBS', 'NBC', 'BBC', 'CNN', 'AJE', 'NPR', 'ABP', 'DNA', 'WION', 'ESPN', 'PIB', 'MIB', 'NDTV', 'DD'];
const WIRE_LETTERS = ['ANI', 'PTI', 'IANS', 'AFP', 'UNI'];
const lettered = (raw, list) => list.some(l => raw.startsWith(l) && (raw.length === l.length || /[_A-Z0-9]/.test(raw[l.length])));
export function whoseIs(by) {
  const raw = String(by || '').replace(/^@/, '');
  const h = raw.toLowerCase();
  if (AGENCIES.has(h) || lettered(raw, WIRE_LETTERS) || h.startsWith('reuters')) return 'agency';
  if (NEWSROOMS.has(h) || NAMED_IN_FULL.some(n => h.startsWith(n)) || lettered(raw, LETTERS)
      // …or says what it is at its end: "…News", "…TV", "…Live".
      || /(?:news|tv|live|times|express|herald|daily|journal)$/i.test(raw)) return 'newsroom';
  return 'other';
}

/* What of a page's posts is worth the owner's eye: the ones on the places
   where things go round. A newspaper's own video player is on every page
   it publishes — of forty stories on 2026-12-07, seventeen "posts" were
   that, on one newspaper's pages — and is not something going round. A
   video first, then by how many liked it; four at most. */
export const MOST_FOOTAGE = 4;
export function worthShowing(clips) {
  const rank = c => (c.video ? 2 : c.video === false ? 0 : 1);
  return (clips || []).filter(c => c && c.on !== 'youtube' && c.url)
    .sort((a, b) => rank(b) - rank(a) || (b.likes || 0) - (a.likes || 0))
    .slice(0, MOST_FOOTAGE);
}

/* One clip, said to the owner in a line: where, what, whose, how far it
   has gone — and the warning, when it is a wire's. Never published. */
const PLACE = { x: 'X', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };
export function footageLine(f) {
  const what = f.video ? `video${f.seconds ? `, ${f.seconds}s` : ''}` : f.video === false ? (f.photos ? 'photo' : 'words only') : 'post';
  const who = f.by ? ` by @${f.by}` : '';
  const likes = Number.isFinite(f.likes) ? `, ${Number(f.likes).toLocaleString('en-GB')} likes` : '';
  const whose = f.whose === 'agency' ? ' — a news agency’s footage: the kind a page is struck for carrying'
    : f.whose === 'newsroom' ? ' — a newsroom’s own' : '';
  return `${PLACE[f.on] || f.on} ${what}${who}${likes}${whose}`;
}

/* The number X's own embed asks with, for a post's number: what a
   newsroom's page does when it shows a tweet. */
export const embedToken = id => ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
