import { useEffect, useState } from 'react';
import { request, type ExistingWorktreesDto } from '../bridge';
import { Dialog } from '../Dialog';

const leaf = (p: string) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? p;

interface Props {
  open: boolean;
  taskId: string;
  repos: string[];
  onClose: () => void;
}

/**
 * Takes on a checkout that already exists (made in a terminal, in sprig, or for another task). The host says which
 * module owns each folder, so a sprig slot is recorded as a slot and is given back to sprig, never deleted by git.
 */
export function LinkWorktreeDialog({ open, taskId, repos, onClose }: Props) {
  const [repo, setRepo] = useState('');
  const [found, setFound] = useState<ExistingWorktreesDto | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chosenRepo = repo || repos[0] || '';

  useEffect(() => {
    if (!open) return;
    setRepo(repos[0] ?? '');
    setError(null);
  }, [open]);

  useEffect(() => {
    if (!open || !chosenRepo) return;
    setFound(null);
    setPicked(null);
    let alive = true;
    request('worktrees.existing', { taskId, repo: chosenRepo })
      .then((f) => {
        if (!alive) return;
        setFound(f);
        const usable = f.worktrees.filter((w) => !w.unavailable);
        if (usable.length === 1) setPicked(usable[0].path);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [open, taskId, chosenRepo]);

  const blocked = !found || found.problems.length > 0 || !picked;

  async function link() {
    if (blocked || !picked) return;
    setBusy(true);
    setError(null);
    try {
      await request('worktrees.link', { taskId, repo: chosenRepo, path: picked });
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      title="Link a worktree"
      onClose={onClose}
      onSubmit={link}
      actions={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={busy || blocked}>
            Link worktree
          </button>
        </>
      }
    >
      <p className="muted">A checkout of one of the task's repos that already exists. It's listed under the task's repos, and agents and terminals can start there.</p>
      {repos.length > 1 && (
        <label className="field">
          <span>Of repo</span>
          <select value={chosenRepo} onChange={(e) => setRepo(e.target.value)}>
            {repos.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
      )}
      {!found && !error && <p className="muted">Looking for worktrees...</p>}
      {found?.problems.map((p) => (
        <p key={p} className="warn-line">
          {p}. Nothing can be linked until every kind of worktree can be checked.
        </p>
      ))}
      {found && found.worktrees.length === 0 && found.problems.length === 0 && <p className="empty">This repo has no other worktrees. Make one with New worktree.</p>}
      {found && found.worktrees.length > 0 && (
        <div className="link-choices" role="radiogroup" aria-label="Worktrees">
          {found.worktrees.map((w) => (
            <label key={w.path} className={`link-choice${picked === w.path ? ' on' : ''}${w.unavailable ? ' off' : ''}`} title={w.path}>
              <input type="radio" name="link-worktree" disabled={!!w.unavailable} checked={picked === w.path} onChange={() => setPicked(w.path)} />
              <span className="grow link-worktree-text">
                <span>
                  <strong>{leaf(w.path)}</strong> {w.branch ? <code>{w.branch}</code> : <span className="muted">detached</span>}
                </span>
                <span className="muted small">
                  {w.providerName}
                  {w.key ? ` ${w.key}` : ''}
                  {w.unavailable ? `: ${w.unavailable}` : ''}
                </span>
              </span>
            </label>
          ))}
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </Dialog>
  );
}
