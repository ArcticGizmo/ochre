import type { TaskListItem, TaskRouteDto } from '../bridge';

/** The routes grouped by the task each reaches, in the order the host found them. */
export function byTask(routes: TaskRouteDto[]): { taskId: string; routes: TaskRouteDto[]; reason: string }[] {
  const groups: { taskId: string; routes: TaskRouteDto[]; reason: string }[] = [];
  for (const r of routes) {
    const g = groups.find((x) => x.taskId === r.taskId);
    if (g) {
      g.routes.push(r);
      g.reason += `, ${r.reason}`;
    } else groups.push({ taskId: r.taskId, routes: [r], reason: r.reason });
  }
  return groups;
}

interface Props {
  /** What the warning is about, as the start of a sentence: "This agent", "This terminal". */
  what: string;
  /** The task it's stored on. */
  ownTask: string;
  /** Routes to tasks other than its own (ADR 0027). Nothing is shown when there are none. */
  routes: TaskRouteDto[];
  tasks: TaskListItem[];
  openTask?: (taskId: string) => void;
  onMove: (taskId: string) => void;
  /** Claims the folder's branch for its own task; offered when its own task lists the repo. */
  onClaim?: (repo: string, branch: string) => void;
  onKeep?: () => void;
}

/**
 * The warning a thing gets when its stored task and its folder disagree (ADR 0027: warn, don't prevent). It names
 * each other task and the route that found it, and carries the fixes; nothing waits on the answer.
 */
export function RouteWarning({ what, ownTask, routes, tasks, openTask, onMove, onClaim, onKeep }: Props) {
  if (routes.length === 0) return null;
  const others = byTask(routes);
  const own = tasks.find((t) => t.id === ownTask);
  const claimable = onClaim
    ? routes.find((r) => r.route === 'branch' && r.repo && r.branch && own?.repos.some((repo) => samePath(repo, r.repo!)) && !own.branches.some((b) => b.name === r.branch && samePath(b.repo, r.repo!)))
    : undefined;
  return (
    <p className="warn-line route-warning" role="status">
      {what} is on {ownTask}, but it also points at{' '}
      {others.map((o, i) => (
        <span key={o.taskId}>
          {i > 0 && (i === others.length - 1 ? ' and ' : ', ')}
          {openTask ? (
            <button className="link task-chip" title={tasks.find((t) => t.id === o.taskId)?.title} onClick={() => openTask(o.taskId)}>
              {o.taskId}
            </button>
          ) : (
            o.taskId
          )}{' '}
          ({o.reason})
        </span>
      ))}
      .{' '}
      {others.map((o) => (
        <button key={o.taskId} className="link" onClick={() => onMove(o.taskId)}>
          Move to {o.taskId}
        </button>
      ))}{' '}
      {claimable && (
        <button className="link" title={`${ownTask} owns ${claimable.branch} too; both tasks then show the folder, with a warning to Release it on one`} onClick={() => onClaim!(claimable.repo!, claimable.branch!)}>
          Claim {claimable.branch} for {ownTask}
        </button>
      )}{' '}
      {onKeep && (
        <button className="link" title={`Stay on ${ownTask}; this warning won't come back until its task or folder changes`} onClick={onKeep}>
          Keep
        </button>
      )}
    </p>
  );
}

function samePath(a: string, b: string): boolean {
  const norm = (p: string) => p.replace(/[\\/]+$/, '').replace(/\//g, '\\').toLowerCase();
  return norm(a) === norm(b);
}
