using System.Text.Json;
using System.Text.Json.Nodes;

namespace Ochre.Core.Claude;

/// <summary>The effort level a session runs at, and what set it.</summary>
/// <param name="Level">low, medium, high, xhigh or max; empty when the model takes no effort level or isn't known yet.</param>
/// <param name="From">What decided it, worded for a tooltip.</param>
public sealed record EffortInUse(string Level, string From);

/// <summary>
/// Works out the effort level a session runs at the way Claude Code does, because no stream-json message reports it and
/// "auto" tells the user nothing. Order, first match wins: <c>CLAUDE_CODE_EFFORT_LEVEL</c>, the level picked for the
/// session (<c>--effort</c> or <c>/effort</c>), the settings files (managed, local, project, user; in each, a level saved
/// for the model beats <c>effortLevel</c>), then the model's default. Source: code.claude.com/docs/en/model-config
/// ("Adjust effort level") as of Claude Code 2.1.334. Best-effort: an unreadable file counts as unset; never throws.
/// </summary>
public static class ClaudeEffort
{
    private static readonly string[] Levels = ["low", "medium", "high", "xhigh", "max"];

    /// <summary>The level in use for <paramref name="model"/> in <paramref name="cwd"/>. A null <paramref name="picked"/>
    /// gives the level Claude falls back to without one.</summary>
    public static EffortInUse Resolve(string? picked, string? model, string cwd, string? envLevel = null, string? claudeDir = null, string? managedFile = null)
    {
        envLevel ??= Environment.GetEnvironmentVariable("CLAUDE_CODE_EFFORT_LEVEL");
        claudeDir ??= ClaudePaths.ClaudeDir;
        managedFile ??= ManagedSettingsFile;
        model = string.IsNullOrWhiteSpace(model) ? null : model.Trim();

        if (!string.IsNullOrWhiteSpace(envLevel))
        {
            var env = envLevel.Trim().ToLowerInvariant();
            if (IsLevel(env)) return new EffortInUse(Fit(env, model), "the CLAUDE_CODE_EFFORT_LEVEL variable");
            if (env is "auto" or "unset") return new EffortInUse("", "CLAUDE_CODE_EFFORT_LEVEL=auto, so no level is sent and the API's default applies");
        }

        if (IsLevel(picked)) return new EffortInUse(Fit(picked!, model), "picked for this agent");

        var scopes = new (string File, string Name, bool User)[]
        {
            (managedFile, "managed settings", false),
            (Path.Combine(cwd, ".claude", "settings.local.json"), "the project's local settings", false),
            (Path.Combine(cwd, ".claude", "settings.json"), "the project's settings", false),
            (Path.Combine(claudeDir, "settings.json"), "your settings", true),
        };
        foreach (var (file, name, user) in scopes)
        {
            if (Read(file) is not JsonObject settings) continue;
            if (model is not null && SavedForModel(settings, model) is { } saved) return new EffortInUse(Fit(saved, model), $"saved for this model in {name}");
            // In user settings the plain key is a legacy one that the newest models ignore until a level is saved for them.
            if (Str(settings["effortLevel"]) is { } plain && IsLevel(plain) && !(user && IgnoresLegacyKey(model)))
                return new EffortInUse(Fit(plain, model), $"effortLevel in {name}");
        }

        return model is null
            ? new EffortInUse("", "the model's default, once Claude says which model it runs")
            : DefaultFor(model) is { } level
                ? new EffortInUse(level, "the model's default")
                : new EffortInUse("", "this model takes no effort level");
    }

    /// <summary>Where an administrator's settings live on this OS.</summary>
    public static string ManagedSettingsFile =>
        OperatingSystem.IsWindows() ? @"C:\Program Files\ClaudeCode\managed-settings.json"
        : OperatingSystem.IsMacOS() ? "/Library/Application Support/ClaudeCode/managed-settings.json"
        : "/etc/claude-code/managed-settings.json";

    public static bool IsLevel(string? s) => s is not null && Array.IndexOf(Levels, s) >= 0;

    // A model id may carry a date or a context size after its name.
    private static bool Is(string model, string stem) =>
        model.Equals(stem, StringComparison.OrdinalIgnoreCase)
        || model.StartsWith(stem + "-20", StringComparison.OrdinalIgnoreCase)
        || model.StartsWith(stem + "[", StringComparison.OrdinalIgnoreCase);

    private static bool IsNewest(string model) =>
        model.StartsWith("claude-fable-", StringComparison.OrdinalIgnoreCase)
        || Is(model, "claude-opus-5-5") || Is(model, "claude-sonnet-5-5") || Is(model, "claude-haiku-5-5");

    private static bool IgnoresLegacyKey(string? model) => model is not null && IsNewest(model);

    private static string? DefaultFor(string model)
    {
        if (IsNewest(model)) return "medium";
        if (Is(model, "claude-opus-4-7")) return "xhigh";
        string[] high = ["claude-opus-5", "claude-sonnet-5", "claude-opus-4-8", "claude-opus-4-6", "claude-sonnet-4-6"];
        return high.Any(s => Is(model, s)) ? "high" : null;
    }

    // A level a model doesn't take runs as the highest one below it that it does.
    private static string Fit(string level, string? model) =>
        level == "xhigh" && model is not null && (Is(model, "claude-opus-4-6") || Is(model, "claude-sonnet-4-6")) ? "high" : level;

    private static string? SavedForModel(JsonObject settings, string model)
    {
        if (settings["modelSettings"] is not JsonObject perModel) return null;
        foreach (var (key, value) in perModel)
            if (Is(model, key) && Str(value?["effortLevel"]) is { } level && IsLevel(level)) return level;
        return null;
    }

    private static string? Str(JsonNode? node) =>
        node is JsonValue v && v.TryGetValue<string>(out var s) ? s.Trim().ToLowerInvariant() : null;

    // The header is rebuilt on every flush, so each file is read at most every couple of seconds.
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
        catch { /* unreadable or mid-write: unset until the next read */ }

        lock (CacheGate) Cache[file] = (now, node);
        return node;
    }
}
