# M6 slice 3: Changes and diffs

The Files view's **Changes (N)** tab: every file changed since HEAD in each of the task's folders, each opening as a diff against HEAD whose right side is the file itself, edited and saved like any tab. The task page shows **Changes (N)** beside a folder with changes. Design: `docs/design/m6-editor/project/Changes.dc.html` and `Task.dc.html`.

## Setup

`$env:OCHRE_DEV_HEADLESS='1'; $env:OCHRE_DEV_DESKTOP='<a spare virtual desktop guid>'; .\run.cmd` for the headless checks, or `.\run.cmd` alone for the hand checks. Use a task whose repo has uncommitted changes (the dev profile's T-0007 or T-0013 point at this checkout). An untracked scratch file at the repo root (`editor-test.txt`) is safe to edit and save; delete it afterwards.

Headless, a keybinding reaches Monaco but typing doesn't (see `m6-files-testing.md`). Ctrl+S reaches the diff's right side; Ctrl+Enter there doesn't, so make an edit in the plain editor (**Open file**), then go back with **Compare with HEAD** and save from the diff.

## Checks

| Try | Before | After |
|---|---|---|
| A task's page, a folder with uncommitted changes | Graph and Files | Also **Changes (N)**, N matching the git status's "N changed"; a clean folder shows Files only |
| Click **Changes (N)** | | The Files view on its Changes tab, scrolled to that folder's group |
| The Changes tab | Only Files | Grouped by folder (name, then branch or "worktree", and a count); each file with its letter (M, A, D, R, ?, coloured), name, its directory muted after it, and +/- counts; binary files say "binary" |
| Click a modified file | | A diff against HEAD side by side: "HEAD <hash> · read-only" over the left, "Working tree · edits save with Ctrl S" over the right; unchanged runs folded |
| The arrows in the breadcrumb | | "Change 1 of N", then the next; the cursor moves to each change |
| **Inline** | | One column with removed and added lines; the two-side header hides. The choice holds for every diff in the window |
| A narrow window (under about 700 px for the editor) | | Inline by itself, with no two-side header |
| Click an untracked file | | Compared with empty ("Not in HEAD · compared with empty"), every line added |
| Edit the right side, Ctrl+S | | "Saved"; the file on disk has it; the list's counts follow within a moment |
| **Open file** | | The plain editor, edits kept; the breadcrumb offers **Compare with HEAD** |
| **Compare with HEAD** | | Back to the diff |
| The Files tab | No letters | Changed files carry their letter in the tree; the file opened from Changes is revealed and highlighted |
| A file that isn't changed | | No Compare with HEAD link |
| A deleted file (delete a tracked file, focus the window) | | Letter D; its HEAD text against nothing, read-only, with no Open file |
| A binary changed file | | "A binary file. Ochre compares text only." |
| An agent edits a file and its turn ends | | The list refreshes (the editor module's `editor.changesStale`, with or without the git module) |
| An agent commits the file you're diffing, its turn ends | | The tab drops back to the plain editor (nothing left to compare) |
| Settings, turn the Git module off, restart | | Changes still lists and refreshes; only the Graph link and branch status go |

Checked 2026-11-27 in the headless dev host, against this checkout's own uncommitted work and a scratch file (removed afterwards): the task page's **Changes (15)** matching git's "15 changed", the link opening the Changes tab, the grouped list with letters and counts, a modified file's diff side by side with the HEAD hash, change navigation (1 of 2, 2 of 2), Inline, an untracked file against empty, an edit saved from inside the diff (the count went from +2 to +3 on its own), Open file and Compare with HEAD, the tree's letters, the tree revealing a file opened from Changes, and Ln/Col following the cursor in a diff. 683 tests pass.

Not yet checked: a deleted file (deleting a tracked file was refused in the session; delete one by hand and restore it with `git checkout -- <path>`), a binary change, a narrow window, a real agent's turn refreshing the list, a commit dropping the diff, and the Git module off.
