# Link an existing agent from a task

What changed: a task's **Start agent** button has a ▾ beside it. Its menu has **Link an existing agent…**, which lists the agents and outside Claude sessions that aren't on a task yet and links the one you pick, using the same binding as the Agents tab's "Link to a task" (ADR 0023). Sessions whose folder or branch point at this task come first, with the reason, and the first of them is picked; you still confirm. One of Ochre's own agents can use the task from then on; a session started outside Ochre stays read-only.

## Setup

Start a Claude Code session in a terminal in `../ochre-test` (outside Ochre), and start one agent from the Agents tab with **New agent** in `../ochre-test` without a task. Then make a new task with the title `Link agent check` and the repo `ochre-test`.

## Checks

| Try | Before | After |
|---|---|---|
| Open the task's Agents card | A plain Start agent button | Start agent with a ▾ joined to its right; Start agent still opens the start dialog |
| Click ▾ | | A menu with "Link an existing agent…"; Esc or a click outside closes it |
| Pick Link an existing agent… | | "Link an existing agent", with a search box ("Search N agents") and a row per session with no task: status dot and word, name, branch, OUTSIDE OCHRE for the terminal session, its folder and, for ones in `ochre-test`, "folder is in ochre-test". Those come first and the first is picked |
| Pick the terminal session | | The note says Ochre only reads it |
| Type part of a folder or branch in the search | | Only matching rows; "No agent matches." when none do |
| Link agent | | It shows in the task's Agents list (OUTSIDE OCHRE, with Unlink); the log says `linked session ...` |
| Link the New agent one the same way | | It shows without the OUTSIDE OCHRE tag and can run `ochre task show` on this task |
| Open the dialog again | | The linked sessions are gone from it |
| Every session already on a task | | "Every agent Ochre knows about is already on a task." and Link agent disabled |

Automated: none new; `sessions.bind` is unchanged. Checked headless on 2026-12-02 with an outside session: suggested first and preselected, linked onto the task, then unlinked.
