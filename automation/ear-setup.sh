#!/usr/bin/env bash
# The last listener (automation/lib/ear.py): Parakeet, free, fetched once and
# kept with the voice (work/voice, the workflow's cache). About half a gigabyte.
#
#   automation/ear-setup.sh [folder]      (then DV_EAR="python3 automation/lib/ear.py <folder>")
#
# Never in the way: a Reel is made without it where it cannot be had, and is
# then listened to when it is looked at (motion.mjs --listen).
set -euo pipefail
TO="${1:-work/voice/ear}"
NAME=sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8
mkdir -p "$TO"
# Beside the system's Python where that takes no packages (motion.mjs looks for it there).
if ! python3 -c 'import sherpa_onnx, numpy' 2>/dev/null && ! python3 -m pip install --quiet sherpa-onnx numpy 2>/dev/null && [ ! -x "$TO/py/bin/python" ]; then
  python3 -m venv "$TO/py" && "$TO/py/bin/python" -m pip install --quiet sherpa-onnx numpy
fi
if [ ! -s "$TO/tokens.txt" ] || [ ! -s "$TO/encoder.int8.onnx" ]; then
  mkdir -p "$TO" work/ear-new
  curl -fsSL --retry 3 -o work/ear-new/ear.tar.bz2 "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$NAME.tar.bz2"
  tar xjf work/ear-new/ear.tar.bz2 -C work/ear-new
  mv work/ear-new/$NAME/*.onnx work/ear-new/$NAME/tokens.txt "$TO/"
  rm -rf work/ear-new
fi
ls -la "$TO"
