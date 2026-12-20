"""A story read whole is cut back into its sentences at its pauses
(automation/lib/chatterbox_say.py). Run by automation/test.mjs.

    python3 automation/test_chatterbox_split.py   → "ok" or what went wrong
"""
import sys, numpy as np
sys.path.insert(0, "automation/lib")
import chatterbox_say as cb
rate = 24000
rng = np.random.default_rng(1)
def speech(sec):  # words of 0.3 s with 0.08 s gaps
    out = []
    t = 0
    while t < sec:
        out.append(rng.normal(0, 0.2, int(0.3 * rate))); out.append(np.zeros(int(0.08 * rate))); t += 0.38
    return np.concatenate(out)
a, b, c = speech(3.0), speech(1.6), speech(4.2)
gap = np.zeros(int(0.42 * rate))
x = np.concatenate([a, gap, b, gap, c]).astype(np.float32)
cuts = cb.cuts_at_pauses(x, rate, [30, 16, 42])
want = [len(a) + len(gap) // 2, len(a) + len(gap) + len(b) + len(gap) // 2]
ok = len(cuts) == 2 and all(abs(c_ - w) < 0.25 * rate for c_, w in zip(cuts, want))
print("ok" if ok else f"bad {cuts} {want}")
print(cb.chunks_of(["a " * 40, "b " * 40, "c " * 10]), cb.reel_of("work/motion/2026-12-20-world-6-p2.wav"), cb.reel_of("work/motion/sign-off.wav"))
