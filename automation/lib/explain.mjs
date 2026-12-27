/* The 5 Ws: a story explained in five questions, on paper.
 *
 * The owner, 2026-12-21, after making one of their own — the tribal protesters in
 * Chhattisgarh's Assembly, told as WHO? WHAT? WHEN & WHERE? WHY? NOW? on
 * paper labels, a narrator's voice and the words under it — "We need more
 * productive reels like i made today", "Also i need news", "I want both".
 * So the news Reels stay, and beside a big story's there is a second kind:
 * this. It is written when the story is read (automation/fivew.mjs), held to
 * what the newsrooms reported, made on the builder by the Moving Reels job
 * (automation/motion.mjs) and drawn by automation/explain-frame.html.
 *
 *   story.fivew = {
 *     hook:  "Why did a crowd walk into Chhattisgarh's Assembly?"
 *     parts: [{ w: 'who'|'what'|'when'|'why'|'now', say: [sentences], chips: [{ text, icon? }] }, …]
 *     date:  '2026-12-15'                 when it happened (the calendar card)
 *     time:  'just before 4 pm' | null     (the clock card)
 *     place: { map: 'india'|'world', id, name, pin } | null   (the map card)
 *     count: { w, n, label } | null        (a grid of n, in part w)
 *     at:    when it was written
 *   }
 *
 * Every sentence and label is held to what our own line is held to
 * (lib/ours.mjs): no figure or name the newsrooms did not report — in the
 * lines kept on the cards or in the reports themselves, kept with the list
 * (reports.json) — nothing quoted, nothing that takes a side. A question
 * only in the hook. Pure.
 */
import { whyNotOurs, storyText, STARTERS } from './ours.mjs';
import { pieces, alignWords, badlySaid, HEARD_TRIES, bareOf } from './motion.mjs';

export const WS = ['who', 'what', 'when', 'why', 'now'];
/* Asked, and then a pause: the owner, 2026-12-22, of the voice: it says "Who…"
   and "doesn't leave enough time". So each question is a line of its own,
   with GAP_ASK after it to be thought about, and a longer rest before the
   next. For an hour that day the voice did not ask them at all: */
export const ASK = { who: 'Who?', what: 'What happened?', when: 'When and where?', why: 'Why?', now: 'And now?' };
/* The questions were on the paper and not in the voice. It asked each one, after
   "Let's take it one question at a time", and every line was a recording by
   itself, so the tone began again at each: the owner, 2026-12-22, "the audio
   again is a big problem for 5 w its really bad we dont have a hook". Now it
   opens on the hook and tells the story straight through, in one reading. */
export const TAG = { who: 'WHO?', what: 'WHAT?', when: 'WHEN & WHERE?', why: 'WHY?', now: 'NOW?' };
export const CLOSE = 'Follow us for more.';
// Under a minute: at 260 words they ran to 80 seconds.
// And under 45 (2026-12-22, "5 improvements in every video"): at 109 words said they ran to 51.
export const FIVE_MOST_WORDS = 85, FIVE_LEAST_WORDS = 50, PART_MOST = 3, CHIPS_MOST = 4;
export const CHIP_MOST = 48, CHIP_LEAST = 3, HOOK_MOST = 80, HOOK_LEAST = 18, HOOK_WORDS = 14;
export const MOST_PER_DAY = 4;           // five-W Reels a day, across the lists: one is posted each evening (timing.mjs, SIX), so there is a choice
export const FIVE_SHARE = { india: 2, world: 2, other: 1 };   // "India one day, the world the next"
/* 3: told straight through in one reading, the hook first, under a minute. A
   script written for the form before answers questions the voice no longer
   asks ("Payton Gendron, 23, who killed…"), so it is no script for this one:
   its Reel is taken off, and is made again once it has been written again. */
// 4: the same scripts, the questions asked and a pause left after each, and the voice slower.
// 5: five things better (lib/better.mjs) — no empty page, larger, two shots a part, shorter, an end that asks.
export const FIVE_FORM = 5;
export const forNow = five => !!five && five.form >= 3;

const flat = s => String(s || '').normalize('NFKC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const figures = s => (flat(s).match(/\d[\d,]*(?:\.\d+)?/g) || []).map(n => n.replace(/,/g, ''));
const LOADED = /\b(?:should|must|shocking(?:ly)?|outrageous|disgrace(?:ful)?|brutal|slams?|epic|finally|sadly|thankfully|unfortunately|amazing|stunning|massive|huge|historic|landmark|bombshell|explosive|shameful|heroic|evil|corrupt|deserve[sd]?|clearly|obviously|of course)\b/i;

/* Everything the newsrooms said: the story's own text and the reports read for it. */
export function poolOf(story, reports = null) {
  const extra = (reports?.paragraphs || []).join(' \n ');
  return flat(`${storyText(story)} \n ${extra}`);
}

/* A story's text with its reports, as a story object whyNotOurs can be given. */
const withReports = (story, reports) => (reports?.paragraphs?.length
  ? { ...story, more: [...(story?.more || []), reports.paragraphs] } : story);

/* A short label: words the reports have, no figure or name they do not. */
export function whyNotChip(text, story, reports = null) {
  const t = flat(text), why = [];
  if (t.length < CHIP_LEAST) why.push('it is too short');
  if (t.length > CHIP_MOST) why.push(`it is too long for a label (${t.length} characters, ${CHIP_MOST} at most)`);
  if (/[“”"]|(?:^|\s)'|'(?:\s|$)/.test(t)) why.push('it quotes somebody');
  if (/[!?]/.test(t)) why.push('a label states');
  const loaded = t.match(LOADED);
  if (loaded) why.push(`“${loaded[0]}” takes a side`);
  const pool = poolOf(story, reports);
  const theirs = new Set(figures(pool));
  const stray = figures(t).filter(n => !theirs.has(n));
  if (stray.length) why.push(`${stray.join(', ')} not in the reports`);
  const names = t.replace(/[.,;:()]/g, ' ').split(/\s+/).filter(w => /^[A-Z][a-zA-Z'-]+$/.test(w.replace(/'s$/, '')))
    .map(w => w.replace(/'s$/, '')).filter(w => !STARTERS.has(w) && !new RegExp(`\\b${w.replace(/[-']/g, m => '\\' + m)}`, 'i').test(pool));
  if (names.length) why.push(`${[...new Set(names)].join(', ')} not named in the reports`);
  return why;
}

/* A sentence of a part: as a sentence of our telling (lib/ours.mjs). */
function whyNotSaid(s, story, reports) {
  const pool = poolOf(story, reports).toLowerCase();
  const first = (s.match(/^[A-Z][a-z]+/) || [''])[0];
  const asWord = first && (STARTERS.has(first) || new RegExp(`\\b${first.toLowerCase()}\\b`).test(pool.replace(/(?:^|[.!?]\s+)\S+/g, ' ')));
  const own = whyNotOurs(asWord ? first.toLowerCase() + s.slice(first.length) : s, withReports(story, reports))
    .filter(w => !/^it is too (?:short|long)|newsrooms' own lines/.test(w));
  if (s.length > 220) own.push(`it is too long to say in one breath (${s.length} characters, 220 at most)`);
  if (s.length < 12) own.push('it is too short to say anything');
  return own;
}

/* The hook: one question, of what the story is about. */
function whyNotHook(hook, story, reports) {
  const h = flat(hook), why = [];
  if (!/[.?]$/.test(h)) why.push('the hook ends in a full stop or a question mark');
  if (h.split(' ').length > HOOK_WORDS) why.push(`the hook is ${h.split(' ').length} words; ${HOOK_WORDS} at most, said in three seconds`);
  if (h.length < HOOK_LEAST || h.length > HOOK_MOST) why.push(`the hook is ${h.length} characters; ${HOOK_LEAST} to ${HOOK_MOST}`);
  if ((h.match(/\?/g) || []).length > 1) why.push('the hook is one question');
  // Held as a sentence is, once its question is put as a statement.
  const asStatement = h.replace(/\?$/, '.');
  for (const w of whyNotSaid(asStatement, story, reports).filter(x => !/asks or exclaims|too short to say/.test(x))) why.push(`the hook: ${w}`);
  return why;
}

export const iso = d => (d instanceof Date ? d : new Date(d)).toISOString().slice(0, 10);

/* What is wrong with a five-W script for a story: a list of reasons, empty
   when there is nothing. `on` is the day of the list it is in; `maps` the
   names the maps know ({ india: {id: name}, world: {id: name} }). */
export function whyNotFive(five, story, { reports = null, on = null, maps = null } = {}) {
  const why = [];
  if (!five || typeof five !== 'object') return ['there is no script'];
  why.push(...whyNotHook(five.hook, story, reports));
  const parts = five.parts || [];
  const ws = parts.map(p => p.w);
  if (ws.join() !== WS.join()) why.push(`the parts are ${WS.join(', ')}, in that order (they are ${ws.join(', ') || 'none'})`);
  let words = flat(five.hook).split(' ').length;
  for (const p of parts) {
    const say = (p.say || []).map(flat).filter(Boolean);
    if (!say.length) why.push(`${p.w}: it says nothing`);
    if (say.length > PART_MOST) why.push(`${p.w}: ${say.length} sentences; ${PART_MOST} at most`);
    say.forEach((s, i) => {
      if (/[?]/.test(s)) why.push(`${p.w}, sentence ${i + 1}: a question only in the hook`);
      for (const w of whyNotSaid(s, story, reports).filter(x => !/asks or exclaims/.test(x) || !/[?]/.test(s))) why.push(`${p.w}, sentence ${i + 1}: ${w}`);
    });
    words += say.join(' ').split(' ').length;
    const chips = p.chips || [];
    if (chips.length > CHIPS_MOST) why.push(`${p.w}: ${chips.length} labels; ${CHIPS_MOST} at most`);
    chips.forEach((c, i) => whyNotChip(c.text, story, reports).forEach(w => why.push(`${p.w}, label ${i + 1} (“${c.text}”): ${w}`)));
  }
  if (words > FIVE_MOST_WORDS) why.push(`it is ${words} words; ${FIVE_MOST_WORDS} at most, about forty seconds`);
  if (words < FIVE_LEAST_WORDS) why.push(`it is ${words} words; ${FIVE_LEAST_WORDS} at least, or it is not explained`);
  // When it happened: a day, not after the list, and not long before it.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(five.date || ''))) why.push('the day it happened is wanted (YYYY-MM-DD)');
  else if (on) {
    const days = (Date.parse(on) - Date.parse(five.date)) / 86400000;
    if (days < 0) why.push(`${five.date} is after the list`);
    if (days > 10) why.push(`${five.date} is ${Math.round(days)} days before the list: this is news, not history`);
  }
  if (five.time) whyNotChip(five.time, story, reports).forEach(w => why.push(`the time (“${five.time}”): ${w}`));
  // Where: a place the maps know, named in the reports or by a place in it that is.
  if (five.place) {
    const pl = five.place, pool = poolOf(story, reports).toLowerCase();
    const known = maps?.[pl.map]?.[pl.id];
    if (!known) why.push(`the map has no ${pl.name || pl.id}`);
    if (!pool.includes(String(pl.name || '').toLowerCase()) && !(pl.pin && pool.includes(String(pl.pin).toLowerCase())))
      why.push(`neither ${pl.name} nor its place is named in the reports`);
    if (pl.pin) whyNotChip(pl.pin, story, reports).forEach(w => why.push(`the place (“${pl.pin}”): ${w}`));
    if (NO_MAP.has(`${pl.map}:${pl.id}`)) why.push(`${pl.name} is not drawn: its borders are disputed`);
  }
  // A count drawn as a grid: a whole number the reports have, small enough to draw.
  if (five.count) {
    const c = five.count;
    if (!WS.includes(c.w)) why.push('the count belongs to one of the parts');
    if (!Number.isInteger(c.n) || c.n < 2 || c.n > 60) why.push('a count drawn is a whole number from 2 to 60');
    else if (!countIn(c.n, poolOf(story, reports))) why.push(`${c.n} is not a figure in the reports`);
    whyNotChip(`${c.n} ${c.label}`, story, reports).forEach(w => why.push(`the count (“${c.n} ${c.label}”): ${w}`));
  }
  return why;
}

/* Maps whose borders are disputed are not drawn: a country's outline is a
   claim, and India's own (with Jammu and Kashmir and Ladakh) is one the law
   there says how to draw. */
export const NO_MAP = new Set(['world:in', 'world:pk', 'world:cn', 'world:ps', 'world:il', 'world:eh', 'world:tw', 'india:jk', 'world:rs', 'world:xk']);
const WORD_COUNTS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 };
export function countIn(n, text) {
  if (figures(text).includes(String(n))) return true;
  const word = Object.entries(WORD_COUNTS).find(([, v]) => v === n)?.[0];
  return !!word && new RegExp(`\\b${word}\\b`, 'i').test(text);
}

/* The lines the voice says, in order, each with the part it belongs to. */
export function linesOf(five) {
  const out = [{ part: 'intro', text: flat(five.hook) }];
  for (const p of five.parts || []) {
    const say = (p.say || []).map(flat).filter(Boolean);
    if (say.length) out.push({ part: p.w, text: ASK[p.w], ask: true }, ...say.map(s => ({ part: p.w, text: s })));
  }
  out.push({ part: 'end', text: CLOSE });
  return out;
}

/* The script as one text: what changes it makes the Reel again. */
export const scriptOfFive = five => JSON.stringify({ hook: five?.hook, parts: five?.parts, date: five?.date, time: five?.time || null,
  place: five?.place || null, count: five?.count || null });

/* When everything happens. `seconds[i]` is how long line i is said;
   `heard[i]` what a listener heard of it ([[word, start, end], …]) or null.
   Each part opens on its tag a moment before its question is asked; its
   labels land as their words are said, or else spread through it. Pure. */
export const START = 0.35, GAP_LINE = 0.45, GAP_ASK = 0.6, GAP_PART = 0.8, END_HOLD = 1.1;
export function explainTimeline(five, seconds, heard = []) {
  const lines = linesOf(five);
  const at = [], captions = [];
  let t = START;
  lines.forEach((l, i) => {
    if (i) t += lines[i - 1].part !== l.part ? GAP_PART : lines[i - 1].ask ? GAP_ASK : GAP_LINE;
    at.push(round(t));
    const ps = pieces(l.text), n = ps.reduce((a, p) => a + p.length, 0), secs = seconds[i] || 0.4 * n;
    const times = heard?.[i] ? alignWords(ps.flat(), heard[i], secs).times : null;
    let wi = 0;
    ps.forEach((words, k) => {
      const from = times ? times[wi] : secs * wi / Math.max(1, n);
      const to = k + 1 < ps.length ? (times ? times[wi + words.length] : secs * (wi + words.length) / Math.max(1, n)) : secs;
      captions.push({ at: round(t + from), words, step: round(Math.max(0.08, (to - from) / Math.max(1, words.length + 0.3))), part: l.part, line: i });
      wi += words.length;
    });
    t += secs;
  });
  const total = round(t + END_HOLD);
  const partAt = {};
  lines.forEach((l, i) => { if (partAt[l.part] == null) partAt[l.part] = round(Math.max(0, at[i] - (l.part === 'intro' ? START : 0.25))); });
  const order = ['intro', ...WS, 'end'];
  const parts = order.map((w, k) => ({ w, at: partAt[w], end: k + 1 < order.length ? partAt[order[k + 1]] : total }));
  // Each label as its first telling word is said.
  const clean = w => String(w).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const chips = [];
  for (const p of five.parts || []) {
    const span = parts.find(x => x.w === p.w), caps = captions.filter(c => c.part === p.w);
    const lead = p.w === 'when' ? 1.6 + (five.time ? 0.6 : 0) + (five.place ? 1.0 : 0) : 0.9;
    (p.chips || []).forEach((c, i, all) => {
      const keys = String(c.text).split(/\s+/).map(clean).filter(w => w.length >= 4 || /\d/.test(w));
      let when = null;
      for (const cap of caps) {
        const k = cap.words.findIndex(w => keys.includes(clean(w)));
        if (k >= 0) { when = cap.at + k * cap.step; break; }
      }
      const even = span.at + lead + (span.end - span.at - lead - 0.8) * (i + 0.3) / Math.max(1, all.length);
      chips.push({ w: p.w, i, text: c.text, icon: c.icon || null, at: round(Math.max(span.at + 0.5, when ?? even)) });
    });
  }
  // Labels of a part in the order given, each at least a moment after the one before.
  for (const w of WS) {
    const mine = chips.filter(c => c.w === w);
    for (let k = 1; k < mine.length; k++) if (mine[k].at < mine[k - 1].at + 0.35) mine[k].at = round(mine[k - 1].at + 0.35);
  }
  const when = parts.find(x => x.w === 'when');
  const cards = {
    calendar: round(when.at + 0.12),
    clock: five.time ? round(when.at + 0.7) : null,
    map: five.place ? round(when.at + (five.time ? 0.9 : 0.3)) : null,
  };
  let count = null;
  if (five.count) {
    const span = parts.find(x => x.w === five.count.w);
    const cap = captions.find(c => c.part === five.count.w && c.words.some(w => clean(w) === String(five.count.n) || clean(w) === Object.entries(WORD_COUNTS).find(([, v]) => v === five.count.n)?.[0]));
    count = round(cap ? cap.at : span.at + 0.9);
  }
  return { total, parts, captions, chips, cards, count, voice: at };
}
const round = x => Math.round(x * 1000) / 1000;

/* The page's own wording of a day: "Monday, 21 December 2026". */
export function dayWords(date) {
  const d = new Date(`${date}T12:00:00Z`);
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^(\w+) /, '$1, ');
}

/* "just before 4 pm", "about 6.30 pm", "around 11 am", "16:20" → hours and minutes for the clock, or null. */
export function clockOf(text) {
  const m = String(text || '').match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/i);
  if (!m) return null;
  let h = +m[1]; const min = +(m[2] || 0), ap = (m[3] || '').toLowerCase().replace(/\./g, '');
  if (h > 23 || min > 59) return null;
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return { h, m: min };
}

/* The id of the Reel beside a story's cards. */
export const fiveIdOf = postId => `${postId}-5w`;
export const isFive = p => p?.kind === 'video' && !!p.explain;

/* The stories that should have one: a script written, not taken off, no
   five-W Reel yet, room left today. Pure. */
export function fiveCandidates(edition, { room = MOST_PER_DAY } = {}) {
  const out = [];
  for (const sec of edition?.sections || []) for (const post of sec.posts || []) {
    if (post.kind !== 'carousel') continue;
    const story = (sec.stories || []).find(st => (st.display || st.headline) === post.story);
    /* With a picture of the news, or not at all: Buffalo's had none, and was
       forty seconds of labels on bare paper (2026-12-22). */
    if (!story || story.withdrawn || bareOf(story) || !forNow(story.fivew)) continue;
    if ((sec.posts || []).some(p => isFive(p) && p.of === post.id)) continue;
    out.push({ section: sec.id, post: post.id, story });
  }
  return out.slice(0, Math.max(0, room));
}

/* The five-W Reels that are no longer right: their story was taken off or
   its script taken away (taken off), or the script, the voice or the form
   changed (made again). Held and posted ones are left as they are. Pure. */
export function fiveStale(edition, { held = [], posted = [], voice = null, form = true } = {}) {
  const out = [];
  const gone = id => (posted || []).some(r => r.edition === edition.id && r.post === id)
    || (held || []).some(e => e?.edition === edition.id && (e.posts || []).some(p => p.id === id));
  for (const sec of edition?.sections || []) for (const p of sec.posts || []) {
    if (!isFive(p) || gone(p.id)) continue;
    const post = (sec.posts || []).find(x => x.id === p.of);
    const story = post && (sec.stories || []).find(st => (st.display || st.headline) === post.story);
    if (!story || story.withdrawn || !forNow(story.fivew) || (p.explain.form >= 5 && p.explain.pictures?.length === 0)) out.push({ section: sec.id, id: p.id, of: p.of, off: true });
    else if (p.explain.script !== scriptOfFive(story.fivew) || (voice && p.explain.voice !== voice) || (form && p.explain.form !== FIVE_FORM)
      || (badlySaid(p.explain) && (p.explain.tries || 1) < HEARD_TRIES))
      out.push({ section: sec.id, id: p.id, of: p.of, story, again: true });
  }
  return out;
}

/* A symbol for a label, from its words, where one fits plainly: a court's
   gavel, a train, rain. None for a death or a hurt — a drawing is no way to
   say that. The writer may name one instead ("label @icon"). Pure. */
export const ICON_WORDS = [
  [/\b(?:killed|dead|died|deaths?|bod(?:y|ies)|injur\w*|hurt|wounded|murder\w*|rape\w*|suicide)\b/i, null],
  [/\b(?:fire|blaze|flames?|burn\w*)\b/i, 'flame'],
  [/\b(?:court|judges?|justice|verdict|bail|plea|petition|bench|hearing|ruling|acquitt\w*|convict\w*)\b/i, 'gavel'],
  [/\b(?:assembly|parliament|lok sabha|rajya sabha|senate|congress|legislat\w*|house)\b/i, 'landmark'],
  [/\b(?:police|officers?|constables?|fir|case registered|arrest\w*|custody|detain\w*)\b/i, 'shield'],
  [/\b(?:probe|inquiry|investigat\w*|search\w*)\b/i, 'search'],
  [/\b(?:hospital|treatment|doctors?|icu|aiims)\b/i, 'hospital'],
  [/\b(?:protest\w*|demands?|march\w*|rall(?:y|ies)|strike)\b/i, 'megaphone'],
  [/\b(?:elections?|votes?|voters?|poll(?:s|ing)?|ballot)\b/i, 'vote'],
  [/\b(?:students?|exams?|schools?|colleges?|universit\w*|admissions?|results?)\b/i, 'graduation-cap'],
  [/\b(?:bills?|acts?|laws?|orders?|notices?|reports?|rules?|policy|guidelines)\b/i, 'file-text'],
  [/\b(?:flights?|airlines?|airports?|planes?|aircraft|aviation)\b/i, 'plane'],
  [/\b(?:trains?|rail\w*|metro|stations?)\b/i, 'train-front'],
  [/\b(?:bus(?:es)?|dtc)\b/i, 'bus'],
  [/\b(?:cars?|roads?|highways?|traffic|vehicles?|suvs?)\b/i, 'car'],
  [/\b(?:ships?|boats?|vessels?|ports?|navy)\b/i, 'ship'],
  [/\b(?:storms?|cyclones?|thunder\w*|lightning)\b/i, 'cloud-lightning'],
  [/\b(?:rain\w*|monsoon)\b/i, 'cloud-rain'],
  [/\b(?:floods?|flooding|waves?|sea|tsunami)\b/i, 'waves'],
  [/\b(?:snow\w*|winter|cold wave|freez\w*)\b/i, 'snowflake'],
  [/\b(?:heat\w*|temperatures?)\b/i, 'thermometer'],
  [/\b(?:power|electricity|outages?|blackouts?)\b/i, 'zap'],
  [/\b(?:water|drinking)\b/i, 'droplets'],
  [/\b(?:farmers?|crops?|harvest|wheat|paddy|agricultur\w*)\b/i, 'wheat'],
  [/\b(?:forests?|trees?|wildlife)\b/i, 'tree-pine'],
  [/\b(?:elephants?|tigers?|leopards?|animals?|dogs?)\b/i, 'paw-print'],
  [/\b(?:camera|filming|filmed|video|footage|journalists?|reporters?|correspondents?)\b/i, 'camera'],
  [/\b(?:channels?|television|tv)\b/i, 'tv'],
  [/\b(?:phones?|apps?|online|internet|social media)\b/i, 'smartphone'],
  [/\b(?:ai|chips?|software|tech\w*|computers?)\b/i, 'cpu'],
  [/\b(?:rockets?|launch\w*|space|satellites?|isro|nasa)\b/i, 'rocket'],
  [/\b(?:wins?|won|titles?|trophy|cup|champions?\w*|final)\b/i, 'trophy'],
  [/\b(?:medals?|gold|silver|bronze)\b/i, 'medal'],
  [/\b(?:deals?|agreements?|pacts?|talks|summit|treaty)\b/i, 'handshake'],
  // Not "pay…" by itself: "Payton Gendron" drew a banknote (2026-12-22).
  [/(?:\b(?:crore|lakh|rupees|rs|compensation|ex gratia|fines?|funds?|budget|costs?|costing|pay|pays|paid|payments?|payouts?|salar(?:y|ies)|prices?)\b|₹)/i, 'banknote'],
  [/\b(?:per ?cent|%|rates?|inflation|growth)\b/i, 'percent'],
  [/\b(?:jobs?|employ\w*|quota|reservation)\b/i, 'briefcase'],
  [/\b(?:fuel|petrol|diesel|oil|gas)\b/i, 'fuel'],
  [/\b(?:buildings?|flats?|towers?|high-rise|apartments?)\b/i, 'building-2'],
  [/\b(?:homes?|houses?|families|residents)\b/i, 'house'],
  [/\b(?:factor(?:y|ies)|plants?|mines?|miners?|industr\w*)\b/i, 'factory'],
  [/\b(?:bans?|banned|barred|suspend\w*|ceased)\b/i, 'ban'],
  [/\b(?:warn\w*|alerts?)\b/i, 'triangle-alert'],
  [/\b(?:world|global|international|countries)\b/i, 'globe'],
  [/\b(?:people|crowds?|groups?|members?|communit\w*|tribal|adivasi)\b/i, 'users'],
];
export function iconFor(text, icons = null) {
  for (const [re, icon] of ICON_WORDS) if (re.test(String(text))) return icon && (!icons || icons[icon]) ? icon : null;
  return null;
}

const MONTH = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/* Which picture goes where: the story's own with the question, then WHAT,
   WHO, NOW and WHY as there are more. One seen again is framed closer. */
export function slotsFor(n) {
  const order = ['intro', 'what', 'who', 'now', 'why'], slots = {};
  if (n <= 0) return slots;
  order.slice(0, n).forEach((w, k) => { slots[w] = k; });
  /* No part is an empty page: WHY? stood five seconds on bare paper, its two
     labels waiting for their words (2026-12-22, Nigeria's). A part with no
     picture of its own takes one already seen, framed close (motion's CLOSE). */
  if (n === 1) { slots.what = 0; slots.why = 0; }
  else order.slice(n).forEach((w, k) => { slots[w] = k % n; });
  return slots;
}

/* An outline as absolute moves and lines, one part per island: "M x y L …
   Z" — whatever mix of relative and absolute commands it was drawn with.
   Curves are kept as their end points, which is enough for an outline the
   size of a card. Pure. */
export function partsOfPath(d) {
  const toks = String(d || '').match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) || [];
  const parts = [];
  let i = 0, cmd = 'M', x = 0, y = 0, sx = 0, sy = 0, cur = null;
  const num = () => parseFloat(toks[i++]);
  while (i < toks.length) {
    if (/^[a-zA-Z]$/.test(toks[i])) cmd = toks[i++];
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    if (C === 'Z') { if (cur) cur.pts.push([sx, sy]); x = sx; y = sy; cur = null; continue; }
    if (C === 'M') {
      const nx = (rel ? x : 0) + num(), ny = (rel ? y : 0) + num();
      x = sx = nx; y = sy = ny; cur = { pts: [[x, y]] }; parts.push(cur);
      cmd = rel ? 'l' : 'L';
      continue;
    }
    if (!cur) { cur = { pts: [[x, y]] }; parts.push(cur); }
    if (C === 'H') x = (rel ? x : 0) + num();
    else if (C === 'V') y = (rel ? y : 0) + num();
    else {
      const n = { L: 2, T: 2, C: 6, S: 4, Q: 4, A: 7 }[C];
      if (!n) { i++; continue; }
      const v = []; for (let k = 0; k < n; k++) v.push(num());
      if (v.some(Number.isNaN)) break;
      x = (rel ? x : 0) + v[n - 2]; y = (rel ? y : 0) + v[n - 1];
    }
    cur.pts.push([x, y]);
  }
  return parts.filter(p => p.pts.length > 2).map(p => {
    const xs = p.pts.map(q => q[0]), ys = p.pts.map(q => q[1]);
    const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    return { d: `M${p.pts.map(q => `${+q[0].toFixed(1)} ${+q[1].toFixed(1)}`).join('L')}Z`, box };
  });
}

/* The land a map card draws: the largest part, and the islands near it —
   never a far one that stretches the card across the world (the United
   States' outline reaches over the edge of the map with Alaska's islands,
   and was drawn as a speck in a corner, 2026-12-22). Pure. */
export function mainlandOf(d) {
  const parts = partsOfPath(d);
  if (!parts.length) return d;
  const main = parts.reduce((a, b) => (b.box.w * b.box.h > a.box.w * a.box.h ? b : a));
  const near = p => {
    const cx = p.box.x + p.box.w / 2, cy = p.box.y + p.box.h / 2, m = main.box, gx = m.w * 0.15, gy = m.h * 0.15;
    return cx >= m.x - gx && cx <= m.x + m.w + gx && cy >= m.y - gy && cy <= m.y + m.h + gy;
  };
  return parts.filter(p => p === main || near(p)).map(p => p.d).join('');
}

/* What the page is told to draw. `maps` and `icons` are automation/explain/'s. Pure. */
export function specOfFive(five, { timeline: tl, photos = [], files = [], maps = null, icons = null, ask = null }) {
  const d = new Date(`${five.date}T12:00:00Z`);
  const used = new Set(tl.chips.map(c => c.icon).filter(Boolean));
  const region = five.place && maps?.[five.place.map]?.regions?.[five.place.id];
  return {
    ask: ask || null, hook: five.hook, dayWords: dayWords(five.date), month: `${MONTH[d.getUTCMonth()]} ${d.getUTCFullYear()}`, day: String(d.getUTCDate()),
    tags: TAG, slots: slotsFor(photos.length), photos, files,
    icons: Object.fromEntries([...used].filter(k => icons?.[k]).map(k => [k, icons[k]])),
    place: region ? { name: five.place.name || region.name, pin: five.place.pin || null, d: mainlandOf(region.d) } : null,
    clock: five.time ? clockOf(five.time) : null, time: five.time || null,
    count: five.count ? { w: five.count.w, n: five.count.n, words: `${five.count.n} ${five.count.label}` } : null,
    timeline: tl,
  };
}
