import { createContext, useContext, type MouseEvent } from 'react';
import type { TaskListItem } from '../bridge';
import type { AppContext, OpenFileAt } from '../modules';

/** What a thread needs to turn paths into links: the tasks' folders, and ways to open files and a folder's history. */
export const FileLinks = createContext<{ tasks: TaskListItem[]; openFile?: AppContext['openFile']; openHistory?: AppContext['openHistory'] }>({ tasks: [] });

/** The task the thread's agent works on, for its tool cards. */
export const ThreadTask = createContext<string | null>(null);

const norm = (p: string) => p.replaceAll('/', '\\').replace(/\\+$/, '').toLowerCase();
const leaf = (p: string) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? p;

/**
 * A task's folders as the host last listed them (ADR 0027): its repos, its worktrees, then checkouts of its repos on
 * branches it owns. For drawing only; the host decides again on every call.
 */
export function foldersOf(task: TaskListItem): { path: string; worktree: boolean }[] {
  return [
    ...task.repos.map((path) => ({ path, worktree: false })),
    ...task.worktrees.map((w) => ({ path: w.path, worktree: true })),
    ...task.checkouts.map((c) => ({ path: c.path, worktree: true })),
  ];
}

// A hint for drawing the link only; the host checks the path again before anything is read.
function inFolders(task: TaskListItem, path: string): boolean {
  const p = norm(path);
  return foldersOf(task).some((f) => p.startsWith(norm(f.path) + '\\'));
}

/** `path` is `folder` or inside it. */
export const pathHolds = (folder: string, path: string) => norm(path) === norm(folder) || norm(path).startsWith(norm(folder) + '\\');

/** The task folder that is `path` or holds it, the deepest when a worktree sits inside a repo. Null outside them all. */
export function taskFolderOf(task: TaskListItem, path: string): { path: string; worktree: boolean } | null {
  return foldersOf(task).filter((f) => pathHolds(f.path, path)).sort((a, b) => b.path.length - a.path.length)[0] ?? null;
}

/** The file a tool call names, and where in it to open, when the tool is one that works on a single file. */
export function toolFile(toolName: string | null, inputJson: string | null): { path: string; at: OpenFileAt; edits: boolean } | null {
  if (!toolName || !inputJson) return null;
  let input: Record<string, unknown>;
  try {
    input = JSON.parse(inputJson) as Record<string, unknown>;
  } catch {
    return null;
  }
  const str = (k: string) => (typeof input[k] === 'string' ? (input[k] as string) : null);
  const firstLine = (text: string | null) => text?.split('\n').find((l) => l.trim() !== '')?.trim() || undefined;
  switch (toolName) {
    case 'Read': {
      const path = str('file_path');
      const offset = typeof input.offset === 'number' && input.offset > 0 ? input.offset : undefined;
      return path ? { path, at: { line: offset }, edits: false } : null;
    }
    case 'Edit': {
      const path = str('file_path');
      return path ? { path, at: { find: firstLine(str('new_string')) }, edits: true } : null;
    }
    case 'MultiEdit': {
      const path = str('file_path');
      const edits = Array.isArray(input.edits) ? (input.edits as { new_string?: unknown }[]) : [];
      const first = typeof edits[0]?.new_string === 'string' ? edits[0].new_string : null;
      return path ? { path, at: { find: firstLine(first) }, edits: true } : null;
    }
    case 'Write': {
      const path = str('file_path');
      return path ? { path, at: {}, edits: true } : null;
    }
    case 'NotebookEdit': {
      const path = str('notebook_path');
      return path ? { path, at: {}, edits: true } : null;
    }
  }
  return null;
}

/** A tool card's file: a link that opens it in this window when it's in the task's folders, else plain text. */
export function ToolPath({ path, at, edits }: { path: string; at: OpenFileAt; edits: boolean }) {
  const { tasks, openFile } = useContext(FileLinks);
  const taskId = useContext(ThreadTask);
  const task = tasks.find((t) => t.id === taskId);
  const name = leaf(path);
  if (!openFile || !task || !taskId || !inFolders(task, path)) {
    return (
      <>
        <span className="tool-path" title={path}>
          {name}
        </span>
        {openFile && task && <span className="muted tool-aside">outside the task's folders</span>}
      </>
    );
  }
  // Inside a card's summary a click would also fold the card.
  const go = (e: MouseEvent, where: OpenFileAt) => {
    e.preventDefault();
    e.stopPropagation();
    openFile(taskId, path, where);
  };
  return (
    <>
      <button type="button" className="link tool-file" title={`${path} · opens in Files${at.line ? ` at line ${at.line}` : ''}`} onClick={(e) => go(e, at)}>
        {name}
      </button>
      {at.line && <span className="muted tool-aside">from line {at.line}</span>}
      {edits && (
        <button type="button" className="link tool-diff" title="Its diff against HEAD, in Files" onClick={(e) => go(e, { diff: true })}>
          Diff
        </button>
      )}
    </>
  );
}
