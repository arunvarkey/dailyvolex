#!/usr/bin/env node
/* Pictures of our own in a story's Reel: the years of a life, a journey over a
 * map, 325 people as 325 figures (automation/lib/scenes.mjs says what one may
 * say; automation/scene-draw.js draws them).
 *
 *   node automation/scenes.mjs --edition <id> --post india-3 --set '[{"say":2,"word":"prison","kind":"number","big":"6 years","small":"in prison","icon":"landmark"}]'
 *        "stay": true in one keeps it up until its sentence is over: where the voice names somebody no picture is of
 *   node automation/scenes.mjs --edition <id> --post india-3 --pages "url,url"   pages whose own photographs may be used: of the same people before this news, shown as FILE; "now:https://…" for a page of this news, "gallery:https://…" for one that is nothing but its photographs, read all through (never a page with other stories on it); a picture's own address may be given too
 *   node automation/scenes.mjs --edition <id> --post india-3 --who "part of the picture's address|Leopoldo Luque|Maradona's doctor|0.5"   shown only as the name is said, held on them (0.5: how far across the picture they stand), the name under it
 *   node automation/scenes.mjs --edition <id> --post india-3 --open "part of the picture's address"   the one it opens on, the hook over it
 *   node automation/scenes.mjs --edition <id> --post india-3 --only "part,part,…"   these and no others: each has been looked at
 *   node automation/scenes.mjs --edition <id> --post india-3 --hold "part of the picture's address|0.25;;…"   where across it (0 to 1) what it is of stands, when the page's own guess lets the shot drift off it; a third number, "…|0.42|0", is how far down it is held (0: the top of it), for a head a near shot cuts off
 *   node automation/scenes.mjs --edition <id> --post india-3 --crop "part of the picture's address|0,0.4,1,0.6;;…"   the only part of it that is shown (left, top, width, height, 0 to 1), in the film, on the cover and on the last page: for somebody in it who is not to be seen. With --only, so that nobody else's copy comes in whole. Never to take a mark off
 *   node automation/scenes.mjs --edition <id> --post india-3 --old "part,part"   a picture older than the news though its page is of the news: shown as FILE; "all" for a forecast, whose pictures are all of another time
 *   node automation/scenes.mjs --edition <id> --post india-3 --where "Kuwait City · Wednesday"   where and when it happened, on the first picture after the opening line
 *        "…|part of the photograph's address": the one it is true of. Without it the place is written only where that photograph is the one the Reel opens on
 *        --where none: no place at all, for a story of several, where the first one named would stand on a photograph of another
 *   node automation/scenes.mjs --edition <id> --post india-3 --plate "shield,indian-rupee,smartphone|teal"   a Reel drawn from end to end, for a story no honest photograph is to be had of: the poster it opens on (the thing itself, then what goes with it; a colour; and "|india:br" for a place behind it). Every sentence has its drawing first (--set). "" takes it off
 *   node automation/scenes.mjs --edition <id> --post india-3 --film "https://images-assets.nasa.gov/…~large.mp4|12|5;;…|40|4|file"   real film, free for everybody (automation/films.mjs finds it): from which second, for how many; "file" where it is older than the news. The first one of today's opens the Reel. "none" takes it off
 *   node automation/scenes.mjs --edition <id> --post india-3 --clear
 *   node automation/scenes.mjs --edition <id> --post india-3 --look work/scene   draws each, to be looked at first
 *
 * The owner, 2026-12-22: "try to get more pictures", "or be creative". Whoever
 * runs it commits and pushes; the Reel is made again with them.
 */
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { load, saveInPlace, validate } from './lib/edition.mjs';
import { find } from './lib/revise.mjs';
import { whyNotScenes, whyNotPlate, pinned, listPage } from './lib/scenes.mjs';
import { whyDrawn } from './lib/better.mjs';
import { filmsFrom, whyNotFilms } from './lib/freefilm.mjs';
import { tooNear, takePassBack } from './lib/motion.mjs';
import { reportFor } from './reports.mjs';
import { serve } from './render.mjs';
import { launchChrome, closeChrome, openPage } from './lib/cdp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// A word that is itself a name of something is not this one's: "--look --edition …" drew into a folder called --edition (2026-12-26).
const arg = name => { const i = process.argv.indexOf(`--${name}`), v = process.argv[i + 1] ?? ''; return i < 0 ? null : v.startsWith('--') ? '' : v; };
const json = async p => JSON.parse(await readFile(join(ROOT, p), 'utf8'));

/* Where and when, on the first picture: a place the telling or its reports name, and a day; short enough to be read at a
   glance. Pure. */
const DAYS = /^(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day(?: (?:morning|afternoon|evening|night))?$|^(?:Today|Tonight|This week|This month)$|^(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}$/;
export function whyNotWhere(where, story) {
  const why = [], [place, day] = String(where).split('·').map(x => x.trim());
  if (String(where).length > 34) why.push(`it is ${String(where).length} characters; 34 at most`);
  if (!place || !day) why.push('a place and a day, "Kuwait City · Wednesday"');
  if (day && !DAYS.test(day)) why.push(`“${day}” is not a day as it is said`);
  const all = [story?.hook, story?.headline, story?.display, story?.summary, ...(story?.told || []), ...(story?.details || []), ...(story?.more || []).flat(), ...(story?.looked || []).map(f => f.say), ...(story?.scenes || []).flatMap(s => (s.marks || []).map(m => m.label))].join(' ').toLowerCase();
  if (place && !place.toLowerCase().split(/[\s,]+/).filter(w => w.length > 2).every(w => all.includes(w))) why.push(`“${place}” is not in the story`);
  return why;
}
async function look(scenes, into, size = [1080, 860]) {
  await mkdir(into, { recursive: true });
  const { server, port } = await serve(ROOT), chrome = await launchChrome({ port: 9377 });
  try {
    const page = await openPage(chrome.port, `http://127.0.0.1:${port}/automation/motion-frame.html`);
    for (let i = 0; i < 60; i++) { try { if (await page.evaluate("typeof window.dvLoad === 'function'")) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
    for (const [i, s] of scenes.entries()) {
      const url = await page.evaluate(`window.dvScene(${JSON.stringify(s)}, ${size[0]}, ${size[1]}, 3.4)`, true);
      await writeFile(join(into, `${i + 1}-${s.kind}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    }
    page.close();
  } finally { await closeChrome(chrome); server.close(); }
}

export async function main() {
  const id = arg('edition'), post = arg('post'), set = arg('set'), pages = arg('pages'), into = arg('look'), who = arg('who'), open = arg('open'), only = arg('only'), cues = arg('at'), files = arg('file'), holds = arg('hold'), old = arg('old'), where = arg('where'), crop = arg('crop'), film = arg('film'), plate = arg('plate'), clear = process.argv.includes('--clear');
  if (!id || !post || (!set && !pages && !who && !open && !only && cues == null && files == null && holds == null && old == null && where == null && crop == null && film == null && plate == null && !clear && into == null)) throw new Error('usage: scenes.mjs --edition <id> --post <id> (--set \'[…]\' | --pages "url,url" | --at "part|sentence|word;;…" | --open part | --file "Name" | --look <folder> | --clear)');
  const edition = await load(ROOT, id), at = find(edition, post), story = at?.story;
  if (!story) throw new Error(`there is no ${post} in ${id}`);
  // The poster is set before the drawings are read: a Reel with no photograph may have more of them.
  const kit = async () => ({ maps: await json('automation/explain/maps.json'), icons: (await json('automation/explain/icons.json')).icons });
  if (plate?.trim() && !arg('anyway')) throw new Error(`not set on ${post}: ${whyDrawn({ plate })} (--anyway "why" where the owner has asked for it)`);
  if (plate != null) {
    const [icons, tone, place] = plate.split('|').map(x => x.trim()), [map, region] = String(place || '').split(':');
    if (plate.trim()) { story.plate = { icons: icons.split(',').map(x => x.trim()).filter(Boolean), tone, ...(region ? { map, id: region } : {}) }; delete story.noReel; } else delete story.plate;
  }
  if (set) {
    const scenes = JSON.parse(set), read = (await reportFor(id, post))?.paragraphs || [];
    const why = whyNotScenes(scenes, { ...story, read }, { maps: await json('automation/explain/maps.json'), icons: (await json('automation/explain/icons.json')).icons });
    if (why.length) throw new Error(`not set on ${post}: ${why.join('; ')}`);
    story.scenes = scenes;
  }
  if (plate?.trim()) { const why = whyNotPlate(story.plate, story, await kit()); if (why.length) throw new Error(`not set on ${post}: ${why.join('; ')}`); }
  if (pages != null) {
    const urls = pages.split(',').map(x => x.trim()).filter(Boolean);
    for (const u of urls) if (!/^(?:(?:now|gallery|more):)?https:\/\//.test(u)) throw new Error(`${u} is not an address`); else if (listPage(u)) throw new Error(`${u} is a list of many things: its other photographs are of the others. Give the photograph's own address`);
    if (JSON.stringify(urls) !== JSON.stringify(story.picturePages || [])) story.pagesAt = new Date().toISOString(); // and the Reel is made again with what stands there
    if (urls.length) story.picturePages = urls; else delete story.picturePages;
    delete story.picturesKept;   // more are wanted than the ones its Reel was passed with (lib/motion.mjs, keptPictures)
  }
  if (film != null) {
    const films = film.trim() === 'none' ? [] : filmsFrom(film), why = whyNotFilms(films); if (why.length) throw new Error(`--film: ${why.join('; ')}`);
    if (JSON.stringify(films) !== JSON.stringify(story.films || [])) story.pagesAt = new Date().toISOString();
    if (films.length) story.films = films; else delete story.films;
  }
  if (who) {
    const [match, name, role, across] = who.split('|').map(x => x.trim()), told = [story.hook, ...(story.told || [])].join(' ');
    if (!match || match.length < 6 || !name || !role) throw new Error('--who "part of its address|Name|who they are"');
    if (!told.includes(name.split(' ').pop())) throw new Error(`${name} is not named in the telling: a picture of them has no place in it`);
    const x = across == null ? 0.5 : Number(across); if (!(x >= 0 && x <= 1)) throw new Error('how far across the picture they stand: 0 to 1');
    if (role.length > 40) throw new Error(`“${role}” is ${role.length} characters; 40 at most`);
    story.pictureWho = [...(story.pictureWho || []).filter(x => x.match !== match), { match, name, role, at: x }];
    story.scenes = story.scenes || [];
  }
  /* --at "part of its address|2|Akriti": shown as sentence 2 says that word, and not again; "|again" if it may come back. */
  if (cues != null) {
    story.pictureAt = cues.split(';;').map(x => x.trim()).filter(Boolean).map(x => {
      const [match, n, word, more] = x.split('|').map(y => y.trim()), say = Number(n), line = [story.hook, ...(story.told || [])][say];
      if (!match || match.length < 6 || !Number.isInteger(say) || !line) throw new Error(`--at "part of its address|sentence|word": ${x}`);
      if (word && !line.toLowerCase().includes(word.toLowerCase())) throw new Error(`“${word}” is not said in sentence ${say}`);
      return { match, say, ...(word ? { word } : {}), ...(more === 'again' ? { again: true } : {}) };
    });
    if (!story.pictureAt.length) delete story.pictureAt;
  }
  if (holds != null) {
    story.pictureHold = holds.split(';;').map(x => x.trim()).filter(Boolean).map(x => {
      const [match, across, down] = x.split('|').map(y => y.trim()), at = Number(across), top = down == null ? null : Number(down);
      if (!match || match.length < 6 || across === '' || across == null || !(at >= 0 && at <= 1) || (top != null && !(down !== '' && top >= 0 && top <= 1))) throw new Error(`--hold "part of its address|0 to 1", or "…|0 to 1|0 to 1": ${x}`);
      return { match, at, ...(top != null ? { top } : {}) };
    });
    if (!story.pictureHold.length) delete story.pictureHold;
  }
  if (files != null) { story.filesAlso = files.split(',').map(x => x.trim()).filter(Boolean); if (story.filesAlso.some(n => ![story.hook, ...(story.told || [])].join(' ').includes(n))) throw new Error('--file: a name the telling says'); if (!story.filesAlso.length) delete story.filesAlso; }
  if (old != null) { story.pictureOld = old.split(',').map(x => x.trim()).filter(Boolean); if (story.pictureOld.some(x => x !== 'all' && x.length < 6)) throw new Error('--old: more of each address than that, or "all"'); if (!story.pictureOld.length) delete story.pictureOld; }
  if (where != null) {
    const [there, its] = where.split('|').map(x => x.trim());
    const bad = there && there !== 'none' ? whyNotWhere(there, story) : []; if (its && its.length < 6) bad.push('more of the photograph\'s address than that'); if (bad.length) throw new Error(`--where: ${bad.join('; ')}`);
    if (there) story.where = there; else delete story.where;
    if (there && its) story.whereOn = its; else delete story.whereOn;
  }
  if (open) { if (open.length < 6) throw new Error('--open: more of its address than that'); story.openWith = open; }
  if (only) { const parts = only.split(',').map(x => x.trim()).filter(Boolean); if (parts.some(x => x.length < 6)) throw new Error('--only: more of each address than that'); story.onlyPictures = parts; }
  if (crop != null) {
    story.pictureCut = crop.split(';;').map(x => x.trim()).filter(Boolean).map(x => {
      const [match, part] = x.split('|').map(y => y.trim()), box = String(part || '').split(',').map(Number);
      if (!match || match.length < 6 || box.length !== 4 || box.some(n => !(n >= 0 && n <= 1)) || box[2] < 0.3 || box[3] < 0.3 || box[0] + box[2] > 1.001 || box[1] + box[3] > 1.001) throw new Error(`--crop "part of its address|left,top,width,height", each 0 to 1 and a third of it at least: ${x}`);
      return { match, box };
    });
    // The same photograph from another newsroom would come in whole.
    if (story.pictureCut.length && !(story.onlyPictures || []).length) throw new Error('--crop needs --only as well: another newsroom\'s copy of the picture would be shown whole');
    if (!story.pictureCut.length) delete story.pictureCut;
  }
  if (clear) { delete story.scenes; delete story.picturePages; delete story.pictureWho; delete story.openWith; delete story.films; delete story.onlyPictures; delete story.picturesKept; delete story.pictureAt; delete story.filesAlso; delete story.pictureHold; delete story.pictureOld; delete story.pictureCut; delete story.where; delete story.plate; }
  if (set || pages != null || who || open || only || cues != null || files != null || holds != null || old != null || where != null || crop != null || film != null || plate != null || clear) {
    const near = cues != null || set ? tooNear(story) : [];
    if (near.length) throw new Error(near.join('; '));
    delete story.movingTried; delete story.movingWhy;   // looked for once in twelve hours — but not when what it is made of has just been put right
    const back = takePassBack(edition, post, { held: (await json('data/held.json').catch(() => ({}))).held || [], posted: (await json('data/ledger.json').catch(() => ({}))).posted || [] });
    if (back) console.log(`🟠 ${back} had been passed: the pass is taken back, and it is made again with this. Look at it again`);
    await saveInPlace(ROOT, edition);
    const wrong = validate(await load(ROOT, id));
    if (wrong.length) throw new Error(`the edition is not fit to offer after the change: ${wrong.join('; ')}`);
    console.log(`${post}: ${(story.scenes || []).length} drawn picture(s), ${(story.picturePages || []).length} more page(s) to look on`);
    if (set && (story.scenes || []).length < 4) console.log(`🟠 ${post}: four drawings are wanted, so that a third of the Reel is our own work (lib/better.mjs, MINE)`);
  }
  if (into != null) { await look((story.scenes || []).map(pinned), resolve(ROOT, into || 'work/scene')); console.log(`drawn into ${into || 'work/scene'}`); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().then(() => process.exit(0), err => { console.error(`scenes: ${err.message}`); process.exit(1); });
