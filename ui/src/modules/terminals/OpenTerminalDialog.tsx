import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { request, type ShellProfileDto, type TaskDetail } from '../../bridge';
import { Dialog } from '../../Dialog';
import type { AppContext } from '../types';
import { folderLeaf } from './useTerminals';

interface Props {
  open: boolean;
  /** The task it's opened from, whose folders it offers; null from the Terminals tab. */
  task: TaskDetail | null;
  ctx: AppContext;
  onClose: () => void;
  onOpened: (terminalId: string) => void;
}

const HOME = '';
const OTHER = '__other__';

// Recognisable marks for the shells Ochre finds; an added one shows its initials.
const marks: Record<string, string> = { pwsh: '>_', powershell: 'PS', cmd: 'C:\\', 'git-bash': '$' };
const markOf = (p: ShellProfileDto) =>
  marks[p.id] ??
  p.name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/**
 * Opens a terminal with one click on a shell. It asks where only when there's a choice: a task's folders when it has
 * more than one, or, from the Terminals tab, your home folder, your tasks' repos and any folder. Nothing is typed into
 * the shell, and Keep scrollback is switched on the terminal itself.
 */
export function OpenTerminalDialog({ open, task, ctx, onClose, onOpened }: Props) {
  const [profiles, setProfiles] = useState<ShellProfileDto[] | null>(null);
  const [folder, setFolder] = useState(HOME);
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);

  const folders: { path: string; label: string; worktree?: boolean }[] = task
    ? [...task.repos.map((r) => ({ path: r, label: folderLeaf(r) })), ...task.worktrees.filter((w) => w.exists).map((w) => ({ path: w.path, label: folderLeaf(w.path), worktree: true }))]
    : [...new Set(ctx.tasks.filter((t) => t.state !== 'done').flatMap((t) => t.repos))].map((r) => ({ path: r, label: folderLeaf(r) }));
  // A task with no folders, and the Terminals tab, also offer home and any folder.
  const choices = task && folders.length > 0 ? folders : [{ path: HOME, label: 'Home folder' }, ...folders, { path: OTHER, label: 'Another folder…' }];

  useEffect(() => {
    if (!open) return;
    setError(null);
    setOther('');
    setFolder(choices[0].path);
    setProfiles(null);
    request('terminals.profiles', {})
      .then(setProfiles)
      .catch((e: Error) => setError(e.message));
    // Only when it opens: the task reloading mustn't move the choice.
  }, [open]);

  async function openShell(profile: string) {
    if (busy) return;
    const at = folder === OTHER ? other.trim() : folder;
    if (folder === OTHER && !at) {
      setError('Type the folder to open it in.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const t = await request('terminals.open', { profile, folder: at, taskId: task?.id ?? null, startupCommand: null, cols: 120, rows: 30, keepScrollback: true });
      onOpened(t.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Arrow keys move between tiles, as in a grid; Enter and Space open the focused one.
  function move(e: KeyboardEvent) {
    const tiles = Array.from(grid.current?.querySelectorAll<HTMLButtonElement>('button.shell-tile') ?? []);
    const at = tiles.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    const columns = Math.max(1, Math.round((grid.current?.clientWidth ?? 1) / (tiles[0]?.offsetWidth || 1)));
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    tiles[Math.min(tiles.length - 1, Math.max(0, at + step))]?.focus();
  }

  return (
    <Dialog
      open={open}
      title="Open a terminal"
      onClose={onClose}
      actions={
        <>
          {ctx.openSettings && (
            <button type="button" className="link shell-settings-link" onClick={() => (onClose(), ctx.openSettings?.())}>
              Add or hide shells in Settings
            </button>
          )}
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </>
      }
    >
      {task && (
        <p className="muted shell-for">
          for <span className="mono">{task.id}</span> {task.title}
        </p>
      )}
      {choices.length > 1 && (
        <div className="field">
          <span id="terminal-in">In</span>
          <div className="segmented" role="radiogroup" aria-labelledby="terminal-in">
            {choices.map((c) => (
              <button key={c.path} type="button" role="radio" aria-checked={folder === c.path} className={folder === c.path ? 'segmented-option on' : 'segmented-option'} title={c.path || undefined} onClick={() => setFolder(c.path)}>
                {c.label}
                {'worktree' in c && c.worktree && <small className="muted"> worktree</small>}
              </button>
            ))}
          </div>
          {folder === OTHER && <input className="mono" value={other} onChange={(e) => setOther(e.target.value)} placeholder="C:\path\to\folder" aria-label="Folder path" autoFocus />}
        </div>
      )}
      {profiles === null && !error && <p className="muted">Looking for shells…</p>}
      {profiles?.length === 0 && <p className="muted">No shells to offer. Add one, or show a hidden one, in Settings.</p>}
      <div className="shell-grid" role="group" aria-label="Shells" ref={grid} onKeyDown={move}>
        {profiles?.map((p, i) => (
          <button key={p.id} type="button" className="shell-tile" disabled={busy} autoFocus={i === 0 && folder !== OTHER} title={p.program} onClick={() => openShell(p.id)}>
            <span className={`shell-mark mark-${i % 6}`} aria-hidden="true">
              {markOf(p)}
            </span>
            <span className="shell-name">{p.name}</span>
            {p.added ? <span className="shell-added">added</span> : <span className="shell-program">{p.program}</span>}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
    </Dialog>
  );
}
