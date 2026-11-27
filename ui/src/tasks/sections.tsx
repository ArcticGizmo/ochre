import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import type { EditorView } from '@codemirror/view';
import type { TaskSectionDto } from '../bridge';
import { renderMarkdown } from '../markdown';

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

export function SectionHeading({ title, chips = [], children }: { title: ReactNode; chips?: string[]; children?: ReactNode }) {
  return (
    <div className="section-head">
      <h3>{title}</h3>
      {chips.map((c) => (
        <span key={c} className="section-chip">
          {c}
        </span>
      ))}
      {children}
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
  className?: string;
  children: ReactNode;
}

/** A section of the task page with its heading row; a folded one shows only the heading until opened. */
export function SectionShell({ title, chips, collapsed = false, actions, className, children }: ShellProps) {
  const [open, setOpen] = useState(!collapsed);
  useEffect(() => setOpen(!collapsed), [collapsed]);
  return (
    <section className={className}>
      {title !== null && (
        <div className="section-head">
          {collapsed && (
            <button className="link fold" aria-expanded={open} aria-label={`${open ? 'Fold' : 'Unfold'} ${title}`} onClick={() => setOpen(!open)}>
              {open ? '▾' : '▸'}
            </button>
          )}
          <h3>{title}</h3>
          {(chips ?? []).map((c) => (
            <span key={c} className="section-chip">
              {c}
            </span>
          ))}
          {actions}
        </div>
      )}
      {open && children}
    </section>
  );
}

/** Why a section that carries a marker shows as plain text. */
export function DuplicateNote({ section }: { section: TaskSectionDto }) {
  return (
    <p className="warn-line">
      A second <code>{`{#${section.id}}`}</code> marker: only the first one counts, so this shows as text.
    </p>
  );
}

/** A new section split off while editing: a `#` or `##` line and the text under it. */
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
}

const LiveEditor = lazy(() => import('./LiveEditor'));

// The host's refusal when the section changed under the edit; its opening words (TaskApi.SectionConflict).
const conflictStart = 'This section changed while you were editing it';

/** A `#` or `##` line would start a section of its own (ADR 0016). */
const sectionHeading = /^#{1,2}(?:[ \t]|$)/;

function splitDraft(draft: string): { before: string; parts: SplitPart[] } {
  const lines = draft.split('\n');
  const starts = lines.flatMap((l, i) => (sectionHeading.test(l) ? [i] : []));
  return {
    before: lines.slice(0, starts[0]).join('\n'),
    parts: starts.map((at, k) => ({ name: lines[at].replace(/^#{1,2}\s*/, '').trim(), text: lines.slice(at + 1, starts[k + 1]).join('\n') })),
  };
}

/** A section of the user's own markdown, edited in place. */
export function FreeSection({ section, chips, agentChanged, onSave, onSplit }: FreeProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(section.body);
  const [startedFrom, setStartedFrom] = useState(section.body);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const view = useRef<EditorView | null>(null);
  const title = section.name === '' ? null : section.name;
  const headings = draft.split('\n').filter((l) => sectionHeading.test(l));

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

  const save = (overwrite = false) => {
    if (!onSave || headings.length > 0) return;
    void act(() => onSave(draft, overwrite ? null : startedFrom));
  };

  const split = () => {
    if (!onSplit) return;
    const { before, parts } = splitDraft(draft);
    void act(() => onSplit(before, parts, startedFrom));
  };

  // Turns every # or ## line into a ### heading, as an edit in the editor, so undo brings it back.
  const demote = () => {
    const v = view.current;
    if (!v) return;
    const changes = [];
    for (let n = 1; n <= v.state.doc.lines; n++) {
      const line = v.state.doc.line(n);
      const hashes = /^#{1,2}(?=[ \t]|$)/.exec(line.text)?.[0];
      if (hashes) changes.push({ from: line.from, to: line.from + hashes.length, insert: '###' });
    }
    v.dispatch({ changes });
    v.focus();
  };

  const edit = onSave && !editing && (
    <button
      className="link"
      onClick={() => {
        setDraft(section.body);
        setStartedFrom(section.body);
        setError(null);
        setConflict(false);
        setEditing(true);
      }}
    >
      Edit
    </button>
  );

  return (
    <SectionShell
      title={title}
      chips={chips}
      collapsed={section.classes.includes('collapsed')}
      className={agentChanged ? 'agent-changed-notes' : undefined}
      actions={
        <>
          {agentChanged && <span className="agent-tag">agent</span>}
          {edit}
        </>
      }
    >
      {section.duplicate && <DuplicateNote section={section} />}
      {editing ? (
        <div className="notes-edit">
          <Suspense fallback={<p className="muted">Loading the editor…</p>}>
            <LiveEditor
              initial={startedFrom}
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
                <strong>{headings.length === 1 ? 'A # or ## line starts a new section.' : `${headings.length} lines start new sections.`}</strong>{' '}
                <span className="muted">Inside a section, headings are ### or smaller.</span>
              </span>
              <span className="actions">
                {onSplit && (
                  <button className="primary" disabled={saving} onClick={split}>
                    {headings.length === 1 ? `Split into a new section, “${splitDraft(draft).parts[0].name || '…'}”` : `Split into ${headings.length} new sections`}
                  </button>
                )}
                <button onClick={demote}>Make {headings.length === 1 ? 'it a ### heading' : 'them ### headings'}</button>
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
                <button disabled={saving || headings.length > 0} title={headings.length > 0 ? 'Split or demote the # and ## lines first' : undefined} onClick={() => save()}>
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
        <div className="markdown" dangerouslySetInnerHTML={{ __html: renderMarkdown(section.body) }} />
      ) : (
        <p className="empty">Nothing here yet.</p>
      )}
      {/* The untitled text has no heading row to carry Edit, so it sits under the text. */}
      {title === null && edit}
    </SectionShell>
  );
}
