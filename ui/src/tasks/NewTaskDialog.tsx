import { useState } from 'react';
import { request, type TaskDetail } from '../bridge';
import { Dialog } from '../Dialog';
import { PathText } from '../PathText';
import { RepoPicker } from '../worktrees/RepoPicker';

interface Props {
  open: boolean;
  /** Repos on the user's tasks, suggested first in the picker. */
  known: string[];
  onClose: () => void;
  onCreated: (task: TaskDetail) => void;
}

// What the host accepts as a repo; checked here too, so a relative path is caught under the box as it's added.
const absolute = /^(?:[a-z]:[\\/]|\\\\)/i;

/** Takes everything you'd naturally say about a task at once, and saves it in one write. */
export function NewTaskDialog({ open, known, onClose, onCreated }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [repos, setRepos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setTitle('');
    setDescription('');
    setRepos([]);
    setError(null);
  }

  function close() {
    reset();
    onClose();
  }

  async function create() {
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const task = await request('tasks.create', { title: title.trim(), description: description.trim() || null, repos });
      reset();
      onCreated(task);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      title="New task"
      onClose={close}
      onSubmit={create}
      actions={
        <>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={busy || !title.trim()}>
            Create task
          </button>
        </>
      }
    >
      <label className="field">
        <span>Title</span>
        <input autoFocus value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="field">
        <span>Description</span>
        <textarea
          rows={6}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What and why. Markdown; links to tickets, PRs and docs are welcome."
        />
      </label>
      <div className="field">
        <span>Repos</span>
        {repos.length > 0 && (
          <ul className="plain new-task-repos">
            {repos.map((r) => (
              <li key={r}>
                <PathText path={r} />
                <button type="button" className="link" aria-label={`Remove ${r}`} onClick={() => setRepos(repos.filter((x) => x !== r))}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {/* Mounted only while open, so each time starts from an empty box. */}
        {open && (
          <RepoPicker
            repos={repos}
            known={known}
            autoFocus={false}
            onAdd={async (path) => {
              if (!absolute.test(path)) throw new Error(`not an absolute path: ${path}`);
              setRepos((list) => [...list, path]);
            }}
          />
        )}
      </div>
      {error && <p className="error">{error}</p>}
    </Dialog>
  );
}
