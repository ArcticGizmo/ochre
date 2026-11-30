import { useEffect, useState } from 'react';
import { request, type SessionSummary, type TaskListItem } from '../bridge';
import { Dialog } from '../Dialog';
import { PathText } from '../PathText';

interface Props {
  open: boolean;
  tasks: TaskListItem[];
  live: SessionSummary[];
  onClose: () => void;
  onStarted: (sessionId: string) => void;
}

const OTHER = '__other__';
const leaf = (p: string) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? p;

/**
 * Starts an agent from the Agents view (ADR 0023): it asks only where, and optionally a task, then opens the empty
 * thread, where the model, effort and permissions are set as for any agent.
 */
export function NewAgentDialog({ open, tasks, live, onClose, onStarted }: Props) {
  const [folder, setFolder] = useState('');
  const [other, setOther] = useState('');
  const [task, setTask] = useState('');
  const [askTrust, setAskTrust] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Folders you've used, newest first: where agents ran, then your open tasks' repos.
  const used = [...live].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).map((s) => ({ path: s.cwd, why: 'last used' }));
  const repos = tasks.filter((t) => t.state !== 'done').flatMap((t) => t.repos.map((r) => ({ path: r, why: t.id })));
  const choices: { path: string; why: string }[] = [];
  for (const c of [...used, ...repos]) if (!choices.some((x) => x.path.toLowerCase() === c.path.toLowerCase())) choices.push(c);
  const shown = choices.slice(0, 8);
  const openTasks = tasks.filter((t) => t.state !== 'done');

  useEffect(() => {
    if (!open) return;
    setFolder(shown[0]?.path ?? OTHER);
    setOther('');
    setTask('');
    setAskTrust(null);
    setError(null);
    // Only when it opens: the agent list changing mustn't move the choice.
  }, [open]);

  const at = folder === OTHER ? other.trim() : folder;

  async function start(trustFolder: boolean) {
    if (!at) return;
    setBusy(true);
    setError(null);
    try {
      const r = await request('sessions.start', { taskId: task || null, cwd: at, name: null, permissionMode: null, firstPrompt: null, trustFolder });
      if (r.needsTrust) setAskTrust(at);
      else if (r.sessionId) onStarted(r.sessionId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function browse() {
    try {
      const picked = await request('folders.pick', { start: other.trim() || null });
      if (picked.path) {
        setOther(picked.path);
        setFolder(OTHER);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (askTrust) {
    return (
      <Dialog
        open={open}
        title="Trust this folder?"
        onClose={onClose}
        onSubmit={() => start(true)}
        actions={
          <>
            <button type="button" onClick={() => setAskTrust(null)}>
              Back
            </button>
            <button type="submit" className="primary" disabled={busy} autoFocus>
              Trust and start
            </button>
          </>
        }
      >
        <p>
          Claude Code hasn't been told to trust <PathText path={askTrust} />. It normally asks before working in a new folder, but not for sessions Ochre starts, so Ochre asks instead.
        </p>
        <p>Only trust folders whose files you'd let Claude read and run. Your answer is saved where Claude Code keeps its own, so it won't ask again for this folder.</p>
        {error && <p className="error">{error}</p>}
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      title="New agent"
      onClose={onClose}
      onSubmit={() => start(false)}
      actions={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={busy || !at}>
            Start agent
          </button>
        </>
      }
    >
      <div className="field">
        <span id="new-agent-where">Where should it work?</span>
        <div className="link-choices" role="radiogroup" aria-labelledby="new-agent-where">
          {shown.map((c) => (
            <label key={c.path} className={folder === c.path ? 'link-choice on' : 'link-choice'}>
              <input type="radio" name="new-agent-folder" checked={folder === c.path} onChange={() => setFolder(c.path)} />
              <strong>{leaf(c.path)}</strong>
              <PathText path={c.path} />
              <span className="muted small">{c.why}</span>
            </label>
          ))}
          <label className={folder === OTHER ? 'link-choice on' : 'link-choice'}>
            <input type="radio" name="new-agent-folder" checked={folder === OTHER} onChange={() => setFolder(OTHER)} />
            <strong>Another folder…</strong>
          </label>
        </div>
        <span className="new-agent-other">
          <input
            className="mono"
            value={other}
            placeholder="C:\path\to\folder"
            aria-label="Folder path"
            onChange={(e) => {
              setOther(e.target.value);
              setFolder(OTHER);
            }}
          />
          <button type="button" onClick={browse}>
            Browse…
          </button>
        </span>
      </div>
      <label className="field">
        <span>Task</span>
        <select value={task} onChange={(e) => setTask(e.target.value)}>
          <option value="">None: link it later</option>
          {openTasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.id} · {t.title}
            </option>
          ))}
        </select>
      </label>
      {error && <p className="error">{error}</p>}
    </Dialog>
  );
}
