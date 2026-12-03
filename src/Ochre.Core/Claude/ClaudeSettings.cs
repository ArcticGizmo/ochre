using System.Text.Json;
using System.Text.Json.Nodes;

namespace Ochre.Core.Claude;

/// <summary>
/// Claude Code's settings files for a folder, highest precedence first: managed, the project's local, the project's,
/// then the user's (code.claude.com/docs/en/settings, "Settings precedence"). Read-only and best-effort: an unreadable
/// or half-written file counts as absent; nothing here throws.
/// </summary>
public static class ClaudeSettings
{
    /// <summary>One settings file that exists and parses.</summary>
    /// <param name="Name">How a tooltip names it ("your settings").</param>
    /// <param name="User">The user's own file, where some keys mean less (see <see cref="ClaudeEffort"/>).</param>
    public sealed record Scope(JsonObject Settings, string Name, bool User);

    /// <summary>Where an administrator's settings live on this OS.</summary>
    public static string ManagedSettingsFile =>
        OperatingSystem.IsWindows() ? @"C:\Program Files\ClaudeCode\managed-settings.json"
        : OperatingSystem.IsMacOS() ? "/Library/Application Support/ClaudeCode/managed-settings.json"
        : "/etc/claude-code/managed-settings.json";

    public static IEnumerable<Scope> For(string cwd, string? claudeDir = null, string? managedFile = null)
    {
        claudeDir ??= ClaudePaths.ClaudeDir;
        managedFile ??= ManagedSettingsFile;
        var files = new (string File, string Name, bool User)[]
        {
            (managedFile, "managed settings", false),
            (Path.Combine(cwd, ".claude", "settings.local.json"), "the project's local settings", false),
            (Path.Combine(cwd, ".claude", "settings.json"), "the project's settings", false),
            (Path.Combine(claudeDir, "settings.json"), "your settings", true),
        };
        foreach (var (file, name, user) in files)
            if (Read(file) is JsonObject settings) yield return new Scope(settings, name, user);
    }

    private static readonly string[] Modes = ["default", "acceptEdits", "plan", "auto", "bypassPermissions", "dontAsk"];

    /// <summary>The mode Claude starts a session in when none is passed: <c>permissions.defaultMode</c> from the
    /// highest scope that sets one, else "default".</summary>
    public static string DefaultPermissionMode(string cwd, string? claudeDir = null, string? managedFile = null)
    {
        foreach (var scope in For(cwd, claudeDir, managedFile))
            if ((scope.Settings["permissions"] as JsonObject)?["defaultMode"] is JsonValue v && v.TryGetValue<string>(out var mode) && Array.IndexOf(Modes, mode) >= 0)
                return mode;
        return "default";
    }

    // Headers are rebuilt on every flush, so each file is read at most every couple of seconds.
    private static readonly Dictionary<string, (DateTime At, JsonNode? Node)> Cache = new(ClaudePaths.PathComparer);
    private static readonly Lock CacheGate = new();
    private static readonly TimeSpan Fresh = TimeSpan.FromSeconds(2);

    private static JsonNode? Read(string file)
    {
        var now = DateTime.UtcNow;
        lock (CacheGate)
            if (Cache.TryGetValue(file, out var hit) && now - hit.At < Fresh) return hit.Node;

        JsonNode? node = null;
        try
        {
            if (File.Exists(file))
            {
                using var stream = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
                node = JsonNode.Parse(stream, documentOptions: new JsonDocumentOptions { CommentHandling = JsonCommentHandling.Skip, AllowTrailingCommas = true });
            }
        }
        catch { /* unreadable or mid-write: absent until the next read */ }

        lock (CacheGate) Cache[file] = (now, node);
        return node;
    }
}
