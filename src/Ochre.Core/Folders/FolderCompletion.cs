namespace Ochre.Core.Folders;

/// <param name="IsRepo">It holds a <c>.git</c> folder or file (a repo or a worktree).</param>
public sealed record FolderSuggestion(string Path, string Name, bool IsRepo);

/// <summary>
/// Completes a folder path as it's typed, for choosing a task's repos (ADR 0018). It names folders only, never files
/// or their contents, and only under an absolute path; anything it can't read is left out rather than thrown.
/// </summary>
public static class FolderCompletion
{
    public const int MaxText = 1024;

    // Enough to sort a big folder's matches before cutting them down, without walking a huge one to the end.
    private const int Scan = 2000;

    /// <summary>
    /// The folders that complete <paramref name="text"/>: the children of a path ending in a separator, the siblings
    /// whose names start with its last part, or, for text that isn't under a folder yet, the drives and home folder
    /// that start with it.
    /// </summary>
    public static IReadOnlyList<FolderSuggestion> Complete(string text, int max = 50)
    {
        text = text.Trim().Trim('"');
        if (text.Length > MaxText || max <= 0) return [];
        try
        {
            var endsInSeparator = text.Length > 0 && (text[^1] == Path.DirectorySeparatorChar || text[^1] == Path.AltDirectorySeparatorChar);
            var dir = endsInSeparator ? text : Path.GetDirectoryName(text);
            if (dir is null || !Path.IsPathFullyQualified(dir)) return Roots(text, max);
            var prefix = endsInSeparator ? "" : Path.GetFileName(text);
            // A wildcard typed into the name would widen the match; a folder name can't hold one anyway.
            if (prefix.IndexOfAny(['*', '?']) >= 0) return [];

            var options = new EnumerationOptions
            {
                IgnoreInaccessible = true,
                RecurseSubdirectories = false,
                MatchCasing = MatchCasing.CaseInsensitive,
                MatchType = MatchType.Simple,
                // Hidden and system folders ($Recycle.Bin, AppData) only when the user starts typing one by name.
                AttributesToSkip = prefix.Length > 0 ? FileAttributes.None : FileAttributes.Hidden | FileAttributes.System,
            };
            return new DirectoryInfo(dir)
                .EnumerateDirectories(prefix + "*", options)
                .Take(Scan)
                .OrderBy(d => d.Name, StringComparer.OrdinalIgnoreCase)
                .Take(max)
                .Select(d => new FolderSuggestion(d.FullName, d.Name, IsRepo(d.FullName)))
                .ToList();
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or System.Security.SecurityException)
        {
            return [];
        }
    }

    /// <summary>Whether <paramref name="path"/> is a git checkout: a repo has a <c>.git</c> folder, a worktree a <c>.git</c> file.</summary>
    public static bool IsRepo(string path)
    {
        try
        {
            return Path.Exists(Path.Combine(path, ".git"));
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException)
        {
            return false;
        }
    }

    private static List<FolderSuggestion> Roots(string text, int max)
    {
        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        var roots = Directory.GetLogicalDrives().Concat(home.Length > 0 ? [home] : []);
        return roots
            .Where(r => r.StartsWith(text, StringComparison.OrdinalIgnoreCase))
            .Take(max)
            .Select(r => new FolderSuggestion(r, r, false))
            .ToList();
    }
}
