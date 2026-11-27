# Task sections and markers

ADR 0016: a task's body is an ordered list of sections, with reserved `{#…}` markers for the plan, the log and live blocks. This doc grows a slice at a time; the plan is in `docs/implementation-plan.md`, "Task sections".

## Slice 1: sections in Core

Nothing on the page changes yet. What changes is what the file holds, what notes accept, and what agents see.

Use the dev build (`.\run.cmd`, or `.\run.cmd -Headless` to drive it with `cli dev eval`) and a task on `../ochre-test`. Task files are in `%APPDATA%\Ochre-dev\tasks`.

| Try | Before | After |
|---|---|---|
| Create a task, open its `.md` | `## Plan`, `## Notes`, `## Log` | `## Plan {#plan}`, `## Notes`, `## Log {#log}` |
| Edit the notes to `## Something`, Save | Saved as `\## Something`; the editor showed `\##` and the page a literal "##" | Refused: "A line starting with # or ## would start a new section. Inside a section, headings start at ###." Nothing is saved |
| Notes with `### Something` | Escaped like any `#` line | Saved as typed; shows as a heading |
| A description starting with `# ` in New task | Saved escaped | The dialog shows the same refusal; no task is made |
| In the file, rename `## Plan` to `## Steps {#plan}`, then tick a step on the page | The plan disappeared (found by name only) | The steps still show and tick |
| Add `## Risks` with a line of text to the file by hand, then ask an agent to run `ochre task show` | Risks wasn't shown to agents | "Risks:" and its text, after the plan, with every other free section by name |
| Ask an agent: `ochre task note "## Done"` | Appended as `\## Done` | Refused with the same reason; the agent says so |
| An old task file (plain `## Plan`, `## Log`) | | Opens, ticks and logs as before; no markers are added to it |

Checked by Claude 2026-11-27: the 45 cases in `TaskSectionTests` (round trips in LF and CRLF, one section changing at a time, refusals changing nothing, moves and removes) and the full suite (731 passing). In a headless dev host, New task with the description `# A heading that would start a section` showed the refusal in the dialog and wrote no task file. The other rows are for a person: the page doesn't show sections yet, so most of what slice 1 adds is only visible in the file.
