import { useEffect, useState } from 'react';
import { request, type WorktreeDto, type WorktreeProviderDto } from '../bridge';
import { Dialog } from '../Dialog';
import { NewWorktreeFields, type NewWorktree } from './NewWorktreeFields';
import { defaultBranch } from './useWorktreeProviders';

interface Props {
  open: boolean;
  taskId: string;
  title: string;
  repos: string[];
  worktrees: WorktreeDto[];
  providers: WorktreeProviderDto[];
  onClose: () => void;
}

/**
 * Makes a worktree for the task from one of its repos. It's its own action on the Repos card, so starting an agent
 * or a terminal only ever chooses among folders the task already has.
 */
export function NewWorktreeDialog({ open, taskId, title, repos, worktrees, providers, onClose }: Props) {
  const [value, setValue] = useState<NewWorktree>({ repo: '', provider: '', branch: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The kind the task made last comes first, so a task that uses sprig slots keeps getting them.
  const latest = [...worktrees].sort((a, b) => (b.created ?? '').localeCompare(a.created ?? ''))[0]?.provider;
  const preferred = providers.find((p) => p.id === latest)?.id ?? providers[0]?.id ?? '';
  const wanted: NewWorktree = { ...value, repo: value.repo || repos[0] || '', provider: value.provider || preferred };

  useEffect(() => {
    if (!open) return;
    setValue({ repo: repos[0] ?? '', provider: '', branch: defaultBranch(taskId, title) });
    setError(null);
  }, [open]);

  async function submit() {
    if (!wanted.repo || !wanted.provider || !wanted.branch.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await request('worktrees.create', { taskId, repo: wanted.repo, provider: wanted.provider, branch: wanted.branch.trim() });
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
      title="New worktree"
      onClose={onClose}
      onSubmit={submit}
      actions={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={busy || !wanted.branch.trim()}>
            {busy ? 'Making worktree...' : 'Make worktree'}
          </button>
        </>
      }
    >
      <p className="muted">It's listed under the task's repos. Start an agent or open a terminal there from the task.</p>
      <NewWorktreeFields taskId={taskId} repos={repos} providers={providers} value={wanted} onChange={setValue} />
      {error && <p className="error">{error}</p>}
    </Dialog>
  );
}
