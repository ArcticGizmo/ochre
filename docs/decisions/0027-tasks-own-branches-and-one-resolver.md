# 0027: A task owns branches; its folders are found from them, and one resolver links everything to a task

- Status: accepted
- Date: 2026-12-03

## Context

A task's only stored link to code is a list of folder paths: `repos` and `worktrees` (ADR 0012, ADR 0025). The host treats exactly those folders as the task's, and nothing else: Files, Changes and the Git graph refuse any other folder (ADR 0015). Folder paths are the most short-lived thing Ochre deals with. Agents, the user and sprig make, move and reuse worktrees all the time, and a sprig slot is handed from branch to branch.

The user hit this on 2026-12-03. T-0009 lists the repo `Safety`. An outside session the user took over on that task runs in `Safety-Virtual--5`, a git worktree of `Safety` that the task doesn't list, so its branch couldn't be shown in Git until the worktree was linked. The user's view: the repo is what a task is about, and worktrees are transient things under it. Binding a worktree pins the wrong thing. The branch is what lasts.

Mapping every link between tasks, agents, repos, worktrees, terminals, windows and notes (`docs/design/task-graph/`, published as "Ochre link map") showed two more problems:

- **Several stores answer the same question and can disagree.** An agent's task is in the task file's `sessions`, in `sessions.json` and in its process's `OCHRE_TASK`. A terminal's task is a stored id, but its folder may say otherwise. Each screen picks one route, so screens can answer differently.
- **The map is a graph, not a set of straight paths.** A thing usually reaches its task by more than one route (a stored id, its folder's branch, its folder's repo). The routes are worth walking together.

The user's rule for this design (2026-12-03): **warn, don't prevent.** People edit their own task files, so a state they can make by hand is shown with a warning and a way to resolve it, never refused. Refusals stay at the security boundary.

## Decision

### A task owns branches

- The task file gains `branches`, a list of `{repo, name}`, beside `repos`. A task may own several branches, including two in one repo (a spike and the real one).
- The branch of a worktree the task made (`worktrees[].branch`) counts as owned too, so existing task files need no rewrite.
- A branch is added by **New worktree…** (it makes the branch), by **Claim** (from a suggestion, from the branch pill, or from an unclaimed checkout on the Repos card), or by typing it on the Repos card. Ochre never adds one by itself.
- Ochre doesn't offer the repo's default branch for claiming: every task on a repo shares its main checkout. One written by hand counts, with a warning that says so.
- Ochre records the commit it last saw at each owned branch's tip (`seen`). When the branch name disappears (renamed or deleted), the task keeps the name, warns, and suggests a branch now at or after that commit, with Rename.
- Two tasks may own the same branch. Both show it, each with a warning naming the other, and Release on either settles it.

### A task's folders are found, not only recorded

A task's folders are its repos, the worktrees it recorded, and every checkout of one of its repos that is on one of its branches. Checkouts come from git's own records (`<repo>/.git/worktrees/*`, read from disk, no git process) and from sprig's watch for slots. A checkout's branch is its own `HEAD`. This set is the task's folders everywhere: Files, Changes, Git, Ctrl+P, paths in threads, folder status on Today and the task.

- A recorded worktree stays the task's even when someone checks out another branch in it. The task made it, so that's a strong route. It shows a warning ("now on `feature/y`").
- A checkout of a task repo on a branch no task owns is **unclaimed**. The Repos card lists it under its repo with Claim. A checkout on another task's branch is listed as that task's.
- Worktrees are still recorded when Ochre makes them, so **Remove** is offered only for folders Ochre created, through their provider. ADR 0025's rule stays: a sprig slot is always the sprig module's, never a plain git worktree.

### One resolver

Core gains one resolver that answers "which task is this thing's?" for every kind of thing: a folder, an Ochre agent, an outside session, a terminal, a grid pane, a window, and a call from an agent's CLI. It walks every route on the link map, even when one of them is a stored binding, and returns each task found together with the route that found it and its strength.

| Strength | Routes |
|---|---|
| Strong | a stored binding (a task id, a confirmed session); a branch the task owns; a worktree the task made |
| Weak | inside a task repo; a Jira key the task links, named in the branch |

- Weak routes count only when no strong route answers.
- **One task:** the thing is that task's.
- **Several tasks:** a warning where the thing is shown, naming each task and its route, with the actions that would settle it (Move, Keep, Claim, Release, Rename). Nothing waits on the answer, and nothing is blocked.
- **No task:** unclaimed, with Link or Claim.

How each kind of thing uses it:

- **Terminals and grid panes** keep their stored task id, and are also resolved through their folder (a terminal) or their agent (a pane). If the routes disagree, the warning offers Move to the other task or Keep.
- **The branch pill** opens Git on the agent's folder when the folder is the task's. When it's an unclaimed checkout of a task repo, the pill offers Claim, then opens Git. The Link-worktree prompt added earlier on 2026-12-03 goes.
- **Bind suggestions** for outside sessions gain "branch is one of the task's" as a strong route.
- **An agent's CLI** writes to the task its session is bound to now (`OCHRE_SESSION`, then the ledger), even when that differs from the `OCHRE_TASK` it was launched with because it was relinked. The thread shows a note when that happens. The host still checks every write against the binding (task-model.md, "Agent surface").

### The security boundary

The host decides a task's folders from the task file and git's and sprig's own records, never from the page. The page still names a task and a folder, and the folder must be in the resolved set. All of ADR 0015's path rules still apply inside it: relative paths only, no links, nothing under `.git`. Git's worktree records are read from the task repo's own git directory, so a folder joins a task only if that repo lists it as one of its worktrees, not because the folder's own `.git` file says so.

### What this replaces

- In ADR 0015, "a folder the task records" becomes "a folder the resolver gives the task".
- In ADR 0025, **Link worktree…** goes: a worktree of a task repo needs no link, only its branch. ADR 0025's ownership rules for providers stay, and so does Only unlink for recorded entries.

## Consequences

- The task file format gains `branches` (`docs/task-model.md`). Unknown keys inside an entry are kept on every write, as for worktrees.
- Resolving folders now costs live reads: each repo's worktree records and each checkout's `HEAD`. These are small file reads, cached for about two seconds and dropped when the existing folder watchers see a change, so screens that list folders (Today, Repos) stay quick.
- The widened file access is a security boundary and gets tests:
  - a checkout on an owned branch is accepted;
  - one on another branch is refused;
  - a folder whose own `.git` file points into the repo, but which the repo doesn't list, is refused;
  - every ADR 0015 path rule still holds inside an accepted checkout.
- The resolver's disagreement rules get tests too (hand edits must give warnings, never throws).
- Warnings become a common UI element: one style, shown where the thing is, each naming its routes and carrying its fix.
- Removing Link worktree… leaves the entries it created as plain recorded worktrees. Nothing is migrated.
- The Repos card grows: each repo lists its checkouts with their owner. A repo with many worktrees shows the task's own first and folds the rest behind a count.
