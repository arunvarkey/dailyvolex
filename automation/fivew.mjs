#!/usr/bin/env node
/* A story's 5 Ws, written when it is read — for its five-W Reel.
 *
 *   node automation/fivew.mjs --edition <id> --post india-3 \
 *     --hook "Why did a crowd walk into Chhattisgarh's Assembly?" \
 *     --who  "Sentence. Sentence. || label | label @icon" \
 *     --what "…" --when "…" --why "…" --now "…" \
 *     --date 2026-12-15 [--time "just before 4 pm"] [--place "Chhattisgarh"] [--pin "Nava Raipur"] \
 *     [--count "why:15 demands"] [--dry | --out trial/five/<id>--<post>.json]
 *   node automation/fivew.mjs --edition <id> --post india-3 --clear
 *   node automation/fivew.mjs --edition <id> --post india-3 --show      the reports kept for it
 *
 * The owner, 2026-12-21, of the 5 Ws Reel he made: "We need more productive
 * reels like i made today" … "I want both". Each part is one to three
 * sentences said after its question (lib/explain.mjs, ASK), then up to four
 * short labels for the paper, a symbol picked from their words unless one is
 * named ("@gavel", "@none"). Everything is held to what the newsrooms
 * reported — the lines on the cards and the reports kept with the list
 * (automation/reports.mjs) — by lib/explain.mjs, whyNotFive. It is set as
 * story.fivew; the Moving Reels job makes the Reel after the push. A post that
 * has gone out, or is approved and lined up, is not changed. Whoever runs it
 * commits and pushes.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { load, saveInPlace, validate } from './lib/edition.mjs';
import { find, whyNot, stamp } from './lib/revise.mjs';
import { whyNotFive, WS, iconFor, scriptOfFive, FIVE_FORM } from './lib/explain.mjs';
import { sentencesOf } from './told.mjs';
import { reportFor, reportsOf } from './reports.mjs';
import { readJson } from './lib/store.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = name => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : null; };
const has = name => process.argv.includes(`--${name}`);

export async function mapsAndIcons() {
  const maps = JSON.parse(await readFile(join(ROOT, 'automation/explain/maps.json'), 'utf8'));
  const icons = JSON.parse(await readFile(join(ROOT, 'automation/explain/icons.json'), 'utf8')).icons;
  return { maps, icons };
}

/* A place by its name: the state's outline for a story of India, else the country's. */
export function placeOf(name, maps, { desk = '' } = {}) {
  const want = String(name || '').trim().toLowerCase();
  if (!want) return null;
  const order = desk === 'india' ? ['india', 'world'] : ['world', 'india'];
  for (const map of order) {
    const hit = Object.entries(maps[map]?.regions || {}).find(([, r]) => r.name.toLowerCase() === want);
    if (hit) return { map, id: hit[0], name: hit[1].name };
  }
  return null;
}

/* "Sentence. Sentence. || label | label @icon" → { say, chips }. */
export function partOf(w, text, icons) {
  const [said, labels = ''] = String(text || '').split('||');
  const chips = labels.split('|').map(x => x.trim()).filter(Boolean).map(x => {
    const m = x.match(/\s@([a-z0-9-]+)$/);
    const textOnly = m ? x.slice(0, m.index).trim() : x;
    const icon = m ? (m[1] === 'none' ? null : m[1]) : iconFor(textOnly, icons);
    if (icon && !icons[icon]) throw new Error(`there is no symbol “${icon}”: ${Object.keys(icons).join(', ')}`);
    return icon ? { text: textOnly, icon } : { text: textOnly };
  });
  return { w, say: sentencesOf(said), chips };
}

async function main() {
  const id = arg('edition'), postId = arg('post');
  if (!id || !postId) throw new Error('usage: fivew.mjs --edition <id> --post <id> (--hook … --who … --what … --when … --why … --now … --date … | --clear | --show)');
  if (has('show')) {
    const r = (await reportsOf(id))[postId];
    if (!r) { console.log('no reports kept for it yet: they are read on the builder after the list is pushed (reports.yml)'); return; }
    for (const x of r.read) { console.log(`== ${x.source}`); x.sentences.forEach((s, i) => console.log(`  ${i}. ${s}`)); }
    return;
  }
  const edition = await load(ROOT, id);
  const held = (await readJson(join(ROOT, 'data/held.json'), { held: [] })).held || [];
  const posted = (await readJson(join(ROOT, 'data/ledger.json'), { posted: [] })).posted || [];
  // The story's own cards may have gone out: the 5 Ws are a post of their own, and only that one is checked.
  const at = find(edition, postId);
  if (!at?.story) throw new Error(`there is no post ${postId} in ${id}`);
  const five5 = `${postId}-5w`;
  const no = posted.some(r => r.edition === id && r.post === five5) || held.some(e => e?.edition === id && (e.posts || []).some(p => p.id === five5))
    ? `${five5} has gone out or is lined up` : at.story.withdrawn ? `${postId} is taken off` : null;
  if (no) throw new Error(no);
  const { story, section } = at;
  if (has('clear')) delete story.fivew;
  else {
    const { maps, icons } = await mapsAndIcons();
    const names = Object.fromEntries(Object.entries(maps).filter(([k]) => k !== 'about').map(([k, m]) => [k, Object.fromEntries(Object.entries(m.regions).map(([rid, r]) => [rid, r.name]))]));
    const place = arg('place') ? placeOf(arg('place'), maps, { desk: section.id }) : null;
    if (arg('place') && !place) throw new Error(`no map has “${arg('place')}”`);
    let count = null;
    if (arg('count')) {
      const m = String(arg('count')).match(/^(who|what|when|why|now):(\d+)\s+(.+)$/);
      if (!m) throw new Error('--count is "<part>:<number> <what it counts>", e.g. "why:15 demands"');
      count = { w: m[1], n: +m[2], label: m[3].trim() };
    }
    const five = {
      form: FIVE_FORM,
      hook: String(arg('hook') || '').trim(),
      parts: WS.map(w => partOf(w, arg(w), icons)),
      date: arg('date'), time: arg('time') || null,
      place: place ? { ...place, pin: arg('pin') || null } : null,
      count,
    };
    const reports = await reportFor(id, postId);
    const why = whyNotFive(five, story, { reports, on: (edition.date || id.slice(0, 10)), maps: names });
    if (why.length) throw new Error(`not set on ${postId}:\n  ${why.join('\n  ')}`);
    if (has('dry')) { console.log(`${postId}: fit to set (${scriptOfFive(five).length} characters)`); return; }
    // For a trial: the checked script into a file, the list left as it is (motion.mjs --trial "<id>:<post>:5w").
    if (arg('out')) { await writeFile(arg('out'), JSON.stringify(five, null, 1) + '\n'); console.log(`${postId}: checked, written to ${arg('out')}`); return; }
    story.fivew = { ...five, at: new Date().toISOString() };
  }
  stamp(edition, story);
  await saveInPlace(ROOT, edition);
  const wrong = validate(await load(ROOT, id));
  if (wrong.length) throw new Error(`the edition is not fit to offer after the change: ${wrong.join('; ')}`);
  const words = story.fivew ? [story.fivew.hook, ...story.fivew.parts.flatMap(p => p.say)].join(' ').split(/\s+/).length : 0;
  console.log(has('clear') ? `${postId}: its 5 Ws are taken off` : `${postId}: its 5 Ws are set, ${words} words — the Reel is made after the push`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(err => { console.error(`fivew: ${err.message}`); process.exit(1); });
