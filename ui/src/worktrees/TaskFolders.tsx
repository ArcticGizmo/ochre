import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { on, request, type OwnedBranchDto, type RepoCheckoutDto, type RepoViewDto, type WorktreeDto } from '../bridge';
import type { AppContext, FolderStatuses } from '../modules';
import { PathText } from '../PathText';
import { ClaimBranchDialog } from './ClaimBranchDialog';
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

/**
 * The task's repos as the host sees them now (ADR 0027): each repo's checkouts with their owners, and the branches
 * the task owns. Follows what changes them: the task, an agent's turn, coming back to the window.
 */
function useRepoViews(taskId: string, onError: (m: string) => void): RepoViewDto[] | null {
  const [views, setViews] = useState<RepoViewDto[] | null>(null);
  const load = useCallback(() => {
    request('tasks.repos', { id: taskId })
      .then(setViews)
      .catch((e: Error) => onError(e.message));
  }, [taskId, onError]);
  useEffect(() => {
    load();
    const offTasks = on('tasks.changed', (e) => e.id === taskId && load());
    const offGit = on('git.changed', (e) => e.taskId === taskId && load());
    window.addEventListener('focus', load);
    return () => {
      offTasks();
      offGit();
      window.removeEventListener('focus', load);
    };
  }, [taskId, load]);
  return views;
}

const leaf = (p: string) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? p;

interface Props {
  taskId: string;
  repos: string[];
  statuses: FolderStatuses;
  ctx: AppContext;
  onSaveRepos: (repos: string[]) => void;
}

/** The Repos card: each repo, the branches the task owns in it, and its checkouts. Repos are added from the card's +. */
export function TaskFolders({ taskId, repos, statuses, ctx, onSaveRepos }: Props) {
  const views = useRepoViews(taskId, ctx.onError);
  const providers = useWorktreeProviders();
  const [removing, setRemoving] = useState<WorktreeDto | null>(null);
  const [claimingIn, setClaimingIn] = useState<string | null>(null);
  const [othersOpen, setOthersOpen] = useState<Record<string, boolean>>({});

  const act = (p: Promise<unknown>) => p.catch((e: Error) => ctx.onError(e.message));
  const claim = (repo: string, branch: string) => act(request('tasks.claimBranch', { taskId, repo, branch }));
  const release = (repo: string, branch: string) => act(request('tasks.releaseBranch', { taskId, repo, branch }));
  const rename = (repo: string, from: string, to: string) => act(request('tasks.renameBranch', { taskId, repo, from, to }));

  if (repos.length === 0 && !views?.length) return <p className="empty">No repos yet. Agents need one to start in: add one with +.</p>;
  // Until the host answers, the repos the task lists.
  const shown: RepoViewDto[] = views ?? repos.map((repo) => ({ repo, onTask: true, exists: true, branch: null, defaultBranch: null, checkouts: [], branches: [] }));

  return (
    <div className="repos">
      {shown.map((v) => {
        const mine = v.checkouts.filter((c) => c.kind !== 'other');
        const others = v.checkouts.filter((c) => c.kind === 'other');
        const open = othersOpen[v.repo] ?? false;
        return (
          <div key={v.repo} className="repo-block">
            <div className="repo-row">
              <PathText path={v.repo} />
              {v.onTask ? <FolderStatus statuses={statuses} taskId={taskId} path={v.repo} ctx={ctx} /> : <span className="muted">not one of the task's repos now</span>}
              {!v.exists && <span className="muted">folder gone</span>}
              <span className="spacer" />
              {v.onTask && v.exists && (
                <button className="link" onClick={() => setClaimingIn(v.repo)}>
                  Claim branch…
                </button>
              )}
              {v.onTask && (
                <button className="link" onClick={() => onSaveRepos(repos.filter((x) => x !== v.repo))}>
                  Remove
                </button>
              )}
            </div>

            {v.branches.length > 0 && (
              <div className="owned-branches">
                <span className="muted">Branches</span>
                {v.branches.map((b) => (
                  <code key={b.name} className={`owned-branch${branchTrouble(b) ? ' trouble' : ''}`} title={b.claimed ? 'Claimed for this task' : 'The branch of a worktree this task made'}>
                    {b.name}
                  </code>
                ))}
              </div>
            )}
            {v.branches.map((b) => (
              <BranchWarnings key={b.name} b={b} repo={v.repo} ctx={ctx} onRelease={() => release(v.repo, b.name)} onRename={(to) => rename(v.repo, b.name, to)} />
            ))}

            {mine.length > 0 && (
              <ul className="plain checkouts">
                {mine.map((c) => (
                  <CheckoutRow key={c.path} c={c} taskId={taskId} statuses={statuses} ctx={ctx}>
                    {c.recorded && (
                      <button className="link" onClick={() => setRemoving(c.recorded)}>
                        {providers.some((p) => p.id === c.recorded?.provider) ? 'Remove...' : 'Unlink...'}
                      </button>
                    )}
                  </CheckoutRow>
                ))}
              </ul>
            )}
            {mine
              .filter((c) => c.nowOn)
              .map((c) => (
                <p key={`moved-${c.path}`} className="warn-line">
                  {leaf(c.path)} is now on <code>{c.nowOn}</code>, not <code>{c.recorded?.branch}</code> it was made on.{' '}
                  {c.branch && c.branch !== v.defaultBranch && !v.branches.some((b) => b.name === c.branch) && (
                    <button className="link" onClick={() => claim(v.repo, c.branch!)}>
                      Claim {c.branch}
                    </button>
                  )}
                </p>
              ))}

            {others.length > 0 && (
              <>
                <button className="link others-toggle" aria-expanded={open} onClick={() => setOthersOpen((o) => ({ ...o, [v.repo]: !open }))}>
                  {open ? '▾' : '▸'} {others.length} other checkout{others.length === 1 ? '' : 's'} of {leaf(v.repo)}
                </button>
                {open && (
                  <ul className="plain checkouts others">
                    {others.map((c) => (
                      <CheckoutRow key={c.path} c={c} taskId={taskId} statuses={statuses} ctx={ctx}>
                        {c.ownedBy.length > 0 ? (
                          c.ownedBy.map((id) => (
                            <button key={id} className="link task-chip" onClick={() => ctx.openTask(id)}>
                              on {id}
                            </button>
                          ))
                        ) : (
                          <span className="muted">no task</span>
                        )}
                        {c.branch && c.branch !== v.defaultBranch && (
                          <button className="link" title={`This task owns ${c.branch}, so this checkout becomes one of its folders`} onClick={() => claim(v.repo, c.branch!)}>
                            Claim
                          </button>
                        )}
                      </CheckoutRow>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        );
      })}
      <RemoveWorktreeDialog taskId={taskId} worktree={removing} onClose={() => setRemoving(null)} />
      <ClaimBranchDialog taskId={taskId} repo={claimingIn} onClose={() => setClaimingIn(null)} onError={ctx.onError} />
    </div>
  );
}

const branchTrouble = (b: OwnedBranchDto) => !b.exists || b.alsoOwnedBy.length > 0 || (b.isDefault && b.claimed);

function CheckoutRow({ c, taskId, statuses, ctx, children }: { c: RepoCheckoutDto; taskId: string; statuses: FolderStatuses; ctx: AppContext; children?: ReactNode }) {
  return (
    <li>
      <span className="kind" title={c.kind === 'found' ? `On ${c.branch}, a branch this task owns` : c.recorded ? `${c.recorded.provider}${c.recorded.key ? ` ${c.recorded.key}` : ''}` : undefined}>
        {c.label}
      </span>
      <PathText path={c.path} />
      {c.kind !== 'other' && c.exists ? (
        <FolderStatus statuses={statuses} taskId={taskId} path={c.path} worktree ctx={ctx} />
      ) : (
        c.branch && <code className="muted">{c.branch}</code>
      )}
      {!c.exists && <span className="muted">folder gone</span>}
      <span className="spacer" />
      {children}
    </li>
  );
}

/** What's wrong with an owned branch, each with the action that would settle it. Nothing is blocked meanwhile. */
function BranchWarnings({ b, repo, ctx, onRelease, onRename }: { b: OwnedBranchDto; repo: string; ctx: AppContext; onRelease: () => void; onRename: (to: string) => void }) {
  const releaseButton = b.claimed && (
    <button className="link" onClick={onRelease}>
      Release
    </button>
  );
  return (
    <>
      {!b.exists && (
        <p className="warn-line">
          <code>{b.name}</code> isn't in {leaf(repo)} any more
          {b.renamedTo.length > 0 ? (
            <>
              ; it looks renamed.{' '}
              {b.claimed &&
                b.renamedTo.map((to) => (
                  <button key={to} className="link" onClick={() => onRename(to)}>
                    Rename to {to}
                  </button>
                ))}{' '}
            </>
          ) : (
            '. '
          )}
          {releaseButton}
        </p>
      )}
      {b.alsoOwnedBy.length > 0 && (
        <p className="warn-line">
          <code>{b.name}</code> is also owned by{' '}
          {b.alsoOwnedBy.map((id) => (
            <button key={id} className="link task-chip" onClick={() => ctx.openTask(id)}>
              {id}
            </button>
          ))}
          , so its checkouts show on both. {releaseButton}
        </p>
      )}
      {b.isDefault && b.claimed && (
        <p className="warn-line">
          <code>{b.name}</code> is {leaf(repo)}'s default branch, which every task on the repo shares through its main checkout. {releaseButton}
        </p>
      )}
    </>
  );
}
