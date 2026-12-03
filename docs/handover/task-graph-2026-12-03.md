# Handover: task graph (ADR 0027), slices 3 and 4

**Picked up and finished later on 2026-12-03:** slices 3 and 4 are built and walked; see "Task graph" in `docs/implementation-plan.md` and `docs/testing/task-graph-testing.md`. The follow-ups and hand checks below are still open.

Written 2026-12-03 at the end of a session, for the next one to pick up cold. Branch `rename-to-ochre`, working tree clean after the commit that adds this file. Nothing is pushed; commit each finished slice without asking, never push unless asked. The user tests everything at the end, so finish slice 3 and walk slice 4 without waiting for them.

## Where things stand

Read [ADR 0027](../decisions/0027-tasks-own-branches-and-one-resolver.md) first, then "Task graph" in `docs/implementation-plan.md` (the slices, with the decisions made while building 1 and 2), then `docs/testing/task-graph-testing.md`. The design behind it is the link map, `docs/design/task-graph/index.html`, published as "Ochre link map" (https://claude.ai/artifact/DCJLbwPXyaqVmjAKM9erjN).

| Commit | What |
|---|---|
| `eee7286`, `b622bf5` | Composer fixes from the user's feedback (effort in use, Perch's mode shorthands, monitor restore); before ADR 0027 |
| `4ce0433`, `5b93d62` | The link map |
| `38649dd` | ADR 0027, the plan, the roadmap section |
| `6860d89` | Slice 1: `branches` in the task file, `TaskFolders` (found checkouts), `tasks.locateFolder`, `tasks.claimBranch`, the branch pill's Claim |
| `620b4a0` | Slice 2: the Repos card (`RepoViews`, `tasks.repos`, Claim branch…, Release, Rename, warnings); Link worktree… removed |

806 tests pass; `TaskFoldersTests` has 37 of them.

The user's decisions for this design, so they aren't asked again:

- **Warn, don't prevent.** People edit their own task files. A conflict is a warning with a fix, never a refusal; refusals only at the security boundary (memory note `warn-dont-prevent`).
- A task owns branches; the branch is the anchor, not the folder. Binding a worktree pins the wrong thing.
- Two tasks may own one branch (warning on both, Release).
- A renamed or deleted branch: keep it, warn, suggest Rename.
- One task may own two branches in one repo.
- An unclaimed folder's branch pill offers Claim.
- Remove is only for folders Ochre made (recorded worktrees).
- An agent relinked while it runs writes to its new task, with a note in its thread.
- Terminals and grids keep their stored task id **and** resolve through the graph; the graph has many paths to a task, not one straight one.

## Next: slice 3, one resolver for everything else

From the plan, with what the code already does:

1. **`TaskResolver` (Core).** Answers "which task is this thing's?" for an Ochre agent, an outside session, a terminal, a grid pane, a window and a CLI call.
   - It returns every task found, each with the route that found it and its strength, plus a verdict: one task, several (a warning), or none.
   - Strong routes: a stored id or confirmed session, a branch the task owns, a worktree the task made. Weak routes: inside a task repo, a Jira key the task links named in the branch. Weak routes count only when no strong route answers (ADR 0027's table).
   - **Folder routes.** For each task, call `TaskFolders.Of(summary)` (`src/Ochre.Core/Tasks/TaskFolders.cs`), find the folder holding the path (`TaskFolders.Holding`), and rate it by `TaskFolderKind`: `Worktree` and `Checkout` are strong; `Repo` is weak, because tasks share repos. `TaskFolders` caches each repo's worktree records for two seconds, so walking every task is cheap.
   - **Jira route.** `JiraLink.Keys(branch)` plus the matching in `BindSuggestions.NamesIssue`.
2. **Bind suggestions come from it.** `SessionManager` line ~530 calls `BindSuggestions.For(cwd, branch, tasks)` for a session with no task. Route that through the resolver so "branch is one of the task's" becomes a strong reason. Keep the reason words short: "folder is on its branch feature/x". `BindSuggestionsTests` covers today's ranking; keep those cases passing.
3. **Terminals.** A terminal stores `TaskId` and `Folder` (`modules/Ochre.Modules.Terminals/TerminalStore.cs` `SavedTerminal`; `TerminalManager.SetTask` already moves one between tasks). Resolve each terminal by its stored id and by its folder.
   - When they disagree, show a warning on the terminal (the task's Terminals section and the Terminals view, `ui/src/modules/terminals/`) with **Move to T-…** (`SetTask` through a bridge call, which may need adding) and **Keep**.
   - Keep means remembering the choice, e.g. a `keep` flag on the saved terminal, so the warning doesn't come back on every render.
   - A terminal's live folder (after `cd`) isn't known; resolve by the folder it opened in.
4. **Grid panes.** `roost.json` is per task (`modules/Ochre.Modules.Roost/RoostGrids.cs`). A pane shows an agent, so resolve the agent and warn in the pane header (`ui/src/modules/roost/Pane.tsx`) when the agent now belongs to another task.
5. **Agent CLI: mostly done already.** `AgentCommands.RunAsync` (`src/Ochre.Core/Sessions/AgentCommands.cs` ~line 103) asks `taskOfSession(OCHRE_SESSION)` first, falling back to `OCHRE_TASK`, and `RequireBound` checks the task file. So a relinked agent already writes to its new task. Left to do:
   - a note in the agent's thread when the task it writes to isn't its `OCHRE_TASK` (once per relink, not per call);
   - a test (security boundary): an agent writes only to its bound task, and a relinked one to the new task, never the launch task.
6. **Ochre agents in another task's folder.** An agent bound to T-0001 working in a checkout on T-0002's branch: the agent row (`ui/src/sessions/AgentRow.tsx`) and its thread header get the warning, with **Claim the branch** or **Move agent** (relink: `sessions.bind`/`unbind` exist).
7. **Bridge and page.** Add the verdict to the shapes that already carry these things (`SessionSummary`/`SessionHeader`, the terminal and Roost DTOs) rather than a separate call per item. Run the generator (see "Building" below). Use the shared `.warn-line` style; every warning names its routes and carries its fix.
8. **Tests** (plan): the verdict rules, including a stored id that disagrees with two strong routes; weak routes only when no strong one answers; a done task never counts (as in `RepoViews.OwnersOf`); the CLI's choice of task. Hand-edited oddities must give warnings and never throw. Plant repos as `TaskFoldersTests` does (`Layout()`, `AddWorktree`): plain files in a temp folder, no git process, no runnable files.
9. **Docs.**
   - A "Slice 3" section in `docs/testing/task-graph-testing.md` (what changed, checks starting from a fresh task with exact commands, what was checked headless, what waits for the user).
   - Rows in `docs/testing/hand-checklist.html`; check its script still parses: `node -e` over each `<script>` with `new Function`.
   - "Done" and decisions under slice 3 in the plan.
   - `docs/task-model.md` if the file format changes (a terminal's `keep`, say, lives in `terminals.json`, not the task file).

## Then: slice 4, the exit run

Walk the exit in `docs/implementation-plan.md` ("Task graph", top) headless with a real agent in `../ochre-test`. Write what passed and what waits for the user into the testing doc. Mark the roadmap's "Task graph" section done, and update the Status paragraph in `CLAUDE.md`. It doesn't mention the 2026-11-30 round, the composer work or this.

## Building and testing headless (read before driving the app)

- **The user's own dev Ochre may be running** and locks `src\Ochre.Host\bin\Debug\...`. Check with `Get-Process ochre` (or a build failing with "locked by ochre (pid)"). Don't stop it. Build into the scratchpad instead:
  - Bridge types: `dotnet build tools/Ochre.BridgeGen -o <scratch>\bridgegen`, then run `<scratch>\bridgegen\Ochre.BridgeGen.exe` from the repo root (it finds the repo from the working directory).
  - Host: `pnpm --dir ui build`, then `dotnet build src/Ochre.Host -o <scratch>\host`. The UI is copied in as `wwwroot`.
  - The CLI builds to its normal place: `dotnet build src/Ochre.Cli`.
- **Start the scratch host** with the variables set in the same command: `$env:OCHRE_PROFILE='task-graph'; $env:OCHRE_DEV_HEADLESS='1'; $env:OCHRE_DEV_DESKTOP='77f02c4b-4477-477b-8f5c-ba61812616b8'; Start-Process <scratch>\host\ochre.exe`. Poll `src\Ochre.Cli\bin\Debug\net10.0\ochre-cli.exe status` until it answers. `ochre-cli open T-0001` opens a task window; `dev windows` lists windows; `dev eval --window wN "(function(){ … })()"` and `dev capture --window wN captures/<yyyyMMdd>-<reason>.png` drive and look.
- **Calling the bridge from `dev eval`.** Add a listener for replies, then post:
  - listener: `window.chrome.webview.addEventListener('message', …)`, keeping replies with `id >= 900000` on `window.__r`;
  - call: `window.chrome.webview.postMessage(JSON.stringify({id, type, payload}))`;
  - quoting: build backslash paths in the page with `'C:/x'.split('/').join(String.fromCharCode(92))`, since cmd and PowerShell mangle backslashes in eval'd JS.
- **Profile `task-graph`** (`%APPDATA%\Ochre-task-graph`) has T-0001 "Graph check" and T-0002 "Other task" on `../ochre-test`, from slice 2's run. Reuse or delete it. `composer-fix` is also a throwaway profile.
- **`../ochre-test` now holds:**
  - `ochre-test--1` (sprig slot, `slot-link`);
  - `ochre-test--2` (detached);
  - `ochre-test.worktrees/plain-link`;
  - three uncommitted changes that predate these sessions.
  Make test worktrees and branches with plain `git worktree add …`, and remove them after (`worktree remove --force`, `branch -D`). A worktree an agent ran in may stay locked for a second after quitting; retry the folder delete.
- `TaskFolders` caches for two seconds: after a `git switch` in a test worktree, wait a moment before asking the host.
- Comments explain why, never what changed. Markdown never breaks a sentence across lines. Commit messages end with the `Co-Authored-By` line; pass them through a here-string piped to `git commit -F -` (PowerShell's `<<<` doesn't exist).

## Follow-ups noticed, not asked for

Raise these with the user rather than just doing them:

- **Start agent and Open terminal don't offer found checkouts.** `StartAgentDialog` and `OpenTerminalDialog` list repos and recorded worktrees only (`ui/src/sessions/StartAgentDialog.tsx`, `ui/src/modules/terminals/OpenTerminalDialog.tsx`). They should probably use `foldersOf(task)` from `ui/src/sessions/fileLinks.tsx`, as Files and Git now do.
- **No folder watchers.** A worktree made in a terminal shows on the Repos card when the window next gets focus, and in the page's task list on its next refresh. A watcher on each repo's `.git/worktrees` and `HEAD` files would make it immediate.
- **`PathText` elides the start of long paths inside dialogs** (the Claim dialog shows "…sers\JonHowell\…"), where there's room for the whole path.
- The earlier round's follow-ups in `feedback-round-2026-11-30.md` ("Smaller follow-ups") are still open.

## Waiting for the user's hand checks

They said they'd test everything at the end:
- `docs/testing/task-graph-testing.md` (slices 1 and 2; the checklist rows `a-branchlink`, `a-branchmove`, `a-t0009`, `g-claim`, `g-shared`, `g-renamed`, `g-others`);
- `composer-effort-branch-testing.md` and `composer-modes-branch-link-testing.md` (rows `a-model`, `a-effort`, `a-branch`, `a-mode`, `w-monitor`; the monitor fix needs their real monitors);
- the earlier rounds' rows in `hand-checklist.html`.

The user's own dev Ochre is on an old build until they run `run.cmd`.
