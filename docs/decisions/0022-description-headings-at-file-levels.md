# 0022: The description is edited at the file's own heading levels

- Status: accepted
- Date: 2026-11-30
- Amends: ADR 0017, ADR 0020

## Context

ADR 0017 had the description's editor show its headings two levels up, and ADR 0020 cut that to one: a `#` typed in the description was saved as `##`, so it could never start a section, and the toolbar's heading buttons read H1 and H2 there.

In the hand checks (2026-11-30) the user asked for the description to behave like every other section: a `#` line should offer to split out a new section, and `##` is the first heading allowed inside it.

## Decision

**The description is edited at the file's own levels, like any other section.** What's typed is what's saved; the toolbar's heading buttons read H2 and H3.

**A `#` line in the description shows the split bar**, with Split into a new section and Make it a ## heading, and Save is off until one is chosen. The new sections go straight after the description in the file, so they are the first of the user's own sections on the page (ADR 0021). A task with no description in its file yet gets one first, holding the text above the `#` line.

## Consequences

- The UI's heading shift (`headings.ts` and the editor's `headingShift` prop) goes; every section's editor is the same.
- Nothing in a file changes: the description's headings were always stored as `##` and deeper, and they now show that way in its editor.
