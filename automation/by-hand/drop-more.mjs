// Take the cards after the second off a post (they were added, and are not good enough).
//   node drop-more.mjs <edition> <post>
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const [id, postId] = process.argv.slice(2);
const { load, saveInPlace, validate } = await import(ROOT + '/automation/lib/edition.mjs');
const RV = await import(ROOT + '/automation/lib/revise.mjs');
const { serve, drawPost, renderOptions } = await import(ROOT + '/automation/render.mjs');
const edition = await load(ROOT, id);
const held = JSON.parse(readFileSync(ROOT + '/data/held.json', 'utf8')).held || [];
const posted = JSON.parse(readFileSync(ROOT + '/data/ledger.json', 'utf8')).posted || [];
const no = RV.whyNot(edition, postId, { held, posted });
if (no) throw new Error(no);
const { section, story, n } = RV.find(edition, postId);
if (!(story.more || []).length) throw new Error('it has no card after the second');
delete story.more;
RV.stamp(edition, story);
const { server, port } = await serve(ROOT);
try { const d = await drawPost(edition, section, story, n, { port, opts: renderOptions(), keepLead: true }); console.log(postId, 'now', d.files.length, 'cards'); }
finally { server.close(); }
await saveInPlace(ROOT, edition);
execFileSync(process.execPath, [ROOT + '/automation/caption.mjs', '--all', '--edition', id, '--in-place'], { stdio: 'ignore' });
const wrong = validate(await load(ROOT, id));
if (wrong.length) throw new Error(wrong.join('; '));
