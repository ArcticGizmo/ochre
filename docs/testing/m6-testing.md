# M6 exit run: editor

The milestone's exit criterion (`docs/implementation-plan.md`, M6), walked with real `claude` agents against the throwaway sibling repo `../ochre-test` (a two-app Node monorepo with a `sprig.yaml`), on dev task T-0014. The slices' own checks are in `m6-files-host-testing.md`, `m6-files-testing.md`, `m6-changes-testing.md`, `m6-graph-diffs-testing.md` and `m6-paths-and-picker-testing.md`.

## Setup

1. `$env:OCHRE_DEV_HEADLESS='1'; $env:OCHRE_DEV_DESKTOP='<a spare virtual desktop guid>'; .\run.cmd` (or `.\run.cmd` alone to watch).
2. A task with `ochre-test` as its repo. Start an agent in it with **Accept edits, ask before commands**, and a second agent in **A new worktree for this task…**, kind **Sprig slot**, so the task has two folders.

## Checks

| Step | Try | Expect |
|---|---|---|
| 1 | Files, open `docs/notes.md` from the tree, edit it, Ctrl+S | "Saved"; the edit is on disk |
| 2 | With the tab clean, ask the agent to change that file | The tab reloads by itself, keeping the cursor |
| 3 | Make an unsaved edit, ask the agent to change the file again | A bar: changed on disk, probably by <agent>, with Compare, "Reload, discard mine" and "Keep mine…" |
| 4 | Compare; then Reload | Disk against yours; then the agent's version, the bar gone |
| 5 | Again, but Keep mine… and Save mine | A confirm naming the agent; then yours is on disk |
| 6 | The slot agent edits `api/greeting.js` | Changes lists both folders (the repo with its branch, the slot as "worktree"), each file with letter and counts |
| 7 | Open the slot's file from Changes, edit it, save from the diff | A diff against HEAD; the save lands in the slot's folder |
| 8 | Ask the agent to commit; allow the command | In the Git view (the task's Graph link) the commit lists its file; it opens as a diff against its parent |
| 9 | In the agent's thread, click the file in an Edit card | Files opens it at the line the edit made |
| 10 | Ctrl+P, type part of a name the two folders share | Both, each tagged with its folder; Enter opens one |
| 11 | Open `README.md` | Rendered beside its source |
| 12 | **By hand:** close the window (its X) with an unsaved file | Asks first |
| 13 | Settings, Editor off, restart | No Files view or links; tool-card paths plain; Ctrl+P does nothing; the task, its agents and the Git view's commit and worktree diffs still work, with no Open in Files |

## Walked 2026-11-27

Headless, with two real agents (`builder` in the repo, `spanish` in sprig slot 1, `ochre-test--1`). Every step passed except 12, which needs a person.

- Steps 1 to 5 passed. Step 3 first showed the bar without "probably by builder": the guess read agents' status through the Files view, which wasn't on screen while the agent worked. Fixed in this run: the editor's store follows `sessions.update` itself. After the fix the bar named the builder, and Keep mine's confirm did too.
- Step 6: Changes (2) with `ochre-test` (main · 1, notes.md +3 −1) and `ochre-test--1` (worktree · 1, greeting.js +1). After the builder's commit, notes.md left the list by itself (Changes (1)).
- Step 7: the slot file saved from its diff (now +2 in the slot's `git diff`).
- Step 8: the builder's `git commit` was allowed from its thread's prompt; commit `f8194ce` listed notes.md +3 −1 and opened against `eb5abae`. The agent noticed the file held my Keep mine edit and said so.
- Step 9: the "wide-awake cat" Edit card opened notes.md at line 15, where that text is. **Diff** on an Edit card for the now-committed file opened it plainly, with no error.
- Step 10: "greet" found greeting.js in both folders ("20 files in 2 folders").
- Step 13: with the editor off, the title bar had no Files, folders showed only Graph, the thread's 4 file paths were plain with no "outside" note, Ctrl+P was swallowed with no dialog, and the Git view opened the commit's diff and the slot's uncommitted diff (no Open in Files). The editor was turned back on afterwards.

## Still for the user by hand

- Step 12, and the tray's Quit, with an unsaved file (`m6-files-testing.md`).
- From the slices: a deleted file's diff; side by side in a wide window; the first commit, a rename, a merge and a binary file in the Git view; a Read card's line; Ctrl+P in a focused terminal.
- The headless tray icon (`dev-headless-tray-testing.md`).

`../ochre-test` is left as the run ended: `main` has the builder's commit, and slot 1 (branch `t-0014-spanish`) has uncommitted changes to `api/greeting.js`.
