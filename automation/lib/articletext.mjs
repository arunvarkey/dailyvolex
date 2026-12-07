/* What the article itself says.
 *
 * The second card was made from what a feed carries, and a feed carries very
 * little: a headline and, with luck, one sentence. On the day this was
 * written thirteen of the evening's thirty-eight stories had no second line
 * at all and none had more than one — while the newspaper the owner was
 * comparing with had put two paragraphs on its own card for the same story,
 * naming the judges and the date of the hearing. Every one of those facts
 * was on a page this channel already opens to find the photograph.
 *
 * So the page is read. This file finds the article's own paragraphs in it —
 * and nothing else that is on the page, which is most of the page: menus,
 * captions, "also read", the cookie notice, six other stories' teasers.
 *
 * HOW IT KNOWS WHICH PARAGRAPHS ARE THE ARTICLE. Two ways, and where both
 * are there each is made to agree with the other:
 *
 *   – Most newsrooms declare the article's text in the page's structured
 *     data (schema.org `articleBody`), for search engines. It is the text
 *     and only the text. But it is one run of words: where the paragraphs
 *     and the cross-heads fell is often lost, and a cross-head run into the
 *     sentence after it is a sentence nobody wrote.
 *   – The page's own <p> elements keep every paragraph whole. But a page
 *     has hundreds, and most are not the article.
 *
 *   A paragraph is the article's when it is a <p> on the page AND its words
 *   are in the declared text. Where a page declares no text, the article is
 *   the densest run of real paragraphs on a page that says it is an article;
 *   where it has no paragraphs (drawn by script), the declared text is used,
 *   cut where the newsroom cut it.
 *
 * AND THAT IT IS THE RIGHT ARTICLE. A link can land on a consent page, a
 * "story not found", a live blog or the front page. So what was found has
 * to be about the headline the link came with — most of that headline's own
 * words have to be in it — or it is not used.
 *
 * Nothing here writes or joins anything. It returns paragraphs as they were
 * published, or nothing. Pure: a page in, paragraphs out.
 */

import { keyWords } from './select.mjs';
import { splitSentences } from './voice.mjs';

/* ── Text out of markup ──────────────────────────────────────────── */

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', sbquo: '‚', bdquo: '„',
  mdash: '—', ndash: '–', hellip: '…', middot: '·', bull: '•',
  pound: '£', euro: '€', cent: '¢', yen: '¥', deg: '°', times: '×',
  frac12: '½', frac14: '¼', frac34: '¾', copy: '©', reg: '®', trade: '™',
  eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', aacute: 'á', agrave: 'à',
  acirc: 'â', auml: 'ä', atilde: 'ã', aring: 'å', ccedil: 'ç', ntilde: 'ñ',
  iacute: 'í', igrave: 'ì', icirc: 'î', iuml: 'ï', oacute: 'ó', ograve: 'ò',
  ocirc: 'ô', ouml: 'ö', otilde: 'õ', oslash: 'ø', uacute: 'ú', ugrave: 'ù',
  ucirc: 'û', uuml: 'ü', szlig: 'ß', Eacute: 'É', Aacute: 'Á', Ouml: 'Ö',
  Uuml: 'Ü', Ccedil: 'Ç', shy: '', zwj: '', zwnj: '', ensp: ' ', emsp: ' ', thinsp: ' ',
  lrm: '', rlm: '', prime: '′', Prime: '″', minus: '−', laquo: '«', raquo: '»',
};

/* A character reference, as the character. One it does not know is returned
   as null — and the paragraph it is in is then not used at all: "India s"
   for "India’s" is a sentence the newsroom did not publish. */
export function decodeEntities(text) {
  let unknown = false;
  const out = String(text || '').replace(/&(#[xX][0-9a-fA-F]{1,6}|#\d{1,7}|[A-Za-z][A-Za-z0-9]{1,30});/g, (whole, ref) => {
    if (ref[0] === '#') {
      const n = /^#x/i.test(ref) ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      if (!Number.isFinite(n) || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) { unknown = true; return ''; }
      if (n < 32 || (n >= 127 && n < 160)) return ' ';
      return String.fromCodePoint(n);
    }
    if (Object.hasOwn(NAMED, ref)) return NAMED[ref];
    unknown = true;
    return whole;
  });
  return unknown ? null : out;
}

/* A fragment of markup as the words a reader sees. Null when it cannot be
   read faithfully. */
export function textOf(fragment) {
  const bare = String(fragment || '')
    // A <q> is drawn with quotation marks that are nowhere in the text. Left
    // as it was, somebody's words become the channel's own.
    .replace(/<q\b[^>]*>/gi, '“').replace(/<\/q\s*>/gi, '”')
    .replace(/<br\s*\/?>/gi, ' ')
    /* Words a page hides from the eye and keeps for a screen reader — a
       link's ", external", "opens in new tab" — are not the article's:
       "…Duran Duran's Girls on Film, external, to … Two Tribes, external."
       was printed as a sentence. */
    .replace(/<(span|em|i|b|small|abbr)\b[^>]*\bclass=["'][^"']*(?:visually-?hidden|VisuallyHidden|sr-only|screen-?reader|offscreen|a11y-hidden)[^"']*["'][^>]*>[^<]*<\/\1\s*>/gi, '')
    .replace(/<[^>]*>/g, '');
  const text = decodeEntities(bare);
  if (text === null) return null;
  return text
    .replace(/\\+(["'“”‘’])/g, '$1')              // a quotation mark escaped once too often
    .replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, '')     // soft hyphens, zero-widths
    .replace(/[\s\u00a0\u2000-\u200a\u202f\u3000]+/g, ' ')
    .trim();
}

const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* ── What the page declares ──────────────────────────────────────── */

const ARTICLE_TYPE = /article$|^report$|blogposting$/i;
const LIVE_TYPE = /liveblog/i;

function ldNodes(html) {
  const out = [];
  const re = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const raw = m[1].trim().replace(/^<!\[CDATA\[|\]\]>$/g, '');
    let data = null;
    try { data = JSON.parse(raw); }
    catch {
      // A newline typed inside a string is the usual reason it will not
      // parse, and the usual place is the article's text. Kept as a mark of
      // where the paragraph ended rather than thrown away.
      try { data = JSON.parse(mendStrings(raw)); } catch { data = null; }
    }
    if (data) out.push(data);
  }
  return out;
}

/* Line ends and tabs typed raw inside a JSON string, written the way JSON
   wants them. Outside a string they are left alone. */
function mendStrings(raw) {
  let out = '', inside = false, escaped = false;
  for (const ch of raw) {
    if (inside) {
      if (escaped) { escaped = false; out += ch; continue; }
      if (ch === '\\') { escaped = true; out += ch; continue; }
      if (ch === '"') { inside = false; out += ch; continue; }
      if (ch === '\n') { out += '\\n'; continue; }
      if (ch === '\r') continue;
      if (ch < ' ') { out += ' '; continue; }
      out += ch;
    } else {
      if (ch === '"') inside = true;
      out += ch;
    }
  }
  return out;
}

function walk(node, visit, depth = 0) {
  if (!node || depth > 6) return;
  if (Array.isArray(node)) { for (const n of node) walk(n, visit, depth + 1); return; }
  if (typeof node !== 'object') return;
  visit(node);
  for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage', 'hasPart', 'itemListElement', 'item'])
    if (node[key] && typeof node[key] === 'object') walk(node[key], visit, depth + 1);
}

const typesOf = node => [].concat(node?.['@type'] || []).map(String);

/* The article as the page's structured data declares it.
 *   { body, article, live }  — body is the declared text, with a newline
 *   wherever the newsroom ended a paragraph, or null. */
export function declared(html) {
  let body = null, article = false, live = false;
  for (const data of ldNodes(html)) {
    walk(data, node => {
      const types = typesOf(node);
      if (types.some(t => LIVE_TYPE.test(t))) live = true;
      const isArticle = types.some(t => ARTICLE_TYPE.test(t));
      if (isArticle) article = true;
      const raw = node.articleBody;
      if (isArticle && typeof raw === 'string' && raw.length >= 200 && raw.length > (body?.length || 0)) body = raw;
    });
  }
  return { body, article, live };
}

/* The declared text as paragraphs: cut where the newsroom cut it, and only
   there. */
function declaredParagraphs(body) {
  const cut = String(body || '')
    .replace(/<\/(?:p|div|h[1-6]|li)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .split(/\r?\n+/);
  const out = [];
  for (const piece of cut) {
    // Declared text is very often escaped twice: "&amp;rsquo;" in the page.
    const once = textOf(piece);
    const text = once !== null && /&(?:#\d+|#x[0-9a-f]+|[a-z]+);/i.test(once) ? textOf(once) : once;
    if (text) out.push(text);
  }
  return out;
}

const metaOf = (html, names) => {
  for (const name of names) {
    const a = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]+content=(?:"([^"]*)"|'([^']*)')`, 'i').exec(html);
    const b = a || new RegExp(`<meta[^>]+content=(?:"([^"]*)"|'([^']*)')[^>]+(?:property|name)=["']${name}["']`, 'i').exec(html);
    const got = b && textOf(b[1] ?? b[2] ?? '');
    if (got) return got;
  }
  return null;
};

/* ── The page's own paragraphs ───────────────────────────────────── */

/* Parts of a page that are never the article. Taken out whole before any
   paragraph is looked for. */
const NOT_ARTICLE = ['script', 'style', 'noscript', 'svg', 'figure', 'figcaption', 'aside', 'nav', 'footer',
  'form', 'button', 'iframe', 'template', 'blockquote', 'select', 'table', 'header', 'ul', 'ol', 'dl'];

/* The outermost <article> elements of a page, as stretches of it. A page
   nests them — a teaser for another story is an <article> too — so the
   opening and closing tags are counted rather than paired up by eye. */
function articleSpans(page) {
  const spans = [];
  const re = /<(\/?)article\b[^>]*>/gi;
  let depth = 0, from = 0, m;
  while ((m = re.exec(page))) {
    if (!m[1]) { if (depth === 0) from = m.index; depth++; }
    else if (depth > 0 && --depth === 0) spans.push([from, re.lastIndex]);
  }
  // One left open runs to the end of the page.
  if (depth > 0) spans.push([from, page.length]);
  return spans;
}

/* What an element's own labels say it is, when they say it is not the
   article: a caption, a credit, a byline, a pull-quote, a pointer to
   another story, a box asking for a subscription. Read from the words a
   site's own developers gave it — class, id and the like — a word at a
   time, so that "caption" and "image-caption" are found and "recaptioned"
   is not. */
const LABELS = /\b(?:class|id|data-testid|data-component|data-type|itemprop|role|aria-label)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const NOT_PROSE = new RegExp('^(?:' + [
  'fig', 'figure', 'figcaption', 'caption', 'captions', 'credit', 'credits', 'byline', 'author', 'authors', 'timestamp',
  'dateline', 'promo', 'promos', 'related', 'recommended', 'recommendation', 'recommendations', 'teaser', 'teasers',
  'newsletter', 'subscribe', 'subscription', 'disclaimer', 'copyright', 'breadcrumb', 'breadcrumbs', 'advert',
  'advertisement', 'ad', 'ads', 'sponsor', 'sponsored', 'pullquote', 'quote', 'blockquote', 'trending', 'mostread',
  'alsoread', 'readmore', 'paywall', 'cookie', 'cookies', 'consent', 'image', 'images', 'img', 'photo', 'photos',
  'picture', 'gallery', 'video', 'embed', 'tweet', 'twitter', 'instagram', 'facebook', 'youtube',
  // A summary a machine wrote, set above the article and labelled as one.
  // It is on the newsroom's page and it is not the newsroom's reporting.
  'aisummary', 'aibadge', 'keypoints', 'takeaways', 'keytakeaways', 'highlights', 'gist', 'tldr',
].join('|') + ')$');
function saysNotProse(attributes) {
  for (const m of String(attributes || '').matchAll(LABELS)) {
    const words = (m[1] ?? m[2] ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    // "most-read", "also_read", "read-more", "pull-quote": two words that are one.
    const pairs = words.slice(1).map((w, i) => words[i] + w);
    if ([...words, ...pairs].some(w => NOT_PROSE.test(w))) return true;
  }
  return false;
}
const VOID = new Set(['br', 'img', 'hr', 'input', 'meta', 'link', 'source', 'wbr', 'area', 'base', 'col', 'embed', 'track', 'param']);
/* How near an element has to be for its label to be about this paragraph:
   itself, its parent, or the two outside that. A label further out is on
   something that holds the whole article. */
const NEAR = 3;

/* Every <p> of the page that could be part of an article, in order:
 *   text       the words a reader sees
 *   links      how much of it is link text, 0 to 1 — all of it, when the
 *              whole paragraph sits inside a link (a teaser card)
 *   headed     a heading came between the paragraph before and this one
 *   within     which outermost <article> it is in, or -1
 *   furniture  it, or something close round it, is labelled as not prose
 *   path       those labels, for whoever is finding out why
 */
export function paragraphsOf(html) {
  let page = String(html || '').replace(/<!--[\s\S]*?-->/g, ' ');
  for (const tag of NOT_ARTICLE)
    page = page.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, 'gi'), ' ');
  const spans = articleSpans(page);
  const out = [];
  /* One pass over the page's tags, keeping what is open. It does not have
     to be a parser: it has to know, at each <p>, what that <p> is inside. */
  const open = [];
  const tags = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g;
  let m, headed = false;
  while ((m = tags.exec(page))) {
    const name = m[2].toLowerCase();
    if (m[1]) {                                   // a closing tag
      const i = open.map(o => o.name).lastIndexOf(name);
      if (i >= 0) open.length = i;
      continue;
    }
    if (/^h[1-6]$/.test(name)) headed = true;
    if (name !== 'p') {
      if (!VOID.has(name) && !/\/\s*$/.test(m[3])) open.push({ name, not: saysNotProse(m[3]), label: labelOf(name, m[3]) });
      continue;
    }
    // A paragraph: everything up to where it closes.
    const closes = /<\/p\s*>/gi;
    closes.lastIndex = tags.lastIndex;
    const end = closes.exec(page);
    if (!end) break;
    const inner = page.slice(tags.lastIndex, end.index);
    const at = m.index, stop = closes.lastIndex;
    tags.lastIndex = stop;
    const wasHeaded = headed;
    headed = false;
    // A <p> with a block inside it is a wrapper, not a paragraph.
    if (/<(?:div|section|article|p)\b/i.test(inner)) continue;
    const near = open.slice(-NEAR);
    const furniture = saysNotProse(m[3]) || near.some(o => o.not);
    const path = [...near.map(o => o.label), labelOf('p', m[3])].join(' > ');
    const text = textOf(inner);
    // Text that cannot be read faithfully is still a place the run breaks.
    if (text === null) { out.push({ text: '', at, end: stop, links: 0, headed: wasHeaded, within: -1, furniture: true, path }); continue; }
    if (!text) continue;
    let linked = 0;
    for (const a of inner.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a\s*>/gi)) linked += (textOf(a[1]) || '').length;
    out.push({
      text, at, end: stop, headed: wasHeaded, furniture, path,
      links: open.some(o => o.name === 'a') ? 1 : text.length ? linked / text.length : 0,
      within: spans.findIndex(([a, b]) => at >= a && at < b),
    });
  }
  return out;
}
function labelOf(name, attributes) {
  const said = [...String(attributes || '').matchAll(LABELS)].map(x => (x[1] ?? x[2] ?? '').trim()).filter(Boolean);
  return said.length ? `${name}.${said.join(' ').replace(/\s+/g, '.').slice(0, 60)}` : name;
}

/* A paragraph of prose: long enough to be one, ended like one, and not a
   link dressed as a sentence. */
const ENDED = /[.!?]["”’')\]]*$/;
const prose = p => p.text.length >= 80 && ENDED.test(p.text) && p.links < 0.5 && !p.furniture;

/* The densest run of prose among these paragraphs. Paragraphs belong to one
   run while there is not much else between them: an advertisement or a
   picture, not another section of the site. */
function densestRun(paras, { gap = 4000 } = {}) {
  const runs = [];
  let run = null;
  for (const p of paras) {
    if (!prose(p)) continue;
    if (run && p.at - run.end <= gap) { run.paras.push(p); run.end = p.end; run.size += p.text.length; }
    else { run = { paras: [p], end: p.end, size: p.text.length }; runs.push(run); }
  }
  return runs.sort((a, b) => b.size - a.size)[0] || null;
}

/* ── Is this the story the link came with? ───────────────────────── */

/* Most of the headline's own words are in the text. A page about something
   else — or about nothing: a consent notice, "page not found" — shares one
   or two by chance, not most of them. */
export function aboutTheHeadline(title, text, { share = 0.5 } = {}) {
  const want = [...keyWords(title)];
  if (want.length < 2) return false;
  // Read the same way the headline is, so "25bps" and "25 basis points" meet.
  const have = keyWords(String(text || '').slice(0, 4000));
  const stem = w => w.replace(/(?:es|s|ed|ing)$/, '');
  const stems = new Set([...have].map(stem));
  let hit = 0;
  for (const w of want) if (have.has(w) || (w.length > 4 && stems.has(stem(w)))) hit++;
  return hit >= 2 && hit / want.length >= share;
}

/* A page that is a running account, not an article: its paragraphs are
   updates in the order they came in, newest first. */
export const isLive = (url, title = '') =>
  /\/live(?:blog)?[-/]|[-/]live[-/]|live-updates?|liveblog/i.test(String(url || ''))
  || /\blive(?:\s+updates?|\s*blog)?\s*[:|]|\bLIVE\b|live updates/.test(String(title || ''));

/* ── The article ─────────────────────────────────────────────────── */

/* The article's paragraphs, from the page.
 *
 *   html    the page
 *   title   the headline the link came with — the feed's, for this article
 *   url     where the page was, after any redirect
 *
 * Returns { paragraphs, description, from, whole, sure, why }:
 *   paragraphs   the article's own, top first, with '' where the run of
 *                them is broken; [] when none can be trusted
 *   description  the line the page sets under its headline, if it gives one
 *   from         'page+declared' | 'declared' | 'page' | null
 *   whole        false when the text came as one run with no paragraph ends
 *   sure         false when nothing but the page's own layout says these
 *                paragraphs are the article — the newsroom declared no text
 *   why          when there are none, the reason — for the log
 */
export function articleFrom(html, { title = '', url = '', trace = false } = {}) {
  const page = String(html || '');
  const none = why => ({ paragraphs: [], description: null, from: null, why });
  if (!page) return none('no page');
  const ld = declared(page);
  if (ld.live || isLive(url, title)) return none('a live page, not an article');

  const description = metaOf(page, ['og:description', 'description', 'twitter:description']);
  const paras = paragraphsOf(page);
  let paragraphs = [], from = null, whole = true, traced = null;

  if (ld.body) {
    const said = declaredParagraphs(ld.body);
    const all = norm(said.join(' '));
    // The page's own paragraphs, where the declared text has their words.
    const both = paras.filter(p => p.text.length >= 25 && all.includes(norm(p.text)));
    if (both.length >= 2 || both.reduce((n, p) => n + p.text.length, 0) >= 300) {
      /* In the order of the page, with a break wherever the run of the
         article is broken between two of them: a heading on the page, or
         words in the declared text that no paragraph accounts for — a
         cross-head, or a paragraph that could not be read. What the page
         puts between them that is NOT in the declared text ("also read",
         an advertisement) is not the article and breaks nothing. */
      let cursor = 0;
      const whole = said.join(' ');
      for (const p of both) {
        const words = norm(p.text);
        const at = all.indexOf(words, cursor);
        const skipped = at < 0 ? 99 : at - cursor;
        if (paragraphs.length && (p.headed || skipped > 2)) paragraphs.push('');
        /* A paragraph the page stops in the middle of a sentence. The
           newspaper's page read "…cross-voting by three MPs had left the
           party." and its declared text went on: "with egg on its face."
           Half of that sentence says something the whole does not. Where
           the declared text carries on in lower case from where the
           paragraph stopped, the paragraph's last sentence is not all
           there, and is left out. */
        const exact = whole.indexOf(p.text);
        const runsOn = exact >= 0 && /^\s*[a-z]/.test(whole.slice(exact + p.text.length));
        paragraphs.push(runsOn ? splitSentences(p.text).slice(0, -1).join(' ') : p.text);
        if (at >= 0) cursor = at + words.length;
      }
      from = 'page+declared';
    } else if (said.length) {
      paragraphs = said; from = 'declared';
      // One run of words with no paragraph ends in it: a cross-head may be
      // lying inside, run into the sentence after it. Only its opening is
      // safe, and the caller is told so.
      whole = said.length > 1;
    }
  }
  if (!paragraphs.length) {
    const says = ld.article || /<meta[^>]+property=["']og:type["'][^>]+content=["']article["']/i.test(page)
      || /<meta[^>]+content=["']article["'][^>]+property=["']og:type["']/i.test(page)
      || /<article\b/i.test(page);
    if (!says) return { ...none('the page does not say it is an article'), description };
    /* Inside the page's own <article>, where it has one with prose in it —
       the one with the most. Then the densest run of prose there; then
       every paragraph from the first of that run to the last, short ones
       too; and no further than the first heading, because with nothing but
       layout to go on, what follows a heading may be the next thing on the
       page ("More on this story") as easily as the next part of this one. */
    const weight = i => paras.filter(p => p.within === i && prose(p)).reduce((n, p) => n + p.text.length, 0);
    const spans = [...new Set(paras.map(p => p.within).filter(i => i >= 0))].sort((a, b) => weight(b) - weight(a));
    const pool = spans.length && weight(spans[0]) >= 400 ? paras.filter(p => p.within === spans[0]) : paras;
    const run = densestRun(pool);
    if (!run || run.paras.length < 2 || run.size < 400)
      return { ...none('no run of paragraphs to call an article'), description };
    const first = pool.indexOf(run.paras[0]), end = pool.indexOf(run.paras[run.paras.length - 1]);
    const stretch = [];
    for (let i = first; i <= end; i++) {
      if (i > first && pool[i].headed) break;
      stretch.push(pool[i]);
    }
    // A paragraph that is mostly a link, or is labelled a caption or the
    // like, is not the article's: a break.
    paragraphs = stretch.map(p => (p.links < 0.5 && !p.furniture ? p.text : ''));
    from = 'page';
    if (trace) traced = pool.slice(Math.max(0, first - 2), end + 3)
      .map(p => ({ text: p.text.slice(0, 70), path: p.path, furniture: p.furniture, headed: p.headed, links: +p.links.toFixed(2) }));
  }

  if (!aboutTheHeadline(title, [description || '', ...paragraphs].join(' ')))
    return none('the page is not about this headline');
  return { paragraphs, description, from, whole, sure: from !== 'page', why: null, ...(traced ? { trace: traced } : {}) };
}
