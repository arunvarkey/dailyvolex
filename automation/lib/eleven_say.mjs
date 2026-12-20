#!/usr/bin/env node
/* Say lines in an ElevenLabs voice (the owner, 2026-12-20: "the audio has to
 * improve it clearly looks like ai … improve it to eleven labs set up").
 *
 *   node automation/lib/eleven_say.mjs <lines.json>
 *
 * lines.json is what automation/motion.mjs hands any voice: a list of
 * {"text", "voice", "out"}; each is said and written to `out` as a WAV.
 * Printed, on the last line: [{out, seconds}].
 *
 * The key is ELEVENLABS_API_KEY, a GitHub secret the owner saved; it is read
 * here and sent to ElevenLabs only, never printed — an error says what went
 * wrong in words, never what was sent. The voice is DV_ELEVEN_VOICE, a name
 * below or an ElevenLabs voice id; Daniel, a British news presenter's voice,
 * unless told otherwise.
 *
 * Each sentence of a Reel is said by itself (the Reel's captions and cuts are
 * timed to each), but with the sentences either side of it given as context,
 * so it is read as part of one story and not as a line on its own.
 */

import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { BOT_AGENT } from './agent.mjs';

export const ELEVEN_VOICES = {
  daniel: 'onwK4e9ZLuTAKqWW03F9',   // British, steady: a news presenter
  brian: 'nPczCjzI2devNBz1zQrb',    // American, deep: a narrator
  george: 'JBFqnCBsd6RMkjVDRZzb',   // British, warm
};
export const ELEVEN_MODEL = 'eleven_multilingual_v2';
/* A newsreader, not a performer: steady, close to the voice, a little colour. */
export const ELEVEN_SETTINGS = { stability: 0.5, similarity_boost: 0.8, style: 0.2, use_speaker_boost: true };

/* Which lines are one Reel's, in order: "<key>-open.wav", "<key>-p0.wav", … */
export const reelOf = out => basename(String(out)).replace(/-(?:open|p\d+)\.wav$/, '');
export function contextOf(todo, i) {
  const group = reelOf(todo[i].out);
  const same = todo.map((t, k) => ({ t, k })).filter(x => reelOf(x.t.out) === group && x.t.out !== todo[i].out);
  const before = same.filter(x => x.k < i).map(x => x.t.text).join(' ');
  const after = same.filter(x => x.k > i).map(x => x.t.text).join(' ');
  return { ...(before ? { previous_text: before } : {}), ...(after ? { next_text: after } : {}) };
}

/* What an answer means, in words — never the key, never the request. */
export function whyRefused(status, body = '') {
  if (status === 401) return 'ElevenLabs refused the key (ELEVENLABS_API_KEY): it is wrong or has been taken back';
  if (status === 402 || /quota|credits?/i.test(body)) return 'the ElevenLabs plan has no credits left this month';
  if (status === 429) return 'ElevenLabs is busy (too many requests)';
  if (status === 404) return 'ElevenLabs has no such voice for this account (DV_ELEVEN_VOICE)';
  return `ElevenLabs answered ${status}`;
}

async function say(item, ctx, { key, voice }) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`;
  const body = JSON.stringify({ text: item.text, model_id: ELEVEN_MODEL, voice_settings: ELEVEN_SETTINGS, ...ctx });
  let last = '';
  for (let attempt = 1; attempt <= 4; attempt++) {
    let res;
    try {
      res = await fetch(url, { method: 'POST', body, headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg', 'user-agent': BOT_AGENT } });
    } catch (e) { last = `ElevenLabs could not be reached (${e.code || e.name})`; await new Promise(r => setTimeout(r, attempt * 3000)); continue; }
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const text = await res.text().catch(() => '');
    last = whyRefused(res.status, text);
    if (res.status !== 429 && res.status < 500) break;
    await new Promise(r => setTimeout(r, attempt * 4000));
  }
  throw new Error(last);
}

/* A voice named ("daniel") is looked up in the account's own list first, so
   a voice ElevenLabs renames or renumbers is still found; an id is used as it is. */
async function voiceFor(name, key) {
  if (/^[A-Za-z0-9]{20}$/.test(name)) return name;
  try {
    const res = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': key, 'user-agent': BOT_AGENT } });
    if (res.ok) {
      const { voices = [] } = await res.json();
      const hit = voices.find(v => String(v.name || '').toLowerCase().split(/[\s-]+/)[0] === name.toLowerCase());
      if (hit?.voice_id) return hit.voice_id;
    }
  } catch {}
  return ELEVEN_VOICES[name.toLowerCase()] || name;
}

async function main() {
  const key = String(process.env.ELEVENLABS_API_KEY || '').trim();
  if (!key) throw new Error('there is no ElevenLabs key here (ELEVENLABS_API_KEY)');
  const name = String(process.env.DV_ELEVEN_VOICE || 'daniel').trim();
  const voice = await voiceFor(name, key);
  const todo = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const done = [];
  for (let i = 0; i < todo.length; i++) {
    const item = todo[i];
    const mp3 = join(tmpdir(), `eleven-${process.pid}-${i}.mp3`);
    writeFileSync(mp3, await say(item, contextOf(todo, i), { key, voice }));
    // Into what the mix takes: mono WAV, the silence before and after cut to a breath.
    const ff = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', mp3,
      '-af', 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.08,areverse',
      '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', item.out], { encoding: 'utf8' });
    rmSync(mp3, { force: true });
    if (ff.status) throw new Error(`the voice could not be turned into sound: ${String(ff.stderr).slice(-300)}`);
    const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', item.out], { encoding: 'utf8' });
    const seconds = Number(String(probe.stdout).trim());
    if (!(seconds > 0)) throw new Error(`ElevenLabs gave no sound for “${item.text.slice(0, 40)}…”`);
    done.push({ out: item.out, seconds });
    console.error(`said ${seconds.toFixed(1)}s`);
  }
  console.log(JSON.stringify(done));
}

if (process.argv[1] && process.argv[1].endsWith('eleven_say.mjs')) {
  main().catch(err => { console.error(`eleven_say: ${err.message}`); process.exit(1); });
}
