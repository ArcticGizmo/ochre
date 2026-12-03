# Decisions

Architecture decision records. One file per decision, numbered, never renumbered. Supersede rather than edit: a replaced decision gets `Status: superseded by NNNN`.

Template:

```markdown
# NNNN: Title

- Status: proposed | accepted | superseded by NNNN
- Date: YYYY-MM-DD

## Context
## Decision
## Consequences
```

| # | Decision | Status |
|---|---|---|
| [0001](0001-app-local-tasks.md) | Tasks are app-local markdown files | accepted |
| [0002](0002-stack-dotnet-host-web-ui.md) | .NET host with one web UI in a system WebView | accepted |
| [0003](0003-separate-repo-copy-and-own.md) | Separate repo; copy code from Perch and own it | accepted |
| [0004](0004-claude-code-only.md) | Claude Code only, behind an adapter seam | accepted |
| [0005](0005-jira-import-and-link.md) | Jira is import + link; tasks are a links hub | accepted |
| [0006](0006-hook-free-session-observation.md) | Observe sessions from Claude's own files, no hook | proposed |
| [0007](0007-modules-on-plugin-contracts.md) | First-party features are modules on the plugin contracts | accepted |
| [0008](0008-tray-host-process.md) | A background tray host owns all state; windows are views | accepted |
| [0009](0009-bridge-contract-codegen.md) | The bridge contract is declared once in C# and the TypeScript types are generated | accepted |
| [0010](0010-pre-allow-task-commands.md) | Agents Ochre starts may run the task commands without a permission prompt | accepted |
| [0011](0011-host-owned-terminals.md) | The host owns terminals, filters their output and keeps their scrollback | accepted |
| [0012](0012-module-contracts.md) | Module contracts, first cut | accepted |
| [0013](0013-attention-inbox-and-roost.md) | The attention inbox is kernel; the Roost grid and notifications are modules | accepted |
| [0014](0014-velopack-distribution.md) | Ochre ships with Velopack from GitHub releases, as Perch does | accepted |
| [0015](0015-editor-module-and-file-access.md) | The editor is a module; the host reads and writes only inside a task's folders | accepted; which folders superseded by 0027 |
| [0016](0016-task-sections-and-markers.md) | A task is the user's document; reserved markers give sections their meaning | accepted |
| [0017](0017-description-cards-and-log-in-menu.md) | A pinned description, sections drawn as cards, the log in the task's menu | accepted |
| [0018](0018-repo-picker-folder-names.md) | Choosing a repo lists folder names, and can use the OS folder picker | accepted |
| [0019](0019-unreadable-task-files.md) | Unreadable task files stay listed and can be mended in Files | accepted |
| [0020](0020-a-single-hash-starts-a-section.md) | A single # starts a section | accepted |
| [0021](0021-known-sections-in-a-fixed-order.md) | Ochre's sections keep a fixed order; every other section is plain markdown | accepted |
| [0022](0022-description-headings-at-file-levels.md) | The description is edited at the file's own heading levels | accepted |
| [0023](0023-agents-without-a-task-and-agent-names.md) | Agents can start without a task; an agent has a name, not a role | accepted |
| [0024](0024-perch-recognises-ochre-sessions.md) | Perch recognises Ochre's agents and jumps into Ochre | accepted |
| [0025](0025-link-existing-worktrees.md) | A task can link a worktree that already exists; the module that manages it owns it | accepted; linking superseded by 0027 |
| [0026](0026-agent-rows-and-taking-over-closed-sessions.md) | Agents show on one line with live status; Ochre takes over an outside session once it has closed | accepted |
| [0027](0027-tasks-own-branches-and-one-resolver.md) | A task owns branches; its folders are found from them, and one resolver links everything to a task | accepted |
