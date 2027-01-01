# DailyVolex — architecture

This document is the contract. Where the code disagrees with it, the code is
wrong.

## What this system is

A news channel that posts nothing without its owner's say-so, publishes only
what an outlet actually published, and corrects itself in the open. Everything
below exists to make those three sentences true by construction rather than by
good intentions.

## What was wrong

The pipeline worked and the shape around it did not. Three things, found by
measuring rather than by reading:

**One mutable object pretended to be the whole system.** `data/shortlist.json`
was written by six stages in turn — `stories`, then `sections`, then `output`,
then `options`, and the renderer writing `photo`, `backdrop`, `layout` and
`stat` back onto the stories it had been handed. Nobody declared its shape; it
accreted. Two stages could disagree about a field name and nothing would say
so until something wrong went out under the channel's name.

**Decisions lived in YAML.** Which sections exist, how the approval issue
reads, what `/approve india world` means, what actually gets posted — all of
it inside workflow `script:` blocks. A decision inside a workflow cannot be run
on a laptop, so it was always first executed in production, and the tests for
it worked by string-evaluating JavaScript out of a YAML file. Every expensive
bug in this repo's history was in that layer: the caption file the breaking
watch read by a name that no longer existed, the approval that published
whatever happened to be in `data/` rather than what the issue showed.

**Everything the pipeline touched was committed.** Source photographs are
inputs to the renderer. They are downloaded at full Wikimedia resolution — one
was 18 MB — they are baked into a slide within seconds, and they are never
published. They were being committed anyway, because they were written under
`data/` and `data/` is what gets pushed. The repository was carrying about
290 MB of throwaway JPEGs after a handful of days. At that rate the free
hosting this channel depends on stops working within weeks, which makes it an
architecture problem rather than a tidiness one.

## The three kinds of data

Everything in this system is one of three things, and they have three
different lifetimes. Conflating them is what caused the 290 MB.

| | example | lives for | committed |
|---|---|---|---|
| **work** | source photographs, reel frames, the feed pool | minutes | never |
| **publishable** | slides, `reel.mp4`, captions, alt text, the edition | until posted or discarded | yes — pinned, prunable |
| **record** | media ids, permalinks, what was corrected | forever | yes — text only |

```
work/                      git-ignored. Photos, reel frames, receipts, the
                           text of a /correct comment on its way in.
data/editions/2026-10-20/  edition.json, caption-<section>.txt, and per
                           section slide-*.jpg, alt.json, reel.mp4
data/editions/2026-10-20-breaking-0915/
data/editions/2026-10-20-correction-1100/
data/latest.json           which edition is current
data/ledger.json           the permanent record. Text. Append-only.
```

Every run writes its own directory and nothing overwrites anything. The watch
fires every fifteen minutes; when they all shared one folder, an approval from
an hour ago pointed at files that had since been replaced, and the only thing
between that and the account was a commit hash parsed out of an issue body.
An approval now pins the edition **and** the commit, both read from the image
URLs the issue is showing.

Slides are JPEG at quality 0.95. A card is type over a gradient or a
photograph, which is what JPEG is for: the same fifteen slides came to 10.5 MB
as PNG and 1.6 MB as JPEG, with no visible difference in the headline, and
Instagram re-encodes to JPEG whatever arrives. `dv.mjs prune` keeps the last
fifteen editions in the working tree; the history keeps them all, because an
approved post has to stay fetchable from the commit it was pinned to.

## The edition

One immutable artefact, written once, with a declared schema:
`data/editions/<id>/edition.json`.

It holds everything that was *decided*: the sections, the stories in each, and
per story the tier, the corroborating newsrooms and who owns them, the
photograph and its licence, the layout, the figure on a stat card, the
backdrop, the alt text and the caption. Also what was refused and why.

After it is written, nothing mutates it. Later stages add sibling files —
`slide-*.png`, `reel.mp4`, `caption.txt`, `alt.json` — they never reach back
into it. The commit containing the edition is what an approval pins, so "what
you approved is what posts" is true because the bytes cannot have changed, not
because a regex found a SHA in an issue body.

## The pipeline

Each stage is a module with a test, plus a thin subcommand. The stages marked
**pure** touch no network, no disk and no clock — they are the ones where every
real bug has been, and purity is what makes them checkable.

| stage | in | out | |
|---|---|---|---|
| `ingest` | feeds | `work/pool.json` | network |
| `editorial` | pool | `edition.json` | **pure** — rank, cluster, corroborate, sort onto two desks, compare the wordings, refuse |
| `imagery` | edition | `work/photos/*` | network. Originals never leave `work/` |
| `compose` | edition + photos | card specs | **pure** — layout, stat, backdrop, alt, caption |
| `render` | card specs | `slide-*.png` | headless Chrome |
| `reel` | card specs | `reel.mp4` | ffmpeg |
| `offer` | edition + assets | the approval issue | **pure** — text in, text out |
| `plan` | edition + the owner's comment | what to post | **pure** — `/approve india reel` → exactly those |
| `publish` | plan + credentials | Instagram, receipts | the only stage that holds the token |
| `record` | receipts | `data/ledger.json` | |

A workflow may contain checkout, node, one command, and a push. Nothing else.
If a workflow has to decide something, the decision belongs in a module.

### When an edition is built

GitHub's schedule is not a clock. Over ten days the builder (`daily.yml`) was
started between one and twenty-two hours late and on some days not at all;
the watch, which asks for every fifteen minutes, was started about three
times a day. So no run trusts the hour it was asked for. `due()` in
`lib/edition.mjs` says whether an edition's time has come without it being
built — the morning's from 08:00 until 12:30 in India, the midday's from
12:30 until 17:30, the evening's from 17:30 until 22:30 — and:

- a run of the builder that GitHub started builds that edition, or nothing
  (it used to build whichever the clock named, and a morning run delivered at
  one the next morning rebuilt an edition already posted from);
- the builder asks to be started several times for each edition, since the
  first that is honoured builds it and the rest find it done;
- the watch, whenever it wakes, starts the builder if an edition is overdue
  and no build has just been tried.

A run the owner starts by hand builds as before.

**The clock.** Doing what is due whenever something wakes is only half of it:
something has to wake. `clock.yml` is one job that sleeps and, on every half
hour, day and night, starts the watch (`lib/clock.mjs` decides
when; `clock.mjs` does the asking). A job may run six hours, so before it
ends it starts its successor. GitHub's schedule is still asked, but only to
restart the clock if it has ever stopped; pushing `.github/clock-start` does
the same. The clock starts the watch and itself, the watch starts the
builder, and none of the three posts anything.

### When a post goes out

The channel posts **one every half hour, in the hours India is on its
phone**: 07:00–10:00, 12:00–15:00 and 17:00–23:00, Indian time. Approving is
"post this at its time", not "post this second", and `lib/timing.mjs` is the
whole rule: posts approved together go out half an hour apart, the first at
once if nothing has gone out in the last half hour; outside the hours they
wait for the next stretch — two hours at most by day, overnight for seven;
when what is left of the day's hours has not room for half an hour each they
are closer (never under fifteen minutes), but a stretch that is ending is
not a reason to hurry, and what does not fit in it goes out in the next; a
second batch goes in between the first, on the quarter hours, rather than
queue behind older news. `now` on the end of an approval, a breaking story
and a correction never wait. The app loads that same file to say the time
under the button.

It was one stretch, 07:00 to 22:30, flat. The owner asked for posts to go
out when people are active. The three stretches are a judgement from other
people's numbers — the published studies agree on the Indian evening and on
little else — and they are three lines in `WINDOWS`. What should move them
is the channel's own numbers (see "What is next").

The waiting is done **by the run the approval started**. `approve.yml` is
`decide` → `wait` → `wait-more` → `publish`, and it still has no trigger but
the owner's comment or issue: no schedule, no queue for a second workflow to
drain. An hour apart, a day's posts are longer than any one job may run, so
`publish` runs once for each post — a *turn* (a matrix, one at a time) — and
the step that is given the secrets is still written once. A turn:

1. works out again, from the owner's words, what was approved;
2. takes the next post still lined up (`dv.mjs due`) and waits for its time;
3. **claims it on main before the secrets are read** (`dv.mjs claim`): from
   then on no other turn will take that post, whatever happens to this one —
   a post that may have gone out is never sent again to find out;
4. posts it, and writes down how that went (`dv.mjs settle`): the record gets
   a row only for a receipt, and a post that got none is marked as not having
   gone out. One that fails does not stop the ones after it.

`data/held/<run>.json` is where the turns agree: each post's time and state
(lined up, started, posted, failed). It decides *when* and never *what* — a
post the owner's words do not name is never taken from it. It is written for
every approval and removed when the last post is settled; cancelling the run
removes it and calls off what is left. One comment is made on the issue when
the approval is finished, not one an hour.

Two files are written by every approval and no longer one at a time: the
record (`data/ledger.json`) and the held list. They are pushed only by
`push-shared.sh`, which takes them from main afresh on every attempt.
`push-data.sh`, for a run's own output, re-stages only what the run changed.
`test-push.mjs` races real clones to hold both to that.

### The owner's app

`index.html` is two things: the renderer the run draws cards with, and the
app the owner approves from. On a phone it has three tabs and no others.

- **Today** — the current edition as a list. A row is a post: its first
  card, what it is about, its headline, and whether it has been posted or
  sent. Tap a row to see every card, what to check, and the approve button;
  tick several rows to post them with one trip to GitHub. The list keeps its
  place when the app is returned to.
- **Posted** — the record (`data/ledger.json`), newest first, each linked to
  Instagram, with its reach once that has been measured.
- **Make a card** — the hand editor, for the four cards the channel posts:
  headline, text, figure, follow. Three drawers: the words, the look, save.

`automation/test-app.mjs` opens it in Chrome at phone size and uses it.
The page still holds no credential: approving opens a prefilled GitHub issue.

### Three editions a day

A morning edition, a midday one and an evening one: the channel posts one an
hour, and an hour's post should be that part of the day's news. `daily.yml`
does not know which it is building: `lib/edition.mjs` `slotFor` reads the
clock in India. Before 12:30 there it is the morning's, named for the day
(`2026-12-05`); from 12:30 the midday's (`2026-12-05-midday`); from 17:30 the
evening's (`2026-12-05-evening`), so none lands on another. The day is the
Indian day.

The morning's looks back a day and offers up to 7 India and 5 international
stories; the midday's ten hours, 5 and 3; the evening's twelve, 6 and 4 —
thirty on offer for sixteen hours of posting, so the owner chooses. What an
earlier edition offered is not offered again. A story already POSTED, come
round under a later headline, is marked `followsUp` and said to the owner —
not refused, because it may be a real development. One regular offer is open
at a time: each edition closes the one before it.

**News through the day.** Three editions are three arrivals, and the owner
asked for news every hour. So an edition that exists is *added to*: about an
hour after it was made, and each hour after that until its turn is nearly
over, `due()` says more is due (`topUp: true`), and the builder adds the
newest stories that have cleared the bar since — at most two for India and
one international. They go on the END of each desk (`topUp()` in
`lib/edition.mjs`), which is the whole design: a post is named for its place
on its desk, so nothing already there is renamed or moved, the renderer
draws only what is new, and an approval waiting for its hour still means
what it meant. The edition keeps its id and its issue — the open offer is
rewritten, not replaced (`openOfferFor()` in `lib/offer.mjs`) — and each
added story carries `addedAt`, which the app shows as "New".

### Two desks, and how a story was told

The daily edition is two desks — **India**, then **International** — and has
no mixed front page (`lib/sections.mjs`: `deskOf`, `sortIntoDesks`). Every
story is on exactly one of them; what it is about is still printed above its
headline. India's quota is the larger.

For every story `lib/narrative.mjs` lays each outlet's own headline for the
event side by side with who owns the outlet, and says what differs: a loaded
word, a claim one outlet attributes and another asserts, figures that do not
agree, one agency sentence under several mastheads, an outlet whose owner is
the subject, a foreign story told from one country. It is stored on the story
as `framing` and shown to the owner — the approval issue and the app's Today
tab — and never published. It refuses nothing. It steers one choice: which
outlet's wording goes on the card (`plainestWording`), and whether an outlet
counts toward corroboration when its owner is the story (it does not).

### India first, and the channel's beat

The owner's instruction, a day into thirty posts a day: the channel is for
India and the world, and it has a point of view — it is for young people in
India, and it leads with what they come for.

- **India and the world have about seven places in ten** of every edition
  (`USUAL` in `shortlist.mjs`: 14 and 8 of the morning's 31). Each subject
  desk keeps a desk, with its best story or two, rather than a share. The
  evening round-up is five from India, three from abroad, and one from any
  other desk if those are short.
- **The beat** (`automation/beat.json`, `lib/beat.mjs`) is a list of
  subjects in plain words — jobs, exams, students, the cost of living,
  rights, protest, the vote, air and climate, and those in power being
  questioned — and a share of the India desk (four places in ten, never
  more than half) kept for stories on them, best first by the same ranking
  as everything else. The front of the desk, a third of it at the least, is
  still the day's news by importance.
- **What the beat does not do.** It does not lower the bar: two independent
  newsrooms, and the rest, for every story. It does not write, reword or
  shorten anything — what is printed is what was published, and that has no
  exception for a story the channel cares about. It does not keep a story
  off the desk. And it is not hidden from the one person who approves:
  every story on the beat says so, with the subject, in the app and on the
  approval issue (`beat`, `beatPick`) — and nowhere a reader sees.
- A point of view is in what a newsroom chooses to cover. It is never in
  changing what was said, and nothing in this repository can do that.
- This repository is public (Meta fetches the cards from it), so the list
  of subjects is too. It says what the channel covers first; it is written
  to be readable by anyone.

### The second card — what more was published

A post's second card carried one sentence. It carries up to three now
(`lib/detail.mjs`), because the owner, with a newspaper's card for the same
story beside ours, asked for more — and more had been published all along:
the rest of the summary the first line came from, and what the story's other
newsrooms said.

- The first line is the one it always was (`standfirstFor`). Then the next
  sentences of that same summary; then the article's own opening (below);
  and, only where no article was read, at most one from another newsroom's
  summary: more than that is the channel assembling an account nobody wrote.
- Every line is a whole sentence (`splitSentences` knows a sentence does not
  end at "M.M." or "Dr."), is not the headline or another line again, names
  no outlet, and does not give a different figure for something another line
  counts (`disagrees`). A wire's dateline is taken off; nothing else is.
- Dates and figures are picked out in the accent (`marksFor`) — only those,
  because which words matter is an opinion and a date is a date.
- The lines are stored on the story as `details`, checked again where they
  are drawn (`detailLinesOf`), and are what the caption and the public page
  say too.
- A line is taken only from a report that is about what the headline is
  about, and two reports are one story only if they share more than the name
  of an institution (`sameStory` in `lib/select.mjs`). On 2026-12-05 a
  headline about a Supreme Court bench went out over a line about a
  different Supreme Court story; that is the rule that was missing.

### Reading the article — where the rest of a second card comes from

A feed gives a story a headline and, with luck, one sentence. On the day the
second card was widened to three lines, thirteen of the evening's
thirty-eight stories had no second line at all and none had more than one —
the lines were not in the feeds to be had. They are on the page each story
was published on, which the build already opens for the photograph. So the
article of every chosen story is read, and its opening is what the second
card is made from.

- **Whose article** (`whoToRead` in `lib/secondcard.mjs`): the newsroom whose
  line the card already carries, then the one whose headline is shown, then
  the cluster's others — only reports about the same thing as the headline.
  Two are asked at most; six pages are open at once, never two from one
  site; and the whole of it has ninety seconds (`lib/reading.mjs`). A story
  that is not read goes out as it did before, with what its feed gave it.
- **A page is fetched once a run** (`lib/pages.mjs`, kept under `work/`): the
  photograph is on the same page, and asking twice is twice the reason to be
  refused. The request is what it was — a browser's headers, one try,
  nothing that goes round a wall (`lib/agent.mjs`).
- **Which paragraphs are the article** (`lib/articletext.mjs`). A paragraph
  is the article's when it is a `<p>` on the page *and* its words are in the
  text the newsroom declares in the page's structured data (`articleBody`).
  Where a page declares none, the article is the densest run of prose inside
  its `<article>`, no further than the first heading, and every sentence
  taken from it must share a word that matters with the headline or the
  opening paragraph (`sure: false`). Where a page has no paragraphs, the
  declared text is used, cut only where the newsroom cut it — and if it came
  as one run, only its first three sentences are looked at, because a
  cross-head may be lying in the rest.
- **And that it is the right article**: most of the headline's own words
  must be in it. A consent page, a "not found", a live blog and an
  aggregator's redirect are not read as articles.
- **Which sentences** (`lib/detail.mjs`): from the top, in the order they
  were written, five sentences down at most (four where the page declared
  no text). The one that says the headline
  again is passed over. A sentence that leans on the one before it ("He
  said…", "However…") is printed only with it, and never across a
  cross-head. Nothing a page puts between paragraphs is a sentence ("also
  read", a dateline, a caption, "this newspaper", the newsroom's own "we");
  half a quotation is not one; nor is one that names or cites a newsroom —
  "told PTI" included. Then the rules every line already had: not said
  twice, no second figure for the same thing, 520 characters a card.
- **How many newsrooms on a card**: two at most — the first line's, and the
  article's — and what is taken from an article is taken in the order it
  was written. With an article read, no third newsroom's summary is drawn on.
- A story records whose article was read (`readFrom`) and where its first
  line came from (`summaryFrom`: `standfirst`, `headline` or `article`). The
  build says in its summary how many articles were read and why the others
  were not, which is how a newsroom that has started refusing is noticed.
- The sample build and the tests read pages kept in
  `automation/fixtures/pages` (`pagesFromFixtures`), so none of this needs a
  network to be checked — and the first run of those fixtures is what caught
  a sentence citing an agency, and a teaser for another story at the foot of
  a page being read as part of the article.
- **What real pages taught it, the same afternoon.** No newsroom's real page
  is among the fixtures, so there is a probe
  (`automation/probe-reading.mjs`, started by touching
  `.github/probe-reading-now`): it reads the day's feeds and the articles of
  the forty stories most newsrooms are carrying, and prints every second
  card without the article and with it, the totals, who would not be read,
  and — for a page that declares no text — what each paragraph was inside.
  It writes and offers nothing. Its first run read 33 of 40 articles in
  three seconds and took second cards with more than one line from 17 to
  31; reading all forty by hand then found what the fixtures could not:
  - a photograph's caption, a byline, a timestamp and a pull-quote, on pages
    with no declared text. A paragraph is now known by what its own page
    calls it: the labels on it and on the three elements round it
    (`saysNotProse`), read a word at a time — and a summary labelled as
    written by a machine is not the article either;
  - a page's description ending "Read more at …": every line, the first
    included, is asked whether it is a pointer elsewhere (`isFurniture`);
  - "QUETTA, Pakistan: " and "Dec 5 - " at the head of a line;
  - characters with no width scattered through an agency's feed text;
  - the newsroom on its own asking and its own scoop ("did not respond to a
    request for comment", "in an exclusive interview with…");
  - an article's opening that is its standfirst, or the headline, in more
    words: the bar for "said already" is lower for an article's sentences;
  - and, in the cards before any article was read, a Bihar headline with a
    Manipur headline as its second line: two reports that each name an
    Indian state, and not the same one, are two stories (`differentStates`).
- **The first hourly update that used it** (16:00 UTC, 2026-12-05) read 5 of
  9 articles; six of its nine stories had more than one line on the second
  card, where the update an hour earlier had one in ten. One of the nine was
  wrong, and not through the article: a Kolkata bridge crash had as its
  first line another outlet's headline about a crash in Patna. It was
  redrawn before it was posted. What follows from it: a report whose own
  headline gives a different toll lends a card nothing; a city says which
  state it is in; and another newsroom's headline is printed as a line only
  when it names something the shown headline names — a person, a place, the
  thing itself — and not merely the same kind of event (`sharesASubject`).

### The first full edition, read (2026-12-06)

The morning edition was the first built with the article reader, the wider
India desk and the beat: 28 stories, 22 of them India's and the world's;
the article read for 17; 18 second cards with more than one line, where a
day earlier there had been none. It was read by hand within the hour, and
five of its cards were wrong. None had been posted. What each was, and the
rule that is there now because of it:

- **Two reports that were not one story.** "Ex-SHO held for illegal
  detentions", from a Pakistani paper, and a Delhi report about illegal
  parking fees shared "illegal" and "held" — and so were two newsrooms on
  one story, on the India desk. A word that describes and names nothing is
  not what a story is (`sharesMoreThanAnInstitution`). And five tankers on
  fire in the Strait of Hormuz had the F-16 that crashed there as their
  second card: two headlines that name different kinds of thing that move
  are two stories (`differentThings`).
- **Where the outlet filed it.** A "top stories" feed's one subject was a
  guess, and a New York court filing was labelled INDIA. The story's own
  address says where its editors put it (`filedUnder` in `lib/rss.mjs`).
- **Somebody's words as the channel's own.** A quotation four sentences
  long has its marks only at the ends; cut into sentences, the middle ones
  had none and one was printed as fact. The marks are followed through the
  paragraph, and a sentence that begins inside a quotation or leaves one
  open is a break, not a line (`outsideSpeech`).
- **Sentences that are not whole or not the story's:** one of a list
  ("First, urged him to…"), and the writer speaking to the reader.
- **Taking a story off offer** did not exist. `withdraw()` in
  `lib/edition.mjs` (and `dv.mjs withdraw`) removes the post — which is what
  makes it un-approvable — and leaves the story where it stands, saying
  why, so that nothing after it is renumbered and nothing draws it again.

The lesson is the same as the day before: each rule was only found by
reading real cards. An edition is offered the moment it is built, so the
reading has to happen before the owner's morning — see "What is next".

### The evening round-up — the day's headlines, as Stories

Once a day, at half past seven in the evening in India, the day is said
again, whole (`lib/roundup.mjs`, `automation/roundup.mjs`,
`.github/workflows/roundup.yml`): a cover, eight frames with a headline
each, and a frame that asks for it to be sent on — and the same headlines as
a thirty-second video of type that moves. It goes to **Instagram Stories**.

Not the feed, and not a Reel. It was built first as a post and a Reel, and
the owner's objection was the right one: a Reel is shown to strangers for
weeks, and one that says "today" is still saying it then. A story is gone in
a day, which is how long a day's headlines are worth.

- **What is in it** is decided by `pick()`: what the owner posted today
  first; then India's places (five), then the world's (three), then one for
  any other desk — filled from what was offered. Fewer than five stories and
  there is no round-up. **One frame a story**: a story that is told already
  by one chosen (`toldAlready`, the question the desks are asked) is passed
  over. And it is **shown India first**, then the world, then the rest,
  each most important first. The video's five are India's three and the
  world's two (`forVideo`), in the frames' order.

  All three of those came from reading the first round-up nobody started
  by hand (2026-12-06, built 19:31 in India): two of its eight frames were
  one execution under two headlines, and it opened on three stories from
  abroad because the order was by score alone. It was rebuilt before it
  was approved.
- **What is on it** is the published headline and, where there is one, the
  line an outlet published under it. No photograph on any frame, no outlet's
  name — a line that cites an agency by name is refused (`citesANewsroom`,
  which the second card of every ordinary post now obeys too) — and nothing
  written for it.
- **It is an edition of its own** — `data/editions/<day>-roundup`, kind
  `roundup` — so offering, approving and recording it are the code that
  already does those. Two posts: `roundup-stories` (the frames) and
  `roundup-video`. Each is `as: 'story'`, and that mark travels from the
  edition through `plan()` to `publish.mjs`, which is the only thing that
  can send a story and sends one only for a post so marked: every frame made
  ready first, then published in order. The video is a post in its own
  right (kind `video`), unlike a `reel`, which is the moving version of one
  story's cards and never goes out alone.
- **It does not wait**, and takes nobody's place: a story is not in the
  feed, so `waits('roundup')` is false and `takenTimes()` leaves it out of
  the half-hour line. `plan()` refuses it on any day but its own.
- **It is recorded as itself** (`digest`): one row, titled for the round-up,
  with no link — recorded as its first story it would mark that story as
  posted again.
- **It keeps out of the way.** Its builder has its own lock and writes only
  its own directory and `data/specials.json`, the pointer the app's Specials
  page reads. It never writes `latest.json` or `today.json`. The watch
  starts it when it is due (`roundupCatchUp`), as it starts the builder.

Instagram takes no caption and no description on a story. The text of the
round-up is kept beside the frames all the same; and every story in it was
offered through the day as a post that does carry descriptions.

### Changing one post before it is posted

An edition is built by rules and offered whole. Looking at one post of it,
the owner sometimes sees what no rule did: this story deserves more than
three sentences, or the photograph has nothing to do with it. Three things
can be asked for, each of one post (`lib/revise.mjs`,
`automation/revise.mjs`, `.github/workflows/revise.yml`):

- **`/more india-3`** — one more card of the story: the next sentences of
  the article it was read from, further down than the second card looks
  (`moreFromTheArticle`), by every rule a line is held to. A card is read
  alone, so its first line leans on nothing. Asked again, one more; two at
  most (`MOST_MORE`). Only from an article the newsroom declared the text
  of. A story with no second card is given one.
- **`/picture india-3`** — the photograph is not used again for this story
  (`photoPassed`); the next is another newsroom's picture of the same story,
  and if no other newsroom has one, none. Never one from the library: those
  are pictures of a subject, not of the story.
- **`/nopicture india-3`** — the first card is the headline alone.

**More of every story, by default** (2026-12-07). The owner brought it back
from the people who read the channel: "need more details of each stories".
So every story whose article was read, and has more to give, is now *built*
with a card after the second (`MORE_BY_DEFAULT` in `lib/secondcard.mjs`) —
the same sentences `/more` would have chosen — and `/more` adds another on
top, three at most. `/more all` does it for every post on offer in an
edition at once. More newsrooms are asked for their article before a story
is given up (`MOST_TRIES`, four), because more of a story is only possible
for a story that was read. What this takes from a newsroom is now up to
six of its sentences on a post, and nine at the owner's word: that is the
owner's decision, as the photographs were, and the read-more link under
every post goes to the newsroom.

**The picture library is off** (`--library` puts it back; `findPhoto`). It
was the fallback when no newsroom's photograph could be had, found by the
headline's words — and it put a photograph of a viper on "Dubai Capitals pip
Desert Vipers by 4 runs". Eight of thirteen were wrong in two days. A story
no newsroom has a picture for goes out as its headline.

They are asked the two ways an approval is — a comment on the open offer,
or an issue with the words as its title, which is what the three buttons
under a post in the app open — and answered by a workflow that is given no
Instagram secret and runs nothing that publishes. The post is drawn again
(`drawPost`; for more of a story the first card is left as it is, so its
photograph is not fetched twice), the edition is pushed, the offer is
rewritten, and the request is answered in words on its own issue. A post
that has gone out, or is approved and lined up to, is not changed.

Nothing in it writes: more of a story is more of what its newsroom
published, in the order it was written.

**The offer is kept true** (`outOfDate` in `lib/offer.mjs`, `dv.mjs
reoffer`, `.github/workflows/reoffer.yml`). An offer shows an edition at one
commit and an approval by comment posts from that commit. It used to be
rewritten only by a build — so a story withdrawn, or a card put right,
between two builds went on being offered as it had been, overnight if that
was when. Now any change to an edition on main rewrites the offers that are
out of date. And an approval is read against the edition as it stands on
main (`plan(…, { current })`): a story **withdrawn** since the list was
made, or a post **changed** since (`story.revised`), is not posted by words
written against the old list — the owner is told which, and why.

A change to an edition that is already offered is saved with `saveInPlace`,
which does not point the phone at it: `save` does, and withdrawing a story
from yesterday evening's edition must not make it today's.

**What a picture may not be.** Reading the cards for this found four on
offer wearing a newsroom's own logo as their photograph — the picture a
site gives a story that has none — and seven with a library picture that
had nothing to do with the story (a search-engine screenshot on the search
for MH370; a clock on "Clock ticking for…"). The first kind is refused now:
by name (`isFurniture`), by shape (a small square is a badge), and by being
the same file on two stories. The second kind is what the owner's "no
picture" is for, and is open in *What is next*.

### The public page — where a reader goes for the rest

A post is a headline and a line, and a reader who wanted more had nowhere to
go. `read/index.html` is where: every story posted in the last week, newest
first, each with the way on to the article and to the post. Its address goes
in the account's bio.

- **Only what went out.** It is made from the record (`lib/readmore.mjs`:
  `readFeed`) and from nothing else, so nothing is on it that the owner did
  not approve, and it needs no approval of its own. The evening round-up is
  left off: it has nowhere to send anybody.
- **Only what a reader is shown.** The page reads `data/read.json`, not the
  record: headline, label, the second card's line, when, and the two links.
  What Instagram calls a post, which issue approved it and how far it reached
  are not in the file a visitor's browser is handed.
- **It is written with the record.** `dv.mjs record` — the step that writes
  `data/ledger.json` — writes the feed from it in the same breath, and
  `push-shared.sh` carries the two together. A post is on the page within the
  minute it goes out. A row is recorded with its `line` and with `more`, the
  direct address of the article (`bestLink`), because the edition they come
  from is pruned within the week.
- **The owner's rules for anything published hold.** No outlet's name is
  printed and no photograph is shown; where a link leads is the reader's to
  see when they follow it, which the owner agreed to. Nothing on it says how
  the channel is made, and it links to nothing else on this site.
- **A caption points at it only when it can be found.** `IN_BIO` in
  `lib/readmore.mjs` is false until the owner says the link is in the bio.

## Invariants

These are the reasons the channel is worth running. Any change that weakens
one is a change that should not land.

1. **Nothing posts without the owner.** `publish` is reachable only from an
   owner-authored `/approve` on an open, labelled issue. No schedule, no other
   workflow, no other person. One step is given the credentials and it is the
   only step that has them.
2. **Nothing is written that an outlet did not publish.** The shortener only
   ever removes words. No stage rephrases a headline, and none invents one —
   including to fit a layout.
3. **Pictures are openly licensed, credited, and labelled "File photo".** CC0,
   public domain or CC BY only; refused at parse time otherwise. No library
   photograph of an identifiable person in a story about harm.
4. **Corroboration means independent.** Two newsrooms with one owner are one
   newsroom, and a republisher is not a newsroom.
5. **Corrections are posted, never deleted** — as a comment on the post they
   correct, so whoever finds the mistake finds the correction with it.
6. **A blind reader gets the news.** Every slide carries a description.
   Instagram does not accept alt text on a reel, so a reel is never the only
   form a story is published in, and its caption carries every headline.
   A story takes no description either, so the evening round-up is never
   the only place a story appears: it is made of what was offered as posts.
7. **A run that fails says so.** Unattended automation that fails quietly is
   not automation.

## What survives

Every module under `automation/lib/` — importance, outlets, sections, select,
commons, imagery, headline, statcard, alttext, reelplan. That is the editorial
judgement of the channel, about 2,200 lines under 289 tests, and none of it
changes. This architecture is about what surrounds it.

## Order of work

Each step leaves the channel working.

1. ✅ **Stop committing work.** `work/`, git-ignored; photographs and reel
   frames move there, and the download takes the 1600-pixel rendition rather
   than the master.
2. ✅ **Declare the edition.** `lib/edition.mjs` — the shape, a validator that
   refuses to offer a malformed edition, and `fromShortlist` so the stages
   downstream could be built against it before the stages upstream produce it.
3. ✅ **Empty the YAML.** Every decision is a module now:
   `lib/offer.mjs` (all three approval issues — daily, breaking, correction),
   `lib/plan.mjs` (what `/approve india reel` posts), `lib/ledger.mjs` (the
   permanent record). `publish.mjs` takes the plan and publishes it, reels
   included. Four workflows lost 237 lines between them, and
   `test-workflows.mjs` now fails if a decision creeps back in.
4. ✅ **One entry point.** `automation/dv.mjs` — `offer`, `plan`, `record` and
   `day`. `npm run day` reads whatever has been rendered and prints the
   edition, every warning the owner would see, and what each possible
   approval would post. No GitHub, no Instagram.
5. ✅ **Retire the god object.** `data/shortlist.json` is gone. Every stage
   reads and writes an edition: the shortlist creates one, the render attaches
   a carousel per section, the caption fills in its path, the reel attaches a
   second post. `lib/compose.mjs` is the pure stage the table above promises —
   layout, figure, backdrop and description decided without a browser.
   `data/posted.json` became `data/ledger.json`, and `data/rejected.json` went
   inside the edition, which is where the approval issue was already looking
   for it.
6. ✅ **Prune the history.** `data/pending/` was removed from all 128
   commits with `git filter-repo`. The packed repository went from **293 MB
   to 601 KiB**, and a fresh clone of `main` is 1.2 MB.

   It was checked rather than assumed: the HEAD tree hash is byte-identical
   before and after (`186ac699…`), so not one tracked file changed; every
   commit message, author and date is preserved; and the single commit that
   disappeared was one whose entire content was four slides and a caption
   under `data/pending/`, which becomes an empty commit once that path is
   gone. 283.5 MB of the 293.1 MB lived under that one directory.

   `backup/pre-prune-2026-10-20` on the remote still holds the old history.
   **Until it is deleted the space is not actually reclaimed** — a default
   `git clone` fetches every branch, so it still pulls 268 MB. Delete it with
   `git push origin --delete backup/pre-prune-2026-10-20` once the result
   looks right.

   The seven open approval issues were closed with it. They pinned
   `data/pending/` paths the approval workflow no longer accepts and commits
   that no longer exist, so none of them could have been published anyway.

## What is next

The plan, in the order it should be done. Each of these is decided before it
is built, tested when it is, and written up here when it lands.

1. **Switch on "the link is in our bio".** One constant (`IN_BIO`), the
   moment the owner has put the page's address in the Instagram bio.
2. **Slim the repository.** It passed 530 MB on 2026-12-05 and grows by
   tens of megabytes a day now that the channel offers thirty posts and a
   round-up. See "What still grows" below: the answer is to stop keeping
   every card in the history of `main`, and it should be chosen and done
   before the size is a problem rather than after.
3. **A proper address.** The site is served from a personal GitHub address,
   which is in every link the public page is shared by, and the owner's app
   is the page next door to it. A domain of the channel's own, with the
   public page at its root and the app moved off it, fixes both.
4. **Reels that are still true next week.** The day's headlines are Stories
   because a Reel outlives the day. What a Reel is FOR — one story, dated,
   that does not go stale — is to be decided with the owner before anything
   is drawn.
5. **The round-up's closing frame can point at the page** once the link is
   in the bio, and a story the owner adds by hand can carry a link sticker.
6. **Let the channel's own numbers set its hours.** The posting hours are
   three stretches chosen from published studies. Once the insights stage
   has a few weeks of posts with their reach, the hour a post went out is
   in the record beside it: which stretches earn their places, and whether
   the two lulls are lulls for this audience, should be read from that —
   and from Instagram's own "when your followers are online", which the
   owner can see today.
7. **The beat, watched.** After a week: how many places a day it gave, to
   which subjects, and how those posts did against the rest. The list is
   the owner's to change; the share is one number.
8. **Read each edition before it is offered, not after.** Twice now an
   edition has gone on offer with cards that had to be redrawn or withdrawn
   within the hour. The rules that are added each time make the next one
   better; they do not make it certain. Two things would: the build itself
   re-checking every line it is about to offer against the rules as they
   stand (`scan` — the check that was run by hand on 2026-12-06 — as a
   stage, refusing to offer a card that fails), and a way for two reports
   to be judged the same story that knows more than their shared words.
9. **Keep reading what the article reading reads.** It was done three
   times on the day it was built, and each time found something. Run the
   probe again after a few days of real editions, and whenever a card looks
   wrong: which newsrooms refuse (NDTV, France 24 and the South China
   Morning Post did), which pages declare no text, and whether any line
   should not have been there — and tighten from what is found, not from
   guesses. The owner's approval screen could also say whose article a
   second card was read from (`readFrom` is recorded). And a story led by
   an aggregator's link is not read at all (20 of 40 tries): resolving
   those links to the article would read more.
10. **The round-up does not know the beat.** The desks keep a share of
   India's places for the channel's subjects; the round-up fills India's
   five by importance alone, and on its first evening two of them were road
   accidents. Give `pick()` the beat the way `sortIntoDesks` has it — and
   let it prefer, of two wordings of one story, the one that says what
   happened over the one that says what somebody called it.
11. **One event, counted again.** On 2026-12-06 the attacks in Nigeria were
   offered at 30 dead, then 72, then — as breaking — 80, and the attack on
   the mine in Pakistan at 5 and then 8: a toll is the part of a headline
   that changes, so no two of those read as one story. Measured on the 30
   headlines on record that count the dead, a rule finds exactly those
   pairs: both count the dead, both name the same kind of event, both name
   the same place, within about eighteen hours (daily attacks in one war
   are a day apart). It is not built yet because refusing the later count
   is the wrong answer — the later count is the news. What it should do:
   the latest count **replaces** the one on offer (the earlier is
   withdrawn, with the reason), a count that was already posted makes the
   new one a follow-up, and a desk story is not offered beside a breaking
   one of the same event. Until then it is caught by reading.
12. **One story in other words.** "WHO warns violence in DRC making it
   'nearly impossible' to contain Ebola" and "WHO's Tedros says two workers
   killed carrying Congo relief supplies" were one statement, offered twice
   two hours apart: DRC and Congo, a warning and a killing. No rule on
   shared words finds that. A headline is now also asked against the *line
   under* each story in the edition it would join (five pairs on record,
   all five the same story) — which would not have found this one either.
   What would: asking it against every line of the card, and against the
   opening of the article that was read for it; and knowing that two names
   are one place. Until then it is caught by reading.
13. **Read more of the stories.** "More details of each story" reaches only
   the stories whose article could be read: on a typical build about half.
   The rest come through an aggregator's link, which is a page that sends a
   browser on and has no article on it, or from the few newsrooms that
   refuse to be read. Finding the article behind an aggregator's link is
   the single largest gain left, and is next. (The picture library, which
   was item 13, is off: see *Changing one post before it is posted*.)
14. **One wire report on two sites: done for India's wires, a decision for
   the world's.** A wire's report on another site under the wire's own
   headline is one report, and counting it as two let through whatever a
   wire's paid service carried — an advertisement for a jobs website and
   one for a hospital in two days. For India's wires that is now the rule
   (`oneReportOnce`, 2026-12-07). The same is true of a Reuters or AP
   report on another paper's site, and was left: measured on 294
   two-newsroom stories, 32 rest on a reprint alone, 18 of them on the
   world desk — a fifth of its candidates. Counting those once is the
   honest rule. It is the owner's to decide, with that number.
15. **What reading still catches and no rule does (2026-12-07, 1 pm and
   2 pm).** Three things were taken off by eye that afternoon and have no
   rule yet. A headline carrying its newsroom's misspelling ("soliders"):
   nothing here checks spelling, and the fix is to take another newsroom's
   headline of the same story when one differs by a letter. One wire's
   report on two sites under *different* headlines (a wire and a site that
   rewrites its headlines): `oneReportOnce` sees only identical ones; the
   articles' first sentences would show it, once they are read before
   choosing (item 3). And a minister's speech on the technology desk because
   it has the word "technology" in it: with two newsrooms a story is not
   asked whether it is of its desk (`onItsDesk` is asked only of one) —
   asking it of every story on the science and technology desks is the
   change, after measuring what it would have removed from a week's
   editions.
   The 3 pm update added three more. A headline cut at the comma that
   closes an apposition keeps the subject and loses the verb ("Nishant
   Batra, Founding Managing Partner of … Nokia"): the shortener asks only
   that a cut end well, not that what is left still says something — the
   rule to write is that a cut may not fall between a subject and its verb.
   Two reports of two events in one long-running story, put together as one
   (a party's demand in one state and a vote in another, both about the same
   Bill): on a day when one subject fills the feeds, sharing its words is
   not being the same report. And a line that says "them" of people its
   card has not named.
   2026-12-08, 1 pm: a report with two people of one family name, and a
   card that named one of them and then said "Mr. Mahanta" of the other —
   in a murder case. That now has a rule (lib/detail.mjs,
   sharedFamilyNames). What it does not catch: a family name with no title
   before it ("while Sharma was manager"), which from here looks like any
   capitalised word. Also that day: an extra card that was a reporter's
   impressions of a place ("feels more stable", "here, many still see him
   with suspicion") — every sentence whole and attributed to nobody, and
   none of it a fact. No rule; taken off by hand. And strangers on social
   media as a card's lines ("One user warned…"), which has one now.
   2 pm the same day, four taken back and each now has a rule: a company's
   release with "Hon'ble" in its headline; one publisher's report on two of
   its own front pages counted as two newsrooms; oil "rising" in one
   newsroom and "extending its decline" in the other; a vacancy offered as
   technology news on one newsroom's word. Still only caught by reading: a
   match preview (nothing has happened yet, and no word in the headline
   says so); a line that gives the old figure under a headline about the
   new one ("this summer, the World Bank projected…" under "cuts growth
   outlook"); and an agency's mark in the corner of a newsroom's picture,
   which is in the pixels and nowhere in the page.
16. **The clips that are going round (2026-12-07).** The owner asked for
   the videos travelling on X, Instagram and TikTok when they are the news.
   Nothing here can look at those places: none lets a stranger ask what is
   travelling, and TikTok is not in India at all. But a newsroom sets such a
   post into its report, and the reports are read already — so the clips
   this channel can find are the ones a newsroom found first, each attached
   to a story two newsrooms carry. *Done, first step:* `lib/footage.mjs`
   lists the posts set into the pages a build opens; `lib/embed.mjs` asks
   X's own embed, for a post on X, whether it holds a video, how long, whose
   and how many liked it; the story carries them as `footage`, and the
   approval issue and the app say "Footage going round" beside it, with the
   link and — for a wire's — the warning that it is the kind a page is
   struck for. For the owner's eye only: nothing published is made from it.
   Measured the day it was written (`probe-footage.mjs`): of 40 stories, 13
   had a post in an article, X's embed answered 7 times of 7, and the only
   videos were a wire's. *Done the same evening, at the owner's word ("do
   the reel part now"):* `/clip india-3` — a request like `/more`, asked by
   the app's "Make a Reel of it" button and answered by the same workflow,
   which holds no Instagram credential. `automation/clip.mjs` asks X's embed
   for the post's video file, sets it — whole, at its own speed, with its
   own sound — into a 1080×1920 frame in the channel's paper
   (`automation/clip-frame.html`: the headline, and "Video: @handle on X"),
   takes a still for the cover, and writes the story's caption with the
   credit in it. The Reel is a post of its own in the edition — `video`,
   `india-3-clip`, `of: india-3` — shown in the app under the cards it was
   made from. `lib/clip.mjs` says what is refused and why: a wire's footage
   or a newsroom's own (it could not go out without their name, and nothing
   published names one), a clip not on X, one over ninety seconds or under
   three (never cut to fit).
   *What the gate does with it* (`lib/plan.mjs`): it is posted by its own
   name and only so — `/approve india`, `/approve all` and a bare
   `/approve` were written about the cards and do not take it; it is not
   posted if its story was withdrawn after the offer (and withdrawing a
   story removes its Reel); its still is pinned to the approved commit as
   its film is. *What the record does with it* (`lib/ledger.mjs`): it is
   recorded as itself, not as the story — otherwise the Reel going out would
   mark the cards Posted in the app and the owner could no longer post them.
   Tested end to end on the sample edition with a film made on the spot
   (`automation/test-clip.mjs`), down to what the publisher says it would do.
   *Not known until the first real one:* that the film's file can be fetched
   from a runner (the probe now asks for its first bytes), and what
   Instagram makes of it. *Next:* the first Reel the owner makes is read as
   every post is; a clip the owner finds that no newsroom has embedded
   (`/clip india-3 <link>`) is the request after that — it needs the same
   two-newsroom story to hang on, which it has.
   What it will not reach: a clip no newsroom has set into a report yet, and
   the newsrooms that refuse to be read.
17. **The Facebook Page (2026-12-07).** The owner asked for every post to
   go to Facebook as well, at the same time. *Built:* `lib/facebook.mjs` and
   a dozen lines in `automation/publish.mjs`. A post that has just gone to
   Instagram is put on the Facebook Page linked to the account — its cards
   as one post of photographs with the same caption and each card's
   description, a Reel as a film — by the same step, with the same
   credential (a person's is exchanged for the Page's own, which Meta hands
   over with the list of Pages). *What it cannot do:* stop, delay or fail an
   Instagram post. It is asked after Instagram's receipt is written; it is
   wholly caught; what the Page gave back, or why it refused, is added to
   that receipt and the record keeps `fbId`/`fbPermalink` beside
   Instagram's. If Instagram refuses, nothing goes to Facebook instead. No
   second secret and no second step: `approve.yml` is unchanged, and a test
   holds it to that. Tested against a Meta that is not Meta
   (`automation/test-publish.mjs`, with `fixtures/fake-meta.mjs` standing in
   for fetch — the publisher has no switch that could point a real
   credential elsewhere).
   *Not working yet, and why:* the credential in use was made for Instagram
   alone. `facebook-check.yml` (reads, cannot post) says it can see no
   Page. Until the owner makes one that includes the Page — with
   `pages_show_list`, `pages_read_engagement` and `pages_manage_posts`
   beside the Instagram permissions — and puts it in the same secret, every
   post says once "Facebook: not posted there" and goes to Instagram as it
   always has. *Next:* the round-up's Stories on the Page, the comment that
   pins a correction to the post it corrects, and "also on Facebook" on the
   app's Posted page.
18. **Whose side the choosing is on (2026-12-07).** The owner said what the
   channel is against — the Prime Minister's politics, by name — and agreed
   two changes to what is offered. Both are choices of what to carry, which
   is every newsroom's to make; neither changes a word of any story, lowers
   the two-newsroom bar, or writes anything. *A government's publicity is
   not offered* (`lib/publicity.mjs`): a headline whose subject is somebody
   who governs in India and whose verb is a ceremony — inaugurates,
   launches, flags off, offers prayers, thanks, shares a post — or only
   speech. For every government: a chief minister of any party cutting a
   ribbon is cutting a ribbon. Kept, by the same rule: what affects people
   though it was said in a speech (a law, a price, a job, a death, a
   probe); what somebody else made of the ceremony ("…draws criticism",
   "Opposition questions timing"); what is said to a court or a House; a
   State taking on the Centre; another country's government. It is decided
   of the story, not of each headline — a story goes when every newsroom
   told it as the ceremony, and where one did not, that one's headline is
   the one shown and both newsrooms stand behind it. Measured before it was
   switched on: 30 of 703 headlines in fifteen editions, every one read,
   and none of the 43 the owner had posted. What it removes is in the
   run's log under "a government's publicity". *More of the desk for those
   in power being made to answer* (`beat.json`): the beat's share of the
   India desk is half, from two fifths; its lists are longer; and "the
   opposition's case" is a subject. On the same headlines, 31 of 134 are on
   the beat, from 25. *What was refused in the same conversation and stays
   refused:* a headline is not reworded to lean, a claim is not carried on
   one newsroom's word because it suits, and nothing is written as comment
   and printed as news. *Next:* read a week of the rejection log for the
   publicity rule's mistakes in both directions.

19. **Which has gone out, at a glance (2026-12-08).** The owner: "once we
   post we need to know which is posted and which isn't — either the news
   goes once posted or shows a different colour". The Today list already
   put posted rows under a Posted heading, but a posted row was the colour
   of every other with a small faint pill. Now the whole row is coloured —
   paper for what is still to decide, amber for approved and waiting its
   turn (or sent), green for posted, with the time it went out — and the
   three colours are named at the top; the round-up's two posts the same.
   *Next:* the approval issue on GitHub still lists a posted post exactly
   as it lists the others (it is rewritten when an edition changes, and a
   post going out changes the record, not the edition); if the owner
   approves from there rather than from the app, it should mark them too.

20. **What the owner says about a post (2026-12-08).** "Some news still
   don't have details. I need an option to give feedback in each news and
   then you can learn from it and make the next news better." Under every
   post in the app there is now a row of things to say with one tap — no
   details, details wrong, picture wrong, headline unclear, not news, old or
   a repeat, good, something else — each an issue GitHub is handed with the
   words as its title, and room for the owner's own. `feedback.yml` writes
   it to `data/feedback.json` with the story as it stood (cards, where its
   lines came from, whose addresses its reports had), answers and closes
   the issue. It cannot post and changes no post. *How it is learned from,
   and by whom:* nothing here learns by itself. At every reading of an
   edition the remarks not yet answered are read first
   (`node automation/feedback.mjs --waiting`); the post is put right if it
   is still on offer; the cause is found and given a rule and a test; and
   the remark is answered in plain words (`--answer <id> --say "…"`), which
   the app shows under the post. *The first thing it says:* of 41 posts on
   offer that evening, nine had no second card and two had only another
   newsroom's headline — and in eight of those eleven every report's
   address was an aggregator's, which is not read (`lib/reading.mjs`,
   `isRoundabout`). *Done the same evening:* the article behind an
   aggregator's address is found (`lib/roundabout.mjs`) and read, and a
   feed's address is no longer cut at 400 letters — which had made the
   address of nothing out of 196 of that hour's 645. Asked from a runner
   (`probe-roundabout`): all 31 addresses asked about were found, and 13 of
   40 stories that had no address but an aggregator's could then be read.
   The other 27: Reuters and AP refuse a machine (not asked about any
   more), Dawn, the Guardian and NDTV answer 403, and a PTI page is not
   recognised as an article. *Next:* (a) Dawn's own feed, if a runner can
   reach it — a feed's summary is a second card even where the page is
   refused; (b) what a PTI page looks like, so it is read; (c) a wire's
   report as another newsroom printed it, where the wire's own page is
   refused; (d) count remarks by kind each week and say what changed
   because of them.
   Later the same evening the owner asked for the options to be the ones
   that are needed — "better picture, more details" — and that pressing one
   reaches whoever acts on it. So a post still to decide now has **Fix it
   now**: More details · Better picture · No picture · Remove — not news ·
   Remove — old or a repeat. Each is done by itself in about two minutes
   (`revise.yml`; "remove" is new there and takes the post off the list,
   saying why) — and each is also written down as a remark, silently, by
   `feedback.yml`, because what keeps being asked for is the thing to fix
   where it starts. What cannot be done by itself is told: Details wrong ·
   Headline unclear · Good · Something else. A remark is written down once
   however often the writing is tried (`keep-feedback.sh` starts again
   from main; it waits in nobody's line). *Still two taps:* the app holds
   no credential, so GitHub's own Create button sends it. One tap would
   need a key kept on the owner's phone that could also approve posts —
   the owner's decision, not made here.
   *The first morning after (2026-12-09):* the edition was made in three
   minutes, 21 of 25 articles read, one post of 25 without details where
   the evening before had eight of 41. The aggregator answered "too many
   requests" to two of six questions — it is now asked once more after a
   pause. And reading more articles from more newsrooms put more of their
   habits on cards: a wire named at the head of a sentence ("According to
   PTI"), a dateline in ordinary letters ("New Delhi: "), "The meeting
   assumes significance…", what somebody "is said to have" done, a speaker
   by one name with what he is before the verb, a third person's private
   life in a story about something else — each has a rule now. So have a
   death and a suicide on one newsroom's word, two markets put together as
   one story, and a headline that lost its apostrophes. *Only caught by
   looking, still:* a picture with a caption burned into it that names an
   agency ("Screen grab from video tweeted by @…") — the next thing to
   build is to see that strip in the pixels and cut it off — and a picture
   of the wrong thing (a measles vaccine vial on a tuberculosis story).
   *The same morning, what was added through the night* (read at 7 am,
   after it had been superseded by the midday edition — so the owner never
   saw it, and the lesson is to read whatever is ON OFFER first): the
   worst was a Nipah headline over a feature on prices, two reports joined
   because both said "all", "no" and "Telangana". Those words are no longer
   what a story is about, and an article is used under a headline only if
   it is that newsroom's own or says, near its top, a third of what the
   headline says (`isAbout`, lib/secondcard.mjs). Also now by rule: a
   columnist's "should" is comment and is not the headline shown; an essay,
   a list of the year's searches and what is "to open" do not stand on one
   newsroom; a headline that shouts a word (NEW, ADMITS) is a teaser; one
   sum of money given two ways is not offered; a sentence cut off, a list,
   "did not return messages", who paid for the reporter's journey and whom
   somebody was interviewed by are not lines. *Still only caught by
   reading:* a name nobody has introduced where there is no title and no
   verb of saying ("Pinki’s relatives", "against Ghuman", "Akib had taken")
   — the commonest fault left; a speaker label on one newsroom's word
   ("Mandhana: …"); another airline's aircraft on a story about two
   airlines; a placeholder graphic that says NEWS.

   *The 9 am read of 2026-12-09.* Three rules: a catalogue of goods with
   the year in brackets and the toss of a match are not news
   (`lib/select.mjs`, `JUNK`); where two newsrooms count the dead
   differently, the headline that says what is *confirmed* is shown
   (`countsDiffer`, `confirmedCount`, in `bestWording`). A headline can now
   be changed by hand without losing the picture — the photograph is taken
   back off the lead card already drawn. Still only caught by reading: a
   file picture of an *earlier* event (a television showing a launch dated
   the 4th on a story of the 9th; a market board showing another day's
   6.6% fall). A wire picture's own number gives its day ("AP26308…" is
   day 308), but on the seven such pictures so far most old ones were
   ordinary file pictures of a person or a place, so age alone is no rule;
   it needs "the headline is about something that happened today" beside it.

   *The 10 am read of 2026-12-09.* Three more: a minister's call paid
   abroad with only words to show for it ("meets …, reaffirms commitment")
   is publicity (`lib/publicity.mjs`); the state broadcaster is no second
   newsroom for a named Union minister wherever he is (`itsOwnVoiceOn`);
   where a company means to sell next ("expands … into", "targets … market")
   does not stand on one newsroom. Measured and NOT made a rule: a second
   "newsroom" whose owner nobody here can name (a trade magazine carrying
   the press release) — 31 stories so far rested on one known owner and such
   a site, and only 6 were taken back; most were Live Law, Cricbuzz, Rediff.
   Naming those owners in `lib/outlets.mjs` is the next step, then the rule.
   Still only by reading: a promotional graphic with words in it used as the
   picture; a publication named with "speaking to Country Life" (a pattern
   for it would also drop "speaking to BJP workers"). The Reel test picked a
   post the owner had lined up that hour and failed; it now passes over the
   posts lined up or posted in its edition.

   *The 11 am read of 2026-12-09.* A newsroom counting its findings ("The
   10 most interesting findings") is a list, and what a country "needs, not
   just … must step in" is an essay (`JUNK`, `OPINION`). The BBC's picture
   came with BBC NEWS across its corner: a story found behind an
   aggregator's address has no picture from the feed, so the article's
   og:image was used, and that is the copy the BBC marks for sharing. It is
   now asked for without the mark and never used with it
   (`lib/articleimage.mjs`, `withoutItsMark`) — the first fault the
   roundabout itself brought in; other newsrooms' og:images may be marked
   too, and are only caught by looking. Still by reading: celebrity talk
   carried by two newsrooms ("X says his father treats him like
   competition"), with the father's biography as its cards.

   *The evening edition of 2026-12-09* (18 stories: 4 taken back, 9
   corrected). Seven small rules: a mark set before a headline ("🔴") is
   taken off where the feed is read; a group's trade pages are the group
   (`canonicalSource`); a department's advice does not stand on one
   newsroom; two sentences run together before an acronym are not a line;
   "U.S." after a dash does not end a sentence; a cut from a bulletin
   ("EN-20261209-104109-104254-CS.jpg") is not a photograph; a trade page's
   name is not laid over its picture. NOT yet a rule, and the fault that
   matters most: **two different stories counted as one** — "Stalin defends
   DMK's support for Delimitation Bill" beside "DMK will support FCRA bill
   if…: MP A Raja", and a look-out circular beside a tax-probe plea, both
   in the same court about the same party. Each stood on one newsroom and
   passed the two-newsroom bar. The clustering puts them together on
   shared names; what would part them is the thing each headline is about
   (which Bill, which order). That is the next rule to build, measured on
   the editions on file before it is switched on. Also still by reading: a
   label that carried the subject, taken off ("Nipah Virus | Telangana
   Health Dept issues precautions to be taken").

   *The 1 pm read of 2026-12-09.* A company's announcement carried for a
   fee is known once the article is opened — the service that was paid
   signs the first line ("(NewsVoir)") — and a story whose headline came
   from one is then not offered (`aPaidRelease`, in `shortlist.mjs` after
   the reading); "Reaffirms Long-Term Commitment" is a release's wording;
   an essay that opens "Giving … room to lead" is comment; a line that
   begins inside a title ("The Revenge' has claimed…") is not a line. A
   third pair of different stories counted as one (a pet-food maker's
   release beside a games fair, both "at Invest Telangana Global Summit"),
   and a pair of newsrooms that flatly disagreed (he will visit the temple
   / no temple visit): both are the same missing rule — what each headline
   says happened has to be the same thing.

   *The 3 pm read of 2026-12-09.* A minister's address is publicity under
   an office or an initial too ("EAM Jaishankar links…", "…: S Jaishankar At
   JNU Summit"), and "the world order" is not an order anybody gave; "the
   history of" a thing is an explainer; what one newsroom says a thing
   "poses" does not stand on it; a "Screenshot-2026-…" is a frame of a
   video. Still by looking: a company's logo as the picture of its news; a
   preview written as a question ("When will war be over, some Russians ask
   before Putin's marathon Q+A").

   *The 4 pm read of 2026-12-09.* What a speaker "sees" coming and what a
   district council did for itself do not stand on one newsroom. Still by
   looking: an illustration of another subject with a word across it
   ("SANCTIONS" over an oil pump, on a story about recruiting fighters), and
   a picture the card's crop cuts off at the neck — the crop should follow
   the face, which needs the photograph looked at, not its address.

   *The midday edition of 2026-12-10* (19 stories and two breaking ones:
   5 taken back, 13 corrected — read five hours late, the reader having
   been down from 02:45 to 07:20 UTC; the morning edition went unread and
   was replaced before anybody could approve from it). Six rules: how
   somebody took their own life is not a line; a standfirst that opens "It
   underscored…" leans on a headline that is not ours; a fight's press
   conference, a market at one hour of the day and a year-end list in a
   company's name are not offered; a headline dressed to be clicked on
   (`isTeaser`) does not stand on one newsroom. Still by reading: a line
   about ANOTHER state set after one about Punjab ("The state is preparing
   for its first Assembly polls since ethnic clashes…"), background about
   old incidents set under an accident, a private death in a famous
   person's family carried by two newsrooms, and a newsroom's mark at the
   very edge of a picture. THE READER ITSELF is the weakest part: it runs
   in a session that restarts, and a restart loses the booked read. The
   hourly check (7 am–11 pm UK) now also looks for anything built and
   unread; nothing covers 11 pm–7 am UK, when the morning edition is built.
   A check that runs on GitHub's own schedule — and holds an edition back
   from the app until it has been read — is the next thing to plan with
   the owner.

   *The 9 and 10 am reads of 2026-12-10.* One story was offered twice in one
   update, under four headlines no two of which matched. The desks now
   compare all that a story's newsrooms say of it with all that another's do
   (`oneStoryToldTwice`, in `lib/sections.mjs`), leaving out the words every
   parliament or court story shares; on thirteen editions it finds four true
   repeats and nothing else. Three small ones beside it: "facing a
   reckoning", a first person's own account, and a speech "set to" be made.
   This is half of the rule the last two days kept asking for. The other
   half — two DIFFERENT stories counted as ONE — is the same comparison
   turned round (a story's own headlines must share its subject) and is
   next. Still by reading: celebrity talk in a promotional interview under
   "X says, '…'"; a stock graphic with words in it; a caption cut off at a
   picture's edge.

   *The 11 am read of 2026-12-10.* Nine stories; one off, four put in order,
   one picture taken off. This read came late: the owner had lined up eight
   posts by 11:24 and three of them were among the nine. A lined-up post is
   pinned and cannot be corrected, only reported — so the owner was told of
   one (a drawn picture of two flags and cargo ships, and an office given to
   a man who may not hold it) with the way to stop it. Two rules: a first
   line that says somebody "also" did a thing, or "added" it, leans on a
   sentence left in the article (`standfirst`, in `lib/voice.mjs`; five
   first lines in 275 opened so and all five leaned); and "per the news
   outlet", "told ARSTechnica" are another newsroom's reporting retold
   (`citesANewsroom`). Measured and NOT built: refusing a first line that
   opens "The <thing> was…" when the headline has no such thing — eleven in
   275, and most were good lines ("The attack took place on Tuesday…").
   Still by reading: a drawn or staged picture (flags, a hacker's hands, a
   logo); an office or title that is wrong in the newsroom's own line; a
   name misspelt in the only headline; a story on one newsroom that is
   itself retold from another's. What this read shows is wanted most: the
   reader has to finish BEFORE the owner sees a story, or the app has to
   say "not yet checked".

   *The evening edition of 2026-12-10.* Eleven stories; three off, five
   corrected, one picture taken off. The find of the day was not on a card.
   "Russian investigative journalist sentenced…" carried the owner's private
   warning "you already posted this story today", under a story about a
   nuclear plant: the two share one word, and "Russian" was in three of the
   day's headlines — few enough to pass for a subject. `subjectsOf` now
   leaves out countries and nationalities, as the test inside one story
   already did. Measured on every edition: 48 pairs of stories stop being
   "one subject", and 47 of them are plainly two stories (a school shooting
   in Canada and trade talks with Canada). The same test is what the desks
   use to skip a story "already taken" — so stories were being dropped,
   unseen, for sharing a country with another. This is most of the long-
   promised other half: two different stories counted as one. Beside it:
   a ruling a court has not yet given is not news (eight headlines in 608,
   all previews — "to decide today", "to get federal sentence"); a line
   that lost its verb ("They briefly flirting with…") is not a line.
   Still by reading: a consultancy's own survey told by trade pages; two
   frames of a broadcast for a picture under a headline ending "- Watch";
   one side's argument at length on a court card; a name the cards never
   give in full.

   *The 1 pm additions of 2026-12-10* (the first build with the country
   rule: eight stories from six desks, none of them a repeat of another).
   Two off, three corrected, two pictures off. A story lined up to post at
   13:34 was offered again under another newsroom's headline, with no
   warning: the two leading headlines share one word. The "already posted
   today" check (`followsUp`, in `shortlist.mjs`) now holds EVERY headline
   the story's newsrooms gave it against what was posted or lined up, as
   the desks do among themselves. And what a board or a council "was told"
   does not stand on one newsroom. The other find is the one this list has
   named for three days and it is still by reading: ONE NEWSROOM'S HEADLINE
   OVER ANOTHER'S STORY — "Rubio warns UK over under-16s social media ban"
   above three lines, all the BBC's, about the regulator's guidance, none
   of which names him. Measured and not built: "the headline names somebody
   no line mentions" finds 21 in 226, nearly all good posts (a place, a
   surname the lines give in full). What would catch it is the comparison
   the desks make turned inward — the headline a card wears must share its
   subject with the article its lines were read from — and that is next.

   *The 2, 3 and 4 pm additions of 2026-12-10, a breaking story and the
   round-up* — read together at 4:25 pm, because the 2:12 pm read was lost
   to a restart of the reader and the hourly check after it was lost the
   same way. Twenty-nine stories; eleven off, thirteen corrected. Nothing
   had been lined up from them in the gap, which was luck. Rules: on the
   sports and entertainment desks a headline that is what somebody said to
   an interviewer is not offered (`isSomebodysSaying`; seven of the 47
   stories those desks had offered, all seven talk); "What's next?" and a
   newspaper's "briefing" are explainers; an attempt at self-harm is
   refused with its method, as a suicide's was; and a line whose weekday
   and date cannot both be right ("on Tuesday (December 10)", a Thursday)
   is refused (`dayAndDateDisagree`). Found and NOT yet mended: one Nobel
   lecture was offered on two desks two hours apart — the two headlines
   share the laureate's name, which the test counts as a subject only
   while it is in two to four of the day's headlines; on the day of the
   ceremony it was in more. A name that is in MANY headlines on one day is
   the day's biggest story, which is exactly when it is offered twice. And
   "Britain secures $717 million in India deals" was offered after
   "India-UK Trade Ties Get £500 Million Boost" had been posted: one
   announcement, two currencies, two names for one country. Still by
   reading, too: a caption strip along the bottom of a picture; a drawn
   robot; one newsroom's headline over another's story (again — the truce
   over Beijing's conference); a company's position on a rule that binds
   it. The gap itself is the lesson that matters most: the reader is one
   session that restarts, and nothing stands in for it.

   *The morning of 2026-12-11.* The 3 am read was lost: the reader restarted
   and was next awake at 06:39, by which time the owner had posted one
   story, lined up three and pressed "No details" on two — all from an
   edition nobody had read. The three were sound, by luck. The two had no
   second card because one newsroom's page answers 403 and the agency's is
   not a page that says it is an article; asking again got the same. So:
   NOTHING UNDER THE HEADLINE IS NOT OFFERED (`shortlist.mjs`; 49 of 338
   stories had been, and the owner had said so three times) — a breaking
   story excepted. The midday edition was read at 07:10: five off, eight
   corrected. New by reading: a son called by the surname he shares with
   his famous father, on cards that never give his first name — "Wade
   allegedly inflicted…" under "Dwyane Wade's son charged"; two newsrooms
   that disagree about WHO a headline's noun is (the professor arrested, or
   the professor who died); an Indian state as the only word two stories
   share, taken for a subject as a country was ("Bihar"). And one
   correction of the reader: the day before it doubted "UK Chancellor John
   Healey" to the owner, on what it remembered; the next morning's story
   showed the Chancellor in Delhi. A doubt about who holds an office is
   worth raising only with what today's reports say.

   *Later that morning, with nothing to correct:* a state or a city is where
   a story happened, as a country is. Measured on every edition: 27 pairs of
   stories stop being "one subject" — two Odisha stories, two at the Delhi
   High Court, a Punjab death and a Punjab bail hearing — and all 27 are two
   stories; a man's death and what his wife said of it are still one. The
   India desk, where nearly every headline names a state, had been skipping
   stories for it. And an interview is talk on any desk when its headline is
   a quotation and then who "reveals" or "recalls" it; on the entertainment
   desk, when it opens on a name and "says".

   *The owner sends a post on X (09:00 that morning).* Twice, with "can you
   make a news on this". Nothing here can open X; `probe-post.mjs` asks X's
   embed from GitHub what one post says and holds, and reads the feeds for
   the same story (touch `.github/probe-post-now`, last line "post: <url>").
   The first was a commentary account's claim that no newsroom had, and
   whose point — that an election body had "just rebranded" duplicates —
   was a term of long standing: not printed, and the owner told why. The
   second was a real Bill, already on offer since 7 am under a newsroom's
   headline, with the very line the owner wanted dropped that morning for a
   doubled word; it went back with the one word taken out. A post is not a
   report, and the answer to "make news of this" is always: who has
   reported it?

   *The 9 am additions.* Six; two off, two corrected. A headline that says
   it explains ("…- explained") and the markets as they stand at one hour
   are not offered. Found again, not mended: an explainer of a story
   already on offer was added an hour after it — the test for one story
   told twice holds a new story against every headline of those taken IN
   THE SAME RUN, but only against the leading headline of those already in
   the edition. And a story four newsrooms carry had no article that could
   be read: one page answers 403, two do not allow it, one is not a page
   that says it is an article — its second card is another newsroom's
   headline, which is all there is.

   *The 11 am additions and the evening edition.* Six added at 11; three
   off (a police shooting whose lines were all about the victim's sister,
   a minister's statement abroad, a ministry's own figures), two set in
   order, a field of glowing binary digits behind a company's name taken
   off as stock art. Nine in the evening edition; three off — a company's
   exchange filing that stood on one newsroom and a LinkedIn repost of it,
   a highlights video whose one line was "Watch the highlights…" under a
   picture that says HIGHLIGHTS, and an interview about a family's private
   life that the talk rule missed because its verb was in capitals
   ("…’: Seema Sajdeh Recalls…"). The rule now reads the verb in either
   case, and on the sports and entertainment desks a headline that opens
   on a name and "reveals" or "recalls" is the same interview without the
   quotation (two of 272 headlines, both talk). A line that said the
   first line again was taken out of another.

   *Saturday morning (2026-12-12).* The builds were down from 02:30 to
   07:27 (item 25). Read since: the rebuilt edition (21; 3 off, 15 fixed,
   8 pictures off — a screenshot, iStock, a festival poster, one marked AI
   GEN, a file picture of another outbreak, a newsroom's branded graphic, a
   product shot, a film still), three breaking stories, and the 8:30, 10
   and 11 am additions (26; 13 off). Mostly government publicity and talk
   again — a minister handed a rifle, a minister's birthday call, a judge's
   speech, a leader's speech abroad — and two kinds new with the
   independent newsrooms: an awards evening and a company's filing printed
   word for word by The Wire and The Tribune. Measured on every edition:
   19 of 235 stories had one headline between their two newsrooms, most of
   them The Straits Times printing Reuters, or two papers printing one
   agency's copy — one report counted twice. `oneReportOnce` counted a
   reprint once only for India's wires, by design, and widening it takes
   about one world story in eight. Asked, the owner said "Count reprints
   once": a long headline printed letter for letter by two sites is one
   report now, and Reuters, AP and AFP are wires beside PTI, ANI, IANS and
   UNI (on what was offered: India 6 of 101, World 11 of 85 would have
   stood on one newsroom). Built: a post whose only line is another newsroom's headline
   for the same thing is not offered (`nothingUnder`; five of 294, all of
   the kind).

   *The afternoon (2 to 4 pm) and the round-up.* Eighteen added; ten off —
   mostly talk: a party's press conference, a row of quotes, a politician's
   message, an unnamed official's account of intentions — and two
   organisations' own releases, a social-media row, one newsroom's
   conference, and a bombing told again beside its breaking story. One
   headline over another newsroom's story again (a leader's criticism over
   a party's welcome of the same scheme), and one card whose first line was
   another newsroom's headline about another player. The round-up drew
   "India-Bangladesh" off the edge of its frame: `ruFit` sized a headline
   only by how many lines it took, and one long word is a line however it
   is wrapped. It now also shrinks until every line fits, and the
   round-up was drawn again.

   *Saturday afternoon (2026-12-12): the evening edition, 1 and 2 pm, and
   the round-up.* The evening's 12:00 build was approved before it was
   read — one post, kept by the owner. Read since: 8 off at 12:00 and 5
   fixed; at 1 pm 2 off (a leader's profile on X, one agency's feature
   carried by a paper that prints it), 2 cards' lines fixed (a fragment, a
   line written to the reader) and 3 pictures off (a 2022 police file
   picture, a photograph of another match, a made-up quantum padlock
   illustration); at 2 pm 3 off (an MLA's speech praising the government,
   whose lines disagreed on which Bill; a student body's own office-bearers;
   a player's podcast claims) and the Serbian blast's headline changed to
   the newsroom's that gives the toll. The round-up's eight frames fit.
   *Built:* on the sports and entertainment desks a quotation and then who
   "claims", "says", "admits" or "insists" it is talk (`A_QUOTE_AND_A_CLAIM`;
   three of 2,023 headlines offered or posted, all talk) — but not a win
   ("claims maiden title", "claims the Ranji Trophy").
   At 3 pm, 7 added; 3 off — politicians trading words over Jinnah under
   one newsroom's headline with another's lines (Imran Masood's remark,
   Yogi Adityanath's attack: two stories as one), the Prime Minister's
   Canada visit told as the trip, and a match preview — and 2 pictures
   off, both file photographs from a party's rally (a lotus on the stage
   behind a data-breach story; a campaign banner behind a policy one).
   *Built:* the Union's own on a trip abroad, told as the trip, is
   publicity (`UNION_ABROAD` in lib/publicity.mjs): four of 2,024
   headlines, all the Canada visit; a pact signed, a protest, a row,
   something that happened or affects people keeps it. *Next:* a
   headline must be about what its lines are about — one newsroom's
   remark and another's reply are two stories.
   At 4 pm, 8 added; 4 off — a party's possible third front read from an
   MP's remarks, two MPs' legal notice — and two stories already on offer
   added again: "Belgium government collapses…" beside "Belgian government
   collapses…", and "Several killed in Serbia explosions" beside "…blasts
   at Serbian explosives factory" (the first of each pair was kept where
   it had the newer facts). Each pair was one word apart, and the word was
   the country. *Built:* a people is its country when words are counted
   (`PEOPLES` in `normalise`, select.mjs) — not "Indian" or "American",
   which nearly every headline here is one or the other of. Measured on
   every edition: three more pairs held to be one story, these two and two
   withdrawn stories of the one Canada visit; none wrongly.
   At 5 pm a breaking story, withdrawn: "India-US May Announce 'Substantial
   Completion' Of Trade Deal At G20…", every newsroom's headline a "may",
   a "good chance", a "likely?", from an unnamed official, a day after the
   Secretary of State said no announcement was scheduled. *Built:* a story
   that every one of its newsrooms tells as what may happen is not breaking
   (`aboutWhatMayHappen`, used by the watch in shortlist.mjs). Measured on
   all 31 breaking stories made: this one and "Russia Unlikely to Weigh
   Deal to End Ukraine War Until Spring, CIA Chief Says", and nothing else.

   *Sunday morning (2026-12-13).* The morning edition (57) and its
   additions were built from 02:30 and not read before the midday took
   their place at 07:00; read since: the midday (7, then 5 more at 08:00 —
   4 off: two of the Vice-President's talk to company bosses, a campaign
   rally not yet held, a ceremony of flowers; a stock photograph off) and
   two breaking stories (a tiger recaptured, a court letting a wrestler
   compete). *Found reading them:* a post is numbered among its desk's
   posts, not among its stories, and the two part when a story has no post
   of its own — the 08:00 addition gave a story none, and the reader's own
   list, which numbered by story, asked for "world-3" meaning one and
   withdrew another (both were to go; the reason was put right). Checked
   against every withdrawal since 2026-12-11: one other went to the wrong
   story, on 2026-12-12 at 12:00 — "Rahul Gandhi Asks Crowd If PM Modi Has
   Worked For Women…", with a reason written for a minister's joke; that
   edition is closed and nothing wrong was posted from it. *Built:*
   `withdraw(…, { expect })` and `dv.mjs withdraw --expect "<words of its
   headline>"` refuse a post whose headline lacks the words meant, and the
   command now says which headline it took. And a remembrance is publicity
   (`REMEMBRANCE` in lib/publicity.mjs): those who govern paying or
   offering tributes, homage or wreaths, a list of them before the verb,
   and a place before a governor's office ("J&K LG"); the attack it
   remembers is not read as something happening. Measured on 2,024
   headlines offered or posted: the three headlines of that story, and
   nothing else.
   At 9 am, 9 added to the midday; 4 off — two of them stories already on
   offer as breaking stories, under other headlines (the tiger to stay at
   its rescue centre, after "recaptured alive" at 03:30; Vinesh Phogat's
   special hearing, after the court let her compete at 08:00), a star
   praising another's film, a preview of the Trump–Xi meeting — a line
   that was a politician's jibe with nobody named, and a product shot.
   *Built:* a breaking story offered in the last day is not offered again
   in an edition (`onOffer` in `selectDesks`, gathered in shortlist.mjs):
   a breaking story is not part of an edition, so the rule of one story
   per subject never saw it, and the looser check against all that was
   offered missed both (one headline wrote "HC", the other "High Court").
   It asks `oneStoryToldTwice` of every headline of both — with how common
   each word is taken from everything offered (`dfWide`), because one
   edition's headlines make "Trump" or "TMC" look rare: measured so on
   every edition, 6 of the 10 it caught that way were different stories
   sharing one such name, and 1 of 9 the wider way (a US–Vietnam trade
   story held to the India–Canada pact).
   At 10 am, 10 added; 5 off — the India–Canada pact told again (the new
   rule did not see it: after a week of it, "Canada" and "trade" are common
   words, and what is left in common is too little; left to the reading
   rather than loosened), two ministers opening a facility together, a
   minister's conference speech, a bank's forecast whose first line was
   another story's, and the Serbian blasts again the morning after they
   went out — and two pictures off (a Bihar flood file photograph on a
   Kerala boat story; a whisky glass on a distiller's results). *Built:*
   two or three who govern, listed before the ceremony, are publicity as
   one is (`TOGETHER` in lib/publicity.mjs), and Jitendra Singh is among
   the ministers named. Measured on 2,029 headlines: these two, nothing
   else.
   The evening edition (12:00, 11 stories): 6 off — five politicians'
   exchanges (a party's press conference on the trade deal, a chief
   minister answering the leader of the opposition, a former chief
   minister answering a chief minister's claim, an MP's statement whose
   last line was another story's, two parties over seat-sharing) and a
   headline cut off by its feed: "…helping scientists identify at least
   nine" (The Economic Times, 105 characters). *Watching, not built:* two
   of the four Economic Times headlines seen in any edition stop at 105 or
   106 characters in mid-sentence ("…to tackle India's obes"); the third is
   169 and whole. Too few to write a rule from — The Times of India's was
   written after three — so it is counted as they come. Two pictures off:
   a company's logo on a screen of code, and a newsroom's watermarked
   picture of a church.
   At 1 pm a breaking story, withdrawn: "Serbia mourns as factory
   explosions death toll rises to 13" — the blasts went out as a Reel at
   01:46, and a toll going from 11 to 13 is not breaking. The watch asks
   whether a breaking story was told already of its leading headline only,
   which shared two words with the Reel's; three of its other newsrooms'
   headlines would have been held told. *Tried and not built:* asking it of
   every headline instead, measured on all 35 breaking stories made, would
   have stopped 9 more — 7 of them wrongly (a space telescope held to a
   trainer aircraft, a cricketer's retirement to a veteran's death, the
   tiger's recapture to its eighth day loose, which was the news). Left to
   the reading. Six added at 1 pm; one picture off (a screenshot).
   At 2 pm, 9 added; 2 off — "Telangana Lok Adalat settles 1.95 lakh
   cases" stood on a second newsroom whose report was Haryana's Lok Adalat
   (the same national day, two states' counts; the picture was Haryana's),
   and a new foreign minister's vows. One picture off (a newsroom's own
   branded IPO graphic). The round-up's ten frames and its 30-second video,
   the first in the full-screen look, fit. *Found:* the owner's second Reel
   link (a Karnataka RTI activist's murder, an MLA accused) was in none of
   the 1,982 items read that hour — national feeds carry a state's crime
   story rarely — so a Reel request for a story the desks never saw can
   only be refused. *Next, if the owner wants it:* a Reel request with no
   story on offer looks for one in the newsrooms itself.

21. **Threads, with every post (2026-12-10).** The owner: "i want to start
   posting on thread and facebook at the same time when we post on
   instagram". One approval now means Instagram, then the Facebook Page
   (item 17), then Threads — in that order, in the one step, and neither of
   the other two can stop, delay or fail the Instagram post. *Built:*
   `lib/threads.mjs` (what goes, the words, the asking), thirty lines in
   `automation/publish.mjs`, `threadsId`/`threadsPermalink` in the record
   beside Instagram's, and `threads-check.yml` (reads, cannot post; touch
   `.github/threads-check-now`). A post's cards go as one Threads post of
   pictures with each card's description; a Reel as a video; above them the
   caption's own words, as many whole sentences as Threads' 500 characters
   hold, without the line of hashtags. Nothing is reworded and nothing is
   written for Threads. The round-up's Stories do not go: Threads has none.
   *Its own key.* Threads does not take Instagram's, so — unlike the Page —
   it did add a secret: `THREADS_ACCESS_TOKEN` (and `THREADS_USER_ID`, which
   may be left unset: the account is then asked for by the key). It is read
   by the one step that reads Instagram's and by the check, and a test
   holds every other workflow to not being given it. Where it is not set
   the publisher says once "Threads: not set up" and posts as it always
   has. *What was confirmed on Meta's own pages that day, and what was
   not,* is written at the top of `lib/threads.mjs`. Tested against a Meta
   that is not Meta (`fixtures/fake-meta.mjs` now stands in for Threads
   too): after Instagram and after the Page; an Instagram refusal sends
   nothing; a Threads refusal changes nothing; no key is ever printed.
   *Not working yet, and why:* there is no key until the owner makes one —
   the app needs the Threads use case, the owner's Threads account added as
   a tester, and a key with `threads_basic` and `threads_content_publish`.
   A key lasts 60 days. *Next:* renewing the key from the weekly check
   (Threads allows it once a key is a day old; putting the new one back
   into the secret needs a credential this repository does not have, so for
   now the check will only say how many days are left); "also on Threads"
   on the app's Posted page; the pinned correction.
   *The same morning, found while looking:* Instagram refuses every request
   for a post's numbers — "(#10) Application does not have permission" —
   so of 61 posts none has ever been measured and the ranking has learned
   nothing. The key lacks `instagram_manage_insights`. One new key with
   that and the three Page permissions puts right both that and item 17.

22. **Read, or not yet (2026-12-10).** Every story is read for mistakes
    after it is made, by a reader that is one session and restarts. Twice in
    one day that showed: at 11 am the owner lined up three stories before
    the reading reached them, and from 2 to 4 pm nothing was read at all —
    and the app looked the same either way. So the edition now carries how
    far the reading has got (`checkedAt`, written by `automation/checked.mjs
    --shown` at the end of each read: the time of the newest story in the
    copy that was read, never "now"), and the app marks every row still to
    decide that is newer than the stamp **Not read yet**, with a line under
    it saying to wait. Adding to an edition keeps the stamp, so only the new
    stories show the mark (`notReadYet`, `readUpTo` in `lib/edition.mjs`;
    the app says the same thing in `index.html`). It stops nothing: approval
    is the owner's. What it does not do is read — the gap from 11 pm to
    7 am UK has no fallback, and a reader that does not restart is still
    what is wanted.

23. **The Page has a key of its own (2026-12-11).** Facebook was built on the
    Instagram key (item 19: no second secret), and never posted: that key
    sees no Page, cannot be asked what it is, and the owner's Facebook
    account had no Page at all. Getting there would have meant making the
    Instagram key again with more on it — and a key made wrongly would have
    stopped the one thing that works. So the Page has its own key,
    `FB_ACCESS_TOKEN`: a person's key with the three Page permissions, good
    for sixty days once extended. Where it is set the Page is found with it
    and the Instagram key is never asked about a Page; where it is not,
    nothing changes. The Page need not be linked to Instagram: a key made
    for the Page that sees one Page has found it (`readiness`, `own`). It is
    read by the one step that posts and by its check
    (`.github/facebook-check-now`), which now says which key it asked with
    and how long it lasts. The owner's steps, as given: make the Page; in
    the Graph API Explorer choose the app, User Token, add
    pages_show_list, pages_read_engagement, pages_manage_posts, Generate,
    tick the Page; Access Token Tool → Extend; save as the secret. Threads
    is the same shape (item 21). Next: the weekly key check should warn for
    this key and the Threads one as it does for Instagram's.

24. **Threads switched on, and a key reaches only what is approved after it
    (2026-12-11).** The owner made the Threads profile from Instagram, added
    `threads_content_publish` in the app's "Access the Threads API" use case
    (it was offered — no second app was needed), invited daily_volex as a
    Threads Tester and accepted in the Threads app, made the key at the
    bottom of that use case's Settings tab and saved it as
    `THREADS_ACCESS_TOKEN`. The check said: @daily_volex, has
    `threads_basic` and `threads_content_publish`, good for 59 days, 0 of
    250 posts used. So the dashboard's key is already the long one: no
    exchange step. *Found the same hour:* two posts approved at 9.30, before
    either key was saved, went out at 11.30 and 11.45 to Instagram only —
    the 11.45 job started after the key was saved and was still handed an
    empty `THREADS_ACCESS_TOKEN`. A waiting run is handed the keys that
    existed when it was approved, not when it posts. So "the next approval"
    is the first that can reach a new service, and that is what the owner is
    told. The weekly key check now asks Threads about the Threads key
    (`GRAPH_OF` in `token-check.mjs`) and keeps a reminder of its own
    (`threads-key-expiry`), with the renewal steps as the owner did them.

25. **More kinds of newsroom, and what India is talking about (planned
    2026-12-11).** The owner: "currently you are only using media and the
    media are baiased … can we go with the trending in x app as well … can
    we go to world monitor repo … i want the best". *What was looked at.*
    World Monitor (koala73/worldmonitor) is a map dashboard that writes
    AI-synthesised briefs from its feeds, under AGPL-3.0: the writing is
    what this channel does not do (nothing is written or reworded here), a
    dashboard is not a post, and its code would bind this one — so its idea
    (many sources, each labelled with who owns it) is taken and its code is
    not. *What can be read from where the channel runs* (probe-sources.yml,
    12:00 UTC): Scroll, LiveLaw, Bar & Bench, Deccan Herald, Newslaundry,
    Alt News, Mongabay India and Frontline each publish a feed that answers;
    The Wire, The News Minute and Article 14 answer only through Google
    News; The Telegraph and The Tribune refuse (403). India's X trends are
    readable from getdaytrends.com (trends24 refuses), and what India
    searches for from Google Trends' own feed. The trends that hour were
    mostly party hashtag campaigns, of every side — which is the reason a
    trend is a lead and never a report.
    *Step 1 — independent newsrooms as sources of their own.* Today they
    reach the channel through one Google News search, counted as one feed,
    so a story only they report never has two newsrooms. Each becomes its
    own feed, chosen for who owns it (reader-funded, court reporters, a
    fact-checker, an environment desk), not for which side it takes; the
    two-newsroom bar stays, and two outlets of one owner (The Hindu and
    Frontline) still count once. Before it is switched on, the shortlist is
    built with and without them on GitHub and the difference per desk is
    printed — a desk that floods or empties is fixed first.
    *Step 2 — what India is talking about, as leads.* Hourly, the X trends
    and Google's searches for India are read and each is matched against
    the newsrooms' headlines. The owner's app gets a private list,
    "Trending now": each trend, whether any newsroom has reported it, and
    the story on offer if there is one. A story on offer that is trending
    is marked "Trending" and moves up. A trend no newsroom has reported is
    never posted; a fact-check of a viral claim by Alt News or BOOM is a
    newsroom's report and can be. Nothing is posted that was not; the
    owner's approval is still the only way out.
    *The first trial (13:28 UTC, trial-sources.yml, one evening build
    with and without nine candidates):* the India desk went from one new
    story to four — a Supreme Court stay in a dispute between a state
    telecom company and a religious foundation (Deccan Herald, Bar and
    Bench, LiveLaw), a court's order in the Delhi riots conspiracy case
    (Bar and Bench, LiveLaw), a historian withdrawing from lectures after a
    campaign against him (Scroll, The Wire) — and nothing was pushed out.
    Switched on only when the owner says yes. *Switched on the same
    evening* ("Go ahead"): the nine are in `feeds.json`, the Google News
    search that carried them now carries only the three that refuse this
    reader (The Tribune, The Telegraph, Article 14), Alt News and Mongabay
    India are in the owners' register, and a test holds every newsroom read
    directly to having its owner on record. `feeds-trial.json` is empty,
    waiting for the next candidate. Step 2 (trends as leads) is next.
    *Step 2, built the same evening.* `lib/trends.mjs` reads X's list for
    India (getdaytrends) and Google's searches for India, twenty of each,
    and holds each against the headlines the feeds carried and the stories
    on offer: a hashtag is read as its words ("#CMKamalYojana" → "CM Kamal
    Yojana"); a trend in another script is not guessed at; a common word
    ("punch") or a name that loses its words ("UP Congress") is not held
    against headlines; Google's own headlines beside a search are a second
    way to match. Every build writes `data/trends.json` (never from
    fixtures, never when measuring, never able to stop the build), and the
    app shows it under the day's rows as "Trending in India — only you see
    this": each trend on offer, reported but not offered, reported by no
    newsroom read ("so it cannot be posted"), or not in English; a row on
    offer that is trending carries a "Trending · <trend>" mark. Not built
    yet: moving a trending story up the list (to be measured first — a
    campaign can trend), and Alt News's and BOOM's fact-checks named beside
    a viral trend.
    *What it broke (2026-12-12), and what the first posts showed.* Every
    build from 02:30 failed after choosing its stories — "log is not
    defined": the trends step reached for a logger that lives inside
    main(), and the tests build from fixtures, which read no trends, so
    none had run it. No morning edition was made. It is handed the build's
    log now, cannot throw, and is tested as a build runs it. The rebuilt
    midday edition then could not be offered: a tech desk of one story too
    short to draw had no post, and `validate` refused the edition — a desk
    whose only stories were never drawable now offers nothing, rightly.
    The owner's first approval after the keys (IMF and Nepal, 02:32) went
    to the Facebook Page; Threads refused it — "The children with IDs …
    are invalid, nonexistent, or expired" — because the cards were put
    together before each picture was finished. Each is now waited for, and
    the stand-in for Meta refuses as Threads did.

26. **A Reel from a post on X, by its link (2026-12-12).** The owner: "when
    i share a video link from twitter i want you to get the video and make
    reel i want you to make it look like the best if there is something i
    need option to mask it and water mark it". The app's Today screen has
    a box, "Make a Reel from a video on X": the post's link, which story it
    is for (or "Find it for me"), parts of the video to blur (four corners,
    a top or bottom strip, the middle) and "Put @dailyvolex on the video"
    (on by default). It writes `/reel <link> [post] [hide:…] [nomark]` into
    an issue the owner submits, as every other request is; the workflow
    that changes posts (it cannot post) answers it with
    `clip.mjs reelFromLink`: X's embed is asked whose the post is, what it
    says and whether it holds a film; a news agency's or a newsroom's own
    footage is refused as before; the story is the one named, or the one on
    offer (in the editions the app shows) whose headlines share the most of
    the post's words (`storyForPost`: three, or two of a short headline).
    None, and nothing is made — a post is not a report, and the Reel goes
    under a newsroom's headline or not at all. Then it is made as from a
    story's own clip: whole, at its own speed and sound, under the headline,
    with "Video: @handle on X". Blurring (`HIDE`, `clipFilter`) is a boxblur
    of the area in place, strong enough that words under it cannot be read
    and within what boxblur takes (a radius over half the area's side
    refused to start on a real frame); the mark is drawn on the film in a
    corner that is not blurred. `/clip <post>` takes the same options. The
    Reel is offered by name (`<post>-clip`) and approved like any post.
    *A page of its own, the same afternoon.* The owner: "make a new page and
    i want to see the reel before i post it like it need headlines …
    everything should be in sync … make that page more profesiional". The
    app has a fifth tab, **Reels** (Today's box is now a button to it): three
    steps in cards — the video (link, Paste, and the handle read off the
    link: "it will say Video: @… on X"), the story (or found from the post's
    words), blur and mark (the film drawn as the parts that can be blurred,
    tapped on and off, and a switch for the mark); then "How it will look",
    which is the Reel's own frame drawn by `automation/clip-frame.html` in a
    phone outline, with the chosen headline, the credit, the film's place,
    the blurred parts and the mark laid over; then Make the Reel. What was
    asked is kept on the phone, so the page shows it as being made (Asked —
    Making… — Ready to watch), looks again every twenty seconds while open,
    and after eight minutes without a Reel points to GitHub's answer. Made
    Reels are on the page to watch with the sound on, with who filmed it,
    how long, what was blurred and whether it is marked, and are approved by
    name from there — or filled back into the form to be made again.
    *Asked twice and refused twice (2026-12-12, 23:26 and 23:30).* Each
    time the answer was "no story on offer is about this post", with
    nothing to say what the post said or which story came near — the
    owner could not tell what to pick, and neither could anyone reading
    the answer. It now quotes the post's words (or says it has none) and
    names the three stories on offer nearest to them by number
    (`closestStories`), and says where to choose one: the Reels page's
    second step. (The post was in Arabic, about the Serbian blasts: no
    English headline could share its words. Asked again for world-12 by
    name, it was made.)
    *More of the story, told as a newsroom tells a video story (the same
    night).* The owner, on seeing it: "i need a better way to do this it
    needs more about the story … also should look cool … like a media
    outlet story … make sure it works that way in our app". The Reel was
    the film and a headline over a third of the screen of empty paper. Now
    the story's own lines — the post's second card, each a newsroom's
    sentence, nothing reworded — come up under the headline one at a time
    as the film plays, each with the accent rule beside it, faded in; and
    the rule under the film is a track the film fills as it plays.
    `clip-frame.html` draws the frame with `line`s, `upto` and `track`,
    says how many lines it fitted (`window.dvInfo`, read back by
    `renderUrl`), and plays them in turn with `play` — which is what the
    Reels page's preview now shows, so what is seen before it is made is
    what is made. `buildReel` draws one frame per line; `clipArgs` fades
    each in at its time (`linesAt`: the first at a moment in, all of them
    by six tenths of the way through, never more than four seconds apart)
    and fills the rule (`fill`). Whole lines only, large enough to read: a
    first try set three lines at 32px on the phone's screen, too small, so
    two at 38px or more are set rather than three small. The headline is
    smaller where there are lines (80px at most). One frame and no fill is
    the frame held still, as before.
    *A look of its own, and a signature (2026-12-13).* The owner: "Change
    the look give me 4 best options … the whole design … our reel should
    have a signature". Four whole designs were drawn with the Serbian clip
    and sent — Paper, Full screen, Front page, Magazine — each with the
    signature it would close on; the owner chose **Full screen**. Every
    Reel is now made so (`look: 'full'`, the default; `'paper'` is kept):
    the clip itself, blurred small and grown again and darkened, fills the
    phone and moves under everything; over it a paper-coloured DAILYVOLEX
    ribbon (the signature), the kicker and headline in white on a shade,
    the clip sharp in its box lower down (`FULL_TOP` 540; a tall clip at
    most `FULL_TALLEST` 720), a track under it that fills in paper colour as
    it plays, who filmed it, and the story's lines on paper cards that fade
    in one at a time. No red on the dark — the owner does not want black
    and red. When the clip ends it is held on its last picture and the
    signature fades in for `END` (2) seconds over a blurred still from the
    middle of the clip (the first made ended on black, the clip's own last
    picture): DAILYVOLEX, "THE DAY'S NEWS, HOUR BY HOUR", "Follow
    @dailyvolex". The clip is never cut; its sound plays out, then quiet.
    `clip-frame.html` draws it in layers on a clear canvas — the frame,
    each card alone (`only`), the signature (`end`) — so nothing half-clear
    is laid twice over itself; `fullArgs` puts it together. The Reels
    page's preview plays the same, on a dark ground where the film will
    be, and the film's place laid over it steps aside while the signature
    is up (the frame says so with postMessage).
    *The round-up's video too (the same night).* The owner: "make the
    round-up video look the same". `videoSpec` asks for `look: 'full'`, and
    `drawRuReelFull` draws it: the DAILYVOLEX ribbon at the head of every
    frame, the progress bars in paper colour, the date, then "Today in 30
    seconds", each story's number and kicker in paper colour and its
    headline in white, and the same signature to close on — with the ask
    ("Know someone who missed the news today? Send them this.") on a paper
    card under it. The round-up stays type and nothing else — no photograph
    moves in it and nobody speaks — so where a Reel has its clip blurred,
    the round-up has warm light drifting slowly across a dark ground
    (`ruGround`, three soft glows that move with the second being drawn).
    The round-up's still frames (the stories) keep the paper look.
    *Each Reel in its own film's colours (2026-12-13).* The owner: "i want
    the look custom for each video" — and, asked whether to choose a look
    or have it match the video, "It matches the video". `filmColours`
    reads six small pictures from across the clip; `paletteOf` finds its
    strongest band of hue (weighted by how coloured and how bright each
    pixel is) and makes of it a pale tint (the ribbon, the cards, the
    closing words), a bright accent (the track as it fills, the kicker, a
    strip down each card's edge) and a dark ink (the words on the cards).
    Fire comes out orange, the sea blue, a pitch green. Never red — on the
    dark it is the black and red the owner does not want — so a red film is
    given amber; and a film with too little colour (night, smoke, a grey
    room) keeps the paper colours. The colour it was made in is recorded on
    the Reel (`clip.colour`, `clip.tint`) and shown on its card on the
    Reels page; the preview there says the colours come from the video when
    it is made, since the film is only fetched then. The round-up's video,
    which has no film, keeps its warm light.

27. **The Meta app is published (2026-12-12, about 13:35 UK).** Facebook
    took every post the app made and showed them only to the app's own
    people: a Page post made by an app that is still "Unpublished"
    (development mode) is seen by its admins, developers and testers, and
    by no one else, whatever its audience says — so the owner saw them and
    nobody else did. Meta asks for a privacy policy link before an app is
    published. The repo serves one (`privacy/index.html`: nothing is
    collected; deleting your data; contact on Instagram), and the owner put
    it in App settings → Basic as both the privacy policy URL and the data
    deletion instructions URL, then pressed Publish. Posts already made
    become visible too. The keys are unchanged, and so are the steps that
    post. Lesson: a post the API reports as made is not proof that the
    public can see it, so the first check of a new service is a look from a
    second, logged-out account. *Checked:* minutes later the owner opened the
    12:18 Abhishek post in a private window, logged out, and it was there:
    the caption and the carousel.

28. **A trending story is given a place (2026-12-12).** The owner: "make
    the news better with trending stories". *Measured first*, on the ten
    trend lists the builds had written down (171 trends, Dec 11–12):
    - Of the trends no newsroom read had reported, nearly all were not
      news: fan campaigns ("MUKESH GOWDA FOR BB10 TITLE", "JOONG DUNK OUR
      MELODY"), match fixtures, exams, weather, horoscopes, and a speech's
      slogan ("We Dream", "We Deliver"). Two were places ("Dera Bassi",
      "Prague"). So searching the web for what is trending would bring in
      noise, not news, and is not built.
    - The news that trended was already in the feeds: 68 trends matched
      newsrooms' headlines. What was missing was a place on the desk:
      "madras high court" (13 newsrooms), "Netanyahu" (11), "twisha
      sharma" (8), "deloitte payroll data breach" — reported, and not
      offered.
    - The trends that would push the wrong stories up were plain to see:
      every party's hashtags ("#CongressLovesJINNAH",
      "#BiharThanksAmitShahji", "#PMModiInCanada"), birthdays, and fan
      clubs' phrases in capitals.

    *Built:* `liftingTrends` (lib/trends.mjs) keeps the trends that may
    lift — a name on X (not a hashtag, not a phrase in capitals, something
    of four letters in it), a search on Google of two words or more, or a
    one-word search through the headlines Google put beside it.
    `trendingOf` says which of them a story is about, by any of its
    newsrooms' headlines — and none, whatever the trend, for a story about
    somebody who governs in India (`aLeaderAtHome`: the Prime Minister, a
    minister, a chief minister, a governor, of any party), because those
    are the trends that are bought. In `sortIntoDesks` a trending story
    that cleared every bar is given one of the places a desk keeps for
    what people pass on (`trendPlaces`: two on a desk of five or more, one
    on a desk of three or four, none on a smaller one). The front of the
    desk, the beat's places and every rule are untouched: nothing refused
    is let in. Every offered story that is trending says so to the owner
    (`trending`, and `trendPick` when that gave it its place), on Today
    and on the approval list. Nothing published says so. The lists are now
    read while the feeds are, rather than after the desks were filled. A
    measuring build (`--no-record`) uses them without writing them down,
    `--no-trends` builds without them, and `--trends-file` builds from a
    list (the sample build reads none). *Trial:* `.github/trial-trends-now`
    (`trial-trends.yml`) builds the same hour with and without them and
    prints what changes.

    *What the trial said (14:00 UK).* Run as the evening's next sitting, it
    had four stories left to choose from — everything else was already on
    offer — and nothing to change; so it now builds a whole day's edition
    from nothing offered. Run so (29 stories, 15 trends that may lift),
    nothing changed either: the one offered story that was trending, the
    Kolkata convoy attack, was already at the front of the India desk. What
    trended and was not offered was cricket, and the sports desk has two
    places — the first its lead's, and none kept for sharing. So a desk of
    two now gives its second place to a trending story where there is one
    (`trendPlaces(2)` is 1, taken from the front, which keeps its third).
    And each build now says, for every trend that may lift and is not on
    offer, why not (`whyNotOffered`): the rule that refused it, one
    newsroom only, about somebody who governs here, no place left on its
    desk, or no headline read is about it.

    *The third trial* found two faults of this change, both put right with
    a test that fails without the fix. The place a desk of two lends to a
    trend was, when no trending story cleared the bar, left to the places
    kept for sharing, so a one-newsroom story about a footballer's son took
    the sports desk's second place from a world title fight; it now goes
    back to the front by rank. And a headline Google put beside a search
    lifted a story on three shared words — a Telugu search for Ishan Kishan,
    beside "India vs Sri Lanka" headlines, was held to be about the two
    air forces' friendship; lifting now wants four words, or three that are
    most of the shorter headline (`closeStory`). What it said of the trends
    not offered: Ishan Kishan, Iyer, Chepauk — each in one newsroom's
    report only, which the sports desk does not take on its own; the rest
    match fixtures, a film, an exam paper, or nothing any newsroom read.
    What India talked about that day and had two newsrooms behind it was
    already on offer.

29. **A Reel's story found in the news (2026-12-13).** The owner sent a
    post about a Karnataka RTI activist's murder — an MLA accused, his son
    arrested — and was told no story on offer was about it: none of the
    1,982 headlines read that hour was, because national feeds rarely carry
    a state's crime story. The owner: "make the app such that when i paste
    the link and make video the video is made in our format".
    *Built:* when no story on offer is the post's, `/reel` asks the news
    itself (`lib/findstory.mjs`; `automation/shortlist.mjs --find`; called
    by `revise.mjs`, `findStory`). The post's words become up to four Google
    News searches in India over three days: its four most telling words, the
    words it names things by, and each name it writes as one ("Prabhu
    Chouhan"), so that a headline spelling a name another way is still
    found. Links, @names and what a post says about itself ("watch", "video",
    "BREAKING") are not searched; a hashtag's words are; a post in a script
    the newsrooms here do not write in is not looked up. What comes back is
    weighed exactly as an hour's feeds are — two independent newsrooms,
    talk, publicity, nothing already posted — and of what clears the bar
    only the story whose headlines are about the post is kept
    (`storyOfPost`: three words shared, and among them one the post names
    something by — two where it names three things or more, because a
    poster's capitals are not always names: "Activist" alone put "BJP MLA
    arrested in Uttar Pradesh after activist complaint" under the murder).
    It is added to the edition the app shows like an hourly addition, its
    article read, its cards drawn and its caption written, and the Reel is
    made under its headline in the full-screen look. The reply says it was
    searched for and added, as which post; the post stays on the list
    whether or not the Reel can be made of it. When nothing is added, the
    owner is told why (`whyNotFound`): the rule that refused it, one
    newsroom only, posted already, or nothing found. Two things are not
    as an hour's build has them: what was only offered earlier does not
    stop it (the story asked for may have been in the morning's list and
    not the midday's), and the one-subject-per-edition check is not asked —
    weighed against a search's few headlines, a word as common as "BJP"
    read as rare and held an unrelated story in the edition to be the same
    subject. The story still cannot be put in twice. Measured on a saved
    search only: Google News cannot be reached from where this is written,
    so the owner's link is the first live trial. The page waits fifteen
    minutes, not eight, before saying a Reel was not made.
    *The first live trial (15:23 UK).* The owner's link found the Bidar
    murder case — "court rejects the MLA's anticipatory bail", eight
    newsrooms — added it as india-18 with its cards and made a 77-second
    Reel, in three minutes. Two faults, neither the search's. The headline
    chosen was News18's, cut by its feed at 107 characters mid-word
    ("…Embezzlement Compl"); it was given another newsroom's whole headline
    and the Reel made again. That is the third headline seen cut at 105 to
    107 characters (two The Economic Times', "…tackle India's obes", "…at
    least nine"); of the 2,000 headlines in the editions kept, none other of
    that length ends mid-word. Still watched, not built: the cut word is
    found whole only in the story's lines ("complaints"), which are read
    after the headline is chosen. And the request's run, three minutes
    long, pushed the edition it had checked out over the 3 pm read pushed
    meanwhile — four withdrawals and three fixes undone, and done again.
    push-data.sh re-stages only what a run changed, but an edition is one
    file. *The reader's rule now:* no edition is pushed while "Change a
    post on offer" is running; it is waited for.
    *The story told, not a line of it (16:30 UK).* The owner, of that Reel:
    "you need to add more news who he was why he was killed etc". It had
    told one line in 77 seconds: the cards came up one under another in
    the room under the film, three at most, and the first long line filled
    it. *Built:* the full-screen look tells the story one fact at a time
    (`factsAt` in lib/clip.mjs; clip-frame.html): each of the story's lines
    alone in that place, as large as it fits there, faded out as the next
    takes its place, each for five seconds at least, as many as the film
    has time for and eight at most — a 10-second clip one, a 30-second five,
    a long one eight. The lines are the post's own, its second card's and
    then the cards' after it, so a `/more` gives the Reel more to tell; the
    app's preview plays them the same way. For this story `/more` read one
    more card of its report — "Deepak Patil, a former gram panchayat
    president and once a political associate of Chavan before a bitter
    falling out, was shot dead on the stage of a wedding reception in Aurad
    taluk on December 2" — and its lines were put in a reader's order: who
    he was and how he was killed, why, the court, where it stands. Nothing
    reworded.

    *Monday morning (2026-12-14).* Nothing was read overnight: the morning
    edition and its four additions were replaced by the midday at 07:00
    before a read. Read at 07:30: the night's two breaking stories were one
    earthquake in Gansu (14 dead at 01:30, 39 at 05:00 — the first taken
    off as told again); in the midday, a social-media row (two parties'
    AI videos of each other's leaders) and an explainer of who is at the
    G20 off, two stock pictures off (a dollar bill, the RBI's emblem), and
    a card whose headline ran off its edge — "Merriam-Webst". The card set
    a headline as large as fitted the band by lines alone, and one long
    word is a line however it is wrapped. *Built:* it is set smaller until
    every line is inside the column too (index.html; `dvHeadFits`, and a
    test in test-cards that fails without it) — the round-up's frames were
    put right the same way on 2026-12-12.

30. **Reels of the videos going round, made after each build (2026-12-14).**
    The owner: "can you go to twitter and amke reels … after getting the
    videso of trening news". *Measured first:* of 324 stories in four days'
    editions, 14 had a newsroom's report with a video from X in it, 8 of
    them usable (not a wire's, 3 to 90 seconds) — and none of those was a
    story India was talking about. So two sources, the owner's choice of
    both: *Built:* after each build (daily.yml, a step that cannot cost the
    run) `automation/autoreel.mjs` makes the Reel of a story on offer whose
    report carries a usable video — trending stories first, then by what
    matters most, two a run, each story tried once (`story.autoReel`) — in
    the full-screen look, through the very path the owner's own request
    takes (clip.mjs, makeClip), so a wire's or a newsroom's own footage is
    refused there as everywhere. And for a trending story with no video,
    X itself is searched (`lib/xsearch.mjs`): the story's words, a video,
    the last day and a half, ten posts at most — and only once the owner
    has added an X key as the repository secret X_BEARER_TOKEN, read by
    that one step, which searches and cannot post. X charges per post a
    search returns (pay per use since 2026), so two searches a run at most.
    A video found by its words is not vouched for by a newsroom: it must
    share two of the headline's words, one a name, and be of a Reel's
    length; the Reel says "Found by searching X — check it is this story"
    in the app. Nothing is posted by any of it.
    *The first run (13:00).* One Reel was made — and taken off: NPR had set
    Zelenskyy's video of Russia's drone attacks into its report of the G20,
    and the Reel put the summit's headline over the war. A clip set into a
    report is not always of the story. *Built:* a clip made into a Reel
    without being asked must be about the story in its own words too
    (`aboutTheStory`, as a clip found by search is) — measured on every
    usable clip of five days: four were, each of its story; three were not
    (that one, and two parties' mockery videos), none of theirs. The
    owner's own `/clip` and `/reel` are not held to it: the owner has seen
    the clip. The trend search ran too: four trends asked, 83 reports, and
    one — Christian Horner, beside Vasseur's resignation — had cleared every
    bar but its desk was full.
    *Every newsroom's report, not one (the owner, "go for 1").* A story's
    videos were taken from the pages opened on the way to its article —
    usually one. *Measured* (probe-footage, 14:45 UK, 40 stories, up to
    three newsrooms' pages each): 11 had a post set into a page, 3 an X
    video, none of them one a Reel could be made of — a chief minister's
    own video, Zelenskyy's in the G20 story, a newsroom's own at 111 seconds
    — whether one report was read or three. *Built all the same,* because it
    costs no money and little time and that was one hour: after the
    reading, on a budget of its own, two more of each story's newsrooms'
    own pages are opened for the posts set into them (`clipsOfTheOthers`,
    lib/reading.mjs; the pages are kept for the picture step, which asks
    the same ones). Counted in the build's log from now on. Videos in
    reports are rare: the free road to a Reel is the owner's own link.

31. **One tap, more of each story, and the trends no newsroom read
    (2026-12-14).** The owner: "i want you to start making and publishing
    news by yourself"; "the news should be detailed not just headlines";
    "you are not getting the trending news". Posting stays the owner's —
    the reader of the stories is not allowed to approve them, and each hour
    the reading still takes off posts a rule let through — so the owner's
    part is made one tap. *Built:* "Post all N checked" at the top of the
    list (index.html): every post still to decide that has been read, and
    none still being read, as one approval the workflow spaces through the
    day; a GitHub title holds 256 characters, so a long list takes the first
    that fit and says so. Every story is now built with up to two cards
    after the second where its article has that much (`MORE_BY_DEFAULT` 2
    in lib/secondcard.mjs; it was one: 15 of 54 posts that day had no card
    after the second). And a trend that may give a story a place, and that
    no newsroom read this hour has a headline about, is searched on Google
    News in India over a day — four a build (`trendsToSearch`,
    `trendSearchFeed` in lib/trends.mjs; shortlist.mjs) — its reports
    weighed as any feed's: at 12:03 that day "Horner", "WhatsApp" and Air
    India were trending and in none of the 64 newsrooms' feeds.

32. **The channel's signature on every Reel (2026-12-14).** The owner: "make
    it more appealing … like signature so when someone sees 10 reels they
    must know its from one channel", "an international look", "i want the
    daily volex profile pic". Four classic looks, three international ones,
    colour pairs, a moving "aurora" and sixteen stills were shown; the owner
    sent the channel's Instagram picture — the night, a white DV that
    glows, a light sweeping blue to violet to pink to orange — and chose the
    design drawn from it, number 1 of six ("1 fix"), with calm motion: the
    aurora sample was "too much for a news chanel". *Built:* the full-screen
    look is now drawn in it (clip-frame.html, look=full): the picture and
    the name top left, the kicker on the light, the headline heavy and
    white, the film in a border of the light (`FULL_WIDEST` 1000,
    `FULL_TOP` 640, `FULL_TALLEST` 640), each fact on a dark glass card, the
    line under the film, and an end on the picture with "Follow
    @dailyvolex". The motion is ffmpeg's (lib/clip.mjs, fullArgs): the
    night over the blurred film; the light, drawn alone (`layer=sweep`),
    rising in the first second and drifting 80px up over the whole film,
    its foot faded so no edge shows; each fact rising 28px as it fades in;
    the line, the light in a strip (`layer=track`), uncovered from the left
    through an alpha mask. Nothing spins or runs on a loop. The film's own
    colours (`paletteOf`, 2026-12-13, "custom for each video") are given
    up: a signature is the same every time, and each Reel's own colour is
    still its film, blurred under everything. *Measured:* a 30-second trial
    of the RTI clip made in 146 seconds, five facts; frame by frame at a
    change of fact, the old card was still fading as the new one came in,
    the two over each other for a frame — so a fact now goes `GAP` 0.15s
    before the next comes. *Found on the way:* the owner's link sent at
    15:00 was cancelled unrun — the "Change a post" job shares the build's
    concurrency group, GitHub keeps one waiting run a group, and the 3 pm
    build arriving while the breaking watch ran pushed it out. Asked again
    by hand (#271); the cause is still to be fixed.

33. **Every post in the signature too (2026-12-14).** Shown the Reel, the
    owner was asked whether the photo posts and the round-up should follow,
    and said "go ahead". *Built:* a theme, `sweep` (index.html THEMES), that
    keeps the paper's composition — the photograph at the top, the words
    under it, so neither gives way — and sets it at night: white type in
    the Reels' face (`TYPE.sweep`, Inter Tight 900), the kicker on a pill of
    the light (`kicker()`), the light itself where the picture meets the
    page, the channel's picture and name at the head of every card
    (`drawBranding`), the follow card with the picture glowing beside its
    kicker, numbers, rules and the handle in the light (`accentFill`),
    figures in the text in the light's warm end, orange. The ground
    (`sigGround`) is the night with blue light high on the left and two
    curves of light low across the foot — placed by measurement under the
    line the words end on (on a feed card the pink one runs from 1341px a
    third of the way in to 1234px at the edge; the words end at 1228px), so
    no line of type is crossed. The round-up's frames take the theme, and
    its video the Reels' look as it is now: the picture at its head, the
    light drifting up as it plays, the picture to end on. It is the
    default now (render.mjs, lib/roundup.mjs); paper is kept, named, for a
    way back. Its faces are asked for before the first card is drawn: they
    are used only on the canvas, never by the page, so nothing else asks
    for them. *Checked:* three of the day's posts and the round-up drawn
    both ways and looked at; test-cards reads the night, the light's edge
    and the picture off a drawn card, pixel by pixel. *Found on the way:*
    the 3 pm additions, read after the switch, showed that a post drawn
    again in part — a `/more`, a line set by hand, its lead card kept —
    would come out half on paper and half at night. So a post keeps the
    look it was made in (`lookFor` in render.mjs, written on the post as
    `theme`; a post made before has none, and was paper). A picture taken
    back off an old paper card carries the old "@dailyvolex" in its corner;
    by hand it is softened under the new mark. And a headline came with ten
    zero-width spaces after it ("Wall St set for muted open…") — one in
    fifteen editions — which `tidy` now takes out. A fourth headline cut
    mid-phrase ("…If Neeraj Chopra Won Olympic", 144 characters, the other
    newsroom's 112 whole): of three cut headlines in the record, two had a
    whole one from another newsroom, but one of those two was a different
    article (an analysis), so swapping by rule would print the wrong story —
    still put right by hand, still watched. *Then taken back for posts,
    the same afternoon:* "i only need reels in that way the norml post was
    fine the other way". Photo posts and the round-up's frames are on paper
    again (render.mjs and `cardSpecs` default to it); Reels and the
    round-up's video — a Reel — stay in the signature (`videoSpec`). The
    night theme stays in index.html, named, for a post asked for in it; the
    four posts drawn at night in the hour it was the default were drawn
    again on paper.

34. **What the line dropped is asked again (2026-12-14).** The owner's
    link (#270) was asked for at 15:00:23 while the breaking watch ran; the
    3 pm build arrived at 15:00:46 and the request was cancelled before it
    began — never run, never answered. The builds, the watch, a correction
    and a change the owner asks for share one line (`dailyvolex-daily`),
    because an edition's file is written whole by whichever pushes last; and
    GitHub keeps one run WAITING in a line — a third cancels it. *Measured:*
    of the last 500 runs, 1 of 15 changes asked for was lost so; none of the
    49 builds or 74 watches. The line stays (two runs must never write an
    edition at once); what changes is that a request it drops is not lost.
    *Built:* "Ask again what the line dropped" (askagain.yml), started when
    any run in the line finishes, which reads the open issues and the
    line's unfinished runs and lets `whatToAskAgain` (lib/askagain.mjs)
    decide: the owner's oldest request, in the app's words, with no answer,
    at least three minutes old and less than a day — asked again only when
    no change is already in the line, nothing is waiting in it (joining
    would cancel that, or be cancelled), and not in the minutes the clock
    starts its runs; never more than twice for one request, counted by the
    name a run asked again is given ("Asked again: #270"). It starts only
    "Change a post on offer", which can now be asked for an issue by its
    number: the issue is read again and must be the owner's own, open
    request in one of the words — the gate's rules — and the answer goes to
    it and closes it, as one just opened. Neither can post; askagain.yml
    holds no secret. A request made as a comment on an offer is not asked
    again (the app makes issues; the comment way is the old one). *Tried,
    17:39:* a request that changes nothing (#273, `/nopicture` of a post with
    none) ran under the edited workflow, was named for its issue, answered
    and closed; its end started the look, which ran clean and said "no
    request of the owner's is waiting unanswered". The way of asking again
    by number could not be tried from here (this session may not start
    workflows); it is held by test-workflows, and the first dropped request
    will try it.

35. **A line cut in the middle of a word (2026-12-15).** Three second cards
    that day ended where a feed had cut them, with no mark: "…against
    Congress leader Mallika" (under "…Mallikarjun Kharge…"), "…a Public
    Interest Litigation challengi" (under "Plea Challenging…"), "…refused to
    interfere with an o". `standfirst` had said such a cut "cannot be told
    apart from here" — alone it cannot, but beside the headline it can.
    *Measured:* of 1,341 lines in the record, a rule that refuses a line
    with no closing mark whose last word is a letter that is no word, or the
    start of a longer word in the headline, found exactly those, and nothing
    else. *Built:* `cutMidWord` (lib/voice.mjs), used where the first line
    is chosen (`standfirst`, given the headline) and again where every line
    is drawn (`detailLinesOf`, `moreLinesOf`); a word the headline only adds
    an ending to ("India" under "Indian", "protest" under "protesters") is
    whole, and stays. *Also that day, by hand:* of about 100 posts read, 29
    were politicians' or officials' talk, or a government's own line — the
    trade deal and the G20 brought "X says" from every side — and were
    withdrawn; the owner has been asked whether to build a rule for it.

36. **A Reel three times faster to make (2026-12-15).** The owner's second
    link that evening (#288) ran out its twenty minutes with ffmpeg still
    running; nothing was answered but "could not be done". *Measured:* an
    88-second film in the signature took 353 seconds to encode here. A
    layer that does not move — the frame, each fact's card, the light, the
    line, the end — was given to ffmpeg as an image looped at thirty frames
    a second, so it was read from its file again for every frame, and every
    card and the end were laid over every frame whether up or not. The
    encoder's speed was not it (veryfast saved fifteen seconds). *Built:*
    each still layer is read once, made the overlay's own format once, and
    held (`HELD`: loop, setpts); a card is laid over only between its time
    and the next's (`enable`), the end only from the film's end; the end's
    blurred still is made once. 111 seconds for the same film, the same
    picture (PSNR 48 dB against the old, frame by frame). The job's limit is
    thirty minutes now, for a Reel whose story must first be found.

37. **Two Reels of one story (2026-12-15).** The owner sent two posts on
    X of the same protest at the Chhattisgarh Assembly and, asked, said
    "Make both". The second was made, under the same name, in the first
    one's place: a post had one Reel, and a Reel was known only by the post
    it was made from. The first, watched and liked, was gone. *Also found:*
    "/remove india-3-clip" was read as "/remove india-3" — the story and
    its cards would have been taken off with it — and noted as "not news".
    *Built:* a Reel is known by its clip (`reelSlot`, `sameClip` in
    lib/clip.mjs, a post on X by its number). The same clip asked for again
    is made again in its own place; another clip is a second Reel beside
    it, `india-3-clip-2` with `clip-2.mp4`, kept apart in the app, the
    approval issue and the record; a third is refused, saying which to take
    off — nothing the owner has watched is replaced unasked. "/remove
    india-3-clip-2" takes that Reel off and nothing else (`takeOffReel`),
    noted as itself; withdrawing the story still takes every Reel of it.
    Each Reel in the app has its own "Take this Reel off". The Reel made
    unasked after a build (autoreel) is still one at most, and not made
    where the owner already has one.

38. **An upright film, larger (2026-12-15).** Shown both Reels, the owner:
    "The 2nd video needs to be a bit bigger" — the film shot on a phone held
    upright, which was 360 by 640 in the middle of the screen, a third of
    its width. It could not grow where it was: the facts need their room
    under the film, and the foot of the screen is Instagram's own. *Built:*
    a film narrower than 4:5 is 880 tall (496 wide for 9:16, 38% larger
    each way), and the facts lie over its foot, as a news film's words do —
    the card as wide as ever, its foot 32 px above the film's edge, no
    taller than a third of the film (`over`, lib/clip.mjs `boxFor`;
    clip-frame.html). The film is now laid before the facts (`fullArgs`),
    which changes nothing for a wide one, whose facts are under it. Its
    mark goes at its head (`markCorner`), where no card covers it. A wide
    or square film is as it was.

39. **The video and the news (2026-12-15).** Shown the larger upright
    Reel, the owner: "I think we are wasting space with this design. Let
    it be video and the news." The signature's border, the light drifting
    under the film and the line under it are gone from the Reel (they stay
    on the round-up's video, which has no film). *Built:* a wide film is
    the screen's whole width (1080 × 608 for 16:9) under the headline, the
    facts under it; an upright one is the whole screen (1080 × 1920 for
    9:16), and the headline, who filmed it and the facts lie over it on a
    shade — the headline no larger than over a wide film, so more of the
    film shows; the facts stand just clear of where Instagram writes the
    caption; its mark at its head, level with the channel's name (lib/clip.mjs
    `boxFor`, `MARK_TOP`; clip-frame.html). The film is laid first and the
    frame over it (`fullArgs`); the light and the line are drawn only where
    asked, and the Reel no longer asks. The channel's picture, name and the
    kicker stay at the top, and it still ends on the picture and "Follow
    @dailyvolex". Item 38's 880-tall box is replaced by this.

40. **A line in our own words (2026-12-16).** Meta shows less of, and
    stops paying, an account whose posts are mostly other people's work
    lightly changed (its announcement of March 2026). Every line on our
    cards is a newsroom's, word for word. The owner: "Yes start writing our
    own line make sure everything is credible". *Built:* `story.ours`, one
    sentence written for the post by whoever reads it, set first on its
    second card in the accent colour, the newsrooms' lines under it as they
    were published, and under the headline in the caption
    (`composeDetail`, `buildCaption`, the card's `ours`). `lib/ours.mjs`
    refuses a line that says what the newsrooms did not: a figure or a name
    not in the story's own text, a word that takes a side or shouts, a
    quotation, a question, more than one sentence, the channel speaking of
    itself, or a newsroom's own line again. `automation/ours.mjs` sets it
    and draws the post again, the picture kept; a post gone out or lined up
    is not changed. Written in each read, for each post kept. *Also that
    day:* "every reel link i sent you we need to post immediately" — a
    Reel's button in the app approves it with `now`, so it goes out the
    minute it is approved, not at the next good hour. It is still the
    owner's own approval: nothing here posts by itself, and a way that did
    would be a way for anyone who can write to the repository to post.
    *Found:* "Measure what was posted" measured nothing — "(#10) Application
    does not have permission for this action" for all 50 posts: the
    Instagram key lacks the insights permission, so what reached people is
    not known to the ranking. The key is the owner's to renew.

41. **No posting hours (2026-12-16).** The owner: "we dont need to stick
    to time or certain time for normal post go ahead when you get the news".
    The three stretches of India's day an approval waited for (07–10, 12–15,
    17–23) are gone: an approved post goes out when it is approved, at any
    hour, and a batch a quarter of an hour apart so that it does not land as
    one heap (`WINDOWS` is the whole day, `GAP_MINUTES` 15,
    lib/timing.mjs). Asked in the same breath for posts to go out "when you
    get the news" with no approval at all, and for Reels to need one: every
    post still needs the owner's own approval — the stories are read after
    they are built, and that day a third of those built were withdrawn as
    talk, publicity or reports that did not agree; and a way to post that
    did not need the owner would be a way for anything that can write to
    the repository to post. The one tap that approves everything read
    stays the quick way.

42. **A reporter's Reel, on trial (2026-12-16).** "if you can make a reel
    like a professional reporter go for it". The Reel built before — a
    still photograph, a slow zoom, a synthetic voice — the owner had judged
    "looks like AI" (daily.yml, where it stays off). This one has real film
    under it: a film from X, a voice telling the story over it in the
    channel's own words, each sentence on the screen while it is said, the
    film's own sound kept under it at 15% (`fullArgs` `voice`, `BED`;
    `buildReel` `cardTimes`; lib/narrate.mjs). Every sentence of the script
    is checked as our own line is (lib/ours.mjs) before a word is spoken.
    The voice is a neural model (piper) that cannot be fetched from where
    the code is written, so the trial is made by "Trial of a reporter's
    Reel" (probe-reporter.yml, on a push of .github/probe-reporter-now), in
    two voices, into trial/reporter/ — nothing offered, no account's key.
    Whether it becomes a Reel the owner can ask for is the owner's
    judgement of the trial.

43. **A Reel link finds its story in today's earlier lists (2026-12-17).**
    At 9:26 the owner shared a film of the Kolkata fire. The fire was in
    that morning's list, not posted, but the app showed the midday list,
    so the answer was "no story on offer is about this post". The news
    search did not help either: it searched for the words of the post,
    which were about an older fire, and Google News did not answer. The
    owner: "This is news the person who gives the first reel is the
    winner". The Reel was made an hour late, by hand.
    Now, when no story in the list shown matches, today's other lists
    (regular and breaking, never the round-up) are searched by the same
    word match (`earlierToday`, clip.mjs). A post there that is not
    withdrawn, posted or lined up is carried to the end of its desk in
    the list shown (`carryInto`, lib/edition.mjs), so nothing there is
    renumbered and a lined-up approval still means what it meant. Its
    cards are redrawn from the picture already on its own first card,
    not looked up again, so a picture taken off stays off. Its copy in
    the earlier list is withdrawn, saying where it went, so it is never
    offered twice, and revise.yml publishes that list too. This is
    checked before the news is searched: the story already read is the
    surer one, and the quicker.

44. **Lead with the institution that matters (2026-12-17).** The Kolkata
    fire was offered under "Major Fire Breaks Out At Shipping Corporation
    Of India Building In Kolkata". Two other newsrooms' headlines said the
    building houses the Bengal CEO office, which is the state's Chief
    Electoral Officer, the Election Commission's office in the state. The
    owner: "the main point is chief election commission office so make
    sure we highlight things like that". On every read, when one
    newsroom's headline names the important public body involved (the
    election office, the Election Commission, a court, parliament, the
    central bank) and the chosen headline does not, the post is retitled
    to that newsroom's own headline (set-lines2.mjs --headline), and our
    line says it plainly.
    It is named correctly. The state's Chief Electoral Officer is not the
    Chief Election Commissioner in Delhi, and "CEO" alone reads as a
    company boss. We say only what is shown: the owner asked whether
    evidence was being burnt, and nobody had shown that, so the Reel
    shows the true fact that makes people curious and hints at nothing.

45. **We do not speak for the ruling party (2026-12-18).** "I have told you
    many times we dont speak for the rulinv party." Two posts were offered
    that morning, and the first went out: "'India all out to nab every
    fugitive': Amit Shah after deportation of Jahnvi Malik…" and "'Don't
    Mislead Farmers': Piyush Goyal Fact Checks Rahul Gandhi…". The
    publicity rule (lib/publicity.mjs) missed both, for three reasons:
    - a story was the government's only when *every* newsroom told it so,
      and one of the three told the deportation plainly;
    - "deport" counts as something that affects people, so the minister's
      words before it were read as an announcement;
    - the apostrophe in "Don't" ended the quote early, so the headline was
      not seen as a quote at all.
    Now a story is the government's when most of its newsrooms tell it so
    (`mostlyPublicity`). A Union minister's own words, set before his name,
    are his voice unless the words themselves change something ("'GST on
    medicines cut to 5%': FM" stays). Rebuttals of opponents count as
    attacks ("fact-checks", "rebuts", "hits back", "counters", "debunks").
    Measured on 876 headlines in every stored list and the record of what
    was posted: exactly these two change, nothing else. When I read a list,
    a government's claim of success or its attack on opponents is withdrawn,
    whichever party governs.

46. **Tags from the story, not the same four (2026-12-18).** "focus on
    tags… make everything viral". Every post carried "#dailyvolex #news
    #india #indianews", tags that sit on millions of posts a day and find
    nobody. Somebody who follows or searches #Asansol, #BilkisBano or
    #StraitOfHormuz is looking for exactly that story. lib/tags.mjs now
    reads the names and places in our own line: it is ours, in sentence
    case, and checked so that every name in it is in the reports. The tag
    line is ours, up to three of the story's own, and where it is or what
    it is about (#IndiaNews, #WorldNews, #Business, #Sports…), five at
    most: Instagram reads no more than five.
    Not a tag:
    - a party's name, since we speak for no party;
    - a newsroom's name, since no outlet is named on anything published;
    - a title ("MLA Tharahai Cuthbert" is #TharahaiCuthbert);
    - a people by itself ("#Indian"), though "Indian Navy" is a name;
    - a day, a month, or a word that only starts a sentence. A first word
      is a name only when the story writes it with a capital on its own
      somewhere else: "Gold fell" is not a name, "Puducherry police" is.
    Measured on the 72 stories of 17–18 December before it was used.
    Read on the 19 December morning list: "A New York jury" gave #York and
    "Anne of the Thousand Days" gave #Anne. New, North, South, East, West
    and Old are no name alone, so they were cut from the front of every
    name — New Zealand, West Bengal, South Africa and New Jersey lost half
    of themselves. They now stay when a name follows ("New Year" is still
    none). "the" joins after "of", and a joined name too long for a tag is
    split back into its parts (#DivisionBench #KeralaHighCourt). A title
    inside a run splits it: "US President Donald Trump" is #US #DonaldTrump,
    and the words that make the post ("Prime", "Home", "Coal", "US District")
    are dropped with the title, but a title before an office is the
    office's name (#USJusticeDepartment). Measured on 1,022 lines of every
    list kept: 81 change, every one checked; seven live posts change, all
    for the better. "Assembly", "Parliament", "Cabinet" and "Opposition"
    alone name no story (#Assembly), though "Jharkhand Assembly" does; nor
    does a people (#Somali, #Sudanese, #Iraqi, and any word made from a
    country: #Ecuadorian, #Singaporean): a story is about some of them.
    A child is never a tag (19 December: our line on the Gurgaon killing
    named the nine-year-old, and her name became #Manya). A name the story
    gives with an age under 18 — "Nine-year-old Manya", "Riya, 15,",
    "Leo (16)" — is left out whatever our line says; our line names no
    child either. The cost is a famous teenager's tag (a 15-year-old
    cricketer), which is the right way round. A split joined name keeps
    only its parts of two words or more (#Consortium is no tag). A role
    before a name goes with it: #DefenderMathiasLaborda is #MathiasLaborda,
    "Homeland Security Secretary Kristi Noem" is #KristiNoem. A hyphened
    name stays whole (#JaisheMohammad, not #Jaish); money is no name (#RM10),
    nor a police rank (#DSP, #ACP).

47. **Moving Reels: music and captions, no voice (2026-12-19).** The owner,
    after the Daily Mail's Reels: "can we do something like that … think
    like the best director … the news should also have captions … Music and
    captions only." Two rounds of samples were watched first (a slow word-
    by-word reveal was too slow a hook; the figure now lands in the first
    second). automation/motion.mjs makes one for each breaking story and for
    up to four lead or significant stories a day, two a build, each a video
    post of its own beside the story's cards (`india-3-moving`), approved by
    name and never posted otherwise. What is on it, and where it comes from:
    - the headline, held at the top throughout, so a viewer who joins the
      loop half way knows what it is;
    - a figure in the first second — the headline's, or our line's — with
      the headline's own words round it ("more than | 35 | years in prison");
      never a year or a word with a figure in it (lib/motion.mjs, figures);
    - our own line as big captions, three words or so at a time, each word
      lighting as it comes, a name or a figure never split across screens;
      the newsroom's opening line when ours is not written yet;
    - the story's own picture, re-framed on the beat (in, across, out), and
      back to the first frame at the end so the loop is seamless;
    - music made here from sines, saws and seeded noise (lib/score.mjs) on a
      100-bpm grid that every cut, pop and caption is placed on: nobody can
      claim it or mute it, and the same Reel always sounds the same. Mixed
      to -14 LUFS, where Instagram plays Reels.
    No voice, so nothing a viewer hears was made to sound like a person and
    Instagram's AI label is not needed. A Reel made at the build carries the
    build's lines; `node automation/motion.mjs --edition E --again`, run after
    a list is read, makes again those whose headline or line has changed
    (our own line is written after the build) and takes off those whose
    story was withdrawn or lost its picture — a picture taken off as stock
    or AI must not stay on its Reel. The breaking story's is made after the
    owner has been asked about the cards, so a breaking story is never held
    up by it. A story carried from an earlier list, or retitled, has its
    picture cut again from its first card (1080×756) with our handle on it;
    that strip is cut off before the picture moves (the first carried Reel
    showed @dailyvolex on the floodwater).

48. **Moving Reels with a voice, music for the story, several pictures
    (2026-12-19).** Lesson 47 lasted an afternoon. The owner: "I did not
    like the music and there was no person telling anything about it … AI
    voice with label … like ElevenLabs". Three rounds of samples, each
    made on the builder (nothing here can reach the models, the music or
    the newsrooms) and watched before anything changed: Kokoro voices (too
    flat), then Chatterbox reading with expression after a reference that is
    itself a model's voice, so no real person is copied. The owner chose
    "Use Onyx" and, of the music, "I did not feel it was matching … always
    try to get more pictures or videos". So:
    - **The voice** reads the headline over the figure, then our line and
      the first newsroom line that adds to it (reportOf), the captions
      timed to it. A voice reads aloud whatever it is given, so a Reel is
      made only for a story that has been read and given our own line —
      never at the build, never for a story taken off. It goes to Instagram
      with `is_ai_generated` (its "AI info" label; publish.mjs, carried by
      plan.mjs as `ai`). Facebook and Threads take no such flag.
    - **The music is chosen for the story** (lib/mood.mjs): grief,
      justice, conflict, alarm, hope, economy, science, sport or serious,
      from its own words in that order — a sentence for a killing is a
      court's story before a death's; "final" off the sports desk is an
      answer key's or a budget's, not a game's. Measured on the day's 57
      read stories before it went in. Six of Kevin MacLeod's pieces a mood
      (the Internet Archive, CC0). Grief opens softly, with no hit or
      whoosh; the rest open on the music's weight. Round two had put a
      thriller's sting under floods that killed eleven people.
    - **Up to four pictures**: the story's own, then every one its
      newsrooms' feeds and articles declare or set in a captioned figure
      (articleimage.imagesFrom), the same agency frame kept once
      (difference hash), nothing small, nothing passed over, no mark asked
      for in the address. The Reel cuts as a caption starts, every three
      seconds or so, each picture seen before any comes back; one picture
      is cut into framings of itself. A picture that should not be in a
      Reel is passed over with `motion.mjs --drop` and the Reel is made
      again without it.
    - **Its own job** (.github/workflows/motion.yml), started by every push
      that changes a list (mine — a build's own push starts nothing). It
      plans first and stops when there is nothing to do; Reels made before
      the voice are made again with it. Each is made in work/ and then put
      into the NEWEST copy of its list, fetched again just before and again
      on every retry: push-data.sh re-parents a run's changed files onto a
      newer main, which for a list is putting back the copy the run started
      from — twenty minutes of anyone's corrections undone. The test that
      forbids a bare `git push` allows exactly this loop and no other.
    - Samples go out the same way they are made: `motion.mjs --trial`
      (probe-voice.yml), into trial/voice/, offered nowhere.

49. **News music is a signature, not a soundtrack (2026-12-19).** The film
    cues of lesson 48, a different one for each mood and started at its
    loudest, lasted an evening. The owner: "You have no idea how music
    works with news … I think you should learn". What those who write and
    study it say (Slate on network news music; CBS News on "newsic"; the
    production libraries' own guidance): news music is a steady pulse — a
    repeated note, a ticking figure, like a clock or a teletype, a little
    faster than a resting heart, steady because steadiness reads as
    reliable — over low, tight, machine-like strings; no tune competing
    with the voice and no swells; a bed a few dB under the voice that dips
    when it speaks; one clear downbeat to open and a clean end; and the
    same sound every time, the channel's own, with only its intensity
    changed — more motion for breaking news, steadier for reporting,
    sparse for loss. So lib/newsbed.mjs: one palette in D minor (D major for
    a game or good news) made here from sines, saws and noise, in four
    intensities — urgent (124 bpm, ticks on every 16th), standard (112,
    on 8ths), sombre (72, no tick, a slow low heartbeat, a dark pad, no
    opening hit), light (120, major). The mood (lib/mood.mjs) only picks the
    intensity. Measured before it went in: the first pad was louder than the
    bass and the beat blurred (1.2 times louder on the beat than off it);
    the pad was brought under the pulse (2.1 times). It sits about 5 dB
    under the voice between phrases and about 10 dB under while the voice
    speaks. A voiced Reel under anything else is made again (stale: `sound`).
    The owner, on hearing it: "Music is better now". Then: "the captions
    need to be either down or … visible enough to see the pictures" — the
    captions moved under the picture, above the bottom fifth Instagram
    covers with its own caption and buttons.

50. **A Reel opens and closes as news does (2026-12-19).** The owner: "start
    and end the reel better like a news, not just by reading the headlines".
    A headline is written for the eye ("Ecuador floods kill 11, 12 missing
    amid El Nino storms" is nobody's sentence), so it stays on the screen
    and is not read. The Reel opens on the news bed's hit with the headline
    and its figure up, and the voice goes straight into the story at 0.45 s
    — our own line, then the newsroom's next — the captions with it from
    the first word. A breaking story first says "Breaking news." under a
    red BREAKING NEWS strap. At the end card the voice signs off, the same
    words every time: "That's the latest. Follow Daily Volex for more." The
    form is numbered (motion.FORM); a voiced Reel in another form is made
    again. With the voice starting at once, captions come sooner, and a
    shot with several pictures was cutting no sooner than with one (a
    caption two thousandths of a second short of the mark); a caption a
    breath early now counts.

51. **A Reel tells the story; it does not just say it (2026-12-19).** The
    owner: "better way to narrate … more depth". The voice read our line and
    one more — twenty seconds, one breath. Now it tells a report
    (lib/motion.mjs, narrationOf): our line leads, then the lines the
    story's cards carry — the newsrooms' own words, already read, no outlet
    named, nothing cut off (compose.detailLinesOf/moreLinesOf) — in the
    cards' order: what happened, what else is known, the background, what
    comes next. Each must add something (not a figure of ours again, not
    mostly words already said), none may guess ("would have", "could
    have": "At the halfway point, Sri Lanka would have been happy with
    their recovery" was about to close a Reel), five sentences and about
    110 words at most — some forty seconds. Each sentence is said by itself
    with a presenter's breath between (PAUSE), so the voice is never a
    rushed block, and its captions start with it. The depth of a Reel is
    the depth of its cards: a big story read with only its first lines
    tells little, so on a read the extra cards (set-lines2 --more) are
    chosen for the stories that will have a Reel. A Reel whose telling has
    changed is made again (stale: narration); the form is 3.

52. **File pictures of who the voice names (2026-12-20).** The owner: "I
    want more pictures in a reel or we need to do something about it".
    A story's newsrooms give one or two photographs of it, often one agency
    frame. A newsroom's answer is the file picture, and so is ours
    (lib/filepics.mjs): for each person or named body the narration names,
    the picture its Wikipedia article leads with — found by the exact title,
    never by a search; not a disambiguation page; only a person or a body
    by the line Wikipedia describes it with (a city's article leads with its
    skyline, a company's with its sign: stock pictures by another name);
    never a flag, map, logo, seal or emblem; never a child. Names are asked
    for only whole: two words or more, no figure, no abbreviation, no "of
    the" run, no surname again — measured on the 19 December lists, which
    offered "U.M", "Co", "13", "FIR", "Special" and "Kohli" after "Virat
    Kohli". "Supreme Court" on the India desk is the Supreme Court of
    India. Three at most, six pictures in a Reel in all. Each carries FILE
    on it, so nobody takes it for a photograph of the day, and the Reel
    cuts to it as its name is said (shotPlan: cuts on a name are placed
    first; an ordinary cut gives way to one that is near). Form 4. The
    owner, why: "because the screen doesn't have anything else to do" — so a
    file picture of a person also carries a newsroom's strap at its foot:
    the name, and Wikipedia's own line for them ("Indian cricketer").
    The first samples got Takaichi and Noboa but nothing for India's
    cricketers or the Supreme Court, and the job said nothing of why; now
    every name leaves a line in the log. Gill's picture was 220 pixels,
    Kohli's 654, the court's article led with its emblem. A portrait (or any
    file picture too small to fill the frame) is now shown as television
    shows one, framed whole over a blur of itself, never stretched, so 400
    pixels will do; and a body that leads with its emblem is looked for
    further down its page, by a photograph whose file is named for it.

53. **A date is not a figure; a logo is not a picture (2026-12-20).** The
    first Reels of the morning, read frame by frame: Spain's rail
    cyberattack opened on a figure card "on December 11" — from an extra
    card kept from before its lines were chosen ("believed to have begun",
    a guess as well) — and cut to a close-up of the operator's logo on a
    train. The day of a month is no longer a figure (8 of the 145 figures
    in the kept lists were dates); the card was taken off and the logo
    passed over (motion.mjs --drop). Kyiv's told "Ukrainian media say…",
    another paper's word, from the same kind of kept card: when a story's
    lines are chosen for a Reel, its extra cards are chosen too, or cleared
    (set-lines2 --more "" --more2 ""). And new Reels are made only for a
    list of the last eight hours: looking at yesterday's lists to put their
    Reels right, the job had made one for a story of the morning before.

54. **A community is no hashtag (2026-12-20).** The Manipur ambush, a
    killing in an ethnic conflict, was tagged #Kuki, because the report says
    "a woman from the Kuki community". On such a story a community's name as
    a tag reads as taking a side. Measured over the 270 captions kept: 4 had
    one (#Kuki twice, #Hindus, #Maratha on a quota row). Communities of
    faith, caste and people now sit with the peoples in lib/tags.mjs: no
    tag by themselves, though one may still begin a name ("World Hindu
    Congress", "Naga Chaitanya"). A moving Reel's caption is a copy of its
    post's, and caption.mjs now writes both, so the Reel kept #Kuki no
    longer than the post did.

55. **Two hands on one list are merged, not overwritten (2026-12-20).**
    The 04:33 top-up started from the list as I had left it at 04:28,
    and pushed at 04:33:16. Ten seconds earlier the Moving Reels job had
    attached the Manipur Reel to that list. automation/push-data.sh puts a
    run's output on top of a main that moved by letting the run's copy of
    every file it changed win whole — right for its pictures, wrong for
    edition.json, which the top-up, the Reels job, the owner's changes and
    the reader all write. The Reel was gone from the list, though its film
    was still there. Now, where main's edition.json moved since the run
    began, the two are merged (lib/merge.mjs, automation/merge-edition.mjs):
    what only one side changed is kept from that side; where both changed
    the same thing the run's change wins, as before. Sections and posts are
    matched by id, stories by any link they share, one to one, so a repeat
    is never taken for the story it repeats. A merge that would not make a
    valid list is not written, and the run's copy stands. test-push.mjs
    races a top-up against a Reel's attach in two clones, and fails without
    the merge.

56. **An age is no subject (2026-12-20).** "Four-year-old boy dies in
    hit-and-run crash in Bengaluru" was marked to the owner as already
    posted, under a Keralam arrest whose headline gave a 16-year-old: the
    two shared "year" and "old", rare enough in a day's headlines to look
    like a subject. Of the 24 such marks in the kept lists, 3 shared an age
    and nothing else, and all 3 were wrong. An age ("16-year-old",
    "55-Year-Old") is taken out before headlines are compared
    (lib/select.mjs, keyWords); one story told twice with an age is still
    known as one by its place and what happened.

57. **A thing in capitals is no tag (2026-12-20).** The Asansol mine
    update was tagged #CCTV and #ChinakuriNo: "smashing CCTV" read as a
    name, and the full stop of "Chinakuri No. 3" ended the mine's name at
    "No". 3 of the 292 captions kept had such a tag (#CCTV, #FIR twice).
    CCTV, FIR and their like are no names (lib/tags.mjs), and a name that
    ends in "No" is the place before it (#Chinakuri).

58. **A Reel outlives its list's offer (2026-12-20).** The owner: "Where
    is the reel". The morning's four moving Reels (Manipur, Bangladesh,
    Kyiv, Spain) were made, read and waiting when the midday list was
    built at 07:03, and that closed the morning's offer — "Superseded" —
    with every Reel in it. Nothing was posted and nothing could be
    approved. They were carried by hand into the midday list, film and
    all, and the daily build now does it itself (automation/carry-reels.mjs,
    after the captions): each moving Reel of today's earlier lists whose
    story is not withdrawn, posted or lined up comes into the new list
    with its story (lib/edition.mjs, carryInto, which withdraws it from the
    old list, saying where it went), its cards drawn again from its own
    first card, and its film moved with what it was made from, so the
    Moving Reels job sees it made and does not make it again. Tried on the
    lists as they were before the hand carry: the same four carried, none
    to make again, and a second run carried none.

59. **A different Reel each time, and an ending of our own (2026-12-20).**
    The owner, of the morning's Reels: the ending did not look professional,
    and "make a different reel each time". Three of today's four had found
    one picture, and sat on it for 20 to 28 seconds under the same layout,
    and ended on a pale box over the same photograph. Now: three looks
    (motion-frame.html) — paper (headline on paper, the picture under it),
    top (the picture at the top, the headline and the words on paper under
    it) and frame (the picture a card over a blur of itself, the headline in
    white above) — each Reel taking the one after the last made
    (lib/motion.mjs, nextLook; motion.look records it). One picture is cut
    as a camera cuts one scene, every three seconds: close on one side,
    wide, close on the other (ONE_MOVES). And the end is our own slate: the
    paper rises over the story, its picture settles into a card, the name
    writes itself in, a rule draws under it, then the follow. FORM 6 makes
    the Reels on offer again in it.

60. **The voice is ElevenLabs once the owner's key is saved (2026-12-20).**
    The owner: "the audio has to improve it clearly looks like ai … improve
    it to eleven labs". Onyx is Chatterbox reading after a reference that is
    itself a model's voice, on a CPU; it sounds like what it is.
    lib/eleven_say.mjs says the same lines in an ElevenLabs voice (Daniel, a
    British news presenter's voice, looked up by name in the account's own
    list; eleven_multilingual_v2, steady settings), each sentence with the
    Reel's sentences either side of it as context so it is read as one
    story. The key is the GitHub secret ELEVENLABS_API_KEY, which the owner
    saves themselves; motion.yml reads only whether it is there (DV_VOICE),
    and gives the key to the one step that says the lines. If ElevenLabs
    cannot say them (no credits, the key taken back), the same run makes them
    in Onyx: a Reel rather than none, made again in ElevenLabs once that
    works, because a Reel in another voice than VOICE is stale.

61. **The list on the phone keeps up by itself, without jumping (2026-12-20).**
    The owner: "i want the app to get updated each time and smooth". The
    app looked again every four minutes and redrew the list whatever was on
    screen, a Reel playing included. Now it looks every 45 seconds at the
    pointer and asks only whether each list on it has changed (a HEAD, its
    ETag), fetching a list again only then; and while a Reel is playing,
    posts are being ticked, a card is being made or the screen was touched
    a moment ago, a "New in your list" pill waits at the top instead, and
    the list is redrawn when it is tapped or once the screen is left alone.

62. **A voice better than the paid ones, chosen by ear (2026-12-20).** The
    owner: "build something like eleven labs so our audio is better … some
    project from github that have good stars … i am not going to pay". The
    ElevenLabs path stays (lib/eleven_say.mjs) for a key, should there ever
    be one; the voice used is chosen from free models whose licences let a
    channel use them (Apache 2.0 or MIT), heard side by side: the bake-off
    (.github/workflows/voice-bakeoff.yml, automation/lib/bakeoff_say.py)
    reads the same lines with Chatterbox as now and calmer, Kokoro's British
    and American men, Qwen3-TTS's presenters and a voice it makes from a
    description of a news presenter, and VoxCPM2's, each on the builder's
    CPU, into trial/voices/. No real person's voice is copied.

63. **The place a story happened, as a file picture (2026-12-20).** The
    owner: "can we also add more pictures or videos". Of the four Reels on
    offer that morning, three had one picture: a story is carried by two to
    four newsrooms, and they often print the same agency frame. A place said
    in one word ("Kyiv", "Gopalganj", "Kangpokpi") is now asked of Wikipedia
    too, and kept when its article says it is a city, a town, a district or
    the like — never a country, a company or a name — with its picture a
    photograph: a city that leads with a collage or a map is looked for
    further down its page (galleryPick). It is shown as the others are, with
    FILE on it, and a strap of its name and Wikipedia's line ("Capital and
    largest city of Ukraine"), cut to as the voice says it. Two places at
    most. This undoes, on purpose, the rule that a city's picture is a stock
    picture: it is a photograph of the place, said to be a file picture, and
    the owner asked for more to look at.

64. **A few seconds of the video going round, in the Reel (2026-12-20).**
    The same request: "or videos". Where a newsroom set a post on X into its
    report (story.footage) and the post is someone's own video — never an
    agency's or a newsroom's, whose name would have to go with it — four
    seconds of it are cut into frames (lib/embed.mjs asks X's embed for the
    file, as the Reels made from a clip do) and played as the Reel's second
    shot, right after the story's own photograph, barely moved, with
    "VIDEO · @whose" on it. No clip is no clip: nothing else changes.

65. **The owner chose by ear: Onyx, read calmer (2026-12-20).** Of the
    eight free voices of the bake-off, the owner chose "2": Chatterbox after
    the Onyx reference, at exaggeration 0.4 and cfg 0.5 where it was 0.7 and
    0.3 — a newsreader rather than a performer. VOICE is "onyx-calm", so the
    Reels on offer are made again in it. The owner, of it: "but it still
    sounds like ai".

66. **The voice through a studio's chain (2026-12-20).** For the same "it
    still sounds like ai": what a broadcast does to a voice — rumble off,
    body and presence, sibilance softened, a gentle compressor, the faintest
    early reflections — and a room tone under the mix, because the dead
    digital silence between a model's sentences is one of the things that
    tells it from a person (motion.mjs, VOICE_CHAIN).

67. **The voice reads as a newsreader says it (2026-12-20).** Part of what
    gives a model away is not its timbre but its reading: "Rs 92.5 cr" said
    as printed, "US" said as "us", "WHO" as "who", "4-0" as anything. The
    lines told in the kept lists have all of these. lib/motion.mjs,
    forSpeech, gives the voice the spoken form (92.5 crore rupees, U S,
    W H O, 4 to 0, December 21, Mister, percent, kilometres); the captions
    keep the printed words.

68. **The presenter's voice, each story read whole (2026-12-20).** Of the
    second round the owner chose "d": Chatterbox, calm, reading after a
    fuller reference — a presenter's voice Qwen3-TTS made from a description
    ("a mature male television news presenter … neutral British accent"),
    kept as automation/voice/presenter.mp3 so it is the same voice every
    day, and no real person's — and reading each Reel's story in one go,
    so it is told as one report and not as lines. The captions and cuts
    still need each sentence's time: the story read whole is cut back into
    its sentences at its pauses (chatterbox_say.py, cuts_at_pauses — the
    pause nearest where each sentence would end, in order), in runs of at
    most seventy words, the most the model reads well in one breath.
    VOICE is "presenter-whole"; the Reels on offer are made again in it.

69. **Listened to before it is drawn (2026-12-20).** The owner: "i want
    improvement in everything we need to do more". A speech recogniser
    (faster-whisper, base.en, on the builder's CPU: automation/lib/heard.py)
    writes down each line the voice said, word by word, with the second
    each begins. The captions are put on those words (lib/motion.mjs,
    alignWords: the printed words matched in order to the words heard, a
    word said otherwise — "Rs" said as "rupees" — timed between its
    neighbours), where they were shared out by length before. And a line
    of which less than four-fifths was heard as written — the voice
    garbled or cut it short — is said again, once, in another take
    (CB_SEED). Never in the way: no listener, and the captions are timed as
    before. FORM 8.

70. **How the posts did, from all three (2026-12-20).** The owner: "how will
    you be able to see all the insights from insta facebook and threads".
    The morning's measuring (insights.yml) had asked Instagram alone, and
    Instagram had refused it every day — "(#10) Application does not have
    permission for this action": 0 of 50 posts measured, nothing ever
    learned. The key needs instagram_manage_insights; the owner is to make
    it again with it. Facebook (read_insights, pages_read_engagement:
    reach, reactions, comments, shares) and Threads (threads_manage_insights:
    views, likes, replies, reposts, quotes, shares) are now asked too, in
    the same one step, each beside the post in the record (fbInsights,
    threadsInsights). That step is handed the three keys and its script
    asks and never posts (test-workflows.mjs).

71. **The fourth round, chosen: "Use L" (2026-12-20).** The owner: "how
    can you make it more like a human, emotional … we can hear it is ai".
    The fourth round tried Orpheus — said to be the most human of the open
    voices — on the builder's CPU (orpheus-cpp, a 4-bit model), and the
    owner's "d" with more feeling. The word check, working now, heard what
    Orpheus said: of 75 words, 18, 28 and 41 not as written ("Kyiv car
    bomb" as "key carbon", a sentence repeated, a sentence gone) — a voice
    that cannot be trusted with the news, whatever it sounds like. "D with
    more feeling" (exaggeration 0.55, cfg 0.38) was heard word for word, and
    the owner chose it: VOICE "presenter-whole-feel". Orpheus may read
    truly on a graphics card; that is the next thing to try if this one is
    still not human enough.

72. **Reels from now on, and posted in a tap (2026-12-20).** The owner:
    "make reels from now on make the interface better and start posting".
    Every story read, with our own line and its own photograph, now gets a
    moving Reel — the notable ones too, the biggest first — ten a day, four
    a run (lib/motion.mjs, MOST_PER_DAY, MOST_PER_RUN, BIG). The app puts
    the Reels ready to post first on the screen, side by side, each with
    "Post this Reel now" and all of them with "Post all N Reels now"; the
    approval is still the owner's own, on GitHub, as every post's is — the
    reader of the stories may not approve them. And the carry of the
    morning's Reels into the evening list had failed on the builder,
    "spawnSync convert ENOENT": it has no ImageMagick. The card's photo is
    cut with ffmpeg now, in the carry and in revise.mjs's carry alike.

73. **A Reel's first figure, and Reels made where nobody sees them
    (2026-12-20).** The Surat fire's Reel opened on a card reading "10
    Around / 12 fire tenders were", not the nine killed. The headline said
    "Nine", a word, so it had no figure; the fall-back was meant to be our
    own line, but the Reel's view puts the whole narration in story.ours,
    and the fourth sentence's "Around 10 to 12 fire tenders" was taken.
    Now the fall-back is our line alone (story.line); a count written as a
    word is a figure (two to twenty and the tens — one only, and only in
    lower case or opening a sentence, so "Dune: Part Three" is not); "10 to
    12" is one figure, rising only, so "415 to 5" stays a vote; and a label
    does not end on "were". Measured over the lists since the 18th: 13
    stories gain a figure, every one of them right. The same hour, four new
    Reels were made for the morning list three hours after the evening list
    had taken its place, and had to be carried by hand. A new Reel is now
    made only for a fresh list the app can still offer: of the day's lists,
    the one data/today.json shows (motion.mjs, newWanted). One of the two
    made before the fix was "10-man Barca beat Sociedad", filed on the
    India desk at the build, so its card and Reel said INDIA: "Barca",
    "Real Sociedad", "LaLiga" and beIN SPORTS were not known as sport. They
    are now (lib/sections.mjs); over every list kept, no other story has
    them.

74. **A Reel's pictures are the news's own (2026-12-20).** The owner: "the
    pictures should be part of the news you can always collect more
    pictures am i right make sure it matches the news". Measured first: of
    the 21 pictures in the afternoon's eight Reels, 11 were newsrooms'
    photographs of the event and 10 were file pictures — a stepwell for
    "Gujarat" in the Surat fire, the Gateway of India for "Maharashtra" in a
    derailment, Charminar for Nipah in Telangana. The stories had two to
    four newsrooms each, but three of the Bangladesh story's four came
    through the aggregator's address, which opens no article, so none of
    their photographs was looked at; and nobody else's report of the same
    event was looked for. Now (lib/newspics.mjs, motion.mjs picturesFor):
    every newsroom's article is opened, through the aggregator as the
    cards' reading already does (lib/roundabout.mjs, finder); Google News
    is asked for the same event — by the headline's names and words, not a
    weekday ("killed furniture Surat", "Surat Textile Park") — and a report
    counts only if its headline shares four of our words, a name among
    them, within two days of ours ("Fire at Surat textile market" does
    not); each such newsroom gives its own photograph and one captioned
    figure; a stock or "representational" picture is passed over by its
    address; up to six of them (MOST_PICTURES). A file picture is now only
    of the one the story is about — named in its headline or our line, so
    not Mbappé in a LaLiga match he was not in — and never of a place: the
    place is said in words on the first shot. The log says what became of
    every newsroom's picture. Form 9: the Reels on offer are made again.
    The first two made so, looked at frame by frame: the Surat fire had
    four of the news's own — and The Hindu's ".../Fire.jpg", firefighters
    in silhouette against flame, a library picture of no fire that day;
    the Senate's had the Capitol twice (one agency frame under two
    newsrooms' addresses) and CNBC's ".../uploads/2026/11/us-senate-…", a
    chamber that was not the Senate's. So a picture named for what it
    shows in general is a library picture (newspics.mjs, isGenericName),
    and one whose address says it went up a week before the story is a
    file picture (fileByAddress) — over the 194 pictures kept, those rules
    take the four that were so and no other. And a picture passed over is
    passed over by its look as well as its address (lib/motion.mjs,
    passedLook; the look is kept with each picture of a Reel).

75. **Figures said as words, and the story told as a story (2026-12-20).**
    The owner, of the Senate's Reel: "103 is said ten three we need to be
    careful with that and also i want the story to have a narrative
    style". The voice was given the figures in digits and the model read
    them as it liked. Every figure now reaches the voice in words, as
    British English says it (lib/motion.mjs, numbersSaid, in forSpeech):
    "one hundred and three", "twenty sixteen", "thirty-nine point two",
    "November twenty-ninth", "aged thirty", "two for fifty-three",
    "three-nil", "A three thirty neo", money and units with their names;
    and letters are said as letters ("C R P F", "B C C I") unless they are
    said as a word ("NATO", "ISRO"). Measured on the 319 lines told in the
    kept lists: none is left with a digit. The captions keep the digits.
    And a Reel's voice had told our line and then the newsrooms' lines one
    after another — a list read out. Now each story that gets a Reel is
    given our own telling when it is read (automation/told.mjs, story.told):
    two to six sentences, about 110 words, in the order a reporter tells it
    — what happened, then who and how, then what is known and what comes
    next — each held to what our line is held to (lib/ours.mjs,
    whyNotTold: no name or figure the newsrooms did not report, nothing
    quoted, nothing that takes a side). The telling changing makes the Reel
    again (lib/motion.mjs, stale, compares the narration). The owner, the
    next morning, of the Senate's Reel so made: "Senate reel is good make
    reels like this". So it is the rule, not the hope: a new Reel is made
    only of a story given our telling (lib/motion.mjs, candidates, told) —
    one read but not yet told waits for it — and only the news's own
    pictures go in it (newspics.mjs), with every figure said in words.

76. **Agent Reach, tried (2026-12-21).** The owner asked about Agent Reach,
    an open-source tool for agents to read X, Reddit, YouTube and the web
    without paid keys, and said go ahead with a trial for one job: people's
    own video of the stories we carry, for the Reels. Probed on the builder
    with no secret and a read-only token (.github/workflows/probe-reach.yml).
    Three things learned. The name on PyPI is another author's package
    (agent-reach 0.1.0, jgalea), not the project (Panniantong/Agent-Reach,
    1.6.2): it is installed from its own GitHub or not at all. YouTube
    search works with no login, but for two of the day's stories what it
    found was re-uploads by gossip channels and newsrooms' own channels —
    none of it someone's own footage, none of it ours to show. And X with
    public access only was refused at once (rate limited); with a login,
    the tool's way is a person signing in at their own computer's browser,
    and its own rules forbid handling cookies — not a thing a builder can
    do, nor one we would. So it is not taken up. What it would have given
    for YouTube, yt-dlp gives already.

77. **Comments under our own posts (2026-12-21).** The owner asked whether
    the channel could comment, then whether it was bad to comment on our
    own posts, then "Build it". It is not bad when it is a person's
    channel saying something worth reading; it is bad when it is bait or
    when it looks like a channel talking to itself. So: a draft is written
    by whoever reads the news (automation/comment.mjs --propose / --reply),
    held to the rules in lib/comments.mjs — one plain open question or one
    fact from the reports to start, an update only from a LATER story, two
    of our own under a post at most, an answer only to a comment someone
    left, and every name and figure from the reports, as our own line is.
    Refused at the door: bait ("comment YES if", "tag a friend"), leading
    questions, a newsroom's name, a word about how the channel is made, a
    link, a handle, a hashtag. Nothing is sent until the owner taps "Post
    this comment" in the app, which opens `/comment c-…`; comments.yml acts
    on an issue only the owner opened, takes the draft on main first so two
    taps cannot send it twice, and writes down what each platform said.
    The hourly reading keeps what people said and where, not who said it:
    the repository is public. A key without leave to read or answer
    comments is said in the app, in words — instagram_manage_comments,
    pages_manage_engagement and pages_read_user_content, threads_read_replies
    and threads_manage_replies. Whoever drafts never opens `/comment`: that
    is the owner's approval, as `/approve` is.

78. **Three pictures and a desk (2026-12-21, the 10:32 top-up).** A Test
    win and "India's WTC hopes" put a New Zealand–Australia result under
    INDIA: "Test win/draw/defeat", "World Test Championship" and "WTC
    table/hopes" are sport words now (over forty days of lists they were on
    cricket and nothing else). SpiceJet's protest came with a picture whose
    file name was the moment it was taken, in June ("/2026-06-09T050542Z"):
    that is a date in the address too. And the CLAT Reel had hands holding
    a sheet, "…/20261218065438_paper.png", a site's name in its corner: a
    file named for a thing is a library picture even with the moment it
    went up in front of the word. Each measured on forty days of pictures
    first — the new reading caught that one and nothing else.

79. **Two pictures made into one, seen by their join (2026-12-21).** Four
    of the five pictures in the Gurugram fire's Reel were two video stills
    set side by side by the newsrooms that put them up; their addresses say
    nothing of it. So each picture is asked, as a small grey image, whether
    one column in its middle third changes sharply on nearly every row —
    far more than anywhere else in it (lib/motion.mjs, splitOf). Frames of a
    finished Reel could not measure it — its zooms and wipes make joins of
    their own — so the line is drawn strictly (12 times the picture's usual
    change, on nine rows in ten), every picture's score is written in the
    builder's log, and the line is to be drawn again from what the logs
    show. Until then the frame check still catches what it misses.

80. **CosyVoice 3, chosen by ear (2026-12-21).** The owner asked about
    VoiceStudio (debpalash/VoiceStudio), an app that runs many open voices.
    The app is not taken: its own voice, OmniVoice, is licensed for no
    commercial use, and this channel is meant to earn. Two voices it
    carries may be used — CosyVoice 3 (Apache-2.0) and IndexTTS-2.5 (the
    bilibili licence, free below 100 million users a month) — and each made
    the CLAT Reel beside the voice in use (voice-trial.yml, lib/open_say.py,
    which keeps chatterbox_say.py's promise so motion.mjs is unchanged). The
    owner, of CosyVoice: "cosyvoice sounds better use it". VOICE is
    "cosyvoice3": the Reels on offer are made again in it. It needs Python
    3.10 and, for its Whisper and pyworld, setuptools before pkg_resources
    was dropped (automation/voice-setup-cosy.sh). Found on the way: a voice
    process stopped for printing too much was taken for one that had said
    nothing (motion.mjs, sayAll, now reads `error`), and IndexTTS printed
    after its answer — a sayer's own chatter now goes nowhere and its answer
    is the last thing it says.

81. **The owner's own video, and "evening" (2026-12-21).** The owner sent a
    Reel they had made — "The 5 Ws" of the Adivasi crowd in Chhattisgarh's
    Assembly — "i want this to be posted at the right time". Two things
    were missing. A way to offer a finished video as it is:
    automation/own-video.mjs puts it in a list of its own (kind breaking,
    marked `own`, offered two days), with the story it is about and a
    caption already read; the app shows it as YOUR VIDEO with "Post at 7 pm
    India time" and "Post it now". And a time that waits: since 16 December
    an approval posts at once, so `/approve … evening` now holds a post for
    seven in India (lib/timing.mjs, EVENING), the hour most readers are on
    their phones, and `now` still wins. The video named its newsrooms on
    screen ("Sources: …", "Quoted in …"), against the rule that no outlet is
    named on the channel: those lines were covered with the paper beside
    them, and its last line — "our sources are on screen" — was cut.

82. **The 5 Ws, beside the news (2026-12-22).** After their own video went
    out the owner asked: "We need more productive reels lke i made today",
    then "Also i need news", "I want bith". So the news Reels stay as they
    are, and a big story can have a second Reel: the story explained in five
    questions, on paper, as theirs was. Four pieces:
    - **The reports.** A card carries two or three of a newsroom's lines;
      five questions need the rest of what was reported. Newsroom pages can
      only be had on the builder, so after each list is pushed
      (.github/workflows/reports.yml, automation/reports.mjs) each newsroom's
      report of the lead and significant stories is read by itself and its
      whole sentences kept in data/editions/<id>/reports.json — excerpts,
      forty sentences a newsroom at most, for the writer and the checks, never
      printed. Several newsrooms refuse the builder (HTTP 403); the others are
      enough.
    - **The script.** Written when the story is read (automation/fivew.mjs):
      a hook that is a question, then WHO, WHAT, WHEN & WHERE, WHY and NOW,
      each one to three sentences said after its question and up to four
      short labels, the day, the time, the place for the map, a count for a
      grid. lib/explain.mjs, whyNotFive, holds every sentence and label to
      what our own line is held to, against the cards and the reports: no
      figure or name they lack ("8" is refused where the reports say
      "eight"), nothing quoted, no side taken, a question only in the hook,
      the parts in order, about 90 to 260 words. A border that is disputed —
      India's own, Jammu and Kashmir, Pakistan, China, Israel and Palestine,
      Taiwan, Western Sahara — is never drawn: the map shows one state or one
      country, never the country of India.
    - **The page.** automation/explain-frame.html draws it frame by frame, as
      motion-frame.html draws the news Reels: the paper desk, a yellow tag for
      each question, the five along the top, labels slapped down as their
      words are said, a calendar, a clock set to the time, the place's
      outline drawn in with a dot, a grid for a count, the story's own
      photographs taped down where it has them — and where it has none, the
      symbol of one of its labels drawn large on a card (Lucide's, ISC). No
      symbol is drawn for a death or a hurt. The words under it light one at
      a time as the voice says them.
    - **The making.** The Moving Reels job makes them (motion.mjs, makeFive)
      after the news Reels of its run, in the same voice and through the same
      listener, under our news sound, and puts each beside its story as a
      video post of its own, `india-3-5w`, captioned with its question.
      Three a day at most. A script changed is made again; a story taken off
      takes it off. The app shows it with the Reels ready to post — even when
      the story's cards have gone out, since a story is often explained after
      it is news. Instagram is told its voice is AI, as with every Reel read
      by one.
    The first was tried on the builder, offered nowhere: the Delhi bus crash
    of 21 December, two newsrooms' reports, eight killed, the cause not yet
    established — said so, as the reports say it.

83. **More Reels (2026-12-22).** The owner: "Need to make more reels". Three
    things held them down. The caps — ten news Reels a day and four a run,
    three 5 Ws — are now sixteen, five and six. A story whose own picture was
    taken off when it was read (a file or stock shot, a logo: most of them)
    could have no Reel at all; now it may have one made from the other
    newsrooms' pictures of it (lib/motion.mjs, candidates with `others`;
    motion.mjs, picturesFor), after the stories with their own, and only
    with two such pictures at least — one picture nobody has checked is not
    enough. One tried and not made is marked (story.movingTried) and not
    tried again for twelve hours. Such a Reel is kept when its story has no
    picture of its own; if a picture in it is passed over, it is taken off at
    once and made again from the others, never left on offer while it is.
    And the app shows only the latest list of the day, so a story left in an
    earlier one could not be offered a Reel at all: the stories worth one are
    carried into the list the app shows, and when a story is carried its
    5 Ws now goes with it, as its news Reel did (carry-reels.mjs) — this
    morning's two had been left out of sight when the midday list was built.
    The captions written again keep the 5 Ws' question at the top.

84. **The app that got slower every day (2026-12-22).** The owner: "its
    getting slow each day". Measured on the real app at phone size: the
    offline store (sw.js) kept each file under its whole address, and the
    app asks for its data by the clock (`?t=…`), so every look kept another
    copy and none was ever let go — 9 files and 0.74 MB at each return to
    the app. Now one copy of a file is kept, by its path, with the version
    it was asked for written on it; a picture whose version is kept is shown
    without asking the network; lists older than two days are cleared; the
    old store is thrown away when the new version arrives. Five returns now
    add nothing. Two more: the Reels' videos were half fetched on opening,
    before being played (2.3 of 6.5 MB) and are now fetched when played; and
    a list saved twenty or thirty times a day gave every picture on it a new
    address each time, so a post now says when its own cards were drawn
    (`drawn`) and only those are fetched again. Still to do, in order: redraw
    the page only when the list has really changed; a short record for the
    app instead of the whole ledger (416 KB, and growing daily); small
    pictures for the list, the full card only when a post is opened (3.9 of
    the 4.2 MB left).

85. **Reels under the wrong story (2026-12-22).** Found while checking, before
    anything went out: the 9:05 top-up of the midday list left five Reels
    under other stories' numbers, three of them with a button to post them —
    the volleyball film with the mine families' caption. A story carried in
    was numbered by its place on the whole desk; the cards are numbered by
    their place among the stories that can be used, and one story there could
    not be. The top-up counted properly, drew every card one lower and left
    the Reels behind. Now there is one way of counting (`placeOf`); a number
    is never given to another story while its own is still there (render.mjs
    stops, and the list stays as it was); a list with a Reel under another
    story's cards is not fit to offer (`strayReel`, validate); the app offers
    a Reel only under its own story. And the owner's "take this Reel off"
    works for the voiced and the 5 Ws Reels, whose names it did not know.

86. **A dot where we do not know the place (2026-12-22).** The 5 Ws map put
    its dot at the middle of whatever outline was drawn: "Buffalo" stood in
    Nebraska. Passed when it was looked at every few seconds, found at one
    frame a second, before it was posted. We have outlines, not where towns
    are, so the place's name now stands under the outline and nothing is
    marked. A Reel is looked at one frame a second, map and all.

87. **A cover for every Reel (2026-12-22).** The owner: "i want my pages to
    have a 1st picture … every reel should have one", and "the same with
    threads and facebook". The cover was a frame out of the film: a caption
    half said over an empty bottom third, headlines cut off along the top of
    the main grid, and the owner's own 5 Ws an empty sheet of paper. Now one
    is drawn for every Reel (automation/cover-frame.html, lib/covers.mjs):
    the news with its picture and large type, the 5 Ws with their question on
    paper strips, everything that must be read inside the middle 3:4 the main
    grid shows. Instagram is given it as the cover, the Facebook Page as the
    film's picture (`thumb`, on the same call; if Meta says no, the film goes
    without), and because Threads takes no cover it is the film's first frame
    as well. Reels already on offer are given one by the Moving Reels job
    before the voices are fetched. `told.mjs --cover "…"` writes the few
    words for it: a headline is written for a page, not for a thumb. A Reel
    already posted keeps the cover it has: Instagram's API cannot change it.

88. **A test that changes what it is run on (2026-12-22).** test-clip.mjs was
    run in the working copy, and its made-up clips went out with the next
    commit: they stood in the owner's list for a minute with a button to post
    them. It and test-app.mjs now refuse to run where there is a .git, except
    on the builder.

89. **What the numbers say (2026-12-22).** The owner asked for a study of
    accounts that do well and a plan from the data. The Instagram key may
    not read another account's public numbers, nor our own reach ("(#10)",
    still: item 70), so `automation/study.mjs` read only our page: 50
    followers; of the last 100 posts, 21 Reels at 4.2 likes and 79 cards at
    2.0, no card above 3; 53 posts on 18 December, 34 on the 21st. Instagram,
    since 30 April 2026, does not recommend accounts whose photos, carousels
    and reels are mostly not their own work. The plan put to the owner: six
    posts a day (3 India, 2 international, 1 other), our own words on the
    cards, the 5 Ws every evening, and a second key that only reads —
    `IG_STATS_TOKEN`, with instagram_basic, instagram_manage_insights,
    pages_show_list and pages_read_engagement — which insights.mjs and
    study.mjs use when it is there, so that the key that posts is not touched.
    And the owner's rule for every report: what failed comes first, in red.

90. **Six a day, and our own headlines (2026-12-22).** The owner, of the plan
    in item 89: "yes switch to six posts a day and write our own headlines".
    *Six.* An approval takes the next free of six places in India's day —
    8 am, 11 am, 1 pm, 5 pm, 7 pm, 9:30 pm (`SIX`, lib/timing.mjs) — and past
    six, the next day's; `now` posts this minute as before, and breaking news
    never waits. The app proposes a post for each open place (`propose`:
    three of India, two of the world, one other, the 5 Ws in the evening),
    and one tap approves them in order; "Post all 24 checked" and "Post all
    Reels" are gone. A post further off than a job can wait is given turns
    that only wait (`turnsFor`). *Reels* are made in the same shares, each
    group of desks in its turn, twelve and four 5 Ws a day: in list order
    India's desk took every run. *Headlines* are written when a story is read
    (`headline.mjs`, `whyNotHeadline`): never a newsroom's again, nothing in
    them the reports do not say; the newsroom's is kept in the record. The
    app proposes no cards still under a newsroom's, and says which they are.

91. **Two jobs, one Chrome (2026-12-22).** While the headlines were being
    drawn a test ran beside them in a copy. Both asked Chrome for the same
    port, the second found the first one's answering there, and a card from
    the sample list — "Army says 12 militants killed" — was saved as the
    first card of the Buffalo story. Seen on the app's screen before it was
    pushed; every card was drawn again and looked at. Now Chrome picks a free
    port and writes it in its own profile, and a card is taken only from a
    page whose address is the one asked for.

92. **The question under a caption reads the whole story (2026-12-22).** It
    was refused under a headline with a death in it, and only the headline was
    read. Our own headlines are plainer than the newsrooms', so a story could
    lose the word and gain the question; one had been asked under a woman whose
    husband was jailed for raping her. The newsroom's headline, our line and
    the lines on the cards are read as well now, and "Does this change
    anything for you?" is asked only where it could: a fare, a rule, an exam,
    an app — not a pelican.

93. **The app opens in half the time (2026-12-22).** Measured on a slow phone
    (a quarter of the speed, 5 Mbit/s): 4.5 seconds and 3.3 MB to the first
    list, 3.3 seconds and 0.2 MB every time after, and the whole list drawn
    again whether it had changed or not. Nine files were asked for one after
    another, by the clock, and each thumbnail was a whole card. Now they are
    asked for together and by their plain address (`no-cache`: a copy still
    good costs a few bytes), the last list is drawn from the phone while that
    goes on (`openToday`), a list that is the same is left alone
    (`todayDrawn`), a caption is fetched when its post is opened, and each
    card and cover has a small copy (`lib/small.mjs`): 2.3 seconds and 1 MB
    the first time, 2.1 seconds and next to nothing after.

94. **A figure card reads as one thing (2026-12-22).** On the first
    international Reel "13,000" stood with its comma in the words under it,
    and those words were "Arabs fled across". The figure has room under it
    now, and what it counts never ends on a word that waits for more
    (`HANGING`). A line that begins "Per the news report" or "According to
    media reports" is handed on from nobody named, and is not a card's.

95. **A hook, one reading, four builders, a plan (2026-12-22).** The owner:
    "make a plan for everday make the app ready for it i want more reels which
    are really good the audio again is a big problem for 5 w its really bad we
    dont have a hook so people wont watch the video".
    *The audio:* the voice reads a Reel whole when its lines are named
    `-p0.wav`, `-p1.wav`…; the 5 Ws' were `-l0.wav`, so each — "Who?" among
    them — was a recording by itself, in its own tone. They are named as the
    others now, the asked questions are left on the paper, and a script is 60
    to 135 words (it was up to 260, 80 seconds). A take with a line not heard
    as written is said again whole and the better of the two kept (`sayWell`).
    A script of the older form is no script (`forNow`), and its Reel comes off.
    *The hook:* `story.hook` (`told.mjs --hook`, `whyNotOpening`): 14 words at
    most, true, not bait, not the headline. It is said from the first tenth of
    a second and is the whole screen while it is (`drawHook`), and no news Reel
    is made without one. The sign-off is five words.
    *More:* one builder made every Reel in turn, six in 77 minutes; the run's
    plan is now shared by up to four (`shareOf`, motion.yml), each putting its
    own in as soon as they are made. And a story written for a Reel not made
    yet comes into the day's next list (`reelsToCarry`): seven had been lost
    with the midday list.
    *The plan:* the app's first panel is the day: the owner's two checks
    (before 11:30, today's three; after 16:00, tomorrow's first three), what is
    out, what waits, what is proposed, and how many Reels are ready against
    the day's share. A story out or approved from an earlier list is never
    proposed again.

96. **The voice listens to itself (2026-12-22).** Read whole, up to seventy
    words at a time, the voice left phrases out: of the first eight Reels made
    that way a listener heard under four-fifths of the words of five, under
    half of two, and a second take of the whole was no better each time. Now a
    run is two or three sentences (`RUN_WORDS`), listened to as it is made and
    said again up to four times until it is heard whole (`best_take`), brought
    to one level with the rest, and cut where the listener heard one sentence
    end and the next begin rather than at the likeliest pause
    (`cuts_as_heard`). A Reel still heard under four-fifths may not be passed
    (`badlySaid`), and is made again, three times at most. The number is kept
    with the Reel (`heard`), as nobody here can listen to it.

97. **Room to breathe (2026-12-22).** The owner, of the voice: it says
    "Who…" and "doesn't leave enough time"; "better speech pacing, natural
    pauses". Measured, it ran at 170 to 198 words a minute with its pauses; a
    presenter is near 150. It speaks at nine-tenths of the model's pace now
    (`SPEED`), rests 0.6 seconds between sentences and 0.75 after the hook, and
    the 5 Ws ask each question aloud, leave 0.6 seconds for it, and rest 0.8
    before the next. A question of a word or two that the listener does not
    hear is a take to say again.

98. **An approval outlives its list (2026-12-22).** The Buffalo 5 Ws was
    approved for 13:30 from the midday list; at noon the evening list was
    built and carried the story over, which marks it withdrawn in the old one.
    At 13:29 the run read that mark as a withdrawal and refused. Where the mark
    says the story was moved (`movedOn`), the run now looks at the list it went
    to: still standing there, it goes out as approved; taken back there, it is
    held back with that list's reason. `carry-reels.mjs` also reads what is
    held and what is out fresh from main before it carries.

99. **Five things better in every video (2026-12-22).** The owner: "from next
    time onwards you need to improve in every video, 5 improvements in every
    video". Looked at a frame a second, the last news Reel had its picture in
    a third of the screen and the lowest quarter empty, ran 40 seconds with
    the same four pictures twice round, lit "to", "the" and "of" in its
    captions, and ended on a card nobody had a reason to answer. Form 12: the
    picture fills nearly half the screen; a telling is 60 words at most
    (`TOLD_MOST_WORDS`), under 30 seconds; captions are a quarter larger, with
    only the figure, the name or the long word in colour (`keyWords`) and none
    left hanging on "of"; a cut every 2.6 seconds that lands with a snap
    (`SHOT`, `SNAP`); and an end that asks a question written for that story
    (`story.ask`, `told.mjs --ask`, `whyNotAsk`) — or our name alone where
    people were hurt (`endingOf`). `lib/better.mjs` keeps the five of every
    form in the owner's words; the app shows them under the video, the tests
    refuse a form with fewer, and the hourly reading asks for the next five
    when the last are a day old.
    On the way: a caption asked "What do you make of this?" under the mine
    search whose families had been told nobody was alive. `GRAVE` now reads
    our telling as well, and knows "deadliest", "disaster" and "grieving".

    The 5 Ws the same day (`FIVE_FORM` 5): WHY? had stood five seconds on bare
    paper, so a part with no picture takes one already seen, framed close
    (`slotsFor`); pictures, labels and words are larger; each picture has two
    shots; a script is 85 words at most, about 40 seconds; and the end asks.

100. **Better than the last one, in five points (2026-12-22).** "Every reel
    should be better than the old reel in 5 points until you run out of
    points", and then "memorise it". A Reel is measured as it is made
    (`better.mjs`, `measure`): its length, opening line, pictures and their
    size and sharpness, longest shot, words, how well the voice is heard, its
    pace, its cover and its last question. When it has been looked at,
    `motion.mjs --checked` sets it beside the last of its kind that went out
    (`against`) and refuses it unless five points are better or every other
    is at its best (`POINTS`, `best`). Run against the day's old Reels it
    refused all eight. When nearly every point is at its best, the next five
    are added to `POINTS` — a point is never dropped to let a Reel through.
    "Script and things like that are also important", the owner added, and
    five points measure it from its words (`scriptMarks`): the length of its
    sentences, the longest, its long words, how much of the opening line is the
    headline again, and what is said twice. The twelve Reels posted before had
    17 words a sentence, 29 in the longest, and all opened on the headline's
    own words. `told.mjs` refuses over 14 on average or 20 in one, and a first
    sentence that only gives the day and the place.
    The owner's standing rules are in `CLAUDE.md`, the hourly check in
    `docs/HOURLY.md`: a rule kept only in a conversation is lost with it.

101. **New Reels, not old ones again (2026-12-22).** "Always make new reels",
    "dont remake old posted reels". The mine families' Reel went out at 07:43
    and was deleted by the owner; the story was carried twice, got our
    headline, and its Reel was made a third time and sent as new. `reelOut`
    tries every headline a story has had, and its reports' addresses, against
    the Reels posted; `--plan`, `--checked` and `carry-reels.mjs` all ask it.
    New stories are first in a run, a newer form is no longer a reason to make
    one again, and a day may have 24 (`MOST_PER_DAY`). On the way: a portrait
    from the files is not used where three pictures of the news are
    (`ENOUGH_NEWS`), a Reel opens on the first picture light enough to see
    (`openingPicture`), and no caption runs to three lines. A 5 Ws is made
    only of a story with a photograph of the news; and twelve other newsrooms'
    reports are opened for pictures, where it was six.

102. **One picture out, not twenty minutes (2026-12-22).** Nine of the day's
    Reels were held back for one picture each — a Gaza photograph in a report
    on Iraq, an agency's title card, a law site's logo, two pictures joined —
    and each was voiced again from nothing. The words and how they were said
    are kept beside the film now (`moving-voice.json`, `sameVoice`): with the
    same telling, voice and music, the film's own sound goes under the new
    pictures. A Reel is not put in if its telling changed while it was made,
    and one whose hook was taken back is taken off (`stale`).

103. **Form 13, and five more points (2026-12-22).** The Wales Reel was at its
    best in all sixteen points, so the next could not be better in five. Five
    more were added (`POINTS`), each with the change to the drawing that makes
    it so: the opening picture is the whole screen, where its lowest third was
    black; the hook stays until the next words are about to be said
    (`HOOK_LIFT`), where half a second had no words at all; a number in a
    caption is half as big again as the words round it (`drawFigureCaption`);
    a picture that comes back is a nearer shot, on one side and then the other
    (`AGAIN`); and a shot that travels keeps the person in it (`personAt`: the
    middle of what is the colour of skin, when that is little and in one
    place), where the foreign ministry's spokesman had been cut in two at the
    edge. Reels made already are left as they are. The first in the new form
    had a picture that was two, one over the other: the check for pictures set
    side by side is asked of the picture on its side as well (`stackOf`).

104. **A story told whole (2026-12-22).** The owner of the Chinese soldier's
    Reel, passed in ten points: "we need the story to be complete … what is
    the relevance", and "apply this in every reel". Every point measured how
    it was made and none asked whether it said anything. Now whoever tells a
    story names the sentence that is the news and the one that says why it
    matters (`whyNotWhole`, `wholeOf`); a telling without them is not set, its
    Reel is not passed, and it is owed every hour. The lines a card has room
    for are often not enough to say why, so the telling may use the newsrooms'
    whole articles (`reports.json`), and a fact looked up on two newsrooms'
    pages (`story.looked`, `--fact`, `--from`). A story whose cards are lined
    up may have its Reel told better, unstamped, so the cards still go out.
    Five Reels passed that evening were told again; one stood as it was.

105. **A bit faster (2026-12-22).** "i want the person speaking to be a bit
    faster", the evening of the day it was slowed for want of room to breathe.
    The rests stay; the speaking is at the model's own pace again (`PACE`,
    handed to open_say.py as DV_SPEED), about 164 words a minute with its
    rests where it was 148, and the point a Reel is measured on moved with it
    (`NEWSREADER`). A film made at the slower pace is put up whole, picture and
    sound together, without being voiced again (`motion.mjs --quicken`).

106. **The voice people watched (2026-12-22).** The owner: "the voice should be
    the one with the highest view on instagram … our account", with the
    insights of the Gurugram fire's Reel (21 December): 1,201 views, 1,059
    viewers, 9 seconds watched on average, 11 likes, 1 follow. It was read in
    `presenter-whole-feel`: Chatterbox after the presenter's reference, which
    CosyVoice 3 had taken the place of that evening. It is the voice again,
    now inside open_say.py, so it listens to itself, says a run again that was
    not heard whole, and is cut where the words were heard, as CosyVoice was.
    One Reel is thin proof — the story was a fire in a city most of the
    readers know — so the voice of each Reel is kept with it (motion.voice)
    for when the numbers can be read. What else that Reel had: an Indian city,
    people in danger, and 7:54 pm in India. And nine seconds of twenty-nine is
    the figure to better.

107. **The word cut in two (2026-12-22).** The owner, of the soldier's Reel:
    "the ending and starting is bad, the spy area is bad". The story is read
    in runs and cut apart where the listener heard the sentences meet, at the
    quietest hundredth of a second there: which was the stop inside "spy". It
    said "sp", and half a second later "y. After prison". A cut is made now in
    the longest quiet near there (`pauses_near`), each piece is listened to by
    itself, and one that has lost its first or last word is cut again at
    another pause (`cut_well`); every Reel cut the older way is said again
    (`CUT`). The opening and closing hits of the music sat on the first and
    the last words: they are a third as hard and the voice comes after them.
    No line is said in a rush (`evened`: one ran at 210 words a minute). And
    the goodbye is "Follow us for more.", the name being on the screen.

108. **The film is listened to, and one skill (2026-12-22).** "If you cannot
    pull this off i am going to buy some other, i am fed up of asking you to
    make everything better each time." The start, the end and "spy" had been
    found by the owner's ear in a film every check had passed, because each
    sentence was listened to before the music was put under it and nobody
    listened to the film. A better listener does now (`lib/ear.py`: Parakeet,
    free, four seconds a Reel), on the builder and by hand, and `earOf` says
    in plain words what is wrong: a voice that begins under the opening
    sound, a line or an ending not clear, a hole after a word, a rush. Tried
    on the film the owner had sent back it found each fault the owner had
    named. A film with one is said again in another take and the better kept;
    one still bad is not offered (`badlySaid`) and is made again with another
    seed, three times at most. A rush is counted in syllables, not words.
    `motion.mjs --review` shows all there is to know of a Reel in one look,
    and `.claude/skills/dailyvolex-reel` is the whole of the work in order,
    with a line for each thing the owner has said and what now stops it.

109. **Our own studio, on trial (2026-12-22).** "if you want you build another
    eleven labs". A voice model is not made here; the best free ones are had
    already. What a paid studio does besides is read a passage many times and
    keep the best, and ours kept the first that would do. `chosen_take` reads
    each four times and, of those heard whole, keeps the one whose pitch moves
    most like the narrator the owner sent (6.1 semitones about its middle;
    ours, 4.5) with no long hole in it. On trial over one Reel: our own voice
    that way (`presenter-whole-studio`), the newer Chatterbox Turbo (MIT)
    (`presenter-whole-turbo`) and an Indian presenter (`indian-whole-studio`,
    after Kokoro's hm_psi). Passed over for their licences: Voxtral, Fish
    Audio, Higgs and Breeze, none free for a channel that earns money.

110. **Told, not listed (2026-12-22).** "the script is shit its like a child
    reading each sentence and full stop." It was the rule: that afternoon it
    had become one fact a sentence, 12 words on average and 20 at most, with
    six-tenths of a second after every one. `whyChoppy` asks the opposite now:
    13 words at least on average, half the sentences joining two things, one
    short line at most, no two running that open on "He" or "It". The rest
    between sentences is 0.3 s, and 0.5 where the story turns (`restBefore`);
    the voice reads 46 words in one go, not 36. In better.mjs the point for
    short sentences became one for how near a teller's they are (19 words).
    The eight stories on offer were told again.
    And whole: "why was he in prison … all these details should be in the reel
    … you need to narrate everything … people are curious". 110 words are
    allowed, where it was 60, and a Reel of 48 seconds (better.mjs, seconds):
    each story was asked what a stranger would ask, and the answers looked up
    on two newsrooms' pages and kept with it (story.looked).

111. **As fast as the best, and our own pictures (2026-12-22).** "match it with
    the speed of the highest liked video i mean speech": the Gurugram fire's
    film, listened to, runs at 4.65 syllables a second inside its sentences
    with a third of a second between; the evening's at 4.3 with twice the
    rest. `matchedPace` brings a whole Reel to it (CUT 3). "try to get more
    pictures", "or be creative": a Reel takes ten photographs, not six; pages
    may be named for it (story.picturePages); and it draws its own, from the
    story's facts, on the canvas as the words are said (scene-draw.js, held by
    lib/scenes.mjs, set by scenes.mjs): years, a figure, people, bars, a map.

112. **A Reel over the owner's own film (2026-12-23).** "Make a reel with this
    news this is lucknow", with 71 seconds of a crowd at night. What a film
    shows is found out first: matched to the reports (place, day, who), and
    listened to in its own language — whisper-turbo for sherpa-onnx, in 12
    second pieces, as chanting makes it repeat itself. Then
    `automation/from-video.mjs` makes it a story like any other, in a list of
    its own (`story.ownClips`): its moments open the Reel and run through it
    between the news's photographs, each shown once. "check everywhere for
    more information": the film said the lights were cut and the toilets
    locked, and the English reports did not; the Hindi ones did. So an Indian
    story is looked up in Hindi too, before it is told. "the news should
    favour the protesters": such a story is told from where they stand, what
    they went through first and what they ask for last — and what they say
    happened is still said as theirs, with the other side's answer, or that
    none has been reported.
    Its first build showed a corner of a newsroom's logo and two photographs
    stuck together: ETV Bharat's "thumbnail" pictures always carry the logo,
    and one saved as "untitled-design" was put together by hand. Both MARKED.

113. **One board, and the app drawn from it (2026-12-23).** "I cant find the
    reel in dv" … "its high time you correct everything nothing works
    properly". Looked at whole, at the size of the owner's phone, it was
    true: the Reels page said "none yet" with two ready and eight approved;
    a breaking story's Reel was nowhere; one passed was hidden as "not read
    yet"; "Goes out 2:30" stood on two rows, two days apart, in the UK's
    time; one button would have posted twenty at once; and three of the day's
    six places were kept for posts already out or withdrawn, so that new
    approvals went to the 25th and 26th. `automation/lib/board.mjs` works out
    once what is ready, waiting, out and being checked, and what each day
    holds; Today and Reels both draw it. Every time has its day, India first.
    `held.mjs` frees a place that holds nothing, `dv.mjs withdraw` takes a
    story out of the line, and what goes out before 6 am in India uses up
    none of that day's six (`DAY_OPENS`). Before an app change is sent, every
    page is photographed at phone size with the real lists, and looked at.
    And `test-app.mjs` is run after `test-clip.mjs`, as the builder runs them:
    only there is there a Reel made from a link, which the new plan had
    proposed for a place in the day (it goes out when the owner says).

    `.nojekyll`: the site is served as it stands. GitHub ran every file through
    Jekyll first, which nothing here uses, and on 2026-12-23 that step asked a
    server that was down and a fixed app did not go online.

114. **News goes out when it is ready (2026-12-23).** The owner, of thirteen
    posts approved on Tuesday night and lined up from Thursday to Saturday:
    "these are news so it is only good when it reaches to person on time why
    are you planning the posting to 2 days … whatever comes today we post
    today … who is making this rule, make the rules correct … there is no
    number to the post, send it as soon as it is ready, always". Six a day
    (item 90) is gone, with its places, its plan in the app and its three of
    India and two of the world: `decide` gives an approval this minute, and
    several five minutes apart. What was wrong with six was not the number but
    what it did with the seventh: a rule about how much to post had become one
    about how old the news would be. *Two or three Reels at seven* in India's
    evening is the one hour kept, asked for the same day; the app offers it
    until seven (`evening`), says how many are set, and `feedback.mjs
    --waiting` says from noon when there are too few (`owedForSeven`).
    *Bringing a line forward.* An approval's run sleeps in turns of five hours
    and cannot be woken; it reads `data/held/<run>.json` as each turn begins.
    `dv.mjs sooner --at "<run>=<iso>,<run>/<post>=<iso>"` gives what is lined
    up the time its run next looks, never a later one (`bringForward`). It
    changes when, never what: the approval is still the owner's.

115. **Post now, Schedule, Delete, and why (2026-12-23).** The owner: "i want the
    app to have options of post now, post at a scheduled time or delete post,
    and then you can ask for reason and then you can improve and everytime you
    will improve". The same three on every post, wherever it is shown
    (`dvActs`, index.html). *Schedule* writes the time into the approval,
    `/approve india-2 at:2026-12-23T14:30Z` (lib/plan.mjs; a week at most), and
    the newer approval of a post takes it from the older (`movedOn`,
    lib/held.mjs): one put back from seven to nine had gone out at seven.
    *Delete* asks why before it can be pressed. It takes the post off the list,
    out of the line if it was waiting (`dv.mjs unline`, before the list is
    changed), and the reason goes to `data/feedback.json`. A post that is out is
    deleted on Instagram itself: the app sends the reason and opens the three
    places. *Learning from it* is work, not a setting: `feedback.mjs --waiting`
    prints each reason until it is answered with what was changed at the source,
    and counts them over two weeks, so the commonest is put right first; the
    app shows the last five under "What you said, and what changed".

116. **Five things better (form 14, 2026-12-23).** A figure is true from the
    moment it shows: it counted up, and on the way 42 days was "1 days" and
    4 for 31 was "2 for 31", on the screen, for anyone who paused there. What is
    drawn comes in as it is said (`sceneBeats`, lib/scenes.mjs): "2004" stood
    there while the voice was in 1992. The line by the picture fills as the
    story is told. A drawing moves closer while it is read. The last page has a
    bigger picture with the question, or what happened, under it. A Reel looked
    at and passed is not made again for a new form alone.

117. **One story, one card, its Reel and its cards side by side (2026-12-23).**
    The owner: "the dawood family i have 2 options reel and normal post but
    cannot post reel because there is no post button we need to make the whole
    app better". The Reel was there, with its film, and under it one grey line
    saying it was being checked: its courtroom had been made by a computer. A
    story's card now has a tab for each thing it can go out as, one shown at a
    time, each with its own Post now, Schedule and Delete; a Reel that cannot
    be posted yet shows no film, says why (being checked, or being made again
    because a picture was wrong) and when, and the cards are shown first. All
    else about a story is folded under one line, "More". The Reels page lists
    what is not ready by name. *Post now* is `now`: with five minutes between
    posts it had come to mean a quarter of an hour. Two warnings went that were
    not true: "You already posted this story today", wrong thirteen times in
    the last twenty (`sameWarned`), and what other newsrooms' headlines claim,
    once ours is the one on the card.
118. **A town is pinned where it is** (2026-12-23). A map's dot went to the middle of its state: "Bhendi Bazaar, Mumbai" was shown two hundred miles inland. `lib/scenes.mjs` has the towns (`TOWNS`) and where a latitude and longitude fall on the map (`onIndia`); any other place in a state is given `ll: [latitude, longitude]`, or is refused.
119. **A face from the files is shown once** (2026-12-23), as its name is said. Dawood Ibrahim's came back under "two people … said there is a mosque", and its strap read "Indian criminal and terrorist", the encyclopaedia's words. A strap never accuses (`ACCUSES`, `lib/filepics.mjs`): the name stands alone, and the picture is not blown up past one and a half times.
120. **Posting starts sooner** (2026-12-23). Both halves of `approve.yml` fetched five gigabytes of old films, about two minutes each, before anything could post. They take the history without the films now (`filter: blob:none`), and what an approved commit holds is fetched when it is checked out, tried twice.
121. **The app no longer waits for the site to be built** (2026-12-23). GitHub builds the whole site again after every
     push, 830 MB in three minutes, and a push meanwhile starts it over: thirty in a row were cut off that evening, and
     what was made, passed and posted was missing from the app for up to twenty minutes. `sw.js` asks which commit is
     the newest (every 75 seconds; an address may ask 60 times an hour) and reads lists, the ledger and what is lined
     up at that commit from raw.githubusercontent.com. A list the site is behind on carries the commit (`x-dv-at`);
     `dvGot` in index.html puts it into its pictures' and films' versions (`~<commit>`), and those come from there too.
     No answer: the site's copy, as before. The app's own code still comes from the site, so do not push again within
     three minutes of a change to index.html or sw.js. Tried in a browser by `work/audit/sw.cjs` (not kept).
122. **A photograph is set on the words it belongs to** (2026-12-23). `scenes.mjs --at "part|sentence|word|again;;…"`
     (`pictureAt`): a crowd was on the screen as the voice said who had stirred it up. `--open` names the one a Reel
     opens on, `--file "Name"` asks for a portrait too, and a photograph taken for one of two people named is shown only
     as that one is named (`faceIn`). `askedOf` keeps what was asked with the Reel: a change to it has the Reel made
     again.
123. **A shot stays on what its picture is of** (2026-12-23). `subjectAt` (motion-frame.html) finds the narrowest band
     with most of a picture's detail. Where the guess is wrong — an alarm clock beside a wall of bright bricks, a police
     van at the edge of a wood — say where it stands: `scenes.mjs --hold "part|0.25;;…"` (`pictureHold`, 0 to 1 across).
     Look for this in every frame sheet: a second with the subject out of the frame is a second people leave.
124. **A Reel with a picture taken off is made again in the same run** (2026-12-23), where its story is bare without it.
125. **The round-up is of what has been read** (2026-12-23): only stories with our headline and our line, told as ours.
126. **An error from Instagram at the last step is a question, not an answer** (2026-12-23). It said 500 and put the
     Reel up all the same; the owner was told that nothing was posted and to approve it again, which would have put it up
     twice, and Facebook and Threads were never tried. `publishContainer` (`publish.mjs`) asks what became of the post:
     up, it is found on the account and the rest goes on; ready and not up, it is sent once more, three times at most; a
     refusal is a refusal. `still-up.mjs` lists what is on the account and not in our record: touch `.github/still-up-now`.
127. **No agency's name on a microphone** (2026-12-23). A news agency's logo on the microphone in a photograph is its
     name on our Reel: `--drop` that picture. No check sees it, so the one looking at the frames must.
128. **A wrong line can be left off a card, and a fact looked up put on it** (2026-12-23). `headline.mjs --leave "words of
     the line"` and `--with "the fact" --from "url,url"`. "At least 19 people" were killed in Pakistan's strikes, said
     the card; 19 was Pakistan's own count of militants, the UN had eight civilians and the Taliban twelve people. Where
     the sides count the dead differently, each count is given with who says it.
129. **A story is looked up again before its Reel is passed** (2026-12-23). Finland's said nobody knew where the drone came
     from; an hour later its air force said Russia. A picture new in the review is the sign that the story has moved.
130. **A website's own mark is no picture** (2026-12-23). "In", white on navy, a site's stand-in for a photograph it had not
     got, was on screen for seven seconds of a Reel about a dead man. `nothingToSee` refuses a picture that is more than 86
     parts in a hundred one grey; an address that says "substitute" is furniture (`articleimage.mjs`).
131. **The review says which picture is on the screen when** (`motion.shown`, 2026-12-23), so the right one is dropped.
132. **A FILE picture is held on its person too** (2026-12-23). `motion-frame.html` left every file picture out of the
     holding, and what `--hold` said of one was not used: a stranger at Mahmood Habibi's shoulder stood there for four
     seconds, twice. The hand's word comes first; only a narrow one, shown whole, needs none.
133. **The watch for breaking news does not sleep** (2026-12-23). It stopped from 23:00 to 06:30 in India, because "nobody
     reads till seven". The owner is in Britain and posts then. `AWAKE` (`lib/clock.mjs`) is the whole day.
134. **Reels that go out by themselves** (2026-12-23: "can you start posting by yourself", "Build auto-post switch"). A second
     path to the account, `auto.yml`, whose posting steps are `approve.yml`'s in the same order (a test compares them). The
     switch is an issue the owner opens (`/auto on` with `hours:` and `each:`, or `/auto off`); `data/auto.json` is what it was
     set to, for the app, and posts nothing by itself: the job reads the owner's own newest `/auto` issue again. The watch
     starts it when an hour is near (`auto.mjs near`); it writes the hour down as taken (`push-shared.sh`), opens a message
     to the owner for each Reel, lines them up in `data/held/` as an approval does, waits, and in the last minute asks
     `stillGoes` of main: the switch, the message still open, the story not taken back, told again or about something
     that waits for a tap. Then claim, publish, settle. One that fails stops the rest (`fail-fast`) and turns it off.
     Three things decide what may go: the words (`waitsFor`, wide on purpose, no override), the mark of whoever looked
     (`p.alone`, gone when the film is made again), and never one picked before, stopped or failed: it may be on Instagram.
     Tests that said "only approve.yml posts" now say those two and no third.
135. **A country's name is the tag, not its people's** (2026-12-23). Finland's drone went on offer with #Finnish, which nobody
     searches. `COUNTRY_OF` and `countryIn` (`lib/tags.mjs`): a world story carries the country it is in, once. Not America's
     ("South American", "an American born in Afghanistan"), nor India's, which every post would carry.
136. **Drawings and upright films in wide frames** (2026-12-23). El Nino's Reel had a thermometer with green words on it, a judge's
     hammer from a box about another story, and a picture a third black. Of 24 PNGs found so far, 19 had been taken off by hand:
     they are opened last now, and only while there are fewer than five photographs (`pngsLast`, `lib/newspics.mjs`); and a
     picture black from top to bottom down an eighth of one side is passed over (`nothingToSee`). The moment of a crash, though
     the people in it are blurred, is taken off by whoever looks: no rule can see it.
137. **A builder for each Reel** (2026-12-24). Two Reels on one builder took 33 minutes, one alone 14. `BUILDERS` is eight.
     And an old picture is known when its address has the month in letters ("/2026/apr/", "23_September_26") or an agency's
     stamp in small ones (`fileByAddress`): April's Royals stood in the Reel of their sale. Of 297 pictures kept, it finds four,
     all of them old.
138. **A picture on the first words comes in with them** (2026-12-24). "Who now owns the team …? Aditya Mittal does": his picture
     was too near the cut after the hook to have its own, and waited six seconds for the next. That cut takes it now
     (`shotPlan`). And a headline that reads like a Reel already out says so in red when it is set (`headline.mjs`): the
     mine's ten arrests, shortened, read as its families' jobs of two days before, and for fifty minutes nobody made it.

139. **A new list may not take a ready Reel off the shelf** (2026-12-24). Only the two lists before the one shown were kept in sight.
     On 24 December the morning list was the fourth in a day, so the one of 23 December's morning went, an hour before
     El Niño was to go by itself, and with it two the owner had been sent to tap. Three are kept now, a whole day of
     them (`EARLIER_SHOWN`, lib/edition.mjs). `auto.mjs --next` is read after every new list, not only before an hour.

140. **What the lists do not bring is written by hand** (2026-12-24). Auto-post asks for twelve Reels a day that can go
     without a tap, and the lists bring three or four: most of the news is deaths, courts and politics, as it is. So
     finds, records and launches are looked for in the newsrooms themselves and put in with
     `automation/from-story.mjs`: one shape for a story (`lib/handmade.mjs`, shared with the owner's film), two
     newsrooms at least, every rule a story from a list is held to, not one whose Reel is out or that is on offer
     already, all of them or none. A figure two reports give differently is left out of the telling (three coffins in
     one, two in another: “great stone coffins”), and so is what is only known and not in a report.

141. **What opens a Reel is chosen where its cuts are laid** (form 15, 2026-12-24). The page chose the first picture that
     was light enough; the cuts were laid as though it were the first of the list. So the picture under the hook came
     straight back after it. `openingOf` (lib/motion.mjs) chooses once and the page is told. With it: the opening comes
     a step closer with every word, drawings stand on the story's own photograph, the words to come are light enough to
     read ahead, and “5:16” is said “five sixteen”. The lowest fifth is still left clear: Instagram's own words lie there.
142. **A red mark on the automatic tests is read the same hour.** They had failed since 23:47 the night before, over a
     button the app's test did not know (`/auto off`, there only while auto-post is on), and nobody looked.

143. **Of the first four Reels of 24 December, none could be sent as it came.** Another newsroom's name was the first thing
     in one and its last page (“abc_news_default…”: `STAND_IN`, lib/newspics.mjs); a bus on a mountain road under
     “the second deadly landslide” was a made picture with a news site's name on it; zoo tigers stood for two dead cubs;
     a company's sign opened another. Pages of small sites that write from the wires bring made and library pictures.
     So the pages asked for (`scenes.mjs --pages`) are those of the place itself, in its own language: Peru's papers
     for Peru, not a site in Antigua.

144. **Read what a picture says** (2026-12-24). In the lottery's Reel the voice said “the number was 11076” over people
     holding 06703, a prize of another year, and “each of these has won 400,000 euros” over the shop that sold the
     second prize. A picture with a number, a name or a date in it is read against the sentence over it, on the frame
     sheet, close up where it is small. The winners' own ticket opens it now.
145. **Eight builders began from the same look**, so seven Reels came out alike. Each starts as many looks on as its place
     among them (`DV_SHARE`).

146. **Some news has an hour it is no use after** (`story.goBy`, `motion.mjs --alone --by 17:00`, 2026-12-24). “Look to the
     east just after sunset today” would have been as likely to go at nine at night as at five, the newest going first.
     One with such an hour goes before the others, is not chosen for an hour after it, and is asked again the minute
     before it is sent.
147. **What “may” happen may have happened already** (2026-12-24). The first reports of a ruling said the man it went against
     “may have to sell or pledge” shares to find the money, and so did our telling; he had sold them seven weeks before, for
     exactly this. A line about what comes next is written by agencies from their files, and nobody goes back to it. Every
     “may”, “expected to” and “is due to” in a telling is looked up by itself, with the name and the thing, not with the
     news: the second search is what found it.
148. **An old picture says so from the first frame** (`scenes.mjs --old "part"` or `--old all`, 2026-12-24). A forecast's own
     report has no picture of what has not fallen yet: it shows last year's, and ours opened on it with nothing said. FILE
     was marked only on pictures from a page named as older, and never on the opening or the cover, which are what most
     people see. Now it is on all three. A story whose pictures are all older has one on its cover, marked, where it had
     words alone.
149. **One photograph changed is five minutes, not sixteen** (`keepSound`, 2026-12-24). A Reel's voice was already kept when
     only its pictures change, but a story with no photograph of its own has its Reel taken off the moment one
     in it is passed over, film and all, and the voice said everything again. Its sound is put by (`moving-sound.m4a`) and
     goes under the new film, then is deleted. One badly said is not kept.
150. **A captioned picture can still be another story's** (`leadsAway`, 2026-12-24). A Reel of a school bus in a gorge came back
     with a film star and an actress over it, from the foot of a Telugu paper's page. Its related stories are captioned
     figures too, which was the only thing asked of a picture. Now one inside a link to another page of that site, or whose
     caption is one, is not this story's; nor is anything in a page's data that is a list. It was turned away before it could
     be posted, as every Reel is until it has been looked at, and that story has cards and no Reel: no photograph of it was
     fit to show (the only real one was of hurt children).
151. **Form 16: five more, the same afternoon** (`lib/better.mjs`, 2026-12-24). A Reel is offered only if it is better than the
     last one posted in five points, and the morning's had used up form 15's: Hasina's was better in two. So: (a) no shot
     waits (`SHOT_MOST`, `cutIn`): a cut comes a caption early rather than late, and a drawing that runs on is cut on
     itself, another of the story's photographs coming up behind it. The longest shot of a day's Reels went from about 4.7
     seconds to 3.4. (b) Where and when, on the first picture (`scenes.mjs --where "Kuwait City · Wednesday"`): the place
     was drawn in the first three seconds, and since 2026-12-22 the opening line covered them, so nobody had seen it. (c)
     “WHAT'S NEW” and “WHY IT MATTERS” beside the desk's name as those sentences are said (`markedAt`). (d) A dark picture
     is lifted (`liftFor`), its light only, and only where nothing in it is well lit: a face in a dark hall came out paler
     than it is, seen before it was sent. (e) The last page says how many newsrooms it was checked against
     (`newsroomsOf`), a number and none of their names. (b) is set by hand for every Reel, or it counts against it.
152. **A Reel made again starts from the pictures it had** (`lib/motion.mjs`, `hadPictures`; kept as `story.hadPictures`,
     2026-12-24). The other newsrooms are found through an aggregator, which refuses once it has been asked enough, and a
     morning of remakes asks a great deal: Hasina's came back better cut and with three photographs of the six it had. The
     finding is done once now; what is looked for again is only what is new.
153. **Politicians talking about a thing is not the thing told** (`lib/select.mjs`, `takenAsTalk`, `talkMarked`, 2026-12-24).
     The owner had to ask for Lakshadweep. The list had had it on the 22nd, as Congress MPs protesting in Parliament; it was
     rightly taken back as party talk, nobody asked what they were protesting about, and for a day and a half that headline
     stood as told, so the islanders' own story was a repeat of it, for the lists and for the breaking watch both. Now what is
     taken back as talk stops only its own headline coming back, and `dv.mjs withdraw` says: look up what it was about.
154. **A count of the dead goes on while a Reel waits** (`lib/feedback.mjs`, `countGrows`, 2026-12-24). Peru's landslide was told
     at 54 in the morning and 61 were known to have died by the time the owner tapped it. The hourly check now lists every
     Reel still waiting that counts the dead, the missing or the trapped and was looked at more than three hours ago: look it
     up, tell it again if it has moved, and pass it again either way.
155. **Who is on screen as the blamed are named** (`lib/motion.mjs`, `underTheBlamed`, 2026-12-24). Khyber's Reel said "the
     Pakistani Taliban, who have fought the state" over the faces of men waiting outside a hospital. A picture cannot be read
     for whose face is in it, but the words' own times are known, so `--review` now names, with 🟠, each photograph that is up
     from a word like "Taliban", "accused" or "gunmen" to the end of its sentence. A drawing goes there instead.

156. **A line could be left off the second card only (2026-12-24).** The Air India post was told from a chief minister's
     press conference, and his three lines stood on the third card: `headline.mjs --leave` could not reach them.
     `leaveOff` now looks at every card (`story.more`), several at once (`--leave "words;;words"`), and a card left with no line goes.
     In the same post two reports counted the flights in ways that do not agree (21 a week to 43; 24 to 168): neither
     is told, only what is true of both, *more than double*.

157. **The review's frames say which picture each is (2026-12-24).** Told apart by their order in a list, a lorry was moved to
     the words "found alive" and the woman who had been rescued left under "have never been found". `numbersOn`
     writes `picture 3` or `drawn` on every frame of the sheet; the number is the one `--drop` takes.
     The same evening: blogs that draw their own pictures are passed over (`OFTEN_MARKED`), and `told.mjs` says so
     when a Reel has no closing question of its own.

158. **Two stories of one newsroom were taken for one (2026-12-24).** Addresses were cut at the `?` before they were
     compared, and every story of some newsrooms is one page with a number after it (`newsDisplay?newsID=…`): a second
     would have been refused as told already, for good, once a first had gone out. `pageOf` (lib/better.mjs) drops only
     where the reader came from and keeps what names the page; `reelOut`, `whyNotNew` and `sameClip` use it.

159. **Some stories have no picture fit to show, and that is an answer (2026-12-24).** Bihar's order on sirens was made
     into a Reel three times: pictures a machine had drawn, a shop's horn, a lettered poster, a minister's face. Each
     round held the builder and put a Reel on the app that had to come off again. `motion.mjs --drop --all "why"`
     settles it (`story.noReel`): the Reel comes off, the words stay, and nothing tries again. An order, a rule or a
     court paper seldom has a photograph of its own: ask what there would be to photograph before telling one.

160. **The evening round-up was seven stories of the dead, and none of what we had posted (2026-12-24).** It looked for the
     posts of the day by the cards' own number or link; everything goes out as a Reel now, so of fourteen posted it counted
     none. `wentOut` counts a Reel as its story. Five posted at most (`POSTED_MOST`), then the day's biggest that did not go
     out, with a place kept for the world; four hard ones at most, two a desk (`HARD_MOST`, `HARD_DESK`). A count that goes on
     is left out after eight hours (`countOld`) unless it has been looked up: `roundup.mjs --since "…" --line "…" --edition
     --post --from` says what it is now, for the round-up only, and `--pick` shows what would be in it.
161. **What brings a Reel to people who do not follow us (2026-12-24).** The owner: "check in the internet what we need to
     do in each reel to get more reach and engagement". Instagram says three things: how long it is watched, how often it
     is sent on, how often it is liked; sending weighs most for those who do not follow. It publishes no weights and no
     best length, and the studies that do disagree. What could be measured was measured, on our own films: from one tenth
     of a second to the next the picture changed by 4 to 5.5 in the middle of a Reel and by 0.6 to 4.1 in its first second.
     So form 17: the opening picture lands from one side and nearer (`RUSH`), is cut to a second shot on a word (`secondShot`;
     only a little nearer where the page does not know whom to hold), its words land as they are said, its last moments are
     its own first picture coming down again, and every last page asks for it to be sent on. Quieter where somebody died
     (`calm`). `stirOf` measures the first second of the finished film, and one that hardly moves is not passed (`STIRS`).
     And Instagram and Facebook stop recommending accounts that mostly share what others made: the owner sent Facebook's
     own page of it the same evening. `mineOf` is the share of a Reel's time under a drawing of ours or the owner's film;
     of 24 out in two days it was a quarter. `MINE`, a third, is what four drawings make, each up for some three and a half seconds (`holdOf`), and it is a point like the others.
162. **A Reel for nine o'clock was refused at nine o'clock and two seconds (2026-12-24).** Seventeen sixes had been passed
     with `--by 21:00`, chosen for the nine o'clock hour, and put away as it struck: "it was only for before 9:00 pm". The
     hour it was chosen for is in time, and twenty minutes on (`IN_TIME`, lib/auto.mjs). One put away is not chosen again by
     itself; it waits for the owner's tap, and they are told in red.

163. **Kishan's face came in under Karanbir Singh's name (2026-12-24).** Every picture of the story was of one batter and the
     voice named two others. A drawing with `"stay": true` is up until its sentence is over, cut on itself in as many parts
     as leave none waiting (`cutIn`), so nobody's picture stands under another's name. Used wherever the voice names
     somebody there is no picture of. A day's Reels may be sixty (`MOST_PER_DAY`), and `--plan` says in red when one told is
     left waiting: the US jobs order waited an evening for a Reel that was never to come.

164. **Chrome froze half way through a card, and nothing was waiting on it (2026-12-24).** The test run stood for fourteen
     minutes and was stopped by the machine's own limit; an hour's news would have stood as long. A call unanswered for a
     minute (`PATIENCE`, lib/cdp.mjs; two for a film's pictures), or a page that closes, now fails every call on that page
     at once, and the card is drawn again in a new Chrome (`renderUrl`). Looked into in the working copy, the sample build
     went over the evening's list, which was put back from what was committed: `shortlist.mjs --fixtures` refuses that
     folder now, unless told `--over`.

165. **A Reel drawn from end to end (2026-12-24).** Eight stories of one day were left as cards because no honest photograph
     of them was to be had: an exam's dates, prices, a study of office jobs, sirens off ministers' cars, a leopard whose
     pictures were of another. They were among the most useful of the day. A story may have a `plate` (`scenes.mjs --plate
     "shield,indian-rupee,smartphone|teal"`, or `plate` in a hand-written one): the poster its Reel opens on, drawn by
     `drawPlate` in scene-draw.js — the thing itself, what goes with it, its state or country behind — and a drawing for
     every sentence, two for a long one. No photograph is looked for (`picturesFor`), so nothing in it can be somebody
     else's, a stranger's, or of another day, and all of it is our own work. It stands on its own colours
     (`plateGround`), always as a card. It is not for one person's story, nor for what somebody photographed. Being a new
     kind of post, it waited for the owner's tap until they said otherwise, on 25 December: "i want you to start posting by
     yourself" (`DRAWN_ALONE`, lib/auto.mjs).

166. **What the eye caught in six Reels, made into checks (2026-12-24).** Six were made for the next morning and five sent back.
     Each reason is now looked for before a Reel is made: a video's thumbnail with its play button (`MARKED`); a podcast's
     lettered cards (`OFTEN_MARKED`); somebody cut out and set on white (`nothingToSee`); two pictures with a thin white line
     between them, which the join test blurs away (`ruledOf`: 0.94, 0.89 and 0.70 against 0.54 for the nearest photograph);
     "Space station · Thursday" laid across a name. The cover is the picture a Reel was said to open on (`coverPick`), a
     helpline is said a figure at a time ("one nine three zero", `numbersSaid`), and a map is one colour under its title.

167. **A photograph is judged whole (2026-12-24).** The frame sheet shows the middle of each picture, as the film does: a news
     channel's mark at the edge of the one Jaiswal's Reel opened on was seen only in its ninth making. The maker keeps every
     photograph of a Reel, whole and numbered, in `moving-pictures.jpg` beside the film (`wholeSheet`), and `--review` says where.
     A mark is never cut off to use the picture; a border printed round one is (`borderOf`). How far down a picture is held can be
     said by hand (`--hold "part|0.42|0"`), for a head a near shot cuts off. And a picture that is not among those to be shown
     (`--only`) is not fetched: when one of those turned out to be two in one, the last good picture had been thrown away for it.

168. **Ground the colour of skin is not a person, and a sheet keeps every photograph** (2026-12-24). The page looks for skin to
   know where to hold a shot. Beside Jaiswal, batting in blue and red, lay brown earth out of focus: the opening was held on it and
   he went off the edge of his own Reel. A face lies close together and is no plainer than the rest of the picture; so where the
   colour is loose and there is less than 0.45 of the detail there that there is elsewhere, the shot is held on the detail
   (`heldAt` in `automation/motion-frame.html`; he measured 0.3, another batsman 0.6). The first guess, that blurred ground has no
   detail at all, was tried on 44 photographs and was wrong: measure before mending. The sheet of whole photographs (item 167)
   showed only the last one on the runner: FFmpeg begins a page again when the kind of colour changes, so each is put into the same
   kind first. And a test that returns a sentence instead of false can never fail: `ok` is given true or false.

169. **Form 18** (2026-12-25), the day's five: more picture and bigger words (the picture went up into the head's room; two lines of
   words still end above the bottom fifth, where Instagram lays its own, and a test holds them there); the word that matters hops as
   it is said (`jump`, `sayWord` in `automation/motion-frame.html`: it grows no further than half the space beside it, or
   "Hyderabad" runs into "by"); the last page and the caption say whom to send it to (`story.send`, `told.mjs --send "someone going
   to Kashmir"`, `whyNotSend`), since being sent on is what brings people who do not follow us; the opening is held on the person
   (item 168); and a name known by its letters is said by them. A story written by hand is not fit to tell without a `send`.
170. **What a check calls wrong is looked at before it is made again** (2026-12-25). "ICICI", a second long because it is five letters,
   was taken for a hole in the voice, and forty minutes went on saying the whole Reel twice (`ownTime` in `lib/motion.mjs`). An older
   run then put its own take over the Reel that had been passed and sent to the owner (`passedSince` in `motion.mjs`). And the facts
   of a Reel that is waiting go on moving: Jaiswal's named a side that had been changed the day before, and the spacewalk's a day
   NASA had put back. Each is looked up again before its hour, and one that is out of date cannot go: changing its telling takes its mark off.

171. **A photograph set on words is seen whole, and held where it was said to be** (2026-12-25). `scenes.mjs --at` puts a picture on a word, and the planner took
each such picture for somebody being named: half as near again and in the very middle, whatever `--hold` said. The voice said "He is Jake Paul" over the
other boxer's face, with half of Paul's at the edge. Now a picture set on words that name nobody has a move of its own, `set`: the whole of it, coming slowly
nearer, on where it is held. One of somebody named is still near, and goes where `--hold` says, or to whoever the page finds, before it goes to the middle.

172. **The picture asked for and not found is said** (2026-12-25). `--open` names a picture by a part of its address. When its page could not be read that time, the
Reel opened on the next one and nobody was told: a story about a 700-year-old book had no book in it. `--review` now puts it with the faults in red, and it is
not passed until another page of it is given. Seen the same morning: the last page shows the whole of the opening picture, so a number plate cut off by every
shot before it can be read there. Look at the last page at full size when there is a car in the opening picture.

173. **A picture by its own address, and what is not fetched is said** (2026-12-25). `scenes.mjs --pages` takes a picture's own address as well as a page's, for when
the page will not be read. A photograph that could not be fetched was passed over without a word; the job's log now says which, and why. A drawn Reel's poster is
never marked FILE. And a story written here by hand, whose first line said the headline over again, lost all its lines on the cards: a cover, and "Follow". Only
that line goes now, and `from-story.mjs` refuses one that would be drawn with no line at all.

174. **A Reel waited for a picture nobody had been sent to fetch.** The Icelandic book's own address was
     written in (`scenes.mjs --pages`) after its Reel had been made without it, and nothing made it again:
     what was asked of its pictures was compared, where to look for them was not. The story now keeps when
     its pages were last given (`pagesAt`), the Reel which of them it was made from, and one not looked at
     is made again, once (`stale`).

175. **One told again does not keep the headline of the one taken off** (2026-12-25). A death in police custody was
     put right and put in again under the same headline, and its cards were drawn from the wrong version: a post finds
     its story by its headline, and the one taken off stands first. `from-story.mjs` now refuses such a headline
     (`whyNotNew`, `off`). What was wrong in it is a lesson too: two local newsrooms had "the eighth death in five
     months", the wire "the seventh since July" — eight shootings, seven dead. A count of how often something has
     happened is looked up outside the story's first reports, and told as "at least" the lower one.

176. **Somebody's private details are not copied from a comment** (2026-12-25). A mother in a refugee camp wrote her
     son's name and health under a Reel about the UN, asking for help, and `data/comments.json`, which anybody can
     read, kept the words. `personal` (lib/comments.mjs) knows a form filled in, a number or an address to reach
     somebody at, a child's illness: that such a comment is there is kept, and its words are not. The owner is told,
     and reads it where it was written.

177. **An opening line is measured as it is said** (2026-12-25). "17,865 requests went in, and only 377 were dealt
     with" is ten words on the page and twenty aloud, and held one drawing on the screen for seven seconds.
     `whyNotOpening` counts the words of `forSpeech`: 15 at most, which every opening before it kept to.

178. **A namesake is never shown** (2026-12-25). A film story named the actor Imran Khan, and its Reel showed the
     former prime minister of Pakistan: Wikipedia's plain title belongs to the best known of that name. Now a film
     story's people have to be of film or music by Wikipedia's own line for them, and a sports story's of sport; in
     any other, a name that several people are known by (its "(disambiguation)" page is asked for too) is shown only
     where the story calls them what Wikipedia calls them (`filePictures`). Seen on the frame sheet, before it went out.

179. **An old picture is offered once more, as a file one** (2026-12-25). A look back at the year's new animals was
     told on December 25 with reports of April: their photographs were passed over as too old to be the day's, and
     then never looked at again when the same pages came up as file pictures (`seen`). And a place is left out when
     those who guard something ask for it: the gecko is taken for the pet trade, and its hills are not named.

180. **A Reel has twenty-four hours in the app** (`OFFERED_HOURS`, `cameIn`, `expired`, `automation/lib/board.mjs`). The owner,
     25 December, in the morning: "please clear everything everyday and bring the new ones" (22 Reels waited and ten were the
     day before's), and at noon: "The reels should show the time its posted in our app and the newer ones should come in the
     front, if the reel is not posted by me in 24 hrs just delete it and make the next one." So each says when it came in (when
     it was passed: `checked`) and how long it has left, the newest is in front, and at twenty-four hours it leaves the app and
     auto-post to the minute. The next run of the Reels' workflow deletes it and its files (`motion.mjs --expired` does it at once;
     `--delete --edition … --reels …` deletes one at the owner's word; the history keeps them). Never deleted: one posted, one
     given a time, the owner's own video, which has two days. Its story's words stay with its list, and it is not made again. On
     Today, a story whose Reel is out moves under Posted, and answered notes and comments heard go after a day.

181. **A place on a picture is where the picture is** (`placeSaid`, `automation/lib/filepics.mjs`). A Reel of Santas in Rio,
     Seoul and Thessaloniki said SEOUL over a photograph of Thessaloniki: the first place found anywhere in the telling was
     taken for the picture's. With several places in a story, it is the one its opening names, or none is said;
     `scenes.mjs --where` still says it by hand. A story of several places is written around the one its photographs are of,
     and the others are drawn. Happy stories (charity, volunteers, a rescue centre, Santas) have the lighter bed (`moodOf`).

182. **One file at three sizes is one photograph** (`sameFile`, `automation/lib/motion.mjs`). "jake-paul.jpg" and the same with
     two sizes asked of it went into one Reel as three pictures, all of them due at the last sentence, and the drawing made
     for that sentence never had its turn. Its name was too short to go by. The same address ending in a picture's name is the
     same picture, whatever follows the question mark; also when it is passed over.

183. **Two frames of one video, side by side** (`isSplit`). Both halves are the same bus and the same green scarf, so the join is
     soft: 4.7× where 12× was asked. One at the very half (0.50), at 2.8× and 0.65 of the height, is a join now. Of 510 pictures
     measured in the runs of 24 and 25 December four stood so, and each had been taken out by hand. In the same Reel a
     "Web-Thumbnail" had a machine's portrait of another woman in the teacher's place: an address that calls itself a
     thumbnail somebody made is passed over (`MARKED`).

184. **A fetch that hangs is given up on** (`motion.yml`). On 25 December GitHub took an hour and three minutes to hand a run its
     files, 139 seconds being the most in the 49 before it, and the two Reels behind it waited all that while. It has six minutes
     now, and then one more try. Only the workflow that makes Reels: those that post are left as they are, and
     start half an hour before their time.

185. **A coaching class's poster is no photograph** (`motion.mjs`, `MARKED`). Two dragonflies found again in Kerala had one
     picture between them in the newsrooms; looked for further off, the job took an exam class's poster, its name across the top
     and the insects' in yellow underneath, and opened the Reel on it. Those pages, and one whose animals come out of a picture
     library, are passed over by name now. The Reel was deleted and the story stays a written post: a story nobody has honest
     pictures of, and which is about how something looks, is not drawn either.

186. **A gallery is read, and a photograph is asked for whole** (`lib/articleimage.mjs`). The world's biggest ice park came back with
     two photographs, one of them shown six times, though three agencies' galleries had been named for it: their pictures stand in
     plain paragraphs, and only a page's own picture and its captioned figures were read. A page named by hand as `gallery:https://…`
     (`scenes.mjs --pages`) is read through now, since every picture it gives is looked at; any other is read as before (a video's
     page, read through, gave a red panda and a polar bear). And NASA's first pictures from
     the Roman telescope came at 770 across, cards cut by WordPress (`?resize=`) from photographs kept whole at the same address:
     that is asked for first, in a Reel made again too. The galleries' eight photographs all had the agency's name in the corner, which
     the shots cut off and the sheet of whole photographs showed: a mark is not cropped away, so that agency's pages are passed over
     by name (`MARKED`) and a clean gallery was named instead.

187. **One party's attack on another is talk, whichever side makes it** (`lib/publicity.mjs`, `isPartyAttack`). The rule knew the
     attacks of those who govern the Union and nobody else's, and "Rahul Gandhi targets BJP…" was a breaking story on 25 December.
     The owner's rule is for both sides. A death, an arrest, a clash, a court asked or a complaint made is that thing's news still.
     Measured on every story offered and posted up to that day: it takes that one headline and no other.

188. **A party's list of its candidates is its own business** (`lib/publicity.mjs`, `isPartyList`): "Full List Of Congress Candidates And
     Their Constituencies" was a breaking story on 25 December, three hours after one party's attack on another. What a list sets
     off — somebody quits, somebody on it is charged — is news as before. It takes that one headline out of all offered so far.

189. **A picture that says poster is one** (2026-12-25). Shah Rukh Khan's *King* came back with two film posters and two joined pictures
     among six, one of them called `SRK-King-poster.jpg`, and King Charles's Christmas message with a photograph that a site prints its own
     name along the foot of. `MARKED` (motion.mjs) now passes over a file whose own name ends in *poster*, and that site; of every
     picture met so far it takes only those. The drawn-together ones are still for whoever looks: nothing in an address tells them.

190. **A default icon is no photograph** (2026-12-25). A page on the Queen's first television message had no picture of its own, and its
     site's grey crown, `Default-icon.png`, was shown six times in King Charles's Reel, marked FILE. `FURNITURE` (articleimage.mjs) knew
     *default-image* and *default-thumb*; it knows an icon, a photo and a featured one now. Of all pictures met so far it takes that one.

191. **The camera finds the face** (form 19, 2026-12-26; `lib/faces.py`, `heldOnFaces`, `automation/models/`). A shot was held on what is
     the colour of skin, and an old wooden spear is: Shah Rukh Khan's Reel opened on the spear, with him off the edge. A small free
     model (MediaPipe's, Apache 2.0, 1 MB, in the repository) now says where in each photograph a face is, never whose; tried first on the
     thirty-five picture sheets of three days, it found faces turned aside (the teacher at her wheel, George the Fifth), and nothing in
     trains, birds or galaxies, where OpenCV's old one found a face in snow. It runs in a place of its own on the film job (`DV_FACES`),
     and where it is not to be had the film is framed as before. What is said by hand (`--hold`) still comes first. With it, the same day:
     who is brought in on their own words stays, in a nearer shot, until the sentence is over (`shotPlan`); a drawing stands on the
     photograph just seen (`groundFor`: "1932" was printed over Charles as the voice told of his great-grandfather); the line of a
     list that is being said stands out; and things to do in turn are numbered (`"steps": true` in a list).
     A cover is cut round the face as well (`lib/covers.mjs`, `hold`), and is of the picture the Reel opens on.

192. **A story told again has no film to tap until the new one is there** (`lib/board.mjs`, 2026-12-26). The mine in Meghalaya: the Reel
     waiting for the owner said five dead, the toll had gone to at least eight overnight, and the words were put right while the old film
     stayed on the shelf for the half hour it takes to make the new one. Auto-post would not have sent it (`asTold`); a tap would. It
     stands under "Not ready yet" now, and says that the story has moved on. Of sixty-four passed films it takes that one.

193. **The home page has every Reel that may still be tapped** (2026-12-26). It counted those of the day's own list, and a new day's list has
     none: at eight every morning in India it said "Reels ready to post: none", with fifteen on the Reels page. It reads the lists before
     this one too (`today.json`, `earlier`), and each Reel leaves when its twenty-four hours are over, as there. Seen on the way: a clock that
     rounded its minutes after its hours said "8:60 pm" for the half minute before nine (`lib/timing.mjs`).

194. **A page named as older gives FILE pictures, by whatever way they were found** (`fromOlderPage`, `lib/motion.mjs`, 2026-12-26). Passengers
     had filmed a US warship off Cuba; a clearer photograph of the same ship, of 2020, was named for its Reel without "now:", so that it
     would say FILE. It did not: the search for other newsrooms had come upon the same page a step before, and took it as today's. The
     mark goes by the page now, not by the step. Seen in the frames before it went to the owner. The last page shows the opening's
     picture again, and says FILE as well since then (`drawLast`).

195. **New words for a cover reach a drawn Reel** (`coversDue`, `makeCovers`, 2026-12-26). "WhatsApp to any app" was put right to "If
     WhatsApp could reach any app", since it is an idea and not a thing done, and the cover did not change: only the cover was due, and its
     picture, `drawn:message-square+…`, is no address to fetch. The poster is drawn again for it. A cover drawn by itself had also lost the
     FILE of an older picture; it is carried now.

196. **The world's news was being thrown away** (2026-12-26). The owner: "Where are all the international news". Kyiv was hit by
   missiles moments after the Christmas truce ended and the channel never said so; seventeen people died in Ecuador and it was never
   offered. The trial of new sources now prints every headline it reads (`--print-pool`), and the rules were tried on that morning's
   2,079. With the same headlines the world's desk goes from one new story to five. What was wrong: (a) The breaking story on offer
   said the truce had ended "with no reports of major strikes", and every report of the strikes was taken for that story told again,
   there and in the record of what was offered: now a story does not stand for an attack or a death it does not tell
   (`aNewAttack`, lib/select.mjs). (b) "Ecuador landslides triggered by heavy rains kill 17" was told already by "Death toll in Peru
   rises to 73 after mudslide triggered by heavy rains": two headlines that each say where, and name no country in common, are two
   stories (`elsewhereThan`, lib/countries.mjs). (c) The midday list looks back ten hours, the evening's twelve and a top-up six, so
   what one newsroom reported through our night was too old when the second had it: what happened abroad has a day to be found in at
   every list (`WORLD_HOURS`); what was offered is not offered twice whatever the window. (d) The rule that a headline must say
   something happened made "baned", "traped", "nabed" and "canceled" of the verbs whose last letter doubles, and had no word for a
   river that overflows, a battle, survivors or "deadly" (lib/verbs.mjs). (e) Ecuador and thirty other countries were not in the
   list of what is abroad (lib/sections.mjs). Google News's own page for the world, from India and from Britain, and Reuters' world
   section are read from now on. After each list the day's biggest stories abroad are searched for by hand (docs/HOURLY.md).

197. **A photograph cut to two shapes, and a year in a picture's name** (2026-12-26, Ecuador's landslides, seen before it was
   sent). The same men digging in the same rubble were two shots, one paper's 4:3 and another's wide strip: neither the difference hash
   of the whole nor of the middle square survives a strip taken off the top and bottom. The taller of two pictures is now cut to
   the wider one's shape, sixteen steps from its top to its bottom, and each cut is compared (`cutOfOther`, lib/motion.mjs). Measured on
   465 pairs from four days' Reels: the five that were one photograph came out 1 to 4 bits apart, every other pair 12 or more; the line
   is 8. And "atacames-ecuador-beach-street-2005.jpg" was a sunny street under "the mud came down on homes": a year older than the
   story's, alone in a picture's name, makes it a file picture (`fileByAddress`, lib/newspics.mjs). Of 481 pictures kept before, it finds
   that one.

198. **A count of years is looked up** (`toLookUp`, lib/ours.mjs, 2026-12-26). "For 45 years, nobody from New Zealand had matched
   him" opened the cricket Reel; it was one newspaper's headline, another said 49, and Richard Hadlee had done it in 1979. Found by
   the last look before it was passed. `told.mjs` and `from-story.mjs` now print a count of ten years or more beside the "never" and
   the "first", with the year it would mean, and the year itself is said where the reports give it.

199. **A fire is not a missile strike** (`kindsOf`, lib/newspics.mjs, 2026-12-26). The Reel of the missiles on Kyiv showed a coffee shop
   on fire: "one person dead" and "Kyiv" were in both headlines, and four words in common made them one event. Where two headlines
   each say what kind of thing it was (a strike, a fire, a crash, a flood, a quake, a crush, a crime) and agree on nothing, they are
   of two events, and the other's photographs are not looked at. The same hour: a folder for each photograph and a file for each size
   of it ("…/01d1c19…/1200x630.jpg") is one photograph (`photoName`), as a night picture is too dark to be told by its look; and
   (item 198) a Reel whose opening line alone was put right is refused, on the shelf and at `--checked`, until it is made again (`asTold`).

200. **The watch put the record back** (`push-data.sh`, 2026-12-26). The owner tapped ten Reels at 2:30 pm India; the Meghalaya mine's
   was posted on all three places and written in data/ledger.json, and fifteen seconds later "Watch - nothing new" sent a copy of the
   record from before it. The watch reads the record from main to see which breaking stories were posted, `git checkout` leaves what it
   takes in the index, and a push of one path carries whatever the index holds. A story whose row is gone looks unposted: it could have
   been offered, or posted by itself, again. Now the watch reads without taking, and `push-data.sh` never sends a file the approvals
   share, whatever is in its index. Of 260 changes to the record, that one row was lost; it was put back the same hour.

201. **A drawing made by a machine is no photograph, and a garden is no hospital** (26 December). The robots' Reel came back with a third
   picture: cogs and a toy robot, with the page's own title written over them. It was the card that page is shared with, kept at
   `…/_share/ai_df2f69…_en.jpg`, and nothing in its name was on any list. `lib/newspics.mjs` now refuses the folder (`_share`, `share-images`)
   and the name (`ai_` and a long number, "ChatGPT Image", "ai-generated", Midjourney, DALL-E): one of 811 addresses in all our lists, the
   one it was written for. The same hour, no question could be asked under a man who weeded for 50 years, because the forest is
   "critically endangered" and `GRAVE` in `caption.mjs` reads "critically" as somebody in hospital: not before "endangered" now. And his
   Reel said he planted about 80 trees, as two reports of the day do; an older programme says 1,500. The number is out, and what the
   photographs show is in: the weeds he pulls out, woven into more than 200 giant nests. Look at the pictures before the telling is
   settled: they often hold the best line.

202. **A picture once, and whole** (26 December, three Reels in one hour, each seen before it was sent). Brazil's opened on a fire engine and
   cut to the same fire engine: one newspaper's copy had more sky and another's more road, so neither held the other and no hash agreed.
   `overlapOf` (`lib/motion.mjs`) lays one over the other, small and grey, at every place and thirteen sizes; on 53 past Reels every pair at
   0.94 or more was the same picture to the eye, seventeen of 560, and none that was not. The anganwadi workers' had the crowd of the day
   before under a new address from the same newspaper: `shownBefore` holds each picture against the looks kept of every Reel passed or posted
   in the last fortnight. And it had two pictures of one crowd set side by side, where little changes at the join: `splitOf` now looks at the
   very middle too, and asks how far it stands out from the eight columns on either side. (A portrait set beside a crowd, joined at
   four tenths, came next: anywhere in the middle half, a join that runs nearly the whole height and stands out twice over.) A name that says "video-play" is refused.
203. **A bigger picture in its own shape** (26 December). Kyiv's Reel had been passed and sent when a botanist in the next one looked too
   wide: `biggerVariants` asked for 1200 across and left the height as it was, and the Australian broadcaster's server sent exactly that, a
   photograph pulled a third wider than it is. Four posted Reels had one or more (24 to 26 December). The height goes up with the width now.
   Looking at a whole-picture sheet, look at faces and wheels too: a round thing that is not round is a fault of ours.
204. **What became of what we posted** (26 December: "Are we learning something from insights and making reels better every time"). Partly,
   was the true answer. Instagram had refused every morning, because the key that posts may not read insights; and Facebook had refused every
   Reel, because a Reel there is a video and a video has no `shares`, so the whole question fell with one word. Nobody had read the log.
   `facebookReelFor` (`insights.mjs`) asks a video for a video's fields and drops one that is refused; the first answer was 46 Reels, 993 views
   between them, the middle one 3. `publicCountsOf` reads what anybody can see under each Instagram post. And how each Reel was made
   (`madeOf`, `lib/performance.mjs`: desk, length, opening, photographs or drawn, cuts, pace) is kept beside it in the record, because the lists
   are gone two days later. `learnt.mjs` reads the two together and says what the most watched have in common, never of fewer than four.
   The measuring job is still not told the account's id, without which nothing can be posted. The views were then asked for by name in the
   study (`study.mjs --ours`), which has the id and only reads: refused too, "(#10) Application does not have permission", the same day. So
   there is no way round it: how often Instagram shows a Reel is known only with the owner's own reading key, `IG_STATS_TOKEN`, and
   `--ours` is for the day it is there.
205. **Whose face is that** (26 December). The tiny shrew of Colorado had four photographs. One was the journalist who had written one of
   the reports ("bron.png", Bronwyn), and the voice was naming the scientist over it: `isTheWriter` (`lib/articleimage.mjs`) reads who
   wrote the page and takes no file whose every word is that name. Another was a live shrew on a log, on a page that itself said nobody has
   a picture of this one alive: no rule sees that, so look up what a picture is of before it is passed, above all where the thing is rare.
   And its drawing of two years said "undefined" twice, because the years were given under other names: `whyNotScenes` refuses that now.
206. **Plain words are quick words** (26 December). The voice is set to the syllables a second of our most watched Reel, 4.65. Its words ran
   longer than ours do now: told plainly, at the same syllables, forty-one of forty-nine Reels were read at more than 190 words a minute
   inside their sentences, the middle one at 204, where that one was at 185. The review said "still to better: a steadier speaking pace" under
   nearly every one, and nobody asked why. `matchedPace` keeps to both now, the slower winning, and a Reel grows by two or three seconds.
   Whether it is watched longer for it is for the Sunday review (`learnt.mjs` keeps each Reel's pace beside its views).
207. **A place that was promised and never given** (26 December). The round-up's own notes kept "a place for any other desk", and there was
   none: India may take seven of the eight and the world the last. LeBron against his son had gone out at six and was not in the day's
   eight. The weightiest story of sport, science or money that was posted, and in which nobody died, is taken first now and shown last;
   and what is left to fill is filled with what was not posted before what was (`pick`, `lib/roundup.mjs`).
208. **The part of a picture that may be seen** (26 December). The best photograph of Ogi, the police dog who found a lost girl of three,
   has the girl in it too, in the sergeant's arms and with her eyes uncovered. A shot can be held on the dog (`--hold`), but the opening,
   the cover and the last page take the picture whole. `scenes.mjs --crop "part|0,0.44,1,0.56"` (`pictureCut`, `cutFor`) cuts it as it is
   fetched, so nothing after that has the rest of it. It needs `--only`: the same photograph from another newsroom would come in whole.
   A cover drawn again for new words fetches the picture by itself, so it is cut there too (`cutFilter`, `coverPicture`).
   Never to take a mark off a picture. And a story written by hand is held to the rule a list's is: nothing is asked under somebody hurt.
209. **Five for 27 December, from what was wrong on the 26th** (form 20). Each was seen in a Reel of that day before it was a rule.
   *The map*: South Africa stood in a corner of its own map because two rocks far down in the ocean are its too, America beside all of
   Alaska, and the name lay over the country it named. The map is framed on the piece of land the place is on (`landPieces`, `landFrame`
   in `scene-draw.js`), comes in to the place, and puts the name where it covers least land. *Titles over a list* were 46 high and are
   68, in our headline face. *What stands out by its colour* is kept in the shot where there is no face (`standsOut`,
   `motion-frame.html`): the straw round a small hippo had more detail in it than the hippo. Tried on 303 of our photographs. *A tall
   photograph with its own blur on either side* is cut to the photograph (`stripsOf`): ten of 239 had it, and none of the others is
   taken for one. *The last question is said aloud* (`signOffOf`) where the story has one of its own, in place of "Follow us for
   more"; whether it brings answers is for the Sunday review.
210. **A picture read against the sentence over it, again** (26 December). "Until he slept", said the voice, over a baby wide awake; the
   reports had both. What a photograph shows wins over what a report says of it.
211. **A number over the wrong words** (26 December). In Ladakh's Reel "63 brought out" had its word a second after "2 dead", too soon for a
   cut of its own; "2 dead" was set to stay until its sentence was over; and the 63 was then shown when a place was free, two sentences
   on, as the voice said that three had died in Gurez. `shotPlan` lets the next drawing of the same sentence take over from one that
   stays, and never brings a drawing on once its sentence is over. `--review` says in red of one that is out of place (`outOfPlace`) or
   that never came on (`neverShown`). Of 60 Reels looked at, this one alone had it.


212. **Made again from the pictures that were looked at** (27 December). The man of 81's Reel had been passed with three photographs of him.
   It was made again only because a drawing was to say something else, opened its pages afresh, and came back with Serena Williams as the
   voice said his name: one page told what her old coach had said of him. The same hour Brazil's fire, made again for one sentence, came
   back with a pile of newspapers, and then with firemen in another city. `keptPictures` (`lib/motion.mjs`): what a Reel was passed with is
   written on its story (`picturesKept`, by `--checked`), and made again it is made from those and no others, with nothing else opened.
   New `--pages` ask for more and forget them; `--only` goes before them. The first look at a remade Reel is still at every picture whole.
   And a local newspaper's photograph 3,840 across came at 1,200, because its address says both: `biggerVariants` asks for it at 2,400.
   Brazil's third film was then never made: taken off for its picture, it was a new one to make, and the list it stood in was twelve hours old.
   A story told in the last six hours is made for the main list too, as it was for the earlier ones (`plan`, `still`).
   And `normalise` made a photograph smaller before it cut the blurred sides off: 720 across were left of 3,840. It cuts first, and what is left is at most 1,600.

213. **A joined picture that is alike on both sides of its join.** Perre's stone face (27 December) came as two photographs on the same white
     cloth, side by side, and as a poster in a frame of six; both were under the lines `isSplit` and `isStack` drew, and both were in the Reel.
     A join that is weaker but stands out far more than what is beside it now counts. Measured on 226 pictures from 52 Reels before it was
     drawn: it takes those two and nothing else. Asked across the half as well, it took a man on his lawn, so it is not.

214. **Three things that were true one by one and not together** (27 December). A photograph marked FILE with "Bangkok · Saturday" across it: the
     place and the day now wait for the first photograph that is not old, and are not shown where there is none (`whereFrom`), nor counted. The
     word FILE over an astronaut's chin: where the picture runs to the top of the screen it stands at the foot (`tagLow`). And a father named
     while his son was on the screen, a helicopter under a bomb: those are looked for by eye, in every Reel, before it is passed.

215. **A website's name is not a picture (27 December 2026).** The first cut of the Mars Reel said "NASA's robot on Mars" over a
     website's own name, white on purple, and "no other machine" over the poster of a meeting. The flat-ground test wanted 86 parts
     in a hundred of one grey, and big letters leave only 75. `nothingToSee` now also asks for two greys, far apart, with next to
     nothing between them (`TWO_GREYS`): of 193 photographs shown in our Reels this is the only one that has it. A lettered poster
     from another page of the same site still gets through, and is taken out by eye (`motion.mjs --drop`). NASA's own banner came next
     time, "/img/og.png": a file called nothing but `og`, in a site's own folder of images, is its picture of itself (`NO_PICTURE_OF_ITS_OWN`).

216. **A story put right while the next list is being built (27 December 2026).** The midday list takes its copies when it starts, and the
     bank story was put right four minutes later, in the morning's list: the copy went on saying that village roads were unpaid.
     `checked.mjs` now compares each carried story with the one it came from (`leftBehind`), says in red which is older, and does not
     mark the list as read until it is put right.

217. **Who is playing is not breaking news (27 December 2026).** A cricket board's note on two injured players reached three newsrooms
     within the hour, and the watch sent it to the owner as breaking. `teamNews` (lib/select.mjs) keeps such a story for the day's list:
     by most of its headlines, and never where somebody in the ground was hurt. Of 457 titles kept it takes seven, all of them such.
     The same day: a picture may be put at its words by the page it was found on (`cueFor`), phys.org is asked for the whole
     photograph, and a builder that hangs is given up on after fifty minutes.

218. **The film-maker and the judge agree (27 December 2026).** `cutIn` let a shot of 3.6 seconds stand and `lib/better.mjs` wanted 3.4:
     the Reels of the mine, of Mars and of the AI study were each made again for a fifth of a second, twenty minutes a time. A shot
     over 3.42 is now cut when the film is made, in as many as it takes, on a caption, a word or in the middle; a drawing cut twice
     stands on a third photograph, where it went back to the first.

219. **Facebook shows our first six (27 December 2026).** The owner: "we are not getting view now we need to learn form insights".
     Set in the order they went out, a day counted from midnight in California (1:30 pm India), the first two Reels of a day had about
     200 views on the Page, the third to the sixth 20 to 45, and the 48 after them 0 to 3, on each of three days; between twenty and thirty a day
     were being sent there. `pageIsFull` (lib/facebook.mjs) can keep the Page to its first six: `REELS_A_DAY`, null until the owner
     says so. A photo post does not count, and a record that cannot be read holds nothing back. `learnt.mjs` tells the first six from
     the rest from now on. In the same numbers: a sports Reel had 40 views on Threads and every other desk 7 or 8; one drawn from end
     to end had half a photographed one's on Threads and a fifteenth of it on Facebook; several at once or apart made no difference on any of the three.
     Instagram's own views cannot be read yet: only its likes (the middle Reel has 3).

220. **Somebody else's name on the picture** (27 December). Sahaja Yamalapalli's Reel had a picture called "vaidehi-chaudhari" over
     "a first tennis title": a page about the tournament named both players, and its picture was of the other. Whoever looked had
     only the address to go by, in a list of five. `namesAnother` (lib/motion.mjs) finds two words side by side in the file's name
     and in its page's address that the story never says, and the review says so in orange. Over the 190 pictures of these days it
     speaks up a handful of times, mostly for a place in another language. It only tells; the picture is taken out by hand.

221. **A Reel already passed is not judged twice** (27 December). The dead in a Reel waiting for the owner are looked up again every three
     hours, and it is passed again to say so. That weighed the same film beside whatever had been posted since, and Nigeria's, true in
     every count, was refused. `passedBefore` keeps what it was passed on. A film made again is a new one, and is weighed.

222. **A side in a match is not a place** (27 December). "Then came Kerala, who had crushed them" put KERALA on a photograph of Tamil
     Nadu's team, whose final was in Indore. In sport a place is said on a picture only where the telling or the lines say in, at or near
     it (`placeSaid`, lib/filepics.mjs). `scenes.mjs --where "Indore · Sunday"` still says it by hand.

223. **A picture asked for twice comes in twice** (27 December). `scenes.mjs --at` took "her own team at the news, and again at the last
     words", and the film knew of the first only: the Railways' team stood under "now belongs to her home state" in three films of
     twenty minutes each. `cuesFor` gives every one, `shotPlan` brings the picture back on its later words (`more`). The timing is all in the
     voice kept with a Reel, so which picture stands under which words can be read before a film is made again (work/preview.mjs).
224. **A headline in Hindi is not a repeat of an English one** (27 December). A Baiga village's first electricity was refused as a repeat of the
     Santas of Thessaloniki: with the Hindi words gone both had only a 40 left. `similarity` compares nothing it cannot read.

225. **Listened to for the words it ends on** (27 December). A Reel ends on its own question since 24 December, and the last listen on the
     builder still waited for "Follow us for more." So the ending was "not clear" in every one, and each was said and drawn a second time,
     eight minutes, never the better for it. `endedOn` gives the ear the film's own last words.

226. **A picture had before is asked for three times** (27 December). A Reel made again fetches its photographs again, and one slow answer lost
     one for good: the dig at Malaiyadipatti went from five photographs to two. `askedThrice`, six and twelve seconds apart, for those only.

227. **A picture known by its first bytes** (27 December). The one photograph of Sooryavanshi's 33-run over came from a server that calls
     whatever it sends an octet-stream, and was turned away as "not an image". `pictureIn` reads how the file begins; a page, or a file
     with another name, is still refused.

228. **An advert, a plate and an animal** (27 December). The Reel of a hoofed animal from Rajouri opened on two strangers at a laptop: the
     card a library shares its pages with. A name like that is refused now (`STAND_IN`). A geologist's map and a family tree from the paper
     stood under a mouse-deer: a journal's plate is passed over (`isPlate`) unless it is named with `--only` or `--crop`. And an animal, a
     building or a thing can be shown: an article of Wikipedia among `--pages` gives its lead photograph (`leadOf`), marked FILE. The same evening an agency's own mark, red dots on white, stood twice in the hockey
     champions' Reel: `nothingToSee` knows two greys with little between them at half the picture now, not only at three quarters. And a year too wide for its drawing lost its last letter: it is made smaller now.
     A picture asked for by its page and not used says why in the builder's log; a hippopotamus had gone missing without a word.

229. **Kerala by its new name** (27 December). The death of the man who ran Sabarimala's temple board was broken as WORLD NEWS: the headline named
     the temple and no state, and its reports say Keralam. The new spelling and the great places of pilgrimage are home now (`AT_HOME`).

230. **Three people in a row** (27 December). One voter in three was to be drawn, and the three stood one above another, the last cut off and the words
     under them gone: any count of one to four did. Each is as wide as it is drawn now. And Serbia's outline is a claim about Kosovo: not drawn.

231. **Five better, form 21** (28 December). From five Reels stopped the evening before: the opening's nearer shot keeps the whole head, hair to
     chin (`heldOnFaces` says where they are; motion-frame.html, `most`), what is named is shown, a few people stand in a row, no face stands
     under a crime's words, and no advert or logo passes for a photograph. `work/openshot.mjs` draws an opening from a kept voice in seconds.

232. **An older picture never fills the sentence that says the day** (28 December 2026). A wild elephant was pulled out of the sea in Sri
    Lanka, and its Reel had one clean photograph of it and four of the navy's rescue of July 2017, each marked FILE. The empty second under
    “off Kirinda in the south of Sri Lanka, on Saturday” was filled with the next picture waiting: divers of 2017. `shotPlan` now knows which
    pictures are older (`old`) and which sentence says the day of the news (`saysItsDay`: a weekday, a date, “this one”), and fills that one
    with a picture of the news, seen before or not. Where every picture is an older one, the only one of the news is on
    the screen already, or it was set there by hand (`--at`), nothing changes.
    Told the same day: a rescue by a navy is looked for on the pages of its own country and language (eleven pages, five clean photographs);
    the handout with the navy's mark, a poster and another newsroom's map were left out.

233. **Every picture is read before it is taken** (28 December 2026). In one morning seven pictures that no Reel may show got into four films:
    three posters with a headline across them, two clubs' names on a graphic, a rescue with another newsroom's logo, a map, a strip of Tamil.
    Each was found by eye and cost a film made again, twelve minutes. Nothing in their addresses told them. `lib/letters.mjs` reads what is
    written on each (tesseract, free, English, Hindi and Tamil) at one size: three big words, three in a line, or seven at all is a poster, a
    graphic or a map; “news”, “live”, a web address or the page's own name is a mark. Measured on the 308 cells of five days' picture sheets:
    all of that day's posters known, and of the photographs passed only an advertisement refused; shirts, banners, lorries and shop signs
    stay. One named by hand (`--only`) has been looked at and is not read. Where there is no reader, pictures are chosen as they were.

234. **A small face keeps its whole head too** (28 December 2026). The opening's nearer shot was held to the head in it since the day before
    (`hair`, `chin`), but only for a face of an eighth of the picture or more. Marcus Rashford before a full stand is a tenth, so the shot was
    framed as if nobody were in it, and the top of his head was gone. `headOf` gives the head of whoever is clearly nearer than all the
    others, however small, for that shot alone; a crowd has none.
    He was still not found, the same hour, nor the time after: the finder is given the picture at 192 dots, and a tenth of that is no face.
    Where it sees nobody it now looks again at six overlapping parts of the picture. Of 222 pictures in which it had seen nobody, 27 got a
    face, 26 of them real ones; but in one it was the batsman's behind the bowler, so what the second look finds (`near`) keeps a head in the
    opening's nearer shot and never says whom a shot is held on.
    And for the rest of that hour no face was held in any film: `headOf` was called and never brought in, and the `catch` round it said "the
    finder is not here", as if the builder were at fault. The tests had read the words of the code and not run it. Only an answer that cannot
    be read is now called a missing finder, and a test runs `facesIn` with a small script standing in for it.
235. **Wikimedia is asked under our own name** (28 December 2026). `downloadImage` has two ways of saying who asks: as a browser, for a
    publisher's server, and as DailyVolex, for Wikimedia's, which blocks the first kind. The lead picture of a Wikipedia article named by hand
    is taken in the same loop as the newsrooms' and was asked for as a browser, once: the Mettur Dam was refused ("429") in two films, and
    protesters stood under the words about the river. The address decides now, and it is asked three times.
236. **A picture that says another country** (28 December 2026). A live page's picture is of whatever leads that day, and such pages are not
    opened; but one named by hand is, and Middle East Eye's gave the Reel of a market struck in Taiz a queue for food in Gaza, three times. The
    file's own name said so. `fromElsewhere` reads the countries in it (`lib/countries.mjs`) and passes over one that names a country the
    story does not, when the story names one. Of 499 pictures it stops that one; a file picture asked for by hand is not asked.
    Put in `lib/motion.mjs` it brought in `lib/countries.mjs`, that `lib/tags.mjs`, that `lib/ours.mjs`, that `lib/motion.mjs` again; the tests
    take the files in one order and passed, and `from-story.mjs` takes them in another and would not start. Now each script and each file of
    `lib/` is started by itself in the tests.
237. **Black bars are cut off a photograph** (28 December 2026). One standing up is sent lying down by some newsrooms, with black at each side:
    the burnt guest house in Kabir Nagar was so on its card. `barsIn` finds two such edges in a small grey copy (`lib/imagery.mjs`) and
    `withoutBars` cuts them as the picture is fetched, for cards and Reels alike. Of 272 cards of the last days it would have touched none.
238. **Three photographs, or no Reel** (28 December 2026). "More pictures" counted the drawings, so a Reel with one portrait shown eleven times
    was better than the last in six points, and was passed; it was taken back minutes later, by eye. `whyFew` (`lib/better.mjs`) refuses one
    with fewer than three, unless it is drawn end to end or has a film of the thing in it. `--anyway` is there for a day with nothing else.
239. **No joined pictures on a card either** (28 December 2026). The Reel builder had refused two pictures made into one since the week before;
    the cards were taken off by hand, list after list. `seamOf` is in `lib/seam.mjs` now and `render.mjs` asks it too. Of 272 cards it finds
    five: three joined pictures that had stood, a politician before a wall of portraits, and one lectern, wrongly.
240. **BETHLEHEM, on a man in Kerala** (28 December 2026, seen before it was passed). The strap takes a place named in the story for where its
    picture was taken; "Summer in Bethlehem" is a film. In an entertainment story a place always said inside such a name is not one
    (`placeSaid`). In the same film a portrait taken close was held on its chin: `heldOnFaces` now holds a head taller than the window on
    its middle.
241. **What has changed, said** (28 December 2026). `reelOut` keeps a story from getting a second Reel by its words, and by its words Sheikh Hasina
    at the border was her plan to come there. A story written by hand (`from-story.mjs`) may carry `development`, a sentence on what has
    happened since: no Reel from before its `published` stands in its way then. It is for what the owner's rule names, a new thing, and
    not for telling the same one again.
242. **A place strap on the wrong photograph** (28 December 2026, seen before it was passed). "Petrapole, West Bengal · Monday" was true of the
    photograph the Reel opened on, but after the opening line the first photograph is another shot, and it was one of policemen in
    Bangladesh. `strapOn` (lib/motion.mjs) counts as the page does and `--review` says which picture the strap stands on, in orange
    when it is not the one the Reel opens on. The preview used before a film is asked for had shown the two photographs under one
    name, since it printed the end of their addresses and the ends were the same: it prints the picture's number now.
243. **Half of a small picture** (28 December 2026). The only photographs of the smallest ship in a bottle are joined to one of its maker,
    two in one, at 800 pixels. Each half cut out by hand (`scenes.mjs --crop`) was then "too small", and the film came back with one
    photograph out of four. A part cut by hand is measured by the picture it was cut from, since the window shows the same pixels either
    way; one under 300 on its short side is still refused. What it does to "Sharper pictures" is counted as it is.
244. **The small ones stay out** (28 December 2026). Ten photographs of Sheikh Hasina at the border, and two of them 800 across: "Sharper
    pictures" counts the smallest, so the film was refused for two nobody would have missed. With five of 1,000 or more (`sharpOnes`)
    the smaller are left out before the film is made, never the one it opens on. The builder's log now says how wide each one is.
245. **A stranger under a record holder's name** (28 December 2026, seen before it was passed). A newsroom's page on the woman with 271.5 cm
    of hair gave a portrait whose hair ended at the waist: most likely the writer's own, by the page's foot. No check of ours can tell;
    the eye that reads each picture against its sentence did ("her hair is longer than your door", over hair that is not). In the same
    film "UTTARAKHAND" stood on singers in Mangaluru: `scenes.mjs --where none` takes the strap off a story of several places.
246. **The bombing nobody was told of** (28 December 2026). The United States struck Havana at 12:30 pm India, and the owner asked for it an hour
    and a half later. The breaking watch looks every quarter of an hour, but not while a breaking story is waiting for an answer, and a road
    accident from 11 am was: it did not look for three hours. It looks on now until three are waiting (`BREAKING_AT_ONCE`).

247. **One person's picture under another's words** (28 December 2026). The golf Reel showed Shubhankar Sharma's swing as the
    voice said "Kshitij Naveed Kaul had started … in front": the photograph came from a page headed with the rival's name, and
    the builder lays pictures in the order they come. `underAnother` (lib/motion.mjs) reads whose it is from the file's own name
    (red) or its page's address (orange, a hint), and the review names the sentence. Measured on the 45 Reels that keep their
    times: three told, one of them wrong. Who is in a picture is never settled from a face: one that nobody names stands
    under words about the play, not under a person's.

248. **News of the world on a money feed** (28 December 2026). "Israel Kills Hezbollah Military Chief", "Srinagar sees heaviest
    single-day snowfall … 7 dead" and "Trump announces US attack on Havana" were read, and refused as "finance feed, not a
    finance story"; the first was never offered. `refiled` (lib/select.mjs) lets a headline of a strike, a disaster or a death
    through that gate, on the desk its place says. Of the 35 kept in the month's refusals six pass, all six of them news.
    A collapse in Leverkusen that morning was missed too, and why is not known: no list kept a trace of it (only samples of
    what is refused are kept). THE WORLD (docs/HOURLY.md) is what found both.

249. **What is new since a Reel that went out may stand beside it (28 December).** Cuba's answer to the bombing of Havana was refused as "on offer already", because the bombing itself, posted three hours before, was still in the day's list. A story marked as a new development is now let past one whose own Reel went out before it (`whyNotNew`, `lib/handmade.mjs`); beside one not posted yet it is still refused, and that one is told anew instead.

250. **A Reel is put in within seconds again (28 December).** A finished film waited ten minutes to be saved, and three more behind it six each, while the next batch could not start. The run works in a copy that holds one commit; when a merge had landed on main meanwhile, `git fetch` followed its other parent back past the start of that copy, and brought down every picture the channel ever made. The save steps now fetch the newest commit alone (`--depth=1`, `motion.yml`, `reports.yml`, `push-data.sh` where the copy is a run's). Tried on a small copy with a merge in it: one commit where it had been the whole line.

251. **A close shot keeps to where a hand put it (28 December).** "His eyes are pink" was said over the ears of the white panda: a near shot stays at the top of a photograph, where heads are, unless the page found a face — and it finds none on an animal. What `scenes.mjs --hold "part|across|down"` says is now taken for known in every shot, not in the opening alone (`motion-frame.html`, `still`).

252. **Pictures moved after a Reel was passed take its pass back (28 December).** The panda's and the turtle's films were passed for the evening, and then put right by hand; nothing made them again, because a Reel looked at and passed is not made again for where its pictures go. Moving them *is* the reason, so `scenes.mjs` now takes the pass back and says so (`takePassBack`, `lib/motion.mjs`); one that is out, or lined up to go, is left as it is.

253. **A hung download does not hold every film (28 December).** Setting the voice up took two minutes in eighteen runs that day and 24 in the nineteenth, and the evening's films stood behind it. It is given up on after six minutes and tried once more (`motion.yml`).

254. **Two stories were given one number.** 28 December 2026: a story written by hand went on the evening's list as `science-3` at 14:32, and at
   14:35 the top-up, built from the list as it stood before, sent a `science-3` of its own. The merge (lib/merge.mjs) knows a post by its id, so it
   took the two for one: the second's cards were painted over the first's, whose story stayed on the list with no post, and no Reel was made of it.
   `renumber` now looks for a number both sides gave out since they parted; the run still pushing takes the next free one, and `push-data.sh`
   moves its cards, caption and film there and puts back what main had. The race is run for real in `test-push.mjs`.

255. **A staff appointment went out as breaking.** 28 December 2026: "Ben Langley appointed as Head of Sports Science and Medicine at BCCI Centre of
   Excellence", eight newsrooms. The rule that an appointment is no lead (lib/importance.mjs, `MINOR`) is not asked on the sports desk, where a medal is
   the news. `STAFF` asks it there of the posts behind the scenes only: a coach, a captain or a manager is news still.

256. **A wounded man's face was a first card.** 28 December 2026: seven people were shot dead on a road in Kamjong, Manipur, and the card opened on a
   survivor asleep in a hospital bed, his face plain to see: the one witness the police will want. The newsroom had named the picture
   "manipur-attack-injured". A picture so named (injured, wounded, a coffin, a body) is now passed over for cards and Reels alike (`HURT_OR_DEAD`,
   lib/newspics.mjs). Of the 20 other lists kept, none has one. One that is not so named is still for the reader to see and take off.

257. **Who said what of it came as breaking, a third time in one day.** 28 December 2026: "Britain voices concern over US strikes on Cuba" was joined of three
   newsrooms' reports of three countries, so its card had Britain's headline over France's president, and France's words under it. The strike was told
   when it happened, and Cuba's breaking off of relations as the new story it was; what others say of it is no breaking news. `wordsOnly` (lib/select.mjs)
   keeps it from the breaking watch when most of its headlines are words and none says that something was done; the day's list may still weigh it. Of the
   267 stories kept it finds four: this one, the UN chief's of the same afternoon, India's, and the American president's defence of his own strike,
   which came an hour after the rule was first made and was let through until it was widened.

258. **A key that needs no Facebook Page.** 28 December 2026: the owner was asked for the third time to make a reading key by the Facebook login, and met two
   walls: the two permissions are not in the list until the app is given them, and "you don't have any Instagram accounts", because our Instagram is not
   linked to the Page they hold. Neither is needed. Facebook's views are read already without `read_insights`; and an app with "API setup with Instagram
   login" makes a key from the Instagram account itself, with `instagram_business_manage_insights`. It begins "IG", lasts 60 days, and is asked of
   graph.instagram.com, where our posts are found by their addresses (`ownPosts`, insights.mjs). The study of other accounts still uses the posting key:
   an Instagram login is told of nobody else. One app holds one of the two setups, so it is an app of its own, and the one that posts is not touched.

259. **The measuring is small and quick.** 28 December 2026: the reading key was saved at 23:20, and the job that was to use it hung for eight minutes copying a
   gigabyte of films. It and the hourly reading of comments now copy everything but films and pictures (nine seconds, tried), ask six posts at a time and up to
   120 a day. The same key has leave to read and answer what is said on the Facebook Page, so `comment.mjs` asks with it before the one that posts there.

260. **The first morning Instagram could be read (28 December 2026).** 120 posts, with how many left in three seconds. Each Reel is shown to some 110 people, and
   to a thousand more only where they stay: `learnt.mjs --days` says who did, day by day. Drawn Reels are refused (`whyDrawn`, lib/better.mjs). The study of
   other pages now says what far-travelled Reels have in common and names no page (`learntOf`, study.mjs). And the ranking had learnt its first lesson wrong
   within the hour: four Indian stories without a share, of 440 people, had marked home news down by a third. Nothing is learnt now of a kind that so few have
   seen that five shares could not be expected of it (`MIN_EXPECTED`, lib/performance.mjs); that weight was put back.

261. **Twelve a day** (29 December 2026, the owner: "Yes, 12 best a day"). `choose` (lib/auto.mjs) counts the Reels out and lined up in India's day, whoever sent
   them, and stops at twelve; while fewer than half of the day's are India's, India's newest goes first. Of the first 115 Reels Instagram told us of, each was
   shown to about 110 people whatever the number that day, so fewer costs few views; what is won is the time for an opening people stay for.

262. **Real film in a Reel (29 December 2026).** The films of 35 big pages were listened to and counted (`study.mjs`, `lib/filmfacts.py`): 42 that went at
     least three times as far as their page's usual, 37 ordinary ones. It is not the pace (158 words a minute against 179; ours 177), nor the first word
     (at once in all), nor the cuts (none in the first three seconds in either; ours cut four times in ten seconds where theirs cut once). What the
     furthest have is somebody or something real, moving. So `automation/films.mjs` looks for film that is free for everybody (NASA's library, Wikimedia
     Commons; `.github/films-now` says of what), draws a sheet of moments of each for somebody to look at, and `scenes.mjs --film "address|from|seconds"` puts a
     moment in: the first of today's opens the Reel, photographs stand between, one older than the news says FILE and never opens. A newsroom's or a
     wire's film is refused by its address. Film goes on under a closer shot where it was, and does not begin again.

263. **The openings people left (29 December 2026).** Five signs were counted on our own 57 photographed Reels whose numbers could be read: it asks, it says
     "you", it has under nine words, nothing happens in it, it begins on a word that points at something not seen yet ("These", "Its", "There was"). With none,
     45 in 100 had gone by the third second (24 Reels); with any, 57 (33). So `weakOpening` (`lib/ours.mjs`) refuses such a
     hook where one is set (`told.mjs`, `from-story.mjs`), unless `--strange` says why this one is different: "How did an Indian insect get into this 700-year-old
     book?" asks, and kept 64. The signs were chosen with the numbers in view: whether they hold is seen on the Reels from 29 December on, and `learnt.mjs --days 3` says it every morning.

264. **The tone of the voice goes with the news (29 December 2026).** A death and a cricket title were told in one tone; only the music under them changed. Two
     tones of the same voice were tried on the same two Reels (`voice-trial.yml`; the first samples came back silent, because a trial's sheet of pictures was
     written over the film itself: `sheetFor`), and the owner chose by ear: "Use 2 and 4". So `toneFor` gives a Reel `soft` under the sombre bed and `bright`
     under the light one, each line goes to the voice with its tone (`lines.json`, `tone`; `open_say.py`, `TONES`, `tone_of`), and it is kept with the film
     (`moving-voice.json`), so that a Reel made again for its pictures keeps a voice already in the right tone and says an older one again.

265. **A key that stops reading says so (29 December 2026).** The key that only reads Instagram's numbers (`IG_STATS_TOKEN`) was saved on the 28th as the short
     kind, good for about two hours. The next morning's measuring asked about 120 posts, was refused 120 times ("Session has expired"), kept what Facebook and
     Threads said, and ended green; the day's report would have been read off three-day-old figures. Now the measuring run checks that key every day after it
     has kept what it learnt (`insights.yml`, the step `key`; `token-check.mjs --key IG_STATS_TOKEN --warn-days 10`): dead, or under ten days left, fails the
     run, and the issue that opens says which key and that posting is not affected. `learnt.mjs` says first, in red, how many Reels Instagram has told us
     nothing of and since when (`lib/performance.mjs`, `notMeasured`). The lesson is older than this key: a run that learnt nothing must not look like one
     that did. A long key is made in Meta's Access Token Tool ("Extend Access Token"); the owner saves it as a secret, and it is never shown to anybody.

266. **A Reel is set beside the last one before it is made again (29 December 2026).** `motion.mjs --checked` named the points a Reel was
     behind in, and no more; so a telling was shortened, the film made again, and only then was it seen that a picture was 920 across
     where 1,000 is wanted. `beside.mjs` prints every point with three numbers: this Reel's, the last one's, the best (`lib/better.mjs`,
     `against`). The same evening: Instagram's comments had never been read, because the key that posts has no leave for them and the
     owner's newer key was only tried for the Page (`lib/comments.mjs`, `keysFor`: the newer key first, then the one that posts); and a
     film's sheet of frames is cut from a copy fetched once (`films.mjs`, `FETCH_WHOLE`), since one of Wikimedia's `.webm` files, asked
     for second by second over the web, gave two frames of twelve.

267. **Three pictures known by their addresses, and Wikipedia's asked for whole (29 December 2026).** An evening's Reels were looked at
     and eleven pictures taken out by hand. Three could have been known without looking: Channel NewsAsia's address names the mark it lays
     over a photograph (`l_mediacorp:cna:watermark`), a frame of a speech was called `…-screenshot-2026-12-29-…`, and a reporter's own
     portrait `author-bio-photo.jpg` (`lib/articleimage.mjs`: `MARK_LAID_OVER`, the screenshot rule without its leading slash,
     `NOT_NEWS_BY_NAME`). Two more were Wikipedia's 500-wide copies of good photographs, which held their Reels under "sharper pictures":
     `biggerVariants` asks for 1,920 across and then for the photograph as it was sent in. And a film that cannot be asked for from a
     second in its middle is fetched once and cut from the copy (`motion.mjs`, `freeFilms`): that is how ISRO's own film of the capsule's
     parachute test came into its Reel. What could not be known by an address still has to be looked at: a pyre for a dead gibbon, a
     rally at a cricket ground, a storm of 2018, a man on rubble under a line about another man's death.

268. **Everything wrong with a telling is said at once (29 December 2026).** A Reel on a health warning took five
     goes to write: refused for a word on its cover, then for an opening in which nothing happened, then for asking
     a question under a story where people were hurt, then for whom it was to be sent to, then for two sentences
     beginning alike. Each refusal was right; the waste was hearing of them one at a time, as with a Reel's points
     before `beside.mjs` (item 266). `told.mjs` now checks the cover, the opening, the question, the "send it to"
     line and the sentences together, lists every refusal, and keeps nothing unless all of it is right.

269. **Two more pictures known by their names, and the form of 30 December (30 December 2026).** A Reel on England's
     year-end heart attacks was given the pages of hospitals to find file pictures on. The page of "emergency
     department" gave an entrance in the United States and an army's exercise in Iraq; the pages of old hospitals
     gave Hogarth's wall painting and an engraving of 1844. All were seen and taken out by hand before anything
     was sent. Now `fromElsewhere` (lib/countries.mjs) is asked of a file picture off a page named by hand too,
     not only of a newsroom's; and `oldPrint` (lib/newspics.mjs) passes over a print or painting by how its name
     says it was made, or by a date before 1900 said as a date. One asked for by name (`--only`) is kept. The same
     evening a Reel on a cricketer's ranking took a basketball match and an Ashes photograph from other pages
     that a search had turned up: `--only` names the pictures of this news when that happens. Form 23 names the
     five: the voice by the news, these two, Wikipedia's photographs whole, free film fetched once.

270. **What a morning of hand-made Reels taught the picture finder (30 December 2026).** Seven Reels were written by
     hand or from the morning list, and each failed its first look for a picture that should not have been there,
     or for want of one. What was put right, each with its test:
     - An encyclopaedia's page named for a Reel gives only the picture it leads with (the body is a lucky dip);
       `gallery:` asks for the rest as pictures of this news, `more:` asks for them as FILE. A page that leads
       with a drawing (an airport's diagram, `.svg`) leads with no photograph.
     - A picture's day is read from its address where the slashes are written `%2F`, as the store many Indian
       newsrooms use writes them: a concert of October opened a Reel of December unmarked.
     - A newsroom's copy of an agency's photograph, named for the agency (`…-ani_625x300…`), is used only where
       it has been looked at: ANI's mark stood in a corner. On a card the same photograph had been cut so that
       the mark fell outside it, which is not allowed either; the card's picture was taken off by hand.
     - Whoever looks is told when the picture a Reel opens on comes again over words about another of the
       story's people (`leadUnderAnother`), and when a picture with only a surname for a name stands under
       another's (`nameUnderAnother`): "Kapp.jpg" under Chloe Tryon's five wickets. Countries and days of the
       week are nobody's name.
     - Not mended, only known: a photographer's own mark in the corner of a free photograph ("© … Photography")
       is seen only by looking; the letters on an institute's own front are taken for a poster, so a story with
       no other photograph gets no Reel; a join of a stage photograph and a video frame passed the join test.
     Two Reels were given up for want of photographs (a class's gift to its institute, a cold morning in
     Delhi) rather than sent with one picture or a marked one.

271. **A story put right after it was carried, and three smaller things (30 December 2026, midday).**
     - A told story is carried into the next list as a copy, and the first is withdrawn saying where it went.
       The Foreign Secretary's story was told again five minutes after the midday list took its copy: the
       copy still had the old telling, and the Reel was being made from the copy. `checked.mjs` says so
       ("an older telling … put this one right too") and does not stamp the list until the copy is told
       again. The copy had not had its full reports read, so a place named only in those ("New Delhi") was
       refused until a fact with two addresses said it.
     - The two hints about faces took an office for a man ("Deputy National Security Advisor" in the Foreign
       Secretary's own Reel). An office, a body or a place is nobody: `NOT_A_NAME` in `lib/motion.mjs`.
     - "Won by 96 runs over New Zealand" was read as somebody run over, and no question could be asked under
       a cricket record. `GRAVE` in `caption.mjs` leaves a score alone.
     - A picture a free library hands out, by the name it gives its downloads ("fireworks-g1965bda03_1920.jpg",
       on a German radio station's page), stood in a Reel about dogs at an airport. It is stock: `STOCKISH`.
     - Not mended: the place and day stand on the first photograph after the opening one, which may be an
       older picture of the same person; here the strap was taken off by hand (`--where none`) and the
       photograph marked FILE (`--old`). `--only` does not keep out an encyclopaedia's picture of a page named
       by hand; here it was the right man, small, labelled and marked FILE.

272. **What looking a story up again before it goes is for (30 December 2026).**
     - Bengaluru's metro on New Year's Eve had passed and was next to go by itself. Looked up again 75 minutes
       before its hour: one paper gave the last trains from the end stations at 1.30 and 1.45, others said the
       service ran "until 3 am", and the Reel's drawing said "3 am, last trains". Somebody could have missed
       the last train by it. The hour was left out, the story told again, and the film made again; a story
       changed after its Reel was passed is not chosen (`auto.mjs --next` no longer listed it). One of the
       three reports named for it was last year's, under the same headline and with no date in its address:
       this year's are named in its place. A time people will act on is said only as every report has it.
     - Kyiv, hours before the New Year truce: three hurt when it was written, four by the mayor's count seven
       minutes later, a girl of 14 among them. It was withdrawn and told again (`development` says what is new
       since the Reel of the Christmas strike). Then a cue moved to tidy one second put today's ruin under the
       sentence about the strike four days earlier for five seconds. The sentence was turned round instead
       ("Wednesday's strike came four days after…"), so that today's photograph stands under today's words:
       where a picture cannot be kept off a line, the line is written for the picture.
     - A country's encyclopaedia page asked for with `more:` gave a pencil portrait of an islander from long
       ago (270 says it: such a page is asked for its lead alone unless the rest has been looked at).

273. **New news is looked for at every check (30 December 2026).** The owner: "Always check for new news". Until then the web was searched
    after each list; now every check opens with two searches, India's newest and the world's (CLAUDE.md, What goes out; docs/HOURLY.md).
    The first one found the largest exchange of prisoners of the war in Ukraine under way in Belarus, and no list had it: the morning list
    had turned "Russia, Ukraine to exchange 1,400 prisoners of war on December 30 to 31" away as *says nothing happened*, which is right
    of a plan and wrong on the day the plan is kept. Told by hand the same hour (`from-story.mjs`), it waits for a tap. *Not mended:* a plan
    turned away with its date in the headline is forgotten; on that date nothing says "this was due today, look it up".
    The same evening four Reels of our own finding were looked at, and each was refused first for its pictures: a newsroom's mark across
    a train, five pictures of a cricketer made by AI (the name on his shirt misspelt), another season's kit, another player, a minister
    pasted over a forest fire, a photographer's mark on a memorial, a defence ministry's mark on freed soldiers, strike damage under words
    about an exchange. One was left out altogether: no three photographs could be shown to be of the village it was about.

274. **Why we are held back, looked at every day (30 December 2026).** The owner: "Everyday you should analyse why we are limited because
    there is less engagement so make sure you learn everyday", and an hour before it: "I think we need to stick to international news more".
    `automation/why.mjs` reads the ledger and says it (`held`, `sayWhy`; tested). The first day's reading, 153 Reels of seven days, 115 with
    Instagram's numbers: a Reel is shown to about 122 people and 55 in 100 leave within three seconds, so Instagram stops there (under 47
    travels; 8 went past a thousand). Of every 100 who saw one, 1.7 liked it, 0.2 sent it on, 0.1 saved it, and five comments came in all:
    nothing tells Instagram to show it again. By desk, the world's Reels and sport's lost 51 in 100 in three seconds, India's 60, science's
    63, business's 77; on Facebook the world's middle Reel had 7 views to India's 3, and Threads' three best were all from abroad. Facebook's
    middle Reel went from 5 views to 35 and Threads' from 10 to 30 after the day was cut to twelve, and the owner was told the cut had done
    it. *Put right the same night:* the numbers do not show that. Reels sent to Facebook between 2 and 6 pm India had a middle of 40 views
    (39 of them) and at every other hour 3 (86), before the cut; the six counted after it had nearly all gone out at 3:45 pm. It looks like
    the hour, and the hour has not been tried on its own yet. Instagram's own numbers stop on
    28 December: its reading key ran out, which only the owner can renew. *Changed that day:* one of the two Reels at each hour is the
    world's where one is ready (`choose`, `lib/auto.mjs`), and each list gets three of the world's told as Reels, two that can go by
    themselves. *Not mended:* nobody answers the question a Reel ends on; we cannot read or answer comments (no leave for it; wrong, see 281).

275. **A Reel waiting for a tap is overtaken in three hours (30 December 2026).** The prisoner exchange was told at 2:30 pm UTC as "the
    biggest exchange of the war reaches its last stage", which every report then said. By 5:23 pm the check's own search had it otherwise:
    350 had gone home from each side, as many were due the next day, and a Ukrainian lawmaker had said another exchange was planned for
    7 January. The Reel was retold from the new reports and sent again in place of the first, before the owner had tapped it. Two things
    learnt in the remaking: each rebuild looks for pictures afresh and brought two that did not belong (a president, over words about a
    lawmaker; a block of flats hit by a missile), so once a Reel's pictures have been looked at they are fixed by their own addresses
    (`scenes.mjs --only`, each part long enough to name one picture); and a story that says "last", "final" or "the end of" about something
    still going on is looked up again at every check while it waits, as the counts of the dead already are.

276. **The one warning that never came (30 December 2026).** The owner had saved a key for Instagram's numbers on the 28th; it was the short kind and
    ran out at 1 am UTC on the 29th. Two days later: "i did updated the key last day what happened". The run had failed as it was made to (265),
    and the issue that should have told them was never opened: the reporter pasted its note into its own script, and the note says
    "Instagram's". The note is now handed over as data (`report-run/action.yml`, `RUN_NOTE`), and the test runs the script with an
    apostrophe, a backtick and a quotation mark in it. A warning is tested with the words it will really carry.
    The same evening 3 pm India was added to the hours offered (`OFFERED`, `lib/auto.mjs`): "yes add 3 pm to the posting times". Six a day
    are the most, so one comes off for it; the owner sets the hours, nobody else.

277. **What a good opening does not do (30 December 2026).** The owner's new key brought back the numbers of the 28th and 29th. Openings had
    done what they were meant to: 41 in 100 left within three seconds, where it had been 54. The views had not moved: 131 and 123 in the
    middle, where they had been 119. "Under 47 is what travels" was read off the Reels before the 28th, and was half of it. Of the 49 people
    stayed with, the 16 big stories had a middle of 453 and the 33 light ones 130. Every light Reel of ours goes by itself and every big one
    waits for a tap, so what spreads is what was left to expire in the app. `why.mjs` says the two beside each other every day (`big`, `light`),
    by the words that make a story wait. *Few of them:* 16 Reels, and three were of one person; looked at again each day. Also put right:
    one Reel gone from Instagram is no longer called a dead key; and Facebook's afternoon (274) is the rule known since the 27th, that it
    shows the first of its day, which begins at 1:30 pm India, and not the hour itself.

278. **"The coldest" is looked up too (30 December 2026).** Two newsrooms had Churu, at 0 degrees, as the coldest place on India's plains. It was on
    offer for quarter of an hour before a search for its photographs brought Fatehpur, in the same state, at minus 3.5 that morning: the weather
    office had meant its own main stations. The list of words the tools ask to have looked up outside a story's reports (`toLookUp`,
    `lib/ours.mjs`) had "biggest" and "oldest" and not "coldest"; it now has the weather's and the disasters' as well.

279. **World politics goes by itself, looked at within three hours (30 December 2026).** The owner: "automate everything you can do as you please … i want
    a lot of followers and views and comments". What spreads is the big story opened well, and every big story waited for a tap: that evening seven
    Reels of the world's largest stories lay in the app while a hippo calf and a puppy were next to go. `tapFor` (`lib/auto.mjs`) lets the
    world's politics and rulings of courts abroad through, and nothing else: death, hurt, war, any "strike", a crime, somebody accused, faith,
    a child, and whatever names India or Pakistan or their politicians still wait. Of the twelve Reels waiting for a tap when it was written, it let
    none through, all being of war or crime: it changes what comes, not what was there. A big story is chosen before a light one of the
    world's, and only if it was looked up and passed in the three hours before (`LOOKED_HOURS`; four when the run itself starts), because
    a prisoner exchange told that afternoon as "the last stage" was overtaken in three. To take it back: `tapFor` returns `waitsFor`.

280. **What spread is followed up by name (30 December 2026).** Four Reels told of Cuba in four days each spread (1,200, 518, 453 and 297 views; the middle
    Reel has 124), and nothing but memory said to go back to such a story. `automation/why.mjs` now ends with the Reels of five days that
    Instagram went on showing (250 views and more), most seen first; each is searched again that day and the next morning, and what
    happened next is a new story, never the old Reel again.

281. **One Reel taken down stopped every Instagram comment being read (30 December 2026).** Graph answers for a deleted post with "Object with ID … does not
    exist, cannot be loaded due to missing permissions". `troubleWords` read "permissions" as a key without leave and passed over Instagram for
    the rest of the run, from 10:46 UTC on 29 December; the owner was told for a day and a half that a permission was missing, and it was not.
    `isGone` (`lib/comments.mjs`) passes over that post alone; only where three or more are gone and none is found is it called trouble.
    A platform's refusal is judged by the whole of its message, and "the key" is blamed only after another post was asked with it.

282. **Who is on the screen while somebody else is spoken of (31 December 2026).** Eight Reels were made in one night and four went back, each for a face or a place:
    a stranger cut from the middle of three joined portraits stood under the name of a pharmacist; Nick Park's own face came back over "… in
    Cardiff, honoured for health care"; Xi Jinping stood over the US State Department; and photographs of San Anselmo opened a story of Los
    Angeles. Now a drawing that names somebody no picture is of stays up until their sentence is over (`staysFor`, `lib/motion.mjs`), and a
    place that is not the story's is named on the picture (`scenes.mjs --where`). An app or a company is nobody (`NOT_A_NAME`): "Truth Social"
    had refused a Reel of Trump. And a New Year's party is not politics when it is chosen what goes first (`isBig`, `lib/auto.mjs`); the word
    still makes a story wait. What no check sees is who is in a joined portrait: that is looked at, by the file's own name, every time.

283. **A team's story has nobody at its head, and its faces were not asked about (31 December 2026).** The women's T20 Reel showed the bowler who took four wickets while the voice said "Then Laura Wolvaardt and Sune Luus put on 96 together". `underAnother()` asked only where one person led the headline. Now it asks in every story: with no leader, a picture whose page is headed with one of its people is told of over a sentence that names others and not them. Countries are nobody. In the Reel itself the drawing now stands from "Then" to the end of that sentence.

     The same morning: a bird flu Reel had a picture made by AI (a misspelt poster, a sparkle in the corner), found by looking at `moving-pictures.jpg`; and a Reel passed 20 hours after it was made is **not marked** in `auto.mjs --next` whatever `--alone` says (FRESH_HOURS), so an evening's Reel kept for a certain night has to be made again that day.

284. **No Reel without something a camera could have seen (31 December 2026).** The rule was written on 28 December, and three stories with nothing to photograph were told as Reels all the same: bird flu at a farm nobody had a picture of yet, rules for selling old cars, a bank's scheme for cheated customers. Each was made, looked at and thrown away for a picture made by AI, a branded one, library ones. `from-story.mjs` now refuses a story with neither `camera` (what a real photograph of this news shows) nor `cards` (why there is none: it goes in without a Reel). Bird flu is told again when the culling begins, with the photographs of it.

285. **FILE on photographs of the day (31 December 2026).** The leopard cub's own rescue and the opening of Rome's tunnels were stamped FILE. Pages in a hand-written story are "older pictures of the same people" unless they say `now:`, and nothing said so; put right afterwards, the stamp came back, because the pictures kept from the first film kept their mark. `hadPictures()` now takes it off when the page has since been called `now:`, and `from-story.mjs --try` says how many of the story's own reports are named without it. It stays a choice: a report of this news may well lead with a photograph of last year.

286. **A count of nobody is only a count so far (31 December 2026).** "An earthquake damages homes in Indonesia, and nobody is reported hurt" was read, headed and made into a Reel at nine; by noon there a wall had fallen on a woman of 70 and 35 homes were damaged, not 13. It was found because a count is looked up again before a Reel is sent, and nobody had been sent it. `noneSoFar()` (`lib/ours.mjs`) now refuses "nobody has been reported dead" in any line of ours, headline, opening or telling, unless it says by when, which stays true however long the post waits. The same Reel had a photograph with a newsroom's name and band across its foot: its address says so (`/api/wm/`), and it is refused. Two lines of the newsrooms' went on saying "no casualties" on the cards and in the caption after ours had been put right: `stillNone()` finds them, and `--checked` refuses the Reel until they are left off.

287. **A Reel that could not be made says so (31 December 2026).** The red eel of Assam was sent to the builder three times and never came: its pages were called `now:`, its photographs were of July, and each was passed over as old, in a log nobody reads. The builder now keeps why with the story (`movingWhy`, `whyNoPicture()`), and what is owed every hour says it first, till the Reel is made, its pages are named again, or it is left to its cards.

288. **A place is written only where it is known to be true (31 December 2026).** "Gurez · December 31" stood on a digger clearing a road nobody had said was in Gurez, for the strap goes on the first photograph after the opening line, not on the one it was checked against; "Kashmir" had stood there an hour before. Both were seen on the frames, and each cost another making while 28 people lay dead and the news waited. `strapTrue()` now leaves the strap off unless that photograph is the one the Reel opened on, or the one it was named for: `scenes.mjs --where "Place · day|part of its address"`.

289. **The opening says where, or who (31 December 2026, the day's one change).** 124 Reels read: one is shown to about 125 people, 52 in 100 leave within three seconds, 1.6 in 100 like it, nobody answers. Of the 81 photographed ones with their opening line kept, those that named a place or somebody lost 43 in 100 by the third second and 7 of 26 went past 250 views; those that named none lost 50, and 6 of 55 did. It held in all four desks with enough to count (India 45 against 53, the world 44 against 50, sport 42 against 47, science 35 against 46). Two halves with a turn ("…, and had to turn back") lost 45 against 50 and were watched 8.9 seconds against 7.5: wanted, not asked for by the tool. `namesOne()` (`lib/named.mjs`): `told.mjs` and `from-story.mjs` refuse an opening that names none, unless `--strange` says why; `learnt.mjs` says every day whether it still holds on what came after, for the groups are small.

290. **The breaking watch knows our own words, and what was only expected does not hide the thing itself.** (31 December) Gurez was
     raised as breaking a second time, three hours after its card was in the app: the record had the newsroom's first headline
     for it, not ours (`onOurCards`, automation/shortlist.mjs). Trying the rule on what might come next showed a worse fault:
     "Trump orders strike on Iran nuclear site" was dropped without a word, because an oil story had said he was "considering"
     one. A headline that is only before the event (`beforeIt`, lib/select.mjs) no longer counts as having told it, nor does
     another country's (`elsewhereThan`). Of the last 350 headlines offered, 68 were called told already before, and 52 now; the
     sixteen let go were nearly all other stories (a tanker hit in Saudi Arabia, a party at Agra Fort).

291. **A page that is a list is not a page of this news.** (31 December) The new wild cat's Reel showed an octopus, two monkeys and a
     shark: the page named for it was "15 Incredible Animals…". `listPage` (lib/scenes.mjs) refuses such a page in `scenes.mjs
     --pages`, and among the pages and the reports of a story in `from-story.mjs`; the photograph's own address on it is taken.

292. **A politician's letter is not breaking news.** (31 December) "CM Vijay writes to Jaishankar seeking early release of 26 fishermen
     arrested by Sri Lankan Navy" was raised as breaking, a day after the arrests and hours after our card on them. By most of a
     story's headlines, a letter or an appeal to a government or a minister is words only (`A_LETTER`, lib/select.mjs).

293. **A photograph set on a sentence stays in it.** (31 December) The Reel of the man who walked three kilometres to a phone signal set the
protest in Srinagar on "People from Gurez protested". A drawing before it was still up, the photograph set on the sentence before that came first, and the
protester's face arrived as the voice said "Officials blame the snow". It was seen by eye, before anybody was sent it. Three things now: a photograph whose
sentence is over is not brought in on its cue (`past`, `shotPlan`), as a drawing never was; one whose word was said while the shot before it was too new to
leave comes in as soon as that shot may be left; and the review says which photograph missed its sentence (`notInTheirs`), and `--checked` refuses a Reel
where it is shown under another.

294. **The timing is tried on the voice before the film is made again.** (31 December) The same Reel was made six times that evening, twenty
minutes each, for the want of one point or because a photograph stood over the next sentence. The voice is kept beside every film and the shots are planned
from it by a pure function, so `automation/timing.mjs <edition>/<post>` shows what will be on the screen when, and `--best` moves the words the photographs
and drawings are set on, one at a time and each within its own sentence, until nothing is out of place and the longest shot is as short as it gets (3.0
seconds became 2.2). It proposes and changes nothing; a telling that is changed has another voice, and is made once first.

295. **What everybody repeats is worked out before it is told.** (1 January 2027) Every report of the year's first sunrise gave it to Dong, in
Arunachal Pradesh, and the last to Guhar Moti, in Gujarat. The sun's own places say otherwise: on 1 January it is so far to the south that the Nicobar
Islands have it at about 5:30 am and Dong at 5:53, and Teetwal and Uri in Kashmir have it later than Guhar Moti. The US Naval Observatory and two almanacs
bear the first out; the second was taken out of our telling before its Reel was made. A "first" or a "last" of the sky, the map or the calendar can be
reckoned, and is. The same morning a greeting card ("Happy-New-Year-2027-Messages.webp", four people drawn by a machine) was shown under the words about
Kashmir's silence in a Reel not yet offered: pictures so named are refused now (`GREETING`, `lib/newspics.mjs`).

296. **Only what is seen is counted.** (1 January 2027) "More pictures" counted every photograph fetched for a Reel; of the last 20 posted, 6 had some that
were never on the screen (one had ten and showed four), and the Reel of Britain's graduate visa would have passed on three graduates nobody would have
seen. `onScreen` (`lib/better.mjs`) counts each photograph and drawing that comes on, once; the one it is set beside is counted the same way. The timing
tool leaves out the photographs taken off since (`without`), which are not in the next film. And a graduate's own portrait is no picture for a story about a
visa: the words under it would be taken to be about them. Crowds, a procession, the place.

297. **The address behind a fact is asked for.** (1 January 2027) A fact looked up by hand is kept with two addresses. Twice in two days one of them had been
written as it would most likely be and not as it was read; both were seen and taken out before anything went out, and both times by chance. The machine
that makes the Reels asks for every one of them (`goneOf`, `lib/addresses.mjs`), twice, and writes down those that are not there; `--review` shows them in
red and `--checked` does not pass the Reel until the fact has its real address. A page that refuses us or is slow is not held against it.

298. **A name everybody carries matches nobody.** (1 January 2027) Other newsrooms' reports of a story are found by four words in common, one of
    them a name. The Emirates' record firework shared "Guinness", "World", "Records" and "title" with a phone's battery and with a ball of rubber
    bands in South Africa: the phone's advert opened the Reel, the ball stood under "The record had been theirs", and every check passed it. It was
    seen in the frames before anything went out. Now a name that any number of stories carry (a Guinness World Record, the Supreme Court, the
    Prime Minister, New Year's Eve) names none of them: where the story names anything else, something else of it has to be in the other headline
    too (`itsOwnNames`, lib/newspics.mjs). A story that names nothing else is matched as before.

299. **A dot on a map stands where it is said to.** (1 January 2027) The path of August's eclipse was drawn with "Spain" in southern Africa and
    "Somalia" off the top of the map: the three places had been given longitude first. Each pair is a true place on Earth, so nothing refused it.
    Now a dot is measured against the outline of the country or state it names (`outsideBy`, lib/scenes.mjs) and refused when it falls more than
    about 110 kilometres outside it, 70 in India, which leaves room for a ship off a coast. Of the 41 dots placed by hand so far, the three wrong
    ones are refused and no other.

300. **An older photograph off a page named by hand says FILE; it is not thrown away.** (1 January 2027) The blind fish of Assam's wells were news
    of October told at the turn of the year. Their pages were named with "now:", and all 17 photographs on them were passed over as older than
    the story: no film was made, the story was not to be tried again for 12 hours, and nobody was told. A page named by hand was chosen for this
    story, so its photograph is used and marked FILE (`agedAs`, lib/newspics.mjs); an old one off any other page is still passed over.

301. **A soft photograph nobody sees does not make a Reel soft.** (1 January 2027) "Sharper pictures" was the width of the smallest photograph
    fetched, shown or not: Dracula's Reel, all of it 1,200 across and more, counted as 915 for one that never came on. Only those on the screen
    are measured now (`widthsSeen`, lib/better.mjs), as item 296 counts only what is seen. A soft one that is shown still holds the Reel back.
302. **What was posted is measured twice a day, on our own clock.** (1 January 2027) GitHub was asked to measure at 9:10 in the morning, India,
     and did at 4:39, 4:44 and 5:04 in the afternoon, three days running: a Reel's numbers came a day and a half after it, when the day they
     were to teach was over. The clock that sleeps and wakes the watch now starts the measuring too, at 10:30 in the morning and at night, India
     (`lib/clock.mjs`, MEASURE_AT), clear of every hour anything is posted. It has not the account's id, so it can post nothing, and a test
     holds it to that. And `learnt.mjs` had said six Reels were "taken down" when nobody had asked about five of them yet: a Reel is missing
     only where the measuring ran a day after it was posted and came back without it (`lib/performance.mjs`, notMeasured).

303. **It is said when no big story is ready (1 January 2027, the day's one change).** 113 Reels read: one is shown to about 124 people, 51 in 100 leave within
     three seconds, 1.5 in 100 like it, 12 comments in all. Of the 45 Reels people stayed with, a big story (deaths, war, politics, courts) had been shown to
     454 in the middle and a light one to 130: a light one stops at the first people it is shown to, however long they stay (a whale and a panda kept more
     than Gaganyaan did, and went nowhere). The best of the week was Taiwan's answer to Donald Trump, 29 in 100 gone and 1,275 views; the day after, seven
     Reels were ready for the evening and not a big one among them. `auto.mjs --next` says so now, before every hour, while there is time to tell one or to
     look up again one that was passed (`noneBig`, `lib/auto.mjs`). Nothing that waits for the owner is let through by it.

304. **A face the telling does not name is asked about.** (1 January 2027) "A year ago he called joining it to China unstoppable" is of Xi Jinping, and over
     it stood Taiwan's president, Lai Ching-te, whom the telling calls only that. The checks know people by the names said aloud, so nothing was said; it
     was seen on the sheet of frames before the Reel was sent. Now somebody named in the story's kept facts and not in its telling, whose picture's file
     says it is of them, is read out with every line they stand over (`unnamedFaces`, `lib/motion.mjs`). Three of the last 35 Reels have one: a hint for
     whoever looks, never a refusal. The remedy there was to keep a drawing up for the whole of his sentence, and Xi's own photograph under Xi's words.

## What still grows

An edition is about 4.3 MB — fifteen JPEG slides and a reel — and the history
keeps every one, because an approved post has to stay fetchable from the
commit it was pinned to. That is roughly 1.5 GB a year, which is a problem to
solve once rather than a problem now. The options, when it matters: prune
editions older than a few months from the history the same way, or host the
published assets somewhere that is not a git repository. Both need deciding;
neither is urgent while the number is small.
