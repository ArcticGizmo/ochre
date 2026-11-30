import { useEffect, useState } from 'react';
import { request, type WorktreeDto } from '../bridge';
import { Dialog } from '../Dialog';
import { PathText } from '../PathText';
import { useFolderChoice } from '../worktrees/useFolderChoice';

interface Props {
  open: boolean;
  taskId: string;
  title: string;
  repos: string[];
  worktrees: WorktreeDto[];
  onClose: () => void;
  onStarted: (sessionId: string) => void;
}

/**
 * Starts a controlled Claude session bound to the task and hands its thread over, empty, for the first message.
 * With one folder to work in it starts straight away; otherwise it asks only where. The model, effort and
 * permissions are chosen in the thread, as for any agent. Asks about folder trust when Claude Code would have.
 */
export function StartAgentDialog({ open, taskId, title, repos, worktrees, onClose, onStarted }: Props) {
  // A new worktree is made from the Repos card, so this only chooses among the folders the task has.
  const choice = useFolderChoice({ taskId, title, repos, worktrees, otherPlaceholder: 'C:\\path\\to\\folder', offerNew: false });
  const folders = [...repos, ...worktrees.filter((w) => w.exists).map((w) => w.path)];
  const only = folders.length === 1 ? folders[0] : null;
  const [askTrust, setAskTrust] = useState(false);
  const [cwd, setCwd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(trustFolder: boolean, folder?: string) {
    setBusy(true);
    setError(null);
    try {
      const at = folder ?? (await choice.resolve());
      setCwd(at);
      const result = await request('sessions.start', { taskId, cwd: at, role: null, permissionMode: null, firstPrompt: null, trustFolder });
      if (result.needsTrust) setAskTrust(true);
      else if (result.sessionId) onStarted(result.sessionId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Only when it opens: the task reloads whenever an agent ticks the plan, and that must not restart anything.
  useEffect(() => {
    if (!open) return;
    choice.reset(null);
    setAskTrust(false);
    setError(null);
    if (only) void start(false, only);
  }, [open]);

  if (!open) return null;

  if (askTrust) {
    return (
      <Dialog
        open
        title="Trust this folder?"
        onClose={onClose}
        onSubmit={() => start(true, cwd)}
        actions={
          <>
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary" disabled={busy} autoFocus>
              Trust and start
            </button>
          </>
        }
      >
        <p>
          Claude Code hasn't been told to trust <PathText path={cwd} />. It normally asks before working in a new folder, but not for sessions Ochre starts, so Ochre asks instead.
        </p>
        <p>Only trust folders whose files you'd let Claude read and run. Your answer is saved where Claude Code keeps its own, so it won't ask again for this folder.</p>
        {error && <p className="error">{error}</p>}
      </Dialog>
    );
  }

  // Starting in the task's one folder: nothing to ask, so a dialog shows only if the start is refused.
  if (only) {
    if (!error) return null;
    return (
      <Dialog
        open
        title="The agent didn't start"
        onClose={onClose}
        onSubmit={() => start(false, only)}
        actions={
          <>
            <button type="button" onClick={onClose}>
              Close
            </button>
            <button type="submit" className="primary" disabled={busy}>
              Try again
            </button>
          </>
        }
      >
        <p className="error">{error}</p>
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      title="Where should the agent work?"
      onClose={onClose}
      onSubmit={() => choice.ready && start(false)}
      actions={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={busy || !choice.ready}>
            {busy && choice.isNew ? 'Making worktree...' : 'Start agent'}
          </button>
        </>
      }
    >
      {choice.fields}
      {error && <p className="error">{error}</p>}
    </Dialog>
  );
}
