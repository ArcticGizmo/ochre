import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import type { EditorView } from '@codemirror/view';
import type { TaskSectionDto } from '../bridge';
import { renderMarkdown } from '../markdown';
import { shiftHeadings } from './headings';
import { Menu, type MenuItem } from '../Menu';

/**
 * The words shown beside a section's heading for its markers (ADR 0016): what Ochre reads it as, and the display
 * hints it knows. A section found by its name alone (a file from before markers) has none.
 */
export function chipsFor(section: TaskSectionDto, placed: boolean): string[] {
  const chips: string[] = [];
  if (section.id && !section.duplicate && (section.kind !== 'block' || placed)) chips.push(section.id);
  if (section.classes.includes('checklist')) chips.push('checklist');
  if (section.classes.includes('collapsed')) chips.push('folded');
  return chips;
}

/** A one-line, reversible edit, so it happens in place (docs/ux-conventions.md): Enter saves, Esc cancels. */
function RenameInput({ initial, onDone, onCancel }: { initial: string; onDone: (name: string) => Promise<void>; onCancel: () => void }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function commit() {
    const name = value.trim();
    if (!name || name === initial) return onCancel();
    setBusy(true);
    try {
      await onDone(name);
    } catch (e) {
      // A refused name (taken, reserved) stays in the box to fix.
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <span className="rename">
      <input
        autoFocus
        value={value}
        maxLength={100}
        aria-label="Section name"
        disabled={busy}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void commit();
          if (e.key === 'Escape') onCancel();
        }}
      />
      {error ? <span className="error small">{error}</span> : <span className="muted small">Enter saves · Esc cancels</span>}
    </span>
  );
}

interface HeadingProps {
  title: string;
  chips?: string[];
  /** The fold toggle of a {.collapsed} section. */
  fold?: { open: boolean; toggle: () => void };
  actions?: ReactNode;
  /** The ⋯ menu; Rename… is added at the top when `onRename` is given. */
  menu?: MenuItem[];
  onRename?: (name: string) => Promise<void>;
}

/** A section's heading row: its name, marker chips, actions and ⋯ menu. Also what a placed module block draws. */
export function SectionHeading({ title, chips = [], fold, actions, menu = [], onRename }: HeadingProps) {
  const [renaming, setRenaming] = useState(false);
  const items: MenuItem[] = [...(onRename ? [{ key: 'rename', label: 'Rename…', onSelect: () => setRenaming(true) }] : []), ...menu];
  return (
    <div className="section-head">
      {fold && (
        <button className="link fold" aria-expanded={fold.open} aria-label={`${fold.open ? 'Fold' : 'Unfold'} ${title}`} onClick={fold.toggle}>
          {fold.open ? '▾' : '▸'}
        </button>
      )}
      {renaming && onRename ? (
        <RenameInput
          initial={title}
          onDone={async (name) => {
            await onRename(name);
            setRenaming(false);
          }}
          onCancel={() => setRenaming(false)}
        />
      ) : (
        <h3>{title}</h3>
      )}
      {chips.map((c) => (
        <span key={c} className="section-chip">
          {c}
        </span>
      ))}
      {actions}
      {items.length > 0 && <Menu ariaLabel={`Section options for ${title}`} buttonClass="link more section-more" label={<span aria-hidden="true">⋯</span>} items={items} />}
    </div>
  );
}

interface ShellProps {
  /** Null for the untitled text at the top, which has no heading. */
  title: string | null;
  chips?: string[];
  /** Starts folded with a toggle beside the heading ({.collapsed}). */
  collapsed?: boolean;
  actions?: ReactNode;
  menu?: MenuItem[];
  onRename?: (name: string) => Promise<void>;
  /** Open whatever the fold says, e.g. while its text is being edited. */
  forceOpen?: boolean;
  className?: string;
  children: ReactNode;
}

/** A section of the task page with its heading row; a folded one shows only the heading until opened. */
export function SectionShell({ title, chips, collapsed = false, actions, menu, onRename, forceOpen, className, children }: ShellProps) {
  const [folded, setFolded] = useState(collapsed);
  useEffect(() => setFolded(collapsed), [collapsed]);
  const open = forceOpen || !folded;
  const setOpen = (o: boolean) => setFolded(!o);
  return (
    <section className={className}>
      {title !== null && (
        <SectionHeading title={title} chips={chips} fold={collapsed ? { open, toggle: () => setOpen(!open) } : undefined} actions={actions} menu={menu} onRename={onRename} />
      )}
      {open && children}
    </section>
  );
}

/** Why a section that carries a marker shows as plain text, with the fix: take the marker off. */
export function DuplicateNote({ section, onRemove }: { section: TaskSectionDto; onRemove?: () => void }) {
  return (
    <p className="warn-line">
      A second <code>{`{#${section.id}}`}</code> marker: only the first one counts, so this shows as text.{' '}
      {onRemove && (
        <button className="link" onClick={onRemove}>
          Remove this marker
        </button>
      )}
    </p>
  );
}

/** A new section split off while editing: a `#` line and the text under it. */
export interface SplitPart {
  name: string;
  text: string;
}

interface FreeProps {
  section: TaskSectionDto;
  chips: string[];
  /** Agents added to it since the user last reviewed (the Notes section). */
  agentChanged?: boolean;
  /**
   * Saves the text. `expected` is the text the edit started from, so a change made meanwhile is caught; null
   * overwrites it. Absent for text Ochre can't write back (text under a marker it doesn't know).
   */
  onSave?: (text: string, expected: string | null) => Promise<void>;
  /** Keeps `before` here and adds each part as a section after this one. */
  onSplit?: (before: string, parts: SplitPart[], expected: string) => Promise<void>;
  /** The ⋯ menu's items after Edit and Rename…. */
  menu?: MenuItem[];
  /** Renames it; for the untitled text, gives it a heading. */
  onRename?: (name: string) => Promise<void>;
  /** Ticks a box in a {.checklist} section, named by its place among the section's boxes. */
  onTick?: (index: number, done: boolean) => Promise<void>;
  onRemoveMarker?: () => void;
  /** Opens the editor at once, for a section just added. */
  startEditing?: boolean;
  /** Clicking the text opens the editor, with no Edit button; says what to click when there's no text yet. */
  editOnClick?: { emptyLabel: string };
  /**
   * Shows the text's headings this many levels up while editing (1: `##` is typed as `#`) and puts them back on
   * save, so a heading in the description is quick to type and can never start a new section.
   */
  headingShift?: number;
}

const LiveEditor = lazy(() => import('./LiveEditor'));

// The host's refusal when the section changed under the edit; its opening words (TaskApi.SectionConflict).
const conflictStart = 'This section changed while you were editing it';

/** A single `#` line would start a section of its own (ADR 0020). */
const sectionHeading = /^#(?:[ \t]|$)/;
const fence = /^ {0,3}(?:```|~~~)/;

/** The lines that would start a section, skipping code blocks, where a `# comment` is just text (as the host reads it). */
function sectionStarts(lines: string[]): number[] {
  let fenced = false;
  return lines.flatMap((l, i) => {
    if (fence.test(l)) fenced = !fenced;
    else if (!fenced && sectionHeading.test(l)) return [i];
    return [];
  });
}

function splitDraft(draft: string): { before: string; parts: SplitPart[] } {
  const lines = draft.split('\n');
  const starts = sectionStarts(lines);
  return {
    before: lines.slice(0, starts[0]).join('\n'),
    parts: starts.map((at, k) => ({ name: lines[at].replace(/^#\s*/, '').trim(), text: lines.slice(at + 1, starts[k + 1]).join('\n') })),
  };
}

/** A section of the user's own markdown, edited in place. */
export function FreeSection({ section, chips, agentChanged, onSave, onSplit, menu, onRename, onTick, onRemoveMarker, startEditing, editOnClick, headingShift = 0 }: FreeProps) {
  const toEditor = (text: string) => shiftHeadings(text, -headingShift);
  const fromEditor = (text: string) => shiftHeadings(text, headingShift);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(section.body);
  const [startedFrom, setStartedFrom] = useState(section.body);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const [naming, setNaming] = useState(false);
  const view = useRef<EditorView | null>(null);
  const tickable = !!onTick && section.classes.includes('checklist');

  function beginEdit() {
    setDraft(toEditor(section.body));
    setStartedFrom(section.body);
    setError(null);
    setConflict(false);
    setEditing(true);
  }

  useEffect(() => {
    if (startEditing && onSave) beginEdit();
    // Only when asked: the section's text changing must not reopen or reset an editor.
  }, [startEditing]);
  const title = section.name === '' ? null : section.name;
  const headings = sectionStarts(fromEditor(draft).split('\n'));

  async function act(work: () => Promise<void>) {
    setSaving(true);
    setError(null);
    setConflict(false);
    try {
      await work();
      setEditing(false);
    } catch (e) {
      // A refusal keeps the draft, so nothing typed is lost.
      const message = (e as Error).message;
      setError(message);
      setConflict(message.startsWith(conflictStart));
    } finally {
      setSaving(false);
    }
  }

  // The editor's own text, not the last rendered draft, so a save straight after typing sends what was typed; with
  // its headings put back to the levels the file keeps.
  const current = () => fromEditor(view.current?.state.doc.toString() ?? draft);

  const save = (overwrite = false) => {
    const text = current();
    if (!onSave || sectionStarts(text.split('\n')).length > 0) return;
    void act(() => onSave(text, overwrite ? null : startedFrom));
  };

  const split = () => {
    if (!onSplit) return;
    const { before, parts } = splitDraft(current());
    void act(() => onSplit(before, parts, startedFrom));
  };

  // Turns every section-starting # line into a ## heading, as an edit in the editor, so undo brings it back.
  const demote = () => {
    const v = view.current;
    if (!v) return;
    const doc = v.state.doc;
    const changes = sectionStarts(doc.toString().split('\n')).map((i) => ({ from: doc.line(i + 1).from, insert: '#' }));
    v.dispatch({ changes });
    v.focus();
  };

  const edit = onSave && !editing && !editOnClick && (
    <button className="link" onClick={beginEdit}>
      Edit
    </button>
  );

  // A link, a checklist box or a text selection keeps its own meaning; any other click on the text edits it.
  const clickToEdit = onSave && editOnClick && !editing;
  function editFromClick(e: MouseEvent) {
    const target = e.target as HTMLElement;
    if (target.closest('a, .md-check') || (window.getSelection()?.toString() ?? '') !== '') return;
    beginEdit();
  }
  const clickProps = clickToEdit
    ? {
        tabIndex: 0,
        title: 'Click to edit',
        onClick: editFromClick,
        onKeyDown: (e: KeyboardEvent) => {
          if (e.key === 'Enter' && e.target === e.currentTarget) {
            e.preventDefault();
            beginEdit();
          }
        },
      }
    : {};

  async function tick(e: MouseEvent) {
    const box = (e.target as HTMLElement).closest('.md-check');
    if (!box || !onTick) return;
    setError(null);
    try {
      await onTick(Number(box.getAttribute('data-index')), !box.classList.contains('done'));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <SectionShell
      title={title}
      chips={chips}
      collapsed={section.classes.includes('collapsed')}
      className={agentChanged ? 'agent-changed-notes' : undefined}
      menu={[...(onSave && !editing && !editOnClick ? [{ key: 'edit', label: 'Edit', onSelect: beginEdit }] : []), ...(menu ?? [])]}
      onRename={onRename}
      forceOpen={editing}
      actions={
        <>
          {agentChanged && <span className="agent-tag">agent</span>}
          {edit}
        </>
      }
    >
      {section.duplicate && <DuplicateNote section={section} onRemove={onRemoveMarker} />}
      {editing ? (
        <div className="notes-edit">
          <Suspense fallback={<p className="muted">Loading the editor…</p>}>
            <LiveEditor
              initial={toEditor(startedFrom)}
              headingShift={headingShift}
              label={title ? `${title} text` : 'Untitled text'}
              onChange={setDraft}
              onSave={() => (headings.length > 0 ? split() : save())}
              onCancel={() => setEditing(false)}
              onView={(v) => (view.current = v)}
            />
          </Suspense>
          {headings.length > 0 && (
            <div className="split-prompt" role="status">
              <span>
                <strong>{headings.length === 1 ? 'A # line starts a new section.' : `${headings.length} lines start new sections.`}</strong>{' '}
                <span className="muted">Inside a section, headings are ## or smaller.</span>
              </span>
              <span className="actions">
                {onSplit && (
                  <button className="primary" disabled={saving} onClick={split}>
                    {headings.length === 1 ? `Split into a new section, “${splitDraft(fromEditor(draft)).parts[0].name || '…'}”` : `Split into ${headings.length} new sections`}
                  </button>
                )}
                <button onClick={demote}>Make {headings.length === 1 ? 'it a ## heading' : 'them ## headings'}</button>
              </span>
            </div>
          )}
          {error && <p className="error">{error}</p>}
          <div className="actions">
            {conflict ? (
              <>
                <button className="primary" disabled={saving} onClick={() => save(true)}>
                  Save mine over it
                </button>
                <button className="link" onClick={() => setEditing(false)}>
                  Discard mine
                </button>
              </>
            ) : (
              <>
                <button disabled={saving || headings.length > 0} title={headings.length > 0 ? 'Split or demote the # lines first' : undefined} onClick={() => save()}>
                  Save
                </button>
                <button className="link" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              </>
            )}
            <span className="muted small">Ctrl+S saves · Esc cancels</span>
          </div>
        </div>
      ) : section.body ? (
        <>
          <div
            {...clickProps}
            className={['markdown', tickable ? 'checklist-body' : '', clickToEdit ? 'click-to-edit' : ''].filter(Boolean).join(' ')}
            onClick={(e) => {
              if (tickable && (e.target as HTMLElement).closest('.md-check')) return void tick(e);
              if (clickToEdit) editFromClick(e);
            }}
            dangerouslySetInnerHTML={{ __html: renderMarkdown(section.body) }}
          />
          {!editing && error && <p className="error">{error}</p>}
        </>
      ) : clickToEdit ? (
        <p {...clickProps} className="empty click-to-edit">
          {editOnClick.emptyLabel}
        </p>
      ) : (
        <p className="empty">Nothing here yet.</p>
      )}
      {/* The untitled text has no heading row to carry Edit or a name, so they sit under the text. */}
      {title === null && !editing && (
        <div className="lead-actions">
          {naming && onRename ? (
            <RenameInput
              initial=""
              onDone={async (name) => {
                await onRename(name);
                setNaming(false);
              }}
              onCancel={() => setNaming(false)}
            />
          ) : (
            <>
              {edit}
              {onRename && (
                <button className="link" onClick={() => setNaming(true)}>
                  Give it a name…
                </button>
              )}
            </>
          )}
        </div>
      )}
    </SectionShell>
  );
}
