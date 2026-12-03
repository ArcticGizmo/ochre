# Composer signals, after Perch's chat window

What changed: an agent's thread no longer has the model, effort and permission pickers in its header or "41k context" in the line under it. They sit with the message box, as in Perch: one frame holds the box and, under it, a row of pills: "model │ effort" (one pill, two menus), the permission mode, the git branch, and how full the context is (a bar and a percentage, yellow from 50%, orange from 65%, red from 80%, by Perch's thresholds and its rule for the window size: 1M for Opus 4+, Sonnet 5+ and Fable 5+, else 200k, raised if a prompt was ever bigger). Send sits at the right of the row. A dormant agent says above the box what resuming re-sends ("Resuming re-sends ≈41k tokens of context"). A thread read from a transcript (a dormant agent, an outside session) now knows its model, context and branch from it, rather than showing "Default model" until it runs.

## Checks

| Try | Before | After |
|---|---|---|
| Open one of Ochre's agents that's ready | Pickers top right; "41k context" under the title | Pickers gone from the header (Interrupt and Stop stay); under the box: `Opus 5.5 ▾ │ auto ▾`, `ask first ▾`, the branch, a context bar with its percentage, and Send |
| Open each pill | | Its menu opens upwards; picking changes it as before (a note in the thread for a dormant one). The model and effort menus were clipped by the pill and didn't show; fixed in `composer-effort-branch-testing.md` |
| Hover the context pill | | "N of a 1M-token context window." and, when known, the API-price cost |
| Plan mode | | The mode pill is blue; accept edits and auto are amber |
| Open a dormant agent | "This agent is dormant" only in the box | "Dormant: sending resumes it. Resuming re-sends ≈Nk tokens of context." above the box; its model and context show before it runs |
| Open a linked outside session that's running | A read-only line | The same frame with the read-only note and, under it, its model, branch and context (no pickers: they're its own) |
| Open a linked outside session that has closed | Note and a box | The note says what sending does and what it re-sends; model, branch and context pills, read-only until it's carried on here |
| A grid pane's box | | Unchanged (one line, its own button) |

Automated: none new; the session lifecycle tests still pass. Checked headless on 2026-12-02 with a dormant Ochre agent, a running outside session (Opus 5.5, rename-to-ochre, 45%) and a closed past session (Opus 5.5, main, 15%, ≈149k re-sent).
