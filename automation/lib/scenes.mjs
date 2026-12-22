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
