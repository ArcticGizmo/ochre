import { useEffect, useState } from 'react';
import { request, type AddedShellDto, type ShellSettingsDto } from '../../bridge';
import { ConfirmDialog, Dialog } from '../../Dialog';
import { PathText } from '../../PathText';

/**
 * The shells Open a terminal offers: those found on this machine, which can be hidden, and programs the user added.
 * Each change is saved at once.
 */
export function ShellsSettings() {
  const [shells, setShells] = useState<ShellSettingsDto | null>(null);
  const [editing, setEditing] = useState<AddedShellDto | 'new' | null>(null);
  const [removing, setRemoving] = useState<AddedShellDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    request('terminals.shells', {})
      .then(setShells)
      .catch((e: Error) => setError(e.message));
  }, []);

  const hide = (id: string, hidden: boolean) =>
    request('terminals.setShellHidden', { id, hidden })
      .then(setShells)
      .catch((e: Error) => setError(e.message));

  return (
    <>
      <p className="muted settings-note">The shells Open a terminal offers. Untick one to leave it out. Changes apply at once.</p>
      {shells && (
        <ul className="plain shell-list">
          {shells.found.map((s) => (
            <li key={s.id}>
              <label className="shell-row">
                <input type="checkbox" checked={!s.hidden} onChange={(e) => hide(s.id, !e.target.checked)} />
                <span className="shell-row-name">{s.name}</span>
                <PathText path={s.program} />
                <span className="shell-found">found</span>
              </label>
            </li>
          ))}
          {shells.added.map((s) => (
            <li key={s.id} className="shell-row">
              <input type="checkbox" checked={!s.hidden} aria-label={`Offer ${s.name}`} onChange={(e) => hide(s.id, !e.target.checked)} />
              <span className="shell-row-name">{s.name}</span>
              <PathText path={s.program} />
              <span className="shell-added">added</span>
              <button type="button" className="link" onClick={() => setEditing(s)}>
                Edit…
              </button>
              <button type="button" className="link danger" onClick={() => setRemoving(s)}>
                Remove…
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => setEditing('new')}>
        Add a shell…
      </button>
      {error && <p className="error">{error}</p>}
      <ShellDialog
        shell={editing}
        onClose={() => setEditing(null)}
        onSaved={(s) => {
          setShells(s);
          setEditing(null);
        }}
      />
      <ConfirmDialog
        open={removing !== null}
        title={`Remove ${removing?.name ?? 'this shell'}?`}
        confirmLabel="Remove shell"
        danger
        onConfirm={() => {
          if (removing)
            request('terminals.removeShell', { id: removing.id })
              .then(setShells)
              .catch((e: Error) => setError(e.message));
          setRemoving(null);
        }}
        onClose={() => setRemoving(null)}
      >
        <p>It's no longer offered when you open a terminal. Terminals already running it keep running.</p>
      </ConfirmDialog>
    </>
  );
}

/** Adding a shell takes more than a name, so it's a dialog (docs/ux-conventions.md). */
function ShellDialog({ shell, onClose, onSaved }: { shell: AddedShellDto | 'new' | null; onClose: () => void; onSaved: (s: ShellSettingsDto) => void }) {
  const [name, setName] = useState('');
  const [program, setProgram] = useState('');
  const [args, setArgs] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const existing = shell && shell !== 'new' ? shell : null;

  useEffect(() => {
    if (!shell) return;
    setName(existing?.name ?? '');
    setProgram(existing?.program ?? '');
    setArgs(existing?.arguments ?? '');
    setError(null);
  }, [shell]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      onSaved(await request('terminals.saveShell', { id: existing?.id ?? null, name, program, arguments: args }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={shell !== null}
      title={existing ? `Edit ${existing.name}` : 'Add a shell'}
      onClose={onClose}
      onSubmit={save}
      actions={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={busy || !name.trim() || !program.trim()}>
            {existing ? 'Save shell' : 'Add shell'}
          </button>
        </>
      }
    >
      <label className="field">
        <span>Name</span>
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Developer PowerShell" autoFocus />
      </label>
      <label className="field">
        <span>Program</span>
        <input className="mono" value={program} maxLength={1024} onChange={(e) => setProgram(e.target.value)} placeholder="C:\Program Files\PowerShell\7\pwsh.exe" />
      </label>
      <label className="field">
        <span>Arguments (optional)</span>
        <input className="mono" value={args} maxLength={1000} onChange={(e) => setArgs(e.target.value)} />
        <small className="muted">
          Started directly in the folder you pick, with no shell in between. Shells Ochre found also report the folder you change to; added ones may not. Kept in Ochre's settings, so never put a secret here.
        </small>
      </label>
      {error && <p className="error">{error}</p>}
    </Dialog>
  );
}
