import { useRef } from 'react';
import { Dialog } from '../Dialog';
import { RepoPicker } from './RepoPicker';

interface Props {
  open: boolean;
  repos: string[];
  known: string[];
  onClose: () => void;
  /** Throws with the reason a folder can't be added; the dialog stays open with it. */
  onAdd: (path: string) => Promise<void>;
}

/** Adds a repo to a task: a create, so a dialog (docs/ux-conventions.md). */
export function AddRepoDialog({ open, repos, known, onClose, onAdd }: Props) {
  const submit = useRef<(() => void) | null>(null);
  return (
    <Dialog
      open={open}
      title="Add a repo"
      onClose={onClose}
      onSubmit={() => submit.current?.()}
      actions={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Add repo
          </button>
        </>
      }
    >
      {/* Mounted only while open, so each time starts from an empty box. */}
      {open && (
        <RepoPicker
          repos={repos}
          known={known}
          submit={submit}
          onAdd={async (path) => {
            await onAdd(path);
            onClose();
          }}
        />
      )}
    </Dialog>
  );
}
