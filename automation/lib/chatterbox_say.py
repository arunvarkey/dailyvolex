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
"the person speaking can you do more" — so 0.7 and 0.3, as Chatterbox's
makers advise for expressive speech, unless told otherwise.
"""
import json
import os
import sys
import wave

import numpy as np
import torch
from chatterbox.tts import ChatterboxTTS

refs, todo = sys.argv[1], json.load(open(sys.argv[2]))
EXAG, CFG = float(os.environ.get("CB_EXAG", "0.7")), float(os.environ.get("CB_CFG", "0.3"))
torch.manual_seed(7)
model = ChatterboxTTS.from_pretrained(device="cpu")
done = []
for item in todo:
    ref = os.path.join(refs, "ref-" + item["voice"].removeprefix("cb_") + ".wav")
    wav = model.generate(item["text"], audio_prompt_path=ref, exaggeration=EXAG, cfg_weight=CFG)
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
