import { Fragment, useCallback, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { on, request, type PlanItemDto, type TaskDetail, type TaskSectionDto, type TaskStateDto } from '../bridge';
import { ConfirmDialog } from '../Dialog';
import { renderMarkdown } from '../markdown';
import { Menu } from '../Menu';
import { PathText } from '../PathText';
import { SessionView } from '../sessions/SessionView';
import { StartAgentDialog } from '../sessions/StartAgentDialog';
import { useSessions } from '../sessions/useSessions';
import { ParkDialog } from './ParkDialog';
import { LinkSuggestions } from '../sessions/OutsideSessions';
import type { AppContext, FolderStatuses, TaskSectionProps } from '../modules';
import { TaskFolders } from '../worktrees/TaskFolders';
import { agentStatus, agentWord, ParkNote, sessionName, stateLabel, states, when } from './present';
import { chipsFor, FreeSection, SectionHeading, SectionShell, type SplitPart } from './sections';

interface Props {
  id: string;
  /** The agent whose thread this window shows in place of the task; per window, so two windows can differ. */
  openSession: string | null;
  onOpenSession: (sessionId: string | null) => void;
  /**
   * Blocks the running modules add to the task (ADR 0012), each placed by a `{#blockId}` heading in the task file
   * (ADR 0016), else in its default place after Agents.
   */
  sections: { id: string; blockId: string; Section: ComponentType<TaskSectionProps> }[];
  /** What the running modules add beside the Agents heading. */
  agentsActions: { id: string; Section: ComponentType<TaskSectionProps> }[];
  /** What the running modules show beside each repo and worktree. */
  folderStatuses: FolderStatuses;
  ctx: AppContext;
  onError: (message: string) => void;
  onDeleted: () => void;
}

export function TaskView({ id, openSession, onOpenSession, sections, agentsActions, folderStatuses, ctx, onError, onDeleted }: Props) {
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [gone, setGone] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [startingAgent, setStartingAgent] = useState(false);
  const [parking, setParking] = useState(false);
  const [confirmDone, setConfirmDone] = useState(false);
  const live = useSessions();

  const load = useCallback(() => {
    request('tasks.get', { id })
      .then((t) => {
        setTask(t);
        setGone(false);
      })
      .catch((e: Error) => {
        // Deleted elsewhere (another window, or the file removed on disk) isn't an error worth a banner.
        if (e.message === 'no such task') setGone(true);
        else onError(e.message);
      });
  }, [id, onError]);

  useEffect(() => {
    load();
    return on('tasks.changed', (e) => {
      if (e.id === id) load();
    });
  }, [id, load]);

  async function run(p: Promise<TaskDetail>) {
    try {
      setTask(await p);
    } catch (e) {
      onError((e as Error).message);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await request('tasks.delete', { id });
      setConfirmDelete(false);
      onDeleted();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  if (gone) return <p className="empty">This task no longer exists.</p>;
  if (!task) return <p className="empty">Loading...</p>;
  if (openSession)
    return <SessionView key={openSession} id={openSession} backLabel={task.id} parkNote={task.park?.note ?? null} onBack={() => onOpenSession(null)} onError={onError} />;

  const update = (fields: { title?: string; repos?: string[] }) => run(request('tasks.update', { id, title: fields.title ?? null, repos: fields.repos ?? null }));

  // Throws, so the editor can keep the draft and show why it was refused.
  const setText = async (name: string, text: string, expected: string | null) => setTask(await request('tasks.setSectionText', { id, name, text, expected }));

  // The new sections go in first and the original keeps its text until they're all in, so a failure part way leaves
  // text in two places rather than losing any.
  const split = async (name: string, before: string, parts: SplitPart[], expected: string) => {
    let after = name;
    for (const part of parts) {
      setTask(await request('tasks.addSection', { id, name: part.name, sectionId: null, classes: null, after, text: part.text }));
      after = part.name;
    }
    await setText(name, before, expected);
  };

  function chooseState(s: TaskStateDto) {
    if (!task || s === task.state) return;
    // Parking and finishing go through their dialogs, so agents are still asked for notes and Done is confirmed.
    if (s === 'parked') setParking(true);
    else if (s === 'done') setConfirmDone(true);
    else void run(request('tasks.setState', { id, state: s }));
  }

  // Live blocks, in their default order. A `{#id}` heading in the file places one there and names it; the rest show
  // just before the log, as the page always laid them out.
  type Block = { id: string; render: (title: string | null, chips: string[], collapsed: boolean) => ReactNode };
  const blocks: Block[] = [
    {
      id: 'repos',
      render: (title, chips, collapsed) => (
        <SectionShell title={title ?? 'Repos'} chips={chips} collapsed={collapsed}>
          <TaskFolders taskId={task.id} repos={task.repos} worktrees={task.worktrees} statuses={folderStatuses} ctx={ctx} onSaveRepos={(repos) => update({ repos })} />
        </SectionShell>
      ),
    },
    {
      id: 'agents',
      render: (title, chips, collapsed) => (
        <SectionShell
          title={title ?? 'Agents'}
          chips={chips}
          collapsed={collapsed}
          actions={agentsActions.map(({ id: moduleId, Section }) => (
            <Section key={moduleId} task={task} ctx={ctx} />
          ))}
        >
          {task.sessions.length === 0 ? (
            <p className="empty">No agents yet.</p>
          ) : (
            <ul className="plain agents">
              {task.sessions.map((s) => {
                const status = agentStatus(s.id, live);
                return (
                  <li key={s.id}>
                    <span className={`status status-${status}`}>
                      <span className="dot" />
                      {agentWord(status)}
                    </span>
                    <span className="who">{sessionName(s)}</span>
                    {s.binding === 'confirmed' && <span className="tag-outside">outside Ochre</span>}
                    <PathText path={s.cwd} />
                    <code title={s.id}>{s.id.slice(0, 8)}</code>
                    {status !== 'ended' && (
                      <button className="link" onClick={() => onOpenSession(s.id)}>
                        Open
                      </button>
                    )}
                    {s.binding === 'confirmed' && (
                      <button className="link" title="Take this session off the task; it carries on outside Ochre" onClick={() => request('sessions.unbind', { id: s.id }).catch((e: Error) => onError(e.message))}>
                        Unlink
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <button className="start-agent" onClick={() => setStartingAgent(true)}>
            Start agent
          </button>
        </SectionShell>
      ),
    },
    ...sections.map(({ id: moduleId, blockId, Section }) => ({
      id: blockId,
      render: (title: string | null, chips: string[]) => <Section key={moduleId} task={task} ctx={ctx} heading={title === null ? undefined : <SectionHeading title={title} chips={chips} />} />,
    })),
    {
      id: 'links',
      render: (title, chips, collapsed) =>
        (title !== null || task.links.length > 0) && (
          <SectionShell title={title ?? 'Links'} chips={chips} collapsed={collapsed}>
            {task.links.length === 0 ? (
              <p className="empty">No links.</p>
            ) : (
              <ul className="plain">
                {task.links.map((l) => (
                  <li key={l.id}>
                    <span className="kind">{l.kind}</span> {l.ref}
                    {l.title && <> - {l.title}</>}
                  </li>
                ))}
              </ul>
            )}
          </SectionShell>
        ),
    },
  ];

  const plan = (s: TaskSectionDto | null) => (
    <SectionShell title={s?.name || 'Plan'} chips={s ? chipsFor(s, true) : []} collapsed={s?.classes.includes('collapsed') ?? false}>
      {task.planText && <div className="markdown plan-text" dangerouslySetInnerHTML={{ __html: renderMarkdown(task.planText) }} />}
      <Plan
        items={task.plan}
        agentChanged={task.agentChangedItems}
        onCheck={(itemId, done) => run(request('plan.check', { id, itemId, done }))}
        onAdd={(text, parentId) => run(request('plan.add', { id, text, parentId }))}
      />
    </SectionShell>
  );

  const log = (s: TaskSectionDto) => (
    <section>
      <details>
        <summary>
          {s.name || 'Log'} ({task.log.length})
          {s.id === 'log' && <span className="section-chip">log</span>}
        </summary>
        <ul className="log">
          {[...task.log].reverse().map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </details>
    </section>
  );

  /** The task's sections in file order (ADR 0016), with the plan and the unplaced blocks where they belong. */
  function body() {
    if (!task) return null;
    const placed = new Set(task.sections.flatMap((s) => (s.kind === 'block' && s.id ? [s.id] : [])));
    const out: ReactNode[] = [];
    // A task with no plan still offers one where adding a step will put it: at the top.
    let planShown = task.sections.some((s) => s.kind === 'plan');
    let unplacedShown = false;
    const showPlan = () => {
      planShown = true;
      out.push(<Fragment key="plan:new">{plan(null)}</Fragment>);
    };
    const showUnplaced = () => {
      unplacedShown = true;
      for (const b of blocks) if (!placed.has(b.id)) out.push(<Fragment key={`block:${b.id}`}>{b.render(null, [], false)}</Fragment>);
    };

    task.sections.forEach((s, i) => {
      const key = `${i}:${s.name}`;
      if (!planShown && s.name !== '') showPlan();
      if (s.kind === 'plan') return out.push(<Fragment key={key}>{plan(s)}</Fragment>);
      if (s.kind === 'log') {
        if (!unplacedShown) showUnplaced();
        return out.push(<Fragment key={key}>{log(s)}</Fragment>);
      }
      const block = s.kind === 'block' ? blocks.find((b) => b.id === s.id) : undefined;
      if (block) return out.push(<Fragment key={key}>{block.render(s.name, chipsFor(s, true), s.classes.includes('collapsed'))}</Fragment>);
      // A marker for a block that isn't here (its module is off) places nothing; text under it still shows.
      if (s.kind === 'block' && !s.body) return;
      out.push(
        <FreeSection
          key={key}
          section={s}
          chips={chipsFor(s, false)}
          agentChanged={task.agentChangedNotes && s.name.trim().toLowerCase() === 'notes'}
          onSave={s.kind === 'free' ? (text, expected) => setText(s.name, text, expected) : undefined}
          onSplit={s.kind === 'free' ? (before, parts, expected) => split(s.name, before, parts, expected) : undefined}
        />,
      );
    });
    if (!planShown) showPlan();
    if (!unplacedShown) showUnplaced();
    return out;
  }

  return (
    <article className="task">
      <header className="task-header">
        <div className="task-heading">
          <TitleEditor title={task.title} onSave={(title) => update({ title })} />
          <div className="task-id">
            <code>{task.id}</code>
            {task.created && <span> · created {when(task.created)}</span>}
            {task.updated && <span> · updated {when(task.updated)}</span>}
          </div>
        </div>
        <div className="task-actions">
          <Menu
            ariaLabel={`State: ${stateLabel[task.state]}`}
            buttonClass={`pill state-${task.state} state-button`}
            label={
              <>
                <span className="dot" />
                {stateLabel[task.state]}
                <span className="chevron" aria-hidden="true" />
              </>
            }
            items={states.map((s) => ({
              key: s,
              label: (
                <>
                  <span className={`dot state-${s}`} />
                  <span className="grow">{s === 'done' && task.state !== 'done' ? 'Done…' : s === 'parked' && task.state !== 'parked' ? 'Parked…' : stateLabel[s]}</span>
                </>
              ),
              current: s === task.state,
              separatorBefore: s === 'done',
              onSelect: () => chooseState(s),
            }))}
          />
          {task.state === 'parked' ? (
            <button className="primary" onClick={() => run(request('tasks.setState', { id, state: 'active' }))}>
              Resume
            </button>
          ) : (
            task.state !== 'done' && <button onClick={() => setParking(true)}>Park</button>
          )}
          <button className="link icon-only" aria-label="Open in new window" title="Open in new window" onClick={() => ctx.openInWindow(task.id)}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <rect x="1.7" y="4.7" width="9.6" height="9.6" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
              <path d="M5 1.7h7.8a1.5 1.5 0 0 1 1.5 1.5V11" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
          <Menu
            ariaLabel="More actions"
            buttonClass="link more"
            label={<span aria-hidden="true">⋯</span>}
            items={[{ key: 'delete', label: 'Delete task…', danger: true, onSelect: () => setConfirmDelete(true) }]}
          />
        </div>
      </header>

      <ConfirmDialog
        open={confirmDone}
        title={`Mark ${task.id} done?`}
        confirmLabel="Mark done"
        onConfirm={() => {
          setConfirmDone(false);
          void run(request('tasks.setState', { id, state: 'done' }));
        }}
        onClose={() => setConfirmDone(false)}
      >
        <p>
          <strong>{task.title}</strong> moves to Done and leaves Today and the open list. Its agents aren't stopped. You can reopen it from the Done filter.
        </p>
      </ConfirmDialog>

      <ParkDialog
        open={parking}
        taskId={task.id}
        title={task.title}
        running={live.filter((s) => s.taskId === task.id && s.status !== 'dormant' && !s.observed)}
        onClose={() => setParking(false)}
        onParked={() => setParking(false)}
      />

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${task.id}?`}
        confirmLabel="Delete task"
        danger
        busy={deleting}
        onConfirm={remove}
        onClose={() => setConfirmDelete(false)}
      >
        <p>
          <strong>{task.title}</strong> will be removed from Ochre. Its file moves to the <code>.trash</code> folder next to your tasks, so it can be restored by moving it back. Its id won't be reused.
        </p>
      </ConfirmDialog>

      {task.park && (task.park.note || task.parkingWaitingFor.length > 0) && (task.state === 'parked' || task.state === 'active') && (
        <section className="park">
          <h3>
            Where you left off <span className="h3-aside">· parked {when(task.park.at)}</span>
          </h3>
          {task.park.note && <ParkNote note={task.park.note} />}
          {task.parkingWaitingFor.length > 0 && (
            <p className="muted">
              Waiting for park notes from{' '}
              {task.parkingWaitingFor.map((sid) => task.sessions.find((s) => s.id === sid)?.role ?? sid.slice(0, 8)).join(', ')}...
            </p>
          )}
        </section>
      )}

      <LinkSuggestions taskId={task.id} live={live} onOpen={onOpenSession} onError={onError} />

      {(task.agentChangedItems.length > 0 || task.agentChangedNotes) && (
        <div className="review-bar">
          <span>
            Agents changed{' '}
            {[
              task.agentChangedItems.length > 0 && `${task.agentChangedItems.length} plan item${task.agentChangedItems.length === 1 ? '' : 's'}`,
              task.agentChangedNotes && 'the notes',
            ]
              .filter(Boolean)
              .join(' and ')}{' '}
            since you last looked.
          </span>
          <button onClick={() => run(request('tasks.reviewAgentChanges', { id }))}>Mark reviewed</button>
        </div>
      )}

      {body()}

      {/* Outside the Agents block, which can sit anywhere on the page or nowhere. */}
      <StartAgentDialog
        open={startingAgent}
        taskId={task.id}
        title={task.title}
        repos={task.repos}
        worktrees={task.worktrees}
        onClose={() => setStartingAgent(false)}
        onStarted={(sessionId) => {
          setStartingAgent(false);
          onOpenSession(sessionId);
        }}
      />
    </article>
  );
}

function TitleEditor({ title, onSave }: { title: string; onSave: (title: string) => void }) {
  const [value, setValue] = useState(title);
  useEffect(() => setValue(title), [title]);
  const commit = () => {
    const t = value.trim();
    if (t && t !== title) onSave(t);
    else setValue(title);
  };
  return (
    <input
      className="title-input"
      value={value}
      maxLength={200}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setValue(title);
          e.currentTarget.blur();
        }
      }}
    />
  );
}

interface PlanProps {
  items: PlanItemDto[];
  /** Items agents added or ticked since the user last reviewed them. */
  agentChanged: string[];
  onCheck: (itemId: string, done: boolean) => void;
  onAdd: (text: string, parentId: string | null) => void;
}

function Plan({ items, agentChanged, onCheck, onAdd }: PlanProps) {
  const [addingUnder, setAddingUnder] = useState<string | null>(null);

  const renderItems = (list: PlanItemDto[]) => (
    <ul className="plan">
      {list.map((item) => (
        <li key={item.id}>
          <label className={[item.done ? 'done' : '', agentChanged.includes(item.id) ? 'agent-changed' : ''].join(' ')}>
            <input type="checkbox" checked={item.done} onChange={(e) => onCheck(item.id, e.target.checked)} />
            <span>{item.text}</span>
            {agentChanged.includes(item.id) && <span className="agent-tag">agent</span>}
          </label>
          <button className="link add-sub" title="Add a sub-step" onClick={() => setAddingUnder(item.id)}>
            +
          </button>
          {item.children.length > 0 && renderItems(item.children)}
          {addingUnder === item.id && (
            <StepInput
              autoFocus
              placeholder="Sub-step"
              onSubmit={(text) => {
                onAdd(text, item.id);
                setAddingUnder(null);
              }}
              onCancel={() => setAddingUnder(null)}
            />
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <>
      {items.length > 0 && renderItems(items)}
      <StepInput placeholder="Add a step" onSubmit={(text) => onAdd(text, null)} />
    </>
  );
}

function StepInput({ placeholder, autoFocus, onSubmit, onCancel }: { placeholder: string; autoFocus?: boolean; onSubmit: (text: string) => void; onCancel?: () => void }) {
  const [text, setText] = useState('');
  return (
    <form
      className="step-input"
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.trim();
        if (!t) return;
        onSubmit(t);
        setText('');
      }}
    >
      <input
        autoFocus={autoFocus}
        value={text}
        maxLength={500}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onCancel?.()}
        onBlur={() => !text && onCancel?.()}
      />
    </form>
  );
}

