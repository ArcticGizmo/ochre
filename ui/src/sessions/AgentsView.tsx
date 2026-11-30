import { useState, type ReactNode } from 'react';
import { request, type SessionSummary, type TaskListItem } from '../bridge';
import { ConfirmDialog } from '../Dialog';
import { PathText } from '../PathText';
import { agentWord, sessionName, statusOf, type AgentStatus } from '../tasks/present';
import { LinkTaskDialog } from './LinkTaskDialog';
import { NewAgentDialog } from './NewAgentDialog';
import { SessionView } from './SessionView';
import { useSessions } from './useSessions';

type Filter = 'all' | 'waiting' | 'busy' | 'idle' | 'dormant' | 'outside';
type Grouping = 'task' | 'status';

const filters: { key: Filter; label: string; test: (s: SessionSummary) => boolean }[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'waiting', label: 'Needs you', test: (s) => statusOf(s) === 'waiting' },
  { key: 'busy', label: 'Working', test: (s) => statusOf(s) === 'busy' },
  { key: 'idle', label: 'Ready', test: (s) => statusOf(s) === 'idle' },
  { key: 'dormant', label: 'Dormant', test: (s) => statusOf(s) === 'dormant' || statusOf(s) === 'closed' },
  { key: 'outside', label: 'Outside Ochre', test: (s) => s.observed },
];

const statusOrder: AgentStatus[] = ['waiting', 'busy', 'idle', 'dormant', 'closed'];
const statusTitle: Record<string, string> = { waiting: 'Needs you', busy: 'Working', idle: 'Ready', dormant: 'Dormant', closed: 'Closed' };

const GROUPING_KEY = 'ochre.agents.grouping';

// A per-viewer convenience: the page works the same when storage isn't there.
function savedGrouping(): Grouping {
  try {
    return localStorage.getItem(GROUPING_KEY) === 'status' ? 'status' : 'task';
  } catch {
    return 'task';
  }
}

interface Props {
  tasks: TaskListItem[];
  /** The agent whose thread this window shows here, if any. */
  thread: string | null;
  onOpenThread: (sessionId: string | null) => void;
  onOpenTask: (taskId: string) => void;
  onError: (message: string) => void;
}

/**
 * Every agent this machine knows (ADR 0023): Ochre's, on a task or not, and Claude sessions started outside Ochre.
 * Grouped by task by default, or by status; New agent starts one with no task, to link later.
 */
export function AgentsView({ tasks, thread, onOpenThread, onOpenTask, onError }: Props) {
  const live = useSessions();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [grouping, setGroupingState] = useState<Grouping>(savedGrouping);
  const [creating, setCreating] = useState(false);
  const [linking, setLinking] = useState<string | null>(null);
  const [forgetting, setForgetting] = useState<SessionSummary | null>(null);

  const setGrouping = (g: Grouping) => {
    setGroupingState(g);
    try {
      localStorage.setItem(GROUPING_KEY, g);
    } catch {
      // Remembering the choice is a convenience only.
    }
  };

  if (thread) return <SessionView key={thread} id={thread} parkNote={tasks.find((t) => t.id === live.find((s) => s.id === thread)?.taskId)?.parkNote ?? null} onError={onError} tasks={tasks} onOpenTask={onOpenTask} />;

  const title = (id: string) => tasks.find((t) => t.id === id)?.title;
  const q = search.trim().toLowerCase();
  const matches = (s: SessionSummary) =>
    !q || [sessionName(s), s.cwd, s.taskId, title(s.taskId) ?? '', s.activity ?? ''].some((v) => v.toLowerCase().includes(q));
  const searched = live.filter(matches);
  const active = filters.find((f) => f.key === filter)!;
  const shown = searched.filter(active.test);

  const groups: { key: string; head: ReactNode; rows: SessionSummary[]; note?: string }[] = [];
  if (grouping === 'task') {
    const onTasks = [...new Set(shown.filter((s) => s.taskId).map((s) => s.taskId))];
    // In the order the task list keeps them; a task the list doesn't have (just deleted) goes last.
    onTasks.sort((a, b) => (tasks.findIndex((t) => t.id === a) + 1 || 1e9) - (tasks.findIndex((t) => t.id === b) + 1 || 1e9));
    for (const id of onTasks)
      groups.push({
        key: id,
        head: (
          <>
            <button className="link agents-task" onClick={() => onOpenTask(id)}>
              {id}
            </button>
            <span>{title(id)}</span>
          </>
        ),
        rows: shown.filter((s) => s.taskId === id),
      });
    groups.push({ key: 'none', head: <h2 className="agents-group-title">No task</h2>, rows: shown.filter((s) => !s.taskId && !s.observed) });
    groups.push({ key: 'outside', head: <h2 className="agents-group-title">Outside Ochre</h2>, rows: shown.filter((s) => !s.taskId && s.observed), note: 'Started in a terminal or another tool. Ochre only reads them.' });
  } else {
    for (const st of statusOrder) groups.push({ key: st, head: <h2 className="agents-group-title">{statusTitle[st]}</h2>, rows: shown.filter((s) => statusOf(s) === st) });
  }

  return (
    <div className="agents-view">
      <div className="agents-head">
        <h1>Agents</h1>
        <span className="grow" />
        <input className="agents-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search agents" aria-label="Search agents" />
        <label className="agents-grouping">
          <span className="muted small">Group by</span>
          <select value={grouping} onChange={(e) => setGrouping(e.target.value as Grouping)}>
            <option value="task">Task</option>
            <option value="status">Status</option>
          </select>
        </label>
        <button className="primary" onClick={() => setCreating(true)}>
          New agent
        </button>
      </div>
      <div className="filters" role="group" aria-label="Show">
        {filters.map((f) => (
          <button key={f.key} className={filter === f.key ? 'chip active' : 'chip'} aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
            {f.label} <span className="n">{searched.filter(f.test).length}</span>
          </button>
        ))}
      </div>

      {live.length === 0 ? (
        <p className="empty">No agents yet. Start one with New agent, or from a task.</p>
      ) : shown.length === 0 ? (
        <p className="empty">No agents match.</p>
      ) : (
        groups
          .filter((g) => g.rows.length > 0)
          .map((g) => (
            <section key={g.key} className="agents-group">
              <div className="agents-group-head">
                {g.head}
                <span className="muted small agents-count">
                  {g.rows.length} {g.rows.length === 1 ? 'agent' : 'agents'}
                </span>
              </div>
              {g.note && <p className="muted small agents-note">{g.note}</p>}
              <ul className="plain">
                {g.rows.map((s) => {
                  const st = statusOf(s);
                  const forgettable = !s.observed && !s.taskId && st === 'dormant';
                  return (
                    <li key={s.id} className="agents-row">
                      <span className={`status status-${st}`}>
                        <span className="dot" />
                        {agentWord(st)}
                      </span>
                      <button className="link agents-name" onClick={() => onOpenThread(s.id)}>
                        {sessionName(s)}
                      </button>
                      <span className="agents-activity muted">{s.activity ?? ''}</span>
                      <PathText path={s.cwd} />
                      {grouping === 'status' && s.taskId && (
                        <button className="link agents-task" title={title(s.taskId)} onClick={() => onOpenTask(s.taskId)}>
                          {s.taskId}
                        </button>
                      )}
                      {s.observed && <span className="tag-outside">outside Ochre</span>}
                      <code className="muted" title={s.id}>
                        {s.id.slice(0, 8)}
                      </code>
                      {!s.taskId && (
                        <button className="link" onClick={() => setLinking(s.id)}>
                          Link to task…
                        </button>
                      )}
                      {forgettable && (
                        <button className="link danger" onClick={() => setForgetting(s)}>
                          Remove…
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
      )}

      <NewAgentDialog
        open={creating}
        tasks={tasks}
        live={live}
        onClose={() => setCreating(false)}
        onStarted={(id) => {
          setCreating(false);
          onOpenThread(id);
        }}
      />
      <LinkTaskDialog sessionId={linking} tasks={tasks} onClose={() => setLinking(null)} onError={onError} />
      <ConfirmDialog
        open={forgetting !== null}
        title={`Remove ${forgetting ? sessionName(forgetting) : 'this agent'}?`}
        confirmLabel="Remove agent"
        danger
        onConfirm={() => {
          if (forgetting) request('sessions.forget', { id: forgetting.id }).catch((e: Error) => onError(e.message));
          setForgetting(null);
        }}
        onClose={() => setForgetting(null)}
      >
        <p>It leaves Ochre's list. It isn't on a task, so nothing else remembers it; its conversation stays where Claude Code keeps it.</p>
      </ConfirmDialog>
    </div>
  );
}

/** The Agents tab's count: agents waiting on you, as the Inbox counts them. */
export function AgentsBadge() {
  const waiting = useSessions().filter((s) => statusOf(s) === 'waiting').length;
  return waiting > 0 ? (
    <span className="inbox-badge" aria-label={`${waiting} need you`}>
      {waiting}
    </span>
  ) : null;
}
