import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Dialog } from '../../Dialog';
import { ChangeLetter } from '../../editor/changeMarks';
import { foldersOf } from '../../sessions/fileLinks';
import type { AppContext } from '../types';
import { lettersOf, useChanges } from './changes';
import { filesParam } from './FilesView';
import { folderList, leaf, loadList, storeVersion, subscribe } from './store';

const MAX = 50;

interface Hit {
  folder: string;
  path: string;
  /** Where the query starts in the file name, or -1 when it matched the path. */
  inName: number;
  inPath: number;
}

// Name starting with the query, then the name holding it, then the path; shorter paths first within each.
function search(lists: { folder: string; paths: string[] }[], query: string): Hit[] {
  const q = query.toLowerCase();
  const hits: (Hit & { rank: number })[] = [];
  for (const { folder, paths } of lists) {
    for (const path of paths) {
      const lower = path.toLowerCase();
      const at = lower.indexOf(q);
      if (at < 0) continue;
      const nameStart = lower.lastIndexOf('/') + 1;
      const inName = lower.indexOf(q, nameStart);
      const rank = inName === nameStart ? 0 : inName >= 0 ? 1 : 2;
      hits.push({ folder, path, inName: inName >= 0 ? inName - nameStart : -1, inPath: at, rank });
    }
  }
  hits.sort((a, b) => a.rank - b.rank || a.path.length - b.path.length || a.path.localeCompare(b.path));
  return hits.slice(0, MAX);
}

function Marked({ text, at, length }: { text: string; at: number; length: number }): ReactNode {
  if (at < 0 || length === 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <b className="goto-mark">{text.slice(at, at + length)}</b>
      {text.slice(at + length)}
    </>
  );
}

/** Ctrl+P: find a file in the task's folders by part of its name or path, and open it in this window's Files view. */
export function GoToFile({ taskId, ctx, onClose }: { taskId: string; ctx: AppContext; onClose: () => void }) {
  useSyncExternalStore(subscribe, storeVersion);
  const task = ctx.tasks.find((t) => t.id === taskId);
  const folders = useMemo(() => (task ? foldersOf(task).map((f) => f.path) : []), [task]);
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const changed = useChanges(taskId).folders;
  const letters = useMemo(() => lettersOf(changed), [changed]);

  useEffect(() => {
    for (const f of folders) loadList(taskId, f);
  }, [taskId, folders]);

  const states = folders.map((f) => ({ folder: f, state: folderList(f) }));
  const ready = states.filter((s) => s.state?.list).map((s) => ({ folder: s.folder, paths: s.state!.list!.paths }));
  const loading = states.some((s) => s.state?.loading && !s.state.list);
  const total = ready.reduce((n, l) => n + l.paths.length, 0);
  const q = query.trim();

  // With nothing typed, the files that changed are the likeliest ones wanted.
  const hits: Hit[] = useMemo(() => {
    if (q) return search(ready, q);
    const recent: Hit[] = [];
    for (const { folder, paths } of ready) {
      const mine = letters.get(folder.replace(/[\\/]+$/, '').toLowerCase());
      for (const p of paths) if (mine?.has(p)) recent.push({ folder, path: p, inName: -1, inPath: -1 });
    }
    return recent.slice(0, MAX);
    // `ready` is rebuilt every render from the store's lists, which change identity only when reloaded; one entry
    // per folder keeps the list a fixed length.
  }, [q, letters, ...states.map((s) => s.state?.list ?? null)]);

  const current = hits[Math.min(at, hits.length - 1)];

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [at, hits]);

  const go = (hit: Hit) => {
    onClose();
    ctx.showView('files', filesParam({ task: taskId, folder: hit.folder, path: hit.path, at: Date.now() }));
  };

  const several = folders.length > 1;
  return (
    <Dialog
      open
      title={task ? `Go to a file in ${task.id}` : 'Go to file'}
      onClose={onClose}
      onSubmit={() => current && go(current)}
      actions={<span className="muted jump-hint">↑ ↓ choose · Enter opens it in Files · Esc closes</span>}
    >
      <div className="goto-query">
        <input
          className="jump-search"
          autoFocus
          placeholder="File name or path"
          aria-label="File name or path"
          aria-controls="goto-results"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setAt(0);
          }}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
            e.preventDefault();
            const step = e.key === 'ArrowDown' ? 1 : -1;
            setAt((i) => Math.max(0, Math.min(hits.length - 1, i + step)));
          }}
        />
        <span className="muted goto-count">
          {loading && total === 0 ? 'Listing files…' : `${total.toLocaleString()} file${total === 1 ? '' : 's'}${several ? ` in ${folders.length} folders` : ''}`}
        </span>
      </div>
      {hits.length === 0 ? (
        <p className="empty">{q ? 'No files match.' : folders.length === 0 ? 'This task has no folders.' : 'Type part of a file name. Changed files show here first.'}</p>
      ) : (
        <ul className="jump-results goto-results" id="goto-results" role="listbox" ref={list}>
          {hits.map((h) => {
            const name = leaf(h.path);
            const dir = h.path.includes('/') ? h.path.slice(0, h.path.lastIndexOf('/')) : '';
            const letter = letters.get(h.folder.replace(/[\\/]+$/, '').toLowerCase())?.get(h.path);
            return (
              <li
                key={`${h.folder}\n${h.path}`}
                role="option"
                aria-selected={h === current}
                className={h === current ? 'selected' : ''}
                title={`${h.folder}\\${h.path.replaceAll('/', '\\')}`}
                onMouseMove={() => setAt(hits.indexOf(h))}
                onClick={() => go(h)}
              >
                <span className="goto-letter">{letter && <ChangeLetter letter={letter} />}</span>
                <span className="goto-name">
                  <Marked text={name} at={h.inName} length={q.length} />
                </span>
                <span className="goto-dir">{h.inName < 0 && h.inPath >= 0 && h.inPath < dir.length ? <Marked text={dir} at={h.inPath} length={Math.min(q.length, dir.length - h.inPath)} /> : dir}</span>
                {several && <span className="goto-folder">{leaf(h.folder)}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
