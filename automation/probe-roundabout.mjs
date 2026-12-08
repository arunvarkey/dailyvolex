#!/usr/bin/env node
/* Can the article behind an aggregator's address be found?
 *
 * lib/roundabout.mjs says how it should be. Whether it is — today, from a
 * machine that can ask the aggregator — is only known by asking: nothing
 * where this is written can reach it.
 *
 * This asks. It takes the aggregator's addresses from the editions on disk
 * (the stories that could not be read), finds the article behind each, and
 * for the first few opens the article and says how much of it could be
 * read. It prints the newsroom's site and never the whole address.
 *
 * It writes nothing and offers nothing. Touch .github/probe-roundabout-now
 * and push.
 *
 *   node automation/probe-roundabout.mjs [--most 14] [--read 6]
 */

import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { articleBehind, inTheName, nameIn } from './lib/roundabout.mjs';
import { fetchPage, isRoundabout } from './lib/pages.mjs';
import { articleFrom } from './lib/articletext.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const MOST = Math.max(1, parseInt(arg('most', '14'), 10) || 14);
const READ = Math.max(0, parseInt(arg('read', '6'), 10) || 0);
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return '?'; } };
const wait = ms => new Promise(r => setTimeout(r, ms));

const links = [];
const dirs = (await readdir(join(ROOT, 'data', 'editions')).catch(() => [])).sort().reverse();
for (const d of dirs) {
  let e; try { e = JSON.parse(await readFile(join(ROOT, 'data', 'editions', d, 'edition.json'), 'utf8')); } catch { continue; }
  for (const s of e.sections || []) for (const st of s.stories || []) for (const src of st.sources || [])
    if (isRoundabout(src.link) && nameIn(src.link) && !links.some(l => l.link === src.link))
      links.push({ link: src.link, source: src.source, title: st.display || st.headline || '', unread: !st.readFrom });
  if (links.length >= MOST * 3) break;
}
// The stories nothing could be read of, first.
links.sort((a, b) => Number(b.unread) - Number(a.unread));
const tries = links.slice(0, MOST);
console.log(`${links.length} aggregator addresses in the editions on disk; asking about ${tries.length}\n`);

let found = 0, inName = 0, asked = 0, read = 0, opened = 0;
const whys = new Map();
for (const t of tries) {
  const began = Date.now();
  const got = await articleBehind(t.link, { timeoutMs: 8000 });
  const ms = Date.now() - began;
  if (got.url) {
    found++; if (got.how === 'in the name') inName++; else asked++;
    let about = '';
    if (opened < READ) {
      opened++;
      const page = await fetchPage(got.url, { timeoutMs: 9000 });
      const article = page.ok ? articleFrom(page.html, { url: page.url || got.url }) : null;
      const n = article?.paragraphs?.length || 0;
      if (n) read++;
      about = page.ok ? ` · opened: ${n} paragraphs${article?.description ? ', a standfirst' : ''}${article?.image ? ', a picture' : ''}`
        : ` · would not open (${page.status || page.error})`;
    }
    console.log(`  found  ${String(ms).padStart(5)} ms  ${(t.source || '?').padEnd(24)} → ${hostOf(got.url).padEnd(28)} (${got.how})${about}`);
  } else {
    whys.set(got.why, (whys.get(got.why) || 0) + 1);
    console.log(`  NOT    ${String(ms).padStart(5)} ms  ${(t.source || '?').padEnd(24)}   ${got.why}  [name ${String(nameIn(t.link)).slice(0, 8)}… ${String(nameIn(t.link)).length} letters${inTheName(t.link) ? '' : ', a reference'}]`);
  }
  await wait(350);       // one at a time, and not in a hurry
}

console.log(`\n${found} of ${tries.length} found — ${inName} in the name, ${asked} by asking`
  + (opened ? `; of ${opened} opened, ${read} could be read` : ''));
for (const [why, n] of whys) console.log(`  not found (${n}): ${why}`);
console.log(found ? '\nThe article behind an aggregator’s address can be found from here.'
  : '\nNOT FOUND from here: the stories told only through the aggregator stay as they are.');
