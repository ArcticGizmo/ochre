# Back and forward

From the agreed design `docs/design/agents-nav-terminals/` (`Back.dc.html`): ← and → in the title bar step through the places this window has been, with Alt+←/→ and the mouse's side buttons; the per-view back links ("← T-0001" on a thread, "← Today") are gone. Use the dev build (`.\run.cmd`).

| Try | Before | After |
|---|---|---|
| Look at the title bar | | ← and → straight after the Ochre mark, both greyed in a new window |
| Today → Tasks, pick a task, open one of its agents | The thread had "← T-0001" at the top | No link in the thread. Hover ←: "Back to T-0001 … (Alt+←)" |
| Press ← | | The task again; hover →: "Forward to an agent on T-0001" |
| Press Alt+← | | Today (picking Tasks with no task selected isn't a step of its own) |
| Press the mouse's forward side button | | The task again |
| Inbox → an item's thread → ← | | Back on the Inbox |
| Open a terminal tab from a task, then ← | | Back on the task |
| In a focused terminal, press Alt+← | | Nothing changes in Ochre: the shell gets the keys |
| Git graph: click two commits, then ← | | The first commit is selected again |
| Fold a section, change a filter, scroll, open a dialog; then ← | | None of those were steps: ← goes to the view before |
| Delete a task you visited, then ← past it | | It's skipped |
| Two windows on two tasks; step back in one | | Only that window moves |
| Quit and restart Ochre | | Both arrows greyed: history isn't kept |

Checked by Claude 2026-11-30: a UI type-check, then a headless window: Today → Tasks → T-0001 → its agent's thread; ← (button) went to T-0001, Alt+← to Today, the forward side button back to T-0001, and the tooltips named each place. Not checked: the Inbox, terminals, the graph, a deleted task, two windows, and a real mouse.
