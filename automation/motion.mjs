#!/usr/bin/env node
/* Moving news Reels for the big stories: a voice reading the story, music
 * for what it is, its line as captions word by word, and its newsrooms' own
 * photographs, cut between in time with the voice.
 *
 * lib/motion.mjs says what goes on the screen and when, lib/mood.mjs which
 * mood, lib/newsbed.mjs makes the music — one news sound, its intensity
 * set by the mood — automation/motion-frame.html draws each frame in the same headless
 * Chrome the cards are drawn in. The Reel is put beside the story's cards as
 * a video post of its own (`india-3-moving`), to be watched with the sound
 * on and approved by name. NOTHING IS POSTED.
 *
 * The voice is Onyx (the owner, 2026-12-19: "Use Onyx"), said by Chatterbox,
 * an open model, after a reference that is itself a model's voice (Kokoro's
 * am_onyx), so no real person is copied. It and the other
 * newsrooms' pages can only be had on the builder, so the Reels are made
 * there, by .github/workflows/motion.yml, after each push that changes a
 * list. A voice reads aloud what it is given, so only a story that has been
 * read and given its own line (story.ours) gets one.
 *
 *   node automation/motion.mjs --plan          what today's lists need; nothing fetched
 *   node automation/motion.mjs --make          make it, into work/motion/ (DV_SAY says
 *        lines aloud: "python3 automation/lib/chatterbox_say.py <reference dir>";
 *        DV_NET=1 lets it fetch the other pictures)
 *   node automation/motion.mjs --attach        put what was made into the NEWEST copy
 *        of each list — read again just before, so nothing changed meanwhile
 *        is undone — and take off the Reels of stories taken off
 *   node automation/motion.mjs --again [--edition <id>]   take off now the Reels of
 *        stories taken off or that lost their picture; the ones to make again
 *        are made on the builder after the push
 *   node automation/motion.mjs --drop --edition <id> --post <post> --picture <n>
 *   node automation/motion.mjs --drop --edition <id> --post <post> --all "why"   no Reel of it, now or later: its words stay
 *        a picture of a Reel that should not be in it: passed over for the
 *        story, and the Reel made again without it
 *   node automation/motion.mjs --review --edition <id> [--reels a,b]   everything about a Reel in one
 *        look: listened to as a finished film (automation/ear-setup.sh first), a sheet of its frames
 *        one a second (work/review/), where each picture is from, its script, and what stands in its way
 *   node automation/motion.mjs --trial E:P,E:P samples into trial/voice/, offered nowhere
 */

import { spawn, spawnSync } from 'node:child_process';
import { readFile, writeFile, readdir, rm, mkdir, copyFile, stat } from 'node:fs/promises';
import { existsSync, readFileSync, appendFileSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { serve } from './render.mjs';
import { launchChrome, closeChrome, openPage } from './lib/cdp.mjs';
import { load, saveInPlace, attachPost, takeOffReel, validate, strayReel } from './lib/edition.mjs';
import { expired } from './lib/board.mjs';
import { candidates, stale, bareOf, openingOf, namesThem, namesAnother, underAnother, unnamedFaces, leadUnderAnother, nameUnderAnother, spec as specOf, movingIdOf, isMoving, scriptOf, voicedTimeline,
  notFound, isPicture, distinctPictures, samePhoto, shownBefore, bitsOf, passedOver, hadPictures, keptPictures, underTheBlamed, numbersOn, dhash, isVideoPage, OPENER, SIGN_OFF, FORM, narrationOf, MOST_IN_REEL, MOST_PER_DAY, MOST_PER_RUN, inTurn, MOST_PICTURES, nextLook, lookOf, arcOf, matchedPace, passedLook, borderOf, BORDER_W, BORDER_H, heldOnFaces, headOf, staysFor, whyNoPicture } from './lib/motion.mjs';
import { moodOf } from './lib/mood.mjs';
import { whoLeads } from './lib/tags.mjs';
import { bed, variantFor, VARIANTS } from './lib/newsbed.mjs';
import { placeSaid, MOST_FILE, wikiTitle, leadOf, titlesFor, wikiQuery, filePictures, withNamesakes, galleryQuery, galleryPick } from './lib/filepics.mjs';
import { BOT_AGENT } from './lib/agent.mjs';
import { score, wav } from './lib/score.mjs';
import { imagesFromArticle, isFurniture, biggerVariants } from './lib/articleimage.mjs';
import { filmKey, filmsAmong } from './lib/freefilm.mjs';
import { tapFor, isBig, LOOKED_HOURS, toMind, nextAt, sayTime, asTold } from './lib/auto.mjs';
import { finder, nameIn, willNotBeRead } from './lib/roundabout.mjs';
import { fetchFeed } from './lib/rss.mjs';
import { lettered, wordsOn } from './lib/letters.mjs';
import { isPng, pngsLast, PNG_WHILE, coverageFeeds, otherReports, isStockish, isPlate, plateAsked, oldPrint, fileWanted, agedAs } from './lib/newspics.mjs';
import { downloadImage, WIKIMEDIA } from './lib/imagery.mjs';
import { fromElsewhere, countriesIn } from './lib/countries.mjs';
import { seamOf } from './lib/seam.mjs';
import { askX } from './lib/embed.mjs';
import { pickFile, postNumber } from './lib/clip.mjs';
import { LEAST_NAMED, sharpOnes, strapOn, strapTrue, HOOK_LIFT, neverShown, notInTheirs, outOfPlace, stripsOf, STRIPS_W, STRIPS_H, signOffOf, cutFor, faceIn, askedOf, oldPicture, fromOlderPage, markedAt, newsroomsOf, clipForShot, CLIP_SHOT, forSpeech, pieces, alignWords, HEARD_ENOUGH, HEARD_TRIES, badlySaid, earOf } from './lib/motion.mjs';
import { linesOf, explainTimeline, specOfFive, scriptOfFive, fiveCandidates, fiveStale, fiveIdOf, isFive,
  FIVE_FORM, FIVE_SHARE, MOST_PER_DAY as FIVE_PER_DAY } from './lib/explain.mjs';
import { groupOf } from './lib/timing.mjs';
import { endingOf } from './caption.mjs';
import { betterOf, measure, against, lastOut, reelOut, whyStill, whyFew, MINE } from './lib/better.mjs';
import { sceneBeats, pinned } from './lib/scenes.mjs';
import { carriedTo } from './lib/plan.mjs';
import { toldAlready } from './lib/select.mjs';
import { wholeOf, whyChoppy, stillNone } from './lib/ours.mjs';
import { goneOf, stillGone } from './lib/addresses.mjs';
import { reportFor } from './reports.mjs';
import { smallCover } from './lib/small.mjs';
import { cutFilter, coverTitle, coverOf, holdFor, coverKey, coversDue, drawCover, fetchCoverPicture, coverFirst, keepCover, workOf } from './lib/covers.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const FPS = 30;
/* The voice: Chatterbox after the presenter's voice (lib/open_say.py)
   unless the builder has an ElevenLabs key, when it is "eleven-<name>"
   (lib/eleven_say.mjs; the owner, 2026-12-20: "improve it to eleven labs").
   A Reel made in another voice than this is made again in it (lib/motion.mjs,
   stale). */
// "cosyvoice3": the owner's choice by ear of the fifth round (2026-12-21, "cosyvoice sounds better
// use it"), the same CLAT Reel made in it and in Chatterbox side by side. Before it,
// "presenter-whole-feel": Chatterbox after the presenter's voice, read with more feeling ("Use L") — and that
// again since the evening of 2026-12-22: "the voice should be the one with the highest view on instagram … our
// account", with the Gurugram fire's Reel, 1,201 views, which it read.
export const VOICE = String(process.env.DV_VOICE || 'presenter-whole-feel').trim() || 'presenter-whole-feel';
/* How fast it speaks, of the model's own pace (lib/open_say.py, SPEED). 0.9 from the
   morning of 2026-12-22 ("better speech pacing, natural pauses"), 1 from that evening:
   "i want the person speaking to be a bit faster". QUICKER is what a film made at the
   slower pace is put up by, whole, so it need not be voiced again (--quicken). */
export const PACE = 1, QUICKER = 1.11;
// How its sentences are put together: 2 cut in a real pause, each piece listened to (lib/open_say.py, cut_well); 3 at the speed of the Reel most watched (matchedPace). One made the older way is said again.
export const CUT = 3;
const SOUND = 'news bed';      // what motion.music starts with: the channel's sound (lib/newsbed.mjs)
const WORK = join(ROOT, 'work/motion');
const MADE = join(WORK, 'made.json');
const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
};
const flag = name => process.argv.includes(`--${name}`);
const readJson = async (p, fallback) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return fallback; } };
const ff = args => spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
const ffOk = args => { const r = ff(args); if (r.status) throw new Error(String(r.stderr || '').trim().slice(-300)); };
const NET = process.env.DV_NET === '1';
// The Reels tried and not made, for want of pictures: marked on their stories when the made ones are put in (attach).
const TRIED = [];
const AGED = [];   // the photographs of one story passed over as put up long before it: why a Reel could not be made, said every hour (lib/feedback.mjs, owed)
const say = (...a) => console.log(...a);

/* How many Reels of a kind a day's lists have already, by group of desks. */
async function madeOn(day, is = isMoving) {
  const n = { india: 0, world: 0, other: 0 };
  let names = [];
  try { names = await readdir(join(ROOT, 'data/editions')); } catch { return n; }
  for (const id of names.filter(x => x.startsWith(day))) {
    const e = await readJson(join(ROOT, 'data/editions', id, 'edition.json'), null);
    for (const s of e?.sections || []) n[groupOf(s.id)] += (s.posts || []).filter(is).length;
  }
  return n;
}
const sum = n => Object.values(n).reduce((a, b) => a + b, 0);

/* A list new enough to be given new Reels: built or topped up in the last
   eight hours. On 2026-12-20 at four in the morning the job, looking at
   yesterday's lists to put their Reels right, also made one for a story
   of the morning before. */
export const FRESH_HOURS = 8;
export const freshEnough = (edition, now) => now - Date.parse(edition?.toppedAt || edition?.builtAt || 0) <= FRESH_HOURS * 3600000;

/* Today's lists and yesterday's, or the one asked for. Yesterday's too: a
   list built late is read after midnight, and the Reels on offer from the
   evening before are still the owner's to approve in the morning. */
export const listDays = now => [0, 1].map(d => new Date(now - d * 86400000).toISOString().slice(0, 10));
async function lists(now) {
  if (arg('edition')) return [arg('edition')];
  const days = listDays(now);
  let names = [];
  try { names = await readdir(join(ROOT, 'data/editions')); } catch { return []; }
  return names.filter(x => days.some(d => x.startsWith(d)) && existsSync(join(ROOT, 'data/editions', x, 'edition.json'))).sort();
}

/* The Reels whose day in the app is over (lib/board.mjs, expired), in the lists of the last four days. */
async function dayOver(now, only = null) {
  const { held, posted } = await records(), out = [];
  let names = only ? [only] : await readdir(join(ROOT, 'data/editions')).catch(() => []);
  if (!only) names = names.filter(x => now - Date.parse(x.slice(0, 10) + 'T00:00:00Z') < 5 * 86400000).sort();
  for (const id of names) { const e = await load(ROOT, id).catch(() => null); if (e) out.push(...expired(e, { held, posted, now }).map(x => ({ ...x, edition: id }))); }
  return out;
}
/* The look of the Reel made last, in the lists of today and yesterday, so
   the next takes the one after it (lib/motion.mjs, nextLook). */
async function lastLook(now = Date.now()) {
  let last = null, at = 0;
  for (const id of await lists(now)) {
    const e = await load(ROOT, id).catch(() => null);
    for (const sec of e?.sections || []) for (const p of sec.posts || []) {
      const made = Date.parse(p.motion?.made || 0);
      if (isMoving(p) && p.motion?.look && made > at) { at = made; last = p.motion.look; }
    }
  }
  return last;
}

const records = async () => ({
  held: (await readJson(join(ROOT, 'data/held.json'), { held: [] })).held || [],
  posted: (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [],
});

function find(edition, postId) {
  for (const sec of edition.sections || []) {
    const post = (sec.posts || []).find(p => p.id === postId && p.kind === 'carousel');
    if (post) return { section: sec, post, story: (sec.stories || []).find(st => (st.display || st.headline) === post.story) };
  }
  return null;
}

/* What today's lists need: the Reels to take off, those to make again (their
   line changed, a picture was passed over, or they were made before the
   voice), and new ones — the new ones first (the owner, 2026-12-22: "always
   make new reels"), MOST_PER_RUN made in a run, MOST_PER_DAY a day. That
   afternoon a run was all remakes, eight of them, and nine stories just
   written waited behind it. */
/* A Reel is made again only where it can still be approved: a list of the
   last FRESH_HOURS, or one the app shows (data/today.json). On 2026-12-20
   the new looks were made first for three of yesterday's Reels, whose offers
   had closed, while the three on offer waited for the next run. Taking a
   Reel off is cheap and still done everywhere. */
export const remakeWanted = (edition, now, shown = new Set()) => shown.has(edition?.id) || freshEnough(edition, now);

/* A new Reel is made only for a list that can still offer it: a fresh one,
   and of the day's lists only the one the app shows. On 2026-12-20 four were
   made for the morning list three hours after the evening list had taken its
   place, and had to be carried by hand. */
export const newWanted = (edition, now, regular = null) =>
  freshEnough(edition, now) && !(edition?.kind === 'daily' && regular && regular !== edition.id);

/* How long after it was told a story of an earlier list is still a new one. */
export const TOLD_HOURS = 6;
export const toldLately = (story, now = Date.now()) => now - Date.parse(story?.toldAt || 0) < TOLD_HOURS * 3600000;
export async function plan(now = Date.now()) {
  const { held, posted } = await records();
  const off = [], again = [], make = [];
  const today = await readJson(join(ROOT, 'data/today.json'), {});
  const shown = new Set([today?.regular?.id, ...(today?.breaking || []).map(b => b?.id)].filter(Boolean));
  /* A story told now from an earlier list the app still shows is new: its Reel is ready there beside the others. Four told
     at four in the morning for seven o'clock had nobody coming for them, the evening list having come after theirs. */
  /* …and of the list itself, which stands twelve hours overnight and was past FRESH_HOURS: Brazil's fire was told again at midnight for a
     number the reports disagreed on, taken off for a wrong picture, and nobody came to make it (2026-12-27). */
  const still = new Set([today?.regular, ...(today?.earlier || []), ...(today?.breaking || [])].map(b => b?.id || String(b?.dir || '').split('/').pop()).filter(Boolean));
  const late = (id, story) => still.has(id) && toldLately(story, now);
  for (const id of await lists(now)) {
    const edition = await load(ROOT, id).catch(() => null);
    if (!edition || edition.kind === 'roundup' || edition.kind === 'correction') continue;
    const isOut = s => { const st = s.story || find(edition, s.of)?.story; return !!st && !!reelOut(st, posted, toldAlready); };
    /* What is wrong in it is put right; an older form alone is not a reason to
       make it again (the owner, 2026-12-22: "always make new reels"), and one
       whose story has a Reel out already is taken off. */
    for (const s of stale(edition, { held, posted, voice: VOICE, sound: SOUND, cut: CUT })) {
      if (s.off || isOut(s)) off.push({ edition: id, id: s.id });
      /* One taken off for a picture is made again in the same run. It was only taken off, and waited for whatever was
         pushed next: Spain's and Chennai's, 2026-12-23, had nobody coming for them. */
      if ((!s.off || s.again) && !isOut(s) && (remakeWanted(edition, now, shown) || late(id, s.story || find(edition, s.of)?.story))) again.push({ edition: id, post: s.of, again: true, shown: shown.has(id) });
    }
  }
  for (const x of await dayOver(now)) if (!off.some(o => o.edition === x.edition && o.id === x.id)) off.push({ edition: x.edition, id: x.id });
  // The list the app shows first.
  again.sort((a, b) => Number(!!b.shown) - Number(!!a.shown));
  for (const m of again) delete m.shown;
  // New ones: the day's lists together, each group of desks in its turn (lib/motion.mjs, inTurn).
  const wanted = {};
  for (const id of await lists(now)) {
    const edition = await load(ROOT, id).catch(() => null);
    if (!edition || edition.kind === 'roundup' || edition.kind === 'correction') continue;
    // New Reels for new lists: yesterday's are looked at to be put right, not to be added to.
    // …but for a story of an earlier one told now (late, above).
    const all = newWanted(edition, now, today?.regular?.id);
    (wanted[id.slice(0, 10)] ??= []).push(...candidates(edition, { voice: VOICE, told: true, others: true, now, most: Infinity, room: Infinity })
      .filter(c => (all || late(id, c.story)) && !reelOut(c.story, posted, toldAlready)).map(c => ({ ...c, edition: id })));
  }
  for (const [day, list] of Object.entries(wanted)) {
    const made = await madeOn(day), room = MOST_PER_DAY - sum(made);
    list.sort((a, b) => a.rank - b.rank);
    // A breaking story does not wait for its desk's turn.
    const now1 = list.filter(c => c.rank < 0), rest = list.filter(c => c.rank >= 0);
    // Said, not kept quiet: a story told for the evening had waited for a Reel that was never to come.
    if (list.length > Math.max(0, room)) console.error(`🔴 ${day}: ${sum(made)} Reels made of the ${MOST_PER_DAY} a day; ${list.length - Math.max(0, room)} told and left waiting: ${list.slice(-3).map(c => `${c.edition} ${c.post}`).join(', ')}`);
    for (const c of now1) made[groupOf(c.section)]++;
    for (const c of [...now1, ...inTurn(rest, made)].slice(0, Math.max(0, room))) {
      if (make.length >= MOST_PER_RUN) break;
      make.push({ edition: c.edition, post: c.post });
    }
  }
  /* The 5 Ws (lib/explain.mjs): each written by whoever read the story
     (automation/fivew.mjs), so each is made — today's and yesterday's
     lists, FIVE_PER_DAY a day — after the moving Reels of the run. */
  const fives = [], asked = {};
  for (const id of await lists(now)) {
    const edition = await load(ROOT, id).catch(() => null);
    if (!edition || edition.kind === 'roundup' || edition.kind === 'correction') continue;
    for (const s of fiveStale(edition, { held, posted, voice: VOICE, form: false })) {
      if (s.off || (s.story && reelOut(s.story, posted, toldAlready))) off.push({ edition: id, id: s.id });
      else fives.push({ edition: id, post: s.of, kind: 'five', again: true });
    }
    (asked[id.slice(0, 10)] ??= []).push(...fiveCandidates(edition, { room: Infinity }).filter(c => !reelOut(c.story, posted, toldAlready)).map(c => ({ ...c, edition: id })));
  }
  for (const [day, list] of Object.entries(asked)) {
    const made = await madeOn(day, isFive);
    for (const c of inTurn(list, made, FIVE_SHARE).slice(0, Math.max(0, FIVE_PER_DAY - sum(made))))
      fives.push({ edition: c.edition, post: c.post, kind: 'five' });
  }
  make.push(...again);
  fives.sort((a, b) => Number(!!a.again) - Number(!!b.again));
  return { off, make: [...make.slice(0, MOST_PER_RUN), ...fives.slice(0, FIVE_PER_RUN)] };
}
const FIVE_PER_RUN = 3;
/* The run's Reels are shared between builders working at once: one had made
   them all, one after another, and six took 77 minutes (2026-12-22). A share
   is every nth of the plan, so each has a breaking or lead story first. */
// One for each Reel, up to eight: two on one builder took 33 minutes on 2026-12-23, one alone 14, with three hours to a
// deadline. GitHub lends twenty at a time, and two and a half minutes of each go on fetching the voice.
export const BUILDERS = 8;
export const buildersFor = n => Math.min(BUILDERS, Math.max(1, n));
export const shareOf = (make, k, n) => make.filter((_, i) => i % n === k);

/* ---- the pictures ---- */

/* The story's own photograph when it cannot be fetched again: cut from its
   first card, below our handle. Never the build's working copy by its name
   — work/photos/<desk>/photo-<desk>-<n>.jpg is the same name in every build,
   and a Reel made where another build had run once moved an IPL bowler
   under Graeme Cremer's retirement. None, and there is no Reel. */
export function pictureFor(story, post, into) {
  const lead = join(ROOT, post.files?.[0] || '');
  if (post.files?.[0] && existsSync(lead)) {
    const r = ff(['-i', lead, '-vf', 'crop=1080:636:0:120', '-q:v', '2', into]);
    if (r.status === 0) return into;
  }
  return null;
}

function sizeOf(file) {
  const p = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  const [width, height] = String(p.stdout || '').trim().split(',').map(Number);
  return { width: width || 0, height: height || 0 };
}
/* Its difference hash, whole or of its middle square — the part two crops
   of one frame share. */
function hashOf(file, middle = false) {
  const vf = `${middle ? "crop='min(iw,ih)':'min(iw,ih)'," : ''}scale=9:8,format=gray`;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', vf, '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 20 });
  return r.status === 0 && r.stdout.length >= 72 ? dhash(r.stdout) : null;
}
/* It small and grey, for one photograph cut to two shapes (lib/motion.mjs, cutOfOther). Never kept with the post. */
function thumbOf(file) {
  const { width, height } = sizeOf(file);
  if (!width || !height) return null;
  const w = 144, h = Math.max(8, Math.round(height * w / width));
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h}:flags=area,format=gray`, '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 22 });
  return r.status === 0 && r.stdout.length >= w * h ? { g: r.stdout, w, h } : null;
}
/* How light it is, 0 to 255: a crowd at night, nearly black, does not open a Reel (lib/motion.mjs, openingOf). With `part`,
   how light the lightest part of it is: 0.95, what 95 in a hundred of it is darker than. */
function lightOf(file, part = null) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'scale=32:20,format=gray', '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 20 });
  if (r.status !== 0 || !r.stdout.length) return 0;
  return part == null ? r.stdout.reduce((a, b) => a + b, 0) / r.stdout.length : [...r.stdout].sort((a, b) => a - b)[Math.min(r.stdout.length - 1, Math.floor(r.stdout.length * part))];
}
/* Where each picture's shots are held, from the faces in it (lib/faces.py; lib/motion.mjs, heldOnFaces): one for each, null where
   there is none to hold, or the finder is not to be had — the film is then framed by the colour of skin, as it was. It says where
   a face is, and is never asked whose. */
export function facesIn(paths, python = process.env.DV_FACES || 'python3') {
  const none = paths.map(() => null), asked = paths.filter(Boolean); if (!asked.length) return none;
  const r = spawnSync(python, [join(ROOT, 'automation/lib/faces.py'), ...asked], { encoding: 'utf8', timeout: 90000, maxBuffer: 1 << 22 });
  let found, k = 0; try { found = JSON.parse(String(r.stdout || '').trim().split('\n').pop()); } catch { found = null; }
  /* Only a finder that is not there is excused. A fault of our own in what follows was said to be that, for six films on 28 December 2026:
     `headOf` had not been brought in, no face was held in any, and it looked like a builder without the finder. */
  if (!Array.isArray(found)) { say('  faces: the finder is not here; framed by the colour of skin'); return none; }
  const seen = paths.map(p => (p ? found[k++] : null)), out = seen.map(f => (f ? heldOnFaces(f) : null));
  out.heads = seen.map(f => (f ? headOf(f) : null));   // for the opening's nearer shot, where no face is big enough to hold every shot on
  say(`  faces: held on in ${out.filter(Boolean).length} of ${asked.length} pictures; a head to keep in the opening in ${out.heads.filter(Boolean).length}`);
  return out;
}
/* The words a picture belongs to (scenes.mjs --at): by a part of its own address, or of the page it was found on, for a museum's or an
   agency's photograph whose file is called anything at all (Opportunity's shadow, 2026-12-27). Pure. */
/* Every one asked for a picture, in the order it is said: the first is its cue, the rest bring it back (shotPlan, `more`). */
export const cuesFor = (asked, p) => { const by = k => (asked || []).filter(x => String(p?.[k] || '').includes(x.match)), mine = by('url'); return (mine.length ? mine : by('pageUrl')).filter((x, i, all) => all.findIndex(y => y.say === x.say && y.word === x.word) === i); };
export const cueFor = (asked, p) => (asked || []).find(x => String(p?.url || '').includes(x.match)) || (asked || []).find(x => String(p?.pageUrl || '').includes(x.match));
/* A dark picture is lifted, so that it can be seen on a phone in daylight (form 16): the bus on Singapore's expressway at
   night, rescuers at a mine's mouth. Only its light, by no more than half a stop or so, and nothing in it is changed. Not one
   with something well lit in it already: that is somebody's face in a dark hall, and lifting it makes their skin a colour it
   is not (Catherine Pollard at the UN, 2026-12-24, seen before it was sent). */
export const TOO_DARK = 70, LIFTED = 84, MOST_LIFT = 1.6, WELL_LIT = 105;
export const liftFor = (light, lit = 0) => (light > 4 && light < TOO_DARK && lit < WELL_LIT ? +Math.min(MOST_LIFT, Math.log(light / 255) / Math.log(LIFTED / 255)).toFixed(2) : 1);
function lift(p) {
  if (!p?.path || p.clip) return;
  const by = liftFor(lightOf(p.path), lightOf(p.path, 0.95)); if (by <= 1.03) return;
  const out = p.path.replace(/(\.\w+)$/, '-lit$1');
  if (spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', p.path, '-vf', `eq=gamma=${by}`, '-q:v', '2', out]).status === 0 && existsSync(out)) { p.path = out; say(`  a dark picture lifted, gamma ${by}`); }
}
/* A picture as the page will draw it: a JPEG no wider than 1600. */
/* Cut first and made smaller after: a photograph 3,840 across was brought down to 1,600, then its blurred sides came off, and 720 of it were
   left to fill a screen of 1,080 (the man of 81, 2026-12-27). */
export function normalise(from, to, part = null) {
  if (ff(['-i', from, '-vf', `${cutFilter(part)}scale='min(3840,iw)':-2`, '-frames:v', '1', '-q:v', '3', to]).status !== 0) return false;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', to, '-vf', `scale=${BORDER_W}:${BORDER_H},format=rgb24`, '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 22 }), b = r.status === 0 ? borderOf(r.stdout) : null;
  if (b) {
    const cut = to.replace(/\.jpg$/, '-cut.jpg'), crop = `crop=iw*${(1 - b.left - b.right).toFixed(4)}:ih*${(1 - b.top - b.bottom).toFixed(4)}:iw*${b.left}:ih*${b.top}`;
    if (ff(['-i', to, '-vf', `${crop},scale=trunc(iw/2)*2:trunc(ih/2)*2`, '-frames:v', '1', '-q:v', '3', cut]).status === 0 && existsSync(cut)) { renameSync(cut, to); say(`  a border printed round a picture cut off: ${Object.entries(b).filter(([, v]) => v).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', ')}`); }
  }
  // …and a newsroom's own blurred copy of it on either side (lib/motion.mjs, stripsOf).
  const g = spawnSync('ffmpeg', ['-v', 'error', '-i', to, '-vf', `scale=${STRIPS_W}:${STRIPS_H}:flags=area,format=gray`, '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 20 }), wide = g.status === 0 ? stripsOf(g.stdout) : null;
  if (wide) {
    const cut = to.replace(/\.jpg$/, '-wide.jpg');
    if (ff(['-i', to, '-vf', `crop=iw*${(wide[1] - wide[0]).toFixed(4)}:ih:iw*${wide[0]}:0,scale=trunc(iw/2)*2:trunc(ih/2)*2`, '-frames:v', '1', '-q:v', '3', cut]).status === 0 && existsSync(cut)) { renameSync(cut, to); say(`  a blurred copy of a picture on either side of it cut off: ${wide.map(x => `${Math.round(x * 100)}%`).join(' to ')} kept`); }
  }
  if (sizeOf(to).width > 1600) {
    const small = to.replace(/\.jpg$/, '-small.jpg');
    if (ff(['-i', to, '-vf', 'scale=1600:-2', '-frames:v', '1', '-q:v', '3', small]).status === 0 && existsSync(small)) renameSync(small, to);
  }
  return true;
}

// One finder for the run: the aggregator is asked a few at a time, and not again once it refuses (lib/roundabout.mjs).
let FINDER = null;
const findArticle = () => (FINDER ||= finder({ most: 60 }));
/* The looks of the pictures in our other Reels of the last fortnight that were passed or posted (lib/motion.mjs, shownBefore). */
let SHOWN = null;
async function shownElsewhere(id, own) {
  if (!SHOWN) {
    SHOWN = [];
    const from = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
    for (const name of (await readdir(join(ROOT, 'data/editions')).catch(() => [])).filter(n => n >= from)) {
      try {
        const e = JSON.parse(await readFile(join(ROOT, 'data/editions', name, 'edition.json'), 'utf8'));
        for (const p of (e.sections || []).flatMap(x => x.posts || [])) if (p.checked) for (const x of p.motion?.pictures || [])
          if (x.look && !String(x.url).startsWith('drawn:')) SHOWN.push({ at: `${name} ${p.id}`, url: x.url, look: bitsOf(x.look), middle: x.middle ? bitsOf(x.middle) : null });
      } catch { /* a list that cannot be read shows nothing */ }
    }
  }
  return SHOWN.filter(x => x.at !== `${id} ${own}`);
}
// A newsroom's or a photographer's mark asked for in the address; a share card drawn with its headline on it; sites whose pictures are drawn by a machine (the betting ban, 2026-12-22).
/* A picture a computer made, known by its address: some say so in it, and some hide the address that says so inside
   another, in base64. On 2026-12-23 two of eight in the gallium Reel were such, one of them from ".../ai_generated/…"
   wrapped that way, and only the eye that looked at the frames caught them. revoi.in drew the rescue in Kashmir's snow, a sick
   child's face and all (2026-12-28). */
const MADE_UP = /ai[-_ ]?generat|generated[-_ ](?:by[-_ ])?ai|gemini[-_ ]generated|chatgpt[-_ ]image|dall[-_·]?e[-_ \d]|midjourney|\baigc\b|firefly[-_ ]|\/\/(?:[^/]*\.)?(?:ua\.news|karlobag\.eu|revoi\.in)\/|\/\/nation-press\.s3[^/]*\/|\/io-og\//i;
export const madeUp = url => {
  const inside = (String(url).match(/[A-Za-z0-9_-]{24,}={0,2}/g) || []).map(x => { try { return Buffer.from(x, 'base64url').toString('latin1'); } catch { return ''; } }).filter(x => /^https?:|\/[\w-]+\//.test(x));
  let plain = String(url); try { plain = decodeURIComponent(plain); } catch {}
  return [url, plain, ...inside].some(x => MADE_UP.test(x));
};
/* A picture this Reel had before is asked for again where its site does not answer: the 30 burial urns and the pit from above were each
   lost to one "fetch failed" or "415", in two films out of four, and the film came back with two photographs (2026-12-27). */
export async function askedThrice(ask, most = 3, wait = ms => new Promise(r => setTimeout(r, ms))) {
  for (let k = 1; ; k++) try { return await ask(); } catch (e) { if (k >= most) throw e; await wait(k * 6000); }
}
const MARKED = /watermark|(?:play|video)[-_](?:icon|button|play)|l_text:|overlay-|\/og-cache\/|etvbharat\/prod-images\/[^?]*thumbnail|untitled[-_]design|(?:web|copy[-_]of)[-_\w]*thumbnail|\/\/(?:[^/]*\.)?(?:imagecodex|startupfortune|thecooldown)\.com\/|\/\/img\.khan\.co\.kr\/|\/\/(?:[^/]*\.)?(?:news|people(?:\.com)?|chinanews(?:\.com)?)\.cn\/|\/\/(?:[^/]*\.)?(?:xinhuanet|chinanews)\.com\/|vajiram|drishtiias|visionias|insightsonindia|iasbaba|nextias|forumias|byjus|adda247|testbook|jagranjosh|gktoday|affairscloud|[-_]poster[-_\d]*\.(?:jpe?g|png|webp|avif)\b|\/\/media\.thenextweb\.com\//i;
// The last ones: a coaching class's page on the day's news is a poster with its name on it, and The Cool Down's animals come out of a picture library (two dragonflies of Kerala, 2026-12-25). And China's agency puts its name in the corner of every photograph
// it gives out, on its own pages and the party paper's: eight of the ice park's ten, the same evening; its other agency does the same.
// A newsroom that prints its mark over the photographs it took, faint and four times over: Manorama's, across the boats at Beypore that opened Lakshadweep's Reel
// (2026-12-24, seen before it was sent). Used only when somebody has looked at the picture: named (scenes.mjs --only), or in the last Reel and left there.
// (New India Abroad's bucket: its podcast's thumbnail, lettered in red with its presenter beside it, opened the Christmas Eve spacewalk, 2026-12-24.)
// The same for blogs that draw their own: a poster with the blog's name on it, an engraving of an airport, planes nobody flew (Air India's fourteen cities, 2026-12-24).
const OFTEN_MARKED = /\/\/(?:[^/]*\.)?(?:onmanorama|manoramaonline|onlinekhabar|livefromalounge|insideflyer|lapaasvoice|ommcomnews|newindiaabroad|news24online)\.com\/|\/\/(?:www\.)?theopinion\.gr\/|\/\/nia-media[^/]*\.amazonaws\.com\/|[-_](?:ani|pti|ians)[-_]\d{3,4}x\d{3,4}[-_.]/i;   // …and a newsroom's copy of an agency's photograph, named for it: ANI's mark stood in the corner of Delhi's fog (2026-12-30)

/* The lead picture of an article of Wikipedia named by hand (lib/filepics.mjs, wikiTitle). */
async function wikiLead(title) {
  try {
    const r = await askedThrice(() => fetch(wikiQuery([title]), { headers: { 'user-agent': BOT_AGENT }, signal: AbortSignal.timeout(20000) }), 2);
    return r.ok ? leadOf(await r.json()) : null;
  } catch { return null; }
}

/* Up to four different photographs of the story: its own first, then each
   newsroom's — the picture its feed named, and every one its article
   declares or sets in a captioned figure (lib/articleimage.mjs, imagesFrom).
   Not one passed over for this story, not another story's picture in the
   same list, nothing with a mark asked for in its address, nothing small, and
   the same photograph only once however many newsrooms used it (lib/motion.mjs,
   distinctPictures). */
/* The owner's own film (automation/from-video.mjs; the owner, 2026-12-23, with 71 seconds of a night in Lucknow: "Make a
   reel with this news"): its moments, cut before, each into frames — fifteen a second, as a phone's film in the dark has
   no more in it — and each shown once. */
const OWN_FPS = 15;
async function ownClips(story, key, dir) {
  const out = [];
  for (const [i, c] of (story.ownClips || []).entries()) {
    const frames = join(dir, `${key}-own${i}`), src = join(ROOT, c.file);
    if (!existsSync(src)) { say(`  film: ${c.file} is not here`); continue; }
    await rm(frames, { recursive: true, force: true }); await mkdir(frames, { recursive: true });
    const r = ff(['-i', src, '-an', '-vf', `fps=${OWN_FPS},scale=1080:-2`, '-q:v', '4', join(frames, '%03d.jpg')]);
    const paths = r.status === 0 ? (await readdir(frames)).filter(f => f.endsWith('.jpg')).sort().map(f => join(frames, f)) : [];
    if (paths.length < OWN_FPS) { say(`  film: ${c.file} could not be cut`); continue; }
    const still = paths[Math.floor(paths.length / 2)];
    out.push({ path: still, url: c.file, pageUrl: null, ...sizeOf(still), hash: hashOf(still), middle: hashOf(still, true), thumb: thumbOf(still), clip: true, own: true, fps: OWN_FPS, frames: paths, by: '' });
  }
  if (out.length) say(`  film: ${out.length} moments of the owner's own`);
  return out;
}
/* Film that is free for everybody (scenes.mjs --film; lib/freefilm.mjs): each moment asked for is cut straight out of the film where it
   stands, thirty frames a second. One that cannot be had is said and left out: the photographs are there without it. */
const FREE_FPS = 30;
async function freeFilms(story, key, dir) {
  const out = [];
  for (const [i, f] of (story.films || []).entries()) {
    if (passedOver(story, filmKey(f))) continue;       // taken out by whoever looked at it (motion.mjs --drop)
    const frames = join(dir, `${key}-film${i}`), name = f.url.split('/').pop();
    try {
      const paths = await askedThrice(async () => {
        const cut = async from => {
          await rm(frames, { recursive: true, force: true }); await mkdir(frames, { recursive: true });
          const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...(from === f.url ? ['-user_agent', BOT_AGENT] : []), '-ss', String(f.from), '-t', String(f.seconds), '-i', from, '-an', '-vf', `fps=${FREE_FPS},scale='min(1920,iw)':-2`, '-q:v', '3', join(frames, '%03d.jpg')], { encoding: 'utf8', timeout: 180000 });
          return { r, got: (await readdir(frames)).filter(x => x.endsWith('.jpg')).sort().map(x => join(frames, x)) };
        };
        let { r, got } = await cut(f.url);
        if (got.length < FREE_FPS) {
          // Some films cannot be asked for from a second in their middle (Wikimedia's .webm: ISRO's parachute test gave no frame at 46 s,
          // 29 December 2026). Such a one is fetched once, as far as the moment's end, and the moment cut from the copy.
          const copy = join(dir, `${key}-film${i}-whole.${(/\.(webm|mp4|mov|ogv)(?:$|\?)/i.exec(f.url)?.[1] || 'mp4').toLowerCase()}`);
          const had = spawnSync('ffmpeg', ['-y', '-v', 'error', '-user_agent', BOT_AGENT, '-i', f.url, '-t', String(f.from + f.seconds + 2), '-c', 'copy', copy], { encoding: 'utf8', timeout: 300000 });
          if (had.status === 0) ({ r, got } = await cut(copy));
          await rm(copy, { force: true });
        }
        if (got.length < FREE_FPS) throw new Error(String(r.stderr || 'too short').trim().slice(0, 90));
        return got;
      });
      const still = paths[Math.floor(paths.length / 2)];
      out.push({ path: still, url: filmKey(f), pageUrl: null, ...sizeOf(still), hash: hashOf(still), middle: hashOf(still, true), thumb: thumbOf(still), clip: true, free: true, fps: FREE_FPS, frames: paths, by: '', ...(f.file ? { file: true } : {}) });
      say(`  film: ${name} from ${f.from} s — ${paths.length} frames, ${out.at(-1).width}×${out.at(-1).height}`);
    } catch (e) { say(`  film: ${name} from ${f.from} s — not had (${String(e?.message || e).slice(0, 100)})`); }
  }
  return out;
}
/* The one picture of a Reel drawn from end to end: the poster it opens on (lib/scenes.mjs, whyNotPlate). */
export const PLATE_SIZE = [1440, 1560];
async function plateFor(plate, into) {
  const { server, port } = await serve(ROOT), chrome = await launchChrome({ port: 9367 });
  try {
    const page = await openPage(chrome.port, `http://127.0.0.1:${port}/automation/motion-frame.html`);
    for (let i = 0; i < 100; i++) { try { if (await page.evaluate("typeof window.dvPlate === 'function'")) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
    const url = await page.evaluate(`window.dvPlate(${JSON.stringify(plate)}, ${PLATE_SIZE.join(', ')})`, true);
    if (!String(url).startsWith('data:image/jpeg')) throw new Error('the poster did not draw');
    await writeFile(into, Buffer.from(url.split(',')[1], 'base64')); page.close();
  } finally { await closeChrome(chrome); server.close(); }
  return into;
}
async function picturesFor(edition, story, post, key, asked = {}) {
  const photos = await photographsFor(edition, story, post, key, asked);
  if (!NET || !(story.films || []).length || story.plate) return photos;
  const all = filmsAmong(await freeFilms(story, key, join(WORK, 'pics')), photos);
  if (photos.where) all.where = photos.where;
  return all;
}
async function photographsFor(edition, story, post, key, { told = [], desk = '' } = {}) {
  const dir = join(WORK, 'pics');
  await mkdir(dir, { recursive: true });
  if (story.plate) {
    const path = await plateFor(story.plate, join(dir, `${key}-plate.jpg`));
    say('  pictures: drawn from end to end; no photograph is looked for');
    return [{ path, url: `drawn:${story.plate.icons.join('+')}`, pageUrl: null, ...sizeOf(path), hash: hashOf(path), middle: hashOf(path, true), thumb: thumbOf(path), plate: true }];
  }
  const found = [];
  // Only these, where somebody has looked at them and said so (scenes.mjs --only).
  const only = story.onlyPictures || [], least = only.length ? LEAST_NAMED : undefined;      // named and looked at by hand: a smaller one will do
  const take = (path, url, pageUrl) => {
    if (only.length && url && !only.some(x => String(url).includes(x))) return;
    const { width, height } = sizeOf(path);
    found.push({ path, url: url || path, pageUrl: pageUrl || null, width, height, hash: hashOf(path), middle: hashOf(path, true), thumb: thumbOf(path) });
  };

  // The story's own. (A story told over the owner's own film: the film is it, below; its card is a frame of it.)
  const film = await ownClips(story, key, dir);
  let own = null;
  if (film.length) own = film[0].path;
  else if (NET && story.photo?.url) {
    const raw = join(dir, `${key}-own.raw`), out = join(dir, `${key}-0.jpg`);
    try {
      const { bytes } = await downloadImage(story.photo.url, raw, { publisher: true, referer: story.photo.pageUrl || null });
      if (bytes >= 12_000 && normalise(raw, out, cutFor(story, story.photo.url))) own = out;
    } catch { /* the card's copy, below */ }
  }
  // A story whose own picture was taken off has no card picture to fall back on — its first card is words.
  const bare = bareOf(story);
  own = own || (bare ? null : pictureFor(story, post, join(dir, `${key}-0.jpg`)));
  if (!own && !(bare && NET)) return [];
  if (film.length) found.length = 0;
  else if (own) take(own, story.photo?.url || null, story.photo?.pageUrl || null);
  if (!NET) return film.length ? film : distinctPictures(found, { least });

  const shown = await shownElsewhere(edition.id, movingIdOf(post.id));
  // The other newsrooms'.
  const passed = new Set((story.photoPassed || []).filter(Boolean));
  const others = new Set();
  for (const sec of edition.sections || []) for (const st of sec.stories || [])
    if (st !== story && st.photo?.url) others.add(st.photo.url);
  const groups = [];
  // What its last Reel showed, first: a remake never has fewer (lib/motion.mjs, hadPictures).
  const reelBefore = edition.sections?.flatMap(x => x.posts || []).find(p => p.id === movingIdOf(post.id));
  // …and nothing else, where they were looked at and passed (lib/motion.mjs, keptPictures).
  const keep = keptPictures(story, reelBefore), again = keep.length > 0;
  if (again) say(`  pictures: made again from the ${keep.length} looked at before, and no others`);
  for (const p of hadPictures(story, reelBefore).filter(p => !again || keep.includes(p.url))) groups.push({ tries: [...biggerVariants(p.url), p.url], pageUrl: p.page, who: `had before, ${p.page ? new URL(p.page).hostname : 'its page not known'}`, file: !!p.file, had: true });
  /* Each newsroom's article opened — through the aggregator's address too
     (lib/newspics.mjs says why) — and then the other newsrooms reporting the
     same event. */
  const articleOf = async (link, source) => {
    if (!nameIn(link)) return link;
    if (willNotBeRead(source)) { say(`  pictures: ${source} — its articles are not opened for a machine`); return null; }
    const got = await findArticle()(link);
    if (!got.url) say(`  pictures: ${source} — the aggregator did not say where (${got.why})`);
    return got.url;
  };
  for (const c of again ? [] : story.sources?.length ? story.sources : [{ link: story.link, source: story.source, feedImage: story.feedImage }]) {
    if (isVideoPage(c.link) || isVideoPage(c.article)) continue;      // frames of a newscast
    if (c.feedImage && !isFurniture(c.feedImage)) groups.push({ tries: [...biggerVariants(c.feedImage), c.feedImage], pageUrl: c.link || null, who: c.source });
    const link = c.article || await articleOf(c.link, c.source);
    const ims = link && !isVideoPage(link) ? await imagesFromArticle(link, { source: c.source || story.source }) : [];
    if (link && !ims.length) say(`  pictures: ${c.source} — its article gave none`);
    for (const im of ims) groups.push({ tries: [...biggerVariants(im.url), im.url], pageUrl: im.pageUrl, who: c.source });
  }
  const items = [];
  for (const f of again ? [] : coverageFeeds(story)) {
    const r = await fetchFeed(f, { timeoutMs: 12000 });
    if (r.error) say(`  pictures: the search "${decodeURIComponent(f.url.split('q=')[1].split('+when')[0]).replace(/\+/g, ' ')}" — ${r.error}`);
    items.push(...r.items);
  }
  const reports = otherReports(story, items);
  say(`  pictures: ${reports.length} other newsroom(s) reporting it${reports.length ? ' — ' + reports.map(r => r.source).join(', ') : ''}`);
  for (const r of reports) {
    const link = await articleOf(r.link, r.source);
    if (!link || isVideoPage(link)) continue;
    // Its own photograph and one captioned figure: the rest of a page is other stories'.
    for (const im of (await imagesFromArticle(link, { source: r.source })).slice(0, 2))
      groups.push({ tries: [...biggerVariants(im.url), im.url], pageUrl: link, who: r.source });
  }
  // And the pages named for it (automation/scenes.mjs --pages): "now:" ones are of this news; the others are of the same people before it, shown as FILE.
  for (const p of story.picturePages || []) {
    const now = /^(?:now|gallery):/.test(p), link = p.replace(/^(?:now|gallery|more):/, '');   // "more:" — a page of the same people before this news, FILE, and more of it than the picture it leads with
    if (isPicture(link)) { groups.push({ tries: [link], pageUrl: link, who: new URL(link).hostname, file: !now, had: true }); continue; }
    if (again) continue;
    const shown = await imagesFromArticle(link, { source: null, gallery: p.startsWith('gallery:') });
    // Wikipedia is asked for the lead picture itself: its page opened as a newsroom's gave a hippopotamus's Reel none (2026-12-27).
    const title = wikiTitle(link), led = title ? await wikiLead(title) : null;
    // A page that leads with a drawing — an airport's diagram, a seal, a map — leads with no photograph: Tucson's stood in a Reel of two jets (2026-12-30).
    const lead = led && /\.svg(?:$|[./?])/i.test(String(led.file || led.url || '')) ? null : led;
    if (title) { say(`  pictures: ${title} — ${lead ? `${lead.file}, its article's lead picture` : 'its article leads with no photograph'}`); shown.unshift(...(lead ? [{ url: lead.url }] : [])); }
    if (!shown.length) say(`  pictures: ${new URL(link).hostname} — the page named for it gave none`);
    /* Of an encyclopaedia's page, the picture it leads with and no more: the rest are a lucky dip. In one night the pages named for
       five Reels gave a war memorial, a museum's vase, a nomad's portrait, a hospital in America, an old wall painting and a minister
       handing over a prize — nine pictures taken out by hand (2026-12-30). "gallery:" before the page asks for the rest as pictures of this news; "more:" asks for them as FILE (a singer's page, for a Reel with one photograph of the night). */
    const most = title && !/^(?:gallery|more):/.test(p) ? (lead ? 1 : 2) : 5;
    for (const im of shown.slice(0, most)) groups.push({ tries: [...biggerVariants(im.url), im.url], pageUrl: link, who: new URL(link).hostname, file: !now, named: true });
  }
  const seen = new Set([story.photo?.url].filter(Boolean));
  let n = 0;
  for (const g of pngsLast(groups)) {
    const got = distinctPictures(found, { least }).length;
    if (got >= MOST_PICTURES || n >= 48) break;
    if (isPng(g.tries.at(-1)) && got >= PNG_WHILE && !(story.onlyPictures || []).some(x => g.tries.at(-1).includes(x))) { say(`  pictures: ${g.who || 'a newsroom'} — a PNG, most likely a drawing, and there are ${got} photographs: passed over`); continue; }
    /* Where only some are to be shown (scenes.mjs --only), another is not even fetched. It was, and left out by `take`; and when it was then
       found to be two pictures in one, the last good one was thrown away for it: both astronauts' portraits, the same hour (2026-12-24). */
    const tries = g.tries.filter(u => (!only.length || only.some(x => String(u).includes(x))) && !seen.has(u) && !passedOver(story, u, g.pageUrl) && !others.has(u) && !MARKED.test(u) && !madeUp(u) && (!OFTEN_MARKED.test(u) || g.had || (story.onlyPictures || []).some(x => u.includes(x))));
    if (!tries.length) {
      // Said, for a page named by hand: a picture asked for went missing without a word.
      const u = g.tries.at(-1); if (g.named && !seen.has(u)) say(`  pictures: ${g.who} — ${String(u).slice(0, 120)}: ${only.length && !only.some(x => String(u).includes(x)) ? 'not among the ones asked for (--only)' : passedOver(story, u, g.pageUrl) ? 'passed over before' : others.has(u) ? 'in another Reel' : 'marked, or made up of several'}`);
      continue;
    }
    tries.forEach(u => seen.add(u));
    if (tries.some(isStockish)) { say(`  pictures: ${g.who || 'a newsroom'} — a stock or library picture, passed over`); continue; }
    { const old = tries.filter(u => !plateAsked(story, u)).map(oldPrint).find(Boolean); if (old) { say(`  pictures: ${g.who || 'a page'} — a print or a painting of long ago (${old}), not a photograph of the place: passed over (scenes.mjs --only names one that is wanted)`); continue; } }
    if (tries.some(u => isPlate(u) && !plateAsked(story, u))) { say(`  pictures: ${g.who || 'a page'} — a journal's plate, with letters on it: passed over (scenes.mjs --only or --crop names one that shows the thing)`); continue; }
    /* A file picture off a page named by hand is asked too: the page of "emergency department" gave one in the United States and an army's
       exercise in Iraq to a Reel about hospitals in England (2026-12-30, seen before it was sent). Not a picture named itself, nor one asked for (--only). */
    { const there = g.file && !g.named ? null : tries.filter(u => !(story.onlyPictures || []).some(x => u.includes(x))).map(u => fromElsewhere(u, story)).find(Boolean); if (there) { say(`  pictures: ${g.who || 'a newsroom'} — its own name says ${there.join(' and ')}, where the story is not: passed over`); continue; } }
    // (Not the news's own of today, but its page may be one asked for as a file picture, further on: a frog found in April, 2026-12-25.)
    // Off a page named for it by hand it is kept, and says FILE; off any other it is passed over (lib/newspics.mjs, agedAs).
    const aged = agedAs(g, tries, story.published);
    if (aged === 'file') { g.file = true; say(`  pictures: ${g.who} — put up a week or more before the story: it says FILE`); }
    if (aged === 'over') { tries.forEach(u => seen.delete(u)); say(`  pictures: ${g.who || 'a newsroom'} — put up a week or more before the story, a file picture: passed over`); AGED.push(tries[0]); continue; }
    for (const url of tries) {
      n++;
      const raw = join(dir, `${key}-c${n}.raw`), out = join(dir, `${key}-c${n}.jpg`);
      try {
        const { bytes } = await askedThrice(() => downloadImage(url, raw, { publisher: true, referer: g.pageUrl }), g.had || g.named || WIKIMEDIA.test(url) ? 3 : 1);
        if (bytes < 12_000 || !normalise(raw, out, cutFor(story, url))) continue;
        const before = distinctPictures(found, { least }).length;
        take(out, url, g.pageUrl);
        // One cut by hand is as big as the picture it was cut from: nothing of it got less sharp (the ship in the ring, half of a picture of 800, 2026-12-28).
        if (cutFor(story, url) && found.at(-1)?.path === out) found.at(-1).of = sizeOf(raw);
        if (g.file || fromOlderPage(story, g.pageUrl)) found[found.length - 1].file = true;
        // Passed over before, under another newsroom's address (lib/motion.mjs, passedLook).
        // Shown in another Reel of ours already: not a second time, unless it was named by hand.
        const twice = (story.onlyPictures || []).length ? null : shownBefore(found[found.length - 1], shown);
        if (twice) { found.pop(); say(`  pictures: ${g.who || 'a newsroom'} — shown before, in ${twice.at}: passed over`); break; }
        if (passedLook(story, found[found.length - 1])) { found.pop(); say(`  pictures: ${g.who || 'a newsroom'} — a picture passed over before, from another newsroom`); break; }
        const seam = seamOf(out);
        // (Not one named by hand: a fossil is photographed on white, and the skull of Gokak was passed over for it, 2026-12-27.)
        if (seam?.bare && !only.length) { found.pop(); say(`  pictures: ${g.who || 'a newsroom'} — ${seam.bare}: passed over`); continue; }
        if (seam?.joined) { found.pop(); say(`  pictures: ${g.who || 'a newsroom'} — two pictures made into one (a join at ${seam.at}, ${seam.score}× · ${seam.strong}): passed over`); break; }
        // (Not one named by hand, which has been looked at: scenes.mjs --only.)
        const letters = (story.onlyPictures || []).some(x => url.includes(x)) ? null : lettered(wordsOn(out), { host: URL.canParse(g.pageUrl || url) ? new URL(g.pageUrl || url).hostname : '' });
        if (letters) { found.pop(); say(`  pictures: ${g.who || 'a newsroom'} — ${letters}: passed over`); break; }
        if (seam) say(`  pictures: ${g.who || 'a newsroom'} — its middle: ${seam.score}× · ${seam.strong} at ${seam.at}`);
        say(`  pictures: ${g.who || 'a newsroom'} — ${distinctPictures(found, { least }).length > before ? 'taken' : 'the same photograph as one taken, or too small'} (${found.at(-1)?.width}×${found.at(-1)?.height})`);
        break;
      } catch (e) { say(`  pictures: ${g.who || 'a newsroom'} — not fetched (${String(e?.message || e).slice(0, 80)}): ${String(url).slice(0, 110)}`); /* the next size, or the next picture */ }
    }
  }
  const all = distinctPictures(found, { least }), kept = sharpOnes(all, story);
  say(`  pictures: ${kept.length} of the news's own${kept.length < all.length ? `, ${all.length - kept.length} smaller left out` : ''} — ${all.map(p => p.width).join(', ')} across`);
  // The owner's film first, then a photograph, then the film again: each a new moment of it, none twice.
  if (film.length) {
    const out = [film.shift()];
    while (film.length || kept.length) { if (kept.length) out.push(kept.shift()); if (film.length) out.push(film.shift()); }
    return out;
  }
  // With none of its own, two of the other newsrooms' at least, or no Reel: one picture nobody has checked is not enough.
  // (One chosen by hand has been: Chennai's chess, 2026-12-23, had one named for it and no Reel.)
  if (!own && kept.length < (only.length ? 1 : 2)) { say('  pictures: its own was taken off and fewer than two others were found — no Reel'); return []; }

  /* A few seconds of the video going round with the story (the owner,
     2026-12-20: "can we also add more pictures or videos"): a post on X a
     newsroom set into its report, someone's own footage — never an agency's
     or a newsroom's, whose name would have to go with it (lib/motion.mjs,
     clipForShot). Cut once into frames, and shown second, right after the
     story's own photograph. Never in the way: no clip is no clip. */
  const clip = clipForShot(story);
  if (clip) {
    try {
      const id = postNumber(clip.url), a = id ? await askX(id, { timeoutMs: 8000 }) : null;
      const file = a?.answered && a.video ? pickFile(a.files) : null;
      if (!file) say(`  clip: ${clip.url} — no video to be had`);
      else {
        const mp4 = join(dir, `${key}-clip.mp4`), frames = join(dir, `${key}-clip`);
        const res = await fetch(file.url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; newsreader)' }, signal: AbortSignal.timeout(30000) });
        if (!res.ok) throw new Error(`the video answered ${res.status}`);
        await writeFile(mp4, Buffer.from(await res.arrayBuffer()));
        await rm(frames, { recursive: true, force: true }); await mkdir(frames, { recursive: true });
        const from = Math.min(1, Math.max(0, (a.seconds || 4) - CLIP_SHOT) / 2);
        const r = ff(['-ss', String(from), '-t', String(CLIP_SHOT), '-i', mp4, '-an', '-vf', 'fps=30,scale=1080:-2', '-q:v', '4', join(frames, '%03d.jpg')]);
        const paths = r.status === 0 ? (await readdir(frames)).filter(f => f.endsWith('.jpg')).sort().map(f => join(frames, f)) : [];
        if (paths.length < 30) say(`  clip: ${clip.url} — could not be cut (${paths.length} frames)`);
        else {
          const still = paths[Math.floor(paths.length / 2)];
          kept.splice(1, 0, { path: still, url: clip.url, pageUrl: clip.page || null, ...sizeOf(still), hash: hashOf(still), middle: hashOf(still, true), thumb: thumbOf(still),
            clip: true, frames: paths, by: a.by || clip.by || '' });
          say(`  clip: ${clip.url} by @${a.by || clip.by} — ${paths.length} frames`);
        }
      }
    } catch (e) { say(`  clip: ${clip.url} — not fetched (${e.message})`); }
  }

  /* File pictures of the one the story is about (lib/newspics.mjs,
     fileWanted), to six in all — each marked FILE, each cut to as its name
     is said — and the place, said in words on the first shot. */
  const asked = titlesFor(told, { desk });
  if (!asked.length) return kept;
  let answer = null;
  try {
    const r = await fetch(wikiQuery(withNamesakes(asked.slice(0, 20).map(a => a.title))), { headers: { 'user-agent': BOT_AGENT }, signal: AbortSignal.timeout(20000) });
    if (r.ok) answer = await r.json(); else say(`  file pictures: Wikipedia answered ${r.status}`);
  } catch (e) { say(`  file pictures: Wikipedia did not answer (${e.message})`); }
  const why = [], gallery = [];
  // Somebody asked for by name is over and above the three: a city and two champions had left no room for Carlsen (2026-12-23).
  const files = filePictures(asked, answer, { why, gallery, most: MOST_FILE + (story.filesAlso || []).length, desk, text: [story.headline, story.display, ...(story.details || []), ...(story.more || []).flat(), ...told].filter(Boolean).join(' ') });
  why.forEach(w => say(`  file picture, none for ${w}`));
  for (const g of gallery) {
    try {
      const r = await fetch(galleryQuery(g.title), { headers: { 'user-agent': BOT_AGENT }, signal: AbortSignal.timeout(20000) });
      const pick = r.ok ? galleryPick(g, await r.json()) : null;
      if (pick) files.push(pick); else say(`  file picture, none further down the page of ${g.title}`);
    } catch (e) { say(`  file picture, ${g.title}'s page could not be read (${e.message})`); }
  }
  let k = 0;
  // The place is said in words on the first shot; its picture is not the news.
  kept.where = placeSaid(story.told?.length ? story : { ...story, told }, files);
  for (const f of files) {
    if (kept.length >= MOST_IN_REEL) break;
    // Three of the news itself are enough: a portrait from years ago, small and soft, came round three times in the Fraser-McGurk Reel (2026-12-22).
    // One asked for by name is wanted all the same: Sanju Samson was named over somebody else's face (2026-12-23).
    if (kept.filter(p => !p.file).length >= ENOUGH_NEWS && !(story.filesAlso || []).includes(f.name)) continue;
    if (passedOver(story, f.url)) continue;
    if (!fileWanted(f, story) && !(story.filesAlso || []).includes(f.name)) { say(`  file picture of ${f.title}: not the one the story is about${f.place ? ' (a place)' : ''}`); continue; }
    const raw = join(dir, `${key}-f${k}.raw`), out = join(dir, `${key}-f${k}.jpg`);
    k++;
    try {
      const { bytes } = await downloadImage(f.url, raw, {});
      if (bytes < 12_000 || !normalise(raw, out, cutFor(story, f.url))) { say(`  file picture of ${f.title}: could not be read (${bytes} bytes)`); continue; }
    } catch (e) { say(`  file picture of ${f.title}: not fetched (${e.message})`); continue; }
    say(`  file picture of ${f.title}: ${f.file}`);
    const pic = { path: out, url: f.url, pageUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(f.title.replace(/ /g, '_'))}`,
      ...sizeOf(out), hash: hashOf(out), middle: hashOf(out, true), thumb: thumbOf(out), file: true, name: f.name, role: f.role || '', ...(f.place ? { place: true } : {}), ...(f.person ? { person: true } : {}) };
    if (!pic.hash || kept.some(x => samePhoto(x, pic))) continue;
    kept.push(pic);
  }
  return kept;
}

/* ---- the sound ---- */

/* The voice at its places, and under it the news bed (lib/newsbed.mjs):
   from the first frame, a few dB under the voice and dipping further while
   it speaks — "keep the bed under the voice, and dip it" — to one track.
   The bed carries its own opening hit and its own end; nothing else is laid
   over it. */
/* The voice as a studio microphone and a broadcast chain would give it (the
   owner, 2026-12-20, of the calmer voice: "but it still sounds like ai"):
   the rumble under a voice taken off, a little body and presence, the
   sibilance a model overdoes softened, held even by a gentle compressor —
   and a room under it, very low, because a model's silence between
   sentences is the silence of nothing, and nobody speaks in that. */
export const VOICE_CHAIN = ['highpass=f=75', 'equalizer=f=180:t=q:w=1.1:g=1.5', 'equalizer=f=3200:t=q:w=1.4:g=2.5',
  'deesser=i=0.35', 'acompressor=threshold=0.09:ratio=2.6:attack=6:release=120:makeup=1.6',
  'aecho=0.9:0.5:11|23:0.05|0.03'].join(',');
async function mix({ open, parts: said, close, tl, variant, into, key }) {
  const voice = join(WORK, `${key}-voice.wav`);
  // The opener (a breaking story's), the report, the sign-off — each at its place.
  const parts = [[open, tl.voice.openAt], ...said.map((f, i) => [f, tl.voice.partsAt[i]]), [close, tl.voice.closeAt]].filter(([f, at]) => f && at != null);
  const ins = parts.flatMap(([f]) => ['-i', f]);
  const delays = parts.map(([, at], i) => { const ms = Math.round(at * 1000); return `[${i}]adelay=${ms}|${ms}[p${i}]`; }).join(';');
  ffOk([...ins, '-filter_complex',
    `${delays};${parts.map((_, i) => `[p${i}]`).join('')}amix=inputs=${parts.length}:normalize=0,${VOICE_CHAIN},aformat=sample_rates=44100:channel_layouts=stereo,apad,atrim=0:${tl.total}[v]`,
    '-map', '[v]', voice]);
  const music = join(WORK, `${key}-bed.wav`);
  await writeFile(music, wav(bed(tl.total, variant, { endAt: tl.endAt, hit: HIT })));
  ffOk(['-i', voice, '-i', music, '-filter_complex',
    `[1]aformat=sample_rates=44100:channel_layouts=stereo,volume=${VARIANTS[variant]?.level ?? 1}[m];`
    + '[0]asplit=2[v1][v2];[m][v1]sidechaincompress=threshold=0.02:ratio=4:attack=15:release=300[duck];'
    + '[duck][v2]amix=inputs=2:normalize=0:duration=first[pre];'
    + `anoisesrc=color=pink:amplitude=0.0012:sample_rate=44100:duration=${tl.total},lowpass=f=6000,aformat=channel_layouts=stereo[room];`
    + '[pre][room]amix=inputs=2:normalize=0:duration=first[mix]', '-map', '[mix]', '-t', String(tl.total), into]);
}

/* Say every line of every Reel at once: the model loads once. */
function sayAll(todo, env = {}) {
  const cmd = String(process.env.DV_SAY || '').trim();
  if (!cmd) throw new Error('there is no voice here (DV_SAY): moving Reels are made on the builder');
  const file = join(WORK, 'lines.json');
  return writeFile(file, JSON.stringify(todo)).then(() => {
    const [exe, ...rest] = cmd.split(/\s+/);
    const said = spawnSync(exe, [...rest, file], { encoding: 'utf8', maxBuffer: 1 << 24, cwd: ROOT, env: { ...process.env, DV_SPEED: String(PACE), ...env } });
    // Killed for saying too much (maxBuffer), or never started: a status of null is no success.
    if (said.error) throw new Error(`the voice could not be had: ${said.error.message}`);
    if (said.status) throw new Error(`the voice could not be had: ${String(said.stderr).slice(-600)}`);
    return Object.fromEntries(JSON.parse(said.stdout.trim().split('\n').pop()).map(x => [x.out, x.seconds]));
  });
}

/* What a listener hears in each line said (DV_HEAR: automation/lib/heard.py),
   {out: [[word, start, end], …]} — or null, never in the way. */
async function hearAll(todo) {
  const cmd = String(process.env.DV_HEAR || '').trim();
  if (!cmd || !todo.length) return null;
  const file = join(WORK, 'heard.json');
  await writeFile(file, JSON.stringify(todo));
  const [exe, ...rest] = cmd.split(/\s+/);
  const r = spawnSync(exe, [...rest, file], { encoding: 'utf8', maxBuffer: 1 << 24, cwd: ROOT });
  if (r.status) { say(`  the listener could not be had: ${String(r.stderr).slice(-300)}`); return null; }
  try { return JSON.parse(r.stdout.trim().split('\n').pop()); } catch { return null; }
}

/* Every Reel's lines said, and listened to. One with a line not heard as
   written is said again whole, in another take, and the better take kept: a
   line said again by itself comes back in another tone than its neighbours,
   and a second take is not always the better (2026-12-22). `reels` is
   [{ r, texts, outs }]; `also` the lines beside them (an opener, the
   sign-off). r.heard is how much of it a listener heard as written. */
/* Before it is listened to, a Reel is put to its pace: that of the one most watched, and none in a rush (lib/motion.mjs, matchedPace) — or, told as a storyteller tells it ("…-told"), each to its own pace and level (arcOf). */
const TOLD = VOICE.endsWith('-told');
const HIT = 0.35;                       // the bed's opening and closing hits, under a voice (lib/newsbed.mjs)
async function shaped(reels, outsOf, secs) {
  for (const x of reels) for (const [i, a] of (TOLD ? arcOf(x.texts) : matchedPace(x.texts, outsOf(x).map(f => secs[f])).map(pace => ({ gain: 0, pace }))).entries()) {
    const f = outsOf(x)[i], pace = a.pace; if (!existsSync(f) || (pace === 1 && !a.gain)) continue;
    const to = f.replace(/\.wav$/, '-arc.wav');
    ffOk(['-i', f, '-af', `atempo=${pace},volume=${a.gain}dB`, '-ar', '24000', '-ac', '1', to]);
    await copyFile(to, f); secs[f] = (secs[f] || 0) / pace;
  }
}
async function sayWell(reels, also = null) {
  const lines = also || reels.flatMap(x => x.texts.map((text, i) => ({ text: forSpeech(text), voice: VOICE, out: x.outs[i] })));
  const secs = await sayAll(lines); await shaped(reels, x => x.outs, secs);
  const heard = await hearAll(lines);
  if (!heard) return { secs, heard };
  const shares = (x, outs, s, h) => x.texts.map((t, i) => alignWords(pieces(t).flat(), h?.[outs[i]], s[outs[i]]).heardShare);
  const mean = a => a.reduce((n, v) => n + v, 0) / Math.max(1, a.length), good = a => Math.min(...a) + mean(a);
  for (const x of reels) { x.first = shares(x, x.outs, secs, heard); x.r.heard = mean(x.first); }
  // The voice has listened to itself and said each run up to four times (open_say.py), so only one still badly said.
  const again = reels.filter(x => x.r.heard < HEARD_ENOUGH);
  if (!again.length) return { secs, heard };
  say(`  said again in another take, a line not heard as written: ${again.map(x => x.r.post.id).join(', ')}`);
  const second = out => out.replace(/-p(\d+)\.wav$/, '-take2-p$1.wav');
  const redo = again.flatMap(x => x.texts.map((text, i) => ({ text: forSpeech(text), voice: VOICE, out: second(x.outs[i]), ...(x.r.tone ? { tone: x.r.tone } : {}) })));
  const secs2 = await sayAll(redo, { CB_SEED: '11' }); await shaped(again, x => x.outs.map(second), secs2);
  const heard2 = (await hearAll(redo)) || {};
  for (const x of again) {
    const outs2 = x.outs.map(second), now = shares(x, outs2, secs2, heard2);
    if (good(now) <= good(x.first)) { say(`  ${x.r.post.id}: the first take was the better`); continue; }
    for (const [i, out] of x.outs.entries()) { await copyFile(outs2[i], out); secs[out] = secs2[outs2[i]]; heard[out] = heard2[outs2[i]]; }
    x.r.heard = mean(now);
  }
  return { secs, heard };
}

/* The last listen (lib/motion.mjs, earOf): the finished films, music and all, heard by a better listener than the one
   the voice hears itself with. DV_EAR is its command; here, automation/ear-setup.sh puts it where it is looked for.
   {film: [[word, second], …]}, or null where it cannot be had — never in the way of the making. */
const EAR = 'work/voice/ear';
export const earCommand = () => String(process.env.DV_EAR || '').trim()
  || (existsSync(join(ROOT, EAR, 'tokens.txt')) ? `${existsSync(join(ROOT, EAR, 'py/bin/python')) ? join(ROOT, EAR, 'py/bin/python') : 'python3'} automation/lib/ear.py ${EAR}` : null);
async function listenTo(films) {
  const cmd = earCommand();
  if (!cmd || !films.length) return null;
  await mkdir(WORK, { recursive: true });
  const file = join(WORK, `films-${process.pid}.json`), [exe, ...rest] = cmd.split(/\s+/);
  await writeFile(file, JSON.stringify(films));
  const r = spawnSync(exe, [...rest, file], { encoding: 'utf8', maxBuffer: 1 << 24, cwd: ROOT });
  if (r.status !== 0) { say(`  the last listener could not be had: ${String(r.stderr || r.error?.message).slice(-300)}`); return null; }
  try { return JSON.parse(r.stdout.trim().split('\n').pop()); } catch { return null; }
}
/* What was made, listened to; one with something wrong in it is said and made again once, from another take, and the
   better of the two is kept, with what is still wrong written on it (badlySaid: it is not offered, and is made again). */
/* What a film says last: its own question, not "Follow us for more." Listened for the wrong words, every one with a question was said
   and made a second time, eight minutes each, and none was better for it (seven of seven on 2026-12-27). Pure. */
export const endedOn = m => (m?.explain ? null : m?.said?.signOff || SIGN_OFF);
async function lastListen(made, again) {
  const hear = async ms => {
    const heard = await listenTo(ms.map(m => m.film));
    if (heard) for (const m of ms) (m.motion || m.explain).ear = earOf({ told: m.said.told, parts: m.said.parts, signOff: endedOn(m), heard: heard[m.film], seconds: m.seconds });
    return !!heard;
  };
  if (!made.length || !await hear(made)) return made;
  const ear = m => (m.motion || m.explain).ear, bad = made.filter(m => ear(m).bad.length);
  for (const m of made) say(`  listened to ${m.of}${m.explain ? ' (5 Ws)' : ''}: ${Math.round(100 * ear(m).heard)}% heard${ear(m).bad.length ? ` — ${ear(m).bad.join('; ')}` : ', nothing wrong'}`);
  if (!bad.length) return made;
  process.env.CB_SEED = String(Number(process.env.CB_SEED || 7) + 1000);
  const second = await again(bad);
  await hear(second);
  return made.map(m => {
    const n = second.find(x => x.edition === m.edition && x.of === m.of && !x.explain === !m.explain);
    if (!n || !ear(n)) return m;
    const better = ear(n).bad.length < ear(m).bad.length || (ear(n).bad.length === ear(m).bad.length && ear(n).heard > ear(m).heard);
    say(`  ${m.of}: said again — ${ear(n).bad.length ? ear(n).bad.join('; ') : 'nothing wrong now'}${better ? '' : ' (the first was the better)'}`);
    return better ? n : m;
  });
}

/* ---- the film ---- */

/* Draw a Reel: its frames, and under them a soundtrack — the one handed over
   (`audio`: the voice with its music), or else music made here. */
export async function draw(chrome, port, s, outFile, coverFile, { audio = null, page: pageName = 'motion-frame.html', coverAt: coverSecs = null, first = null } = {}) {
  const tl = s.timeline, frames = Math.round(tl.total * FPS);
  const music = audio || join(tmpdir(), `moving-${process.pid}-${Date.now()}.wav`);
  if (!audio) await writeFile(music, wav(score(tl)));
  const proc = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', 'pipe:0', '-i', music,
    '-map', '0:v', '-map', '1:a',
    // As the round-up: JPEG's full range turned into video's, and said.
    '-vf', 'scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=pc:out_range=tv,format=yuv420p',
    '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.1', '-preset', 'medium', '-crf', '22',
    '-pix_fmt', 'yuv420p', '-r', String(FPS), '-g', String(FPS * 2),
    // Instagram plays Reels at about -14 LUFS; so is this.
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=7', '-c:a', 'aac', '-b:a', '160k', '-ar', '44100',
    '-t', String(tl.total), '-movflags', '+faststart', outFile], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  proc.stderr.on('data', d => { err += d; });
  const done = new Promise((res, rej) => {
    proc.on('error', e => rej(new Error(`ffmpeg could not be started: ${e.message}`)));
    proc.on('close', c => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}: ${err.trim().split('\n').slice(-2).join(' | ')}`))));
  });
  proc.stdin.on('error', () => {});
  // The 5 Ws are drawn by a page of their own (automation/explain-frame.html).
  const page = await openPage(chrome.port, `http://127.0.0.1:${port}/automation/${pageName}`, { patience: 120000 });
  try {
    let ready = false;
    for (let i = 0; i < 150 && !ready; i++) {
      try { ready = await page.evaluate("typeof window.dvLoad === 'function'"); } catch {}
      if (!ready) await new Promise(r => setTimeout(r, 200));
    }
    if (!ready) throw new Error('the page never became ready to draw');
    const info = await page.evaluate(`window.dvLoad(${JSON.stringify(s)})`, true);
    if (!info?.ok) say('  !! WEB FONTS DID NOT LOAD — the Reel is in a fallback face');
    const coverAt = Math.round((coverSecs ?? (tl.numberAt != null ? 1.1 : 0.6)) * FPS);
    for (let f = 0; f < frames; f++) {
      const url = await page.evaluate(`window.dvFrame(${(f / FPS).toFixed(4)}, 0.93)`);
      if (!url || !url.startsWith('data:image/jpeg')) throw new Error(`frame ${f} did not draw`);
      // Its cover is its first frame (lib/covers.mjs): what Threads shows for it.
      const bytes = f === 0 && first ? first : Buffer.from(url.split(',')[1], 'base64');
      if (f === (first ? 0 : coverAt)) await writeFile(coverFile, bytes);
      if (!proc.stdin.write(bytes)) await new Promise(r => proc.stdin.once('drain', r));
    }
    if (page.errors.length) say(`  page errors: ${page.errors.slice(0, 3).join(' | ')}`);
  } finally {
    page.close();
    proc.stdin.end();
  }
  await done;
  if (!audio) await rm(music, { force: true });
  // Read back: the shape Instagram takes.
  const p = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height', '-show_entries', 'format=duration', '-of', 'json', outFile], { encoding: 'utf8' });
  const j = JSON.parse(p.stdout || '{}');
  const v = (j.streams || []).find(x => x.codec_type === 'video'), a = (j.streams || []).find(x => x.codec_type === 'audio');
  const secs = Number(j.format?.duration || 0);
  if (!v || v.width !== 1080 || v.height !== 1920 || v.codec_name !== 'h264' || !a || Math.abs(secs - tl.total) > 0.3)
    throw new Error(`the Reel is not in a shape Instagram takes (${JSON.stringify({ v, a, secs })})`);
  return secs;
}

/* How much a stretch of a film moves (lib/better.mjs, STIRS): ten pictures a second, small and grey, each taken from the
   next. From just after its first frame, which is its cover. Null where it cannot be read. */
export function stirOf(film, from = 0.05, seconds = 1) {
  const p = spawnSync('ffmpeg', ['-hide_banner', '-ss', String(from), '-t', String(seconds), '-i', film, '-vf',
    'fps=10,scale=180:320,format=gray,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-f', 'null', '-'], { encoding: 'utf8' });
  const v = [...String(p.stdout || '').matchAll(/YAVG=([\d.]+)/g)].map(m => Number(m[1]));
  return v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2) : null;
}

/* The cover of a Reel being made, from a picture already fetched for it; null
   (a frame of the film stands for it, as before) where it cannot be drawn. */
/* The owner's own film; a photograph of the news; or, where every one is older than it, the first off a page named for the
   story, marked FILE — a cover of words alone was all the sewer workers' families had (2026-12-24). Pure. */
// (And the one it was said to open on, before any of those: scenes.mjs --open. The night sky's Reel opened on an hour of satellites over Chile and had a stack of them in a hold on its cover, 2026-12-24.)
export const coverPick = (pics, open = null, who = null) => pics.find(p => p.own) || (open && pics.find(p => !p.clip && String(p.url || '').includes(open))) || (who && pics.find(p => !p.file && !p.clip && namesThem(p.url, who))) || pics.find(p => !p.file && !p.clip) || pics.find(p => p.file && !p.name && !p.clip) || null;
async function coverFor(chrome, port, { story, five = false, desk, pics }) {
  const title = coverTitle(story, five), pic = coverPick(pics, story?.openWith, whoLeads(story?.display || story?.headline));
  try {
    const bytes = await drawCover(chrome, port, coverOf({ five, title, desk, photo: pic ? `/${pic.path.slice(ROOT.length + 1)}` : null, file: !!pic && (!!pic.file || oldPicture(story, pic.url)), hold: pic && !pic.plate ? holdFor(story, pic.url) || facesIn([pic.path])[0] : null }));
    return { bytes, key: coverKey(title) };
  } catch (e) { say(`  its cover was not drawn — ${e.message}`); return { bytes: null, key: null }; }
}

/* Make the Reels of `jobs` ({edition, post}) into `outDir(job)`: pictures
   first (fetched), then every line said at once, then each mixed and drawn.
   Returns what was made, and why anything was not. */
/* The voice of a Reel made already, when only its pictures are to change: the
   words and how they were said are kept beside the film (moving-voice.json),
   and the sound is the film's own — the voice and its music do not know which
   picture is on. On 2026-12-22 seven Reels were made again for one picture
   each, and twenty minutes of each was the voice saying the same words.
   null when there is none, or its words or its voice are not these. */
/* A drawing with the time each thing in it comes in, as it is said (lib/scenes.mjs, sceneBeats). */
const beating = (tl, drawn, pic) => {
  const scene = pinned(drawn);
  const k = (tl.cuts || []).findIndex(c => c.pic === pic); if (k < 0) return scene;
  // One cut on itself (lib/motion.mjs, cutIn) is still being drawn after that cut.
  const next = tl.cuts.slice(k + 1).find(c => c.pic !== pic || c.move !== 'behind');
  const beats = sceneBeats(tl, scene, tl.cuts[k].at, next?.at ?? tl.endAt);
  return beats ? { ...scene, beats } : scene;
};
export const VOICE_FILE = 'moving-voice.json';
/* One taken off for its picture goes with its film, and it was said all over again: thirteen minutes of the sixteen it took
   the sewer workers' to come back without one photograph (2026-12-24). Its sound is put by, and used when it is made again. */
export const SOUND_FILE = 'moving-sound.m4a';
/* The Reel's photographs, each of them whole, on one sheet beside the film for whoever looks at it. A film shows the middle of a
   picture: a news channel's own mark stood at the edge of the one Jaiswal's Reel opened on, and it was seen in the ninth
   making, on the last page (2026-12-24). Numbered as they are in the Reel. False where it could not be drawn. Each is put into
   the same kind of colour first: a page with a PNG or a black-and-white picture among its JPEGs came out with only the last
   one on it, the sheet being begun again wherever the kind changed (2026-12-24). */
export const WHOLE_FILE = 'moving-pictures.jpg';
// A trial's film has another name: the sheet was then written over the film itself, and two samples of the voice came back with no voice (29 December 2026).
export const sheetFor = film => (/moving\.mp4$/.test(film) ? film.replace(/moving\.mp4$/, WHOLE_FILE) : film.replace(/\.mp4$/, '-pictures.jpg'));
export async function wholeSheet(paths, into) {
  const dir = join(WORK, `whole-${process.pid}-${Date.now()}`); await mkdir(dir, { recursive: true });
  try {
    for (const [i, p] of paths.entries()) ffOk(['-i', p, '-vf', `scale=560:372:force_original_aspect_ratio=decrease,pad=568:380:(ow-iw)/2:(oh-ih)/2:color=0xF4F1EA,drawbox=x=0:y=0:w=${24 + 14 * String(i).length}:h=30:color=yellow:t=fill,drawtext=text='${i}':x=10:y=5:fontsize=22:fontcolor=black,setsar=1,format=yuvj420p`, '-frames:v', '1', join(dir, `${String(i).padStart(2, '0')}.jpg`)]);
    if (!paths.length) return false;
    ffOk(['-framerate', '1', '-i', join(dir, '%02d.jpg'), '-vf', `tile=${Math.min(4, paths.length)}x${Math.ceil(paths.length / 4)}`, '-frames:v', '1', '-q:v', '5', into]); return existsSync(into);
  } finally { await rm(dir, { recursive: true, force: true }); }
}
export function keepSound(film, { run = spawnSync } = {}) {
  const dir = dirname(film), sound = join(dir, SOUND_FILE);
  if (!existsSync(film) || !existsSync(join(dir, VOICE_FILE))) return false;
  const p = run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', film, '-vn', '-c:a', 'copy', sound], { encoding: 'utf8' });
  return p.status === 0 && existsSync(sound);
}
/* The tone a Reel is told in (lib/open_say.py, TONES): softer under the quiet music of a death, brighter under the light music of good
   news or sport, the usual one for the rest. The owner, 29 December 2026, having heard each both ways: "Use 2 and 4". Pure. */
export const toneFor = variant => (variant === 'sombre' ? 'soft' : variant === 'light' ? 'bright' : null);
export function sameVoice(kept, { told, voice, variant = null, signOff = SIGN_OFF }) {
  return !!kept && (!variant || (kept.tone || null) === toneFor(variant)) && (kept.signOff || SIGN_OFF) === signOff && kept.voice === voice && kept.pace === PACE && kept.cut === CUT && JSON.stringify(kept.told) === JSON.stringify(told) && (!variant || kept.variant === variant)
    && (kept.parts || []).length === told.length && kept.parts.every(p => p.seconds > 0) && kept.close > 0;
}
async function keptVoice(at, told, key, variant, signOff) {
  const dir = join(ROOT, dirname(at.post.files[0])), film = join(dir, 'moving.mp4');
  const kept = await readJson(join(dir, VOICE_FILE), null);
  // The film's own sound; or, for one taken off for a picture, the sound put by as its film went (keepSound).
  const from = [film, join(dir, SOUND_FILE)].find(f => existsSync(f));
  if (!sameVoice(kept, { told, voice: VOICE, variant, signOff }) || !from) return null;
  const sound = join(WORK, `${key}-kept.wav`);
  const p = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', from, '-vn', '-c:a', 'pcm_s16le', sound], { encoding: 'utf8' });
  return p.status === 0 && existsSync(sound) ? { ...kept, sound } : null;
}
async function makeAll(jobs, outDir) {
  await mkdir(WORK, { recursive: true });
  const ready = [];
  for (const j of jobs) {
    const edition = await load(ROOT, j.edition).catch(() => null);
    const at = edition && find(edition, j.post);
    if (!at?.story || at.story.withdrawn) { say(`  ${j.edition} ${j.post}: no longer on offer`); continue; }
    // A trial may be of another telling, in a file of its own: the list is left as it is.
    const other = join(ROOT, 'trial/told', `${j.edition}--${j.post}.json`);
    if (j.trial && existsSync(other)) { const t = JSON.parse(await readFile(other, 'utf8')); at.story = { ...at.story, hook: t.hook, told: t.told, ours: at.story.ours || t.told[0] }; }
    const key = `${j.edition}-${j.post}`;
    // Its telling taken back after the plan was made: no Reel is made of the lines left (the Assam tribunal, 2026-12-22).
    if (!(at.story.told || []).length) { say(`  ${j.post}: its telling was taken back`); continue; }
    // What the voice tells, a sentence at a time (lib/motion.mjs, narrationOf).
    const told = narrationOf(at.story);
    if (!told.length) { say(`  ${j.post}: nothing to tell`); continue; }
    AGED.length = 0;
    const pics = await picturesFor(edition, at.story, at.post, key, { told, desk: at.section.id });
    /* Who is in a picture (scenes.mjs --who): it is shown as that name is said, with the name under it, and not again.
       The doctor's lawyer stood there, near, as the voice said "a psychiatrist, a psychologist and two nurses" had been
       convicted (Maradona, 2026-12-22): nobody is shown under words that are not about them. */
    for (const p of pics) { const w = (at.story.pictureWho || []).find(x => String(p.url).includes(x.match)); if (w) p.who = { name: w.name, role: w.role, at: w.at ?? 0.5, ...(/ and /.test(w.name) ? { both: true } : {}) }; }
    if (!pics.length) { say(`  ${j.post}: no picture to move`); TRIED.push({ edition: j.edition, post: j.post, why: whyNoPicture(AGED.length) }); continue; }
    for (const p of pics) lift(p);
    const view = { ...at.story, ours: told.join(' '), line: at.story.ours };
    // (A voice with something wrong in it is not kept.)
    const was = (at.section.posts || []).find(p => p.id === movingIdOf(at.post.id))?.motion;
    const kept = j.fresh || badlySaid(was) ? null : await keptVoice(at, told, key, variantFor(moodOf(at.story, at.section.id), { breaking: edition.kind === 'breaking' }), signOffOf(at.story, endingOf(at.story)));
    if (kept) say(`  ${j.post}: its voice is kept; only the pictures are new`);
    const tone = j.trial && /-(?:soft|bright)$/.test(VOICE) ? null : toneFor(variantFor(moodOf(at.story, at.section.id), { breaking: edition.kind === 'breaking' }));
    ready.push({ ...j, ...at, edition, key, pics, view, kept, tone, ...(kept ? { heard: kept.heard } : {}),
      // A hook is a better opening than being told that it is breaking news; the strap says so.
      open: edition.kind === 'breaking' && !at.story.hook ? join(WORK, `${key}-open.wav`) : null,
      told, parts: told.map((_, i) => join(WORK, `${key}-p${i}.wav`)), signOff: signOffOf(at.story, endingOf(at.story)), close: join(WORK, `${key}-close.wav`) });
  }
  if (!ready.length) return [];
  // The headline is not read: it is written for the eye (lib/motion.mjs, voicedTimeline).
  const fresh = ready.filter(r => !r.kept);
  const lines = [...fresh.flatMap(r => [
    ...(r.open ? [{ text: OPENER, voice: VOICE, out: r.open }] : []),
    ...r.told.map((text, i) => ({ text: forSpeech(text), voice: VOICE, out: r.parts[i], ...(r.tone ? { tone: r.tone } : {}) })),
    { text: forSpeech(r.signOff), voice: VOICE, out: r.close, ...(r.tone ? { tone: r.tone } : {}) }])];
  /* Listened to (the owner, 2026-12-20: "i want improvement in everything"):
     the captions are put on the words as they are said, and a Reel whose
     voice garbled or cut short a line is said again (sayWell). */
  const { secs, heard } = fresh.length ? await sayWell(fresh.map(r => ({ r, texts: r.told, outs: r.parts })), lines) : { secs: {}, heard: null };
  // The question at the end at the pace of the rest: by itself a model hurries a short line.
  for (const r of fresh) { const [pace] = matchedPace([r.signOff], [secs[r.close] || 0]); if (pace === 1 || !existsSync(r.close)) continue; const to = r.close.replace(/\.wav$/, '-arc.wav'); ffOk(['-i', r.close, '-af', `atempo=${pace}`, '-ar', '24000', '-ac', '1', to]); await copyFile(to, r.close); secs[r.close] /= pace; }
  const made = [];
  /* Eight builders, a Reel each, all took the look after the last one made: seven in a row alike (2026-12-24). Each begins
     as many looks on as its place among them. */
  let look = await lastLook();
  for (let i = Number(String(process.env.DV_SHARE || '0').split('/')[0]) || 0; i > 0; i--) look = nextLook(look);
  const { server, port } = await serve(ROOT);
  const chrome = await launchChrome({ port: 9361 });
  try {
    for (const r of ready) {
      try {
        const said = r.kept ? { open: r.kept.open, close: r.kept.close, parts: r.kept.parts }
          : { open: r.open ? secs[r.open] || 0 : 0, close: secs[r.close] || 0, parts: r.told.map((text, i) => ({ seconds: secs[r.parts[i]] || 0,
            ...(heard?.[r.parts[i]] ? { times: alignWords(pieces(text).flat(), heard[r.parts[i]], secs[r.parts[i]]).times } : {}) })) };
        const people = titlesFor(r.told, { desk: r.section?.id }), opening = openingOf(r.pics.map(p => ({ own: p.own || (p.free && !p.file), file: p.file, url: p.url, light: lightOf(p.path) })), r.story.openWith, whoLeads(r.story.display || r.story.headline));
        const tl = voicedTimeline(r.view, { open: said.open, close: said.close,
          ...(TOLD ? { rests: arcOf(r.told).map(a => a.rest) } : {}),
          pictures: [...r.pics.map((p, i) => { const face = i && !p.who && !p.file && !p.own && !p.free ? faceIn(p.url, people) : null, cue = cueFor(r.story.pictureAt, p), more = cuesFor(r.story.pictureAt, p).filter(x => x !== cue);
            return { name: p.who?.name || (p.file ? p.name : face), once: cue ? !cue.again : !!(p.who || p.own || p.free || p.person || face), ...(more.length ? { more: more.map(x => ({ say: x.say, word: x.word })) } : {}), ...(cue ? { cue: { say: cue.say, word: cue.word }, ...(p.who || p.own || p.person || face ? {} : { set: true }) } : {}),
              ...(p.who ? { whole: true } : {}), ...(p.file || oldPicture(r.story, p.url) ? { old: true } : {}), ...(i === opening ? { open: true } : {}) }; }), ...(r.story.scenes || []).map(scene => ({ scene: r.story.plate || staysFor(scene, r.story, whoLeads(r.story.display || r.story.headline)) ? { ...scene, stay: true } : scene }))],
          parts: r.told.map((text, i) => ({ text, ...said.parts[i] })) });
        const mood = moodOf(r.story, r.section.id);
        const variant = variantFor(mood, { breaking: r.edition.kind === 'breaking' });
        const audio = r.kept ? r.kept.sound : join(WORK, `${r.key}-mix.wav`);
        if (!r.kept) await mix({ open: r.open, parts: r.parts, close: r.close, tl, variant, into: audio, key: r.key });
        const web = r.pics.map(p => `/${p.path.slice(ROOT.length + 1)}`);
        const desk = r.edition.kind === 'breaking' ? 'BREAKING NEWS' : r.story.category || r.section.label;
        // (A drawn Reel is a card on its own colour, whatever the turn: its colours are what differ from one to the next.)
        const turn = nextLook(look); if (!r.story.plate) look = turn;
        const ours = r.story.scenes || [], where = r.story.where === 'none' ? null : r.story.where || r.pics.where || null, checked = newsroomsOf(r.story);
        // It counts only where it is seen: never on an old picture (motion-frame.html, whereFrom).
        const whereSeen = where && (r.story.plate || tl.cuts.some(c => c.at >= (tl.hook?.until || 0) - 0.01 && c.at < tl.endAt && r.pics[c.pic] && !r.pics[c.pic].file && !oldPicture(r.story, r.pics[c.pic].url))) ? where : null;
        const whereOn = whereSeen && !r.story.plate ? strapOn(tl.cuts, tl.hook ? tl.hook.until + HOOK_LIFT / 2 : 0.35, { old: i => !!r.pics[i] && (!!r.pics[i].file || oldPicture(r.story, r.pics[i].url)), drawn: i => i >= r.pics.length }) : null;
        const whereShown = whereSeen && (r.story.plate || strapTrue(whereOn, opening, r.pics, r.story.whereOn)) ? whereSeen : null;
        if (whereSeen && !whereShown) say(`  “${where}” is not written: the photograph it would stand on is not known to be of there (scenes.mjs --where "Place · day|part of its address")`);
        const faces = facesIn(r.pics.map(p => (p.plate || p.clip ? null : p.path)));
        const s = specOf(r.view, { desk, open: opening, photo: web[0], photos: [...web, ...ours.map(() => null)], scenes: [...web.map(() => null), ...ours.map((sc, i) => beating(tl, sc, r.pics.length + i))], files: r.pics.map(p => !!p.file || oldPicture(r.story, p.url)),
          straps: r.pics.map(p => p.who || (p.file && (p.role || p.person) ? { name: p.name, role: p.role || '' } : null)), timeline: tl, look: r.story.plate ? 'frame' : look,
          faces, heads: faces.heads || null,
          holds: r.pics.map(p => (r.story.pictureHold || []).find(x => String(p.url || '').includes(x.match))?.at ?? null), tops: r.pics.map(p => (r.story.pictureHold || []).find(x => String(p.url || '').includes(x.match))?.top ?? null),
          clips: r.pics.map(p => (p.clip ? { frames: p.frames.map(f => `/${f.slice(ROOT.length + 1)}`), by: p.by, fps: p.fps || 30, own: !!(p.own || p.free) } : null)),
          where, ask: endingOf(r.story), checked, calm: variant === 'sombre', marks: markedAt(wholeOf(r.story), r.told, tl.voice.partsAt) });
        const dir = outDir(r);
        await mkdir(dir.root, { recursive: true });
        const face = await coverFor(chrome, port, { story: r.story, desk, pics: r.pics });
        const seconds = await draw(chrome, port, s, dir.film, dir.cover, { audio, first: face.bytes });
        const sheet = sheetFor(dir.film), sheeted = r.story.plate ? false : await wholeSheet(r.pics.map(p => p.path), sheet).catch(() => false);
        const gone = await goneOf(r.story); gone.forEach(u => say(`  🔴 a fact of it rests on an address that is not there: ${u}`));
        made.push({ ...(sheeted ? { sheet } : {}), coverKey: face.key, said: { voice: VOICE, pace: PACE, cut: CUT, told: r.told, signOff: r.signOff, variant, ...((r.kept ? r.kept.tone : r.tone) ? { tone: r.kept ? r.kept.tone : r.tone } : {}), heard: r.heard ?? null, ...said },
          edition: r.edition.id, section: r.section.id, of: r.post.id, story: r.post.story, film: dir.film, cover: dir.cover,
          seconds, mood, music: `news bed, ${variant}`, pictures: r.pics.length,
          motion: { script: scriptOf(r.story), headline: r.story.display || r.story.headline, figures: s.numbers.map(n => n.n),
                    voice: VOICE, ...((r.kept ? r.kept.tone : r.tone) ? { tone: r.kept ? r.kept.tone : r.tone } : {}), pace: PACE, cut: CUT, form: FORM, signOff: r.signOff, asked: askedOf(r.story), ...(r.story.pagesAt ? { pagesAt: r.story.pagesAt } : {}), ...(r.story.send ? { send: r.story.send } : {}), better: betterOf('news', FORM), ...(gone.length ? { gone } : {}), measured: { ...measure('news', { tl, words: r.told.join(' ').split(/\s+/).length, widths: r.pics.map(p => p.width || 0), asks: asksOf(r.story), where: whereShown, checked, drawn: !!r.story.plate, ours: [...r.pics.map((p, i) => (p.own || p.plate ? i : -1)), ...ours.map((_, i) => r.pics.length + i)].filter(i => i >= 0) }), stir: stirOf(dir.film), quiet: variant === 'sombre' }, hook: r.story.hook || null, ...(whereOn != null ? { strap: { where, on: whereOn, opens: tl.cuts[0]?.pic ?? 0 } } : {}), heard: r.heard ?? null, look: r.story.plate ? 'frame' : look, mood, music: `news bed, ${variant}`, shown: (tl.cuts || []).map(c => [Math.round(c.at * 10) / 10, c.pic]), partsAt: (tl.voice?.partsAt || []).map(x => Math.round(x * 10) / 10), narration: r.told.join(' '), ...(ours.length ? { scenes: ours } : {}), ...(r.story.plate ? { plate: r.story.plate } : {}),
                    pictures: r.pics.map(p => ({ url: p.url, pageUrl: p.pageUrl, ...(p.hash ? { look: lookOf(p.hash), middle: lookOf(p.middle) } : {}), ...(p.file || oldPicture(r.story, p.url) ? { file: true, name: p.name } : {}), ...(p.who ? { who: p.who.name, whoAt: p.who.at } : {}), ...(p.clip ? { clip: true, by: p.by } : {}) })) },
        });
        say(`  ${r.edition.id} ${r.post.id}: ${Math.round(seconds)} s, ${r.pics.length} picture(s), ${mood}, news bed ${variant}, the ${look} look`);
      } catch (e) { say(`  ${r.post.id}: not made — ${e.message}`); }
    }
  } finally { await closeChrome(chrome); server.close(); }
  return made;
}

/* How many times a job's Reel was made and was not well said. */
async function triedBefore(j) {
  const at = find(await load(ROOT, j.edition).catch(() => null) || { sections: [] }, j.post);
  const was = (at?.section?.posts || []).find(p => p.id === (j.kind === 'five' ? fiveIdOf : movingIdOf)(j.post)), m = was?.motion || was?.explain;
  return badlySaid(m) ? m.tries || 1 : 0;
}

/* The 5 Ws (lib/explain.mjs; the owner, 2026-12-21: "more productive reels
   like i made today" … "I want both"): the script written for the story,
   said line by line in the same voice, the captions on the words as heard,
   the story's own pictures where it has them, drawn on paper by
   automation/explain-frame.html under the voice and our news sound. */
const FIVE_PICTURES = 4;
async function makeFive(jobs, outDir) {
  if (!jobs.length) return [];
  await mkdir(WORK, { recursive: true });
  const maps = JSON.parse(await readFile(join(ROOT, 'automation/explain/maps.json'), 'utf8'));
  const icons = JSON.parse(await readFile(join(ROOT, 'automation/explain/icons.json'), 'utf8')).icons;
  const ready = [];
  for (const j of jobs) {
    const edition = await load(ROOT, j.edition).catch(() => null);
    const at = edition && find(edition, j.post);
    // A trial's script may be in a file of its own (fivew.mjs --out), the list left as it is.
    const trialFile = join(ROOT, 'trial/five', `${j.edition}--${j.post}.json`);
    const five = j.trial && existsSync(trialFile) ? JSON.parse(await readFile(trialFile, 'utf8')) : at?.story?.fivew;
    if (!five || at.story.withdrawn) { say(`  ${j.edition} ${j.post}: no 5 Ws to make`); continue; }
    const key = `${j.edition}-${j.post}-5w`;
    const lines = linesOf(five);
    // Its pictures as a moving Reel's are found and checked — none, and it is drawn on paper alone.
    let pics = [];
    if (at.story.photo && !at.story.noPhoto) {
      try { pics = (await picturesFor(edition, at.story, at.post, key, { told: lines.map(l => l.text), desk: at.section.id })).filter(p => !p.clip).slice(0, FIVE_PICTURES); }
      catch (e) { say(`  ${j.post}: its pictures could not be had (${e.message}); on paper alone`); }
    }
    // Named as a news Reel's sentences are ("-p3.wav"), so the voice reads them whole, in
    // one breath after another (chatterbox_say.py, reel_of): "-l3.wav" was each by itself.
    ready.push({ ...j, ...at, edition, key, five, lines, pics, outs: lines.map((_, i) => join(WORK, `${key}-p${i}.wav`)) });
  }
  if (!ready.length) return [];
  const { secs, heard } = await sayWell(ready.map(r => ({ r, texts: r.lines.map(l => l.text), outs: r.outs })));
  const made = [];
  const { server, port } = await serve(ROOT);
  const chrome = await launchChrome({ port: 9362 });
  try {
    for (const r of ready) {
      try {
        const tl = explainTimeline(r.five, r.outs.map(o => secs[o] || 0), r.outs.map(o => heard?.[o] || null));
        const mood = moodOf(r.story, r.section.id);
        const variant = variantFor(mood, { breaking: r.edition.kind === 'breaking' });
        const audio = join(WORK, `${r.key}-mix.wav`);
        await mixAt({ files: r.outs, at: tl.voice, total: tl.total, variant, into: audio, key: r.key, endAt: tl.parts.find(p => p.w === 'end').at });
        const web = r.pics.map(p => `/${p.path.slice(ROOT.length + 1)}`);
        const spec = specOfFive(r.five, { timeline: tl, photos: web, files: r.pics.map(p => !!p.file), maps, icons, ask: endingOf(r.story) });
        const dir = outDir(r);
        await mkdir(dir.root, { recursive: true });
        const film = dir.film.replace(/moving\.mp4$/, 'moving-5w.mp4'), cover = dir.cover.replace(/moving-cover\.jpg$/, 'moving-5w-cover.jpg');
        const face = await coverFor(chrome, port, { story: { ...r.story, fivew: r.five }, five: true, desk: r.section.label, pics: r.pics });
        const seconds = await draw(chrome, port, spec, film, cover, { audio, page: 'explain-frame.html', coverAt: 1, first: face.bytes });
        made.push({ coverKey: face.key,
          kind: 'five', said: { told: r.lines.map(l => l.text), parts: r.outs.map(o => ({ seconds: secs[o] || 0 })) },
          edition: r.edition.id, section: r.section.id, of: r.post.id, story: r.post.story, film, cover,
          seconds, mood, music: `news bed, ${variant}`, pictures: r.pics.length,
          explain: { script: scriptOfFive(r.five), voice: VOICE, pace: PACE, form: FIVE_FORM, better: betterOf('five', FIVE_FORM), measured: measure('five', { tl, words: r.lines.map(l => l.text).join(' ').split(/\s+/).length, widths: r.pics.map(p => p.width).filter(Boolean), asks: asksOf(r.story) }), heard: r.heard ?? null, mood, music: `news bed, ${variant}`, hook: r.five.hook,
                     narration: r.lines.map(l => l.text).join(' '),
                     pictures: r.pics.map(p => ({ url: p.url, pageUrl: p.pageUrl, ...(p.hash ? { look: lookOf(p.hash), middle: lookOf(p.middle) } : {}), ...(p.file ? { file: true, name: p.name } : {}) })) },
        });
        say(`  ${r.edition.id} ${fiveIdOf(r.post.id)}: ${Math.round(seconds)} s, ${r.pics.length} picture(s), ${mood}, news bed ${variant}`);
      } catch (e) { say(`  ${fiveIdOf(r.post.id)}: not made — ${e.message}`); }
    }
  } finally { await closeChrome(chrome); server.close(); }
  return made;
}

/* The voice's lines, each at its time, through the broadcast chain, over our news sound. */
async function mixAt({ files, at, total, variant, into, key, endAt }) {
  const voice = join(WORK, `${key}-voice.wav`);
  const parts = files.map((f, i) => [f, at[i]]).filter(([f, t]) => f && t != null && existsSync(f));
  // Many lines: mixed in groups, as ffmpeg takes only so many inputs well.
  const ins = parts.flatMap(([f]) => ['-i', f]);
  const delays = parts.map(([, t], i) => { const ms = Math.round(t * 1000); return `[${i}]adelay=${ms}|${ms}[p${i}]`; }).join(';');
  ffOk([...ins, '-filter_complex',
    `${delays};${parts.map((_, i) => `[p${i}]`).join('')}amix=inputs=${parts.length}:normalize=0,${VOICE_CHAIN},aformat=sample_rates=44100:channel_layouts=stereo,apad,atrim=0:${total}[v]`,
    '-map', '[v]', voice]);
  const music = join(WORK, `${key}-bed.wav`);
  await writeFile(music, wav(bed(total, variant, { endAt, hit: HIT })));
  ffOk(['-i', voice, '-i', music, '-filter_complex',
    `[1]aformat=sample_rates=44100:channel_layouts=stereo,volume=${(VARIANTS[variant]?.level ?? 1) * 0.8}[m];`
    + '[0]asplit=2[v1][v2];[m][v1]sidechaincompress=threshold=0.02:ratio=4:attack=15:release=300[duck];'
    + '[duck][v2]amix=inputs=2:normalize=0:duration=first[pre];'
    + `anoisesrc=color=pink:amplitude=0.0012:sample_rate=44100:duration=${total},lowpass=f=6000,aformat=channel_layouts=stereo[room];`
    + '[pre][room]amix=inputs=2:normalize=0:duration=first[mix]', '-map', '[mix]', '-t', String(total), into]);
}

/* Take off, in the lists as they are now, the Reels of stories taken off or
   that lost their picture. */
async function takeOff(now, { only = null, these = null } = {}) {
  const { held, posted } = await records();
  let n = 0;
  // `these`: deleted at the owner's word (--delete); never one that is out, or has been given a time.
  const over = these ? (await load(ROOT, only)).sections.flatMap(x => (x.posts || []).filter(p => these.includes(p.id) && p.kind === 'video' && p.of
    && ![...posted, ...held.flatMap(e => (e.posts || []).filter(h => !['withdrawn', 'moved'].includes(h.state)).map(h => ({ edition: e.edition, post: h.id })))].some(r => r.edition === only && r.post === p.id))
    .map(p => ({ section: x.id, id: p.id, of: p.of, edition: only, word: true }))) : await dayOver(now, only);
  for (const id of only ? [only] : [...new Set([...await lists(now), ...over.map(x => x.edition)])]) {
    const edition = await load(ROOT, id).catch(() => null);
    if (!edition) continue;
    const wrong = [...stale(edition, { held, posted }), ...fiveStale(edition, { held, posted })].filter(s => s.off);
    const offs = [...wrong, ...over.filter(x => x.edition === id && !wrong.some(w => w.id === x.id))];
    if (!offs.length) continue;
    for (const s of offs) {
      const p = (edition.sections.find(x => x.id === s.section).posts || []).find(x => x.id === s.id);
      const its = p?.motion && find(edition, s.of)?.story; if (its) { const had = hadPictures(its, p); if (had.length) its.hadPictures = had; }
      if (s.again && !badlySaid(p?.motion) && basename(String(p?.files?.[0] || '')) === 'moving.mp4') keepSound(join(ROOT, p.files[0]));
      for (const f of [...(p?.files || []), p?.cover, p?.small, p?.caption].filter(Boolean)) await rm(join(ROOT, f), { force: true });
      takeOffReel(edition, s.id); n++;
      // One to be made again from other pictures: its story is free to have a new one.
      if (s.again) {
        const sec = edition.sections.find(x => x.id === s.section);
        const carousel = (sec?.posts || []).find(x => x.id === s.of);
        const story = carousel && (sec.stories || []).find(st => (st.display || st.headline) === carousel.story);
        if (story) delete story.moving;
      }
      say(`  ${id} ${s.id}: ${s.word ? 'deleted' : s.day ? 'deleted — a day in the app and not posted' : 'taken off — its story was taken off or lost its picture'}`);
    }
    edition.revisedAt = new Date(now).toISOString();
    await saveInPlace(ROOT, edition);
  }
  return n;
}

/* Put what was made into the lists as they are NOW. Each is checked against
   its story again: still on offer, the same headline and line, none of its
   pictures passed over since, and its Reel not held or posted meanwhile. */
/* A story carried into the next list while its Reel was being made: the Reel goes with it. On 2026-12-23 the evening
   list took four stories at noon, and a Reel that had been twenty minutes in the making was thrown away. */
export async function followed(m, read = id => load(ROOT, id).catch(() => null)) {
  let { edition, of } = m;
  for (let i = 0; i < 4; i++) {
    // Its cards are gone from the list it left: the story is known by its headline.
    const story = ((await read(edition))?.sections || []).flatMap(s => s.stories || []).find(st => m.story && (st.display || st.headline) === m.story && carriedTo(st.withdrawn));
    const on = carriedTo(story?.withdrawn);
    if (!on) break;
    edition = on.edition; of = on.post;
  }
  if (edition !== m.edition) say(`  ${m.edition} ${m.of}: its story is in ${edition} now, as ${of}`);
  return edition === m.edition ? m : { ...m, edition, of };
}
/* A Reel passed while a run planned before was making it over again: the bank alerts' was put back a take worse, and its mark
   taken off, minutes after it had been sent to the owner (2026-12-24). One looked at stands, unless something in it is wrong. */
export function passedSince(edition, id, { held = [], posted = [] } = {}) {
  const on = (edition?.sections || []).flatMap(x => x.posts || []).find(p => p.id === id);
  return !!on?.checked && !stale(edition, { held, posted, voice: VOICE, sound: SOUND, cut: CUT }).some(x => x.id === id);
}
async function attach(now) {
  const kept = await readJson(MADE, { made: [] });
  const made = [];
  for (const m of kept.made || []) made.push(await followed(m));
  // A story tried and not made, for want of pictures, is not tried again for a while (lib/motion.mjs, TRIED_HOURS).
  const triedOn = new Map();
  for (const t of kept.tried || []) {
    const edition = triedOn.get(t.edition) || await load(ROOT, t.edition).catch(() => null);
    const at = edition && find(edition, t.post);
    if (!at?.story) continue;
    at.story.movingTried = new Date(now).toISOString();
    if (t.why) at.story.movingWhy = t.why;
    triedOn.set(t.edition, edition);
  }
  for (const edition of triedOn.values()) await saveInPlace(ROOT, edition);
  const { held, posted } = await records();
  const off = await takeOff(now);
  const changed = new Map();
  let n = 0;
  for (const m of made) {
    if (m.kind === 'five') {
      const edition = changed.get(m.edition) || await load(ROOT, m.edition).catch(() => null);
      if (await attachFive(m, edition, { held, posted, now })) { changed.set(m.edition, edition); n++; }
      continue;
    }
    const edition = changed.get(m.edition) || await load(ROOT, m.edition).catch(() => null);
    const at = edition && find(edition, m.of);
    const story = at?.story, id = movingIdOf(m.of);
    const why = !story || story.withdrawn ? 'its story is no longer on offer'
      : scriptOf(story) !== m.motion.script || (story.display || story.headline) !== m.motion.headline ? 'its line changed while it was made'
      // Starship's was put in after its telling was taken off, saying what the evening might have made untrue (2026-12-22).
      : m.motion.narration != null && m.motion.narration !== narrationOf(story).join(' ') ? 'its telling changed while it was made'
      : m.motion.pictures.some(p => passedOver(story, p.url, p.pageUrl)) ? 'a picture in it was passed over meanwhile'
      : posted.some(r => r.edition === m.edition && r.post === id) || held.some(e => e?.edition === m.edition && (e.posts || []).some(p => p.id === id)) ? 'its Reel is held or posted'
      : passedSince(edition, id, { held, posted }) ? 'the one on offer was looked at and passed meanwhile, and nothing is wrong with it'
      : null;
    if (why) { say(`  ${m.edition} ${m.of}: not put in — ${why}`); continue; }
    const dir = dirname(at.post.files[0]);
    const film = `${dir}/moving.mp4`, cover = `${dir}/moving-cover.jpg`;
    const caption = `${dirname(at.post.caption)}/caption-${id}.txt`;
    await copyFile(m.film, join(ROOT, film));
    if (m.said) await writeFile(join(ROOT, dir, VOICE_FILE), JSON.stringify(m.said) + '\n', 'utf8');
    await rm(join(ROOT, dir, SOUND_FILE), { force: true });
    if (m.sheet && existsSync(m.sheet)) await copyFile(m.sheet, join(ROOT, dir, WHOLE_FILE)); else await rm(join(ROOT, dir, WHOLE_FILE), { force: true });
    await copyFile(m.cover, join(ROOT, cover));
    let words = '';
    try { words = await readFile(join(ROOT, at.post.caption), 'utf8'); } catch {}
    await writeFile(join(ROOT, caption), words || `${story.display || story.headline}\n`, 'utf8');
    attachPost(edition, at.section.id, {
      kind: 'video', id, of: m.of, story: at.post.story, files: [film], cover, poster: cover, small: smallCover(ROOT, cover), caption, alts: '', coverKey: m.coverKey || null, drawn: new Date(now).toISOString(),
      seconds: Math.round(m.seconds), checked: null,
      motion: { made: new Date(now).toISOString(), ...m.motion, tries: triesOf(at.section, id, m.motion) },
    });
    story.moving = { at: new Date(now).toISOString(), made: id };
    delete story.movingWhy;
    { const had = hadPictures(story, { motion: m.motion }); if (had.length) story.hadPictures = had; }
    changed.set(m.edition, edition);
    n++;
    say(`  ${m.edition} ${id}: put in (${m.mood}, ${m.pictures} picture(s))`);
  }
  for (const edition of changed.values()) {
    edition.revisedAt = new Date(now).toISOString();
    await saveInPlace(ROOT, edition);
    const wrong = validate(await load(ROOT, edition.id));
    if (wrong.length) throw new Error(`${edition.id} is not fit to offer after the change:\n  ${wrong.join('\n  ')}`);
  }
  say(`${n} moving Reel(s) put in, ${off} taken off`);
  if (n) say(`::notice::${n} moving Reel(s) with a voice, ready to watch and approve`);
  return { n, off };
}

/* A 5 Ws made, put beside its story's cards as a video post of its own
   ("india-3-5w") — if its story is still on offer with the same script, and
   it was not held or posted meanwhile. Its caption opens on its question. */
async function attachFive(m, edition, { held, posted, now }) {
  const at = edition && find(edition, m.of);
  const story = at?.story, id = fiveIdOf(m.of);
  const why = !story || story.withdrawn || !story.fivew ? 'its story or its 5 Ws are no longer on offer'
    : scriptOfFive(story.fivew) !== m.explain.script ? 'its 5 Ws changed while it was made'
    : m.explain.pictures.some(p => passedOver(story, p.url, p.pageUrl)) ? 'a picture in it was passed over meanwhile'
    : posted.some(r => r.edition === m.edition && r.post === id) || held.some(e => e?.edition === m.edition && (e.posts || []).some(p => p.id === id)) ? 'it is held or posted'
    : null;
  if (why) { say(`  ${m.edition} ${id}: not put in — ${why}`); return false; }
  const dir = dirname(at.post.files[0]);
  const film = `${dir}/moving-5w.mp4`, cover = `${dir}/moving-5w-cover.jpg`;
  const caption = `${dirname(at.post.caption)}/caption-${id}.txt`;
  await copyFile(m.film, join(ROOT, film));
  await copyFile(m.cover, join(ROOT, cover));
  let words = '';
  try { words = await readFile(join(ROOT, at.post.caption), 'utf8'); } catch {}
  await writeFile(join(ROOT, caption), `${story.fivew.hook} The 5 Ws.\n\n${words || `${story.display || story.headline}\n`}`, 'utf8');
  attachPost(edition, at.section.id, {
    kind: 'video', id, of: m.of, story: at.post.story, files: [film], cover, poster: cover, small: smallCover(ROOT, cover), caption, alts: '', coverKey: m.coverKey || null, drawn: new Date(now).toISOString(),
    seconds: Math.round(m.seconds), checked: null,
    explain: { made: new Date(now).toISOString(), ...m.explain, tries: triesOf(at.section, id, m.explain) },
  });
  story.explained = { at: new Date(now).toISOString(), made: id };
  say(`  ${m.edition} ${id}: put in (${m.mood}, ${m.pictures} picture(s))`);
  return true;
}

/* A picture that should not be in a Reel: passed over for its story (it is
   never used for it again), and the Reel made again without it after the
   push (stale: "a picture in it was passed over"). */
/* How many times these words have been said for this Reel (lib/motion.mjs, HEARD_TRIES). */
export function triesOf(section, id, made) {
  const was = (section?.posts || []).find(p => p.id === id), old = was?.motion || was?.explain;
  return old && old.heard != null && old.narration === made.narration ? (old.tries || 1) + 1 : 1;
}

async function drop() {
  const edition = await load(ROOT, arg('edition'));
  const at = find(edition, arg('post'));
  if (!at) throw new Error(`there is no post ${arg('post')} in ${edition.id}`);
  const reel = (at.section.posts || []).find(p => p.id === movingIdOf(at.post.id));
  // --all "why": nothing fit to show was found, so its words stay and no Reel is tried again. Bihar's sirens were made three times over, of pictures a machine drew, posters and a minister's face (2026-12-24).
  if (arg('all')) {
    const pics = reel?.motion?.pictures || [];
    at.story.noReel = arg('all'); at.story.photoPassed = [...new Set([...(at.story.photoPassed || []), ...pics.map(x => x.url)])];
    await saveInPlace(ROOT, edition);
    say(`${at.post.id}: no Reel, its words stay — ${at.story.noReel} (motion.mjs --again takes the one there is off)`); return;
  }
  const pic = reel?.motion?.pictures?.[Number(arg('picture'))];
  if (!pic) throw new Error(`${movingIdOf(at.post.id)} has no picture ${arg('picture')}`);
  // A story with no picture of its own: its Reel's first picture is another newsroom's, passed over as any other.
  if (isItsOwn(pic, at.story)) throw new Error('picture 0 is the story’s own: take it off the story (revise.mjs --what nopicture)');
  at.story.photoPassed = [...new Set([...(at.story.photoPassed || []), pic.url])];
  // And by its look, so the same frame from another newsroom is passed over too.
  if (pic.look) at.story.photoPassedLooks = [...new Set([...(at.story.photoPassedLooks || []), pic.look, pic.middle].filter(Boolean))];
  await saveInPlace(ROOT, edition);
  // Of an earlier list, a Reel is only made again for a story told lately: chess in Chennai was about to be taken off with nobody coming for it (2026-12-24).
  const comes = (await plan()).make.some(m => m.edition === edition.id && m.post === at.post.id);
  say(`${pic.url} passed over for “${at.post.story}”: ${comes ? 'its Reel is made again without it after the push' : '🟠 its Reel comes off, and none is made: the list is an earlier one. Say its telling again (told.mjs --say …) to have it made'}`);
}

/* A picture is the story's own where it has the address of the one on its card, not where it stands first: the guest house's own had been turned
   away for its black bars, another newsroom's stood first, and that one could not be dropped (2026-12-28). Pure. */
export const isItsOwn = (pic, story) => !bareOf(story) && (!story?.photo?.url || pic?.url === story.photo.url);
/* The covers of Reels already on offer: drawn before a Reel had one of its
   own, or saying words changed since. Made on the builder, where the picture
   can be fetched again; the film gets it as its first frame. */
const COVERS = workOf(ROOT, 'made.json');
async function coversWanted(now) {
  const { held, posted } = await records();
  const p = await plan(now), out = [];
  for (const id of await lists(now)) {
    const edition = await load(ROOT, id).catch(() => null);
    if (!edition || edition.kind === 'roundup' || edition.kind === 'correction') continue;
    // One about to be made again gets its cover with it.
    const skip = new Set([...p.make.filter(m => m.edition === id && m.again).map(m => (m.kind === 'five' ? fiveIdOf : movingIdOf)(m.post)), ...p.off.filter(o => o.edition === id).map(o => o.id)]);
    out.push(...coversDue(edition, { held, posted, skip }));
  }
  return out;
}
async function makeCovers(now) {
  const due = await coversWanted(now), made = [];
  say(`${due.length} cover(s) to draw`);
  await mkdir(workOf(ROOT, '.'), { recursive: true });
  if (due.length) {
    const { server, port } = await serve(ROOT);
    const chrome = await launchChrome({ port: 9363 });
    try {
      for (const d of due) try {
        const key = `${d.edition}-${d.id}`;
        const photo = d.plate ? `/${(await plateFor(d.plate, workOf(ROOT, `${key}-plate.jpg`))).slice(ROOT.length + 1)}` : await fetchCoverPicture(ROOT, d.picture, workOf(ROOT, `${key}-photo.jpg`));
        if (!photo && d.picture && !d.five) { say(`  ${key}: left as it is — its picture could not be had`); continue; }
        const cover = await keepCover(workOf(ROOT, `${key}.jpg`), await drawCover(chrome, port, coverOf({ ...d, photo, file: !!d.picture?.file, hold: d.plate ? null : d.hold || (photo ? facesIn([join(ROOT, photo)])[0] : null) })));
        const film = workOf(ROOT, `${key}.mp4`);
        await coverFirst(join(ROOT, d.film), cover, film);
        made.push({ ...d, made: { cover, film }, key: coverKey(d.title) });
        say(`  ${key}: “${d.title}”`);
      } catch (e) { say(`  ${d.edition} ${d.id}: not drawn — ${e.message}`); }
    } finally { await closeChrome(chrome); server.close(); }
  }
  await writeFile(COVERS, JSON.stringify(made, null, 1));
  say(`${made.length} drawn`);
}
/* Put them in, over the newest list: a Reel gone, posted, held, made again or
   given other words meanwhile keeps what it has. */
async function attachCovers(now) {
  const made = await readJson(COVERS, []), due = await coversWanted(now);
  const open = made.filter(m => due.some(d => d.edition === m.edition && d.id === m.id && d.title === m.title && d.film === m.film));
  for (const id of new Set(open.map(m => m.edition))) {
    const edition = await load(ROOT, id);
    for (const m of open.filter(x => x.edition === id)) {
      const p = edition.sections.flatMap(s => s.posts || []).find(x => x.id === m.id);
      await copyFile(m.made.cover, join(ROOT, m.cover));
      await copyFile(m.made.film, join(ROOT, m.film));
      p.coverKey = m.key;
      p.small = smallCover(ROOT, m.cover);
      p.drawn = new Date(now).toISOString();   // the app keeps a file until it is told of a newer one
    }
    await saveInPlace(ROOT, edition);
    const wrong = validate(await load(ROOT, id));
    if (wrong.length) throw new Error(`${id} is not fit to offer after the change:\n  ${wrong.join('\n  ')}`);
  }
  say(`${open.length} cover(s) put in`);
}

/* A Reel looked at, frame by frame, and found right (the owner, 2026-12-22:
   the Chinakuri Reel was posted from the app at 07:39, before it was looked
   at, with a newsroom's headline card in it). Until it is, the app shows it
   as being checked and offers no button to post it. A Reel made again is
   looked at again: attach() clears the mark.
     node automation/motion.mjs --checked --edition <id> --reels india-3-moving,india-9-5w
   and with --alone, it may go out by itself when the owner has auto-post on (aloneOrNot) */
const ENOUGH_NEWS = 3;
const asksOf = story => (!endingOf(story) || story.ask ? 2 : 1);
/* Beside the last Reel of its kind that went out (lib/better.mjs, against):
   better in five points, or out of points. `--anyway "why"` passes one that is
   not, for the day there is nothing else; the app says what is still to better. */
async function besideTheLast(p) {
  const row = lastOut(await rowsOut(), p.explain ? 'five' : 'news');
  let before = null;
  if (row) try { before = (await load(ROOT, row.edition)).sections.flatMap(s => s.posts || []).find(x => x.id === row.post) || null; } catch {}
  return against(p, before);
}
/* A film made at the slower pace, put up to this one: the picture, the voice, the captions and
   the music together, so nothing slips. The pitch is kept (atempo). Never one approved or posted.
     node automation/motion.mjs --quicken --edition <id> --reels world-14-moving,… */
async function quicken() {
  const edition = await load(ROOT, arg('edition')), { held, posted } = await records();
  for (const id of String(arg('reels') || '').split(',').filter(Boolean)) {
    const p = edition.sections.flatMap(s => s.posts || []).find(x => x.id === id && (x.motion || x.explain));
    if (!p) throw new Error(`there is no Reel ${id} in ${edition.id}`);
    const m = p.motion || p.explain;
    if (m.pace === PACE) { say(`${id}: is at this pace already`); continue; }
    if (held.some(h => h.edition === edition.id && (h.posts || []).some(x => x.id === id)) || posted.some(r => r.edition === edition.id && r.post === id)) throw new Error(`${id} is approved or has gone out: it is left as it is`);
    const film = join(ROOT, p.files[0]), out = join(ROOT, 'work', `${edition.id}-${id}-quick.mp4`);
    await mkdir(dirname(out), { recursive: true });
    ffOk(['-i', film, '-filter_complex', `[0:v]setpts=PTS/${QUICKER},fps=${FPS}[v];[0:a]atempo=${QUICKER}[a]`, '-map', '[v]', '-map', '[a]',
      '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.1', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-g', String(FPS * 2),
      '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-movflags', '+faststart', out]);
    await copyFile(out, film);
    await rm(join(dirname(film), VOICE_FILE), { force: true });   // its times are the slower ones'
    p.seconds = Math.round(p.seconds / QUICKER); m.pace = PACE; p.drawn = new Date().toISOString();
    if (m.measured) { if (m.measured.wpm) m.measured.wpm = Math.round(m.measured.wpm * QUICKER); if (m.measured.shot) m.measured.shot = +(m.measured.shot / QUICKER).toFixed(2); }
    say(`${id}: ${p.seconds} s, ${m.measured?.wpm || '?'} words a minute`);
  }
  await saveInPlace(ROOT, edition);
}
const rowsOut = async () => (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];
/* Films already in a list, listened to here; what was heard is kept with each. */
async function listenHere(posts) {
  const heard = await listenTo(posts.map(p => join(ROOT, p.files[0])));
  if (!heard) return;
  for (const p of posts) {
    const v = p.motion ? await readJson(join(ROOT, dirname(p.files[0]), VOICE_FILE), null) : null, m = p.motion || p.explain;
    const told = v?.told || String(m.narration || '').split(/(?<=[.?!])\s+(?=[\p{Lu}\d£₹$])/u);
    m.ear = earOf({ told, parts: v?.parts || null, signOff: p.motion ? p.motion.signOff || SIGN_OFF : null, heard: heard[join(ROOT, p.files[0])], seconds: p.seconds });
  }
}
/* Everything about a Reel in one look, before it is passed or not. Nothing is passed here. */
async function review() {
  const edition = await load(ROOT, arg('edition')), want = String(arg('reels') || '').split(',').filter(Boolean), { held, posted } = await records();
  const out = id => posted.some(r => r.edition === edition.id && r.post === id) || held.some(h => h?.edition === edition.id && (h.posts || []).some(x => x.id === id));
  const posts = edition.sections.flatMap(s => s.posts || []).filter(p => p.kind === 'video' && (p.motion || p.explain) && (want.length ? want.includes(p.id) : !p.checked && !out(p.id)));
  if (!posts.length) { say('no Reel to look at'); return; }
  await listenHere(posts);
  const dir = join(ROOT, 'work/review'); await mkdir(dir, { recursive: true });
  let wrong = 0;
  for (const p of posts) {
    const m = p.motion || p.explain, story = find(edition, p.of)?.story, whole = p.motion ? wholeOf(story) : null, side = await besideTheLast(p);
    const sheet = join(dir, `${edition.id}-${p.id}.jpg`);
    ffOk(['-i', join(ROOT, p.files[0]), '-vf', [...numbersOn(p.motion ? m.shown : [], (m.pictures || []).length, p.seconds), `fps=1,scale=340:-1,tile=8x${Math.ceil((p.seconds + 1) / 8)}`].join(','), '-frames:v', '1', sheet]);
    const lost = p.motion ? notFound(story, m.pictures) : null;
    const others = p.motion ? underAnother(m.pictures, m.shown, m.partsAt, story, whoLeads(p.motion.headline), n => countriesIn(n).size > 0) : [];
    const stands = [...others.filter(u => u.sure).map(u => `picture ${u.picture} is of ${u.who}, by its own name, and stands over words about somebody else: “${u.line.slice(0, 90)}” (scenes.mjs --at)`), ...(m.ear ? m.ear.bad : ['nobody has listened to it (automation/ear-setup.sh)']), ...(lost ? [`the picture it was to open on was not found: “${lost}” (scenes.mjs --pages another page of it, or --open another)`] : []), ...(m.heard != null && m.heard < HEARD_ENOUGH ? [`${Math.round(100 * m.heard)}% heard as it was made`] : []),
      ...(p.motion && !whole ? ['its story is not told whole'] : []), ...(p.motion ? stillGone(m, story).map(u => `a fact of it rests on an address that is not there: ${u} (told.mjs --fact again, with the one that was read)`) : []), ...stillNone(story).map(l => `its caption still says that nobody was hurt: “${l.slice(0, 90)}” (headline.mjs --leave)`), ...(p.motion && whyStill(m) ? [whyStill(m)] : []), ...(p.motion && whyFew(m, story) ? [whyFew(m, story)] : []), ...(p.motion ? whyChoppy(story?.told).map(w => `it is read like a list: ${w}`) : []), ...(p.motion && !asTold(story, p) ? ['it was told again since'] : []),
      ...(p.motion ? [...outOfPlace(m, m.partsAt).map(x => `a drawing stands over another sentence than its own: “${x.big || x.title || x.kind}”`), ...neverShown(m).map(x => `a drawing is never on the screen: “${x.big || x.title || x.kind}” (its word is too near another's: scenes.mjs --set with another word)`), ...notInTheirs(m, m.partsAt, story?.pictureAt).map(x => `picture ${x.picture} was set on sentence ${x.say} (“${x.word}”) and is ${x.elsewhere ? 'shown only under another' : 'never shown'}: a drawing holds it back (scenes.mjs --at with another word, or fewer in that sentence)`)] : []),
      ...(side.ok ? [] : [`better than the last one posted in ${side.better.length} points, not five: still to better ${side.behind.join(', ')}`])];
    wrong += stands.length ? 1 : 0;
    say(`\n${stands.length ? '🔴' : '✅'} ${p.id} — ${p.seconds} s${m.ear ? `, ${Math.round(100 * m.ear.heard)}% heard` : ''}${out(p.id) ? ' (approved or posted: left as it is)' : ''}`);
    stands.forEach(x => say(`   🔴 ${x}`));
    if (m.measured?.mine != null) say(`   ${m.measured.mine >= MINE ? '' : '🟠 only '}${Math.round(100 * m.measured.mine)}% of it is our own work (${Math.round(100 * MINE)}% is wanted: another drawing, scenes.mjs --set)`);
    say(`   “${m.narration}”`);
    if (m.strap) say(`   ${m.strap.on === m.strap.opens ? '' : '🟠 '}“${m.strap.where}” stands on picture ${m.strap.on}${m.strap.on === m.strap.opens ? '' : ', not the one it opens on'}: it has to be where that photograph was taken`);
    if (whole) say(`   the news: “${whole.news}”\n   why it matters: “${whole.matters}”`);
    const when = i => { const c = m.shown || [], at = c.map(([t, k], j) => (k === i ? `${Math.round(t)}–${Math.round(c[j + 1]?.[0] ?? p.seconds)} s` : null)).filter(Boolean); return c.length ? ` (${at.join(', ') || 'not shown'})` : ''; };
    (m.pictures || []).forEach((x, i) => say(`   picture ${i}${x.who ? ` [${x.who}]` : x.file ? ' [FILE]' : ''}${when(i)}: ${x.url}  (${x.pageUrl || '-'})`));
    if (p.motion) (m.pictures || []).forEach((x, i) => { const other = namesAnother(x.url, x.pageUrl, story); if (other) say(`   🟠 picture ${i}: its own name says “${other}”, who is not in the story: look who it is (motion.mjs --drop)`); });
    if (p.motion) nameUnderAnother(m.pictures, m.shown, m.partsAt, story).filter(u => !countriesIn(u.other).size && !countriesIn(u.who).size && !others.some(o => o.picture === u.picture && o.line === u.line)).forEach(u => say(`   🟠 picture ${u.picture} is ${u.who.split(' ').pop()}'s, by its own name, and stands over words about ${u.other}: “${u.line.slice(0, 90)}” (scenes.mjs --at, or --open)`));
    if (p.motion) leadUnderAnother(m.shown, m.partsAt, story, whoLeads(p.motion.headline)).filter(u => !countriesIn(u.who).size).forEach(u => say(`   🟠 picture ${u.picture} opened it as the one the story is about, and comes again over words about ${u.who}: “${u.line.slice(0, 90)}” (scenes.mjs --at puts ${u.who.split(' ').pop()}'s own there)`));
    if (p.motion) unnamedFaces(m.pictures, m.shown, m.partsAt, story, n => countriesIn(n).size > 0).forEach(u => say(`   🟠 picture ${u.picture} is of ${u.who}, whom the telling never names. Are these words of theirs? ${u.lines.map(l => `“${l.slice(0, 90)}”`).join(' · ')} (scenes.mjs --at)`));
    others.filter(u => !u.sure).forEach(u => say(`   🟠 picture ${u.picture} may be of ${u.who}: its page is headed with that name, and it stands over “${u.line.slice(0, 90)}” (scenes.mjs --at)`));
    if (p.motion) for (const b of underTheBlamed(await readJson(join(ROOT, dirname(p.files[0]), VOICE_FILE), null), m.shown || [], (m.pictures || []).length)) say(`   🟠 as it says “${b.words}”: picture ${b.pictures.join(', ')}. Nobody in ${b.pictures.length > 1 ? 'them' : 'it'} may be taken for them (scenes.mjs --set a drawing there, or --at another)`);
    say(`   frames: ${sheet}`);
    // About one person: is the first face theirs? (Shreyas Iyer's opened on Rohit Sharma's, over "Demoted", 2026-12-25.)
    const lead = p.motion ? whoLeads(p.motion.headline) : null, first1 = lead ? p.motion.pictures?.[p.motion.shown?.[0]?.[1] ?? 0] : null;
    if (first1 && !namesThem(first1.url, lead)) say(`   🟠 it is about ${lead.name}, and the picture it opens on does not say it is them: look who it is (scenes.mjs --open)`);
    const whole1 = join(ROOT, dirname(p.files[0]), WHOLE_FILE); if (p.motion && existsSync(whole1)) say(`   🟡 its pictures, each whole — look along the edges for a mark: ${whole1}`);
  }
  // What was heard is kept with those still ours to change: one badly said is made again after the push.
  if (posts.some(p => !out(p.id))) {
    const now = await load(ROOT, edition.id);
    for (const p of posts.filter(x => !out(x.id))) { const q = now.sections.flatMap(s => s.posts || []).find(x => x.id === p.id), m = q?.motion || q?.explain; if (m && (p.motion || p.explain).ear) m.ear = (p.motion || p.explain).ear; }
    await saveInPlace(ROOT, now);
  }
  say(`\n${posts.length} Reel(s) looked at, ${wrong} with something in the way. Look at every frame sheet and every picture's page, then --checked.`);
}
/* May it go out by itself, when the owner has auto-post on (lib/auto.mjs)? Never where its words are of a death, a crime,
   an arrest, politics or somebody accused; and where they are not, only on the word of whoever looked at it. */
function aloneOrNot(edition, p, yes, now) {
  const story = find(edition, p.of)?.story, why = p.motion ? tapFor(story, p) : [{ what: 'a 5 Ws Reel', word: '' }], mind = toMind(story, p);
  delete p.alone;
  if (why.length) { say(`${p.id}: waits for the owner's tap — ${why.map(w => `${w.what}${w.word ? ` (“${w.word}”)` : ''}`).join(', ')}`); return false; }
  if (yes) p.alone = now;
  say(`${p.id}: ${yes ? `may go out by itself, at an hour of auto-post${isBig(story, p) ? ` — world politics: only within ${LOOKED_HOURS} hours of this look, so look it up and pass it again before its hour` : ''}` : 'waits for the owner\'s tap. If nobody in it dies, is hurt, accused or charged and it is not politics: --alone'}${mind.length ? ` — mind: ${mind.join(', ')}` : ''}`);
  return yes;
}
/* The mark by itself, on one passed already, and taken back: --alone, --tap --edition <id> --reels world-11-moving
   With --by 17:00 (India's), it goes before any other, and never after that: the Moon that rises tonight. */
function goBy(edition, p) {
  if (!arg('by')) return;
  const by = nextAt(arg('by')), story = find(edition, p.of)?.story;
  if (!by) throw new Error(`--by ${arg('by')}: an hour of India's, as 17:00`);
  story.goBy = by; say(`${p.id}: by itself only before ${sayTime(by)}, and before any other`);
}
async function markAlone(yes) {
  const edition = await load(ROOT, arg('edition')), ids = String(arg('reels') || '').split(',').map(x => x.trim()).filter(Boolean);
  if (!ids.length) throw new Error('which Reels? --reels world-11-moving,sports-2-moving');
  for (const id of ids) {
    const p = edition.sections.flatMap(s => s.posts || []).find(x => x.id === id && x.kind === 'video' && x.checked);
    if (!p) throw new Error(`there is no Reel ${id} in ${edition.id} that was looked at`);
    if (yes) { aloneOrNot(edition, p, true, new Date().toISOString()); goBy(edition, p); } else { delete p.alone; const st = find(edition, p.of)?.story; if (st) delete st.goBy; say(`${id}: waits for the owner's tap`); }
  }
  await saveInPlace(ROOT, edition);
}
/* The same film, already passed: a film made again is a new post, and carries neither. Pure. */
export const passedBefore = p => Boolean(p?.checked && p.against?.better);
async function checkedReels() {
  const edition = await load(ROOT, arg('edition'));
  const ids = String(arg('reels') || '').split(',').map(x => x.trim()).filter(Boolean);
  if (!ids.length) throw new Error('which Reels? --reels india-3-moving,india-9-5w');
  const now = new Date().toISOString();
  for (const id of ids) {
    const p = edition.sections.flatMap(s => s.posts || []).find(x => x.id === id && x.kind === 'video' && (x.motion || x.explain));
    if (!p) throw new Error(`there is no Reel ${id} in ${edition.id}`);
    const home = strayReel(edition.sections.find(s => (s.posts || []).includes(p)), p);
    const m = p.motion || p.explain;
    if (!m.ear) await listenHere([p]);
    if (!m.ear) throw new Error(`${id}: nobody has listened to it as a finished film — automation/ear-setup.sh, then --review`);
    if (badlySaid(p.motion || p.explain)) throw new Error(`${id}: ${m.ear.bad.join('; ') || `a listener heard ${Math.round(100 * m.heard)}% of its words`} — it is made again, not offered`);
    const before = reelOut(find(edition, p.of)?.story, await rowsOut(), toldAlready);
    if (before) throw new Error(`${id}: its story has a Reel out already (“${before.title}”, ${before.posted.slice(0, 16)}) — make a new story instead`);
    if (home) throw new Error(`${id} is the Reel of ${home}, not of the story it sits under — it cannot be offered`);
    { const old = stillNone(find(edition, p.of)?.story); if (old.length) throw new Error(`${id}: its caption still says that nobody was hurt — “${old[0].slice(0, 90)}” (headline.mjs --leave)`); }
    if (p.motion) {
      const story = find(edition, p.of)?.story, whole = wholeOf(story);
      if (!whole) throw new Error(`${id}: its story is not told whole — which sentence is the news, and which says why it matters? (told.mjs --news N --matters N, or tell it again)`);
      if (!asTold(story, p)) throw new Error(`${id}: it was told again since this film was made — it is made again first`);
      const gone = stillGone(p.motion, story);
      if (gone.length) throw new Error(`${id}: a fact of it rests on an address that is not there — ${gone[0]} (told.mjs --fact again, with the one that was read)`);
      const choppy = whyChoppy(story.told);
      if (choppy.length) throw new Error(`${id}: it is told like a list, not a story — ${choppy.join('; ')}`);
      const astray = passedBefore(p) ? [] : notInTheirs(p.motion, p.motion.partsAt, story?.pictureAt).filter(x => x.elsewhere);
      if (astray.length) throw new Error(`${id}: picture ${astray[0].picture} was set on sentence ${astray[0].say} (“${astray[0].word}”) and is shown only under another: who is in it stands over words that are not about them`);
      if (whyStill(p.motion)) throw new Error(`${id}: ${whyStill(p.motion)}`);
      if (whyFew(p.motion, story) && !arg('anyway') && !passedBefore(p)) throw new Error(`${id}: ${whyFew(p.motion, story)}`);
      p.motion.whole = true;
      say(`${id}: the news — “${whole.news}”; why it matters — “${whole.matters}”. Would somebody who has never heard of it know what happened, who they are, why now, and why it matters?`);
    }
    // Passed before, and only looked up again (its dead are counted every three hours): it keeps what it was passed on. Nigeria's
    // was refused for being set beside a Reel that went out after it had been passed (2026-12-27).
    const again = passedBefore(p), side = again ? { ok: true, ...p.against } : await besideTheLast(p);
    if (!side.ok && !arg('anyway')) throw new Error(`${id} is better than the last one posted in ${side.better.length} point(s) (${side.better.join(', ') || 'none'}); five are wanted, or every point at its best. Still to better: ${side.behind.join(', ')}`);
    p.against = { better: side.better, best: side.best, behind: side.behind };
    say(`${id}: better than the last one posted in ${side.better.length} — ${side.better.join(', ')}${side.best.length ? `; at its best in ${side.best.join(', ')}` : ''}${side.behind.length ? `; still to better: ${side.behind.join(', ')}` : ''}`);
    p.checked = now;
    // Made again, it is made from these (keptPictures).
    { const st = p.motion && find(edition, p.of)?.story, its = (p.motion?.pictures || []).map(x => x.url).filter(u => /^https?:/.test(String(u || ''))); if (st && its.length) st.picturesKept = [...new Set(its)]; }
    aloneOrNot(edition, p, flag('alone'), now); goBy(edition, p);
  }
  await saveInPlace(ROOT, edition);
  say(`${ids.length} Reel(s) marked as looked at in ${edition.id}: ${ids.join(', ')}`);
}

export async function main() {
  const now = Date.now();
  if (flag('plan')) {
    const p = await plan(now);
    say(JSON.stringify(p, null, 1));
    const out = process.env.GITHUB_OUTPUT;
    const covers = (await coversWanted(now)).length;
    if (out) appendFileSync(out, `covers=${covers ? 'yes' : 'no'}\nbuilders=${JSON.stringify(Array.from({ length: buildersFor(p.make.length) }, (_, i) => i))}\nplan=${JSON.stringify(p)}\nmake=${p.make.length ? 'yes' : 'no'}\nwork=${p.make.length || p.off.length ? 'yes' : 'no'}\n`);
    return;
  }
  if (flag('make')) {
    // One plan for every builder (motion.yml), or its own where it works alone.
    const p = process.env.DV_PLAN ? JSON.parse(process.env.DV_PLAN) : await plan(now);
    const [k, n] = String(process.env.DV_SHARE || '0/1').split('/').map(Number);
    p.make = shareOf(p.make, k, n);
    say(`${p.make.length} moving Reel(s) to make here, ${p.off.length} to take off`);
    const out = r => ({ root: join(WORK, 'out', r.key), film: join(WORK, 'out', r.key, 'moving.mp4'), cover: join(WORK, 'out', r.key, 'moving-cover.jpg') });
    // One made before and not well said is not said the same way again.
    const tries = Math.max(0, ...await Promise.all(p.make.map(triedBefore)));
    if (tries && !process.env.CB_SEED) process.env.CB_SEED = String(7 + 22 * tries);
    const both = async (jobs, to) => [...await makeAll(jobs.filter(j => j.kind !== 'five'), to), ...await makeFive(jobs.filter(j => j.kind === 'five'), to)];
    const first = await both(p.make, out);
    const second = r => ({ root: join(WORK, 'out2', r.key), film: join(WORK, 'out2', r.key, 'moving.mp4'), cover: join(WORK, 'out2', r.key, 'moving-cover.jpg') });
    const made = await lastListen(first, bad => both(bad.map(m => ({ edition: m.edition, post: m.of, fresh: true, ...(m.explain ? { kind: 'five' } : {}) })), second));
    await writeFile(MADE, JSON.stringify({ made, tried: TRIED }, null, 1));
    say(`${made.length} made`);
    return;
  }
  if (flag('attach')) { await attach(now); return; }
  if (flag('covers')) { await makeCovers(now); return; }
  if (flag('attach-covers')) { await attachCovers(now); return; }
  if (flag('drop')) { await drop(); return; }
  if (flag('checked')) { await checkedReels(); return; }
  if (flag('alone') || flag('tap')) { await markAlone(flag('alone')); return; }
  if (flag('review')) { await review(); return; }
  if (flag('quicken')) { await quicken(); return; }
  if (arg('trial')) {
    // "<edition>:<post>" a moving Reel; "<edition>:<post>:5w" the 5 Ws.
    const jobs = arg('trial').split(',').filter(Boolean).map(x => { const [edition, post, kind] = x.split(':'); return { edition, post, trial: true, ...(kind === '5w' ? { kind: 'five' } : {}) }; });
    const out = join(ROOT, 'trial/voice');
    await mkdir(out, { recursive: true });
    const where = r => ({ root: out, film: join(out, `${r.key}-${VOICE}.mp4`), cover: join(out, `${r.key}-${VOICE}.jpg`) });
    const made = await lastListen([...await makeAll(jobs.filter(j => j.kind !== 'five'), where), ...await makeFive(jobs.filter(j => j.kind === 'five'), where)], async () => []);
    const lines = made.map(m => { const x = m.motion || m.explain; return `- ${basename(m.film)} — ${m.explain ? 'THE 5 Ws of ' : ''}“${m.story}”: voice ${VOICE}, mood ${m.mood}, music: our ${m.music}, told in ${x.narration.split(/(?<=[.!?]["”’']?)\s+/).length} sentences, ${m.pictures} picture(s), ${m.seconds.toFixed(1)} s${x.ear ? `, ${Math.round(100 * x.ear.heard)}% heard${x.ear.bad.map(b => `; ${b}`).join('')}` : ''}${x.pictures.map((p, i) => `\n  - picture ${i}${p.file ? ` (FILE: ${p.name})` : ''}: ${p.url}`).join('')}`; });
    await writeFile(join(out, 'NOTE.md'), `# A trial — not on offer, cannot be posted\n\n${lines.join('\n')}\n`);
    lines.forEach(l => say(l));
    return;
  }
  // --delete --edition <id> --reels a,b: at the owner's word. --expired: those whose day is over, now rather than at the next push.
  if (flag('delete') || flag('expired')) {
    const ids = String(arg('reels') || '').split(',').map(x => x.trim()).filter(Boolean);
    if (flag('delete') && (!arg('edition') || !ids.length)) throw new Error('which Reels? --delete --edition <id> --reels world-11-moving,sports-2-moving');
    say(`${await takeOff(now, flag('delete') ? { only: arg('edition'), these: ids } : {})} Reel(s) deleted`);
    return;
  }
  if (flag('again')) {
    const n = await takeOff(now, { only: arg('edition') });
    const { make } = await plan(now);
    say(`${n} moving Reel(s) taken off`);
    if (make.length) say(`${make.length} to make or make again on the builder after the push: ${make.map(m => `${m.edition} ${m.post}`).join(', ')}`);
    return;
  }
  throw new Error('say what to do: --plan, --make, --attach, --again, --drop, --checked, --review or --trial (see the top of this file)');
}

if (process.argv[1] && basename(process.argv[1]) === 'motion.mjs')
  main().catch(err => { console.error('motion failed:', err.message); process.exit(1); });
