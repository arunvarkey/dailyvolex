/* A reporter's voice for a Reel: the script, a sentence at a time.
 *
 * The owner, 2026-12-16: "if you can make a reel like a professional
 * reporter go for it". A Reel of this kind is a film from the place, with a
 * voice telling the story over it in the channel's own words and each
 * sentence on the screen while it is said — the film's own sound low under
 * it. The one built before (a still photograph, a slow zoom, a synthetic
 * voice) the owner judged "looks like AI"; this has real film under it.
 *
 * Each sentence is spoken alone, so how long it takes is known, and the
 * sentences are joined with a breath between them. Pure: the times, and
 * what to ask of the speaker and of ffmpeg; automation/reporter.mjs runs
 * them.
 */

export const LEAD_IN = 0.8;      // seconds of the film before the voice starts
export const BREATH = 0.35;      // between one sentence and the next
export const MOST_SENTENCES = 6;

/* When each sentence is on: from when it is said until the next begins (the
   last stays). `durations` are the spoken sentences' lengths, in seconds. */
export function sentenceTimes(durations, { leadIn = LEAD_IN, breath = BREATH } = {}) {
  const r = x => Math.round(x * 100) / 100;
  let t = leadIn;
  return durations.map((d, i) => {
    const at = r(t);
    t += Number(d) || 0;
    const until = i === durations.length - 1 ? null : r(t + breath);
    t += breath;
    return { at, until };
  });
}

/* How long the whole narration is, lead-in included. */
export function narrationSeconds(durations, { leadIn = LEAD_IN, breath = BREATH } = {}) {
  const sum = durations.reduce((a, d) => a + (Number(d) || 0), 0);
  return Math.round((leadIn + sum + breath * Math.max(0, durations.length - 1)) * 100) / 100;
}

/* The ffmpeg arguments that join the spoken sentences into one track: the
   lead-in silence, each sentence, a breath between. */
export function joinArgs(files, out, { leadIn = LEAD_IN, breath = BREATH } = {}) {
  const parts = [`aevalsrc=0:d=${leadIn}:s=44100:c=stereo[s0]`];
  const chain = ['[s0]'];
  files.forEach((_, i) => {
    parts.push(`[${i}:a]aformat=sample_rates=44100:channel_layouts=stereo[v${i}]`);
    chain.push(`[v${i}]`);
    if (i < files.length - 1) { parts.push(`aevalsrc=0:d=${breath}:s=44100:c=stereo[b${i}]`); chain.push(`[b${i}]`); }
  });
  parts.push(`${chain.join('')}concat=n=${chain.length}:v=0:a=1[out]`);
  return ['-y', '-loglevel', 'error', ...files.flatMap(f => ['-i', f]), '-filter_complex', parts.join(';'), '-map', '[out]', out];
}

/* The script as sentences: one a line, blank lines and spaces dropped. */
export function scriptLines(text) {
  return String(text || '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, MOST_SENTENCES);
}
