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
