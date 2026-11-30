# 0021: Ochre's sections keep a fixed order; every other section is plain markdown

- Status: accepted
- Date: 2026-11-30
- Amends: ADR 0016, ADR 0017

## Context

ADR 0016 let a task's sections take any order, with `{#repos}`, `{#agents}`, `{#links}` and a module's id placing a live block wherever its heading sat, and `{.checklist}` making a section's boxes tickable. The Add a section dialog offered three kinds: Text, Checklist and Ochre block.

In the hand checks (2026-11-30) the user said:

- The plan shouldn't move. Every section Ochre gives a meaning to should always be shown in a fixed order, though the file needn't store it in that order.
- Choosing text, checklist or Ochre block when adding a section doesn't make sense: a section is a markdown region with a name.
- A checkbox in markdown should tick when clicked, in any section.

## Decision

**The page draws Ochre's sections first, always in this order:** the description, the plan, then Repos, Agents, the modules' blocks (Terminals, Apps) and Links. The user's own sections follow, in the order the file keeps them. Where `# Description {#description}` or `# Plan {#plan}` sits in the file doesn't change where it shows.

**Only the user's own sections move**, among themselves. The description and the plan have no Move up or Move down; their ⋯ menu has Start folded only. They still can't be renamed or removed (ADR 0017).

**A heading no longer places a block.** The host refuses `tasks.addSection` with any id other than the description's, the plan's or the log's. A `{#agents}`-style heading already in a file is kept as written and read leniently: it places nothing, and any text under it shows read-only under its name. The UI's module contract loses `taskSectionId`, `taskSectionTitle` and the `heading` prop that let a placed block show the user's heading.

**A section is a name and markdown.** Add a section asks only for a name and adds it after the user's other sections. Every task-list box in the description and the user's sections ticks when clicked; `{.checklist}` is no longer needed or offered, and one already in a file is kept and ignored. Chips beside a heading say only "folded".

## Consequences

- The plan's and blocks' placement code goes from the task page, and the Add a section dialog's kind and block lists go with it.
- `TaskDocument` still reads `Block` sections from old files, so nothing in a file is hidden or lost; the `{#apps}`-style markers in the throwaway test profiles now place nothing.
- `MoveSection` still swaps any two headed sections in the file when asked through the bridge; the page never offers it for the description or the plan, and what's drawn doesn't depend on it.
