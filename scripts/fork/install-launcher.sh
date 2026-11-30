#!/bin/bash
# Put the fork's `plannotator` launcher on PATH ahead of the upstream binary in ~/.local/bin. ~/.bun/bin comes first on
# PATH and the upstream installer never writes there. Run again any time; sync.sh does.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
dir="${PLANNOTATOR_LAUNCHER_DIR:-$HOME/.bun/bin}"
mkdir -p "$dir"
ln -sf "$here/plannotator" "$dir/plannotator"
found="$(command -v plannotator || true)"
[ "$found" = "$dir/plannotator" ] || echo "Warning: \`plannotator\` resolves to $found; put $dir before it on PATH." >&2
echo "plannotator -> $here/plannotator"
