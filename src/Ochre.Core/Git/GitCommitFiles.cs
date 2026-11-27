namespace Ochre.Core.Git;

/// <param name="Path">Relative to the repo root, forward slashes.</param>
/// <param name="OrigPath">A rename's or copy's old path; null otherwise.</param>
/// <param name="Letter">M, A, D, R, C or T.</param>
/// <param name="Added">Lines added; null for a binary file.</param>
internal sealed record GitCommitFile(string Path, string? OrigPath, string Letter, int? Added, int? Removed, bool Binary);

/// <param name="Parent">The commit compared against (a merge's first parent); null for a root commit.</param>
internal sealed record GitCommitFileList(string? Parent, IReadOnlyList<GitCommitFile> Files, bool Truncated);

/// <summary>
/// The files a commit changed against its first parent, with line counts, for the Git view's commit details (M6). The
/// caller has checked the hash is one the graph showed; <c>show</c> runs with external diff and textconv off
/// (<see cref="GitRunner"/>).
/// </summary>
internal static class GitCommitFiles
{
    private const int TimeoutMs = 8000;
    public const int MaxFiles = 2000;

    /// <summary>The commit's changed files, or null when git couldn't read it.</summary>
    public static GitCommitFileList? Read(string root, string hash)
    {
        var parents = GitRunner.Run(root, TimeoutMs, "--no-optional-locks", "rev-list", "--parents", "-n", "1", hash);
        if (parents.Exit != 0) return null;
        var ids = parents.Stdout.Split([' ', '\n', '\r'], StringSplitOptions.RemoveEmptyEntries);
        var parent = ids.Length > 1 ? ids[1] : null;

        var names = GitRunner.Run(root, TimeoutMs, "--no-optional-locks", "show", "--format=", "--name-status", "-z", "-M", "--diff-merges=first-parent", hash);
        if (names.Exit != 0) return null;
        var counts = GitRunner.Run(root, TimeoutMs, "--no-optional-locks", "show", "--format=", "--numstat", "-z", "-M", "--diff-merges=first-parent", hash);
        var stats = counts.Exit == 0 ? ParseNumstatZ(counts.Stdout) : [];

        var files = ParseNameStatusZ(names.Stdout);
        var truncated = files.Count > MaxFiles;
        var list = files.Take(MaxFiles)
            .Select(f => stats.TryGetValue(f.Path, out var s) ? f with { Added = s.Added, Removed = s.Removed, Binary = s.Binary } : f)
            .ToList();
        return new GitCommitFileList(parent, list, truncated);
    }

    /// <summary>Parses <c>--name-status -z</c>: <c>M\0path\0</c>, or <c>R086\0old\0new\0</c> for a rename or copy.</summary>
    internal static List<GitCommitFile> ParseNameStatusZ(string output)
    {
        var list = new List<GitCommitFile>();
        var f = output.Split('\0');
        for (var i = 0; i < f.Length; i++)
        {
            var status = f[i].Trim('\n', '\r');
            if (status.Length == 0) continue;
            var letter = status[..1];
            if (letter is "R" or "C")
            {
                if (i + 2 >= f.Length) break;
                list.Add(new GitCommitFile(f[i + 2], f[i + 1], letter, null, null, false));
                i += 2;
            }
            else
            {
                if (i + 1 >= f.Length) break;
                list.Add(new GitCommitFile(f[i + 1], null, letter is "A" or "D" or "T" ? letter : "M", null, null, false));
                i += 1;
            }
        }
        return list;
    }

    /// <summary>
    /// Parses <c>--numstat -z</c>: <c>added\tremoved\tpath\0</c>, or <c>added\tremoved\t\0old\0new\0</c> for a rename;
    /// <c>-\t-</c> for binary. Keyed by the (new) path.
    /// </summary>
    internal static Dictionary<string, (int? Added, int? Removed, bool Binary)> ParseNumstatZ(string output)
    {
        var map = new Dictionary<string, (int?, int?, bool)>(StringComparer.Ordinal);
        var f = output.Split('\0');
        for (var i = 0; i < f.Length; i++)
        {
            var record = f[i].TrimStart('\n', '\r');
            var parts = record.Split('\t', 3);
            if (parts.Length < 3) continue;
            var path = parts[2];
            if (path.Length == 0)
            {
                if (i + 2 >= f.Length) break;
                path = f[i + 2];
                i += 2;
            }
            var binary = parts[0] == "-" && parts[1] == "-";
            map[path] = binary ? (null, null, true) : (int.TryParse(parts[0], out var a) ? a : null, int.TryParse(parts[1], out var d) ? d : null, false);
        }
        return map;
    }
}
