# Link an existing agent from a task

What changed: a task's **Start agent** button has a ▾ beside it. Its menu has **Link an existing agent…**, a search palette after Perch's history search. It lists every agent and Claude session with no task, including past sessions read from Claude's transcripts (`~/.claude/projects`): running ones first, then everything else newest first. Typing filters by name, folder, branch or id (every word must match); ↑/↓ (or Tab) move, Enter or a click links. Past and outside sessions come in read-only, closed until they run again, exactly as an outside session linked while it ran (ADR 0023); one of Ochre's own taskless agents can use the task from then on.

## Setup

Have one Claude Code session running in a terminal in `../ochre-test` (outside Ochre), and at least one finished Claude session anywhere (any past conversation will do). Make a new task with the title `Link agent check` and the repo `ochre-test`.

## Checks

| Try | Before | After |
|---|---|---|
| Open the task's Agents card | A plain Start agent button | Start agent with a ▾ joined to its right; Start agent still opens the start dialog |
| Click ▾, then Link an existing agent… | | A palette with the search box focused. Running sessions are at the top with a filled dot and their status word on the right ("working", "ready"); the terminal one also says "folder is in ochre-test". Below them, past sessions newest first with a hollow dot and "when · size" on the right, like Perch |
| With more than 80 sessions on the machine | | "Showing 80 of N; type to narrow." under the list |
| Type a word from a past session's /rename name, then a second word from its folder | | Only rows matching both words |
| Press ↓ and ↑ | | The highlight moves and the list scrolls to keep it in view |
| Press Enter | | The highlighted session is linked and the palette closes. On the task it shows CLOSED, OUTSIDE OCHRE, with Open and Unlink; the log says `linked session ...` |
| Open it | | Its conversation, read-only, with the "Started outside Ochre" note |
| Open the palette again | | The linked session is no longer listed |
| Click the running terminal session's row | | It links straight away and shows its live status on the task |
| Restart Ochre and open the task | | The linked past session is still there, closed, and still opens |

Known gap, not new: after a restart a linked session that has finished shows its folder rather than its /rename name until it runs again, because nothing reads its transcript until then.

Automated: `SessionLifecycleTests.A_past_session_is_listed_then_links_closed_and_read_only_and_survives_a_restart` and `Binding_a_past_session_needs_a_real_transcript`. Checked headless on 2026-12-02: 832 sessions listed with the two running first, a search narrowed to one, Enter linked it, and a 1.2 MB past session's thread opened after linking and after a restart.
