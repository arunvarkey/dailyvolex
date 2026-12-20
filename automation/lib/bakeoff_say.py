"""One voice of the bake-off (.github/workflows/voice-bakeoff.yml).

The owner, 2026-12-20: "build something like eleven labs so our audio is
better than eleven labs … some project from github that have good stars …
i am not going to pay". So the same lines, read by each free model that may
be used for a channel's own posts, side by side for the owner to hear:

    python3 automation/lib/bakeoff_say.py <voice> <lines file> <out.wav>

Each line is said by itself and joined with a breath between, as a Reel's
sentences are. No real person's voice is copied: a model's own preset voice,
or one it makes from a description.
"""
import os
import sys
import time
import wave

import numpy as np

voice, lines_file, out = sys.argv[1], sys.argv[2], sys.argv[3]
lines = [l.strip() for l in open(lines_file, encoding="utf-8") if l.strip()]
ANCHOR = ("A mature male television news presenter with a deep, warm, steady voice and a neutral "
          "British accent, reading the news calmly, clearly and with authority")
started = time.time()


def write(chunks, rate):
    gap = np.zeros(int(0.42 * rate), dtype=np.float32)
    joined = []
    for i, c in enumerate(chunks):
        c = np.asarray(c, dtype=np.float32).reshape(-1)
        loud = np.where(np.abs(c) > 0.01)[0]
        if len(loud):
            c = c[max(0, loud[0] - int(0.03 * rate)): loud[-1] + int(0.08 * rate)]
        joined += ([gap] if i else []) + [c]
    s = np.concatenate(joined)
    s = s / max(1e-6, float(np.max(np.abs(s)))) * 0.9
    with wave.open(out, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(int(rate))
        w.writeframes((np.clip(s, -1, 1) * 32767).astype("<i2").tobytes())
    print(f"{voice}: {len(s) / rate:.1f}s of speech in {time.time() - started:.0f}s", flush=True)


if voice.startswith("orpheus"):
    # Orpheus (Canopy Labs, Apache 2.0), said to be the most human of the open
    # voices, run on the CPU in llama.cpp (orpheus-cpp, MIT). Its own voices:
    # leo, dan and zac are men's.
    from orpheus_cpp import OrpheusCpp
    o = OrpheusCpp()
    name = voice.split("-", 1)[1]
    chunks, rate = [], 24000
    for t in lines:
        rate, x = o.tts(t, options={"voice_id": name})
        chunks.append(np.asarray(x).reshape(-1).astype(np.float32) / 32768.0)
    write(chunks, rate)

elif voice.startswith("chatterbox"):
    import torch
    from chatterbox.tts import ChatterboxTTS
    exag, cfg = (0.7, 0.3) if voice == "chatterbox-now" else (0.4, 0.5)
    # "feel": more of the story's weight in the voice, and slower with it.
    if voice.endswith("-feel"):
        exag, cfg = 0.55, 0.38
    elif voice.endswith("-feeler"):
        exag, cfg = 0.7, 0.3
    torch.manual_seed(7)
    m = ChatterboxTTS.from_pretrained(device="cpu")
    # "designed": after the presenter's voice Qwen made from a description
    # (trial/voices/qwen-design.mp3) — a model's voice still, but a fuller one
    # than Kokoro's Onyx, which Chatterbox reads after now.
    ref = ("work/voice/ref-presenter.wav" if "presenter" in voice
           else "work/voice/ref-designed.wav" if "designed" in voice else "work/voice/ref-onyx.wav")
    if "whole" in voice:
        # The story in one breath of the model: read as one report, not as lines.
        write([m.generate(" ".join(lines), audio_prompt_path=ref, exaggeration=exag, cfg_weight=cfg).squeeze().cpu().numpy()], m.sr)
    else:
        write([m.generate(t, audio_prompt_path=ref, exaggeration=exag, cfg_weight=cfg).squeeze().cpu().numpy() for t in lines], m.sr)

elif voice.startswith("kokoro"):
    from kokoro_onnx import Kokoro
    k = Kokoro("work/kokoro/kokoro.onnx", "work/kokoro/voices.bin")
    name = voice.split("-", 1)[1]                      # bm_george, am_michael …
    chunks, rate = [], 24000
    for t in lines:
        s, rate = k.create(t, voice=name, speed=0.95, lang="en-gb" if name.startswith("b") else "en-us")
        chunks.append(s)
    write(chunks, rate)

elif voice.startswith("qwen"):
    import torch
    from qwen_tts import Qwen3TTSModel
    torch.manual_seed(7)
    if voice == "qwen-design":
        m = Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign", device_map="cpu", dtype=torch.float32)
        # One call for the whole story: a voice made from a description is made
        # anew each call, so the story is read in one voice.
        said = [m.generate_voice_design(text=" ".join(lines), language="English", instruct=ANCHOR)]
    else:
        speaker = voice.split("-", 1)[1].capitalize()  # Ryan, Aiden
        m = Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice", device_map="cpu", dtype=torch.float32)
        said = [m.generate_custom_voice(text=t, language="English", speaker=speaker,
                                        instruct="Read this as a calm, authoritative television news presenter.") for t in lines]
    write([w[0] for w, _ in said], said[0][1])

elif voice.startswith("voxcpm"):
    from voxcpm import VoxCPM
    m = VoxCPM.from_pretrained("openbmb/VoxCPM2", load_denoiser=False)
    write([m.generate(text=f"({ANCHOR})" + " ".join(lines), cfg_value=2.0, inference_timesteps=10, seed=42)],
          m.tts_model.sample_rate)

else:
    sys.exit(f"no such voice: {voice}")
