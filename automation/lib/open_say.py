"""Say a Reel's lines in another open voice, for a trial beside the one in use.

The owner, 2026-12-21, of VoiceStudio (debpalash/VoiceStudio, an app that
runs many open voices): "Go ahead try them make one video with it". The app
is not taken — its own voice, OmniVoice, may not be used by a channel that
earns money — but two of the voices it carries may be, and are tried here:

    cosyvoice3   Fun-CosyVoice3-0.5B (FunAudioLLM/CosyVoice, Apache-2.0)
    indextts25   IndexTTS-2.5 (index-tts/index-tts, the bilibili model
                 licence: free to use below 100 million users a month)

    python3 automation/lib/open_say.py <engine> <reference dir> <lines.json>

The same promise as automation/lib/chatterbox_say.py, so automation/motion.mjs
uses it unchanged (DV_SAY): lines.json is [{"text", "voice", "out"}], each
written to `out`; printed is [{out, seconds}]. Each voice reads after the
presenter's reference (<reference dir>/ref-presenter.wav, a voice Qwen3-TTS
made from a description — no real person's), and a Reel's sentences are read
whole and cut back out at their pauses, as the voice in use reads them.
"""
import json
import os
import sys
import tempfile

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from chatterbox_say import chunks_of, cuts_at_pauses, reel_of, trimmed, write  # noqa: E402

RATE = 24000


def load(path, rate=RATE):
    import subprocess
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(rate), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def speaker(engine, ref):
    """A function that says one text in the presenter's voice, at RATE."""
    seed = int(os.environ.get("CB_SEED", "7"))
    if engine == "cosyvoice3":
        root = os.environ.get("COSYVOICE_DIR", "work/cosyvoice")
        sys.path[:0] = [root, os.path.join(root, "third_party", "Matcha-TTS")]
        import torch
        from cosyvoice.cli.cosyvoice import AutoModel
        torch.manual_seed(seed)
        m = AutoModel(model_dir=os.path.join(root, "pretrained_models", "Fun-CosyVoice3-0.5B"))
        # The reference's own words, as the model asks for them: heard, not guessed.
        from faster_whisper import WhisperModel
        heard = " ".join(s.text.strip() for s in WhisperModel("base.en", device="cpu", compute_type="int8").transcribe(load(ref, 16000))[0])
        prompt = "You are a helpful assistant.<|endofprompt|>" + heard

        def say(text):
            parts = [j["tts_speech"].squeeze().cpu().numpy() for j in m.inference_zero_shot(text, prompt, ref, stream=False)]
            x = np.concatenate(parts).astype(np.float32)
            return resample(x, m.sample_rate)
        return say
    if engine == "indextts25":
        root = os.environ.get("INDEXTTS_DIR", "work/indextts")
        sys.path.insert(0, root)
        import torch
        from indextts.infer_v2_5 import IndexTTS2
        torch.manual_seed(seed)
        m = IndexTTS2(cfg_path=os.path.join(root, "checkpoints", "config.yaml"), model_dir=os.path.join(root, "checkpoints"),
                      use_bf16=False, device="cpu")

        def say(text):
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
                out = f.name
            m.infer(spk_audio_prompt=ref, text=text, output_path=out, lang="EN", verbose=False)
            x = load(out)
            os.unlink(out)
            return x
        return say
    sys.exit(f"no such voice: {engine}")


def resample(x, rate):
    if rate == RATE:
        return x
    n = int(round(len(x) * RATE / rate))
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


def main():
    # What the models print goes to the log, not to the answer: the answer is
    # the one line motion.mjs reads, and IndexTTS printed after it (the first
    # trial, 2026-12-21: "Use the sp…" is not valid JSON).
    answer = os.dup(1)
    # Not to the log either: IndexTTS's chatter filled the log past what the
    # Reel maker reads, and the answer was lost (the second trial).
    os.dup2(os.open(os.devnull, os.O_WRONLY), 1)
    os.environ.setdefault("TQDM_DISABLE", "1")
    engine, refs, todo = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3]))
    say = speaker(engine, os.path.join(refs, "ref-presenter.wav"))
    seconds, reels = {}, {}
    for item in todo:
        key, k = reel_of(item["out"])
        if key is not None:
            reels.setdefault(key, []).append((k, item))
    whole = {id(it) for parts in reels.values() for _, it in parts}
    for key, parts in reels.items():
        parts.sort(key=lambda p: p[0])
        items = [it for _, it in parts]
        for run in chunks_of([it["text"] for it in items]):
            told = [items[i] for i in run]
            x = trimmed(say(" ".join(it["text"] for it in told)), RATE)
            edges = [0] + cuts_at_pauses(x, RATE, [len(it["text"]) for it in told]) + [len(x)]
            for it, a, b in zip(told, edges[:-1], edges[1:]):
                piece = trimmed(x[a:b], RATE)
                write(it["out"], piece, RATE)
                seconds[it["out"]] = len(piece) / RATE
            print(f"said {key} whole in {engine}: {len(x) / RATE:.1f}s in {len(told)} sentences", file=sys.stderr, flush=True)
    for item in todo:
        if id(item) in whole:
            continue
        x = trimmed(say(item["text"]), RATE)
        write(item["out"], x, RATE)
        seconds[item["out"]] = len(x) / RATE
        print(f"said {len(x) / RATE:.1f}s in {engine}", file=sys.stderr, flush=True)
    sys.stdout.flush(); sys.stderr.flush()
    os.write(answer, (json.dumps([{"out": it["out"], "seconds": seconds[it["out"]]} for it in todo]) + "\n").encode())
    # And nothing after it: a library's goodbye at exit would be read as the answer.
    os._exit(0)


if __name__ == "__main__":
    main()
