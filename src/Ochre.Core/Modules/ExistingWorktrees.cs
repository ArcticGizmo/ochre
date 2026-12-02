namespace Ochre.Core.Modules;

/// <summary>An existing checkout and the provider that would own it on a task.</summary>
internal sealed record ClaimedWorktree(string Provider, ExistingWorktree Worktree);

/// <summary>
/// Decides which provider owns each existing checkout of a repo. A sprig slot is also a git worktree, so both the git
/// and the sprig providers list it; recorded as a plain git worktree, removing it would run <c>git worktree remove</c>
/// on a folder sprig still holds and delete its files. So the provider that names a folder with its own key wins, and
/// otherwise the first provider to list it does.
/// </summary>
internal static class ExistingWorktrees
{
    /// <param name="listed">Each provider's answer, in provider order.</param>
    /// <param name="taken">Folders already on the task (its repos and worktrees), which aren't offered again.</param>
    public static IReadOnlyList<ClaimedWorktree> Merge(IEnumerable<ClaimedWorktree> listed, IEnumerable<string> taken)
    {
        var skip = new HashSet<string>(taken.Select(Normalize), Comparer);
        var byPath = new Dictionary<string, ClaimedWorktree>(Comparer);
        var order = new List<string>();
        foreach (var c in listed)
        {
            var key = Normalize(c.Worktree.Path);
            if (skip.Contains(key)) continue;
            if (!byPath.TryGetValue(key, out var held))
            {
                byPath[key] = c;
                order.Add(key);
            }
            else if (held.Worktree.Key is null && c.Worktree.Key is not null)
            {
                byPath[key] = c;
            }
        }
        return order.Select(k => byPath[k]).ToList();
    }

    public static bool SamePath(string a, string b) => Comparer.Equals(Normalize(a), Normalize(b));

    private static StringComparer Comparer => OperatingSystem.IsWindows() ? StringComparer.OrdinalIgnoreCase : StringComparer.Ordinal;

    private static string Normalize(string path)
    {
        try
        {
            return Path.TrimEndingDirectorySeparator(Path.GetFullPath(path.Replace(Path.AltDirectorySeparatorChar, Path.DirectorySeparatorChar)));
        }
        catch (Exception ex) when (ex is ArgumentException or NotSupportedException or PathTooLongException)
        {
            return path;
        }
    }
}
