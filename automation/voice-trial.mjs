#!/usr/bin/env node
/* A trial of the moving Reel with a voice and real music, for the owner to
 * choose from (2026-12-19: "I did not like the music and there was no
 * person telling anything about it … AI voice with label … which ever is
 * best give me samples … reported like a real person").
 *
 * The voice (an open model, run here) and the music (the Internet Archive,
 * public domain) can only be fetched on the builder, so this is run there
 * (.github/workflows/probe-voice.yml). For each story and each voice asked
 * for: the headline and our line said, the moving Reel drawn to their
 * timing, a track under it that ducks when the voice speaks, mixed to -14
 * LUFS. `--music none` gives the voice alone.
 *
 * NOTHING IS OFFERED AND NOTHING CAN BE POSTED: the films go to
 * trial/voice/, with a note of what each is.
 *
 *   node automation/voice-trial.mjs --posts 2026-12-19-evening:world-4,2026-12-19:world-12 \
 *        --say "python3 automation/lib/kokoro_say.py m.onnx v.bin" --names am_michael --music work/music
 */

import { spawnSync } from 'node:child_process';
import { writeFile, mkdir, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { serve } from './render.mjs';
import { launchChrome, closeChrome } from './lib/cdp.mjs';
import { load } from './lib/edition.mjs';
import { voicedTimeline, spec as specOf, LEAD } from './lib/motion.mjs';
import { draw, pictureFor } from './motion.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = n => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : null; };
const ff = a => { const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...a], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr.trim().slice(-300)); };

// The stories: --posts E:P,E:P (or --edition E --post P).
const pairs = (arg('posts') || `${arg('edition')}:${arg('post')}`).split(',').filter(Boolean).map(x => x.split(':'));
const stories = [];
for (const [ed, pid] of pairs) {
  const edition = await load(ROOT, ed);
  for (const sec of edition.sections) {
    const post = sec.posts.find(p => p.id === pid && p.kind === 'carousel');
    const story = post && sec.stories.find(s => (s.display || s.headline) === post.story);
    if (story) stories.push({ edition, sec, post, story, key: `${ed}-${pid}` });
  }
}
if (!stories.length) throw new Error(`none of ${pairs.map(p => p.join(':')).join(', ')} is a story on offer`);
const names = String(arg('names') || 'am_michael').split(',').filter(Boolean);
const tracks = arg('music') === 'none' ? [] : (await readdir(arg('music'))).filter(f => /\.mp3$/i.test(f)).sort();
if (!tracks.length && arg('music') !== 'none') throw new Error('no music was fetched');
const out = join(ROOT, 'trial/voice'), work = join(ROOT, 'work/voice');
await mkdir(out, { recursive: true }); await mkdir(work, { recursive: true });

/* Every line of every story in every voice, said at once (the model loads
   once). `--say` is the command that says them: it is given a JSON file of
   {text, voice, out} and prints [{out, seconds}]. */
const wavOf = (s, v, part) => join(work, `${s.key}-${v}-${part}.wav`);
const todo = stories.flatMap(s => names.flatMap(v => [
  { text: s.story.display || s.story.headline, voice: v, out: wavOf(s, v, 'head') },
  { text: s.story.ours || s.story.details?.[0], voice: v, out: wavOf(s, v, 'line') }]));
await writeFile(join(work, 'lines.json'), JSON.stringify(todo));
const [cmd, ...cmdArgs] = String(arg('say') || `python3 ${join(ROOT, 'automation/lib/kokoro_say.py')} ${arg('model')} ${arg('voices')}`).split(/\s+/);
const said = spawnSync(cmd, [...cmdArgs, join(work, 'lines.json')], { encoding: 'utf8', maxBuffer: 1 << 24 });
if (said.status) throw new Error(`the voice could not be had: ${String(said.stderr).slice(-800)}`);
const secs = Object.fromEntries(JSON.parse(said.stdout.trim().split('\n').pop()).map(x => [x.out, x.seconds]));

const { server, port } = await serve(ROOT);
const chrome = await launchChrome({ port: 9362 });
const notes = [];
let n = 0;
try {
  for (const s of stories) {
    const photo = `work/voice/${s.key}-photo.jpg`;
    if (!pictureFor(s.story, s.post, join(ROOT, photo))) { notes.push(`${s.key}: no picture`); continue; }
    for (const v of names) {
      const tl = voicedTimeline(s.story, { head: secs[wavOf(s, v, 'head')], line: secs[wavOf(s, v, 'line')] });
      const track = tracks.length ? tracks[n % tracks.length] : null;
      n++;
      const voice = join(work, `${s.key}-${v}-voice.wav`), mix = join(work, `${s.key}-${v}-mix.wav`);
      // The voice: the headline at LEAD, our line at the end of the hook.
      const a = Math.round(LEAD * 1000), b = Math.round(tl.voice.lineAt * 1000);
      ff(['-i', wavOf(s, v, 'head'), '-i', wavOf(s, v, 'line'), '-filter_complex',
        `[0]adelay=${a}|${a}[a];[1]adelay=${b}|${b}[b];[a][b]amix=inputs=2:normalize=0,aformat=sample_rates=44100:channel_layouts=stereo,apad,atrim=0:${tl.total}[v]`,
        '-map', '[v]', voice]);
      // The music under it, ducking when the voice speaks, faded at both ends.
      if (!track) ff(['-i', voice, '-af', 'apad', '-t', String(tl.total), mix]);
      else ff(['-i', voice, '-stream_loop', '-1', '-i', join(arg('music'), track), '-filter_complex',
        `[1]atrim=0:${tl.total},asetpts=N/SR/TB,aformat=sample_rates=44100:channel_layouts=stereo,volume=0.35,`
        + `afade=t=in:d=0.4,afade=t=out:st=${(tl.total - 1.2).toFixed(2)}:d=1.2[m];`
        + `[0]asplit=2[v1][v2];[m][v1]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=400[duck];`
        + `[duck][v2]amix=inputs=2:normalize=0:duration=first[mix]`, '-map', '[mix]', '-t', String(tl.total), mix]);
      const sp = specOf(s.story, { desk: s.story.category || s.sec.label, photo: `/${photo}`, timeline: tl });
      const film = join(out, `${s.key}-${v}.mp4`);
      const made = await draw(chrome, port, sp, film, join(out, `${s.key}-${v}.jpg`), { audio: mix });
      notes.push(`${s.key}-${v}.mp4 — “${s.story.display || s.story.headline}”, voice ${v}, ${track ? `music “${track.replace(/\.mp3$/i, '')}” (archive.org, public domain)` : 'no music'}, ${made.toFixed(1)} s`);
      console.log(notes[notes.length - 1]);
    }
  }
} finally { await closeChrome(chrome); server.close(); }
await writeFile(join(out, 'NOTE.md'), `# A trial — not on offer, cannot be posted\n\n${notes.map(x => `- ${x}`).join('\n')}\n`);
