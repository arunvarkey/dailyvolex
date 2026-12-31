#!/usr/bin/env node
/* A story the lists did not bring, put into the list the app shows.
 *
 * Auto-post sends only what is light enough to go without the owner's tap, twelve a day where they asked for two at six
 * hours, and the news lists bring three or four such stories. So more are looked for, in the newsrooms themselves, and
 * written by hand: a find, a record, a launch. Each is held to what a story from a list is held to (lib/handmade.mjs):
 * two newsrooms at least, every name and figure from them, our headline, our line, a whole telling.
 *
 *   node automation/from-story.mjs --stories <file.json> [--try]
 *
 *   The file is one story or a list of them, in the shape lib/handmade.mjs gives. `section` is its desk: india, world,
 *   business, tech, sports, entertainment, science. `published` is the day the newsrooms had it, so that a picture older
 *   than its news is marked as a file one. `camera` says what a real photograph of this news shows; where there is none,
 *   `cards` says why, and it goes in with no Reel. --try only says what is wrong.
 *
 * All of them go in, or none. Its cards are drawn without a photograph (the owner can ask for one), and the Moving Reels
 * job makes its Reel after the push, from the pictures in its own sources and `pages`. NOTHING IS POSTED: its Reel is
 * looked at and passed like any other.
 */
import { listPage } from './lib/scenes.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { TODAY, load, placeOf, saveInPlace, topUp, validate } from './lib/edition.mjs';
import { storyOf, whyNoCamera, whyNotComplete, whyNotFit, whyNotNew } from './lib/handmade.mjs';
import { tapFor } from './lib/auto.mjs';
import { scriptShort, saidShort } from './lib/better.mjs';
import { toLookUp, weakOpening } from './lib/ours.mjs';
import { namesOne, UNNAMED } from './lib/named.mjs';
import { DESKS } from './lib/sections.mjs';
import { serve, drawPost, renderOptions } from './render.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = n => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : null; };
const json = (p, d) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch (e) { if (e.code === 'ENOENT' && d !== undefined) return d; throw e; } };

async function main() {
  const from = arg('stories'), only = process.argv.includes('--try');
  if (!from) throw new Error('usage: from-story.mjs --stories <file.json> [--try]');
  const given = [JSON.parse(readFileSync(from, 'utf8'))].flat(), today = json(TODAY), id = today.regular?.id;
  if (!id) throw new Error('there is no list on the app to put it in');
  const kit = { maps: json('automation/explain/maps.json'), icons: json('automation/explain/icons.json').icons };
  const posted = json('data/ledger.json', { posted: [] }).posted || [];
  const all = (await Promise.all([today.regular, ...(today.breaking || []), ...(today.earlier || [])].map(m => load(ROOT, m.id).catch(() => null)))).filter(Boolean)
    .flatMap(e => e.sections.flatMap(s => s.stories || []));
  const near = all.filter(x => !x.withdrawn), off = all.filter(x => x.withdrawn);
  const now = new Date(), wrong = [], ready = [];
  for (const s of given) {
    const desk = DESKS.find(d => d.id === s.section), why = [...whyNotComplete(s), ...whyNoCamera(s), ...[...(s.pages || []), ...(s.sources || []).map(x => x.link)].filter(listPage).map(u => `${u} is a list of many things: its other photographs are of the others. Give the photograph's own address, and another newsroom's report`)];
    if (!desk) why.push(`“${s.section}” is not a desk: ${DESKS.map(d => d.id).join(', ')}`);
    if (!why.length) { const story = storyOf(s, now); if (s.cards) story.noReel = String(s.cards).trim(); why.push(...whyNotFit(s, story, kit), ...whyNotNew(story, { posted, near: [...near, ...ready.map(r => r.story)], off })); why.push(...(s.strange ? [] : weakOpening(s.hook).concat(namesOne(s.hook, [s.headline, s.ours, ...(s.details || []), ...(s.more || []), ...(s.facts || []).map(f => f.say)].join(' ')) ? [] : [UNNAMED]).map(w => `people leave openings like the hook: ${w} ("strange": why this one is different)`))); if (!why.length) ready.push({ desk, story }); }
    if (why.length) wrong.push(`${s.headline || '(no headline)'}\n    ${why.join('\n    ')}`);
  }
  for (const { story } of ready) {
    const w = tapFor(story), said = [story.hook, ...story.told].join(' ');
    console.log(`${only ? 'fit to tell' : 'told'}: ${story.headline}\n  “${said}”\n  ${said.split(/\s+/).length} words · ${w.length ? `waits for a tap (${w.map(x => `${x.what}: ${x.word}`).join('; ')})` : 'may go by itself'}`);
    const look = toLookUp([story.hook, ...story.told, story.ours, story.headline].join(' '));
    if (look.length) console.log(`  CHECK outside its reports — ${look.join(', ')}`);
    // Named with no "now:", a page's photographs are FILE. Six stories' own were, of the day itself (31 December 2026).
    const own = new Set([...story.sources.map(x => x.link), ...(story.looked || []).flatMap(f => f.from || [])]), file = (story.picturePages || []).filter(p => own.has(p));
    if (file.length) console.log(`  🟠 ${file.length} of its own reports named with no "now:", so their photographs will say FILE: put "now:" before each whose photograph is of this news`);
    for (const l of saidShort(scriptShort(story.hook, story.told, story.headline))) console.log(`  ${l}`);
  }
  if (wrong.length) throw new Error(`not fit to tell:\n  ${wrong.join('\n  ')}`);
  if (only) return;

  let edition = await load(ROOT, id);
  // Read already, by whoever wrote them; but a story of the list that nobody has read stays unread.
  const read = edition.checkedAt && edition.checkedAt === (edition.toppedAt || edition.builtAt);
  edition = topUp(edition, DESKS.map(d => ({ id: d.id, label: d.label, stories: ready.filter(r => r.desk.id === d.id).map(r => r.story) })), { now }).edition;
  if (read) edition.checkedAt = edition.toppedAt;
  const { server, port } = await serve(ROOT);
  try {
    for (const { desk, story } of ready) {
      const s = edition.sections.find(x => x.id === desk.id), put = s.stories.find(x => x.byHand && x.headline === story.headline), n = placeOf(s.stories, put);
      await drawPost(edition, s, put, n, { port, opts: { ...renderOptions(), noPhotos: true } });
      console.log(`${id} ${desk.id}-${n}: ${put.headline}`);
    }
  } finally { server.close(); }
  await saveInPlace(ROOT, edition);
  execFileSync(process.execPath, [join(ROOT, 'automation/caption.mjs'), '--all', '--edition', id, '--in-place'], { stdio: 'ignore' });
  const bad = validate(await load(ROOT, id));
  if (bad.length) throw new Error(`the list is not fit to offer: ${bad.join('; ')}`);
}
main().then(() => process.exit(0), e => { console.error(`from-story: ${e.message}`); process.exit(1); });
