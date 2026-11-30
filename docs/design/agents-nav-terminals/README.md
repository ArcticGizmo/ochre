# Design: an Agents tab, back and forward, and a terminal picker

Drawn 2026-11-30 from the hand-check feedback, before the UI is changed (`docs/ux-conventions.md`, Process); not yet agreed. Published as a private design canvas at https://claude.ai/artifact/87NguNWC4hwbjre2NyBDBW; this folder is its local copy. Ochre's own colours, as in `docs/design/task-sections/`.

The rest of that feedback is already built without a design (`docs/testing/agent-start-and-folding-testing.md`): sections fold by name, Start agent opens an empty thread, permissions are a picker in the thread, and Keep scrollback is a switch on the terminal.

Artboards in `project/`:

- `Main.dc.html`: the Agents view, a kernel tab after Board. Every agent: grouped by task, then Ochre's agents with no task, then sessions started outside Ochre (moved from Today). Filters with counts, search, New agent, and Link to task… on unlinked rows.
- `NewAgent.dc.html`: New agent from that view. Asks only where (recent folders, Another folder… with Browse…) and, optionally, a task. Opens the empty thread.
- `Thread.dc.html`: a no-task agent's thread. A "No task · Link to task…" chip in the header, the same pickers as any agent, and no "← T-0042" link. The Link to a task picker, with tasks on the agent's folder suggested first.
- `Back.dc.html`: ← and → after the Ochre mark, with Alt+←/→ and the mouse's side buttons; what counts as a step, what doesn't, one history per window, and the per-view back links it replaces.
- `Terminal.dc.html`: Open a terminal from a task: a grid of shells, one click opens it. An In row for the folder only when the task has more than one. No startup command or scrollback checkbox.
- `Shells.dc.html`: a Terminals section in Settings: found shells (untick to hide) and added ones, with an Add a shell dialog (name, program, arguments).

They render only inside the canvas, which supplies `support.js`. Sample tasks, agents and paths are made up.

Open choices, as drawn:

- The Agents list is grouped by task. It could be grouped by status (needs you, working, ready, dormant) instead.
- The Agents tab's badge counts agents needing you, as the Inbox's does. It could carry no badge.
- Right-click or hold on ← lists the places behind you. It's optional and could come later.
- Open a terminal is a dialog. It could be a popover under the button.
- WSL distros join the found shells (Ochre doesn't look for them today).
- Agents no longer get a role when started, so they're named by their folder. A name could be given in the thread (click it to rename).

Building it needs, beyond the UI: controlled sessions with no task (the host and the session ledger require one today), an ADR amending "Tasks first" for them, `ochre task` commands that find a linked agent's task from its session rather than the `OCHRE_TASK` it was started with, and shell profiles kept in settings (validated on the host; the window still opens a shell only by its id, ADR 0011).
