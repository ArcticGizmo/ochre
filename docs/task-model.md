# Task model

## Storage

- One markdown file per task under the app data dir (`%APPDATA%\Ochre\tasks\T-0042.md`). App-local by decision ([ADR 0001](decisions/0001-app-local-tasks.md)): a task can span several repos.
- **The host is the only writer.** Agents and UI change tasks through the host (CLI/MCP/bridge), which serialises writes, so two agents never race on one file. External edits (you, in an editor) are picked up by a file watcher and merged on the next read.
- Writes are atomic (write temp, then rename) and every change is appended to the task's log with its author.

## File format

```markdown
---
id: T-0042
title: Usage readout for multi-org accounts
state: active            # backlog | active | parked | done
created: 2026-11-25T09:00:00Z
updated: 2026-11-25T16:40:00Z
repos:
  - C:\git\example-app
  - C:\git\example-lib
worktrees:
  - path: C:\git\example-app.worktrees\t-0042-usage-readout
    repo: C:\git\example-app   # the task repo it was made from
    provider: git-worktree     # the module that made it, and removes it
    branch: t-0042-usage-readout
    created: 2026-11-25T09:05:00Z
branches:                      # branches the task owns (ADR 0027)
  - repo: C:\git\example-app
    name: feature/usage-bar
    seen: 4f1c2a…              # the tip Ochre last saw, to find it again after a rename
links:
  - id: l1
    kind: jira
    ref: PROJ-1234
    title: Usage bar wrong for second org
    summary: Monthly spend reads the primary org's value for every account.
  - id: l2
    kind: pr
    ref: example-org/example-app#120
  - id: l3
    kind: task
    ref: T-0039
sessions:
  - id: 4a7cc5b2-…           # Claude session id
    cwd: C:\git\example-app
    configDir: C:\Users\me\.claude
    binding: launched        # launched | confirmed
    role: implement
park:
  at: 2026-11-24T17:55:00Z
  note: |
    Parser fix done and tested. Next: wire the per-account bar in the overlay, then run the multi-org fixture.
---

# Description {#description}
The usage bar shows one org's spend for every account.

# Plan {#plan}
- [x] Reproduce with the two-org fixture {#p1}
- [x] Fix the spend parser unit {#p2}
- [ ] Per-account bar {#p3}
  - [ ] Colour by pace {#p3a}
- [ ] Manual test doc {#p4}

# Notes
Free-form notes, decisions, gotchas.

## A heading inside the notes
Headings inside a section start at ##.

# Acceptance criteria
- [ ] Each org's bar shows its own spend

# Log {#log}
- 2026-11-24T15:10Z session 4a7cc5b2 checked p2
- 2026-11-24T17:55Z parked by user
```

- Plan items carry **stable ids** (`{#p3}`) so agents address items by id, not by position.
- The body is the user's document: an ordered list of **sections**, each starting at a single `#` heading ([ADR 0016](decisions/0016-task-sections-and-markers.md), [ADR 0020](decisions/0020-a-single-hash-starts-a-section.md)); `##` and deeper are headings inside a section, and a `#` line inside a code block is just text. Text before the first heading is an untitled section at the top. A reserved id at the end of a heading gives a section its meaning: `{#description}`, `{#plan}` or `{#log}`. The page always draws the description, the plan and Ochre's live blocks (Repos, Agents, Terminals, Apps, Links) first and in that order, wherever the file keeps them; the user's own sections follow in file order ([ADR 0021](decisions/0021-known-sections-in-a-fixed-order.md)). `{.collapsed}` shows a section folded. Every other section is free markdown, shown as written, and its task-list boxes tick when clicked.
- The description is the user's own text about the task, always drawn first under the title, and can't be removed ([ADR 0017](decisions/0017-description-cards-and-log-in-menu.md)). Agents' notes go to a free section called Notes, not into the description. The log isn't drawn on the page; it opens from the task's ⋯ menu.
- A file without markers finds the description, the plan and the log by name (`# Description`, `# Plan`, `# Log`). A heading with a block marker from before ADR 0021 (`{#agents}`) places nothing; text under it shows read-only. Ochre writes the markers into new tasks but never rewrites an old file just to add them.
- Ochre edits one section at a time and leaves every other line as it was. It refuses a single `#` line inside a section (it would start a new one), a second description, plan or log, removing any of those three, and a heading that would place one of Ochre's blocks. A file edited by hand always opens: a second `{#plan}` shows as free text with a warning.
- `worktrees` lists the checkouts made for the task by a worktree provider (ADR 0012): the git module's `git-worktree`, or the sprig module's `sprig`, whose entries also carry `key:` (the sprig workspace, e.g. `shop/2`). It is the one list of a task's checkouts; agents and terminals can start in any of them, and with the provider's module off they are plain folders. An entry is either made by Ochre or linked from a checkout that already exists ([ADR 0025](decisions/0025-link-existing-worktrees.md)), with the same keys either way; a sprig slot is always recorded as `sprig`, never as a plain `git-worktree`. Keys a provider adds that this version doesn't know are kept on every write.
- `branches` lists the branches the task owns ([ADR 0027](decisions/0027-tasks-own-branches-and-one-resolver.md)); the branch of each recorded worktree counts as owned too. A task's **folders** are its repos, its recorded worktrees, and every checkout of one of its repos on an owned branch, found from the repo's own worktree records (sprig slots included) and each checkout's `HEAD`. Those are the folders Files, Changes and Git may read. A branch is added by Claim (from the branch pill, an unclaimed checkout on the Repos card, or Claim branch…), never by Ochre on its own, and goes with Release. A branch the repo no longer has is kept with a warning; Rename points it at its new name. Duplicates and entries written by hand are kept as written, and the Repos card warns about a branch two tasks own or a claimed default branch.
- `links` is the **data-source hub**: kind + ref + a short title and summary. Detail is fetched on demand through the module that owns the link kind (`LinkResolver`).

## Lifecycle

```
backlog ──start──▶ active ──park──▶ parked ──resume──▶ active ──done──▶ done
                     ▲                                                 │
                     └──────────────────── reopen ─────────────────────┘
```

- **Done is a human decision.** Agents finishing their turns never completes a task.
- **Park** (manual, or on OS shutdown when enabled): each bound, running session is asked for a "state + next step" note, which is stored in `park.note`. Sessions then go dormant (they show their conversation and resume when you send something).
- **Resume**: the task opens with its park note, plan and dormant sessions. One click wakes a session.

## The morning view ("Today")

For every Active and Parked task: title, park note, next unchecked plan item, attached sessions (running / dormant / ended), worktree and git state, links. Sorted by last activity. This is the screen that answers "where do I start?".

## Agent surface

Agents reach their task through the `ochre` CLI, whose task commands run without a permission prompt ([ADR 0010](decisions/0010-pre-allow-task-commands.md)). An MCP server with the same operations is deferred until a client that can't run a shell needs one. A session launched from a task gets `OCHRE_TASK=T-0042` and `OCHRE_SESSION=<id>` in its environment.

| Command | Effect |
|---|---|
| `ochre task current` | The task id for this session (env, else binding lookup) |
| `ochre task show [--plan]` | Title, state, plan, every free section by name, park note |
| `ochre task links` | The links index (kind, ref, title, summary) |
| `ochre task fetch <link-id>` | Detail for one link through its resolver (marked as untrusted content) |
| `ochre task check <item-id>` / `uncheck` | Tick a plan item |
| `ochre task add-step "<text>" [--under <item-id>]` | Add a plan item |
| `ochre task note "<text>"` | Append to the Notes section (made before the log if there's none) |
| `ochre task park-note "<text>"` | Write this session's state + next step (used during park) |

Rules:
- An agent can only write to the task it is bound to. The host's binding for its `OCHRE_SESSION` decides which task that is, before `OCHRE_TASK`, so an agent moved to another task while it runs (ADR 0027) writes there from its next command, and its thread says so once. The task file must still list the session as `launched`.
- Agents cannot change `state` (no marking done) or remove links.
- Every write is logged with the session id, and plan changes by agents are highlighted for review in the UI.

## Session binding

- **Launched** from a task: bound automatically (`binding: launched`).
- **Observed** sessions (started elsewhere): Ochre **suggests** a binding from cwd, worktree, branch name, or a Jira key in the branch, and you confirm with one click (`binding: confirmed`). It never binds silently.
- A `confirmed` session is read-only while its process runs. Once it has closed, sending it a message takes it over: it becomes one of Ochre's agents and its binding becomes `launched` ([ADR 0026](decisions/0026-agent-rows-and-taking-over-closed-sessions.md)).
- A session can be bound to one task at a time. Rebinding is explicit.
