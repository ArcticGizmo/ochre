# M6 slice 4: diffs in the git graph

The Git view lists a commit's changed files in its details pane, and a file opens as a read-only diff under the graph, which shrinks to a few rows. A worktree's uncommitted row lists its changed files the same way, each against HEAD. It's the git module's own, built on the shared `ui/src/editor/` diff view, so it works with the editor module off. Design: `docs/design/m6-editor/project/GitDiff.dc.html`.

## Setup

`$env:OCHRE_DEV_HEADLESS='1'; $env:OCHRE_DEV_DESKTOP='<a spare virtual desktop guid>'; .\run.cmd`, then **Git** in the title bar on a task whose repo has some history (the dev profile's T-0007 or T-0013 point at this checkout).

## Checks

| Try | Before | After |
|---|---|---|
| Select a commit | Message, author, date, parents | Also **Files (N)** with the commit's total +/-, each file with its letter, name, directory and counts |
| Click a file | | Its diff under the graph: "name · dir · in <hash>, against its parent <hash>"; the graph keeps about six rows |
| A wide window | | Side by side, with "<parent> · before" and "<hash> · after · read-only" over the two sides |
| A narrow window (the diff under about 700 px) | | Inline by itself, without the two-side header; the page never scrolls sideways |
| **Inline** / **Side by side** | | Switches; the choice holds while the view is open |
| The first commit's files | | "against nothing (the first commit)"; every line added |
| A renamed file | | Letter R; the left side reads the old path ("as old/path") |
| A merge commit | | Its files against its first parent |
| A binary file, or one over 5 MB | | Says so instead of a diff |
| Esc, or × | | The diff closes and the graph takes the space back |
| Select another row | | The open diff closes |
| Select a worktree's uncommitted row | A plain list of paths | Clickable files (a new folder stays one plain entry), "Each opens as a diff against HEAD" |
| Click one | | "uncommitted in <worktree>, against HEAD"; HEAD before, the working tree after, read-only |
| An agent's turn ends while a worktree diff is open | | The graph refreshes and the diff reads the file again |
| Settings, turn the Editor module off, restart | | The Git view's file lists and diffs still work |

Checked 2026-11-27 in the headless dev host on this checkout: the slice 3 commit's 18 files with totals, a modified file's diff (inline at that window size, with the page fitting the window after a fix), the uncommitted row's files opening against HEAD, choosing another row closing the diff, and Esc. `GraphApiTests` covers the boundaries: a commit diff only for a path `graph.files` listed for a commit the graph showed (`../`, other case, `.git/config`, unlisted paths and `HEAD` refused), a worktree diff only for a file its status lists and that resolves inside it, and the rename and binary parsing. 686 tests pass.

Not yet checked: side by side in a wide window, the first commit, a rename, a merge, a binary file, a refresh while a worktree diff is open, and the Editor module off.
