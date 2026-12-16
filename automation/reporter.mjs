#!/usr/bin/env node
/* A reporter's Reel, as a trial: a film from X, a voice telling the story
 * over it in the channel's own words, each sentence on the screen while it
 * is said. lib/narrate.mjs says why and how.
 *
 *   node automation/reporter.mjs --edition <id> --post india-3 --clip <x link> \
 *        --script <file> --voice <model.onnx> [--name cori] [--clip-file work/a.mp4]
 *
 * The story gives the headline and the line over the film, and is what
 * every sentence of the script is checked against (lib/ours.mjs): a figure
 * or a name it does not have, an opinion, a quotation — refused before a
 * word is spoken. The film is X's, fetched as any Reel's is, and refused as
 * any Reel's is if it is a wire's or a newsroom's own.
 *
 * NOTHING IS OFFERED AND NOTHING CAN BE POSTED: the film is written to
 * trial/reporter/, with a note of what it is.
 */
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { load } from './lib/edition.mjs';
import { find } from './lib/revise.mjs';
import { whyNotOurs } from './lib/ours.mjs';
import { speakArgs } from './lib/voice.mjs';
import { scriptLines, sentenceTimes, narrationSeconds, joinArgs } from './lib/narrate.mjs';
import { postNumber, whyNotThisClip, creditFor } from './lib/clip.mjs';
import { whoseIs } from './lib/footage.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = name => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : null; };

function seconds(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  return Number(String(r.stdout).trim()) || 0;
}

async function main() {
  const id = arg('edition'), postId = arg('post'), link = arg('clip'), scriptFile = arg('script');
  const model = arg('voice'), name = arg('name') || 'voice', clipFile = arg('clip-file');
  if (!id || !postId || (!link && !clipFile) || !scriptFile) throw new Error('usage: reporter.mjs --edition <id> --post <id> --clip <x link> --script <file> [--voice <model>] [--name <n>]');
  const edition = await load(ROOT, id);
  const at = find(edition, postId);
  if (!at) throw new Error(`no post ${postId} in ${id}`);
  const { section, story } = at;

  // Every sentence, checked as our own line is: nothing the reports do not say.
  const lines = scriptLines(await readFile(join(ROOT, scriptFile), 'utf8'));
  if (!lines.length) throw new Error('the script is empty');
  const wrong = lines.map(l => [l, whyNotOurs(l, story)]).filter(([, why]) => why.length);
  if (wrong.length) throw new Error(`the script says what the reports do not:\n  ${wrong.map(([l, w]) => `“${l}” — ${w.join('; ')}`).join('\n  ')}`);

  // Each sentence spoken alone, so its length is known.
  const work = join(ROOT, 'work', 'reporter');
  await mkdir(work, { recursive: true });
  const spoken = [];
  for (const [i, text] of lines.entries()) {
    const out = join(work, `${name}-${i}.wav`);
    const how = speakArgs(model ? 'piper' : 'espeak', { text, out, model });
    const r = spawnSync(how.cmd, how.args, { input: how.stdin ?? undefined, encoding: 'utf8' });
    if (r.status !== 0 || !seconds(out)) throw new Error(`the voice did not speak “${text}”: ${(r.stderr || '').slice(-200)}`);
    spoken.push(out);
  }
  const durations = spoken.map(seconds);
  const voice = join('work', 'reporter', `${name}-voice.wav`);
  const joined = spawnSync('ffmpeg', joinArgs(spoken, join(ROOT, voice)), { encoding: 'utf8' });
  if (joined.status !== 0) throw new Error(`the sentences could not be joined: ${joined.stderr.slice(-200)}`);
  const long = narrationSeconds(durations);

  const { buildReel } = await import('./clip.mjs');
  const out = `trial/reporter/${id}-${postId}-${name}.mp4`, cover = `trial/reporter/${id}-${postId}-${name}.jpg`;
  await mkdir(join(ROOT, 'trial', 'reporter'), { recursive: true });
  const built = await buildReel(ROOT, {
    number: clipFile ? null : postNumber(link), clipFile, name: `reporter-${name}`,
    headline: story.display || story.headline, kicker: story.category || section.label, out, cover,
    lines, cardTimes: sentenceTimes(durations), voice,
    // The film's maker is still said, as on every Reel.
    check: ({ by, video, seconds: s }) => whyNotThisClip({ on: 'x', by, whose: whoseIs(by), video, seconds: s })
      || (Number.isFinite(s) && s + 0.5 < long ? `the film runs ${s} seconds and the voice ${long} — a film is not stretched to fit` : null),
    mark: true,
  });
  if (built.why) throw new Error(built.why);
  await writeFile(join(ROOT, 'trial', 'reporter', `${id}-${postId}-${name}.txt`),
    [`A trial reporter's Reel — not on offer, and nothing can post it.`, `Story: ${story.display}`, `Film: ${link || clipFile} (${creditFor(built.by)})`,
     `Voice: ${model ? model.split('/').pop() : 'espeak-ng'}, ${long}s of ${Math.round(built.seconds)}s`, '', ...lines].join('\n') + '\n', 'utf8');
  await rm(work, { recursive: true, force: true });
  console.log(`made ${out}: ${Math.round(built.seconds)}s, voice ${long}s, ${lines.length} sentences`);
}

main().catch(err => { console.error(`reporter: ${err.message}`); process.exit(1); });
