#!/usr/bin/env node
/* Write down what the owner said about a post — lib/feedback.mjs says what
 * can be said and why; this reads the words, finds the story and saves.
 *
 *   node automation/feedback.mjs --edition <id> --words-file work/words.txt
 *        [--extra-file work/extra.txt] [--issue 161] [--out work/feedback.json]
 *   node automation/feedback.mjs --waiting                 what has not been answered
 *   node automation/feedback.mjs --answer <id> --say "…"   what was done about one
 *
 * It changes no post and cannot publish: it holds no credential, draws
 * nothing, and writes one file, data/feedback.json.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';
import { owedBetter } from './lib/better.mjs';
import { lineUp, reelsOf, seven, owedForSeven } from './lib/board.mjs';
import { AT_SEVEN } from './lib/timing.mjs';
import { record, waiting, answer, receipt, labelOf, said, owed, whyDeleted } from './lib/feedback.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const FILE = join(ROOT, 'data', 'feedback.json');

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
}
const has = name => process.argv.includes(`--${name}`);
const readJson = async (p, fallback) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return fallback; } };
const save = async feedback => { await mkdir(dirname(FILE), { recursive: true }); await writeFile(FILE, JSON.stringify(feedback, null, 2) + '\n'); };

async function main() {
  const feedback = await readJson(FILE, { said: [] });

  if (has('waiting')) {
    const list = waiting(feedback);
    const read = async f => { try { return JSON.parse(await readFile(join(ROOT, f), 'utf8')); } catch { return null; } };
    const today = await read('data/today.json');
    const shown = [today?.regular, ...(today?.breaking || [])].filter(b => b?.dir && (b === today.regular || Date.now() - Date.parse(b.builtAt) < 6 * 3600000));
    const five = owedBetter();
    if (five) console.log(`owed — ${five}`);
    for (const l of owed(await Promise.all(shown.map(b => read(`${b.dir}/edition.json`))), { posted: (await read('data/ledger.json'))?.posted || [] })) console.log(`owed — ${l}`);
    // Two or three Reels at seven in India, every day.
    const eds = (await Promise.all([today?.regular, ...(today?.earlier || []).slice(0, 2), ...(today?.breaking || [])].filter(b => b?.dir).map(b => read(`${b.dir}/edition.json`)))).filter(Boolean);
    const ledger = (await read('data/ledger.json'))?.posted || [], line = lineUp({ held: (await read('data/held.json'))?.held || [], ledger, editions: eds });
    const forSeven = owedForSeven(seven({ waiting: line, ledger, ready: reelsOf({ editions: eds, ledger, waiting: line }).ready }), { least: AT_SEVEN.least });
    if (forSeven) console.log(`owed — ${forSeven}`);
    const off = whyDeleted(feedback);
    if (off.length) console.log(`the owner deleted ${off.reduce((n, x) => n + x.n, 0)} in the last 14 days: ${off.map(x => `${x.label} ${x.n}`).join(', ')}`);
    if (!list.length) { console.log('nothing is waiting for an answer'); return; }
    for (const e of list) {
      console.log(`\n${e.id}  ${e.at.slice(0, 16)}Z  ${e.edition} ${e.post || '(the edition)'}  — ${labelOf(e.kind)}`);
      if (e.note) console.log(`   in their words: ${e.note}`);
      if (e.story) console.log(`   ${e.story.headline}\n   ${e.story.cards} cards · lines: ${e.story.lines} (${e.story.linesFrom || 'none'}) · read: ${e.story.read || '-'} · `
        + `newsrooms: ${(e.story.newsrooms || []).join(', ')} · addresses: ${(e.story.addresses || []).join(', ') || '-'}`);
    }
    return;
  }

  if (arg('answer')) {
    await save(answer(feedback, arg('answer'), { say: arg('say', '') }));
    console.log(`answered ${arg('answer')}`);
    return;
  }

  const id = arg('edition');
  if (!id || !/^[A-Za-z0-9_.-]+$/.test(id)) throw new Error('--edition is required: a post is one of an edition’s');
  // From files, never from argv: a person wrote the words.
  const words = await readFile(join(ROOT, arg('words-file', 'work/words.txt')), 'utf8');
  const extra = arg('extra-file') ? await readFile(join(ROOT, arg('extra-file')), 'utf8').catch(() => '') : '';
  const out = arg('out');
  const tell = async what => { if (!out) return;
    await mkdir(dirname(join(ROOT, out)), { recursive: true });
    await writeFile(join(ROOT, out), JSON.stringify(what, null, 2) + '\n'); };
  // "/more all" is a request, and about no one post: there is nothing to say of it.
  if (!said(words)) { console.log('not a remark about a post: nothing written down'); await tell({ id: null }); return; }
  const edition = await readJson(join(ROOT, 'data', 'editions', id, 'edition.json'), null);
  const { feedback: next, entry, again } = record(feedback, { edition, editionId: id, words, extra, issue: arg('issue'), ref: arg('ref', '') });
  if (!again) await save(next);
  console.log(`${again ? 'already written down' : 'written down'}: ${entry.id} — ${labelOf(entry.kind)}${entry.note ? ' — ' + entry.note : ''}${entry.asked ? ` (with /${entry.asked})` : ''}`);
  await tell({ id: entry.id, post: entry.post, kind: entry.kind, asked: entry.asked || null, said: receipt(entry) });
}

if (process.argv[1] && basename(process.argv[1]) === 'feedback.mjs')
  main().catch(err => { console.error(err.message || err); process.exit(1); });
