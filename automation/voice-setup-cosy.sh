#!/usr/bin/env bash
# What a moving Reel with a voice needs on the builder, in CosyVoice 3 — the
# voice the owner chose by ear on 2026-12-21 ("cosyvoice sounds better use
# it"), after the same CLAT Reel was made in it and in Chatterbox side by side.
#
#   automation/voice-setup-cosy.sh
#   then DV_SAY="python3 automation/lib/open_say.py cosyvoice3 work/voice"
#
# Fun-CosyVoice3-0.5B (FunAudioLLM/CosyVoice, Apache-2.0) on the CPU, under
# Python 3.10 (the workflow sets it up). It reads after the presenter's
# reference — a voice Qwen3-TTS made from a description, kept in the
# repository (automation/voice/presenter.mp3), so no real person's voice is
# copied. And the listener (faster-whisper) for the captions and the word check.

set -euo pipefail

if ! ffmpeg -version >/dev/null 2>&1 || ! command -v sox >/dev/null; then
  sudo apt-get update -qq
  sudo apt-get install -y -qq --no-install-recommends ffmpeg sox libsox-dev
fi

if [ ! -d work/cosyvoice/cosyvoice ]; then
  rm -rf work/cosyvoice.code
  git clone -q --recursive --depth 1 --shallow-submodules https://github.com/FunAudioLLM/CosyVoice.git work/cosyvoice.code
  mkdir -p work/cosyvoice
  # The model may already be here, kept between runs: the code is put beside it.
  cp -a work/cosyvoice.code/. work/cosyvoice/
  rm -rf work/cosyvoice.code
fi

pip install --quiet torch==2.3.1 torchaudio==2.3.1 --index-url https://download.pytorch.org/whl/cpu
# Its requirements, without what is only for a graphics card, a server or training.
pip install --quiet conformer==0.3.2 diffusers==0.29.0 hydra-core==1.3.2 HyperPyYAML==1.2.3 inflect==7.3.1 \
  librosa==0.10.2 lightning==2.2.4 matplotlib==3.7.5 modelscope==1.20.0 networkx==3.1 numpy==1.26.4 \
  omegaconf==2.3.0 onnx==1.16.0 onnxruntime==1.18.0 protobuf==4.25 pyarrow==18.1.0 \
  pydantic==2.7.0 rich==13.7.1 soundfile==0.12.1 transformers==4.51.3 x-transformers==2.11.24 wetext==0.0.4 \
  wget==3.2 gdown==5.1.0 huggingface_hub
# Whisper's own package and pyworld are built with setuptools' pkg_resources, which new setuptools has dropped.
pip install --quiet "setuptools<70" wheel cython
pip install --quiet --no-build-isolation openai-whisper==20231117 pyworld==0.3.4
# The listener (automation/lib/heard.py).
pip install --quiet faster-whisper

if [ ! -e work/cosyvoice/pretrained_models/Fun-CosyVoice3-0.5B/.fetched ]; then
  python3 -c "from huggingface_hub import snapshot_download; snapshot_download('FunAudioLLM/Fun-CosyVoice3-0.5B-2512', local_dir='work/cosyvoice/pretrained_models/Fun-CosyVoice3-0.5B')"
  touch work/cosyvoice/pretrained_models/Fun-CosyVoice3-0.5B/.fetched
fi

mkdir -p work/voice
ffmpeg -y -hide_banner -loglevel error -i automation/voice/presenter.mp3 -t 12 -ac 1 -ar 24000 work/voice/ref-presenter.wav
ls -la work/voice
