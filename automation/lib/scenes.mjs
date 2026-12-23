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

export const KINDS = ['years', 'number', 'people', 'bars', 'list', 'map'], MOST_SCENES = 4;
const figuresIn = s => (String(s || '').match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => x.replace(/,/g, ''));
const WORDS = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
export const wordsOf = s => [s.title, s.big, s.small, s.unit, ...(s.items || []).flatMap(i => [i.y, i.t, i.label, i.n]), ...(s.parts || []).flatMap(p => [p.n, p.label]), ...(s.marks || []).map(m => m.label), s.total].filter(x => x != null).map(String);

export function whyNotScenes(scenes, story, { maps = null, icons = null } = {}) {
  const why = [], told = [story?.hook, ...(story?.told || [])].filter(Boolean);
  if (!Array.isArray(scenes) || !scenes.length) return ['there is no scene'];
  if (scenes.length > MOST_SCENES) why.push(`${scenes.length} scenes; ${MOST_SCENES} at most — the news's own photographs come first`);
  const pool = [storyText(story), ...told, ...(story?.looked || []).map(l => l.say), ...(story?.read || [])].join(' '), have = new Set([...figuresIn(pool), String(new Date(Date.parse(story?.published) || Date.now()).getUTCFullYear())]), low = pool.toLowerCase();
  const seen = new Set();
  scenes.forEach((s, i) => {
    const at = `scene ${i + 1}`;
    if (!KINDS.includes(s?.kind)) { why.push(`${at}: there is no kind “${s?.kind}” (${KINDS.join(', ')})`); return; }
    if (!Number.isInteger(s.say) || s.say < 1 || s.say >= told.length) why.push(`${at}: it is shown with sentence ${s.say}; 1 to ${told.length - 1}`);
    else if (s.word && !new RegExp(`(?:^|[^\\p{L}\\p{N}])${s.word.replace(/[^\p{L}\p{N}]/gu, '\\$&')}`, 'iu').test(told[s.say])) why.push(`${at}: “${s.word}” is not said in sentence ${s.say}`);
    if (seen.has(s.say)) why.push(`${at}: sentence ${s.say} has a scene already`); seen.add(s.say);
    for (const f of figuresIn(wordsOf(s).join(' '))) if (!have.has(f) && !(WORDS[Number(f)] && new RegExp(`\\b${WORDS[Number(f)]}\\b`).test(low))) why.push(`${at}: ${f} is not in the story`);
    for (const w of wordsOf(s)) if (w.length > 34) why.push(`${at}: “${w}” is ${w.length} characters; 34 at most, to be read on a telephone`);
    if (s.kind === 'years' && !(s.items?.length >= 2 && s.items.length <= 5)) why.push(`${at}: two to five years`);
    if (s.kind === 'bars' && !(s.items?.length >= 2 && s.items.length <= 3 && s.items.every(x => x.n > 0 && x.label))) why.push(`${at}: two or three bars, each a number and what it is`);
    if (s.kind === 'number' && !(s.big && s.small)) why.push(`${at}: the figure (big) and what it is (small)`);
    if (s.kind === 'people') {
      const sum = (s.parts || []).reduce((a, p) => a + (p.n || 0), 0);
      if (!(s.parts?.length >= 1 && s.parts.length <= 4) || !(sum >= 2) || (s.total && s.total < sum) || (s.total || sum) > 500) why.push(`${at}: one to four parts, no more than their total, 500 people at most`);
    }
    if (s.kind === 'list' && !(s.items?.length >= 2 && s.items.length <= 4 && s.items.every(x => x.label))) why.push(`${at}: two to four things`);
    for (const x of s.items || []) if (x.icon && icons && !icons[x.icon]) why.push(`${at}: there is no icon “${x.icon}”`);
    if (s.icon && icons && !icons[s.icon]) why.push(`${at}: there is no icon “${s.icon}”`);
    if (s.kind === 'map') {
      if (!(s.marks?.length >= 1 && s.marks.length <= 3)) why.push(`${at}: one to three places`);
      for (const m of s.marks || []) {
        if (NO_MAP.has(`${s.map}:${m.id}`)) why.push(`${at}: ${m.id} is not drawn: its borders are disputed`);
        if (maps && !maps[s.map]?.regions?.[m.id]) why.push(`${at}: the ${s.map} map has no ${m.id}`);
      }
    }
  });
  return why;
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
