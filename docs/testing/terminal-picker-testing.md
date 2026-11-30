# Open a terminal: a grid of shells, and shells in Settings

From the agreed design `docs/design/agents-nav-terminals/` (`Terminal.dc.html`, `Shells.dc.html`): Open terminal shows a grid of shells and one click opens it, with no startup command or scrollback checkbox; it asks where only when there's a choice. Settings has a Terminals section listing the shells found (untick to hide) and shells you add. Use the dev build (`.\run.cmd`) on a task with `../ochre-test` as its only repo.

| Try | Before | After |
|---|---|---|
| Terminals card on a task, **Open terminal** | A dialog: task, folder, shell list, startup command, Keep scrollback | "Open a terminal for T-…", a tile per shell (PowerShell, Windows PowerShell, Command Prompt, Git Bash, as found), each with its program. No folder row: the task has one folder |
| Click PowerShell | | The Terminals tab opens on a new PowerShell tab in ochre-test, on the task, Keep scrollback ticked |
| Open terminal on a task with a repo and a worktree | | An **In** row with both (the worktree marked); pick one, then a tile |
| Terminals tab, **+ New** | | An In row: Home folder, your open tasks' repos, Another folder… (which shows a path box) |
| Arrow keys in the grid, Enter | | Focus moves tile to tile; Enter opens the focused one |
| **Add or hide shells in Settings** | | The picker closes and Settings opens on its Terminals section |
| Settings → Terminals: untick Command Prompt; open the picker | | Command Prompt is gone from the grid; tick it again and it's back. Saved at once, no Save needed |
| **Add a shell…**: Name `Plain cmd`, Program `C:\Windows\System32\cmd.exe`, Arguments `/k echo added`; Add shell | | Listed as "added" with Edit… and Remove…; Settings stays open. The picker shows a "Plain cmd" tile marked added; opening it prints `added` |
| Add a shell with Program `cmd.exe`, then `C:\nothing.exe`, then a `.bat` file | | Refused under the fields: a full path, no program there, must be a .exe |
| Edit… the added shell, change its name | | The new name in Settings and the picker |
| Remove… it while a terminal runs it | | The confirmation says running terminals keep running; it leaves Settings and the picker |
| Quit and restart Ochre | | Hidden and added shells are as you left them (`shells.json` in the terminals module's data folder) |

Checked by Claude 2026-11-30: `ShellSettingsTests` (planted empty files only) and the terminal tests, a UI type-check, then a headless window: the grid from T-0001 with no folder row; PowerShell opened a tab in ochre-test on the task; Settings added "Plain cmd" without closing; unticking Command Prompt took it out of the picker; + New from Terminals offered Home folder, ochre-test and Another folder…. Not checked: a task with two folders, the arrow keys, refused programs in the window, Edit…, Remove…, and a restart.
