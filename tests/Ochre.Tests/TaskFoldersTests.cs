using Ochre.Core.Files;
using Ochre.Core.Git;
using Ochre.Core.Tasks;
using Xunit;

namespace Ochre.Tests;

/// <summary>
/// A task's folders (ADR 0027): the host's file-access boundary. A checkout joins a task only when the task's repo
/// lists it as a worktree and it's on a branch the task owns; a folder that merely claims to be a worktree of the repo
/// doesn't. Branch names reach a path under refs/heads, so anything that could leave it is refused. Hand-written task
/// files with odd branch entries must never throw. Every repo here is plain files in a temp folder.
/// </summary>
public sealed class TaskFoldersTests : IDisposable
{
    private const string Sha = "0123456789abcdef0123456789abcdef01234567";
    private readonly string _tmp = Path.Combine(Path.GetTempPath(), "ochre-tests", Guid.NewGuid().ToString("N"));

    public void Dispose()
    {
        try
        {
            Directory.Delete(_tmp, recursive: true);
        }
        catch (IOException)
        {
        }
    }

    private string Dir(params string[] parts)
    {
        var p = Path.Combine([_tmp, .. parts]);
        Directory.CreateDirectory(p);
        return p;
    }

    private static void Write(string path, string text)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, text);
    }

    private static void AddWorktree(string common, string name, string path, string? branch)
    {
        var meta = Path.Combine(common, "worktrees", name);
        Write(Path.Combine(meta, "gitdir"), Path.Combine(path, ".git") + "\n");
        Write(Path.Combine(meta, "HEAD"), branch is null ? Sha + "\n" : $"ref: refs/heads/{branch}\n");
        Write(Path.Combine(meta, "commondir"), "../..\n");
        Write(Path.Combine(path, ".git"), $"gitdir: {meta}\n");
    }

    // A repo on main with worktrees on feature/x and feature/y, and a folder that points itself at feature/x's records
    // without the repo listing it.
    private (string Repo, string X, string Y, string Rogue) Layout()
    {
        var repo = Dir("src", "shop");
        var git = Dir("src", "shop", ".git");
        Write(Path.Combine(git, "HEAD"), "ref: refs/heads/main\n");
        Write(Path.Combine(git, "config"), "[core]\n\tbare = false\n");
        Write(Path.Combine(git, "refs", "heads", "main"), Sha + "\n");
        Write(Path.Combine(git, "refs", "heads", "feature", "x"), Sha + "\n");
        var x = Dir("src", "shop--1");
        var y = Dir("src", "shop--2");
        AddWorktree(git, "shop--1", x, "feature/x");
        AddWorktree(git, "shop--2", y, "feature/y");
        var rogue = Dir("src", "rogue");
        Write(Path.Combine(rogue, ".git"), $"gitdir: {Path.Combine(git, "worktrees", "shop--1")}\n");
        TaskFolders.Forget(repo);
        return (repo, x, y, rogue);
    }

    private static TaskBranch Owns(string repo, string name) => new(repo, name, null);

    [Fact]
    public void ACheckoutOnAnOwnedBranchIsATaskFolderAndOthersAreNot()
    {
        var (repo, x, y, rogue) = Layout();
        var folders = TaskFolders.Of([repo], [], [Owns(repo, "feature/x")]);

        Assert.Contains(folders, f => f.Path == repo && f.Kind == TaskFolderKind.Repo);
        Assert.Contains(folders, f => f.Path == x && f.Kind == TaskFolderKind.Checkout && f.Branch == "feature/x");
        Assert.DoesNotContain(folders, f => f.Path == y);
        Assert.DoesNotContain(folders, f => f.Path == rogue);
    }

    [Fact]
    public void WithoutOwnedBranchesOnlyRecordedFoldersCount()
    {
        var (repo, x, _, _) = Layout();
        var folders = TaskFolders.Of([repo], [], []);
        Assert.Equal([repo], folders.Select(f => f.Path));
        Assert.Null(TaskFolders.Holding(folders, Path.Combine(x, "src", "a.js")));
    }

    [Fact]
    public void AWorktreeTheTaskMadeOwnsItsBranchWhereverItIsCheckedOut()
    {
        var (repo, _, y, _) = Layout();
        var made = new TaskWorktree(Path.Combine(_tmp, "elsewhere"), repo, "git-worktree", "feature/y", null);
        var folders = TaskFolders.Of([repo], [made], []);
        Assert.Contains(folders, f => f.Path == made.Path && f.Kind == TaskFolderKind.Worktree);
        Assert.Contains(folders, f => f.Path == y && f.Kind == TaskFolderKind.Checkout);
    }

    [Fact]
    public void AnOwnedBranchInAnotherRepoAddsNothing()
    {
        var (repo, x, _, _) = Layout();
        var folders = TaskFolders.Of([repo], [], [Owns(Path.Combine(_tmp, "src", "other"), "feature/x")]);
        Assert.DoesNotContain(folders, f => f.Path == x);
    }

    [Fact]
    public void FileAccessReachesAFoundCheckoutButKeepsItsPathRules()
    {
        var (repo, x, y, _) = Layout();
        var doc = TaskDocument.Parse($"---\nid: T-0001\ntitle: t\nstate: active\nrepos:\n  - {repo}\nbranches:\n  - repo: {repo}\n    name: feature/x\n---\n");

        Assert.Equal(x, TaskPaths.FolderOf(doc, x));
        Assert.Null(TaskPaths.FolderOf(doc, y));
        Assert.Equal((x, "src/a.js"), TaskPaths.Locate(doc, Path.Combine(x, "src", "a.js")));
        Assert.Null(TaskPaths.Locate(doc, Path.Combine(y, "src", "a.js")));

        Assert.True(TaskPaths.TryResolve(x, "src/a.js", out _, out _));
        Assert.False(TaskPaths.TryResolve(x, ".git", out _, out _));
        Assert.False(TaskPaths.TryResolve(x, "../shop--2/a.js", out _, out _));
    }

    [Fact]
    public void HoldingPicksTheDeepestFolder()
    {
        var (repo, _, _, _) = Layout();
        var nested = Dir("src", "shop", ".claude", "worktrees", "pr-1");
        AddWorktree(Path.Combine(repo, ".git"), "pr-1", nested, "feature/x");
        TaskFolders.Forget(repo);
        var folders = TaskFolders.Of([repo], [], [Owns(repo, "feature/x")]);
        Assert.Equal(nested, TaskFolders.Holding(folders, Path.Combine(nested, "a.js"))!.Path);
        Assert.Equal(repo, TaskFolders.Holding(folders, Path.Combine(repo, "a.js"))!.Path);
    }

    [Fact]
    public void AnUnownedCheckoutSaysWhatAClaimWouldTake()
    {
        var (repo, _, y, rogue) = Layout();
        var c = TaskFolders.Unowned([repo], Path.Combine(y, "src"))!;
        Assert.Equal(y, c.Path);
        Assert.Equal(repo, c.Repo);
        Assert.Equal("feature/y", c.Branch);
        Assert.False(c.IsDefault);
        Assert.Null(TaskFolders.Unowned([repo], rogue));
    }

    [Fact]
    public void TheDefaultBranchComesFromOriginHeadElseTheMainCheckout()
    {
        var (repo, _, _, _) = Layout();
        Assert.Equal("main", GitWorktreeScanner.DefaultBranch(repo));
        Write(Path.Combine(repo, ".git", "refs", "remotes", "origin", "HEAD"), "ref: refs/remotes/origin/feature/y\n");
        Assert.Equal("feature/y", GitWorktreeScanner.DefaultBranch(repo));
        TaskFolders.Forget(repo);
        Assert.True(TaskFolders.Unowned([repo], Path.Combine(_tmp, "src", "shop--2"))!.IsDefault);
    }

    [Theory]
    [InlineData("feature/x", true)]
    [InlineData("t-0042-usage-readout", true)]
    [InlineData("release/1.2", true)]
    [InlineData("", false)]
    [InlineData("../config", false)]
    [InlineData("a/../b", false)]
    [InlineData("a//b", false)]
    [InlineData("a\\b", false)]
    [InlineData("C:x", false)]
    [InlineData(".hidden", false)]
    [InlineData("a/.b", false)]
    [InlineData("x.lock", false)]
    [InlineData("-x", false)]
    [InlineData("a b", false)]
    [InlineData("a@{1}", false)]
    [InlineData("@", false)]
    [InlineData("a/", false)]
    [InlineData("a.", false)]
    public void BranchNamesThatCouldLeaveRefsHeadsAreRefused(string name, bool valid) =>
        Assert.Equal(valid, GitWorktreeScanner.IsValidBranchName(name));

    [Fact]
    public void ABranchTipIsReadFromItsLooseRefOrPackedRefs()
    {
        var (repo, _, _, _) = Layout();
        const string packedSha = "fedcba9876543210fedcba9876543210fedcba98";
        Write(Path.Combine(repo, ".git", "packed-refs"), $"# pack-refs with: peeled\n{packedSha} refs/heads/feature/y\n{Sha} refs/remotes/origin/main\n");

        Assert.Equal(Sha, GitWorktreeScanner.BranchTip(repo, "feature/x"));
        Assert.Equal(packedSha, GitWorktreeScanner.BranchTip(repo, "feature/y"));
        Assert.Null(GitWorktreeScanner.BranchTip(repo, "feature/z"));
        Assert.Null(GitWorktreeScanner.BranchTip(repo, "../../HEAD"));
        Assert.Null(GitWorktreeScanner.BranchTip(repo, "origin/main"));
    }

    private static TaskDocument Doc(string id, string repo, string extra = "") =>
        TaskDocument.Parse($"---\nid: {id}\ntitle: t\nstate: active\nrepos:\n  - {repo}\n{extra}---\n");

    private static string Owning(string repo, params string[] names) =>
        "branches:\n" + string.Concat(names.Select(n => $"  - repo: {repo}\n    name: {n}\n    seen: {Sha}\n"));

    [Fact]
    public void TheRepoViewSortsCheckoutsByWhoOwnsThem()
    {
        var (repo, x, y, _) = Layout();
        var mine = Doc("T-0001", repo, Owning(repo, "feature/x"));
        var theirs = Doc("T-0002", repo, Owning(repo, "feature/y"));
        var view = RepoViews.For("T-0001", mine, [mine.ToSummary("T-0001"), theirs.ToSummary("T-0002")]).Single();

        Assert.True(view.OnTask);
        Assert.Equal("main", view.DefaultBranch);
        Assert.Equal(CheckoutKind.Found, view.Checkouts.Single(c => c.Path == x).Kind);
        var other = view.Checkouts.Single(c => c.Path == y);
        Assert.Equal(CheckoutKind.Other, other.Kind);
        Assert.Equal(["T-0002"], other.OwnedBy);
        Assert.Equal(CheckoutKind.Found, view.Checkouts[0].Kind);
    }

    [Fact]
    public void SharedMissingAndDefaultBranchesAreWarningsNotErrors()
    {
        var (repo, _, _, _) = Layout();
        var mine = Doc("T-0001", repo, Owning(repo, "feature/x", "gone", "main", "feature/x"));
        var theirs = Doc("T-0002", repo, Owning(repo, "feature/x"));
        var done = TaskDocument.Parse($"---\nid: T-0003\ntitle: t\nstate: done\nrepos:\n  - {repo}\n{Owning(repo, "feature/x")}---\n");
        var view = RepoViews.For("T-0001", mine, [mine.ToSummary("T-0001"), theirs.ToSummary("T-0002"), done.ToSummary("T-0003")]).Single();

        Assert.Equal(["feature/x", "gone", "main"], view.Branches.Select(b => b.Name));
        Assert.Equal(["T-0002"], view.Branches[0].AlsoOwnedBy);
        Assert.False(view.Branches[1].Exists);
        Assert.True(view.Branches[2].IsDefault);
    }

    [Fact]
    public void ARenamedBranchIsFoundByTheRenameRecordItsReflogCarries()
    {
        var (repo, _, _, _) = Layout();
        const string later = "1111111111111111111111111111111111111111";
        var git = Path.Combine(repo, ".git");
        Write(Path.Combine(git, "refs", "heads", "feature", "renamed"), later + "\n");
        Write(Path.Combine(git, "logs", "refs", "heads", "feature", "renamed"),
            $"{"0".PadRight(40, '0')} {Sha} A <a@example.com> 1 +0000\tbranch: Created from main\n" +
            $"{Sha} {Sha} A <a@example.com> 2 +0000\tBranch: renamed refs/heads/feature/old to refs/heads/feature/mid\n" +
            $"{Sha} {Sha} A <a@example.com> 3 +0000\tBranch: renamed refs/heads/feature/mid to refs/heads/feature/renamed\n" +
            $"{Sha} {later} A <a@example.com> 4 +0000\tcommit: more\n");
        var mine = Doc("T-0001", repo, Owning(repo, "feature/old"));

        Assert.Equal(["feature/renamed"], GitWorktreeScanner.RenamedTo(repo, "feature/old", Sha));
        var view = RepoViews.For("T-0001", mine, [mine.ToSummary("T-0001")]).Single();
        Assert.Equal(["feature/renamed"], view.Branches.Single().RenamedTo);
    }

    [Fact]
    public void ADeletedBranchGetsNoGuessWhenSeveralBranchesSharedItsCommit()
    {
        var (repo, _, _, _) = Layout();
        // main and feature/x are both at Sha; main is the default, so feature/x would be the one guess.
        Assert.Equal(["feature/x"], GitWorktreeScanner.RenamedTo(repo, "gone", Sha));
        Write(Path.Combine(repo, ".git", "refs", "heads", "feature", "z"), Sha + "\n");
        Assert.Empty(GitWorktreeScanner.RenamedTo(repo, "gone", Sha));
    }

    [Fact]
    public void ARecordedWorktreeThatMovedBranchSaysWhereItIsNow()
    {
        var (repo, x, _, _) = Layout();
        var mine = Doc("T-0001", repo, $"worktrees:\n  - path: {x}\n    repo: {repo}\n    provider: git-worktree\n    branch: feature/old\n");
        var view = RepoViews.For("T-0001", mine, [mine.ToSummary("T-0001")]).Single();
        var c = view.Checkouts.Single(c => c.Path == x);
        Assert.Equal(CheckoutKind.Recorded, c.Kind);
        Assert.Equal("feature/x", c.NowOn);
        Assert.Equal(OwnedBranchSource.Worktree, view.Branches.Single().Source);
    }

    [Fact]
    public void AWorktreeOfARepoTheTaskDroppedStillShowsUnderItsRepo()
    {
        var (repo, x, _, _) = Layout();
        var other = Dir("src", "other");
        var mine = Doc("T-0001", other, $"worktrees:\n  - path: {x}\n    repo: {repo}\n    provider: git-worktree\n    branch: feature/x\n");
        var views = RepoViews.For("T-0001", mine, [mine.ToSummary("T-0001")]);
        Assert.Equal(2, views.Count);
        Assert.False(views[1].OnTask);
        Assert.Equal(x, views[1].Checkouts.Single(c => c.Kind == CheckoutKind.Recorded).Path);
    }

    [Fact]
    public void LocalBranchesComeFromLooseAndPackedRefs()
    {
        var (repo, _, _, _) = Layout();
        Write(Path.Combine(repo, ".git", "packed-refs"), $"{Sha} refs/heads/packed\n{Sha} refs/heads/feature/x\n{Sha} refs/tags/v1\n");
        var names = GitWorktreeScanner.LocalBranches(repo).Select(b => b.Name).ToList();
        Assert.Equal(["feature/x", "main", "packed"], names);
        var claimable = RepoViews.BranchesToClaim("T-0001", Doc("T-0001", repo, Owning(repo, "packed")), repo, []);
        Assert.True(claimable.Single(b => b.Name == "main").IsDefault);
        Assert.True(claimable.Single(b => b.Name == "packed").Owned);
    }

    [Fact]
    public void ReleaseAndRenameChangeOnlyTheirEntries()
    {
        var text = "---\nid: T-0001\ntitle: t\nstate: active\nbranches:\n  - repo: C:\\git\\shop\n    name: a\n    note: kept\n  - repo: C:\\git\\shop\n    name: a\n  - repo: C:\\git\\shop\n    name: b\n---\n";
        var doc = TaskDocument.Parse(text);
        Assert.True(doc.RenameBranch("c:\\git\\SHOP", "a", "c", Sha));
        Assert.Equal(["c", "b"], doc.Branches.Select(b => b.Name));
        Assert.Contains("note: kept", doc.Serialize());
        Assert.Equal(Sha, doc.Branches[0].Seen);
        Assert.True(doc.RemoveBranch("C:\\git\\shop", "b"));
        Assert.False(doc.RemoveBranch("C:\\git\\shop", "b"));
        Assert.True(doc.RemoveBranch("C:\\git\\shop", "c"));
        Assert.DoesNotContain("branches:", doc.Serialize());
    }

    [Fact]
    public void BranchesRoundTripAndHandEditsNeverThrow()
    {
        var text = "---\nid: T-0001\ntitle: t\nstate: active\nrepos:\n  - C:\\git\\shop\nbranches:\n  - repo: C:\\git\\shop\n    name: feature/x\n    seen: " + Sha + "\n    note: kept\n  - repo: C:\\git\\shop\n    name: feature/x\n  - repo: C:\\git\\shop\n  - just text\n---\n\n# Description {#description}\nHi\n";
        var doc = TaskDocument.Parse(text);
        Assert.Equal(text, doc.Serialize());

        var branches = doc.Branches;
        Assert.Equal(2, branches.Count);
        Assert.All(branches, b => Assert.Equal("feature/x", b.Name));
        Assert.Equal(Sha, branches[0].Seen);

        Assert.False(doc.AddBranch(new TaskBranch("c:\\GIT\\shop", "feature/x", null)));
        Assert.True(doc.AddBranch(new TaskBranch("C:\\git\\shop", "feature/y", Sha)));
        var again = TaskDocument.Parse(doc.Serialize());
        Assert.Contains("note: kept", doc.Serialize());
        Assert.Contains(again.Branches, b => b.Name == "feature/y" && b.Seen == Sha);
        Assert.Equal(3, again.ToSummary("T-0001").Branches.Count);
    }
}
