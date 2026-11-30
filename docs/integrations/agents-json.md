# agents.json: Ochre's agents, for Perch

The contract between Ochre and Perch from [ADR 0024](../decisions/0024-perch-recognises-ochre-sessions.md). Ochre writes the file; Perch only reads it and runs the CLI it names. Perch keeps a copy of this note; change both together and bump `v` for anything a reader would misread.

## Where

One file per Ochre profile, in that profile's local data folder:

- `%LOCALAPPDATA%\Ochre\agents.json`: the installed Ochre.
- `%LOCALAPPDATA%\Ochre-dev\agents.json`: a dev build.
- `%LOCALAPPDATA%\Ochre-<profile>\agents.json`: any other profile (test runs use these).

Never in the install folder (`%LOCALAPPDATA%\OchreApp`), which an update replaces. Ochre rewrites the file atomically (temp file, then a rename) about 300 ms after a change, writes nothing when nothing changed, and deletes it when it quits. A file whose `host.pid` isn't running was left by a host that died: ignore it.

## Shape (v 1)

```json
{
  "v": 1,
  "host": { "pid": 12345, "cli": "C:\\…\\OchreApp\\current\\ochre.com", "profile": "" },
  "agents": [
    {
      "claudeId": "76a66e0f-…",
      "ochreId": "76a66e0f-…",
      "name": "greeting scout",
      "cwd": "C:\\src\\ochre-test",
      "task": { "id": "T-0001", "title": "Heading check" },
      "status": "waiting",
      "since": "2026-11-30T03:12:00.000Z"
    }
  ]
}
```

- `host.pid`: the Ochre host process.
- `host.cli`: the console CLI to run for a jump; null if Ochre couldn't find it (then don't offer one).
- `host.profile`: the profile; empty for the installed Ochre. When it isn't empty, run the CLI with `OCHRE_PROFILE` set to it, or it reaches the wrong Ochre.
- `agents`: only agents Ochre started (it controls them). Sessions Ochre merely observes aren't listed.
- `claudeId`: the Claude session id the agent runs as now; match this against Claude's `sessions/*.json`. It changes after `/clear`.
- `ochreId`: the id Ochre knows it by; it never changes.
- `name`: what it's called in Ochre (a name the user gave, else its `/rename` title), or null, meaning show its folder.
- `task`: its task, or null for an agent with no task. `title` can be null if the task can't be read.
- `status`: `busy` (working), `waiting` (needs the user: a permission, a question or a plan to approve), `idle` (ready for a message), `dormant` (no process; sending resumes it).
- `since`: when it entered that status, UTC.

Nothing an agent was told or said is ever in the file.

## Jumping

Run `<host.cli> open-agent <claudeId or ochreId> --bring` (with `OCHRE_PROFILE` as above). It brings up the Ochre window that shows the agent (its task's window, or the Agents view for an agent with no task) and opens its thread. `--bring` moves a window from another desktop here; `--new` opens another window here instead; with neither, the CLI asks on its console, which a program can't answer. Exit code 0 on success (stdout says `opened`, `focused` or `moved`); 1 with `error: …` on stderr for an id that isn't one of Ochre's agents. If that Ochre isn't running, the CLI starts it in the tray first (its agents come back dormant), as `ochre open` does; 3 when it can't.
