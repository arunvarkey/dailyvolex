"""The last listen: what a listener hears in a finished film, music and all.

    python3 automation/lib/ear.py <model dir> <films.json>

films.json is a list of films; printed, on the last line, is
{film: [[word, second it begins], …]}. What is made of it is lib/motion.mjs,
earOf.

The owner, 2026-12-22, of the soldier's Reel: "th ending and starting is bad
thr spy area is bad check again" — found by the owner, on a phone, in a film
every check had passed: the lines had been listened to one by one, before the
music was put under them, and nobody had listened to the film. Now something
does, before the owner is sent it.

A better listener than the one the voice hears itself with (heard.py): NVIDIA's
Parakeet TDT 0.6B v2 (CC-BY-4.0, free), run by sherpa-onnx on the processor, a
Reel in about four seconds. Fetched by automation/voice-setup.sh.
"""
import json
import os
import subprocess
import sys

import numpy as np


def words(tokens, times):
    """A word begins at a token with a space before it; the rest are its letters and its stops."""
    out = []
    for t, a in zip(tokens, times):
        if not out or t[:1] in (" ", "\u2581"):
            out.append([t.strip(" \u2581"), round(float(a), 2)])
        else:
            out[-1][0] += t
    return [w for w in out if w[0]]


ENDING = 5


def hear(ear, x):
    s = ear.create_stream()
    s.accept_waveform(16000, x)
    ear.decode_stream(s)
    return words(s.result.tokens, s.result.timestamps)


def with_ending(whole, ending, at):
    """The last seconds are listened to by themselves too: after half a minute of story the goodbye, clear by itself,
    was once left out of what was heard (the cricket, 2026-12-22), and a good Reel would have been made again."""
    last = whole[-1][1] if whole else -1.0
    return whole + [[w, round(at + t, 2)] for w, t in ending if at + t > last + 0.3]


def main():
    where, films = sys.argv[1], json.load(open(sys.argv[2]))
    import sherpa_onnx
    ear = sherpa_onnx.OfflineRecognizer.from_transducer(
        **{k: os.path.join(where, f"{k}.int8.onnx") for k in ("encoder", "decoder", "joiner")},
        tokens=os.path.join(where, "tokens.txt"), num_threads=min(4, os.cpu_count() or 1), model_type="nemo_transducer")
    out = {}
    for film in films:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", film, "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                             capture_output=True, check=True).stdout
        x = np.frombuffer(raw, dtype=np.float32)
        out[film] = with_ending(hear(ear, x), hear(ear, x[-ENDING * 16000:]), len(x) / 16000 - ENDING)
        print(f"listened to {film}: {len(out[film])} words", file=sys.stderr, flush=True)
    print(json.dumps(out))


if __name__ == "__main__":
    main()
