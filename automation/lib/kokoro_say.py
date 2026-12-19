"""Say lines in a Kokoro voice (an open model, run on the builder).

    python3 automation/lib/kokoro_say.py <model.onnx> <voices.bin> <lines.json>

lines.json is a list of {"text", "voice", "out"}: each is said and written
to `out` as a WAV. The model is loaded once. What is printed is the length
of each, in seconds, as JSON — the Reel's timing is built from them.
"""
import json
import sys
import wave

import numpy as np
from kokoro_onnx import Kokoro

model, voices, todo = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3]))
k = Kokoro(model, voices)
done = []
for item in todo:
    voice = item["voice"]
    lang = "en-gb" if voice.startswith("b") else "en-us"
    samples, rate = k.create(item["text"], voice=voice, speed=float(item.get("speed", 1.0)), lang=lang)
    samples = np.asarray(samples, dtype=np.float32)
    # The model leaves a little silence at each end; the timing wants the words.
    loud = np.where(np.abs(samples) > 0.01)[0]
    if len(loud):
        samples = samples[max(0, loud[0] - int(0.03 * rate)): loud[-1] + int(0.08 * rate)]
    pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2")
    with wave.open(item["out"], "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
        w.writeframes(pcm.tobytes())
    done.append({"out": item["out"], "seconds": len(samples) / rate})
print(json.dumps(done))
