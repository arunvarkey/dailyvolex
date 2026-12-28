#!/usr/bin/env bash
# Commit generated data and push, surviving a main that moved underneath us.
#
# The daily run takes around twenty minutes now that it renders a post per
# section, and the breaking watch fires every fifteen. Both finish by pushing
# to main, so sooner or later one of them is pushing from a base that is no
# longer the tip — and a rejected push at the last step throws away the whole
# run's work. That happened on the first sectioned run with ownership in it.
#
# Rebasing would mean merging binary PNGs. Instead the staged tree is simply
# re-parented onto the new tip: these files are this run's own product, not
# something another commit could have meaningfully edited, so ours winning
# wholesale is the right answer and there is nothing to conflict.
#
#   automation/push-data.sh "Shortlist for 2026-10-20" [path ...]

set -uo pipefail

MSG="${1:?a commit message is required}"
shift
PATHS=("$@")
[ ${#PATHS[@]} -eq 0 ] && PATHS=("data/")

git config user.name  "dailyvolex-bot"
git config user.email "noreply@github.com"

# The files every approval shares are never this script's to send.
#
# The breaking watch takes the record as it stands on main, to see whether a
# story it offered was posted (watch.yml), and `git checkout` puts what it
# takes in the index as well: so "Watch - nothing new", given one path to
# push, sent its copy of data/ledger.json too. On 2026-12-26 the owner tapped
# ten Reels at 2:30 pm in India; the watch read the record, the Meghalaya
# mine's Reel went out and was written down, and fifteen seconds later the
# watch's copy put the record back to before it. A story whose row is gone
# looks unposted — to the app, to auto-post, to the next list. push-shared.sh
# is how those files are changed; from here they are left as they are on main.
SHARED=(data/ledger.json data/weights.json data/held.json data/held data/comments.json data/read.json data/auto.json)

stage_and_commit() {
  git add -- "${PATHS[@]}"
  for f in "${SHARED[@]}"; do git reset -q -- "$f" 2>/dev/null || true; done
  if git diff --cached --quiet; then
    return 1          # nothing to say
  fi
  git commit -q -m "$MSG"
  return 0
}

# The commit that CARRIES this run's output, for whoever has to link to it.
#
# $GITHUB_SHA is the commit that triggered the run, and it is always one
# commit too early: the edition is rendered and committed here, after it.
# Every approval issue this channel ever opened pointed its card images at
# $GITHUB_SHA, so every one of them showed broken images — raw.githubusercontent
# 404s a path that did not exist at that commit — and nothing could be
# approved, because the publisher checks the files exist at the pinned commit
# and refuses when they do not.
#
# It is reported from here rather than read in the workflow because this
# script is the only thing that knows: when main has moved underneath a long
# run, it re-parents the staged tree onto the new tip, and the commit that
# ends up holding the cards is one only this loop ever sees.
report_sha() {
  [ -n "${GITHUB_OUTPUT:-}" ] && echo "sha=$(git rev-parse HEAD)" >> "$GITHUB_OUTPUT"
  return 0
}

if ! stage_and_commit; then
  echo "nothing changed — not pushing"
  report_sha
  exit 0
fi

# What this run actually changed — and only that is ever staged again.
#
# The paths handed in are usually all of data/. Re-staging all of data/ after
# main has moved does not only add this run's output to the new tip: it also
# puts back this run's COPY of every file under data/ that it never touched.
# A copy taken when the run started, twenty minutes ago. So a post approved
# while the morning's edition was being built had its row in the record
# quietly reverted by the edition's push — the story then looked unposted to
# the app and uncovered to the next run. Posts now go out through the same
# hour the edition is built in, so that stopped being unlikely.
#
# The first commit is the honest list: it was made on the base the run
# started from, so its diff is exactly what the run wrote, added or deleted.
mapfile -d '' -t CHANGED < <(git diff --name-only -z HEAD~1 HEAD 2>/dev/null)

# The main this run's copies were made from. A list (edition.json) is the
# one file other hands write while a run is going: the Moving Reels job
# attaches a film to it, the reader withdraws a story from it. Our copy
# winning whole took the Manipur Reel off the list ten seconds after it was
# attached (2026-12-20). So where main's list moved since BASE, the two are
# merged (automation/merge-edition.mjs): what only one side changed is kept,
# and where both changed the same thing ours still wins. If the merge cannot
# be made, our copy stands, as before.
BASE=$(git rev-parse HEAD~1 2>/dev/null || true)

# A number both runs gave to a story of their own (lib/merge.mjs, renumber): this run's cards and caption go to the number its post
# has now, and what main has under the old one is put back. $1 and $2 are how the paths begin, before and after.
move_out() {
  local i c new
  for i in "${!CHANGED[@]}"; do
    c="${CHANGED[$i]}"
    case "$c" in "$1"*) ;; *) continue ;; esac
    new="$2${c#"$1"}"
    mkdir -p "$(dirname "$new")"
    [ -e "$c" ] && mv "$c" "$new"
    git checkout -q origin/main -- "$c" 2>/dev/null || true
    CHANGED[$i]="$new"
  done
}

merge_lists() {
  local f tmp from to
  [ -n "$BASE" ] || return 0
  for f in "${CHANGED[@]}"; do
    case "$f" in data/editions/*/edition.json) ;; *) continue ;; esac
    [ -e "$f" ] || continue
    git cat-file -e "$BASE:$f" 2>/dev/null || continue
    git cat-file -e "origin/main:$f" 2>/dev/null || continue
    [ "$(git rev-parse "$BASE:$f")" = "$(git rev-parse "origin/main:$f")" ] && continue
    tmp=$(mktemp -d)
    git show "$BASE:$f" > "$tmp/base.json"
    git show "origin/main:$f" > "$tmp/theirs.json"
    if node automation/merge-edition.mjs "$tmp/base.json" "$f" "$tmp/theirs.json" > "$tmp/moved.txt"; then
      echo "merged $f with what landed on main meanwhile"
      while IFS=$'\t' read -r from to; do
        [ -n "$from" ] && [ -n "$to" ] && { move_out "$from" "$to"; echo "  $from is another story's on main — ours goes to $to"; }
      done < "$tmp/moved.txt"
    else
      echo "could not merge $f — this run's copy stands" >&2
    fi
    rm -rf "$tmp"
  done
  BASE=$(git rev-parse origin/main)
}

restage_and_commit() {
  [ ${#CHANGED[@]} -gt 0 ] || return 1
  for f in "${CHANGED[@]}"; do git add -A -- "$f" 2>/dev/null || true; done
  if git diff --cached --quiet; then
    return 1
  fi
  git commit -q -m "$MSG"
  return 0
}

for attempt in 1 2 3 4 5; do
  if git push -q origin HEAD:main; then
    echo "pushed on attempt $attempt"
    report_sha
    exit 0
  fi
  echo "push rejected (attempt $attempt) — re-parenting onto the current main"
  # Only the newest commit where this copy holds only the newest (a run's checkout): with a merge among what landed meanwhile, git
  # goes back past where the copy begins, for every picture the channel ever made. A Reel took ten minutes to put in (2026-12-28).
  if ! git fetch -q $([ "$(git rev-parse --is-shallow-repository)" = true ] && echo --depth=1) origin main; then
    echo "could not fetch origin/main" >&2
    sleep $((attempt * 3))
    continue
  fi
  # --mixed, NOT --soft. A soft reset keeps the index, and the index is a
  # whole tree taken from the stale base — so committing it deletes anything
  # that landed upstream meanwhile. A test of exactly this scenario caught it
  # wiping another run's file while the history still showed that run's commit
  # as a parent, which is the worst shape a bug like this can take.
  #
  # --mixed puts the index back to the new tip and leaves the working tree
  # alone, so re-staging only the files this run changed adds our output to
  # the current main instead of replacing it.
  git reset -q --mixed origin/main
  merge_lists
  if ! restage_and_commit; then
    echo "another run already published the same data — nothing left to push"
    report_sha
    exit 0
  fi
  sleep $((attempt * 3))
done

echo "could not push after 5 attempts — the run's output was not published" >&2
exit 1
