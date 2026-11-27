# 0017: The description leads the task; sections are cards; the log opens from the menu

- Status: accepted
- Date: 2026-11-27
- Amends: ADR 0016

## Context

The first look at ADR 0016's task page (2026-11-27) gave four notes from the user:

- Sections could be added anywhere through a "Place it" list. Adding should only go after everything else.
- Sections ran together on the page; they should read as cards.
- Removing Ochre's own sections from the page (a block's "Return to default place", the plan's and log's turned-off Remove) isn't useful.
- The default Notes section should be a Description, first under the title, and the log should move into the task's ⋯ menu.

## Decision

**A `{#description}` marker makes a section the description.** It's text the user owns, edited like a free section, and always drawn first under the title wherever it sits in the file. A file without the marker finds it by the name Description (any case), as the plan and the log are found by name. A second `{#description}` is shown as text with the usual warning. The name is reserved like Plan and Log, and renaming a description found by name gives it the marker (see the update below: it can't be renamed now). The host refuses to remove it.

New tasks are written as `## Description {#description}`, `## Plan {#plan}` and `## Log {#log}`. The New task dialog's description fills the Description section. A task without one shows an empty Description card; saving it writes `## Description {#description}` at the top of the file. Existing files aren't rewritten: their `## Notes` stays an ordinary section.

**Agents' notes still go to a section called Notes.** `ochre task note` appends to `## Notes`, creating it before the log when there is none, so the user's description isn't mixed with what agents report. `ochre task show` prints the description after the title.

**The page draws each section as a card.** Ochre's blocks that the file doesn't place now follow the plan, rather than sitting just before the log, so the user's own sections come after them.

**The log opens from the task's ⋯ menu,** in a dialog, newest first, with its count beside the item. It isn't drawn on the page. In the file it stays where it is and is written as before.

**New sections go after everything else on the page.** The Add a section dialog has no position: a section goes after the last one drawn, and Move up puts it anywhere else.

**The UI removes only the user's own sections.** The description, the plan, the log and placed blocks have no remove in their menus. The host's `tasks.removeSection` still takes a placed block's heading out (a file edited by hand can still be fixed through it), and still refuses the plan, the log and the description.

## Consequences

- `TaskSectionKind` and the bridge's section kind gain `Description`; `CreateTaskRequest.Notes` becomes `Description` (ADR 0009: types regenerated).
- Move up and Move down step past only the sections drawn among the others, so they never swap with the log or the pinned description in a way the page can't show. In a hand-edited file where the log sits between two sections, a move can still swap with it and look like nothing happened.
- A placed block can't be returned to its default place from the UI any more; deleting its heading in the file does that.
- `docs/task-model.md`'s file format shows the description.

## Update, 2026-11-27

After a second look, the description is edited by clicking its text (no Edit button), shows no marker chip, and can't be renamed: the host refuses it. A file that calls it Description by name keeps that name; one with `{#description}` on another heading keeps that heading's name too. (ADR 0020 later made a single `#` the only section start, so the shift below became one level.)

The plan follows the description (hand checks, 2026-11-27): it has no Rename in its menu and no "plan" chip, and the host refuses to rename it. It's on every task, so a fixed name reads the same everywhere and the chip says nothing. A plan already given another name in the file (`## Steps {#plan}`) keeps it, and `ochre task show` still calls it "Steps (the plan)".

While the description is being edited, its headings show two levels up: the file's `###` is typed and shown as `#`, `####` as `##`, and they go back down on save (code blocks are left alone). A heading is quick to type, and a `#` in the description can never start a new section. The toolbar's heading buttons say H1 and H2 there. Other sections are edited at the file's own levels.
