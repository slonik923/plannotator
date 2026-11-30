#!/bin/bash
# Make pr/<topic> from upstream/main with only that topic's commits, ready to become an upstream PR. Stops at the
# first conflict (the topic leans on a lower one): resolve in place, `git cherry-pick --continue`, and finish the
# rest by hand. Rewrite messages in upstream's style before pushing: plain sentences, no AI attribution.
source "$(dirname "$0")/lib.sh"
topic=${1:?usage: pr-branch.sh topic/<name>}
row=$(fork_topics | awk -F'\t' -v t="$topic" '$1==t')
[ -n "$row" ] || { echo "No such topic in the stack: $topic" >&2; exit 1; }
IFS=$'\t' read -r name from to <<< "$row"
branch="pr/${name#topic/}"
git fetch upstream
git checkout -q -B "$branch" "$UPSTREAM"
git cherry-pick "$from..$to"
echo "Ready: $branch ($(git rev-list --count "$UPSTREAM..$branch") commits on $UPSTREAM). Not pushed."
