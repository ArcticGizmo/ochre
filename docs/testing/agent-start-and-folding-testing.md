# Starting an agent, folding sections, keeping scrollback

From the hand-check feedback on 2026-11-30: every section folds from its name; Start agent asks only where to work, when there's a choice, and opens an empty thread; the agent's permissions change in the thread like its model and effort; a terminal's Keep scrollback is a switch on the terminal itself. Use the dev build (`.\run.cmd`) on a task with `../ochre-test` as its only repo.

| Try | Before | After |
|---|---|---|
| Click a section's name (Plan, Repos, Agents, Terminals, one of your own) | Only a section with Start folded had a ▸ | Every section folds to its heading; click again to open it. Hovering the name shows ▾, and a folded one shows ▸ |
| Fold a few, open another task, come back | | They're open again: folding by name lasts while the page is open. Start folded in a section's ⋯ is what the file keeps |
| Agents → **Start agent** on a task with one repo | A dialog: folder, role, permissions, a prefilled first message | No dialog. The agent's thread opens, empty, with the cursor in the message box |
| Read the thread's header | Model and effort pickers; "default mode" as text | Model, effort, and a permissions picker reading "ask first" (or the mode your Claude settings start in) |
| Permissions picker → Accept edits, ask before commands | | It reads "accept edits", and a "permission mode → acceptEdits" note appears in the thread |
| Send `Reply with the single word: ready` | | The agent answers |
| Quit and restart Ochre, open the agent again, send another message | It resumed in the mode it was started with | It resumes in accept edits |
| Repos card, **New worktree…** (top right, beside +; shown when a module offers worktrees) | A new worktree was only offered inside Start agent and New terminal | A "New worktree" dialog with the branch filled in and where it will land; Make worktree lists it under Repos |
| Start agent on a task with two repos, or a repo and a worktree | | A small dialog, "Where should the agent work?", with only the folder choice: the task's folders and Another folder…. Start agent opens the empty thread |
| Start agent on a task with no repos | | The same small dialog, with a folder path box |
| Start agent in a folder Claude Code hasn't been told to trust | Trust question | The same trust question, then the empty thread |
| Open a terminal, look at the bar above it | Keep scrollback was in the ⋯ menu | A **Keep scrollback** switch, on by default; hover it for what it means |
| Turn it off, quit and restart Ochre | | The tab comes back with a new shell but none of its old output; what had been saved was deleted |

Checked by Claude 2026-11-30: the test suite (750) and a UI type-check, then a headless window with a real agent on `../ochre-test`: every card folded and opened from its name; Start agent on a one-repo task opened the empty thread straight away with model, effort and "ask first" pickers; switching to accept edits added the note on the live agent; `ready` came back. New worktree… made a git worktree of ochre-test, and Start agent then asked where, listing the repo and the worktree. Not checked: the no-repo dialog, the trust question, resuming in the switched mode after a restart, and the scrollback switch in the window.
