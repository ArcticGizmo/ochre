using System.Text.Json;
using System.Text.Json.Nodes;

namespace Ochre.Core.Claude;

/// <summary>
/// The name Claude Code keeps for a session: <c>/rename</c> appends a <c>custom-title</c> record to the transcript and
/// the last one wins. Perch names sessions the same way, so both apps agree on what a session is called. The
/// generated <c>ai-title</c> is ignored, as Perch ignores it.
/// </summary>
public static class TranscriptTitles
{
    /// <summary>The title in this one transcript line, if it's a <c>custom-title</c> record.</summary>
    public static string? FromLine(string line)
    {
        if (!line.Contains("\"custom-title\"", StringComparison.Ordinal)) return null;
        try
        {
            var node = JsonNode.Parse(line);
            if (TranscriptJson.AsString(node?["type"]) != "custom-title") return null;
            return TranscriptJson.AsString(node?["customTitle"]) is { } t && t.Trim().Length > 0 ? t.Trim() : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    /// <summary>The last title in a transcript, read with shared access; null when it has none or can't be read.</summary>
    public static string? Last(string path)
    {
        string? title = null;
        try
        {
            foreach (var line in TranscriptScan.ReadLines(path))
                if (FromLine(line) is { } t) title = t;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // A transcript that can't be read just has no title yet; the next look tries again.
        }
        return title;
    }
}
