# 0024: Perch recognises Ochre's agents and jumps into Ochre

- Status: accepted (2026-11-30; see "Decided")
- Date: 2026-11-30

## Context

The user asked (2026-11-30) to start thinking about how Perch (the sibling tray app, `../perch`) could recognise the Claude sessions Ochre starts and give a good "jump to" experience. What each app does today, from reading both repos (paths are Perch's unless marked):

- **Perch finds sessions from Claude's own files.** It watches `<configdir>/sessions/*.json` (pid, sessionId, status, cwd, entrypoint, …) and refines the status from the transcript (`src/Perch.Core/Data/SessionMonitor.cs`). It names a session by its last `custom-title` (`/rename`), else its folder (`TranscriptReader.cs`, `ClaudeSession.cs`), the rule Ochre now follows too (ADR 0023).
- **Ochre's agents look "autonomous" to Perch.** Ochre starts `claude -p` headless (`CreateNoWindow`, `ochre/src/Ochre.Core/Claude/Control/ClaudeProcess.cs`). Such a session writes `entrypoint: "sdk-cli"` (Perch's notes; not re-checked), which Perch files under a collapsed "Autonomous" group with a bot glyph, leaves out of its jump hotkey, switcher, Roost and waiting count, and shows as Idle almost always, because print mode doesn't update the session file's status. Clicking one shows "Autonomous session — there's no window to open".
- **Perch jumps by pid.** For a terminal session it walks up from the claude pid to a window and focuses it (`WindowActivator.FocusTerminal`). An Ochre agent has no window of its own, so this can't work.
- **Perch can still alert on Ochre's agents.** Background sessions aren't filtered out of its "done" and API-error toasts, so the user can be told twice. A permission prompt never fires in Perch, since the file never says "waiting".
- **Neither app registers a URL scheme.** Ochre has a per-user named pipe (`ochre-[profile-]instance-<hash>`) with `open-task <T-id> [bring|new]` (`ochre/src/Ochre.Host/Program.cs`), reached through the CLI (`ochre open <T-id> [--bring|--new]`). Perch has `perch-control-<SID>`, which only opens or resumes a session in a Perch window.
- **Ochre knows what Perch can't:** each agent's real status (working, needs you, ready, dormant), its name, its task, and the Claude session id it currently runs as (`%LOCALAPPDATA%\…\sessions.json`, the ledger; the id changes after `/clear`).

## Proposal

Three small contracts, Ochre publishing and Perch reading, so neither app reaches into the other's internals.

**1. Ochre publishes its live agents in a file Perch can watch.** `%LOCALAPPDATA%\Ochre\agents.json`, in Ochre's local data folder beside the session ledger (`%LOCALAPPDATA%\Ochre-dev\` for the dev profile), rewritten atomically whenever the list or a status changes. Not in the install folder (`%LOCALAPPDATA%\OchreApp`, ADR 0014): Velopack replaces its `current\` on every update and deletes it on uninstall. The data folder's path is fixed by the profile, so Perch finds the file without asking Ochre; the file in turn names the installed CLI, so Perch never has to know where Ochre is installed.

```json
{
  "v": 1,
  "host": { "pid": 12345, "cli": "C:\\Users\\…\\AppData\\Local\\OchreApp\\current\\ochre.exe" },
  "agents": [
    { "claudeId": "76a66e0f-…", "ochreId": "76a66e0f-…", "name": "greeting scout", "cwd": "C:\\src\\ochre-test",
      "task": { "id": "T-0001", "title": "Heading check" }, "status": "waiting", "since": "2026-11-30T03:12:00Z" }
  ]
}
```

Perch matches `claudeId` to the session it found in Claude's files, and then treats it as an Ochre agent: its own group or glyph (not "Autonomous"), the name and task from Ochre, and Ochre's status, so "needs you" and "working" are right. Only Ochre's own agents are listed; sessions Ochre merely observes are Perch's to show as they are now. A file rather than a pipe means Perch needs no running Ochre to read the last state, and Ochre never writes into `~/.claude`.

**2. Jumping goes through Ochre's CLI.** A new instance command and CLI verb, `ochre open-agent <claudeId|ochreId> [--bring|--new]`, brings up the Ochre window that shows that agent (its task's window, or the Agents view for one with no task) and opens its thread, with the same "it's on another desktop" choice `ochre open` has. Perch runs the `cli` path from `agents.json` with the id; no pipe name or hash to work out. A URL scheme (`ochre://agent/<id>`) can come later for links from anywhere, registered by the installer; it would only ever validate an id and open a window.

**3. One app alerts, not both.** For a session listed in `agents.json`, Perch leaves notifications to Ochre (with a Perch setting to keep its own if the user prefers). Ochre already notifies with Allow, Deny and replies on the toast (ADR 0013).

The reverse direction is cheap to add after: Ochre already sees Perch-controlled sessions as observed, and could offer "Open in Perch" on them through Perch's pipe (`SessionOpenIntent` with `resume`).

## Work, if accepted

- **Ochre:** write `agents.json` from the session manager's changes (debounced, atomic, never a prompt or output); add `open-agent` to the instance channel and the CLI; tests for the file's shape and for `open-agent` refusing an unknown id.
- **Perch:** read `agents.json` beside its session monitor; classify matching sessions as Ochre agents with Ochre's name, task and status; jump with the CLI; mute its alerts for them by default.
- **Both:** a shared note of the file's schema (versioned by `v`), kept in each repo.

## Open questions

- Should Ochre's agents join Perch's jump hotkey and Roost, or sit in their own group that only jumps into Ochre?
- One file per profile (dev and installed side by side), or only the installed Ochre's?
- Confirm by running it that current `claude -p` builds write `entrypoint: "sdk-cli"` to the session file, and whether `CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS` changes that file's status.

## Decided

The user answered on 2026-11-30:

- **Ochre's agents join Perch's jump hotkey, switcher, Roost and waiting count** like terminal sessions, with an Ochre glyph; jumping to one runs `open-agent`.
- **Every profile writes its own file**, and Perch reads them side by side (`%LOCALAPPDATA%\Ochre\agents.json`, `%LOCALAPPDATA%\Ochre-dev\agents.json`, and any other `Ochre-*` folder), so dev agents are recognised while Ochre is being built. Because a profile's CLI must run under that profile, the file's `host` gains `profile` (empty for the installed one), and Perch sets `OCHRE_PROFILE` to it when it's not empty.

As built in Ochre: the schema, with `status` and `since` pinned down, is in `docs/integrations/agents-json.md`. Status uses Claude's own words (`busy`, `waiting`, `idle`) plus `dormant`. `open-agent` takes `--bring` or `--new`; Perch passes `--bring`, since without either the CLI asks on its console when the window is on another desktop. The `entrypoint` check is left for the Perch session, which needs it before relying on the file.
