#!/bin/bash
# Shared helpers for the fork scripts. The stack is fork/main on top of upstream/main; each topic/<name> branch
# points at the last commit of its topic, in stack order.
set -euo pipefail
UPSTREAM=${UPSTREAM:-upstream/main}
STACK=${STACK:-fork/main}

# Topic branches in stack order (bottom first), as "name<TAB>first-exclusive<TAB>last".
fork_topics() {
  local prev="$UPSTREAM" c b
  for c in $(git rev-list --reverse "$UPSTREAM..$STACK"); do
    for b in $(git for-each-ref --points-at "$c" --format='%(refname:short)' refs/heads/topic/); do
      printf '%s\t%s\t%s\n' "$b" "$prev" "$c"
      prev=$c
    done
  done
}

# Local-only settings the scripts rely on: replayed conflict resolutions, and a union merge for the DOM test list
# every branch appends to.
fork_git_setup() {
  git config rerere.enabled true
  git config rerere.autoupdate true
  local attrs
  attrs="$(git rev-parse --git-common-dir)/info/attributes"
  mkdir -p "$(dirname "$attrs")"
  grep -qx 'tests/dom-test-list.txt merge=union' "$attrs" 2>/dev/null || echo 'tests/dom-test-list.txt merge=union' >> "$attrs"
}
