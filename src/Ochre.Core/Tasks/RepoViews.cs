using Ochre.Core.Git;
using Ochre.Core.Sessions;

namespace Ochre.Core.Tasks;

public enum CheckoutKind
{
    /// <summary>A worktree the task records (made by Ochre, or linked before ADR 0027).</summary>
    Recorded,
    /// <summary>A checkout on a branch the task owns.</summary>
    Found,
    /// <summary>Any other checkout of the repo: another task's, or no task's.</summary>
    Other,
}

/// <param name="Branch">What it has checked out now; for a recorded worktree whose folder is gone, what it was made on.</param>
/// <param name="Exists">The folder is there.</param>
/// <param name="Recorded">The task's entry for it, when it records it.</param>
/// <param name="OwnedBy">For another checkout: the other tasks that own its branch.</param>
/// <param name="NowOn">A recorded worktree has moved off the branch it was made on: what it's on now.</param>
public sealed record RepoCheckout(string Path, string? Branch, bool Exists, CheckoutKind Kind, TaskWorktree? Recorded, IReadOnlyList<string> OwnedBy, string? NowOn);

public enum OwnedBranchSource
{
    /// <summary>In the task's <c>branches</c> list: claimed, typed or written by hand.</summary>
    Claimed,
    /// <summary>The branch a worktree the task records was made on.</summary>
    Worktree,
}

/// <param name="Exists">The repo has the branch now.</param>
/// <param name="IsDefault">The repo's default branch, which every task on the repo shares.</param>
/// <param name="AlsoOwnedBy">Other tasks that own it too.</param>
/// <param name="RenamedTo">When it's gone: its new name, from the reflog's rename record, else the one branch that held its last seen commit.</param>
public sealed record OwnedBranch(string Name, OwnedBranchSource Source, bool Exists, bool IsDefault, IReadOnlyList<string> AlsoOwnedBy, IReadOnlyList<string> RenamedTo);

/// <param name="OnTask">One of the task's repos; false for the repo of a recorded worktree whose repo the task no longer lists.</param>
/// <param name="Exists">The repo's folder is there.</param>
/// <param name="Branch">What the main checkout has checked out.</param>
public sealed record RepoView(string Repo, bool OnTask, bool Exists, string? Branch, string? DefaultBranch, IReadOnlyList<RepoCheckout> Checkouts, IReadOnlyList<OwnedBranch> Branches);

/// <summary>
/// What the Repos card shows (ADR 0027): each repo with every checkout git records for it and who owns it, and the
/// branches the task owns with what's wrong with them. Disagreements are data for the page to warn about, never
/// errors: a task file edited by hand gives warnings, and nothing here throws. File reads only, no git process.
/// </summary>
public static class RepoViews
{
    public static IReadOnlyList<RepoView> For(string taskId, TaskDocument doc, IReadOnlyList<TaskSummary> allTasks)
    {
        var others = allTasks.Where(t => !string.Equals(t.Id, taskId, StringComparison.OrdinalIgnoreCase)).ToList();
        var views = new List<RepoView>();
        foreach (var repo in doc.Repos)
            views.Add(ViewOf(repo, true, doc, others));
        foreach (var repo in doc.Worktrees.Select(w => w.Repo).Where(r => r.Length > 0 && !doc.Repos.Any(x => Same(x, r))).Distinct(StringComparer.OrdinalIgnoreCase))
            views.Add(ViewOf(repo, false, doc, others));
        return views;
    }

    private static RepoView ViewOf(string repo, bool onTask, TaskDocument doc, IReadOnlyList<TaskSummary> others)
    {
        var exists = Directory.Exists(repo);
        var set = exists ? GitWorktreeScanner.Read(repo) : null;
        var defaultBranch = exists ? GitWorktreeScanner.DefaultBranch(repo) : null;
        var recorded = doc.Worktrees.Where(w => Same(w.Repo, repo)).ToList();
        var owned = OwnedNames(repo, doc.Worktrees, doc.Branches);
        var local = exists ? GitWorktreeScanner.LocalBranches(repo).Select(b => b.Name).ToHashSet(StringComparer.Ordinal) : [];

        var checkouts = new List<RepoCheckout>();
        foreach (var linked in set?.Linked ?? [])
        {
            var record = recorded.FirstOrDefault(w => Same(w.Path, linked.Path));
            if (record is not null)
            {
                var moved = record.Branch is { } was && linked.Branch != was ? linked.Branch ?? "a detached HEAD" : null;
                checkouts.Add(new RepoCheckout(linked.Path, linked.Branch, true, CheckoutKind.Recorded, record, [], moved));
            }
            else if (linked.Branch is { } b && owned.Contains(b))
                checkouts.Add(new RepoCheckout(linked.Path, b, true, CheckoutKind.Found, null, [], null));
            else
                checkouts.Add(new RepoCheckout(linked.Path, linked.Branch, true, CheckoutKind.Other, null, OwnersOf(repo, linked.Branch, others), null));
        }
        // Recorded worktrees git doesn't list: the folder went, or a provider made something git doesn't track.
        foreach (var w in recorded.Where(w => !checkouts.Any(c => Same(c.Path, w.Path))))
            checkouts.Add(new RepoCheckout(w.Path, w.Branch, Directory.Exists(w.Path), CheckoutKind.Recorded, w, [], null));

        var branches = new List<OwnedBranch>();
        foreach (var b in doc.Branches.Where(b => Same(b.Repo, repo)).DistinctBy(b => b.Name))
        {
            var has = local.Contains(b.Name);
            var renamed = has ? [] : GitWorktreeScanner.RenamedTo(repo, b.Name, b.Seen).Where(n => !owned.Contains(n)).ToList();
            branches.Add(new OwnedBranch(b.Name, OwnedBranchSource.Claimed, has, b.Name == defaultBranch, OwnersOf(repo, b.Name, others), renamed));
        }
        foreach (var w in recorded.Where(w => w.Branch is { Length: > 0 }).DistinctBy(w => w.Branch))
            if (!branches.Any(b => b.Name == w.Branch))
                branches.Add(new OwnedBranch(w.Branch!, OwnedBranchSource.Worktree, local.Contains(w.Branch!), w.Branch == defaultBranch, OwnersOf(repo, w.Branch, others), []));

        var order = checkouts.OrderBy(c => c.Kind).ThenBy(c => c.Path, StringComparer.OrdinalIgnoreCase).ToList();
        return new RepoView(repo, onTask, exists, set?.MainBranch, defaultBranch, order, branches);
    }

    /// <summary>The repo's local branches, each with the other tasks that own it, for choosing one to claim.</summary>
    public static IReadOnlyList<(string Name, bool IsDefault, bool Owned, IReadOnlyList<string> OwnedBy)> BranchesToClaim(
        string taskId, TaskDocument doc, string repo, IReadOnlyList<TaskSummary> allTasks)
    {
        var others = allTasks.Where(t => !string.Equals(t.Id, taskId, StringComparison.OrdinalIgnoreCase)).ToList();
        var owned = OwnedNames(repo, doc.Worktrees, doc.Branches);
        var defaultBranch = GitWorktreeScanner.DefaultBranch(repo);
        return GitWorktreeScanner.LocalBranches(repo)
            .Select(b => (b.Name, b.Name == defaultBranch, owned.Contains(b.Name), OwnersOf(repo, b.Name, others)))
            .ToList();
    }

    private static HashSet<string> OwnedNames(string repo, IReadOnlyList<TaskWorktree> worktrees, IReadOnlyList<TaskBranch> branches)
    {
        var owned = new HashSet<string>(StringComparer.Ordinal);
        foreach (var b in branches) if (Same(b.Repo, repo)) owned.Add(b.Name);
        foreach (var w in worktrees) if (w.Branch is { Length: > 0 } n && Same(w.Repo, repo)) owned.Add(n);
        return owned;
    }

    private static IReadOnlyList<string> OwnersOf(string repo, string? branch, IReadOnlyList<TaskSummary> others) =>
        branch is null ? [] : others.Where(t => t.State != TaskState.Done && OwnedNames(repo, t.Worktrees, t.Branches).Contains(branch)).Select(t => t.Id).ToList();

    private static bool Same(string a, string b) => BindSuggestions.IsInside(a, b) && BindSuggestions.IsInside(b, a);
}
