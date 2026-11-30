#!/bin/bash
# Bring the fork up to date with upstream: fetch, rebase the whole stack (every topic branch moves with it), then
# install, vendor the Pi server and build. A conflict stops the rebase: resolve, `git add`, `git rebase --continue`,
# then run this again with --no-rebase. rerere replays any resolution made before.
source "$(dirname "$0")/lib.sh"
fork_git_setup
if [ "${1:-}" != "--no-rebase" ]; then
  [ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "Commit or set aside your changes first." >&2; exit 1; }
  git fetch upstream
  git tag -f "backup/fork-main-$(date +%Y%m%d-%H%M%S)" "$STACK" >/dev/null
  git checkout -q "$STACK"
  echo "Behind upstream: $(git rev-list --count "$STACK..$UPSTREAM") commits"
  git rebase --update-refs "$UPSTREAM"
fi
bun install
bash apps/pi-extension/vendor.sh
bun run --cwd apps/review build
bun run build:hook
bun run build:opencode
git checkout -q -- bun.lock 2>/dev/null || true
bash "$(dirname "$0")/install-launcher.sh"
echo "Synced: $(git log -1 --format='%h %s' "$STACK")"
