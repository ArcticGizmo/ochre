import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { request, type FolderSuggestionDto } from '../bridge';
import { PathText } from '../PathText';

interface Props {
  /** The task's repos now, left out of the suggestions. */
  repos: string[];
  /** Repos on the user's other tasks, suggested first. */
  known: string[];
  onAdd: (path: string) => void;
  onError: (message: string) => void;
}

type Option = FolderSuggestionDto & { group: 'known' | 'folder' };

const trailing = /[\\/]+$/;
const samePath = (a: string, b: string) => a.replace(trailing, '').toLowerCase() === b.replace(trailing, '').toLowerCase();
const lastPart = (p: string) => p.replace(trailing, '').split(/[\\/]/).pop() || p;
// A drive root keeps its separator ("C:\"); any other folder is added without one.
const clean = (p: string) => (/^[a-z]:[\\/]?$/i.test(p) ? p : p.replace(trailing, ''));
const parentOf = (p: string) => (/[\\/]/.test(p) ? p.slice(0, Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/')) + 1) : '');

/**
 * Adds a repo to a task (ADR 0018): a path box that completes folder names as you type, suggests the repos on your
 * other tasks, and marks git checkouts, plus Browse… for the Windows folder picker. Nothing is added until you pick.
 */
export function RepoPicker({ repos, known, onAdd, onError }: Props) {
  const [text, setText] = useState('');
  const [folders, setFolders] = useState<FolderSuggestionDto[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const asked = useRef(0);

  // The host lists the folders under what's typed; only the answer to the latest keystroke is kept.
  useEffect(() => {
    if (!open) return;
    const n = ++asked.current;
    const t = setTimeout(() => {
      request('folders.complete', { text: text.trim() })
        .then((f) => n === asked.current && setFolders(f))
        .catch(() => n === asked.current && setFolders([]));
    }, 120);
    return () => clearTimeout(t);
  }, [text, open]);

  const q = text.trim().toLowerCase();
  const fromTasks: Option[] = known
    .filter((k) => !repos.some((r) => samePath(r, k)) && (q === '' || k.toLowerCase().includes(q)))
    .slice(0, 6)
    .map((k) => ({ path: k, name: lastPart(k), isRepo: true, group: 'known' }));
  const options: Option[] = [
    ...fromTasks,
    ...folders.filter((f) => !fromTasks.some((k) => samePath(k.path, f.path)) && !repos.some((r) => samePath(r, f.path))).map((f) => ({ ...f, group: 'folder' as const })),
  ];
  const showing = open && options.length > 0;

  function add(path: string) {
    const p = clean(path.trim().replace(/^"|"$/g, ''));
    if (!p) return;
    if (!repos.some((r) => samePath(r, p))) onAdd(p);
    setText('');
    setActive(-1);
  }

  // Into a folder, to keep going down: its own folders are listed next.
  function enter(path: string) {
    setText(/[\\/]$/.test(path) ? path : path + '\\');
    setActive(-1);
    input.current?.focus();
  }

  const choose = (o: Option) => (o.isRepo || o.group === 'known' ? add(o.path) : enter(o.path));

  async function browse() {
    try {
      const picked = await request('folders.pick', { start: parentOf(text.trim()) || null });
      if (picked.path) add(picked.path);
    } catch (e) {
      onError((e as Error).message);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (showing && active >= 0) add(options[active].path);
      else add(text);
    } else if (e.key === 'Tab' && !e.shiftKey && showing && q !== '') {
      // Completes like a shell: into the highlighted folder, or the first one.
      e.preventDefault();
      enter(options[Math.max(active, 0)].path);
    } else if (e.key === 'Escape' && showing) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <div className="repo-picker">
      <div className="repo-picker-row">
        <input
          ref={input}
          role="combobox"
          aria-label="Add a repo"
          aria-expanded={showing}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showing && active >= 0 ? `${listId}-${active}` : undefined}
          value={text}
          maxLength={1024}
          spellCheck={false}
          placeholder="Add a repo: type a path, or pick one"
          onChange={(e) => {
            setText(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        <button type="button" onClick={() => void browse()}>
          Browse…
        </button>
      </div>
      {showing && (
        <ul id={listId} role="listbox" aria-label="Folders" className="repo-options">
          {options.map((o, i) => (
            <Fragment key={`${o.group}:${o.path}`}>
              {(i === 0 || options[i - 1].group !== o.group) && (
                <li role="presentation" className="repo-group">
                  {o.group === 'known' ? 'On your other tasks' : q === '' ? 'Start from' : 'Folders'}
                </li>
              )}
              <li
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'repo-option active' : 'repo-option'}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(o)}
              >
                <span className="repo-name">{o.name}</span>
                {o.isRepo && <span className="repo-git">git</span>}
                {/* A folder's place is what's typed above it; a repo from another task could be anywhere. */}
                {o.group === 'known' ? <PathText path={o.path} /> : <span className="grow" />}
                <span className="repo-act">{o.isRepo || o.group === 'known' ? 'Add' : 'Open ›'}</span>
              </li>
            </Fragment>
          ))}
          <li role="presentation" className="repo-keys">
            ↑↓ choose · Enter adds · Tab goes into a folder · Esc closes
          </li>
        </ul>
      )}
    </div>
  );
}
