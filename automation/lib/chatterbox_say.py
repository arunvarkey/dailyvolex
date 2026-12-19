"""Say lines in Chatterbox, an open model that reads with expression
(the owner, 2026-12-19: "I want the news to be reported like a real person
… like eleven labs").

    python3 automation/lib/chatterbox_say.py <reference.wav> <lines.json>

Chatterbox speaks in the voice of a short reference recording. The
reference here is itself made by a model (Kokoro's "am_michael"), so no
real person's voice is copied. lines.json is a list of {"text", "voice",
"out"}; each is said and written to `out`. Printed: [{out, seconds}].
"""
import json
import sys
import wave

import numpy as np
import torch
from chatterbox.tts import ChatterboxTTS

ref, todo = sys.argv[1], json.load(open(sys.argv[2]))
torch.manual_seed(7)
model = ChatterboxTTS.from_pretrained(device="cpu")
done = []
for item in todo:
    # A newsreader: steady, a little lift, not theatrical.
    wav = model.generate(item["text"], audio_prompt_path=ref, exaggeration=0.45, cfg_weight=0.5)
    samples = wav.squeeze().cpu().numpy().astype(np.float32)
    rate = model.sr
    loud = np.where(np.abs(samples) > 0.01)[0]
    if len(loud):
        samples = samples[max(0, loud[0] - int(0.03 * rate)): loud[-1] + int(0.08 * rate)]
    pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2")
    with wave.open(item["out"], "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
        w.writeframes(pcm.tobytes())
    done.append({"out": item["out"], "seconds": len(samples) / rate})
    print(f"said {len(samples) / rate:.1f}s", file=sys.stderr, flush=True)
print(json.dumps(done))
