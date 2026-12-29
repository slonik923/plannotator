# This fork

slonik923/plannotator carries review features for the pr-guide skills on top of backnotprop/plannotator. Fork-only
file: it never goes upstream.

## Branches

- `upstream/main`: the original repository. Never committed to.
- `fork/main`: what we run. Upstream plus one stack of topics, one commit series per feature.
- `topic/<name>`: points at the last commit of one topic inside `fork/main`, in stack order. Upstream-ready topics
  sit at the bottom; fork-only ones above them. `scripts/fork/topics.sh` lists them.
- `pr/<name>`: a topic alone on today's upstream, made by `scripts/fork/pr-branch.sh` when we offer it upstream.
- `backup/*` tags: `fork/main` before each sync.

## Daily use

| Task | Do |
| --- | --- |
| Take upstream's new work | `scripts/fork/sync.sh` (fetch, rebase the stack, install, vendor Pi, build, link the launcher) |
| Run the fork as `plannotator` | `scripts/fork/install-launcher.sh` links `scripts/fork/plannotator` into `~/.bun/bin`, ahead of the upstream binary in `~/.local/bin`, so the Claude Code plugin's hooks and tool run the fork too. `plannotator --version` prints `dev`; `PLANNOTATOR_UPSTREAM=1` runs upstream |
| Fix something in a topic | commit with `git commit --fixup=<commit of that topic>`, then `git rebase -i --autosquash --update-refs upstream/main` |
| Start a new feature | commit on top of `fork/main`, then `git branch -f topic/<name> HEAD` |
| See the topics | `scripts/fork/topics.sh` (`--trial`: which apply alone on upstream) |
| Bring in a pr-guide guide | `bun scripts/fork/pr-guide-import.mjs <pr-guide dir> --out <dir> --import --post <session url>` (chapters with ranges and attention; notes, used-by rows and "look closely" items as `check` notes). Agents follow the `pr-guide-plannotator` skill in `~/.claude/skills` |
| Publish to our fork | `scripts/fork/push.sh` (fork/main and all topics, forced, since a sync rewrites them; refused when another computer pushed work this one never took: run `pull.sh` first) |
| Take what another computer pushed | `scripts/fork/pull.sh` |
| Prepare an upstream PR | `scripts/fork/pr-branch.sh topic/<name>`, run its tests, rewrite messages in upstream's style |

`--update-refs` moves every `topic/*` branch along with a rebase. `rerere` replays conflict resolutions made before,
and `tests/dom-test-list.txt` merges as a union, since every branch appends to it (`scripts/fork/lib.sh` sets both up
on first sync; they live in `.git`, not in the repository).

## On a new computer

```bash
git clone git@github.com:slonik923/plannotator.git && cd plannotator
git remote add upstream git@github.com:backnotprop/plannotator.git
git checkout fork/main
scripts/fork/pull.sh        # topic branches, local git settings, install, build, launcher on PATH
```

## Rules

- Both server runtimes change together: Bun `packages/server` and Pi `apps/pi-extension/server` (`vendor.sh`).
- Commits and PRs carry no AI attribution (upstream's AGENTS.md).
- Never push `pr/*` or open an upstream issue or PR without asking. Upstream merges about 10 of its own PRs a day and
  few outside ones; small fixes have the best chance.
- Back up `~/.plannotator/drafts` before restarting a review session.
