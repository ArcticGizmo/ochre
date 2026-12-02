# Link an existing worktree (ADR 0025)

What changed: the Repos card has **Link worktree...** beside **New worktree...**. It lists the checkouts of one of the task's repos that already exist (made in a terminal, in sprig, or for another task) and records the one you pick on the task, the same as one Ochre made. Ochre tells a sprig slot from a plain git worktree, so a slot is always recorded as a slot and is given back to sprig, never deleted by git. The remove dialog gains **Only unlink**, which takes a worktree off the task and leaves its folder and branch alone. Rows on the task name their kind ("Git worktree", "Sprig slot") in place of "worktree".

## Setup

Use the throwaway repo `../ochre-test`, with the git and sprig modules on (Settings) and sprig installed. In a terminal in `ochre-test`:

```
git worktree add ..\ochre-test.worktrees\plain-link -b plain-link
sprig checkout -b slot-link
sprig checkout -b slot-spare
sprig free ochre-test 2
```

That leaves a plain worktree, a slot with a branch (`ochre-test--1`) and a free slot (`ochre-test--2`). Then make a new task with the title `Link worktree check` and the repo `ochre-test`.

## Checks

| Try | Before | After |
|---|---|---|
| Open the task | Repos offers New worktree... and + | Also **Link worktree...** |
| Click Link worktree... | | Three rows: `ochre-test--1` `slot-link` "Sprig slot ochre-test/1"; `ochre-test--2` detached, greyed, "Sprig slot ochre-test/2: a free sprig slot; ..." and can't be picked; `plain-link` `plain-link` "Git worktree". Hovering a row shows the full path |
| Pick `ochre-test--1`, Link worktree | | The row shows **SPRIG SLOT** with branch `slot-link`; the Apps card shows the slot's apps; the log (⋯ menu) says `linked worktree slot-link (sprig)` |
| Remove... on the slot | Only "Give slot back" | "Give slot back?" with **Only unlink** beside it |
| Only unlink | | The slot leaves the task; `git worktree list` still shows `ochre-test--1 [slot-link]`; the log says `unlinked worktree slot-link; its folder stays` |
| Link worktree... again, pick `plain-link` | | The row shows **GIT WORKTREE**; Remove... offers "Remove worktree", which deletes the folder |
| Link worktree... after linking everything usable | | Only the free slot is listed |
| A task whose only repo has no other worktrees | | "This repo has no other worktrees. Make one with New worktree." |
| Turn the sprig module off, restart, Link worktree... | | `ochre-test--1` is listed as **Git worktree** (nothing knows it's a slot; ADR 0025's known gap). A slot linked while sprig was on shows as a plain folder with its branch and **Unlink...**, which opens the dialog with Only unlink |
| Restart with sprig on and open Link worktree... at once | | If sprig hasn't reported yet: "Sprig slot: Ochre hasn't heard from sprig yet ..." and Link worktree stays disabled; it lists normally a moment later |

Automated: `ExistingWorktreesTests` (a slot both providers list stays sprig's, a free slot stays claimed and unavailable, folders already on the task aren't offered). Checked headless on 2026-12-02 through the bridge: linking the free slot is refused ("it can't be linked: a free sprig slot; ..."), and linking `C:\Windows` is refused ("that folder isn't a worktree of this repo that the task can link").

## Reset

```
git -C ..\ochre-test worktree remove ..\ochre-test.worktrees\plain-link
git -C ..\ochre-test branch -D plain-link
sprig free ochre-test 1
```
