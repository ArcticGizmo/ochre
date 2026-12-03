import { memo, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useReportSeen } from '../attention/useAttention';
import { on, request, type AssistantPartDto, type UnownedCheckoutDto, type PermissionDto, type SessionHeader, type SessionItemDto, type TaskListItem } from '../bridge';
import { ConfirmDialog, Dialog } from '../Dialog';
import { renderMarkdown } from '../markdown';
import { FileLinks, taskFolderOf, ThreadTask, ToolPath, toolFile } from './fileLinks';
import { PathText } from '../PathText';
import { Menu } from '../Menu';
import { agentWord, contextWindow, parkNoteLines, sessionName, statusOf, tokens } from '../tasks/present';
import { RenameInput } from '../tasks/sections';
import { LinkTaskDialog } from './LinkTaskDialog';
import { AgentRouteWarning } from './AgentRouteWarning';

// The latest of each family. The host accepts any model id, so this list is only what's offered.
const models = [
  { id: 'claude-fable-5-2', label: 'Fable 5.2' },
  { id: 'claude-opus-5-5', label: 'Opus 5.5' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5' },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5' },
];

const efforts = ['auto', 'low', 'medium', 'high', 'xhigh', 'max'];

// The host's permission modes, in Perch's order and words; the tooltip says what each lets the agent do.
const modes = [
  { id: 'default', short: 'ask', title: 'Asks before edits and commands' },
  { id: 'auto', short: 'auto', title: 'Decides for itself which actions need asking' },
  { id: 'plan', short: 'plan mode', title: 'Plans first and changes nothing until the plan is approved' },
  { id: 'acceptEdits', short: 'accept edits', title: 'Makes edits without asking; asks before commands' },
];
const modeShort = (id: string) => modes.find((m) => m.id === id)?.short ?? id;

/** Perch's mode badge: two chevrons in the mode's colour. */
function ModeGlyph({ mode }: { mode: string }) {
  return (
    <svg className={`mode-glyph mode-${mode}`} width="12" height="10" viewBox="0 0 12 10" aria-hidden="true">
      <path d="M0.5 1L5.5 5L0.5 9ZM6.5 1L11.5 5L6.5 9Z" fill="currentColor" />
    </svg>
  );
}

// A transcript names the model with a date or [1m] on the end; the family's label still reads best.
export const modelLabel = (id: string) => models.find((m) => id === m.id || id.startsWith(`${m.id}-`) || id.startsWith(`${m.id}[`))?.label ?? (id || 'Default model');

export interface SessionThread {
  header: SessionHeader | null;
  items: SessionItemDto[];
  turnActive: boolean;
  /** The host doesn't know this session (its task was deleted). */
  gone: boolean;
}

/**
 * One session's header and thread, kept current from the shared sessions.update stream. Every caller filters the
 * same stream, so a grid of panes costs no extra host subscriptions.
 */
export function useSessionThread(id: string, onError: (message: string) => void): SessionThread {
  const [header, setHeader] = useState<SessionHeader | null>(null);
  const [items, setItems] = useState<SessionItemDto[]>([]);
  const [turnActive, setTurnActive] = useState(false);
  const [gone, setGone] = useState(false);

  const load = useCallback(() => {
    request('sessions.get', { id })
      .then((s) => {
        setHeader(s.header);
        setItems(s.items);
        setTurnActive(s.turnActive);
      })
      .catch((e: Error) => (e.message === 'no such session' ? setGone(true) : onError(e.message)));
  }, [id, onError]);

  useEffect(() => {
    load();
    return on('sessions.update', (e) => {
      if (e.id !== id) return;
      if (e.reset) {
        load();
        return;
      }
      setHeader(e.header);
      setTurnActive(e.turnActive);
      if (e.items.length === 0) return;
      setItems((list) => {
        const next = [...list];
        for (const item of e.items) next[item.index] = item;
        // An index can only be skipped if an update was missed; refetch rather than show holes.
        if (next.some((x) => x === undefined)) {
          load();
          return list;
        }
        return next;
      });
    });
  }, [id, load]);

  return { header, items, turnActive, gone };
}

/** The scrolling list of messages, tool cards and prompts. Follows new output while the reader is at the bottom. */
export function ThreadItems({
  sessionId,
  taskId,
  items,
  turnActive,
  compact,
  hidden,
  emptyText,
  onError,
}: {
  sessionId: string;
  /** The agent's task, so file paths in its tool cards can open in that task's folders. */
  taskId: string | null;
  items: SessionItemDto[];
  turnActive: boolean;
  compact?: boolean;
  hidden?: boolean;
  emptyText: string;
  onError: (m: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  // Scrolling a hidden element does nothing, so catch up when it's shown again.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current && !hidden) el.scrollTop = el.scrollHeight;
  }, [items, turnActive, hidden]);

  // A pane narrowed or zoomed reflows its text, which moves the bottom away from a reader who was following it.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const follow = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    });
    follow.observe(el);
    return () => follow.disconnect();
  }, []);

  return (
    <div
      className="thread"
      ref={scroller}
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      }}
    >
      {items.length === 0 && <p className="empty">{emptyText}</p>}
      <ThreadTask.Provider value={taskId || null}>
        {items.map((item) => (
          <Item key={item.index} sessionId={sessionId} item={item} compact={compact} onError={onError} />
        ))}
      </ThreadTask.Provider>
      {turnActive && <div className="msg assistant working">working…</div>}
    </div>
  );
}

interface Props {
  id: string;
  /** The task's park note; this agent's line from it is shown above the composer while it's dormant. */
  parkNote: string | null;
  onError: (message: string) => void;
  /** The open tasks, for Link to task… on an agent with no task; without them it isn't offered. */
  tasks?: TaskListItem[];
  /** Shows the agent's task; without it the task id isn't a link. */
  onOpenTask?: (taskId: string) => void;
}

/** The thread of one controlled session: messages, tool cards, prompts that need an answer, and a composer. */
// The way back is the title bar's ←, the same from every view, so the thread has no link of its own.
export function SessionView({ id, parkNote, onError, tasks, onOpenTask }: Props) {
  const { header, items, turnActive, gone } = useSessionThread(id, onError);
  const [confirmStop, setConfirmStop] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [linking, setLinking] = useState(false);

  useReportSeen(id);

  if (gone) {
    return (
      <div className="session">
        <p className="empty">Ochre doesn't know this agent. It may belong to a task that was deleted.</p>
      </div>
    );
  }
  if (!header) return <p className="empty">Loading...</p>;

  const observed = header.observed;
  const dormant = header.status === 'dormant';
  const ownNote = dormant && !observed && parkNote ? parkNoteLines(parkNote).find((l) => l.who !== null && l.who === sessionName(header)) : undefined;
  const status = statusOf(header);
  const name = sessionName(header);
  const taskTitle = tasks?.find((t) => t.id === header.taskId)?.title;

  return (
    <div className="session">
      <header className="session-header">
        {renaming ? (
          <RenameInput
            initial={header.name ?? ''}
            label="Agent name"
            allowEmpty
            onDone={async (n) => {
              await request('sessions.rename', { id, name: n });
              setRenaming(false);
            }}
            onCancel={() => setRenaming(false)}
          />
        ) : observed ? (
          <span className="session-title" title="Started outside Ochre: rename it there with /rename">
            {name}
          </span>
        ) : (
          <button className="session-title rename-title" title="Rename (empty goes back to the folder's name)" onClick={() => setRenaming(true)}>
            {name}
          </button>
        )}
        <span className={`status status-${status}`}>
          <span className="dot" />
          {agentWord(status)}
        </span>
        {observed && !dormant && <span className="tag-outside">outside Ochre</span>}
        {header.taskId ? (
          onOpenTask && (
            <button className="link task-chip" title={taskTitle} onClick={() => onOpenTask(header.taskId)}>
              {header.taskId}
            </button>
          )
        ) : (
          tasks && (
            <span className="no-task">
              No task
              <button className="link" onClick={() => setLinking(true)}>
                Link to task…
              </button>
            </span>
          )
        )}
        <span className="spacer" />
        {!observed && !dormant && turnActive && <button onClick={() => request('sessions.interrupt', { id }).catch((e: Error) => onError(e.message))}>Interrupt</button>}
        {!observed && !dormant && (
          <button className="link danger" onClick={() => setConfirmStop(true)}>
            Stop
          </button>
        )}
      </header>
      <div className="session-meta">
        <PathText path={header.cwd} />
        <code title={header.id}>{header.id.slice(0, 8)}</code>
      </div>
      <AgentRouteWarning session={header} tasks={tasks ?? []} openTask={onOpenTask} onError={onError} />

      <ThreadItems sessionId={id} taskId={header.taskId} items={items} turnActive={turnActive} emptyText="Nothing yet. Write the first message below." onError={onError} />

      {ownNote && (
        <p className="own-note muted">
          <strong className="who">{ownNote.who}'s park note:</strong> {ownNote.text}
        </p>
      )}
      {observed && !dormant ? (
        <div className="composer">
          <div className="composer-frame read-only">
            <p className="read-only-note muted">Running outside Ochre, so Ochre only follows it here. Carry on with it where it's running; once it closes, you can carry it on here.</p>
            <div className="composer-foot">
              <Signals header={header} editable={false} onError={onError} onLinkTask={tasks ? () => setLinking(true) : undefined} />
            </div>
          </div>
        </div>
      ) : (
        <Composer
          sessionId={id}
          queued={header.queuedPrompts}
          dormant={dormant}
          autoFocus={!observed && (dormant || header.status === 'idle' || items.length === 0)}
          note={
            dormant
              ? [
                  observed ? `Started outside Ochre and closed since. Sending carries it on here as one of Ochre's agents${header.taskId ? ', working on this task' : ''}.` : 'Dormant: sending resumes it.',
                  header.contextTokens > 0 ? `Resuming re-sends ≈${tokens(header.contextTokens)} tokens of context.` : null,
                ]
                  .filter(Boolean)
                  .join(' ')
              : undefined
          }
          signals={<Signals header={header} editable={!observed} onError={onError} onLinkTask={tasks ? () => setLinking(true) : undefined} />}
          onError={onError}
        />
      )}

      <ConfirmDialog
        open={confirmStop}
        title="Stop this agent?"
        confirmLabel="Stop agent"
        danger
        onConfirm={() => {
          setConfirmStop(false);
          request('sessions.stop', { id }).catch((e: Error) => onError(e.message));
        }}
        onClose={() => setConfirmStop(false)}
      >
        <p>The Claude session ends and goes dormant. Its conversation stays {header.taskId ? 'on the task' : 'in Agents'}; sending a message resumes it.</p>
      </ConfirmDialog>
      {tasks && <LinkTaskDialog sessionId={linking ? id : null} tasks={tasks} onClose={() => setLinking(false)} onError={onError} />}
    </div>
  );
}

// Memoised: an update replaces only the items that changed, so a streaming reply re-renders one item, not the thread.
const Item = memo(function Item({ sessionId, item, compact, onError }: { sessionId: string; item: SessionItemDto; compact?: boolean; onError: (m: string) => void }) {
  switch (item.kind) {
    case 'user':
      return <div className="msg user">{item.text}</div>;
    case 'note':
      return <p className={item.error ? 'note error' : 'note'}>{item.text}</p>;
    case 'assistant':
      return (
        <div className="msg assistant">
          {(item.parts ?? []).map((p, i) => (
            <Part key={i} part={p} />
          ))}
        </div>
      );
    case 'permission':
      return item.permission ? <Permission sessionId={sessionId} p={item.permission} compact={compact} onError={onError} /> : null;
  }
});

function Part({ part }: { part: AssistantPartDto }) {
  if (part.kind === 'text') {
    // Streaming text stays plain so a half-written code fence doesn't reflow the whole reply on every batch.
    return part.streaming ? <div className="text streaming">{part.text}</div> : <div className="text markdown" dangerouslySetInnerHTML={{ __html: renderMarkdown(part.text) }} />;
  }
  if (part.kind === 'thinking') {
    return (
      <details className="thinking">
        <summary>Thinking</summary>
        <div className="text">{part.text}</div>
      </details>
    );
  }
  const file = toolFile(part.toolName, part.inputJson);
  return (
    <details className={`tool tool-${part.status}`}>
      <summary>
        <span className="tool-status" aria-label={part.status ?? ''} />
        {file ? (
          <>
            {part.text.split(' ')[0]} <ToolPath path={file.path} at={file.at} edits={file.edits} />
          </>
        ) : (
          part.text
        )}
      </summary>
      {part.diff ? (
        <pre className="diff">
          {part.diff.map((line, i) => (
            <span key={i} className={line[0] === '+' ? 'add' : line[0] === '-' ? 'del' : line[0] === '@' ? 'meta' : ''}>
              {line.slice(1)}
              {'\n'}
            </span>
          ))}
        </pre>
      ) : (
        part.inputJson && part.inputJson !== '{}' && <pre className="tool-input">{pretty(part.inputJson)}</pre>
      )}
      {part.result && <pre className="tool-result">{part.result}</pre>}
    </details>
  );
}

function Permission({ sessionId, p, compact, onError }: { sessionId: string; p: PermissionDto; compact?: boolean; onError: (m: string) => void }) {
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  if (p.resolution !== 'pending') {
    const what = p.questions ? 'Question' : p.plan !== null ? 'Plan' : p.toolName;
    const outcome =
      p.resolution === 'allowed'
        ? p.answerSummary ?? (p.switchedMode ? `allowed, mode → ${p.switchedMode}` : 'allowed')
        : p.resolution === 'denied'
          ? 'declined'
          : p.resolution === 'answeredElsewhere'
            ? 'answered elsewhere'
            : 'no longer waiting';
    return (
      <p className="note">
        {what}: {outcome}
      </p>
    );
  }

  async function respond(allow: boolean, switchMode: string | null = null, withAnswers = false) {
    setBusy(true);
    try {
      await request('sessions.respond', {
        id: sessionId,
        requestId: p.requestId,
        allow,
        switchMode,
        answers: withAnswers ? Object.entries(answers).map(([question, labels]) => ({ question, labels })) : null,
        denyMessage: null,
      });
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (p.questions) {
    const complete = p.questions.every((q) => (answers[q.question] ?? []).length > 0);
    return (
      <div className="card ask">
        {p.questions.map((q) => (
          <fieldset key={q.question}>
            <legend>{q.question}</legend>
            {q.options.map((o) => {
              const chosen = (answers[q.question] ?? []).includes(o.label);
              return (
                <label key={o.label} className="option">
                  <input
                    type={q.multiSelect ? 'checkbox' : 'radio'}
                    name={q.question}
                    checked={chosen}
                    onChange={(e) =>
                      setAnswers((a) => {
                        const current = a[q.question] ?? [];
                        const next = q.multiSelect ? (e.target.checked ? [...current, o.label] : current.filter((l) => l !== o.label)) : [o.label];
                        return { ...a, [q.question]: next };
                      })
                    }
                  />
                  <span>
                    {o.label}
                    {o.description && <small>{o.description}</small>}
                  </span>
                </label>
              );
            })}
          </fieldset>
        ))}
        <div className="card-actions">
          <button onClick={() => respond(false)} disabled={busy}>
            Decline
          </button>
          <button className="primary" onClick={() => respond(true, null, true)} disabled={busy || !complete}>
            Answer
          </button>
        </div>
      </div>
    );
  }

  if (p.plan !== null) {
    return (
      <div className="card plan-approval">
        <h4>Plan ready</h4>
        <div className="markdown" dangerouslySetInnerHTML={{ __html: renderMarkdown(p.plan) }} />
        <div className="card-actions">
          <button onClick={() => respond(false)} disabled={busy}>
            Keep planning
          </button>
          {p.suggestedMode && (
            <button onClick={() => respond(true, p.suggestedMode)} disabled={busy}>
              Approve, {p.suggestedMode}
            </button>
          )}
          <button className="primary" onClick={() => respond(true)} disabled={busy}>
            Approve
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="card permission">
      <h4>Allow {p.toolName}?</h4>
      {p.description && <p>{p.description}</p>}
      {p.inputJson !== '{}' && <pre className="tool-input">{pretty(p.inputJson)}</pre>}
      <div className="card-actions">
        <button onClick={() => respond(false)} disabled={busy}>
          Deny
        </button>
        {p.suggestedMode && (
          <button onClick={() => respond(true, p.suggestedMode)} disabled={busy}>
            Allow, switch to {p.suggestedMode}
          </button>
        )}
        {/* In a grid, a prompt arriving in one pane mustn't take focus from a message being typed in another. */}
        <button className="primary" onClick={() => respond(true)} disabled={busy} autoFocus={!compact}>
          Allow
        </button>
      </div>
    </div>
  );
}

const Chevron = () => <span className="chevron" aria-hidden="true" />;

function BranchIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3">
      <circle cx="3" cy="2.5" r="1.3" />
      <circle cx="3" cy="9.5" r="1.3" />
      <circle cx="9" cy="4" r="1.3" />
      <path d="M3 3.8v4.4M9 5.3c0 2-6 1.5-6 2.9" />
    </svg>
  );
}

/**
 * The session's settings and signals under the message box, after Perch's composer footer: one "model │ effort" pill
 * (effort is per model), the permission mode, the branch, and how full its context is. They shape the next message,
 * so they sit with it. Not editable for a session Ochre doesn't run (yet): they show what it ran with.
 */
function Signals({ header, editable, onError, onLinkTask }: { header: SessionHeader; editable: boolean; onError: (m: string) => void; onLinkTask?: () => void }) {
  const id = header.id;
  const locked = "Carry it on here first; these apply once it's one of Ochre's agents.";
  const fill = header.contextTokens > 0 ? header.contextTokens / contextWindow(header.model, header.contextTokens) : 0;
  const pct = Math.min(100, Math.round(fill * 100));
  const level = pct >= 80 ? 'red' : pct >= 65 ? 'orange' : pct >= 50 ? 'yellow' : 'ok';
  const window = contextWindow(header.model, header.contextTokens);
  const cost = header.costUsd > 0 ? ` ≈ $${header.costUsd.toFixed(2)} at API prices; on a Pro or Max plan nothing is billed per token.` : '';
  // Empty only before Claude names its model, or for a model that takes no level; the tooltip says which.
  const effortShown = header.effortInUse || '—';
  const effortTitle = header.effortInUse ? `${header.effortInUse}: ${header.effortFrom}` : header.effortFrom;

  return (
    <div className="signals">
      {editable ? (
        <span className="sig joined">
          <Menu
            ariaLabel={`Model: ${modelLabel(header.model)}`}
            buttonClass="sig-half"
            label={
              <>
                {modelLabel(header.model)}
                <Chevron />
              </>
            }
            items={models.map((m) => ({
              key: m.id,
              label: <span className="grow">{m.label}</span>,
              current: modelLabel(header.model) === m.label,
              onSelect: () => request('sessions.setModel', { id, model: m.id }).catch((e: Error) => onError(e.message)),
            }))}
          />
          <Menu
            ariaLabel={`Effort: ${effortShown}`}
            buttonClass="sig-half"
            title={effortTitle}
            label={
              <>
                {effortShown}
                <Chevron />
              </>
            }
            items={efforts.map((level) => ({
              key: level,
              label: <span className="grow">{level === 'auto' ? `Default${header.effortDefault ? ` · ${header.effortDefault}` : ''}` : level}</span>,
              title: level === 'auto' ? 'What Claude picks with no level set: your settings, else the model’s own default' : undefined,
              current: level === header.effort,
              onSelect: () => request('sessions.setEffort', { id, effort: level }).catch((e: Error) => onError(e.message)),
            }))}
          />
        </span>
      ) : (
        header.model && (
          <span className="sig" title={`${locked} Effort: ${effortTitle}`}>
            {modelLabel(header.model)}
            {header.effortInUse && <span className="sig-sub">{header.effortInUse}</span>}
          </span>
        )
      )}
      {editable ? (
        <Menu
          ariaLabel={`Permissions: ${modeShort(header.permissionMode)}`}
          buttonClass="sig sig-mode"
          title={modes.find((m) => m.id === header.permissionMode)?.title}
          label={
            <>
              <ModeGlyph mode={header.permissionMode} />
              {modeShort(header.permissionMode)}
              <Chevron />
            </>
          }
          items={modes.map((m) => ({
            key: m.id,
            label: (
              <span className="grow mode-item">
                <ModeGlyph mode={m.id} />
                {m.short}
                {m.id === header.permissionModeDefault && <span className="muted">(default)</span>}
              </span>
            ),
            title: m.title,
            current: m.id === header.permissionMode,
            onSelect: () => request('sessions.setPermissionMode', { id, mode: m.id }).catch((e: Error) => onError(e.message)),
          }))}
        />
      ) : null}
      {header.branch && <BranchPill header={header} onError={onError} onLinkTask={onLinkTask} />}
      {header.contextTokens > 0 && (
        <span className={`sig context ctx-${level}`} title={`${header.contextTokens.toLocaleString()} of a ${tokens(window)}-token context window.${cost}`}>
          <span className="ctx-bar">
            <span style={{ width: `${pct}%` }} />
          </span>
          {pct}%
        </span>
      )}
    </div>
  );
}

type BranchAsk = { kind: 'claim'; taskId: string; checkout: UnownedCheckoutDto; branch: string } | { kind: 'info'; text: string; linkTask?: boolean };

/**
 * The agent's branch; a click shows it in Git. Git draws a task's own folders (ADR 0027), so when the agent works in
 * a checkout of the task's repo on a branch the task doesn't own, the pill offers to claim the branch first.
 */
function BranchPill({ header, onError, onLinkTask }: { header: SessionHeader; onError: (m: string) => void; onLinkTask?: () => void }) {
  const { tasks, openHistory } = useContext(FileLinks);
  const [ask, setAsk] = useState<BranchAsk | null>(null);
  const [busy, setBusy] = useState(false);
  const task = header.taskId ? tasks.find((t) => t.id === header.taskId) : undefined;
  const folder = task ? taskFolderOf(task, header.cwd) : null;
  const leaf = (p: string) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? p;

  async function show() {
    if (!openHistory) return setAsk({ kind: 'info', text: 'The git module is off, so there is no graph to show. Turn it on in Settings.' });
    if (!task) return setAsk({ kind: 'info', text: `Git shows a task's own folders. Link this agent to a task whose repo holds ${leaf(header.cwd)} to see ${header.branch} there.`, linkTask: !!onLinkTask });
    setBusy(true);
    try {
      // Asked fresh: the task list in the page may not have the checkout yet.
      const at = await request('tasks.locateFolder', { taskId: task.id, path: header.cwd });
      if (at.folder) return openHistory(task.id, at.folder, at.worktree);
      const c = at.unowned;
      if (!c) return setAsk({ kind: 'info', text: `${leaf(header.cwd)} isn't one of ${task.id}'s folders or a checkout of its repos. Add its repo to the task (Repos, +) to see it in Git.` });
      if (!c.branch) return setAsk({ kind: 'info', text: `${leaf(c.path)} has no branch checked out (a detached HEAD), so there's no branch for ${task.id} to claim.` });
      if (c.isDefault)
        return setAsk({ kind: 'info', text: `${leaf(c.path)} is on ${c.branch}, ${leaf(c.repo)}'s default branch, which every task on the repo shares, so ${task.id} doesn't claim it. Open the repo's own graph from the task's Repos card.` });
      setAsk({ kind: 'claim', taskId: task.id, checkout: c, branch: c.branch });
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function claim(a: Extract<BranchAsk, { kind: 'claim' }>) {
    setBusy(true);
    try {
      await request('tasks.claimBranch', { taskId: a.taskId, repo: a.checkout.repo, branch: a.branch });
      setAsk(null);
      openHistory?.(a.taskId, a.checkout.path, true);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="sig sig-branch"
        disabled={busy}
        title={folder ? (folder.worktree ? `${header.branch}: this worktree's branch against its base, in Git` : `${header.branch}: the repo's branches and history, in Git`) : `${header.branch}: show it in Git`}
        onClick={() => void show()}
      >
        <BranchIcon />
        {header.branch}
      </button>
      {ask?.kind === 'claim' && (
        <ConfirmDialog open title={`Claim ${ask.branch} for ${ask.taskId}?`} confirmLabel="Claim and show in Git" busy={busy} onConfirm={() => void claim(ask)} onClose={() => setAsk(null)}>
          <p>
            The agent works in <PathText path={ask.checkout.path} />, a checkout of {leaf(ask.checkout.repo)} on <code>{ask.branch}</code>, a branch {ask.taskId} doesn't own yet.
          </p>
          <p className="muted">
            Once {ask.taskId} owns the branch, every checkout of it is one of the task's folders, wherever it is or whoever made it: in Git, Files and Changes. Nothing on disk changes.
          </p>
        </ConfirmDialog>
      )}
      {ask?.kind === 'info' && (
        <Dialog
          open
          title={`${header.branch} in Git`}
          onClose={() => setAsk(null)}
          actions={
            <>
              {ask.linkTask && onLinkTask && (
                <button
                  onClick={() => {
                    setAsk(null);
                    onLinkTask();
                  }}
                >
                  Link to task…
                </button>
              )}
              <button className="primary" onClick={() => setAsk(null)}>
                OK
              </button>
            </>
          }
        >
          <p>{ask.text}</p>
        </Dialog>
      )}
    </>
  );
}

interface ComposerProps {
  sessionId: string;
  queued: number;
  dormant: boolean;
  autoFocus: boolean;
  /** One line with the button beside it, for a grid pane; named so several composers can be told apart. */
  compact?: { name: string; busy: boolean };
  /** A line above the box, e.g. what sending a dormant session will do. */
  note?: string;
  /** The settings and signals row inside the box's frame (Signals). */
  signals?: ReactNode;
  onError: (m: string) => void;
}

export function Composer({ sessionId, queued, dormant, autoFocus, compact, note, signals, onError }: ComposerProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  async function send() {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    try {
      await request('sessions.send', { id: sessionId, text: t });
      setText('');
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  const placeholder = compact
    ? dormant
      ? `Sending resumes ${compact.name} with its conversation`
      : `Message ${compact.name}${compact.busy ? ' (queued until its turn ends)' : ''}`
    : dormant
      ? 'This agent is dormant. Sending resumes it with its conversation.'
      : 'Message the agent. Enter sends, Shift+Enter adds a line.';

  const box = (
    <textarea
      rows={compact ? 1 : 3}
      autoFocus={autoFocus}
      aria-label={compact ? `Message ${compact.name}` : 'Message the agent'}
      value={text}
      placeholder={placeholder}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          void send();
        }
      }}
    />
  );
  const button = (
    <button className="primary" title="Send ↵ · new line ⇧↵" onClick={() => void send()} disabled={sending || !text.trim()}>
      {dormant ? 'Resume and send' : 'Send'}
    </button>
  );

  if (compact) {
    return (
      <div className="composer compact">
        {box}
        <div className="composer-actions">
          {queued > 0 && <span className="muted">{queued} queued</span>}
          {button}
        </div>
      </div>
    );
  }

  // After Perch's composer: one frame holding the box and, under it, the settings and signals beside Send.
  return (
    <div className="composer">
      {note && <p className="composer-note muted">{note}</p>}
      <div className="composer-frame">
        {box}
        <div className="composer-foot">
          {signals}
          <span className="spacer" />
          {queued > 0 && <span className="muted small">{queued} queued</span>}
          {button}
        </div>
      </div>
    </div>
  );
}

function pretty(json: string): string {
  try {
    return JSON.stringify(JSON.parse(json), null, 2);
  } catch {
    return json;
  }
}
