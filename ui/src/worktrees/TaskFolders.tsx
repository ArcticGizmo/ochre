import { useState } from 'react';
import type { WorktreeDto } from '../bridge';
import type { AppContext, FolderStatuses } from '../modules';
import { PathText } from '../PathText';
import { RemoveWorktreeDialog } from './RemoveWorktreeDialog';
import { useWorktreeProviders } from './useWorktreeProviders';

interface FolderStatusProps {
  statuses: FolderStatuses;
  taskId: string;
  path: string;
  worktree?: boolean;
  ctx?: AppContext;
}

/** What the running modules say about one folder (its git branch and changes, say); nothing with them all off. */
export function FolderStatus({ statuses, taskId, path, worktree, ctx }: FolderStatusProps) {
  return (
    <>
      {statuses.map(({ id, Status }) => (
        <Status key={id} taskId={taskId} path={path} worktree={worktree} ctx={ctx} />
      ))}
    </>
  );
}

interface Props {
  taskId: string;
  repos: string[];
  worktrees: WorktreeDto[];
  statuses: FolderStatuses;
  ctx: AppContext;
  onSaveRepos: (repos: string[]) => void;
}

/** The task's repos and the worktrees made for it, each with what the modules know about it. Repos are added from the card's + (AddRepoDialog). */
export function TaskFolders({ taskId, repos, worktrees, statuses, ctx, onSaveRepos }: Props) {
  const [removing, setRemoving] = useState<WorktreeDto | null>(null);
  const providers = useWorktreeProviders();

  return (
    <div className="repos">
      {repos.length === 0 && <p className="empty">No repos yet. Agents need one to start in: add one with +.</p>}
      <ul className="plain">
        {repos.map((r) => (
          <li key={r}>
            <PathText path={r} />
            <FolderStatus statuses={statuses} taskId={taskId} path={r} ctx={ctx} />
            <button className="link" onClick={() => onSaveRepos(repos.filter((x) => x !== r))}>
              Remove
            </button>
          </li>
        ))}
        {worktrees.map((w) => {
          const provider = providers.find((p) => p.id === w.provider);
          return (
            <li key={w.path}>
              <span className="kind" title={`${w.provider}${w.key ? ` ${w.key}` : ''}, from ${w.repo}`}>
                {provider?.name ?? 'worktree'}
              </span>
              <PathText path={w.path} />
              {w.exists ? <FolderStatus statuses={statuses} taskId={taskId} path={w.path} worktree ctx={ctx} /> : <span className="muted">folder gone</span>}
              {/* With the module that owns it off, it's a plain folder: show the branch it was recorded with. */}
              {!provider && w.branch && <code className="muted">{w.branch}</code>}
              <button className="link" onClick={() => setRemoving(w)}>
                {provider ? 'Remove...' : 'Unlink...'}
              </button>
            </li>
          );
        })}
      </ul>
      <RemoveWorktreeDialog taskId={taskId} worktree={removing} onClose={() => setRemoving(null)} />
    </div>
  );
}
