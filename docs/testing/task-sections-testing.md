# Task sections and markers

ADR 0016: a task's body is an ordered list of sections, with reserved `{#…}` markers for the plan, the log and live blocks. ADR 0017 adds the description and moves the log into the task's ⋯ menu (the last section below). This doc grows a slice at a time; the plan is in `docs/implementation-plan.md`, "Task sections".

## Slice 1: sections in Core

Nothing on the page changes yet. What changes is what the file holds, what notes accept, and what agents see.

Use the dev build (`.\run.cmd`, or `.\run.cmd -Headless` to drive it with `cli dev eval`) and a task on `../ochre-test`. Task files are in `%APPDATA%\Ochre-dev\tasks`.

| Try | Before | After |
|---|---|---|
| Create a task, open its `.md` | `## Plan`, `## Notes`, `## Log` | `## Plan {#plan}`, `## Notes`, `## Log {#log}` |
| Edit the notes to `## Something`, Save | Saved as `\## Something`; the editor showed `\##` and the page a literal "##" | Refused: "A line starting with # or ## would start a new section. Inside a section, headings start at ###." Nothing is saved (slice 2 shows this under the editor) |
| Notes with `### Something` | Escaped like any `#` line | Saved as typed; shows as a heading |
| A description starting with `# ` in New task | Saved escaped | The dialog shows the same refusal; no task is made |
| In the file, rename `## Plan` to `## Steps {#plan}`, then tick a step on the page | The plan disappeared (found by name only) | The steps still show and tick |
| Add `## Risks` with a line of text to the file by hand, then ask an agent to run `ochre task show` | Risks wasn't shown to agents | "Risks:" and its text, after the plan, with every other free section by name |
| Ask an agent: `ochre task note "## Done"` | Appended as `\## Done` | Refused with the same reason; the agent says so |
| An old task file (plain `## Plan`, `## Log`) | | Opens, ticks and logs as before; no markers are added to it |

## Slice 2: the page from the sections

Write this into a task file by hand (or paste it under an existing task's frontmatter), then open the task:

```markdown
Picked up from the standup thread.

## Context
After signing in from a deep link, users land on home.

### Repro
- Open `/reports/42` signed out

## Steps {#plan}
- [x] Reproduce {#p1}
- [ ] Keep the return URL {#p2}

## Acceptance criteria {.checklist}
- [x] Deep links survive sign-in
- [ ] An external returnUrl goes to home

## Agents {#agents}

## Research {.collapsed}
The redirect is decided in two places.

## Old plan {#plan}
- [ ] Try a cookie

## Log {#log}
```

| Try | Before | After |
|---|---|---|
| Open the task | Plan, Notes, Repos, Agents, Terminals, Links and Log in a fixed order; the other sections invisible | Every section in file order: the untitled line at the top, Context, Steps, Acceptance criteria, Agents, Research, Old plan; then Repos and Terminals (no marker, so their default place) and Log |
| Look at Context's "Repro" | Styled like a section title (small capitals) | A normal heading inside Context |
| Look at Acceptance criteria | | A "checklist" chip; ☑ for the ticked line, ☐ for the open one |
| Steps and Agents | | "plan" and "agents" chips; the steps tick as before; Start agent works |
| Research | | Folded, with ▸ and a "folded" chip; the arrow opens it |
| Old plan | | A yellow line: a second `{#plan}` marker shows as text |
| Edit on Context, type a line `## Risks`, Save | | Stays open with your text and the reason under it |
| Change it to `### Risks`, Save (or Ctrl+S) | | Saved; in the file, only Context's lines, `updated` and one log line changed |
| Edit the untitled line at the top | | Edit sits under it; saving changes only that line |
| Settings: Sprig on, a task in a sprig slot, add `## Running {#apps}` under the plan | Apps always below Terminals | Apps shows as "Running" under the plan |
| A task with no plan section | Plan always shown | An empty Plan at the top; adding a step writes `## Plan {#plan}` there |

Checked by Claude 2026-11-27 in a headless host on a throwaway profile (`OCHRE_PROFILE=sectest`) with the file above: the layout, the chips, the fold, the duplicate warning, a `##` refused with the draft kept, and a `###` save that changed only Context's lines (diffed). Not checked: sprig placement (no slot in the throwaway profile) and every row on a real screen.

## Slice 3: editing in place

| Try | Before | After |
|---|---|---|
| Edit on a section | A plain textarea | An editor with a toolbar (H3, H4, B, I, code, Link, List, Checklist) and the text drawn rendered: bullets as •, `[x]` as ☑, bold as bold, headings large |
| Move the cursor onto a line | | That line shows its markdown as typed (`- `, `**`, `###`); the others stay rendered |
| Select lines, press List, then List again | | `- ` added to each, then taken off |
| Ctrl+B with a word selected; Ctrl+Z | | Wrapped in `**`; undone |
| Type a line `## Risks` with text under it | Saving refused it | A bar: "A # or ## line starts a new section", with Split into a new section, “Risks” and Make it a ### heading; Save is off |
| Split | | Risks appears as its own section after this one, with the text that was under it; in the file, only those lines and the log changed |
| Type `## Risks` again, Make it a ### heading, then Ctrl+Z | | It becomes `### Risks`; undo brings `##` and the bar back |
| Edit a section, change it in the file in a text editor, then Save | Saved over the other change | "This section changed while you were editing it…" with Save mine over it and Discard mine; the file still has the other change until you choose |
| Esc while editing | | Closes without saving |
| Light theme (☀ in the title bar) | | The editor follows it |

Checked by Claude 2026-11-27 in a headless host on the throwaway profile: the rendered lines and the raw cursor line (captured), the split bar, a split that added Risks after Open questions with only those lines changed (diffed), a conflict refused with the file untouched, and Save mine over it. Not checked: the toolbar buttons and keys by hand, the light theme, and anything on a real screen.

## Slice 4: managing sections

| Try | Before | After |
|---|---|---|
| + Add section (under the last section) | | A dialog: Kind (Text, Checklist, Ochre block), Name, Place it (At the top, After each section, Just before the log), Start folded |
| Text, name "Decisions", after Context, Add | | Decisions appears after Context and opens in the editor |
| Ochre block | | Plan, Repos, Agents, Terminals, Links (and Apps with sprig on), Log; the ones already on the page are off, with where they are; the name fills in |
| Repos after the plan, Add | Repos always below Notes | Repos moves there with a "repos" chip; the file gains `## Repos {#repos}` |
| ⋯ on a text section | | Rename…, Edit, Move up, Move down, Start folded, Checklist, Remove… |
| Move up, Move down | | The section swaps with its neighbour; only those lines move in the file |
| Start folded; Checklist | | A ▸ toggle and "folded" chip; a "checklist" chip and clickable boxes |
| Click a ☐ in a checklist section | | It becomes ☑; in the file, only that `[ ]` became `[x]` |
| Rename… to a name another section has; then to a new one | | The box stays with "There's already a section called…"; then the heading changes, its markers kept |
| ⋯ on the plan | | Remove is off, with why on hover; Rename keeps `{#plan}` |
| ⋯ on a placed block, Return to default place | | Its heading leaves the file; the block shows in its usual place, with no chip or menu |
| Remove… on a text section | | "Remove “Research”?" naming how many lines go; Remove section deletes only that section |
| A second `{#plan}` | | Its warning has Remove this marker; afterwards it's an ordinary text section |
| Text above the first heading | | Edit and Give it a name… under it; naming it writes a `##` heading above it |

Checked by Claude 2026-11-27 in a headless host on the throwaway profile, each change diffed in the file (one section's lines and a log line each): adding a text section (it opened in the editor) and placing Repos after the plan; ticking a box; Move up; Start folded; a taken name refused with nothing written, then a rename; the plan's Remove turned off; Return to default place; Remove… through its confirmation; Remove this marker. The menu and dialog were captured. Not checked: Move down, the Checklist toggle, Give it a name…, Apps with sprig, and anything on a real screen.

## Exit run (slice 5)

Walked 2026-11-27 by Claude in a headless host on a throwaway profile (`OCHRE_PROFILE=sectest`), with a real agent in `../ochre-test`:

| Step | Result |
|---|---|
| New task through the dialog, two steps added | `## Plan {#plan}`, `## Notes` (the description) and `## Log {#log}` |
| Rename the plan to Steps; add Context (text) and Acceptance (checklist) with text; place Agents under the plan; fold Context; move Acceptance up, all from the UI | After each, the file differed only in that heading or that section's lines (plus `updated` and a log line) |
| Type `## Risks` in Context (folded) and Split | Risks became its own section after Context. Found and fixed on the way: Edit on a folded section opened the editor out of sight; editing now unfolds it |
| By hand: `## Scratch` and a second `## Old plan {#plan}` | Both show; the second plan carries the warning and Remove this marker |
| A real agent: `task show`, tick the first step, add a note | It ticked p1 in Steps and its note landed in Notes, logged under its session. Found and fixed: `task show` called the plan "Plan" whatever its name; it now says "Steps (the plan)" |
| A file from before markers (plain `## Plan`, `## Notes`, `## Log`) | Opens in the usual layout; ticking a step changed only that line; no markers added |

Waiting for a person: everything on a real screen, the light theme, a real mouse on the menus and checkboxes, and the rows each slice above lists as not checked.

## After the first look: description, cards and the log in the menu (ADR 0017)

| Try | Before | After |
|---|---|---|
| Create a task with a description, open its `.md` | `## Plan {#plan}`, `## Notes` (the description), `## Log {#log}` | `## Description {#description}` (the description), `## Plan {#plan}`, `## Log {#log}` |
| Open it | Sections ran together, separated only by spacing | Each section is a card. Description first, then Plan, then Repos, Agents, Terminals (unplaced blocks follow the plan), then your own sections |
| ⋯ at the top right of the task | Delete task… only; the log was a folded section at the bottom | Log with its count, then Delete task…; Log opens a dialog, newest first, with Close |
| + Add section | A Place it list (At the top, After each section, Just before the log) | No position: "It goes at the end of the page". The new section is the last card and opens in the editor |
| ⋯ on the last section | | Move down is off |
| ⋯ on the description | | Rename…, Edit, Start folded; no Move or Remove |
| ⋯ on the plan | Remove (the plan stays), turned off | No Remove |
| ⋯ on a placed block (e.g. `## Repos {#repos}`) | Return to default place | No Remove; delete its heading in the file to return it |
| An old task with `## Plan`, `## Notes`, `## Log` | Notes under the plan | An empty Description card at the top; Notes stays as its own section. Edit the description and save: `## Description {#description}` is written at the top and nothing else moves |
| A section called `## Description` with no marker | A free section | It's the description; renaming it adds `{#description}` |
| Rename any section to "Description" | | Refused: the name is the task's own |
| Ask an agent for `ochre task show`, then `ochre task note "x"` | Notes held the description and the agent's notes | `show` prints "Description:" after the title; the note goes to `## Notes`, made before the log |

Checked by Claude 2026-11-27 in a headless host on a throwaway profile (`OCHRE_PROFILE=cards`), captured: a task made through `tasks.create` wrote the new template; the cards; the ⋯ menu with Log (4) and the log dialog; Add section with no position, landing after Research as the last card, opened in the editor, with only that section and a log line added to the file; Move down off on the last section; the description's and the plan's menus with no Remove; an old-shape file showing an empty Description card, then a description saved from the editor written at the top with every other line unchanged. Tests cover finding the description by marker or name, a second marker, the reserved name, refusing removal, and where a new one goes. Not checked: an agent's `task show` and `task note`, the light theme, and anything on a real screen.

## Checks from slice 1

Checked by Claude 2026-11-27: the 45 cases in `TaskSectionTests` (round trips in LF and CRLF, one section changing at a time, refusals changing nothing, moves and removes) and the full suite (731 passing). In a headless dev host, New task with the description `# A heading that would start a section` showed the refusal in the dialog and wrote no task file. The other rows are for a person: the page doesn't show sections yet, so most of what slice 1 adds is only visible in the file.
