import { request, type TaskListItem, type TaskRouteDto } from '../bridge';
import { RouteWarning } from '../tasks/RouteWarning';

interface Props {
  session: { id: string; taskId: string; elsewhere: TaskRouteDto[] };
  tasks: TaskListItem[];
  openTask?: (taskId: string) => void;
  onError: (message: string) => void;
}

/** An agent whose folder is another task's worktree or on another task's branch: Move it there, or Claim the branch. */
export function AgentRouteWarning({ session, tasks, openTask, onError }: Props) {
  if (!session.taskId) return null;
  const fail = (e: Error) => onError(e.message);
  return (
    <RouteWarning
      what="This agent"
      ownTask={session.taskId}
      routes={session.elsewhere}
      tasks={tasks}
      openTask={openTask}
      onMove={(taskId) => void request('sessions.move', { id: session.id, taskId }).catch(fail)}
      onClaim={(repo, branch) => void request('tasks.claimBranch', { taskId: session.taskId, repo, branch }).catch(fail)}
    />
  );
}
