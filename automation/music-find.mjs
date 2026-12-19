#!/usr/bin/env node
/* Public-domain music: what the Internet Archive has, to choose from
 * (the moving Reels' pieces are named in lib/mood.mjs). freepd.com, the first choice, closed in 2025;
 * the Internet Archive keeps music under a public-domain or CC0 licence and
 * says so of each item, so nothing taken from here needs a name on a post.
 *
 * Run on the builder (it cannot be reached from where the code is written):
 *   node automation/music-find.mjs work/music [how-many]
 *
 * It searches, reads each item's files, keeps MP3s of one to five minutes
 * whose names sound like something to read news over, and fetches the first
 * few. It prints what it took, and from where.
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const [dir = 'work/music', many = '3'] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const LIST = process.argv.includes('--list');     // write what there is, fetch nothing
const PICKED = process.argv.find(a => a.startsWith('--take='))?.slice(7);   // a file of chosen tracks
const UA = { 'user-agent': 'news-trial/1.0' };
const GOOD = /tension|investig|pulse|drive|news|serious|suspense|mystery|cinematic|motivat|inspir|corporate|ambient|minimal|urgent|thought|deep|horizon|rise|epic|action|dramatic|documentary|background|calm|focus|tech|electronic/i;
const BAD = /comic|funny|happy|ukulele|whistl|silly|christmas|polka|banjo|kazoo|circus|cartoon|horror|scary|romantic|love|vocal|song|sings|lyrics|speech|podcast|lecture|interview|sermon/i;
const PD = /publicdomain|\/zero\//i;

async function json(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`${r.status} for ${url}`);
  return r.json();
}

/* The chosen tracks: one a line, "<item>/<file>", fetched as they are. */
if (PICKED) {
  const { readFile } = await import('node:fs/promises');
  const lines = (await readFile(PICKED, 'utf8')).split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  await mkdir(dir, { recursive: true });
  let k = 0;
  for (const l of lines) {
    const [item, ...rest] = l.split('/'); const file = rest.join('/');
    const meta = await json(`https://archive.org/metadata/${encodeURIComponent(item)}`);
    if (!PD.test(String(meta.metadata?.licenseurl || ''))) { console.log(`  ${item}: not marked public domain — skipped`); continue; }
    const r = await fetch(`https://archive.org/download/${encodeURIComponent(item)}/${file.split('/').map(encodeURIComponent).join('/')}`, { headers: UA, signal: AbortSignal.timeout(120000) });
    if (!r.ok) { console.log(`  ${l}: ${r.status}`); continue; }
    k++;
    const out = join(dir, `${k}-${file.replace(/\.mp3$/i, '').replace(/[^A-Za-z0-9]+/g, '_').slice(0, 40)}.mp3`);
    await writeFile(out, Buffer.from(await r.arrayBuffer()));
    console.log(`took ${out} from archive.org/details/${item} — ${meta.metadata.licenseurl}`);
  }
  if (!k) { console.log('no music could be had'); process.exit(1); }
  process.exit(0);
}

const queries = LIST ? [
  'mediatype:(audio) AND licenseurl:(*publicdomain*) AND (title:(freepd) OR subject:(freepd) OR creator:(Kevin MacLeod))',
  'mediatype:(audio) AND licenseurl:(*zero*) AND (subject:(cinematic) OR subject:(instrumental) OR subject:(background music) OR subject:(soundtrack))',
] : [
  'mediatype:(audio) AND licenseurl:(*publicdomain*) AND (subject:(cinematic) OR subject:(instrumental) OR subject:(background music) OR subject:(royalty free))',
  'mediatype:(audio) AND licenseurl:(*publicdomain*) AND (title:(freepd) OR subject:(freepd) OR creator:(Kevin MacLeod))',
  'mediatype:(audio) AND licenseurl:(*publicdomain*) AND (subject:(electronic) OR subject:(ambient) OR subject:(soundtrack))',
];
const items = [];
for (const q of queries) {
  const u = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=licenseurl&rows=40&sort[]=downloads+desc&output=json`;
  try {
    const got = (await json(u)).response?.docs || [];
    console.log(`${got.length} item(s) for: ${q}`);
    for (const d of got) if (PD.test(String(d.licenseurl)) && !items.some(x => x.identifier === d.identifier)) items.push(d);
  } catch (e) { console.log(`search failed: ${e.message}`); }
}

const tracks = [];
for (const it of items.slice(0, LIST ? 80 : 40)) {
  if (tracks.length >= (LIST ? 400 : 24)) break;
  try {
    const meta = await json(`https://archive.org/metadata/${encodeURIComponent(it.identifier)}`);
    if (!PD.test(String(meta.metadata?.licenseurl || it.licenseurl))) continue;
    for (const f of meta.files || []) {
      const secs = Number(f.length) || (/:/.test(String(f.length)) ? String(f.length).split(':').reduce((a, b) => a * 60 + Number(b), 0) : 0);
      const name = `${f.title || ''} ${f.name || ''} ${it.title || ''}`;
      if (!/\.mp3$/i.test(f.name || '') || secs < 60 || secs > 300 || BAD.test(name)) continue;
      tracks.push({ item: it.identifier, name: f.name, title: f.title || f.name, secs, good: GOOD.test(name), licence: meta.metadata?.licenseurl || it.licenseurl,
        url: `https://archive.org/download/${encodeURIComponent(it.identifier)}/${f.name.split('/').map(encodeURIComponent).join('/')}` });
    }
  } catch (e) { console.log(`  ${it.identifier}: ${e.message}`); }
}
console.log(`${tracks.length} usable track(s)`);
if (LIST) {
  await mkdir(dir, { recursive: true });
  const lines = tracks.map(t => `${t.item}/${t.name}\t${Math.round(t.secs)}s\t${t.title}\t${t.licence}`);
  await writeFile(join(dir, 'music-list.txt'), lines.join('\n') + '\n');
  console.log(`listed ${lines.length} in ${join(dir, 'music-list.txt')}`);
  process.exit(0);
}
// The ones whose names sound right first, then one an item, so they differ.
tracks.sort((a, b) => b.good - a.good);
const pick = [], seen = new Set();
for (const t of tracks) { if (pick.length >= Number(many)) break; if (seen.has(t.item)) continue; seen.add(t.item); pick.push(t); }
await mkdir(dir, { recursive: true });
let n = 0;
for (const t of pick) {
  try {
    const r = await fetch(t.url, { headers: UA, signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(String(r.status));
    n++;
    const file = join(dir, `${n}-${t.title.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 40)}.mp3`);
    await writeFile(file, Buffer.from(await r.arrayBuffer()));
    console.log(`took ${file}: “${t.title}” (${Math.round(t.secs)} s) from archive.org/details/${t.item} — ${t.licence}`);
  } catch (e) { console.log(`  could not fetch ${t.url}: ${e.message}`); }
}
if (!n) { console.log('no music could be had'); process.exit(1); }
