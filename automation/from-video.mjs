#!/usr/bin/env node
/* A Reel of ours told over the owner's own film.
 *
 * The owner, 2026-12-23, with 71 seconds of a night in Lucknow: "Make a reel
 * with this news". So what the film shows is found out (two newsrooms, as for
 * any story), and it becomes a story like any other, in a list of its own:
 * cards, our headline, our line, a telling, drawn pictures; and its moving
 * Reel is made on the builder with the film's own moments between the news's
 * photographs. automation/own-video.mjs is for a video posted as it is.
 *
 *   node automation/from-video.mjs --file <video> --story <story.json> --shots "0-6,17-21,33-37"
 *
 *   story.json: { headline, ours, details[], more[], hook, told[], news, matters, cover, ask, category, section,
 *                 sources: [{ source, title, link }], facts: [{ say, from[] }], scenes[], pages[] }
 *   --shots   the moments to use, in seconds, the opening one first (six seconds; the rest four)
 *   --crop    how the picture is trimmed (ffmpeg crop), for a film with an edge
 *
 * Held to the same rules as a story read from a newsroom: what lib/ours.mjs
 * refuses there is refused here. Whoever runs it commits and pushes; the
 * Moving Reels job makes the Reel. NOTHING IS POSTED.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { TODAY, create, dirFor, idFor, pointTo, saveInPlace, load, validate } from './lib/edition.mjs';
import { whyNotOurs, whyNotHeadline, whyNotTold, whyNotWhole, whyNotOpening, whyNotCover, whyNotAsk, whyNotLooked } from './lib/ours.mjs';
import { whyNotScenes } from './lib/scenes.mjs';
import { serve, drawPost, renderOptions } from './render.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = n => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : null; };
const ff = args => execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args]);

async function main() {
  const file = arg('file'), from = arg('story'), shots = String(arg('shots') || '').split(',').filter(Boolean).map(x => x.split('-').map(Number));
  if (!file || !from || !shots.length || shots.some(([a, b]) => !(b > a))) throw new Error('usage: from-video.mjs --file <video> --story <story.json> --shots "0-6,17-21"');
  const s = JSON.parse(readFileSync(from, 'utf8')), now = new Date(), id = idFor({ kind: 'breaking', at: now }), sec = s.section || 'india';
  const outlets = [...new Set((s.sources || []).map(x => x.source))];
  if (outlets.length < 2) throw new Error('what a film shows is said by two newsrooms at least, or it is not said');
  const story = {
    headline: s.headline, display: s.headline, original: s.sources[0].title, truncated: false, lostAttribution: false, usable: true,
    category: s.category || 'INDIA', desk: sec, conflicts: [], followsUp: null, source: outlets.join(' · '), sourceNames: outlets, corroboration: outlets.length,
    link: s.sources[0].link, summary: s.details[0], summaryFrom: 'article', details: s.details, more: s.more?.length ? [s.more] : [], sources: s.sources,
    titles: s.sources.map(x => x.title), published: s.published || now.toISOString(), section: sec, tier: 'lead', score: 10, addedAt: now.toISOString(), layout: 'breaking',
    alt: `A news card from @dailyvolex, headed ${s.category || 'INDIA'}. It reads: “${s.headline}”.`,
    ours: s.ours, ownHeadline: true, coverLine: s.cover, hook: s.hook, told: s.told, whole: { news: s.told[s.news - 1], matters: s.told[s.matters - 1] },
    looked: (s.facts || []).map(f => ({ say: f.say, from: f.from })), ...(s.ask ? { ask: s.ask } : {}), ...(s.pages?.length ? { picturePages: s.pages } : {}),
  };
  const maps = JSON.parse(readFileSync(join(ROOT, 'automation/explain/maps.json'), 'utf8')), icons = JSON.parse(readFileSync(join(ROOT, 'automation/explain/icons.json'), 'utf8')).icons;
  const why = [
    ...(s.facts || []).flatMap(f => whyNotLooked(f.say, f.from).map(w => `the fact “${f.say}”: ${w}`)),
    ...whyNotHeadline(s.headline, { ...story, headline: story.original, display: story.original }).map(w => `the headline: ${w}`), ...whyNotOurs(s.ours, story).map(w => `our line: ${w}`), ...whyNotTold(s.told, story).map(w => `the telling: ${w}`),
    ...whyNotWhole(s.news, s.matters, s.told), ...whyNotOpening(s.hook, story).map(w => `the hook: ${w}`), ...whyNotCover(s.cover, story).map(w => `the cover: ${w}`),
    ...(s.ask ? whyNotAsk(s.ask, story).map(w => `the question: ${w}`) : []), ...(s.scenes?.length ? whyNotScenes(s.scenes, story, { maps, icons }) : []),
  ];
  if (why.length) throw new Error(`not fit to tell:\n  ${why.join('\n  ')}`);
  if (s.scenes?.length) story.scenes = s.scenes;
  if (process.argv.includes('--try')) { console.log(`${s.headline}\n  “${s.hook} ${s.told.join(' ')}”\n  ${[s.hook, ...s.told].join(' ').split(/\s+/).length} words: fit to tell`); return; }

  const home = join(dirFor(id), sec, 'film'), crop = arg('crop');
  mkdirSync(join(ROOT, home), { recursive: true });
  story.ownClips = shots.map(([a, b], i) => {
    const out = join(home, `${i + 1}.mp4`);
    ff(['-ss', String(a), '-t', String(b - a), '-i', file, '-an', '-vf', `${crop ? `crop=${crop},` : ''}scale=1280:-2`, '-c:v', 'libx264', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(ROOT, out)]);
    return { file: out, seconds: b - a };
  });
  // Its cards' picture: a frame of the opening moment.
  mkdirSync(join(ROOT, 'work/photos', sec), { recursive: true });
  const still = `work/photos/${sec}/own-${id}.jpg`;
  ff(['-ss', String(Math.min(2, story.ownClips[0].seconds / 2)), '-i', join(ROOT, story.ownClips[0].file), '-frames:v', '1', '-q:v', '2', join(ROOT, still)]);
  story.photo = { path: still, credit: '', license: 'owner', pageUrl: null, query: '(the owner\'s film)', url: null, size: '1280×720', edge: 1280, from: 'film' };

  const edition = create({ id, kind: 'breaking', sections: [{ id: sec, label: sec.toUpperCase(), stories: [story], posts: [] }] });
  edition.checkedAt = now.toISOString();
  writeFileSync(join(ROOT, dirFor(id), 'edition.json'), JSON.stringify(edition, null, 2) + '\n');
  const { server, port } = await serve(ROOT);
  try { await drawPost(edition, edition.sections[0], story, 1, { port, opts: renderOptions() }); } finally { server.close(); }
  await saveInPlace(ROOT, edition);
  execFileSync(process.execPath, [join(ROOT, 'automation/caption.mjs'), '--all', '--edition', id, '--in-place'], { stdio: 'inherit' });
  const wrong = validate(await load(ROOT, id));
  if (wrong.length) throw new Error(`not fit to offer: ${wrong.join('; ')}`);
  let today = null; try { today = JSON.parse(readFileSync(join(ROOT, TODAY), 'utf8')); } catch { /* none yet */ }
  writeFileSync(join(ROOT, TODAY), JSON.stringify(pointTo(today, edition), null, 2) + '\n');
  console.log(`${id}: ${s.headline} — ${sec}-1, ${shots.length} moments of the film; its Reel is made after the push`);
}
main().then(() => process.exit(0), e => { console.error(`from-video: ${e.message}`); process.exit(1); });
