import type { ComponentType, ReactNode } from 'react';
import type { TaskDetail, TaskListItem } from '../bridge';

/**
 * What the app offers a module's UI (ADR 0012). Contributions navigate through this rather than reaching into the
 * app or another module.
 */
export interface AppContext {
  tasks: TaskListItem[];
  openTask: (taskId: string) => void;
  /** Shows an agent's whole thread beside its task. */
  openThread: (sessionId: string, taskId: string) => void;
  /**
   * The agents a module view has on screen, so their finished turns count as seen and notifications stay quiet about
   * them. Only heard while that view is showing.
   */
  reportViewing: (viewKey: string, sessionIds: string[]) => void;
  /** Shows the task in a window of its own on this desktop (asking first if one on another desktop shows it). */
  openInWindow: (taskId: string) => void;
  /** Shows a view in the title bar, with a parameter it understands (e.g. which terminal tab). */
  showView: (key: string, param?: string | null) => void;
  onError: (message: string) => void;
  /** Opens the Settings dialog, where modules' own settings sections are. */
  openSettings?: () => void;
  /** Opens a file in one of the task's folders, by its absolute path, in this window. Absent when no module edits files. */
  openFile?: (taskId: string, path: string, at?: OpenFileAt) => void;
  /**
   * Shows the history of one of the task's folders in this window, as `tasks.locateFolder` named it: a worktree's
   * branch against its base, or a repo's whole graph. Absent when no module draws history.
   */
  openHistory?: (taskId: string, folder: string, worktree: boolean) => void;
}

/** Where to open a file: at a line, at the first line holding some text, or as a diff against HEAD. */
export interface OpenFileAt {
  line?: number;
  find?: string;
  diff?: boolean;
}

/** A title-bar view. `param` is per window, so two windows can each sit on their own tab. */
export interface ModuleView {
  key: string;
  label: string;
  /** Drawn after the label, e.g. a count. */
  Badge?: ComponentType;
  render: (props: { param: string | null; setParam: (param: string | null) => void; ctx: AppContext }) => ReactNode;
  /** The task the view shows for this parameter, if any, so window-wide shortcuts (Ctrl+P) act on it. */
  taskOf?: (param: string | null, ctx: AppContext) => string | null;
}

export interface TaskSectionProps {
  task: TaskDetail;
  ctx: AppContext;
}

/** A folder the task works in: one of its repos or worktrees. */
export interface FolderStatusProps {
  taskId: string;
  path: string;
  /** A worktree made for the task, rather than one of its repos. */
  worktree?: boolean;
  /** Given where the folder may offer actions that navigate (the task's own page); absent on Today. */
  ctx?: AppContext;
}

/** The running modules' folder statuses, in module order, as the app hands them to its views. */
export type FolderStatuses = { id: string; Status: ComponentType<FolderStatusProps> }[];

/** One module's contributions to the UI. Ids match the host's module ids. */
export interface ModuleUi {
  id: string;
  view?: ModuleView;
  /** A block on the task page, always after Agents (ADR 0021). */
  TaskSection?: ComponentType<TaskSectionProps>;
  /** Drawn beside the Agents heading on a task (e.g. a button that shows them in a grid). */
  AgentsAction?: ComponentType<TaskSectionProps>;
  /** Drawn after each of a task's folders, on the task and on Today (e.g. its branch and changes). */
  FolderStatus?: ComponentType<FolderStatusProps>;
  /** Backs `AppContext.openFile`; the first running module that has it answers. */
  openFile?: (ctx: AppContext, taskId: string, path: string, at?: OpenFileAt) => void;
  /** Backs `AppContext.openHistory`; the first running module that has it answers. */
  openHistory?: (ctx: AppContext, taskId: string, folder: string, worktree: boolean) => void;
  /** A section of the Settings dialog, under its own heading. Its changes apply at once, through the module's own calls. */
  SettingsSection?: { title: string; Section: ComponentType };
  /** The window's Ctrl+P: find a file in the task's folders. Drawn while open. */
  GoToFile?: ComponentType<{ taskId: string; ctx: AppContext; onClose: () => void }>;
}
