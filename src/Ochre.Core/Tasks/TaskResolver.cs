using Ochre.Core.Claude;

namespace Ochre.Core.Tasks;

/// <summary>How a thing reaches a task on the link map (ADR 0027's table).</summary>
public enum TaskRouteKind
{
    /// <summary>A binding stored with the thing: a terminal's task id, a session the task records.</summary>
    Stored,
    /// <summary>Its folder is, or is inside, a worktree the task made.</summary>
    Worktree,
    /// <summary>Its folder is a checkout on a branch the task owns.</summary>
    Branch,
    /// <summary>Its branch names a Jira issue the task links.</summary>
    Jira,
    /// <summary>Its folder is inside one of the task's repos, or is a checkout of one on a branch the task doesn't own.</summary>
    Repo,
}

/// <param name="Reason">In a few words, for a warning or a suggestion: "folder is on its branch feature/x".</param>
/// <param name="Repo">For a folder route: the task repo it went through.</param>
/// <param name="Branch">For a folder route: what's checked out there, when known.</param>
public sealed record TaskRoute(string TaskId, TaskRouteKind Kind, string Reason, string? Repo = null, string? Branch = null)
{
    /// <summary>Strong routes say the thing was made for the task; weak ones only that it's near it, since tasks share repos.</summary>
    public bool Strong => Kind is TaskRouteKind.Stored or TaskRouteKind.Worktree or TaskRouteKind.Branch;
}

/// <summary>Every route found, and the tasks they settle on.</summary>
public sealed record TaskVerdict(IReadOnlyList<TaskRoute> Routes)
{
    /// <summary>The routes that count: the strong ones when there are any, else the weak ones.</summary>
    public IReadOnlyList<TaskRoute> Counted { get; } = Routes.Any(r => r.Strong) ? Routes.Where(r => r.Strong).ToList() : Routes;

    /// <summary>The tasks the counted routes reach, each once, in the order found.</summary>
    public IReadOnlyList<string> Tasks => Counted.Select(r => r.TaskId).Distinct(StringComparer.OrdinalIgnoreCase).ToList();

    /// <summary>The task when exactly one is found.</summary>
    public string? One => Tasks is [var only] ? only : null;

    /// <summary>More than one task: a warning wherever the thing is shown.</summary>
    public bool Several => Tasks.Count > 1;

    /// <summary>The counted routes to tasks other than <paramref name="taskId"/>: what a warning on a thing stored on
    /// that task names.</summary>
    public IReadOnlyList<TaskRoute> Besides(string? taskId) =>
        Counted.Where(r => !string.Equals(r.TaskId, taskId, StringComparison.OrdinalIgnoreCase)).ToList();
}

/// <summary>
/// Answers "which task is this thing's?" for a terminal, an agent, an outside session or a grid pane's agent (ADR
/// 0027). It walks every route even when the thing has a stored binding, because the routes can disagree, and a
/// disagreement is shown as a warning with a fix rather than settled here (warn, don't prevent). Done tasks are
/// never reached through a folder or a branch, but a binding stored on one still counts.
///
/// <para>File reads only, through <see cref="TaskFolders"/>'s cached records. Never throws: a hand-edited task file
/// with odd entries just gives fewer or more routes.</para>
/// </summary>
public static class TaskResolver
{
    /// <param name="storedTaskId">The task the thing records, if any.</param>
    /// <param name="storedReason">How a warning words the stored route, e.g. "linked to it", "opened on it".</param>
    /// <param name="folder">The folder it works in, if any.</param>
    /// <param name="branch">The branch it reports, if any (an outside session's transcript); else the folder's own.</param>
    public static TaskVerdict Resolve(string? storedTaskId, string storedReason, string? folder, string? branch, IReadOnlyList<TaskSummary> tasks)
    {
        var routes = new List<TaskRoute>();
        if (!string.IsNullOrEmpty(storedTaskId)) routes.Add(new TaskRoute(storedTaskId, TaskRouteKind.Stored, storedReason));
        foreach (var t in tasks)
        {
            if (t.State == TaskState.Done) continue;
            var found = folder is { Length: > 0 } ? FolderRoute(t, folder, branch) : null;
            if (found is not null) routes.Add(found);
            var keys = JiraLink.Keys(branch ?? found?.Branch);
            if (keys.FirstOrDefault(k => t.Links.Any(l => NamesIssue(l, k))) is { } key)
                routes.Add(new TaskRoute(t.Id, TaskRouteKind.Jira, $"branch names {key}"));
        }
        return new TaskVerdict(routes);
    }

    private static TaskRoute? FolderRoute(TaskSummary t, string folder, string? branch)
    {
        if (TaskFolders.Holding(TaskFolders.Of(t), folder) is { } hold)
        {
            switch (hold.Kind)
            {
                case TaskFolderKind.Worktree:
                    return new TaskRoute(t.Id, TaskRouteKind.Worktree, $"folder is its worktree {Leaf(hold.Path)}", hold.Repo, hold.Branch);
                case TaskFolderKind.Checkout:
                    return new TaskRoute(t.Id, TaskRouteKind.Branch, $"folder is on its branch {hold.Branch}", hold.Repo, hold.Branch);
                default:
                    // The repo's main checkout: it's the task's own when it's on a branch the task owns.
                    var on = TaskFolders.MainBranch(hold.Repo) ?? branch;
                    return on is not null && TaskFolders.Owns(t, hold.Repo, on)
                        ? new TaskRoute(t.Id, TaskRouteKind.Branch, $"folder is on its branch {on}", hold.Repo, on)
                        : new TaskRoute(t.Id, TaskRouteKind.Repo, $"folder is in {Leaf(hold.Repo)}", hold.Repo, on);
            }
        }
        return TaskFolders.Unowned(t.Repos, folder) is { } other
            ? new TaskRoute(t.Id, TaskRouteKind.Repo, $"folder is a checkout of {Leaf(other.Repo)}", other.Repo, other.Branch)
            : null;
    }

    // A link names the issue by its key, or by a URL ending in it (…/browse/PROJ-142).
    private static bool NamesIssue(TaskLink link, string key) =>
        link.Ref.Equals(key, StringComparison.OrdinalIgnoreCase)
        || link.Ref.EndsWith("/" + key, StringComparison.OrdinalIgnoreCase);

    internal static string Leaf(string folder) => Path.GetFileName(Path.TrimEndingDirectorySeparator(folder)) is { Length: > 0 } leaf ? leaf : folder;
}
