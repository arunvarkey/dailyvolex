"""The voice's runs: said until heard whole, cut where the sentences were heard to meet (lib/open_say.py)."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))
from open_say import RATE, best_take, chosen_take, cut_well, cuts_as_heard, edges_heard, levelled, movement, stray, trimmed, well_said, words_of  # noqa: E402

TEXTS = ["He needed only 32 balls.", "Jake Fraser-McGurk did it in Sydney.", "The old record was shared."]


def spoken(words, gap=0.25, each=0.3, quiet=0.0):
    """A sound for each word, a pause where a sentence ends, and what a listener would write of it."""
    x, heard, t = [], [], 0.0
    for w in words:
        n = int(each * RATE)
        x.append(0.3 * np.sin(np.arange(n) * 0.3)); heard.append([w, t, t + each]); t += each
        if w.endswith("."):
            x.append(np.zeros(int(gap * RATE)) + quiet); t += gap
    return np.concatenate(x).astype(np.float32), heard


def check(name, ok):
    print(("PASS  " if ok else "FAIL  ") + name)
    if not ok:
        sys.exit(1)


whole = " ".join(TEXTS)
x, heard = spoken(whole.split())
check("all of it heard is 1, a number heard in figures and a name spelt another way still count",
      well_said("Nearly thirteen thousand people fled, says Mahamid.", [["Nearly", 0, 1], ["13,000", 1, 2], ["people", 2, 3], ["fled,", 3, 4], ["says", 4, 5], ["Muhamid.", 5, 6]]) == 1.0)
check("a sentence left out, or said twice, is not well said",
      well_said(whole, heard[:11]) < 0.75 and well_said(whole, heard + heard[:8]) < 0.85)
cuts = cuts_as_heard(x, RATE, TEXTS, heard)
ends = [h[2] for h in heard if h[0].endswith(".")][:2]
asked = "They left Niger last week. Who? The Mahamid are a minority."
ax, aheard = spoken(asked.replace("Who?", "Who?.").split())
aheard = [[w.replace("?.", "?"), a, b] for w, a, b in aheard]
check("a one-word question left out is a take to say again; asked, it is cut with a pause each side",
      well_said(asked, aheard) == 1.0 and well_said(asked, [h for h in aheard if h[0] != "Who?"]) <= 0.8
      and len(cuts_as_heard(ax, RATE, ["They left Niger last week.", "Who?", "The Mahamid are a minority."], aheard)) == 2)
check("each sentence is cut in the pause after its own last word", len(cuts) == 2 and all(0 <= c / RATE - e <= 0.26 for c, e in zip(cuts, ends)))
check("a sentence not heard at all gives no cuts to trust", cuts_as_heard(x, RATE, TEXTS, heard[:5]) is None)
said = []


def say(text, take):
    said.append(take)
    return spoken(text.split()[: 4 if take == 0 else None])[0] if take < 2 else spoken(text.split())[0]


ears = iter([heard[:4], heard, heard])
_, got, score = best_take(say, lambda y: next(ears), whole)
check("a take with words missing is said again, and the first heard whole is kept", said == [0, 1] and score == 1.0 and got is heard)
reads = iter([(heard[:4], 9), (heard, 1), (heard, 5), (heard, 3)])
kept = {}


def ear_of(y):
    h, good_ = next(reads)
    kept[len(kept)] = good_
    return h


order = iter([1, 5, 3])          # the judge's word on the three heard whole
picked = chosen_take(lambda t, k: x + 1e-4 * k, ear_of, whole, takes=4, judge=lambda y: next(order))
check("our studio reads a passage four times and keeps the best of those heard whole, never one with words missing",
      len(kept) == 4 and picked[1] is heard and abs(float(picked[0][0] - trimmed(x + 2e-4, RATE)[0])) < 1e-6)
sweep = lambda depth: (0.3 * np.sin(2 * np.pi * np.cumsum(120 * 2 ** (depth * np.sin(np.arange(2 * RATE) / RATE * 6) / 12)) / RATE)).astype(np.float32)
check("a voice whose pitch moves is told from a flat one", movement(sweep(6), RATE) > 3 > 1 > movement(sweep(0.5), RATE))
quiet = levelled(x * 0.2)
check("a quiet run is brought up to the level of the rest", 0.07 < float(np.sqrt(np.mean(quiet[np.abs(quiet) > 0.02] ** 2))) < 0.1)
check("a hyphened name is two words, as it is said", words_of("Fraser-McGurk\u2019s 32") == ["fraser", "mcgurks", "32"])

# "...a suspected sp|y. After prison": the stop inside "spy" is silence too, and the listener put its end too early.
tone = lambda s: 0.3 * np.sin(np.arange(int(s * RATE)) * 0.3)
rest = lambda s: np.zeros(int(s * RATE))
spy = np.concatenate([tone(0.9), rest(0.09), tone(0.4), rest(0.45), tone(1.0)]).astype(np.float32)   # a suspected sp-y. After prison
late = [["suspected", 0.0, 0.7], ["spy.", 0.7, 0.93], ["After", 1.0, 1.5], ["prison.", 1.9, 2.8]]
cut = cuts_as_heard(spy, RATE, ["Suspected spy.", "After prison."], late)
check("a sentence is cut in the pause after it, not at the stop inside its last word", len(cut) == 1 and 1.4 < cut[0] / RATE < 1.83)
check("a piece that has lost its last word is known by its ends", edges_heard("As a suspected spy.", [["As", 0, 1], ["a", 1, 2], ["suspected", 2, 3], ["spy.", 3, 4]])
      and not edges_heard("As a suspected spy.", [["As", 0, 1], ["a", 1, 2], ["suspected", 2, 3], ["spa", 3, 4]]) and edges_heard("He was held in 1963.", [["He", 0, 1], ["1963.", 1, 2]]))
two = np.concatenate([tone(1.0), rest(0.3), tone(0.6), rest(0.5), tone(1.0)]).astype(np.float32)      # "One two. | Now, | three four." — the longer rest is inside
says = lambda y: [["One", 0, 1], ["two.", 1, 2]] if len(y) < 1.2 * RATE and abs(len(y) / RATE - 1.0) < 0.15 else [["Now,", 0, 1], ["three", 1, 2], ["four.", 2, 3]] if len(y) > 1.9 * RATE and len(y) < 2.3 * RATE else [["two", 0, 1], ["Now", 1, 2]]
scrap = np.concatenate([tone(0.22), rest(0.45), tone(1.5)]).astype(np.float32)      # "y / After prison he stayed"
check("the tail of a word left at the head of the next sentence is known; a short word with a stop, and a sentence that flows, are not",
      stray(scrap, RATE, "After prison he stayed.") and not stray(scrap, RATE, "No, he stayed.")
      and not stray(np.concatenate([tone(0.22), rest(0.08), tone(1.5)]).astype(np.float32), RATE, "He stayed there."))
best = cut_well(two, RATE, ["One two.", "Now, three four."], [["One", 0, 0.5], ["two.", 0.5, 1.0], ["Now,", 1.3, 1.9], ["three", 2.4, 2.9], ["four.", 2.9, 3.4]], says)
check("each piece is listened to, and the cut moved where one has the other's words", len(best) == 1 and 1.0 < best[0] / RATE < 1.3)

from ear import with_ending  # noqa: E402
heard_all = [["by", 25.28], ["25", 25.44], ["runs.", 26.24]]
check("a goodbye the last listener left out of the whole film, heard by itself, is put back, and nothing is heard twice",
      with_ending(heard_all, [["runs.", 1.32], ["Follow", 2.68], ["us", 3.16]], 25.0) == heard_all + [["Follow", 27.68], ["us", 28.16]]
      and with_ending([["more.", 29.6]], [["for", 4.4], ["more.", 4.64]], 25.0) == [["more.", 29.6]])

from open_say import TONES, tone_of  # noqa: E402
check("a Reel is told softer for sad news and brighter for good news, as the owner chose by ear, and the rest as before",
      tone_of({"tone": "soft"}) == "soft" and tone_of({"tone": "bright"}) == "bright" and tone_of({"tone": "loud"}) is None and tone_of({}) is None
      and TONES["soft"][0] < 0.55 < TONES["bright"][0])
