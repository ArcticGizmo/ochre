using Ochre.Core;
using Ochre.Core.Tasks;
using Xunit;

namespace Ochre.Tests;

/// <summary>The store's job is to never lose a write: not an editor's, and not one of two agents racing.</summary>
public sealed class TaskStoreTests : IDisposable
{
    private readonly string _root = Path.Combine(Path.GetTempPath(), "ochre-tests", Guid.NewGuid().ToString("N"));
    private readonly AppLog _log;
    private readonly TaskStore _store;

    public TaskStoreTests()
    {
        _log = new AppLog(Path.Combine(_root, "logs"));
        _store = new TaskStore(Path.Combine(_root, "tasks"), _log);
        _store.Start();
    }

    [Fact]
    public async Task Ids_are_allocated_in_sequence()
    {
        Assert.Equal("T-0001", await _store.CreateAsync("One", "user"));
        Assert.Equal("T-0002", await _store.CreateAsync("Two", "user"));
        Assert.Equal(["T-0001", "T-0002"], _store.List().Select(t => t.Id));
    }

    [Fact]
    public async Task Deleting_moves_the_file_to_trash_and_never_reuses_its_id()
    {
        await _store.CreateAsync("One", "user");
        var second = await _store.CreateAsync("Two", "user");

        await _store.DeleteAsync(second, "user");

        Assert.False(File.Exists(Path.Combine(_root, "tasks", second + ".md")));
        Assert.True(File.Exists(Path.Combine(_store.TrashFolder, second + ".md")));
        Assert.Equal(["T-0001"], _store.List().Select(t => t.Id));
        Assert.Equal("T-0003", await _store.CreateAsync("Three", "user"));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => _store.DeleteAsync(second, "user"));
    }

    [Fact]
    public async Task A_file_broken_on_disk_is_reported_kept_as_it_was_and_cleared_when_fixed()
    {
        var id = await _store.CreateAsync("Task", "user");
        var path = Path.Combine(_root, "tasks", id + ".md");
        var good = await File.ReadAllTextAsync(path);
        var changes = 0;
        _store.Changed += _ => Interlocked.Increment(ref changes);

        // The closing --- of the frontmatter deleted in an editor.
        var broken = good.Replace("---\n\n## Description", "\n## Description", StringComparison.Ordinal);
        Assert.NotEqual(good, broken);
        await File.WriteAllTextAsync(path, broken);
        Assert.True(await Eventually(() => _store.FileProblem(id) is not null));

        Assert.Contains("frontmatter", _store.FileProblem(id), StringComparison.Ordinal);
        Assert.Equal("Task", _store.Get(id)!.Title);
        Assert.True(changes > 0);
        await Assert.ThrowsAsync<TaskFormatException>(() => _store.UpdateAsync(id, "user", d => d.AddItem("x")));
        Assert.Equal(broken, await File.ReadAllTextAsync(path));

        await File.WriteAllTextAsync(path, good);
        Assert.True(await Eventually(() => _store.FileProblem(id) is null));
    }

    [Fact]
    public async Task A_file_broken_before_Ochre_starts_is_listed_as_unreadable_until_it_is_fixed()
    {
        var id = await _store.CreateAsync("Mangled", "user", d => d.State = TaskState.Active);
        var path = Path.Combine(_root, "tasks", id + ".md");
        var good = await File.ReadAllTextAsync(path);
        await File.WriteAllTextAsync(path, good.Replace("---\n\n## Description", "\n## Description", StringComparison.Ordinal));

        using var restarted = new TaskStore(Path.Combine(_root, "tasks"), _log);
        restarted.Start();

        Assert.Empty(restarted.List());
        var unreadable = Assert.Single(restarted.Unreadable());
        Assert.Equal((id, "Mangled", TaskState.Active), (unreadable.Id, unreadable.Title, unreadable.State));
        Assert.Contains("frontmatter", unreadable.Problem, StringComparison.Ordinal);
        Assert.True(restarted.Exists(id));
        Assert.Null(restarted.Get(id));

        await File.WriteAllTextAsync(path, good);
        Assert.True(await Eventually(() => restarted.List().Count == 1));
        Assert.Empty(restarted.Unreadable());
    }

    private static async Task<bool> Eventually(Func<bool> condition)
    {
        for (var i = 0; i < 50; i++)
        {
            if (condition()) return true;
            await Task.Delay(100);
        }
        return condition();
    }

    [Fact]
    public async Task An_edit_made_outside_Ochre_survives_the_next_write()
    {
        var id = await _store.CreateAsync("Task", "user");
        await _store.UpdateAsync(id, "user", d =>
        {
            d.AddItem("First");
            return "added p1";
        });

        // Someone edits the file directly, then an agent writes before the watcher has caught up.
        var path = Path.Combine(_root, "tasks", id + ".md");
        await File.WriteAllTextAsync(path, (await File.ReadAllTextAsync(path)).Replace("## Description {#description}\n", "## Description {#description}\nTyped in an editor.\n", StringComparison.Ordinal));
        await _store.UpdateAsync(id, "session abc", d => d.SetItemDone("p1", true) ? "checked p1" : null);

        var doc = TaskDocument.Parse(await File.ReadAllTextAsync(path));
        Assert.Equal("Typed in an editor.", doc.Description);
        Assert.True(doc.FindItem("p1")!.Done);
    }

    [Fact]
    public async Task Concurrent_writers_to_one_task_all_land()
    {
        var id = await _store.CreateAsync("Task", "user");
        await _store.UpdateAsync(id, "user", d =>
        {
            for (var i = 0; i < 20; i++) d.AddItem($"Item {i}");
            return "planned";
        });

        await Task.WhenAll(Enumerable.Range(1, 20).Select(n =>
            Task.Run(() => _store.UpdateAsync(id, $"session {n % 2}", d => d.SetItemDone($"p{n}", true) ? $"checked p{n}" : null))));

        var doc = TaskDocument.Parse(await File.ReadAllTextAsync(Path.Combine(_root, "tasks", id + ".md")));
        Assert.All(doc.AllPlanItems(), item => Assert.True(item.Done));
        Assert.Equal(22, doc.Log.Count);
        Assert.Empty(Directory.EnumerateFiles(Path.Combine(_root, "tasks"), "*.tmp"));
    }

    public void Dispose()
    {
        _store.Dispose();
        _log.Dispose();
        try
        {
            Directory.Delete(_root, recursive: true);
        }
        catch (IOException)
        {
        }
    }
}
