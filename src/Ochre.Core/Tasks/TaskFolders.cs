using Ochre.Core.Git;
using Ochre.Core.Sessions;

namespace Ochre.Core.Tasks;

public enum TaskFolderKind
{
    /// <summary>One of the task's repos.</summary>
    Repo,
    /// <summary>A worktree the task records: made by Ochre or linked before ADR 0027.</summary>
    Worktree,
    /// <summary>A checkout of a task repo on a branch the task owns, found from git's records.</summary>
    Checkout,
}

/// <param name="Repo">The task repo it belongs to; for a repo, itself.</param>
/// <param name="Branch">What it has checked out now; null when detached or unknown.</param>
public sealed record TaskFolder(string Path, TaskFolderKind Kind, string Repo, string? Branch);

/// <summary>A checkout of a task repo that isn't one of the task's folders, and what a claim would need.</summary>
/// <param name="Path">The checkout's own folder (the worktree's root).</param>
/// <param name="Branch">What it has checked out; null when detached.</param>
/// <param name="IsDefault">The branch is the repo's default branch, which a task doesn't claim.</param>
public sealed record UnownedCheckout(string Path, string Repo, string? Branch, bool IsDefault);

/// <summary>
/// A task's folders (ADR 0027): its repos, the worktrees it records, and every checkout of one of its repos whose
/// HEAD is a branch the task owns. Checkouts come from the repo's own worktree records, never from a folder's claim
/// about itself, so only a folder the repo lists can join. This is the host's file-access boundary (ADR 0015), so
/// it's decided here from the task file and git's records, never from the page. Sprig slots are git worktrees, so
/// they're found the same way.
///
/// <para>File reads only, no git process. Each repo's records are cached for a couple of seconds, since every task
/// list and file call asks. Never throws: an unreadable repo just adds no checkouts.</para>
/// </summary>
public static class TaskFolders
{
    private static readonly TimeSpan Fresh = TimeSpan.FromSeconds(2);
    private static readonly Dictionary<string, (DateTime At, GitWorktreeSet? Set)> Cache = new(StringComparer.OrdinalIgnoreCase);
    private static readonly Lock CacheGate = new();

    public static IReadOnlyList<TaskFolder> Of(TaskDocument doc) => Of(doc.Repos, doc.Worktrees, doc.Branches);

    public static IReadOnlyList<TaskFolder> Of(TaskSummary task) => Of(task.Repos, task.Worktrees, task.Branches);

    public static IReadOnlyList<TaskFolder> Of(IReadOnlyList<string> repos, IReadOnlyList<TaskWorktree> worktrees, IReadOnlyList<TaskBranch> branches)
    {
        var folders = new List<TaskFolder>();
        void Add(TaskFolder f)
        {
            if (!folders.Any(x => SamePath(x.Path, f.Path))) folders.Add(f);
        }

        foreach (var repo in repos) Add(new TaskFolder(repo, TaskFolderKind.Repo, repo, null));
        foreach (var w in worktrees) Add(new TaskFolder(w.Path, TaskFolderKind.Worktree, w.Repo, w.Branch));

        foreach (var repo in repos)
        {
            var owned = Owned(repo, worktrees, branches);
            if (owned.Count == 0 || Scan(repo) is not { } set) continue;
            foreach (var linked in set.Linked)
                if (linked.Branch is { } b && owned.Contains(b)) Add(new TaskFolder(linked.Path, TaskFolderKind.Checkout, repo, b));
        }
        return folders;
    }

    /// <summary>The task's own spelling of the folder that is, or holds, <paramref name="path"/>: the deepest, when
    /// a worktree sits inside a repo. Null when no task folder holds it.</summary>
    public static TaskFolder? Holding(IReadOnlyList<TaskFolder> folders, string path) =>
        folders.Where(f => BindSuggestions.IsInside(path, f.Path)).OrderByDescending(f => f.Path.Length).FirstOrDefault();

    /// <summary>The checkout of one of <paramref name="repos"/> that holds <paramref name="path"/>, when it isn't a task
    /// folder: what the branch pill offers to claim.</summary>
    public static UnownedCheckout? Unowned(IReadOnlyList<string> repos, string path)
    {
        foreach (var repo in repos)
        {
            if (Scan(repo) is not { } set) continue;
            if (set.Linked.Where(w => BindSuggestions.IsInside(path, w.Path)).OrderByDescending(w => w.Path.Length).FirstOrDefault() is { } hit)
                return new UnownedCheckout(hit.Path, repo, hit.Branch, hit.Branch is { } b && b == GitWorktreeScanner.DefaultBranch(repo));
        }
        return null;
    }

    /// <summary>True when <paramref name="task"/> owns <paramref name="branch"/> in <paramref name="repo"/>: claimed, or
    /// the branch of a worktree it made.</summary>
    public static bool Owns(TaskSummary task, string repo, string branch) => Owned(repo, task.Worktrees, task.Branches).Contains(branch);

    /// <summary>What the repo's main checkout has checked out, from the cached records; null when bare, detached or unreadable.</summary>
    public static string? MainBranch(string repo) => Scan(repo) is { Bare: false } set ? set.MainBranch : null;

    /// <summary>Drops cached records so the next call reads the repo again, e.g. after Ochre made or removed a worktree.</summary>
    public static void Forget(string repo)
    {
        lock (CacheGate) Cache.Remove(repo);
    }

    private static HashSet<string> Owned(string repo, IReadOnlyList<TaskWorktree> worktrees, IReadOnlyList<TaskBranch> branches)
    {
        var owned = new HashSet<string>(StringComparer.Ordinal);
        foreach (var b in branches)
            if (SamePath(b.Repo, repo)) owned.Add(b.Name);
        foreach (var w in worktrees)
            if (w.Branch is { Length: > 0 } name && SamePath(w.Repo, repo)) owned.Add(name);
        return owned;
    }

    private static GitWorktreeSet? Scan(string repo)
    {
        var now = DateTime.UtcNow;
        lock (CacheGate)
            if (Cache.TryGetValue(repo, out var hit) && now - hit.At < Fresh) return hit.Set;
        var set = Directory.Exists(repo) ? GitWorktreeScanner.Read(repo) : null;
        lock (CacheGate) Cache[repo] = (now, set);
        return set;
    }

    internal static bool SamePath(string a, string b)
    {
        try
        {
            return string.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(a)), Path.TrimEndingDirectorySeparator(Path.GetFullPath(b)),
                OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal);
        }
        catch (Exception ex) when (ex is ArgumentException or NotSupportedException or PathTooLongException)
        {
            return string.Equals(a, b, StringComparison.OrdinalIgnoreCase);
        }
    }
}
