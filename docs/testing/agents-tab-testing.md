# The Agents tab, agents with no task, and agent names

ADR 0023 and the agreed design `docs/design/agents-nav-terminals/` (`Main`, `NewAgent`, `Thread`): an Agents tab lists every agent (Ochre's, on a task or not, and Claude sessions started outside Ochre), grouped by task or by status; New agent starts one with no task, to link later; an agent has a name, not a role, and shows the name it's given. Use the dev build (`.\run.cmd`) with `../ochre-test`. In a dev build the agents' command is `ochre-cli`, not `ochre`.

| Try | Before | After |
|---|---|---|
| The title bar | Today, Tasks, Board, Inbox… | **Agents** after Board, with a count of agents needing you |
| Open Agents | Outside sessions were listed on Today | Filters with counts (All, Needs you, Working, Ready, Dormant, Outside Ochre), search, Group by (Task), New agent. Groups: each task with agents, then No task, then Outside Ochre. Today no longer lists outside sessions |
| Group by → Status; reload the window | | Groups Needs you, Working, Ready, Dormant, Closed, each row with its task id; still Status after the reload (kept for this window's viewer) |
| A session renamed in Claude Code with `/rename` | Shown by its folder | Shown by that name, in Agents, the Inbox and its thread |
| **New agent** | | Asks only "Where should it work?" (folders agents used, then your tasks' repos, then Another folder… with Browse…) and Task (None: link it later) |
| Pick ochre-test, Task None, Start agent | | The empty thread: the name is the folder's, "No task · Link to task…" beside it, pickers for model, effort and permissions. ← goes back to Agents |
| Click the agent's name, type `greeting scout`, Enter | | Renamed in the header and the Agents list. Empty and Enter goes back to the folder's name |
| Send `Run ochre-cli task show and tell me the title.` | | It's refused: this agent isn't linked to a task yet |
| **Link to task…** | | "Link to a task", tasks on its folder first with why; Link. The header shows the task's id as a link; the task's Agents card lists it by its name; its file has `name: greeting scout` |
| Send the same message again | | The task's title: linking worked without a restart |
| Quit and restart Ochre; open Agents | | The agent is back, dormant, under its task, with its name |
| New agent with Task None; send a message; Stop; **Remove…** on its row | | Only a stopped agent with no task offers Remove…; it leaves the list and doesn't come back after a restart |
| A task file from before this change, with `role: implement` | | The agent shows as "implement"; renaming it writes `name:` in place of `role:` |
| A task whose folder matches an agent with no task | | A bar on the task: "An agent with no task, …, in … looks related", with Link to this task |
| Inbox: an outside session waiting, **Link to a task** | Went to Today | Goes to Agents, where its row has Link to task… |

Checked by Claude 2026-11-30: the test suite (761, with starting with no task, linking while running, refusal before linking, renaming and forgetting), a UI type-check, then a headless window with a real agent on ochre-test: Agents grouped by task and by status, outside sessions shown by their `/rename` names; New agent started a no-task agent in an empty thread; renaming it worked; Link to task… suggested T-0001 by its folder, the file got `name: greeting scout`, and the running agent's `ochre-cli task show` returned the task's title without a restart. Not checked: the refusal before linking in the window, Remove…, a restart, the role: file, the suggestion bar and the Inbox link. A first try told the agent to run `ochre task show`; in a dev build the pre-allowed command is `ochre-cli` (both `Bash(...)` and `PowerShell(...)` rules, `AgentPrompt.cs`), so `ochre` was unknown and asked for permission. Use `ochre-cli` in a dev build.
