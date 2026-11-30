# Task sections and markers

ADR 0016: a task's body is an ordered list of sections, with reserved `{#…}` markers for the plan, the log and live blocks. ADR 0017 adds the description and moves the log into the task's ⋯ menu (the last section below). This doc grows a slice at a time; the plan is in `docs/implementation-plan.md`, "Task sections". ADR 0020 then made a single `#` the only section start, with `##` and deeper as headings inside a section: the hand run below follows it, and the slice tables further down keep the `##` sections of their time. ADR 0021 then fixed the order of Ochre's sections (description, plan, blocks, then yours), made Add a section ask only for a name, made every section's boxes tick, and stopped headings placing blocks; the hand run follows that too.

## Hand run: three real tasks on ochre-test

The three jobs in `../ochre-test/docs/todo.txt`, done for real, in order: each one leaves a change in the repo you can run, so you can see the work move as well as the page. Every check from ADR 0016 and ADR 0017 that needs a person is in here somewhere. The slice tables further down are the record of what each slice changed.

**Before you start**

- `git -C ..\ochre-test status` should be clean. If an earlier run left changes: `git -C ..\ochre-test checkout -- .` then `git -C ..\ochre-test clean -fd` (it's a throwaway repo).
- Start the dev build with `.\run.cmd` (on screen this time). To keep these tasks out of your usual dev list, set `$env:OCHRE_PROFILE='handrun'` first; task files are then in `%APPDATA%\Ochre-handrun\tasks`, otherwise `%APPDATA%\Ochre-dev\tasks`.
- Keep the task's `.md` open in a text editor beside Ochre; most steps say what the file should show.

### Task A: Add Spanish to the greetings

The editing checks: sections, splitting, renaming, folding and the description. Nothing here needs an agent; the agent's run is Task A2, on a task of its own.

| # | Do | You should see |
|---|---|---|
| A0 | (Before A1, on any task) + at the top right of the Repos card. Type the folder that holds `ochre-test` followed by `\`, then `och` | An "Add a repo" dialog with a list under the box: folders in that folder, git checkouts marked "git" with Add, others with Open ›. Typing `och` narrows it to the `ochre…` folders. ↓ and Enter add the highlighted one and close the dialog; Tab goes into a folder instead. Browse… opens the Windows folder picker, and choosing a folder adds it. On a second task, the empty box lists "On your other tasks" first, then your drives and home folder. Remove what you added before going on |
| A1 | **+** (New task). Title: `Add Spanish to the greetings`. Description: `` `GET /greeting?lang=es` should answer in Spanish. Today it falls back to English. ``. Repos: the same picker as Add a repo (type the folder that holds `ochre-test`, pick it; it's listed above the box with Remove). Create | The task opens. Cards, top to bottom: **Description** (your text, with `GET /greeting?lang=es` drawn in code style because it's in backticks; no chip and no Edit button beside its heading), **Plan** (empty, "Add a step"), **Repos**, **Agents**, **Terminals**. No Notes card, no Log card |
| A2 | Look at the file | `# Description {#description}` with your text, `# Plan {#plan}`, `# Log {#log}`. No `# Notes` |
| A3 | In Add a step, type each and press Enter: `Add es: 'Hola' to greetings in api/greeting.js`, then `Check /greeting?name=Ana&lang=es answers "Hola, Ana!"`, then `Mention Spanish in docs/notes.md` | Three unticked steps. The sidebar row says `0/3` and "Next: Add es: 'Hola'…" |
| A4 | **+ Add section** at the bottom | The dialog asks only for a Name, with "It goes after your other sections…". No kinds, no list of places, no Start folded |
| A5 | Name `Acceptance`, Add section | An Acceptance card appears last, under Terminals, open in the editor |
| A6 | Type the three lines below, then Ctrl+S: <br>`- [ ] lang=es answers "Hola, …!"` <br>`- [ ] An unknown lang still answers in English` <br>`- [ ] No other language changed` | Three ☐ boxes, and no chip. In the file: `# Acceptance` and the three lines, just above `# Log {#log}` |
| A7 | **+ Add section**, Name `Research`, Add. Type: <br>``Greetings live in a map in `api/greeting.js`; `greet()` falls back to `greetings.en` for an unknown `lang`.`` <br>`## Open question` <br>`- Should es-MX fall back to es? Out of scope for now.` <br>Ctrl+S. Then Research ⋯ → Start folded | Research is the last card. Once Start folded is ticked it folds to its heading with ▸ and a "folded" chip; ▸ opens it, and "Open question" is a normal heading inside the card |
| A8 | Research ⋯ | Rename…, Edit, Move up, Move down (off: it's last), Start folded (ticked), Remove…. No Checklist |
| A9 | Research ⋯ → Move up | Research swaps with Acceptance. In the file only those two sections swapped |
| A10 | Edit Research. On a new line at the end type `# Risks`, and under it `Two agents editing greeting.js at once.` (a `## Risks` line would just be a heading inside Research) | A bar: "A # line starts a new section", with **Split into a new section, "Risks"** and **Make it a ## heading**. Save is off |
| A11 | Split into a new section, "Risks" | A Risks card straight after Research with that one line |
| A12 | Rename… on Risks, type `Description`, Enter | The box stays open with: "Description" is the name of the task's own description; pick another. Esc |
| A13 | Description ⋯, then Plan ⋯ | Both: Start folded only (no Rename, Move up, Move down or Remove), and no chip beside either heading |
| A13b | Hover the description's text, then click it. Add `Spanish is "es".` on a new line, Ctrl+S. Click it again and press Esc | The text gets a light background on hover and the cursor becomes a text cursor. The click opens it in the editor in place; Ctrl+S saves and shows it rendered again. Esc closes without changing anything |
| A13c | Click the description again. Add a line `## Languages` and under it `### Spanish`, Ctrl+S. Click it again, add a line `# Out of scope` and under it `es-MX and other regional variants.`; Split | The toolbar's heading buttons read H2 and H3. No bar for `##` or `###`; saved as typed and drawn as headings in the card. The `#` line brings the "A # line starts a new section" bar, as in any section (ADR 0022); Split puts an Out of scope card first among your own sections, and `# Out of scope` straight after the description in the file |
| A21 | Risks ⋯ → Remove… → Remove section | The confirmation names "(1 line)". Risks goes; nothing else in the file changes but a log line |
| A22 | State → Done…, Mark done | The task leaves the open list. A is finished |

### Task A2: an agent adds Spanish

A fresh task, made from scratch with exactly this text, so what the agent sees doesn't depend on how Task A's editing went. By the end, an agent has added Spanish and you've checked it.

| # | Do | You should see |
|---|---|---|
| A2a | Reset ochre-test (`git -C ..\ochre-test switch main`, `git -C ..\ochre-test checkout -- .`, `git -C ..\ochre-test clean -fd`). **+** (New task). Title: `Spanish greeting, done by an agent`. Description: `` `GET /greeting?lang=es` should answer in Spanish. Today it falls back to English. ``. Repos: your `ochre-test` path. Create | The task opens with Description, Plan, Repos (ochre-test), Agents, Terminals |
| A2b | In Add a step, paste each and press Enter: `Add es: 'Hola' to greetings in api/greeting.js`, then `Check /greeting?name=Ana&lang=es answers "Hola, Ana!"`, then `Mention Spanish in docs/notes.md` | Three unticked steps; the sidebar row says `0/3` |
| A2c | **+ Add section**, Name `Acceptance`, Add. Paste the three lines, Ctrl+S: <br>`- [ ] lang=es answers "Hola, …!"` <br>`- [ ] An unknown lang still answers in English` <br>`- [ ] No other language changed` | An Acceptance card last, with three ☐ boxes |
| A14 | Agents → **Start agent**. Folder: ochre-test. Permissions: Accept edits, ask before commands. First message: `Do the plan on this task. Tick each step with ochre task check as you finish it, and when you're done add one note with ochre task note saying what you changed.` Start | The thread opens. The agent runs `task show` (its output starts with the title, then "Description:" and your text), edits `api/greeting.js` and `docs/notes.md`, and ticks p1 to p3 |
| A15 | Back to the task while it works | Steps tick one at a time with an "agent" tag; the sidebar goes `1/3`, `2/3`, `3/3`. When it adds its note, a **Notes** card appears last with the "agent" tag. A bar: "Agents changed 3 plan items and the notes since you last looked." |
| A16 | Check the work: `git -C ..\ochre-test diff` and `node -e "console.log(require('../ochre-test/api/greeting').greet('Ana','es'))"` | `es: 'Hola',` in the map, a line about Spanish in `docs/notes.md`, and `Hola, Ana!`. Try `greet('Ana','xx')` too: `Hello, Ana!` |
| A17 | Tick the three Acceptance boxes you've just checked | Each becomes ☑. In the file, only that `[ ]` became `[x]` each time |
| A18 | Mark reviewed | The bar and the "agent" tags go |
| A19 | Task ⋯ (top right) | **Log** with a count, a line, then Delete task… |
| A20 | Log | A dialog, newest first: the agent's `session … checked p3` and `added a note` lines, your `ticked item … in Acceptance`, `added section Acceptance`, `reviewed agent changes`. Close |
| A2d | State → Done…, Mark done | The task leaves the open list. Leave ochre-test as it is: Task B's page needs the Spanish greeting |

### Task B: Show the language on the page

The page at `web/` shows a greeting but never says which language it asked for. This one checks that Ochre's own sections keep their order whatever the file does.

| # | Do | You should see |
|---|---|---|
| B1 | New task. Title: `Show the language on the page`. Description: `web/index.html always asks for the default language. Add a picker for en, fr, de and es, and show the language next to the greeting.` Repos: your `ochre-test` path. Add a section `Scratch` with a line of text | Description, Plan, Repos, Agents, Terminals, Scratch |
| B2 | In the text editor, cut the `# Plan {#plan}` heading (and anything under it) and paste it at the very end of the file, after the log; save | The page doesn't change: the plan still shows straight after the description |
| B3 | In the text editor, move `# Description {#description}` and its text below `# Scratch`; save | Still Description, Plan, Repos, Agents, Terminals, Scratch |
| B4 | In the text editor, add a line `# Who's on it {#agents}` above the log; save | No new card, and Agents stays where it was: a heading no longer places a block. Delete the line again |
| B5 | Scratch ⋯ → Remove… → Remove section | Scratch goes |
| B6 | Start agent from the Agents card. First message: `Do this task. Before you start, add a plan step for each change with ochre task add-step, then tick them as you go.` | Steps appear in the Plan card as the agent adds them, then tick. The new steps get an "agent" tag |
| B7 | Run it: `node ..\ochre-test\api\server.js` in one terminal and `node ..\ochre-test\web\server.js` in another (or run both in a sprig slot if the sprig module is on), then open http://127.0.0.1:4200 | A picker; choosing es shows "Hola, Ochre!" with the language beside it (es only works because Task A2's agent added it; if ochre-test was reset since, es falls back to English) |
| B8 | Mark reviewed, then Done | |

### Task C: Log each request in the api

A task in the file shape from before markers and descriptions, to check old files still open and nothing is rewritten.

| # | Do | You should see |
|---|---|---|
| C1 | New task with the title `Log each request in the api` and nothing else. In the text editor, replace everything from `# Description {#description}` down to (not including) the `# Log {#log}` line with the four lines below, then change `# Log {#log}` to plain `# Log`. Save the file. <br>`# Plan` <br>`- [ ] Print method, path and status for each request in api/server.js {#p1}` <br>`# Notes` <br>`Use console.log, one line per request.` | Ochre picks the change up. Cards: an empty **Description** ("Click to add a description") at the top, Plan with the one step, Repos, Agents, Terminals, then **Notes** last |
| C2 | Click "Click to add a description", type `Each request to the api prints one line: method, path, status.`, Ctrl+S | In the file, `# Description {#description}` and your line are added at the top. `# Plan`, `# Notes` and `# Log` keep no markers, and their lines are unchanged |
| C3 | In the text editor, change `# Description {#description}` to `# Background {#description}` and save | The card is called Background and is still first, with no Rename in its ⋯ menu (the name can only be changed in the file) |
| C4 | Repos: add your `ochre-test` path. Start agent: `Do the plan step, tick it, and add a note with what you changed.` | p1 ticks. The agent's note is added under your line in the existing Notes card, not in the description |
| C5 | `node ..\ochre-test\api\server.js`, then open http://127.0.0.1:4100/greeting?name=Ana | The api's console prints a line like `GET /greeting?name=Ana 200` |

### Across all three

- Light theme (☀ in the title bar): the cards, chips and the log dialog stay readable, and code in a card has its own background.
- A `- [ ] box` in the description or any of your sections ticks when clicked, and only that `[ ]` changes in the file.
- Two windows on the same task (the window button beside ⋯): ticking, adding and moving a section in one shows in the other.
- At the end, `git -C ..\ochre-test diff --stat` should list `api/greeting.js`, `docs/notes.md`, `web/index.html` and `api/server.js`. Reset the repo when you're done.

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
| ⋯ on the description | | Start folded only; no chip beside it, and clicking its text edits it in place |
| ⋯ on the plan | Remove (the plan stays), turned off | No Remove |
| ⋯ on a placed block (e.g. `## Repos {#repos}`) | Return to default place | No Remove; delete its heading in the file to return it |
| An old task with `## Plan`, `## Notes`, `## Log` | Notes under the plan | An empty Description card at the top; Notes stays as its own section. Edit the description and save: `## Description {#description}` is written at the top and nothing else moves |
| A section called `## Description` with no marker | A free section | It's the description, and keeps that name |
| Rename any section to "Description" | | Refused: the name is the task's own |
| Ask an agent for `ochre task show`, then `ochre task note "x"` | Notes held the description and the agent's notes | `show` prints "Description:" after the title; the note goes to `## Notes`, made before the log |

Checked by Claude 2026-11-27 in a headless host on a throwaway profile (`OCHRE_PROFILE=cards`), captured: a task made through `tasks.create` wrote the new template; the cards; the ⋯ menu with Log (4) and the log dialog; Add section with no position, landing after Research as the last card, opened in the editor, with only that section and a log line added to the file; Move down off on the last section; the description's and the plan's menus with no Remove; an old-shape file showing an empty Description card, then a description saved from the editor written at the top with every other line unchanged. Tests cover finding the description by marker or name, a second marker, the reserved name, refusing removal, and where a new one goes. Not checked: an agent's `task show` and `task note`, the light theme, and anything on a real screen.

## Checks from slice 1

Checked by Claude 2026-11-27: the 45 cases in `TaskSectionTests` (round trips in LF and CRLF, one section changing at a time, refusals changing nothing, moves and removes) and the full suite (731 passing). In a headless dev host, New task with the description `# A heading that would start a section` showed the refusal in the dialog and wrote no task file. The other rows are for a person: the page doesn't show sections yet, so most of what slice 1 adds is only visible in the file.
