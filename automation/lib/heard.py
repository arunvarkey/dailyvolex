"""What a listener hears in each line a Reel's voice said, and when.

    python3 automation/lib/heard.py <lines.json>

lines.json is the list automation/motion.mjs gave the voice ({"text", "out"});
for each `out` a speech recogniser (faster-whisper, on the builder's CPU)
writes down the words it hears with the second each begins. Printed, on the
last line: {out: [[word, start, end], …]}.

Two uses (automation/motion.mjs): the captions are put on the very words as
they are said, not shared out by length; and a line the voice garbled or cut
short is said again. Nothing is judged here but what was heard.
"""
import json
import subprocess
import sys

import numpy as np
from faster_whisper import WhisperModel

todo = json.load(open(sys.argv[1]))
model = WhisperModel("base.en", device="cpu", compute_type="int8")
out = {}
for item in todo:
    # Decoded here, not by faster-whisper's own reader, which breaks on newer PyAV.
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", item["out"], "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                         capture_output=True, check=True).stdout
    # No prompt of the words meant: a recogniser told what to expect can
    # "hear" a word the voice never said, and that is what this is to catch.
    segments, _ = model.transcribe(np.frombuffer(raw, dtype=np.float32), word_timestamps=True, language="en")
    out[item["out"]] = [[w.word.strip(), round(w.start, 3), round(w.end, 3)] for s in segments for w in (s.words or [])]
    print(f"heard {len(out[item['out']])} words", file=sys.stderr, flush=True)
print(json.dumps(out))
