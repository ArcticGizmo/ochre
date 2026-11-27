import { useEffect, useState, type ReactNode } from 'react';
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

interface FreeProps {
  section: TaskSectionDto;
  chips: string[];
  /** Agents added to it since the user last reviewed (the Notes section). */
  agentChanged?: boolean;
  /** Absent for text Ochre can't write back (text under a marker it doesn't know). */
  onSave?: (text: string) => Promise<void>;
}

/** A section of the user's own markdown, edited in place. */
export function FreeSection({ section, chips, agentChanged, onSave }: FreeProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(section.body);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const title = section.name === '' ? null : section.name;

  async function save() {
    if (!onSave) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(draft);
      setEditing(false);
    } catch (e) {
      // A refusal (a ## line, say) keeps the draft so nothing typed is lost.
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const edit = onSave && !editing && (
    <button
      className="link"
      onClick={() => {
        setDraft(section.body);
        setError(null);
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
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditing(false);
              if (e.key === 's' && e.ctrlKey) {
                e.preventDefault();
                void save();
              }
            }}
            rows={Math.min(24, Math.max(6, draft.split('\n').length + 2))}
            aria-label={title ? `${title} text` : 'Untitled text'}
            autoFocus
          />
          {error && <p className="error">{error}</p>}
          <div className="actions">
            <button disabled={saving} onClick={() => void save()}>
              Save
            </button>
            <button className="link" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <span className="muted small">Ctrl+S saves · Esc cancels · headings start at ###</span>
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
