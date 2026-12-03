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

## Slice 2: the Repos card and claiming

What changed:

- **Each repo on the Repos card** shows:
  - **Branches**, the ones the task owns, as chips. A chip with a problem is amber.
  - **Its checkouts:** the task's own worktrees, then checkouts on its branches, each with its kind ("Git worktree", "Sprig slot"), path and git status.
  - **"N other checkouts of …"**, folded. Each other checkout says who owns its branch ("on T-0012", a link to that task) or "no task", with **Claim**. A detached checkout, or one on the default branch, has no Claim.
- **Claim branch…** on each repo opens a dialog listing the repo's local branches, with a filter. It marks the ones this task owns and the other tasks that own each one. The default branch isn't listed, and the dialog says why.
- **Warnings, each with its fix.** Nothing is blocked while they show.
  - A branch another open task owns too: it names the task, with Release.
  - A branch the repo no longer has: with **Rename to …** when it was renamed, found from the "renamed" line git writes into the branch's reflog, else from the one branch that held its last seen commit. Release is always offered.
  - A claimed default branch: why that's pointless, with Release.
  - A recorded worktree now on another branch: what it's on now, with Claim for that branch.
- **Link worktree… is gone**, with its dialog and the `worktrees.existing` and `worktrees.link` messages. A recorded worktree is still removed through its provider, or unlinked when that module is off.
- **Today** lists found checkouts with a task's worktrees.

## Checks (slice 2)

Start from the task above (`Graph check` on `../ochre-test`) and a second one, `Other task`, on the same repo. In a terminal:

```
git -C ../ochre-test worktree add ../ochre-test.worktrees/tg-mine -b tg-mine
git -C ../ochre-test worktree add ../ochre-test.worktrees/tg-theirs -b tg-theirs
git -C ../ochre-test worktree add ../ochre-test.worktrees/tg-free -b tg-free
git -C ../ochre-test branch tg-old
```

| Try | Before | After |
|---|---|---|
| On Graph check: Claim branch…, pick `tg-mine`, Claim; then `tg-old` | Link worktree… | Branches `tg-mine` and `tg-old`; the `tg-mine` checkout listed as the task's |
| On Other task: Claim branch…, `tg-theirs`, then `tg-mine` | | On both tasks: "tg-mine is also owned by T-…", with Release |
| `git -C ../ochre-test branch -m tg-old tg-renamed`, then focus the window | | "tg-old isn't in ochre-test any more; it looks renamed. Rename to tg-renamed  Release". Rename: the chip reads `tg-renamed` |
| `git -C ../ochre-test branch -D tg-renamed` (after the rename, so it's the task's) | | "isn't in ochre-test any more." with Release only |
| Open "N other checkouts" on Graph check | | `tg-theirs` "on T-…" (a link), `tg-free` "no task" with Claim, a detached one with neither |
| Claim on `tg-free` | | It moves up among the task's checkouts |
| Today | Only recorded worktrees | Found checkouts too |

Afterwards: `git -C ../ochre-test worktree remove --force ../ochre-test.worktrees/<name>` for each, and `git -C ../ochre-test branch -D tg-mine tg-theirs tg-free`.

Automated: 9 more cases in `TaskFoldersTests` (37 in all):
- the repo view sorts checkouts by owner;
- shared, missing and default branches come back as data, never as errors, and a done task never counts as an owner;
- a branch renamed twice is found through its reflog's rename lines, and several branches on one commit give no guess;
- a recorded worktree that moved says where it is now;
- a recorded worktree of a dropped repo still shows;
- local branches come from loose and packed refs;
- Release and Rename change only their own entries.

Checked headless on 2026-12-03 (profile `task-graph`, scratch-built host), with the setup above:
- The card showed the shared branch on both tasks, the deleted branch with Release only, and the renamed one with exactly "Rename to tg-renamed".
- Rename, Release, Claim from the other checkouts, and Claim through the dialog each changed the task and redrew the card.
- The dialog left out `main` and marked the owners.
