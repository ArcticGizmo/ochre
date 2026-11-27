import { useEffect, useSyncExternalStore } from 'react';
import { on, request, type EditorChangeDto, type EditorFolderChangesDto } from '../../bridge';

// Each task's Changes list for this window, shared by the Files view and the task page's links. It follows what the
// user and agents do, never a timer: coming back to the window, an agent's turn ending, a save, or an open file
// changing on disk.

interface Entry {
  folders: EditorFolderChangesDto[] | null;
  error: string | null;
  users: number;
  loading: boolean;
  again: boolean;
}

const entries = new Map<string, Entry>();
const subs = new Set<() => void>();
let ver = 0;

function emit() {
  ver++;
  subs.forEach((s) => s());
}

const subscribe = (cb: () => void) => {
  subs.add(cb);
  return () => {
    subs.delete(cb);
  };
};

/** Asks the host again for a task's changes, if anything in this window shows them. */
export function refreshChanges(taskId: string) {
  const e = entries.get(taskId);
  if (!e || e.users === 0) return;
  if (e.loading) {
    e.again = true;
    return;
  }
  e.loading = true;
  request('editor.changes', { taskId })
    .then((folders) => {
      e.folders = folders;
      e.error = null;
    })
    .catch((err: unknown) => {
      e.error = err instanceof Error ? err.message : String(err);
    })
    .finally(() => {
      e.loading = false;
      emit();
      if (e.again) {
        e.again = false;
        refreshChanges(taskId);
      }
    });
}

const settling = new Map<string, number>();
// A save or an agent's burst of writes raises several events; one list answers them.
function refreshSoon(taskId: string) {
  clearTimeout(settling.get(taskId));
  settling.set(
    taskId,
    window.setTimeout(() => {
      settling.delete(taskId);
      refreshChanges(taskId);
    }, 300),
  );
}

let wired = false;
function wire() {
  if (wired) return;
  wired = true;
  const all = () => entries.forEach((_, id) => refreshChanges(id));
  window.addEventListener('focus', all);
  on('window.shown', all);
  on('editor.changesStale', (e) => refreshChanges(e.taskId));
  on('editor.changed', (e) => refreshSoon(e.taskId));
  on('tasks.changed', (e) => refreshChanges(e.id));
}

export interface ChangesState {
  folders: EditorFolderChangesDto[] | null;
  error: string | null;
}

const none: ChangesState = { folders: null, error: null };

/** The task's changed files in each of its folders; `folders` is null until the first answer. */
export function useChanges(taskId: string | null): ChangesState {
  useSyncExternalStore(subscribe, () => ver);
  useEffect(() => {
    if (!taskId) return;
    wire();
    let e = entries.get(taskId);
    if (!e) entries.set(taskId, (e = { folders: null, error: null, users: 0, loading: false, again: false }));
    e.users++;
    // The first view of a task asks; one shown again later asks too, since what it holds may be old.
    if (e.users === 1) refreshChanges(taskId);
    return () => {
      e.users--;
    };
  }, [taskId]);
  const e = taskId ? entries.get(taskId) : undefined;
  return e ? { folders: e.folders, error: e.error } : none;
}

const lower = (s: string) => s.replace(/[\\/]+$/, '').toLowerCase();

export const sameFolder = (a: string, b: string) => lower(a) === lower(b);

/** The folder's entry in a Changes list, matched as Windows matches paths. */
export const folderChanges = (folders: EditorFolderChangesDto[] | null, folder: string) => folders?.find((f) => sameFolder(f.folder, folder));

/** The change for one file, when the list has it. */
export function changeOf(folders: EditorFolderChangesDto[] | null, folder: string, path: string): EditorChangeDto | undefined {
  return folderChanges(folders, folder)?.changes.find((c) => c.path === path);
}

/** Change letters by folder (lower-cased) and path, as the file tree takes them. */
export function lettersOf(folders: EditorFolderChangesDto[] | null): Map<string, Map<string, string>> {
  const map = new Map<string, Map<string, string>>();
  for (const f of folders ?? []) map.set(lower(f.folder), new Map(f.changes.map((c) => [c.path, c.status])));
  return map;
}

const letterNames: Record<string, string> = {
  M: 'Modified',
  A: 'Added',
  D: 'Deleted',
  R: 'Renamed',
  C: 'Copied',
  T: 'Type changed',
  U: 'Conflict',
  '?': 'Untracked',
};

export const letterName = (letter: string) => letterNames[letter] ?? letter;

/** The colour class for a change letter. */
export const letterClass = (letter: string) => (letter === '?' ? 'letter-new' : letter === 'U' ? 'letter-conflict' : `letter-${letter.toLowerCase()}`);

export const changeCount =(folders: EditorFolderChangesDto[] | null) => folders?.reduce((n, f) => n + f.changes.length, 0) ?? 0;
