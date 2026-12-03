import { request, type TaskListItem, type TerminalDto } from '../../bridge';
import { RouteWarning } from '../../tasks/RouteWarning';

/** A terminal whose folder points at another task than the one it's on: Move it there, or Keep it (remembered). */
export function TerminalRouteWarning({ terminal, tasks, openTask, onError }: { terminal: TerminalDto; tasks: TaskListItem[]; openTask?: (taskId: string) => void; onError: (m: string) => void }) {
  if (!terminal.taskId) return null;
  const fail = (e: Error) => onError(e.message);
  return (
    <RouteWarning
      what="This terminal"
      ownTask={terminal.taskId}
      routes={terminal.elsewhere}
      tasks={tasks}
      openTask={openTask}
      onMove={(taskId) => void request('terminals.setTask', { id: terminal.id, taskId }).catch(fail)}
      onKeep={() => void request('terminals.keepTask', { id: terminal.id }).catch(fail)}
    />
  );
}
