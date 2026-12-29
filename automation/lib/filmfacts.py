"""What a film is like in its first seconds and how it is told, for the study of pages that do well (automation/study.mjs).

    python3 automation/lib/filmfacts.py <films.json>        [{"id": 0, "url": "https://…"}, …]

Printed on the last line: {id: {first, wpm, words, lang, cuts3, cuts, loud, still}}:
  first   the second its first word is said (null: nobody speaks in the first 25)
  wpm     words a minute while somebody speaks · words: the first dozen said · lang
  cuts3   how often the picture changes in the first three seconds · cuts: in ten, over the first 25
  stir    how much the picture moves in its first second, of 255 (as ours is measured: lib/better.mjs, STIRS)
Nothing is kept: a film is read from its address, 25 seconds of it, and let go.
"""
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np

W, H, FPS, LONG = 96, 170, 10, 25


def pictures(url):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-t", str(LONG), "-i", url, "-vf", f"fps={FPS},scale={W}:{H},format=gray", "-f", "rawvideo", "-"],
                         capture_output=True, timeout=90).stdout
    n = len(raw) // (W * H)
    return np.frombuffer(raw[: n * W * H], np.uint8).reshape(n, H, W).astype(np.float32)


def sound(url):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-t", str(LONG), "-i", url, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, timeout=90).stdout
    return np.frombuffer(raw, np.float32).copy()


def seen(frames):
    if len(frames) < 5:
        return {}
    step = np.abs(np.diff(frames, axis=0)).mean(axis=(1, 2))
    # A cut is a step far beyond its neighbours; a camera that moves steps evenly.
    cut = [i for i in range(len(step)) if step[i] > 18 and step[i] > 3 * np.median(step[max(0, i - 6): i + 7])]
    return {"cuts3": sum(1 for i in cut if i < 3 * FPS), "cuts": round(10 * len(cut) / (len(frames) / FPS), 1), "stir": round(float(step[:FPS].mean()), 1)}


def main():
    films = json.load(open(sys.argv[1]))
    from faster_whisper import WhisperModel
    ear = WhisperModel("base", device="cpu", compute_type="int8")

    def fetch(f):
        try:
            return f["id"], seen(pictures(f["url"])), sound(f["url"])
        except Exception:                                # one that cannot be read is left out
            return f["id"], {}, np.zeros(0, np.float32)

    out = {}
    with ThreadPoolExecutor(4) as pool:
        for i, look, x in pool.map(fetch, films):
            facts = dict(look)
            if len(x) > 16000:
                try:
                    parts, info = ear.transcribe(x, word_timestamps=True, vad_filter=True, beam_size=1)
                    words = [w for p in parts if p.no_speech_prob < 0.6 for w in p.words]
                    facts["lang"] = info.language if words else None
                    if len(words) >= 6:
                        spoken = sum(w.end - w.start for w in words) + sum(min(0.6, max(0, b.start - a.end)) for a, b in zip(words, words[1:]))
                        facts.update(first=round(words[0].start, 2), wpm=round(60 * len(words) / spoken) if spoken else None,
                                     words=" ".join(w.word.strip() for w in words[:12]))
                except Exception:
                    pass
            out[i] = facts
    print(json.dumps(out))


main()
