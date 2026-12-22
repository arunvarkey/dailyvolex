// Put a post right from the lines its newsrooms published: choose which of the
// second card's lines (d:N) and the extra card's lines (m:N) go on the second
// card and which on the extra card — nothing is reworded — and, if asked, give
// it another newsroom's published headline WITHOUT losing the picture (the
// photograph is taken back off the lead card already drawn).
//   node set-lines2.mjs <edition> <post> --details d:2,m:0,n:1 [--more m:2] [--more2 n:0] [--headline "…"]  (n = the second extra card)
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const args = process.argv.slice(2);
const [id, postId] = args;
const opt = name => { const i = args.indexOf('--' + name); return i < 0 ? null : args[i + 1]; };
const { load, saveInPlace, validate } = await import(ROOT + '/automation/lib/edition.mjs');
const RV = await import(ROOT + '/automation/lib/revise.mjs');
const { detailLinesOf } = await import(ROOT + '/automation/lib/compose.mjs');
const { serve, drawPost, renderOptions } = await import(ROOT + '/automation/render.mjs');
const edition = await load(ROOT, id);
const held = JSON.parse(readFileSync(ROOT + '/data/held.json', 'utf8')).held || [];
const posted = JSON.parse(readFileSync(ROOT + '/data/ledger.json', 'utf8')).posted || [];
const no = RV.whyNot(edition, postId, { held, posted });
if (no) throw new Error(no);
const { section, post, story, n } = RV.find(edition, postId);
const pool = { d: story.details || [], m: (story.more || [])[0] || [], n: (story.more || [])[1] || [] };
const pick = spec => (spec || '').split(',').filter(Boolean).map(k => {
  const [w, i] = k.split(':'); const line = (pool[w] || [])[Number(i)];
  if (!line) throw new Error('no line ' + k); return line;
});
// Whose headline it now is, and what the owner is told about the others.
function reframe(story, headline) {
  const versions = story.framing?.versions || [];
  const now = versions.find(v => v.title === headline);
  if (!now) return;
  for (const v of versions) v.used = v === now;
  story.original = headline; story.link = now.link || story.link; story.source = now.source || story.source;
}
const details = pick(opt('details'));
const more = pick(opt('more'));
const more2 = pick(opt('more2'));
if (!details.length) throw new Error('the second card needs a line');
const headline = opt('headline');
let keepLead = true;
if (headline) {
  console.log('was:', story.display);
  const lead = `${ROOT}/${post.files[0]}`;
  if (story.photo?.path && existsSync(lead)) {
    const to = `${ROOT}/${story.photo.path}`;
    mkdirSync(dirname(to), { recursive: true });
    execFileSync('convert', [lead, '-crop', '1080x756+0+0', '+repage', '-quality', '95', to]);
  }
  // Shortened, if it is too long for the card, by the pipeline's own shortener.
  const { makeHeadline } = await import(ROOT + '/automation/lib/headline.mjs');
  const h = makeHeadline(headline);
  if (!h.usable) throw new Error('the headline is not usable on a card');
  story.display = h.display; story.headline = h.headline; post.story = h.display;
  story.truncated = !!h.truncated; story.lostAttribution = !!h.lostAttribution;
  reframe(story, headline);
  // Under another newsroom's headline the story is that newsroom's report — which may be one already posted (2026-12-20: the Bengal mine toll, Reuters' report of the evening before).
  const again = RV.whyNot(edition, postId, { held, posted });
  if (again) throw new Error(`under that headline: ${again}`);
  keepLead = false;
}
story.details = details; story.summary = details[0]; story.summaryFrom = 'article';
if (headline && story.framing?.versions) {
  const { framingNotes } = await import(ROOT + '/automation/lib/narrative.mjs');
  story.framing.notes = framingNotes(story.framing.versions, { headline: story.display, summary: story.summary, desk: story.desk || null });
}
if (opt('more2') !== null) story.more = [more, ...(more2.length ? [more2] : [])].filter(c => c.length);
else if (more.length) story.more = [more, ...(story.more || []).slice(1)];
else {
  // No extra cards named: keep them as they are, less any line moved up to the
  // second card. (It used to drop the first card whole — 2026-12-19, Umar Khalid.)
  const kept = (story.more || []).map(c => c.filter(l => !details.includes(l))).filter(c => c.length);
  if (kept.length) story.more = kept; else delete story.more;
}
if (detailLinesOf(story).length !== details.length) throw new Error('a kept line is refused where it is drawn');
RV.stamp(edition, story);
const { server, port } = await serve(ROOT);
try {
  const d = await drawPost(edition, section, story, n, { port, opts: renderOptions(), keepLead });
  console.log(postId, '|', story.display, '|', d.files.length, 'cards');
  for (const l of details) console.log('   -', l);
  for (const l of more) console.log('   +', l);
  for (const l of more2) console.log('   ++', l);
} finally { server.close(); }
await saveInPlace(ROOT, edition);
execFileSync(process.execPath, [ROOT + '/automation/caption.mjs', '--all', '--edition', id, '--in-place'], { stdio: 'ignore' });
const wrong = validate(await load(ROOT, id));
if (wrong.length) throw new Error(wrong.join('; '));
