---
name: dailyvolex-reel
description: Everything a DailyVolex news Reel needs, from choosing the story to sending it to the owner - facts, whole story, hook, script, voice, music, pictures, cover, caption, and one check that must be all green. Use it for EVERY Reel, moving or 5 Ws, whenever a Reel is written, made, looked at, remade or sent, and whenever the owner says something about how one looks or sounds.
---

# A DailyVolex Reel, start to finish

The owner, 2026-12-22: "Do we have a skill for all this like a big one", and
"i am fed up of asking you to make everything better each time". So the owner
does not ask twice. Whatever the owner says of a Reel is, the same day:

1. put right in **every** Reel, not that one;
2. turned into a check that a machine makes (`--review`), with its test;
3. written here, in the owner's words, with the date.

**A Reel is sent only when `--review` is green and it has been looked at.**
Nothing is sent "to see what they think": the owner is not the tester.

CLAUDE.md is the law; this is the order of work. Where they differ, CLAUDE.md
is right.

## 1. The story

- New, and about people: people in danger, a wrong put right, a record, money
  or rules that change somebody's day. An Indian city does best on our account
  (Gurugram fire, 7:54 pm India: 1,201 views; the others far below it).
- Two newsrooms at least. Not one side's claim, not party talk from either
  side, not a preview, not publicity, not "sources say".
- No Reel out already on it. No answer to "so what?": no Reel.
- Ask who would send it to whom, and why. Nobody: a lower place, or cards only.

## 2. The facts

- Read every report on it. Write down the five: what happened and how it ended;
  who they are; what is new; why it matters; what comes next.
- **Then the curious questions** ("people are curious", 2026-12-22): every
  question a stranger would ask on hearing it, written down before the script.
  Why was he in prison? How long? Who let him out? Why did they refuse? Each has
  its answer in the script. Nobody knows: the script says so.
- Every “may”, “expected to” or “due to” is searched for by itself, with the name and the thing: it may have
  happened already (shares a man “may have to sell” had been sold seven weeks before, docs/ARCHITECTURE.md 147).
- What is missing is looked up on two newsrooms' own pages and kept:
  `told.mjs --fact "…" --from "url,url"`.
- A "first", "only", "never", "last" is searched for outside its own reports.

## 3. The script (70 to 110 words after the hook; 35 to 48 seconds)

Before writing, load where the session has them: `short-form-video-script`,
`storytelling-and-narrative`, `hook-writer`, `reels-script`. Then:

0. **What kept people, and what lost them** (CLAUDE.md, "What Instagram's numbers say"; `node automation/learnt.mjs --days 3` for the newest): one thing
   happening that can be seen, named plainly, 9 to 11 words. It names where or who (43 in 100 leave, 50 where nobody and nowhere is named: 31 December), and has a turn where it can ("…, and had to turn back"). "this", "an old number", "you will soon see" and "which … can you trust?" lost 7 to 9 in 10.
1. **Five hooks of different kinds** — a surprise, a question, a number, a
   person, a turn. Keep the one a stranger must hear the end of. 11 words or
   fewer, true, not the headline.
2. **First sentence takes it further**, and the story runs on from there as a
   person tells it: who, which, because, so, until. Three to five sentences after
   the hook, none over 32 words, one short one at most. Read it aloud: if every
   line ends with a bump, join two.
   Listed: "He was a Chinese soldier. After prison he stayed. He married a local
   woman." Told: "He was a Chinese soldier called Wang Qi, and when he came out
   of prison he stayed, and married a local woman."
3. **A turn before the middle** ("but", "then", "now").
4. **The news and why it matters** are each a sentence of their own
   (`--news N --matters N`).
5. **The end is the strongest fact or what comes next**, and answers the hook.
6. **Who would send this, and to whom?** Being sent on is what brings people who
   do not follow us (the owner, 2026-12-24: "what we need to do in each reel to
   get more reach"). Name them before writing: a parent, a commuter, a cricket
   friend. If there is nobody, choose another story, or find what in this one
   somebody would want a friend to know. A drawing of our own beats another
   newsroom's photograph wherever it tells the same thing: Instagram counts
   what an account made itself.
6. Letters nobody knows are explained or left out. Still true tomorrow.
7. It works with the sound off: the captions alone tell it.
8. Said aloud once. Ask "so what?". Then set it:

```
node automation/told.mjs --edition E --post P --hook "…" --say "…" --news N --matters N --cover "…" --ask "…" --send "someone …"
```

Easy on the voice: short common words; a name that is hard to say goes once; no
sentence that begins with a word the last one ended on.

## 4. The voice and the sound (made on the builder)

- `presenter-whole-feel`, the voice of our most watched Reel. Changed only when
  another is watched more.
- The speed of our most watched Reel: 4.65 syllables a second inside a sentence,
  171 words a minute with the rests (`matchedPace` does it). A third of a second
  between sentences, half where the story turns.
- The voice begins after the opening sound and ends before the closing one.
- Our own news music, under the voice. The owner: "Music ours is good".
- The builder listens to each sentence, then to the **finished film**
  (`automation/lib/ear.py`), and says a bad one again by itself.

## 5. The pictures

- Every one of **this** news. Not AI, stock, staged, logo, sign, screenshot,
  newscast frame, watermark, advert, rally, collage, mugshot, landmark, map of
  somewhere, too dark to see, a thin strip, or an old file picture. Four at least; none twice in two posts.
- Judge them on the frame sheet, **whole** on `moving-pictures.jpg` beside the film (a mark hides along an edge), **and** by the page each came from.
  Then look at the **close-up** of each, small, as a phone shows it, with the words over it: at the Bengal mine a guard in the fog, cut
  close beside a tree, looked like somebody hanged, under "36 families were given a body" (2026-12-27). The whole photograph was fine.
  And whoever is on screen as the voice says who told nobody anything is taken for the one who did not: drop him, or put him elsewhere (`--at`).
- A story told whole needs eight or more shots. Not enough photographs: name
  pages of the news, or older ones of the same people (shown as FILE):
  `scenes.mjs --edition E --post P --pages "now:https://…,https://…"`.
  `now:` is for photographs put up this week: an older one on such a page is passed over. A find of the spring, told in a
  round-up of the year, is named without it (the red eel of Assam, 2026-12-31). `feedback.mjs --waiting` says why a Reel could not be made.
  An encyclopaedia's page gives only the picture it leads with (the rest are a lucky dip: a museum's vase, a war
  memorial, a hospital in another country); `gallery:` before it asks for more. Where a search has brought in
  pictures of something else, `--only "part,part"` names the ones of this news.
  Those of the place itself, in its own language, first; not a small site that rewrites the wires, whose pictures
  are made or from a library.
- **Before telling a story for a Reel, ask what a camera could have seen of it.** (`from-story.mjs` asks: `camera`, or `cards`.) A software accident, talks, a ruling
  about nobody known: the papers have logos and stock art. Then it is **cards, no Reel**, however useful it is. (From 24 to 28 December such
  a one was drawn from end to end; 77 in 100 left within three seconds, and `scenes.mjs --plate` now refuses it.) A 5 Ws needs a picture of the news
  as well. Two were told, made and thrown away on 2026-12-24 (an AI's virtual wedding; a school bus whose only
  photograph was of hurt children).
- **Somebody named that no picture is of**: a drawing on that sentence with `"stay": true`, so that nobody else's face is
  up as their name is said (Kishan's, under Karanbir Singh's, 2026-12-24).
- **Where and when, always**: `scenes.mjs --where "Kuwait City · Wednesday"`, a place the story names and a day as it is
  said. It stands on the first picture after the opening line, and is left off unless that is the one the Reel opens on or the
  one it was named for: `--where "Gurez · December 31|part of its address"`, only of a photograph known to be of that place.
- **A picture older than the news on a page of the news**: `scenes.mjs --old "part"`. A forecast: `--old all`, always,
  since what is due has not happened yet. FILE is then on the opening and the cover as well.
- **Then draw what no photograph shows**, two or three a Reel, each on the word
  it is about: `--set '[{"say":2,"word":"prison","kind":"number","big":"6 years",
  "small":"in prison","icon":"landmark"}]'`. Kinds: `years` (a life in dates),
  `number`, `people` (325 people as 325 figures), `bars` (a record beside the
  old one), `list` (what a paper opens, each with its icon; things to do in turn are numbered with `"steps": true`), `map` (a state or a country; a town in one with its
  `ll: [latitude, longitude]`; never a disputed border, and no view
  with Jammu and Kashmir in it). `--look work/scene` draws them first: look.
- **Nobody is on screen as the voice says what an animal or a thing is** (28 December 2026, seen before it was sent): "It is an early
  baleen whale … and its name is Wally" was said over the student who had cleaned the skull. Read each caption and its picture as one
  sentence, "this is …": where that would be an insult, or a joke at somebody, put the thing itself there (`--at`).
- **Someone being tested, treated or searched is never on screen as the voice says who was ill or guilty**
  (Kenya, 2026-12-23: a man having his temperature taken, under "a traveller who had caught it"). Put a map or a
  figure on that sentence.
- **Nobody is shown under words that are not about them.** A lawyer in the photograph
  while the voice says who was convicted is a libel. Find the caption; name the one it
  is of (`scenes.mjs --who "part of its address|Name|who they are"`: shown only as
  the name is said, held on them), or drop it. Several people close together and a
  caption that says only "centre": drop it. A face is never how we tell who it is.
- Bad: `motion.mjs --drop --edition E --post P --picture N`, highest first.
- The opening one is looked at as the cover is: who is in it, under those words. Choose it with
  `scenes.mjs --open "part of its address"`; `--only "part,part"` uses those looked at and no others.
  `--at "part|sentence|word"` sets a photograph on the words it belongs to. `--hold "part|0.25"` says how far
  across it the subject stands, when a shot drifts off it: no second with the subject out of the frame. A
  newsroom's name on a microphone or a wall is `motion.mjs --drop`.
  Somebody in a good picture who is not to be seen (a child's face): `--crop "part|left,top,width,height"` with
  `--only`, 0 to 1, shows only that part, on the cover and the last page too. Never to take a mark off.
  For a death: that person, alone, looking as people knew them; no former partner, no party's stage.

**The owner sends a video of a news event.** Find out what it shows (place, day,
who; two newsrooms; search in Hindi too when it is India), listen to what is
said in it, then `node automation/from-video.mjs --file <video> --story
<story.json> --shots "10-16,17-21,…"` (`--try` first). Look at frames of it for
the best moments: steady, bright enough, nothing across the picture. Commit and
push `data/`; the builder makes the Reel. A protest is told from where the
protesters stand; what they say happened stays "they say", with the police's or
the government's answer, or that none is reported.

**Too few are free to go by themselves** (`auto.mjs --next`). Look for finds, records, launches, art and wildlife of the
last two or three days in the newsrooms (WebSearch, extended), and write them in one file for
`node automation/from-story.mjs --stories <file.json>` (`--try` first; the shape is in `lib/handmade.mjs`). Two newsrooms
each, with their pages; a figure they differ on is left out; nothing told that is only known and in no report. The Reel
is made after the push, and looked at and passed like any other.

## 6. The one check

Once in a session: `automation/ear-setup.sh` (a minute, free). Then:

```
node automation/motion.mjs --review --edition E [--reels a,b]
```

It listens to the finished film, makes a sheet of its frames, lists where each
picture is from, prints the script with its news and why it matters, sets it
beside the last Reel posted, and shows 🔴 for whatever stands in the way:

| 🔴 | What to do |
|---|---|
| the voice begins under the opening sound, the ending or a line is not clear | made again (it is, after the next push); twice the same: write that line in other words |
| a hole after a word | made again |
| a line is in a rush | shorten the line, or make it again |
| read like a list | join its sentences; section 3, point 2 |
| not told whole | section 3, point 4 |
| told again since | wait for the new film |
| better in fewer than five points | more pictures, a shorter hook, a better question; or leave it out |

Then, with your own eyes, every frame: a hook that can be read in two seconds,
no head cut off, no caption over a face, no blank moment, numbers right, the
cover right. Then the last question: **would a stranger who has never heard of
this know what happened, who they are, why now, and why it matters?**

All green: `node automation/motion.mjs --checked --edition E --reels a,b`,
commit, push, and send it to the owner with one line on what is better in it.
Add `--alone` when nobody in it dies, is hurt, accused, arrested or charged and it is not
politics, war or faith: it may then go out by itself at an hour of the owner's auto-post.

## 7. What the owner has said, and what now stops it

| Said | Stopped by |
|---|---|
| "we dont have a hook so people wont watch the video" | a telling without a hook is refused |
| "we need the story to be complete … what is the relevance" | `--news`, `--matters`; `--checked` refuses the rest |
| "doesn't leave enough time", "natural pauses" | rests between sentences; none in a rush |
| "a bit faster", "match it with the speed of the highest liked video" | `matchedPace` |
| "try to get more pictures", "or be creative" | ten photographs, and our own drawn ones |
| "103 is said ten three" | figures are put into words before they are said |
| "why was he in prison … you need to narrate everything … people are curious" | the curious questions, section 2; up to 110 words |
| "its like a child reading each sentence and full stop" | `whyChoppy`: joined sentences; a rest only where the story turns |
| "the ending and starting is bad" | the finished film is listened to |
| "the spy area is bad" | cut only in a real pause; a hole in a word is found |
| "the pictures should be part of the news" | section 5, and the page of each is shown |
| "we dont want the same image for 2 posts" | refused |
| "every reel should be better than the old reel in 5 points" | `better.mjs`; `--checked` refuses the rest |
| "always make new reels", "dont remake old posted reels" | `reelOut` |
| "why are you following uk time" | India first, always |

A new line goes here the day the owner says it, with the check that stops it.

## 8. Learning from what was watched

On Sundays, or when the owner sends a screen of numbers: views, average watch
time, sends and follows of each Reel, beside its hook, voice, story and hour.
Do more of what the best three share; one change tried at a time.

## Never

Post, approve or start a publish run; ask for a key; name a newsroom; say how
the channel is made; spend money; name a child; hint at what nobody has shown.
