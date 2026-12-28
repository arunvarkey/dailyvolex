/* Two pictures made into one, found in the file itself. It was the Reel builder's alone until 28 December 2026, when a card for the burnt guest house in
   Kabir Nagar came back with the fire on one half and the building on the other, and nine lists' worth had been taken off by hand before it. */
import { spawnSync } from 'node:child_process';
import { splitOf, stackOf, isSplit, isStack, ruledOf, isRuled, RULED, RULED_H, nothingToSee } from './motion.mjs';

/* Whether a picture is two set side by side, or one over the other (lib/motion.mjs, splitOf, stackOf). */
const SEAM_W = 160, SEAM_H = 120;
export function seamOf(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${SEAM_W}:${SEAM_H},format=gray`, '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 22 });
  if (r.status !== 0) return null;
  const side = splitOf(r.stdout, SEAM_W, SEAM_H), over = stackOf(r.stdout, SEAM_W, SEAM_H);
  const box = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout?.trim().split(',').map(Number) || [];
  const bare = nothingToSee(r.stdout, { width: box[0], height: box[1], across: SEAM_W });
  const big = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${RULED}:${RULED_H},format=gray`, '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 22 }), line = big.status === 0 ? ruledOf(big.stdout) : null;
  return { ...(isStack(over) && !isSplit(side) ? { ...over, joined: true } : { ...side, joined: isSplit(side) }), ...(isRuled(line) ? { joined: true, score: line.down, strong: line.across, at: 'a white line' } : {}), ...(bare ? { bare } : {}) };
}
