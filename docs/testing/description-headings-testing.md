# The description's headings, like any section's

ADR 0022: the description's editor shows headings at the file's own levels, and a `#` line there offers to split out a new section, as it does in any other section. Use the dev build (`.\run.cmd`) on a task with `../ochre-test` as its repo.

| Try | Before | After |
|---|---|---|
| Click a description that has `## Languages` in it | The editor shows `# Languages` | The editor shows `## Languages` |
| The toolbar in the description's editor | H1 and H2 | H2 and H3, as in any section |
| In the description add a line `## Spanish`, Ctrl+S, look at the file | Saved as `### Spanish` | No bar; saved as `## Spanish`, drawn as a heading |
| In the description add a line `# Risks` and a line under it | No bar; would save as `## Risks` | A bar: "A # line starts a new section", with Split into a new section, "Risks" and Make it a ## heading; Save is off |
| Make it a ## heading, then Ctrl+Z | | It becomes `## Risks` and the bar goes; undo brings `# Risks` and the bar back |
| Split instead | | A Risks card is the first of your own sections, under Ochre's blocks; in the file `# Risks` with its line, straight after the description |
| Ctrl+S with the `# Risks` line still there | Saved | Splits, as the Split button does |
| On a task with no description in its file, click "Click to add a description", type `Intro.`, then `# Context` and a line under it; Split | | The description holds `Intro.`; a Context card follows; in the file `# Description {#description}` at the top, then `# Context` |

Checked by Claude 2026-11-30: a UI type-check, then a headless window on a throwaway profile: the toolbar read H2 and H3; `## Languages` and `# Risks` in the description brought the bar with Save off; Split left `## Languages` in the description and wrote `# Risks` straight after it. With the description taken out of the file by hand, "Click to add a description", `Intro.` and `# Context`, then Split wrote `# Description {#description}` holding `Intro.` and `# Context` after it. Not checked: Make it a ## heading and undo in the description, and Ctrl+S with the bar showing (both share the code every section uses).
