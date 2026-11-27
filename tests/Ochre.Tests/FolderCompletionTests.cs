using Ochre.Core.Folders;
using Xunit;

namespace Ochre.Tests;

/// <summary>The folder names the repo picker may see (ADR 0018): folders only, under an absolute path.</summary>
public sealed class FolderCompletionTests : IDisposable
{
    private readonly string _root = Path.Combine(Path.GetTempPath(), "ochre-folders-" + Guid.NewGuid().ToString("N"));

    public FolderCompletionTests()
    {
        Directory.CreateDirectory(Path.Combine(_root, "alpha", ".git"));
        Directory.CreateDirectory(Path.Combine(_root, "Alps"));
        Directory.CreateDirectory(Path.Combine(_root, "beta"));
        File.WriteAllText(Path.Combine(_root, "beta", ".git"), "gitdir: elsewhere");
        File.WriteAllText(Path.Combine(_root, "almanac.txt"), "");
    }

    public void Dispose() => Directory.Delete(_root, recursive: true);

    [Fact]
    public void A_path_ending_in_a_separator_lists_its_folders_and_never_its_files()
    {
        var found = FolderCompletion.Complete(_root + Path.DirectorySeparatorChar);

        Assert.Equal(["alpha", "Alps", "beta"], found.Select(f => f.Name));
        Assert.Equal([true, false, true], found.Select(f => f.IsRepo));
        Assert.Equal(Path.Combine(_root, "alpha"), found[0].Path);
    }

    [Fact]
    public void A_partial_name_matches_the_start_of_folder_names_in_any_case()
    {
        Assert.Equal(["alpha", "Alps"], FolderCompletion.Complete(Path.Combine(_root, "AL")).Select(f => f.Name));
        Assert.Empty(FolderCompletion.Complete(Path.Combine(_root, "alm")));
    }

    [Theory]
    [InlineData("relative\\path")]
    [InlineData("..\\..")]
    public void A_relative_path_lists_nothing_under_it(string text)
    {
        Assert.All(FolderCompletion.Complete(text), f => Assert.True(Path.IsPathFullyQualified(f.Path)));
        Assert.DoesNotContain(FolderCompletion.Complete(text), f => f.Name is "alpha" or "beta");
    }

    [Fact]
    public void Wildcards_a_missing_folder_and_overlong_text_give_nothing()
    {
        Assert.Empty(FolderCompletion.Complete(Path.Combine(_root, "*")));
        Assert.Empty(FolderCompletion.Complete(Path.Combine(_root, "a?p")));
        Assert.Empty(FolderCompletion.Complete(Path.Combine(_root, "missing", "x")));
        Assert.Empty(FolderCompletion.Complete(_root + new string('a', FolderCompletion.MaxText)));
    }
}
