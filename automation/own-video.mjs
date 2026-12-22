#!/usr/bin/env node
/* The owner's own video, offered as it is.
 *
 * The owner, 2026-12-21, sending a Reel they had made ("The 5 Ws" of the
 * Adivasi crowd in Chhattisgarh's Assembly): "i want this to be posted at
 * the right time". So a video the owner made goes on offer by itself, in the
 * app, with "Post at 7 pm India time" and "Post it now" — approved by the
 * owner as every post is, and posted by the one workflow that posts.
 *
 *   node automation/own-video.mjs --file <video.mp4> --from <edition>:<post>
 *        --caption <caption.txt> [--commit <sha>] [--ai] [--label "YOUR VIDEO"]
 *        [--five] [--title "Why did …?"]
 *
 *   --from     the story the video is about, from the list it was offered in
 *              (read from git at --commit when that list is no longer kept):
 *              its headline and its newsrooms go with the video, so the
 *              record says what it was
 *   --caption  the caption, already written and read: this tool does not
 *              write one
 *   --title    the words on its cover (else the story's headline), and --five
 *              for a 5 Ws of theirs. The cover is drawn as every Reel's is
 *              (lib/covers.mjs): on 2026-12-21 theirs stood on the channel's
 *              page as an empty sheet of paper, the film's second second
 *   --ai       Instagram is told the voice is a model's (its AI label)
 *
 * The video is not changed here: what the owner sent, or what was agreed
 * with the owner to change, is what is offered. Written: a list of its own,
 * data/editions/<day>-own-<hhmm>/, kind "breaking" so it is offered beside
 * the day's list, marked `own`, and the phone's pointer (data/today.json).
 * Whoever runs it commits and pushes.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { TODAY, dirFor, pointTo, validate } from './lib/edition.mjs';
import { serve } from './render.mjs';
import { coverPicture, coverTitle, dress } from './lib/covers.mjs';
import { smallCover } from './lib/small.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = n => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null; };
const has = n => process.argv.includes(`--${n}`);

function storyFrom(spec, commit) {
  const [edition, post] = String(spec || '').split(':');
  if (!edition || !post) throw new Error('--from is <edition>:<post>');
  const path = `data/editions/${edition}/edition.json`;
  let ed;
  try { ed = JSON.parse(readFileSync(join(ROOT, path), 'utf8')); }
  catch {
    if (!commit) throw new Error(`${edition} is not kept any more: say --commit <sha> where it was`);
    ed = JSON.parse(execFileSync('git', ['show', `${commit}:${path}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }));
  }
  for (const s of ed.sections || []) {
    const p = (s.posts || []).find(x => x.id === post);
    if (!p) continue;
    const st = (s.stories || []).find(x => (x.display || x.headline) === p.story);
    if (st) return { section: s, story: st };
  }
  throw new Error(`there is no post ${post} in ${edition}`);
}

async function main() {
  const file = arg('file'), caption = arg('caption');
  if (!file || !caption) throw new Error('usage: own-video.mjs --file <mp4> --from <edition>:<post> --caption <txt> [--commit <sha>] [--ai]');
  const { section, story } = storyFrom(arg('from'), arg('commit'));
  const now = new Date();
  const hhmm = now.toISOString().slice(11, 16).replace(':', '');
  const id = `${now.toISOString().slice(0, 10)}-own-${hhmm}`;
  const dir = dirFor(id);
  mkdirSync(join(ROOT, dir, 'own'), { recursive: true });
  const video = `${dir}/own/video.mp4`, cover = `${dir}/own/cover.jpg`, cap = `${dir}/caption-own-1.txt`;
  copyFileSync(file, join(ROOT, video));
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', '2', '-i', join(ROOT, video), '-frames:v', '1', '-q:v', '3', join(ROOT, cover)]);
  let coverKey = null;
  try {
    coverKey = await dress(ROOT, serve, { name: id, five: has('five'), title: arg('title') || coverTitle(story), desk: story.category || section.label,
      picture: coverPicture({ clip: true }, story), cover: join(ROOT, cover) });
  } catch (err) { console.warn(`its cover was not drawn, a frame of it stands: ${err.message}`); }
  writeFileSync(join(ROOT, cap), readFileSync(caption, 'utf8').trim() + '\n');
  const seconds = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(ROOT, video)], { encoding: 'utf8' }).trim());
  const headline = story.display || story.headline;
  const keep = { ...story };
  for (const k of ['moving', 'told', 'photo', 'photoPassed', 'photoPassedLooks', 'footage', 'withdrawn']) delete keep[k];
  const edition = {
    id, kind: 'breaking', own: true, label: arg('label') || 'YOUR VIDEO',
    note: 'yours, as you made it — the newsrooms\' names taken off the screen',
    builtAt: now.toISOString(), checkedAt: now.toISOString(),
    sections: [{
      id: section.id, label: section.label, stories: [keep],
      posts: [{
        kind: 'video', id: `${section.id}-1`, story: headline, own: true,
        ...(has('ai') ? { ai: true } : {}),
        files: [video], cover, poster: cover, small: smallCover(ROOT, cover), caption: cap, coverKey,
        seconds: Math.round(seconds * 10) / 10, bytes: statSync(join(ROOT, video)).size,
      }],
    }],
  };
  const wrong = validate(edition);
  if (wrong.length) throw new Error(`not fit to offer: ${wrong.join('; ')}`);
  writeFileSync(join(ROOT, dir, 'edition.json'), JSON.stringify(edition, null, 2) + '\n');
  let today = null;
  try { today = JSON.parse(readFileSync(join(ROOT, TODAY), 'utf8')); } catch { /* none yet */ }
  writeFileSync(join(ROOT, TODAY), JSON.stringify(pointTo(today, edition), null, 2) + '\n');
  console.log(`${id}: ${headline} — ${edition.sections[0].posts[0].id}, ${seconds.toFixed(1)} s, offered`);
}

main().catch(e => { console.error(`own-video: ${e.message}`); process.exit(1); });
