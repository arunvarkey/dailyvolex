/* The photograph the outlet put on the story.
 *
 * Every picture on this channel came from Wikimedia Commons: openly licensed,
 * safe, and frequently nothing to do with the story. A card about a court
 * ruling in Chandigarh got a stock photograph of a courthouse somewhere else,
 * or no photograph at all, and about four cards in ten went out over a
 * gradient.
 *
 * The owner's decision is that the story matters more than the licence. So
 * the first place to look is the article itself: whatever the outlet chose to
 * illustrate it with is, by definition, a picture OF the story rather than a
 * picture of its genre. It is also the outlet's copyright, and that is the
 * trade being made deliberately — a news agency can issue a takedown, and
 * Instagram can act on one.
 *
 * Two things follow from that and are built in rather than left to goodwill:
 * the outlet is always credited by name on the card, and the approval issue
 * says which pictures came from an article so the owner can see what they are
 * approving before it goes out.
 *
 * No API key. The image is named in the page's own metadata, which is there
 * precisely so that sharing a link shows a picture.
 */

/* Where a page declares its own illustration, best first. og:image is what
   every social platform reads, so it is the one outlets actually maintain. */
import { browserHeaders } from './agent.mjs';
import { fetchPage } from './pages.mjs';

const META = [
  /<meta[^>]+property=["']og:image(?::url)?["'][^>]+content=["']([^"']+)["']/i,
  /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::url)?["']/i,
  /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
  /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/i,
  /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i,
];

/* Images that are furniture rather than journalism. A masthead, a share
   button or a tracking pixel is declared as og:image often enough to matter,
   and a card illustrated with a newspaper's own logo looks like a mistake
   because it is one. */
const FURNITURE = /(logo|favicon|sprite|placeholder|substitut|default[-_]?(image|thumb|icon|img|pic|photo|featured)|share[-_]?(icon|image)|1x1|pixel|blank|avatar|gravatar|_amp|facebook-?default)/i;
/* …and the picture a site gives for a story that has none: its own name.
   On 2026-12-06 four cards on offer had one as their photograph —
   "/theme/images/og-image.png" from a newspaper, and "/2025/07/PTI.jpg",
   a wire agency's initials in red, from a site that carries its copy. A
   newsroom's name on a published card, by another door. Named for the
   page-wide picture (og-image, no-image, fallback), kept with the site's
   own furniture (/theme/, /themes/, /static/images/), or called nothing
   but an agency's name. */
const NO_PICTURE_OF_ITS_OWN = new RegExp([
  '(?:^|[/_-])og[-_]?image(?:[-_.]|$)', '/(?:img|images?|static|assets|public)/og\\.(?:jpe?g|png|webp|gif)$', 'no[-_]?(?:image|photo|pic)', 'fall[-_]?back', 'dummy', 'social[-_]?(?:share|default|card)',
  'site[-_]?(?:image|thumb)', '/themes?/', '/static/(?:images?|img)/', '/assets/(?:images?|img)/(?:default|common|brand)',
  '/(?:pti|ani|ians|uni|reuters|afp|ap|bloomberg|xinhua)(?:[-_](?:news|image|photo|file|default))?\\.(?:jpe?g|png|webp|gif)$',
  /* …or the slate a newspaper shows until it has a photograph. On
     2026-12-07 "ED arrests TMC Rajya Sabha MP Nadimul Haque" was on offer
     over ".../static/breaking-news/BreakingNews_1600x900.jpg": the words
     BREAKING NEWS and the newspaper's logo, as the picture of an arrest. */
  '/static/breaking', 'breaking[-_]?news[^/]*\\.(?:jpe?g|png|webp|gif)$',
  /* …or a frame of its television programme. The same afternoon two cards
     had ".../images/video/202612/…-sixteen-to-nine.jpg" as their picture:
     one a map with the channel's own headline across it, cut off at the
     card's edge, the other a presenter in a studio beside an advertiser's
     logo. A still of a video is the video's title card. */
  '/images?/videos?/',
  /* …under another name. On 2026-12-08 two cards had a broadcaster's
     programme as their picture — its logo, its presenter and its own
     headline across it ("THE HARD FACTS ON …", "THE 5PM BRIEF") — from
     ".../uploads/2026/12/1796660245_75687bce-e11b-4e77-a24a-fb5ac67eb53d-1200x720.jpeg":
     a clock's number, a made-up name and a size, which is how that site
     files the frame it shows for a programme. Its photographs have names. */
  '/\\d{9,11}_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-\\d+x\\d+\\.jpe?g$',
  /* …and another broadcaster's: ".../p:16x9/EN-20261209-104109-104254-CS.jpg"
     was the picture of a killing in New York on 2026-12-09 — a language, a
     date and two times of day, which is a cut from a bulletin, with the
     place written across its corner. */
  '/[A-Z]{2}-\\d{8}-\\d{6}-\\d{6}-[A-Z]{2}\\.jpe?g$',
  /* …or a frame of anybody's video, saved off a screen:
     ".../2026/12/Screenshot-2026-12-09-at-13.01.27-1796821401.png" was the
     picture of a spokesman on 2026-12-09, enlarged until it blurred. */
  '(?:^|[/_-])screen(?:[-_ ]|%20)?shot(?:[-_ ]|%20)?\\d{4}',   // "…/31e13d41-screenshot-2026-12-29-104240.webp": a frame of a speech, in Bangladesh's Reel (2026-12-29)
].join('|'), 'i');

/* …and the newsrooms whose every picture is a graphic with their name on it:
   the legal sites lay a photograph of the court beside a map or a face under
   their logo ("…/madhya-pradesh-and-sc.webp", "…/pawan-khera-and-sc.webp").
   On 2026-12-19 a Supreme Court Reel cut to LiveLaw's, logo and all; two of
   the 194 card pictures in the kept lists had come from it too. And one whose
   articles carry its advertisers' posters as their pictures: a music festival
   stood in the Reel of the 63 Indians dead in Russia's war (2026-12-22). */
const GRAPHICS_ONLY = /(?:^|\.)(?:livelaw\.in|barandbench\.com|verdictum\.in|thelawadvice\.com|lawbeat\.in|lawtrend\.in|latestlaws\.com|legallyindia\.com|lawchakra\.in|indianewengland\.com)$/i;
/* Sites that stamp every picture they carry. On 2026-12-22 the volleyball
   final's Reel cut to two: Social News XYZ's, with its "XYZ" in the corner
   (and from the match before, two days earlier), and The News Mill's share
   picture, with its name and "LATEST NEWS FROM ACROSS NORTHEAST INDIA" laid
   across the foot — its "tnm-og" copies are made for timelines. */
// …and Indian PSU's, whose pictures are cards of its own headline under its name (the Chinakuri families' Reel, the same day).
// (newscord.org draws a card of its own for every story — its name, a headline, a map of the wrong place, 2026-12-22;
// the other site keeps the same maps in a store of its own.)
const STAMPED = /(?:^|\.)(?:socialnews\.xyz|indianpsu\.com|newscord\.org|telegraf\.com\.ua|gsmglobalnews\.com|npg\.news|inhnews\.in|oymlyldfojehzjvvopyv\.supabase\.co)$/i;
const SHARE_CARD = /thenewsmill\.com\/tnm-og\//i;
/* …and pictures that are not of any news by their very names: a newsroom's
   template for its social posts, a writer's profile picture. The Karnataka
   earthquake's Reel of 2026-12-22 cut to both ("…Social-Thumbnail-Template…",
   "5W1H-Profile-Pictures_Abhay…"). */
const NOT_NEWS_BY_NAME = /(?:thumbnail[-_ ]?template|social[-_ ]?thumbnail|profile[-_ ]?pictures?|(?:^|\/)(?:img|images?|assets|static|public)\/(?:meta|og|share|social)(?:[-_]?(?:image|card|default))?\.(?:jpe?g|png|webp)$|author[-_ ]?(?:bio[-_ ]?)?(?:photo|image|pic)|avatar)/i;
/* …and a picture its newsroom serves with a mark laid over it: Channel NewsAsia's address for a photograph names the layer,
   ".../fl_relative,g_south_east,l_mediacorp:cna:watermark:2024-04:reuters_1,w_0.1/…", and it was on offer as the card of
   Bangladesh's unrest and opened its Reel (2026-12-29). A mark is never cut off a picture to use it; the picture is left.
   (The same night a reporter's own portrait, ".../author-bio-photo.jpg", stood in the spacewalk's Reel: the line above.) */
const MARK_LAID_OVER = /[/,]l_[\w:.-]*watermark/i;

export function isFurniture(url) {
  const path = String(url || '').split('?')[0];
  let host = '';
  try { host = new URL(String(url)).hostname; } catch { /* not an address: judged by its path */ }
  return FURNITURE.test(path) || NO_PICTURE_OF_ITS_OWN.test(path) || ITS_MARK_ON_IT.test(path) || GRAPHICS_ONLY.test(host)
    || STAMPED.test(host) || SHARE_CARD.test(path) || NOT_NEWS_BY_NAME.test(path) || MARK_LAID_OVER.test(path);
}

/* A picture a newsroom has put its own name on for sharing — and the same
 * picture without it.
 *
 * "Anthropic restricts new AI models over hacking fears…" was on offer on
 * 2026-12-09 with BBC NEWS across the corner of its picture. The story had
 * come by an aggregator's address, so there was no picture from the feed and
 * the article's og:image was used: ".../news/1024/branded_news/2fa6/live/
 * <id>.jpg", the copy the BBC marks for other people's timelines. The copy
 * its own page and feed show is ".../ace/standard/1024/cpsprodpb/2fa6/live/
 * <id>.jpg" — every BBC picture this channel had used before was that one.
 * Nothing this channel publishes names a newsroom, so the marked copy is
 * never used: it is asked for without the mark, and where that fails the
 * card goes without a picture. */
// Detik's own address for a photograph with its name and a coloured band across the foot of it, ".../api/wm/2026/12/31/…": in the East Java
// earthquake's Reel (31 December 2026). The other newsrooms' photographs of the same school had nothing on them.
const ITS_MARK_ON_IT = /ichef\.bbci\.co\.uk\/.*\/branded_[a-z]+\/|\.detik\.net\.id\/api\/wm\//i;
export function withoutItsMark(url) {
  return String(url || '').replace(/(ichef\.bbci\.co\.uk)\/(?:news|ace\/standard)\/(\d{2,4})\/branded_[a-z]+\//i, '$1/ace/standard/$2/cpsprodpb/')
    // …and a trade page's name laid over its picture, which is asked for in
    // the address: ".../thumb/msid-…,width-1200,height=627,overlay-etbfsi,…".
    .replace(/(etb2bimg\.com\/[^?#]*?),overlay-[a-z0-9]+/i, '$1');
}

/* The picture named in the page's structured data.
 *
 * Checked after the meta tags, not instead of them: og:image is what the
 * social platforms read, so it is the one outlets keep correct. But a
 * schema.org NewsArticle block carries an `image` too, and on several of the
 * Indian outlets in this channel's feeds it is the ONLY place a picture is
 * declared — the page has no og:image at all, and the story went out over a
 * gradient while its photograph sat in a script tag.
 *
 * schema.org allows image to be a string, an array, an ImageObject, or an
 * array of those, and the block may be a @graph of several things. So this
 * walks whatever it parses rather than assuming a shape. A page that will not
 * parse is skipped: malformed JSON-LD is common and is not worth a throw.
 */
const LD = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

export function imageUrlsFromLd(html) {
  const out = [];
  const walk = node => {
    if (!node || out.length > 8) return;
    if (Array.isArray(node)) { for (const n of node) walk(n); return; }
    if (typeof node !== 'object') return;
    const img = node.image ?? node.thumbnailUrl ?? node.contentUrl;
    for (const one of (Array.isArray(img) ? img : [img])) {
      if (typeof one === 'string') out.push(one);
      else if (one && typeof one === 'object' && typeof one.url === 'string') out.push(one.url);
    }
    // @graph, and nested publisher/author objects that carry logos we skip
    // later as furniture.
    for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement'])
      if (node[key]) walk(node[key]);
  };

  for (const m of String(html || '').matchAll(LD)) {
    let parsed;
    try { parsed = JSON.parse(m[1].trim()); } catch { continue; }
    walk(parsed);
  }
  return out;
}

/* Pull the declared image out of a page, resolved to an absolute URL. */
export function imageUrlFrom(html, pageUrl) {
  const text = String(html || '');
  const absolute = raw => {
    const cleaned = String(raw || '').trim().replace(/&amp;/g, '&');
    if (!cleaned) return null;
    let abs;
    try { abs = new URL(cleaned, pageUrl).toString(); } catch { return null; }
    if (!/^https?:/i.test(abs)) return null;
    abs = withoutItsMark(abs);
    return isFurniture(abs) ? null : abs;
  };

  for (const re of META) {
    const m = text.match(re);
    if (!m) continue;
    const abs = absolute(m[1]);
    if (abs) return abs;
  }
  // Nothing in the meta tags. The structured data is the last place a page
  // declares its own picture, and for some outlets it is the only one.
  for (const raw of imageUrlsFromLd(text)) {
    const abs = absolute(raw);
    if (abs) return abs;
  }
  return null;
}

/* Every photograph a page declares or sets into its story, for a moving Reel
 * that cuts between pictures (the owner, 2026-12-19: "always try to get more
 * pictures or videos").
 *
 * Its og:image and twitter:image (a page may name several), the images in
 * its structured data, and the photographs inside the story's own <figure>s
 * that carry a caption — a <figure> with a <figcaption> is a newsroom
 * showing a picture of what it is reporting; a related story's thumbnail is
 * a link in a list, not a captioned figure. Of a srcset, the widest. Each
 * absolute, without a newsroom's mark where it can be asked for without
 * (withoutItsMark), never furniture, each once, in that order. Pure. */
const ALL_META = [
  /<meta[^>]+(?:property|name)=["'](?:og:image(?::url)?|twitter:image(?::src)?)["'][^>]+content=["']([^"']+)["']/gi,
  /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image(?::url)?|twitter:image(?::src)?)["']/gi,
];
const FIGURE = /<figure\b[^>]*>([\s\S]*?)<\/figure>/gi;
function widest(srcset) {
  let best = null, bw = -1;
  for (const part of String(srcset || '').split(/,\s+(?=\S)/)) {
    const [u, w] = part.trim().split(/\s+/);
    const n = parseInt(w, 10) || 0;
    if (u && n >= bw) { best = u; bw = n; }
  }
  return best;
}
/* The photographs in a page's structured data — its `image`, never a video's
   thumbnail. On 2026-12-19 France 24's report of Japan's defence budget
   carried its broadcast in a VideoObject, and that thumbnail — a frame of
   its newscast, ticker and presenter and all — was the second picture of a
   Reel. A frame of somebody's television is a screenshot with their name on
   it. Pure. */
function photosFromLd(html) {
  const out = [];
  const isVideo = n => /video|clip|broadcast|movie/i.test([].concat(n?.['@type'] || []).join(' '));
  const walk = node => {
    if (!node || out.length > 8) return;
    if (Array.isArray(node)) { for (const n of node) walk(n); return; }
    if (typeof node !== 'object' || isVideo(node)) return;
    for (const one of [].concat(node.image || [])) {
      if (typeof one === 'string') out.push(one);
      else if (one && typeof one === 'object' && !isVideo(one) && typeof one.url === 'string') out.push(one.url);
    }
    // (Not itemListElement: a list in a page's data is of other stories, each with its own picture.)
    for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage']) if (node[key]) walk(node[key]);
  };
  for (const m of String(html || '').matchAll(LD)) {
    let parsed;
    try { parsed = JSON.parse(m[1].trim()); } catch { continue; }
    walk(parsed);
  }
  return out;
}
/* Asked for at the size of a stamp: a link to another story, captioned with its headline. Three of seven pictures in
   the Mandhana Reel (2026-12-23) were such, one of them of the match before. */
const STRIP = /[?&](?:h|height|w|width)=(?:[1-9]?\d|1\d\d|2[0-3]\d)(?!\d)/i;
const TELEVISION = /\/videos?\/|video[-_]?thumb|\/thumbnails?\/|ytimg\.com|\/vi\/[A-Za-z0-9_-]{11}\//i;
/* A figure that is the way to another story: its picture is inside a link to another page, or its caption is one. A film
   star and an actress, off the foot of a Telugu paper's page, stood over a school bus that had fallen into a gorge
   (2026-12-24): each a captioned figure, each another story's. A link to the picture itself, to this page, or to another
   site — a credit — is none. Pure. */
export function leadsAway(fig, before, pageUrl) {
  const words = h => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
  const elsewhere = href => {
    let to, here;
    try { here = new URL(pageUrl); to = new URL(String(href || '').replace(/&amp;/g, '&'), pageUrl); } catch { return false; }
    const host = u => u.hostname.replace(/^www\./, ''), path = u => u.pathname.replace(/\/+$/, '');
    return /^https?:$/.test(to.protocol) && host(to) === host(here) && path(to) !== path(here) && path(to) !== '' && !/\.(?:jpe?g|png|webp|avif|gif)$/i.test(to.pathname);
  };
  const opened = String(before || '').slice(-1500), at = opened.toLowerCase().lastIndexOf('<a ');
  if (at >= 0 && !/<\/a>/i.test(opened.slice(at)) && elsewhere(opened.slice(at).match(/href=["']([^"']+)["']/i)?.[1])) return true;
  const caption = words(String(fig).match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1]);
  for (const m of String(fig).matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi))
    if (elsewhere(m[1]) && (/<img\b/i.test(m[2]) || (caption && words(m[2]).length >= caption.length * 0.8))) return true;
  return false;
}
/* A picture named for the one who wrote the page is that writer's portrait. The tiny shrew of Colorado (2026-12-26) had, among its
   four, "bron.png": Bronwyn, who wrote the report, and shown while the voice named the scientist. The page says who wrote it; a file
   whose every word is the writer's name, or how it begins, is theirs. Pure. */
export function writersOf(html) {
  const text = String(html || ''), names = [];
  const name = v => { if (typeof v === 'string') names.push(v); else if (Array.isArray(v)) v.forEach(name); else if (v && typeof v === 'object') name(v.name); };
  const walk = n => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === 'object') { name(n.author); walk(n['@graph']); walk(n.mainEntity); } };
  for (const m of text.matchAll(LD)) { try { walk(JSON.parse(m[1].trim())); } catch { /* not ours to mend */ } }
  for (const m of text.matchAll(/<meta\b[^>]*(?:name|property)=["'](?:author|article:author|parsely-author|sailthru\.author)["'][^>]*>/gi)) name(m[0].match(/content=["']([^"']+)["']/i)?.[1]);
  return [...new Set(names.map(n => n.trim()).filter(n => n && !/^https?:/i.test(n)))].slice(0, 12);
}
const NO_NAME = /^(?:head|shot|headshot|photo|image|img|pic|portrait|bio|staff|reporter|writer|small|large|square|crop|cropped|final|copy|new|web|bw|jpe?g|png|webp|scaled|edited)$/;
export function isTheWriter(url, writers = []) {
  const words = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/).filter(Boolean);
  let base; try { base = decodeURIComponent(new URL(url).pathname.split('/').pop() || ''); } catch { return false; }
  const said = words(base.replace(/\.[a-z0-9]{2,5}$/i, '')).filter(w => w.length > 1 && !NO_NAME.test(w));
  return said.some(w => w.length >= 4) && writers.some(n => { const own = words(n); return said.every(w => own.some(o => o === w || (w.length >= 4 && o.startsWith(w))) || w === own.join('')); });
}
export function imagesFrom(html, pageUrl, { most = 12, gallery = false } = {}) {
  const text = String(html || '');
  const out = [];
  const writers = writersOf(text);
  const add = raw => {
    const cleaned = String(raw || '').trim().replace(/&amp;/g, '&');
    if (!cleaned || /^data:/i.test(cleaned) || out.length >= most) return;
    let abs;
    try { abs = new URL(cleaned, pageUrl).toString(); } catch { return; }
    if (!/^https?:/i.test(abs)) return;
    abs = withoutItsMark(abs);
    if (!isFurniture(abs) && !TELEVISION.test(abs) && !isTheWriter(abs, writers) && !out.includes(abs)) out.push(abs);
  };
  for (const re of ALL_META) for (const m of text.matchAll(re)) add(m[1]);
  for (const raw of photosFromLd(text)) add(raw);
  for (const m of text.matchAll(FIGURE)) {
    const fig = m[1];
    // A captioned figure that is a player holds a frame of television.
    if (!/<figcaption\b/i.test(fig) || /<(?:video|iframe)\b|player|data-video/i.test(fig)) continue;
    if (leadsAway(fig, text.slice(Math.max(0, m.index - 1500), m.index), pageUrl)) continue;
    const img = fig.match(/<img\b[^>]*>/i)?.[0] || fig.match(/<source\b[^>]*>/i)?.[0];
    if (!img) continue;
    const attr = name => img.match(new RegExp(`\\s${name}=["']([^"']+)["']`, 'i'))?.[1];
    const at = widest(attr('srcset') || attr('data-srcset')) || attr('data-src') || attr('data-lazy-src') || attr('src');
    if (!STRIP.test(String(at || '').replace(/&amp;/g, '&'))) add(at);
  }
  /* A gallery (`gallery`: a page named by hand, whose every picture is looked at before it is shown): its photographs stand in plain
     paragraphs, the words under each in another, and no <figure> says which is which. The world's biggest ice park had two
     photographs in its Reel and one of them six times, with three agencies' galleries named for it (2026-12-25). A picture that is the
     way to another page is still another story's, and a small one is a button. Only where the page has said of fewer than three, and only
     a page called a gallery by hand ("gallery:https://…"): a video's page gave a red panda and a polar bear, the same hour. Pure. */
  if (gallery && out.length < 3) for (const m of text.matchAll(/<img\b[^>]*>/gi)) {
    const attr = name => m[0].match(new RegExp(`\\s${name}=["']([^"']+)["']`, 'i'))?.[1], wide = parseInt(attr('width'), 10);
    if (wide && wide < 300) continue;
    if (leadsAway('', text.slice(Math.max(0, m.index - 1500), m.index), pageUrl)) continue;
    const at = widest(attr('srcset') || attr('data-srcset')) || attr('data-src') || attr('data-lazy-src') || attr('src');
    if (/\.(?:jpe?g|webp)(?:[?!]|$)/i.test(String(at || '')) && !STRIP.test(String(at).replace(/&amp;/g, '&'))) add(at);
  }
  return out;
}

/* The same, for an article by its address: fetched as imageFromArticle
   fetches (or read from the copy already kept), all its pictures, with the
   credit and the page each came from. Never throws. */
export async function imagesFromArticle(link, { source = '', fetchImpl = fetch, timeoutMs = 8000, cacheDir = null, gallery = false } = {}) {
  if (!link || !/^https?:/i.test(link)) return [];
  try {
    const page = await fetchPage(link, { fetchImpl, timeoutMs, ...(cacheDir ? { cacheDir } : {}) });
    if (!page.ok) return [];
    const credit = creditFor(source, link);
    return imagesFrom(page.html.slice(0, 400_000), page.url || link, { gallery })
      .map(url => ({ url, credit, licence: 'publisher', pageUrl: link }));
  } catch { return []; }
}

/* The outlet's name, for the credit line. Falls back to the host, because a
   picture whose source cannot be named does not go on a card. */
export function creditFor(source, pageUrl) {
  const named = String(source || '').split('·')[0].trim();
  if (named) return `Photo: ${named}`;
  try { return `Photo: ${new URL(pageUrl).hostname.replace(/^www\./, '')}`; }
  catch { return null; }
}

/* The picture a page that has been read declares, as a result. */
function fromPage(html, pageUrl, link, source) {
  const url = imageUrlFrom(html, pageUrl);
  if (!url) return { image: null, error: 'the article declares no picture' };

  const credit = creditFor(source, link);
  if (!credit) return { image: null, error: 'no outlet to credit the picture to' };

  return {
    image: {
      url,
      credit,
      // Said plainly in the data: this is the outlet's own photograph, used
      // without a licence, and the approval issue shows it as such.
      licence: 'publisher',
      pageUrl: link,
      source: String(source || '').split('·')[0].trim() || null,
    },
    error: null,
  };
}

/* Fetch the article and read the picture it declares.
 *
 * Never throws: a story with no picture is a story over a backdrop, and a
 * run that dies because one newspaper was slow is a run with no post. */
export async function imageFromArticle(link, {
  source = '', fetchImpl = fetch, timeoutMs = 8000, cacheDir = null,
} = {}) {
  if (!link || !/^https?:/i.test(link))
    return { image: null, error: 'the story carries no link to read' };

  /* The page may have been opened already in this run, to read what the
     article says (lib/reading.mjs). Then it is not asked for again: the
     copy that was kept is read — lib/pages.mjs says why that matters. */
  if (cacheDir) {
    const page = await fetchPage(link, { fetchImpl, timeoutMs, cacheDir });
    if (!page.ok) return { image: null, error: page.error || 'not read' };
    return fromPage(page.html.slice(0, 200_000), page.url || link, link, source);
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(link, {
      signal: ctrl.signal,
      redirect: 'follow',
      // A browser's headers. This used to identify itself as a bot, and a
      // handful of outlets answer 403 to one — their stories went out over a
      // gradient while the photograph sat on a page we had declined to read.
      // The owner's decision; the reasoning is in lib/agent.mjs and reversing
      // it is one line there.
      headers: browserHeaders(),
    });
    if (!res.ok) return { image: null, error: `HTTP ${res.status}` };

    // Only the head is needed — og:image lives in it — and some front pages
    // are megabytes of markup.
    const html = (await res.text()).slice(0, 200_000);
    return fromPage(html, res.url || link, link, source);
  } catch (err) {
    return { image: null,
             error: err?.name === 'AbortError' ? 'timed out' : String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

/* Feeds hand over thumbnails, not photographs.
 *
 * BBC named its picture in its RSS and it was 240 pixels wide — five
 * kilobytes, rejected as furniture, which was the right call about the wrong
 * thing. The size is in the URL, as it is for most news CDNs, so ask for a
 * bigger one. A guess that 404s costs one request and falls through to the
 * next candidate, which is why the original is always kept as the fallback.
 */
export function biggerVariants(url) {
  const out = [];
  const u = String(url || '');
  if (!u) return out;

  // BBC ichef: /ace/standard/240/cpsprodpb/... and /news/640/...
  if (/ichef\.bbci\.co\.uk/.test(u)) {
    const bumped = u.replace(/\/(\d{2,4})\/(?=cpsprodpb|ace|news)/, '/1024/')
                    .replace(/\/(standard|news)\/(\d{2,4})\//, '/$1/1024/');
    if (bumped !== u) out.push(bumped);
  }
  // TownNews (hundreds of local papers): the whole photograph is kept, and ?crop= cuts a card from it — which took the
  // top off a woman's head in the pelican's Reel (2026-12-22).
  if (/^https?:\/\/bloximages\.[^/]*townnews\.com\/[^?]+\?(?:.*&)?crop=/i.test(u)) return [u.replace(/\?.*$/, '')];
  // Wikipedia's pages show a photograph 500 across, or 960, and keep the whole of it one folder up: a 500-wide rocket held the
  // capsule's Reel under "sharper pictures", and a 500-wide batter the thrown bat's (2026-12-29). A copy 1,920 across is asked for
  // first (it is refused where the photograph is smaller than that), and then the photograph as it was sent in.
  const wiki = /^(https?:\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/[\w-]+\/)thumb\/(\w\/\w\w\/[^/]+)\/(\d{2,4})px-[^/?]+/i.exec(u);
  if (wiki && +wiki[3] < 1280) out.push(u.replace(/\/\d{2,4}px-/, '/1920px-'), `https://upload.wikimedia.org/wikipedia/${/wikipedia\/([\w-]+)\//.exec(u)[1]}/${wiki[2]}`);
  // Phys.org sends 800 across from its first shelf and keeps the whole photograph on another (Curiosity's selfie, 2026-12-27).
  const phys = /^https?:\/\/scx\d\.b-cdn\.net\/csz\/news\/\w+\/(\d{4}\/[^/?]+)$/i.exec(u);
  if (phys) out.push(`https://scx2.b-cdn.net/gfx/news/hires/${phys[1]}`);
  // Crex (cricket) asks its shelf for a middling copy, ?type=mq; the photograph itself is at the address without it (Uday Saharan, 2026-12-27).
  if (/^https?:\/\/onecricketnews\.akamaized\.net\/[^?]+\?type=mq$/i.test(u)) out.push(u.replace(/\?.*$/, ''));
  // WordPress again: ?resize=770,433 is a card cut from the whole photograph, which is at the address without it. The first pictures of
  // NASA's Roman telescope came at 770 across when the newsroom held them whole (2026-12-25).
  if (/\/wp-content\/uploads\/[^?]+\.(?:jpe?g|webp)\?(?:.*&)?(?:resize|fit|crop)=/i.test(u)) out.push(u.replace(/\?.*$/, ''));
  // A width in the query: ?w=240, &width=320
  /* …and the height with it. The Australian broadcaster was asked for 862×485 made 1200 wide and 485 tall, and sent just that: the people of
     Kyiv, and a botanist, a third wider than they are (2026-12-26, seen after the Reel was passed). Elsewhere the same asks for a strip. */
  const wide = /[?&](?:w|width|size)=(\d{2,4})\b/i.exec(u);
  if (wide) out.push(u.replace(/([?&](?:w|width|size)=)\d{2,4}\b/gi, '$11200')
    .replace(/([?&](?:h|height)=)(\d{2,4})\b/gi, (_, k, h) => k + Math.round(h * 1200 / wide[1])));
  // A width written into the path of an image service: ".../upload/c_thumb,q_auto,w_700,f_jpg/media/…" — 700 across where the same address
  // gives 1600 (a nurse's hands in Congo's Reel, 2026-12-26). The height, where it is said, goes up with it.
  const said = /\/(?:image\/)?upload\/[^/]*?\bw_(\d{2,4})\b/i.exec(u);
  if (said && +said[1] < 1200) out.push(u.replace(/\/upload\/[^/]+/i, m => m.replace(/\bw_\d+/, 'w_1600').replace(/\bh_(\d+)/, (_, h) => 'h_' + Math.round(h * 1600 / said[1]))));
  // Australia's local papers: ".../transform/v1/crop/frm/…/r0_72_3840_2088_w1200_h630_fmax.jpg" is a piece 3,840 across sent at 1,200. The
  // piece says its own size: ask for it at up to 2,400 (the cheque of the man of 81, 720 across once its blurred sides were cut, 2026-12-27).
  const piece = /(\/transform\/v1\/crop\/frm\/.*\/r(\d+)_(\d+)_(\d+)_(\d+))_w(\d{2,4})_h\d{2,4}(?=_)/i.exec(u);
  if (piece) {
    const across = piece[4] - piece[2], down = piece[5] - piece[3], w = Math.min(2400, across);
    if (w > +piece[6] && down > 0) out.push(u.replace(piece[0], `${piece[1]}_w${w}_h${Math.round(w * down / across)}`));
  }
  // WordPress and friends: name-150x150.jpg is a generated thumbnail and the
  // original sits beside it without the suffix.
  if (/-\d{2,4}x\d{2,4}\.(jpe?g|png|webp)$/i.test(u))
    out.push(u.replace(/-\d{2,4}x\d{2,4}(\.(?:jpe?g|png|webp))$/i, '$1'));
  // A size segment in the path: /thumb/320/ or /resize/400/
  if (/\/(thumb|thumbs|resize|crop|w)\/\d{2,4}\//i.test(u))
    out.push(u.replace(/\/(thumb|thumbs|resize|crop|w)\/\d{2,4}\//i, '/$1/1200/'));

  return [...new Set(out)].filter(x => x !== u);
}
