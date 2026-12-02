import { useEffect, useRef, useState } from 'react';
import { request, type PastSessionDto } from '../bridge';
import { Dialog } from '../Dialog';
import { PathText } from '../PathText';
import { agentWord, sessionName, statusOf, when, type AgentStatus } from '../tasks/present';
import { useSessions } from './useSessions';

interface Props {
  open: boolean;
  taskId: string;
  onClose: () => void;
}

interface Row {
  id: string;
  name: string;
  cwd: string;
  branch: string | null;
  /** Running now (working, ready or needs you). */
  active: boolean;
  status: AgentStatus;
  /** When it started (held by the host) or last changed (a past transcript), for ordering and display. */
  at: string;
  size: number | null;
  reason: string | null;
}

// Most rows drawn at once; typing narrows the rest, as in Perch's history search.
const Cap = 80;

function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return mb < 1024 ? `${mb.toFixed(1)} MB` : `${(mb / 1024).toFixed(1)} GB`;
}

// Every space-separated term must appear somewhere in the row.
function matches(r: Row, query: string): boolean {
  const hay = `${r.name}\n${r.cwd}\n${r.branch ?? ''}\n${r.id}`.toLowerCase();
  return query
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .every((t) => hay.includes(t));
}

/**
 * Links a session with no task to this one, searched the way Perch searches its history: every agent and Claude
 * session with no task, running ones first, then everything else newest first, including past sessions read from
 * Claude's transcripts. A past or outside session comes in read-only (ADR 0023).
 */
export function LinkAgentDialog({ open, taskId, onClose }: Props) {
  const live = useSessions();
  const [past, setPast] = useState<PastSessionDto[] | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelected(0);
    setError(null);
    setPast(null);
    let alive = true;
    request('sessions.history', {})
      .then((p) => alive && setPast(p))
      .catch((e: Error) => {
        if (!alive) return;
        setPast([]);
        setError(`Past sessions couldn't be read: ${e.message}`);
      });
    return () => {
      alive = false;
    };
  }, [open]);

  const held: Row[] = live
    .filter((s) => s.taskId === '')
    .map((s) => {
      const status = statusOf(s);
      return {
        id: s.id,
        name: sessionName(s),
        cwd: s.cwd,
        branch: s.branch,
        active: status === 'busy' || status === 'idle' || status === 'waiting',
        status,
        at: s.startedAt,
        size: null,
        reason: s.suggestions.find((g) => g.taskId === taskId)?.reason ?? null,
      };
    });
  const heldIds = new Set(held.map((r) => r.id));
  const fromDisk: Row[] = (past ?? [])
    .filter((p) => !heldIds.has(p.id))
    .map((p) => ({ id: p.id, name: sessionName(p), cwd: p.cwd, branch: null, active: false, status: 'dormant', at: p.lastUpdated, size: p.size, reason: null }));
  const all = [...held, ...fromDisk].sort((a, b) => Number(b.active) - Number(a.active) || b.at.localeCompare(a.at));
  const q = query.trim();
  const found = q ? all.filter((r) => matches(r, q)) : all;
  const shown = found.slice(0, Cap);
  const index = Math.min(selected, Math.max(0, shown.length - 1));

  useEffect(() => {
    list.current?.querySelectorAll('.palette-row')[index]?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  async function link(row: Row | undefined) {
    if (!row || busy) return;
    setBusy(true);
    setError(null);
    try {
      await request('sessions.bind', { id: row.id, taskId });
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function onKey(e: React.KeyboardEvent) {
    const n = shown.length;
    if (n === 0) return;
    if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) {
      e.preventDefault();
      setSelected((index + 1) % n);
    } else if (e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)) {
      e.preventDefault();
      setSelected((index - 1 + n) % n);
    }
  }

  return (
    <Dialog
      open={open}
      title="Link an existing agent"
      onClose={onClose}
      onSubmit={() => void link(shown[index])}
      actions={
        <>
          <span className="palette-hint">↑↓ move · ↵ link · esc close</span>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </>
      }
    >
      <input
        className="palette-search"
        type="search"
        autoFocus
        placeholder="Search sessions: name, folder, branch or id"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setSelected(0);
        }}
        onKeyDown={onKey}
      />
      <div className="palette-list" ref={list} role="listbox" aria-label="Sessions">
        {shown.map((r, i) => (
          <div
            key={r.id}
            role="option"
            aria-selected={i === index}
            className={`palette-row${i === index ? ' on' : ''}`}
            title={`${r.cwd}\n${r.id}`}
            onMouseEnter={() => setSelected(i)}
            onClick={() => void link(r)}
          >
            <span className={`status status-${r.status}`}>
              <span className="dot" />
            </span>
            <span className="grow palette-text">
              <span>
                <strong>{r.name}</strong> {r.branch && <code>{r.branch}</code>}
              </span>
              <span className="muted small">
                <PathText path={r.cwd} />
                {r.reason ? ` · ${r.reason}` : ''}
              </span>
            </span>
            <span className="muted small palette-meta">{r.active ? agentWord(r.status) : r.size !== null ? `${when(r.at)} · ${size(r.size)}` : when(r.at)}</span>
          </div>
        ))}
        {past === null && <p className="muted palette-note">Reading past sessions...</p>}
        {past !== null && shown.length === 0 && <p className="empty palette-note">{q ? 'No matching sessions.' : 'Every session Ochre can find is already on a task.'}</p>}
        {found.length > Cap && (
          <p className="muted small palette-note">
            Showing {Cap} of {found.length}; type to narrow.
          </p>
        )}
      </div>
      {error && <p className="error">{error}</p>}
    </Dialog>
  );
}
