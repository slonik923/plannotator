#!/bin/bash
# List the fork's topics in stack order: commits, and (with --trial) whether each applies alone on upstream.
source "$(dirname "$0")/lib.sh"
TRIAL=${1:-}
work=""
if [ "$TRIAL" = "--trial" ]; then
  work=$(mktemp -d)/trial
  git worktree add -q --detach "$work" "$UPSTREAM"
  trap 'git worktree remove --force "$work"' EXIT
fi
fork_topics | while IFS=$'\t' read -r name from to; do
  count=$(git rev-list --count "$from..$to")
  line=$(printf '%-28s %3s commits  %s' "$name" "$count" "$(git log -1 --format=%s "$to" | cut -c1-60)")
  if [ -n "$work" ]; then
    ( cd "$work" && git checkout -q --detach "$UPSTREAM" && git cherry-pick "$from..$to" >/dev/null 2>&1 ) \
      && line="$line  [applies alone]" \
      || { line="$line  [needs lower topics or porting]"; ( cd "$work" && git cherry-pick --abort >/dev/null 2>&1 || true ); }
  fi
  echo "$line"
done
