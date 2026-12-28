#!/usr/bin/env node
/* Two runs pushing at once, for real.
 *
 * The scripts that push are read for the right words by another test. Words
 * were not enough: the helper that re-parents a run's output onto a main
 * that has moved was re-staging the run's twenty-minute-old copy of every
 * file under data/, and so reverting whatever another run had recorded in
 * the meantime. Nothing in its text says so. It takes two clones and a
 * rejected push to see it.
 *
 * So this makes a remote and clones of it in a temporary directory and has
 * them race, the way an approval and the morning's build do.
 *
 *   node automation/test-push.mjs
 */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));

let passed = 0, failed = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { passed++; console.log(`PASS  ${name}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? `  [${detail}]` : ''}`); }
};

const root = mkdtempSync(join(tmpdir(), 'dv-push-'));
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sh = (cwd, script, args) => {
  try { return { code: 0, out: execFileSync('bash', [join(cwd, 'automation', script), ...args],
    { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GITHUB_OUTPUT: '' } }) }; }
  catch (e) { return { code: e.status || 1, out: String(e.stdout || '') + String(e.stderr || '') }; }
};
const json = (cwd, path) => JSON.parse(readFileSync(join(cwd, path), 'utf8'));
const put = (cwd, path, data) => {
  mkdirSync(dirname(join(cwd, path)), { recursive: true });
  writeFileSync(join(cwd, path), typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n');
};

try {
  // A remote, seeded with a record, an edition and the scripts under test.
  const remote = join(root, 'remote.git');
  git(root, 'init', '-q', '--bare', '-b', 'main', remote);
  const seed = join(root, 'seed');
  git(root, 'clone', '-q', remote, seed);
  git(seed, 'config', 'user.name', 't'); git(seed, 'config', 'user.email', 't@t');
  mkdirSync(join(seed, 'automation'), { recursive: true });
  for (const f of ['push-data.sh', 'push-shared.sh', 'merge-edition.mjs']) cpSync(join(HERE, f), join(seed, 'automation', f));
  cpSync(join(HERE, 'lib'), join(seed, 'automation', 'lib'), { recursive: true });
  put(seed, 'data/ledger.json', { posted: [{ title: 'x' }] });
  put(seed, 'data/editions/e1/edition.json', { id: 'e1' });
  git(seed, 'add', '-A'); git(seed, 'commit', '-q', '-m', 'seed'); git(seed, 'push', '-q', 'origin', 'HEAD:main');

  const clone = name => { const d = join(root, name); git(root, 'clone', '-q', remote, d); return d; };
  const tip = () => { const d = join(root, `tip-${Math.random().toString(36).slice(2)}`); git(root, 'clone', '-q', remote, d); return d; };
  // A command that adds one row to the record it finds — the shape of `settle`.
  const addRow = title => ['node', '-e',
    `const fs=require('fs');const p='data/ledger.json';const l=JSON.parse(fs.readFileSync(p));`
    + `l.posted.push({title:${JSON.stringify(title)}});fs.writeFileSync(p,JSON.stringify(l,null,2)+'\\n')`];

  /* ── The edition's build must not revert the record ─────────── */
  const build = clone('build');             // starts now, finishes "twenty minutes" later
  const approval = clone('approval');
  // While the build is running, an approval posts and records it.
  ok('an approval records its post', sh(approval, 'push-shared.sh', ['Posted', '--', ...addRow('A')]).code === 0);
  // The build finishes: a new edition, and nothing else touched.
  put(build, 'data/editions/e2/edition.json', { id: 'e2' });
  const pushed = sh(build, 'push-data.sh', ['Shortlist']);
  ok('the build still publishes its edition after main moved', pushed.code === 0, pushed.out.slice(-200));
  {
    const now = tip();
    ok('and the edition is there', existsSync(join(now, 'data/editions/e2/edition.json')));
    ok('the row the approval recorded is still in the record',
      json(now, 'data/ledger.json').posted.map(r => r.title).join() === 'x,A',
      json(now, 'data/ledger.json').posted.map(r => r.title).join());
  }

  /* ── The watch took the record to read it, and sent it back ─── */
  {
    const watch = clone('watch'), tap = clone('tap');
    git(watch, 'fetch', '-q', 'origin', 'main'); git(watch, 'checkout', '-q', 'origin/main', '--', 'data/ledger.json');
    ok('a post goes out while the watch is looking', sh(tap, 'push-shared.sh', ['Posted', '--', ...addRow('mine')]).code === 0);
    git(watch, 'fetch', '-q', 'origin', 'main');
    put(watch, 'data/offered.json', { posted: [{ title: 'seen' }] });
    // Its copy is a post behind, and in the index, as `git checkout` leaves it.
    put(watch, 'data/ledger.json', { posted: [{ title: 'x' }] }); git(watch, 'add', '--', 'data/ledger.json');
    const sent = sh(watch, 'push-data.sh', ['Watch - nothing new', 'data/offered.json']), now = tip();
    ok('what the watch offered is remembered, and the post that went out meanwhile is still in the record',
      sent.code === 0 && json(now, 'data/offered.json').posted[0].title === 'seen' && json(now, 'data/ledger.json').posted.map(r => r.title).join() === 'x,A,mine',
      json(now, 'data/ledger.json').posted.map(r => r.title).join());
    // Back to what the tests after this one start from.
    sh(clone('undo'), 'push-shared.sh', ['Undo', '--', 'node', '-e', "const fs=require('fs');const p='data/ledger.json';const l=JSON.parse(fs.readFileSync(p));l.posted=l.posted.filter(r=>r.title!=='mine');fs.writeFileSync(p,JSON.stringify(l,null,2)+'\\n')"]);
  }

  /* ── Two approvals waking in the same minute ────────────────── */
  const one = clone('one'), two = clone('two');     // both from the same main
  ok('the first records its post', sh(one, 'push-shared.sh', ['Posted', '--', ...addRow('B')]).code === 0);
  const second = sh(two, 'push-shared.sh', ['Posted', '--', ...addRow('C')]);
  ok('the second, from a main that has moved, records its own too', second.code === 0, second.out.slice(-200));
  ok('and neither row is lost',
    json(tip(), 'data/ledger.json').posted.map(r => r.title).join() === 'x,A,B,C',
    json(tip(), 'data/ledger.json').posted.map(r => r.title).join());

  /* ── Held files: one per approval, added and removed apart ──── */
  const h1 = clone('h1'), h2 = clone('h2');
  const hold = n => ['node', '-e',
    `const fs=require('fs');fs.mkdirSync('data/held',{recursive:true});`
    + `fs.writeFileSync('data/held/${n}.json','{"run":"${n}"}\\n');`
    + `fs.writeFileSync('data/held.json',JSON.stringify({held:fs.readdirSync('data/held').sort()})+'\\n')`];
  const release = n => ['node', '-e',
    `const fs=require('fs');fs.rmSync('data/held/${n}.json',{force:true});`
    + `const left=fs.existsSync('data/held')?fs.readdirSync('data/held').sort():[];`
    + `fs.writeFileSync('data/held.json',JSON.stringify({held:left})+'\\n')`];
  sh(h1, 'push-shared.sh', ['Held', '--', ...hold(1)]);
  sh(h2, 'push-shared.sh', ['Held', '--', ...hold(2)]);
  ok('two approvals held a moment apart are both held',
    json(tip(), 'data/held.json').held.join() === '1.json,2.json', JSON.stringify(json(tip(), 'data/held.json')));
  // Run 1 wakes and releases its own; run 2's clone has never heard of run 1's file.
  sh(h1, 'push-shared.sh', ['Released', '--', ...release(1)]);
  {
    const now = tip();
    ok('releasing one leaves the other held',
      json(now, 'data/held.json').held.join() === '2.json' && existsSync(join(now, 'data/held/2.json'))
      && !existsSync(join(now, 'data/held/1.json')));
  }
  sh(h2, 'push-shared.sh', ['Released', '--', ...release(2)]);
  ok('and a file another run removed does not come back',
    !existsSync(join(tip(), 'data/held/1.json')) && json(tip(), 'data/held.json').held.length === 0);

  /* ── A publishing job has data/ pinned to an older commit ───── */
  const pinned = clone('pinned');
  put(pinned, 'data/editions/e1/edition.json', { id: 'e1', stale: true });   // as approved, not as on main
  sh(pinned, 'push-shared.sh', ['Posted', '--', ...addRow('D')]);
  {
    const now = tip();
    ok('what it pushes is the record, and not its pinned copy of the edition',
      json(now, 'data/ledger.json').posted.at(-1).title === 'D'
      && json(now, 'data/editions/e1/edition.json').stale === undefined);
  }

  /* ── A top-up and a Reel attached to the same list at once ──── */
  /* 2026-12-20: the 04:33 top-up pushed its copy of the list ten seconds
     after the Manipur Reel was attached, and the Reel was gone. */
  {
    const story = (n, extra = {}) => ({ headline: `Story ${n}`, source: 'X', link: `L${n}`, ...extra });
    const carousel = n => ({ kind: 'carousel', id: `india-${n}`, story: `Story ${n}`, files: [`s${n}.jpg`], alts: 'a.json', caption: `c${n}.txt` });
    const list = { id: 'e3', sections: [{ id: 'india', label: 'India', stories: [story(1), story(2)], posts: [carousel(1), carousel(2)] }], warnings: [] };
    const seeded = clone('seed-e3');
    git(seeded, 'config', 'user.name', 't'); git(seeded, 'config', 'user.email', 't@t');
    put(seeded, 'data/editions/e3/edition.json', list);
    git(seeded, 'add', '-A'); git(seeded, 'commit', '-q', '-m', 'e3'); git(seeded, 'push', '-q', 'origin', 'HEAD:main');

    const topup = clone('topup'), reels = clone('reels');
    // The Reel is attached first: a film after its post, and a mark on the story.
    const withReel = JSON.parse(JSON.stringify(list));
    withReel.sections[0].stories[0].moving = { made: 'india-1-moving' };
    withReel.sections[0].posts.splice(1, 0, { kind: 'video', id: 'india-1-moving', of: 'india-1', files: ['m.mp4'], caption: 'm.txt' });
    put(reels, 'data/editions/e3/edition.json', withReel);
    ok('the Reel is attached', sh(reels, 'push-data.sh', ['Moving Reel']).code === 0);
    // The top-up, from the list as it was, adds a story and changes the first one's line.
    const topped = JSON.parse(JSON.stringify(list));
    topped.toppedAt = 'now';
    topped.sections[0].stories[0].summary = 'a new line';
    topped.sections[0].stories.push(story(3));
    topped.sections[0].posts.push(carousel(3));
    put(topup, 'data/editions/e3/edition.json', topped);
    const after = sh(topup, 'push-data.sh', ['Shortlist']);
    ok('the top-up still publishes after main moved', after.code === 0, after.out.slice(-200));
    const now = json(tip(), 'data/editions/e3/edition.json');
    const s = now.sections[0];
    ok('the Reel attached meanwhile is still on the list, after its post',
      s.posts.map(p => p.id).join() === 'india-1,india-1-moving,india-2,india-3' && s.stories[0].moving?.made === 'india-1-moving',
      s.posts.map(p => p.id).join());
    ok('and the top-up\'s own changes are there too',
      now.toppedAt === 'now' && s.stories.length === 3 && s.stories[0].summary === 'a new line');

    // Both change the same line: this run's change wins, as it always did.
    const a = clone('a-e3'), b = clone('b-e3');
    const lineBy = (cwd, line) => { const e = json(cwd, 'data/editions/e3/edition.json'); e.sections[0].stories[1].summary = line; put(cwd, 'data/editions/e3/edition.json', e); };
    lineBy(a, 'from a'); sh(a, 'push-data.sh', ['A']);
    lineBy(b, 'from b'); sh(b, 'push-data.sh', ['B']);
    ok('where both changed the same thing, the later run\'s change stands',
      json(tip(), 'data/editions/e3/edition.json').sections[0].stories[1].summary === 'from b');
  }

  /* ── Two hands give the same number to two stories ─────────── */
  /* 2026-12-28: a story written by hand and one of the top-up's were both science-3; the second push painted over the first's cards. */
  {
    const D = 'data/editions/e4', story = n => ({ headline: `Story ${n}`, source: 'X', link: `L${n}` });
    const carousel = (id, n) => ({ kind: 'carousel', id: `science-${id}`, story: `Story ${n}`, files: [`${D}/science/${id}/slide-1.jpg`],
      cover: `${D}/science/${id}/slide-1.jpg`, alts: `${D}/science/${id}/alt.json`, caption: `${D}/caption-science-${id}.txt` });
    const list = { id: 'e4', sections: [{ id: 'science', label: 'Science', stories: [story(1), story(2)], posts: [carousel(1, 1), carousel(2, 2)] }], warnings: [] };
    const seeded = clone('seed-e4');
    git(seeded, 'config', 'user.name', 't'); git(seeded, 'config', 'user.email', 't@t');
    put(seeded, `${D}/edition.json`, list);
    git(seeded, 'add', '-A'); git(seeded, 'commit', '-q', '-m', 'e4'); git(seeded, 'push', '-q', 'origin', 'HEAD:main');
    const hand = clone('hand-e4'), topup = clone('topup-e4');
    const add = (cwd, n, extra = []) => {
      const e = json(cwd, `${D}/edition.json`);
      e.sections[0].stories.push(story(n)); e.sections[0].posts.push(carousel(3, n), ...extra);
      put(cwd, `${D}/edition.json`, e);
      put(cwd, `${D}/science/3/slide-1.jpg`, `cards of ${n}`); put(cwd, `${D}/caption-science-3.txt`, `caption of ${n}`);
    };
    add(hand, 'flower');
    ok('a story written by hand goes on the list', sh(hand, 'push-data.sh', ['By hand']).code === 0);
    add(topup, 'factory', [{ kind: 'video', id: 'science-3-moving', of: 'science-3', files: [`${D}/science/3/moving.mp4`], caption: `${D}/caption-science-3-moving.txt` }]);
    put(topup, `${D}/science/3/moving.mp4`, 'film of factory'); put(topup, `${D}/caption-science-3-moving.txt`, 'film caption of factory');
    const sent = sh(topup, 'push-data.sh', ['Shortlist']), at = tip(), s = json(at, `${D}/edition.json`).sections[0];
    const read = p => existsSync(join(at, p)) ? readFileSync(join(at, p), 'utf8') : null;
    const post = id => s.posts.find(p => p.id === id);
    ok('two stories given the same number at once are both on the list, the later one under the next number',
      sent.code === 0 && post('science-3')?.story === 'Story flower' && post('science-4')?.story === 'Story factory' && s.stories.length === 4,
      `${sent.out.slice(-200)} ${s.posts.map(p => `${p.id}:${p.story || p.of}`).join()}`);
    ok('and each keeps its own cards and caption',
      read(`${D}/science/3/slide-1.jpg`) === 'cards of flower' && read(`${D}/caption-science-3.txt`) === 'caption of flower'
      && read(post('science-4')?.cover) === 'cards of factory' && read(post('science-4')?.caption) === 'caption of factory',
      `${read(`${D}/science/3/slide-1.jpg`)} | ${read(post('science-4')?.cover || 'x')}`);
    ok('and a film of the one that moved goes with it',
      post('science-4-moving')?.of === 'science-4' && read(post('science-4-moving')?.files[0]) === 'film of factory'
      && read(post('science-4-moving')?.caption) === 'film caption of factory' && read(`${D}/science/3/moving.mp4`) === null);
  }

  ok('a change that cannot be made pushes nothing and says so',
    sh(clone('bad'), 'push-shared.sh', ['Posted', '--', 'false']).code !== 0);
  ok('a run with nothing to add is not an error',
    sh(clone('idle'), 'push-shared.sh', ['Posted', '--', 'true']).code === 0);
} finally {
  rmSync(root, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
