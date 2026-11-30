import { useState } from 'react';
import { Dialog } from '../Dialog';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Throws with the reason a name can't be used; the dialog stays open with it. */
  onAdd: (name: string) => Promise<void>;
}

/**
 * Adds a section of the user's own markdown, after their other sections (ADR 0021). A create, so a dialog
 * (docs/ux-conventions.md). A name is all it needs: boxes tick in any section, and folding is in its ⋯ menu.
 */
export function AddSectionDialog({ open, onClose, onAdd }: Props) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function close() {
    setName('');
    setError(null);
    onClose();
  }

  async function add() {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onAdd(name.trim());
      setName('');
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
          <button type="submit" className="primary" disabled={busy || !name.trim()}>
            Add section
          </button>
        </>
      }
    >
      <label className="field">
        <span>Name</span>
        <input autoFocus value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
      </label>
      <p className="muted small">It goes after your other sections; Move up in its ⋯ menu moves it among them.</p>
      {error && <p className="error">{error}</p>}
    </Dialog>
  );
}
