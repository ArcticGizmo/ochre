# 0016: A task is the user's document; reserved markers give sections their meaning

- Status: accepted
- Date: 2026-11-27
- Design: `docs/design/task-sections/`

## Context

A task file has three fixed sections, found by name: `## Plan`, `## Notes` and `## Log` (`docs/task-model.md`). Everything else on the task page (repos, agents, terminals, a module's apps, links) comes from the front matter and the host's live state, in an order the page hard-codes.

That breaks as soon as someone writes structure of their own. A `## Something` typed into the notes would end the Notes section, so the host escapes it to `\## Something`, and nothing removes the escape when the notes are read back: the editor shows `\##` and the page shows a literal "##" (the M6 hand run, 2026-11-27). Headings in notes are impossible, and a task can only be shaped the way Ochre decided.

The user wants a task to be their own document: any sections they like, in any order, with Ochre reserving a few markers that give a section its meaning (the plan, the log) or place a live block (agents, repos) on the page. The UI should keep what it writes valid; a file edited by hand should still open.

Two kinds of writer touch a task file: the host (for the UI and for agents, through the CLI and bridge) and the user in a text editor, whose edits the file watcher picks up. Anything the host writes must keep, byte for byte, whatever it didn't mean to change. That is a data-loss boundary.

## Decision

**The body is an ordered list of sections.** A section starts at a `# ` or `## ` line and runs to the next one. Text before the first section is kept and shown at the top as an untitled block. A `###` or deeper heading is content inside its section.

**A reserved id at the end of a section's heading gives it a meaning**, in the `{#…}` syntax plan items already use:

| Marker | Section |
|---|---|
| `{#plan}` | The plan: its task-list items, with their `{#p1}` ids, are the steps agents check by id. Prose in it is kept and shown above the steps. |
| `{#log}` | The log. Append-only; only the host writes it. |
| `{#repos}`, `{#agents}`, `{#links}` | Places that live block here. The heading is the block's title on the page. |
| `{#<module id>}` | Places a module's task section here (`{#terminals}`, `{#apps}`). A module declares its id when it registers the section (ADR 0012). |

Any other section is a **free section**: markdown the user owns, shown as written.

**Classes are display hints** on any section, from a fixed list the host knows: `{.collapsed}` (shown folded) and `{.checklist}` (its task-list items can be ticked in place; they are not plan steps and don't count towards plan progress). A section can carry an id and classes: `## Research {.collapsed}`, `## Steps {#plan .collapsed}`. An id or class the host doesn't know is ignored and kept.

**Files without markers keep working.** With no `{#plan}` or `{#log}` in the file, a section named Plan or Log (any case) is the plan or the log, as today. A live block with no marker shows in its default place, in today's order, just before the log. New tasks are written as `## Plan {#plan}`, `## Notes` and `## Log {#log}`; existing files are never rewritten to add markers.

**Reads are lenient.** A file always opens. A second `{#plan}` or `{#log}` is shown as a free section with a quiet warning; the first wins. A marker whose module is off places nothing; any text under it shows as a free section. Nothing the user wrote is hidden (`docs/ux-conventions.md`).

**Writes are strict, and scoped to one section.** The bridge and the CLI change a task through section operations: replace a section's body, add a section (name, kind, position), move, rename, set its classes, and remove (confirmed in the UI). The host writes only the lines of the section it changes and leaves every other line as it was, in the file's own line endings (LF or CRLF). It rejects:

- a body containing a `# ` or `## ` line (in the UI, typing one at the start of a line offers to split the section or make it a `###` heading);
- adding a second plan or log, or placing a live block twice;
- a body for a live-block section (one written by hand is kept and shown under the block, but the UI doesn't write one).

The one-way heading escape goes. A heading in a body is either a deeper heading or a new section.

**Free sections are edited with CodeMirror 6 in live-preview mode**: the text stays the markdown as typed, and the syntax is hidden except on the line being edited. The plan keeps its structured UI. CodeMirror is a pinned UI dependency, lazy-loaded on first edit like Monaco, which stays the editor for repo files (ADR 0015).

**The agent surface keeps its shape.** `ochre task check`, `add-step` and `show --plan` find the plan by its marker, else by name; `add-step` on a task with no plan writes `## Plan {#plan}` at the top. `ochre task note` appends to the section named Notes, creating `## Notes` before the log if there is none. `ochre task show` prints every free section by name.

## Consequences

- `TaskDocument` is rewritten around sections, with tests: a corpus of task files round-trips byte for byte; editing one section leaves every other line identical; duplicate and unknown markers are kept; the old name fallback finds the plan and the log.
- The bridge gains the section operations and `TaskDetail` carries the sections in file order (ADR 0009: regenerate the TypeScript types). `notes` on `tasks.update` is replaced by a section edit.
- The task page renders from the sections. Modules declare their marker id with their task section.
- `docs/task-model.md`'s file format is updated when this is accepted.
- On GitHub or in another markdown viewer, `{#plan}` shows as literal text, as plan item ids already do. HTML comments would hide it, but they're harder to type and easier to strip by accident; one `{…}` syntax for every marker wins.
- A task template becomes a task file with sections; templates are not part of this decision.
