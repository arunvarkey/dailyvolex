"""Say a Reel's lines in another open voice, for a trial beside the one in use.

The owner, 2026-12-21, of VoiceStudio (debpalash/VoiceStudio, an app that
runs many open voices): "Go ahead try them make one video with it". The app
is not taken — its own voice, OmniVoice, may not be used by a channel that
earns money — but two of the voices it carries may be, and are tried here:

    cosyvoice3   Fun-CosyVoice3-0.5B (FunAudioLLM/CosyVoice, Apache-2.0)
    …-whole-studio   the same voice, or the Indian presenter's (indian-…), each passage read four times and the best kept
    …-whole-turbo    Chatterbox Turbo (MIT), the same way
    presenter-whole-feel   Chatterbox (Resemble AI, MIT): the voice in use since the evening
                 of 2026-12-22, and from 20 to 21 December before it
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
import inspect
import json
import os
import re
import sys
import tempfile
from difflib import SequenceMatcher

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from chatterbox_say import chunks_of, cuts_at_pauses, reel_of, trimmed, write  # noqa: E402

RATE = 24000

# Each run of a Reel is short, and is listened to before it is kept. Read
# seventy words at a time the voice left whole phrases out: of the eight Reels
# of 2026-12-22 at midday a listener heard under four-fifths of the words of
# five, and under half of two; and a second take of the whole was no better.
# Slower than the model's own pace: the owner, 2026-12-22, of the voice, that it
# "doesn't leave enough time" and needs "better speech pacing, natural pauses".
# It ran at 170 to 198 words a minute with its pauses; a presenter is near 150.
# And at the model's own pace since the evening of that day, "i want the person
# speaking to be a bit faster": the rests between sentences stay as they were.
SPEED = float(os.environ.get("DV_SPEED", "1.0"))
RUN_WORDS = 46           # half a story: long enough to flow, short enough to be said whole (36 until the telling ran on, 2026-12-22)
TAKES, GOOD = 4, 0.93
COUNTING = set("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
               "seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand lakh "
               "crore million billion point percent and th st nd rd".split())


def plain(word):
    return re.sub(r"[^a-z0-9]", "", str(word).lower())


def words_of(text):
    return [w for w in (plain(x) for x in re.split(r"[\s\-\u2013\u2014]+", text)) if w]


def same(a, b):
    """One word heard as another spelling of it: a name is seldom written as it is printed."""
    return a == b or (min(len(a), len(b)) > 3 and SequenceMatcher(None, a, b).ratio() >= 0.7)


def matched(said, heard):
    """Which heard word each said word is, in order (the longest run in common), or None."""
    n, m = len(said), len(heard)
    d = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            d[i][j] = d[i + 1][j + 1] + 1 if same(said[i], heard[j]) else max(d[i + 1][j], d[i][j + 1])
    out, i, j = [None] * n, 0, 0
    while i < n and j < m:
        if same(said[i], heard[j]) and d[i][j] == d[i + 1][j + 1] + 1:
            out[i] = j; i += 1; j += 1
        elif d[i + 1][j] >= d[i][j + 1]:
            i += 1
        else:
            j += 1
    return out


def well_said(text, heard):
    """How much of `text` was heard, less what was said that is not in it: 1 is all of it and nothing else.
    Numbers are left out: said "thirteen thousand", they are heard "13,000"."""
    counts = lambda ws: [w for w in ws if not w.isdigit() and w not in COUNTING]
    said, got = counts(words_of(text)), counts([w for h in heard for w in words_of(h[0])])
    if not said:
        return 1.0
    hits = sum(x is not None for x in matched(said, got))
    # A question asked in one word is not lost among the rest: "Who?" left out is a take to say again.
    asks = [counts(words_of(q)) for q in re.findall(r"(?:^|(?<=[.?!])\s+)((?:\S+\s){0,3}\S+\?)", text)]
    if any(q and len(q) <= 4 and not all(any(same(w, g) for g in got) for w in q) for q in asks):
        return min(0.8, hits / len(said))
    return hits / len(said) - 0.5 * max(0, len(got) - len(said)) / len(said)


def cuts_as_heard(x, rate, texts, heard):
    """Where each sentence after the first begins: in the pause between the last word heard of the one before and
    its own first (pauses_near). None where a sentence was not heard at all."""
    flat, at = [], []
    for h in heard:
        for w in words_of(h[0]):
            flat.append(w); at.append((h[1], h[2]))
    said = [words_of(t) for t in texts]
    hit = matched([w for ws in said for w in ws], flat)
    ends, i = [], 0
    for ws in said:
        got = [j for j in hit[i:i + len(ws)] if j is not None]
        if not got:
            return None
        ends.append((at[got[0]][0], at[got[-1]][1])); i += len(ws)
    cuts = [pauses_near(x, rate, end, start)[0] for (_, end), (start, _) in zip(ends[:-1], ends[1:])]
    return cuts if all(a < b for a, b in zip(cuts, cuts[1:])) else None


def pauses_near(x, rate, end, start):
    """The pauses where one sentence may end and the next begin, the likeliest first.

    The listener's times are a guess to a quarter of a second or more. "...as a suspected spy. After prison..." was
    cut at the quietest hundredth between them, which was the stop inside "spy": it said "sp", then half a second
    later "y after prison" (the owner, 2026-12-22: "the spy area is bad"). A pause between sentences is long and the
    stop inside a word is short, so the longest quiet near there is taken, not the quietest point."""
    frame = int(0.01 * rate)
    lo, hi = max(0, int((min(end, start) - 0.2) * rate)), min(len(x), int((max(end, start) + 0.7) * rate))
    n = max(1, (hi - lo) // frame)
    level = np.array([float(np.sqrt(np.mean(x[lo + i * frame: lo + (i + 1) * frame] ** 2) + 1e-12)) for i in range(n)])
    loud = float(np.sqrt(np.mean(x[np.abs(x) > 0.02] ** 2))) if (np.abs(x) > 0.02).any() else 1.0
    runs, run = [], None
    for i, quiet in enumerate(list(level < 0.09 * loud) + [False]):
        if quiet and run is None:
            run = i
        elif not quiet and run is not None:
            runs.append((run, i)); run = None
    mid = (end + start) / 2
    # A tenth of a second is no pause between sentences; of the rest the longest, the nearer where they are alike.
    real = [(a, b) for a, b in runs if b - a >= 10]
    real.sort(key=lambda r: -(r[1] - r[0]) * 0.01 + 0.3 * abs((lo + (r[0] + r[1]) / 2 * frame) / rate - mid))
    return [lo + (a + b) // 2 * frame for a, b in real] or [lo + int(np.argmin(level)) * frame + frame // 2]


def edges_heard(text, heard):
    """Whether a sentence cut out by itself still begins and ends on its own words."""
    said, got = words_of(text), [w for h in heard for w in words_of(h[0])]
    if not said or not got:
        return False
    figure = lambda w: w.isdigit() or w in COUNTING
    first = figure(said[0]) or any(same(said[0], g) for g in got[:2])
    return first and (figure(said[-1]) or same(said[-1], got[-1]) or (len(got) > 1 and said[-1] == got[-2] + got[-1]))


def stray(x, rate, text=""):
    """Whether a sentence cut out begins with the tail of the word before: a scrap of sound, then a wait — the "y" of
    "spy" at the head of "After prison he stayed". A short first word with a stop printed after it is no scrap."""
    if re.match(r"\S+[,.;:?!\u2013\u2014]", text):
        return False
    frame = int(0.01 * rate)
    n = min(len(x), int(1.2 * rate)) // frame
    if n < 40:
        return False
    level = np.sqrt((x[:n * frame].reshape(n, frame) ** 2).mean(1) + 1e-12)
    loud = level > 0.09 * float(np.sqrt(np.mean(x[np.abs(x) > 0.02] ** 2))) if (np.abs(x) > 0.02).any() else np.zeros(n, bool)
    on = np.flatnonzero(loud)
    if not len(on):
        return False
    end = on[0]
    while end < n and loud[end:end + 3].any():
        end += 1
    rest = np.flatnonzero(loud[end:])
    return end - on[0] <= 30 and len(rest) > 0 and rest[0] >= 22


def cut_well(x, rate, texts, heard, listen):
    """Cut into its sentences, each listened to by itself; where one has lost its first or last word, the other pauses near are tried."""
    cuts = cuts_as_heard(x, rate, texts, heard)
    if cuts is None:
        return None
    piece = lambda cs, k: trimmed(x[([0] + cs)[k]:(cs + [len(x)])[k]], rate)
    whole = lambda cs, k: not stray(piece(cs, k), rate, texts[k]) and edges_heard(texts[k], listen(piece(cs, k)))
    for k in range(len(cuts)):
        if whole(cuts, k) and whole(cuts, k + 1):
            continue
        at = cuts[k] / rate
        for other in pauses_near(x, rate, at - 0.25, at + 0.25)[:4]:
            tried = cuts[:k] + [other] + cuts[k + 1:]
            if other != cuts[k] and all(a < b for a, b in zip(tried, tried[1:])) and whole(tried, k) and whole(tried, k + 1):
                cuts = tried
                break
    return cuts


def levelled(x, target=0.085):
    """Every run as loud as the next: its speech, not its silences, brought to one level."""
    loud = np.abs(x) > 0.02
    rms = float(np.sqrt(np.mean(x[loud] ** 2))) if loud.any() else 0.0
    return np.clip(x * min(2.5, max(0.4, target / rms)), -0.99, 0.99).astype(np.float32) if rms else x


def best_take(say, listen, text, takes=TAKES, good=GOOD):
    """Said until it is heard whole, `takes` times at most; the best of them, what was heard of it, and how well."""
    best = None
    for k in range(takes):
        x = trimmed(say(text, k), RATE)
        heard = listen(x)
        score = well_said(text, heard)
        if best is None or score > best[2]:
            best = (x, heard, score)
        if score >= good:
            break
    return best


# How much a voice's pitch moves, in semitones: the narrator whose way of speaking the owner sent and liked, 6.1; ours, 4.5.
LIVELY = 5.8


def movement(x, rate):
    """How far the pitch of what was said moves about its middle, in semitones: a flat reading is near 3."""
    n, hop = int(0.04 * rate), int(0.02 * rate)
    lo, hi, f = int(rate / 320), int(rate / 60), []
    for i in range(0, len(x) - n, hop):
        seg = x[i:i + n]
        if float(np.sqrt(np.mean(seg ** 2))) < 0.012:
            continue
        a = np.fft.irfft(np.abs(np.fft.rfft(seg * np.hanning(n), 4 * n)) ** 2)[:n]
        k = lo + int(np.argmax(a[lo:hi]))
        if a[k] > 0.35 * a[0]:
            f.append(rate / k)
    return float(np.std(12 * np.log2(np.array(f) / np.median(f)))) if len(f) > 10 else 0.0


def longest_rest(x, rate):
    frame = int(0.01 * rate)
    n = len(x) // frame
    level = np.sqrt((x[:n * frame].reshape(n, frame) ** 2).mean(1) + 1e-12)
    run = most = 0
    for quiet in level < 0.06 * np.percentile(level, 95):
        run = run + 1 if quiet else 0
        most = max(most, run)
    return most / 100


def chosen_take(say, listen, text, takes=TAKES, good=GOOD, judge=None):
    """Said `takes` times, and of those heard whole the best read is kept, as a studio does it, not the first that will
    do: the voice alive but not wild, no long hole in it. The owner, 2026-12-22: "if you want you build another eleven labs"."""
    judge = judge or (lambda x: -abs(movement(x, RATE) - LIVELY) - 3 * max(0.0, longest_rest(x, RATE) - 0.75))
    all_ = []
    for k in range(takes):
        x = trimmed(say(text, k), RATE)
        heard = listen(x)
        all_.append((x, heard, well_said(text, heard)))
    top = max(a[2] for a in all_)
    return max((a for a in all_ if a[2] >= min(good, top)), key=lambda a: judge(a[0]))


def load(path, rate=RATE):
    import subprocess
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(rate), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


# The tone a Reel is told in, by its news (motion.mjs, toneFor). The owner, 29 December 2026, after hearing a mine disaster and a chess
# title each told both ways: "Use 2 and 4": the softer for sad news, the brighter for good. How much feeling, and how closely the
# reading keeps to the presenter's own.
TONES = {"soft": (0.35, 0.5), "bright": (0.78, 0.3)}


def tone_of(item):
    """The tone asked for a line, or None for the usual one. Pure."""
    t = (item or {}).get("tone")
    return t if t in TONES else None


def speaker(engine, ref):
    """A function that says one text in the presenter's voice, at RATE; another `take` is another reading."""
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
        pace = {"speed": SPEED} if "speed" in inspect.signature(m.inference_zero_shot).parameters else {}

        def say(text, take=0):
            torch.manual_seed(seed + 101 * take)
            parts = [j["tts_speech"].squeeze().cpu().numpy() for j in m.inference_zero_shot(text, prompt, ref, stream=False, **pace)]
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

        def say(text, take=0):
            torch.manual_seed(seed + 101 * take)
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
                out = f.name
            m.infer(spk_audio_prompt=ref, text=text, output_path=out, lang="EN", verbose=False)
            x = load(out)
            os.unlink(out)
            return x
        return say
    if engine.endswith("-turbo"):
        # Chatterbox Turbo (Resemble AI, MIT), the newer and quicker of the family: on trial, 2026-12-22.
        import torch
        from chatterbox.tts_turbo import ChatterboxTurboTTS
        m = ChatterboxTurboTTS.from_pretrained(device="cpu")
        m.prepare_conditionals(ref)

        def say(text, take=0):
            torch.manual_seed(seed + 101 * take)
            return quicker(resample(m.generate(text).squeeze().cpu().numpy().astype(np.float32), m.sr), SPEED)
        return say
    if "-whole-" in engine:
        # Chatterbox after the presenter: the voice of the Reel most watched on our own account (the Gurugram
        # fire, 21 December: 1,201 views; the owner, 2026-12-22: "the voice should be the one with the highest
        # view … our account"). Said as it was then ("-feel", chatterbox_say.py), and listened to as every voice is now.
        import torch
        from chatterbox.tts import ChatterboxTTS
        torch.manual_seed(seed)
        m = ChatterboxTTS.from_pretrained(device="cpu")
        # "-told": a storyteller's reading, with more rise and fall (motion.mjs, arcOf gives it its slow start).
        ways = {"feel": (0.55, 0.38), "studio": (0.55, 0.38), "told": (0.7, 0.32), **TONES}
        usual = ways.get(engine.split("-")[-1], (0.4, 0.5))

        def say(text, take=0):
            torch.manual_seed(seed + 101 * take)
            # The tone of the Reel being said (main, tone_of): softer for a death, brighter for good news; the usual one for the rest.
            exaggeration, weight = TONES.get(say.tone, usual)
            x = m.generate(text, audio_prompt_path=ref, exaggeration=exaggeration, cfg_weight=weight)
            return quicker(resample(x.squeeze().cpu().numpy().astype(np.float32), m.sr), SPEED)
        say.tone = None
        return say
    sys.exit(f"no such voice: {engine}")


def quicker(x, by):
    """The same reading at another pace, its pitch kept: for a voice that takes no pace of its own."""
    if abs(by - 1) < 0.01:
        return x
    import subprocess
    raw = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-i", "-", "-af", f"atempo={by:.3f}",
                          "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-"], input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def resample(x, rate):
    if rate == RATE:
        return x
    n = int(round(len(x) * RATE / rate))
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


def listener():
    """What a listener hears in a take: [[word, start, end], …]."""
    from faster_whisper import WhisperModel
    ear = WhisperModel("base.en", device="cpu", compute_type="int8")

    def listen(x):
        n = int(round(len(x) * 16000 / RATE))
        y = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)
        return [[w.word.strip(), w.start, w.end] for s in ear.transcribe(y, word_timestamps=True, language="en")[0] for w in (s.words or [])]
    return listen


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
    own = os.path.join(refs, f"ref-{engine.split('-')[0]}.wav")
    say = speaker(engine, own if os.path.exists(own) else os.path.join(refs, "ref-presenter.wav"))
    listen = listener()
    # Our own studio: every passage read several times, and the best kept.
    take = chosen_take if engine.endswith(("-studio", "-turbo")) else best_take
    seconds, reels = {}, {}
    for item in todo:
        key, k = reel_of(item["out"])
        if key is not None:
            reels.setdefault(key, []).append((k, item))
    whole = {id(it) for parts in reels.values() for _, it in parts}
    for key, parts in reels.items():
        parts.sort(key=lambda p: p[0])
        items = [it for _, it in parts]
        say.tone = tone_of(items[0])
        for run in chunks_of([it["text"] for it in items], RUN_WORDS):
            told = [items[i] for i in run]
            x, heard, score = take(say, listen, " ".join(it["text"] for it in told))
            x = levelled(x)
            cuts = cut_well(x, RATE, [it["text"] for it in told], heard, listen) if len(told) > 1 else []
            edges = [0] + (cuts if cuts is not None else cuts_at_pauses(x, RATE, [len(it["text"]) for it in told])) + [len(x)]
            for it, a, b in zip(told, edges[:-1], edges[1:]):
                piece = trimmed(x[a:b], RATE)
                write(it["out"], piece, RATE)
                seconds[it["out"]] = len(piece) / RATE
            print(f"said {key} in {engine}: {len(x) / RATE:.1f}s, {len(told)} sentences, {score:.2f} heard", file=sys.stderr, flush=True)
    for item in todo:
        if id(item) in whole:
            continue
        say.tone = tone_of(item)
        x, _, _ = best_take(say, listen, item["text"])
        x = levelled(x)
        write(item["out"], x, RATE)
        seconds[item["out"]] = len(x) / RATE
        print(f"said {len(x) / RATE:.1f}s in {engine}", file=sys.stderr, flush=True)
    sys.stdout.flush(); sys.stderr.flush()
    os.write(answer, (json.dumps([{"out": it["out"], "seconds": seconds[it["out"]]} for it in todo]) + "\n").encode())
    # And nothing after it: a library's goodbye at exit would be read as the answer.
    os._exit(0)


if __name__ == "__main__":
    main()
