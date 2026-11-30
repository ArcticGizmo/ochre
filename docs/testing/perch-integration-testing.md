# Perch integration: agents.json and open-agent (Ochre's side)

[ADR 0024](../decisions/0024-perch-recognises-ochre-sessions.md): Ochre publishes its own agents in `agents.json` in the profile's local data folder, and `ochre open-agent <id>` jumps to one, so Perch can recognise Ochre's agents and jump into Ochre. The schema is in `docs/integrations/agents-json.md`. Perch's side is a separate piece of work in `../perch`; these checks need only Ochre. Use the dev build (`.\run.cmd`) with `../ochre-test`; the file is `%LOCALAPPDATA%\Ochre-dev\agents.json` and the CLI is `.\cli.cmd`.

Before you start: on a task (say "Perch check", repo `../ochre-test`), Start agent, named `perch scout`, with no first message. In Agents, New agent on `ochre-test`, Task None. Note both agents' ids (the short id in each thread's header; the full id is in `agents.json`).

| Try | Before | After |
|---|---|---|
| Open `%LOCALAPPDATA%\Ochre-dev\agents.json` in an editor | No file | `v` 1; `host` with the host's pid, the CLI's path and profile `dev`; both agents, `perch scout` with its task's id and title, the other with `task` null and `name` null, both `idle`. No message text anywhere |
| Send `perch scout` a message that takes a while (`List the files in this repo, one per line.`) and reopen the file while it works | | `status` `busy` with a new `since`, then `idle` once it's answered |
| Ask it for something that needs permission (`Create a file hello.txt containing hi.`, mode ask first) and reopen the file | | `waiting` while the card is up |
| Rename the task to "Perch check 2" | | The file's task title follows within a second |
| In a terminal: `.\cli.cmd open-agent <perch scout's id>` with Today showing | | `focused`; the window goes to Tasks, Perch check 2, with `perch scout`'s thread open |
| Close every window (tray stays); `.\cli.cmd open-agent <the no-task agent's id>` | | `opened`; a window opens on Agents with that agent's thread |
| Move the task's window to another desktop; on this desktop run `.\cli.cmd open-agent <perch scout's id>` | | Asks "That agent is open in a window on another desktop. [b] bring … [n] …"; `b` moves the window here with the thread open |
| `.\cli.cmd open-agent 11111111-2222-3333-4444-555555555555`, then `.\cli.cmd open-agent T-0001` | | Both: `error: no agent of Ochre's has that id`, exit code 1, no window changes |
| `.\cli.cmd open-agent <an outside session's id>` (a `claude` started in a terminal, shown under Outside Ochre) | | Refused the same way: only Ochre's own agents |
| Quit from the tray | | `agents.json` is gone |
| `/clear` in `perch scout`'s thread, then reopen the file | | Its `claudeId` changed; `ochreId` didn't; `open-agent` works with either |

Checked by Claude 2026-11-30: the test suite (764, with the file's shape and keys, no prompt or reply text in it, outside sessions left out, the Claude id after `/clear`, deletion on stop, and `FindAgent` refusing unknown, malformed, outside and over-long ids), a UI type-check, then a headless window on a throwaway profile with two dormant agents on T-0001 and a new no-task agent on ochre-test: the file listed all three with the right task, name and status, picked up the new agent within the debounce, and was deleted on quit; `open-agent` opened a new window on T-0001 with the thread showing, switched an already-loaded window to the other agent's thread (`focused`), opened the no-task agent in Agents, and refused an unknown and a malformed id. Not checked: the busy and waiting statuses in the file with a working agent, a task rename, the other-desktop question, an outside session's id, `/clear`, and `open-agent` starting Ochre when it isn't running.
