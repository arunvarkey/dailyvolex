/* What the owner says about one post.
 *
 * The owner reads every post before it goes out and knows at once what is
 * wrong with one — no details, the wrong picture, not news at all. Until
 * 2026-12-08 the only way to say so was to tell whoever was working on the
 * project, and only what happened to be said was learned from. The owner
 * asked for a way to say it on each story, so that the next news is better.
 *
 * So each post in the app has a row of things that can be said about it.
 * Tapping one hands GitHub an issue titled "/feedback india-3 no details"
 * (the way an approval or a change is asked for — a static page holds no
 * credential), the owner can add anything in their own words, and
 * .github/workflows/feedback.yml writes it down here, in data/feedback.json.
 *
 * What is written down is the remark AND the story as it stood — headline,
 * newsrooms, how many cards, where its lines came from, whose addresses its
 * reports had — because the edition is pruned in a few weeks and the lesson
 * is in the particulars: "no details" on a story whose every address was an
 * aggregator's is a different fault from "no details" on one whose article
 * was read and gave nothing.
 *
 * Nothing here changes a post, and nothing here can publish. A remark is
 * read — at every reading of an edition, before anything else — the post is
 * put right if it is still on offer, the cause is found and given a rule
 * and a test, and the remark is answered (`answered`) in plain words the
 * app shows under the post. That is the whole of "learning from it", and it
 * is said here so nobody takes this file for a machine that learns by
 * itself.
 */
import { wholeOf } from './ours.mjs';


/* What can be said with one tap. `say` is what the app writes after the
   post's name; `label` is the button. Anything else the owner writes is
   kept whole, as `other`. */
export const KINDS = [
  { id: 'no-details',    say: 'no details',    label: 'No details' },
  { id: 'wrong-details', say: 'wrong details', label: 'Details wrong' },
  { id: 'picture',       say: 'picture',       label: 'Picture wrong' },
  { id: 'headline',      say: 'headline',      label: 'Headline unclear' },
  { id: 'not-news',      say: 'not news',      label: 'Not news' },
  { id: 'repeat',        say: 'repeat',        label: 'Old or a repeat' },
  { id: 'late',          say: 'too late',      label: 'Too late now' },
  { id: 'voice',         say: 'voice',         label: 'Voice or sound bad' },
  { id: 'boring',        say: 'boring',        label: 'Boring' },
  { id: 'good',          say: 'good',          label: 'Good — more like this' },
];
export const OTHER = { id: 'other', say: '', label: 'Something else' };
export const MOST_WORDS = 800;        // of the owner's own, kept
export const MOST_KEPT = 400;         // remarks kept in the file

const clean = s => String(s || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();

/* Asking for a post to be changed says something about it too: "More
   details" is pressed on a post that had too few, "Better picture" on one
   whose picture was wrong. lib/revise.mjs makes the change, there and then;
   the same words are written down here, so that what kept being asked for
   is known — and is fixed where it starts, not one post at a time. */
const CHANGES = { more: 'no-details', picture: 'picture', nopicture: 'picture', remove: 'not-news' };
// The longest phrase first: "wrong details" before "details".
const kindOf = text => { const lower = String(text || '').toLowerCase();
  return [...KINDS].sort((a, b) => b.say.length - a.say.length).find(k => lower === k.say || new RegExp(`^${k.say}[ :,.—–]`).test(lower)) || null; };
function saidByAsking(words) {
  const m = /^\s*\/(more|picture|no[-\s]?picture|remove)\b[ \t]*([A-Za-z]+-\d+(?:-(?:clip(?:-\d+)?|moving|5w))?)(?![\w-])[ \t]*([\s\S]*)$/i.exec(String(words || ''));
  if (!m) return null;
  const asked = m[1].toLowerCase().replace(/[-\s]/g, '');
  const rest = clean(m[3]).replace(/\s+/g, ' ');
  /* Why the owner deleted it (2026-12-23: "delete post and then you can ask for reason and then you can improve and
     everytime you will improve"): the reason tapped, and what they added to it. */
  const why = asked === 'remove' ? kindOf(rest) : null, reel = /-(?:clip(?:-\d+)?|moving|5w)$/i.test(m[2]);
  const more = why ? rest.slice(why.say.length).replace(/^[\s:,.—–-]+/, '') : asked === 'remove' ? rest : '', add = more ? ': ' + more.slice(0, MOST_WORDS) : '';
  // One Reel of a story taken off says nothing of the story, unless the owner says what: it is noted, as itself.
  if (reel) return { post: m[2].toLowerCase(), kind: why ? why.id : OTHER.id, note: 'Reel taken off the list' + add, asked };
  const kind = why ? why.id : asked === 'remove' && /\b(?:repeat|old|already)\b/i.test(rest) ? 'repeat' : asked === 'remove' && rest ? OTHER.id : CHANGES[asked];
  const note = asked === 'nopicture' ? 'asked for no picture' : asked === 'remove' ? 'taken off the list' + add : '';
  return { post: m[2].toLowerCase(), kind, note, asked };
}

/* "/feedback india-3 no details — the second card is missing".
   Returns { post, kind, note } or null when these are not feedback words.
   The post may be missing (a remark about the whole edition): post is ''.
   With `asked`, the words were a request for a change (above). */
export function said(words) {
  const byAsking = saidByAsking(words);
  if (byAsking) return byAsking;
  const m = /^\s*\/feedback\b[ \t]*([A-Za-z]+-\d+(?:-(?:clip(?:-\d+)?|moving|5w))?|roundup-[a-z]+)?[ \t]*([\s\S]*)$/i.exec(String(words || ''));
  if (!m) return null;
  const rest = clean(m[2]).replace(/\s+/g, ' ');
  const kind = kindOf(rest);
  const note = kind ? rest.slice(kind.say.length).replace(/^[\s:,.—–-]+/, '') : rest;
  return { post: (m[1] || '').toLowerCase(), kind: kind ? kind.id : OTHER.id, note: note.slice(0, MOST_WORDS) };
}

/* What the app writes for a button: the words, and nothing of the story's. */
export const wordsFor = (post, kindId) => {
  const k = KINDS.find(x => x.id === kindId);
  return `/feedback ${post}${k ? ' ' + k.say : ''}`;
};

const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

/* The story as it stood, small enough to keep for good. */
export function snapshot(edition, postId) {
  for (const section of edition?.sections || []) {
    const post = (section.posts || []).find(p => p.id === postId);
    if (!post) continue;
    const story = (section.stories || []).find(st => (st.display || st.headline) === post.story)
      || (post.of ? (section.stories || []).find(st => (st.display || st.headline) === post.story) : null) || null;
    return {
      headline: post.story || story?.display || '',
      desk: section.id, category: story?.category || section.label || '',
      newsrooms: story?.sourceNames || [], counted: story?.corroboration ?? null,
      cards: (post.files || []).length, kind: post.kind || 'carousel',
      lines: (story?.details || []).length, linesFrom: story?.summaryFrom || null,
      more: (story?.more || []).length, read: story?.readFrom || null,
      picture: story?.photo ? (story.photo.credit || 'yes') : null,
      addresses: (story?.sources || []).map(s => hostOf(s.link)).filter(Boolean),
      withdrawn: story?.withdrawn || null,
    };
  }
  return null;
}

/* Write one remark down. Returns { feedback, entry }: the file as it should
   now be (newest first, the oldest answered ones dropped past MOST_KEPT) and
   the entry made. Never refuses for a post it cannot find: the owner said
   something, and it is kept with what is known. */
export function record(feedback, { edition = null, editionId = '', words = '', extra = '', issue = null, ref = '', now = Date.now() } = {}) {
  const what = said(words);
  if (!what) throw new Error('these are not feedback words');
  /* Written down once, however often it is tried: the workflow starts again
     from main when main has moved under it, and the second attempt must not
     be a second remark. `ref` names the issue or the comment it came from. */
  const before = ref ? (Array.isArray(feedback?.said) ? feedback.said : []).find(e => e && e.ref === ref) : null;
  if (before) return { feedback: { said: feedback.said }, entry: before, again: true };
  const at = new Date(now).toISOString();
  // On one line: it is shown under the post, between other lines.
  const more = clean(extra).replace(/\s+/g, ' ').slice(0, MOST_WORDS);
  const note = [what.note, more].filter(Boolean).join(what.note && more ? ' — ' : '');
  const entry = {
    id: `${at.replace(/[-:.TZ]/g, '').slice(0, 14)}-${what.post || 'edition'}`,
    at, edition: String(editionId || edition?.id || ''), post: what.post, kind: what.kind, note,
    story: what.post && edition ? snapshot(edition, what.post) : null,
    issue: issue == null ? null : Number(issue),
    ...(ref ? { ref: String(ref) } : {}),
    // The change that was asked for with it, and made by itself (lib/revise.mjs).
    ...(what.asked ? { asked: what.asked } : {}),
    answered: null,
  };
  const list = Array.isArray(feedback?.said) ? feedback.said : [];
  const kept = [entry, ...list.filter(e => e && e.id !== entry.id)];
  // What has not been answered is never dropped to make room.
  while (kept.length > MOST_KEPT) {
    const at = kept.map((e, i) => (e.answered ? i : -1)).filter(i => i >= 0).pop();
    if (at == null) break;
    kept.splice(at, 1);
  }
  return { feedback: { said: kept }, entry };
}

/* What has been said and not yet answered, oldest first: the order to take them in. */
export const waiting = feedback => (Array.isArray(feedback?.said) ? feedback.said : [])
  .filter(e => e && !e.answered).sort((a, b) => String(a.at).localeCompare(String(b.at)));

/* Answer one: what was done about it, in words the owner will read. */
export function answer(feedback, id, { say = '', now = Date.now() } = {}) {
  const list = Array.isArray(feedback?.said) ? feedback.said : [];
  const text = clean(say).replace(/\s+/g, ' ');
  if (!text) throw new Error('an answer says what was done');
  if (!list.some(e => e && e.id === id)) throw new Error(`no remark is called ${id}`);
  return { said: list.map(e => (e && e.id === id ? { ...e, answered: { at: new Date(now).toISOString(), say: text.slice(0, MOST_WORDS) } } : e)) };
}

/* Why posts were deleted lately, the commonest first: what to put right at the source, not one post at a time. */
export function whyDeleted(feedback, { days = 14, now = Date.now() } = {}) {
  const n = new Map();
  for (const e of feedback?.said || []) if (e?.asked === 'remove' && now - Date.parse(e.at) < days * 86400000) n.set(e.kind, (n.get(e.kind) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([k, c]) => ({ kind: k, label: labelOf(k), n: c }));
}

export const labelOf = kindId => (KINDS.find(k => k.id === kindId) || OTHER).label;

/* What to say back on the issue. */
export function receipt(entry) {
  const about = entry.story?.headline ? `“${entry.story.headline}”` : entry.post ? `\`${entry.post}\`` : 'this edition';
  return `Noted about ${about}: **${labelOf(entry.kind)}**${entry.note ? ` — ${entry.note}` : ''}.`
    + (entry.post && !entry.story ? '\n\n(That post is not in the edition as it stands now; your words are kept all the same.)' : '')
    + '\n\nIt is read before the next news is made, and what was done about it will show under the post in the app.'
    + ' Nothing was posted or changed by this.';
}

/* A Reel that counts the dead, waiting for the owner's tap: the count goes on without it. Peru's landslide was told at 54 in the
   morning, was 61 by the afternoon, and went out at 54 (2026-12-24). For a day and a half; after that it is no news to send. Pure. */
export const COUNT_HOURS = 3;
export function countGrows(p, now = Date.now()) {
  const at = Date.parse(p?.checked || ''), t = String(p?.motion?.narration || '');
  if (!Number.isFinite(at) || now - at < COUNT_HOURS * 3600000 || now - at > 36 * 3600000) return false;
  return /\b(?:at least|another|about|more than|now)\b[^.]{0,60}\b(?:dead|died|killed|missing|injured|hurt|wounded|trapped|underground)\b|\b\d[\d,]*\b[^.]{0,30}\b(?:dead|killed|missing|injured|wounded|trapped|underground)\b/i.test(t) && /\b(?:missing|underground|trapped|searching|search|at least|toll|known to have died)\b/i.test(t);
}

/* What the reading still owes the lists the app shows, one line each — printed
   with what is waiting, because that is asked every hour: cards under a
   newsroom's headline, posts without our line, Reels nobody has looked at,
   and the shares of the day's six (lib/timing.mjs). Pure. */
export function owed(editions = [], { posted = [], now = Date.now() } = {}) {
  const out = [], gone = (e, id) => (posted || []).some(r => r.edition === e.id && r.post === id);
  for (const e of editions) {
    if (!e || ['correction', 'roundup'].includes(e.kind) || e.own) continue;
    const bare = [], unsaid = [], unseen = [], hookless = [], part = [], counts = [], unmade = [], ready = { india: 0, world: 0, other: 0 };
    for (const s of e.sections || []) for (const p of s.posts || []) {
      if (gone(e, p.id)) continue;   // out already: nothing is owed on it, and it is not ready to post again
      const st = (s.stories || []).find(x => (x.display || x.headline) === p.story);
      if (p.kind === 'carousel' && st && !st.withdrawn) { if (st.movingWhy && (st.told || []).length && !st.noReel) unmade.push(`${p.id} — ${st.movingWhy}`); if (!st.ownHeadline) bare.push(p.id); if (!st.ours) unsaid.push(p.id); if ((st.told || []).length && !st.hook) hookless.push(p.id); if ((st.told || []).length && !wholeOf(st) && !(s.posts || []).some(v => v.of === p.id && v.checked)) part.push(p.id); }
      if (p.kind === 'video' && (p.motion || p.explain)) { if (p.checked && countGrows(p, now)) counts.push(p.id); if (p.checked) ready[s.id === 'india' || s.id === 'world' ? s.id : 'other']++; else unseen.push(p.id); }
    }
    if (bare.length) out.push(`${e.id}: under a newsroom’s headline (headline.mjs --say): ${bare.join(', ')}`);
    if (unsaid.length) out.push(`${e.id}: without our line (ours.mjs --line; then told.mjs --say … --cover …): ${unsaid.join(', ')}`);
    if (hookless.length) out.push(`${e.id}: told, but without a hook, so no Reel is made (told.mjs --hook): ${hookless.join(', ')}`);
    if (part.length) out.push(`${e.id}: told, but not whole: which sentence is the news, and which says why it matters (told.mjs --news N --matters N, or tell it again): ${part.join(', ')}`);
    for (const u of unmade) out.push(`${e.id}: 🔴 its Reel could not be made: ${u}`);
    if (unseen.length) out.push(`${e.id}: Reels not looked at, one frame a second (motion.mjs --checked --reels …, or --drop): ${unseen.join(', ')}`);
    if (counts.length) out.push(`${e.id}: the dead, the missing or the hurt were counted more than ${COUNT_HOURS} hours ago; look each up again — the count, AND whether it has happened again somewhere since (a third crush in Nigeria was passed over twice, 2026-12-27) — tell it again if it has moved, and pass it again either way (motion.mjs --checked): ${counts.join(', ')}`);
    if (e.kind === 'daily' || !e.kind) out.push(`${e.id}: Reels ready to post: India ${ready.india}, world ${ready.world}, other ${ready.other}`);
  }
  return out;
}
