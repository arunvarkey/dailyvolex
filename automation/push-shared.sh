#!/usr/bin/env bash
# Change a file that other runs change too, and push it, without losing theirs.
#
# push-data.sh is for a run's OWN output — an edition's cards — where "ours
# wins" is right because nobody else could have written them. The record of
# what was posted and the list of what is being held are not like that:
# every approval adds to them, and approvals are no longer one at a time. A
# post approved at night waits for the morning inside its own run, and three
# of those wake within the same hour.
#
# So this never carries a copy of those files across a push. Each attempt
# takes them as they stand on main that second, runs the command that makes
# this run's change to them, and pushes — and if main has moved, starts again
# from what main is now. The command must be one that can be run again from a
# fresh copy and come to the right answer: "add my rows", "remove my file".
#
#   automation/push-shared.sh "Posted 2026-12-05" -- node automation/dv.mjs settle …

set -uo pipefail

MSG="${1:?a commit message is required}"
shift
[ "${1:-}" = "--" ] && shift
[ $# -gt 0 ] || { echo "a command to make the change is required" >&2; exit 2; }

# Everything approvals share. Nothing else is staged from here, whatever else
# is different in the working tree — a publishing job has all of data/ pinned
# to the commit that was approved, and must not push that back.
# data/read.json is the public page's feed. It is made from the record by
# the command that writes the record, so it travels with it. data/comments.json
# is the comments: read every hour and sent on the owner's word, by
# comments.yml, while approvals are posting (lib/comments.mjs). data/auto.json
# is the auto-post switch and what went at each of its hours (lib/auto.mjs).
SHARED=(data/ledger.json data/weights.json data/held.json data/held data/comments.json data/read.json data/auto.json)

git config user.name  "dailyvolex-bot"
git config user.email "noreply@github.com"

for attempt in 1 2 3 4 5 6; do
  if ! git fetch -q origin main; then
    echo "could not fetch origin/main (attempt $attempt)" >&2
    sleep $((attempt * 3)); continue
  fi
  # HEAD and the index to the tip; the working tree is left as it is.
  git reset -q --mixed origin/main
  # The shared files exactly as they are on main — including which of them
  # are NOT there, or a held file removed by another run would come back.
  rm -rf data/held data/held.json data/weights.json
  git checkout -q origin/main -- "${SHARED[@]}" 2>/dev/null \
    || for f in "${SHARED[@]}"; do git checkout -q origin/main -- "$f" 2>/dev/null || true; done

  if ! "$@"; then
    echo "the change could not be made — nothing pushed" >&2
    exit 1
  fi

  for f in "${SHARED[@]}"; do git add -A -- "$f" 2>/dev/null || true; done
  if git diff --cached --quiet; then
    echo "nothing changed — not pushing"
    exit 0
  fi
  git commit -q -m "$MSG"
  if git push -q origin HEAD:main; then
    echo "pushed on attempt $attempt"
    exit 0
  fi
  echo "main moved (attempt $attempt) — starting again from where it is now"
  sleep $((attempt * 2))
done

echo "could not push after 6 attempts" >&2
exit 1
