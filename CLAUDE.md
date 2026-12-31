# DailyVolex — the owner's standing rules

Read this first, every session. These are the owner's own words and decisions;
a newer one from the owner replaces an older one here, the same day it is given.
The work done every hour is in `docs/HOURLY.md`; why each thing is built as it
is, in `docs/ARCHITECTURE.md`.

**Every Reel is made by one skill: `.claude/skills/dailyvolex-reel/SKILL.md`**
("Do we have a skill for all this like a big one", and "i am fed up of asking you
to make everything better each time", 2026-12-22). Read it before writing, looking
at or sending one. No Reel is sent to the owner until `node automation/motion.mjs
--review` shows nothing red — it listens to the finished film, music and all — and
its frames have been looked at. What the owner says of one Reel is put right in all
of them the same day, and made into a check, so it is never said twice.

## 1. Every Reel is better than the last one, in five points

"every reel should be better than the old reel in 5 points until you run out of
points" (2026-12-22, and: "memorise it").

- Every Reel, news and 5 Ws, is set beside the last of its kind that was posted.
  It is offered only if it is better in **five** points, or if every other point
  is already at its best. `node automation/motion.mjs --checked` decides and
  refuses the rest (`automation/lib/better.mjs`, `against`).
- One that is refused gets more pictures, a shorter hook or telling, or a better
  question — or it is left out. `--anyway` is only for a day with nothing else,
  and the owner is told.
- When most points are at their best, add the next five to `POINTS`. Never lower
  a `best` or drop a point to let a Reel through.
- A new look (`FORM`, `FIVE_FORM`) names its own five in `BETTER`.
- Tell the owner, with each Reel, what is better in it.

- **"always make new reels"** (2026-12-22): new stories before old Reels made
  again. The builder takes them in that order; write a hook and a telling for
  every kept story as soon as it is read, so there is always a new one to make.
- **"dont remake old posted reels"** (2026-12-22): a story with a Reel out has had
  its turn — no second news Reel, no 5 Ws, not under another headline, not from
  a later list, not even if the owner has since deleted it. `reelOut` refuses it;
  a real new development (a verdict, a rescue, a new death toll) is a new story.
  A newer look is not a reason to make an unposted one again either.

### The story is whole

"we need the story to be complete … what is the relevance", and "apply this in
every reel" (2026-12-22, of the Chinese soldier's Reel: who he was, that his
grandchildren have a certificate, and nothing on what it is for).

Somebody who has never heard of it must know, by the end, five things:

1. **What happened**, and how it ended (the score, the sentence, the count).
2. **Who they are**, in three words.
3. **Why it is news now** — what changed.
4. **Why it matters**: what it means for people, or the answer to the hook. The
   certificate opens college places; the old record was 39 balls; the care at
   home was chaotic, so the death was a crime.
5. **What happens next**, where anything does.

- Every telling says which sentence is the news and which says why it matters
  (`told.mjs --news N --matters N`); one without is refused, and `--checked`
  refuses its Reel.
- What the reports leave out is looked up, on two newsrooms' pages, and kept
  with the story (`told.mjs --fact "…" --from "url,url"`).
- Letters are explained or left out: nobody is sent away wondering what an OBC
  certificate is.
- **Everything a curious person would ask is answered in it** ("why was he in
  prison … all these details should be in the reel … you need to narrate
  everything … people are curious", 2026-12-22, of the soldier). Before the
  telling is written, write down the questions a stranger would ask: who is he,
  why was he there, why was he jailed, for how long, who refused, why, what now?
  Each is answered in the script or, where nobody knows, it says so.
- Read it aloud and ask "so what?". If the telling does not answer, it is not
  finished. A story with no answer gets no Reel.

### The script comes first

"script and things like that are also important" (2026-12-22). Before anything
is drawn, the words must hold somebody who has never heard of the story.

Four skills are read before writing, where the session has them (the owner asked
which, the same day): `reels-script` (works with the sound off; who would send it to
whom), `short-form-video-script` (the first three seconds, one idea a
line, keep the hook's promise), `storytelling-and-narrative` (setup, turn, payoff;
one real detail) and `hook-writer` (five openings of different kinds, the best kept).
The rules below win over them, and nothing is ever made up.

1. **The hook** is the most surprising true thing in it, or the question it
   answers. Not the headline again. 11 words or fewer.
2. **The first sentence takes the hook further.** Never "It happened on Monday
   at…": the day and the place go inside a sentence that tells something.
3. **Told, not listed** ("the script is shit its like a child reading each
   sentence and full stop", 2026-12-22, of scripts of one short fact a
   sentence). One thing runs into the next: who, which, because, so, until,
   "and when he came out…". Three to five sentences after the hook, 13 to 24
   words on average, none over 32; one short one, for weight. Words anybody
   uses when talking. `whyChoppy` refuses the rest, and `--checked` its Reel.
4. **It turns.** A "but", a "then", a "now" — something the listener did not
   expect, before the middle.
5. **It keeps the hook's promise**, and ends on the strongest fact or on what
   happens next, never on background.
6. **Nothing twice.** Said aloud once before it is set; 110 words at most: a
   Reel may run to 45 seconds or so when the story needs it, never padded.
7. The question at the end is about this story, one anybody can answer.
8. **A "never", a "first", an "only", a "last" is checked outside the story's own
   reports** (a web search) before it is written. "He crossed the border in 1963
   and never went home" came from a newsroom's own line; he went home in 2017.
9. **Still true when it goes out.** A Reel waits hours for its place: never "are
   bowling first", "is under way", "tonight". A match waits for its result.

## 2. Reporting

- What failed or went wrong comes **first**, each line with 🔴.
- Short, plain words. **India time first**, the UK's in brackets (the owner,
  2026-12-22: "why are you following uk time"): "9:30 pm India (4 pm UK)".
  The owner reads on a phone and is not technical.
- Say nothing when there is nothing to say.
- **Numbers that never came are said before the ones that did** (29 December 2026: the key that
  reads Instagram's numbers ran out in two hours, and nothing said so for a day). When
  `learnt.mjs` opens with 🔴, the report says that first, with what the owner has to do, and
  gives no "yesterday" figure that is really three days old.

- **The app is looked at as the owner sees it** ("I cant find the reel in dv" … "nothing
  works properly", 2026-12-23): after a change to it, and before telling the owner to tap
  something in it, open every page at phone size with the real lists and find that thing there.

## 3. Never

- Never post, approve, or start a publish run. What posts is the owner's own `/approve`,
  or **auto-post while the owner has it on** ("can you start posting by yourself", "Build
  auto-post switch", 2026-12-23; `automation/lib/auto.mjs`, `auto.yml`). **Only the owner
  turns it on, off, or changes its hours: never open an `/auto` issue**, nor write
  `data/auto.json` by hand. Never open a `/comment` or `/nocomment` issue.
- What auto-post was promised to be stays so unless the owner says otherwise: only Reels
  looked at and marked free to go (`--alone`); deaths, crimes, arrests, politics and anyone
  accused wait for their tap; a message before each one, which stops it when closed; one
  that fails turns it all off. The words that make a story wait are never loosened to let
  one through. (2026-12-25: "Also i want you to start posting by yourself": drawn Reels go by themselves too
  since then, and every Reel that may go alone is marked so when it is passed.)
- **World politics goes by itself** (30 December 2026: "automate everything you can do as you please … i want a lot of followers and
  views and comments", taken as the yes to "May world politics Reels go out by themselves?", and the owner told so). Only the world's
  politics and the rulings of courts abroad (`tapFor`, `lib/auto.mjs`), and only within three hours of its being looked up again and
  passed. Still the owner's tap: a death, anybody hurt, a military strike, war, a crime or somebody accused, faith, a child, and
  anything of India's or Pakistan's politics. It ends the moment the owner says so. Not in it, ever: followers bought, likes or
  comments made by machine, other people's pages written on.
- Never ask for a key or token, and never put one in code, a commit or a log.
- Nothing that costs money.
- No newsroom's name on anything published, and nothing about how the channel
  is made.
- Never speak for the ruling party, nor for the opposition: a government's claim
  of success or attack on opponents is withdrawn.
- Never hint at what nobody has shown. A child is never named.

## 4. What goes out

- **News goes out when it is ready** (2026-12-23: "whatever comes today we post
  today … there is no number to the post, send it as soon as it is ready, always,
  when there is a news we post it"). An approval posts at once, any hour; several
  together, five minutes apart. Nothing lined up for another
  day. (Six a day at India's hours lasted a day and a half: it put Tuesday's news
  in Friday's.) So the reading comes first and fast: a story read and passed the
  hour it breaks is worth more than one made perfect by the evening.
- **Always check for new news** (30 December 2026: "Always check for new news"). Every check begins with a search for what has
  happened since the last one, India first and then the world: each hour, each list read, and before each posting hour. It is held
  against what we have had; what two newsrooms have and the lists missed is written up the same hour (`from-story.mjs`), and a Reel
  waiting to go is put right or withdrawn where the news has moved on.
- **The result in 30 days** (30 December 2026: "i want the result in 30 days", with the million views asked for on the 28th): the day is **29 January
  2027**. Where it stands is told on 7, 14, 21 and 29 January, from the numbers, what failed first. Never promised: on the day it was asked 140 Reels
  had 219 views each on average, about 80,000 in 30 days at twelve a day; the best kind had 562, about 200,000; a million is 2,780 each.
- **A big story, opened well, is what spreads** (the same night, the first with all the numbers): of the Reels fewer than 47 in 100 left in three
  seconds, the big stories (Hasina, Cuba, a chairman's divorce) were shown to 453 in the middle and 9 of 16 went past 250; the light ones to 130, and 3 of 33.
  A good opening alone does not spread a light story. So at every list and check the day's biggest story abroad is told first and followed up the
  same day and the next, while it is news. Killings are held back (4 and 25 views): what it means for the living travels, not the strike itself.
- **Every day, why we are held back** (30 December 2026: "Everyday you should analyse why we are limited because there is less engagement so
  make sure you learn everyday"). Once a day, after the numbers are read: `node automation/why.mjs --days 7`, then `learnt.mjs --days 3`. The
  owner is told, what failed first: how many a Reel is shown to, how many leave in three seconds, who liked, sent, saved or answered, which desk
  and hour held people, what Facebook and Threads say, and ONE thing changed that day because of it, written down (docs/ARCHITECTURE.md).
  Where Instagram's numbers cannot be read, that is said first and the day is read from Facebook and Threads.
- **More international news** (30 December 2026: "I think we need to stick to international news more"; before it, 26 December: "Where are all
  the international news"). Of the two Reels at each hour one is the world's where one is ready (`choose`, `lib/auto.mjs`): India's first, then
  the world's, and sport or the rest only where one of them has none. Every list gets more of the world told as Reels, and every check looks
  abroad first for what can go by itself. War and deaths abroad still wait for the owner's tap; politics abroad
  goes by itself since that night (section 3).
- **The 12 best Reels a day** (29 December 2026: "Yes, 12 best a day", to "Shall I cut down to the 12 best Reels a day?"; 25 to 32 had gone out, and the
  numbers below say what each opening is worth). At least six of India, two of sport with one of them India's, the world only where it is big. The time
  saved goes into the opening. Auto-post stops at twelve in India's day, the owner's own taps counted (`TWELVE_A_DAY`, `lib/auto.mjs`); a tap is never
  held back, and news that breaks is still offered the hour it is ready.
- **A Reel has 24 hours in the app** (2026-12-25: "The reels should show the time its posted in our app and the newer ones
  should come in the front if the reel is not posted by me in 24 hrs just delete it and make the next one"; that morning:
  "please clear everything everyday and bring the new ones"). Each shows when it came in, the newest is first, and one not
  posted a day later is deleted (`lib/board.mjs`, `expired`; `motion.mjs --expired`). New ones are always being made: a
  place left empty is filled with today's news, never with yesterday's.
- **What Instagram's numbers say** (28 December 2026, the first day they could be read, the owner: "i want you to learn everyhting and i want our
  posts to have million views … why are we not suceeding"; 115 Reels of ours, and 1,200 of 35 big pages):
  - **People leave in the first three seconds, and that decides it.** Instagram shows each Reel to about 110 people. Where fewer than 47 in 100 had
    left by then, 7 of 28 were shown to a thousand more; where over 55 had, none of 58. The middle one of ours: 55. The first aim is under 45, and
    a middle Reel of 1,000 views, where it is 120. `node automation/learnt.mjs --days 3` says it every morning, with the best and the worst.
  - **No Reel is drawn from end to end** (77 in 100 left the 21 of them, 53 the photographed ones; none travelled), and every one has three photographs
    of its news at least (76 left where there were one or two). Rules about money and forms go on cards: 80 left those (four Reels).
  - **The opening is one thing happening that can be seen, in 9 to 11 words**: "They dug in Tamil Nadu, and found stairs going down" (33 left), "The snow came down on
    their houses in the night" (37). Not "An old number could get you logged out", "Which mental health app can you trust?", "You will soon see if that
    discount is real" (72 to 91). A question only where the thing itself is strange: "How did an Indian insect get into this 700-year-old book?"
  - **Five signs of an opening people leave** (29 December 2026, 57 of ours): it asks, it says "you", it is under nine words, nothing happens in it, it begins
    on "This", "Its", "There was". With none of them 45 in 100 left (24 Reels); with one or more, 57 (33). `told.mjs` refuses them (`--strange "why"` keeps one).
  - **The opening says where, or who** (31 December 2026, 81 of ours): of those that named a place or somebody 43 in 100 left, of those that named
    none 50, in every desk alike. `told.mjs` refuses one that names none (`--strange "why"` keeps it).
  - **Real film beats photographs** (the same day; 79 films of 35 big pages, their best and their usual): the best are not said faster (158 words a minute, 179) nor cut
    quicker; something real moves in them. `.github/films-now` looks for film that anybody may use (NASA's, Wikimedia's), its sheet is looked at, and
    `scenes.mjs --film "address|from|seconds"` opens the Reel on it. Look for it for every story of space, weather, the sea, animals and big events abroad.
  - **What travels on the big pages**: sport, the police and the courts, one person's story, weather and disaster go far most often; science, animals and
    money least. A first line with a number beats a question by 20 to 11. Put up between 9 am and 5 pm India more often than in the evening. By
    their captions many of the furthest are a real moment caught on film, which photographs are not: film of the news that may be used is worth looking for.
- **What our numbers say** (27 December 2026: "we are not getting view now we need to learn form insights"; again on 3 January):
  - **Facebook shows the first six Reels of a day**, counted from 1:30 pm India: about 200 views for the first two, 20 to 45 for
    the next four, 0 to 3 for the twenty-odd after them, three days running. So the day's best six go first, from then on: a
    result or a record, an animal, a big event with one clear photograph. Since
    29 December 2026 it is given those six and no more ("alright 6 for facebook", `REELS_A_DAY`): with 12 a day they are the ones at 5, 7 and
    9 pm India, so the day's best are kept for those hours.
  - **Two sports Reels every day, one of them India's**: on Threads the middle one had 40 views (15 of them), every other desk's 7 or 8.
  - Sent all at once or apart: no difference on any of the three.
- **Post now, Schedule, Delete** on every post in the app (the same day). A delete
  carries its reason: `feedback.mjs --waiting` prints it. Answer each one with what
  was changed so it does not happen again — a rule and a test, not only that post —
  and look at the count: the commonest reason is the next thing to put right.
- **Two or three Reels at 7 pm India every day** (1:30 pm UK; the same day): passed
  and sent to the owner by 5 pm India, so there is time to tap **Post at 7 pm India**.
- Two newsrooms at least. Everything is read before the owner is offered it.
- Our own headline, our own line, our own telling. Every Reel opens on a hook.
- **A protest is told from where the protesters stand** ("the news should favour the
  protesters", 2026-12-23): what they went through first, what they ask for last. What they
  say happened is still said as theirs, and the police's or the government's answer is given,
  or that none has been reported: true in every word, so nobody can call it false.
- **When politicians are talking about a place, the news is what is happening to the people there** (the owner
  had to ask "whats happening in" Lakshadweep, 2026-12-24; the party's protest had been taken off the list two days before
  and nobody looked behind it). Taking talk off a list is half the job: look up what it was about, the same hour, and tell
  that, from the people's side, with the other side's answer.
- An Indian story is looked up in Hindi as well ("check everywhere for more information",
  the same night: the lights and the toilets were in the Hindi reports only).
- The owner's own film of a news event becomes a Reel: `automation/from-video.mjs`.
- Every picture is of this news: no AI, stock, logo, screenshot, watermark,
  rally, mugshot or old file picture. No picture twice in two posts.
- **More pictures, or our own** ("try to get more pictures", "or be creative",
  2026-12-22): up to ten photographs, pages named by hand where the search falls
  short (`scenes.mjs --pages`; an older one of the same people says FILE), and up
  to four drawn by us from the story's own facts: the years, a map, a figure, the
  people counted, a record beside the old one (`scenes.mjs --set`, `--look`).
  **Four drawn in every Reel**, a third of its time at least (the owner sent
  Facebook's own page, 2026-12-24: "Creators receive the greatest distribution when
  they primarily post content that is created by them … avoid reposting videos from
  other platforms"; ours was a quarter). The owner's own film is worth most.
- **No honest photograph, but useful to people** (a rule about money, an exam, prices): words on cards. (It was a Reel drawn from end to end by us
  from 24 to 28 December 2026; the numbers above ended it.)
- **The voice is the one with the most views on our own account** ("the voice should
  be the one with the highest view on instagram … our account", 2026-12-22): Chatterbox
  after the presenter, with feeling (`presenter-whole-feel`), which read the Gurugram
  fire's Reel: 1,201 views, 1,059 viewers, 9 seconds watched on average, by 22 December.
  Changed only when another voice's Reels are watched more.
- **Its tone goes with the news** (29 December 2026: "how you say the tone and the speed everything matters"; the owner then heard a mine disaster and a
  chess title each told two ways and chose by ear: "Use 2 and 4"). The same voice, **softer for sad news** (a death: the quiet music) and **brighter for good
  news and sport** (the light music); everything else as before (`toneFor`, `motion.mjs`; `TONES`, `lib/open_say.py`). The morning numbers say whether people
  stay longer for it.
- It is clear, like a newsreader, and a bit faster than it was ("i want
  the person speaking to be a bit faster", 2026-12-22): **as fast as our most watched
  Reel** ("match it with the speed of the highest liked video i mean speech", the same
  night): 4.65 syllables a second inside a sentence, a third of a second between
  sentences, 171 words a minute in all, and never past its 185 inside a sentence (`matchedPace`;
  short plain words had crept up to 205 by 26 December). Each question of a 5 Ws is asked aloud
  and left a moment.
- Every Reel has a designed cover, on Instagram, Facebook and Threads alike.
