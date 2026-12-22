// One edition (or what was added since a time), with everything to read: lines, extra cards, sources, picture, footage.
import { readFileSync, writeFileSync } from 'node:fs';
const [id, since = '', picsOut = ''] = process.argv.slice(2);
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const e = JSON.parse(readFileSync(`${ROOT}/data/editions/${id}/edition.json`, 'utf8'));
const led = JSON.parse(readFileSync(`${ROOT}/data/ledger.json`, 'utf8')).posted || [];
const posted = new Set(led.filter(r => r.edition === id).map(r => r.post));
const pics = [];
console.log(id, e.kind || '', 'built', e.builtAt, 'topped', e.toppedAt || '-', '| desks', e.sections.map(s => `${s.id}:${s.stories.length}`).join(' '));
let n = 0, none = 0;
for (const sec of e.sections) sec.stories.forEach((s, i) => {
  if (since && !(s.addedAt && s.addedAt >= since)) return;
  n++; if (!s.summary && !s.withdrawn) none++;
  // The post's own number — a post is numbered among the desk's posts, not its stories (2026-12-13).
  const post = (sec.posts || []).find(p => p.kind === 'carousel' && p.story === (s.display || s.headline));
  const pid = post ? post.id : `${sec.id}-story${i + 1}-NO-POST`;
  console.log(`\n${pid}${posted.has(pid) ? ' [POSTED]' : ''}${s.withdrawn ? ' [WITHDRAWN: ' + s.withdrawn + ']' : ''} | ${s.display}`);
  console.log(`   [${s.summaryFrom || 'no card'}${s.readFrom ? ' · read: ' + s.readFrom : ''}${s.beat ? ' · beat: ' + s.beat.join('/') : ''}] ${s.tier} · corr ${s.corroboration} · owners ${(s.owners || []).length}${s.followsUp ? ' · FOLLOWS: ' + s.followsUp.slice(0, 60) : ''}${(s.conflicts || []).length ? ' · conflicts' : ''}${s.addedAt ? ' · added ' + s.addedAt.slice(11, 16) : ''}`);
  for (const v of s.framing?.versions || []) console.log('     ·', v.source, '—', v.title);
  for (const d of s.details || []) console.log('     -', d);
  for (const card of s.more || []) for (const d of card) console.log('     +', d);
  console.log('     src:', (s.sources || []).map(x => (x.source || '?').slice(0, 16) + (/news\.google/.test(x.link) ? ':G' : ':D') + (x.article ? '→' : '')).join(' '), '| photo:', s.photo ? (s.photo.credit || '') + ' ' + (s.photo.url || '').slice(0, 110) : 'none');
  if (s.footage) console.log('     footage:', JSON.stringify(s.footage).slice(0, 300));
  if (s.photo && !s.withdrawn && post) pics.push(post.files[0]);
});
console.log(`\n${n} stories, ${none} with no second card`);
if (picsOut) writeFileSync(picsOut, pics.join('\n'));
