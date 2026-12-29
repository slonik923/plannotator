#!/bin/bash
# Publish the stack to our fork (origin): fork/main and every topic branch. A sync rewrites them, so this is a forced
# push, but --force-if-includes refuses it when origin holds work this computer never took (another computer pushed):
# the fetch alone would make --force-with-lease pass. --atomic: all branches or none. Never pushes to upstream.
source "$(dirname "$0")/lib.sh"
git fetch -q origin
git push --atomic --force-with-lease --force-if-includes origin "$STACK" 'refs/heads/topic/*:refs/heads/topic/*' || {
  echo "Not pushed. If origin has work from another computer, take it with scripts/fork/pull.sh first (local commits stay on a backup/ tag)." >&2
  exit 1
}
