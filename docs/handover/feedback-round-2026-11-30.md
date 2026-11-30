# Handover: after the hand-check feedback round (2026-11-30)

Written 2026-11-30 at the end of a session, for the next one to pick up cold. Branch `rename-to-ochre`, working tree clean. Nothing is pushed; commit each finished slice without asking, never push unless asked.

## Where things stand

The user's hand-check feedback of 2026-11-30 is built, each part with a testing doc whose last paragraph says what Claude checked headless and what waits for the user. Commits, oldest first:

| Commit | What | Testing doc |
|---|---|---|
| `825d3bf` | A `#` line in the description splits out a section ([ADR 0022](../decisions/0022-description-headings-at-file-levels.md)) | `description-headings-testing.md` |
| `b5482b6` | Hand run: the agent's checks get a fresh task of their own (Task A2) | `task-sections-testing.md` |
| `5b59808` | Sections fold by name; Start agent opens an empty thread; permissions picker; scrollback switch; New worktree… on the Repos card | `agent-start-and-folding-testing.md` |
| `eea5987`, `c5ee894` | Design canvas (agreed) and [ADR 0023](../decisions/0023-agents-without-a-task-and-agent-names.md) | `docs/design/agents-nav-terminals/` |
| `e74dcb3` | Back and forward, one history per window | `back-forward-testing.md` |
| `3395f92` | Terminal picker (grid of shells) and shells in Settings | `terminal-picker-testing.md` |
| `332a2c5`, `6f48601`, `13b4592` | Agents with no task, names instead of roles, the Agents tab | `agents-tab-testing.md` |
| `e776028`, `6a09fa6` | [ADR 0024](../decisions/0024-perch-recognises-ochre-sessions.md) (proposed): Perch recognises Ochre's agents | none yet |

761 tests pass. `docs/testing/hand-checklist.html` has every check, with How to run steps; the user marks them there.

Decisions the user made this round, so they aren't asked again:

- Agents view: grouped by task by default, with a Group by choice; a needs-you badge on its tab; outside sessions moved there from Today.
- Back and forward: arrows only, no history menu.
- Terminal picker: a dialog (easier to grow). WSL shells: not for now.
- No roles at all. An agent's scope changes with what it finds, so it's named by its folder until the user renames it, and the new name shows everywhere.
- A hand check that needs a task in a known state starts from a fresh task with every field given to paste (see the memory note `hand-checks-self-contained`).

## Next: the Perch integration (ADR 0024)

**Update, later on 2026-11-30:** the user answered (agents join Perch's hotkey and Roost; every profile writes its own file), ADR 0024 is accepted, and Ochre's side below is built (`docs/testing/perch-integration-testing.md`, schema in `docs/integrations/agents-json.md`). What's left is Perch's side.

**Wait for the user's answers first.** ADR 0024 is `proposed`; its "Open questions" are theirs: whether Ochre's agents join Perch's jump hotkey and Roost or sit in their own group, and whether Perch reads the dev profile's file too. Mark the ADR accepted (or amend it) once they've answered.

The facts behind it came from reading `../perch` read-only; the ADR's Context cites Perch's files. Perch is a separate repo with its own rules: work there only if the user asks, from a session in that repo.

### Ochre's side, once accepted

1. **Write `agents.json`.** Path `Path.Combine(paths.LocalRoot, "agents.json")` (`src/Ochre.Core/OchrePaths.cs`; `%LOCALAPPDATA%\Ochre` installed, `Ochre-dev` for dev, never the install folder `%LOCALAPPDATA%\OchreApp`). Content as in the ADR: `v`, `host.pid`, `host.cli` (`SessionSystem.LocateCli()` gives the CLI's path), and one entry per controlled agent (`!Observed`): `claudeId` (`LiveSession.ClaudeId`; it changes after `/clear`), `ochreId` (`Id`), `name` (`DisplayName`), `cwd`, `task {id, title}` or null, `status` (the same mapping as `SessionApi.Status`) and `since`. Rewrite it with `AtomicFile.Write`, debounced (a few hundred ms), from `SessionManager.ListChanged` and the header changes the flush already broadcasts (`Changed` with `HeaderDirty`). Never a prompt or output in it. Delete it, or write an empty list, on quit, so Perch doesn't trust a dead host (it also has `host.pid` to check).
2. **`ochre open-agent <id> [--bring|--new]`.** Mirror `open` (task) end to end: the CLI verb in `src/Ochre.Cli/Program.cs` (next to `OpenTask`, lines ~20 and ~108-143, including the "elsewhere" question), the instance command in `src/Ochre.Host/Program.cs` (next to `case "open-task"`, ~line 110, and `OpenTask` ~162), and the shell call `WindowsShell.OpenTaskAsync` (`src/Ochre.Platform.Windows/Shell/WindowsShell.cs` ~281). Accept a launch id or a Claude id; refuse anything else. A window has to be told to open the thread after it's focused or opened: add a window event (as `window.jump` is posted by `WebViewPage.NotifyJump`) or extend `window.get`, then call the App's `openThread(sessionId, taskId)` (`ui/src/App.tsx`), which already opens an agent with no task in the Agents view.
3. **Tests:** the file's shape, nothing secret in it, and `open-agent` refusing an unknown or malformed id (security boundary: the id arrives from another program).
4. A testing doc `docs/testing/perch-integration-testing.md`; add the rows to the hand checklist; mark ADR 0024 accepted; update `docs/roadmap.md` ("Hand-check feedback round").

### Perch's side (for a session in `../perch`)

Read `agents.json` beside `SessionMonitor`; treat a session whose id matches as an Ochre agent (not "Autonomous", which `ClaudeSession.cs` decides from `entrypoint`), with Ochre's name, task and status; jump by running `host.cli open-agent <id>` instead of `FocusTerminal`; leave alerts on those sessions to Ochre by default. Before relying on it, confirm by running one that `claude -p` sessions write `entrypoint: "sdk-cli"`.

## Smaller follow-ups found this round

None of these were asked for; raise them with the user rather than just doing them.

- **A `/rename` typed in an Ochre agent's own thread** is only picked up when its history next loads (`EnsureHistoryAsync`). Outside sessions pick one up within seconds (`FollowTranscript`). A live controlled session could read `custom-title` from its transcript tail too.
- **Folding by name lasts only while the page is open** (by design for now; Start folded is what the file keeps). The user may want it remembered per window.
- **Files: switching file tabs isn't a back/forward step**, since the view's parameter doesn't change. Only opening a file through a link is.
- **`useHistory` edge:** if applying a place makes a view rewrite its parameter, that counts as a new step and clears forward. Not seen in practice; `ui/src/windows/useHistory.ts`.
- **A name containing ": "** makes its park-note line show as plain text (`parkNoteLines` in `ui/src/tasks/present.tsx`).
- **New agent's recent folders** include outside sessions' folders, which can include this checkout. Agent testing must use `../ochre-test`, never this repo.
- **Open a terminal's "Another folder…"** has no Browse…; `folders.pick` exists (New agent uses it).
- **Dead code:** `useFolderChoice`'s `otherMayBeEmpty` lost its last user (the old terminal dialog). The restore banner's "Run it again" now only applies to tabs saved with a startup command before this round.
- **Docs:** the UI module contract gained `SettingsSection` and `AppContext.openSettings` (`ui/src/modules/types.ts`) without a note in ADR 0012 or `docs/architecture.md`; the "Status" paragraph in `CLAUDE.md` doesn't mention this round.
- **The Inbox's "Link to a task"** on an outside session opens the Agents view rather than the Link dialog directly.

## Still for the user to check by hand

Each testing doc's last paragraph lists them; the main ones are the no-repo and two-folder Start agent dialogs, the trust question, resuming in a switched permission mode after a restart, Remove… and restart in Agents, a `role:` task file being renamed, a real mouse's side buttons, a task with two folders in the terminal picker, refused programs in Add a shell, and all the earlier rounds' on-screen checks (`task-sections-testing.md`, `m6-testing.md`, `m5-testing.md`).

## Testing headless (read before driving the app)

- Start the host with both variables in the **same** command: `$env:OCHRE_PROFILE='<name>'; $env:OCHRE_DEV_DESKTOP='77f02c4b-4477-477b-8f5c-ba61812616b8'; .\run.cmd -Headless`. Use a throwaway profile so the user's dev tasks aren't touched; this session used `desc-headings` (`%APPDATA%\Ochre-desc-headings`, task T-0001 on `../ochre-test`, two dormant agents). It can be deleted.
- Drive it with `src\Ochre.Cli\bin\Debug\net10.0\ochre-cli.exe dev eval "(function(){ … })()"` with the same `OCHRE_PROFILE` set, and look with `dev capture captures/<yyyyMMdd>-<reason>.png`. Quit with `ochre-cli quit`.
- **Rebuild with `run.cmd` after a UI change.** Running `pnpm build` and reloading the page served the old assets this session.
- React inputs need the native value setter and an `input` event; a CodeMirror view is `document.querySelector('.cm-content').cmTile.view`; dialogs render into `document.body` now, so find them with `dialog[open]` (the last one is the top one).
- In a dev build an agent's command is `ochre-cli`, not `ochre`. Both `Bash(ochre-cli task *)` and `PowerShell(ochre-cli task *)` are pre-allowed (`AgentPrompt.cs`); telling an agent to run `ochre` gets a permission prompt.
- `../ochre-test` had three uncommitted changes and a sprig slot `ochre-test--1` before this session; they're not from it.

## Working in this repo

- After changing a bridge record or `BridgeContract`, run `dotnet run --project tools/Ochre.BridgeGen` and commit `ui/src/generated/bridge-types.ts`.
- `dotnet test tests/Ochre.Tests` and `pnpm typecheck` in `ui/` before each commit. Tests only for data-loss and security boundaries and the controlled-session lifecycle (`FakeClaude`); never start a real process or read `~/.claude` in a test; plant empty files, never runnable ones.
- Every change ships a testing doc and its rows in `hand-checklist.html` (check the page's script still parses: `node -e` over its `<script>` with `new Function`).
- Commit messages via a heredoc or a file, ending with the `Co-Authored-By` line. Markdown never breaks a sentence across lines; comments explain why, never what the code used to do.
