# 0023: Agents can start without a task; an agent has a name, not a role

- Status: accepted
- Date: 2026-11-30
- Amends: the "Tasks first" principle (`CLAUDE.md`, `docs/vision.md`); ADR 0010

## Context

Every agent Ochre starts belongs to a task, and Start agent asked for a role (implement, review, tests) that named it everywhere: the sidebar, the board, the inbox, park notes. In the hand checks (2026-11-30) the user asked for:

- An Agents tab where any agent can be started, with no task, and linked to a task later.
- No role. "The scope of an agent changes with what an agent discovers": a label chosen at the start goes stale. Someone who wants an agent to say something specific renames it, and Ochre shows the new name.

The design is `docs/design/agents-nav-terminals/` (agreed 2026-11-30): the Agents view grouped by task by default with a choice of grouping, a "needs you" badge on its tab, a New agent dialog that asks only where, and Link to task… on agents with no task.

## Decision

**An agent Ochre starts may have no task.** New agent in the Agents view starts one in a folder, optionally on a task. It is a controlled session like any other (thread, pickers, Stop, dormant and resume) and is listed under "No task". Link to task… binds it, as for a session started outside Ochre. Tasks stay the durable unit of work: an unlinked agent appears on no task, writes to no task, and its `ochre task` commands are refused until it's linked.

**`ochre task` finds the agent's task from its session.** The host looks up the session named by `OCHRE_SESSION` and uses its task, rather than the `OCHRE_TASK` the process was started with, so an agent linked while running can use the task commands at once. The task file's own session list still decides whether the session may write (ADR 0010's check is unchanged). `OCHRE_TASK` stays set for an agent started on a task, for anything that reads it.

**An agent has a name, not a role.** Its name is the one the user gave it, else the folder it works in. Renaming happens in Ochre (click the name in the thread). A session renamed in Claude Code with `/rename` shows that name too; a name given in Ochre wins. Nothing asks for a name at the start.

**Files keep what they had.** A task file's session line is written with `name:` instead of `role:`; a `role:` already there is read as the name, so every existing agent keeps its label. Park notes keep attributing each agent's line by its name ("- ochre-test: …").

## Consequences

- `sessions.start` takes no role, and the session ledger's entries may have no task. The Agents view replaces the outside-sessions list on Today.
- Agents with the same folder look alike until renamed; the short session id shows beside the name where it matters (the thread header, the log).
- The UI's `role` fields become `name`; the board, sidebar, inbox and park dialog show names.
- Tests cover starting an agent with no task, linking it, and the task commands refusing an unlinked agent and accepting it once linked (the controlled-session lifecycle and a security boundary).
