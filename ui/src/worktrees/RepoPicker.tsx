import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent, type MutableRefObject } from 'react';
import { request, type FolderSuggestionDto } from '../bridge';
import { PathText } from '../PathText';

interface Props {
  /** The task's repos now, marked Added in the suggestions. */
  repos: string[];
  /** Repos on the user's other tasks, suggested first. */
  known: string[];
  /** Adds the folder; throws with a reason to show under the box, which keeps the text. */
  onAdd: (path: string) => Promise<void>;
  /** Set to "add what's chosen", for the dialog's own Add button. */
  submit?: MutableRefObject<(() => void) | null>;
  /** False where another field should have focus first (New task's title). */
  autoFocus?: boolean;
}

type Option = FolderSuggestionDto & { group: 'known' | 'folder'; added: boolean };

const trailing = /[\\/]+$/;
const samePath = (a: string, b: string) => a.replace(trailing, '').toLowerCase() === b.replace(trailing, '').toLowerCase();
const lastPart = (p: string) => p.replace(trailing, '').split(/[\\/]/).pop() || p;
// A drive root keeps its separator ("C:\"); any other folder is added without one.
const clean = (p: string) => (/^[a-z]:[\\/]?$/i.test(p) ? p : p.replace(trailing, ''));
const parentOf = (p: string) => (/[\\/]/.test(p) ? p.slice(0, Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/')) + 1) : '');

/**
 * Chooses a repo for a task (ADR 0018): a path box that completes folder names as you type, the repos on your other
 * tasks, git checkouts marked, and Browse… for the Windows folder picker. Nothing is added until you pick.
 */
export function RepoPicker({ repos, known, onAdd, submit: submitRef, autoFocus = true }: Props) {
  const [text, setText] = useState('');
  const [folders, setFolders] = useState<FolderSuggestionDto[]>([]);
  const [active, setActive] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const listId = useId();
  const errorId = useId();
  const input = useRef<HTMLInputElement>(null);
  const asked = useRef(0);

  // The host lists the folders under what's typed; only the answer to the latest keystroke is kept.
  useEffect(() => {
    const n = ++asked.current;
    const t = setTimeout(() => {
      request('folders.complete', { text: text.trim() })
        .then((f) => n === asked.current && setFolders(f))
        .catch(() => n === asked.current && setFolders([]));
    }, 120);
    return () => clearTimeout(t);
  }, [text]);

  // The task's own repos stay in the list, marked Added, so a folder that seems missing can be seen to be there already.
  const has = (p: string) => repos.some((r) => samePath(r, p));
  const q = text.trim().toLowerCase();
  const fromTasks: Option[] = known
    .filter((k) => q === '' || k.toLowerCase().includes(q))
    .slice(0, 6)
    .map((k) => ({ path: k, name: lastPart(k), isRepo: true, group: 'known', added: has(k) }));
  const options: Option[] = [
    ...fromTasks,
    ...folders.filter((f) => !fromTasks.some((k) => samePath(k.path, f.path))).map((f) => ({ ...f, group: 'folder' as const, added: has(f.path) })),
  ];

  async function add(path: string) {
    const p = clean(path.trim().replace(/^"|"$/g, ''));
    if (!p || busy) return;
    if (repos.some((r) => samePath(r, p))) {
      setError('This task already has that repo.');
      input.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onAdd(p);
      // Ready for the next one where the picker stays open (New task); the Add a repo dialog closes instead.
      setText('');
      setActive(-1);
      setBusy(false);
      input.current?.focus();
    } catch (e) {
      // The text stays, so the reason can be fixed in place.
      setText(p);
      setError((e as Error).message);
      setBusy(false);
      input.current?.focus();
    }
  }

  // Into a folder, to keep going down: its own folders are listed next.
  function enter(path: string) {
    setText(/[\\/]$/.test(path) ? path : path + '\\');
    setActive(-1);
    setError(null);
    input.current?.focus();
  }

  // An added folder goes through add, which says the task already has it.
  const choose = (o: Option) => (o.added || o.isRepo || o.group === 'known' ? void add(o.path) : enter(o.path));
  const submit = () => void add(active >= 0 && options[active] ? options[active].path : text);
  if (submitRef) submitRef.current = submit;

  async function browse() {
    try {
      const picked = await request('folders.pick', { start: parentOf(text.trim()) || null });
      if (picked.path) await add(picked.path);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    } else if (e.key === 'Tab' && !e.shiftKey && options.length > 0 && q !== '') {
      // Completes like a shell: into the highlighted folder, or the first one.
      e.preventDefault();
      enter(options[Math.max(active, 0)].path);
    }
  }

  return (
    <div className="repo-picker">
      <div className="repo-picker-row">
        <input
          ref={input}
          autoFocus={autoFocus}
          role="combobox"
          aria-label="Folder"
          aria-expanded={options.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 && options[active] ? `${listId}-${active}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          value={text}
          maxLength={1024}
          spellCheck={false}
          disabled={busy}
          placeholder="Type a path, or pick one below"
          onChange={(e) => {
            setText(e.target.value);
            setActive(-1);
            setError(null);
          }}
          onKeyDown={onKeyDown}
        />
        <button type="button" disabled={busy} onClick={() => void browse()}>
          Browse…
        </button>
      </div>
      {error && (
        <p id={errorId} className="error small repo-error">
          {error}
        </p>
      )}
      <ul id={listId} role="listbox" aria-label="Folders" className="repo-options">
        {options.length === 0 && (
          <li role="presentation" className="repo-group">
            {q === '' ? 'Nothing to suggest yet' : 'No folders match'}
          </li>
        )}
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
              aria-disabled={o.added || undefined}
              className={`repo-option${i === active ? ' active' : ''}${o.added ? ' added' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(o)}
            >
              <span className="repo-name">{o.name}</span>
              {o.isRepo && <span className="repo-git">git</span>}
              {/* A folder's place is what's typed above it; a repo from another task could be anywhere. */}
              {o.group === 'known' ? <PathText path={o.path} /> : <span className="grow" />}
              <span className="repo-act">{o.added ? 'Added' : o.isRepo || o.group === 'known' ? 'Add' : 'Open ›'}</span>
            </li>
          </Fragment>
        ))}
      </ul>
      <p className="muted small repo-keys">↑↓ choose · Enter adds · Tab goes into a folder · a git folder adds on click</p>
    </div>
  );
}
