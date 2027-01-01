#!/usr/bin/env node
/* A Reel's timing, tried on the voice it has already, before the film is asked for again.
 *
 *   node automation/timing.mjs 2026-12-31-evening/india-20            what is on the screen when, as it is set now
 *   node automation/timing.mjs 2026-12-31-evening/india-20 --best     …and the setting that puts every photograph and drawing
 *                                                                     under its own sentence with the shortest long shot
 *
 * 31 December 2026: the Reel of the man of Gurez was made six times, twenty minutes each, and in three of them a photograph
 * stood over the next sentence. The voice is kept beside every film (moving-voice.json) and the shots are planned from it by a
 * pure function (shotPlan), so the same answer is had here in a second. `--best` moves the words of the drawings (scenes.mjs
 * --set) and of the photographs (--at) within their own sentences, one at a time, for as long as that helps; it says what to
 * set and changes nothing itself. A telling that is changed has another voice: it is made once first.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { arcOf, faceIn, neverShown, notInTheirs, oldPicture, outOfPlace, staysFor, tooNear, voicedTimeline } from './lib/motion.mjs';
import { whoLeads } from './lib/tags.mjs';
import { titlesFor } from './lib/filepics.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/* The film without the photographs taken off since (motion.mjs --drop): they are not in the next one, and three of them stood in the best
   timing found for the Reel of Britain's graduate visa (1 January 2027). Pure. */
export const without = (film, story) => { const off = (story?.photoPassed || []).map(x => String(x?.url || x)); return { ...film, pictures: (film?.pictures || []).filter(p => !off.includes(p.url)) }; };

/* The shots of a story with these cues and drawings, and what is wrong with them. `film`: the Reel as made; `voice`: what was
   kept of its voice. Pure. */
export function timed(story, film, voice, { cues = story.pictureAt || [], scenes = story.scenes || [], people = [] } = {}) {
  const lead = whoLeads(story.display || story.headline || '');
  // As the builder hands them to the planner (motion.mjs, where the timeline of a film is made): the same, or this says another thing than the film will.
  const pics = [...(film.pictures || []).map((x, i) => {
    const face = i && !x.who && !x.file && !x.own && !x.free ? faceIn(x.url, people) : null, cue = cues.find(c => String(x.url).includes(c.match));
    return { url: x.url, name: x.who || (x.file ? x.name : face), once: cue ? !cue.again : !!(x.who || x.own || x.free || x.person || face), ...(cue ? { cue: { say: cue.say, word: cue.word }, ...(x.who || x.own || x.person || face ? {} : { set: true }) } : {}), ...(x.who ? { whole: true } : {}), ...(x.file || oldPicture(story, x.url) ? { old: true } : {}), ...(story.openWith && String(x.url).includes(story.openWith) ? { open: true } : {}) };
  }), ...scenes.map(scene => ({ scene: story.plate || staysFor(scene, story, lead) ? { ...scene, stay: true } : scene }))];
  // The pauses of a story told in one go belong to the voices made for it (`-told`), and to no other: with them this was 0.8 of a second out.
  const tl = voicedTimeline(story, { open: voice.open, close: voice.close, ...(/-told$/.test(voice.voice || '') ? { rests: arcOf(voice.told).map(a => a.rest) } : {}), pictures: pics, parts: voice.told.map((text, i) => ({ text, ...voice.parts[i] })) });
  const m = { pictures: film.pictures || [], scenes, shown: tl.cuts.map(c => [c.at, c.pic]) }, partsAt = tl.voice?.partsAt || [], ends = [...tl.cuts.slice(1).map(c => c.at), tl.endAt];
  return { shown: m.shown, partsAt, longest: +Math.max(0, ...tl.cuts.map((c, i) => ends[i] - c.at).slice(1)).toFixed(2), astray: notInTheirs(m, partsAt, cues), never: neverShown(m), out: outOfPlace(m, partsAt) };
}
const faults = r => r.astray.length + r.never.length + r.out.length;
/* The setting with nothing out of its sentence and the shortest long shot, found by moving one word at a time. `apart`: the rule
   that keeps a photograph and a drawing from being set too near (scenes.mjs). Pure. */
export function best(story, film, voice, { people = [], apart = tooNear } = {}) {
  const lines = [story.hook, ...(story.told || [])], wordsOf = say => [...new Set((String(lines[say] || '').match(/[\p{L}\p{N}][\p{L}\p{N},.'’-]*/gu) || []).map(w => w.replace(/[.,]+$/, '')).filter(w => w.length > 2 || /\d/.test(w)))];
  let at = { cues: (story.pictureAt || []).map(c => ({ ...c })), scenes: (story.scenes || []).map(s => ({ ...s })) };
  const score = x => { const r = timed(story, film, voice, { ...x, people }); return { r, n: faults(r) * 10 + apart({ ...story, pictureAt: x.cues, scenes: x.scenes }).length * 10 + r.longest }; };
  let now = score(at);
  for (let round = 0, moved = true; moved && round < 6; round++) {
    moved = false;
    for (const kind of ['cues', 'scenes']) for (let i = 0; i < at[kind].length; i++) for (const word of wordsOf(at[kind][i].say)) {
      if (!at[kind][i].say || word === at[kind][i].word) continue;
      const next = { ...at, [kind]: at[kind].map((x, j) => (j === i ? { ...x, word } : x)) }, s = score(next);
      if (s.n < now.n - 0.02) { at = next; now = s; moved = true; }
    }
  }
  return { ...at, ...now.r, faults: faults(now.r) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [edition, id] = String(process.argv[2] || '').replace(/-moving$/, '').split('/'), d = JSON.parse(readFileSync(join(ROOT, 'data/editions', edition, 'edition.json'), 'utf8'));
  const sec = d.sections.find(s => (s.posts || []).some(p => p.id === `${id}-moving`)), post = sec?.posts.find(p => p.id === `${id}-moving`), story = sec?.stories.find(s => (s.display || s.headline) === post?.story);
  if (!post?.motion || !story) { console.error(`timing: ${edition}/${id} has no film yet; it is made once first`); process.exit(1); }
  const film = without(post.motion, story);
  const voice = JSON.parse(readFileSync(join(ROOT, dirname(post.files[0]), 'moving-voice.json'), 'utf8')), people = titlesFor(voice.told, { desk: sec.id });
  if (voice.told.slice(1).join(' ') !== (story.told || []).join(' ') && voice.told.join(' ') !== [story.hook, ...(story.told || [])].join(' ')) console.log('🟠 it was told again since: this is the timing of the voice it had');
  const show = (r, cues, scenes) => { const n = film.pictures.length; r.shown.forEach(([at, i], k) => console.log(`  ${String(at.toFixed(1)).padStart(5)}  sentence ${Math.max(0, r.partsAt.findLastIndex(x => x <= at + 0.05))}  ${i < n ? `picture ${i}` : `drawing “${scenes[i - n].big || scenes[i - n].title || scenes[i - n].kind}”`}`));
    console.log(`  the longest shot after the opening: ${r.longest} s`); r.astray.forEach(x => console.log(`  🔴 picture ${x.picture}, set on sentence ${x.say}, is ${x.elsewhere ? 'shown only under another' : 'never shown'}`)); r.never.forEach(x => console.log(`  🔴 never on the screen: “${x.big || x.title || x.kind}”`)); r.out.forEach(x => console.log(`  🔴 over another sentence: “${x.big || x.title || x.kind}”`)); };
  console.log('as it is set'); show(timed(story, film, voice, { people }), story.pictureAt || [], story.scenes || []);
  if (process.argv.includes('--best')) { const b = best(story, film, voice, { people }); console.log('the best found'); show(b, b.cues, b.scenes); if (b.cues.length) console.log(`  --at "${b.cues.map(c => `${c.match}|${c.say}|${c.word || ''}${c.again ? '|again' : ''}`).join(';;')}"`); console.log(`  the drawings' words: ${b.scenes.map(s => `sentence ${s.say} “${s.word}”`).join(', ')}`); }
}
