/* Small copies of the pictures the phone's list shows small.
 *
 * The list drew a post's whole first card — 1080 wide, a quarter of a
 * megabyte — in a box the width of a thumb, and a Reel's whole cover before
 * it was played: 2.6 MB of pictures before anything had been tapped (the
 * owner, 2026-12-22: the app is "getting slow each day"). A card's small copy
 * is taken from the page that draws it (automation/render.mjs); a Reel's
 * cover, which is a file by then, is made small here. The list falls back to
 * the whole picture where there is none, so nothing depends on this.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

export const CARD_SMALL = 216;       // 68 points on the phone, three dots a point
export const COVER_SMALL = 480;

export const smallName = file => String(file).replace(/(\.jpe?g)$/i, '-small$1');

/** What the drawing page is asked for beside its card: the same canvas, small. */
export const smallCanvas = (width = CARD_SMALL) => `(() => { const c = document.createElement('canvas');
  c.width = ${width}; c.height = Math.round(cv.height * ${width} / cv.width);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8); })()`;

/** Make `file` (inside `root`) small beside itself; its name, or '' where it could not be made. */
export function smallCover(root, file, width = COVER_SMALL) {
  if (!/\.jpe?g$/i.test(String(file || ''))) return '';
  const out = smallName(file);
  const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', join(root, file),
    '-frames:v', '1', '-vf', `scale=${width}:-2`, '-q:v', '5', join(root, out)], { encoding: 'utf8' });
  return r.status === 0 ? out : '';
}
