import { Fragment, useCallback, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { on, request, type PlanItemDto, type TaskDetail, type TaskSectionDto, type TaskStateDto } from '../bridge';
import { ConfirmDialog, Dialog } from '../Dialog';
import { renderMarkdown } from '../markdown';
import { Menu, type MenuItem } from '../Menu';
import { AddSectionDialog, type BlockChoice } from './AddSectionDialog';
import { PathText } from '../PathText';
import { SessionView } from '../sessions/SessionView';
import { StartAgentDialog } from '../sessions/StartAgentDialog';
import { useSessions } from '../sessions/useSessions';
import { ParkDialog } from './ParkDialog';
import { LinkSuggestions } from '../sessions/OutsideSessions';
import type { AppContext, FolderStatuses, TaskSectionProps } from '../modules';
import { TaskFolders } from '../worktrees/TaskFolders';
import { AddRepoDialog } from '../worktrees/AddRepoDialog';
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
  sections: { id: string; blockId: string; title: string; Section: ComponentType<TaskSectionProps> }[];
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
  const [addingSection, setAddingSection] = useState(false);
  const [removingSection, setRemovingSection] = useState<TaskSectionDto | null>(null);
  const [showingLog, setShowingLog] = useState(false);
  const [addingRepo, setAddingRepo] = useState(false);
  // Why the task's file can't be read, when it never could be since Ochre started (so there's no task to show).
  const [unreadable, setUnreadable] = useState<string | null>(null);
  // A text section just added opens for editing once; cleared after that render so it never reopens by itself.
  const [editNext, setEditNext] = useState<string | null>(null);
  const live = useSessions();

  useEffect(() => {
    if (!editNext) return;
    const t = setTimeout(() => setEditNext(null), 0);
    return () => clearTimeout(t);
  }, [editNext]);

  const load = useCallback(() => {
    request('tasks.get', { id })
      .then((t) => {
        setTask(t);
        setGone(false);
        setUnreadable(null);
      })
      .catch((e: Error) => {
        // Deleted elsewhere (another window, or the file removed on disk) isn't an error worth a banner, and a file
        // that can't be read gets the page's own explanation, with a way to mend it.
        if (e.message === 'no such task') setGone(true);
        else if (e.message.startsWith(unreadableStart)) {
          setTask(null);
          setUnreadable(e.message);
        } else onError(e.message);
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

  const listed = ctx.tasks.find((t) => t.id === id);
  // Opens the task's own file in the Files view, as text, to mend it (ADR 0019); there only with the editor module on.
  const openOwnFile = listed && ctx.openFile ? () => ctx.openFile!(id, listed.file) : undefined;

  if (gone) return <p className="empty">This task no longer exists.</p>;
  if (!task && unreadable)
    return (
      <article className="task">
        <header className="task-header">
          <div className="task-heading">
            <h1 className="unreadable-title">{listed?.title ?? id}</h1>
            <div className="task-id">
              <code>{id}</code>
            </div>
          </div>
        </header>
        <FileProblem problem={listed?.fileProblem ?? unreadable} file={listed?.file} onOpen={openOwnFile} never />
      </article>
    );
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

  // Renames throw, so the name box can stay open with the reason; the rest report through the page's banner.
  const renameSection = async (name: string, newName: string) => setTask(await request('tasks.renameSection', { id, name, newName }));
  const moveSection = (name: string, direction: number) => run(request('tasks.moveSection', { id, name, direction }));
  const setSectionClass = (name: string, cls: string, on: boolean) => run(request('tasks.setSectionClass', { id, name, class: cls, on }));
  const removeSection = (name: string) => run(request('tasks.removeSection', { id, name }));
  const removeMarker = (name: string) => run(request('tasks.removeDuplicateMarker', { id, name }));
  const tick = async (name: string, index: number, done: boolean) => setTask(await request('tasks.setChecklistItem', { id, name, index, done }));

  /**
   * The headed sections drawn among the others, in file order: what Move up and Move down step past. The description
   * is pinned at the top and the log lives in the task's ⋯ menu, so neither is one of them.
   */
  function movable(): TaskSectionDto[] {
    if (!task) return [];
    return task.sections.filter((x) => x.name !== '' && x.kind !== 'description' && x.kind !== 'log' && !(x.kind === 'block' && !x.body && !blocks.some((b) => b.id === x.id)));
  }

  /**
   * The ⋯ menu of a section in the file (docs/design/task-sections/Manage). Rename… is added by the heading. Only
   * the user's own sections can be removed: the plan, the description and Ochre's blocks stay.
   */
  function menuFor(s: TaskSectionDto): MenuItem[] {
    if (!task) return [];
    const folded = s.classes.includes('collapsed');
    const fold: MenuItem = { key: 'fold', label: 'Start folded', current: folded, onSelect: () => setSectionClass(s.name, 'collapsed', !folded) };
    if (s.kind === 'description') return [fold];
    const order = movable();
    const at = order.indexOf(s);
    const items: MenuItem[] = [
      { key: 'up', label: 'Move up', disabled: at <= 0, onSelect: () => moveSection(s.name, -1) },
      { key: 'down', label: 'Move down', disabled: at < 0 || at >= order.length - 1, onSelect: () => moveSection(s.name, 1) },
      { ...fold, separatorBefore: true },
    ];
    if (s.kind === 'free') {
      const checklist = s.classes.includes('checklist');
      items.push({ key: 'checklist', label: 'Checklist', current: checklist, onSelect: () => setSectionClass(s.name, 'checklist', !checklist) });
    }
    if (s.duplicate) items.push({ key: 'marker', label: 'Remove the second marker', onSelect: () => removeMarker(s.name) });
    if (s.kind === 'free') items.push({ key: 'remove', label: 'Remove…', danger: true, separatorBefore: true, onSelect: () => setRemovingSection(s) });
    return items;
  }

  /** The heading row's controls for a section in the file: its menu and rename. */
  const headFor = (s: TaskSectionDto) => ({ menu: menuFor(s), onRename: (newName: string) => renameSection(s.name, newName) });

  function chooseState(s: TaskStateDto) {
    if (!task || s === task.state) return;
    // Parking and finishing go through their dialogs, so agents are still asked for notes and Done is confirmed.
    if (s === 'parked') setParking(true);
    else if (s === 'done') setConfirmDone(true);
    else void run(request('tasks.setState', { id, state: s }));
  }

  // Live blocks, in their default order. A `{#id}` heading in the file places one there and names it; the rest show
  // just before the log, as the page always laid them out.
  // `placed` is the section whose marker puts the block there, or null in its default place (no menu: nothing in
  // the file to rename or move).
  type Block = { id: string; label: string; render: (placed: TaskSectionDto | null) => ReactNode };
  const shell = (placed: TaskSectionDto | null, label: string) => ({
    title: placed?.name ?? label,
    chips: placed ? chipsFor(placed, true) : [],
    collapsed: placed?.classes.includes('collapsed') ?? false,
    ...(placed ? headFor(placed) : {}),
  });
  const blocks: Block[] = [
    {
      id: 'repos',
      label: 'Repos',
      render: (placed) => (
        <SectionShell
          {...shell(placed, 'Repos')}
          actions={
            <button className="link icon-only head-end" aria-label="Add a repo" title="Add a repo" onClick={() => setAddingRepo(true)}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M8 3v10M3 8h10" />
              </svg>
            </button>
          }
        >
          <TaskFolders taskId={task.id} repos={task.repos} worktrees={task.worktrees} statuses={folderStatuses} ctx={ctx} onSaveRepos={(repos) => update({ repos })} />
        </SectionShell>
      ),
    },
    {
      id: 'agents',
      label: 'Agents',
      render: (placed) => (
        <SectionShell
          {...shell(placed, 'Agents')}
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
    ...sections.map(({ id: moduleId, blockId, title, Section }) => ({
      id: blockId,
      label: title,
      render: (placed: TaskSectionDto | null) => (
        <Section key={moduleId} task={task} ctx={ctx} heading={placed ? <SectionHeading title={placed.name} chips={chipsFor(placed, true)} {...headFor(placed)} /> : undefined} />
      ),
    })),
    {
      id: 'links',
      label: 'Links',
      render: (placed) =>
        (placed !== null || task.links.length > 0) && (
          <SectionShell {...shell(placed, 'Links')}>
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

  // The plan keeps its name and, like the description, carries no marker chip: it's on every task.
  const plan = (s: TaskSectionDto | null) => (
    <SectionShell
      title={s?.name ?? 'Plan'}
      chips={s ? chipsFor(s, true).filter((c) => c !== 'plan') : []}
      collapsed={s?.classes.includes('collapsed') ?? false}
      menu={s ? menuFor(s) : undefined}
    >
      {task.planText && <div className="markdown plan-text" dangerouslySetInnerHTML={{ __html: renderMarkdown(task.planText) }} />}
      <Plan
        items={task.plan}
        agentChanged={task.agentChangedItems}
        onCheck={(itemId, done) => run(request('plan.check', { id, itemId, done }))}
        onAdd={(text, parentId) => run(request('plan.add', { id, text, parentId }))}
      />
    </SectionShell>
  );

  /** What Add a section can place: the plan and every block, with the ones already placed turned off. */
  function blockChoices(): BlockChoice[] {
    if (!task) return [];
    const placed = new Set(task.sections.flatMap((s) => (s.kind === 'block' && s.id ? [s.id] : [])));
    const plan = task.sections.find((s) => s.kind === 'plan');
    return [
      { id: 'plan', label: 'Plan', taken: plan ? `already on the page as “${plan.name}”` : undefined },
      ...blocks.map((b) => (placed.has(b.id) ? { id: b.id, label: b.label, taken: 'already placed' } : { id: b.id, label: b.label, note: 'now in its default place' })),
    ];
  }

  // Saving a description the task doesn't have yet adds it, with its text, at the top of the file.
  const description = task.sections.find((s) => s.kind === 'description') ?? null;
  const saveDescription = async (text: string, expected: string | null) => {
    if (description) return setText(description.name, text, expected);
    setTask(await request('tasks.addSection', { id, name: 'Description', sectionId: 'description', classes: null, after: '', text }));
  };

  /**
   * The task's sections (ADR 0016): the description first, then the rest in file order, with Ochre's unplaced blocks
   * straight after the plan. The log isn't drawn here; it opens from the task's ⋯ menu.
   */
  function body() {
    if (!task) return null;
    const placed = new Set(task.sections.flatMap((s) => (s.kind === 'block' && s.id ? [s.id] : [])));
    const out: ReactNode[] = [
      <FreeSection
        key="description"
        section={description ?? { name: 'Description', id: null, classes: [], kind: 'description', body: '', duplicate: false }}
        chips={[]}
        onSave={saveDescription}
        onSplit={description ? (before, parts, expected) => split(description.name, before, parts, expected) : undefined}
        menu={description ? menuFor(description) : undefined}
        onTick={description ? (index, done) => tick(description.name, index, done) : undefined}
        editOnClick={{ emptyLabel: 'Click to add a description' }}
        headingShift={2}
      />,
    ];
    // A task with no plan still offers one where adding a step will put it: at the top.
    let planShown = task.sections.some((s) => s.kind === 'plan');
    const showPlan = (s: TaskSectionDto | null, key: string) => {
      planShown = true;
      out.push(<Fragment key={key}>{plan(s)}</Fragment>);
      for (const b of blocks) if (!placed.has(b.id)) out.push(<Fragment key={`block:${b.id}`}>{b.render(null)}</Fragment>);
    };

    task.sections.forEach((s, i) => {
      const key = `${i}:${s.name}`;
      if (s.kind === 'description' || s.kind === 'log') return;
      if (!planShown && s.name !== '') showPlan(null, 'plan:new');
      if (s.kind === 'plan') return showPlan(s, key);
      const block = s.kind === 'block' ? blocks.find((b) => b.id === s.id) : undefined;
      if (block) return out.push(<Fragment key={key}>{block.render(s)}</Fragment>);
      // A marker for a block that isn't here (its module is off) places nothing; text under it still shows.
      if (s.kind === 'block' && !s.body) return;
      const free = s.kind === 'free';
      out.push(
        <FreeSection
          key={key}
          section={s}
          chips={chipsFor(s, false)}
          agentChanged={task.agentChangedNotes && s.name.trim().toLowerCase() === 'notes'}
          onSave={free ? (text, expected) => setText(s.name, text, expected) : undefined}
          onSplit={free ? (before, parts, expected) => split(s.name, before, parts, expected) : undefined}
          menu={s.name !== '' ? menuFor(s) : undefined}
          onRename={(newName) => renameSection(s.name, newName)}
          onTick={free ? (index, done) => tick(s.name, index, done) : undefined}
          onRemoveMarker={s.duplicate ? () => removeMarker(s.name) : undefined}
          startEditing={free && editNext !== null && editNext.toLowerCase() === s.name.trim().toLowerCase()}
        />,
      );
    });
    if (!planShown) showPlan(null, 'plan:new');
    return out;
  }

  // The last section drawn in the file's order, so a new one lands after everything else on the page.
  const lastOnPage = movable().at(-1)?.name ?? null;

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
          {/* Parking is in the state menu (Parked…); resuming is a parked task's next step, so it gets a button. */}
          {task.state === 'parked' && (
            <button className="primary" onClick={() => run(request('tasks.setState', { id, state: 'active' }))}>
              Resume
            </button>
          )}
          <button className="link icon-only" aria-label="Open in new window" title="Open in new window" onClick={() => ctx.openInWindow(task.id)}>
            {/* A window with an arrow leaving it: opens elsewhere, rather than two stacked squares, which read as copy. */}
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 2.7H3.6a1.6 1.6 0 0 0-1.6 1.6v8.1a1.6 1.6 0 0 0 1.6 1.6h8.1a1.6 1.6 0 0 0 1.6-1.6V9" />
              <path d="M9.8 2h4.2v4.2" />
              <path d="M14 2 7.8 8.2" />
            </svg>
          </button>
          <Menu
            ariaLabel="More actions"
            buttonClass="link more"
            label={<span aria-hidden="true">⋯</span>}
            items={[
              {
                key: 'log',
                label: (
                  <>
                    <span className="grow">Log</span>
                    <span className="muted small">{task.log.length}</span>
                  </>
                ),
                onSelect: () => setShowingLog(true),
              },
              { key: 'delete', label: 'Delete task…', danger: true, separatorBefore: true, onSelect: () => setConfirmDelete(true) },
            ]}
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

      {task.fileProblem && <FileProblem problem={task.fileProblem} file={listed?.file} onOpen={openOwnFile} />}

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

      <button className="add-section" onClick={() => setAddingSection(true)}>
        + Add section
      </button>
      <AddSectionDialog
        open={addingSection}
        blocks={blockChoices()}
        onClose={() => setAddingSection(false)}
        onAdd={async (n) => {
          setTask(await request('tasks.addSection', { id, name: n.name, sectionId: n.sectionId, classes: n.classes, after: lastOnPage, text: null }));
          setAddingSection(false);
          if (!n.sectionId) setEditNext(n.name);
        }}
      />
      <ConfirmDialog
        open={removingSection !== null}
        title={`Remove “${removingSection?.name ?? ''}”?`}
        confirmLabel="Remove section"
        danger
        onConfirm={() => {
          if (removingSection) void removeSection(removingSection.name);
          setRemovingSection(null);
        }}
        onClose={() => setRemovingSection(null)}
      >
        <p>
          The section and its text
          {removingSection?.body ? ` (${lineCount(removingSection.body)})` : ''} are deleted from the task file. The log records the removal, not the text.
        </p>
        <p className="muted">To keep the text, move it into another section first.</p>
      </ConfirmDialog>

      {/* A record to look up rather than read through, so it opens from the ⋯ menu instead of taking a place on the page. */}
      <Dialog
        open={showingLog}
        title={`Log · ${task.id}`}
        onClose={() => setShowingLog(false)}
        onSubmit={() => setShowingLog(false)}
        actions={
          <button type="submit" className="primary" autoFocus>
            Close
          </button>
        }
      >
        {task.log.length === 0 ? (
          <p className="empty">Nothing logged yet.</p>
        ) : (
          <ul className="log log-scroll">
            {[...task.log].reverse().map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        )}
      </Dialog>

      <AddRepoDialog
        open={addingRepo}
        repos={task.repos}
        known={[...new Set(ctx.tasks.filter((t) => t.id !== task.id).flatMap((t) => t.repos))]}
        onClose={() => setAddingRepo(false)}
        onAdd={async (path) => setTask(await request('tasks.update', { id, title: null, repos: [...task.repos, path] }))}
      />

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

// The host's refusal for a task file it can't read; its opening words (TaskApi.UnreadableStart).
const unreadableStart = "the task file can't be read";

/**
 * The task's file is broken on disk. `never`: it hasn't been readable since Ochre started, so there's no last good
 * version to show either.
 */
function FileProblem({ problem, file, onOpen, never }: { problem: string; file?: string; onOpen?: () => void; never?: boolean }) {
  return (
    <div className="review-bar file-problem" role="alert">
      <span>
        <strong>This task's file can't be read</strong> ({problem.startsWith(unreadableStart) ? problem.slice(unreadableStart.length).replace(/^\s*\(|\);.*$/g, '') : problem}).{' '}
        {never
          ? "Nothing of it can be shown until it's fixed."
          : "What's shown is the last version that could be, and changes are refused until it's fixed."}{' '}
        {file && <span className="muted">{onOpen ? 'Fix it here, or in any editor: ' : 'Fix it in an editor: '}</span>}
        {file && <PathText path={file} />}
      </span>
      {onOpen && <button onClick={onOpen}>Open in Files</button>}
    </div>
  );
}

function lineCount(text: string) {
  const n = text.split('\n').filter((l) => l.trim()).length;
  return n === 1 ? '1 line' : `${n} lines`;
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

