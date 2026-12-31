#!/usr/bin/env node
/* Our own telling of a story, for the voice of its Reel.
 *
 *   node automation/told.mjs --edition <id> --post india-3 --say "First sentence. Second sentence. …"
 *   node automation/told.mjs --edition <id> --post india-3 --clear
 *   … --hook "One short sentence."   said first, alone on the screen; one like the openings people left is refused (lib/ours.mjs, weakOpening), or one that names no place and nobody (lib/named.mjs), or kept with --strange "why"
 *   … --ask "Would you have turned the plane around?"   the question its Reel ends on, and its caption
 *   … --send "someone going to Kashmir"   whom its last page and its caption ask for it to be sent to
 *   … --news 5 --matters 4   which of its sentences is the news, and which says why it matters (or answers the
 *        hook): wanted with every telling (lib/ours.mjs, whyNotWhole; the owner, 2026-12-22: "we need the story to be complete")
 *   … --fact "The old record was 39 balls." --from "https://…,https://…"   a fact its reports leave out, looked up on
 *        two newsrooms' pages: the telling may use it. The full reports, where kept (reports.mjs), may be used as they are
 *   … --cover "Bus ploughs into Delhi traffic"   the few words on the Reel's cover (lib/covers.mjs); alone or with --say
 *
 * The owner, 2026-12-20: "i want the story to have a narrative style". A
 * Reel's voice told our line and then the newsrooms' lines one after
 * another, which is a list read out. This is the story told as a reporter
 * tells it, written when the story is read: what happened, then who and how,
 * then what is known now and what comes next — two to six sentences, held
 * to what the newsrooms reported (lib/ours.mjs, whyNotTold). It is set as
 * story.told; the Moving Reels job sees the telling change and makes the
 * Reel again (lib/motion.mjs, stale). A post that has gone out, or is
 * approved and lined up, is not changed. Whoever runs it commits and pushes.
 */
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { load, saveInPlace, validate } from './lib/edition.mjs';
import { find, whyNot, stamp } from './lib/revise.mjs';
import { namesOne, UNNAMED } from './lib/named.mjs';
import { whyNotTold, whyNotCover, whyNotOpening, weakOpening, whyNotAsk, whyNotSend, whyNotWhole, whyNotLooked, lettersIn, toLookUp, storyText } from './lib/ours.mjs';
import { reportFor } from './reports.mjs';
import { movingIdOf } from './lib/motion.mjs';
import { fiveIdOf } from './lib/explain.mjs';
import { questionFor, theRest } from './caption.mjs';
import { readJson } from './lib/store.mjs';
import { scriptShort, saidShort } from './lib/better.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = name => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : null; };
const has = name => process.argv.includes(`--${name}`);

// Sentences as written: split after a full stop that ends a sentence, not after "Mr." or "U.S.".
export const sentencesOf = text => String(text || '').replace(/\s+/g, ' ').trim()
  .split(/(?<![A-Z]\.[A-Z]\.)(?<!\b(?:Mr|Mrs|Ms|Dr|St|No|Mt|Jr|Sr)\.)(?<!(?:^|\s)[A-Z]\.)(?<=[^\s.][.])\s+(?=[A-Z0-9“"'‘])/).map(s => s.trim()).filter(Boolean);

async function main() {
  const id = arg('edition'), postId = arg('post'), say = arg('say'), cover = arg('cover'), hook = arg('hook'), ask = arg('ask'), send = arg('send'), clear = has('clear');
  const fact = arg('fact'), from = String(arg('from') || '').split(',').map(x => x.trim()).filter(Boolean), num = x => (x == null ? null : Number(x)), news = num(arg('news')), matters = num(arg('matters'));
  if (!id || !postId || (!say && !cover && !hook && !ask && !send && !clear && !fact && news == null)) throw new Error('usage: told.mjs --edition <id> --post <id> (--say "…" --news 3 --matters 4 --hook "…" --cover "…" --ask "…" | --clear)');
  const edition = await load(ROOT, id);
  const held = (await readJson(join(ROOT, 'data/held.json'), { held: [] })).held || [];
  const posted = (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];
  /* Its cards approved and lined up: they go out as they were at that commit, whatever is told here, so the
     Reel may still be told better — and the story is not stamped as changed, which would hold the cards back
     (lib/plan.mjs, revised). Not when the Reel itself is lined up. */
  const lined = pid => held.some(e => e?.edition === id && (e.posts || []).some(p => p.id === pid));
  const reelOnly = lined(postId);
  if ([movingIdOf(postId), fiveIdOf(postId)].some(lined)) throw new Error(`the Reel of ${postId} is approved and lined up to go out as it is — stop it first`);
  const no = whyNot(edition, postId, { held: reelOnly ? [] : held, posted });
  if (no) throw new Error(no);
  const { story } = find(edition, postId);
  if (fact) {
    const why = whyNotLooked(fact, from);
    if (why.length) throw new Error(`the fact is not kept with ${postId}: ${why.join('; ')}`);
    story.looked = [...(story.looked || []).filter(l => l.say !== fact.trim()), { say: fact.trim(), from }];
    console.log(`${postId}: kept with it, “${fact.trim()}”`);
  }
  // What the newsrooms' whole articles say may be told too, not only the lines the cards had room for.
  const read = (await reportFor(id, postId))?.paragraphs || [], known = { ...story, read };
  // A fact alone may come first: our line was refused for a figure not in the reports, and the fact that has it for the want of our line (2026-12-31).
  if (!story.ours && (say || cover || hook || ask || send || clear || news != null)) throw new Error(`${postId} has no line of ours yet: write it first (ours.mjs)`);
  /* Everything wrong with what was written is said at once: a telling that was refused for its cover, then its
     opening, then its question, then two sentences beginning alike took five goes to set (2026-12-29). Nothing is
     kept unless all of it is right. */
  const refused = [];
  if (cover) {
    const why = whyNotCover(cover, known);
    if (why.length) refused.push(`the cover line is not set on ${postId}: ${why.join('; ')}`);
    else story.coverLine = cover.replace(/\s+/g, ' ').trim();
  }
  if (hook) {
    const why = whyNotOpening(hook, known), weak = [...weakOpening(hook), ...(namesOne(hook, storyText(known)) ? [] : [UNNAMED])], strange = arg('strange');
    if (why.length) refused.push(`the hook is not set on ${postId}: ${why.join('; ')}`);
    if (weak.length && !strange) refused.push(`the hook is not set on ${postId}: people leave openings like it. ${weak.join('; ')}. One thing happening that can be seen, 9 to 11 words; or --strange "why this one is different"`);
    if (weak.length && strange) console.log(`🟠 ${postId}: a weaker kind of opening, kept because: ${strange}`);
    story.hook = hook.replace(/\s+/g, ' ').trim();
  }
  if (ask) {
    const why = whyNotAsk(ask, known);
    if (!questionFor(story.display || story.headline, theRest(story))) why.unshift('people were hurt in this story, or worse: nothing is asked under it');
    if (why.length) refused.push(`the question is not set on ${postId}: ${why.join('; ')}`);
    else story.ask = ask.replace(/\s+/g, ' ').trim();
  }
  if (send) {
    const why = whyNotSend(send, known);
    if (why.length) refused.push(`whom to send it to is not set on ${postId}: ${why.join('; ')}`);
    else story.send = send.replace(/\s+/g, ' ').trim();
  }
  if (clear) { delete story.send; delete story.told; delete story.coverLine; delete story.hook; delete story.ask; delete story.whole; }
  else if (say) {
    const told = sentencesOf(say);
    const why = [...whyNotTold(told, known), ...whyNotWhole(news, matters, told)];
    if (why.length) refused.push(`the telling is not set on ${postId}: ${why.join('; ')}`);
    else { story.told = told; story.toldAt = new Date().toISOString(); }
  } else if (news != null || matters != null) {
    const why = whyNotWhole(news, matters, story.told || []);
    if (why.length) refused.push(`not set on ${postId}: ${why.join('; ')}`);
  }
  if (refused.length) throw new Error(refused.length > 1 ? `nothing is kept — ${refused.length} things to put right:\n  ${refused.join('\n  ')}` : refused[0]);
  if (news != null && matters != null && !clear) story.whole = { news: story.told[news - 1], matters: story.told[matters - 1] };
  if (!reelOnly) stamp(edition, story);
  await saveInPlace(ROOT, edition);
  const wrong = validate(await load(ROOT, id));
  if (wrong.length) throw new Error(`the edition is not fit to offer after the change: ${wrong.join('; ')}`);
  if (cover) console.log(`${postId}: on its cover, “${story.coverLine}”`);
  if (hook) console.log(`${postId}: opens on “${story.hook}”`);
  if (ask) console.log(`${postId}: ends on “${story.ask}”`);
  if (send) console.log(`${postId}: asks for it to be sent to ${story.send}`);
  if (story.told && !story.send) console.log(`${postId}: 🟠 it asks to be sent to “a friend”: say to whom, with --send "someone …"`);
  const flat = toLookUp([hook, say, cover].filter(Boolean).join(' '));
  if (flat.length) console.log(`${postId}: CHECK outside its reports — ${flat.join(', ')}`);
  const letters = lettersIn([hook, say].filter(Boolean).join(' '));
  if (letters.length) console.log(`${postId}: does it say what these are? ${letters.join(', ')}`);
  if (story.whole && news != null) console.log(`${postId}: the news — “${story.whole.news}”\n${postId}: why it matters — “${story.whole.matters}”`);
  // Two Reels in one evening ended on the question any story could end on (2026-12-24): one of its own is asked for while it is being told.
  if (story.told && !story.ask && questionFor(story.display || story.headline, theRest(story))) console.log(`${postId}: 🟠 no question of its own, so it ends on “${questionFor(story.display || story.headline, theRest(story))}”: give it one with --ask "…"`);
  if (say || clear) console.log(clear ? `${postId}: our telling is taken off` : `${postId}: ${story.told.length} sentences, ${story.told.join(' ').split(/\s+/).length} words`);
  if (say) for (const l of saidShort(scriptShort(story.hook, story.told, story.display || story.headline))) console.log(l);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(err => { console.error(`told: ${err.message}`); process.exit(1); });
