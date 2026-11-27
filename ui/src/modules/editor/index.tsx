import { request } from '../../bridge';
import { ErrorBoundary } from '../../ErrorBoundary';
import type { AppContext, FolderStatusProps, ModuleUi, OpenFileAt } from '../types';
import { folderChanges, useChanges } from './changes';
import { FilesView, filesParam, filesTask } from './FilesView';
import { GoToFile } from './GoToFile';

/** On the task's own page: links that open the folder in the Files view, on its tree or on its changes. */
function FolderLinks({ taskId, path, ctx }: FolderStatusProps) {
  return ctx ? <Links taskId={taskId} path={path} ctx={ctx} /> : null;
}

function Links({ taskId, path, ctx }: { taskId: string; path: string; ctx: AppContext }) {
  const count = folderChanges(useChanges(taskId).folders, path)?.changes.length ?? 0;
  return (
    <>
      <button className="link git-graph-link" title="Browse and edit this folder's files" onClick={() => ctx.showView('files', filesParam({ task: taskId, folder: path, side: 'files', at: Date.now() }))}>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M3 1.5h5l3 3v8H3z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M8 1.5v3h3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
        Files
      </button>
      {count > 0 && (
        <button
          className="link git-graph-link"
          title="What changed in this folder since its last commit, as diffs"
          onClick={() => ctx.showView('files', filesParam({ task: taskId, folder: path, side: 'changes', at: Date.now() }))}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M4 2v6M1 5h6M7.5 11h5.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
          Changes ({count})
        </button>
      )}
    </>
  );
}

/**
 * An absolute path (from an agent's tool call) opened in this window's Files view, if the host finds it in a task
 * folder. The task's own file opens too, as text (ADR 0019): it's how a file broken in an editor is mended, and it
 * opens in a tab, not the tree, since its folder holds every task's file.
 */
function openFile(ctx: AppContext, taskId: string, path: string, at: OpenFileAt = {}) {
  const own = ctx.tasks.find((t) => t.id === taskId)?.file;
  if (own && own.toLowerCase() === path.toLowerCase()) {
    const cut = own.lastIndexOf('\\');
    ctx.showView('files', filesParam({ task: taskId, folder: own.slice(0, cut), path: own.slice(cut + 1), line: at.line, find: at.find, at: Date.now() }));
    return;
  }
  request('editor.locate', { taskId, path })
    .then((r) => {
      if (r.folder === null || r.path === null) {
        ctx.onError(`${path} isn't in one of the task's folders.`);
        return;
      }
      ctx.showView(
        'files',
        filesParam({ task: taskId, folder: r.folder, path: r.path, line: at.line, find: at.find, diff: at.diff, side: at.diff ? 'changes' : undefined, at: Date.now() }),
      );
    })
    .catch((e: Error) => ctx.onError(e.message));
}

export const editorUi: ModuleUi = {
  id: 'editor',
  view: {
    key: 'files',
    label: 'Files',
    render: ({ param, setParam, ctx }) => (
      <ErrorBoundary what="the Files view">
        <FilesView param={param} setParam={setParam} ctx={ctx} />
      </ErrorBoundary>
    ),
    taskOf: (param, ctx) => filesTask(param, ctx.tasks),
  },
  FolderStatus: FolderLinks,
  openFile,
  GoToFile,
};
