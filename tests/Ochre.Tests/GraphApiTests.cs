using System.Text.Json;
using Ochre.Core;
using Ochre.Core.Bridge;
using Ochre.Core.Claude;
using Ochre.Core.Git;
using Ochre.Core.Tasks;
using Ochre.Modules.Git;
using Xunit;

namespace Ochre.Tests;

/// <summary>
/// The renderer is untrusted, so the graph's messages only ever run git in a task's own folders, on commits and
/// worktrees the graph showed, and with a base branch git itself listed. Runs against a real repo.
/// </summary>
public sealed class GraphApiTests : IDisposable
{
    private readonly string _dir = Directory.CreateTempSubdirectory("ochre-graph-").FullName;
    private readonly string? _git = ExecutableResolver.Find("git");
    private readonly AppLog _log;
    private readonly TaskStore _store;
    private readonly GraphLoads _loads = new();

    public GraphApiTests()
    {
        _log = new AppLog(Path.Combine(_dir, "logs"));
        _store = new TaskStore(Path.Combine(_dir, "tasks"), _log);
    }

    public void Dispose()
    {
        _store.Dispose();
        _log.Dispose();
        GitRunnerTests.DeleteTree(_dir);
    }

    private void Git(string cwd, params string[] args) => GitRunnerTests.Git(_git!, cwd, args);

    private string Repo(string name)
    {
        var repo = Directory.CreateDirectory(Path.Combine(_dir, name)).FullName;
        Git(repo, "init", "-q", "-b", "main");
        Git(repo, "config", "user.email", "t@example.com");
        Git(repo, "config", "user.name", "t");
        Git(repo, "config", "commit.gpgsign", "false");
        File.WriteAllText(Path.Combine(repo, "a.txt"), "hello\n");
        Git(repo, "add", "-A");
        Git(repo, "commit", "-q", "-m", "First line", "-m", "The body.");
        return repo;
    }

    private async Task<string> Task(params string[] repos) =>
        await _store.CreateAsync("graph test", "user", d => d.SetRepos(repos));

    private async Task<(bool Ok, JsonElement Result, string? Error)> Call(string type, object payload)
    {
        string? reply = null;
        var bridge = new BridgeDispatcher(m => reply = m);
        GraphApi.Register(bridge, _store, _loads);
        await bridge.DispatchAsync(JsonSerializer.Serialize(new { id = 1, type, payload }));
        var root = JsonDocument.Parse(reply!).RootElement.Clone();
        var ok = root.GetProperty("ok").GetBoolean();
        return (ok, ok ? root.GetProperty("result") : default, ok ? null : root.GetProperty("error").GetString());
    }

    [Fact]
    public async Task A_graph_loads_only_for_one_of_the_tasks_own_folders()
    {
        if (_git is null) return;
        var mine = Repo("mine");
        var other = Repo("other");
        var task = await Task(mine);

        var refused = await Call("graph.load", new { taskId = task, folder = other, scope = "all", @base = (string?)null });
        Assert.False(refused.Ok);
        Assert.Equal("not one of the task's folders", refused.Error);

        var unknown = await Call("graph.load", new { taskId = "T-9999", folder = mine, scope = "all", @base = (string?)null });
        Assert.False(unknown.Ok);

        var loaded = await Call("graph.load", new { taskId = task, folder = mine, scope = "all", @base = (string?)null });
        Assert.True(loaded.Ok);
        Assert.Equal("First line", loaded.Result.GetProperty("rows")[0].GetProperty("subject").GetString());
    }

    [Fact]
    public async Task A_base_branch_must_be_one_git_listed()
    {
        if (_git is null) return;
        var repo = Repo("web");
        Git(repo, "switch", "-q", "-c", "feature");
        var task = await Task(repo);

        var option = await Call("graph.load", new { taskId = task, folder = repo, scope = "branch", @base = "--output=x.txt" });
        Assert.False(option.Ok);
        Assert.False(File.Exists(Path.Combine(repo, "x.txt")));

        var listed = await Call("graph.load", new { taskId = task, folder = repo, scope = "branch", @base = "main" });
        Assert.True(listed.Ok);
        Assert.Equal("main", listed.Result.GetProperty("base").GetString());
    }

    [Fact]
    public async Task Details_are_read_only_for_commits_and_worktrees_the_graph_showed()
    {
        if (_git is null) return;
        var repo = Repo("app");
        var task = await Task(repo);
        File.WriteAllText(Path.Combine(repo, "b.txt"), "new\n");
        var page = (await Call("graph.load", new { taskId = task, folder = repo, scope = "all", @base = (string?)null })).Result;
        var token = page.GetProperty("token").GetString()!;
        var hash = page.GetProperty("rows").EnumerateArray().First(r => r.GetProperty("kind").GetString() == "commit").GetProperty("hash").GetString()!;

        var commit = await Call("graph.commit", new { token, hash });
        Assert.True(commit.Ok);
        Assert.Equal("First line\n\nThe body.", commit.Result.GetProperty("body").GetString());

        foreach (var bad in new[] { "HEAD", "--all", hash[..7], new string('a', 40) })
            Assert.False((await Call("graph.commit", new { token, hash = bad })).Ok);

        var changes = await Call("graph.changes", new { token, path = page.GetProperty("worktrees")[0].GetProperty("path").GetString() });
        Assert.True(changes.Ok);
        Assert.Contains(changes.Result.EnumerateArray(), c => c.GetProperty("path").GetString() == "b.txt" && c.GetProperty("kind").GetString() == "?");
        Assert.False((await Call("graph.changes", new { token, path = _dir })).Ok);

        Assert.False((await Call("graph.commit", new { token = "not-a-token", hash })).Ok);
    }

    [Fact]
    public async Task A_commit_diff_reads_only_paths_git_listed_for_that_commit()
    {
        if (_git is null) return;
        var repo = Repo("diffs");
        Git(repo, "config", "core.autocrlf", "false");
        File.WriteAllText(Path.Combine(repo, "a.txt"), "hello\nworld\n");
        File.WriteAllText(Path.Combine(repo, "b.txt"), "new\n");
        Git(repo, "add", "-A");
        Git(repo, "commit", "-q", "-m", "Second");
        var task = await Task(repo);
        var page = (await Call("graph.load", new { taskId = task, folder = repo, scope = "all", @base = (string?)null })).Result;
        var token = page.GetProperty("token").GetString()!;
        var commits = page.GetProperty("rows").EnumerateArray().Where(r => r.GetProperty("kind").GetString() == "commit").Select(r => r.GetProperty("hash").GetString()!).ToList();
        var (second, first) = (commits[0], commits[1]);

        Assert.False((await Call("graph.diff", new { token, hash = second, path = "a.txt" })).Ok);

        var files = await Call("graph.files", new { token, hash = second });
        Assert.True(files.Ok);
        Assert.Equal(first, files.Result.GetProperty("parent").GetString());
        var listed = files.Result.GetProperty("files").EnumerateArray().ToDictionary(f => f.GetProperty("path").GetString()!, f => f.GetProperty("status").GetString());
        Assert.Equal("M", listed["a.txt"]);
        Assert.Equal("A", listed["b.txt"]);

        var a = await Call("graph.diff", new { token, hash = second, path = "a.txt" });
        Assert.Equal("hello\n", a.Result.GetProperty("before").GetString());
        Assert.Equal("hello\nworld\n", a.Result.GetProperty("after").GetString());
        Assert.Equal("", (await Call("graph.diff", new { token, hash = second, path = "b.txt" })).Result.GetProperty("before").GetString());

        foreach (var bad in new[] { "../a.txt", "A.TXT", "nope.txt", ".git/config", "a.txt:" })
            Assert.False((await Call("graph.diff", new { token, hash = second, path = bad })).Ok);
        Assert.False((await Call("graph.files", new { token, hash = "HEAD" })).Ok);

        var root = await Call("graph.files", new { token, hash = first });
        Assert.Equal(JsonValueKind.Null, root.Result.GetProperty("parent").ValueKind);
        var rootDiff = await Call("graph.diff", new { token, hash = first, path = "a.txt" });
        Assert.Equal("", rootDiff.Result.GetProperty("before").GetString());
        Assert.Equal("hello\n", rootDiff.Result.GetProperty("after").GetString());
    }

    [Fact]
    public async Task A_worktree_diff_reads_only_files_its_status_lists()
    {
        if (_git is null) return;
        var repo = Repo("wt");
        Git(repo, "config", "core.autocrlf", "false");
        File.WriteAllText(Path.Combine(repo, "a.txt"), "changed\n");
        File.WriteAllText(Path.Combine(repo, "new.txt"), "untracked\n");
        File.WriteAllText(Path.Combine(_dir, "secret.txt"), "outside\n");
        var task = await Task(repo);
        var page = (await Call("graph.load", new { taskId = task, folder = repo, scope = "all", @base = (string?)null })).Result;
        var token = page.GetProperty("token").GetString()!;
        var worktree = page.GetProperty("worktrees")[0].GetProperty("path").GetString()!;

        var a = await Call("graph.changeDiff", new { token, worktree, path = "a.txt" });
        Assert.True(a.Ok);
        Assert.Equal("hello\n", a.Result.GetProperty("before").GetString());
        Assert.Equal("changed\n", a.Result.GetProperty("after").GetString());
        var added = await Call("graph.changeDiff", new { token, worktree, path = "new.txt" });
        Assert.Equal("", added.Result.GetProperty("before").GetString());
        Assert.Equal("untracked\n", added.Result.GetProperty("after").GetString());

        foreach (var bad in new[] { "../secret.txt", "b.txt", ".git/config", "A.TXT" })
            Assert.False((await Call("graph.changeDiff", new { token, worktree, path = bad })).Ok);
        Assert.False((await Call("graph.changeDiff", new { token, worktree = _dir, path = "a.txt" })).Ok);
    }

    [Fact]
    public void A_commits_file_list_reads_renames_and_binary_counts()
    {
        var names = GitCommitFiles.ParseNameStatusZ("\nM\0src/a.cs\0R086\0old/b.cs\0new/b.cs\0A\0img.png\0D\0gone.txt\0");
        Assert.Equal(["src/a.cs", "new/b.cs", "img.png", "gone.txt"], names.Select(n => n.Path));
        Assert.Equal("old/b.cs", names[1].OrigPath);
        Assert.Equal(["M", "R", "A", "D"], names.Select(n => n.Letter));

        var counts = GitCommitFiles.ParseNumstatZ("\n3\t1\tsrc/a.cs\0" + "2\t2\t\0old/b.cs\0new/b.cs\0" + "-\t-\timg.png\0");
        Assert.Equal((3, 1, false), counts["src/a.cs"]);
        Assert.Equal((2, 2, false), counts["new/b.cs"]);
        Assert.True(counts["img.png"].Binary);
    }

    [Fact]
    public void A_commit_reads_its_fields_and_whole_message()
    {
        var parsed = GraphApi.ParseCommit("e04a9b3c71f0d2a84e5b19c6d7f203a1b8e46c55\u001fAlex\u001falex@example.com\u001f1764000000\u001faaaaaaa bbbbbbb\u001fMerge feeds\r\n\r\nWith a body.\n\n");
        Assert.NotNull(parsed);
        Assert.Equal(["aaaaaaa", "bbbbbbb"], parsed.Parents);
        Assert.Equal("Merge feeds\n\nWith a body.", parsed.Body);
        Assert.Null(GraphApi.ParseCommit("garbage"));
    }
}
