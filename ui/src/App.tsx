import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import ochreMark from './assets/ochre-mark.svg';
import { Inbox, InboxBadge } from './attention/Inbox';
import { attentionNow } from './attention/useAttention';
import { on, request, type AppInfo, type TaskListItem } from './bridge';
import { runningModules, type AppContext } from './modules';
import { AgentsBadge, AgentsView } from './sessions/AgentsView';
import { FileLinks } from './sessions/fileLinks';
import { SessionView } from './sessions/SessionView';
import { SettingsDialog } from './SettingsDialog';
import { useSessions } from './sessions/useSessions';
import { JumpDialog } from './tasks/JumpDialog';
import { sessionName } from './tasks/present';
import { NewTaskDialog } from './tasks/NewTaskDialog';
import { TaskBoard } from './tasks/TaskBoard';
import { TaskList } from './tasks/TaskList';
import { TaskView } from './tasks/TaskView';
import { Today } from './tasks/Today';
import { UpdateBadge } from './updates/Updates';
import { CloseGuard } from './windows/CloseGuard';
import { useHistory } from './windows/useHistory';
import { useOpenInWindow } from './windows/useOpenInWindow';

// The kernel's views; modules add theirs after these (ADR 0012).
const kernelViews: { key: string; label: string; Badge?: ComponentType }[] = [
  { key: 'today', label: 'Today' },
  { key: 'tasks', label: 'Tasks' },
  { key: 'board', label: 'Board' },
  { key: 'agents', label: 'Agents', Badge: AgentsBadge },
  { key: 'inbox', label: 'Inbox', Badge: InboxBadge },
];

interface Thread {
  sessionId: string;
  parkNote: string | null;
}

interface Here {
  view: string;
  selected: string | null;
  taskThread: string | null;
  thread: Thread | null;
  agentThread: string | null;
  param: string | null;
}

function useWindowFocus(): boolean {
  const [focused, setFocused] = useState(() => document.hasFocus());
  useEffect(() => {
    const on = () => setFocused(true);
    const off = () => setFocused(false);
    window.addEventListener('focus', on);
    window.addEventListener('blur', off);
    return () => {
      window.removeEventListener('focus', on);
      window.removeEventListener('blur', off);
    };
  }, []);
  return focused;
}

export function App() {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [tasks, setTasks] = useState<TaskListItem[]>([]);
  // All of this is per window, so two windows can each sit on their own view and task.
  const [view, setView] = useState('today');
  // Each module view's parameter (e.g. which terminal tab), kept per window.
  const [viewParams, setViewParams] = useState<Record<string, string | null>>({});
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  // An agent's thread shown in place of the selected task (Tasks), or in place of Today (Today).
  const [taskThread, setTaskThread] = useState<string | null>(null);
  const [thread, setThread] = useState<Thread | null>(null);
  // An agent's thread shown in the Agents view.
  const [agentThread, setAgentThread] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [jumping, setJumping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Until the host has said which task this window opened on, don't report one back.
  const [windowKnown, setWindowKnown] = useState(false);
  const live = useSessions();
  const modules = useMemo(() => runningModules(info?.modules ?? []), [info]);
  const { openInWindow, dialog: openInWindowDialog } = useOpenInWindow(tasks, setError);

  const refreshList = useCallback(() => {
    request('tasks.list', {})
      .then(setTasks)
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    request('app.info', {})
      .then(setInfo)
      .catch((e: Error) => setError(e.message));
    request('window.get', {})
      .then((w) => {
        if (w.task) {
          setView('tasks');
          setSelected(w.task);
        }
        if (w.jump) setJumping(true);
        if (w.agent) openThread(w.agent.sessionId, w.agent.taskId);
      })
      .catch(() => {})
      .finally(() => setWindowKnown(true));
    refreshList();
    return on('tasks.changed', refreshList);
  }, [refreshList]);

  // The task this window shows, if any: what the host saves for the next start and matches when a task is opened
  // in its own window. Only the Tasks view counts; a task left selected behind Today isn't on screen.
  const shownTask = view === 'tasks' ? selected : null;
  useEffect(() => {
    if (windowKnown) request('window.setTask', { task: shownTask }).catch(() => {});
  }, [windowKnown, shownTask]);

  // What this window has in front of the user, so a desktop notification stays quiet about it. A module view (the
  // grid) reports its own list, tagged with its key so a list left behind by a view no longer showing is ignored.
  const focused = useWindowFocus();
  const [moduleViewing, setModuleViewing] = useState<{ view: string; ids: string[] }>({ view: '', ids: [] });
  const viewedSession = view === 'today' ? (thread?.sessionId ?? null) : view === 'tasks' ? taskThread : view === 'agents' ? agentThread : null;
  const viewedKey = moduleViewing.view === view ? moduleViewing.ids.join(',') : (viewedSession ?? '');
  useEffect(() => {
    request('attention.viewing', { focused, inbox: view === 'inbox', sessionIds: viewedKey ? viewedKey.split(',') : [] }).catch(() => {});
  }, [focused, view, viewedKey]);
  const reportViewing = useCallback((key: string, ids: string[]) => setModuleViewing({ view: key, ids }), []);

  const shownTitle = tasks.find((t) => t.id === shownTask)?.title;
  useEffect(() => {
    // The host puts this in the window's title bar, so windows can be told apart in Alt+Tab and Task View.
    document.title = shownTask ? `${shownTask} ${shownTitle ?? ''}`.trim() : 'Ochre';
  }, [shownTask, shownTitle]);

  const openTask = useCallback((id: string) => {
    setView('tasks');
    setSelected(id);
    setTaskThread(null);
  }, []);

  // A thread opens beside its task, or in Agents for a session no task has.
  const openThread = useCallback((sessionId: string, taskId: string) => {
    if (taskId) {
      setView('tasks');
      setSelected(taskId);
      setTaskThread(sessionId);
    } else {
      setView('agents');
      setAgentThread(sessionId);
    }
  }, []);

  // Another program (Perch, through `ochre open-agent`) asked this window to show an agent.
  useEffect(() => on('window.openAgent', (a) => openThread(a.sessionId, a.taskId)), [openThread]);

  // Ctrl+. walks the items needing the user in the inbox's order, wrapping; with none, it shows the inbox.
  const lastJumped = useRef<string | null>(null);
  const nextNeedingYou = useCallback(() => {
    const needs = attentionNow().items.filter((i) => i.needsYou);
    if (needs.length === 0) {
      setView('inbox');
      return;
    }
    const at = needs.findIndex((i) => i.id === lastJumped.current);
    const next = needs[(at + 1) % needs.length];
    lastJumped.current = next.id;
    openThread(next.sessionId, next.taskId);
  }, [openThread]);

  // Jump to task: Ctrl+K here, or the global hotkey bringing this window forward. Ctrl+. for the next item needing you.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const k = e.key.toLowerCase();
      if (k !== 'k' && k !== '.') return;
      // Shells use Ctrl+K (clear to the end of the line); a focused terminal keeps both.
      if (e.target instanceof Element && e.target.closest('.xterm')) return;
      e.preventDefault();
      if (k === 'k') setJumping(true);
      else nextNeedingYou();
    };
    window.addEventListener('keydown', key);
    const off = on('window.jump', () => setJumping(true));
    return () => {
      window.removeEventListener('keydown', key);
      off();
    };
  }, [nextNeedingYou]);

  const show = (v: string) => {
    setView(v);
    // Today's and Agents' tabs always land on the view itself, not on a thread left open there.
    if (v === 'today') setThread(null);
    if (v === 'agents') setAgentThread(null);
  };

  const setParam = useCallback((key: string, param: string | null) => setViewParams((p) => ({ ...p, [key]: param })), []);

  const opener = modules.find((m) => m.openFile)?.openFile;
  const historian = modules.find((m) => m.openHistory)?.openHistory;
  const ctxRef = useRef<AppContext | null>(null);
  const ctx: AppContext = useMemo(
    () => ({
      tasks,
      openTask,
      openThread,
      reportViewing,
      openInWindow,
      showView: (key, param) => {
        setView(key);
        if (param !== undefined) setParam(key, param);
      },
      onError: setError,
      openSettings: () => setSettingsOpen(true),
      openFile: opener ? (taskId, path, at) => ctxRef.current && opener(ctxRef.current, taskId, path, at) : undefined,
      openHistory: historian ? (taskId, folder, worktree) => ctxRef.current && historian(ctxRef.current, taskId, folder, worktree) : undefined,
    }),
    [tasks, openTask, openThread, reportViewing, openInWindow, setParam, opener, historian],
  );
  ctxRef.current = ctx;
  const fileLinks = useMemo(() => ({ tasks, openFile: ctx.openFile, openHistory: ctx.openHistory }), [tasks, ctx.openFile, ctx.openHistory]);

  // Go to file (Ctrl+P) looks in the task this window shows: the selected task, or a module view's own task.
  const GoToFile = modules.find((m) => m.GoToFile)?.GoToFile;
  const [goTo, setGoTo] = useState<string | null>(null);
  const shownModuleView = modules.find((m) => m.view?.key === view)?.view;
  const taskHere = view === 'tasks' ? selected : (shownModuleView?.taskOf?.(viewParams[shownModuleView.key] ?? null, ctx) ?? null);
  const taskHereRef = useRef(taskHere);
  taskHereRef.current = taskHere;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'p') return;
      if (e.target instanceof Element && e.target.closest('.xterm')) return;
      // Never the browser's print dialog, even with nothing to look in.
      e.preventDefault();
      if (GoToFile && taskHereRef.current) setGoTo(taskHereRef.current);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [GoToFile]);

  // Where this window is, for back and forward: the view and what it shows. Nothing else (scroll, folds, filters).
  const here: Here = {
    view,
    selected: view === 'tasks' ? selected : null,
    taskThread: view === 'tasks' ? taskThread : null,
    thread: view === 'today' ? thread : null,
    agentThread: view === 'agents' ? agentThread : null,
    param: viewParams[view] ?? null,
  };
  const isModuleView = modules.some((m) => m.view?.key === view);
  const taskIds = useRef(new Set<string>());
  taskIds.current = new Set(tasks.map((t) => t.id));
  const history = useHistory<Here>(
    {
      key: JSON.stringify([here.view, here.selected, here.taskThread, here.thread?.sessionId ?? null, here.agentThread, here.param]),
      value: here,
      // A list with nothing picked yet, or a module view before it has said what it shows.
      empty: (view === 'tasks' && !selected) || (isModuleView && here.param === null),
      alive: () => !here.selected || taskIds.current.has(here.selected),
    },
    useCallback(
      (p: Here) => {
        setView(p.view);
        if (p.view === 'tasks') {
          setSelected(p.selected);
          setTaskThread(p.taskThread);
        }
        if (p.view === 'today') setThread(p.thread);
        if (p.view === 'agents') setAgentThread(p.agentThread);
        setParam(p.view, p.param);
      },
      [setParam],
    ),
  );
  const historyRef = useRef(history);
  historyRef.current = history;
  useEffect(() => {
    // Alt+arrows as in a browser (and VS Code); a focused terminal keeps them for the shell.
    const key = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      if (e.target instanceof Element && e.target.closest('.xterm')) return;
      e.preventDefault();
      if (e.key === 'ArrowLeft') historyRef.current.back();
      else historyRef.current.forward();
    };
    // The mouse's side buttons; mousedown is cancelled too so the webview doesn't navigate the page itself.
    const side = (e: MouseEvent) => {
      if (e.button !== 3 && e.button !== 4) return;
      e.preventDefault();
      if (e.type !== 'mouseup') return;
      if (e.button === 3) historyRef.current.back();
      else historyRef.current.forward();
    };
    window.addEventListener('keydown', key);
    window.addEventListener('mousedown', side);
    window.addEventListener('mouseup', side);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('mousedown', side);
      window.removeEventListener('mouseup', side);
    };
  }, []);

  const moduleView = modules.find((m) => m.view?.key === view)?.view;
  const taskSections = modules.flatMap((m) => (m.TaskSection ? [{ id: m.id, Section: m.TaskSection }] : []));
  const agentsActions = modules.flatMap((m) => (m.AgentsAction ? [{ id: m.id, Section: m.AgentsAction }] : []));
  const folderStatuses = modules.flatMap((m) => (m.FolderStatus ? [{ id: m.id, Status: m.FolderStatus }] : []));

  let body;
  if (moduleView) {
    body = moduleView.render({ param: viewParams[moduleView.key] ?? null, setParam: (p) => setParam(moduleView.key, p), ctx });
  } else if (view === 'today') {
    body = (
      <main className="content">
        {thread ? (
          <SessionView key={thread.sessionId} id={thread.sessionId} parkNote={thread.parkNote} onError={setError} tasks={tasks} onOpenTask={openTask} />
        ) : (
          <Today
            tasks={tasks}
            live={live}
            folderStatuses={folderStatuses}
            onOpenTask={openTask}
            onOpenAgent={(sessionId, task) => setThread({ sessionId, parkNote: task.parkNote })}
            onNew={() => setCreating(true)}
            onError={setError}
          />
        )}
      </main>
    );
  } else if (view === 'agents') {
    body = (
      <main className="content">
        <AgentsView tasks={tasks} thread={agentThread} onOpenThread={setAgentThread} onOpenTask={openTask} onError={setError} />
      </main>
    );
  } else if (view === 'inbox') {
    body = (
      <main className="content">
        <Inbox tasks={tasks} onOpenTask={openTask} onOpenThread={openThread} onShowOutside={() => show('agents')} />
      </main>
    );
  } else if (view === 'board') {
    body = (
      <main className="content">
        <TaskBoard tasks={tasks} live={live} search={search} onOpen={openTask} onSearch={setSearch} onNew={() => setCreating(true)} />
      </main>
    );
  } else {
    body = (
      <div className="split">
        <TaskList
          tasks={tasks}
          live={live}
          selected={selected}
          openSession={taskThread}
          search={search}
          onSelect={(id) => {
            setSelected(id);
            setTaskThread(null);
          }}
          onOpenAgent={(taskId, sessionId) => {
            setSelected(taskId);
            setTaskThread(sessionId);
          }}
          onOpenInWindow={openInWindow}
          onSearch={setSearch}
          onNew={() => setCreating(true)}
        />
        <main className="content">
          {selected ? (
            <TaskView
              key={selected}
              id={selected}
              openSession={taskThread}
              onOpenSession={setTaskThread}
              sections={taskSections}
              agentsActions={agentsActions}
              folderStatuses={folderStatuses}
              ctx={ctx}
              onError={setError}
              onDeleted={() => setSelected(null)}
            />
          ) : (
            <p className="empty">{tasks.length ? 'Select a task.' : 'Create a task to start. Agents are launched from tasks.'}</p>
          )}
        </main>
      </div>
    );
  }

  const views: { key: string; label: string; Badge?: ComponentType }[] = [...kernelViews, ...modules.flatMap((m) => (m.view ? [m.view] : []))];
  const describe = (p: Here) => {
    if (p.view === 'tasks' && p.selected) {
      const title = tasks.find((t) => t.id === p.selected)?.title;
      return p.taskThread ? `an agent on ${p.selected}` : `${p.selected}${title ? ` ${title}` : ''}`;
    }
    if (p.view === 'today' && p.thread) return 'an agent on Today';
    if (p.view === 'agents' && p.agentThread) {
      const s = live.find((l) => l.id === p.agentThread);
      return s ? `${sessionName(s)} in Agents` : 'an agent in Agents';
    }
    return views.find((v) => v.key === p.view)?.label ?? p.view;
  };

  return (
    <div className="app">
      <header className="titlebar">
        <span className="brand">
          <img className="brand-mark" src={ochreMark} alt="" />
          Ochre
        </span>
        {info?.profile && <span className="profile">{info.profile}</span>}
        <span className="history-nav">
          <button className="link icon-only" aria-label="Back" title={history.previous ? `Back to ${describe(history.previous.value)} (Alt+←)` : 'Back (Alt+←)'} disabled={!history.previous} onClick={history.back}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M13 8H3M7 4L3 8l4 4" />
            </svg>
          </button>
          <button className="link icon-only" aria-label="Forward" title={history.next ? `Forward to ${describe(history.next.value)} (Alt+→)` : 'Forward (Alt+→)'} disabled={!history.next} onClick={history.forward}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 8h10M9 4l4 4-4 4" />
            </svg>
          </button>
        </span>
        <nav className="main-nav" aria-label="Main">
          {views.map(({ key, label, Badge }) => (
            <button key={key} className={view === key ? 'nav on' : 'nav'} aria-current={view === key ? 'page' : undefined} onClick={() => show(key)}>
              {label}
              {Badge && <Badge />}
            </button>
          ))}
        </nav>
        <span className="spacer" />
        {info && <UpdateBadge />}
        <button className="link gear" aria-label="Settings" title="Settings" onClick={() => setSettingsOpen(true)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
            <path
              d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </header>
      {error && (
        <div className="banner" role="alert">
          {error}
          <button className="link" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}
      <FileLinks.Provider value={fileLinks}>
        <div className="body">{body}</div>
      </FileLinks.Provider>
      {GoToFile && goTo && <GoToFile taskId={goTo} ctx={ctx} onClose={() => setGoTo(null)} />}
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} sections={modules.flatMap((m) => (m.SettingsSection ? [{ id: m.id, ...m.SettingsSection }] : []))} />
      {openInWindowDialog}
      <CloseGuard />
      <JumpDialog open={jumping} tasks={tasks} onClose={() => setJumping(false)} onOpen={openTask} onOpenInWindow={openInWindow} />
      <NewTaskDialog
        open={creating}
        known={[...new Set(tasks.flatMap((t) => t.repos))]}
        onClose={() => setCreating(false)}
        onCreated={(task) => {
          setCreating(false);
          openTask(task.id);
          refreshList();
        }}
      />
    </div>
  );
}
