// Take a post's second card away altogether: the post becomes the headline
// card and the closing card. Its lines go from the story, its description
// and its caption.   node drop-detail.mjs <edition> <post>
import { readFileSync, writeFileSync } from 'node:fs';
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const [id, postId] = process.argv.slice(2);
const { composeStoryPost, detailLinesOf } = await import(ROOT + '/automation/lib/compose.mjs');
const dir = `${ROOT}/data/editions/${id}`;
const edition = JSON.parse(readFileSync(`${dir}/edition.json`, 'utf8'));
const section = edition.sections.find(s => (s.posts || []).some(p => p.id === postId));
const post = section.posts.find(p => p.id === postId);
const story = section.stories.find(st => (st.display || st.headline) === post.story);
const old = detailLinesOf(story).join(' ');
if (!old || post.files.length !== 3) throw new Error('not a post of three cards with a second card');
story.summary = null; story.summaryFrom = null; story.details = [];
const kinds = composeStoryPost(story, { theme: 'paper', ratio: '4:5', label: section.label }).map(s => s.kind);
if (kinds.join() !== 'story,follow') throw new Error('without its lines the post is ' + kinds);
post.files = [post.files[0], post.files[2]];
const altFile = `${ROOT}/${post.alts}`;
const alts = JSON.parse(readFileSync(altFile, 'utf8'));
writeFileSync(altFile, JSON.stringify([alts[0], alts[2]], null, 2) + '\n');
const capFile = `${ROOT}/${post.caption}`;
const cap = readFileSync(capFile, 'utf8');
if (!cap.includes(old + '\n\n')) throw new Error('the caption does not carry the lines as expected');
writeFileSync(capFile, cap.replace(old + '\n\n', ''));
// Marked as changed since it was offered: the app fetches the card afresh, and an
// approval written against the old list does not post it (lib/plan.mjs).
story.revised = (Number(story.revised) || 0) + 1; edition.revisedAt = new Date().toISOString();
writeFileSync(`${dir}/edition.json`, JSON.stringify(edition, null, 2) + '\n');
console.log(postId, 'is now two cards |', story.display);
