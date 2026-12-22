/* The DailyVolex news bed: the music under every moving Reel's voice.
 *
 * The owner, 2026-12-19, of film cues chosen story by story: "You have no
 * idea how music works with news … I think you should learn". What news music
 * is, from those who write and study it (Slate on network news music, CBS
 * News on "newsic", the production libraries' own guidance):
 *   - a steady PULSE — a repeated note, a ticking figure, an arpeggio — that
 *     suggests a clock or a teletype ("like the news is just … coming … in"),
 *     a little faster than a resting heart; steady, because steadiness reads
 *     as reliable;
 *   - low strings or synths in a tight, machine-like rhythm under it;
 *   - NO tune competing with the voice, no swells: a bed, a few dB under the
 *     voice and dipping when it speaks;
 *   - one clear downbeat to open, and a clean end;
 *   - the SAME sound every time — a channel's signature — with only its
 *     intensity changed: more motion for breaking news, a steadier and lower
 *     bed for reporting, sparse and slow for loss.
 * So one palette in one key (D minor; D major for a game or good news), made
 * here from sines, saws and seeded noise — nobody can claim it or mute it —
 * in four intensities:
 *   urgent    breaking news, conflict, alarm: 124 bpm, ticks on every 16th
 *   standard  courts, money, science, the rest: 112 bpm, ticks on 8ths
 *   sombre    deaths and disasters: 72 bpm, no tick, a slow low heartbeat,
 *             a dark pad, a single soft bell now and then; no opening hit
 *   light     sport and good news: 120 bpm, D major, brighter
 *
 * `level` is how loud each sits under the voice (motion.mjs mixes it): about
 * 5 dB under between phrases and 10 dB under while the voice speaks; the
 * sombre bed lower again.
 *
 * Pure: bed(seconds, variant, {endAt}) gives the samples; score.wav() the file.
 */

import { RATE } from './score.mjs';

export const VARIANTS = {
  urgent: { bpm: 124, tick: 16, key: 'minor', sting: true, pad: 0.04, bass: 0.30, tickGain: 0.13, level: 1.0 },
  standard: { bpm: 112, tick: 8, key: 'minor', sting: true, pad: 0.045, bass: 0.26, tickGain: 0.11, level: 1.0 },
  sombre: { bpm: 72, tick: 0, key: 'minor', sting: false, pad: 0.12, bass: 0.20, tickGain: 0, level: 0.6 },
  light: { bpm: 120, tick: 8, key: 'major', sting: true, pad: 0.04, bass: 0.26, tickGain: 0.11, level: 1.0 },
};

const hz = n => 440 * 2 ** ((n - 69) / 12);
/* Two bars a chord. Minor: Dm – B♭ – C – Dm. Major: D – G – A – D. Roots
   for the bass (octave 2), chords for the pad (octave 3–4). */
const PROG = {
  minor: [{ root: 38, chord: [50, 53, 57] }, { root: 34, chord: [46, 50, 53] }, { root: 36, chord: [48, 52, 55] }, { root: 38, chord: [50, 53, 57] }],
  major: [{ root: 38, chord: [50, 54, 57] }, { root: 43, chord: [55, 59, 62] }, { root: 45, chord: [57, 61, 64] }, { root: 38, chord: [50, 54, 57] }],
};

function noise(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}
function onePole(buf, freq) {                       // a gentle low-pass, run in place
  const a = Math.exp(-2 * Math.PI * freq / RATE);
  let y = 0;
  for (let i = 0; i < buf.length; i++) { y = (1 - a) * buf[i] + a * y; buf[i] = y; }
  return buf;
}
function put(into, sound, at, gain = 1) {
  const i0 = Math.round(at * RATE);
  for (let i = 0; i < sound.length; i++) { const j = i0 + i; if (j >= 0 && j < into.length) into[j] += sound[i] * gain; }
}

/* The tick: a short pluck, a sine with a touch of its octave and a click of
   filtered noise, gone in a twentieth of a second — the teletype. */
function tick(freq, rnd, accent) {
  const n = Math.round(0.06 * RATE), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE, env = Math.exp(-t * (accent ? 55 : 75));
    out[i] = env * (Math.sin(2 * Math.PI * freq * t) + 0.3 * Math.sin(2 * Math.PI * 2 * freq * t)) + 0.25 * rnd() * Math.exp(-t * 400);
  }
  return out;
}
/* The bass: a short, tight saw note, filtered dark — the machine-like low strings. */
function bassNote(freq, len, bright) {
  const n = Math.round(len * RATE), out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, env = Math.min(1, t / 0.006) * Math.exp(-t * 16) * Math.min(1, (n - i) / (0.02 * RATE));
    out[i] = env * ((2 * ph - 1) * 0.6 + Math.sin(2 * Math.PI * ph) * 0.8);
    ph += freq / RATE; if (ph >= 1) ph -= 1;
  }
  return onePole(onePole(out, bright), bright);
}
/* The pad: detuned saws, slow in and out, kept dark and low. */
function padChord(notes, len, dark) {
  const n = Math.round(len * RATE), out = new Float32Array(n);
  for (const note of notes) {
    for (const cents of [-6, 6]) {
      const f = hz(note) * 2 ** (cents / 1200);
      let ph = 0;
      for (let i = 0; i < n; i++) { out[i] += 0.5 * (2 * ph - 1); ph += f / RATE; if (ph >= 1) ph -= 1; }
    }
  }
  const att = 0.9 * RATE, rel = 1.2 * RATE;
  for (let i = 0; i < n; i++) out[i] *= Math.min(1, i / att) * Math.min(1, (n - i) / rel);
  return onePole(onePole(out, dark), dark);
}
/* The downbeat: a low boom that falls, with a bright bell over it. */
function sting(rnd, major) {
  const n = Math.round(1.8 * RATE), out = new Float32Array(n);
  let ph = 0;
  const bell = major ? [hz(74), hz(78), hz(81)] : [hz(74), hz(77), hz(81)];
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    ph += (42 + 60 * Math.exp(-t * 18)) / RATE;
    out[i] = 0.9 * Math.sin(2 * Math.PI * ph) * Math.exp(-t * 3.2)
      + 0.35 * rnd() * Math.exp(-t * 30)
      + 0.16 * Math.exp(-t * 2.2) * bell.reduce((s, f) => s + Math.sin(2 * Math.PI * f * t), 0);
  }
  return onePole(out, 5000);
}
/* A soft bell, for the sombre bed: one note, slow to fade. */
function softBell(note) {
  const n = Math.round(3 * RATE), out = new Float32Array(n), f = hz(note);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    out[i] = Math.min(1, t / 0.01) * Math.exp(-t * 1.4) * (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * 2.01 * f * t));
  }
  return out;
}

/* The bed for a Reel `seconds` long. `endAt` is when its end card comes up:
   the pulse stops there on a last hit and the bed lets go, so the loop is
   clean. Returns { left, right, seconds } like score(). Deterministic. */
export function bed(seconds, variant = 'standard', { endAt = seconds - 2.4, seed = 11, hit = 1 } = {}) {
  const v = VARIANTS[variant] || VARIANTS.standard;
  const N = Math.round(seconds * RATE), rnd = noise(seed);
  const L = new Float32Array(N), R = new Float32Array(N);
  const beat = 60 / v.bpm, bar = 4 * beat, prog = PROG[v.key];
  const start = v.sting ? 0 : 0.6;                 // grief comes in; the rest start on the hit
  const stop = Math.max(start + bar, endAt);

  // The pad: a chord every two bars, all the way to the end, fading out.
  for (let b = 0, t = 0; t < seconds; b++, t = b * 2 * bar) {
    const c = prog[b % prog.length];
    const notes = variant === 'sombre' ? c.chord.map(x => x - 12) : c.chord;
    const seg = padChord(notes, 2 * bar + 1.2, variant === 'sombre' ? 520 : variant === 'light' ? 1300 : 900);
    put(L, seg, t, v.pad); put(R, seg, t, v.pad);
  }

  // The pulse: bass and ticks, from the start to the end card.
  if (variant === 'sombre') {
    // A slow heartbeat: two soft low notes a bar.
    for (let t = start + bar, k = 0; t < stop - 0.2; t += bar, k++) {
      const c = prog[Math.floor(k / 2) % prog.length];
      const nb = bassNote(hz(c.root), 0.5, 260);
      put(L, nb, t, v.bass); put(R, nb, t, v.bass);
      put(L, nb, t + beat * 0.55, v.bass * 0.6); put(R, nb, t + beat * 0.55, v.bass * 0.6);
      if (k % 2 === 1) { const bl = softBell(c.chord[2] + 12); put(L, bl, t + 2 * beat, 0.05); put(R, bl, t + 2 * beat, 0.04); }
    }
  } else {
    // Bass on the eighths, the root with its octave on the offbeat of 2 and 4.
    const eighth = beat / 2;
    for (let t = start, k = 0; t < stop - 1e-6; t += eighth, k++) {
      const c = prog[Math.floor(t / (2 * bar)) % prog.length];
      const up = (k % 8 === 3 || k % 8 === 7);
      const nb = bassNote(hz(c.root + (up ? 12 : 0)), eighth * 0.9, variant === 'light' ? 700 : 520);
      const g = v.bass * (k % 2 === 0 ? 1 : 0.7);
      put(L, nb, t, g); put(R, nb, t, g);
    }
    // The ticks: one note of the chord, high, on every 16th or 8th; an
    // accent on the beat; alternately a little left and a little right.
    const step = beat / (v.tick / 4);
    const tickNote = v.key === 'major' ? 86 : 86;     // D6
    for (let t = start + step, k = 1; t < stop - 1e-6; t += step, k++) {
      const accent = k % (v.tick / 4) === 0;
      const tk = tick(hz(tickNote + (accent ? 0 : 0)), rnd, accent);
      const g = v.tickGain * (accent ? 1 : 0.55);
      put(L, tk, t, g * (k % 2 ? 0.8 : 1.0)); put(R, tk, t, g * (k % 2 ? 1.0 : 0.8));
    }
  }

  // The downbeat, and the last hit as the end card comes up.
  if (v.sting) {
    const s = sting(rnd, v.key === 'major');
    /* `hit`: how hard. Under a voice that opens at once and closes on the end card, the full hit sat on its first
       and its last words (the owner, 2026-12-22: "the ending and starting is bad"). */
    put(L, s, 0, 0.55 * hit); put(R, s, 0, 0.55 * hit);
    put(L, s, stop, 0.4 * hit); put(R, s, stop, 0.4 * hit);
  } else {
    const bl = softBell(62);
    put(L, bl, stop, 0.06); put(R, bl, stop, 0.06);
  }

  // In for grief, out for all: the last 1.2 seconds fade so the loop is clean.
  const fadeIn = v.sting ? 0 : 1.2 * RATE, fadeOut = 1.2 * RATE;
  let peak = 0;
  for (let i = 0; i < N; i++) {
    const g = Math.min(1, fadeIn ? i / fadeIn : 1) * Math.min(1, (N - i) / fadeOut);
    L[i] *= g; R[i] *= g;
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  if (peak > 0.85) { const k = 0.85 / peak; for (let i = 0; i < N; i++) { L[i] *= k; R[i] *= k; } }
  return { rate: RATE, left: L, right: R, seconds: N / RATE };
}

/* The pad sits under the pulse, never over it: at first it was louder than
   the bass and the beat blurred into a wash (measured: 1.2 times louder on
   the beat than off it; a pulse wants twice). */

/* Which bed for a story: its mood's intensity (lib/mood.mjs), and any
   breaking story that is not a death or a game goes urgent. */
export function variantFor(mood, { breaking = false } = {}) {
  if (mood === 'grief') return 'sombre';
  if (mood === 'sport' || mood === 'hope') return 'light';
  if (breaking || mood === 'conflict' || mood === 'alarm') return 'urgent';
  return 'standard';
}
