#!/usr/bin/env node
/* The hands of auto-post. lib/auto.mjs decides; .github/workflows/auto.yml runs this.
 *
 *   node automation/auto.mjs --next                      what would go next, what is free to go, and what waits for a tap
 *   node automation/auto.mjs near                        is an hour of it near? (the watch, every half hour)
 *   node automation/auto.mjs switch --title-file … --body-file … --issue N      the owner's /auto on, /auto off
 *   node automation/auto.mjs take --issues … --owner … --out work/turns.json    take up the hour, and say what goes at it
 *   node automation/auto.mjs still --issues … --notice … --owner … --state … --edition-file … --post …   does it still go?
 *   node automation/auto.mjs stop --why "…"              one did not go out: nothing more goes by itself
 *   node automation/auto.mjs tidy --run <id>             let go of what was lined up and not sent
 *
 * None of these can post, and none turns it on: `switch` is run by the workflow on an issue the owner opened. Whoever
 * else works in this repository never opens one (CLAUDE.md).
 */
import { appendFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson } from './lib/store.mjs';
import { lineUp, reelsOf } from './lib/board.mjs';
import { EMPTY, asTold, choose, freeToGo, noneBig, hourDue, nextHour, noticeOf, parseAsk, sayHours, sayTime, setTo, standing, stillGoes, stopFor, takeUp, toMind, tapFor, isBig, TWELVE_A_DAY } from './lib/auto.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = 'data/auto.json';
const arg = (name, fallback = null) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] ?? fallback : fallback; };
const at = p => (p.startsWith('/') ? p : join(ROOT, p));
const json = (p, d) => readJson(at(p), d);
const write = async (p, x) => { await mkdir(dirname(at(p)), { recursive: true }); await writeFile(at(p), JSON.stringify(x, null, 2) + '\n', 'utf8'); };
const output = async pairs => { if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, Object.entries(pairs).map(([k, v]) => `${k}=${String(v).replace(/[\r\n]+/g, ' ')}`).join('\n') + '\n'); };
const state = async () => ({ ...EMPTY, ...(await json(FILE, {})) });

/* Every Reel the app shows as ready, and what each waits for. */
async function shelf(now) {
  const today = await json('data/today.json', {}), held = (await json('data/held.json', {})).held || [], ledger = (await json('data/ledger.json', {})).posted || [];
  const ids = [...new Set([today.regular?.id, ...(today.breaking || []).map(m => m.id), ...(today.earlier || []).map(m => m.id), ...held.map(e => e.edition)])].filter(id => id && !/-roundup$/.test(id));
  const editions = (await Promise.all(ids.map(id => json(`data/editions/${id}/edition.json`, null)))).filter(Boolean);
  const waiting = lineUp({ held, ledger, editions, now });
  const ready = reelsOf({ editions, ledger, waiting, now }).ready.map(r => {
    const s = editions.find(e => e.id === r.edition).sections.find(x => (x.posts || []).some(p => p.id === r.id)), post = s.posts.find(p => p.id === r.id);
    const story = (s.stories || []).find(x => (x.display || x.headline) === post.story), why = tapFor(story, post);
    return { ...r, big: isBig(story, post), checked: post.checked, why, waits: why.length > 0, old: !asTold(story, post), mind: toMind(story, post) };
  });
  // The day's Reels, out and lined up, whoever sent them: no more than twelve go in a day (lib/auto.mjs, TWELVE_A_DAY).
  const out = [...ledger.filter(r => r.kind === 'video' && r.posted).slice(0, 80).map(r => ({ at: r.posted, section: r.section })),
    ...waiting.filter(w => w.kind !== 'cards' && !w.late).map(w => ({ at: w.due, section: w.section || String(w.post || w.id || '').replace(/-.*/, '') }))];
  return { ready, lined: waiting.filter(w => w.kind !== 'cards' && !w.late).map(w => w.due), out };
}

const COMMANDS = {
  async near() {
    const h = hourDue(await state());
    await output({ near: h ? 'yes' : 'no' });
    console.log(h ? `auto-post has an hour near: ${sayTime(h)}` : 'auto-post is off, or no hour of it is near');
  },

  async switch() {
    const ask = parseAsk(await readFile(at(arg('title-file')), 'utf8'), await readFile(at(arg('body-file')), 'utf8').catch(() => ''));
    if (ask.error) { await output({ said: `Nothing was changed: ${ask.error}.` }); console.log(ask.error); return; }
    const next = setTo(await state(), ask, { issue: Number(arg('issue')) });
    await write(FILE, next);
    const h = nextHour(next);
    const said = ask.on ? `Auto-post is on. ${ask.each} Reel${ask.each > 1 ? 's' : ''} at ${sayHours(ask.hours)}, India time. The next hour is ${sayTime(h)}. You get a message before each one, and closing it stops that one.`
      : 'Auto-post is off. Nothing goes out by itself; anything of it that was waiting is stopped too.';
    await output({ said }); console.log(said);
  },

  async take() {
    const now = Date.now(), s = await state(), said = standing(await json(arg('issues'), []), arg('owner'));
    const none = async why => { await output({ any: 'no', turns: '[]' }); await write(arg('out', 'work/turns.json'), []); console.log(why); };
    // The file says what the switch was set to; the owner's own issue says it is theirs, and still stands.
    if (!said.on || !s.on || s.stopped || said.issue !== s.issue) return none('auto-post is off');
    const hour = hourDue({ ...s, hours: said.hours }, now);
    if (!hour) return none('no hour of it is near');
    const { ready, lined, out } = await shelf(now), picks = choose({ ready, at: hour, each: said.each, lined, state: s, out });
    if (!picks.length) return none(`nothing is ready to go by itself at ${sayTime(hour)}${lined.length ? ', or the owner has lined up their own' : ''}${out.length >= TWELVE_A_DAY ? `, or the day has its ${TWELVE_A_DAY}` : ''}`);
    const t = takeUp(s, { hour, picks, now });
    for (const x of t.turns) if (!/^[A-Za-z0-9_.-]+$/.test(x.edition) || !/^[a-z]+-\d+(?:-[a-z0-9]+)*$/.test(x.post)) throw new Error(`${x.edition} ${x.post} is not a post's name`);
    await write(FILE, t.state);
    const repo = process.env.GITHUB_REPOSITORY || '';
    await write(arg('out', 'work/turns.json'), t.turns.map((x, i) => ({ n: x.n, edition: x.edition, post: x.post, at: x.at.slice(0, 16) + 'Z', notice: noticeOf(x, { repo, file: picks[i].file }) })));
    await output({ any: 'yes' });
    for (const x of t.turns) console.log(`${sayTime(x.at)}: ${x.edition} ${x.post} — ${x.head}`);
  },

  async still() {
    const edition = await json(arg('edition-file'), null), owner = arg('owner'), id = arg('post');
    const s = (edition?.sections || []).find(x => (x.posts || []).some(p => p.id === id)), post = s?.posts.find(p => p.id === id) || null;
    const story = post ? (s.stories || []).find(x => (x.display || x.headline) === post.story) || null : null;
    const r = stillGoes({ state: { ...EMPTY, ...(await json(arg('state'), {})) }, said: standing(await json(arg('issues'), []), owner), notice: await json(arg('notice'), null), owner, story, post });
    await output({ go: r.go ? 'yes' : 'no', why: r.why || '' });
    console.log(r.go ? 'it still goes' : `not sent: ${r.why}`);
  },

  async stop() { await write(FILE, stopFor(await state(), arg('why'))); console.log('auto-post has turned itself off'); },

  async tidy() {
    const run = String(arg('run') || ''), dir = at('data/held');
    if (!/^\d+$/.test(run)) throw new Error('--run <the run’s number>');
    let n = 0;
    for (const f of await readdir(dir).catch(() => [])) {
      if (!new RegExp(`^${run}-\\d+\\.json$`).test(f)) continue;
      const e = await readJson(join(dir, f), null);
      // One that was taken and did not go out stays, so the app says so in red.
      if (e && (e.posts || []).every(p => !p.state)) { await rm(join(dir, f)); n++; }
    }
    console.log(`${n} let go`);
  },
};

async function nextUp() {
  const now = Date.now(), s = await state(), { ready, lined, out } = await shelf(now), first = nextHour(s, now), h = nextHour(s, now, { open: true });
  const chosen = first !== h ? (s.slots || []).find(x => Date.parse(x.at) === first) : null;
  console.log(s.stopped ? `🔴 auto-post stopped itself ${sayTime(s.stopped.at)}: ${s.stopped.why}` : s.on ? `on: ${s.each} at ${sayHours(s.hours)} India; the next hour ${chosen ? 'to choose for ' : ''}is ${sayTime(h)}` : 'off (only the owner turns it on)');
  if (chosen) console.log(`chosen already for ${sayTime(first)}: ${chosen.picks.map(p => `${p.edition} ${p.post}`).join(', ') || 'nothing'}`);
  const picks = choose({ ready, at: h ?? now, each: s.on ? s.each : 3, lined, state: s, out });
  console.log(picks.length ? `next: look each up again before it goes —` : 'next: nothing is ready to go by itself');
  for (const r of picks) console.log(`  ${r.edition} ${r.id} — ${r.head}`);
  if (s.on && noneBig(ready, h ?? now)) console.log('🟠 no big story is ready to go by itself: tell one, of the world’s politics or its courts, or look up again one that was passed (a big one is shown to three times as many as a light one)');
  for (const r of ready) console.log(`${freeToGo(r, h ?? now) ? 'goes alone ' : r.waits ? 'waits      ' : 'not marked '} ${r.edition} ${r.id} — ${r.head}${r.waits ? ` (${r.why.map(w => `${w.what}: ${w.word}`).join('; ')})` : ''}`);
}

const name = process.argv[2];
(name === '--next' ? nextUp() : COMMANDS[name] ? COMMANDS[name]() : Promise.reject(new Error(`usage: auto.mjs <${Object.keys(COMMANDS).join('|')}> or --next`)))
  .catch(e => { console.error(`auto failed: ${e.message}`); process.exit(1); });
