# Dev: a headless run's tray icon

A headless dev run (`.\run.cmd -Headless` or `OCHRE_DEV_HEADLESS=1`, Debug builds only) puts its windows off-screen while Claude tests, but its tray icon is still on the user's taskbar. Clicking it used to open a window nobody could see, which looked broken. Now the icon says what it is.

## Checks

| Try | Before | After |
|---|---|---|
| `.\cli.cmd quit`, then `.\run.cmd -Headless`, look at the tray | The normal Ochre icon | The icon greyed, with a blue badge in its corner |
| Hover it | "Ochre (dev)" | "Ochre (dev) · headless test run" |
| Left click it | An off-screen window opened; nothing seemed to happen | A notification: Claude is testing with its windows off-screen, which is expected, not broken |
| Right click it | Open Ochre, Quit | First a greyed line, "Headless test run: windows are off-screen", then Open Ochre and Quit as before |
| `.\run.cmd` without the flag or the variable | | The normal icon, tooltip and left click |

Not checked by Claude: the tray can't be captured from a headless run, so the icon and the notification are the user's to look at on the next one.
