#!/usr/bin/env bash
# Write one remark of the owner's into data/feedback.json and push it,
# without losing anybody else's.
#
# Two remarks can arrive in the same minute, and a build may push between
# them. So a copy of the file is never carried across a push: each attempt
# takes main as it stands that second, writes this one remark into the file
# (automation/feedback.mjs writes a remark once, however often it is asked
# to — it is named for the issue or comment it came from), and pushes; if
# main has moved, it starts again from what main is now.
#
# The owner's words are in files under work/ and are never on a command
# line. This pushes one file and cannot post.
#
#   automation/keep-feedback.sh <edition> <issue> <ref>

set -uo pipefail

EDITION="${1:?which edition}"
ISSUE="${2:?which issue}"
REF="${3:?where it was said}"

git config user.name  "dailyvolex-bot"
git config user.email "noreply@github.com"

for attempt in 1 2 3 4 5 6; do
  if ! git fetch -q origin main; then
    echo "could not fetch origin/main (attempt $attempt)" >&2
    sleep $((attempt * 3)); continue
  fi
  # Everything tracked, as main has it now; work/ is not tracked and stays.
  git reset -q --hard origin/main
  node automation/feedback.mjs --edition "$EDITION" --words-file work/words.txt --extra-file work/extra.txt \
    --issue "$ISSUE" --ref "$REF" --out work/feedback.json || exit 1
  git add -- data/feedback.json 2>/dev/null || true
  if git diff --cached --quiet; then
    echo "nothing new to keep"; exit 0
  fi
  git commit -q -m "What the owner said about a post"
  if git push -q origin HEAD:main; then
    echo "kept"; exit 0
  fi
  echo "main moved; starting again from it (attempt $attempt)" >&2
  sleep $((attempt * 2))
done
echo "could not keep the remark after six attempts" >&2
exit 1
