#!/usr/bin/env node
/* Stage 2 — draw the cards the edition decided on.
 *
 * Loads the app itself in headless Chrome with the card in the URL, so what
 * comes out is exactly what the editor would produce. This file draws; it no
 * longer decides. Which layout a headline gets, what sits behind it and what
 * a blind reader is told are decisions, and they live in lib/compose.mjs
 * where they can be checked without a browser.
 *
 *   node automation/render.mjs [--ratio 4:5] [--theme bbc] [--edition <id>]
 *
 * Writes into the edition's own directory and records a post per section.
 */

import { createServer } from 'node:http';
import { isStockish, fileByAddress } from './lib/newspics.mjs';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { readFileSync, renameSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, normalize, basename } from 'node:path';
import { launchChrome, closeChrome, openPage } from './lib/cdp.mjs';
import { smallCanvas } from './lib/small.mjs';
import { findImage, downloadImage } from './lib/imagery.mjs';
import { imageFromArticle, isFurniture, biggerVariants,
         creditFor as articleCredit } from './lib/articleimage.mjs';
import { composeStoryPost, backdropOf, toQuery } from './lib/compose.mjs';
import { pixelSize, tooSmall } from './lib/pixels.mjs';
import { load, save, dirFor, attachPost } from './lib/edition.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');

/* Source photographs are an input to the renderer, not an output of it. They
   are baked into a slide within seconds and are never published, so they have
   no business in a commit — see docs/ARCHITECTURE.md. Everything under work/
   is git-ignored, which is the whole point of it. */
const WORK_PHOTOS = join(ROOT, 'work', 'photos');
/* Pages kept from earlier in the run — lib/pages.mjs. */
const WORK_PAGES = join(ROOT, 'work', 'pages');

/* JPEG, not PNG. A card is a photograph or a gradient behind type, which is
   what JPEG is for: the same slides came to 10.5 MB as PNG and 1.6 MB at
   quality 0.95, with no visible difference in the headline. Instagram
   re-encodes to JPEG whatever arrives, and a megabyte a day is a megabyte of
   git history every day, forever. */
const JPEG_QUALITY = 0.95;

const TYPES = { '.html':'text/html', '.js':'text/javascript', '.json':'application/json',
                '.png':'image/png', '.css':'text/css',
                // Source photographs. Served as octet-stream they still drew,
                // because a browser sniffs an <img>, but there is no reason to
                // rely on that.
                '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp' };

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1] : fallback;
}

/* Serve the app from disk. file:// would do, but a real origin keeps the page
   behaving exactly as it does on GitHub Pages.
 *
 * Exported, along with the capture below, because the reel stage draws the
 * same cards upright and must draw them the same way. */
export function serve(root) {
  return new Promise(resolve => {
    const server = createServer(async (req, res) => {
      try {
        const rel = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
        const path = join(root, rel === '/' ? 'index.html' : rel);
        if (!path.startsWith(root)) { res.writeHead(403).end(); return; }
        const body = await readFile(path);
        res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
        res.end(body);
      } catch { res.writeHead(404).end(); }
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

/* A composed card as a URL the app will draw. */
export const cardUrl = (port, spec) =>
  `http://127.0.0.1:${port}/index.html?${toQuery(spec.params)}`;

/* Drawn again, once, in a new Chrome, where the first stopped answering or never came up (lib/cdp.mjs, PATIENCE). */
export async function renderUrl(url, index, opts = {}, once = renderOnce) {
  try { return await once(url, index, opts); } catch (e) {
    if (!e?.gone && !/never became ready/.test(e?.message || '')) throw e;
    console.error(`${e.message}: drawn again in a new Chrome`);
    return once(url, index, opts);
  }
}
async function renderOnce(url, index, { quality = JPEG_QUALITY, small = false } = {}) {
  const chrome = await launchChrome({ port: 9333 + index });
  try {
    const page = await openPage(chrome.port, url);

    // Wait for the app to say the fonts are in and a frame is painted. Never
    // capture before that or the headline renders in a fallback face.
    let ready = false;
    for (let i = 0; i < 150; i++) {
      try { if (await page.evaluate('window.dvReady === true')) { ready = true; break; } } catch (e) { if (e?.gone) throw e; }
      await new Promise(r => setTimeout(r, 200));
    }
    if (!ready) throw new Error('the page never became ready to capture');
    // The page drawn is the page asked for (lib/cdp.mjs, launchChrome: a card once came from another job's).
    const at = await page.evaluate('location.href');
    if (at !== new URL(url).href) throw new Error(`the page open is not the one asked for: ${String(at).slice(0, 160)}`);

    const type = quality ? `'image/jpeg', ${quality}` : `'image/png'`;
    const dataUrl = await page.evaluate(`document.getElementById('cv').toDataURL(${type})`);
    const want = quality ? 'data:image/jpeg' : 'data:image/png';
    if (!dataUrl || !dataUrl.startsWith(want)) throw new Error('no image came back');

    // The same card the size the phone's list shows it (lib/small.mjs).
    const little = small ? await page.evaluate(smallCanvas()) : null;

    const dims = await page.evaluate(`JSON.stringify({w:cv.width,h:cv.height})`);
    const fontsOk = await page.evaluate('window.dvFontsOk');
    /* Whether the photograph actually arrived. The page knows — it sets this
       from the image's own onload — and nothing outside it could tell: a card
       whose picture never loaded draws a layout this app fully supports, so
       it comes back a valid JPEG of the right size with no error anywhere.
       That is how every outlet photograph stopped appearing for a whole run
       without a single line in the log. */
    const imageReady = await page.evaluate('window.dvImageReady === undefined'
      + ' ? null : window.dvImageReady');
    // What the page says it managed to fit, where it says (the Reel's frame:
    // how many of the story's lines).
    const info = await page.evaluate('window.dvInfo === undefined ? null : JSON.stringify(window.dvInfo)');
    page.close();
    return { bytes: Buffer.from(dataUrl.split(',')[1], 'base64'), dims: JSON.parse(dims),
             small: little?.startsWith('data:image/jpeg') ? Buffer.from(little.split(',')[1], 'base64') : null,
             fontsOk, imageReady, info: info ? JSON.parse(info) : null, jsErrors: page.errors.slice(0, 3) };
  } finally {
    await closeChrome(chrome);
  }
}

/* Try for a photograph; fall back to a generated backdrop. Never let this
   stop a run — a post with a backdrop behind it is fine, a failed run is not. */
const usedPhotos = new Set();       // one picture must not appear twice in a post

/* Run `fn` over the list with at most `limit` in flight. Enough to collapse
   the wall time, few enough to stay polite to a free API. */
async function mapWithLimit(list, limit, fn) {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (next < list.length) {
      const i = next++;
      await fn(list[i], i);
    }
  });
  await Promise.all(workers);
}

/* Concurrent lookups can both settle on the same picture before either has
   marked it used, so the exclusion set cannot catch it. Rare, and obvious
   when it happens — the same photograph twice in one post. */
function dropDuplicatePhotos(stories) {
  const seen = new Set();
  for (const s of stories) {
    /* By the picture's own address first. Two stories whose articles name
       the very same file have not got the same photograph by chance: it is
       the one their site gives to any story that has none. */
    const id = s.photo?.url || s.photo?.pageUrl || s.photo?.path;
    if (!id) continue;
    if (seen.has(id)) {
      console.log(`  dropped a repeated photograph on "${(s.display || '').slice(0, 40)}…"`);
      s.photoError = 'the same photograph had already been used in this post';
      s.photo = null;
    } else seen.add(id);
  }
}

/* Where a story's picture comes from, best first.
 *
 * The article's own photograph is the only source that is reliably a picture
 * OF the story rather than a picture of its genre — a courthouse in the right
 * city, the actual minister, the actual wreck. It is also the outlet's
 * copyright, used without a licence, which is a decision the owner made
 * knowingly and which is why the outlet is named on the card and flagged in
 * the approval issue.
 *
 * The openly-licensed library stays as the fallback, so a story whose article
 * declares no picture still has a chance of one. */
/* Every outlet that carried the story, not only the one whose wording won. A
   story carried by Reuters and by Google News can end up led by the Google
   item, whose link is a redirect to an interstitial with no picture — so the
   Reuters link, which has one, was never tried. */
function carriersOf(story) {
  return story.sources?.length
    ? story.sources
    : [{ link: story.link, source: story.source, feedImage: story.feedImage }];
}

/* The photographs every outlet's own article page declares, best first.
 *
 * It used to stop at the first outlet that declared one, and return it with
 * nothing behind it. That is one dead link away from no picture at all, and
 * a story has two or more newsrooms behind it by design — if the BBC's URL
 * 404s, the Al Jazeera one is right there. So every carrier is asked and the
 * answers are kept in order, with the bigger renditions of each ahead of the
 * one that was named.
 *
 * Fetching costs a request per outlet, so this is not called while a feed
 * picture is still in play — only when there is none, or when the feed only
 * offered thumbnails too small for the card. */
export async function articlePhotos(story, { fetchImpl, pages = null } = {}) {
  const out = [];
  const refused = [];
  for (const c of carriersOf(story)) {
    // The article's own address where the link is an aggregator's
    // (lib/roundabout.mjs): the picture is on the article, not on the way to it.
    const got = await imageFromArticle(c.article || c.link,
      { source: c.source || story.source, ...(fetchImpl ? { fetchImpl } : {}),
        // The page as it was read a moment ago for its text, if it was.
        ...(pages ? { cacheDir: pages } : {}) });
    if (!got.image) { refused.push(`${c.source || '?'}: ${got.error}`); continue; }
    for (const url of [...biggerVariants(got.image.url), got.image.url])
      out.push({ ...got.image, url });
  }
  // Kept whole rather than overwritten: when a story ends up with no picture,
  // which outlets refused and which declared nothing are different problems
  // and the log is the only place anyone would see either.
  if (refused.length) story.articlePhotoError = refused.join('; ');
  return out;
}

/* The pictures of this story the owner has said do not fit it
   (lib/revise.mjs), each named by the article it came from — every size of
   one photograph is still that photograph. */
const passedOver = story => new Set((story?.photoPassed || []).filter(Boolean));
const isPassed = (passed, c) => passed.has(c.pageUrl) || passed.has(c.link) || passed.has(c.url) || passed.has(c.feedImage);
/* A library or file picture is no newsroom's photograph of the story
   (lib/newspics.mjs): the cards are held to what the Reels are. */
const notOfIt = (story, c) => [c.feedImage, c.url].filter(Boolean).some(u => isStockish(u) || fileByAddress(u, story?.published));

export async function findPhoto(story, opts) {
  const passed = passedOver(story);
  if (!opts.noArticlePhotos) {
    const carried = carriersOf(story).filter(c => !isPassed(passed, c) && !(c.feedImage && notOfIt(story, { feedImage: c.feedImage })));

    /* The feed's own picture first of all. It costs nothing — the feed was
       already fetched — and it cannot be refused: NDTV answers 403 to a
       request for its article page and names the same photograph in its RSS
       without being asked. Feeds hand over thumbnails, though, so the
       bigger renditions go first and the thumbnail stays as the fallback. */
    const fromFeed = carried.filter(c => c.feedImage && !isFurniture(c.feedImage));
    if (fromFeed.length) {
      const c = fromFeed[0];
      const credit = articleCredit(c.source || story.source, c.link || c.feedImage);
      if (credit) return {
        image: { url: c.feedImage, credit, licence: 'publisher', pageUrl: c.link || null,
                 source: String(c.source || story.source || '').split('·')[0].trim() || null,
                 alternatives: [
                   // Bigger versions of this one, then whatever the other
                   // outlets named.
                   ...biggerVariants(c.feedImage).map(url => ({ url, credit, licence: 'publisher',
                      pageUrl: c.link || null })),
                   ...fromFeed.slice(1).flatMap(o => {
                     const oc = articleCredit(o.source || story.source, o.link || o.feedImage);
                     return oc ? [...biggerVariants(o.feedImage), o.feedImage]
                       .map(url => ({ url, credit: oc, licence: 'publisher', pageUrl: o.link || null }))
                       : [];
                   }),
                 ],
               },
        // The article pages have NOT been read at this point. Said in the
        // result rather than assumed, because what the caller does when every
        // feed thumbnail turns out too small depends on it.
        query: '(the feed)', error: null, triedArticles: false,
      };
    }

    const fromArticles = (await articlePhotos(story, opts)).filter(c => !isPassed(passed, c) && !notOfIt(story, c));
    if (fromArticles.length) return {
      image: { ...fromArticles[0], alternatives: fromArticles.slice(1) },
      query: '(the article)', error: null, triedArticles: true,
    };
  }

  /* Once a picture has been passed over, the next one is another newsroom's
     photograph of this story or it is nothing. The library's pictures are
     pictures of a subject, not of the story — the kind least likely to fit
     where the story's own did not. */
  if (passed.size) return { image: null, query: '(another newsroom’s photograph)',
    error: 'no other newsroom has a picture of it', triedArticles: true };

  /* No picture from the library, unless a run asks for it (--library).
   *
   * It was the fallback for a story no newsroom's photograph could be had
   * for: an openly-licensed picture found by the headline's words. Words
   * are not the story. In two days it put a search-engine screenshot about
   * the pandemic on the search for MH370, a clock on "Clock ticking for…",
   * another man's portrait on a story about an official, and — on "Dubai
   * Capitals pip Desert Vipers by 4 runs" — a photograph of a viper. Eight
   * of thirteen were wrong, and its own match score could not tell which.
   * The owner's word for it was a picture with no significance to the
   * news. A card with no picture is the headline, and is right. */
  if (!opts.library) return { image: null, query: '(a newsroom’s photograph)',
    error: 'no newsroom’s photograph of it could be had', triedArticles: !opts.noArticlePhotos };

  // The sensitivity rule applies to the LIBRARY only, and deliberately. It
  // exists because a stock photograph of an identifiable person under a story
  // about harm misrepresents them. The outlet's own picture of its own story
  // does not misrepresent anything — it is the photograph the story was
  // published with.
  // The topic steers the last-resort query. Without it, every story that named
  // nothing searchable fell back to a markets photo, so a standards conference
  // in Delhi was being illustrated with a trading screen.
  const fromLibrary = await findImage(story.display || story.headline,
                                      { exclude: usedPhotos, topic: story.topic });
  /* Reaching the library means the article pages were read and declared
     nothing — unless they were never going to be. Saying so stops the caller
     reading all of them a second time to no purpose when the library picture
     also turns out too small for the card. */
  return { ...fromLibrary, triedArticles: !opts.noArticlePhotos };
}

export async function imageFor(story, index, opts, dir = '') {
  if (opts.noPhotos) return null;
  // A correction gets no photograph. There is no picture of being wrong, and
  // a stock image under one reads as an attempt to soften it.
  if (story.kind === 'correction') return null;
  // Nor a story the owner said goes out without one (lib/revise.mjs).
  if (story.noPhoto) { story.photoError = 'no picture — the owner’s choice'; return null; }

  const found = await findPhoto(story, opts);
  if (!found.image) {
    // Record the reason on the story: without it, "no picture" is impossible to
    // tell apart from "rate limited" or "the API is down" after the fact.
    story.photoError = `${found.error} (searched "${found.query}")`;
    console.log(`  no photo: ${story.photoError} — using the ${backdropOf(story, opts)} backdrop`);
    return null;
  }
  const name = `photo-${index}.jpg`;
  // Each section writes into its own folder, so photo-2.jpg in BUSINESS does
  // not overwrite photo-2.jpg in WORLD.
  const relDir = dir ? `${dir}/` : '';
  await mkdir(join(WORK_PHOTOS, dir), { recursive: true });
  // Links die, so a 404 on the best match should move to the next one rather
  // than cost the story its picture.
  const candidates = [found.image, ...(found.image.alternatives || [])];
  const failures = [];

  /* A small picture is held, not used.
   *
   * A feed hands over a thumbnail and names the full-size rendition one URL
   * along, so the first thing that downloads is often not the one to put on
   * the card: a 320-pixel photograph stretched to 1080 is soft and blocky,
   * and the channel was publishing them, because the only size test anywhere
   * was a byte count and a small picture of a busy scene outweighs a large
   * one of a clear sky. So a small one waits while the rest are tried, and is
   * used only if nothing bigger turns up — a story with a small photograph
   * still beats a story with none. */
  const heldPath = join(WORK_PHOTOS, dir, `held-${name}`);
  let held = null;
  const hold = what => {
    if (held && held.edge >= what.edge) return;
    // Under its own name, so the next candidate's download cannot overwrite it.
    renameSync(join(WORK_PHOTOS, dir, name), heldPath);
    held = what;
  };

  const tryCandidates = async list => {
  for (const cand of list) {
    // The 1600-pixel rendition first, the master only if it is missing. Both
    // the search and this download were written knowing a master buys nothing
    // for a canvas 1080 wide — and then asked for the master first anyway, so
    // the channel downloaded an 18 MB JPEG to put 1080 pixels of it on a card.
    for (const url of [cand.smallerUrl, cand.url].filter(Boolean)) {
    try {
      const dest = join(WORK_PHOTOS, dir, name);
      // An outlet's picture is fetched as a browser would fetch it, from the
      // article it was published on; a Commons file is fetched as this bot.
      // lib/agent.mjs has the decision and the reasoning behind it.
      const { bytes } = await downloadImage(url, dest, {
        publisher: cand.licence === 'publisher',
        referer: cand.pageUrl || null,
      });
      // A masthead or a share icon declared as og:image comes back a few
      // kilobytes. A photograph does not, and a card wearing a newspaper's
      // logo looks like a mistake because it is one.
      if (bytes < 12_000) throw new Error(`only ${(bytes/1024).toFixed(0)} KB — furniture, not a photograph`);

      const size = pixelSize(readFileSync(dest));
      const got = { path: `work/photos/${relDir}${name}`, credit: cand.credit,
               license: cand.license ?? cand.licence ?? null, pageUrl: cand.pageUrl,
               query: found.query, relevance: cand.relevance, title: cand.title,
               url: cand.url,
               size: size ? `${size.width}×${size.height}` : null,
               // Unknown counts as big enough: refusing a picture because its
               // header was unfamiliar would quietly cost stories their photo.
               edge: size ? Math.max(size.width, size.height) : Infinity,
               // Where it came from, so the approval issue can say so and the
               // record of what was published is honest about it.
               from: cand.licence === 'publisher' ? 'article' : 'library' };

      /* A small square is a badge, not a news photograph: a site's logo,
         an agency's initials, an author's face. Two of them were on cards
         on 2026-12-06, 400 and 600 pixels a side, used because nothing
         bigger had turned up — which is what "held" is for, and is the
         wrong thing to do with a logo. Not held; a card without a picture
         is a better card. */
      if (size && size.width === size.height && size.width <= 800) {
        failures.push(`${size.width}×${size.height}, square — a badge, not a photograph`);
        continue;
      }
      /* Two pictures made into one, passed over for a card as for a Reel (lib/seam.mjs). Not held: a card with no picture is a better card.
         Brought in here and not above, as it leans on files that lean on this one. Where nothing can look (no ffmpeg), nothing is said. */
      const seam = await import('./lib/seam.mjs').then(m => m.seamOf(dest)).catch(() => null);
      if (seam?.joined) { failures.push(`two pictures made into one (a join at ${seam.at})`); continue; }
      const small = tooSmall(size);
      if (small) { failures.push(small); hold(got); continue; }

      usedPhotos.add(cand.url);
      console.log(`  photo: "${found.query}" · match ${cand.relevance ?? '?'}`
        + ` · ${cand.credit} · ${(bytes/1024).toFixed(0)} KB${got.size ? ` · ${got.size}` : ''}`
        + (failures.length ? `  (after ${failures.length} rejected)` : ''));
      return got;
    } catch (e) {
      failures.push(e.message);
    }
    }
    usedPhotos.add(cand.url);            // do not retry a dead link elsewhere
  }
  return null;
  };

  const got = await tryCandidates(candidates);
  if (got) return got;

  /* Nothing big enough yet, and the article pages have not been read.
   *
   * This is the case the channel was quietly losing. A feed names a 240-pixel
   * thumbnail, biggerVariants guesses a rendition that does not exist, and
   * every candidate comes back too small — so the story went out with a
   * blocky photograph stretched to 1080 and the approval issue said it would
   * look soft. The outlet's own article page usually declares the full-size
   * picture of that same story, and nothing had ever asked it, because the
   * feed branch returned before the article branch could run.
   *
   * It runs here rather than up front because it costs a request per outlet,
   * and on most stories the feed picture is fine. */
  if (held && !found.triedArticles && !opts.noArticlePhotos) {
    const more = (await articlePhotos(story, opts))
      .filter(c => !usedPhotos.has(c.url) && !isPassed(passedOver(story), c));
    if (more.length) {
      console.log(`  the feed only offered ${held.size} — reading ${more.length}`
        + ' picture(s) off the article pages');
      const better = await tryCandidates(more);
      if (better) return better;
    }
  }

  // Nothing was big enough. The best of the small ones still beats no picture,
  // and the approval issue says it was small so the owner can judge.
  if (held) {
    renameSync(heldPath, join(WORK_PHOTOS, dir, name));
    usedPhotos.add(held.url);
    console.log(`  photo: "${found.query}" · ${held.credit} · ${held.size}`
      + ' — the largest any outlet offered, and smaller than the card');
    story.photoSmall = held.size;
    return held;
  }

  story.photoError = `every candidate failed to download (${failures.join('; ')})`;
  console.log(`  no photo: ${story.photoError} — using the ${backdropOf(story, opts)} backdrop`);
  return null;
}

/* How the cards are drawn — the same for a whole edition and for one post
   of it drawn again (automation/revise.mjs). */
export function renderOptions() {
  const today = new Date().toLocaleDateString('en-GB', { day:'numeric', month:'long', year:'numeric' });
  return {
    layout: arg('layout', 'breaking'),
    theme:  arg('theme', 'paper'),
    ratio:  arg('ratio', '4:5'),       // 4:5 is the largest Instagram feed size
    /* No strip along the foot.
     *
     * It was a fake scrolling ticker — broadcast furniture on a still image,
     * which is decoration pretending to be a live feed. The owner's call,
     * and the right one: it was the least honest thing on the card. The
     * follow it carried has its own card now.
     *
     * Pass --ticker "text" to put one back. */
    ticker: arg('ticker', ''),
    date:   arg('date', today),
    // Lifts the headline block off the bottom edge. Without it the card is
    // weighted right at the base of an otherwise empty frame.
    posy: arg('posy', '0'),
    bg:   arg('bg', 'chart'),
    // An explicit --bg is an instruction and overrides the per-story choice;
    // the default must not, or every card gets the chart again.
    bgExplicit: process.argv.includes('--bg'),
    noPhotos: process.argv.includes('--no-photos'),
    // Library only, for comparing coverage with and without.
    noArticlePhotos: process.argv.includes('--no-article-photos'),
    // The picture library, which is off unless asked for (see findPhoto).
    library: process.argv.includes('--library'),
    pages: WORK_PAGES,
  };
}

/* One story's post: every card of it drawn, described and recorded.
 *
 * `keepLead` leaves the first card as it is on disk. A change to the cards
 * after it — more of the story, asked for by the owner — is no reason to
 * fetch its photograph again, and a photograph fetched again is not always
 * the same photograph.
 */
/* The look a post is drawn in. A post keeps the one it was made in: drawn
   again in part — its lead card kept on disk — the rest is drawn in the
   lead card's look, or a post would go out half on paper and half at night.
   A post made before the signature (2026-12-14) has no look written down,
   and was drawn on paper. Drawn whole, it takes the look of now. */
export function lookFor(before, { keepLead = false, leadOnDisk = false, now = 'paper' } = {}) {
  return keepLead && leadOnDisk && before ? (before.theme || 'paper') : now;
}

export async function drawPost(edition, section, story, n, { port, opts, keepLead = false } = {}) {
  const outDir = join(ROOT, dirFor(edition.id));
  const dir = `${section.id}/${n}`;
  let fontWarnings = 0;
  const before = (section.posts || []).find(p => p.id === `${section.id}-${n}`);
  const theme = lookFor(before, { keepLead, leadOnDisk: existsSync(join(outDir, dir, 'slide-1.jpg')), now: opts.theme });
  // Every decision about every card, made in one pure call before a
  // single pixel is drawn.
  const specs = composeStoryPost(story, { ...opts, theme, label: section.label });

  await mkdir(join(outDir, dir), { recursive: true });
  const files = [];
  let small = before?.small && existsSync(join(outDir, dir, 'small.jpg')) ? before.small : '';
  for (const [c, spec] of specs.entries()) {
    const name = `slide-${c + 1}.jpg`;
    files.push(`${dirFor(edition.id)}/${dir}/${name}`);
    if (keepLead && c === 0 && existsSync(join(outDir, dir, name))) { console.log(`kept ${dir}/${name}`); continue; }
    let slide = await renderUrl(cardUrl(port, spec), c, { small: c === 0 });
    /* The typeface comes over the network, and now and then it does not
       come: one card in a run of fifty drawn in a fallback face, which the
       strict build fails on and the daily one would have published. Drawn
       again, twice at most — it is nearly always there the second time. */
    for (let again = 0; slide.fontsOk === false && again < 2; again++) {
      console.log(`  ${dir}/${name}: the typeface did not load — drawing it again`);
      slide = await renderUrl(cardUrl(port, spec), c, { small: c === 0 });
    }
    await writeFile(join(outDir, dir, name), slide.bytes);
    if (c === 0) {
      small = slide.small ? `${dirFor(edition.id)}/${dir}/small.jpg` : '';
      if (small) await writeFile(join(outDir, dir, 'small.jpg'), slide.small);
    }
    console.log(`rendered ${dir}/${name}  ${slide.dims.w}x${slide.dims.h}`
      + `  ${(slide.bytes.length / 1024).toFixed(0)} KB  ${spec.kind}`
      + (slide.fontsOk === false ? '  !! WEB FONTS DID NOT LOAD' : '')
      // The page knows whether its picture arrived and nothing else
      // can tell: a card without one is a valid card. Eight stories
      // went out bare for a whole run with not a line in this log.
      + (spec.params?.img && slide.imageReady !== true ? '  !! PHOTO DID NOT LOAD' : '')
      + (slide.jsErrors.length ? `  (page errors: ${slide.jsErrors.join(' | ')})` : ''));
    if (slide.fontsOk === false) fontWarnings++;
  }
  // A post drawn again with fewer cards leaves none of the old ones behind.
  for (let k = specs.length + 1; existsSync(join(outDir, dir, `slide-${k}.jpg`)); k++)
    await rm(join(outDir, dir, `slide-${k}.jpg`), { force: true });

  // A news account that publishes images without alt text shuts blind
  // readers out of the news. Written beside the slides, in slide order,
  // so it reaches the publisher without going through a shell.
  await writeFile(join(outDir, dir, 'alt.json'),
                  JSON.stringify(specs.map(x => x.alt), null, 2) + '\n', 'utf8');

  attachPost(edition, section.id, {
    kind: 'carousel',
    id: `${section.id}-${n}`,
    story: story.display || story.headline,
    files,
    cover: files[0],
    small,
    // When these cards were drawn: the phone fetches them again only when this changes (index.html, vOf).
    drawn: new Date().toISOString(),
    alts: `${dirFor(edition.id)}/${dir}/alt.json`,
    // caption.mjs fills this in; validate() refuses an edition without it.
    caption: '',
    // A correction is attached to the post it corrects, so whoever finds
    // the mistake finds the correction with it.
    commentOn: story?.corrects?.mediaId || '',
    commentFile: story?.corrects?.commentFile || '',
    theme,
  });
  return { specs, files, fontWarnings };
}

async function main() {
  const opts = renderOptions();
  const edition = await load(ROOT, arg('edition'));
  let fontWarnings = 0;

  const { server, port } = await serve(ROOT);
  try {
    for (const section of edition.sections) {
      const stories = section.stories.filter(s => s.usable !== false);
      if (!stories.length) { console.log(`\n── ${section.label} — nothing usable ──`); continue; }
      console.log(`\n── ${section.label} (${stories.length}) ──`);

      /* Look the photographs up together rather than one at a time.
         Searching serially meant a slow API ate the run's whole budget, and
         the answer to that was NOT the shorter timeout I reached for first:
         cutting it from twenty seconds to ten took the picture rate from
         most cards to one in thirteen. These are independent network calls.
         Done three at a time they cost about what one did. */
      /* Not the ones already drawn. An edition is added to through the day,
         and a post that is already there — perhaps approved, and waiting for
         its hour — is not looked up, redrawn or touched: only what is new is
         made. A post is "there" when the edition says so, for this story,
         and every one of its files is on disk. */
      const drawn = (story, i) => {
        const p = (section.posts || []).find(x => x.id === `${section.id}-${i + 1}`);
        /* A number is never given to another story while the one that has it
           is still here: the Reels, the approval and the record all go by it
           (2026-12-22, five Reels left under the wrong stories). Stopping
           leaves the list as it was. */
        const holder = p && p.story !== (story.display || story.headline)
          && stories.find((st, k) => k !== i && !st.withdrawn && (st.display || st.headline) === p.story);
        if (holder) throw new Error(`${p.id} is “${p.story}” — it would be given to “${story.display || story.headline}”`);
        return !!p && p.story === (story.display || story.headline)
          && (p.files || []).length > 0 && p.files.every(f => existsSync(join(ROOT, f)));
      };
      /* Nor one that was withdrawn (lib/edition.mjs): it keeps its place on
         the desk so that nothing after it is renumbered, and is not drawn. */
      const kept = new Set(stories.filter((st, i) => st.withdrawn || drawn(st, i)));
      await mapWithLimit(stories, 3, async (story, i) => {
        if (kept.has(story)) return;
        story.photo = await imageFor(story, `${section.id}-${i + 2}`, opts, section.id);
      });
      dropDuplicatePhotos(stories);

      /* One post per story, not one carousel per section.
       *
       * A section carousel put six unrelated stories behind one cover: you
       * tapped for the first and swiped past five you had not chosen. A post
       * about one thing can be judged on its own, shared on its own, and
       * corrected on its own. */
      for (const [i, story] of stories.entries()) {
        const n = i + 1;
        const dir = `${section.id}/${n}`;
        if (story.withdrawn) { console.log(`passed over ${dir} — withdrawn: ${story.withdrawn}`); continue; }
        if (kept.has(story)) { console.log(`kept ${dir} — already drawn`); continue; }
        fontWarnings += (await drawPost(edition, section, story, n, { port, opts })).fontWarnings;
      }
    }
  } finally {
    server.close();
  }

  const made = edition.sections.flatMap(s => s.posts);
  // Precise, because "nothing rendered" sent me hunting through a stubbed
  // network for a bug that was not there: the edition was empty before the
  // renderer ever saw it.
  if (!made.length) throw new Error(
    edition.sections.length
      ? `${edition.sections.length} section(s) but no usable story in any of them`
      : 'this edition has no sections — the shortlist found nothing to publish');
  await save(ROOT, edition);

  console.log(`\n${made.length} post(s) in ${dirFor(edition.id)}`);
  if (fontWarnings) {
    const msg = `${fontWarnings} graphic(s) rendered WITHOUT the brand typeface — the headline `
      + `is in a fallback face. Check the machine can reach fonts.googleapis.com.`;
    // --require-fonts turns this into a failure, so CI proves the typeface
    // loads rather than printing a warning nobody reads.
    if (process.argv.includes('--require-fonts')) throw new Error(msg);
    console.log('WARNING: ' + msg);
  }
}

/* Only when run as a stage. The reel stage imports the capture above, and an
   unguarded call here would make that import re-render the whole day. */
// basename, not endsWith: `automation/test-render.mjs` ends with
// "render.mjs" too, so importing the test ran the whole day's render.
if (process.argv[1] && basename(process.argv[1]) === 'render.mjs')
  main().catch(err => { console.error('render failed:', err.message); process.exit(1); });
