# Ochre's sections in a fixed order; a section is a name and markdown

ADR 0021, from the hand checks on 2026-11-30. Use the dev build (`.\run.cmd`) on a task with `../ochre-test` as its repo, with its `.md` open in a text editor (`%APPDATA%\Ochre-dev\tasks`).

| Try | Before | After |
|---|---|---|
| New task (+ beside the search box), the Repos field | A text box, one path per line | The Add a repo picker: type the folder that holds `ochre-test`, folders listed with git checkouts marked, Browse…. Picking one lists it above the box with Remove, and the box is ready for another |
| In New task, type `repo` in the Repos box and press Enter | Only refused when Create was pressed | "not an absolute path: repo" under the box; the text stays |
| In New task, pick a repo, then type its folder again | | The picked one is greyed and marked Added in the list |
| + Add section | Kind (Text, Checklist, Ochre block), Name, Start folded | Name only, with "It goes after your other sections…" |
| Add a section, type `- [ ] one` and `- [ ] two`, Ctrl+S, click a box | Boxes ticked only in a Checklist section | It ticks; only that `[ ]` became `[x]` in the file. No "checklist" chip |
| Put `- [ ] a box` in the description and click it | Not tickable | It ticks |
| A section's ⋯ | Rename…, Edit, Move up, Move down, Start folded, Checklist, Remove… | The same without Checklist |
| The Plan card's ⋯ | Move up, Move down, Start folded | Start folded only |
| In the file, move `# Plan {#plan}` (and its steps) to the very end, after the log; save | The plan moved on the page | The page doesn't change: Description, Plan, Repos, Agents, Terminals, then your sections |
| In the file, move `# Description {#description}` below one of your sections | | Still first |
| In the file, add `# Who's on it {#agents}` above the log | Agents moved there, renamed | Nothing changes: no card, Agents in its place |
| The same heading with a line of text under it | | A read-only "Who's on it" card with that line, after your sections |
| An agent's note (`ochre task note "x"`) on a task with no Notes yet | | A Notes card after your other sections |

Checked by Claude 2026-11-30: `TaskSectionTests` (a heading can't place a block, and nothing changes) with the full suite (750), a UI type-check, and in a headless host on a throwaway profile (`OCHRE_PROFILE=fixedorder`, removed afterwards), captured in `captures/`: a file stored as Scratch, Description, `{#agents}`, Acceptance `{.checklist}`, Log, Plan drew Description, Plan, Repos, Agents, Terminals, Scratch, Acceptance, with no card for the `{#agents}` heading and no "checklist" chip; a box in the description ticked, changing only that line; the Plan's and Description's ⋯ had Start folded only, Scratch's had no Checklist; Add a section asked for a name only; in New task, ochre-test was picked from the list and listed with Remove, `repo` was refused under the box, the picked one showed Added, and Create wrote it to the task's repos. Not checked: anything by hand on a real screen.
