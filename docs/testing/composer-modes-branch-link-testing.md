# Composer: Perch's mode shorthands, the branch for an unlinked worktree, and windows reopening on the wrong monitor

What changed, from the user's feedback of 2026-12-03 on `composer-effort-branch-testing.md`:

- **Modes read as in Perch.** The permission pill and its menu say `ask`, `auto`, `plan mode` and `accept edits`, each with Perch's double-chevron badge in its colour (grey, amber, blue, violet), and the menu marks with "(default)" the mode Claude starts in when none is picked: `permissions.defaultMode` from the highest settings file that sets one (managed, the project's local, the project's, yours), else `ask`. A tooltip on each says what it lets the agent do. Perch's fifth mode, bypass permissions, stays out: the host refuses it (`docs/security.md`), and adding it is a separate decision.
- **The branch pill always does something.** It was a plain pill, which a click did nothing on, whenever the agent's folder wasn't one of its task's folders. The case the user hit: an outside session taken over on a task, running in `Safety-Virtual--5`, a git worktree of the task's repo `Safety` that the task didn't list. Git only draws a task's own folders (the host checks), so the pill now asks first: "Link this worktree to the task?", naming the folder, its repo and branch; Link and show in Git links it (as Link worktree… does) and opens Git on its branch against its base. A folder that's neither the task's nor a worktree of its repos, an agent with no task (with Link to task…), a free sprig slot, and the git module being off each get a short dialog saying why instead.
- **Windows reopen on the monitor they were last on.** A maximized window was saved against the monitor it was last normal-sized on, since WinForms' `RestoreBounds` doesn't follow a maximized window that Windows moves to another monitor (Win+Shift+arrow, or snapping it there). Starting Ochre then put it back on that old monitor and focused it. The saved monitor now comes from the window itself, and its normal size is centred on that monitor when it was elsewhere.

## Checks

Start from a fresh task so the state is known: New task, title `Branch check`, repo `../ochre-test`.

| Try | Before | After |
|---|---|---|
| Start agent in `ochre-test`, send `say ok`, open the permission pill | `ask first ▾`; menu "Ask before edits and commands", … | `▸▸ ask ▾` with a grey badge; menu: `▸▸ ask`, `▸▸ auto`, `▸▸ plan mode`, `▸▸ accept edits` in grey, amber, blue and violet, one marked `(default)` (`ask` unless your settings set `permissions.defaultMode`) |
| Pick `plan mode` | Pill text blue | Pill `▸▸ plan mode`, blue badge, normal text; a "permission mode → plan" note |
| In a terminal: `git -C ../ochre-test worktree add ../ochre-test.worktrees/branch-check -b branch-check`. Start agent in that folder (Start agent, Another folder…) and send `say ok`; click its branch pill | Nothing happens | "Link this worktree to the task?" naming `branch-check`; Link and show in Git: it's on the Repos card and Git opens on `branch-check`, This branch, against main |
| An agent with no task (Agents, New agent), click its branch | Nothing happens | A dialog saying to link it to a task, with Link to task… |
| Maximize Ochre on monitor A, press Win+Shift+→ to move it to monitor B, quit from the tray, start Ochre | It opens maximized on A | It opens maximized on B |

Automated: none new (the experimental-phase stance); the session lifecycle tests still pass.

Checked headless on 2026-12-03 (profile `composer-fix`): the mode pill reads `▸▸ ask` with a grey badge and its menu shows the four modes in their colours with `ask (default)`; with the `plain-link` worktree unlinked from T-0001 while its agent stayed, its branch pill asked to link it, and Link and show in Git put it back on the Repos card and opened Git on `plain-link`, This branch against main. Not checked: the monitor fix (a headless window is off-screen, so it needs real monitors), the no-task and not-a-worktree dialogs, and the colours against Perch side by side.
