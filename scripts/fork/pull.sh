#!/bin/bash
# Take the stack another computer pushed: fork/main and the topic branches become origin's, then install and build.
# Local commits not on origin are kept on a backup tag first.
source "$(dirname "$0")/lib.sh"
fork_git_setup
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "Commit or set aside your changes first." >&2; exit 1; }
git fetch origin '+refs/heads/fork/main:refs/remotes/origin/fork/main' '+refs/heads/topic/*:refs/remotes/origin/topic/*'
git fetch -q upstream
git tag -f "backup/fork-main-$(date +%Y%m%d-%H%M%S)" "$STACK" >/dev/null 2>&1 || true
git checkout -q -B "$STACK" origin/fork/main
for ref in $(git for-each-ref --format='%(refname:short)' refs/remotes/origin/topic/); do git branch -f "${ref#origin/}" "$ref"; done
"$(dirname "$0")/sync.sh" --no-rebase
