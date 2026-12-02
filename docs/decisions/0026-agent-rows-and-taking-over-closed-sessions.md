# 0026: Agents show on one line with live status; Ochre takes over an outside session once it has closed

- Status: accepted
- Date: 2026-12-02
- Amends: the read-only rule for observed sessions (`docs/task-model.md`, "Observed sessions"; `SessionManager`)

## Context

A task's Agents card drew each agent as a status word, its name, an "outside Ochre" tag, its folder, its short id and Open and Unlink links on one wide row. The user found most of it irrelevant there (2026-12-02) and asked for it to look like Perch's session line, with live status while a session runs, whether Ochre or Perch started it. They also asked that "outside Ochre" show only while a session is running: once it has stopped, Ochre should be able to start it again itself and take control.

Until now a session started outside Ochre stayed read-only for good. That rule exists so Ochre never writes into a session another Claude Code is driving. Once that process has gone, nothing else is driving it, and `claude --resume` continues it exactly as Ochre resumes its own dormant agents. ADR 0024's Perch integration and Linking a past session (the link palette) make outside sessions on tasks common, so a closed one that can only be read is a dead end.

An outside session's activity ("Running: dotnet build") came only from its thread, which Ochre read only while someone had it open, so a row couldn't say what a running outside session was doing.

## Decision

- **One line per agent, after Perch's session row.** A status dot, the name, and the status word on the right (working, ready, needs you, dormant, ended, coloured as everywhere else). While it's working or needs you, a second line says what it's doing (its activity, or "waiting on you"), how many subagents it has running, and for how long, ticking each second. An agent that isn't running is faded. The whole row opens its thread; folder and id are in the tooltip; Unlink, for an outside session, is in a ⋯ menu. "Outside Ochre" shows only while an outside session runs.
- **How long.** The host stamps when each session's status last changed (`Since` on the session header and summary), at the first header or summary that carries the new status. It's when this host saw the change, so a session already working when Ochre started counts from then.
- **Live status for linked outside sessions.** Once an outside session is linked to a task and running, the scan follows its thread (as if it were open), so its activity and subagents are worked out the same way as an Ochre agent's. Unlinked outside sessions aren't followed.
- **Taking over a closed outside session.** An outside session whose process has gone shows as dormant, like any agent. Sending it a message takes it over: it's replaced by an Ochre agent under the same id, recorded in the ledger and as `launched` on its task, and the send resumes it with `claude --resume`, carrying the task binding and the pre-allowed task commands (ADR 0010). It's refused while its process runs (the session file says so, or the scan hasn't seen it close), since two Claude Codes on one session would interleave its transcript. The thread says so before you send ("Started outside Ochre and closed since. Sending a message carries it on here as one of Ochre's agents").
- **The "closed" status goes.** It only existed for a session that could be read but not resumed; that's now "dormant".

## Consequences

- A session taken over is Ochre's from then on: it no longer shows as outside, and if it's later opened in a terminal, Ochre's resume refuses while that runs ("open in another Claude Code"), as for any of its agents.
- Taking over is the send itself, not a separate confirmation. Sending is already an explicit act, and the note above the box says what it does.
- Following a linked running outside session's thread costs one read of up to its last 4,000 transcript lines, then only appended lines, as opening its thread always did.
- The row is the task card's; the Agents view and Today keep their own layouts for now.
