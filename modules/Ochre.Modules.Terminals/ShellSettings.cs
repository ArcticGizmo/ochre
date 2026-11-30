using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Ochre.Core.Claude;
using Ochre.Core.Platform;

namespace Ochre.Modules.Terminals;

/// <summary>A shell the user added in Settings: a program started directly in the chosen folder.</summary>
public sealed record AddedShell(string Id, string Name, string Program, string Arguments);

/// <summary>
/// Which found shells the picker leaves out and which shells the user added, in <c>shells.json</c>. The file can be
/// edited by hand, so everything read back is checked as if it came from the window.
/// </summary>
public sealed partial class ShellSettings(string folder)
{
    public const int MaxName = 60;
    public const int MaxArguments = 1000;
    public const int MaxAdded = 30;

    private readonly Lock _gate = new();
    private string Path_ => Path.Combine(folder, "shells.json");

    [GeneratedRegex("^custom-[0-9a-f]{8}$")]
    public static partial Regex AddedId();

    public (IReadOnlySet<string> Hidden, IReadOnlyList<AddedShell> Added) Load()
    {
        lock (_gate) return Read();
    }

    public void SetHidden(string id, bool hidden)
    {
        lock (_gate)
        {
            var (h, added) = Read();
            var set = new HashSet<string>(h, StringComparer.Ordinal);
            if (hidden ? !set.Add(id) : !set.Remove(id)) return;
            Write(set, added);
        }
    }

    /// <summary>Adds a shell, or replaces the one with <paramref name="id"/>. Throws <see cref="ArgumentException"/> with the reason when it isn't valid.</summary>
    public AddedShell Save(string? id, string name, string program, string arguments)
    {
        var shell = Check(id ?? "custom-" + Guid.NewGuid().ToString("N")[..8], name, program, arguments);
        lock (_gate)
        {
            var (hidden, added) = Read();
            var list = added.ToList();
            var at = list.FindIndex(s => s.Id == shell.Id);
            if (id is not null && at < 0) throw new ArgumentException("that shell isn't in the list any more");
            if (at >= 0) list[at] = shell;
            else if (list.Count >= MaxAdded) throw new ArgumentException($"at most {MaxAdded} shells can be added");
            else list.Add(shell);
            Write(hidden, list);
        }
        return shell;
    }

    public void Remove(string id)
    {
        lock (_gate)
        {
            var (hidden, added) = Read();
            var list = added.Where(s => s.Id != id).ToList();
            if (list.Count == added.Count) return;
            Write(hidden.Where(h => h != id).ToHashSet(StringComparer.Ordinal), list);
        }
    }

    /// <summary>
    /// A shell as it may be kept: a short name, an absolute path to a program that exists, and one line of arguments.
    /// Only .exe and .com files, so nothing is started through another interpreter by its extension.
    /// </summary>
    public static AddedShell Check(string id, string name, string program, string arguments)
    {
        if (!AddedId().IsMatch(id)) throw new ArgumentException("not a shell id");
        var n = name.Trim();
        if (n.Length == 0 || n.Length > MaxName || n.Any(char.IsControl)) throw new ArgumentException($"a name is one line of at most {MaxName} characters");
        var p = program.Trim().Trim('"');
        if (p.Length == 0 || p.Length > 1024 || p.Any(char.IsControl) || !Path.IsPathFullyQualified(p)) throw new ArgumentException("the program is the full path to a .exe, like C:\\Program Files\\PowerShell\\7\\pwsh.exe");
        p = Path.GetFullPath(p);
        var ext = Path.GetExtension(p);
        if (!ext.Equals(".exe", StringComparison.OrdinalIgnoreCase) && !ext.Equals(".com", StringComparison.OrdinalIgnoreCase)) throw new ArgumentException("the program must be a .exe");
        if (!File.Exists(p)) throw new ArgumentException($"there's no program at {p}");
        var a = arguments.Trim();
        if (a.Length > MaxArguments || a.Any(char.IsControl)) throw new ArgumentException($"arguments are one line of at most {MaxArguments} characters");
        return new AddedShell(id, n, p, a);
    }

    public static ShellProfile Profile(AddedShell s) => new(s.Id, s.Name, s.Program, s.Arguments);

    private (IReadOnlySet<string> Hidden, IReadOnlyList<AddedShell> Added) Read()
    {
        var hidden = new HashSet<string>(StringComparer.Ordinal);
        var added = new List<AddedShell>();
        if (AtomicFile.TryRead(Path_, out var json) != AtomicFile.ReadResult.Ok) return (hidden, added);
        try
        {
            var root = JsonNode.Parse(json);
            if (root?["hidden"] is JsonArray h)
                foreach (var node in h)
                    if (TranscriptJson.AsString(node) is { Length: > 0 and <= 64 } id) hidden.Add(id);
            if (root?["added"] is JsonArray list)
                foreach (var node in list)
                {
                    string S(string key) => TranscriptJson.AsString(node?[key]) ?? "";
                    try
                    {
                        if (added.Count < MaxAdded && added.All(s => s.Id != S("id"))) added.Add(Check(S("id"), S("name"), S("program"), S("arguments")));
                    }
                    catch (ArgumentException)
                    {
                        // A hand-edited entry that no longer holds (a program uninstalled) is left out, not fatal.
                    }
                }
        }
        catch (JsonException)
        {
            // An unreadable file offers the found shells only; the next change writes a good one.
        }
        return (hidden, added);
    }

    private void Write(IEnumerable<string> hidden, IEnumerable<AddedShell> added)
    {
        var root = new JsonObject
        {
            ["hidden"] = new JsonArray(hidden.Order(StringComparer.Ordinal).Select(h => (JsonNode)h).ToArray()),
            ["added"] = new JsonArray(added.Select(s => (JsonNode)new JsonObject { ["id"] = s.Id, ["name"] = s.Name, ["program"] = s.Program, ["arguments"] = s.Arguments }).ToArray()),
        };
        AtomicFile.Write(Path_, root.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
    }
}
