# 0020: A single # starts a section

- Status: accepted
- Date: 2026-11-27
- Amends: ADR 0016, ADR 0017

## Context

ADR 0016 made a task's body a list of sections, each starting at a `# ` or `## ` line, with `###` and deeper as headings inside a section. New tasks were written with `##` headings.

In the hand checks (2026-11-27) the user asked why the known sections start with `##`. With both `#` and `##` taken by sections, a heading inside one has to be `###`: in a text editor you type `### Repro` for what is plainly the first heading under a section, which isn't how markdown is written. The description's editor had to shift headings by two levels to hide it.

## Decision

**Only a single `#` line starts a section.** `##` and deeper are headings inside it. New tasks are written as `# Description {#description}`, `# Plan {#plan}` and `# Log {#log}`, and every section Ochre adds (a new section, Notes, a plan on a task's first step, a name given to the untitled text) is written with one `#`.

**A `#` line inside a fenced code block is text**, not a section start: a shell comment in a snippet doesn't split a section. The host and the editor's split bar both skip code blocks.

**Section text is refused when it has a single `#` line**, outside code blocks. In the editor, typing one offers to split it into a new section or make it a `##` heading.

**The description's editor shifts headings by one level**: a `#` typed there is saved as `##`, so it can never start a section, and its toolbar buttons still read H1 and H2. Other sections are edited at the file's own levels, with H2 and H3 buttons.

**Files are not migrated by Ochre.** A file still written with `##` sections reads those lines as headings inside whatever comes before them. The task files on the user's machine were converted by hand when this was decided (2026-11-27); a backup of each tasks folder was kept beside it as `tasks.before-adr-0020`.

## Consequences

- `TaskDocument` matches one `#` only and tracks code fences while finding sections and checking section text. The test fixtures moved up one level, with new cases for `##` as content and a `#` in a code block.
- A task file from before this change that someone restores (from a backup or another machine) opens with its sections run together; changing its `##` section headings to `#` by hand fixes it.
- On GitHub and in other markdown viewers a task now reads as several top-level headings under its front matter; the title stays in the front matter.
