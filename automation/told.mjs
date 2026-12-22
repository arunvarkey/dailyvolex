#!/usr/bin/env node
/* Our own telling of a story, for the voice of its Reel.
 *
 *   node automation/told.mjs --edition <id> --post india-3 --say "First sentence. Second sentence. …"
 *   node automation/told.mjs --edition <id> --post india-3 --clear
 *   … --hook "One short sentence."   said first, alone on the screen
 *   … --ask "Would you have turned the plane around?"   the question its Reel ends on, and its caption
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
import { whyNotTold, whyNotCover, whyNotOpening, whyNotAsk } from './lib/ours.mjs';
import { questionFor, theRest } from './caption.mjs';
import { readJson } from './lib/store.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = name => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : null; };
const has = name => process.argv.includes(`--${name}`);

// Sentences as written: split after a full stop that ends a sentence, not after "Mr." or "U.S.".
export const sentencesOf = text => String(text || '').replace(/\s+/g, ' ').trim()
  .split(/(?<![A-Z]\.[A-Z]\.)(?<!\b(?:Mr|Mrs|Ms|Dr|St|No|Mt|Jr|Sr)\.)(?<!(?:^|\s)[A-Z]\.)(?<=[^\s.][.])\s+(?=[A-Z0-9“"'‘])/).map(s => s.trim()).filter(Boolean);

async function main() {
  const id = arg('edition'), postId = arg('post'), say = arg('say'), cover = arg('cover'), hook = arg('hook'), ask = arg('ask'), clear = has('clear');
  if (!id || !postId || (!say && !cover && !hook && !ask && !clear)) throw new Error('usage: told.mjs --edition <id> --post <id> (--say "…" --hook "…" --cover "…" --ask "…" | --clear)');
  const edition = await load(ROOT, id);
  const held = (await readJson(join(ROOT, 'data/held.json'), { held: [] })).held || [];
  const posted = (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];
  const no = whyNot(edition, postId, { held, posted });
  if (no) throw new Error(no);
  const { story } = find(edition, postId);
  if (!story.ours) throw new Error(`${postId} has no line of ours yet: write it first (ours.mjs)`);
  if (cover) {
    const why = whyNotCover(cover, story);
    if (why.length) throw new Error(`the cover line is not set on ${postId}: ${why.join('; ')}`);
    story.coverLine = cover.replace(/\s+/g, ' ').trim();
  }
  if (hook) {
    const why = whyNotOpening(hook, story);
    if (why.length) throw new Error(`the hook is not set on ${postId}: ${why.join('; ')}`);
    story.hook = hook.replace(/\s+/g, ' ').trim();
  }
  if (ask) {
    const why = whyNotAsk(ask, story);
    if (!questionFor(story.display || story.headline, theRest(story))) why.unshift('people were hurt in this story, or worse: nothing is asked under it');
    if (why.length) throw new Error(`the question is not set on ${postId}: ${why.join('; ')}`);
    story.ask = ask.replace(/\s+/g, ' ').trim();
  }
  if (clear) { delete story.told; delete story.coverLine; delete story.hook; delete story.ask; }
  else if (say) {
    const told = sentencesOf(say);
    const why = whyNotTold(told, story);
    if (why.length) throw new Error(`not set on ${postId}: ${why.join('; ')}`);
    story.told = told;
  }
  stamp(edition, story);
  await saveInPlace(ROOT, edition);
  const wrong = validate(await load(ROOT, id));
  if (wrong.length) throw new Error(`the edition is not fit to offer after the change: ${wrong.join('; ')}`);
  if (cover) console.log(`${postId}: on its cover, “${story.coverLine}”`);
  if (hook) console.log(`${postId}: opens on “${story.hook}”`);
  if (ask) console.log(`${postId}: ends on “${story.ask}”`);
  // One newsroom's "never returned" was not so (Wang Qi, 2026-12-22): the word that cannot bend is looked up.
  const flat = [hook, say, cover].filter(Boolean).join(' ').match(/\b(?:never|nobody|no one|first(?: ever| time)?|only|last|always|oldest|youngest|biggest|largest|fastest)\b/gi);
  if (flat) console.log(`${postId}: CHECK outside its reports — ${[...new Set(flat.map(x => x.toLowerCase()))].join(', ')}`);
  if (say || clear) console.log(clear ? `${postId}: our telling is taken off` : `${postId}: ${story.told.length} sentences, ${story.told.join(' ').split(/\s+/).length} words`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(err => { console.error(`told: ${err.message}`); process.exit(1); });
