using System.Text.Json;
using System.Text.Json.Nodes;

namespace Ochre.Core.Claude;

/// <summary>A Claude session's transcript on disk: where it ran, the name it was given with <c>/rename</c>, when it
/// last changed and how big it is.</summary>
internal sealed record PastSession(string Id, string Cwd, string? Title, DateTimeOffset LastUpdated, long Size);

/// <summary>
/// Every session transcript under <c>~/.claude/projects</c>, newest first, the way Perch's history search lists them
/// (copied from Perch's <c>SessionHistory</c> and <c>TranscriptReader.ReadTitle</c>). The cwd comes from the first
/// lines and the title from the last 32 KB, where a <c>/rename</c> lands; both are cached per file and only the bytes
/// appended since are read again, so listing hundreds of transcripts stays cheap after the first time.
/// </summary>
internal static class SessionHistory
{
    private const int HeadLines = 8;
    private const long TailBytes = 32 * 1024;

    private static readonly Dictionary<string, (string Cwd, string? Title, DateTime Stamp, long Length)> Cache = new(ClaudePaths.PathComparer);
    private static readonly Lock CacheGate = new();

    /// <summary>The transcripts in <paramref name="projectsDir"/>, newest first. Blocking IO; never throws.</summary>
    public static IReadOnlyList<PastSession> List(string projectsDir)
    {
        List<string> files = [];
        try
        {
            if (!Directory.Exists(projectsDir)) return [];
            foreach (var dir in Directory.EnumerateDirectories(projectsDir))
            {
                try
                {
                    files.AddRange(Directory.EnumerateFiles(dir, "*.jsonl"));
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
                {
                    // A folder that can't be listed is left out; the rest still show.
                }
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            return [];
        }
        return files.AsParallel().Select(Read).OfType<PastSession>().OrderByDescending(p => p.LastUpdated).ToList();
    }

    /// <summary>One transcript, or null when its name isn't a session id or it can't be read.</summary>
    public static PastSession? Read(string path)
    {
        var id = Path.GetFileNameWithoutExtension(path);
        // Older Claude versions kept sidechain transcripts (agent-*.jsonl) beside the sessions.
        if (!ClaudeCli.IsSessionId(id)) return null;
        try
        {
            var info = new FileInfo(path);
            if (!info.Exists) return null;
            var (cwd, title) = Resolve(path, info.LastWriteTimeUtc, info.Length);
            return new PastSession(id, cwd, title, new DateTimeOffset(info.LastWriteTimeUtc, TimeSpan.Zero), info.Length);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            return null;
        }
    }

    private static (string Cwd, string? Title) Resolve(string path, DateTime stamp, long length)
    {
        (string Cwd, string? Title, DateTime Stamp, long Length) cached;
        bool have;
        lock (CacheGate) have = Cache.TryGetValue(path, out cached);
        if (have && cached.Stamp >= stamp) return (cached.Cwd, cached.Title);

        // Transcripts only grow, so a rename since the last look is in the new bytes; a shrink means it was replaced.
        if (have && length >= cached.Length)
        {
            var grown = LastTitle(TranscriptScan.ReadLinesFrom(path, cached.Length, dropPartialFirst: false)) ?? cached.Title;
            lock (CacheGate) Cache[path] = (cached.Cwd, grown, stamp, length);
            return (cached.Cwd, grown);
        }

        var cwd = "";
        foreach (var line in TranscriptScan.ReadLines(path).Take(HeadLines))
        {
            if (!line.Contains("\"cwd\"", StringComparison.Ordinal)) continue;
            try
            {
                if (TranscriptJson.AsString(JsonNode.Parse(line)?["cwd"]) is { Length: > 0 } c)
                {
                    cwd = c;
                    break;
                }
            }
            catch (JsonException)
            {
                // A partial or odd line; the next may carry it.
            }
        }
        var title = LastTitle(TranscriptScan.ReadLinesFrom(path, Math.Max(0, length - TailBytes)));
        lock (CacheGate) Cache[path] = (cwd, title, stamp, length);
        return (cwd, title);
    }

    private static string? LastTitle(IEnumerable<string> lines)
    {
        string? title = null;
        foreach (var line in lines)
            if (TranscriptTitles.FromLine(line) is { } t) title = t;
        return title;
    }
}
