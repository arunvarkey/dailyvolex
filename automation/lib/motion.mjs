/* A moving news Reel: the story's own photographs, its headline, the figure
 * that matters counting up in the first second, a voice reading it, its line
 * as big captions word by word, music for what the story is, and an end
 * that loops.
 *
 * The owner, 2026-12-19, after looking at the Daily Mail's Reels: "can we do
 * something like that … think like the best director … the news should also
 * have captions". First music and captions only; then, the same day, "there
 * was no person telling anything about it … AI voice with label": three
 * rounds of samples, and the owner chose the voice ("Use Onyx"). The voice
 * is an open model's, made on the builder; a Reel with it goes to Instagram
 * with the AI label (publish.mjs). "The music I did not feel was matching
 * … always try to get more pictures or videos": the music is chosen for the
 * story's mood (lib/mood.mjs), and the Reel cuts between up to four
 * different photographs of the story from its newsrooms.
 *
 * Nothing is invented. Every word on the screen is the headline, our own
 * line (story.ours, checked by lib/ours.mjs) or a newsroom's own line; the
 * figure is one of the headline's, with the words around it, word for word.
 * The pictures are the story's own newsrooms', moved, never generated.
 *
 * Pure: what goes on the screen and when. automation/motion.mjs draws it
 * (automation/motion-frame.html) and scores it (lib/score.mjs).
 */

import { sceneAt } from './scenes.mjs';
import { groupOf } from './timing.mjs';
import { detailLinesOf, moreLinesOf } from './compose.mjs';

export const BEAT = 0.6;               // 100 beats a minute: every cut, pop and caption lands on it
export const HALF = BEAT / 2;
export const HOOK = 3.0;               // the figure's moment: five beats
export const HOOK_PLAIN = 2.4;         // with no figure, the headline's: four
export const END_BEATS = 4;            // "Send this to someone · Follow"
// The owner, 2026-12-20: "make reels from now on" (and 2026-12-15, "make 10 reels everyday"):
// ten a day, every story read with its own line and photograph, the biggest first.
// The owner, 2026-12-22: "Need to make more reels" — sixteen a day, five a run (was ten and four).
export const MOST_PER_RUN = 12;         // a run of the Moving Reels job
/* Twice what is posted (timing.mjs, SIX), so that the owner chooses — and in
   the day's own shares: made in list order, India's desk came first and took
   the run, and of 23 Reels posted in a week 12 were India's and 6 the world's
   (the owner, 2026-12-22: "how many reels for international"). */
export const MOST_PER_DAY = 60;   // 40 until the morning of the 25th, when three stories written before dawn for Christmas Day were in the list of the day before, and it was full. 30 until the evening of the 24th, when the US jobs order was told and nobody came for it. 12 until 2026-12-22 ("always make new reels"), when the nine best scripts had no room; 24 until the night of the 23rd, when the fourth for the morning had none
export const REEL_SHARE = { india: 6, world: 4, other: 2 };
/* `list` ({section}, best first) in the order to make them: each time the group
   furthest behind its share, by what is `made` already ({india: 3, …}). Pure. */
export function inTurn(list, made = {}, share = REEL_SHARE) {
  const n = { india: 0, world: 0, other: 0, ...made }, left = [...list], out = [];
  while (left.length) {
    const groups = [...new Set(left.map(x => groupOf(x.section)))].sort((a, b) => n[a] / share[a] - n[b] / share[b]);
    const k = left.findIndex(x => groupOf(x.section) === groups[0]);
    n[groups[0]]++;
    out.push(...left.splice(k, 1));
  }
  return out;
}
export const BIG = ['lead', 'significant', 'notable'];

const r3 = x => Math.round(x * 1000) / 1000;
const snap = (t, g = BEAT) => Math.ceil(t / g - 1e-9) * g;
const STOP = new Set(['amid', 'after', 'in', 'as', 'for', 'to', 'over', 'with', 'on', 'at', 'by', 'from', 'and', 'but',
  'despite', 'before', 'since', 'the', 'a', 'an', 'of', 'into', 'than', 'that', 'who', 'which', 'while', 'when']);
const ENDS = /[,.;:!?]$/;
const MONTH = /^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?$/i;
const QUANT = /(?:more than|less than|fewer than|at least|up to|nearly|almost|about|around|over|under)$/i;
const bare = w => String(w).replace(/[,.;:!?)\]”’"']+$/u, '').replace(/^[(\[“‘"']+/u, '');

const HANGS = /^(?:of|the|a|an|to|in|on|at|by|for|from|and|or|with|into|its|his|her|their|as|that|than)$/;
/* The script in pieces for the screen: three words or so, a break after a
   comma or a full stop, a name or a figure never split from the word after
   it ("Luigi Mangione", "66.3 trillion yen"), and no word left alone. */
export function pieces(text) {
  const words = String(text || '').split(/\s+/).filter(Boolean), out = [];
  const next0 = i => !!(words[i + 1] && /^[\dA-Z]/.test(words[i + 1]));
  let cur = [];
  words.forEach((w, i) => {
    cur.push(w);
    // "No." before a figure is a number's name, not a sentence's end: "Chinakuri No. 3" is one piece (2026-12-21).
    const stop = ENDS.test(w) && !(/^(?:No|Nos|Mr|Mrs|Ms|Dr|St)\.$/.test(w) && next0(i)), last = i === words.length - 1, next = words[i + 1] || '';
    const join = !stop && ((/^[A-Z]/.test(w) && /^[A-Z]/.test(next)) || /\d/.test(w) || (/^(?:No|Nos)\.$/.test(w) && /^\d/.test(next))
      || /^(?:million|billion|trillion|crore|lakh|thousand|hundred)$/i.test(w));
    if (last || stop || (!join && (cur.length >= 3 || (cur.length === 2 && next.length > 9))) || cur.length >= 5) { out.push(cur); cur = []; }
  });
  /* No piece left hanging on a joining word: "ordered members of | its Mahamid
     Arab" is "ordered members | of its Mahamid Arab" (2026-12-22, once the
     words were large enough for that "of" to take a line of its own). */
  for (let i = 0; i + 1 < out.length; i++) {
    const a = out[i], w = a[a.length - 1];
    if (a.length > 1 && HANGS.test(w) && out[i + 1].length <= 4) out[i + 1].unshift(a.pop());
  }
  for (let i = out.length - 1; i > 0; i--) if (out[i].length === 1 && out[i - 1].length <= 3) { out[i - 1].push(...out[i]); out.splice(i, 1); }
  return out;
}

/* Which words of a caption are in colour: its figure, or else the name in it,
   or else its longest word if that is a long one — one thing a caption, so
   that the eye goes to what matters. The word being said was coloured, whatever
   it was, and of the 41 captions of one Reel 13 had “to”, “the” or “of” lit
   (2026-12-22). `first` when the caption opens a sentence, whose capital says
   nothing. Pure. */
export function keyWords(words, first = false) {
  const all = words.map((w, i) => i), clean = words.map(bare);
  const figs = all.filter(i => /\d/.test(clean[i]));
  if (figs.length) return figs;
  const names = all.filter(i => /^\p{Lu}/u.test(clean[i]) && (i || !first) && !STOP.has(clean[i].toLowerCase()) && !/^(?:I|He|She|It|They|We|Its|His|Her|Their|This|Now|Last)$/.test(clean[i]));
  if (names.length) return names;
  const long = all.filter(i => clean[i].length >= 7).sort((a, b) => clean[b].length - clean[a].length);
  return long.slice(0, 1);
}

/* The figures of a line, two at most, each with the words before and after
   it as they stand: "more than | 35 | years in prison". A year is not a
   figure, nor a word with a figure inside it ("G20", "9-year-old", "1-0"). */
/* A count written as a word, as headlines often do ("Nine killed as fire
   breaks out"): two to twenty, and the tens. Not "one", which mostly is not a
   count ("one of the biggest"); and a word count only with words after it to
   say what it counts. */
const COUNTS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const DIGITS = /^[₹$£€]?\d[\d,]*(?:\.\d+)?%?$/u;
const NAMING = /^(?:sector|ward|phase|block|gate|platform|route|highway|nh|sh|article|section|clause|rule|no|number|chapter|flight|room|plot|house|tower|floor|stage|level|grade|class|round|game|match|test|episode|season|part|act|bill|unit|zone|lane|road|street|pocket|terminal|pier|berth|bay|runway|line|bus|train|coach|seat|row|item|exhibit|case|fir|cr|wing|camp|post|pillar|km|kilometre|mile|milestone)$/i;
// The end of a label that says nothing: "fire tenders were"; or that waits for more: "Arabs fled across" (2026-12-22).
const HANGING = new Set(['were', 'was', 'is', 'are', 'be', 'been', 'has', 'have', 'had', 'will', 'would',
  'across', 'into', 'onto', 'through', 'within', 'over', 'under', 'near', 'along', 'around', 'between', 'since', 'until', 'amid', 'toward', 'towards', 'against', 'during']);
export function figures(text) {
  const words = String(text || '').split(/\s+/).filter(Boolean), out = [];
  let skip = -1;
  words.forEach((w, i) => {
    if (out.length >= 2 || i <= skip) return;
    let n = bare(w);
    const word = COUNTS[n.toLowerCase()];
    if (word) {
      // One, and first: in lower case or opening a sentence, never in a title or a quote ("Dune: Part Three").
      if (out.length || /[‘’'"“”]/u.test(w) || (i > 0 && !ENDS.test(words[i - 1]) && /^[A-Z]/.test(n))) return;
      n = String(word);
    } else if (!DIGITS.test(n) || /^(?:1[89]|20)\d{2}$/.test(n)) return;
    // Nor a number that names, not counts: "Gurugram's Sector 37", "Platform 4", "Gate 2" (2026-12-21, a Reel opened on "Sector 37").
    if (NAMING.test(bare(words[i - 1] || ''))) return;
    // Nor a day of a month ("on December 11", "Dec 20", "13 January"): 8 of the 145 in the kept lists were.
    if (MONTH.test(bare(words[i - 1] || '')) || MONTH.test(bare(words[i + 1] || ''))) return;
    // "10 to 12 fire tenders" is one figure, not two (2026-12-20, the Surat fire's card read "10 Around / 12 fire tenders were").
    let at = i;
    // Going up only: "415 to 5" is a vote, two figures.
    const upTo = bare(words[i + 2] || '');
    if (!ENDS.test(w) && /^(?:to|or)$/i.test(words[i + 1] || '') && DIGITS.test(upTo)
        && parseFloat(upTo.replace(/[^\d.]/g, '')) > parseFloat(n.replace(/[^\d.]/g, ''))) {
      n = `${n}–${bare(words[i + 2])}`;
      at = skip = i + 2;
    }
    const label = [];
    if (!ENDS.test(words[at])) {
      for (let j = at + 1; j < words.length && label.length < 3; j++) {
        const x = bare(words[j]);
        if (!x || /\d/.test(x)) break;
        // "years in prison": "in" or "of" only between two of its words.
        if (STOP.has(x.toLowerCase()) && (!/^(?:in|of)$/i.test(x) || !label.length || STOP.has(bare(words[j + 1] || '').toLowerCase()) || !words[j + 1])) break;
        label.push(x);
        if (ENDS.test(words[j])) break;
      }
      while (label.length && (STOP.has(label[label.length - 1].toLowerCase()) || HANGING.has(label[label.length - 1].toLowerCase()))) label.pop();
    }
    if (word && !label.length) return;
    // The words before it only when they say how much ("more than 35"), or
    // when nothing after it says what it counts ("floods kill 11,").
    const pre = [];
    for (let j = i - 1; j >= 0 && pre.length < 2; j--) {
      if (ENDS.test(words[j]) || /\d/.test(words[j])) break;
      pre.unshift(words[j]);
    }
    const before = pre.join(' ');
    const much = before.match(QUANT);
    out.push({ n, pre: much ? much[0] : (label.length ? '' : before), label: label.join(' ') });
  });
  return out;
}

/* What the captions say: our own line, or else the newsroom's opening one. */
export const scriptOf = story => String(story?.ours || (story?.details || [])[0] || '').trim();

/* What a voice says after the headline: our line, and — the owner,
   2026-12-19, "the person speaking can you do more" — one more of the
   newsroom's own lines, the first that says something ours does not (fewer
   than half its words are in ours), if it is short enough to say. */
export function reportOf(story) {
  const ours = scriptOf(story);
  const words = t => String(t || '').toLowerCase().match(/[\p{L}\p{N}']+/gu) || [];
  // The words that carry meaning: no joining words, nothing of two letters.
  const content = t => words(t).filter(w => w.length > 2 && !STOP.has(w) && !/^(?:said|says|has|have|had|was|were|been|are|this|its|his|her|their)$/.test(w));
  const have = new Set(content(ours)), figs = new Set(words(ours).filter(w => /\d/.test(w)));
  const more = (story?.details || []).find(l => {
    const all = words(l), c = content(l);
    // A line with one of our figures in it tells the same thing again.
    if (l === ours || all.length < 6 || all.length > 40 || all.some(w => /\d/.test(w) && figs.has(w))) return false;
    return c.length && c.filter(x => have.has(x)).length / c.length < 0.4;
  });
  return more ? `${ours} ${more}` : ours;
}

/* What the voice tells (the owner, 2026-12-19: "better way to narrate … more
   depth"): a report, not a line. Our own line leads; then the lines the
   story's cards carry — the newsrooms' own words, already read, with no
   outlet named and nothing cut off (lib/compose.mjs) — in the order the
   cards give them: what happened, what else is known, the background, what
   comes next. Each must add something: none that repeats one of our figures
   or whose words are mostly said already, none cut short of a full stop,
   none that guesses ("would have", "could have").
   Five sentences and about sixty words at most — under thirty seconds, said one
   sentence at a time with a presenter's breath between (PAUSE). Pure. */
export const PAUSE = 0.3, MOST_WORDS = 60, MOST_PARTS = 5;
/* How long the voice rests before a sentence. Six-tenths of a second after every one, the same each time, was half of
   "like a child reading each sentence and full stop" (the owner, 2026-12-22): a teller runs on, and waits only where
   the story turns. Pure. */
export const TURN = 0.2;
export const restBefore = text => PAUSE + (/^(?:But|Now|Then|Yet|Until|And yet|Except)\b/.test(String(text || '').trim()) ? TURN : 0);
export function narrationOf(story) {
  /* The story told as a story (the owner, 2026-12-20: "i want the story to
     have a narrative style"): our own telling, written when the story is
     read (automation/told.mjs; lib/ours.mjs, whyNotTold, holds it to what
     the newsrooms reported). Where there is none, the lines as before. */
  // The hook first (story.hook, told.mjs --hook): said, and alone on the screen while it is.
  if (Array.isArray(story?.told) && story.told.length && story?.ours) return [story.hook, ...story.told].map(t => String(t || '').trim()).filter(Boolean);
  const ours = scriptOf(story);
  if (!ours) return [];
  const words = t => String(t || '').toLowerCase().match(/[\p{L}\p{N}']+/gu) || [];
  const content = t => words(t).filter(w => w.length > 2 && !STOP.has(w) && !/^(?:said|says|has|have|had|was|were|been|are|this|its|his|her|their|also)$/.test(w));
  const out = [ours], have = new Set(content(ours)), figs = new Set(words(ours).filter(w => /\d/.test(w)));
  let n = words(ours).length;
  const more = moreLinesOf(story);
  const pool = [...detailLinesOf(story), ...(Array.isArray(more) ? more.flat() : [])].map(l => String(l || '').trim());
  for (const l of pool) {
    if (out.length >= MOST_PARTS) break;
    const all = words(l), c = content(l);
    if (all.length < 6 || all.length > 45 || !/[.!?]["”’']?$/u.test(l) || out.includes(l)) continue;
    // A guess is not news ("Sri Lanka would have been happy with their recovery").
    if (/\b(?:would|could|might|may|must) have\b/i.test(l)) continue;
    if (all.some(w => /\d/.test(w) && figs.has(w))) continue;
    if (!c.length || c.filter(x => have.has(x)).length / c.length >= 0.4) continue;
    if (n + all.length > MOST_WORDS) continue;
    out.push(l);
    n += all.length;
    c.forEach(x => have.add(x));
    all.filter(w => /\d/.test(w)).forEach(w => figs.add(w));
  }
  return out;
}

/* The figures for the first second: the headline's, or else our line's —
   our own line alone (story.line, where the Reel's view puts the whole
   narration in story.ours), never a figure from further down the story told
   out of its place (2026-12-20, "Around 10 to 12 fire tenders" opened the
   Surat fire's Reel instead of the nine killed). */
export function hookOf(story) {
  const h = figures(story?.display || story?.headline);
  return h.length ? h : figures(story?.line ?? story?.ours);
}

/* When everything happens, on the beat grid. */
export function timeline(story) {
  const nums = hookOf(story);
  const hookEnd = nums.length ? HOOK : HOOK_PLAIN;
  let t = hookEnd;
  const captions = pieces(scriptOf(story)).map(words => {
    const c = { at: r3(t), words, step: HALF };
    t += words.length * HALF + HALF;          // a half beat a word, a half beat to read it
    return c;
  });
  const endAt = r3(snap(t));
  return {
    beat: BEAT, numberAt: nums.length ? 0.25 : null, countEnd: nums.length ? 0.95 : null, hookEnd,
    captions, shots: [0, hookEnd, r3(snap(hookEnd + (endAt - hookEnd) / 2))], endAt, total: r3(endAt + END_BEATS * BEAT),
  };
}

/* With a voice (the owner, 2026-12-19: "there was no person telling
   anything about it … AI voice with label"): the voice sets the length.

   It opens and closes as news does (the owner, the same evening: "start and
   end the reel better like a news, not just by reading the headlines"). A
   headline is written to be read, not said — "Ecuador floods kill 11, 12
   missing amid El Nino storms" is nobody's sentence — so it stays on the
   screen and is not read. The Reel opens on the news bed's hit with the
   headline and its figure up, and the voice goes straight into the story:
   a breaking story first says so (OPENER), then our own line and the
   newsroom's next (reportOf), the captions under the picture with it. At
   the end card the voice signs off, the same words every time (SIGN_OFF) —
   a channel's close, not a cut.

   `open`, `line` and `close` are the three readings' lengths in seconds
   (`open` 0 when there is none). Pure. */
export const LEAD = 0.25, GAP = 0.35, TAIL = 0.6, END_SECONDS = 2.4, VOICE_AT = 0.45;
export const OPENER = 'Breaking news.';
/* What the voice ends on: the question on the last page, where the story has one of its own, said aloud. It said "Follow us for
   more" over a question that only those who read saw; and an answer is what a question is for (26 December 2026). Our name and
   "Follow" stand on the page all the while. `ending`: what that page asks (caption.mjs, endingOf), nothing where people were hurt. Pure. */
export const signOffOf = (story, ending) => (story?.ask && ending === story.ask ? String(story.ask).trim() : SIGN_OFF);
export const SIGN_OFF = 'Follow us for more.';   // shorter since 2026-12-22: three seconds of goodbye is three seconds people leave in; and with no name in it a model says oddly — the name is on the screen
/**
 * The photograph the place strap stands on, by the same count as whereFrom() in motion-frame.html: the first after the opening
 * line that is of these days and not a drawing. “Petrapole, West Bengal” stood on policemen in Bangladesh (2026-12-28): the
 * strap was true of the picture the Reel opened on, and nothing said that it had landed on another one.
 */
export function strapOn(cuts = [], from = 0.35, { old = () => false, drawn = () => false } = {}) {
  const on = cuts.filter(c => c.at <= from).pop();
  if (on && !old(on.pic)) return [on, ...cuts.filter(c => c.at > from && c.at < from + 3.05)].find(c => !old(c.pic) && !drawn(c.pic))?.pic ?? null;
  return cuts.find(c => c.at > from && !old(c.pic) && !drawn(c.pic))?.pic ?? null;
}
/* …and there it is shown only where it is known to be true: on the photograph the Reel opened on, or on the one it was named for (scenes.mjs --where
   "Place · day|part of its address"). "Gurez · December 31" stood on a digger clearing a road nobody had said was in Gurez, and "Kashmir" before it: the
   review said so in orange, twice in one afternoon, and each time the film was made again (31 December 2026). Pure. */
export const strapTrue = (on, opening, pics = [], named = null) => on != null && (on === opening || (!!named && String(pics[on]?.url || '').includes(named)));

export const HOOK_AT = 0.35, HOOK_REST = 0.2, HOOK_PAUSE = 0.55, HOOK_LIFT = 0.35;             // a Reel with a hook speaks at once — after the opening hit, not under it
/* The picture a Reel opens on: the owner's own film, however dark the night; then the one asked for by whoever looked at
   them (scenes.mjs --open); then the first light enough to see behind the words, and never a file picture. The page chose
   it by itself, and the cuts were laid as though it were the first: Rajasthan's and El Niño's opened on a picture and
   went straight to it again (2026-12-24). `light` is a picture's brightness, 0 to 255. Pure. */
export const LIGHT_ENOUGH = 62;
/* A story whose headline begins with somebody's name opens on them, where a picture's own address says it is them and nobody
   else: Shreyas Iyer's opened on Rohit Sharma's face, over "Demoted … and captain" (2026-12-25). `who`: { name, others }. */
const slugOf = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function namesThem(url, who) {
  if (!who?.name || who.name.trim().split(/\s+/).length < 2) return false;
  let at = String(url || ''); for (let i = 0; i < 2; i++) { try { at = decodeURIComponent(at); } catch {} }
  const slug = `-${slugOf(at)}-`;
  return slug.includes(`-${slugOf(who.name)}-`) && !/-(?:squads?|teams?|announce\w*|vs|versus|and|with|collage)-/.test(slug) && !(who.others || []).some(o => slugOf(o).length > 3 && slug.includes(`-${slugOf(o)}-`));
}
/* A picture of one of the people in it, under words that are about another: Shubhankar Sharma's swing, from a page headed with his
   name, stood over "Kshitij Naveed Kaul had started … in front" and over "It is his first title since August 2025" (28 December
   2026). Whose picture it is: the name in the file's own, or the first in its page's address. It may stand where that person is
   named; anywhere else the listener takes them for the one the story is about. Its page alone is a hint (`sure` false): the
   page of a man shot by the police shows the drivers who stopped work for him. `shown`: [seconds, picture]; `partsAt`: when each
   part is said, the opening line first; `lead`: whoLeads(). A story of a team has nobody at its head, and was not asked about at all:
   the bowler who took the wickets stood over "Then Laura Wolvaardt and Sune Luus put on 96 together" (31 December 2026). There it is
   told where the words name somebody else of its people, and not the one shown; `place(name)`: a country is nobody. Told to whoever
   looks. Pure. */
const RIVAL = /\b(?:the other (?:man|woman|one|player|boat|side)|rivals?|opponents?|runner-up)\b/i;          // spoken of, though not by name
export function underAnother(pictures = [], shown = [], partsAt = [], story = {}, lead = null, place = () => false) {
  if (!partsAt.length) return [];
  const lines = [story.hook || '', ...(story.told || [])], people = new Map(), NAME = /((?:\b[\p{Ll}]+\s+)?)(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)+)/gu;
  for (const line of lines) for (const [, before, name] of line.matchAll(NAME).map(([all, b, n]) => [all, b, /^(?:Then|But|And|So|Now|Still|When|As|After|Before|Since|With)\s+\S+\s+\S/.test(n) ? n.replace(/^\S+\s+/, '') : n])) people.set(name, people.get(name) || !/^(?:the|in|at|from|near|of|to|across|for)\s+$/i.test(before));
  const clean = a => { let at = String(a || ''); try { at = decodeURIComponent(at); } catch {} return `-${slugOf(at)}`; };
  const names = [...people].filter(([, person]) => person).map(([name]) => name).filter(somebody).filter(n => !place(n)).filter(n => !lead?.name || !slugOf(lead.name).includes(slugOf(n)) && !slugOf(n).includes(slugOf(lead.name)));
  const last = n => n.replace(/['’]s$/, '').split(/\s+/).pop(), another = (line, who) => !!lead?.name || names.some(n => last(n) !== last(who) && line.includes(last(n)));
  const whose = p => { const file = clean(String(p?.url || '').split(/[?#]/)[0].split('/').pop()), page = clean(p?.pageUrl), all = [lead?.name, ...names].filter(Boolean), first = slug => all.map(n => [n, slug.indexOf(`-${slugOf(n)}`)]).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1])[0]?.[0]; return first(file) ? { who: first(file), sure: true } : first(page) ? { who: first(page), sure: false } : null; };
  const out = [];
  pictures.forEach((p, i) => {
    const { who, sure } = whose(p) || {}; if (!who || who === lead?.name) return;
    for (const [t, k] of shown) if (k === i) { const n = Math.max(0, partsAt.filter(x => x <= t + 0.2).length - 1), line = lines[n] || ''; if (!line.includes(who) && !line.includes(who.split(/\s+/).pop()) && !RIVAL.test(line) && another(line, who) && !out.some(o => o.picture === i && o.line === line)) out.push({ picture: i, who, sure, line }); }
  });
  return out;
}
/* Somebody the telling speaks of without a name ("Taiwan's president answered") and whom the kept facts do name: his picture's file says "taiwan-lai", no line
   does, and nothing was said when Lai Ching-te stood over "A year ago he called joining it to China unstoppable", which was Xi Jinping (1 January 2027, seen
   before it was sent). Every line he stands over is read out to whoever looks; which are his, only they can tell. A hint, never a refusal. Pure. */
export function unnamedFaces(pictures = [], shown = [], partsAt = [], story = {}, place = () => false) {
  if (!partsAt.length) return [];
  const lines = [story.hook || '', ...(story.told || [])], said = lines.join(' '), facts = [...(story.details || []), ...(story.more || []).flat(), ...(story.looked || []).map(x => x.say)].join(' . ');
  const people = [...new Set([...facts.matchAll(/((?:\b[\p{Ll}]+\s+)?)(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)+)/gu)].filter(([, b]) => !/^(?:the|in|at|from|near|of|to|across|for)\s+$/i.test(b)).map(m => m[2].replace(/['’]s$/, '')))]
    .filter(somebody).filter(n => !place(n)).filter(n => !n.split(/\s+/).some(w => w.length > 2 && said.includes(w)));
  return pictures.flatMap((p, i) => {
    let file = String(p?.url || '').split(/[?#]/)[0].split('/').pop(); try { file = decodeURIComponent(file); } catch {}
    const slug = `-${slugOf(file)}-`, who = people.find(n => n.split(/\s+/).some(w => slugOf(w).length > 2 && slug.includes(`-${slugOf(w)}-`)));
    const over = who ? [...new Set(shown.filter(([, k]) => k === i).map(([t]) => lines[Math.max(0, partsAt.filter(x => x <= t + 0.2).length - 1)] || ''))] : [];
    return over.length ? [{ picture: i, who, lines: over }] : [];
  });
}
/* Two capitalised words side by side are not always somebody: "On Monday" was told of as a person over IIT Madras's front (30 December 2026).
   Nor is an office, a body or a place: "Deputy National Security Advisor" was taken for a man in the Foreign Secretary's own Reel, the same day.
   Nor a company or what it makes: "Truth Social" refused a Reel in which Trump stood over words about his own posts (31 December 2026). */
const NOT_A_NAME = /^(?:On|In|At|By|The|But|And|So|Now|Then|Still|Its|It|He|She|They|We|Before|After|Since|Other|Two|Three|Both|That|This|No|Only|When|As|For|From|With|Last|Next|New)\b|\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Secretary|Advisor|Adviser|Minister|President|Deputy|National|Security|Foreign|Airport|Station|Road|Cup|League|Trophy|University|Institute|Hospital|Force|Commission|Committee|Council|Eve|Metro|Line|High Court|Supreme Court|Social|Media|Group|Company|Corporation|Studios?|Airlines|Airways|Bank|Motors)\b/;
const somebody = name => !NOT_A_NAME.test(name);
/* A drawing that names somebody no picture is of stays up until their sentence is over. Taken down after its few seconds, it left Nick Park's own
   face over "… in Cardiff, honoured for health care", which was a pharmacist (31 December 2026): until then somebody had to remember to ask
   for it (`stay`). `lead`: whoLeads(), whose pictures they are. Pure. */
export function staysFor(scene, story = {}, lead = null) {
  const line = [story.hook, ...(story.told || [])][scene?.say] || '', words = [scene?.title, scene?.big, scene?.small, ...(scene?.items || []).flatMap(i => [i.label, i.t]), ...(scene?.parts || []).map(p => p.label)].filter(Boolean).join(' . ');
  const said = [...line.matchAll(/((?:\b[\p{Ll}]+\s+)?)(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)+)/gu)].filter(([, before]) => !/^(?:the|in|at|from|near|of|to|across|for)\s+$/i.test(before)).map(m => m[2].replace(/['’]s$/, '')).filter(somebody);
  return said.some(n => !(lead?.name && (lead.name.includes(n) || n.includes(lead.name))) && words.includes(n.split(/\s+/).pop()));
}
/* The other way about: the picture a Reel opens on is taken for the one the story is about, and it came again at the end of a
   sentence about somebody else — Smriti Mandhana, bat raised, over "… and climbed ten places to 37th", which was Shafali Verma
   (30 December 2026, seen before it was sent; nothing had said so, because the file's name is nobody's). Where the line being said
   names another of the story's people and not the lead. A hint for whoever looks, never a refusal: a line may be about both. Pure. */
export function leadUnderAnother(shown = [], partsAt = [], story = {}, lead = null) {
  if (!lead?.name || !partsAt.length || !shown.length) return [];
  const lines = [story.hook || '', ...(story.told || [])], people = new Set(), NAME = /((?:\b[\p{Ll}]+\s+)?)(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)+)/gu;
  for (const line of lines) for (const [, before, name] of line.matchAll(NAME)) if (!/^(?:the|in|at|from|near|of|to|across|for|against|versus|beat|beats|beating)\s+$/i.test(before)) people.add(name);
  const last = n => n.split(/\s+/).pop(), mine = [lead.name, last(lead.name)];
  const others = [...people].filter(somebody).filter(n => !slugOf(lead.name).includes(slugOf(n)) && !slugOf(n).includes(slugOf(lead.name)) && last(n) !== last(lead.name));
  const opening = shown[0]?.[1], out = [];
  for (const [t, k] of shown.slice(1)) {
    if (k !== opening) continue;
    const n = Math.max(0, partsAt.filter(x => x <= t + 0.2).length - 1), line = lines[n] || '';
    if (n < 1 || mine.some(w => line.includes(w))) continue;
    const who = others.find(o => line.includes(o) || new RegExp(`(?<![\\p{L}])${last(o).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u').test(line));
    if (who && !out.some(o => o.line === line)) out.push({ picture: k, who, line });
  }
  return out;
}
/* And where nobody leads the headline, or the file has only a surname: "Kapp.jpg", the one photograph of a cricket match, opened a
   Reel on "Chloe Tryon took five of India's wickets" (30 December 2026, seen before it was sent). underAnother() asks only where a
   headline begins with a name, and only for a whole name in the file. Here: a picture whose file's own words hold one of the story's
   people, whole or by surname, and no other of them, shown while the line said names another and not that one. A hint (🟠). Pure. */
export function nameUnderAnother(pictures = [], shown = [], partsAt = [], story = {}) {
  if (!partsAt.length || !shown.length) return [];
  const lines = [story.hook || '', ...(story.told || [])], people = new Set(), NAME = /((?:\b[\p{Ll}]+\s+)?)(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)+)/gu;
  for (const line of lines) for (const [, before, name] of line.matchAll(NAME)) if (!/^(?:the|in|at|from|near|of|to|across|for|against|versus|beat|beats|beating)\s+$/i.test(before)) people.add(name);
  const all = [...people].filter(somebody), last = n => n.split(/\s+/).pop(), names = line => all.filter(n => line.includes(n) || new RegExp(`(?<![\\p{L}])${last(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u').test(line));
  const out = [];
  pictures.forEach((p, i) => {
    let file = String(p?.url || '').split(/[?#]/)[0].split('/').pop() || ''; try { file = decodeURIComponent(file); } catch {}
    const words = slugOf(file.replace(/\.[a-z]{3,4}$/i, '')).split('-'), has = n => words.includes(slugOf(last(n))) && slugOf(last(n)).length > 3;
    const whose = all.filter(has); if (whose.length !== 1) return;
    const who = whose[0];
    for (const [t, k] of shown) if (k === i) {
      const n = Math.max(0, partsAt.filter(x => x <= t + 0.2).length - 1), line = lines[n] || '', said = names(line);
      if (said.length && !said.includes(who) && !out.some(o => o.picture === i && o.line === line)) out.push({ picture: i, who, other: said[0], line });
    }
  });
  return out;
}
/* A picture whose own name is somebody the story does not speak of: "18015-vaidehi-chaudhari-source-ht.webp" stood over
   "a first tennis title", Sahaja Yamalapalli's, because the page it was on named them both (2026-12-27). Two words side by
   side in the file's name and in its page's address, neither of them in the story. Told to whoever looks. Pure. */
export function namesAnother(url, page, story) {
  let file = String(url || '').split(/[?#]/)[0].split('/').pop() || '', on = String(page || '');
  try { file = decodeURIComponent(file); on = decodeURIComponent(on); } catch {}
  const words = s => slugOf(s).split('-').filter(Boolean), stem = words(file.replace(/\.[a-z]{3,4}$/i, '')), slug = words(on);
  const told = new Set(words([story?.display, story?.headline, story?.hook, story?.ours, ...(story?.told || []), ...(story?.details || []), ...(story?.more || []).flat(), ...(story?.looked || []).map(f => f?.say || '')].join(' ')));
  const like = (a, b) => a.length > 3 && b.length > 3 && a.slice(0, 4) === b.slice(0, 4), known = w => told.has(w) || [...told].some(x => like(x, w));
  for (let i = 0; i + 1 < stem.length; i++) {
    const [a, b] = [stem[i], stem[i + 1]]; if (![a, b].every(w => /^[a-z]{4,}$/.test(w)) || known(a) || known(b)) continue;
    if (slug.some((w, j) => like(w, a) && like(slug[j + 1] || '', b))) return `${a} ${b}`;
  }
  return null;
}
export function openingOf(pics, asked = null, who = null) {
  const list = pics || [], light = list.map(p => (p?.file ? -1 : p?.light ?? 0));
  if (list[0]?.own) return 0;
  const by = asked ? list.findIndex(p => String(p?.url || '').includes(asked)) : -1;
  if (by >= 0) return by;
  const them = who ? list.findIndex((p, i) => light[i] >= LIGHT_ENOUGH && namesThem(p?.url, who)) : -1;
  if (them >= 0) return them;
  const ok = light.findIndex(x => x >= LIGHT_ENOUGH);
  return ok >= 0 ? ok : Math.max(0, light.indexOf(Math.max(...light, -1)));
}
export const FORM = 25;                 // 2: the open and close; 3: told in sentences (narrationOf); 4: file pictures; 5: the strap gone by the end card; 6: three looks, close shots of one picture, our own end slate; 7: pictures of the places named; 8: captions on the words as heard; 9: the news's own pictures — every newsroom's article opened, the other newsrooms reporting it, no place's picture. 14: figures true from the first, drawings on the words, the line that fills, a last page that says what happened; 15: no picture again before all are seen, an opening that comes closer with each word, drawings on the story's photograph, the words to come lighter, times said; 17: an opening that lands, a second shot inside its line, words that land, the end running into the beginning, sending it on asked for; 18: a taller picture and bigger words, the word that matters jumping as it is said, who to send it to, the opening held on the person, names said by their letters; 19: faces found, turned aside or not (lib/faces.py), who is spoken of kept on, drawings on the picture just seen, the line of a list being said lit, steps numbered; 20: a map that comes in to the place, titles to be read, whatever stands out kept in the shot, blurred sides cut off, the question said aloud; 21: a head whole in the opening's nearer shot, what is named shown, people in a row, no face under a crime's words, no advert or logo for a photograph; 22: real film that anybody may use, running on under a closer shot and held on what it shows, an opening that says what happened, quiet music for a death; 23: a voice softer or brighter by the news, no file picture named for another country, no print or painting of long ago, Wikipedia's photographs whole, free film fetched once and cut. 24: a drawing up until its sentence about somebody is over, no app taken for a person, no library's photograph; 25: a photograph set on a sentence kept in it, a place only where it is true, no count of nobody without by when, an opening that names, no page that is a list. Another form is made again
/* No line in a rush: a voice left to itself said one line of a Reel at 150 words a minute and the next at 210, and
   the last, where the story lands, at 200. How much a line is slowed, 1 for as it is. Counted as it is said:
   "1963" is two words. Pure. */
export const MOST_PACE = 178, LEAST_SLOWED = 0.84;
/* Counted in syllables, not words, since the same evening: "They had been recruited into the Russian army" was a rush at
   6.8 a second, and "Some of them plan to appeal" was none at 233 words a minute. A newsreader is near 4.8. */
export const MOST_SYLLABLES = 5.2;
export const syllables = text => forSpeech(String(text || '')).toLowerCase().split(/[\s\-\u2013\u2014]+/).map(w => w.replace(/[^\p{L}]/gu, '')).filter(Boolean)
  .reduce((n, w) => n + Math.max(1, (w.replace(/(?<![aeiouy])e$|(?<=[^aeiouytd])ed$/, '').match(/[aeiouy]+/g) || []).length), 0);
export function evened(text, seconds) {
  const n = forSpeech(text).trim().split(/\s+/).filter(Boolean).length;
  if (n < 5 || !(seconds > 0)) return 1;
  return +Math.min(1, Math.max(LEAST_SLOWED, MOST_SYLLABLES / (syllables(text) / seconds))).toFixed(3);
}
/* As fast as the Reel most watched on our own account (the owner, 2026-12-22: "match it with the speed of the highest
   liked video i mean speech"). The Gurugram fire's, 1,201 views, measured on its film: 4.65 syllables a second inside
   its sentences, some 185 words a minute, and a third of a second between them; the evening's Reels ran at 4.3 and
   rested twice as long. So the whole of a Reel is brought to it, together, and no one line far past it. What each line
   is played at, 1 for as it is. Pure. */
/* …and at its words a minute, since 2026-12-26. Our words had grown plainer, and so shorter: at the same syllables a second
   forty-one of forty-nine Reels were read at more than 190 words a minute inside their sentences, the middle one at 204, and the
   one they were to be as fast as was at 185. The slower of the two wins, down to a sixth slower than the voice gave it. */
export const HIT_SPEED = 4.65, HIT_MOST = 5.5, HIT_WORDS = 185;
export function matchedPace(texts, seconds) {
  const n = texts.map(syllables), known = texts.map((_, i) => seconds[i] > 0), all = n.reduce((a, x, i) => a + (known[i] ? x : 0), 0), secs = seconds.reduce((a, s, i) => a + (known[i] ? s : 0), 0);
  if (!all || !secs) return texts.map(() => 1);
  const words = texts.reduce((a, t, i) => a + (known[i] ? forSpeech(String(t || '')).trim().split(/\s+/).filter(Boolean).length : 0), 0);
  const by = Math.min(1.25, Math.max(0.88, HIT_SPEED / (all / secs)), Math.max(0.84, HIT_WORDS / (words / secs * 60)));
  return texts.map((t, i) => (known[i] ? +Math.max(0.8, Math.min(by, HIT_MOST / (n[i] / seconds[i]))).toFixed(3) : 1));
}
/* A line of four words or fewer is said for its weight — "It is not." — and is left a moment longer. */
/* A storyteller's way with it (the owner, 2026-12-22, of a narrator they sent thirty seconds of: "make our audio
   like that"). Measured: the first ten seconds at half the speed of the rest and quieter, with rests of 0.4 to 0.9 of
   a second; then up to a newsreader's speed, louder, and hardly a rest. So each line has its pace, its level and the
   rest before it, from how far into the story it comes. The opening line is not made quiet: it has to be heard on a
   telephone. Pure. */
export function arcOf(texts) {
  const n = texts.map(t => String(t || '').trim().split(/\s+/).filter(Boolean).length), all = n.reduce((a, b) => a + b, 0) || 1;
  let before = 0;
  return n.map((w, i) => {
    const at = before / all; before += w;
    const slow = at < 0.3, rising = at < 0.45;
    return { pace: i === 0 ? 0.88 : slow ? 0.84 : rising ? 0.94 : 1.03, gain: i === 0 ? -1 : slow ? -4 : rising ? -2 : 0,
      rest: i === 0 ? 0 : i === 1 ? 0.9 : +((slow ? 0.7 : rising ? 0.55 : 0.4) + (n[i - 1] <= 4 ? 0.2 : 0)).toFixed(2) };
  });
}
/* Where the opening is cut to its second shot, nearer: on a word, the one after a comma or a stop where there is one, or
   else the one nearest half way; never in its first 0.8 of a second or its last 0.7, and not in a line too short to be
   two shots. Pure. */
export function secondShot(hook) {
  const ws = hook?.words || [], ok = ws.map((x, i) => ({ at: x.at, i })).filter(x => x.i && x.at >= 0.8 && x.at <= (hook.until || 0) - 0.7);
  if (ws.length < 4 || !ok.length) return null;
  const mid = (hook.until || 0) / 2, near = list => list.reduce((a, b) => (Math.abs(b.at - mid) < Math.abs(a.at - mid) ? b : a)).at;
  const turns = ok.filter(x => /[,.;:?!\u2014]["”’']?$/.test(ws[x.i - 1].w));
  return near(turns.length ? turns : ok);
}
export const LAND = 0.25, shortLine = text => String(text || '').trim().split(/\s+/).length <= 4;
export function voicedTimeline(story, { open = 0, line = 0, parts = null, close = 0, pictures = 1, rests = null }) {
  const hooked = !!story?.hook && !!parts && parts.length > 1;
  const nums = hooked ? [] : hookOf(story);
  let hookEnd = nums.length ? 2.4 : 1.8;
  const lineAt = r3(open ? VOICE_AT + open + GAP : hooked ? HOOK_AT : VOICE_AT);
  // Each sentence said by itself, a breath between; its captions share out its own time.
  const said = parts && parts.length ? parts : [{ text: scriptOf(story), seconds: line }];
  const captions = [], partsAt = [];
  let t = lineAt;
  said.forEach((part, k) => {
    if (k) t += rests?.[k] ?? (k === 1 && hooked ? HOOK_PAUSE : restBefore(said[k].text) + (shortLine(said[k - 1].text) ? LAND : 0));   // the hook is left to land
    partsAt.push(r3(t));
    const ps = pieces(part.text);
    const n = ps.reduce((a, p) => a + p.length, 0);
    if (Array.isArray(part.times) && part.times.length === n) {
      /* Each piece on screen as its first word is said, and each word lit as
         it comes (alignWords: what a listener heard, and when). */
      let wi = 0;
      ps.forEach((words, i) => {
        const at = t + part.times[wi], next = i + 1 < ps.length ? t + part.times[wi + words.length] : t + part.seconds;
        captions.push({ at: r3(at), words, step: r3(Math.max(0.08, (next - at) / Math.max(1, words.length + 0.5))) });
        wi += words.length;
      });
    } else {
      const weight = ps.map(p => p.join(' ').length + (ENDS.test(p[p.length - 1]) ? 8 : 2));
      const sum = weight.reduce((a, b) => a + b, 0) || 1;
      let u = t;
      ps.forEach((words, i) => {
        const d = part.seconds * weight[i] / sum;
        captions.push({ at: r3(u), words, step: r3(d / Math.max(1, words.length + 0.5)) });
        u += d;
      });
    }
    t += part.seconds;
  });
  /* The hook's own words are the screen while it is said (motion-frame.html,
     drawHook), so they are not captions as well. */
  let hook = null;
  if (hooked) {
    const mine = pieces(said[0].text).length, caps = captions.splice(0, mine);
    hookEnd = r3(partsAt[0] + said[0].seconds + HOOK_REST);
    hook = { until: hookEnd, words: caps.flatMap(c => c.words.map((w, i) => ({ w, at: r3(c.at + i * c.step) }))) };
  }
  /* The hook stays until the next sentence is about to be said, and lifts as
     its first words come: with it gone sooner, the screen had a picture and
     not a word on it for half a second, just where people decide to leave
     (2026-12-22). */
  if (hooked && captions.length) hook.until = hookEnd = r3(Math.max(hookEnd, captions[0].at - HOOK_LIFT));
  if (hooked) hook.cut = secondShot(hook);
  for (const [i, c] of captions.entries()) {
    const before = captions[i - 1]?.words;
    c.key = keyWords(c.words, !before || /[.?!]["”’']?$/.test(before[before.length - 1]));
  }
  const endAt = r3(Math.max(hookEnd + 1, t + TAIL));
  const closeAt = r3(endAt + 0.45);
  const tl = {
    beat: BEAT, numberAt: nums.length ? LEAD : null, countEnd: nums.length ? LEAD + 0.7 : null, hookEnd, captions,
    endAt, total: r3(Math.max(endAt + END_SECONDS, closeAt + close + 0.8)),
    voice: { openAt: open ? VOICE_AT : null, lineAt, partsAt, closeAt: close ? closeAt : null },
    ...(hook ? { hook } : {}),
  };
  tl.cuts = shotPlan(tl, pictures);
  tl.shots = tl.cuts.map(c => c.at);
  return tl;
}

/* Whose face a photograph is, where its address says so and the story names two people or more: Carlsen's
   ("14carlsen.gif") was on the screen as the voice said "Viswanathan Anand" (2026-12-23). One named for one of
   them comes in as that name is said, and once; one named for two, or for nobody, is anybody's shot. Pure. */
export function faceIn(url, people) {
  const file = decodeURIComponent(String(url || '').split(/[?#]/)[0].split('/').pop().replace(/%(?![0-9a-f]{2})/gi, '')).toLowerCase();
  const all = [...new Set((people || []).filter(p => p && !p.place && !p.body).map(p => p.name))];
  if (all.length < 2) return null;
  const its = all.filter(n => { const last = n.split(/\s+/).pop().toLowerCase(); return last.length > 4 && file.includes(last); });
  // "Mandhana-Shafali-centuries": two people, though the second goes by her first name.
  return its.length === 1 && !all.some(n => n !== its[0] && n.toLowerCase().split(/\s+/).some(w => w.length > 4 && file.includes(w))) ? its[0] : null;
}

const ITS_DAY = /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}|this (?:one|time|week))\b/i;
/** Whether the sentence being said at that second says the day of the news. */
export function saysItsDay(tl, at) {
  const starts = tl?.voice?.partsAt || [], k = starts.findLastIndex(x => x <= at + 0.05), from = starts[k] ?? 0, to = starts[k + 1] ?? Infinity;
  return ITS_DAY.test((tl?.captions || []).filter(c => c.at >= from - 0.05 && c.at < to - 0.05).flatMap(c => c.words).join(' '));
}

/* The shots of a voiced Reel (the owner, 2026-12-19: "always try to get more
   pictures or videos"). The first holds the story's own photograph through
   the headline; after it, a cut each time a caption starts once the shot
   has run long enough — sooner when there are more pictures to show — and
   never so near the end that a shot is a flash. The pictures are taken in
   turn, the story's own first, so each is seen before any comes back; one
   picture is cut into different framings of itself. Each shot moves: in,
   across, out, up, back. Pure. */
export const SHOT = 2.6, SHOT_ONE = 2.4, SHOT_LEAST = 1.7;   // 3.2, 3.0 and 2.2 until 2026-12-22
const MOVES = ['in', 'across', 'out', 'rise', 'back'], AGAIN = ['nearL', 'nearR', 'wide', 'rise'];
/* One picture is cut as a camera would cut one scene: close on one side,
   wide, close on the other (the owner, 2026-12-20, of a Reel that sat on one
   photograph for 28 seconds: "use more interesting methods"). */
export const ONE_MOVES = ['in', 'closeL', 'wide', 'closeR', 'out', 'across'];
// A drawn scene is read, not only seen: it stays longer.
export const SCENE_HOLD = 3.6;
/* No longer than there is something to read: two things are read in under three seconds, four in more. And no shot waits:
   a cut lands on a caption, and one that would keep the shot past this comes a caption early (form 16, 2026-12-24). A
   drawing that still runs longer is cut on itself, another of the story's photographs coming up behind it. */
export const SHOT_MOST = 3.4;
export const holdOf = scene => { const n = (scene?.items || scene?.marks || scene?.parts || []).length; return n >= 4 ? SCENE_HOLD : n === 3 ? 3.6 : scene?.kind === 'map' ? 3.1 : 3.5; };   // 3.2, 2.6 and 2.8 until 2026-12-24: four of them made 29% of a Reel, and a third is wanted (lib/better.mjs, MINE)
export function shotPlan(tl, pictures = 1) {
  const list = Array.isArray(pictures) ? (pictures.length ? pictures : [{}]) : Array.from({ length: Math.max(1, Math.floor(pictures) || 1) }, () => ({}));
  const n = list.length, aim = n > 1 ? SHOT : SHOT_ONE;
  /* A file picture of someone (lib/filepics.mjs) waits for its name: the
     first caption with the name's last word in it is when the voice says it. */
  const clean = w => String(w).replace(/[^\p{L}\p{N}-]/gu, '');
  const said = list.map(p => {
    // A picture of ours comes in on its own words (lib/scenes.mjs), and once.
    if (p?.scene) return sceneAt(tl, p.scene);
    // One set on words of the story (scenes.mjs --at): a woman in the crowd stood there as the voice said who "had stirred it up" (Noida, 2026-12-23).
    if (p?.cue) return sceneAt(tl, p.cue);
    if (!p?.name) return null;
    const last = clean(String(p.name).split(/\s+/).pop());
    const c = (tl.captions || []).find(k => k.words.some(w => clean(w) === last));
    return c ? c.at : null;
  });
  /* One picture set on words more than once (`more`): Tamil Nadu's team at the news and again at the last words. Only the first was
     heard, and the Railways stood under "now belongs to her home state" in three films running (Pushpa Senthilkumar, 2026-12-27). */
  const again = list.flatMap((p, i) => (p?.more || []).map(cue => ({ pic: i, say: cue.say, at: sceneAt(tl, cue) }))).filter(x => x.at != null), overAt = say => tl.voice?.partsAt?.[say + 1] ?? tl.endAt;
  let held = null;
  // The one it opens on, which need not be the first: it was, and the first was then never seen where another was asked for.
  const first = Math.max(0, list.findIndex(p => p?.open)), shown = new Set(list[first]?.cue || (list[first]?.open && said[first] != null) ? [] : [first]);
  const waiting = list.map((_, i) => i).filter(i => i !== first && said[i] == null && !list[i]?.scene);
  const pick = (at, now) => {
    /* …and never once its sentence is over: "63 brought out" had missed its place, and stood there two sentences later as the voice said
       that three had died somewhere else (Dras, 2026-12-26). A drawing not shown is a fault that is seen (`neverShown`); a number over
       the wrong words is a lie. */
    /* …nor a photograph set on words of a sentence: a protester's face, set on "People from Gurez protested", came on as the voice said
       "Officials blame the snow", for a drawing had held two photographs back (31 December 2026, seen before it was sent). */
    const past = i => { const sc = list[i]?.scene || (list[i]?.cue?.say ? list[i].cue : null); return !!sc && at >= (tl.voice?.partsAt?.[sc.say + 1] ?? tl.endAt) - 0.05; };
    const due = list.map((_, i) => i).filter(i => !shown.has(i) && said[i] != null && said[i] <= at + 1e-6 && !past(i));
    /* A drawing whose own word is being said comes in now, whatever photograph has been waiting longer: Rizwan's 1,326 came
       two shots late, and stood on the screen as the voice said Kishan's 1,343 (2026-12-24). */
    const drawn = due.find(i => list[i]?.scene && said[i] >= at - 0.3);
    if (drawn != null) return drawn;
    const back = again.filter(x => !x.done && x.at <= at + 1e-6 && at < overAt(x.say) - 0.05).sort((x, y) => y.at - x.at)[0], first1 = due.sort((x, y) => said[x] - said[y])[0];
    if (back && !(first1 != null && list[first1]?.cue && said[first1] >= back.at)) { for (const x of again) if (x.at <= back.at) x.done = true; held = back; return back.pic; }
    if (due.length) return first1;
    /* Who was brought in on their own words is still on while they are spoken of, in a nearer shot: the Queen came in as she was
       named, and her son stood there as the voice said that she took it to television (2026-12-25). Once more, not for ever. */
    // (Not before its words: the picture a Reel opened on, asked for again at "30 burial urns", was used up in the first sentence, 2026-12-27.)
    const on = list[now], over = on?.cue && on.set && !on.whole && (held?.pic === now || said[now] <= at + 1e-6) ? overAt(held?.pic === now ? held.say : on.cue.say) : null, run = cuts.length - 1 - cuts.findLastIndex(c => c.pic !== now);
    if (over != null && at < over - 0.05 && run < 2) return now;
    /* An older picture never fills a sentence that says the day of the news: divers of July 2017, with FILE on them, stood under "off Kirinda
       … on Saturday" (the elephant pulled out of the sea in Sri Lanka, 2026-12-28). One of the news does, seen before or not; where
       there is no other than the one on the screen, or the picture was set there by hand, nothing changes. */
    const fits = saysItsDay(tl, at) && list.some((p, i) => i !== now && p && !p.scene && !p.once && !p.old) ? i => !list[i]?.old : () => true;
    const next = waiting.findIndex(fits);
    if (next >= 0) return waiting.splice(next, 1)[0];
    // Everything due has been seen: back to one already shown, not the one on screen.
    const seen = [...shown].filter(i => !list[i]?.scene && !list[i]?.once && fits(i)).sort((x, y) => x - y), k = seen.indexOf(now);
    if (!seen.length && waiting.length) return waiting.shift();
    // After one of ours, the photograph longest unseen.
    const lastAt = i => cuts.reduce((a, c) => (c.pic === i ? c.at : a), -1);
    if (!seen.length) return [...shown].filter(i => !list[i]?.scene).sort((x, y) => lastAt(x) - lastAt(y))[0] ?? now;
    return k < 0 ? [...seen].sort((x, y) => lastAt(x) - lastAt(y))[0] : seen.length > 1 ? seen[(k + 1) % seen.length] : now;
  };
  const cuts = [{ at: 0, pic: first, move: 'in' }];
  const push = (at, early = 0) => {
    const pic = pick(at + early, cuts[cuts.length - 1].pic), before = cuts.filter(c => c.pic === pic).length;
    shown.add(pic);
    // One that comes back comes back nearer, on one side and then the other (motion-frame.html, still).
    const moves = n > 1 ? MOVES : ONE_MOVES;
    cuts.push({ at: r3(at), pic, move: list[pic]?.set && !list[pic]?.whole ? (before ? AGAIN[(before - 1) % AGAIN.length] : 'set') : list[pic]?.once || list[pic]?.whole ? 'named' : n > 1 && before ? AGAIN[(before - 1) % AGAIN.length] : moves[cuts.length % moves.length] });
  };
  // The cuts on a name are kept first; an ordinary cut gives way to one that is near.
  const fixed = [...new Set([...said, ...again.map(x => x.at)].filter(at => at != null && at >= tl.hookEnd + SHOT_LEAST && tl.endAt - at >= SHOT_LEAST))].sort((x, y) => x - y);
  // One named in the first words after the hook comes in with them: too near for a cut of its own, it had waited six seconds, for the
  // next (Aditya Mittal under "Who now owns the team …? Aditya Mittal does", 2026-12-24).
  if (tl.endAt - tl.hookEnd >= SHOT_LEAST) push(tl.hookEnd, SHOT_LEAST);
  for (const [i, c] of (tl.captions || []).entries()) {
    const last = cuts[cuts.length - 1].at;
    if (tl.endAt - c.at < SHOT_LEAST || c.at - last < SHOT_LEAST - 1e-9) continue;
    if (fixed.includes(c.at)) { push(c.at); continue; }
    const next = fixed.find(f => f > c.at);
    if (next != null && next - c.at < SHOT_LEAST) continue;
    /* A drawing set to stay (`stay`) is up until its sentence is over, cut on itself where that is long: with it gone after
       three seconds, Ishan Kishan's face came in as the voice said another batter's name and his runs (2026-12-24). */
    const on = list[cuts[cuts.length - 1].pic]?.scene, over = on?.stay ? tl.voice?.partsAt?.[on.say + 1] ?? tl.endAt : null;
    // …or until the next drawing of the same sentence is due, whose own word came too soon after for a cut of its own.
    if (over != null && list.some((p, j) => p?.scene?.say === on.say && !shown.has(j) && said[j] != null && said[j] <= c.at + 1e-6)) { push(c.at); continue; }
    if (over != null && c.at < over - 0.05) continue;
    /* A photograph set on words that were said while another shot was still too new to leave comes in as soon as it may, while its own
       sentence is on: it was passed over for the next drawing, and never seen (31 December 2026). */
    if (list.some((p, j) => p?.cue?.say && !shown.has(j) && said[j] != null && said[j] <= c.at + 1e-6 && c.at < overAt(p.cue.say) - 0.66)) { push(c.at); continue; }
    // A caption a breath early is as good: cuts land on a caption, and they come every second or two.
    const scene = list[cuts[cuts.length - 1].pic]?.scene, hold = scene ? holdOf(scene) : aim, after = (tl.captions || [])[i + 1]?.at ?? tl.endAt;
    if (c.at - last >= hold - 0.25 || (after - last > SHOT_MOST && c.at - last >= (scene ? hold - 0.7 : SHOT_LEAST))) push(c.at);
  }
  return cutIn(cuts, tl, list);
}
/* The drawings of a Reel that never came on, from what it showed (`shown`: when each shot began, and of what; the photographs first, then
   the drawings). Pure. */
/* …and those that came on once their own sentence was over (a moment early, as the opening line ends, is no harm). `partsAt`: when each
   sentence begins, the opening line first. Pure. */
export const outOfPlace = (m, partsAt) => { const n = (m?.pictures || []).length; return !partsAt?.length ? [] : (m?.shown || []).filter(([at, i], k, all) => { const sc = (m.scenes || [])[i - n]; return sc && all[k - 1]?.[1] !== i && at >= (partsAt[sc.say + 1] ?? Infinity) - 0.05; }).map(([, i]) => m.scenes[i - n]); };
/* The photographs set on a sentence (scenes.mjs --at) that are not on the screen for two thirds of a second of it: `elsewhere` where one
   was shown all the same, under words about somebody else. `cues`: the story's pictureAt. Pure. */
export function notInTheirs(m, partsAt = [], cues = []) {
  const shown = m?.shown || [], pics = m?.pictures || [];
  if (!shown.length || !partsAt?.length) return [];
  return (cues || []).filter(c => c.say >= 1 && partsAt[c.say] != null).map(c => {
    const i = pics.findIndex(p => String(p?.url || '').includes(c.match)); if (i < 0) return null;
    const from = partsAt[c.say], to = partsAt[c.say + 1] ?? Infinity, on = shown.map(([at, pic], k) => [at, shown[k + 1]?.[0] ?? Infinity, pic]).filter(x => x[2] === i);
    return on.some(([a, b]) => Math.min(b, to) - Math.max(a, from) >= 0.66) ? null : { picture: i, say: c.say, word: c.word, elsewhere: on.length > 0 };
  }).filter(Boolean);
}
export const neverShown = m => { const n = (m?.pictures || []).length, on = new Set((m?.shown || []).map(x => x[1])); return on.size ? (m?.scenes || []).filter((_, i) => !on.has(n + i)) : []; };
/* A shot that runs past SHOT_MOST all the same is cut in two on the caption nearest its middle: a photograph to a nearer
   part of itself, a drawing to itself with another photograph behind it (`from`: when it began to be drawn). Pure. */
export function cutIn(cuts, tl, list = []) {
  const out = [], LEAST = SHOT_LEAST;
  cuts.forEach((c, k) => {
    out.push(c);
    const end = cuts[k + 1]?.at ?? tl.endAt, long = end - c.at;
    /* Somebody named is held on: their name stands under them. A picture of nobody named, set on words of the story (`set`), was
       held as they are, and a cheque waited 3.9 seconds; it comes nearer like any other (2026-12-26). */
    const p = list[c.pic] || {}, held = (p.once && !p.set) || p.whole;
    /* What the comparison wants (lib/better.mjs, `shot`) and no more: a fifth of a second was let pass here that was held against the
       Reel there, and three were made again for a shot of 3.5 or 3.6 (Mars, the mine, the AI study, 2026-12-27). */
    if (!k || long <= SHOT_MOST + 0.02 || long < 2 * LEAST || (held && !p.scene)) return;
    /* In as many as leave none of them longer than SHOT_MOST: a drawing that stays for a long sentence was cut once, and one
       half of it waited 4.3 seconds. On a caption, as every cut is, where that does it; or else on a word. */
    const most = SHOT_MOST + 0.02, parts = Math.max(2, Math.min(Math.floor(long / LEAST), Math.ceil(long / most))), caps = (tl.captions || []).map(x => x.at), words = (tl.captions || []).flatMap(x => (x.words || []).map((_, w) => x.at + w * (x.step || 0))), scene = !!list[c.pic]?.scene;
    for (let n = 1, from = c.at; n < parts; n++) {
      const aim = c.at + long * n / parts, left = parts - n, near = xs => xs.filter(x => x - from >= LEAST && end - x >= LEAST * left).sort((a, b) => Math.abs(a - aim) - Math.abs(b - aim))[0];
      // …or in the very middle, where no word leaves both halves short enough: a list of ours stood for 3.7 seconds (2026-12-27).
      const fits = x => x != null && x - from <= most && end - x <= most * left, cap = near(caps), word = near(words), at = fits(cap) ? cap : fits(word) ? word : fits(aim) && aim - from >= LEAST ? aim : cap ?? word ?? aim;
      const used = new Set([...cuts, ...out].filter(x => x.pic === c.pic).map(x => x.move));
      out.push({ at: r3(at), pic: c.pic, move: scene ? 'behind' : AGAIN.find(m => !used.has(m)) || 'closer', ...(scene ? { from: c.at, ground: n } : {}) });
      from = at;
    }
  });
  return out;
}
/* "WHAT'S NEW" and "WHY IT MATTERS", beside the desk's name as those sentences are said (form 16): which of a Reel's
   sentences are which is set with every telling (lib/ours.mjs, wholeOf). Pure. */
export function markedAt(whole, told, partsAt) {
  const of = (line, text) => { const i = line ? told.indexOf(line) : -1; return i > 0 && partsAt?.[i] != null ? [{ at: partsAt[i], until: r3(partsAt[i] + 3), text }] : []; };
  const news = of(whole?.news, 'WHAT’S NEW'), why = whole?.matters === whole?.news ? [] : of(whole?.matters, 'WHY IT MATTERS');
  return [...news, ...why];
}
/* How many newsrooms' reports a story was held to: those it came from, and those its facts were looked up in. Each site
   once. Pure. */
export function newsroomsOf(story) {
  const site = u => { try { const h = new URL(u).hostname.replace(/^(?:www|m|amp|en|english|telugu|hindi)\./, ''); return /(?:^|\.)google\.com$/.test(h) ? null : h; } catch { return null; } };
  const known = new Set([...(story?.sources || []).map(x => site(x?.link)), ...(story?.looked || []).flatMap(f => (f?.from || []).map(site))].filter(Boolean));
  const bare = x => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^the/, '');
  const names = [...new Set((story?.sources || []).filter(x => !site(x?.link)).map(x => bare(String(x?.source || '').split('·')[0])))].filter(n => n.length > 2 && ![...known].some(h => bare(h).includes(n)));
  return known.size + names.length;
}

/* Two pictures that are one photograph — the same agency frame on two
   newsrooms' pages, cropped or sized differently — have nearly the same
   difference hash: 64 bits, each saying whether a pixel of the picture
   shrunk to 9×8 in grey is brighter than the one to its right. `grey` is
   those 72 bytes. Pure. */
export function dhash(grey) {
  const bits = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits.push(grey[y * 9 + x] > grey[y * 9 + x + 1] ? 1 : 0);
  return bits;
}
export const hamming = (a, b) => a.reduce((n, bit, i) => n + (bit !== b[i] ? 1 : 0), 0);
export const SAME_PHOTO = 12;           // of 64 bits: the same photograph

/* The name a newsroom's CDN gives a photograph, whatever size or crop it is
   asked for in: the last part of its address, without its extension and
   the sizes written into it. Two addresses with one name are one picture
   (2026-12-19: Ecuador's floods came as three "different" pictures — one
   agency frame at three crops). Too short a name says nothing. Pure. */
/* One file at one address, whatever size is asked of it: "/1891229/jake-paul.jpg", and the same with ?w=1600&h=900 and ?w=1600&h=1200,
   were three pictures, "jake-paul" being too short a name to go by, and Jake Paul's last sentence had all three and never its
   drawing (2026-12-25). Only where the address itself ends in a picture's name: "/image?id=7" and "?id=8" are two. Pure. */
export function sameFile(a, b) {
  const at = u => { try { const x = new URL(String(u)); return /\/[^/]*[a-z][^/]*\.(?:jpe?g|png|webp|avif)$/i.test(x.pathname) && !/\/(?:image|photo|picture|img|resize|thumb|get)[-_]?\.\w+$/i.test(x.pathname) ? x.host + x.pathname : ''; } catch { return ''; } };
  return !!at(a) && at(a) === at(b);
}
export function photoName(url) {
  let path = '';
  try { path = new URL(String(url)).pathname; } catch { return ''; }
  const parts = path.split('/').filter(Boolean);
  // A folder for each photograph and a file for each size of it: "…/01d1c1927195e47bbc8df17c6fbb42ed/1200x630.jpg" and
  // "…/1200x1200.jpg" were Kyiv's crater twice (2026-12-26), and a night photograph is too dark to be told by its look.
  const last = decodeURIComponent((/^(?:\d{2,4}x\d{2,4}|w?\d{3,4})\.(?:jpe?g|png|webp|avif)$/i.test(parts.at(-1) || '') && /^[0-9a-f-]{16,}$/i.test(parts.at(-2) || '') ? parts.at(-2) : parts.at(-1)) || '');
  const name = last.replace(/\.(?:jpe?g|png|webp|avif|gif)$/i, '')
    // Europa Press's "…-primer-premio_23_1200x630" and "…_25_1200x1200": two crops of one
    .replace(/_\d{1,3}_\d{3,4}x\d{3,4}$/, '')
    .replace(/[-_](?:\d{1,4}x\d{1,4}|w\d{2,4}|h\d{2,4}|\d{2,4}w|scaled|large|medium|small|thumb(?:nail)?|original|crop(?:ped)?)$/gi, '')
    .toLowerCase();
  return name.length >= 10 && !/^(?:image|photo|default|picture|img)[-_]?\d*$/.test(name) ? name : '';
}

/* A newsroom's video page: its pictures are frames of its newscast — a
   ticker, a presenter, its channel's mark (2026-12-19: France 24's
   "/en/video/…japan-overhauls-defence-strategy…" gave Japan's Reel a frame
   of its bulletin). Of 287 stories in the lists kept, 12 had such a page
   among their newsrooms; none had its picture on a card. Pure. */
export function isVideoPage(url) {
  let path = '', host = '';
  try { const u = new URL(String(url)); path = u.pathname; host = u.hostname; } catch { return false; }
  /* Nor a live page: its picture is the page's, of whatever led that day. A
     Gaza live blog had an entry on the attack in Iraq, and its photograph —
     two boys beside a body, "PalestinianIsraelGazaConflict" — was put over
     "members of Iran's Revolutionary Guards were killed" (2026-12-22, seen
     before it was offered). */
  if (/\/(?:live-?blogs?|live-?updates?|live-?coverage|live)(?:\/|-|$)/i.test(path) || /-live(?:-?blog|-?updates?)?(?:[-/.]|$)/i.test(path)) return true;
  return /(?:^|\.)(?:youtube\.com|youtu\.be)$/i.test(host) || /\/(?:videos?|watch|tv|live-?tv|clips?)(?:\/|$)/i.test(path);
}

/* The number of the picture written over it in the review's sheet: told by their place in a list alone, a lorry was moved to the words "found alive"
   and the woman who had been rescued left under "have never been found" (Nepal, 2026-12-24). ffmpeg's own words, for before the frames are picked. */
export function numbersOn(shown = [], photographs = 0, seconds = 0) {
  return shown.map(([t, k], i) => `drawtext=text='${k < photographs ? `picture ${k}` : 'drawn'}':x=24:y=h-90:fontsize=54:fontcolor=black:box=1:boxcolor=yellow:boxborderw=12:enable='between(t,${(+t).toFixed(2)},${(shown[i + 1]?.[0] ?? seconds).toFixed(2)})'`);
}

/* Who is on screen as the words name whoever did it: "police blame the Pakistani Taliban, who have fought the state" was
   said over the faces of mourners outside a hospital (Khyber, 2026-12-24, seen before it was sent). For whoever looks at
   the Reel: the words, and the photographs up from them to the end of their sentence. `voice` is its moving-voice.json (the
   words' own times), `shown` its cuts; the pauses between sentences are about a third of a second. Pure. */
const BLAMED = /^(?:taliban|militants?|terrorists?|extremists?|insurgents?|rebels?|fighters?|gunm[ae]n|attackers?|bombers?|killers?|murderers?|rapists?|suspects?|accused|kidnappers?|smugglers?|robbers?|thie(?:f|ves)|gang|gangs|fraudsters?|scammers?|criminals?|convicted|guilty|arrested|jailed|sentenced|blamed)$/i;   // the new president of Serbia stood over "nobody had been convicted over it" (2026-12-27, seen before it was sent)
export function underTheBlamed(voice, shown = [], photographs = 0) {
  const out = []; let at = Number(voice?.open) || 0;
  for (const [i, said] of (voice?.told || []).entries()) {
    const part = voice.parts?.[i], words = String(said).split(/\s+/).filter(Boolean);
    if (!part) break;
    const k = words.findIndex(w => BLAMED.test(w.replace(/[^\p{L}]/gu, '')));
    if (k >= 0) {
      const from = at + (part.times?.[k] ?? 0), to = at + (part.seconds || 0);
      const up = [...new Set(shown.filter(([t, n], j) => n < photographs && t < to - 0.2 && (shown[j + 1]?.[0] ?? Infinity) > from + 0.2).map(([, n]) => n))];
      if (up.length) out.push({ words: words.slice(k).join(' '), pictures: up });
    }
    at += (part.seconds || 0) + 0.33;
  }
  return out;
}

/* The pictures a story's Reel had, kept with the story, so that one made again starts from them. The newsrooms are found
   through an aggregator, which refuses once it has been asked enough: on 2026-12-24 Hasina's was made again with better
   cutting and came back with three photographs of the six it had. The newest first; none passed over since, no portrait,
   place or film (those are looked for again), one marked FILE still marked, and at most twelve. One off a page since said to be of
   this news ("now:") is FILE no longer: the leopard cub's own photographs, and Rome's tunnels', kept it from the first film (31 December 2026). */
export const HAD_MOST = 12;
export function hadPictures(story, post = null) {
  const mine = (post?.motion?.pictures || []).filter(p => /^https?:/.test(String(p?.url || '')) && !p.who && !p.name && !p.clip && !p.own).map(p => ({ url: p.url, page: p.pageUrl || null, ...(p.file ? { file: true } : {}) }));
  const seen = new Set();
  const today = new Set((story?.picturePages || []).filter(p => /^(?:now|gallery):/.test(p)).map(p => pageKey(p.replace(/^(?:now|gallery):/, ''))).filter(Boolean));
  return [...mine, ...(story?.hadPictures || [])].filter(p => p?.url && !seen.has(p.url) && seen.add(p.url) && !passedOver(story, p.url, p.page)).slice(0, HAD_MOST)
    .map(p => { if (!p.file || !today.has(pageKey(p.page))) return p; const { file, ...rest } = p; return rest; });
}

/* The pictures somebody looked at when a Reel was passed. It is made again from these and no others: the man of 81's was made
   again for a better drawing alone, opened its pages afresh and came back with Serena Williams as the voice said his name, and
   Brazil's fire with a pile of newspapers and then with another city's fire (2026-12-27). Not where the pictures were chosen by hand
   (--only), nor where new pages were given since (scenes.mjs --pages, which forgets these), nor with fewer than two left. Pure. */
export function keptPictures(story, post = null) {
  if ((story?.onlyPictures || []).length) return [];
  const passed = new Set([...(story?.picturesKept || []), ...(post?.checked ? (post.motion?.pictures || []).map(x => x.url) : [])]);
  const urls = hadPictures(story, post).map(p => p.url).filter(u => passed.has(u));
  return urls.length >= (story?.photo?.url ? 1 : 2) ? urls : [];
}

/* Has this picture been passed over for the story — by its address, the page
   it came from, or the name its newsroom gives the file whatever is asked of
   it (2026-12-20: the Renfe logo passed over as "…/<id>?t=og" came back as
   "…/<id>"). Pure. */
export function passedOver(story, url, pageUrl = null) {
  const passed = (story?.photoPassed || []).filter(Boolean);
  if (!passed.length) return false;
  if (/#t=/.test(String(url))) return passed.includes(url);      // a moment of a film (lib/freefilm.mjs, filmKey): another moment of it is another picture
  if (passed.includes(url) || (pageUrl && passed.includes(pageUrl)) || passed.some(x => sameFile(x, url))) return true;
  const name = photoName(url);
  return !!name && passed.some(x => photoName(x) === name);
}

/* Which of the pictures found to keep, in the order found: big enough to fill
   the frame, not one already kept — by its name, or by its look whole or in
   its middle square (a crop of the same frame) — four at most. Each is {url,
   width, height, hash, middle}. Pure. */
export const MOST_PICTURES = 10, LEAST_EDGE = 700, LEAST_NAMED = 560, MOST_IN_REEL = 10;   // the news's own six, and a file picture of the one it is about only where they fall short
/* A picture's look kept as hex (its difference hash), and a picture passed
   over by its look: an agency's frame comes from several newsrooms under as
   many addresses, and passing over one address let the next newsroom's
   copy in (2026-12-20, the Capitol twice in the Senate's Reel). */
export const lookOf = bits => Array.isArray(bits) || ArrayBuffer.isView(bits)
  ? Array.from({ length: Math.ceil(bits.length / 4) }, (_, i) => (bits[i * 4] << 3 | bits[i * 4 + 1] << 2 | bits[i * 4 + 2] << 1 | bits[i * 4 + 3]).toString(16)).join('')
  : null;
export const bitsOf = hex => String(hex || '').split('').flatMap(c => { const n = parseInt(c, 16); return [n >> 3 & 1, n >> 2 & 1, n >> 1 & 1, n & 1]; });
export function passedLook(story, pic) {
  const looks = (story?.photoPassedLooks || []).filter(Boolean).map(bitsOf);
  if (!looks.length || !pic) return false;
  return looks.some(l => [pic.hash, pic.middle].some(h => h && h.length === l.length && hamming(h, l) <= SAME_PHOTO));
}
/* One photograph cut to two shapes. A newspaper's 1200×535 and another's 4:3 of the same men digging in the rubble were two
   shots of Ecuador's Reel (2026-12-26): a strip taken off the top and the bottom moves every row of the difference hash, and
   the middle square of a wide strip is not the middle square of the whole. So the taller one is cut to the wider one's shape,
   a step at a time from its top to its bottom (or from side to side), and each cut is asked. `thumb` is the picture small and
   grey, {g, w, h}. Pure. */
export function hashOfPart({ g, w, h }, x0 = 0, y0 = 0, cw = w, ch = h) {
  const cell = new Float64Array(72);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) {
    const xa = Math.floor(x0 + x * cw / 9), xb = Math.max(xa + 1, Math.floor(x0 + (x + 1) * cw / 9)), ya = Math.floor(y0 + y * ch / 8), yb = Math.max(ya + 1, Math.floor(y0 + (y + 1) * ch / 8));
    let t = 0, n = 0;
    for (let j = ya; j < yb && j < h; j++) for (let i = xa; i < xb && i < w; i++) { t += g[j * w + i]; n++; }
    cell[y * 9 + x] = n ? t / n : 0;
  }
  return dhash(cell);
}
export function cutOfOther(a, b, { steps = 16, most = 8 } = {}) {
  if (!a?.g || !b?.g || !a.w || !b.w) return false;
  const ra = a.w / a.h, rb = b.w / b.h, [tall, wide] = ra < rb ? [a, b] : [b, a], shape = wide.w / wide.h;
  const ch = tall.w / shape, look = hashOfPart(wide);
  if (ch > tall.h * 0.97) return false;            // the same shape: the whole hash has been asked
  for (let i = 0; i <= steps; i++) if (hamming(hashOfPart(tall, 0, (tall.h - ch) * i / steps, tall.w, ch), look) <= most) return true;
  return false;
}
/* …or two pieces of one photograph, neither inside the other: the fire engine at Porto Belo, with more sky from one newspaper and more
   road from another, opened Brazil's Reel and was its second shot too (2026-12-26). So one is laid over the other, small and grey, at
   every place and at thirteen sizes, wherever half of the smaller is covered, and the greys are set against each other. On 53 past Reels
   (560 pairs) all seventeen at 0.94 or more were the same picture to the eye; King Charles in his chair, near and far, 0.92, is two. Pure. */
export const OVERLAP = { most: 0.94, half: 0.5, across: 40 };
const smaller = ({ g, w, h }, W) => {
  const H = Math.max(6, Math.round(h * W / w)), o = new Float64Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const xa = Math.floor(x * w / W), xb = Math.max(xa + 1, Math.floor((x + 1) * w / W)), ya = Math.floor(y * h / H), yb = Math.max(ya + 1, Math.floor((y + 1) * h / H));
    let t = 0, n = 0;
    for (let j = ya; j < yb && j < h; j++) for (let i = xa; i < xb && i < w; i++) { t += g[j * w + i]; n++; }
    o[y * W + x] = n ? t / n : 0;
  }
  return { g: o, w: W, h: H };
};
export function overlapOf(a, b) {
  if (!a?.g || !b?.g || !a.w || !b.w) return 0;
  const A = smaller(a, OVERLAP.across);
  let best = 0;
  for (let k = -6; k <= 6; k++) {
    const B = smaller(b, Math.round(OVERLAP.across * 1.08 ** k)), least = OVERLAP.half * Math.min(A.w * A.h, B.w * B.h);
    for (let dy = 4 - B.h; dy < A.h - 3; dy++) for (let dx = 4 - B.w; dx < A.w - 3; dx++) {
      const x0 = Math.max(0, dx), x1 = Math.min(A.w, B.w + dx), y0 = Math.max(0, dy), y1 = Math.min(A.h, B.h + dy), n = (x1 - x0) * (y1 - y0);
      if (x1 <= x0 || y1 <= y0 || n < least) continue;
      let p = 0, q = 0, pp = 0, qq = 0, pq = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const u = A.g[y * A.w + x], v = B.g[(y - dy) * B.w + x - dx]; p += u; q += v; pp += u * u; qq += v * v; pq += u * v; }
      const va = pp - p * p / n, vb = qq - q * q / n;
      if (va < n * 30 || vb < n * 30) continue;       // a plain sky says nothing
      const r = (pq - p * q / n) / Math.sqrt(va * vb);
      if (r > best) best = r;
    }
  }
  return best;
}
/* One that another Reel of ours has shown ("we dont want the same image for 2 posts"): yesterday's crowd at Freedom Park came back
   under a new address from the same newspaper (2026-12-26). Only the looks are kept of those, so it is asked more strictly than inside
   one Reel: the whole of it within 6 of 64, and its middle not far off. Of 337 pictures in 79 Reels, two pairs: both the same. Pure. */
export function shownBefore(pic, others) {
  const near = (x, y, most) => x && y && x.length === y.length && hamming(x, y) <= most;
  return (others || []).find(o => (o.url && o.url === pic.url) || (near(pic.hash, o.look, 6) && (!o.middle || near(pic.middle, o.middle, 14)))) || null;
}
export function samePhoto(a, b) {
  if (a.url === b.url) return true;
  if (sameFile(a.url, b.url)) return true;
  const na = photoName(a.url), nb = photoName(b.url);
  if (na && na === nb) return true;
  const pairs = [[a.hash, b.hash], [a.middle, b.middle], [a.hash, b.middle], [a.middle, b.hash]].filter(([x, y]) => x && y);
  return pairs.some(([x, y]) => hamming(x, y) <= SAME_PHOTO) || cutOfOther(a.thumb, b.thumb) || overlapOf(a.thumb, b.thumb) >= OVERLAP.most;
}
/* Two photographs set side by side and put up as one — a newsroom's way with
   two video stills (the Gurugram fire's Reel, 21 December: four of its five
   pictures). Asked of the picture as a small grey image, row by row: a column
   in the middle third where the picture changes sharply on nearly every row,
   far more than it changes anywhere else, is the join. An edge in a
   photograph — a tower against the sky — rarely runs the whole height, and
   a photograph full of edges is not marked out by one. Strict, because a
   picture passed over is a picture lost: each score is written in the log,
   and the line is drawn again from what the log shows. */
export const SPLIT = { score: 12, strong: 0.9, from: 0.3, to: 0.7 };
export function splitOf(gray, w, h) {
  if (!gray || gray.length < w * h || w < 8 || h < 8) return null;
  const cols = [];
  for (let c = 0; c < w - 1; c++) {
    let sum = 0, strong = 0;
    for (let y = 0; y < h; y++) { const d = Math.abs(gray[y * w + c] - gray[y * w + c + 1]); sum += d; if (d > 20) strong++; }
    cols.push({ at: (c + 1) / w, mean: sum / h, strong: strong / h });
  }
  const sorted = cols.map(x => x.mean).sort((a, b) => a - b);
  const median = Math.max(1, sorted[Math.floor(sorted.length / 2)]);
  let best = null;
  for (const x of cols.slice(Math.floor(w * SPLIT.from), Math.ceil(w * SPLIT.to))) {
    const score = x.mean / median;
    if (!best || score > best.score) best = { at: +x.at.toFixed(2), score: +score.toFixed(1), strong: +x.strong.toFixed(2) };
  }
  /* Exactly in the half, and how far it stands out from the columns beside it: two pictures of one crowd in one dress, set side by side
     (Freedom Park, 2026-12-26), change little at the join, 2.3 times the usual; but nothing within eight columns changes half as much. */
  const beside = c => Math.max(1, ...cols.slice(Math.max(0, c - 9), Math.max(0, c - 1)).map(x => x.mean), ...cols.slice(c + 2, c + 10).map(x => x.mean));
  const of = c => ({ at: +cols[c].at.toFixed(2), score: +(cols[c].mean / median).toFixed(1), strong: +cols[c].strong.toFixed(2), beside: +(cols[c].mean / beside(c)).toFixed(2) });
  if (best && w >= 40) {
    const mid = Math.floor(w / 2) - 1;
    best.half = of([mid - 1, mid, mid + 1].sort((x, y) => cols[y].mean - cols[x].mean)[0]);
    // …and anywhere across the middle, where it runs nearly the whole height: her portrait beside her fellow workers, joined at four tenths (the same hour).
    for (let c = Math.floor(w * 0.25); c < Math.ceil(w * 0.75); c++) { const e = of(c); if (!best.edge || e.strong * e.beside > best.edge.strong * best.edge.beside) best.edge = e; }
  }
  return best;
}
/* Or a join from top to bottom without a break, if a softer one: three
   pictures side by side — a spice heap, a portrait, a house — stood at 6×
   and the whole height (2026-12-22); no single photograph of the day did. */
/* Or a softer one still, if it stands at the very half: two frames of one video side by side are alike in colour, and the
   Kerala teacher's (4.7× and 0.71, 4.4× and 0.87) went into a Reel (2026-12-25). Of 510 pictures measured in the runs of those two days, four
   stood so at the half, and all four had been taken out by hand; a third of hers came at 2.9× and 0.66, and no other of the 510 is past that. */
export const isSplit = s => !!s && ((s.score >= SPLIT.score && s.strong >= SPLIT.strong) || (s.score >= 5 && s.strong >= 0.98) || (s.at === 0.5 && s.score >= 2.8 && s.strong >= 0.65)
  || (s.half?.strong >= 0.55 && s.half.score >= 2 && s.half.beside >= 1.5) || (s.edge?.strong >= 0.9 && s.edge.score >= 3 && s.edge.beside >= 2.2)
  || (s.half?.strong >= 0.4 && s.half.score >= 3 && s.half.beside >= 2.4) || abrupt(s));
/* Two pictures of one stone face on the same white cloth, side by side (0.44 of the height, 3.2×, and 2.7 times what is beside it), and a poster with
   four photographs in a frame of six (across: 0.69, 4.5× and 4.3): both went into Perre's Reel (2026-12-27). Of 226 pictures in 52 Reels these
   lines take those two and no other; the half asked across as well took a man on his lawn, the grass against the trees, so it is asked only down. */
const abrupt = s => s.edge?.strong >= 0.68 && s.edge.score >= 4 && s.edge.beside >= 3.5;   // a horizon with a tower on it: 0.66
/* Or one above the other: Sabarimala's crowd over Sabarimala's gate, for five
   seconds of its Reel (2026-12-22). The same question of the picture on its
   side. Of 258 cover pictures kept from three days one passed the line — a
   newscast's banner across a whole frame, which is no photograph either; the
   nearest true one, a board behind a speaker, stood at 0.82. */
export function stackOf(gray, w, h) {
  if (!gray || gray.length < w * h) return null;
  const on = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) on[x * h + y] = gray[y * w + x];
  return splitOf(on, h, w);
}
export const isStack = s => !!s && ((s.score >= 4 && s.strong >= 0.86) || abrupt(s));
/* Or with a thin white line between them, which a small picture blurs away: a red circle on a spacecraft beside a hand waving,
   and two portraits in one frame, both in the Christmas Eve spacewalk (2026-12-24). How much of a column (or a row) is white
   where what stands a little to each side of it is not. The two had 0.94 and 0.89, a third nobody had seen 0.70; of 141
   photographs the nearest were a volleyball net, across, at 0.69 and then 0.54. Asked at RULED by RULED_H. Pure. */
export const RULED = 480, RULED_H = 360;
export function ruledOf(gray, w = RULED, h = RULED_H) {
  if (!gray || gray.length < w * h) return null;
  const share = (n, m, at) => Array.from({ length: n }, (_, a) => { let k = 0; for (let b = 0; b < m; b++) if (at(a, b) >= 225) k++; return k / m; });
  const best = a => { let b = 0; for (let i = Math.floor(a.length * 0.12); i < a.length * 0.88; i++) { const near = d => Math.min(...[5, 6, 7, 8, 9].map(k => a[Math.min(a.length - 1, Math.max(0, i + d * k))])); b = Math.max(b, a[i] - Math.max(near(-1), near(1))); } return +b.toFixed(2); };
  return { down: best(share(w, h, (x, y) => gray[y * w + x])), across: best(share(h, w, (y, x) => gray[y * w + x])) };
}
/* A border printed round a photograph, or a line along one side of it: gold, over the head of Jaiswal in the first frame of his
   Reel (2026-12-24). How much of each side to cut off, as a share of it: the lines from the edge in that are one flat colour,
   up to a sixth, where what comes next is plainly not. A sky has no such step in it, and a cut there would do no harm. `rgb` is
   w by h, three to a point. null where there is nothing to cut. Pure. */
export const BORDER_W = 320, BORDER_H = 240;
export function borderOf(rgb, w = BORDER_W, h = BORDER_H) {
  if (!rgb || rgb.length < w * h * 3) return null;
  const px = (x, y, c) => rgb[(y * w + x) * 3 + c], side = (n, m, at) => {
    const line = i => Array.from({ length: m }, (_, k) => [0, 1, 2].map(c => at(i, k, c))), far = (p, q) => Math.max(...p.map((v, c) => Math.abs(v - q[c])));
    const mean = l => [0, 1, 2].map(c => l.reduce((a, p) => a + p[c], 0) / l.length), first = mean(line(0)), share = (l, ok) => l.filter(ok).length / l.length;
    let i = 0; while (i < n && share(line(i), p => far(p, first) < 20) >= 0.97) i++;
    if (!i || i > n / 6) return 0;
    // One line of a small picture is half border and half photograph.
    return share(line(Math.min(n - 1, i + 1)), p => far(p, first) > 34) >= 0.7 ? +((i + 1) / n).toFixed(4) : 0;
  };
  const cut = { top: side(h, w, (i, k, c) => px(k, i, c)), bottom: side(h, w, (i, k, c) => px(k, h - 1 - i, c)), left: side(w, h, (i, k, c) => px(i, k, c)), right: side(w, h, (i, k, c) => px(w - 1 - i, k, c)) };
  return Object.values(cut).some(Boolean) ? cut : null;
}
/* A tall photograph set in a wide frame by a newsroom, its own picture blurred on either side of it to fill the room: the man of 81
   beside his cheque, a bowler, the pilot with the baby on his shoulder. The blur is not the news, and a shot that travelled went out
   into it. Two upright seams, as far from one edge as from the other, sharp between them and soft outside. Of 239 photographs shown in
   our Reels of December eight have it and no other is taken for one (26 December 2026). `gray`: the picture at STRIPS_W by STRIPS_H.
   Where the photograph itself begins and ends, across: [0.22, 0.79]; or null. Pure. */
export const STRIPS_W = 240, STRIPS_H = 150;
export function stripsOf(gray, w = STRIPS_W, h = STRIPS_H) {
  if (!gray || gray.length < w * h) return null;
  const at = (x, y) => gray[y * w + x], fine = new Float64Array(w), step = new Float64Array(w);
  for (let x = 1; x < w - 1; x++) {
    let f = 0, d = 0;
    for (let y = 1; y < h - 1; y++) { f += Math.abs(4 * at(x, y) - at(x - 1, y) - at(x + 1, y) - at(x, y - 1) - at(x, y + 1)); d += Math.abs(at(x, y) - at(x - 1, y)); }
    fine[x] = f / (h - 2); step[x] = d / (h - 2);
  }
  const mean = (list, a, b) => { let t = 0; for (let x = a; x < b; x++) t += list[x]; return t / Math.max(1, b - a); }, peak = x => Math.max(step[x - 1] || 0, step[x] || 0, step[x + 1] || 0);
  let best = null;
  for (let a = Math.round(w * 0.06); a <= w * 0.36; a++) for (const d of [0, -1, 1, -2, 2]) {
    const b = w - a + d, seam = Math.min(peak(a) / (mean(step, 2, a - 2) + 1), peak(b) / (mean(step, b + 2, w - 2) + 1)), sharp = mean(fine, a + 2, b - 2) / (Math.max(mean(fine, 2, a - 2), mean(fine, b + 2, w - 2)) + 0.6);
    if (!best || seam * sharp > best.seam * best.sharp) best = { a, b, seam, sharp };
  }
  return best && best.seam >= 5 && best.sharp >= 2.2 && best.seam * best.sharp >= 15 ? [+(best.a / w + 0.008).toFixed(4), +(best.b / w - 0.008).toFixed(4)] : null;
}
export const isRuled = r => !!r && (r.down >= 0.7 || r.across >= 0.8);
/* A picture with nothing to see in it: a night sky and the back of a lorry stood for three seconds of Iran's Reel
   (2026-12-22), a strip 315 high cut from a wide one. Under one part in fifty of it lighter than 110, and dark all
   over; of 34 covers used the darkest, a real one, had three. Or a strip, blown up to three times its height. Pure. */
export function nothingToSee(gray, { width = 0, height = 0, across = 0 } = {}) {
  if (width && height && height < 420 && width / height > 2.6) return 'a strip cut from a wide picture';
  const n = gray?.length || 0;
  if (!n) return null;
  let light = 0, sum = 0;
  for (const x of gray) { sum += x; if (x > 110) light++; }
  if (light / n < 0.02 && sum / n < 62) return 'too dark to see anything in';
  /* A website's own mark on a plain ground: "In", white on navy, stood for seven seconds of Mahmood Habibi's Reel
     (2026-12-23). More than 86 parts in a hundred of it one grey; of 242 covers and text cards the flattest had 82. */
  const h = new Array(258).fill(0); for (const x of gray) h[x + 1]++;
  /* A telephone's upright film set in a wide frame: black beside it. A house torn open in San Vicente filled two thirds of the
     El Nino Reel's window and black the rest (2026-12-23). An eighth of the width, black from top to bottom, on either side. */
  if (across > 8 && n % across === 0) {
    const black = c => { for (let i = c; i < n; i += across) if (gray[i] > 18) return false; return true; }, side = Math.ceil(across / 8);
    if ([0, across - side].some(from => Array.from({ length: side }, (_, k) => from + k).every(black))) return 'black beside it: an upright film in a wide frame';
    /* Somebody cut out of a studio picture and set on white: it opened Jaiswal's Reel, half of it empty (2026-12-24). White, 250 of
       255, over seven parts in ten of both sides and the top; of 142 photographs of the news not one is. */
    const down = n / across, rim = Math.max(2, Math.round(across / 16)), cap = Math.max(1, Math.round(down / 15)), white = (x0, x1, y0, y1) => { let w = 0, all = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { all++; if (gray[y * across + x] >= 250) w++; } return w / all; };
    if (Math.min(white(0, rim, 0, down), white(across - rim, across, 0, down), white(0, across, 0, cap)) >= 0.7) return 'cut out and set on white';
  }
  let flat = 0, at = 0; for (let i = 1; i < 257; i++) { const f = h[i - 1] + h[i] + h[i + 1]; if (f > flat) { flat = f; at = i; } }
  if (flat / n > 0.86) return 'a mark on a plain ground, or nothing at all';
  /* Big letters on a plain ground: a website's name, white on purple, stood for "NASA's robot on Mars" (2026-12-27). Two greys, far
     apart, and next to nothing between them. An agency's mark in red dots on white was softer: 50 parts in a hundred one grey, 11 the other (Punjab's
     hockey champions, the same day). Of 207 photographs shown in our Reels nothing else comes near: the nearest, a real one, has 39 and 10. */
  let two = 0; for (let i = 1; i < 257; i++) if (Math.abs(i - at) >= 60) two = Math.max(two, h[i - 1] + h[i] + h[i + 1]);
  return flat / n > 0.44 && two / n > 0.08 && (flat + two) / n > TWO_GREYS ? 'a name in big letters on a plain ground' : null;
}
export const TWO_GREYS = 0.56;

export function distinctPictures(found, { most = MOST_PICTURES, least = LEAST_EDGE } = {}) {
  const kept = [];
  for (const p of found) {
    if (kept.length >= most) break;
    const { width = 0, height = 0 } = p?.of || p || {};      // a part of it cut by hand: as big as the whole, and never a sliver
    if (!p || !p.hash || Math.max(width, height) < least || width < 480 || Math.min(p.width || 0, p.height || 0) < 300) continue;
    if (kept.some(k => samePhoto(k, p))) continue;
    kept.push(p);
  }
  return kept;
}

/**
 * With enough sharp photographs of it, the small ones stay out: Hasina's Reel had ten, eight of them 1,200 across, and two of 800
 * kept the whole of it from being passed (2026-12-28). Never the one it opens on, nor one named by hand with --only.
 */
export const SHARP = 1000, ENOUGH_SHARP = 5;
export function sharpOnes(kept, story = null) {
  const named = [story?.openWith, ...(story?.onlyPictures || [])].filter(Boolean), stays = p => !p.width || p.width >= SHARP || named.some(x => String(p.url || '').includes(x));
  return kept.filter(p => (p.width || 0) >= SHARP).length >= ENOUGH_SHARP ? kept.filter(stays) : kept;
}

/* How the figures sit on their card: side by side when both are short. */
export const stacked = nums => nums.length === 2 && nums.some(n => `${n.pre} ${n.label}`.trim().length > 14);

export const movingIdOf = postId => `${postId}-moving`;
export const isMoving = p => p?.kind === 'video' && !!p.motion;

/* The posts that should have one, best first: a breaking story, or a lead or
   significant one, with a picture of its own, not taken off, with no moving
   Reel yet and not tried. `room` is how many more today may have.

   With a voice, only a story whose own line has been written (story.ours):
   a voice reads what it is given aloud, and what it reads is checked first
   — a story read and kept has its line, one taken off never gets a Reel.
   Pure. */
/* With `told`, only a story given our own telling (automation/told.mjs):
   the owner, 2026-12-21, of the Senate's Reel told so — "Senate reel is
   good make reels like this". A story read but not yet told waits for its
   telling rather than going out as lines read one after another. */
/* With `others` (the owner, 2026-12-22: "Need to make more reels"), a story
   whose own picture was taken off — a file or stock shot — may still have
   one, made from the other newsrooms' pictures of it (motion.mjs,
   picturesFor: two at least), after the stories with their own; one tried
   and not made waits TRIED_HOURS before it is tried again. */
export const TRIED_HOURS = 12;
export const bareOf = story => !!story && (story.noPhoto || !story.photo);
export function candidates(edition, { room = MOST_PER_DAY, voice = null, told = false, others = false, now = Date.now(), most = MOST_PER_RUN } = {}) {
  const out = [], tier = { lead: 0, significant: 1, notable: 2 };
  const breaking = edition?.kind === 'breaking';
  for (const sec of edition?.sections || []) {
    for (const post of sec.posts || []) {
      if (post.kind !== 'carousel') continue;
      const story = (sec.stories || []).find(st => (st.display || st.headline) === post.story);
      if (!story || story.withdrawn || story.moving || story.noReel) continue;
      // (One drawn from end to end needs nobody's photograph: lib/scenes.mjs, whyNotPlate.)
      if (bareOf(story) && !story.plate && (!others || now - Date.parse(story.movingTried || 0) < TRIED_HOURS * 3600000)) continue;
      if (!breaking && !BIG.includes(story.tier)) continue;
      if (!scriptOf(story) || (voice && !String(story.ours || '').trim())) continue;
      // Told, and with a hook to open on: every Reel has one (2026-12-22).
      if (told && !(Array.isArray(story.told) && story.told.length && story.hook)) continue;
      if ((sec.posts || []).some(p => isMoving(p) && p.of === post.id)) continue;
      out.push({ section: sec.id, post: post.id, story, rank: (breaking ? -1 : tier[story.tier]) + (bareOf(story) && !story.plate ? 10 : 0) });
    }
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, Math.max(0, Math.min(most, room)));
}

/* The moving Reels that are no longer right: their story was taken off or
   lost its picture (taken off with them), or its line has changed since —
   our own line written after the build — or one of its pictures has since
   been passed over, or it was made without the voice the Reels now have,
   or under music that is not the channel's sound, or in an older form of
   the open and close (made again). Held and posted ones are left as they are. Pure. */
/* What was asked by hand of a Reel's pictures: the one it opens on, the words one belongs to, whose portrait is wanted too, where its subject stands. */
/* A picture asked for by hand that the Reel was made without: its page was not read that time, and another took its place unsaid — the Icelandic
   book's Reel opened on an insect, with no book in it (2026-12-25). The part of the address asked for, or null. Pure. */
/* A picture's own address, given where a page's was asked for (scenes.mjs --pages): it is the picture. The page a museum's photograph stands on
   was not read three times running, and the photograph itself was never in doubt (2026-12-25). Pure. */
export const isPicture = link => { try { const u = new URL(String(link)); return /\.(?:jpe?g|png|webp|avif)$/i.test(u.pathname) && !/\/wiki\/File:/i.test(u.pathname); } catch { return false; } };
export const notFound = (story, pictures) => { const part = story?.plate ? null : story?.openWith; return part && !(pictures || []).some(x => String(x?.url || '').includes(part)) ? part : null; };
export { cutFor } from './covers.mjs';
export const askedOf = story => JSON.stringify([story?.openWith || null, story?.pictureAt?.length ? story.pictureAt : null, story?.filesAlso?.length ? story.filesAlso : null, ...(story?.pictureHold?.length ? [story.pictureHold] : []), ...(story?.pictureOld?.length ? [{ old: story.pictureOld }] : []), ...(story?.where ? [{ where: story.where }] : []), ...(story?.pictureCut?.length ? [{ cut: story.pictureCut }] : []), ...(story?.onlyPictures?.length ? [{ only: story.onlyPictures }] : [])]);
/* A photograph put at a word (scenes.mjs --at) with a drawing due in the next words: one of the two has no time on the screen. Kohli's
 * Reel lost its map to a sunrise put at “wild”, two words before “Kabini” (27 December 2026), and it was seen after twenty minutes of making. */
export const WORDS_APART = 4;
export function tooNear(story) {
  const lines = [story?.hook, ...(story?.told || [])].map(l => String(l || '').toLowerCase().split(/\s+/).filter(Boolean));
  const at = (say, word) => { const l = lines[say]; if (!l) return null; const w = String(word || '').toLowerCase().split(/\s+/)[0], k = w ? l.findIndex(x => x.includes(w)) : 0; return k < 0 ? null : lines.slice(0, say).reduce((n, x) => n + x.length, 0) + k; };
  return (story?.pictureAt || []).flatMap(p => (story.scenes || []).map(c => ({ p, c, gap: at(c.say, c.word) - at(p.say, p.word), known: at(c.say, c.word) != null && at(p.say, p.word) != null })))
    .filter(x => x.known && Math.abs(x.gap) < WORDS_APART)
    .map(x => `a picture is put at “${x.p.word || x.p.say}” and a drawing at “${x.c.word}”, ${Math.abs(x.gap)} word(s) apart: one of them would not be seen (${WORDS_APART} at least)`);
}
/* A picture said by hand to be older than the news, whatever its page: a forecast's own report has no picture of what has not
   fallen yet, and shows last year's (scenes.mjs --old; snow due in Himachal, 2026-12-24). Pure. */
// (A drawn Reel's poster is no photograph of any day: the OCI order's was stamped FILE, 2026-12-25.)
export const oldPicture = (story, url) => !story?.plate && (story?.pictureOld || []).some(x => x === 'all' || String(url || '').includes(x));
/* Is this page one named by hand as older than the news (scenes.mjs --pages, without "now:")? Its photograph is FILE by whatever way it
   was found: the search for other newsrooms came upon the same page first, and a ship of 2020 opened a Reel unmarked (2026-12-26). Pure. */
const pageKey = u => { try { const x = new URL(u); return x.hostname.replace(/^(?:www|m|amp)\./, '') + x.pathname.replace(/\/+$/, ''); } catch { return null; } };
export const fromOlderPage = (story, page) => { const k = pageKey(page); return !!k && (story?.picturePages || []).some(p => !/^(?:now|gallery):/.test(p) && pageKey(p) === k); };
/* A Reel already passed, whose pictures were then moved by hand, was never made again: "not of one looked at and passed" (above) was for a
   later rule, and the white panda's eyes, put right at once, waited in a queue it was not in (2026-12-28). Its pass is taken back here, and the
   job sees it. One that is out, or lined up to go, is left as it is. The id of the Reel, or null. */
export function takePassBack(edition, postId, { held = [], posted = [] } = {}) {
  const sec = (edition?.sections || []).find(x => (x.posts || []).some(p => p.id === postId)), of = sec?.posts.find(p => p.id === postId);
  const story = of && (sec.stories || []).find(st => (st.display || st.headline) === of.story), p = sec?.posts.find(x => isMoving(x) && x.of === postId);
  if (!story || !p?.checked || p.motion?.narration == null) return null;
  if ((posted || []).some(r => r.edition === edition.id && r.post === p.id) || (held || []).some(e => e?.edition === edition.id && (e.posts || []).some(x => x.id === p.id))) return null;
  if (askedOf(story) === (p.motion.asked ?? askedOf({})) && (story.pagesAt || null) === (p.motion.pagesAt || null)) return null;
  p.checked = null; delete p.alone;
  return p.id;
}
export function stale(edition, { held = [], posted = [], voice = null, sound = null, form = null, cut = null } = {}) {
  const out = [];
  const gone = id => (posted || []).some(r => r.edition === edition.id && r.post === id)
    || (held || []).some(e => e?.edition === edition.id && (e.posts || []).some(p => p.id === id));
  for (const sec of edition?.sections || []) {
    for (const p of sec.posts || []) {
      if (!isMoving(p) || gone(p.id)) continue;
      const post = (sec.posts || []).find(x => x.id === p.of);
      const story = post && (sec.stories || []).find(st => (st.display || st.headline) === post.story);
      // Taken off with its story; and — a story with no picture of its own, whose Reel holds one passed
      // over since — taken off at once rather than left on offer while it is made again.
      // …or its telling was taken back: a Reel is not made of what is left (Starship, 2026-12-22).
      // …or it was settled that it has no picture fit to show: the words stay, and no Reel is tried again (--drop --all).
      if (!story || story.withdrawn || story.noReel || (p.motion.hook && !story.hook)) out.push({ section: sec.id, id: p.id, of: p.of, off: true });
      else if (bareOf(story) && (p.motion.pictures || []).some(x => passedOver(story, x.url, x.pageUrl))) out.push({ section: sec.id, id: p.id, of: p.of, off: true, again: true });
      else if (p.motion.script !== scriptOf(story) || p.motion.headline !== (story.display || story.headline)
        || (p.motion.pictures || []).some(x => passedOver(story, x.url, x.pageUrl))
        || (voice && p.motion.voice !== voice && String(story.ours || '').trim())
        || (cut && p.motion.voice === voice && (p.motion.cut || 1) < cut)
        || (sound && p.motion.voice && !String(p.motion.music || '').startsWith(sound))
        // (One made before hooks, whose story has none written, stands as it is.)
        // One looked at and passed is not made again for a new form alone: it is ready, and its news is getting older (2026-12-23).
        || (form && !p.checked && p.motion.voice && (p.motion.form || 1) !== form && !(p.motion.form === 9 && !story.hook))
        || (badlySaid(p.motion) && (p.motion.tries || 1) < HEARD_TRIES)
        || (p.motion.narration != null && JSON.stringify(p.motion.scenes || []) !== JSON.stringify(story.scenes || []))
        || (p.motion.narration != null && JSON.stringify(p.motion.plate || null) !== JSON.stringify(story.plate || null))
        // Where its pictures go, set by hand since — and not of one looked at and passed.
        || (p.motion.narration != null && !p.checked && askedOf(story) !== (p.motion.asked ?? askedOf({})))
        // Better places to look for its pictures, given since: the Icelandic book's own address was written in and the Reel stood waiting without it (2026-12-25).
        || (p.motion.narration != null && !p.checked && (story.pagesAt || null) !== (p.motion.pagesAt || null))
        // Somebody in a picture named since: shown only as they are spoken of.
        || (p.motion.narration != null && (story.pictureWho || []).some(w => (p.motion.pictures || []).some(x => String(x.url).includes(w.match) && (x.who !== w.name || (x.whoAt ?? null) !== (w.at ?? null)))))
        || (p.motion.narration != null && p.motion.narration !== narrationOf(story).join(' ')))
        out.push({ section: sec.id, id: p.id, of: p.of, story, again: true });
    }
  }
  return out;
}

/* When each printed word of a line is said, from what a listener heard
   (automation/lib/heard.py: [[word, start, end], …]): the two lists matched
   word for word in order (the longest run they have in common), and a word
   not heard as printed — "Rs" said as "rupees", a word the recogniser got
   wrong — given a time between its neighbours'. `heardShare` is how much of
   the line was heard as printed: a line the voice garbled or cut short is
   low. Pure. */
const tok = w => String(w).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export function alignWords(printed, heard, seconds = null) {
  const a = (printed || []).map(tok), b = (heard || []).map(h => tok(h[0]));
  const n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = a[i] && a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const times = new Array(n).fill(null);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[i] && a[i] === b[j]) { times[i] = heard[j][1]; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  const counted = a.filter(Boolean).length, matched = times.filter(x => x != null).length;
  // Between two words heard, the words not heard are shared out evenly; before
  // the first, from the start; after the last, at a word's pace to the end.
  const known = times.map((x, i) => (x == null ? null : i)).filter(x => x != null);
  const end = seconds ?? (heard?.length ? heard[heard.length - 1][2] : n * 0.35);
  if (!known.length) return { times: a.map((_, i) => r3(end * i / Math.max(1, n))), heardShare: 0 };
  for (let i = 0; i < known[0]; i++) times[i] = r3(times[known[0]] * i / known[0]);
  for (let k = 0; k + 1 < known.length; k++) {
    const x = known[k], y = known[k + 1];
    for (let i = x + 1; i < y; i++) times[i] = r3(times[x] + (times[y] - times[x]) * (i - x) / (y - x));
  }
  const last = known[known.length - 1], pace = Math.max(0.2, (end - times[last]) / Math.max(1, n - last));
  for (let i = last + 1; i < n; i++) times[i] = r3(times[last] + pace * (i - last));
  for (let i = 1; i < n; i++) if (times[i] < times[i - 1]) times[i] = times[i - 1];
  return { times, heardShare: counted ? matched / counted : 1 };
}
export const HEARD_ENOUGH = 0.8;
/* A Reel of which a listener heard less than this is not offered, and is made
   again, three times at most: on 2026-12-22 one was put in with under half its
   words heard — the voice had left whole phrases out. */
export const HEARD_TRIES = 3;
export const badlySaid = m => (m?.heard != null && m.heard < HEARD_ENOUGH) || !!m?.ear?.bad?.length;

/* The last listen: the finished film, with its music, as somebody's phone plays it (automation/lib/ear.py). The owner,
   2026-12-22, of a film every check had passed: "th ending and starting is bad thr spy area is bad check again". What is
   wrong with how it sounds, in plain words, and how much of it was heard. `told` its lines, `signOff` the last one;
   `heard` [[word, second it begins], …]; `seconds` how long it runs; `parts` its lines as said by themselves
   ({ seconds, times }: how long, and when each word begins). Figures are left out: written "Rs 90,000" and said in words. Pure. */
const FIGURE = new Set(('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen '
  + 'twenty thirty forty fifty sixty seventy eighty ninety hundred thousand lakh crore million billion point percent rupees pounds dollars rs').split(' '));
const spoken = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[\s\-\u2013\u2014/]+/)
  .map(w => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(w => w && !/\d/.test(w) && !FIGURE.has(w));
function alike(a, b) {
  if (a === b) return true;
  const n = a.length, m = b.length, most = Math.max(n, m);
  if (most < 3) return false;
  let row = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) { const next = [i]; for (let j = 1; j <= m; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return 1 - row[m] / most >= (most < 5 ? 0.66 : 0.5);
}
export const RUSHED = 6, HOLE = 0.6;    // syllables a second; seconds
// How long a word takes by itself: by its length; a name said by its letters, by each of them ("ICICI", a second long, was
// taken for a wait and the whole Reel said again, eighteen minutes for nothing — 2026-12-24).
const ownTime = w => { const by = forSpeech(w).replace(/[^\p{L} ]/gu, '').split(' ').filter(Boolean); return by.length > 1 && by.every(x => x.length === 1) ? 0.21 * by.length : 0.05 * w.length; };
export function earOf({ told = [], signOff = SIGN_OFF, heard = [], seconds = null, parts = null }) {
  const lines = [...told, ...(signOff ? [signOff] : [])], said = lines.flatMap((l, i) => spoken(l).map(w => ({ w, i })));
  const got = (heard || []).flatMap(([w, at]) => spoken(w).map(x => ({ w: x, at })));
  const n = said.length, m = got.length, d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = Math.max(d[i + 1][j], d[i][j + 1], alike(said[i].w, got[j].w) ? d[i + 1][j + 1] + 1 : 0);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (alike(said[i].w, got[j].w) && d[i][j] === d[i + 1][j + 1] + 1) { said[i].at = got[j].at; i++; j++; }
    else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++;
  }
  const of = i => said.filter(x => x.i === i), share = ws => (ws.length ? ws.filter(x => x.at != null).length / ws.length : 1);
  const bad = [], last = lines.length - 1;
  lines.forEach((l, i) => {
    const ws = of(i), s = share(ws), lost = ws.filter(x => x.at == null).length;
    if (i === 0 && lost > 1 && s < 0.8) bad.push(`the opening line is not clear: “${l}”`);
    else if (i === last && s < 0.7) bad.push(`the ending is not clear: “${l}”`);
    else if (i && i < last && lost > 1 && s < 0.65) bad.push(`a line is not clear: “${l}”`);
    const long = parts?.[i]?.seconds;
    if (i < last && long && String(l).split(/\s+/).length > 4 && syllables(l) / long > RUSHED) bad.push(`a line is in a rush: “${l}”`);
  });
  const whole = share(said);
  if (whole < 0.85) bad.push(`only ${Math.round(whole * 100)}% of its words are clear`);
  if (m && got[0].at < 0.12 && said[0]?.at != null && said[0].at < 0.12) bad.push('the voice begins on the very first moment, under the opening sound');
  if (seconds && m && seconds - got[m - 1].at < 0.45) bad.push('it stops on its last word');
  // A word left on the wrong side of a cut: "sp…" / "y. After prison": a long wait after the first word of a line, with no stop printed there.
  (parts || []).forEach((p, i) => {
    const ws = pieces(told[i] || '').flat(), t = p?.times || [];
    if (ws.length > 2 && t.length > 1 && !/[,.;:?!\u2013\u2014]$/.test(ws[0]) && !/\d/.test(ws[0] + ws[1]) && t[1] - t[0] - ownTime(ws[0]) > HOLE - 0.05) bad.push(`a hole after “${ws[0]}”: “${told[i]}”`);
  });
  return { heard: r3(whole), bad };
}

/* The words as a newsreader says them, for the voice only — the captions
   keep the printed words. A model reading "Rs 92.5 cr", "No. 3", "US" or
   "4-0" says them as no person would, and that, as much as its timbre, is
   what gives it away (the owner, 2026-12-20: "it still sounds like ai").
   Measured on the lines told in the kept lists: Rs, cr, US$, %, km, No.,
   Mr., U.S., WHO, SIR, ED, scores and ranges all occur. Pure. */
const SPELL = { US: 'U S', UK: 'U K', WHO: 'W H O', SIR: 'S I R', ED: 'E D', IT: 'I T', UN: 'U N', EU: 'E U', SC: 'S C', MP: 'M P' };
/* Numbers as a newsreader says them, in words, for the voice. The owner,
   2026-12-20, of the Senate's Reel: "103 is said ten three we need to be
   careful with that" — the model was given the digits and read them so.
   Every figure is given to the voice in words now, as British English says
   it: "one hundred and three", "twenty sixteen", "thirty-nine point two",
   "the twenty-first", "two for fifty-three", "A three-thirty neo". Measured
   on every line told in the kept lists: 136 kinds of figure, and none is
   left in digits. The captions keep the digits. Pure. */
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const under100 = n => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
const under1000 = n => {
  const h = Math.floor(n / 100), r = n % 100;
  return h ? `${ONES[h]} hundred${r ? ' and ' + under100(r) : ''}` : under100(r);
};
export function numberWords(n) {
  n = Math.floor(Math.abs(Number(n)));
  if (!Number.isFinite(n)) return '';
  if (n === 0) return 'zero';
  const groups = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']];
  const out = [];
  let rest = n;
  for (const [size, name] of groups) if (rest >= size) { out.push(`${under1000(Math.floor(rest / size))} ${name}`); rest %= size; }
  if (rest) out.push(out.length && rest < 100 ? `and ${under100(rest)}` : under1000(rest));
  return out.join(' ');
}
const ORDINAL = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
export const ordinalWords = n => numberWords(n).replace(/(\w+)$/, w => ORDINAL[w] || (w.endsWith('y') ? w.slice(0, -1) + 'ieth' : w + 'th'));
export function yearWords(y) {
  y = Number(y);
  if (y >= 2000 && y < 2010) return y === 2000 ? 'two thousand' : `two thousand and ${ONES[y - 2000]}`;
  const hi = Math.floor(y / 100), lo = y % 100;
  return `${under100(hi)} ${lo === 0 ? 'hundred' : lo < 10 ? 'oh ' + ONES[lo] : under100(lo)}`;
}
const decimalWords = s => { const [a, b0] = String(s).replace(/,/g, '').split('.'); const b = (b0 || '').replace(/0+$/, ''); return `${numberWords(a)}${b ? ' point ' + b.split('').map(d => ONES[+d]).join(' ') : ''}`; };
// A model number is said in pairs: "330" "three-thirty", "737" "seven thirty-seven".
const pairs = d => d.length === 3 ? `${ONES[+d[0]]} ${+d.slice(1) ? (d[1] === '0' ? 'oh ' + ONES[+d[2]] : under100(+d.slice(1))) : 'hundred'}` : d.length === 4 ? `${under100(+d.slice(0, 2))} ${under100(+d.slice(2))}` : numberWords(d);
const MONTH_NAMES = 'January|February|March|April|May|June|July|August|September|October|November|December';
export function numbersSaid(text) {
  return String(text || '')
    // a number to be rung, a figure at a time: the cybercrime helpline, 1930, was "nineteen thirty", which nobody could dial (2026-12-24)
    .replace(/\b(helplines?(?: numbers?)?(?: is| on)?[,:]?|(?:[Cc]all|[Dd]ial|[Rr]ing)(?: on)?) (\d{3,5})\b(?=\s*(?:[.,;!?)]|$|(?:or|and|if|when|to|at|free)\b))/g, (_, w, n) => `${w} ${n.split('').map(d => (d === '0' ? 'zero' : ONES[+d])).join(' ')}`)
    // times: "6:28 am", "6.15pm"
    .replace(/\b(\d{1,2})[:.](\d{2})\s*(a\.?m\.?|p\.?m\.?)(?=\W|$)/gi, (_, h, m, ap) =>
      `${numberWords(h)}${+m ? ' ' + (m[0] === '0' ? 'oh ' + ONES[+m[1]] : under100(+m)) : ''} ${/^a/i.test(ap) ? 'a m' : 'p m'}`)
    // …and without either: "5:16 in Kolkata" was "five:sixteen" (2026-12-24)
    .replace(/(?<![\d:.])([01]?\d|2[0-3]):([0-5]\d)(?![\d:]|\.\d)/g, (_, h, m) => `${numberWords(+h)} ${m === '00' ? (+h > 12 ? 'hundred' : "o'clock") : m[0] === '0' ? 'oh ' + ONES[+m[1]] : under100(+m)}`)
    .replace(/\b(\d{1,2})\s*(am|pm)\b/gi, (_, h, ap) => `${numberWords(h)} ${ap[0].toLowerCase()} m`)
    // a bowler's figures: "2/53"
    .replace(/\b(\d{1,2})\/(\d{1,3})\b/g, (_, w, r) => `${numberWords(w)} for ${numberWords(r)}`)
    // ranges and scores: "10–12", "10 to 12" stays, "4 to 0" is "four-nil"
    .replace(/\b(\d+)\s?[–—]\s?(\d+)\b/g, '$1 to $2')
    .replace(/\b(\d{1,2}) to 0\b/g, '$1 to nil')
    // dates: "December 21" the twenty-first, "21 December" the twenty-first of December
    .replace(new RegExp(`\\b(${MONTH_NAMES}) (\\d{1,2}) to (\\d{1,2})\\b`, 'g'), (_, mo, a, b) => `${mo} ${ordinalWords(a)} to ${ordinalWords(b)}`)
    .replace(new RegExp(`\\b(${MONTH_NAMES}) (\\d{1,2})(?!\\d|,\\d)\\b`, 'g'), (_, mo, d) => `${mo} ${ordinalWords(d)}`)
    .replace(new RegExp(`\\b(\\d{1,2}) (${MONTH_NAMES})\\b`, 'g'), (_, d, mo) => `the ${ordinalWords(d)} of ${mo}`)
    // ordinals: "57th", "1st"
    .replace(/\b(\d+)(?:st|nd|rd|th)\b/g, (_, n) => ordinalWords(n))
    // an age in brackets: "Harsh Singh (30)"
    .replace(/\s\((\d{1,3})\)/g, (_, n) => `, aged ${numberWords(n)},`)
    // codes and models: "A330neo", "G20", "737-8"
    .replace(/\b([A-Z]{1,2})(\d{2,4})([a-z]*)\b/g, (_, l, d, tail) => `${l.split('').join(' ')} ${pairs(d)}${tail ? ' ' + tail : ''}`)
    .replace(/\b(\d{3})-(\d)\b/g, (_, d, v) => `${pairs(d)} ${ONES[+v]}`)
    // years, standing alone
    .replace(/\b(1[1-9]\d\d|20\d\d)\b(?!,\d{3})(?![.,]\d)/g, (_, y) => yearWords(y))
    // decimals, then every whole number left
    .replace(/\b\d[\d,]*\.\d+\b/g, decimalWords)
    .replace(/\b\d{1,3}(?:,\d{3})+\b|\b\d+\b/g, m => numberWords(m.replace(/,/g, '')))
    // and any figure still joined to letters ("5G"): its words, then a space
    .replace(/\d[\d,]*/g, m => numberWords(m.replace(/,/g, '')) + ' ').replace(/ {2,}/g, ' ').replace(/,\s*(?=[.;:!?])/g, '');
}

/* Letters said as letters: "BJP", "NIA", "CRPF", "CFPB" — every two or
   three capitals, and four or five with one vowel or none; a few that are
   said as words ("NATO", "ISRO", "BRICS") are said so. */
const SAID_AS_WORDS = new Set(['AAP', 'BRICS', 'NATO', 'NASA', 'ISRO', 'SEBI', 'FIFA', 'UEFA', 'OPEC', 'AIIMS', 'UNICEF', 'UNESCO', 'ASEAN',
  'SAARC', 'COVID', 'NEET', 'NITI', 'ISIS', 'SWAT', 'RAM', 'SIM', 'PIN', 'OTT']);
const SAID_AS_LETTERS = new Set(['AIADMK', 'AIMIM', 'AIFF', 'IAEA', 'OECD', 'IOC', 'UEFA_', 'ICICI', 'IDBI', 'UIDAI', 'EPFO', 'AICTE', 'ICAI', 'NIELIT', 'IIIT']);
const spelt = w => SPELL[w] || (SAID_AS_LETTERS.has(w) ? w.split('').join(' ') : SAID_AS_WORDS.has(w) || w.length > 5 ? w
  : w.length <= 3 || (w.match(/[AEIOU]/g) || []).length <= 1 ? w.split('').join(' ') : w);
export function forSpeech(text) {
  return numbersSaid(String(text || '')
    .replace(/(?:Rs\.?|₹|INR)\s?([\d,.]+)\s*(crore|cr\b\.?|lakh|million|billion)?/g, (_, n, unit) =>
      `${n} ${unit ? (/^cr/.test(unit) ? 'crore' : unit) + ' ' : ''}rupees`)
    .replace(/(US\$|S\$|\$|£|€|RM)\s?(\d[\d,.]*\d|\d)(?:\s*(million|billion|trillion|bn|mn|m|k)\b)?/g, (_, cur, n, unit) =>
      `${n} ${unit ? ({ bn: 'billion', mn: 'million', m: 'million', k: 'thousand' }[unit] || unit) + ' ' : ''}${{ 'S$': 'Singapore dollars', '£': 'pounds', '€': 'euros', RM: 'ringgit' }[cur] || 'dollars'}`)
    // "2.6m fish" is millions; "400m hurdles" is metres
    .replace(/(\d)bn\b/g, '$1 billion')
    .replace(/(\d)m\b(\s+(\w+))?/g, (all, d, sp, next) => `${d} ${/^(?:race|hurdles|freestyle|butterfly|backstroke|breaststroke|medley|relay|dash|sprint|final|heat|title|gold|silver|bronze|record|event|long|high|deep|tall|wide|away|from|above|below|of)$/i.test(next || '') ? 'metres' : 'million'}${sp || ''}`)
    .replace(/(\d)\s*cr\b\.?/g, '$1 crore')
    .replace(/(\d)\s*%/g, '$1 percent')
    .replace(/(\d)\s*km\b/g, '$1 kilometres').replace(/(\d)\s*kg\b/g, '$1 kilograms')
    .replace(/\bNo\.\s?(\d)/g, 'Number $1')
    .replace(/\bMr\.\s/g, 'Mister ').replace(/\bDr\.\s/g, 'Doctor ').replace(/\bMrs\.\s/g, 'Missus ')
    .replace(/\bU\.S\.(?=\s|$|[,;:])/g, 'U S').replace(/\bU\.K\.(?=\s|$|[,;:])/g, 'U K')
    // a score of single figures as it is said, "three-two", "one-nil"; a vote or a bigger count "fifty-six to forty-four"
    .replace(/\b(\d{1,2})-(\d{1,2})\b/g, (_, a, b) => (+a < 10 && +b < 10 ? `${ONES[+a]}-${+b ? ONES[+b] : 'nil'}` : `${a} to ${b}`))
    .replace(/\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.?\s(?=\d)/g, m => `${MONTHS[m.slice(0, 3)]} `)
    .replace(/\b[A-Z]{2,6}\b/g, spelt));
}
const MONTHS = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', Jun: 'June', Jul: 'July', Aug: 'August',
  Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' };

/* The clip of a story to cut a few seconds of into its Reel: the first of
   the posts its newsrooms set into their reports (story.footage, found by
   lib/footage.mjs) that is a video on X and someone's own — never an
   agency's or a newsroom's, whose footage could not go out without its name
   (lib/clip.mjs, whyNotThisClip, says the same of a Reel made from one).
   Its length does not matter here: CLIP_SHOT seconds of it are taken. Pure. */
export const CLIP_SHOT = 4;
export function clipForShot(story) {
  return (story?.footage || []).find(f => f && f.on === 'x' && f.video !== false && f.whose !== 'agency' && f.whose !== 'newsroom'
    && /\/status(?:es)?\/\d{6,25}/.test(String(f.url || ''))) || null;
}

/* A different look each time (the owner, 2026-12-20: "make a different reel
   each time"): each Reel takes the look after the one made before it
   (automation/motion-frame.html draws them). Pure. */
export const LOOKS = ['paper', 'top', 'frame'];
export function nextLook(last) {
  return LOOKS[(LOOKS.indexOf(last) + 1) % LOOKS.length];
}

/* What the page is told to draw. */
/* Where a picture's shots are held, from the faces in it (lib/faces.py): { at, top }, across it and down it, 0 to 1. The colour of skin
   was all there was to go by, and an old spear is of that colour: Shah Rukh Khan's Reel opened on the spear, and he was off
   the edge of it (2026-12-25). One face, or two or three close together. null for a crowd, a row of people the width of the picture,
   and faces too small to be what it is of: the shot is then held as it was before, or free to travel. `top` keeps the hair on
   the head and the chin in the picture. Pure. */
export const FACE_LEAST = 0.12, FACE_LIKE = 0.55, FACE_SPAN = 0.5;
export function heldOnFaces(faces) {
  faces = (faces || []).filter(f => !f.near);   // one seen only at the second look may be the batsman behind the bowler: no shot is held on it
  const most = Math.max(0, ...(faces || []).map(f => f.h)), near = (faces || []).filter(f => f.h >= FACE_LIKE * most);
  if (most < FACE_LEAST || near.length > 3) return null;
  const from = Math.min(...near.map(f => f.x - f.w / 2)), to = Math.max(...near.map(f => f.x + f.w / 2));
  if (near.length > 1 && to - from > FACE_SPAN) return null;
  const hair = Math.min(...near.map(f => f.y - f.h * 0.9)), chin = Math.max(...near.map(f => f.y + f.h * 0.6)), in01 = x => Math.max(0, Math.min(1, x));
  // (…and where the head itself begins and ends, for the opening's nearer shot: it cut a forehead off, K Jayakumar's, 2026-12-27.)
  // A head taller than the window, in a portrait taken close, cannot be kept whole: the middle of it is, from the brow to the mouth. Its chin was kept
  // before, and Siyad Koker was a moustache for six seconds (2026-12-28).
  const top = chin - hair > 0.6 ? ((hair + chin) / 2 - 0.3) / 0.4 : Math.max(Math.min(0.42, (hair - 0.02) / 0.4), (chin + 0.05 - 0.6) / 0.4);
  return { hair: r3(in01(hair)), chin: r3(in01(chin)), at: r3(in01((from + to) / 2)), top: r3(in01(top)) };
}
/* The head of whoever a wide photograph is of, their face too small to hold every shot on: { hair, chin }, 0 to 1 down the picture. For the
   opening's nearer shot only: Marcus Rashford, all of him before a full stand, lost the top of his head in it (2026-12-28). One face
   clearly nearer than any other, or null: a crowd has none. A little more is left above it, for a head thrown back. Pure. */
export const HEAD_LEAST = 0.04, HEAD_LIKE = 0.8;
export function headOf(faces) {
  const [one, next] = [...(faces || [])].sort((a, b) => b.h - a.h), in01 = x => Math.max(0, Math.min(1, x));
  if (!one || one.h < HEAD_LEAST || (next && next.h > HEAD_LIKE * one.h)) return null;
  return { hair: r3(in01(one.y - one.h * 1.2)), chin: r3(in01(one.y + one.h * 0.6)) };
}

export function spec(story, { scenes = null, desk, photo, photos = null, files = null, straps = null, holds = null, tops = null, faces = null, heads = null, timeline: tl = null, look = 'paper', clips = null, where = null, ask = null, open = null, marks = null, checked = 0, calm = false }) {
  const nums = hookOf(story);
  return {
    // Where it happened, as television puts it on the first shot (motion-frame.html, drawWhere).
    where: where ? String(where).toUpperCase() : null, marks: marks || [], checked: checked >= 2 ? checked : 0,
    look: LOOKS.includes(look) ? look : 'paper',
    ...(story.plate ? { plate: story.plate } : {}), calm: !!calm, ask: ask || null, send: story.send || null, open: Number.isInteger(open) && open >= 0 ? open : null,
    clips: clips || [], scenes: scenes || [],
    desk: String(desk || '').toUpperCase(),
    headline: story.display || story.headline,
    numbers: nums, stack: stacked(nums), photo, photos: photos || [photo], files: files || [], straps: straps || [], holds: holds || [], tops: tops || [], faces: faces || [], heads: heads || [], focusY: 0.42,
    timeline: tl || timeline(story),
  };
}

/* The moving Reels of an earlier list of today that are still to offer.
 *
 * An offer is closed when the next list is built ("Superseded by #354"),
 * and every Reel in it went with it: on 2026-12-20 the morning's four —
 * Manipur, Bangladesh, Kyiv, Spain — were made, read and waiting, and at
 * 07:03 they were nowhere the owner could approve them ("Where is the
 * reel"). So each one whose story is still on offer — not withdrawn, not
 * posted, not lined up, the film itself not posted — is carried into the
 * list the app shows (automation/carry-reels.mjs), film and all.
 *
 *   notOut(postId) → true when neither the post nor anything of it has gone
 *                    out or is lined up (lib/revise.mjs, whyNot)
 */
export function reelsToCarry(edition, { notOut = () => true } = {}) {
  const out = [];
  for (const sec of edition?.sections || []) {
    // A story's news Reel, or its 5 Ws (lib/explain.mjs) — each story once, carried with whatever it has.
    const seen = new Set();
    for (const film of (sec.posts || []).filter(p => isMoving(p) || (p?.kind === 'video' && p.explain))) {
      if (seen.has(film.of)) continue;
      const post = (sec.posts || []).find(p => p.id === film.of && p.kind === 'carousel');
      if (!post) continue;
      const story = (sec.stories || []).find(st => (st.display || st.headline) === post.story);
      if (!story || story.withdrawn) continue;
      if (!notOut(post.id) || !notOut(film.id)) continue;
      // One nobody has passed, and with no hook or in the old 5 Ws form, stays behind (2026-12-22).
      if (!film.checked && ((film.motion && film.motion.form && !story.hook) || (film.explain && film.explain.form < 3))) continue;
      seen.add(film.of);
      out.push({ section: sec.id, post: post.id, film: film.id });
    }
    /* And a story written for a Reel — a hook and a telling, or a 5 Ws — whose
       Reel is not made yet: a new list closed the last one's best stories
       before their turn came (2026-12-22, seven of them), and new Reels are
       made only for the list the app shows. */
    for (const post of (sec.posts || []).filter(p => p.kind === 'carousel' && !seen.has(p.id))) {
      const story = (sec.stories || []).find(st => (st.display || st.headline) === post.story);
      if (!story || story.withdrawn || !notOut(post.id)) continue;
      if ((sec.posts || []).some(p => p.kind === 'video' && p.of === post.id)) continue;
      if ((story.hook && (story.told || []).length) || story.fivew?.form >= 3) out.push({ section: sec.id, post: post.id, film: null });
    }
  }
  return out;
}

/* Why no Reel could be made of a story, kept with it and said every hour till it is put right (lib/feedback.mjs, owed). The red eel of Assam was sent to
   the builder three times on 31 December 2026 with its pages called `now:`, and every photograph on them, months old, was passed over without a word. Pure. */
export const whyNoPicture = aged => (aged ? `${aged} photograph${aged === 1 ? '' : 's'} passed over, put up a week or more before the story: name those pages without “now:”, and they say FILE (scenes.mjs --pages)` : 'no photograph of it was found: name more pages (scenes.mjs --pages), or no Reel (motion.mjs --drop --all)');
