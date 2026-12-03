import { useEffect, useMemo, useState } from 'react';
import { request, type RepoBranchDto } from '../bridge';
import { Dialog } from '../Dialog';

interface Props {
  taskId: string;
  /** The repo to claim a branch in; null keeps the dialog closed. */
  repo: string | null;
  onClose: () => void;
  onError: (m: string) => void;
}

/**
 * Claim a branch of one of the task's repos (ADR 0027): every checkout of it, wherever it is, becomes one of the
 * task's folders. The default branch isn't offered, since every task on the repo shares it. A branch another task owns
 * can still be claimed; both then show a warning (warn, don't prevent).
 */
export function ClaimBranchDialog({ taskId, repo, onClose, onError }: Props) {
  const [branches, setBranches] = useState<RepoBranchDto[] | null>(null);
  const [filter, setFilter] = useState('');
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setBranches(null);
    setFilter('');
    setPick(null);
    if (!repo) return;
    request('tasks.repoBranches', { taskId, repo })
      .then(setBranches)
      .catch((e: Error) => onError(e.message));
  }, [taskId, repo, onError]);

  const shown = useMemo(() => {
    const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
    return (branches ?? []).filter((b) => !b.isDefault && words.every((w) => b.name.toLowerCase().includes(w)));
  }, [branches, filter]);
  const defaultName = branches?.find((b) => b.isDefault)?.name;

  async function claim() {
    if (!repo || !pick) return;
    setBusy(true);
    try {
      await request('tasks.claimBranch', { taskId, repo, branch: pick });
      onClose();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const name = repo?.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? '';
  return (
    <Dialog
      open={repo !== null}
      title={`Claim a branch of ${name}`}
      onClose={onClose}
      onSubmit={() => void claim()}
      actions={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!pick || busy}>
            Claim
          </button>
        </>
      }
    >
      <p className="muted">Every checkout of the branch, wherever it is or whoever made it, becomes one of {taskId}'s folders: in Git, Files and Changes.</p>
      <input className="claim-filter" aria-label="Find a branch" placeholder="Find a branch" value={filter} autoFocus onChange={(e) => setFilter(e.target.value)} />
      {branches === null ? (
        <p className="muted">Reading the branches…</p>
      ) : shown.length === 0 ? (
        <p className="empty">{branches.length === 0 ? `${name} has no local branches Ochre can read.` : 'No branch matches.'}</p>
      ) : (
        <ul className="plain claim-list" role="listbox" aria-label="Branches">
          {shown.map((b) => (
            <li key={b.name}>
              <label className={b.owned ? 'muted' : undefined}>
                <input type="radio" name="claim-branch" disabled={b.owned} checked={pick === b.name} onChange={() => setPick(b.name)} />
                <code>{b.name}</code>
                {b.owned && <span className="muted"> owned by this task</span>}
                {b.ownedBy.length > 0 && <span className="muted"> also on {b.ownedBy.join(', ')}</span>}
              </label>
            </li>
          ))}
        </ul>
      )}
      {defaultName && <p className="muted small">{defaultName}, the default branch, isn't listed: every task on {name} shares it through the main checkout.</p>}
    </Dialog>
  );
}
