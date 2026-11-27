# run.cmd, cli.cmd and the console CLI

What changed: two scripts at the repo root for trying a checkout, and `src/Ochre.Cli` (`ochre-cli.exe`), a console app that talks to the running host over its per-user pipe. Both scripts use the dev profile (tasks in `%APPDATA%\Ochre-dev`).

Run them from cmd in the repo root. From PowerShell use `.\run.cmd` and `.\cli.cmd`.

| Try | Before | After |
|---|---|---|
| `run` | Build steps by hand | "Building the CLI / Generating bridge types / Building the UI / Building the host / Started."; the tray icon and window appear |
| `run` again while it's running | Build failed: exe locked | The running host quits first, then it rebuilds and starts again |
| `run -NoBuild` | | Starts the last build without building |
| `run -Headless` (also `run -NoBuild -Headless`, either order) | Only `$env:OCHRE_DEV_HEADLESS='1'` before `run` | "Headless: windows are off-screen…"; the tray icon is greyed with a blue badge and no window appears |
| A plain `run` in the same terminal afterwards | | On screen again: the flag doesn't leave the variable set |
| `$env:OCHRE_DEV_HEADLESS='0'; .\run.cmd -Headless` | | On screen: a variable you set wins over the flag. Remove it afterwards with `Remove-Item Env:OCHRE_DEV_HEADLESS` |
| `run -Bad` | | Usage line (`run.cmd [-NoBuild] [-Headless]`), exit code 2 |
| `cli status` | | `running 0.1.0 profile=dev pid=...`, or `not running (profile dev)` with exit code 3 |
| `cli close`, then `cli open` | | The window closes (tray stays), then reopens |
| `cli quit` | | Prints `quit` once the host has exited; the tray icon goes |
| `cli open` with nothing running | | `starting`; the host starts from this checkout's build |
| `cli dev eval "document.title"` | | `"Ochre"` |
| `cli dev capture captures\test.png` | | Prints the full path; the PNG shows the window |
| `cli bogus` | | Usage text on stderr, exit code 2 |
| Break the build (e.g. a typo in `src/Ochre.Cli/Program.cs`), then `cli status` | | The build log, then `cli: build failed, not running ochre-cli` |
