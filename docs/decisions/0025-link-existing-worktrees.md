# 0025: A task can link a worktree that already exists; the module that manages it owns it

- Status: accepted; Link worktree is superseded by [0027](0027-tasks-own-branches-and-one-resolver.md) (the provider ownership rules stay)
- Date: 2026-12-02

## Context

A task's `worktrees` list (ADR 0012) only held checkouts Ochre made through a worktree provider. A branch already checked out elsewhere (a worktree made in a terminal, a sprig slot made in sprig, one made for another task) couldn't be added: New worktree refuses a branch that's checked out ("main is already checked out in ..."), and adding the folder as a repo makes it a second repo rather than a checkout of the first, so it has no Remove and no link to its repo. The user asked (2026-12-02) to link existing worktrees, with first-class support for sprig: Ochre should tell when a folder is a sprig slot.

A sprig slot is also a git worktree (`<repo>--<n>`, made with `git worktree add`). Both providers can see it. Which one records it matters: removing a `git-worktree` entry runs `git worktree remove`, which on a sprig slot deletes the folder sprig still holds, with its env files and data, while sprig's own remove (`sprig free`) keeps the slot for its next branch. A free slot is a detached git worktree that nothing of any task is in.

| Option | Verdict |
|---|---|
| Let the user pick the kind for each folder | Pushes a choice onto the user that Ochre can answer, and a wrong pick loses data |
| The git module recognises sprig's `--<n>` layout | Puts sprig's knowledge in the git module, against ADR 0007; guesses from a folder name |
| Each provider lists the checkouts it manages; the kernel gives each folder one owner | Chosen |

## Decision

- **Providers list what exists.** `IWorktreeProvider.ExistingAsync(repo)` returns the repo's checkouts the provider could remove, made by anyone. Git lists the repo's linked worktrees. Sprig lists every slot folder of the repo from its watch, including free slots, which come back marked unavailable ("a free sprig slot; make a new worktree to check a branch out in it") so no other provider offers them.
- **A key wins.** The kernel merges the lists (`ExistingWorktrees.Merge`): one entry per folder, and a provider that names the folder with its own key (a sprig workspace key) beats one that sees a plain git worktree. Folders already on the task, as a repo or a worktree, aren't offered.
- **No answer, no link.** A provider that can't answer yet (sprig before its first snapshot) is shown as a problem, and nothing can be linked until it can, so a slot is never recorded as a plain worktree because sprig was slow.
- **The host decides the folder.** `worktrees.link` takes a task, one of its repos and a path, lists again, and records only a folder from that list with the provider, branch and key the list gave. The renderer can't name an arbitrary folder or its kind.
- **Linked is the same as made.** The entry has the same shape as one Ochre made (`path`, `repo`, `provider`, `branch`, `created`, `key`); `created` is when it came onto the task. Removing it goes through its provider as before.
- **Unlink.** The remove dialog gains **Only unlink**: the entry comes off the task and the folder and branch stay. It works with the owning module off too, so a worktree whose module is off can still be taken off the task.
- **UI.** The Repos card has **Link worktree...** beside **New worktree...**. The dialog lists each folder by name with its branch and its kind ("Sprig slot ochre-test/1", "Git worktree"). Rows on the task show the provider's name ("Git worktree", "Sprig slot") in place of the generic "worktree".

## Consequences

- With the sprig module off, nothing knows a slot is a slot: git lists it, and a slot linked then is recorded as a `git-worktree`, whose Remove would delete the slot's folder. The dialog names the kind, so the user can see it. Turning sprig on doesn't rewrite the entry (Ochre never changes a binding by itself); unlink it and link it again.
- Every provider must implement `ExistingAsync`. A future provider that manages folders git also sees must name them with a key, or git will claim them.
- Linking reads only what's on disk and what sprig's watch already holds; it runs no git or sprig command.
