#!/usr/bin/env bash
# What a moving Reel with a voice needs on the builder (automation/motion.mjs):
# ffmpeg, Chatterbox (an open model that reads with expression) on the CPU,
# and Onyx — the reference recording Chatterbox speaks after, which is itself
# a model's voice (Kokoro's am_onyx), so no real person's voice is copied.
# The owner chose it on 2026-12-19 ("Use Onyx") from samples made this way.
#
# The reference is made once, into work/voice/, and kept between runs by the
# workflow's cache; Kokoro reads the same words the same way each time, so a
# reference made again is the same voice.
#
#   automation/voice-setup.sh        (then DV_SAY="python3 automation/lib/chatterbox_say.py work/voice")

set -euo pipefail

if ! ffmpeg -version >/dev/null 2>&1; then
  sudo apt-get update -qq
  sudo apt-get install -y -qq --no-install-recommends ffmpeg
fi

# CPU torch first, so pip does not fetch the GPU build.
pip install --quiet torch torchaudio --index-url https://download.pytorch.org/whl/cpu
pip install --quiet chatterbox-tts
# The listener (automation/lib/heard.py): what was said, and when, for the captions.
pip install --quiet faster-whisper

# Onyx only where it is asked for: no Reel is read in it since 20 December.
if [ "${WITH_ONYX:-}" = 1 ] && [ ! -s work/voice/ref-onyx.wav ]; then
  pip install --quiet kokoro-onnx
  mkdir -p work/kokoro work/voice
  REL=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
  curl -fsSL -o work/kokoro/kokoro.onnx "$REL/kokoro-v1.0.onnx"
  curl -fsSL -o work/kokoro/voices.bin "$REL/voices-v1.0.bin"
  cat > work/kokoro/ref.json <<'JSON'
[{"text": "Good evening. Here is the news. Rescue teams worked through the night, and officials say more help is on the way.", "voice": "am_onyx", "out": "work/voice/ref-onyx.wav"}]
JSON
  python3 automation/lib/kokoro_say.py work/kokoro/kokoro.onnx work/kokoro/voices.bin work/kokoro/ref.json
fi
# The presenter (the owner's choice, 2026-12-20, "d"): a voice Qwen3-TTS
# made from a description, kept in the repository so it is the same voice
# every day; Chatterbox reads after its first twelve seconds.
# "indian": an Indian presenter's, made by Kokoro (Apache-2.0, its hm_psi) — on trial, 2026-12-22. No real person's voice.
mkdir -p work/voice
for who in presenter indian; do
  ffmpeg -y -hide_banner -loglevel error -i "automation/voice/$who.mp3" -t 12 -ac 1 -ar 24000 "work/voice/ref-$who.wav"
done
ls -la work/voice
# The last listener, of the finished film (automation/lib/ear.py). A Reel is made without it where it cannot be had.
automation/ear-setup.sh work/voice/ear || echo "the last listener could not be had" >&2
