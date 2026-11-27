# 0018: Choosing a repo lists folder names, and can use the OS folder picker

- Status: accepted
- Date: 2026-11-27
- Narrows: ADR 0015 (file access only inside a task's folders)

## Context

A task's Repos card took a repo as a bare absolute path typed into a text box. The user asked for a first-class way to choose one: completion as you type, and a way to browse. Completing a path means telling the page which folders exist outside any task's folders, which ADR 0015 kept from the renderer: the page is untrusted (`docs/security.md`) and shows markdown agents write.

Three ways were offered (2026-11-27): completion plus Browse…, only the repos on other tasks plus Browse…, or an in-app folder explorer. The user chose completion plus Browse….

## Decision

**`folders.complete` lists folder names under a typed absolute path.** Given `C:\git\` it returns the folders in `C:\git`; given `C:\git\oc` the ones whose names start with `oc`, in any case. Each comes with its full path and whether it holds a `.git` folder or file. It never returns a file, never reads one, and lists nothing under a relative path; text that isn't under a folder yet gets the drives and the home folder that start with it. Hidden and system folders are left out until their name is typed, wildcards match nothing, and the scan runs off the bridge's thread, so a slow drive can't hold it up. It's `FolderCompletion` in Core, with tests.

**`folders.pick` shows the OS folder picker** over the window that asked (`IShellWindow.PickFolderAsync`; the Windows shell uses `FolderBrowserDialog`). It returns the chosen folder, or nothing when cancelled. A headless dev run never shows it.

**The page suggests the repos on the user's other tasks first.** It already has them (`tasks.list`), so no new call is needed.

**Nothing is added until the user picks.** Adding still goes through `tasks.update`, which checks the path as before.

**The picker is a dialog** ("Add a repo"), opened from a + at the top right of the Repos card, as creates are (`docs/ux-conventions.md`). A refusal shows under the path box, which keeps its text and focus.

## Consequences

- The renderer can learn the names of folders anywhere on the machine, one folder at a time. It still can't read a file, see a file's name, or list a folder without asking for that exact path. ADR 0015's rule for files is unchanged.
- The New task dialog's Repos box is still plain text; it can use the same picker later.
