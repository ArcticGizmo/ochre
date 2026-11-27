import { useState } from 'react';
import type { TaskSectionDto } from '../bridge';
import { Dialog } from '../Dialog';

/** A live block that a `{#id}` heading can place (ADR 0016). */
export interface BlockChoice {
  id: string;
  label: string;
  /** Why it can't be added (already placed); absent when it can. */
  taken?: string;
  /** Where it shows now, or which module it comes from. */
  note?: string;
}

export interface NewSection {
  name: string;
  sectionId: string | null;
  classes: string[];
  /** The section to add it after; '' for the top; null for just before the log. */
  after: string | null;
}

interface Props {
  open: boolean;
  sections: TaskSectionDto[];
  blocks: BlockChoice[];
  onClose: () => void;
  onAdd: (section: NewSection) => Promise<void>;
}

type Kind = 'text' | 'checklist' | 'block';

const BEFORE_LOG = '\u0000before-log';

/** Adds a section: text, a checklist, or a place for one of Ochre's blocks. A create, so a dialog (docs/ux-conventions.md). */
export function AddSectionDialog({ open, sections, blocks, onClose, onAdd }: Props) {
  const [kind, setKind] = useState<Kind>('text');
  const [block, setBlock] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [named, setNamed] = useState(false);
  const [position, setPosition] = useState(BEFORE_LOG);
  const [folded, setFolded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const hasLog = sections.some((s) => s.kind === 'log');
  const headed = sections.filter((s) => s.name !== '');
  const firstFree = blocks.find((b) => !b.taken)?.id ?? null;

  function reset() {
    setKind('text');
    setBlock(null);
    setName('');
    setNamed(false);
    setPosition(BEFORE_LOG);
    setFolded(false);
    setError(null);
  }

  function close() {
    reset();
    onClose();
  }

  // A block's name starts as the block's own, until the user types one of theirs.
  function chooseBlock(id: string) {
    setBlock(id);
    if (!named) setName(blocks.find((b) => b.id === id)?.label ?? '');
  }

  function chooseKind(k: Kind) {
    setKind(k);
    if (k === 'block' && !block && firstFree) chooseBlock(firstFree);
    if (k !== 'block' && !named) setName('');
  }

  async function add() {
    if (!name.trim() || (kind === 'block' && !block)) return;
    setBusy(true);
    setError(null);
    try {
      await onAdd({
        name: name.trim(),
        sectionId: kind === 'block' ? block : null,
        classes: [...(kind === 'checklist' ? ['checklist'] : []), ...(folded ? ['collapsed'] : [])],
        after: position === BEFORE_LOG ? null : position,
      });
      reset();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      title="Add a section"
      onClose={close}
      onSubmit={() => void add()}
      actions={
        <>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={busy || !name.trim() || (kind === 'block' && !block)}>
            Add section
          </button>
        </>
      }
    >
      <fieldset className="field kinds">
        <legend>Kind</legend>
        {(
          [
            ['text', 'Text', 'Your own markdown'],
            ['checklist', 'Checklist', 'Items you tick in place'],
            ['block', 'Ochre block', 'Place a live block here'],
          ] as const
        ).map(([k, label, hint]) => (
          <label key={k} className={kind === k ? 'section-kind on' : 'section-kind'}>
            <input type="radio" name="section-kind" checked={kind === k} onChange={() => chooseKind(k)} />
            <strong>{label}</strong>
            <span className="muted small">{hint}</span>
          </label>
        ))}
      </fieldset>

      {kind === 'block' && (
        <fieldset className="field blocks">
          <legend>Block</legend>
          {blocks.map((b) => (
            <label key={b.id} className={[block === b.id ? 'on' : '', b.taken ? 'off' : ''].join(' ')}>
              <input type="radio" name="section-block" disabled={!!b.taken} checked={block === b.id} onChange={() => chooseBlock(b.id)} />
              <span>{b.label}</span>
              <span className="muted small">{b.taken ?? b.note ?? ''}</span>
            </label>
          ))}
        </fieldset>
      )}

      <div className="field-row">
        <label className="field">
          <span>Name</span>
          <input
            autoFocus
            value={name}
            maxLength={100}
            onChange={(e) => {
              setName(e.target.value);
              setNamed(true);
            }}
          />
        </label>
        <label className="field">
          <span>Place it</span>
          <select value={position} onChange={(e) => setPosition(e.target.value)}>
            <option value="">At the top</option>
            {headed.map((s, i) => (
              <option key={`${i}:${s.name}`} value={s.name}>
                After “{s.name}”
              </option>
            ))}
            <option value={BEFORE_LOG}>{hasLog ? 'Just before the log' : 'At the end'}</option>
          </select>
        </label>
      </div>
      <label className="check-field">
        <input type="checkbox" checked={folded} onChange={(e) => setFolded(e.target.checked)} />
        Start folded
      </label>
      {error && <p className="error">{error}</p>}
    </Dialog>
  );
}
