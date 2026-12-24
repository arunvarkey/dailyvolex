#!/usr/bin/env node
/* Is a Reel actually made from a clip — the film, its still, its caption,
 * and a post that can be approved and would be published as a Reel?
 *
 * lib/clip.mjs is tested as arithmetic (automation/test.mjs). This runs the
 * thing itself, on the sample edition: a film is made here with ffmpeg (no
 * newsroom and no X can be reached from where tests run), handed to the
 * stage as the clip, and what comes out is measured.
 *
 * Needs the sample build (npm run build:sample), Chrome, and ffmpeg.
 *
 *   node automation/test-clip.mjs
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, cpSync, rmSync, readdirSync, renameSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { validate } from './lib/edition.mjs';
import { plan } from './lib/plan.mjs';
import { measure } from './clip.mjs';
import { END } from './lib/clip.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/* It writes into the lists it finds: films, cards, a story withdrawn. Run in
   the working copy on 2026-12-22, its made-up clips went out with a commit
   and stood in the owner's list for some minutes, with a button to post
   them. So: on the builder, whose copy is thrown away, or in a copy. */
if (existsSync(join(ROOT, '.git')) && !process.env.CI) {
  console.error('This test changes the lists it is run on. Run it in a copy without .git (tar the folder elsewhere), not here.');
  process.exit(2);
}
let passed = 0, failed = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { passed++; console.log(`PASS  ${name}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? `  [${detail}]` : ''}`); }
};
/* With a limit: on 2026-12-08 this step sat for thirteen minutes without a
   word and took the whole job with it at its fifteenth. Whatever stops
   answering now stops this in four, and says which command it was. */
const LIMIT = 240_000;
const node = args => {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: LIMIT });
  if (r.error?.code === 'ETIMEDOUT') { console.error(`did not finish in ${LIMIT / 1000}s: node ${args.join(' ')}`); process.exit(1); }
  return r;
};

if (spawnSync('ffmpeg', ['-version']).status !== 0) {
  console.log('FAIL  ffmpeg is here to make a Reel with');
  console.log('\n0 passed, 1 failed');
  process.exit(1);
}

const today = JSON.parse(readFileSync(join(ROOT, 'data/today.json'), 'utf8'));
const id = today.regular.id, file = join(ROOT, `data/editions/${id}/edition.json`);
const read = () => JSON.parse(readFileSync(file, 'utf8'));
let edition = read();
const where = edition.sections.flatMap(s => (s.posts || []).filter(p => p.kind === 'carousel').map(p => ({
  section: s, post: p, story: s.stories.find(st => (st.display || st.headline) === p.story) }))).find(x => (x.story?.footage || []).length);
ok('the sample edition has a story with a clip set into its article', !!where);
if (!where) { console.log(`\n${passed} passed, ${failed + 1} failed`); process.exit(1); }
const postId = where.post.id, clipId = `${postId}-clip`;

// A film to stand for the clip: six seconds, wide, with a tone on it.
mkdirSync(join(ROOT, 'work'), { recursive: true });
const made = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30:duration=6',
  '-f', 'lavfi', '-i', 'sine=frequency=440:duration=6', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest',
  join(ROOT, 'work/test-clip.mp4')]);
ok('a film was made to stand for the clip', made.status === 0 && existsSync(join(ROOT, 'work/test-clip.mp4')));

/* A wire's clip is refused, and nothing is made. */
{
  const before = readFileSync(file, 'utf8');
  const e = read();
  for (const s of e.sections) for (const st of s.stories) for (const f of (st.footage || [])) { f.whose = 'agency'; f.by = 'ANI'; }
  writeFileSync(file, JSON.stringify(e, null, 2) + '\n');
  const r = node(['automation/revise.mjs', '--edition', id, '--what', 'clip', '--post', postId, '--clip-file', 'work/test-clip.mp4', '--out', 'work/revise-clip.json']);
  const said = JSON.parse(readFileSync(join(ROOT, 'work/revise-clip.json'), 'utf8'));
  ok('a news agency’s clip is refused, with the reason, and nothing is made',
    r.status === 0 && said.changed === false && /news agency’s footage/.test(said.said)
    && !read().sections.some(s => s.posts.some(p => p.id === clipId)) && !existsSync(join(ROOT, dirname(where.post.files[0]), 'clip.mp4')),
    (r.stderr || '').slice(-200));
  writeFileSync(file, before);
}

const r = node(['automation/revise.mjs', '--edition', id, '--what', 'clip', '--post', postId, '--clip-file', 'work/test-clip.mp4', '--out', 'work/revise-clip.json']);
const said = r.status === 0 ? JSON.parse(readFileSync(join(ROOT, 'work/revise-clip.json'), 'utf8')) : {};
ok('asked for, the Reel is made', r.status === 0 && said.changed === true && said.clip === clipId && /a Reel is made from the clip by @/.test(said.said || ''),
  (r.stderr || r.stdout || '').slice(-300));

edition = read();
const section = edition.sections.find(s => s.posts.some(p => p.id === clipId));
const clip = section?.posts.find(p => p.id === clipId);
ok('it is a post of its own, named for the post it was made from',
  !!clip && clip.kind === 'video' && clip.of === postId && clip.story === where.post.story && clip.files.length === 1
  && clip.files[0] === `${dirname(where.post.files[0])}/clip.mp4` && clip.cover === `${dirname(where.post.files[0])}/clip-cover.jpg`
  && clip.clip?.by === where.story.footage[0].by && !clip.as);
ok('the cards it was made from are untouched, and so is their story’s place in line',
  section.posts.some(p => p.id === postId && p.kind === 'carousel')
  && (section.stories.find(st => (st.display || st.headline) === where.post.story).revised || 0) === (where.story.revised || 0));
ok('the edition is still fit to offer', validate(edition).length === 0, validate(edition).join('; '));

if (clip) {
  const film = measure(join(ROOT, clip.files[0]));
  // …and then our signature, for END seconds (the full-screen look, 2026-12-13): the clip is never cut.
  ok('the film is a Reel’s shape, runs as long as the clip and then the signature, and has the clip’s sound',
    !!film && film.w === 1080 && film.h === 1920 && Math.abs(film.seconds - (6 + END)) < 0.4 && film.sound === true, JSON.stringify(film));
  /* The full-screen look: the frame's top is the clip blurred, not paper;
     and the last second is the signature over it, not the film's box. */
  {
    const px = t => { const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', join(ROOT, clip.files[0]), '-frames:v', '1',
      '-vf', 'crop=8:8:536:40,scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer' }); return [...(r.stdout || [])]; };
    const top = px(2), last = px(6 + END - 0.3);
    ok('it is full screen: the top of the frame is the film blurred, not the paper of before',
      top.length === 3 && !(top[0] > 225 && top[1] > 220 && top[2] > 210), JSON.stringify(top));
    /* "Let it be video and the news" (the owner, 2026-12-15): no border of
       light round the film — a wide one runs to the screen's edges, as
       sharp there as in the middle — and it ends on the channel's picture,
       whose night is violet-blue. */
    const at = (t, x, y) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', join(ROOT, clip.files[0]), '-frames:v', '1',
      '-vf', `crop=2:8:${x}:${y},scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer' }); return [...(r.stdout || [])]; };
    const src = (t, x, y) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', join(ROOT, 'work/test-clip.mp4'), '-frames:v', '1',
      '-vf', `scale=1080:608,crop=2:8:${x}:${y},scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer' }); return [...(r.stdout || [])]; };
    const { FULL_TOP } = await import('./lib/clip.mjs');
    const edge = at(2, 0, FULL_TOP + 300), film0 = src(2, 0, 300), night = at(6 + END - 0.3, 380 + 40, 560 + 40);
    ok('the video and the news: the film runs to the screen’s edge, with no border round it',
      edge.length === 3 && film0.length === 3 && edge.every((v, i) => Math.abs(v - film0[i]) < 40), JSON.stringify({ edge, film0 }));
    ok('and it ends on the channel’s picture, its night violet-blue',
      night.length === 3 && night[2] > night[0] + 15 && night[2] > night[1] + 25 && night[0] < 90, JSON.stringify(night));
  }
  ok('it has a still to stand for it', existsSync(join(ROOT, clip.cover)) && statSync(join(ROOT, clip.cover)).size > 8000);
  const caption = readFileSync(join(ROOT, clip.caption), 'utf8');
  const cards = readFileSync(join(ROOT, where.post.caption), 'utf8');
  ok('its caption is the story’s own, with who filmed it before the tags',
    caption.includes(`Video: @${clip.clip.by} on X`) && caption.includes(cards.trim().split('\n')[0])
    && caption.indexOf('Video: @') < caption.lastIndexOf('#') && caption.trim().split(/\n{2,}/).length === cards.trim().split(/\n{2,}/).length + 1);

  const at = { owner: 'o', repo: 'r', sha: 'abc123', exists: f => existsSync(join(ROOT, f)) };
  const named = plan(edition, `/approve ${clipId}`, at);
  ok('approved by name, it is one post: the film and its still at the approved commit',
    !named.error && named.posts.length === 1 && named.posts[0].kind === 'video' && /\/clip\.mp4$/.test(named.posts[0].urls[0])
    && /\/clip-cover\.jpg$/.test(named.posts[0].cover || ''), named.error || '');
  ok('approving the cards, the desk or everything does not post it',
    [`/approve ${postId}`, `/approve ${section.id}`, '/approve all'].every(w => { const p = plan(edition, w, at); return !p.error && !p.posts.some(x => x.id === clipId); }));

  // And the publisher, told not to post, says what it would: a reel, with the caption.
  writeFileSync(join(ROOT, 'work/plan-clip.json'), JSON.stringify({ posts: plan(edition, `/approve ${clipId}`, { exists: at.exists }).posts }, null, 2));
  const dry = node(['automation/publish.mjs', '--plan', 'work/plan-clip.json', '--dry-run']);
  ok('the publisher would put it out as a Reel, with that caption, and posts nothing when told not to',
    dry.status === 0 && /DRY RUN/.test(dry.stdout) && /video: .*clip\.mp4/.test(dry.stdout) && dry.stdout.includes(`Video: @${clip.clip.by} on X`),
    (dry.stderr || dry.stdout || '').slice(-300));

  // Asked again, it is made again in the same place: one Reel a post.
  const again = node(['automation/revise.mjs', '--edition', id, '--what', 'clip', '--post', postId, '--clip-file', 'work/test-clip.mp4']);
  ok('asked again, there is still one', again.status === 0 && read().sections.flatMap(s => s.posts).filter(p => p.id === clipId).length === 1);
}

/* ── A Reel from a post on X shared by its link (2026-12-12) ───────
   "/reel <link>": the story it is for is found among those on offer by the
   post's words, and the film is made with what the owner asked blurred and
   the channel's mark on it. Here the post's words are handed over, as X
   cannot be asked from where tests run. */
{
  // Put back as it was afterwards: the app's test, which runs next, uses
  // the first posts on the list, and a Reel beside one changes its row.
  const kept = readFileSync(file, 'utf8');
  const e0 = read();
  const other = e0.sections.flatMap(s => (s.posts || []).filter(p => p.kind === 'carousel').map(p => ({ post: p,
    story: s.stories.find(st => (st.display || st.headline) === p.story) }))).find(x => x.post.id !== postId && x.story);
  const reelId = `${other.post.id}-clip`;
  writeFileSync(join(ROOT, 'work/reel-words.txt'), '/reel https://x.com/someone/status/2131640421122269638?s=46 hide:top-right,bottom', 'utf8');
  const r = node(['automation/revise.mjs', '--edition', id, '--words-file', 'work/reel-words.txt', '--clip-file', 'work/test-clip.mp4',
    // --fixtures: were the story looked for in the news, it would be in
    // the saved search, never on the network.
    '--post-text', `Watch: ${other.story.display || other.story.headline} — this is unbelievable`, '--out', 'work/revise-reel.json', '--fixtures']);
  const said = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'work/revise-reel.json'), 'utf8')); } catch { return {}; } })();
  const reel = read().sections.flatMap(s => s.posts).find(p => p.id === reelId);
  ok('a post on X shared by its link is made into a Reel for the story on offer it is about',
    r.status === 0 && said.changed === true && said.what === 'reel' && said.post === other.post.id && !!reel && reel.of === other.post.id,
    (r.stderr || said.said || '').slice(-300));
  ok('with what the owner asked blurred, and the mark on the film, written down beside it',
    JSON.stringify(reel?.clip?.hide) === '["top-right","bottom"]' && reel?.clip?.mark === true && /blurred/.test(said.said || ''));
  // …and more of the story than its headline: its own lines, one by one (2026-12-12).
  ok('with the story’s own lines coming up as it plays, and how many said',
    !(other.story.details || []).filter(Boolean).length
      || (reel?.clip?.lines >= 1 && reel.clip.lines <= 8 && /(line coming up|facts, one after another,) as it plays/.test(said.said || '')),
    `${reel?.clip?.lines} · ${(said.said || '').slice(0, 200)}`);
  if (reel) {
    const film = measure(join(ROOT, reel.files[0]));
    ok('and it is a Reel’s shape, as long as the clip and the signature, with its sound', film && film.w === 1080 && film.h === 1920 && Math.abs(film.seconds - (6 + END)) < 0.6 && film.sound);
  }
  ok('the edition is still fit to offer', validate(read()).length === 0, validate(read()).join('; '));
  writeFileSync(join(ROOT, 'work/reel-words.txt'), '/reel https://x.com/someone/status/2131640421122269639', 'utf8');
  const none = node(['automation/revise.mjs', '--edition', id, '--words-file', 'work/reel-words.txt', '--clip-file', 'work/test-clip.mp4',
    '--post-text', 'Quiet afternoon by the lake with friends and cake', '--out', 'work/revise-reel.json', '--fixtures']);
  const no = JSON.parse(readFileSync(join(ROOT, 'work/revise-reel.json'), 'utf8'));
  ok('a post that no story on offer is about, and the news has nothing of, makes nothing, and says why',
    none.status === 0 && no.changed === false && /no story on offer is about this post/.test(no.said)
    // …and what the post says, so the owner can pick its story by number (2026-12-12).
    && /says: “Quiet afternoon by the lake with friends and cake”/.test(no.said) && /Reels page/.test(no.said)
    // …and that the news was searched too, and what came of it (2026-12-13).
    && /The news was searched for it too/.test(no.said) && /none of the 3 reports/.test(no.said), no.said);

  /* 2026-12-15: a second post on X of the same story, and "Make both". It
     is a second Reel beside the first, not the first made over. */
  const reelsOf = () => read().sections.flatMap(s => s.posts).filter(p => p.kind === 'video' && p.of === other.post.id);
  const ask = (words, out = 'work/revise-reel.json') => {
    writeFileSync(join(ROOT, 'work/reel-words.txt'), words, 'utf8');
    const run = node(['automation/revise.mjs', '--edition', id, '--words-file', 'work/reel-words.txt', '--clip-file', 'work/test-clip.mp4', '--out', out]);
    let got = {}; try { got = JSON.parse(readFileSync(join(ROOT, out), 'utf8')); } catch { /* said below */ }
    return { run, got };
  };
  const firstFilm = reel ? statSync(join(ROOT, reel.files[0])).mtimeMs : 0;
  const second = ask(`/reel https://x.com/another/status/2131640421122269700 ${other.post.id}`);
  const after2 = reelsOf();
  const r2 = after2.find(p => p.id === `${reelId}-2`);
  ok('a second clip of the same story is a second Reel beside the first, which is kept as it was',
    second.run.status === 0 && second.got.changed === true && after2.length === 2 && !!r2
    && r2.files[0].endsWith('/clip-2.mp4') && r2.cover.endsWith('/clip-2-cover.jpg') && existsSync(join(ROOT, r2.files[0]))
    && r2.caption.endsWith(`caption-${reelId}-2.txt`) && existsSync(join(ROOT, r2.caption))
    && after2.find(p => p.id === reelId)?.clip?.url === 'https://x.com/someone/status/2131640421122269638'
    && statSync(join(ROOT, reel.files[0])).mtimeMs === firstFilm
    && new RegExp(`in the list as \`${reelId}-2\`, beside \`${reelId}\`, which is kept`).test(second.got.said || ''),
    (second.run.stderr || second.got.said || '').slice(-300));
  ok('and the edition with both is fit to offer', validate(read()).length === 0, validate(read()).join('; '));
  const third = ask(`/reel https://x.com/third/status/2131640421122269701 ${other.post.id}`);
  ok('a third is refused, saying which to take off, and nothing is made',
    third.run.status === 0 && third.got.changed === false && /has two Reels already/.test(third.got.said || '')
    && new RegExp(`/remove ${reelId}-2`).test(third.got.said || '') && reelsOf().length === 2, third.got.said);
  const off = ask(`/remove ${reelId}-2`);
  const e2 = read(), left = reelsOf();
  ok('“/remove” of one Reel takes that one off, and the story, its cards and the other Reel stay',
    off.run.status === 0 && off.got.changed === true && left.length === 1 && left[0].id === reelId
    && e2.sections.flatMap(s => s.posts).some(p => p.id === other.post.id && p.kind === 'carousel')
    && !e2.sections.flatMap(s => s.stories).find(st => (st.display || st.headline) === other.post.story)?.withdrawn
    && /cards it was made from are still on offer/.test(off.got.said || ''), (off.run.stderr || off.got.said || '').slice(-300));
  writeFileSync(file, kept);
}

/* ── …and a post whose story is not on offer, found in the news ────
   The owner, 2026-12-13: "make the app such that when i paste the link and
   make video the video is made in our format". The post was a Karnataka
   RTI activist's murder, which no feed read had. The search is the saved
   one (automation/fixtures/reel-search-1.xml): two newsrooms' reports of
   the case, and one of something else. */
{
  const kept = readFileSync(file, 'utf8');
  const keptPointers = ['data/today.json', 'data/latest.json', 'data/ledger.json'].map(f => [f, readFileSync(join(ROOT, f), 'utf8')]);
  /* With nothing posted: the record this runs beside is the channel's own,
     and the story the saved search finds went out on 2026-12-13 — the
     search then rightly says it was posted already. */
  writeFileSync(join(ROOT, 'data/ledger.json'), JSON.stringify({ posted: [] }, null, 2) + '\n');
  /* Nothing on offer anywhere today but the sample: the real lists of the
     same day sit beside it, and on 2026-12-21 the morning's had a Karnataka
     BJP story the saved search's words matched first — so the story was
     "carried" from it, and the test that it is looked for in the news
     failed for a reason that is not in the code. Put aside, and back. */
  const day = id.slice(0, 10), aside = join(ROOT, 'work/editions-aside');
  const moved = readdirSync(join(ROOT, 'data/editions')).filter(d => d.startsWith(day) && d !== id);
  mkdirSync(aside, { recursive: true });
  for (const d of moved) renameSync(join(ROOT, 'data/editions', d), join(aside, d));
  try {
  const before = read();
  writeFileSync(join(ROOT, 'work/reel-words.txt'), '/reel https://x.com/someone/status/2132090423724438003', 'utf8');
  const r = node(['automation/revise.mjs', '--edition', id, '--words-file', 'work/reel-words.txt', '--clip-file', 'work/test-clip.mp4',
    '--post-text', 'Social worker RTI Activist Deepak patil\'s daughter she demanded the immediate arrest of BJP MLA Prabhu Chouhan 💥💥',
    '--out', 'work/revise-reel.json', '--fixtures']);
  const said = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'work/revise-reel.json'), 'utf8')); } catch { return {}; } })();
  const after = read();
  const added = after.sections.flatMap(s => s.stories.map(st => ({ s, st })))
    .find(x => /Prabhu Chauhan/.test(x.st.display || x.st.headline || ''));
  const post = added && (added.s.posts || []).find(p => p.kind === 'carousel' && p.story === (added.st.display || added.st.headline));
  const reel = post && (added.s.posts || []).find(p => p.id === `${post.id}-clip`);
  ok('a post whose story is not on offer has it looked for in the news, and added to the list with its cards',
    r.status === 0 && said.changed === true && said.found === true && !!added && added.st.corroboration >= 2
    && !!post && post.files.length >= 2 && post.files.every(f => existsSync(join(ROOT, f)))
    && after.sections.flatMap(s => s.stories).length === before.sections.flatMap(s => s.stories).length + 1,
    (r.stderr || said.said || '').slice(-400));
  ok('only the post’s own story is added — not the other report the search turned up',
    after.sections.flatMap(s => s.stories).filter(st => /photographer/.test(st.display || st.headline || '')).length
      === before.sections.flatMap(s => s.stories).filter(st => /photographer/.test(st.display || st.headline || '')).length);
  ok('and the Reel is made under its headline, in our look, and said so',
    !!reel && reel.of === post.id && /is added to your list as `/.test(said.said || '') && /A Reel is made from the clip/.test(said.said || '')
    && /full screen/.test(said.said || ''), (said.said || '').slice(0, 300));
  ok('the edition is still fit to offer, with the story found', validate(after).length === 0, validate(after).join('; '));
  } finally {
    for (const d of moved) renameSync(join(aside, d), join(ROOT, 'data/editions', d));
  }
  writeFileSync(file, kept);
  for (const [f, text] of keptPointers) writeFileSync(join(ROOT, f), text);
}

/* ── …and a post whose story is in an earlier list of today ────────
   2026-12-17: the Kolkata fire's film came at 9:26; the fire was in that
   morning's list, not posted, and the app showed the midday one. "This is
   news — the person who gives the first reel is the winner." Here the
   earlier list is the sample copied under another name of the same day,
   and the list shown has lost its last story on one desk. */
{
  const kept = readFileSync(file, 'utf8');
  const keptPointers = ['data/today.json', 'data/latest.json', 'data/ledger.json'].map(f => [f, readFileSync(join(ROOT, f), 'utf8')]);
  writeFileSync(join(ROOT, 'data/ledger.json'), JSON.stringify({ posted: [] }, null, 2) + '\n');
  const day = id.slice(0, 10);
  // A name of the same day that no real list has: the real lists may sit beside the sample.
  const earlierId = `${day}-earlier-test`;
  rmSync(join(ROOT, 'data/editions', earlierId), { recursive: true, force: true });
  cpSync(join(ROOT, 'data/editions', id), join(ROOT, 'data/editions', earlierId), { recursive: true });
  writeFileSync(join(ROOT, 'data/editions', earlierId, 'edition.json'),
    kept.split(`editions/${id}/`).join(`editions/${earlierId}/`).replace(`"id": "${id}"`, `"id": "${earlierId}"`));
  // The list shown without the last story of a desk whose last story has cards and no Reel.
  const shown = read();
  const sec = shown.sections.find(s => { const st = s.stories[s.stories.length - 1];
    const p = (s.posts || []).find(x => x.id === `${s.id}-${s.stories.length}` && x.kind === 'carousel');
    return st && !st.withdrawn && p && p.story === (st.display || st.headline) && !(s.posts || []).some(x => x.of === p.id); });
  ok('the sample has a desk whose last story has its cards', !!sec);
  if (sec) {
    const n = sec.stories.length, postAt = `${sec.id}-${n}`;
    const st = sec.stories.pop();
    sec.posts = sec.posts.filter(p => p.id !== postAt);
    writeFileSync(file, JSON.stringify(shown, null, 2) + '\n');
    writeFileSync(join(ROOT, 'work/reel-words.txt'), '/reel https://x.com/someone/status/2133475749445218335', 'utf8');
    const r = node(['automation/revise.mjs', '--edition', id, '--words-file', 'work/reel-words.txt', '--clip-file', 'work/test-clip.mp4',
      '--post-text', `Just now: ${st.display || st.headline}`, '--out', 'work/revise-reel.json', '--fixtures']);
    const said = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'work/revise-reel.json'), 'utf8')); } catch { return {}; } })();
    const after = read(), there = JSON.parse(readFileSync(join(ROOT, 'data/editions', earlierId, 'edition.json'), 'utf8'));
    const s2 = after.sections.find(s => s.id === sec.id);
    const back = s2.stories[n - 1], cards = (s2.posts || []).find(p => p.id === postAt && p.kind === 'carousel');
    const reel = (s2.posts || []).find(p => p.id === `${postAt}-clip`);
    ok('a post whose story is in an earlier list of today has it carried into the list shown, with its cards, and the Reel made',
      r.status === 0 && said.changed === true && said.post === postAt && said.carriedFrom === earlierId && !said.found
      && back?.carriedFrom === `${earlierId} ${postAt}` && !!cards && cards.files.length >= 2
      && cards.files.every(f => f.includes(`editions/${id}/`) && existsSync(join(ROOT, f)))
      && !!reel && reel.of === postAt && existsSync(join(ROOT, reel.files[0])),
      (r.stderr || said.said || '').slice(-400));
    ok('and it is withdrawn from the earlier list, saying where it went, so it is never offered twice',
      there.sections.find(s => s.id === sec.id)?.stories[n - 1]?.withdrawn === `Carried into ${id} as ${postAt}`
      && !there.sections.find(s => s.id === sec.id).posts.some(p => p.id === postAt));
    ok('the owner is told where it came from', /was in an earlier list today \(`[a-z]+-\d+`, not posted\), so it is carried into your list as `/.test(said.said || '')
      && /A Reel is made from the clip/.test(said.said || ''), (said.said || '').slice(0, 300));
    ok('both lists are fit to offer', validate(after).length === 0 && validate(there).length === 0,
      [...validate(after), ...validate(there)].join('; '));
  }
  writeFileSync(file, kept);
  rmSync(join(ROOT, 'data/editions', earlierId), { recursive: true, force: true });
  for (const [f, text] of keptPointers) writeFileSync(join(ROOT, f), text);
}

/* ── And a post taken off the list at the owner's word ────────────
   "Remove — not news" in the app is "/remove <post> not news" here. Run on
   the last post of the fullest desk — not the one the Reel was made from —
   so that no desk is emptied and nothing after this misses it. */
{
  const before = read();
  const fullest = [...before.sections].sort((a, b) => (b.posts || []).length - (a.posts || []).length)[0];
  /* …and not one the owner has lined up or posted under the same number:
     the run reads the real lists, and on 2026-12-09 "india-9" was waiting to
     go out when this picked it, and was rightly refused. */
  const listed = (file, ids) => { try { return ids(JSON.parse(readFileSync(join(ROOT, file), 'utf8'))); } catch { return []; } };
  const busy = new Set([
    ...listed('data/held.json', j => (j.held || []).filter(h => h.edition === id).flatMap(h => (h.posts || []).map(p => p.id))),
    ...listed('data/ledger.json', j => (j.posted || []).filter(p => p.edition === id).map(p => p.post)),
  ]);
  /* …nor the one the app's test looks for after this, the story on the channel's beat: which is last on the desk goes by
     what the day is searching for, and on 2026-12-24 it came to be that one. */
  const wanted = sec => new Set((sec.stories || []).filter(st => (st.beat || []).length || (st.footage || []).length).map(st => st.display || st.headline));
  const free = sec => (sec.posts || []).filter(p => p.kind === 'carousel' && !p.of && p.id !== postId && !busy.has(p.id) && !wanted(sec).has(p.story));
  const last = free(fullest).pop() || before.sections.flatMap(free).pop();
  writeFileSync(join(ROOT, 'work/remove-words.txt'), `/Remove ${last.id} not news`);
  const r = node(['automation/revise.mjs', '--edition', id, '--words-file', 'work/remove-words.txt', '--out', 'work/revise-remove.json']);
  const said = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'work/revise-remove.json'), 'utf8')); } catch { return null; } })();
  const after = read();
  const story = after.sections.flatMap(sec => sec.stories).find(st => (st.display || st.headline) === last.story);
  ok('a post is taken off the list at the owner’s word, and the story says why',
    r.status === 0 && said?.changed === true && /taken off the list/.test(said.said)
    && !after.sections.some(sec => (sec.posts || []).some(p => p.id === last.id))
    && story?.withdrawn === 'taken off by the owner: not news'
    && after.sections.flatMap(sec => sec.stories).length === before.sections.flatMap(sec => sec.stories).length,
    (r.stderr || r.stdout || '').slice(-300));
  ok('and it can no longer be approved, nor taken off twice', (() => {
    const p = plan(after, `/approve ${last.id}`, { owner: 'o', repo: 'r', sha: 'abc123', exists: f => existsSync(join(ROOT, f)) });
    const again = node(['automation/revise.mjs', '--edition', id, '--words-file', 'work/remove-words.txt', '--out', 'work/revise-remove.json']);
    const said2 = JSON.parse(readFileSync(join(ROOT, 'work/revise-remove.json'), 'utf8'));
    return (!!p.error || !p.posts.some(x => x.id === last.id)) && again.status === 0 && said2.changed === false && /no post/.test(said2.said);
  })());
}

/* ── Reels made without being asked for (autoreel.mjs, 2026-12-14) ──
   The story with a clip set into its report has its Reel made after a
   build, once, and says so; without a key X is not searched. */
{
  const kept = readFileSync(file, 'utf8');
  const e = read();
  for (const s of e.sections) {
    s.posts = (s.posts || []).filter(p => p.id !== clipId);
    for (const st of s.stories || []) {
      delete st.autoReel;
      /* What X says the post says — asked of nobody when built from
         fixtures — and a clip made without being asked must be about its
         story in its own words (autoreel.mjs). */
      if ((st.display || st.headline) === where.post.story)
        st.footage = (st.footage || []).map((f, i) => i ? f : { ...f, video: true, seconds: 6,
          text: `${st.display || st.headline} — this is what it looks like right now` });
    }
  }
  writeFileSync(file, JSON.stringify(e, null, 2) + '\n');
  const r = spawnSync(process.execPath, ['automation/autoreel.mjs', '--edition', id, '--clip-file', 'work/test-clip.mp4'],
    { cwd: ROOT, encoding: 'utf8', timeout: LIMIT, env: { ...process.env, X_BEARER_TOKEN: '' } });
  const after = read();
  const reel = after.sections.flatMap(s => s.posts).find(p => p.id === clipId);
  const story = after.sections.flatMap(s => s.stories).find(st => (st.display || st.headline) === where.post.story);
  ok('after a build, a story with a video going round has its Reel made, ready to approve, and is not tried again',
    r.status === 0 && !!reel && reel.of === postId && story?.autoReel?.made === clipId && /X is not searched: no key/.test(r.stdout)
    && /1 Reel\(s\) made/.test(r.stdout), (r.stderr || r.stdout || '').slice(-300));
  const again = spawnSync(process.execPath, ['automation/autoreel.mjs', '--edition', id, '--clip-file', 'work/test-clip.mp4'],
    { cwd: ROOT, encoding: 'utf8', timeout: LIMIT, env: { ...process.env, X_BEARER_TOKEN: '' } });
  ok('and a second run makes nothing more', again.status === 0 && /0 Reel\(s\) made/.test(again.stdout), again.stdout.slice(-200));
  ok('the edition is still fit to offer', validate(read()).length === 0, validate(read()).join('; '));
  writeFileSync(file, kept);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
