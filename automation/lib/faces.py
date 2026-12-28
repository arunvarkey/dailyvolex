"""Where the faces in a photograph are, so that a shot keeps to them.

    python faces.py a.jpg b.jpg  ->  one line of JSON: [[{"x", "y", "w", "h", "score"}, ...], ...]

x and y are the middle of the face, w and h its size, all 0 to 1 of the picture; near is 1 for one seen only at the second
look. Only where a face is: never whose.
The model is automation/models/face_detection_full_range.tflite (MediaPipe, Apache 2.0); it takes a picture of 192 by
192, and gives 48 by 48 places, each with a box and how sure it is. Needs ai-edge-litert, numpy and Pillow; without
them nothing is printed, and the film is framed as it was before (automation/motion.mjs, facesIn).
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageOps

try:
    from ai_edge_litert.interpreter import Interpreter
except ImportError:
    from tflite_runtime.interpreter import Interpreter

SIDE, CELLS, SURE, SAME = 192, 48, 0.6, 0.3
PART_W, PART_H, SURE_NEAR = 0.5, 0.6, 0.6
PARTS = [(x, y) for y in (0, 0.4) for x in (0, 0.25, 0.5)]
MODEL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "models", "face_detection_full_range.tflite")


def overlap(a, b):
    ax, ay, bx, by = a["x"] - a["w"] / 2, a["y"] - a["h"] / 2, b["x"] - b["w"] / 2, b["y"] - b["h"] / 2
    w = min(ax + a["w"], bx + b["w"]) - max(ax, bx)
    h = min(ay + a["h"], by + b["h"]) - max(ay, by)
    if w <= 0 or h <= 0:
        return 0.0
    both = w * h
    return both / (a["w"] * a["h"] + b["w"] * b["h"] - both)


def main(files):
    net = Interpreter(model_path=MODEL)
    net.allocate_tensors()
    takes, gives = net.get_input_details()[0]["index"], net.get_output_details()
    boxes_at = next(o["index"] for o in gives if o["shape"][-1] == 16)
    sure_at = next(o["index"] for o in gives if o["shape"][-1] == 1)
    middle = (np.stack(np.meshgrid(np.arange(CELLS), np.arange(CELLS)), -1).reshape(-1, 2) + 0.5) / CELLS

    def look(im, least):
        k = SIDE / max(im.size)
        wide, high = max(1, round(im.width * k)), max(1, round(im.height * k))
        left, top = (SIDE - wide) // 2, (SIDE - high) // 2
        page = Image.new("RGB", (SIDE, SIDE))
        page.paste(im.resize((wide, high), Image.BILINEAR), (left, top))
        net.set_tensor(takes, (np.asarray(page, np.float32) / 127.5 - 1)[None])
        net.invoke()
        raw = net.get_tensor(boxes_at)[0][:, :4] / SIDE
        sure = 1 / (1 + np.exp(-np.clip(net.get_tensor(sure_at)[0][:, 0], -80, 80)))
        for i in np.argsort(-sure):
            if sure[i] < least:
                break
            x, y = (raw[i, :2] + middle[i]) * SIDE
            f = {"x": (x - left) / wide, "y": (y - top) / high, "w": raw[i, 2] * SIDE / wide, "h": raw[i, 3] * SIDE / high, "score": sure[i]}
            if f["w"] > 0 and f["h"] > 0:
                yield f

    out = []
    for name in files:
        found = []
        try:
            im = ImageOps.exif_transpose(Image.open(name)).convert("RGB")
            for f in look(im, SURE):
                if all(overlap(f, g) < SAME for g in found):
                    found.append(f)
            # None in the whole of it, made as small as the finder needs: a second look, nearer, at six parts of it. Marcus Rashford
            # before a full stand was nobody (2026-12-28).
            if not found:
                seen = []
                for px, py in PARTS:
                    box = (int(px * im.width), int(py * im.height), int((px + PART_W) * im.width), int((py + PART_H) * im.height))
                    for f in look(im.crop(box), SURE_NEAR):
                        seen.append({"x": px + f["x"] * PART_W, "y": py + f["y"] * PART_H, "w": f["w"] * PART_W, "h": f["h"] * PART_H, "score": f["score"], "near": 1})
                for f in sorted(seen, key=lambda f: -f["score"]):
                    if all(overlap(f, g) < SAME for g in found):
                        found.append(f)
        except Exception as e:  # one picture that will not open is one without a face
            print(f"{name}: {e}", file=sys.stderr)
        out.append([{a: round(float(v), 3) for a, v in f.items()} for f in found])
    print(json.dumps(out))


main(sys.argv[1:])
