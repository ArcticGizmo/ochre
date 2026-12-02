import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReportSeen } from '../attention/useAttention';
import { on, request, type AssistantPartDto, type PermissionDto, type SessionHeader, type SessionItemDto, type TaskListItem } from '../bridge';
import { ConfirmDialog } from '../Dialog';
import { renderMarkdown } from '../markdown';
import { ThreadTask, ToolPath, toolFile } from './fileLinks';
import { PathText } from '../PathText';
import { Menu } from '../Menu';
import { agentWord, parkNoteLines, sessionName, statusOf } from '../tasks/present';
import { RenameInput } from '../tasks/sections';
import { LinkTaskDialog } from './LinkTaskDialog';

// The latest of each family. The host accepts any model id, so this list is only what's offered.
const models = [
  { id: 'claude-fable-5-2', label: 'Fable 5.2' },
  { id: 'claude-opus-5-5', label: 'Opus 5.5' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5' },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5' },
];

const efforts = ['auto', 'low', 'medium', 'high', 'xhigh', 'max'];

// The host's permission modes, worded as what the agent will do.
const modes = [
  { id: 'default', label: 'Ask before edits and commands', short: 'ask first' },
  { id: 'acceptEdits', label: 'Accept edits, ask before commands', short: 'accept edits' },
  { id: 'plan', label: 'Plan first', short: 'plan first' },
  { id: 'auto', label: 'Auto', short: 'auto' },
];
const modeShort = (id: string) => modes.find((m) => m.id === id)?.short ?? id;

export const modelLabel = (id: string) => models.find((m) => m.id === id)?.label ?? (id || 'Default model');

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
        {!observed && (
          <>
            <Menu
              ariaLabel={`Model: ${modelLabel(header.model)}`}
              buttonClass="picker"
              label={
                <>
                  {modelLabel(header.model)}
                  <span className="chevron" aria-hidden="true" />
                </>
              }
              items={models.map((m) => ({
                key: m.id,
                label: <span className="grow">{m.label}</span>,
                current: m.id === header.model,
                onSelect: () => request('sessions.setModel', { id, model: m.id }).catch((e: Error) => onError(e.message)),
              }))}
            />
            <Menu
              ariaLabel={`Effort: ${header.effort}`}
              buttonClass="picker"
              label={
                <>
                  effort {header.effort}
                  <span className="chevron" aria-hidden="true" />
                </>
              }
              items={efforts.map((level) => ({
                key: level,
                label: <span className="grow">{level}</span>,
                current: level === header.effort,
                onSelect: () => request('sessions.setEffort', { id, effort: level }).catch((e: Error) => onError(e.message)),
              }))}
            />
            <Menu
              ariaLabel={`Permissions: ${modeShort(header.permissionMode)}`}
              buttonClass="picker"
              label={
                <>
                  {modeShort(header.permissionMode)}
                  <span className="chevron" aria-hidden="true" />
                </>
              }
              items={modes.map((m) => ({
                key: m.id,
                label: <span className="grow">{m.label}</span>,
                current: m.id === header.permissionMode,
                onSelect: () => request('sessions.setPermissionMode', { id, mode: m.id }).catch((e: Error) => onError(e.message)),
              }))}
            />
          </>
        )}
        {!observed && !dormant && turnActive && <button onClick={() => request('sessions.interrupt', { id }).catch((e: Error) => onError(e.message))}>Interrupt</button>}
        {!observed && !dormant && (
          <button className="link danger" onClick={() => setConfirmStop(true)}>
            Stop
          </button>
        )}
      </header>
      <div className="session-meta">
        <PathText path={header.cwd} />
        {header.branch && <span>{header.branch}</span>}
        {header.contextTokens > 0 && (
          <span title={header.costUsd > 0 ? `≈ $${header.costUsd.toFixed(2)} at API prices. On a Pro or Max plan nothing is billed per token.` : undefined}>
            {Math.round(header.contextTokens / 1000)}k context
          </span>
        )}
        <code title={header.id}>{header.id.slice(0, 8)}</code>
      </div>

      <ThreadItems sessionId={id} taskId={header.taskId} items={items} turnActive={turnActive} emptyText="Nothing yet. Write the first message below." onError={onError} />

      {ownNote && (
        <p className="own-note muted">
          <strong className="who">{ownNote.who}'s park note:</strong> {ownNote.text}
        </p>
      )}
      {observed && !dormant ? (
        <p className="read-only-note muted">Running outside Ochre, so Ochre only follows it here. Carry on with it where it's running; once it closes, you can carry it on here.</p>
      ) : observed ? (
        <>
          <p className="read-only-note muted">Started outside Ochre and closed since. Sending a message carries it on here as one of Ochre's agents{header.taskId ? ', working on this task' : ''}.</p>
          <Composer sessionId={id} queued={header.queuedPrompts} dormant autoFocus={false} onError={onError} />
        </>
      ) : (
        <Composer sessionId={id} queued={header.queuedPrompts} dormant={dormant} autoFocus={dormant || header.status === 'idle' || items.length === 0} onError={onError} />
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

interface ComposerProps {
  sessionId: string;
  queued: number;
  dormant: boolean;
  autoFocus: boolean;
  /** One line with the button beside it, for a grid pane; named so several composers can be told apart. */
  compact?: { name: string; busy: boolean };
  onError: (m: string) => void;
}

export function Composer({ sessionId, queued, dormant, autoFocus, compact, onError }: ComposerProps) {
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

  return (
    <div className={compact ? 'composer compact' : 'composer'}>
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
      <div className="composer-actions">
        {queued > 0 && <span className="muted">{queued} queued</span>}
        <button className="primary" onClick={() => void send()} disabled={sending || !text.trim()}>
          {dormant ? 'Resume and send' : 'Send'}
        </button>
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
