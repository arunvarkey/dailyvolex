/* The music of a moving Reel, and its sound effects, made from nothing.
 *
 * The owner chose "music and captions only" (2026-12-19). Nothing here is
 * sampled or licensed: every sound is a sine, a saw or seeded noise, put on
 * the Reel's own beat grid (lib/motion.mjs) — so no platform can claim it,
 * mute it, or find it on another account, and the same Reel always scores
 * the same.
 *
 *   A minor, F, C, G — a bar each, a soft pad under everything;
 *   the opening hit on the first frame, ticks while the figure counts up and
 *   a thud as it lands;
 *   kick, bass and hats from the end of the hook to the end card, the pad
 *   ducking under the kick;
 *   a whoosh into every new shot, the faintest tap on each caption;
 *   a chord as the end card comes up, and a fade so the loop is clean.
 *
 * Pure: score(timeline) gives the samples; wav() gives the file.
 */

export const RATE = 44100;
const db = x => 10 ** (x / 20);
const hz = note => 440 * 2 ** ((note - 69) / 12);
const CHORDS = [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]];   // Am F C/G G

/* Seeded noise, so a Reel made again sounds the same. */
function noise(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/* An RBJ biquad, run over a buffer in place. */
function biquad(buf, type, freq, q = 0.707) {
  const w = 2 * Math.PI * freq / RATE, cos = Math.cos(w), alpha = Math.sin(w) / (2 * q);
  let b0, b1, b2;
  if (type === 'low') { b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2; }
  else if (type === 'high') { b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2; }
  else { b0 = alpha; b1 = 0; b2 = -alpha; }                       // band
  const a0 = 1 + alpha, a1 = -2 * cos, a2 = 1 - alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y; buf[i] = y;
  }
  return buf;
}
const low = (b, f) => biquad(biquad(b, 'low', f), 'low', f);        // four poles: soft, not buzzy
const band = (b, lo, hi) => biquad(biquad(b, 'high', lo), 'low', hi);

function add(into, sound, at, gain = 1) {
  const i0 = Math.round(at * RATE);
  for (let i = 0; i < sound.length && i0 + i < into.length; i++) if (i0 + i >= 0) into[i0 + i] += sound[i] * gain;
}

function saw(freq, n, cents) {
  const out = new Float32Array(n), step = freq * 2 ** (cents / 1200) / RATE;
  let ph = 0;
  for (let i = 0; i < n; i++) { out[i] = 2 * ph - 1; ph += step; if (ph >= 1) ph -= 1; }
  return out;
}

/* `music: false` gives the effects alone — the hit, the count, the whooshes,
   the chime — to lay over a real track under a voice (2026-12-19: "make the
   music that can make an impact on the news"). */
export function score(tl, { seed = 7, music = true } = {}) {
  const N = Math.round(tl.total * RATE), BEAT = tl.beat, BAR = 4 * BEAT;
  const rnd = noise(seed);
  const pad = new Float32Array(N), kick = new Float32Array(N), bass = new Float32Array(N),
    hats = new Float32Array(N), fx = new Float32Array(N), duck = new Float32Array(N).fill(1);

  // The pad: a chord a bar, each faded into the next.
  for (let b = 0; music && b * BAR < tl.total; b++) {
    const n = Math.round((BAR + 0.8) * RATE), seg = new Float32Array(n);
    for (const note of CHORDS[b % 4]) {
      const f = hz(note), s1 = saw(f, n, -7), s2 = saw(f, n, 7);
      for (let i = 0; i < n; i++) seg[i] += 0.5 * s1[i] + 0.5 * s2[i] + 0.6 * Math.sin(2 * Math.PI * (f / 2) * i / RATE);
    }
    for (let i = 0; i < n; i++) seg[i] *= Math.min(1, i / (0.35 * RATE)) * Math.min(1, (n - i) / (0.8 * RATE));
    add(pad, seg, b * BAR);
  }
  low(pad, 1100);

  // The kick: a falling sine.
  const kn = Math.round(0.35 * RATE), kickSnd = new Float32Array(kn);
  { let ph = 0; for (let i = 0; i < kn; i++) { const t = i / RATE; ph += (45 + 75 * Math.exp(-t * 28)) / RATE; kickSnd[i] = Math.sin(2 * Math.PI * ph) * Math.exp(-t * 14); } }
  const hn = Math.round(0.04 * RATE), hatSnd = new Float32Array(hn);
  for (let i = 0; i < hn; i++) hatSnd[i] = rnd();
  band(hatSnd, 7000, 14000);
  for (let i = 0; i < hn; i++) hatSnd[i] *= Math.exp(-i / RATE * 90);
  const bn = Math.round(0.42 * RATE);
  for (let t = tl.hookEnd; music && t < tl.endAt - 1e-6; t += BEAT) {
    add(kick, kickSnd, t);
    const i0 = Math.round(t * RATE), dn = Math.round(0.3 * RATE);
    for (let i = 0; i < dn && i0 + i < N; i++) duck[i0 + i] = Math.min(duck[i0 + i], 1 - 0.55 * Math.exp(-i / RATE * 9));
    const root = hz(CHORDS[Math.floor(t / BAR) % 4][0] - 24), b = low(saw(root, bn, 0), 380);
    for (let i = 0; i < bn; i++) b[i] *= Math.exp(-i / RATE * 6) * Math.min(1, i / (0.01 * RATE));
    add(bass, b, t);
    add(hats, hatSnd, t + BEAT / 2);
  }

  // The hit the Reel opens on.
  { const n = Math.round(1.2 * RATE), boom = new Float32Array(n), crack = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / RATE; ph += (32 + 50 * Math.exp(-t * 9)) / RATE; boom[i] = Math.sin(2 * Math.PI * ph) * Math.exp(-t * 4.5); crack[i] = rnd(); }
    low(crack, 2500);
    for (let i = 0; i < n; i++) crack[i] *= Math.exp(-i / RATE * 22);
    add(fx, boom, 0, db(-4)); add(fx, crack, 0, db(-18)); }
  // The figure counting up, and landing.
  if (tl.numberAt != null) {
    const cn = Math.round(0.006 * RATE), tick = new Float32Array(cn);
    for (let i = 0; i < cn; i++) tick[i] = Math.sin(2 * Math.PI * 2600 * i / RATE) * Math.exp(-i / RATE * 600);
    for (let t = tl.numberAt; t < tl.countEnd; t += 0.055) add(fx, tick, t, db(-24));
    add(fx, kickSnd, tl.countEnd, db(-14));
  }
  // A whoosh into each new shot.
  { const wn = Math.round(0.5 * RATE), w = new Float32Array(wn);
    for (let i = 0; i < wn; i++) w[i] = rnd();
    band(w, 500, 4500);
    for (let i = 0; i < wn; i++) w[i] *= Math.sin(Math.PI * i / wn) ** 2;
    for (const s of tl.shots.slice(1)) add(fx, w, s - 0.32, db(-21)); }
  // The faintest tap on each caption.
  { const tn = Math.round(0.012 * RATE), tap = new Float32Array(tn);
    for (let i = 0; i < tn; i++) tap[i] = rnd();
    band(tap, 1500, 6000);
    for (let i = 0; i < tn; i++) tap[i] *= Math.exp(-i / RATE * 300);
    for (const c of music ? tl.captions : []) add(fx, tap, c.at, db(-34)); }
  // A chord for the end card.
  { const n = Math.round(2.2 * RATE), bell = new Float32Array(n);
    for (const m of [69, 72, 76, 81]) for (let i = 0; i < n; i++) bell[i] += Math.sin(2 * Math.PI * hz(m) * i / RATE) * Math.exp(-i / RATE * 2.2);
    add(fx, bell, tl.endAt, db(-26)); }

  const L = new Float32Array(N), R = new Float32Array(N);
  const fade = Math.round(0.35 * RATE), k = Math.tanh(1.2);
  let peak = 1e-9;
  for (let i = 0; i < N; i++) {
    const p = pad[i] * duck[i] * db(-24);
    let m = p + kick[i] * db(-9) + bass[i] * db(-15) + hats[i] * db(-30) + fx[i];
    if (i >= N - fade) m *= (N - i) / fade;
    m = Math.tanh(m * 1.2) / k;
    // A touch of width: the pad a little apart in the two ears.
    const off = 300, pl = i >= off ? pad[i - off] * duck[i - off] * db(-24) : 0, pr = i + off < N ? pad[i + off] * duck[i + off] * db(-24) : 0;
    L[i] = m + 0.06 * pl; R[i] = m + 0.06 * pr;
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const g = 0.89 / peak;
  for (let i = 0; i < N; i++) { L[i] *= g; R[i] *= g; }
  return { rate: RATE, left: L, right: R, seconds: N / RATE };
}

/* A 16-bit stereo WAV of it. */
export function wav({ rate, left, right }) {
  const n = left.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(left[i] * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(right[i] * 32767))), 46 + i * 4);
  }
  return buf;
}
