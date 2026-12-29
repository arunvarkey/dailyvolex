#!/usr/bin/env node
/* Is there film of the news that anybody may use? (lib/freefilm.mjs says why, and whose.)
 *
 * Each line of .github/films-now is a story and the words to look for: "rocket | Artemis III rollout | 2026-12-01". It asks NASA's
 * library and Wikimedia Commons, prints what each film is and when it was taken, and draws a sheet of twelve moments of the newest,
 * with the second of each written down, so that they can be looked at before any is used. It offers nothing and posts nothing.
 * A film found so is looked at closer by its address: "door | https://…~large.mp4 | 130-160", twelve moments of those thirty seconds.
 *
 *   node automation/films.mjs [--from .github/films-now] [--into trial/films] [--most 5]
 */
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BOT_AGENT as AGENT } from './lib/agent.mjs';
import { nasaQuery, commonsQuery, nasaFilms, nasaFile, commonsFilms } from './lib/freefilm.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const MOMENTS = 12;
const ask = async url => { for (let k = 1; ; k++) try { const r = await fetch(url, { headers: { 'user-agent': AGENT }, signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error(`it answered ${r.status}`); return await r.json(); } catch (e) { if (k === 3) throw e; await new Promise(z => setTimeout(z, k * 3000)); } };
const say = s => console.log(s);

/* A film this long or shorter is fetched once and its sheet cut from the copy; a longer one is asked for second by second. */
const FETCH_WHOLE = 600;
function lengthOf(url) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-user_agent', AGENT, '-show_entries', 'format=duration:stream=width,height', '-of', 'json', url], { encoding: 'utf8', timeout: 60000 });
  try { const j = JSON.parse(r.stdout), v = (j.streams || []).find(s => s.width); return { seconds: Math.round(+j.format.duration), size: v ? `${v.width}×${v.height}` : '' }; } catch { return null; }
}
async function sheet(url, seconds, out, tmp, start = 0) {
  await rm(tmp, { recursive: true, force: true }); await mkdir(tmp, { recursive: true });
  const at = Array.from({ length: MOMENTS }, (_, k) => +(start + (seconds * (k + 0.5)) / MOMENTS).toFixed(1));
  // Cut from a copy kept here, where the film can be fetched whole: asked for by its second over the web, one of Wikimedia's
  // .webm files gave two frames of twelve, both of them its maker's badge (ISRO's separation test, 29 December 2026).
  let from = url;
  if (start + seconds <= FETCH_WHOLE) {
    const copy = join(tmp, `film${/\.(webm|mp4|mov|ogv)(?:$|\?)/i.exec(url)?.[1] ? '.' + /\.(webm|mp4|mov|ogv)(?:$|\?)/i.exec(url)[1].toLowerCase() : '.mp4'}`);
    const got = spawnSync('ffmpeg', ['-y', '-v', 'error', '-user_agent', AGENT, '-i', url, '-t', String(start + seconds + 2), '-c', 'copy', copy], { timeout: 300000 });
    if (got.status === 0) from = copy;
  }
  at.forEach((t, k) => spawnSync('ffmpeg', ['-y', '-v', 'error', ...(from === url ? ['-user_agent', AGENT] : []), '-ss', String(t), '-i', from, '-frames:v', '1', '-vf', 'scale=480:270:force_original_aspect_ratio=decrease,pad=480:270:(ow-iw)/2:(oh-ih)/2', join(tmp, `${String(k).padStart(2, '0')}.jpg`)], { timeout: 90000 }));
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-pattern_type', 'glob', '-i', join(tmp, '*.jpg'), '-vf', 'tile=4x3:padding=6', '-frames:v', '1', '-q:v', '4', out], { encoding: 'utf8' });
  return r.status === 0 ? at : null;
}
async function main() {
  const lines = (await readFile(arg('from', '.github/films-now'), 'utf8')).split('\n').map(x => x.trim()).filter(x => x && !x.startsWith('#')), into = arg('into', 'trial/films'), most = Number(arg('most', 5));
  await rm(into, { recursive: true, force: true }); await mkdir(into, { recursive: true });
  const all = [];
  for (const line of lines) {
    const [name, words, since] = line.split('|').map(x => x.trim());
    if (!words) continue;
    // A film already found, looked at closer: "rocket-door | https://…~large.mp4 | 130-160".
    if (/^https:/.test(words)) {
      const [a, b] = String(since || '0-12').split('-').map(Number), out = join(into, `${name}.jpg`), at = await sheet(words, b - a, out, 'work/films', a);
      say(at ? `  SHEET ${out} | ${words} | at ${at.join(', ')}` : `  ${name}: no sheet`); continue;
    }
    say(`\n== ${name}: ${words}${since ? `, since ${since}` : ''}`);
    let found = [];
    for (const q of words.split(' / ')) {
      try { found.push(...nasaFilms(await ask(nasaQuery(q, since)))); } catch (e) { say(`  NASA: ${e.message}`); }
      try { found.push(...commonsFilms(await ask(commonsQuery(q)))); } catch (e) { say(`  Commons: ${e.message}`); }
    }
    found = found.filter((f, i, a) => a.findIndex(x => x.id === f.id) === i).filter(f => !since || (f.put || f.on) >= since).sort((a, b) => ((b.put || b.on) > (a.put || a.on) ? 1 : -1));
    for (const f of found) say(`  FILM ${f.from} | ${f.on}${f.put && !f.on.startsWith(f.put) ? ` (put up ${f.put})` : ''} | ${f.title.slice(0, 110)} | ${f.licence || 'free'}${f.seconds ? ` | ${f.seconds} s ${f.size}` : ''} | ${f.about.slice(0, 160)}`);
    let k = 0;
    for (const f of found) {
      if (k >= most) break;
      try {
        if (!f.file) f.file = nasaFile(await ask(encodeURI(decodeURI(f.list))));
        if (!f.file) { say(`  ${f.title.slice(0, 60)}: no film file`); continue; }
        const is = lengthOf(f.file); if (!is?.seconds) { say(`  ${f.title.slice(0, 60)}: could not be opened`); continue; }
        const out = join(into, `${name}-${++k}.jpg`), at = await sheet(f.file, is.seconds, out, 'work/films');
        if (!at) { say(`  ${f.title.slice(0, 60)}: no sheet`); continue; }
        all.push({ sheet: out, ...f, ...is, at }); say(`  SHEET ${out} | ${is.seconds} s ${is.size} | ${f.file} | at ${at.join(', ')}`);
      } catch (e) { say(`  ${f.title.slice(0, 60)}: ${e.message}`); }
    }
  }
  await writeFile(join(into, 'films.json'), JSON.stringify(all, null, 1) + '\n');
}
main().then(() => process.exit(0), e => { console.error(`films: ${e.message}`); process.exit(1); });
