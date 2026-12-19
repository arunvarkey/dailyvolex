#!/usr/bin/env node
/* A trial of the moving Reel with a voice and real music, for the owner to
 * choose from (2026-12-19: "I did not like the music and there was no
 * person telling anything about it … AI voice with label").
 *
 * The voice (Kokoro, an open model) and the music (the Internet Archive, public
 * domain, no name to credit) can only be fetched on the builder, so this is
 * run there (.github/workflows/probe-voice.yml). For each voice asked for:
 * the headline and our line said, the moving Reel drawn to their timing,
 * a track under it that ducks when the voice speaks, mixed to -14 LUFS.
 *
 * NOTHING IS OFFERED AND NOTHING CAN BE POSTED: the films go to
 * trial/voice/, with a note of what each is.
 *
 *   node automation/voice-trial.mjs --edition E --post P --model m.onnx --voices v.bin \
 *        --names bm_george,am_michael,bm_lewis --music work/music
 */

import { spawnSync } from 'node:child_process';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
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

const edition = await load(ROOT, arg('edition'));
let at = null;
for (const sec of edition.sections) {
  const post = sec.posts.find(p => p.id === arg('post'));
  if (post) at = { sec, post, story: sec.stories.find(s => (s.display || s.headline) === post.story) };
}
if (!at?.story) throw new Error(`no post ${arg('post')} in ${edition.id}`);
const { sec, post, story } = at;
const headline = story.display || story.headline;
const line = story.ours || story.details?.[0];
const names = String(arg('names') || 'bm_george').split(',').filter(Boolean);
// --music none: the voice alone, to judge the voice by.
const tracks = arg('music') === 'none' ? [] : (await readdir(arg('music'))).filter(f => /\.mp3$/i.test(f)).sort();
if (!tracks.length && arg('music') !== 'none') throw new Error('no music was fetched');
const out = join(ROOT, 'trial/voice'), work = join(ROOT, 'work/voice');
await mkdir(out, { recursive: true }); await mkdir(work, { recursive: true });

// Every line in every voice, said at once (the model loads once).
const todo = names.flatMap(v => [{ text: headline, voice: v, out: join(work, `${v}-head.wav`) },
                                 { text: line, voice: v, out: join(work, `${v}-line.wav`) }]);
await writeFile(join(work, 'lines.json'), JSON.stringify(todo));
const said = spawnSync('python3', [join(ROOT, 'automation/lib/kokoro_say.py'), arg('model'), arg('voices'), join(work, 'lines.json')], { encoding: 'utf8' });
if (said.status) throw new Error(`the voice could not be had: ${said.stderr.slice(-500)}`);
const secs = Object.fromEntries(JSON.parse(said.stdout.trim().split('\n').pop()).map(x => [x.out, x.seconds]));

const photo = 'work/voice/photo.jpg';
if (!pictureFor(story, post, join(ROOT, photo))) throw new Error('no picture');
const { server, port } = await serve(ROOT);
const chrome = await launchChrome({ port: 9362 });
const notes = [];
try {
  for (const [i, v] of names.entries()) {
    const head = secs[join(work, `${v}-head.wav`)], ln = secs[join(work, `${v}-line.wav`)];
    const tl = voicedTimeline(story, { head, line: ln });
    const track = tracks.length ? tracks[i % tracks.length] : null;
    const voice = join(work, `${v}-voice.wav`), mix = join(work, `${v}-mix.wav`);
    // The voice: the headline at LEAD, our line at the end of the hook.
    ff(['-i', join(work, `${v}-head.wav`), '-i', join(work, `${v}-line.wav`), '-filter_complex',
      `[0]adelay=${Math.round(LEAD * 1000)}|${Math.round(LEAD * 1000)}[a];[1]adelay=${Math.round(tl.voice.lineAt * 1000)}|${Math.round(tl.voice.lineAt * 1000)}[b];`
      + `[a][b]amix=inputs=2:normalize=0,aformat=sample_rates=44100:channel_layouts=stereo,apad,atrim=0:${tl.total}[v]`, '-map', '[v]', voice]);
    // The music under it, ducking when the voice speaks, faded at both ends.
    if (!track) ff(['-i', voice, '-af', 'apad', '-t', String(tl.total), mix]);
    else ff(['-i', voice, '-stream_loop', '-1', '-i', join(arg('music'), track), '-filter_complex',
      `[1]atrim=0:${tl.total},asetpts=N/SR/TB,aformat=sample_rates=44100:channel_layouts=stereo,volume=0.35,`
      + `afade=t=in:d=0.4,afade=t=out:st=${(tl.total - 1.2).toFixed(2)}:d=1.2[m];`
      + `[0]asplit=2[v1][v2];[m][v1]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=400[duck];`
      + `[duck][v2]amix=inputs=2:normalize=0:duration=first[mix]`, '-map', '[mix]', '-t', String(tl.total), mix]);
    const s = specOf(story, { desk: story.category || sec.label, photo: `/${photo}`, timeline: tl });
    const film = join(out, `${post.id}-${v}.mp4`);
    const secsMade = await draw(chrome, port, s, film, join(out, `${post.id}-${v}.jpg`), { audio: mix });
    notes.push(`${post.id}-${v}.mp4 — voice ${v}, ${track ? `music “${track.replace(/\.mp3$/i, '')}” (archive.org, public domain)` : 'no music'}, ${secsMade.toFixed(1)} s`);
    console.log(notes[notes.length - 1]);
  }
} finally { await closeChrome(chrome); server.close(); }
await writeFile(join(out, 'NOTE.md'), `# A trial — not on offer, cannot be posted\n\n${edition.id} ${post.id}: “${headline}”\n\n${notes.map(n => `- ${n}`).join('\n')}\n`);
