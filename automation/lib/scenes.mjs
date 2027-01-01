/* What a drawn scene may say, and when it comes (automation/scene-draw.js draws them).
 *
 * The owner, 2026-12-22: "try to get more pictures", "or be creative". A
 * scene is a picture of ours in a Reel: the years of a life, a journey over a
 * map, 325 people as 325 figures. It says nothing the story does not: every
 * figure in one stands in the telling, the reports, or a fact looked up (this
 * year's number is known), and
 * a border that is disputed is not drawn (lib/explain.mjs, NO_MAP).
 *
 *   story.scenes = [{ say: 2, word: 'prison', kind: 'years', items: […] }]
 *     say   the sentence it is shown with: 1 is the first after the hook
 *     word  (optional) the word it comes in on; else the sentence's first
 *
 * Pure.
 */
import { storyText } from './ours.mjs';
import { NO_MAP } from './explain.mjs';

/* A page that is a list of many things: “15 Incredible Animals Scientists Discovered in 2026” was named for one cat of them, and
   its Reel said “a family fed it noodles” over an octopus, two monkeys and a shark (2026-12-31, seen on the sheet). Such a page
   is not named whole; a photograph's own address on it may be. Of 362 pages named by hand it is the only one. Pure. */
export const listPage = url => !/^gallery:/.test(String(url || '')) && !/\.(?:jpe?g|png|webp|avif)(?:\?|$)/i.test(String(url || ''))
  && /\/(?:\d-)?\d{1,3}-(?:[a-z]+-){0,3}?(?:things|animals|creatures|photos|pictures|images|moments|stories|species|places|people|discoveries|events)\b[^/]*\/?(?:\?.*)?$/i.test(String(url || ''));
export const KINDS = ['years', 'number', 'people', 'bars', 'list', 'map'], MOST_SCENES = 4;
/* A Reel drawn from end to end (2026-12-24). Eight stories of one day were told in words alone because no honest photograph
   of them was to be had. Such a story has a `plate` — the poster it opens on (automation/scene-draw.js, drawPlate) — and a
   drawing for each of its sentences; it has no photograph at all, so nothing in it can be somebody else's, or of another
   day. For what is not about one person, nor about an event that somebody photographed. */
export const MOST_DRAWN = 8, PLATE_TONES = ['teal', 'indigo', 'plum', 'clay', 'forest', 'ochre'];
export function whyNotPlate(plate, story, { maps = null, icons = null } = {}) {
  const why = [], of = plate?.icons || [], told = story?.told || [], scenes = story?.scenes || [];
  if (!(of.length >= 2 && of.length <= 4)) why.push('the poster: two to four icons, the thing itself first');
  if (new Set(of).size !== of.length) why.push('the poster: an icon twice');
  for (const x of of) if (icons && !icons[x]) why.push(`the poster: there is no icon “${x}”`);
  if (!PLATE_TONES.includes(plate?.tone)) why.push(`the poster: its colour is one of ${PLATE_TONES.join(', ')}`);
  if (plate?.map) {
    if (NO_MAP.has(`${plate.map}:${plate.id}`)) why.push(`the poster: ${plate.id} is not drawn: its borders are disputed`);
    if (maps && !maps[plate.map]?.regions?.[plate.id]) why.push(`the poster: the ${plate.map} map has no ${plate.id}`);
  }
  const bare = told.map((_, i) => i + 1).filter(n => !scenes.some(s => s.say === n));
  if (bare.length) why.push(`a Reel with no photograph has a drawing for every sentence: none for ${bare.join(', ')}`);
  return why;
}
const figuresIn = s => (String(s || '').match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => x.replace(/,/g, ''));
const WORDS = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
export const wordsOf = s => [s.title, s.big, s.small, s.unit, ...(s.items || []).flatMap(i => [i.y, i.t, i.label, i.n]), ...(s.parts || []).flatMap(p => [p.n, p.label]), ...(s.marks || []).map(m => m.label), s.total].filter(x => x != null).map(String);

export function whyNotScenes(scenes, story, { maps = null, icons = null } = {}) {
  const why = [], told = [story?.hook, ...(story?.told || [])].filter(Boolean);
  if (!Array.isArray(scenes) || !scenes.length) return ['there is no scene'];
  const most = story?.plate ? MOST_DRAWN : MOST_SCENES;
  if (scenes.length > most) why.push(`${scenes.length} scenes; ${most} at most${story?.plate ? '' : ' — the news\'s own photographs come first'}`);
  const pool = [storyText(story), ...told, ...(story?.looked || []).map(l => l.say), ...(story?.read || [])].join(' '), have = new Set([...figuresIn(pool), String(new Date(Date.parse(story?.published) || Date.now()).getUTCFullYear())]), low = pool.toLowerCase();
  const seen = new Map();
  scenes.forEach((s, i) => {
    const at = `scene ${i + 1}`;
    if (!KINDS.includes(s?.kind)) { why.push(`${at}: there is no kind “${s?.kind}” (${KINDS.join(', ')})`); return; }
    if (!Number.isInteger(s.say) || s.say < 1 || s.say >= told.length) why.push(`${at}: it is shown with sentence ${s.say}; 1 to ${told.length - 1}`);
    else if (s.word && !new RegExp(`(?:^|[^\\p{L}\\p{N}])${s.word.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}`, 'iu').test(told[s.say])) why.push(`${at}: “${s.word}” is not said in sentence ${s.say}`);
    // (A long sentence of a drawn Reel may have a second drawing, on a word of its own.)
    if (story?.plate ? seen.get(s.say) > 1 || (seen.has(s.say) && !s.word) : seen.has(s.say)) why.push(`${at}: sentence ${s.say} has a scene already${story?.plate ? '; a second one comes in on a word of its own, and there is no third' : ''}`); seen.set(s.say, (seen.get(s.say) || 0) + 1);
    for (const f of figuresIn(wordsOf(s).join(' '))) if (!have.has(f) && !(WORDS[Number(f)] && new RegExp(`\\b${WORDS[Number(f)]}\\b`).test(low))) why.push(`${at}: ${f} is not in the story`);
    for (const w of wordsOf(s)) if (w.length > 34) why.push(`${at}: “${w}” is ${w.length} characters; 34 at most, to be read on a telephone`);
    if (s.kind === 'years' && !(s.items?.length >= 2 && s.items.length <= 5)) why.push(`${at}: two to five years`);
    // Named anything else, they are drawn as the word "undefined" (the shrew of Colorado, 2026-12-26: seen on the sheet, not here).
    if (s.kind === 'years' && (s.items || []).some(x => !String(x?.y ?? '').trim() || !String(x?.t ?? '').trim())) why.push(`${at}: each year is { y: its year, t: what happened }`);
    if (s.kind === 'bars' && !(s.items?.length >= 2 && s.items.length <= 3 && s.items.every(x => x.n > 0 && x.label))) why.push(`${at}: two or three bars, each a number and what it is`);
    if (s.kind === 'number' && !(s.big && s.small)) why.push(`${at}: the figure (big) and what it is (small)`);
    if (s.kind === 'people') {
      const sum = (s.parts || []).reduce((a, p) => a + (p.n || 0), 0);
      if (!(s.parts?.length >= 1 && s.parts.length <= 4) || !(sum >= 2) || (s.total && s.total < sum) || (s.total || sum) > 500) why.push(`${at}: one to four parts, no more than their total, 500 people at most`);
    }
    if (s.steps && s.kind !== 'list') why.push(`${at}: steps are numbered in a list`);
    if (s.kind === 'list' && !(s.items?.length >= 2 && s.items.length <= 4 && s.items.every(x => x.label))) why.push(`${at}: two to four things`);
    for (const x of s.items || []) if (x.icon && icons && !icons[x.icon]) why.push(`${at}: there is no icon “${x.icon}”`);
    if (s.icon && icons && !icons[s.icon]) why.push(`${at}: there is no icon “${s.icon}”`);
    if (s.kind === 'map') {
      if (!(s.marks?.length >= 1 && s.marks.length <= 3)) why.push(`${at}: one to three places`);
      for (const m of s.marks || []) {
        if (NO_MAP.has(`${s.map}:${m.id}`)) why.push(`${at}: ${m.id} is not drawn: its borders are disputed`);
        if (maps && !maps[s.map]?.regions?.[m.id]) why.push(`${at}: the ${s.map} map has no ${m.id}`);
        if (m.ll && s.map === 'world' && !(Array.isArray(m.ll) && m.ll[0] > -58 && m.ll[0] < 83 && Math.abs(m.ll[1]) <= 180)) why.push(`${at}: ll is [latitude, longitude]`);
        else if (m.ll && s.map === 'india' && !(Array.isArray(m.ll) && m.ll[0] > 6 && m.ll[0] < 38 && m.ll[1] > 68 && m.ll[1] < 98)) why.push(`${at}: ll is [latitude, longitude], in India`);
        else if (m.ll && maps?.[s.map]?.regions?.[m.id]?.d && outsideBy(maps[s.map].regions[m.id].d, s.map === 'india' ? onIndia(m.ll) : onWorld(m.ll)) > OFF_LAND[s.map]) why.push(`${at}: “${m.label}” is not in ${maps[s.map].regions[m.id].name}, by the place it was given: ll is [latitude, longitude], in that order`);
        else if (s.map === 'world' && /,/.test(String(m.label || '')) && !m.ll) why.push(`${at}: “${m.label}” is a place in the country, and the dot would go to the country's middle: give it ll: [latitude, longitude], or name the country alone`);
        else if (s.map === 'india' && /,/.test(String(m.label || '')) && !m.ll && !townIn(m.label)) why.push(`${at}: “${m.label}” is a place in the state, and the dot would go to the state's middle: give it ll: [latitude, longitude]`);
      }
    }
  });
  return why;
}

/* Where a town is on the map of India. The dot went to the middle of its state: "Bhendi Bazaar, Mumbai" was shown two
   hundred miles inland (2026-12-23). A label that names one of these is pinned there; any other place in a state is
   given its `ll: [latitude, longitude]`. The outlines are Mercator; the two lines were fitted to the borders of ten
   states and are out by under two units in 612. Pure. */
export const TOWNS = { Mumbai: [18.96, 72.83], Delhi: [28.61, 77.21], Kolkata: [22.57, 88.36], Chennai: [13.08, 80.27], Bengaluru: [12.97, 77.59], Hyderabad: [17.39, 78.49], Pune: [18.52, 73.86],
  Nagpur: [21.15, 79.09], Nashik: [20.0, 73.79], Ahmedabad: [23.02, 72.57], Surat: [21.17, 72.83], Vadodara: [22.31, 73.18], Jaipur: [26.91, 75.79], Jodhpur: [26.24, 73.02], Kota: [25.21, 75.86], Lucknow: [26.85, 80.95],
  Kanpur: [26.45, 80.33], Varanasi: [25.32, 82.97], Prayagraj: [25.44, 81.85], Agra: [27.18, 78.01], Meerut: [28.98, 77.71], Noida: [28.54, 77.39], Patna: [25.59, 85.14], Gaya: [24.79, 85.0], Ranchi: [23.34, 85.31],
  Bhopal: [23.26, 77.41], Indore: [22.72, 75.86], Gwalior: [26.22, 78.18], Raipur: [21.25, 81.63], Bhubaneswar: [20.3, 85.82], Puri: [19.81, 85.83], Guwahati: [26.14, 91.74], Imphal: [24.82, 93.94], Shillong: [25.58, 91.89],
  Chandigarh: [30.73, 76.78], Amritsar: [31.63, 74.87], Ludhiana: [30.9, 75.86], Shimla: [31.1, 77.17], Dehradun: [30.32, 78.03], Visakhapatnam: [17.69, 83.22], Vijayawada: [16.51, 80.65], Tirupati: [13.63, 79.42],
  Mysuru: [12.3, 76.64], Mangaluru: [12.91, 74.86], Kochi: [9.93, 76.27], Kozhikode: [11.26, 75.78], Thiruvananthapuram: [8.52, 76.94], Sabarimala: [9.43, 77.08], Coimbatore: [11.02, 76.96], Madurai: [9.93, 78.12], Panaji: [15.49, 73.83] };
const mercator = lat => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
export const onIndia = ([lat, lon]) => [+(20.937 * lon - 1427.64).toFixed(1), +(837.81 - 20.9725 * mercator(lat)).toFixed(1)];
/* The world's outlines are Mercator too, 169.11 W to 190.49 E and 83.6 N to 58.51 S over 1009.67 by 665.96: the borders of
   ten countries fall within a unit or two of it. Saqqara, by Cairo, had its dot in the middle of the desert (2026-12-24). */
export const onWorld = ([lat, lon]) => [+((lon + 169.110266) / 359.596545 * 1009.6727).toFixed(1), +((mercator(83.600842) - mercator(lat)) / (mercator(83.600842) - mercator(-58.508473)) * 665.963).toFixed(1)];
/* How far a dot falls outside the country or state it is said to be in, in the map's own units (0 inside): the outline's corners walked,
   the point counted in or out, and then the nearest edge. "Spain" was marked with its latitude and longitude the wrong way round, which is
   a true place on Earth, and its dot stood in southern Africa with the name beside it (1 January 2027, seen before it was sent). Pure. */
const outlines = new Map();
const ringsOf = d => {
  if (outlines.has(d)) return outlines.get(d);
  const rings = []; let ring = null, x = 0, y = 0, cmd = 'm';
  for (const t of String(d || '').match(/[a-zA-Z](?![-\d])|[mMlLzZ]|-?\d*\.?\d+(?:e-?\d+)?,-?\d*\.?\d+(?:e-?\d+)?/g) || []) {
    if (/^[a-zA-Z]$/.test(t)) { cmd = t; if (/z/i.test(t) && ring) [x, y] = ring[0]; else if (/m/i.test(t)) ring = null; continue; }
    const [a, b] = t.split(',').map(Number);
    [x, y] = cmd === cmd.toUpperCase() ? [a, b] : [x + a, y + b];
    if (!ring) { ring = []; rings.push(ring); }
    ring.push([x, y]);
  }
  outlines.set(d, rings); return rings;
};
export function outsideBy(d, [px, py]) {
  let inside = false, near = Infinity;
  for (const r of ringsOf(d)) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[i], [bx, by] = r[j];
    if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
    const l = (bx - ax) ** 2 + (by - ay) ** 2, t = l ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l)) : 0;
    near = Math.min(near, Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay)));
  }
  return inside ? 0 : near;
}
export const OFF_LAND = { world: 3, india: 14 };   // a ship off a coast, a small island: about 110 and 70 kilometres
const townIn = label => TOWNS[Object.keys(TOWNS).find(t => new RegExp(`\\b${t}\\b`).test(String(label || '')))] || null;
export function pinned(scene) {
  // America named by itself: with Alaska counted in, its middle was on the border of Canada (2026-12-26).
  if (scene?.kind === 'map' && scene.map === 'world') return { ...scene, marks: (scene.marks || []).map(m => { const ll = m.ll || (m.id === 'us' ? [39.8, -98.6] : null); return ll ? { ...m, xy: onWorld(ll) } : m; }) };
  if (scene?.kind !== 'map' || scene.map !== 'india') return scene;
  return { ...scene, marks: (scene.marks || []).map(m => { const ll = m.ll || townIn(m.label); return ll ? { ...m, xy: onIndia(ll) } : m; }) };
}

/* When a scene comes in: on its word, or as its sentence begins. `tl` has the captions and when each sentence is said. */
export function sceneAt(tl, s) {
  const from = tl?.voice?.partsAt?.[s.say], to = tl?.voice?.partsAt?.[s.say + 1] ?? tl?.endAt ?? Infinity;
  if (from == null) return null;
  const mine = (tl.captions || []).filter(c => c.at >= from - 0.02 && c.at < to - 0.02), clean = w => String(w).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const on = s.word ? mine.find(c => c.words.some(w => clean(w).startsWith(clean(s.word)))) : null;
  return (on || mine[0])?.at ?? null;
}

/* When each thing in a scene comes in, in seconds from its cut: as the voice says it. A life's years came up one after
   another at the drawing's own speed, so "2004" stood there while the voice was in 1992 (Clint Eastwood, 2026-12-23).
   A thing the voice does not name comes in its turn; the first is there at once, never an empty page; and the last is
   there long enough to be read. `at` is the scene's cut and `until` the next one. null for a kind with only one thing
   in it. Pure. */
export const FIRST_IN = 0.15, READ_LAST = 1.1, BETWEEN = 0.35;
const USUAL = { years: (i, n) => 0.1 + i * Math.min(0.7, 2.2 / n), list: i => 0.2 + i * 0.6, bars: i => 0.1 + i * 0.55, people: i => 0.6 + i * 0.75, map: i => 0.4 + i };
export function sceneBeats(tl, s, at, until) {
  const things = s.kind === 'people' ? s.parts : s.kind === 'map' ? s.marks : s.items, usual = USUAL[s.kind];
  if (!things?.length || !usual || at == null) return null;
  const clean = w => String(w).toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), end = until ?? tl?.endAt ?? at + 4;
  const said = (tl?.captions || []).flatMap(c => c.words.map((w, i) => ({ w: clean(w), at: c.at + i * c.step }))).filter(x => x.at >= at - 0.05 && x.at < end);
  let from = 0;
  const heard = things.map(x => {
    const figures = [x.y, x.n].filter(v => v != null).map(clean), words = String([x.t, x.label].filter(Boolean).join(' ')).split(/\s+/).map(clean).filter(w => w.length > 3);
    const find = ok => { const i = said.findIndex((q, k) => k >= from && ok(q.w)); return i < 0 ? null : i; };
    const i = find(w => figures.includes(w)) ?? find(w => words.some(v => w.length > 3 && (w.startsWith(v.slice(0, 6)) || v.startsWith(w.slice(0, 6)))));
    if (i == null) return null;
    from = i + 1; return said[i].at - at - 0.1;
  });
  const n = things.length, last = Math.max(FIRST_IN, end - at - READ_LAST), out = [];
  things.forEach((_, i) => {
    let b = heard[i] ?? usual(i, n);
    if (!i) b = Math.min(b, FIRST_IN);
    else b = Math.max(b, out[i - 1] + BETWEEN);
    // Room for those still to come.
    out.push(+Math.max(0, i ? Math.max(Math.min(b, last - (n - 1 - i) * BETWEEN), out[i - 1] + 0.15) : b).toFixed(2));
  });
  return out;
}
