import { useEffect, useState } from 'react';
import { request, type TaskListItem } from '../bridge';
import { Dialog } from '../Dialog';
import { byTask } from '../tasks/RouteWarning';
import { useSessions } from './useSessions';

interface Props {
  /** The session to link; null when closed. */
  sessionId: string | null;
  tasks: TaskListItem[];
  onClose: () => void;
  onError: (message: string) => void;
}

/**
 * Links a session with no task to one of the open tasks, the ones it looks like it belongs to first (ADR 0023), or
 * moves one on a task to another (ADR 0027), the tasks its folder points at first. Ochre only suggests; the user
 * picks (explicit over magic). One of Ochre's own agents can then use the task, even while it runs; one started
 * outside Ochre stays read-only.
 */
export function LinkTaskDialog({ sessionId, tasks, onClose, onError }: Props) {
  const live = useSessions();
  const session = live.find((s) => s.id === sessionId);
  const moving = !!session?.taskId;
  const suggested = session?.taskId ? byTask(session.elsewhere) : (session?.suggestions ?? []);
  const open = tasks.filter((t) => t.state !== 'done' && t.id !== session?.taskId);
  const ordered = [...suggested.flatMap((g) => open.filter((t) => t.id === g.taskId)), ...open.filter((t) => !suggested.some((g) => g.taskId === t.id))];
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (sessionId) setPicked(ordered[0]?.id ?? null);
    // Only when it opens: the lists refreshing mustn't move the choice.
  }, [sessionId]);

  async function link() {
    if (!sessionId || !picked) return;
    setBusy(true);
    try {
      await request(moving ? 'sessions.move' : 'sessions.bind', { id: sessionId, taskId: picked });
      onClose();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={sessionId !== null}
      title={moving ? `Move to another task` : 'Link to a task'}
      onClose={onClose}
      onSubmit={link}
      actions={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={busy || !picked}>
            {moving ? 'Move' : 'Link'}
          </button>
        </>
      }
    >
      <p className="muted">
        {moving
          ? session?.observed
            ? `It leaves ${session.taskId} and shows on the task you pick. It was started outside Ochre, so Ochre only reads it.`
            : `It leaves ${session?.taskId}. Its ochre task commands go to the task you pick from its next one, even while it runs, and its thread notes the move.`
          : session?.observed
            ? 'It shows on the task. It was started outside Ochre, so Ochre only reads it.'
            : 'It shows on the task, and can read and tick its plan with the ochre task commands from now on.'}
      </p>
      {ordered.length === 0 ? (
        <p className="empty">No open tasks.</p>
      ) : (
        <div className="link-choices" role="radiogroup" aria-label="Task">
          {ordered.map((t) => {
            const why = suggested.find((g) => g.taskId === t.id)?.reason;
            return (
              <label key={t.id} className={picked === t.id ? 'link-choice on' : 'link-choice'}>
                <input type="radio" name="link-task" checked={picked === t.id} onChange={() => setPicked(t.id)} />
                <span className="mono">{t.id}</span>
                <span className="grow">{t.title}</span>
                {why && <span className="muted small">{why}</span>}
              </label>
            );
          })}
        </div>
      )}
    </Dialog>
  );
}
