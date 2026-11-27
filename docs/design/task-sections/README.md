# Design: task sections and markers (ADR 0016)

Agreed 2026-11-27, before the UI was changed (`docs/ux-conventions.md`, Process), with its four open choices as drawn (below). Published as a private design canvas at https://claude.ai/artifact/QHStqrXKccXCo8C2KZiWax; this folder is its local copy. Ochre's own colours, as in `docs/design/m6-editor/`.

Updated 2026-11-27 for ADR 0017 (the first look's feedback): Main, File, AddSection and Manage redrawn; Edit and Edges unchanged.

Artboards in `project/`:

- `Main.dc.html`: a task page built from its file's sections, each drawn as a card. The `{#description}` section pinned first; the plan renamed "Steps" and kept by `{#plan}`; Repos and Terminals unplaced, straight after the plan; a `{.checklist}` section; Agents placed by an empty `{#agents}` heading; a folded `{.collapsed}` section; a free section; + Add section, which adds after everything else. No Log card: the log opens from the task's ⋯ menu.
- `File.dc.html`: the markdown file behind that page with its markers highlighted, a file from before markers that opens unchanged (with an empty Description card until one is written), and the table of markers.
- `Edit.dc.html`: a free section in CodeMirror live preview. The toolbar offers H3 and H4 only; typing `##` at the start of a line asks to split into a new section or demote to `###`. Save and Cancel, Ctrl+S and Esc.
- `AddSection.dc.html`: the Add a section dialog. Kind (Text, Checklist, Ochre block), the blocks that can still be placed, a name and Start folded; no position.
- `Manage.dc.html`: the ⋯ menu for a free section (the only one with Remove…), the plan and the description; rename in place; the Remove confirmation; the task's ⋯ menu with Log and the log dialog.
- `Edges.dc.html`: hand-edited files: a second plan marker, a marker for a module that's off, text before the first heading, a `#` heading in a body, and a task with no plan.

They render only inside the canvas, which supplies `support.js`. Sample tasks, agents and text are made up.

Open choices, as drawn:

- Marker chips (plan, checklist, folded, agents) show beside every marked heading. They could show on hover only.
- Sections move with Move up and Move down in the ⋯ menu; drag handles could come later.
- A removed section's text is gone, with only the removal in the log. Removed sections could go to a trash like deleted tasks.
- Splitting on `##` places the new section right after the one being edited.
