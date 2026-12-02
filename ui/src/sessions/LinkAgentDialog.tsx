import { useEffect, useState } from 'react';
import { request } from '../bridge';
import { Dialog } from '../Dialog';
import { PathText } from '../PathText';
import { agentWord, sessionName, statusOf } from '../tasks/present';
import { useSessions } from './useSessions';

interface Props {
  open: boolean;
  taskId: string;
  onClose: () => void;
}

/**
 * The other side of LinkTaskDialog: from a task, pick an agent or outside session that has no task yet (ADR 0023).
 * The ones whose folder or branch point at this task come first, with the reason; the user still picks.
 */
export function LinkAgentDialog({ open, taskId, onClose }: Props) {
  const live = useSessions();
  const [picked, setPicked] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unlinked = live.filter((s) => s.taskId === '');
  const reason = (s: (typeof unlinked)[number]) => s.suggestions.find((g) => g.taskId === taskId)?.reason;
  const ordered = [...unlinked.filter((s) => reason(s)), ...unlinked.filter((s) => !reason(s))];
  const q = query.trim().toLowerCase();
  const shown = q ? ordered.filter((s) => [sessionName(s), s.cwd, s.branch ?? '', s.id].some((t) => t.toLowerCase().includes(q))) : ordered;

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setError(null);
    setPicked(ordered.find((s) => reason(s))?.id ?? null);
    // Only when it opens: the list refreshing mustn't move the choice.
  }, [open]);

  async function link() {
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      await request('sessions.bind', { id: picked, taskId });
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const chosen = unlinked.find((s) => s.id === picked);

  return (
    <Dialog
      open={open}
      title="Link an existing agent"
      onClose={onClose}
      onSubmit={link}
      actions={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={busy || !chosen}>
            Link agent
          </button>
        </>
      }
    >
      <p className="muted">
        {chosen?.observed
          ? 'It shows on the task. It was started outside Ochre, so Ochre only reads it.'
          : "An agent or session that isn't on a task yet. One of Ochre's own agents can read and tick this task's plan from then on; one started outside Ochre stays read-only."}
      </p>
      {unlinked.length === 0 ? (
        <p className="empty">Every agent Ochre knows about is already on a task.</p>
      ) : (
        <>
          <input className="link-agent-search" type="search" placeholder={`Search ${unlinked.length} agents`} value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="link-choices" role="radiogroup" aria-label="Agent">
            {shown.map((s) => {
              const status = statusOf(s);
              const why = reason(s);
              return (
                <label key={s.id} className={picked === s.id ? 'link-choice on' : 'link-choice'} title={s.cwd}>
                  <input type="radio" name="link-agent" checked={picked === s.id} onChange={() => setPicked(s.id)} />
                  <span className={`status status-${status}`}>
                    <span className="dot" />
                    {agentWord(status)}
                  </span>
                  <span className="grow link-worktree-text">
                    <span>
                      <strong>{sessionName(s)}</strong> {s.branch && <code>{s.branch}</code>} {s.observed && <span className="tag-outside">outside Ochre</span>}
                    </span>
                    <span className="muted small">
                      <PathText path={s.cwd} />
                      {why ? ` · ${why}` : ''}
                    </span>
                  </span>
                </label>
              );
            })}
            {shown.length === 0 && <p className="empty">No agent matches.</p>}
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </Dialog>
  );
}
