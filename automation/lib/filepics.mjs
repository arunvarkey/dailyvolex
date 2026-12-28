/* File pictures for a moving Reel: the people and places its voice names.
 *
 * The owner, 2026-12-20: "I want more pictures in a reel or we need to do
 * something about it". A story's newsrooms give one or two photographs of
 * it, often the same agency frame. A newsroom's answer is the file picture:
 * the minister who spoke, the court that ruled, the player who scored. So
 * for each name the voice says — a person, an institution, a place — the
 * picture its Wikipedia article leads with, found by the article's exact
 * title (never a search: words are not the story — lib/imagery.mjs says what
 * a search put on cards), and only when the article is the thing itself:
 * not a disambiguation page, and not a flag, a map, a logo, a seal or an
 * emblem — those are what a country's or a party's article leads with, and
 * none is a picture. Each is shown with FILE on it, so nobody takes it for
 * a photograph of the day (lib/motion.mjs cuts to it as its name is said).
 *
 * Pure: what to ask for, and what to keep of the answer. motion.mjs asks.
 */

import { namesIn, aChild } from './tags.mjs';

export const MOST_FILE = 3;
export const WIKI_API = 'https://en.wikipedia.org/w/api.php';

/* A name the story says, as Wikipedia titles the thing it means. "Supreme
   Court" on the India desk is the Supreme Court of India; a bare
   institution's name elsewhere is too many things to look up. */
const INSTITUTIONS = {
  india: {
    'Supreme Court': 'Supreme Court of India', 'Election Commission': 'Election Commission of India',
    'Parliament': 'Parliament of India', 'Reserve Bank': 'Reserve Bank of India', 'RBI': 'Reserve Bank of India',
    'Lok Sabha': 'Lok Sabha', 'Rajya Sabha': 'Rajya Sabha', 'High Court': null, 'Cabinet': null,
  },
};
const GENERIC = /^(?:Supreme Court|High Court|Court|Parliament|Cabinet|Government|Police|Army|Ministry|Department|Commission|Council|Assembly|Senate|Congress|President|Prime Minister|Minister|Board|Committee|Agency|Office|University|Hospital|Airport|Station|Friday|Saturday|Sunday|Monday|Tuesday|Wednesday|Thursday|January|February|March|April|May|June|July|August|September|October|November|December)$/;

/* Only a name that can be one person or one body: two words or more (a
   surname alone is many people; "Kohli" after "Virat Kohli" is him again),
   no figure in it, not an abbreviation ("FIR", "ODI", "ACJM"), not a run
   of words with "of the" in it ("Vinod Joshi of the Rouse Avenue Courts"),
   and not a child (lib/tags.mjs). Measured on the 19 December lists: these
   took "U.M", "Co", "13", "FIR", "Special" and the repeated surnames out. */
const shaped = name => /\s/.test(name) && !/\d/.test(name) && !/\bof the\b/i.test(name) && name.split(/\s+/).length <= 4
  && !name.split(/\s+/).some(w => /\.[A-Za-z]/.test(w)) && !name.split(/\s+/).every(w => /^[A-Z.]{1,6}$/.test(w));
/* A place said in one word — "Kyiv", "Gopalganj", "Kangpokpi" — is asked for
   as a place (the owner, 2026-12-20: "can we also add more pictures"): kept
   only if Wikipedia says it is one (PLACE) and its picture is a photograph.
   A surname said alone is asked too, and is dropped: no article says a
   person is a town. */
const placeShaped = name => /^[A-Z][a-z]{3,}$/.test(name);
export function titlesFor(sentences, { desk = '' } = {}) {
  const text = (sentences || []).join(' ');
  const out = [];
  for (const s of sentences || []) {
    for (const name of namesIn(s, text)) {
      const mapped = INSTITUTIONS[desk]?.[name];
      if (mapped === null || aChild(name, text)) continue;
      const place = !mapped && !GENERIC.test(name) && !shaped(name) && placeShaped(name);
      const title = mapped || (GENERIC.test(name) || (!shaped(name) && !place) ? null : name);
      // The end of a name already asked for is that person again ("Van Dyke" after "Gannon Ken Van Dyke").
      if (!title || out.some(o => o.title === title || o.title.endsWith(` ${title}`))) continue;
      out.push({ title, name, body: !!mapped, ...(place ? { place: true } : {}) });
    }
  }
  return out;
}

/* Whether others are known by the same name is asked with it. The film star Imran Khan was named and the prime minister of Pakistan shown (2026-12-25):
   an article's exact title belongs to the best known of that name, not to the one the story is about. */
const NAMESAKES = ' (disambiguation)';
export const withNamesakes = titles => [...titles, ...titles.filter(t => /\s/.test(t) && !/\(/.test(t)).map(t => t + NAMESAKES)];
/* What the people of a film story and a sports story do for a living, by Wikipedia's own line for them: anybody else of that name is somebody else. */
const TRADE = {
  entertainment: /\b(?:act(?:or|ress|ing)|sing(?:er|ing)|music(?:ian)?|compos|songwriter|rapper|danc|choreograph|comedian|film|television|director|producer|screenwriter|writer|author|novelist|model|presenter|host|artist|celebrity|influencer|youtuber|personality|band|voice)/i,
  sports: /\b(?:cricket|football|soccer|play(?:er|s)|athlet|runner|sprinter|swimmer|wrestl|box(?:er|ing)|shooter|archer|coach|umpire|referee|captain|golf|tennis|badminton|hockey|chess|racing|driver|cyclist|gymnast|weightlift|fighter|martial|sport|kabaddi|javelin|jump|skat|ski|skier|rower|sailor|youtuber)/i,
};
const said = (text, description) => String(description || '').toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^a-z]+/).filter(w => w.length > 4 && !/^(?:indian|american|british|pakistani|australian|english|canadian|chinese|japanese|french|german|russian|former|since|south|north)$/.test(w))
  .some(w => new RegExp(`\\b${w.slice(0, 6)}`, 'i').test(text));

/* The address to ask Wikipedia for the lead pictures of these titles. */
export function wikiQuery(titles) {
  const q = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', redirects: '1',
    prop: 'pageimages|pageprops|description', piprop: 'thumbnail|name', pithumbsize: '1600', ppprop: 'disambiguation',
    titles: titles.join('|'),
  });
  return `${WIKI_API}?${q}`;
}

/* An article of Wikipedia named by hand (scenes.mjs --pages): its lead picture is asked for by its title. Its page, opened as a newsroom's is,
   gave nothing, and an animal is neither a person nor a place, so no telling was ever given one: the Java mouse-deer (27 December). Pure. */
export function wikiTitle(link) {
  try { const u = new URL(link), m = /^en\.(?:m\.)?wikipedia\.org$/.test(u.hostname) && u.pathname.match(/^\/wiki\/([^:]+)$/); return m ? decodeURIComponent(m[1]).replace(/_/g, ' ') : null; } catch { return null; }
}
export function leadOf(answer, { least = LEAST_FILE } = {}) {
  const p = (answer?.query?.pages || []).find(x => !x.missing && !x.invalid && x.pageprops?.disambiguation === undefined), t = p?.thumbnail;
  return t?.source && p.pageimage && !NOT_A_PICTURE.test(p.pageimage) && Math.max(t.width || 0, t.height || 0) >= least ? { url: t.source, title: p.title, file: p.pageimage } : null;
}

/* Not a picture of anything that happens: a flag, a map, a logo, a seal, an
   emblem, a coat of arms, a signature, a diagram — or a drawing. */
const NOT_A_PICTURE = /(?:^|[_\s(-])(?:flag|map|maps|locator|location|logo|seal|emblem|coat[_\s]of[_\s]arms|insignia|signature|diagram|chart|graph|icon|symbol|badge|crest|banner|collage|montage|composite|mosaic)(?:[_\s).-]|$)|\.svg$|\.gif$/i;
/* What a place is, as Wikipedia describes it: a city, a town, a district —
   never a company, a party or a newspaper, whose pictures are signs. */
const PLACE = /\b(?:city|town|village|district|capital|province|region|state|municipality|county|neighbourhood|suburb|island|valley|area)\b/i;
// Nor a country: a country's own pictures are of everything in it, and none is the story's.
const NOT_PLACE = /\b(?:country|nation|continent|company|corporation|brand|website|newspaper|magazine|channel|party|given name|surname|family name|film|album|song|band|team|club)\b/i;
export const MOST_PLACES = 2;

const WHO = /\b(?:born|politician|minister|president|leader|judge|justice|jurist|lawyer|activist|journalist|actor|actress|singer|film ?maker|director|businessman|businesswoman|entrepreneur|executive|economist|scientist|cricketer|footballer|player|athlete|boxer|wrestler|coach|captain|general|officer|diplomat|ambassador|monarch|king|queen|prince|princess|chairman|chairperson|founder|explorer|author|writer|court|parliament|legislature|legislative|judicial|commission|central bank|assembly|senate)\b/i;
const PERSON = /\b(?:born|politician|minister|president|leader|judge|justice|jurist|lawyer|activist|journalist|actor|actress|singer|film ?maker|director|businessman|businesswoman|entrepreneur|executive|economist|scientist|cricketer|footballer|player|athlete|boxer|wrestler|coach|captain|general|officer|diplomat|ambassador|monarch|king|queen|prince|princess|chairman|chairperson|founder|explorer|author|writer)\b/i;
const WHERE = /\b(?:city|town|village|country|district|river|island|region|capital|municipality|province|county|neighbourhood|suburb|mountain|lake|company|corporation|brand|website|newspaper|magazine|television channel|political party)\b/i;

/* What to keep of Wikipedia's answer: for each title asked, in the order
   asked, the thumbnail of its lead picture — when the page exists, is not a
   disambiguation page, is a person or a named body, leads with a
   photograph, and that photograph is big enough to fill the frame. Returns [{title, name, url, file, width}]. */
const ACCUSES = /\b(?:criminal|terrorist|gangster|mobster|crime|drug|fugitive|convict(?:ed)?|murder(?:er)?|killer|rapist|offender|fraudster|smuggler|militant|extremist|warlord|dictator)/i;
export const LEAST_FILE = 400;     // a portrait is shown framed, not stretched (motion-frame.html), so smaller will do
export function filePictures(asked, answer, { least = LEAST_FILE, most = MOST_FILE, why = null, gallery = null, desk = '', text = null } = {}) {
  const pages = answer?.query?.pages || [];
  const redirect = new Map((answer?.query?.redirects || []).map(r => [r.from, r.to]));
  const normal = new Map((answer?.query?.normalized || []).map(r => [r.from, r.to]));
  const out = [];
  for (const a of asked) {
    const t0 = normal.get(a.title) || a.title, t = redirect.get(t0) || t0;
    const p = pages.find(x => x.title === t);
    const no = reason => { if (why) why.push(`${a.title}: ${reason}`); };
    if (!p || p.missing || p.invalid) { no('no article'); continue; }
    if (p.pageprops?.disambiguation !== undefined) { no('a disambiguation page'); continue; }
    const name = p.pageimage || '', thumb = p.thumbnail;
    if (!thumb?.source || !name) { no('no lead picture'); continue; }
    const isPlace = !!a.place && PLACE.test(p.description || '') && !NOT_PLACE.test(p.description || '');
    if (a.place && !isPlace) { no(`not a place (${p.description || 'no description'})`); continue; }
    if (isPlace && out.filter(o => o.place).length >= MOST_PLACES) continue;
    if (NOT_A_PICTURE.test(name)) {
      // A court or a parliament leads with its emblem, a city with its map or a
      // collage; a photograph of it is further down the page.
      if ((a.body || isPlace) && gallery) gallery.push(isPlace ? { ...a, role: placeLine(p.description) } : a);
      no(`its picture is not a photograph (${name})${a.body || isPlace ? ' — looking further down its page' : ''}`); continue;
    }
    if (Math.max(thumb.width || 0, thumb.height || 0) < least) { no(`its picture is small (${thumb.width}×${thumb.height})`); continue; }
    /* A person, or a court, a parliament, a commission — by the line
       Wikipedia describes the article with. Not a place: a city's article
       leads with its skyline, and a skyline under a story is a stock
       picture. Not a company: its picture is its product or its sign. */
    if (!a.body && !isPlace && (!WHO.test(p.description || '') || WHERE.test(p.description || ''))) { no(`not a person or a body (${p.description || 'no description'})`); continue; }
    // Of a story's own trade, and, where others are known by that name, called in the story what Wikipedia calls them.
    if (!a.body && !isPlace && TRADE[desk] && !TRADE[desk].test(p.description || '')) { no(`somebody else of that name, most likely (${p.description})`); continue; }
    if (!a.body && !isPlace && !TRADE[desk] && text != null) {
      const n0 = a.title + NAMESAKES, n = redirect.get(normal.get(n0) || n0) || normal.get(n0) || n0, others = n !== t && pages.find(x => x.title === n && !x.missing && !x.invalid);
      if (others && !said(text, p.description)) { no(`others are known by that name, and the story does not call them “${p.description}”`); continue; }
    }
    if (out.some(o => o.url === thumb.source)) continue;
    /* Who they are, for the strap under them: Wikipedia's own line for a
       person ("Prime Minister of Japan since 2025") or a place ("Capital of
       Ukraine"), never for a body. */
    const person = !isPlace && !a.body && PERSON.test(p.description || '');
    // "Indian criminal and terrorist" stood under Dawood Ibrahim's face (2026-12-23). What somebody is wanted for is the
    // story's to say, with who says it; the strap has the name alone.
    const role = isPlace ? placeLine(p.description)
      : person && !ACCUSES.test(p.description) ? String(p.description).replace(/\s*\((?:born|b\.)[^)]*\)\s*$/i, '').trim() : '';
    out.push({ title: t, name: a.name, url: thumb.source, file: name, width: thumb.width, height: thumb.height, role: role.length <= 60 ? role : '', ...(isPlace ? { place: true } : {}), ...(person ? { person: true } : {}) });
    if (out.length >= most) break;
  }
  return out;
}

/* The place said on the first shot. A Reel of Santas in Rio, Seoul and Thessaloniki had SEOUL on a photograph of Thessaloniki
   (2026-12-25): the first place found anywhere in the telling was taken for where the picture was. With more places than one
   in a story it is the one the opening names — headline, hook or first sentence — and where that names none, or two, none is said. Pure. */
export function placeSaid(story, files = []) {
  // Not one that somebody is called: "two of them, called Mako and Lome" are baboons, and LOME stood on the picture, Togo's capital (2026-12-26).
  const told = [story?.hook, ...(story?.told || [])].filter(Boolean).join(' '), isCalled = n => new RegExp(`(?<!\\b(?:village|town|city|place|island|hamlet|suburb|district|port|state|country)\\s)\\b(?:called|named|nicknamed)\\s+(?:\\p{Lu}[\\p{L}'’-]*(?:,\\s+|\\s+and\\s+))*${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'u').test(told);
  // In sport a state or a country is mostly a side: "Then came Kerala, who had crushed them" put KERALA on Tamil Nadu's team, in Indore (2026-12-27).
  const words = [told, ...(story?.details || []), ...(story?.more || []).flat()].join(' '), sport = /^sports?$/i.test(String(story?.section || story?.category || ''));
  const isWhere = n => !sport || new RegExp(`\\b(?:in|at|near|outside|inside|around|across|reached|into)\\s+(?:the\\s+)?${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b(?!['’]s\\s+(?:win|defeat|team|side|innings))`, 'u').test(words);
  // Nor one inside the name of a film or a book: "Summer in Bethlehem" put BETHLEHEM on its producer's portrait, taken in Kerala (2026-12-28). Wherever it
  // is said, another capital stands before it across an "in" or an "of", and not the first word of a sentence, which has one anyway.
  const text = [story?.display || story?.headline, words].filter(Boolean).join('. '), esc = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const isTitle = n => { const all = text.match(new RegExp(`\\b${esc(n)}\\b`, 'gu')) || [], inOne = text.match(new RegExp(`(?<![.?!:]\\s|^)\\b\\p{Lu}[\\p{L}'’-]*\\s+(?:in|of|at|to|from|on)\\s+(?:the\\s+)?${esc(n)}\\b`, 'gu')) || []; return all.length > 0 && inOne.length === all.length; };
  const named = [...new Set(files.filter(f => f?.place && f.name).map(f => f.name))].filter(n => !isCalled(n) && isWhere(n) && !(/^entertainment$/i.test(String(story?.section || story?.category || '')) && isTitle(n)));
  if (!named.length) return null;
  const marks = (story?.scenes || []).flatMap(s => (s.marks || []).map(m => String(m.label || '').split(',')[0].trim())).filter(Boolean);
  const all = [...new Set([...named, ...marks])];
  if (all.length === 1) return named[0];
  const opening = [story?.display || story?.headline, story?.hook, (story?.told || [])[0]].filter(Boolean).join(' ').toLowerCase();
  const here = all.filter(n => opening.includes(n.toLowerCase()));
  return here.length === 1 && named.includes(here[0]) ? here[0] : null;
}
const placeLine = d => { const x = String(d || '').trim(); return x.length <= 60 ? x.charAt(0).toUpperCase() + x.slice(1) : ''; };

/* A body whose article leads with its emblem: the photographs further down
   its page. */
export function galleryQuery(title) {
  const q = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', redirects: '1', generator: 'images', gimlimit: '50',
    titles: title, prop: 'imageinfo', iiprop: 'url|size|mime', iiurlwidth: '1600',
  });
  return `${WIKI_API}?${q}`;
}
/* The first of them that is a photograph of the body itself: its file's name
   carries the title's own words ("Supreme_Court_of_India_building.jpg"),
   it is a JPEG, not an emblem, a map or a logo, and big enough. */
export function galleryPick(asked, answer, { least = 700 } = {}) {
  const words = String(asked.title).split(/\s+/).filter(w => w.length > 2 && !/^(?:of|the|and)$/i.test(w)).map(w => w.toLowerCase());
  for (const p of answer?.query?.pages || []) {
    const file = String(p.title || '').replace(/^File:/i, ''), info = (p.imageinfo || [])[0];
    if (!info || !/jpe?g/i.test(info.mime || '') || NOT_A_PICTURE.test(file)) continue;
    const low = file.toLowerCase();
    if (words.filter(w => low.includes(w)).length < Math.min(2, words.length)) continue;
    const w = info.thumbwidth || info.width, h = info.thumbheight || info.height;
    if (Math.max(w || 0, h || 0) < least) continue;
    return { title: asked.title, name: asked.name, url: info.thumburl || info.url, file, width: w, height: h, role: asked.place ? asked.role || '' : '', ...(asked.place ? { place: true } : {}) };
  }
  return null;
}
