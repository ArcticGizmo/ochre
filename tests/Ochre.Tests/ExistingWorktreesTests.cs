using Ochre.Core.Modules;
using Xunit;

namespace Ochre.Tests;

public class ExistingWorktreesTests
{
    private static readonly string Repo = Path.Combine(Path.GetTempPath(), "shop");
    private static readonly string Slot = Repo + "--1";
    private static readonly string Plain = Path.Combine(Path.GetTempPath(), "shop.worktrees", "fix");

    [Fact]
    public void A_sprig_slot_listed_by_git_first_stays_sprigs()
    {
        var merged = ExistingWorktrees.Merge(
        [
            new("git-worktree", new ExistingWorktree(Slot, "feature")),
            new("git-worktree", new ExistingWorktree(Plain, "fix")),
            new("sprig", new ExistingWorktree(Slot + Path.DirectorySeparatorChar, "feature", "shop/1")),
        ], []);

        Assert.Equal(2, merged.Count);
        Assert.Equal("sprig", merged[0].Provider);
        Assert.Equal("shop/1", merged[0].Worktree.Key);
        Assert.Equal("git-worktree", merged[1].Provider);
    }

    [Fact]
    public void A_free_slot_is_claimed_by_sprig_and_stays_unavailable()
    {
        var merged = ExistingWorktrees.Merge(
        [
            new("sprig", new ExistingWorktree(Slot, null, "shop/1", "a free sprig slot")),
            new("git-worktree", new ExistingWorktree(Slot, null)),
        ], []);

        var only = Assert.Single(merged);
        Assert.Equal("sprig", only.Provider);
        Assert.NotNull(only.Worktree.Unavailable);
    }

    [Fact]
    public void Folders_already_on_the_task_are_not_offered()
    {
        var merged = ExistingWorktrees.Merge(
        [
            new("git-worktree", new ExistingWorktree(Plain, "fix")),
            new("git-worktree", new ExistingWorktree(Repo, "main")),
        ], [Repo, Plain.ToUpperInvariant()]);

        if (OperatingSystem.IsWindows()) Assert.Empty(merged);
        else Assert.Single(merged);
    }
}
