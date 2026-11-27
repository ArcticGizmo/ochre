# Tasks: fixes from the hand checks

From the Tasks section of the hand checklist (2026-11-27): a broken task file gave no sign, a step typed into the file couldn't be ticked, the Park button repeated the state menu, and a bad repo path was reported at the top of the page and lost what was typed. Use the dev build on a task with `../ochre-test` as its repo; task files are in `%APPDATA%\Ochre-dev\tasks`.

| Try | Before | After |
|---|---|---|
| With a task open, delete the closing `---` of its frontmatter in an editor and save | Nothing on the page; only the log knew. Ticking a step then gave a banner at the top | Within a second a red-edged bar on the task: "This task's file can't be read (unterminated frontmatter). What's shown is the last version that could be, and changes are refused until the file is fixed in an editor." |
| Tick a step while it's broken | | The "can't be read" banner; the file is left as you broke it |
| Put the `---` back and save | | The bar goes; ticking works again |
| In an editor, add `- typed by hand` under the plan's other steps, save, then tick it in Ochre | "no such plan item" | It ticks. The file now has `- [x] typed by hand {#pN}`, the next free id, and the log says "checked pN" |
| Hover the hand-typed step (before ticking it) and add a sub-step with + | "no such plan item" | The sub-step goes under it, and both get ids |
| Look at the task header on an active, a backlog and a parked task | Park beside the state menu, doing what the menu's Parked… does | No Park button. Park from the state menu (Parked…), which opens the same dialog. A parked task still has Resume |
| The Repos card | A path box under the repos | A + at the card's top right; the box is gone |
| + on the Repos card | | An "Add a repo" dialog with the path box focused, Browse…, and a list: "On your other tasks", then your drives and home folder to start from |
| Type the folder that holds `ochre-test`, then `\` | | Its folders, git checkouts marked "git" with Add, others with Open › |
| Type `repo` (a relative path) and press Enter | Error banner at the top of the page, the box emptied | Under the box: "not an absolute path: repo"; the text stays, the box keeps focus, the dialog stays open |
| Pick a git folder from the list (click, or ↓ and Enter, or Add repo) | | The dialog closes and the repo is listed on the card |
| + again and choose a repo the task already has (type its path) | | "This task already has that repo." under the box |
| Browse…, choose a folder | | It's added and the dialog closes |

Checked by Claude 2026-11-27 in a headless host on a throwaway profile (`OCHRE_PROFILE=cards`), driven with `cli dev eval` and captured: the bar appearing when the frontmatter was broken and going when it was fixed; ticking a hand-typed step (it became `{#p2}`, logged "checked p2"); no Park button on an active task; Add a repo refusing `repo` under the box with the text and focus kept, then adding `ochre-test` from the list. `TaskStoreTests` covers the broken file being reported, kept and cleared. Not checked: the sub-step under a hand-typed step, Browse… (the folder picker isn't shown in a headless run), and anything on a real screen.

## Second round (2026-11-27)

| Try | Before | After |
|---|---|---|
| + on the Repos card of a task that has ochre-test; type the folder that holds it, then `\` | The task's own repo was missing from the list, so it looked unfindable | ochre-test is listed, greyed, with "Added" where Add would be |
| Click the Added row (or ↓ to it and Enter) | | "This task already has that repo." under the box; nothing is added and the dialog stays open |
| The Plan card's ⋯ | Rename…, Move up, Move down, Start folded; a "plan" chip beside the heading | Move up, Move down, Start folded; no chip |
| A file whose plan is `## Steps {#plan}` | | The card is still called Steps, with no Rename; ticking works |

Checked by Claude 2026-11-27: `TaskSectionTests` (the plan refuses a rename in a marked and an old file, and nothing changes; another section and a placed block still rename) and a UI type-check. Not checked in the window: the dev host was in use for the hand checks, so restart it with `.\run.cmd` to pick these up.

## A file broken before Ochre starts (ADR 0019)

| Try | Before | After |
|---|---|---|
| Quit Ochre. Delete the closing `---` of a task's frontmatter, save, start Ochre | The task was missing from the list; only the log knew | It's listed with its title and state and a red "can't be read" tag (the reason on hover), and a reddish border |
| Click it | | The title and id, and a bar: the reason, "Nothing of it can be shown until it's fixed", the file's path, and Open in Files |
| Open in Files | | The Files view on that task with `T-00NN.md` open in a tab (not in the tree), its text as it is on disk |
| Put the `---` back in the tab and press Ctrl+S | | "Saved". Within a second the tag and the bar go, and the task page shows the task again |
| With the editor module off (Settings), open the broken task | | The same bar with the path, and no Open in Files |
| Break a task that's open, then Open in Files on its bar | | The same tab; the page behind keeps the last good version until it's fixed |

Checked by Claude 2026-11-27 in the same headless host: a file broken before start listed as unreadable with its title and state; its page with the reason, the path and Open in Files (captured); Open in Files opened `T-0002.md` in a tab (captured); a save through the editor's bridge calls (Monaco can't be typed into from a script) mended it and the list and page recovered; reading another task's file the same way was refused. `EditorApiTests` and `TaskStoreTests` cover the file rules and the unreadable list. Not checked: typing and Ctrl+S in the tab by hand, the editor module off, and the title's alignment after its last CSS change (not re-captured).
