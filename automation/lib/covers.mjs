/* The cover of a Reel: what somebody sees who opens the channel's page.
 *
 * The owner, 2026-12-22: "i want my pages to have a 1st picture … when people
 * open my page what they see in the area of reels every reel should have
 * one". Until then it was a frame out of the film: a caption half said over
 * an empty bottom third, and the owner's own 5 Ws an empty sheet of paper.
 *
 * One is drawn for every Reel (automation/cover-frame.html): the news with
 * its picture and large type, the 5 Ws with their question on paper strips.
 * It goes to Instagram as the Reel's cover and to the Facebook Page as the
 * film's picture; and because Threads takes no cover — it shows a film's
 * first frame — it is the film's first frame too, a thirtieth of a second.
 *
 * Pure: coverTitle, coverOf, coverKey, coversDue. The rest fetch and draw.
 */
import { mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { openPage, launchChrome, closeChrome } from './cdp.mjs';
import { downloadImage } from './imagery.mjs';

export const COVER_FORM = 1;              // drawn again when the form changes

/* The words on it: the question of a 5 Ws; else the short line written for
   the cover when the story was read (told.mjs --cover), else the headline. */
export const coverTitle = (story, five = false) =>
  String((five && story?.fivew?.hook) || story?.coverLine || story?.display || story?.headline || '').trim();

/* What the page is handed. `photo` is a path on the server, or null. */
export const coverOf = ({ five = false, title, desk = '', photo = null, file = false, hold = null }) =>
  ({ kind: five ? 'five' : 'news', title, desk, photo, ...(photo && file ? { file: true } : {}), ...(photo && hold ? { hold: { at: hold.at ?? null, top: hold.top ?? null } } : {}) });
/* Where it was said by hand that a picture is to be held (scenes.mjs --hold), for the cover as for the film. */
export const holdFor = (story, url) => (h => (h ? { at: h.at, top: h.top ?? null } : null))((story?.pictureHold || []).find(x => x.match && String(url || '').includes(x.match)));

/* The part of a picture that is shown, and nothing else of it: [left, top, width, height], 0 to 1 (scenes.mjs --crop). For somebody in it who is
   not to be seen: Ogi the police dog sat at the feet of the man holding the child it had found, her eyes uncovered, and holding a shot on the dog
   still left her on the cover and the last page (2026-12-26). Never to take a mark off a picture. Pure. */
export const cutFor = (story, url) => (story?.pictureCut || []).find(x => x.match && String(url || '').includes(x.match))?.box ?? null;
/* …as ffmpeg is told it, before anything else is done to the picture. The film fetches a picture and so does a cover drawn again for new words:
   both cut it, or the child is on the cover the day its words are changed. Pure. */
export const cutFilter = box => (box ? `crop=iw*${box[2]}:ih*${box[3]}:iw*${box[0]}:ih*${box[1]},` : '');

/* What a cover was drawn from: a Reel whose key differs has an old one. */
export const coverKey = title => `${COVER_FORM}|${title}`;

/* The picture for it, of those already in the Reel: its first that is the
   news's own — not a file picture, not a still from somebody's video. */
export function coverPicture(reel, story) {
  const pics = reel?.motion?.pictures || reel?.explain?.pictures || [];
  // The one it was said to open on (scenes.mjs --open), and then the first.
  const own = (story?.openWith && pics.find(p => p?.url && !p.clip && p.url.includes(story.openWith))) || pics.find(p => p?.url && !p.file && !p.clip);
  if (own) { const cut = cutFor(story, own.url); return { url: own.url, pageUrl: own.pageUrl || null, ...(own.file ? { file: true } : {}), ...(cut ? { cut } : {}) }; }
  const passed = new Set(story?.photoPassed || []);
  return reel?.clip && story?.photo?.url && !passed.has(story.photo.url)
    ? { url: story.photo.url, pageUrl: story.photo.pageUrl || null, ...(cutFor(story, story.photo.url) ? { cut: cutFor(story, story.photo.url) } : {}) } : null;
}

/* The Reels of a list whose cover is not one of these, or says old words.
   One that has gone out or is lined up is left as it was approved. */
export function coversDue(edition, { held = [], posted = [], skip = new Set() } = {}) {
  const gone = id => (posted || []).some(r => r.edition === edition.id && r.post === id)
    || (held || []).some(e => e?.edition === edition.id && (e.posts || []).some(p => p.id === id));
  const out = [];
  for (const sec of edition?.sections || []) for (const p of sec.posts || []) {
    if (p.kind !== 'video' || !p.of || !(p.motion || p.explain || p.clip) || gone(p.id) || skip.has(p.id)) continue;
    const card = (sec.posts || []).find(x => x.id === p.of && x.kind === 'carousel');
    const story = card && (sec.stories || []).find(st => (st.display || st.headline) === card.story);
    if (!story || story.withdrawn || (p.story && p.story !== card.story)) continue;
    const title = coverTitle(story, !!p.explain);
    if (!title || p.coverKey === coverKey(title)) continue;
    out.push({ edition: edition.id, id: p.id, film: p.files[0], cover: p.cover, five: !!p.explain, title,
      desk: edition.kind === 'breaking' ? 'Breaking news' : story.category || sec.label || '', picture: coverPicture(p, story), hold: holdFor(story, coverPicture(p, story)?.url),
      // A Reel drawn from end to end has no photograph to fetch: its poster is drawn again (new words for a cover were never put on one, 2026-12-26).
      ...(story.plate && p.motion ? { plate: story.plate } : {}) });
  }
  return out;
}

/* Draw one, with a Chrome already open and the folder already served. */
export async function drawCover(chrome, port, spec) {
  const page = await openPage(chrome.port, `http://127.0.0.1:${port}/automation/cover-frame.html`);
  try {
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) {
      try { ready = await page.evaluate("typeof window.dvCover === 'function'"); } catch {}
      if (!ready) await new Promise(r => setTimeout(r, 200));
    }
    if (!ready) throw new Error('the cover page never became ready');
    let got = null;
    // The faces are fetched; one drawn in a fallback face is drawn again.
    for (let i = 0; i < 3 && !got?.ok; i++) got = await page.evaluate(`window.dvCover(${JSON.stringify(spec)})`, true);
    if (!got?.url?.startsWith('data:image/jpeg')) throw new Error('the cover did not draw');
    if (!got.ok) console.log('  !! WEB FONTS DID NOT LOAD — the cover is in a fallback face');
    return Buffer.from(got.url.split(',')[1], 'base64');
  } finally { page.close(); }
}

const ff = args => {
  const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status) throw new Error(String(r.stderr || r.error?.message || '').trim().slice(-300));
};

/* The picture fetched to `into` (a .jpg inside `root`), as the address the
   page is served it at — or null: a cover without its picture is still one. */
export async function fetchCoverPicture(root, picture, into, { fetchImpl = fetch } = {}) {
  if (!picture?.url) return null;
  await mkdir(dirname(into), { recursive: true });
  try {
    await downloadImage(picture.url, `${into}.raw`, { fetchImpl, publisher: !/wikimedia\.org/.test(picture.url), referer: picture.pageUrl });
    ff(['-i', `${into}.raw`, '-frames:v', '1', '-vf', `${cutFilter(picture.cut)}scale='min(1920,iw)':-2`, '-q:v', '2', into]);
    return `/${relative(root, into).split('\\').join('/')}`;
  } catch (e) { console.log(`  cover: its picture could not be had (${String(e.message).slice(0, 80)})`); return null; }
  finally { await rm(`${into}.raw`, { force: true }); }
}

/* A film already made, given its cover as its first frame. The sound is not
   touched, and nothing else of the picture is changed. */
export async function coverFirst(film, cover, out) {
  const made = `${out}.part.mp4`;
  ff(['-i', film, '-i', cover, '-filter_complex',
    "[1:v]scale=1080:1920:in_color_matrix=bt601:out_color_matrix=bt709:in_range=pc:out_range=tv,format=yuv420p[c];[0:v][c]overlay=enable='eq(n,0)':format=yuv420,format=yuv420p[v]",
    '-map', '[v]', '-map', '0:a?', '-c:a', 'copy',
    '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.1', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', made]);
  await rename(made, out);
}

export async function keepCover(file, bytes) { await mkdir(dirname(file), { recursive: true }); await writeFile(file, bytes); return file; }
export const workOf = (root, name) => join(root, 'work', 'covers', name);

/* One Reel by itself — a clip's, the owner's own video — given its cover:
   drawn over the still that stood for it, and, unless `film` is left out
   (the owner's video is never changed), put first in the film. Returns the
   key it was drawn from; throws where it cannot, and the still stands. */
export async function dress(root, serve, { name, five = false, title, desk, picture = null, cover, film = null, net = true, port: at = 9364 }) {
  const { server, port } = await serve(root);
  const chrome = await launchChrome({ port: at });
  try {
    const photo = net ? await fetchCoverPicture(root, picture, workOf(root, `${name}-photo.jpg`)) : null;
    const bytes = await drawCover(chrome, port, coverOf({ five, title, desk, photo }));
    const kept = await keepCover(workOf(root, `${name}.jpg`), bytes);
    if (film) await coverFirst(film, kept, film);
    await writeFile(cover, bytes);
    return coverKey(title);
  } finally { await closeChrome(chrome); server.close(); }
}
