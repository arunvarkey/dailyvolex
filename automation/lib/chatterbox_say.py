"""Say lines in Chatterbox, an open model that reads with expression
(the owner, 2026-12-19: "I want the news to be reported like a real person
… like eleven labs").

    python3 automation/lib/chatterbox_say.py <reference dir> <lines.json>

Chatterbox speaks in the voice of a short reference recording. Each
reference here is itself made by a model — "cb_am_michael" speaks like
<reference dir>/ref-am_michael.wav, Kokoro's am_michael — so no real
person's voice is copied. lines.json is a list of {"text", "voice", "out"};
each is said and written to `out`. Printed: [{out, seconds}].

How much it performs: CB_EXAG (0.25 flat … 1 theatrical) and CB_CFG (lower
is slower and more deliberate). The owner, 2026-12-19, of the first trial:
"the person speaking can you do more" — so it was 0.7 and 0.3; then on
2026-12-20, "the audio … clearly looks like ai", and of eight free voices
reading the same news side by side (the bake-off) the owner chose "2": this
voice, calmer — 0.4 and 0.5, a newsreader rather than a performer. A voice
named "onyx-calm" is Onyx's reference read that way.
"""
import json
import os
import re
import sys
import wave

import numpy as np

EXAG, CFG = float(os.environ.get("CB_EXAG", "0.4")), float(os.environ.get("CB_CFG", "0.5"))
MOST_WORDS = 70          # read in one breath of the model; more, and it is read in two


def reel_of(out):
    """Which Reel's sentence a line is: "<key>-p3.wav" is the fourth of <key>."""
    m = re.match(r"(.*)-p(\d+)\.wav$", os.path.basename(out))
    return (m.group(1), int(m.group(2))) if m else (None, None)


def chunks_of(texts, most=MOST_WORDS):
    """The sentences, in runs of at most `most` words each (a run is never empty)."""
    runs, cur, n = [], [], 0
    for i, t in enumerate(texts):
        w = len(t.split())
        if cur and n + w > most:
            runs.append(cur); cur, n = [], 0
        cur.append(i); n += w
    if cur:
        runs.append(cur)
    return runs


def cuts_at_pauses(x, rate, weights, least=0.16):
    """Where to cut a story read whole back into its sentences: at its pauses.

    The model pauses between sentences. Of the pauses (quiet of at least
    `least` seconds), each cut takes the one nearest where the sentence
    would end if the sentences took time in proportion to their length
    (`weights`), in order; where there is no pause left, the quietest
    moment near it. Returns the sample at which each sentence after the
    first begins."""
    frame = int(0.02 * rate)
    n = len(x) // frame
    if n < 2 or len(weights) < 2:
        return []
    rms = np.sqrt(np.mean(x[: n * frame].reshape(n, frame) ** 2, axis=1) + 1e-12)
    quiet = rms < max(1e-4, 0.06 * float(np.percentile(rms, 95)))
    pauses, run = [], None
    for i, q in enumerate(list(quiet) + [False]):
        if q and run is None:
            run = i
        elif not q and run is not None:
            if (i - run) * 0.02 >= least and run > 0 and i < n:
                pauses.append((run + i) // 2)
            run = None
    total = float(sum(weights))
    cuts, last = [], 0
    for k in range(1, len(weights)):
        aim = int(n * sum(weights[:k]) / total)
        left = [p for p in pauses if p > last]
        if left:
            best = min(left, key=lambda p: abs(p - aim))
            # A pause far from where the sentence should end is not its end.
            if abs(best - aim) > 0.35 * n / len(weights):
                best = None
        else:
            best = None
        if best is None:
            lo, hi = max(last + 1, aim - 15), min(n - 1, aim + 15)
            best = lo + int(np.argmin(rms[lo:hi])) if hi > lo else aim
        cuts.append(best * frame)
        last = best
    return cuts


def trimmed(x, rate):
    loud = np.where(np.abs(x) > 0.01)[0]
    return x[max(0, loud[0] - int(0.03 * rate)): loud[-1] + int(0.08 * rate)] if len(loud) else x


def write(path, x, rate):
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())


def main():
    import torch
    from chatterbox.tts import ChatterboxTTS
    refs, todo = sys.argv[1], json.load(open(sys.argv[2]))
    # Another seed is another take: a line said badly is said again with one (automation/motion.mjs).
    torch.manual_seed(int(os.environ.get("CB_SEED", "7")))
    model = ChatterboxTTS.from_pretrained(device="cpu")
    rate = model.sr
    # "-feel": more of the story's weight in the voice, and slower with it —
    # the owner's choice of the fourth round, "Use L" (2026-12-20).
    # "-feel-soft", "-feel-bright": on trial since 29 December 2026 ("how you say the tone and the speed everhting matters"):
    # a death and a cricket title were told in one tone, and only the music under them changed.
    tones = {"-feel": (0.55, 0.38), "-feel-soft": (0.38, 0.48), "-feel-bright": (0.75, 0.32)}
    feel = lambda voice: next((t for end, t in tones.items() if voice.endswith(end)), (EXAG, CFG)) if "CB_EXAG" not in os.environ else (EXAG, CFG)
    say = lambda text, voice: model.generate(text, audio_prompt_path=os.path.join(
        refs, "ref-" + voice.removeprefix("cb_").split("-")[0] + ".wav"), exaggeration=feel(voice)[0], cfg_weight=feel(voice)[1]
    ).squeeze().cpu().numpy().astype(np.float32)
    seconds = {}
    # A Reel's sentences, read whole when its voice says so ("-whole"): the
    # owner, 2026-12-20, of the samples: "d" — the story read as one report,
    # not line by line. Each is cut back out at its pause, for its captions.
    reels = {}
    for item in todo:
        key, k = reel_of(item["out"])
        if key is not None and "whole" in item["voice"]:
            reels.setdefault(key, []).append((k, item))
    whole = {id(it) for parts in reels.values() for _, it in parts}
    for key, parts in reels.items():
        parts.sort(key=lambda p: p[0])
        items = [it for _, it in parts]
        for run in chunks_of([it["text"] for it in items]):
            told = [items[i] for i in run]
            x = trimmed(say(" ".join(it["text"] for it in told), told[0]["voice"]), rate)
            edges = [0] + cuts_at_pauses(x, rate, [len(it["text"]) for it in told]) + [len(x)]
            for it, a, b in zip(told, edges[:-1], edges[1:]):
                piece = trimmed(x[a:b], rate)
                write(it["out"], piece, rate)
                seconds[it["out"]] = len(piece) / rate
            print(f"said {key} whole: {len(x) / rate:.1f}s in {len(told)} sentences", file=sys.stderr, flush=True)
    for item in todo:
        if id(item) in whole:
            continue
        x = trimmed(say(item["text"], item["voice"]), rate)
        write(item["out"], x, rate)
        seconds[item["out"]] = len(x) / rate
        print(f"said {len(x) / rate:.1f}s", file=sys.stderr, flush=True)
    print(json.dumps([{"out": it["out"], "seconds": seconds[it["out"]]} for it in todo]))


if __name__ == "__main__":
    main()
