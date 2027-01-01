/* Auto-post: Reels that go out by themselves, at the hours the owner chose.
 *
 * The owner, 2026-12-23: "can you start posting by yourself", and to what that
 * would be, "Build auto-post switch". What they were told it would be is what
 * it is, and nothing here may be loosened without their word:
 *
 *   · They turn it on, and can turn it off at any time. The hours are theirs.
 *   · By itself goes only a Reel that was looked at, and that whoever looked at
 *     it said may go alone (motion.mjs --checked --alone).
 *   · Deaths, crimes, arrests, politics and anything that accuses someone wait
 *     for the owner's tap, always (`waitsFor`): the words of the story decide
 *     that, and nobody can mark such a one as free to go.
 *   · The owner is told before each one, with time to stop it: closing that
 *     message stops it.
 *   · If one does not go out, auto-post turns itself off.
 *
 * On and off are an issue the owner opens, "/auto on" and "/auto off", as an
 * approval is: authorship is the gate. data/auto.json is what the switch was
 * last set to, what went at each hour, and why it stopped if it did. The job
 * that posts reads the owner's own issue again; the file alone posts nothing.
 *
 * Pure, and loaded by the app too, so the screen and the job that posts cannot
 * disagree about what goes next.
 */
const MIN = 60000, HOUR = 60 * MIN, IST = 330 * MIN, DAY = 24 * HOUR;
const ms = t => (t instanceof Date ? t.getTime() : typeof t === 'number' ? t : new Date(t).getTime());

/* The hours the app offers, India's. Any hour or half hour may be written. */
export const OFFERED = ['07:00', '09:00', '13:00', '15:00', '17:00', '19:00', '21:00'];   // 3 pm: "yes add 3 pm to the posting times" (the owner, 30 December 2026)
export const MOST_HOURS = 6;          // a day
export const MOST_EACH = 3;           // Reels at each
export const MOST_A_DAY = 12;
/* The owner is told this long before, at least, and has it to stop the post. */
export const NOTICE_MINUTES = 20;
/* The clock ticks every half hour (lib/clock.mjs): an hour is taken up at the tick before it. */
export const AHEAD_MINUTES = 35;
/* A tick that was missed is made up for this long after the hour, and then the hour is let go. */
export const LATE_MINUTES = 30;
/* A Reel looked at longer ago than this is not today's news any more. */
export const FRESH_HOURS = 20;
/* Two in the same hour, this far apart (lib/timing.mjs, GAP_MINUTES). */
export const APART_MINUTES = 5;

/* ── the owner's words ─────────────────────────────────────────── */

const isAsk = title => /^\s*\/auto\b/i.test(String(title || ''));

/* "/auto on" with "hours: 07:00, 19:00" and "each: 2" under it, or "/auto off". */
export function parseAsk(title, body = '') {
  const t = String(title || '').trim().toLowerCase();
  if (!isAsk(t)) return { error: 'this does not begin with /auto' };
  const word = t.replace(/^\/auto\s*/, '').split(/\s+/)[0] || '';
  if (word === 'off' || word === 'stop') return { on: false };
  if (word !== 'on') return { error: 'say /auto on or /auto off' };
  const said = name => (new RegExp(`^\\s*${name}\\s*:\\s*(.+)$`, 'im').exec(String(body || '')) || [])[1] || '';
  const hours = [...new Set(said('hours').split(/[\s,]+/).filter(Boolean))];
  const bad = hours.filter(h => !/^([01]\d|2[0-3]):(00|30)$/.test(h));
  if (!hours.length) return { error: 'it says no hour to post at' };
  if (bad.length) return { error: `${bad.join(', ')} is not an hour that can be read` };
  if (hours.length > MOST_HOURS) return { error: `that is ${hours.length} hours a day, and ${MOST_HOURS} is the most: take one off` };
  const each = said('each') === '' ? 1 : Number(said('each').trim());
  if (!Number.isInteger(each) || each < 1 || each > MOST_EACH) return { error: `how many at each hour is a number from 1 to ${MOST_EACH}` };
  if (each * hours.length > MOST_A_DAY) return { error: `that is ${each * hours.length} a day, and ${MOST_A_DAY} is the most` };
  return { on: true, hours: hours.sort(), each };
}

/* What the owner last said, of the issues they opened. Only theirs count, and the newest wins: an off after an on is off. */
export function standing(issues, owner) {
  const theirs = (issues || []).filter(i => i && isAsk(i.title) && owner && i.user === owner && !parseAsk(i.title, i.body).error)
    .sort((a, b) => ms(b.at) - ms(a.at) || b.number - a.number);
  if (!theirs.length) return { on: false, issue: null };
  return { ...parseAsk(theirs[0].title, theirs[0].body), issue: theirs[0].number };
}

export const EMPTY = { on: false, hours: [], each: 1, issue: null, since: null, stopped: null, slots: [] };
/* The switch set to what was asked. Turned on again, it is no longer stopped. */
export function setTo(state, ask, { issue = null, now = Date.now() } = {}) {
  const was = { ...EMPTY, ...(state || {}) }, since = new Date(ms(now)).toISOString();
  return ask.on ? { ...was, on: true, hours: ask.hours, each: ask.each, issue, since, stopped: null }
    : { ...was, on: false, issue, since, stopped: null };
}
/* One did not go out: nothing more goes by itself until the owner turns it on again. */
export const stopFor = (state, why, now = Date.now()) =>
  state?.stopped ? state : ({ ...EMPTY, ...(state || {}), on: false, stopped: { at: new Date(ms(now)).toISOString(), why: String(why || 'a post did not go out').slice(0, 300) } });

/* ── the hour ──────────────────────────────────────────────────── */

const midnight = now => Math.floor((ms(now) + IST) / DAY) * DAY - IST;
const atOf = (day, h) => day + (Number(h.slice(0, 2)) * 60 + Number(h.slice(3))) * MIN;

/* Every hour of the switch near `now`: yesterday's last to tomorrow's first. */
const hoursNear = (state, now) => [-1, 0, 1].flatMap(d => (state?.hours || []).map(h => atOf(midnight(now) + d * DAY, h))).sort((a, b) => a - b);

/* The next hour anything goes at, for the screen; `open`, the next one nothing has been chosen for yet. */
export const nextHour = (state, now = Date.now(), { open = false } = {}) => {
  const took = new Set(open ? (state?.slots || []).map(s => ms(s.at)) : []);
  return state?.on ? hoursNear(state, now).find(t => t > ms(now) - 60000 && !took.has(t)) ?? null : null;
};

/* The hour to take up now: at most AHEAD_MINUTES off, or LATE_MINUTES gone, and not taken up before. */
export function hourDue(state, now = Date.now()) {
  if (!state?.on) return null;
  const done = new Set((state.slots || []).map(s => ms(s.at)));
  const t = hoursNear(state, now).find(x => x - ms(now) <= AHEAD_MINUTES * MIN && ms(now) - x <= LATE_MINUTES * MIN && !done.has(x));
  return t == null ? null : new Date(t).toISOString();
}

/* ── which ─────────────────────────────────────────────────────── */

/* What waits for the owner's tap, and what it is about. Wide on purpose: a
   story kept back wrongly costs a tap, one let go wrongly is on the page. */
const WAITS = [
  ['a death or somebody hurt', /\b(?:kill(?:s|ed|ing|ings)?|dead|deaths?|deadly|die[sd]?|dying|fatal(?:ly|ity|ities)?|bodies|(?:his|her|dead|the) body(?= (?:was|of a|of the|has|had))|corpses?|funeral|mourn\w*|suicide|drown\w*|injur\w*|wound\w*|hurt(?:s|ing)?|casualt\w*|toll|victims?|survivors?|missing|stampede|crash(?:es|ed)?|collapsed?|massacre)\b/i],
  ['a crime, the police or a court', /\b(?:crim(?:e|es|inal|inals)|murder\w*|rap(?:e|es|ed|ist)|assault\w*|molest\w*|harass\w*|abus(?:e|ed|es|ive|ing)|stab\w*|shooting|gunm[ae]n|gang\w*|theft|thie(?:f|ves)|st(?:ole|olen|eal\w*)|robb\w*|fraud\w*|scam\w*|cheat\w*|brib\w*|corrupt\w*|smuggl\w*|drugs?|narcotic\w*|police|arrest\w*|detain\w*|custody|jail\w*|prison\w*|bail|courts?|judges?|verdict|trial|sentenced|convict\w*|guilty|lawsuit|sued?|suing|charg(?:ed|es) (?:with|over|against)|kidnap\w*|abduct\w*|hostages?|extort\w*|underworld|gangster|terror\w*|bomb\w*|explosi\w*|hijack\w*)\b/i, /\b(?:FIR|CBI|NIA|ED)\b/],
  ['somebody accused', /\b(?:accus\w*|alleg\w*|suspect(?:s|ed)?|blam(?:e|ed|es|ing)|probes? (?:into|of|by|finds?|points?)|probed|investigat\w*|scandal|misconduct|negligen\w*|den(?:y|ies|ied)|doping|banned|leak(?:s|ed)?|cover-?up|whistle-?blower)\b/i],
  ['politics', /\b(?:minister\w*|politic\w*|part(?:y|ies)|BJP|election\w*|vot(?:e|es|ed|er|ers|ing)|polls?|polling|legislative assembly|senat\w*|lawmakers?|opposition|Modi|Gandhi|Kejriwal|Trump|Putin|Zelensk\w*|Netanyahu|president\w*|sanction\w*|tariffs?|protest\w*|strikes?(?! rate)|rall(?:y|ies)|activists?|dissident\w*)\b/i, /\b(?:Congress|AAP|TMC|DMK|M[PL]As?|MPs?|Shah|Xi)\b/],
  ['war', /\b(?:wars?|warplanes?|milit(?:ary|ant|ants|ia|ias)|arm(?:y|ies)|troops|soldiers?|missiles?|air ?strikes?|ceasefire|truce|invad\w*|invasion|border|(?<!bowling |pace |spin |heart )attack\w*|rebels?|insurgen\w*|refugees?|occupied|weapons?)\b/i],
  ['faith or caste', /\b(?:temples?|mosques?|church(?:es)?|gurdwaras?|shrines?|hindus?|muslims?|christians?|sikhs?|dalits?|adivasis?|caste|communal|religio\w*|blasphem\w*|conversion)\b/i],
  ['a child', /\b(?:child(?:ren)?|minors?|toddlers?|bab(?:y|ies)|infants?|teenage\w*|schoolgirls?|schoolboys?)\b/i],
];
/* Words that may be nothing — where a thing was said — and may be politics: whoever looks at it is told, and decides. */
const MIND = /\b(?:governments?|parliament\w*|Lok Sabha|Rajya Sabha|assembly|ministry|bill|law|ban|union|minorit\w*|health|disease|outbreak|hospital\w*)\b/gi;
export const toMind = (story, post = null) => [...new Set((wordsOf(story, post).match(MIND) || []).map(x => x.toLowerCase()))];
/* Everything a viewer hears or reads of a story. */
export const wordsOf = (story, post = null) => [story?.headline, story?.display, story?.coverLine, story?.hook, story?.ours, story?.ask, story?.send, post?.motion?.narration, post?.motion?.headline, post?.motion?.hook,
  ...(Array.isArray(story?.told) ? story.told : [])].filter(x => typeof x === 'string' && x).join(' . ');
/* Why it waits for a tap, each with the word that says so; empty when it may go by itself. */
/* A Reel drawn from end to end (lib/scenes.mjs, whyNotPlate) is a new kind of post on the owner's page: each waits for their tap until
   they have seen the kind and said that it may go by itself. Changed only on their word: "Also i want you to start posting by yourself"
   (the owner, 2026-12-25, with four of the kind out by their own taps). The words below still make one wait, drawn or not. */
export const DRAWN_ALONE = true;
export function waitsFor(story, post = null, drawnAlone = DRAWN_ALONE) {
  const text = wordsOf(story, post);
  if (!text.trim()) return [{ what: 'a story with no words', word: '' }];
  if (!drawnAlone && (post?.motion?.plate || (post?.motion ? null : story?.plate))) return [{ what: 'a Reel drawn from end to end, a kind the owner has not yet let go by itself', word: '' }];
  return WAITS.map(([what, any, exact]) => ({ what, word: (any.exec(text) || (exact && exact.exec(text)) || [])[0] || '' })).filter(x => x.word);
}

/* World politics and rulings of courts abroad go by themselves ("automate everything you can do as you please … i want a lot of followers and views", the
   owner, 30 December 2026, to "May world politics Reels go out by themselves?"): of the Reels people stayed with, the big stories had a middle of 453 views
   and the light ones 130. Only that: a death, a crime, somebody accused, war, faith or a child in it still waits, and so does anything with India or
   Pakistan in it, and any word "strike", which is as often bombs as it is workers. And it was looked at within LOOKED_HOURS of its hour: such a
   story is overtaken in an afternoon (the prisoner exchange of the same day, in three hours). */
const HOME = /\b(?:India\w*|Bharat|Delhi|Kashmir\w*|Pakistan\w*|BJP|Modi|Gandhi|Kejriwal|Lok Sabha|Rajya Sabha)\b/i, STRIKES = /\bstrikes?\b/i, RULING = /^(?:courts?|judges?|verdict|lawsuit|sued?|suing)$/i;
export const LOOKED_HOURS = 3;
export function tapFor(story, post = null) {
  const why = waitsFor(story, post), text = wordsOf(story, post);
  if (!why.length || story?.section !== 'world' || HOME.test(text) || STRIKES.test(text)) return why;
  const ruling = (text.match(new RegExp(WAITS[1][1].source, 'gi')) || []).every(w => RULING.test(w));
  return why.filter(w => w.what !== 'politics' && !(w.what === WAITS[1][0] && ruling));
}
/* One of those: a big story that goes by itself, and only when it was looked at lately. */
/* (A New Year's party is nobody's politics: Los Angeles calling one off for rain went before Taiwan's answer to Trump, 31 December 2026. The word itself still
   makes a story of India's wait, as it always has.) */
const FESTIVE = /\b(?:New Year(?:['’]s)?(?: Eve)?|Christmas|birthday|wedding|street|beach)\s+part(?:y|ies)\b/i;
export const isBig = (story, post = null) => { const why = waitsFor(story, post); if (!why.length || tapFor(story, post).length) return false;
  return !why.every(w => w.what === 'politics') || !FESTIVE.test(wordsOf(story, post)) || waitsFor({ headline: wordsOf(story, post).replace(/\bpart(?:y|ies)\b/gi, ' ') }).length > 0; };
const lookedAt = (checked, at, hours) => ms(at) - ms(checked || 0) <= hours * HOUR;

/* Is the film the story as it is told now? One told again — it had moved on — has a Reel that says the old thing until it is made again.
   Its opening line is asked too: "For 45 years, nobody …" was put right to "since 1979" with not a word of the telling changed, and the
   film that still said 45 could have been passed, or tapped (2026-12-26). Of 76 Reels of four days, it finds the three told again that hour. */
export const asTold = (story, post) => { const said = String(post?.motion?.narration || ''); return !!said && [story?.hook, ...(story?.told || [])].filter(Boolean).every(x => said.includes(x)); };

/* May this one go by itself at `at`? `ready` is a Reel of lib/board.mjs's shelf: looked at, not out, not lined up,
   not withdrawn, its story not told by another Reel. */
export const freeToGo = (r, at = Date.now()) => !!r && r.kind === 'reel' && !!r.alone && !r.again && !r.waits && !r.old
  && !(r.big && !lookedAt(r.checked, at, LOOKED_HOURS))
  && ms(at) - ms(r.made || 0) < FRESH_HOURS * HOUR && ms(at) >= ms(r.made || 0) && !(r.by && ms(at) > ms(r.by));
/* Is a big story among those that may go by themselves? On 1 January 2027 none of the seven ready for the evening was: a blind eel, a tornado, an eclipse,
   the hottest year. Of 45 Reels people had stayed with, a big story had been shown to 454 in the middle and a light one to 130: a light one stops at the
   first people it is shown to, however long they stay. So before each hour it is said when none is ready, while there is time to tell one. */
export const noneBig = (ready, at = Date.now()) => !(ready || []).some(r => r.big && freeToGo(r, at));
/* "17:00" as India's next five o'clock: when a Reel is no use any more (motion.mjs --by). */
export const nextAt = (h, now = Date.now()) => { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || ''))) return null; const t = atOf(midnight(now), h); return new Date(t > ms(now) ? t : t + DAY).toISOString(); };

/* What goes at `at`: one that is no use after a certain time (story.goBy: tonight's Moon, before it rises) before any
   other, then the newest first, a second from another desk where there is one, and fewer by what the owner has
   already lined up for that hour themselves (`lined`, times). One picked before never is again (`state`): the owner
   stopped it, or it did not go out and may be on Instagram all the same. */
/* …and no more than TWELVE_A_DAY in one of India's days, those the owner sent themselves counted with them: "Yes, 12 best a day" (the owner,
   29 December 2026, to "Shall I cut down to the 12 best Reels a day?"; 25 to 32 had gone out). Their own taps are never held back. Of the
   twelve half at least are India's, so while fewer have been, India's newest goes first. `out`: { at, section } of the Reels out or lined up. */
export const TWELVE_A_DAY = 12;
export function choose({ ready = [], at, each = 1, lined = [], state = null, out: gone = [] }) {
  const t = ms(at), theirs = lined.filter(x => ms(x) >= t - 5 * MIN && ms(x) < t + 30 * MIN).length;
  const day = midnight(t), today = gone.filter(g => ms(g.at) >= day && ms(g.at) < day + DAY);
  const want = Math.max(0, Math.min(each - theirs, TWELVE_A_DAY - today.length)), before = new Set((state?.slots || []).flatMap(x => x.picks || []).map(p => p.edition + '|' + p.post)),
    free = ready.filter(r => freeToGo(r, t) && !before.has(r.edition + '|' + r.id)).sort((a, b) => (a.by ? ms(a.by) : Infinity) - (b.by ? ms(b.by) : Infinity) || 0), out = [];
  const home = () => today.concat(out).filter(x => x.section === 'india').length * 2 < today.length + out.length + 1;
  /* "I think we need to stick to international news more" (the owner, 30 December 2026): where India's has gone first, or has none, the
     next place is the world's where one is ready; sport and the rest fill a place only where neither has one. */
  const desk = s => { const is = r => !r.by && r.section === s && !out.some(o => o.section === s), big = free.findIndex(r => is(r) && r.big); return big >= 0 ? big : free.findIndex(is); };   // a big story before a light one
  while (out.length < want && free.length) {
    const india = !free[0].by && home() ? desk('india') : -1, world = india < 0 && !free[0].by ? desk('world') : -1;
    const i = india >= 0 ? india : world >= 0 ? world : free.findIndex(r => !out.some(o => o.section === r.section));
    out.push(free.splice(i < 0 ? 0 : i, 1)[0]);
  }
  return out;
}

/* The hour taken up, written before anything else is done: a second run finds it there and does nothing. */
export function takeUp(state, { hour, picks, now = Date.now() }) {
  const first = Math.max(ms(hour), ms(now) + NOTICE_MINUTES * MIN);
  const turns = picks.map((r, i) => ({ n: i + 1, edition: r.edition, post: r.id, at: new Date(Math.ceil((first + i * APART_MINUTES * MIN) / MIN) * MIN).toISOString(), head: r.head || r.story || '' }));
  const slot = { at: new Date(ms(hour)).toISOString(), taken: new Date(ms(now)).toISOString(), picks: turns.map(({ edition, post, at }) => ({ edition, post, at })) };
  return { state: { ...state, slots: [...(state.slots || []), slot].sort((a, b) => ms(a.at) - ms(b.at)).slice(-60) }, turns };
}

/* The minute before it is sent: does it still go? `notice` is the message the owner had. One for "by 21:00" chosen for
   nine o'clock is sent as nine o'clock strikes, and five minutes on when it is the second: it was refused, two seconds
   late, for being after nine (Rizvi's seventeen sixes, 2026-12-24). The hour it was chosen for is in time. */
export const IN_TIME = 20 * MIN;
export function stillGoes({ state, said, notice, owner, story, post, now = Date.now() }) {
  if (!said?.on) return { go: false, why: 'auto-post was turned off' };
  if (!state?.on || state.stopped) return { go: false, why: state?.stopped ? `auto-post stopped: ${state.stopped.why}` : 'auto-post is off' };
  if (!notice || notice.state !== 'open') return { go: false, why: 'you stopped it' };
  if ((notice.comments || []).some(c => c.user === owner && /^\s*\/?(?:stop|no|don'?t|cancel)\b/i.test(c.body || ''))) return { go: false, why: 'you stopped it' };
  if (!story || !post) return { go: false, why: 'it is not in the list any more' };
  if (story.withdrawn) return { go: false, why: 'its story was taken back' };
  if (story.goBy && ms(now) > ms(story.goBy) + IN_TIME) return { go: false, why: `it was only for before ${sayTime(story.goBy)}` };
  if (!post.checked || !post.alone) return { go: false, why: 'it was made again, or is to wait for your tap' };
  if (!asTold(story, post)) return { go: false, why: 'its story has moved on, and it is being made again' };
  const waits = tapFor(story, post);
  if (!waits.length && isBig(story, post) && !lookedAt(post.checked, now, LOOKED_HOURS + 1)) return { go: false, why: `it is world politics, and was not looked at in the last ${LOOKED_HOURS} hours` };
  if (waits.length) return { go: false, why: `it is about ${waits[0].what} (“${waits[0].word}”), and those wait for your tap` };
  return { go: true };
}

/* ── in words ──────────────────────────────────────────────────── */

const clock = (t, zone) => new Date(ms(t)).toLocaleTimeString('en-GB', { timeZone: zone, hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase().replace(/\s+/g, ' ').replace(/^0:/, '12:');
export const sayTime = t => `${clock(t, 'Asia/Kolkata')} India (${clock(t, 'Europe/London')} UK)`;
export const sayHours = hours => (hours || []).map(h => clock(atOf(0 - IST, h), 'Asia/Kolkata').replace(':00', '')).join(', ').replace(/, ([^,]*)$/, ' and $1');
/* The message before each one: its title, and what is under it. */
export function noticeOf(turn, { repo = '', file = '' } = {}) {
  const plain = String(turn.head).replace(/[`<>@#[\]()*_|\\]/g, ' ').replace(/\s+/g, ' ').trim();
  return { title: `Going out at ${clock(turn.at, 'Asia/Kolkata')} India: ${plain}`.slice(0, 200),
    body: [`**${plain}**`, `This Reel goes out by itself at **${sayTime(turn.at)}**, on Instagram and Threads, and on Facebook if it is one of the first six there since 1:30 pm India.`,
      '**To stop it: close this message** (the button at the bottom). Nothing else to do if you are happy with it.',
      file && repo ? `Watch it first: https://raw.githubusercontent.com/${repo}/main/${file}` : '',
      `Auto-post is on. To turn it off, open the app, Reels, Auto-post.`].filter(Boolean).join('\n\n') };
}
