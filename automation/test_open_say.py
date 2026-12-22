"""The voice's runs: said until heard whole, cut where the sentences were heard to meet (lib/open_say.py)."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))
from open_say import RATE, best_take, cuts_as_heard, levelled, well_said, words_of  # noqa: E402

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
quiet = levelled(x * 0.2)
check("a quiet run is brought up to the level of the rest", 0.07 < float(np.sqrt(np.mean(quiet[np.abs(quiet) > 0.02] ** 2))) < 0.1)
check("a hyphened name is two words, as it is said", words_of("Fraser-McGurk\u2019s 32") == ["fraser", "mcgurks", "32"])
