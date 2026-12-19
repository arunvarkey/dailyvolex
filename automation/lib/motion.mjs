/* A moving news Reel: the story's own photograph, its headline, the figure
 * that matters counting up in the first second, its line as big captions
 * word by word, music and sound made here, and an end that loops.
 *
 * The owner, 2026-12-19, after looking at the Daily Mail's Reels: "can we do
 * something like that … think like the best director … the news should also
 * have captions … Music and captions only" — no voice, so nothing a viewer
 * hears was synthesised to sound like a person, and Instagram's AI label is
 * not needed. Three samples were made and watched first; this is them,
 * built in.
 *
 * Nothing is invented. Every word on the screen is the headline, our own
 * line (story.ours, checked by lib/ours.mjs) or a newsroom's own line; the
 * figure is one of the headline's, with the words around it, word for word.
 * The picture is the story's own, moved, never generated.
 *
 * Pure: what goes on the screen and when. automation/motion.mjs draws it
 * (automation/motion-frame.html) and scores it (lib/score.mjs).
 */

export const BEAT = 0.6;               // 100 beats a minute: every cut, pop and caption lands on it
export const HALF = BEAT / 2;
export const HOOK = 3.0;               // the figure's moment: five beats
export const HOOK_PLAIN = 2.4;         // with no figure, the headline's: four
export const END_BEATS = 4;            // "Send this to someone · Follow"
export const MOST_PER_RUN = 2;         // a build is not held up
export const MOST_PER_DAY = 4;         // the big stories, not every story
export const BIG = ['lead', 'significant'];

const r3 = x => Math.round(x * 1000) / 1000;
const snap = (t, g = BEAT) => Math.ceil(t / g - 1e-9) * g;
const STOP = new Set(['amid', 'after', 'in', 'as', 'for', 'to', 'over', 'with', 'on', 'at', 'by', 'from', 'and', 'but',
  'despite', 'before', 'since', 'the', 'a', 'an', 'of', 'into', 'than', 'that', 'who', 'which', 'while', 'when']);
const ENDS = /[,.;:!?]$/;
const QUANT = /(?:more than|less than|fewer than|at least|up to|nearly|almost|about|around|over|under)$/i;
const bare = w => String(w).replace(/[,.;:!?)\]”’"']+$/u, '').replace(/^[(\[“‘"']+/u, '');

/* The script in pieces for the screen: three words or so, a break after a
   comma or a full stop, a name or a figure never split from the word after
   it ("Luigi Mangione", "66.3 trillion yen"), and no word left alone. */
export function pieces(text) {
  const words = String(text || '').split(/\s+/).filter(Boolean), out = [];
  let cur = [];
  words.forEach((w, i) => {
    cur.push(w);
    const stop = ENDS.test(w), last = i === words.length - 1, next = words[i + 1] || '';
    const join = !stop && ((/^[A-Z]/.test(w) && /^[A-Z]/.test(next)) || /\d/.test(w)
      || /^(?:million|billion|trillion|crore|lakh|thousand|hundred)$/i.test(w));
    if (last || stop || (!join && (cur.length >= 3 || (cur.length === 2 && next.length > 9))) || cur.length >= 5) { out.push(cur); cur = []; }
  });
  for (let i = out.length - 1; i > 0; i--) if (out[i].length === 1 && out[i - 1].length <= 3) { out[i - 1].push(...out[i]); out.splice(i, 1); }
  return out;
}

/* The figures of a line, two at most, each with the words before and after
   it as they stand: "more than | 35 | years in prison". A year is not a
   figure, nor a word with a figure inside it ("G20", "9-year-old", "1-0"). */
export function figures(text) {
  const words = String(text || '').split(/\s+/).filter(Boolean), out = [];
  words.forEach((w, i) => {
    if (out.length >= 2) return;
    const n = bare(w);
    if (!/^[₹$£€]?\d[\d,]*(?:\.\d+)?%?$/u.test(n) || /^(?:1[89]|20)\d{2}$/.test(n)) return;
    const label = [];
    if (!ENDS.test(w)) {
      for (let j = i + 1; j < words.length && label.length < 3; j++) {
        const x = bare(words[j]);
        if (!x || /\d/.test(x)) break;
        // "years in prison": "in" or "of" only between two of its words.
        if (STOP.has(x.toLowerCase()) && (!/^(?:in|of)$/i.test(x) || !label.length || STOP.has(bare(words[j + 1] || '').toLowerCase()) || !words[j + 1])) break;
        label.push(x);
        if (ENDS.test(words[j])) break;
      }
      while (label.length && STOP.has(label[label.length - 1].toLowerCase())) label.pop();
    }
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

/* The figures for the first second: the headline's, or else our line's. */
export function hookOf(story) {
  const h = figures(story?.display || story?.headline);
  return h.length ? h : figures(story?.ours);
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
   anything about it … AI voice with label"): the voice sets the length. It
   reads the headline while the figure is up, then our line while the
   captions show it, each piece on the screen for its share of the line —
   its letters, and a little more where the voice stops at a comma or a
   full stop. `head` and `line` are the two readings' lengths in seconds. */
export const LEAD = 0.25, GAP = 0.35, TAIL = 0.7, END_SECONDS = 2.4;
export function voicedTimeline(story, { head, line }) {
  const nums = hookOf(story);
  const hookEnd = r3(Math.max(nums.length ? 2.4 : 1.8, LEAD + head + GAP));
  const ps = pieces(scriptOf(story));
  const weight = ps.map(p => p.join(' ').length + (ENDS.test(p[p.length - 1]) ? 8 : 2));
  const sum = weight.reduce((a, b) => a + b, 0) || 1;
  let t = hookEnd;
  const captions = ps.map((words, i) => {
    const d = line * weight[i] / sum;
    const c = { at: r3(t), words, step: r3(d / Math.max(1, words.length + 0.5)) };
    t += d;
    return c;
  });
  const endAt = r3(hookEnd + line + TAIL);
  return {
    beat: BEAT, numberAt: nums.length ? LEAD : null, countEnd: nums.length ? LEAD + 0.7 : null, hookEnd, captions,
    shots: [0, hookEnd, r3(hookEnd + line / 2)], endAt, total: r3(endAt + END_SECONDS),
    voice: { headAt: LEAD, lineAt: hookEnd },
  };
}

/* How the figures sit on their card: side by side when both are short. */
export const stacked = nums => nums.length === 2 && nums.some(n => `${n.pre} ${n.label}`.trim().length > 14);

export const movingIdOf = postId => `${postId}-moving`;
export const isMoving = p => p?.kind === 'video' && !!p.motion;

/* The posts that should have one, best first: a breaking story, or a lead or
   significant one, with a picture of its own, not taken off, with no moving
   Reel yet and not tried. `room` is how many more today may have. Pure. */
export function candidates(edition, { room = MOST_PER_DAY } = {}) {
  const out = [], tier = { lead: 0, significant: 1 };
  const breaking = edition?.kind === 'breaking';
  for (const sec of edition?.sections || []) {
    for (const post of sec.posts || []) {
      if (post.kind !== 'carousel') continue;
      const story = (sec.stories || []).find(st => (st.display || st.headline) === post.story);
      if (!story || story.withdrawn || story.moving || story.noPhoto || !story.photo) continue;
      if (!breaking && !BIG.includes(story.tier)) continue;
      if (!scriptOf(story)) continue;
      if ((sec.posts || []).some(p => isMoving(p) && p.of === post.id)) continue;
      out.push({ section: sec.id, post: post.id, story, rank: breaking ? -1 : tier[story.tier] });
    }
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, Math.max(0, Math.min(MOST_PER_RUN, room)));
}

/* The moving Reels that are no longer right: their story was taken off or
   lost its picture (taken off with them), or its line has changed since —
   our own line written after the build — (made again). Pure. */
export function stale(edition, { held = [], posted = [] } = {}) {
  const out = [];
  const gone = id => (posted || []).some(r => r.edition === edition.id && r.post === id)
    || (held || []).some(e => e?.edition === edition.id && (e.posts || []).some(p => p.id === id));
  for (const sec of edition?.sections || []) {
    for (const p of sec.posts || []) {
      if (!isMoving(p) || gone(p.id)) continue;
      const post = (sec.posts || []).find(x => x.id === p.of);
      const story = post && (sec.stories || []).find(st => (st.display || st.headline) === post.story);
      if (!story || story.withdrawn || story.noPhoto || !story.photo) out.push({ section: sec.id, id: p.id, of: p.of, off: true });
      else if (p.motion.script !== scriptOf(story) || p.motion.headline !== (story.display || story.headline))
        out.push({ section: sec.id, id: p.id, of: p.of, story, again: true });
    }
  }
  return out;
}

/* What the page is told to draw. */
export function spec(story, { desk, photo, timeline: tl = null }) {
  const nums = hookOf(story);
  return {
    desk: String(desk || '').toUpperCase(),
    headline: story.display || story.headline,
    numbers: nums, stack: stacked(nums), photo, focusY: 0.42,
    timeline: tl || timeline(story),
  };
}
