# Task graph (ADR 0027)

## Slice 1: branches, found folders, and Claim from the branch pill

What changed:

- **A task owns branches.** The task file gains `branches` (repo, name, the tip last seen). Worktrees the task made own their branches too, so older task files need no change.
- **A task's folders are found, not only recorded.** Its repos, its recorded worktrees, and every checkout of one of its repos whose `HEAD` is a branch it owns. Checkouts come from the repo's own worktree records, which include sprig slots, never from a folder's own `.git` file. Files, Changes, Ctrl+P, paths in threads, Git and the folder statuses all use this one list, on the host.
- **The branch pill asks the host** where the agent's folder belongs (`tasks.locateFolder`):
  - In a task folder: Git opens on it.
  - In a checkout of a task repo on a branch nobody owns: "Claim `<branch>` for T-…?", then Git opens on it.
  - On the repo's default branch, or detached: a dialog says why there's nothing to claim.
- The Link-worktree prompt from earlier on 2026-12-03 is gone.

Not yet: the Repos card still shows only recorded worktrees (slice 2 lists every checkout with its owner, Claim, Release and Rename, and the warnings). Terminals, grid panes and the agent CLI still resolve by their stored task (slice 3).

## Checks

Start from a fresh task so the state is known: New task, title `Graph check`, repo `../ochre-test`.

| Try | Before | After |
|---|---|---|
| In a terminal: `git -C ../ochre-test worktree add ../ochre-test.worktrees/graph-check -b graph-check`. Start agent on the task in that folder (Another folder…), send `say ok`, click its branch pill | Offered to link the worktree | "Claim graph-check for T-…?" naming the checkout; Claim and show in Git opens Git on `graph-check`, This branch, against main |
| Open the task file (⋯, Open as text) | | A `branches:` entry with the repo, `graph-check` and a `seen:` commit |
| Files | `graph-check` absent | `graph-check` listed under the repo as a worktree; its files open |
| Click the branch pill again | | Git opens at once, no dialog |
| `git -C ../ochre-test.worktrees/graph-check switch -c graph-check-2`, wait a few seconds, click the pill | | "Claim graph-check-2 …?": the checkout left the task with its branch |
| An agent in `../ochre-test` itself on `main` | Git on the repo | The same: the repo is always the task's |
| `git -C ../ochre-test worktree add ../ochre-test.worktrees/detached --detach`, start an agent there, click its pill | | "has no branch checked out … nothing to claim" |

Afterwards: `git -C ../ochre-test worktree remove ../ochre-test.worktrees/graph-check --force`, the same for `detached`, and `git -C ../ochre-test branch -D graph-check graph-check-2`.

Automated: `TaskFoldersTests` (28 cases, security boundary):
- a checkout on an owned branch is a task folder, one on another branch isn't;
- a folder whose own `.git` file points into the repo's records without the repo listing it is refused;
- ADR 0015's path rules still hold inside a found checkout;
- branch names that could leave `refs/heads` are refused;
- branch tips are read from loose and packed refs;
- `branches` round-trips byte for byte, and hand-written duplicates and half entries never throw.

Checked headless on 2026-12-03 (profile `task-graph`, the host built into the scratchpad because the user's own dev host held the normal build folder):
- An agent in a fresh `graph-check` worktree got the Claim dialog. Claiming wrote the entry and opened Git on the branch.
- Files listed the checkout, and a second click opened Git directly.
- Through the editor bridge, the checkout's README read, while `plain-link` (not owned) and `.git/HEAD` were refused.
- Switching the checkout to another branch took it off the task within seconds.

For the user: the same by hand, and on T-0009 the branch pill of the agent in `Safety-Virtual--5`, which should now offer Claim.
