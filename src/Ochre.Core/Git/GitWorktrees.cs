namespace Ochre.Core.Git;

/// <summary>One linked worktree of a repository: its folder and the branch checked out there (null when detached).</summary>
internal sealed record GitWorktree(string Path, string? Branch);

/// <summary>
/// A repository's working trees as git records them. <see cref="Root"/> is where git commands for the repo run: the
/// main working tree, or for a bare repo the folder holding it (the "<c>.bare</c> + worktrees" layout, whose root has
/// a <c>.git</c> file pointing at <c>./.bare</c>). <see cref="MainBranch"/> is the main working tree's branch (null
/// when bare or detached). <see cref="Linked"/> are the other worktrees that still exist on disk.
/// </summary>
internal sealed record GitWorktreeSet(string Root, bool Bare, string? MainBranch, IReadOnlyList<GitWorktree> Linked)
{
    /// <summary>The worktree (main or linked) with <paramref name="branch"/> checked out, or null.</summary>
    public string? PathOfBranch(string branch)
    {
        if (string.IsNullOrEmpty(branch)) return null;
        if (!Bare && MainBranch == branch) return Root;
        return Linked.FirstOrDefault(w => w.Branch == branch)?.Path;
    }
}

/// <summary>
/// Reads a repository's worktrees straight from its shared git directory (the same records <c>git worktree list</c>
/// prints) with no git process: <c>&lt;common&gt;/worktrees/&lt;name&gt;/gitdir</c> names each linked worktree's
/// <c>.git</c> file, and each has its own <c>HEAD</c>. A worktree whose folder is gone (prunable) is left out.
///
/// <para>Blocking file IO; call it off the UI thread. Never throws: an unreadable repo is null.</para>
/// </summary>
internal static class GitWorktreeScanner
{
    /// <summary>The worktree set of the repository <paramref name="checkoutRoot"/> belongs to (main or linked
    /// worktree, or a bare layout's root), or null when it isn't one.</summary>
    public static GitWorktreeSet? Read(string checkoutRoot)
    {
        try
        {
            if (CommonDir(checkoutRoot) is not { } common) return null;
            var bare = IsBare(common);
            // Where git commands for the repo run: the main working tree (the folder above .git); for a bare repo,
            // the folder whose ".git" file points at it (the ".bare" layout), else the bare repo itself.
            var parent = Directory.GetParent(common)?.FullName;
            var root = !bare ? parent ?? checkoutRoot
                : parent is not null && File.Exists(Path.Combine(parent, ".git")) ? parent
                : common;
            // A submodule's ".git" file also points into another repo's .git (modules/<name>), whose parent isn't a
            // working tree of it. Only accept a root whose own .git leads back to the same shared dir.
            if (root != common && !SamePath(CommonDir(root), common)) root = checkoutRoot;
            var mainBranch = bare ? null : BranchOfHead(Path.Combine(common, "HEAD"));

            var linked = new List<GitWorktree>();
            var dir = Path.Combine(common, "worktrees");
            if (Directory.Exists(dir))
            {
                foreach (var wt in Directory.EnumerateDirectories(dir).OrderBy(d => d, StringComparer.OrdinalIgnoreCase))
                {
                    var gitdirFile = Path.Combine(wt, "gitdir");
                    if (!File.Exists(gitdirFile)) continue;
                    var dotGit = File.ReadAllText(gitdirFile).Trim();
                    if (dotGit.Length == 0) continue;
                    dotGit = Path.GetFullPath(Path.Combine(wt, dotGit));
                    var path = Path.GetDirectoryName(dotGit);
                    // Prunable: its folder is gone.
                    if (path is null || !File.Exists(dotGit)) continue;
                    linked.Add(new GitWorktree(path, BranchOfHead(Path.Combine(wt, "HEAD"))));
                }
            }
            return new GitWorktreeSet(root, bare, mainBranch, linked);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            return null;
        }
    }

    /// <summary>The repo's shared git directory: <c>.git</c> itself, or for a <c>.git</c> file the gitdir it names,
    /// followed through <c>commondir</c> for a linked worktree. Null when <paramref name="root"/> has no <c>.git</c>.</summary>
    internal static string? CommonDir(string root)
    {
        var git = Path.Combine(root, ".git");
        if (Directory.Exists(git)) return Path.GetFullPath(git);
        if (!File.Exists(git)) return null;
        var line = File.ReadLines(git).FirstOrDefault(l => l.StartsWith("gitdir:", StringComparison.OrdinalIgnoreCase));
        if (line is null) return null;
        var gitDir = Path.GetFullPath(Path.Combine(root, line["gitdir:".Length..].Trim()));
        var common = Path.Combine(gitDir, "commondir");
        if (File.Exists(common) && File.ReadAllText(common).Trim() is { Length: > 0 } rel)
            gitDir = Path.GetFullPath(Path.Combine(gitDir, rel));
        return Path.TrimEndingDirectorySeparator(gitDir);
    }

    /// <summary>The branch checked out in the working tree that holds <paramref name="folder"/>, from its own HEAD (a
    /// linked worktree's, not the main one's). Null outside a repo, when detached, or on any read failure.</summary>
    public static string? BranchAt(string folder)
    {
        try
        {
            for (var dir = new DirectoryInfo(folder); dir is not null; dir = dir.Parent)
            {
                var git = Path.Combine(dir.FullName, ".git");
                if (Directory.Exists(git)) return BranchOfHead(Path.Combine(git, "HEAD"));
                if (!File.Exists(git)) continue;
                var line = File.ReadLines(git).FirstOrDefault(l => l.StartsWith("gitdir:", StringComparison.OrdinalIgnoreCase));
                return line is null ? null : BranchOfHead(Path.Combine(Path.GetFullPath(Path.Combine(dir.FullName, line["gitdir:".Length..].Trim())), "HEAD"));
            }
            return null;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException or System.Security.SecurityException)
        {
            return null;
        }
    }

    /// <summary>The repo's default branch: what <c>origin/HEAD</c> points at, else the main working tree's branch.
    /// Null when neither can be read.</summary>
    public static string? DefaultBranch(string repo)
    {
        try
        {
            if (CommonDir(repo) is not { } common) return null;
            var originHead = Path.Combine(common, "refs", "remotes", "origin", "HEAD");
            if (File.Exists(originHead))
            {
                var line = File.ReadLines(originHead).FirstOrDefault()?.Trim() ?? "";
                const string prefix = "ref: refs/remotes/origin/";
                if (line.StartsWith(prefix, StringComparison.Ordinal) && line.Length > prefix.Length) return line[prefix.Length..];
            }
            return IsBare(common) ? null : BranchOfHead(Path.Combine(common, "HEAD"));
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            return null;
        }
    }

    /// <summary>The commit at the tip of local branch <paramref name="name"/> in <paramref name="repo"/>, from its
    /// loose ref or <c>packed-refs</c>. Null when the branch doesn't exist, the name isn't a valid branch name, or
    /// nothing can be read.</summary>
    public static string? BranchTip(string repo, string name)
    {
        if (!IsValidBranchName(name)) return null;
        try
        {
            if (CommonDir(repo) is not { } common) return null;
            var loose = Path.Combine([common, "refs", "heads", .. name.Split('/')]);
            if (File.Exists(loose) && File.ReadLines(loose).FirstOrDefault()?.Trim() is { Length: >= 40 } sha && IsSha(sha)) return sha;
            var packed = Path.Combine(common, "packed-refs");
            if (!File.Exists(packed)) return null;
            var full = "refs/heads/" + name;
            foreach (var line in File.ReadLines(packed))
            {
                var space = line.IndexOf(' ');
                if (space >= 40 && line.AsSpan(space + 1).SequenceEqual(full) && IsSha(line[..space])) return line[..space];
            }
            return null;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            return null;
        }
    }

    /// <summary>
    /// A branch name git would accept (<c>git check-ref-format --branch</c>, on the strict side). The name becomes part
    /// of a path under <c>refs/heads</c>, so anything that could step out of it, or that Windows would read differently,
    /// is refused.
    /// </summary>
    public static bool IsValidBranchName(string? name)
    {
        if (string.IsNullOrEmpty(name) || name.Length > 255 || name == "@" || name.Contains("..", StringComparison.Ordinal) || name.Contains("@{", StringComparison.Ordinal)) return false;
        if (name[0] == '-' || name.EndsWith('.') || name.EndsWith('/')) return false;
        foreach (var c in name)
            if (char.IsControl(c) || c is ' ' or '~' or '^' or ':' or '?' or '*' or '[' or '\\' or '"' or '<' or '>' or '|') return false;
        foreach (var segment in name.Split('/'))
            if (segment.Length == 0 || segment[0] == '.' || segment.EndsWith(".lock", StringComparison.OrdinalIgnoreCase)) return false;
        return true;
    }

    /// <summary>The repo's local branches and their tips, from loose refs and <c>packed-refs</c> (a loose ref wins).
    /// Names that aren't valid branch names are skipped. Empty on any failure.</summary>
    public static IReadOnlyList<(string Name, string Tip)> LocalBranches(string repo)
    {
        var found = new Dictionary<string, string>(StringComparer.Ordinal);
        try
        {
            if (CommonDir(repo) is not { } common) return [];
            var packed = Path.Combine(common, "packed-refs");
            if (File.Exists(packed))
                foreach (var line in File.ReadLines(packed))
                {
                    var space = line.IndexOf(' ');
                    if (space < 40 || !IsSha(line[..space])) continue;
                    var reference = line[(space + 1)..].Trim();
                    if (!reference.StartsWith("refs/heads/", StringComparison.Ordinal)) continue;
                    var name = reference["refs/heads/".Length..];
                    if (IsValidBranchName(name)) found[name] = line[..space];
                }
            var heads = Path.Combine(common, "refs", "heads");
            if (Directory.Exists(heads))
                foreach (var file in Directory.EnumerateFiles(heads, "*", new EnumerationOptions { RecurseSubdirectories = true, AttributesToSkip = FileAttributes.ReparsePoint }))
                {
                    var name = Path.GetRelativePath(heads, file).Replace(Path.DirectorySeparatorChar, '/');
                    if (IsValidBranchName(name) && File.ReadLines(file).FirstOrDefault()?.Trim() is { } sha && IsSha(sha)) found[name] = sha;
                }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            return [];
        }
        return found.Select(kv => (kv.Key, kv.Value)).OrderBy(b => b.Item1, StringComparer.Ordinal).ToList();
    }

    /// <summary>
    /// Where branch <paramref name="oldName"/> went when the repo no longer has it. First, a reflog line saying so:
    /// <c>git branch -m</c> writes "Branch: renamed refs/heads/old to refs/heads/new" and moves the log with the branch,
    /// so later renames still carry the line. Failing that, the one branch (never the default) that has been at
    /// <paramref name="seen"/>; several such branches is no answer, since branches made from the same commit all match.
    /// </summary>
    public static IReadOnlyList<string> RenamedTo(string repo, string oldName, string? seen)
    {
        if (!IsValidBranchName(oldName)) return [];
        try
        {
            if (CommonDir(repo) is not { } common) return [];
            var marker = $"renamed refs/heads/{oldName} to refs/heads/";
            foreach (var (name, _) in LocalBranches(repo))
            {
                var log = Path.Combine([common, "logs", "refs", "heads", .. name.Split('/')]);
                if (File.Exists(log) && File.ReadLines(log).Any(l => l.Contains(marker, StringComparison.Ordinal))) return [name];
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            return [];
        }
        if (seen is null) return [];
        var defaultBranch = DefaultBranch(repo);
        var held = BranchesThatHeld(repo, seen).Where(b => b != defaultBranch).ToList();
        return held.Count == 1 ? held : [];
    }

    /// <summary>The local branches that are, or have been, at <paramref name="sha"/>: their tip is it, or their reflog names it.</summary>
    public static IReadOnlyList<string> BranchesThatHeld(string repo, string sha)
    {
        if (!IsSha(sha)) return [];
        var hits = new List<string>();
        try
        {
            if (CommonDir(repo) is not { } common) return [];
            foreach (var (name, tip) in LocalBranches(repo))
            {
                if (tip.Equals(sha, StringComparison.OrdinalIgnoreCase))
                {
                    hits.Add(name);
                    continue;
                }
                var log = Path.Combine([common, "logs", "refs", "heads", .. name.Split('/')]);
                if (File.Exists(log) && File.ReadLines(log).Any(l => l.Contains(sha, StringComparison.OrdinalIgnoreCase))) hits.Add(name);
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            return [];
        }
        return hits;
    }

    private static bool IsSha(string s) => s.Length is 40 or 64 && s.All(char.IsAsciiHexDigit);

    // "ref: refs/heads/<branch>" is the branch; detached (a bare sha) or unreadable is null.
    internal static string? BranchOfHead(string headFile)
    {
        if (!File.Exists(headFile)) return null;
        var line = File.ReadLines(headFile).FirstOrDefault()?.Trim() ?? "";
        const string prefix = "ref: refs/heads/";
        return line.StartsWith(prefix, StringComparison.Ordinal) ? line[prefix.Length..] : null;
    }

    private static bool SamePath(string? a, string b) =>
        a is not null && string.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(a)),
            Path.TrimEndingDirectorySeparator(Path.GetFullPath(b)),
            OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal);

    // core.bare = true in the shared config.
    private static bool IsBare(string common)
    {
        var config = Path.Combine(common, "config");
        return File.Exists(config) && GitCheckoutScanner.ConfigValue(File.ReadAllText(config), "core", "bare") is { } v
            && v.Equals("true", StringComparison.OrdinalIgnoreCase);
    }
}
