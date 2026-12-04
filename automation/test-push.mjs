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
  for (const f of ['push-data.sh', 'push-shared.sh']) cpSync(join(HERE, f), join(seed, 'automation', f));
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

  ok('a change that cannot be made pushes nothing and says so',
    sh(clone('bad'), 'push-shared.sh', ['Posted', '--', 'false']).code !== 0);
  ok('a run with nothing to add is not an error',
    sh(clone('idle'), 'push-shared.sh', ['Posted', '--', 'true']).code === 0);
} finally {
  rmSync(root, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
