/* The words on a photograph. A poster with its headline on it, a graphic with two clubs' names, another newsroom's logo in a corner: seven
 * of them got into films on 28 December 2026 alone, and each was found by eye and cost a film made again. None had anything in its address
 * to know it by. So the picture is read, as a person would (tesseract, free, on the builder).
 *
 * Measured on the 308 cells of the picture sheets of 24 to 28 December: every poster and map of that day is known, and of the photographs
 * looked at and passed one is, which was an advertisement. A shirt, a banner, a lorry, a shop sign has a word or two; a poster has a line.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const BIG = 0.045, LINE = 0.025, MANY = 7;
const LATIN = /[A-Za-z]{3,}/, OTHER = /[\p{L}\p{M}]{4,}/u;

/** tesseract's table, as words with their place and height, 0 to 1 of the picture; what it is not sure of is left out. */
export function wordsFrom(tsv) {
  const rows = String(tsv || '').split('\n').map(l => l.split('\t')).filter(r => r.length >= 12), page = rows.find(r => r[0] === '1');
  const W = Number(page?.[8]) || 1, H = Number(page?.[9]) || 1;
  return rows.filter(r => r[0] === '5' && (LATIN.test(r[11]) ? Number(r[10]) >= 60 : OTHER.test(r[11]) && Number(r[10]) >= 80))
    .map(r => ({ word: r[11].trim(), x: r[6] / W, y: r[7] / H, w: r[8] / W, h: r[9] / H }));
}

/* A newsroom's own mark: "CYBER NEWS", "NORTHEAST LIVE", "VAVEL.COM", or the name its page is known by. */
const MARK = /^(?:news|live)$|\.(?:com|in|org|net)\b/i;
const nameOf = host => String(host || '').toLowerCase().replace(/^(?:www|m|amp|img|images?|static|media)\./, '').split('.')[0];

/** Why a picture with these words on it is not a photograph to show; null when it is one. */
export function lettered(words, { host = '' } = {}) {
  const list = words || [], own = nameOf(host), big = list.filter(w => w.h >= BIG);
  const line = Math.max(0, ...list.map(a => list.filter(b => b.h >= LINE && Math.abs((b.y + b.h / 2) - (a.y + a.h / 2)) < 0.02).length));
  const said = l => `“${l.slice(0, 5).map(w => w.word).join(' ')}”`;
  if (big.length >= 3 || line >= 3 || list.length >= MANY) return `a poster, a graphic or a map, with ${said(big.length >= 3 ? big : list)} on it`;
  const mark = list.filter(w => MARK.test(w.word) || (own.length >= 4 && w.word.toLowerCase().replace(/[^a-z0-9]/g, '') === own));
  return mark.length ? `marked by a newsroom, ${said(mark)}` : null;
}

let missing = false;
/** The words on the picture at `path`; null where nothing here can read. */
export function wordsOn(path) {
  if (missing) return null;
  const dir = mkdtempSync(join(tmpdir(), 'dv-letters-'));
  try {
    const at = join(dir, 'p.jpg');
    // Always the size it was measured at: a big photograph of a street has a hundred small signs in it.
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path, '-vf', 'scale=560:-2,scale=1680:-2:flags=lanczos', '-frames:v', '1', at], { timeout: 20000 });
    for (const langs of ['eng+hin+tam', 'eng']) {
      try { return wordsFrom(execFileSync('tesseract', [at, 'stdout', '-l', langs, '--psm', '11', 'tsv'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 45000, env: { ...process.env, OMP_THREAD_LIMIT: '1' } })); }
      catch (e) { if (e?.code === 'ENOENT') { missing = true; return null; } }
    }
    return null;
  } catch { return null; }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
