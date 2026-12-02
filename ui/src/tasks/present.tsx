import type { SessionStatusDto, SessionSummary, TaskStateDto } from '../bridge';

export const states: TaskStateDto[] = ['backlog', 'active', 'parked', 'done'];

export const stateLabel: Record<TaskStateDto, string> = { backlog: 'Backlog', active: 'Active', parked: 'Parked', done: 'Done' };

export function StatePill({ state, small }: { state: TaskStateDto; small?: boolean }) {
  return (
    <span className={`pill state-${state}${small ? ' small' : ''}`}>
      <span className="dot" />
      {stateLabel[state]}
    </span>
  );
}

/**
 * A host status, or "ended" for an agent on the task that the host no longer has (it can't be opened). An outside
 * session whose process has gone is dormant like any other: sending to it carries it on in Ochre (ADR 0026).
 */
export type AgentStatus = SessionStatusDto | 'ended';

const agentWords: Record<AgentStatus, string> = { busy: 'working', idle: 'ready', waiting: 'needs you', dormant: 'dormant', ended: 'ended' };

export const agentWord = (s: AgentStatus) => agentWords[s];

export function statusOf(s: SessionSummary | { status: SessionStatusDto; observed: boolean }): AgentStatus {
  return s.status;
}

/** Running in a process now: working, ready or needs you. */
export const isRunning = (s: AgentStatus) => s === 'busy' || s === 'idle' || s === 'waiting';

/**
 * The context window a model's prompt is measured against, by Perch's rule (`ModelContext.WindowFor`): an explicit
 * 1M marker decides it; otherwise family and generation (Opus 4+, Sonnet 5+ and Fable 5+ have 1M, anything else
 * 200k), so a new release lands sensibly without a list. A prompt bigger than that proves the window is bigger.
 */
export function contextWindow(model: string, used = 0): number {
  const m = model.toLowerCase();
  let w = 200_000;
  if (/\b1m\b/.test(m)) w = 1_000_000;
  else {
    const f = /\b(opus|sonnet|haiku|fable)\b[\s-]*(\d+(?:[.-]\d+)?)?/.exec(m);
    if (f) {
      const gen = f[2] ? parseFloat(f[2].replace('-', '.')) : null;
      const big = gen === null ? f[1] !== 'haiku' : (f[1] === 'opus' && gen >= 4) || ((f[1] === 'sonnet' || f[1] === 'fable') && gen >= 5);
      if (big) w = 1_000_000;
    }
  }
  return used > w ? Math.ceil(used / 1_000_000) * 1_000_000 : w;
}

/** A token count in a few characters: "812", "41k", "1.2M". */
export function tokens(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${Math.round(n / 1000)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

/** How long, Perch-style: "40s", "12m", "1h 05m". */
export function elapsed(sinceIso: string, now = Date.now()): string {
  const secs = Math.max(0, Math.floor((now - new Date(sinceIso).getTime()) / 1000));
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}

export function agentStatus(sessionId: string, live: SessionSummary[]): AgentStatus {
  const s = live.find((l) => l.id === sessionId);
  return s ? statusOf(s) : 'ended';
}

/** A session's name in a one-line space: the name it was given, else the folder it runs in, else its short id. */
export function sessionName(s: { id: string; name: string | null; cwd: string }): string {
  return s.name ?? (s.cwd.split(/[\\/]/).filter(Boolean).pop() || s.id.slice(0, 8));
}

export interface ParkLine {
  who: string | null;
  text: string;
}

/** Agents' notes are stored as "- name: text" lines under your own note, so they're split back out to show who said what. */
export function parkNoteLines(note: string): ParkLine[] {
  return note
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = /^- ([^:]{1,60}): (.+)$/.exec(l);
      return m ? { who: m[1], text: m[2] } : { who: null, text: l };
    });
}

export function ParkNote({ note }: { note: string }) {
  return (
    <>
      {parkNoteLines(note).map((l, i) =>
        l.who ? (
          <p key={i} className="muted">
            <strong className="who">{l.who}:</strong> {l.text}
          </p>
        ) : (
          <p key={i}>{l.text}</p>
        ),
      )}
    </>
  );
}

const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

/** "12 min ago", "14:05", "yesterday 18:42", "Tue 24 Nov": the coarser the further back. */
export function when(iso: string | null, now = new Date()): string {
  if (!iso) return '';
  const d = new Date(iso);
  const mins = Math.floor((now.getTime() - d.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86400000);
  if (days === 0) return time(d);
  if (days === 1) return `yesterday ${time(d)}`;
  return d.toLocaleDateString(undefined, { weekday: days < 7 ? 'short' : undefined, day: 'numeric', month: 'short' });
}

/** Most recent first; tasks never touched sort last. */
export const byActivity = (a: { updated: string | null }, b: { updated: string | null }) => (b.updated ?? '').localeCompare(a.updated ?? '');
