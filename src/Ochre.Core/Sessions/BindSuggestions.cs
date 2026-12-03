using Ochre.Core.Tasks;

namespace Ochre.Core.Sessions;

/// <param name="Reason">Why, in a few words: "folder is in ochre", "branch names PROJ-142".</param>
public sealed record BindSuggestion(string TaskId, string Reason);

/// <summary>
/// Which tasks a session with no task probably belongs to, from <see cref="TaskResolver"/>'s routes: a worktree the
/// task made or a checkout on a branch it owns, else a repo it lists or a Jira issue it links. These are suggestions
/// only; the user links it (task-model.md, "Explicit over magic").
/// </summary>
public static class BindSuggestions
{
    public static IReadOnlyList<BindSuggestion> For(string cwd, string? branch, IEnumerable<TaskSummary> tasks)
    {
        var all = tasks.ToList();
        var verdict = TaskResolver.Resolve(null, "", cwd, branch, all);
        return verdict.Counted
            .GroupBy(r => r.TaskId, StringComparer.OrdinalIgnoreCase)
            .Select(g =>
            {
                var routes = g.OrderByDescending(r => Weight(r.Kind)).ToList();
                return (Suggestion: new BindSuggestion(g.Key, string.Join(", ", routes.Select(r => r.Reason))),
                    Weight: routes.Sum(r => Weight(r.Kind)),
                    Updated: all.FirstOrDefault(t => string.Equals(t.Id, g.Key, StringComparison.OrdinalIgnoreCase))?.Updated);
            })
            .OrderByDescending(f => f.Weight).ThenByDescending(f => f.Updated).Select(f => f.Suggestion).ToList();
    }

    // A named issue says more than a repo several tasks may share.
    private static int Weight(TaskRouteKind kind) => kind switch
    {
        TaskRouteKind.Stored or TaskRouteKind.Worktree or TaskRouteKind.Branch => 3,
        TaskRouteKind.Jira => 2,
        _ => 1,
    };

    /// <summary>True when <paramref name="path"/> is <paramref name="folder"/> or somewhere below it. Windows
    /// paths compare without case.</summary>
    public static bool IsInside(string path, string folder)
    {
        if (path.Length == 0 || folder.Length == 0) return false;
        try
        {
            var p = Path.TrimEndingDirectorySeparator(Path.GetFullPath(path));
            var f = Path.TrimEndingDirectorySeparator(Path.GetFullPath(folder));
            var cmp = OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;
            return p.Equals(f, cmp) || (p.StartsWith(f, cmp) && (p[f.Length] == Path.DirectorySeparatorChar || p[f.Length] == Path.AltDirectorySeparatorChar));
        }
        catch (Exception e) when (e is ArgumentException or NotSupportedException or PathTooLongException)
        {
            return false;
        }
    }
}
