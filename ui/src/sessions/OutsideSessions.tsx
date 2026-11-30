import { request, type SessionSummary } from '../bridge';
import { PathText } from '../PathText';
import { sessionName } from '../tasks/present';

const link = (sessionId: string, taskId: string, onError: (m: string) => void) =>
  request('sessions.bind', { id: sessionId, taskId }).catch((e: Error) => onError(e.message));

interface SuggestionProps {
  taskId: string;
  live: SessionSummary[];
  onOpen: (sessionId: string) => void;
  onError: (message: string) => void;
}

/** On a task: sessions with no task (outside Ochre, or Ochre's own) that look like they belong to it, one click to link each. */
export function LinkSuggestions({ taskId, live, onOpen, onError }: SuggestionProps) {
  const candidates = live.filter((s) => !s.taskId && s.suggestions.some((g) => g.taskId === taskId));
  if (candidates.length === 0) return null;
  return (
    <>
      {candidates.map((s) => (
        <div key={s.id} className="review-bar suggest-bar">
          <span>
            {s.observed ? 'A Claude session' : <>An agent with no task, {sessionName(s)},</>} in <PathText path={s.cwd} />
            {s.branch && (
              <>
                {' '}
                on <code>{s.branch}</code>
              </>
            )}{' '}
            looks related ({s.suggestions.find((g) => g.taskId === taskId)?.reason}).
          </span>
          <button className="link" onClick={() => onOpen(s.id)}>
            Open
          </button>
          <button onClick={() => link(s.id, taskId, onError)}>Link to this task</button>
        </div>
      ))}
    </>
  );
}
