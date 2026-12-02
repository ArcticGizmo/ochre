# Agent rows and taking over a closed outside session (ADR 0026)

What changed: on a task's Agents card each agent is one line, after Perch's session row: a status dot, the name, and the status word on the right. While it's working or needs you, a second line says what it's doing and for how long. An agent that isn't running is faded; clicking the row opens it; the folder and id are in the tooltip; Unlink for an outside session is in the ⋯ menu. "Outside Ochre" shows only while an outside session runs. A linked outside session that's running shows its live activity too. One that has closed is dormant, and sending it a message carries it on in Ochre as one of its agents.

## Setup

Make a new task with the title `Agent rows check` and the repo `../ochre-test`. In a terminal in `../ochre-test`, run `claude` and send `List the files here, then wait 30 seconds with a shell sleep` but don't close it. Link it to the task from Start agent ▾ → Link an existing agent….

## Checks

| Try | Before | After |
|---|---|---|
| Look at the Agents card while the terminal session works | Status word, name, OUTSIDE OCHRE, folder, id, Open, Unlink on one wide row | One line: an amber dot, `ochre-test`, OUTSIDE OCHRE, and "working" on the right; under the name, what it's doing ("Running: sleep 30 ...") and a time that counts up |
| Wait for it to finish its turn | | The second line goes, the word says "ready" in green; OUTSIDE OCHRE stays |
| Hover the row | | The tooltip shows its folder and id |
| ⋯ on the row | | "Unlink from task" |
| Close the terminal session (`/exit`) | | The row fades, the dot is hollow, the word says "dormant"; OUTSIDE OCHRE goes |
| Click the row | | Its thread, with "Started outside Ochre and closed since. Sending a message carries it on here as one of Ochre's agents, working on this task." and a message box |
| Send `Reply with just the word again` | | A "resumed" note, then its reply; the header gains the model, effort and permission pickers and Stop; the task's log says `took over session ...`; the session runs as Ochre's from now on |
| Back on the card | | Its row has no OUTSIDE OCHRE tag and no ⋯ (it isn't an outside session any more) |
| Start `claude --resume <its id>` in the terminal while Ochre's agent is stopped, then send from Ochre | | Ochre refuses: "this session is open in another Claude Code" |
| An Ochre agent working | | The same line: what it's doing (e.g. "Running: dotnet build") and the time |
| An agent asking for permission | | The word says "needs you"; the second line, in amber, says what it's asking to use and for how long |

Automated: `SessionLifecycleTests.A_closed_outside_session_is_taken_over_and_resumed_as_an_agent_of_the_task` (refused while it runs, then resumed with `--resume` under the task binding, and back as Ochre's after a restart). Checked headless on 2026-12-02: a running outside session showed "Running: Start-Sleep ... · 1m" live; a closed one in `ochre-test` was taken over by sending, resumed and answered.
