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

## Slice 3: one resolver for terminals, agents and grid panes

What changed:

- **One resolver** (`TaskResolver`, Core) answers "which task is this thing's?" by walking every route: a stored binding, a worktree a task made, a checkout on a branch a task owns (all strong), a repo a task lists or a Jira key it links named in the branch (weak). Weak routes count only when no strong one answers, and done tasks are never found through a folder.
- **Terminals** keep their stored task and are also resolved by their folder. When the folder is another task's worktree or on another task's branch, the terminal shows a warning on the task's Terminals section and in the Terminals view (its tab chip turns amber):
  - "This terminal is on T-0001, but it also points at T-0002 (folder is on its branch tg-b)."
  - **Move to T-0002** attaches it there.
  - **Keep** leaves it and remembers that (`keepTask` in `terminals.json`) until its task or folder changes, also across a restart.
- **Agents** (Ochre's own and linked outside sessions) get the same warning on their row on the task, in their thread under the header, and in their grid pane, with **Move to T-…** and, when the agent's own task lists the repo, **Claim `<branch>` for T-…**.
- **Move to another task…** in an agent's ⋯ menu (task page and grid pane) moves any agent, running or not. One of Ochre's own stays `launched`, so its `ochre task` commands go to the new task from its very next one, even with its old `OCHRE_TASK`. Its thread notes the move, and notes once when its commands first go to a task other than the one it was started on. The old task's file drops it; the new one records it, before the old one lets it go.
- **Bind suggestions** for a session with no task come from the resolver, so "folder is on its branch feature/x" now outranks "folder is in ochre".
- A grid pane follows its agent's task already: a moved agent leaves the old task's grid and joins the new one's, so the pane only needs the folder warning.

## Checks (slice 3)

Start from two fresh tasks on `../ochre-test`, `Exit walk A` (T-A) and `Exit walk B` (T-B). In a terminal:

```
git -C ../ochre-test worktree add ../ochre-test.worktrees/tg-b -b tg-b
```

On T-B: Claim branch…, `tg-b`.

| Try | Before | After |
|---|---|---|
| On T-A: Open terminal, folder `ochre-test.worktrees\tg-b` | No sign it's T-B's folder | Under the terminal on T-A: "This terminal is on T-A, but it also points at T-B (folder is on its branch tg-b). Move to T-B  Keep". The same strip in the Terminals view, and its tab chip is amber |
| Keep | | The warning goes; `terminals.json` has `"keepTask": true`; quit and start Ochre: still gone |
| Open a second terminal the same way, then Move to T-B in its warning | | It's on T-B, no warning |
| On T-A: Start agent, Another folder… `ochre-test.worktrees\tg-b`, first message `Run exactly this one command and nothing else: ochre-cli task note "first note". Then reply done.` (`ochre task note` in an installed Ochre) | | The note lands on T-A. The agent row, its thread and its grid pane say "This agent is on T-A, but it also points at T-B (folder is on its branch tg-b). Move to T-B  Claim tg-b for T-A" |
| Move to T-B in the thread's warning, then send `Run exactly this one command and nothing else: ochre-cli task note "second note". Then reply done.` | The agent kept writing to T-A | "second note" lands on T-B, T-A is unchanged. The thread shows "moved to T-B from T-A", then once "its task commands went to T-B, not T-A it was started on". The warning has gone |
| On T-B, the agent's ⋯, Move to another task…, pick T-A | Only Unlink, for outside sessions | It's back on T-A; its grid pane on T-A shows the warning again |
| An outside `claude` started in `ochre-test.worktrees\tg-b`: Agents, Link to task… | T-B and T-A both "folder is in ochre-test" | T-B first and alone: "folder is on its branch tg-b" |

Afterwards: stop the agent, close the terminals, `git -C ../ochre-test worktree remove --force ../ochre-test.worktrees/tg-b`, `git -C ../ochre-test branch -D tg-b`.

Automated:
- `TaskResolverTests` (8 cases): a stored task disagreeing with two strong routes names both; weak routes count only without a strong one; the main checkout on an owned branch is strong; done tasks are never found by folder, but a binding stored on one counts; a worktree a task made stays strong after another branch is checked out in it; a Jira key is weak; bind suggestions rank a branch above a shared repo; hand-edited oddities give routes or none and never throw.
- `SessionLifecycleTests`: an agent moved while running writes only to its new task, the launch task's file stays byte for byte the same, its thread says so once, and a restart brings it back on the new task (security boundary).
- `AgentCommandsTests`: the host's binding decides the task, but the task file still has to list the session: a stale binding writes nowhere (security boundary).
- `BindSuggestionsTests` keep passing through the resolver.

Checked headless on 2026-12-03 (profile `tg3`, scratch-built host with `OCHRE_CLI_EXE` set, a real agent): every row above except the outside `claude` one. Captures `captures/20261203-tg3-*.png` show the warning on the Terminals section, the Terminals view, the agent row, the thread before and after the move, and the grid pane.

For the user: the rows above by hand, the outside-`claude` row (it needs a session started in a terminal), and how the warning reads to you: its wording and where its buttons sit.

## Slice 4: the exit run

Walked headless on 2026-12-03 on `../ochre-test` (profile `tg3`, scratch-built host, a real agent), against the exit in `docs/implementation-plan.md`:

| Exit check | Result |
|---|---|
| A task claims a branch; a worktree made for it in a terminal shows under the repo with no link; its files open in Files, its changes in Changes, and its branch pill opens Git | Passed. `tasks.repos` listed `tg-exit` as found; `editor.list` and `editor.changes` served it (a new file showed in Changes); `tasks.locateFolder` gave the folder, so the pill opens Git. Another checkout was still refused |
| Checking out another branch in it moves it to "unclaimed" with Claim | Passed: kind `other` with no owner, and the pill's lookup offered Claim for the new branch |
| A second task claiming the same branch warns on both, and Release on one clears it | Passed: `alsoOwnedBy` named the other task on each; after Release, neither |
| Renaming the branch in a terminal gives a warning with Rename | Passed: "isn't in ochre-test any more", Rename to `tg-exit-renamed`; after Rename the checkout was the task's again |
| A terminal opened on one task in a folder on the other task's branch warns, with Move and Keep | Passed, on screen (slice 3 above) |
| An agent relinked to another task while it runs writes its next note to the new task, with a note in its thread | Passed with a real agent (slice 3 above) |
| A task file from before ADR 0027 opens and behaves as before | Passed: a hand-written T-0003 with `repos` and `worktrees` and no `branches` showed its worktree as recorded, its branch as owned, served its files and Git status, and reading it never rewrote the file |

Waiting for the user: every slice's checks by hand, the outside-`claude` bind suggestion, and how the warnings look and read on their own screen.
