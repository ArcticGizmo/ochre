# A single # starts a section

ADR 0020: only a `# ` line starts a section; `##` and deeper are headings inside one, and a `#` line in a code block is text. The task files in `%APPDATA%\Ochre-dev\tasks` and `%APPDATA%\Ochre-dev.old\tasks` were converted by hand, with the originals kept beside each as `tasks.before-adr-0020`. Use the dev build (`.\run.cmd`) on a task with `../ochre-test` as its repo.

| Try | Before | After |
|---|---|---|
| Create a task with a description, open its `.md` | `## Description {#description}`, `## Plan {#plan}`, `## Log {#log}` | `# Description {#description}`, `# Plan {#plan}`, `# Log {#log}` |
| Open each of your existing tasks | | They look as they did: the description, plan, notes and steps where they were, steps ticking |
| + Add section, Text, "Context"; type `Intro.`, then a line `## Repro` and `- open the page` under it; Ctrl+S | `## Repro` offered to split into a new section | No bar; saved, and Repro is a heading inside Context. In the file: `# Context`, then `## Repro` |
| Edit Context, add a line `# Risks` | | A bar: "A # line starts a new section", with Split into a new section, "Risks" and Make it a ## heading; Save is off |
| Make it a ## heading, then Ctrl+Z | | It becomes `## Risks` and the bar goes; undo brings `# Risks` and the bar back |
| Split instead | | A Risks card after Context; in the file `# Risks` with the line under it |
| In Context, type a code block: a line of three backticks and `sh`, `# install first`, `npm install`, three backticks; Ctrl+S | | No bar; saved; the code block shows with its `# install first` comment |
| The toolbar in a section's editor | H3 and H4 | H2 and H3 |
| The description: click it, add `# Languages` and `## Spanish`, Ctrl+S, look at the file | Saved as `###` and `####` | No bar while typing; the toolbar reads H1 and H2; saved as `## Languages` and `### Spanish`; reopened, the editor shows `#` and `##`. (ADR 0022 later made the description work like any section: see `description-headings-testing.md`.) |
| In a text editor, add `# Scratch` with a line under it at the end of a task file, save | | A Scratch card appears last |
| In a text editor, add `## Scratch two` under it instead | | No new card: it's a heading inside Scratch |
| Ask an agent: `ochre task note "## Done"` | Refused | Added to Notes as a heading |
| Ask an agent: `ochre task note "# Done"` | | Refused: "A line starting with a single # would start a new section. Inside a section, headings start at ##." |

Checked by Claude 2026-11-27: the full test suite (749, including `##` as content and a `#` in a code block staying in its section) and a UI type-check. The hand conversion changed only heading lines (18 files: 4 in `Ochre-dev`, 14 in `Ochre-dev.old`, none with headings inside their sections). Not checked in the window: the dev host was in use for the hand checks, so restart it with `.\run.cmd`.
