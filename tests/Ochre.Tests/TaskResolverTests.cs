using Ochre.Core.Sessions;
using Ochre.Core.Tasks;
using Xunit;

namespace Ochre.Tests;

/// <summary>
/// Which task a thing belongs to (ADR 0027): every route is walked, strong routes outrank weak ones, and a
/// disagreement is reported for a warning, never settled or refused. Hand-edited task files must give routes or none,
/// never throw. Repos are plain files in a temp folder, as in <see cref="TaskFoldersTests"/>.
/// </summary>
public sealed class TaskResolverTests : IDisposable
{
    private const string Sha = "0123456789abcdef0123456789abcdef01234567";
    private readonly string _tmp = Path.Combine(Path.GetTempPath(), "ochre-tests", Guid.NewGuid().ToString("N"));
    private readonly string _repo;
    private readonly string _x;
    private readonly string _y;

    public TaskResolverTests()
    {
        // A repo on main with worktrees on feature/x and feature/y.
        _repo = Dir("src", "shop");
        var git = Dir("src", "shop", ".git");
        Write(Path.Combine(git, "HEAD"), "ref: refs/heads/main\n");
        Write(Path.Combine(git, "config"), "[core]\n\tbare = false\n");
        Write(Path.Combine(git, "refs", "heads", "main"), Sha + "\n");
        _x = Dir("src", "shop--1");
        _y = Dir("src", "shop--2");
        AddWorktree(git, "shop--1", _x, "feature/x");
        AddWorktree(git, "shop--2", _y, "feature/y");
        TaskFolders.Forget(_repo);
    }

    public void Dispose()
    {
        TaskFolders.Forget(_repo);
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

    private TaskSummary Task(string id, bool listsRepo = true, string[]? owns = null, TaskWorktree[]? worktrees = null, TaskState state = TaskState.Active, TaskLink[]? links = null) =>
        new(id, id, state, DateTimeOffset.UtcNow, null, 0, 0, null, null, null, links ?? [], [], listsRepo ? [_repo] : [], worktrees ?? [],
            (owns ?? []).Select(b => new TaskBranch(_repo, b, null)).ToList());

    [Fact]
    public void A_stored_task_that_disagrees_with_two_strong_routes_is_several_and_names_both()
    {
        var tasks = new[] { Task("T-0001"), Task("T-0002", owns: ["feature/x"]), Task("T-0003", owns: ["feature/x"]) };

        var v = TaskResolver.Resolve("T-0001", "opened on it", Path.Combine(_x, "src"), null, tasks);

        Assert.True(v.Several);
        Assert.Equal(["T-0001", "T-0002", "T-0003"], v.Tasks);
        var besides = v.Besides("T-0001");
        Assert.Equal(["T-0002", "T-0003"], besides.Select(r => r.TaskId));
        Assert.All(besides, r => Assert.Equal((TaskRouteKind.Branch, "folder is on its branch feature/x", "feature/x"), (r.Kind, r.Reason, r.Branch)));
        // T-0001's own weak route (a checkout of a repo it lists) doesn't count beside strong ones.
        Assert.Contains(v.Routes, r => r.TaskId == "T-0001" && r.Kind == TaskRouteKind.Repo);
        Assert.DoesNotContain(v.Counted, r => r.Kind == TaskRouteKind.Repo);
    }

    [Fact]
    public void Weak_routes_count_only_when_no_strong_route_answers()
    {
        var shared = new[] { Task("T-0001"), Task("T-0002") };
        var weak = TaskResolver.Resolve(null, "", _y, null, shared);
        Assert.Equal(["T-0001", "T-0002"], weak.Tasks);
        Assert.All(weak.Counted, r => Assert.False(r.Strong));

        var claimed = TaskResolver.Resolve(null, "", _y, null, [.. shared, Task("T-0003", owns: ["feature/y"])]);
        Assert.Equal("T-0003", claimed.One);
    }

    [Fact]
    public void The_main_checkout_on_an_owned_branch_is_a_strong_route()
    {
        var tasks = new[] { Task("T-0001", owns: ["main"]), Task("T-0002") };
        var v = TaskResolver.Resolve(null, "", Path.Combine(_repo, "ui"), null, tasks);
        Assert.Equal("T-0001", v.One);
        Assert.Equal("folder is on its branch main", Assert.Single(v.Counted).Reason);
    }

    [Fact]
    public void A_done_task_is_never_found_by_its_folders_but_a_binding_stored_on_it_still_counts()
    {
        var tasks = new[] { Task("T-0001", owns: ["feature/x"], state: TaskState.Done) };
        Assert.Empty(TaskResolver.Resolve(null, "", _x, null, tasks).Tasks);
        var stored = TaskResolver.Resolve("T-0001", "opened on it", _x, null, tasks);
        Assert.Equal("T-0001", stored.One);
        Assert.Equal(TaskRouteKind.Stored, Assert.Single(stored.Routes).Kind);
    }

    [Fact]
    public void A_worktree_the_task_made_stays_a_strong_route_after_another_branch_is_checked_out_in_it()
    {
        var made = new TaskWorktree(_x, _repo, "git-worktree", "feature/old", null);
        var tasks = new[] { Task("T-0001", worktrees: [made]), Task("T-0002", owns: ["feature/x"]) };
        var v = TaskResolver.Resolve(null, "", _x, null, tasks);
        Assert.True(v.Several);
        Assert.Contains(v.Counted, r => r.TaskId == "T-0001" && r.Kind == TaskRouteKind.Worktree && r.Reason == "folder is its worktree shop--1");
        Assert.Contains(v.Counted, r => r.TaskId == "T-0002" && r.Kind == TaskRouteKind.Branch);
    }

    [Fact]
    public void A_jira_key_in_the_branch_is_weak()
    {
        var jira = Task("T-0001", listsRepo: false, links: [new TaskLink("l1", "jira", "https://acme.atlassian.net/browse/PROJ-142", null, null)]);
        Assert.Equal("T-0001", TaskResolver.Resolve(null, "", null, "feature/PROJ-142-fix", [jira]).One);
        var owner = Task("T-0002", owns: ["feature/x"]);
        Assert.Equal("T-0002", TaskResolver.Resolve(null, "", _x, "feature/PROJ-142-fix", [jira, owner]).One);
    }

    [Fact]
    public void Bind_suggestions_rank_a_folder_on_a_tasks_branch_above_a_repo_it_shares()
    {
        var s = BindSuggestions.For(Path.Combine(_x, "src"), "feature/x", [Task("T-0001"), Task("T-0002", owns: ["feature/x"])]);
        var only = Assert.Single(s);
        Assert.Equal(("T-0002", "folder is on its branch feature/x"), (only.TaskId, only.Reason));
    }

    [Fact]
    public void Hand_edited_oddities_give_routes_or_none_and_never_throw()
    {
        var odd = new TaskSummary("T-0001", "odd", TaskState.Active, null, null, 0, 0, null, null, null, [new TaskLink("l", "jira", "", null, null)], [],
            ["", "   ", @"C:\nope\<>|", _repo, _repo],
            [new TaskWorktree("", "", "", null, null), new TaskWorktree(@"\\?\C:\x", _repo, "git-worktree", "", null)],
            [new TaskBranch("", "", null), new TaskBranch(_repo, "../../escape", null), new TaskBranch(_repo, "feature/x", null), new TaskBranch(_repo, "feature/x", null)]);

        foreach (var folder in new string?[] { null, "", "   ", @"C:\nope\<>|", "relative\\path", _x, _repo })
        {
            var v = TaskResolver.Resolve("T-9999", "opened on it", folder, "\0", [odd]);
            Assert.Contains(v.Routes, r => r.TaskId == "T-9999" && r.Kind == TaskRouteKind.Stored);
        }
        Assert.Contains("T-0001", TaskResolver.Resolve(null, "", _x, null, [odd]).Tasks);
    }
}
