# M6 slice 5: paths in threads and Ctrl+P

A file path in an agent's Read, Edit, MultiEdit, Write or NotebookEdit card is a link that opens the file in this window's Files view, when it's in one of the task's folders and the editor module is on. Edit and Write cards also get a **Diff** link. Ctrl+P (or **Go to file** in the Files view) finds a file in the task's folders by part of its name. A worktree file's diff in the Git view gets **Open in Files**. Design: `docs/design/m6-editor/project/Thread.dc.html` and `Picker.dc.html`.

## Setup

`$env:OCHRE_DEV_HEADLESS='1'; $env:OCHRE_DEV_DESKTOP='<a spare virtual desktop guid>'; .\run.cmd`. The dev profile's T-0013 has agents whose threads hold Write cards for files in this checkout.

## Checks

| Try | Before | After |
|---|---|---|
| An agent's thread with a Read, Edit or Write card on a file in the task's folders | "Reading LoginController.cs" as plain text | The verb, then the file name as a link (its full path in the tooltip) |
| Click the link | | The Files view in this window, on that file; the card doesn't fold or unfold |
| A Read card with an offset | | "from line N"; the file opens with the cursor on that line |
| An Edit card | | The file opens with the cursor on the first line of the new text |
| **Diff** on an Edit or Write card | | The file as a diff against HEAD, on the Changes tab; a file with nothing changed since HEAD opens as itself |
| A card whose path is outside the task's folders | | Plain text, "outside the task's folders" |
| The same thread in the Grid | | The same links |
| Settings, turn the Editor module off, restart | | Paths are plain text, with no "outside" note; Ctrl+P does nothing (and never prints) |
| Ctrl+P on a task's page, in Files, or in the Git view | | "Go to a file in T-…": the task's file count, and its changed files (with letters) before anything is typed |
| Type part of a name | | Names starting with it first, then names holding it, then paths; the match is highlighted; the folder shown when the task has several |
| ↑ ↓ and Enter | | Opens that file in this window's Files view |
| Ctrl+P on Today, the Inbox or Terminals | | Nothing opens, and the print dialog doesn't either |
| Ctrl+P in a focused terminal | | The terminal gets it, as it gets Ctrl+K |
| **Go to file** in the Files view's toolbar | | The same picker |
| Git view, a worktree's uncommitted row, a file's diff | | **Open in Files** beside the layout switch (when the file is in the task's folders), opening it as an editable diff |

Checked 2026-11-27 in the headless dev host: Write cards in T-0013's Inbox-Check thread showing file links with Diff, a link opening the Files view without folding its card, Ctrl+P in Files and on a task page (430 files, the 12 changed files before typing, "graphv" finding GraphView.tsx, "readme" ranking README.md first, Enter opening it), the print dialog prevented, and Open in Files from a worktree diff landing on the Changes tab as a diff. No C# changed.

Not yet checked: a Read card's line, an Edit card's found line, a path outside the task's folders, the Grid, the editor module off, Ctrl+P in a terminal and on Today, and a task with several folders in the picker.
