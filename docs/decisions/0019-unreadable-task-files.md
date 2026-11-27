# 0019: Unreadable task files are listed, and a task's own file opens in the editor

- Status: accepted
- Date: 2026-11-27
- Amends: ADR 0015 (where the editor reads and writes)

## Context

A task file broken in a text editor (its frontmatter left unclosed, say) can't be parsed. The store kept the last version it could read and only logged the problem, so the page looked fine until a change was refused (fixed on 2026-11-27 with a bar on the task). A file already broken when Ochre started had no last good version at all: the task was missing from the list, with nothing to say it existed (the hand checks, 2026-11-27).

The user asked for such tasks to stay in the list, marked, and to be able to mend the file in Ochre's own Files view.

## Decision

**The store remembers why each unreadable file can't be read, with its text.** `TaskStore.Unreadable()` lists the ones it has never read since it started; `tasks.list` includes them, marked with the reason (`FileProblem`), with the title and state picked out of their `title:` and `state:` lines where those can be found, else the id and Backlog. A task that was read once and broke later keeps its last good version in the list, also marked. `tasks.get` refuses an unreadable task with a reason the page recognises, and the page shows that reason with the file's path instead of the task.

**The editor may open the task's own file.** Besides the task's folders (ADR 0015), the folder of task files is allowed, and in it exactly one path: the task's own file (`T-0042.md`). Not another task's, not the trash, nothing else there. It needs only that the task has a file, readable or not, since a broken file can't be read as a task. It isn't in git, so it has no diff against HEAD. It opens in a tab from the task page's "Open in Files" (the editor module on), not in the tree: its folder holds every task's file.

**A save of the task's file holds the task's lock**, so the store can't write the file between the save's version check and its write. The save is picked up from disk like any editor's. It adds no log line or `updated` time, since a broken file can't take them.

## Consequences

- The renderer can now read and write the raw text of a task file it names, by its id. That's no more than the user can already do through the task page and agents, but it skips the section rules (ADR 0016) for that save; a file left broken is reported, never lost.
- Today, the Board and the list show an unreadable task by what could be read of it, with no plan, agents or repos until it's fixed.
- A file that's being written in bursts by an editor may briefly read as broken; the bar can flash and go.
