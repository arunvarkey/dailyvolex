/* Comments: the channel's own, and answers to the people who comment.
 *
 * The owner, 2026-12-21: "Can ai comment" — "Is it bad even if i you
 * comment in our own post" — "Build it". So the channel may say something
 * under its own posts, and answer the people who comment on them, and
 * NOTHING is said until the owner has read it and tapped "Post this
 * comment" in the app. That tap opens an issue titled `/comment <id>`, and
 * the one workflow that can send a comment (comments.yml) acts only on an
 * issue the owner opened. Whoever drafts a comment cannot send it.
 *
 * What a comment may be:
 *   question  one plain, open question to the readers about the story —
 *             "Have you seen fog like this where you live?" Never leading
 *             ("Isn't it shameful…?"), never bait ("Comment YES if…",
 *             "Tag a friend") — Meta shows bait less, and it is not news;
 *   fact      a fact the reports carried that the post had no room for;
 *   update    what has happened since — its facts from a LATER story;
 *   reply     an answer to one person's comment, from the reports.
 *
 * Held to what our own line is held to (lib/ours.mjs): no name or figure the
 * newsrooms did not report, nothing that takes a side, nothing quoted. And
 * to what everything published is held to: no newsroom's name, nothing about
 * how the channel is made, no link, no one's handle, no hashtags.
 *
 * Kept small, so the channel never looks like it is talking to itself: at
 * most two comments of its own under a post (one to start, one update), a
 * start only in the first three days, one answer to any comment, and a
 * draft the owner has not taken in two days is let go.
 *
 * Of the people who comment, the file keeps WHAT they said and where, and
 * not who they are: the repository is public, and a handle copied into it
 * is a handle published again somewhere its owner did not put it.
 *
 * Pure: the file and the words in, the changed file or the reasons out.
 * automation/comment.mjs does the asking.
 */

import { whyNotOurs, STARTERS, storyText } from './ours.mjs';
import { citesANewsroom, namesAnOutlet, splitSentences } from './voice.mjs';

export const KINDS = ['question', 'fact', 'update', 'reply'];
export const OWN_KINDS = ['question', 'fact', 'update'];
export const LEAST = 15;               // characters
export const MOST = 300;               // characters: a comment is read at a glance
export const MOST_SENTENCES = 2;
export const OWN_PER_POST = 2;         // the channel's own, under one post
export const START_DAYS = 3;           // a question or a fact, this soon after the post
export const UPDATE_DAYS = 14;         // an update, this soon
export const WAIT_HOURS = 48;          // a draft not taken in this long is let go
export const KEEP_HEARD = 300;         // people's comments kept in the file
export const HEARD_MOST = 400;         // characters of each kept
export const READ_DAYS = 7;            // posts whose comments are read

export const PLATFORMS = ['instagram', 'facebook', 'threads'];
export const SAY_PLATFORM = { instagram: 'Instagram', facebook: 'Facebook', threads: 'Threads' };

const flat = s => String(s == null ? '' : s).normalize('NFKC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const HOUR = 3600e3, DAY = 24 * HOUR;
const ms = t => { const n = Date.parse(t); return Number.isFinite(n) ? n : NaN; };

// How the channel is made is not said on the channel (the owner, 2026-12-14).
const MAKING = /\b(?:automat\w*|bots?|robots?|AI|A\.I\.|artificial intelligence|algorithms?|generated|auto-?generated|scripts?|scripted|pipeline|machine-?written|language model|LLMs?|GPT|ChatGPT|Claude|Gemini|computer-?written|written by a computer)\b/i;
// Asking for a reaction instead of having something to say.
const BAIT = /\b(?:tag (?:a|your|some) ?(?:friend|mate|buddy|someone)s?|tag someone|comment (?:yes|no|below if|if|["'“]?\w+["'”]? if)|type (?:yes|amen|["'“]?\w+["'”]? if)|like (?:if|this if|for)|share (?:if|this if|with everyone)|follow (?:us|for more|@)|drop an? \S+ (?:if|below)|link in (?:the )?bio|smash (?:that|the)|don't scroll|do not scroll)\b/i;
// A question that has already answered itself.
const LEADING = /^(?:don't|doesn't|didn't|isn't|aren't|wasn't|weren't|won't|wouldn't|shouldn't|can't|couldn't|hasn't|haven't|shall we|who else (?:thinks|agrees)|how (?:dare|shameful|sad|terrible)|why (?:is nobody|does nobody|won't anyone))\b/i;
const LINK = /https?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|in|org|net|co|news|io|ly|uk)\b/i;

/* What is wrong with a comment: a list of reasons, empty when there is none.
 *
 *   kind      question | fact | update | reply
 *   story     the story the facts come from (for an update, the later one)
 *   outlets   the names of the newsrooms that carried it
 *   heard     for a reply, the comment it answers (its text)
 */
export function whyNotComment(text, { kind, story = null, outlets = [] } = {}) {
  const why = [];
  const t = flat(text);
  if (!KINDS.includes(kind)) return [`"${kind}" is not a kind of comment — ${KINDS.join(', ')}`];
  if (!t) return ['there are no words'];
  if (t.length < LEAST) why.push(`it is too short to say anything (${t.length} characters, ${LEAST} at least)`);
  if (t.length > MOST) why.push(`it is too long for a comment (${t.length} characters, ${MOST} at most)`);
  if (LINK.test(t)) why.push('it has a link in it');
  if (/(^|\s)@\w/.test(t)) why.push('it names somebody by their handle');
  if (/(^|\s)#\w/.test(t)) why.push('it has a hashtag; a comment is not a caption');
  const making = t.match(MAKING);
  if (making) why.push(`"${making[0]}" talks about how the channel is made`);
  const bait = t.match(BAIT);
  if (bait) why.push(`"${bait[0]}" asks for a reaction; Meta shows that less, and it is not news`);
  if (citesANewsroom(t) || namesAnOutlet(t, outlets)) why.push('it names a newsroom; no newsroom is named on the channel');
  if (/!/.test(t)) why.push('it exclaims');

  const sentences = splitSentences(t.replace(/([^.!?])$/, '$1.'));
  if (sentences.length > MOST_SENTENCES) why.push(`it is ${sentences.length} sentences; ${MOST_SENTENCES} at most`);
  if (kind === 'question') {
    if (!/\?$/.test(t)) why.push('a question ends with a question mark');
    if ((t.match(/\?/g) || []).length > 1) why.push('it asks more than one thing');
    if (LEADING.test(t)) why.push('it is a leading question — it has answered itself');
  } else {
    if (/\?/.test(t)) why.push(kind === 'reply' ? 'an answer answers; it does not ask back' : 'it asks; a fact states');
    if (!/[.]$/.test(t)) why.push('it does not end as a sentence does, with a full stop');
  }
  if (!story) { why.push('there is no story to hold its facts to'); return why; }

  // Every sentence is held to what our own line is: nothing quoted, nothing
  // that takes a side, no name or figure the reports did not carry. The
  // channel may say "you" to a reader, and not "we".
  const pool = storyText(story).toLowerCase();
  for (const [i, s] of sentences.entries()) {
    const first = (s.match(/^[A-Z][a-z]+/) || [''])[0];
    const asWord = first && (STARTERS.has(first) || ['Have', 'Has', 'Had', 'Do', 'Does', 'Did', 'Is', 'Are', 'Was', 'Were', 'Will', 'Would',
      'Could', 'Can', 'Should', 'Yes', 'Thanks', 'Thank', 'You', 'Your', 'Update', 'Updated'].includes(first)
      || new RegExp(`\\b${first.toLowerCase()}\\b`).test(pool.replace(/(?:^|[.!?]\s+)\S+/g, ' ')));
    const own = whyNotOurs(asWord ? first.toLowerCase() + s.slice(first.length) : s, story)
      .filter(w => !/^it is too (?:short|long)|newsrooms' own lines|does not end as a sentence|asks or exclaims|more than one sentence/.test(w));
    for (const w of own) why.push(sentences.length > 1 ? `sentence ${i + 1}: ${w}` : w);
  }
  return [...new Set(why)];
}

/* The file, as it is kept. */
export function empty() {
  return { drafts: [], heard: [], trouble: {}, readAt: null };
}
export function tidy(file) {
  const f = file && typeof file === 'object' ? file : {};
  return {
    drafts: Array.isArray(f.drafts) ? f.drafts : [],
    heard: Array.isArray(f.heard) ? f.heard : [],
    trouble: f.trouble && typeof f.trouble === 'object' ? f.trouble : {},
    readAt: f.readAt || null,
  };
}

/* Where a post is, on each platform, from its row in the ledger. */
export function targetsOf(row) {
  const out = {};
  if (row?.mediaId) out.instagram = String(row.mediaId);
  if (row?.fbId) out.facebook = String(row.fbId);
  if (row?.threadsId) out.threads = String(row.threadsId);
  return out;
}

const OPEN = new Set(['waiting', 'sending', 'sent']);
const own = d => OWN_KINDS.includes(d.kind);

/* The next id: c-<yyyymmdd>-<n>. */
function nextId(file, now) {
  const day = new Date(now).toISOString().slice(0, 10).replace(/-/g, '');
  const n = file.drafts.filter(d => String(d.id).startsWith(`c-${day}-`)).length + 1;
  let id = `c-${day}-${n}`;
  for (let k = n + 1; file.drafts.some(d => d.id === id); k++) id = `c-${day}-${k}`;
  return id;
}

/* Put a draft in the file for the owner to read.
 *
 *   kind, text
 *   row       the post's row in the ledger — the post must have gone out
 *   story     the story its facts come from; outlets, the newsrooms' names
 *   factsFrom { edition, post } of that story, when it is not the post's own
 *   heard     for a reply, the comment it answers (an entry of file.heard)
 *
 * Returns { file, draft } or { why: [...] }. The file passed in is not changed.
 */
export function propose(fileIn, { kind, text, row, story, outlets = [], factsFrom = null, heard = null, now = Date.now() } = {}) {
  const file = tidy(structuredClone(fileIn || empty()));
  const why = whyNotComment(text, { kind, story, outlets });
  if (!row?.post || !row?.edition) why.push('the post is not in the record of what went out');
  const targets = targetsOf(row);
  if (!Object.keys(targets).length) why.push('the post has no address on any platform');
  const posted = ms(row?.posted);
  const age = Number.isFinite(posted) ? now - posted : Infinity;
  const same = d => d.on?.edition === row?.edition && d.on?.post === row?.post && OPEN.has(d.status);
  if (kind === 'reply') {
    if (!heard?.id) why.push('a reply answers a comment, and none was named');
    else {
      if (heard.edition !== row?.edition || heard.post !== row?.post) why.push('that comment is under another post');
      if (file.drafts.some(d => d.replyTo?.heard === heard.id && OPEN.has(d.status))) why.push('that comment has an answer already');
      if (!targets[heard.platform]) why.push(`the post is not on ${SAY_PLATFORM[heard.platform] || heard.platform}`);
    }
  } else {
    const mine = file.drafts.filter(d => same(d) && own(d));
    if (mine.length >= OWN_PER_POST) why.push(`the post has ${mine.length} comments of the channel's own already; ${OWN_PER_POST} at most`);
    if (kind !== 'update' && mine.some(d => d.kind !== 'update')) why.push('the post has its first comment already; what comes after it is an update');
    if (kind === 'update') {
      if (!factsFrom || (factsFrom.edition === row?.edition && factsFrom.post === row?.post))
        why.push('an update is what happened since — its facts come from a later story');
      if (age > UPDATE_DAYS * DAY) why.push(`the post is more than ${UPDATE_DAYS} days old`);
    } else if (age > START_DAYS * DAY) why.push(`the post is more than ${START_DAYS} days old; a first comment this late looks odd`);
  }
  if (why.length) return { why: [...new Set(why)] };
  const draft = {
    id: nextId(file, now),
    kind,
    text: flat(text),
    on: { edition: row.edition, post: row.post, title: row.title || '' },
    targets: kind === 'reply' ? { [heard.platform]: targets[heard.platform] } : targets,
    ...(kind === 'reply' ? { replyTo: { heard: heard.id, platform: heard.platform, id: heard.commentId, text: heard.text } } : {}),
    ...(factsFrom ? { factsFrom } : {}),
    status: 'waiting',
    proposedAt: new Date(now).toISOString(),
  };
  file.drafts.push(draft);
  if (heard) {
    const h = file.heard.find(x => x.id === heard.id);
    if (h) h.answer = draft.id;
  }
  return { file, draft };
}

/* Drafts the owner has not taken in WAIT_HOURS are let go; a comment that
   would now be days late is worse than none. */
export function expire(fileIn, now = Date.now()) {
  const file = tidy(structuredClone(fileIn || empty()));
  for (const d of file.drafts)
    if (d.status === 'waiting' && now - ms(d.proposedAt) > WAIT_HOURS * HOUR) { d.status = 'lapsed'; d.endedAt = new Date(now).toISOString(); }
  return file;
}

export const waiting = file => tidy(file).drafts.filter(d => d.status === 'waiting');

/* The owner's `/comment c-…` — what it asks for. Pure: the issue's title in. */
export function asked(title) {
  const m = flat(title).match(/^\/(no)?comment\s+(c-\d{8}-\d+)\s*$/i);
  return m ? { id: m[2].toLowerCase(), send: !m[1] } : null;
}

/* Take the draft, so that it can never go out twice: two taps on the
   button open two issues, and the second finds it taken. */
export function claim(fileIn, id, { by = '', now = Date.now() } = {}) {
  const file = tidy(structuredClone(fileIn || empty()));
  const d = file.drafts.find(x => x.id === id);
  if (!d) return { file, go: false, why: `there is no comment ${id}` };
  if (d.status !== 'waiting') return { file, go: false, why: `comment ${id} is ${d.status}, not waiting` };
  d.status = 'sending';
  d.takenAt = new Date(now).toISOString();
  if (by) d.takenBy = by;
  return { file, go: true, draft: d };
}

/* The owner said no: the draft is let go and is not offered again. */
export function drop(fileIn, id, { now = Date.now() } = {}) {
  const file = tidy(structuredClone(fileIn || empty()));
  const d = file.drafts.find(x => x.id === id);
  if (!d) return { file, why: `there is no comment ${id}` };
  if (d.status !== 'waiting') return { file, why: `comment ${id} is ${d.status}` };
  d.status = 'dropped';
  d.endedAt = new Date(now).toISOString();
  return { file, why: null };
}

/* What came back from each platform, written down. A draft that went out
   anywhere is sent; one that went nowhere has failed and is not tried again
   by itself. Each platform's answer is kept, and nothing else of it. */
export function settle(fileIn, id, results = {}, { now = Date.now() } = {}) {
  const file = tidy(structuredClone(fileIn || empty()));
  const d = file.drafts.find(x => x.id === id);
  if (!d) return file;
  d.results = {};
  for (const [p, r] of Object.entries(results || {}))
    d.results[p] = r?.id ? { id: String(r.id) } : { error: flat(r?.error || 'no answer').slice(0, 300) };
  const went = Object.values(d.results).some(r => r.id);
  d.status = went ? 'sent' : 'failed';
  d[went ? 'sentAt' : 'endedAt'] = new Date(now).toISOString();
  return file;
}

/* The ids of comments the channel made: never heard as somebody else's. */
export function ownIds(file) {
  const ids = new Set();
  for (const d of tidy(file).drafts) for (const r of Object.values(d.results || {})) if (r?.id) ids.add(String(r.id));
  return ids;
}

/* A comment that gives somebody's private details: a form filled in, a telephone or an email address, a child's illness. On 2026-12-25 a mother in a
   refugee camp put her son's name and his health under a post about the UN, asking for help, and the words were copied into this file, which anybody can
   read. They are not copied now: that there is such a comment is said, and it is read where it was written. Pure. */
export const PRIVATE = 'Private details, so not copied here (a name, a number or somebody’s health). It may be a cry for help: read it where it was written.';
export function personal(text = '') {
  const t = flat(text);
  return /\b(?:beneficiary|(?:referral|application|registration|medical) form|case (?:no|number|id)|ration card|aadhaar|passport (?:no|number)|date of birth|(?:father|mother|husband)['’]?s name)\b|\b(?:name|age|dob)\s*:/i.test(t)
    || /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(t) || /(?:\+|\b)\d(?:[\s().-]?\d){8,}/.test(t)
    || (/\b(?:son|daughter|child|baby|infant|niece|nephew)\b/i.test(t) && /\b(?:disab|epilep|autis|mental health|intellectual|hiv|cancer|tumou?r|diagnos|surgery|operation|dialysis|transplant)/i.test(t));
}

/* What was read from the platforms, put in the file.
 *
 *   got   [{ platform, commentId, parent, mediaId, edition, post, title, text, at, ours }]
 *   trouble  { platform: why } — what could not be read, said in the app
 *
 * New comments are added, ones already kept are left as they were, the
 * channel's own are never kept, and the oldest go when there are too many.
 */
export function hear(fileIn, got = [], { trouble = {}, now = Date.now() } = {}) {
  const file = tidy(structuredClone(fileIn || empty()));
  const mine = ownIds(file);
  const have = new Set(file.heard.map(h => h.id));
  for (const g of got || []) {
    if (!g?.platform || !g?.commentId || g.ours || mine.has(String(g.commentId))) continue;
    const id = `${g.platform}:${g.commentId}`;
    if (have.has(id)) continue;
    const text = flat(g.text).slice(0, HEARD_MOST);
    if (!text) continue;
    have.add(id);
    file.heard.push({
      id, platform: g.platform, commentId: String(g.commentId), ...(g.parent ? { parent: String(g.parent) } : {}),
      edition: g.edition || null, post: g.post || null, title: flat(g.title).slice(0, 200),
      ...(personal(g.text) ? { text: PRIVATE, private: true } : { text }), at: g.at || new Date(now).toISOString(), heardAt: new Date(now).toISOString(),
    });
  }
  file.heard.sort((a, b) => (ms(a.at) || 0) - (ms(b.at) || 0));
  if (file.heard.length > KEEP_HEARD) file.heard = file.heard.slice(-KEEP_HEARD);
  file.trouble = Object.fromEntries(Object.entries(trouble || {}).filter(([, v]) => v).map(([k, v]) => [k, flat(v).slice(0, 300)]));
  file.readAt = new Date(now).toISOString();
  return file;
}

/* Comments from people that nobody has answered, newest first. */
export const unanswered = file => tidy(file).heard.filter(h => !h.answer && !h.passed).reverse();

/* Passed over: read, and nothing needs saying (a "👍", a "nice"). */
export function pass(fileIn, heardId) {
  const file = tidy(structuredClone(fileIn || empty()));
  const h = file.heard.find(x => x.id === heardId);
  if (h) h.passed = true;
  return file;
}

/* Posts whose comments are read: those out in the last READ_DAYS days, and
   only where the post has an address. */
export function toRead(ledgerRows = [], now = Date.now()) {
  return (ledgerRows || []).filter(r => r && Object.keys(targetsOf(r)).length && now - ms(r.posted) <= READ_DAYS * DAY);
}

/* A post that was taken down answers "Unsupported get request. Object with ID '…' does not exist, cannot be loaded due to missing
   permissions", and the last word of it was read as a key without leave: one Reel deleted on 29 December 2026 stopped the reading of every
   comment on Instagram for a day and a half, and the owner was told their key was at fault. Such a post is passed over. */
export const isGone = (message = '') => /Unsupported (?:get|post) request|Object with ID .{0,60}does not exist/i.test(String(message));

/* Why a platform would not do it, in words the owner can act on. Meta's
   own message is kept beside it, without any key in it. */
export function troubleWords(platform, message = '') {
  const m = flat(message);
  const perm = /permission|scope|not authori[sz]ed|\(#10\)|\(#200\)|OAuthException|does not have the capability|requires .*manage/i.test(m);
  const needs = { instagram: 'instagram_manage_comments', facebook: 'pages_manage_engagement and pages_read_user_content', threads: 'threads_read_replies and threads_manage_replies' }[platform];
  if (isGone(m)) return `${SAY_PLATFORM[platform] || platform}: the post is no longer there`;
  if (perm && needs) return `${SAY_PLATFORM[platform]}: the key was not given leave to read or answer comments — it needs ${needs}`;
  return `${SAY_PLATFORM[platform] || platform}: ${m || 'no answer'}`.slice(0, 300);
}

/* Meta's message, with any key taken out of it. */
export function redact(s, ...tokens) {
  let out = String(s == null ? '' : s).replace(/access_token=[^&\s"']+/gi, 'access_token=***');
  for (const t of tokens) if (t && t.length >= 8) out = out.split(t).join('***');
  return out;
}

export { storyText };


/* Which keys are tried for a platform's comments, in order. Instagram's are read with the owner's newer key first (it has
   instagram_manage_comments; the one that posts has not), then with the one that posts. Pure. */
export const keysFor = (platform, k = {}) => (platform === 'instagram' ? [k.page, k.ig] : platform === 'facebook' ? [k.page, k.fb || k.ig] : [k.th]).filter(Boolean);
