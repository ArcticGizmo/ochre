# Composer: clickable model and effort, the effort in use, and the branch into Git

What changed, from the user's feedback of 2026-12-03 on `composer-signals-testing.md`:

- **The "model │ effort" pill opens again.** Its two menus were cut off by the pill's own rounded clipping, so a click looked like nothing. The pill now rounds its two halves instead.
- **Effort never says "auto".** It says the level the agent runs at, worked out as Claude Code does it, since no stream-json message reports it (checked against Claude Code 2.1.334: the `init` message has no effort field and `/effort` with no level only prints its usage). Order, first match wins: the `CLAUDE_CODE_EFFORT_LEVEL` variable; the level picked for the agent; the settings files (managed, the project's local, the project's, yours), where a level saved for the model under `modelSettings` beats a plain `effortLevel`, and a plain `effortLevel` in your own settings is ignored by the newest models (Claude treats it as a legacy key); then the model's default (medium for Fable 5.2 and the 5.5 models, xhigh for Opus 4.7, high for the rest that take one). The pill's tooltip says which of these decided it. In the menu, "Default · high" (or whatever applies) replaces "auto". An outside session's read-only pill shows the effort beside the model. Source: `src/Ochre.Core/Claude/ClaudeEffort.cs`.
- **The branch opens Git.** On an agent linked to a task whose folder is one of the task's, the branch pill is a button: a worktree opens Git on that branch against its base, a repo opens Git on the repo's whole graph. An agent with no task, or one working outside its task's folders, keeps a plain pill whose tooltip says why. The kernel asks for this through `AppContext.openHistory`, which the git module answers, so with the git module off the pill stays plain.
- **A fresh agent shows its branch.** The branch used to come only from a transcript (a dormant agent's history, an outside session's scan), so an agent started in this run had no branch pill until a restart. The host now reads the folder's git HEAD when the agent starts and after each turn, so a branch switched mid-turn shows too.
- Picking Default leaves the note "effort → default" in the thread.

## Checks

Start from a fresh task so the state is known: New task, title `Composer check`, repo `../ochre-test`. Start agent, folder `ochre-test`, and send `say ok`.

| Try | Before | After |
|---|---|---|
| Click the model half of the pill | Nothing opens | A menu opens upwards with the four models, the current one ticked |
| Click the effort half | Nothing opens | A menu opens upwards: `Default · <level>`, low, medium, high, xhigh, max |
| Look at the effort half with none picked | `auto` | A level, e.g. `high` if your user settings save `high` for Opus 5.5 under `modelSettings`, else `medium` for a 5.5 model. Hover: "high: saved for this model in your settings" or "medium: the model's default" |
| Pick `low` | | The pill says `low`; hover says "picked for this agent"; a note `effort → low` in the thread |
| Pick `Default · …` | | The pill goes back to the level the settings or model give |
| Click the branch pill (the agent's folder is the task's repo) | Plain text | Git opens on `ochre-test` showing All |
| New worktree… on the task's Repos card, start an agent in it, send `say ok`, click its branch pill | | Git opens on that worktree, showing its branch against its base |
| An agent with no task (Agents, New agent) | | The branch is plain; hover says to link it to a task |
| A running outside session linked to the task | `Opus 5.5` | `Opus 5.5 │ high` (read-only), the branch a button if it runs in a task folder |

Automated: none new (the experimental-phase stance); the session lifecycle tests still pass.

Checked headless on 2026-12-03 (profile `composer-fix`, Opus 5.5, user settings saving `high` for Opus 5.5): both menus open upwards; the effort read `high` with "saved for this model in your settings", `low` with "picked for this agent", and back to `high` after Default; the branch of an agent in `ochre-test` opened Git on All; an agent started in the linked `plain-link` worktree had its branch after its first turn, and its pill opened Git on This branch against main. For the user: the same by hand with a real mouse, a Sonnet or Haiku agent (medium, the model's default, unless your settings save one), and an agent with no task (a plain branch pill).
