using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using YamlDotNet.Core;
using YamlDotNet.RepresentationModel;

namespace Ochre.Core.Tasks;

/// <summary>
/// One task file: YAML frontmatter plus a markdown body of sections, the plan and the log among them (docs/task-model.md, ADR 0016).
/// Edits are surgical so hand-written content survives: body changes touch only the lines they mean to, and the
/// frontmatter is re-emitted only when a field changes (which drops YAML comments in it, the one known loss).
/// </summary>
public sealed partial class TaskDocument
{
    private const string TimestampFormat = "yyyy-MM-ddTHH:mm:ssZ";

    private readonly YamlMappingNode _front;
    private readonly List<string> _body;
    private readonly string _newline;
    private string _rawFront;
    private bool _frontDirty;

    private TaskDocument(YamlMappingNode front, string rawFront, List<string> body, string newline)
    {
        _front = front;
        _rawFront = rawFront;
        _body = body;
        _newline = newline;
    }

    public static TaskDocument Parse(string text)
    {
        var newline = text.Contains("\r\n", StringComparison.Ordinal) ? "\r\n" : "\n";
        if (text.Length > 0 && text[0] == '﻿') text = text[1..];
        var lines = text.Split('\n').Select(l => l.TrimEnd('\r')).ToList();
        if (lines.Count == 0 || lines[0].TrimEnd() != "---") throw new TaskFormatException("missing frontmatter");

        var close = lines.FindIndex(1, l => l.TrimEnd() == "---");
        if (close < 0) throw new TaskFormatException("unterminated frontmatter");

        var rawFront = string.Join(newline, lines.Skip(1).Take(close - 1));
        YamlMappingNode front;
        try
        {
            var stream = new YamlStream();
            // The trailing newline matters: without it a literal block (note: |) at the end loses its final line
            // break and re-emits as |-.
            stream.Load(new StringReader(rawFront + "\n"));
            front = stream.Documents.Count == 0
                ? new YamlMappingNode()
                : stream.Documents[0].RootNode as YamlMappingNode ?? throw new TaskFormatException("frontmatter is not a mapping");
        }
        catch (YamlException ex)
        {
            throw new TaskFormatException($"invalid frontmatter: {ex.Message}");
        }

        return new TaskDocument(front, rawFront, lines.Skip(close + 1).ToList(), newline);
    }

    public static TaskDocument CreateNew(string id, string title, DateTimeOffset now)
    {
        var doc = new TaskDocument(new YamlMappingNode(), "", ["", "# Description {#description}", "", "# Plan {#plan}", "", "# Log {#log}", ""], "\n");
        // Each section is a heading followed by one blank line until content arrives.
        doc.Id = id;
        doc.Title = title;
        doc.State = TaskState.Backlog;
        doc.SetTimestamp("created", now);
        doc.Updated = now;
        return doc;
    }

    public string Serialize()
    {
        if (_frontDirty)
        {
            _rawFront = EmitFront();
            _frontDirty = false;
        }
        var sb = new StringBuilder();
        sb.Append("---").Append(_newline);
        if (_rawFront.Length > 0) sb.Append(_rawFront).Append(_newline);
        sb.Append("---").Append(_newline);
        sb.Append(string.Join(_newline, _body));
        return sb.ToString();
    }

    private string EmitFront()
    {
        var writer = new StringWriter { NewLine = _newline };
        var settings = new EmitterSettings().WithIndentedSequences().WithBestWidth(int.MaxValue).WithNewLine(_newline);
        new YamlStream(new YamlDocument(_front)).Save(new Emitter(writer, settings), assignAnchors: false);
        // YamlStream writes a document end marker; frontmatter has its own delimiters.
        var text = writer.ToString().TrimEnd();
        if (text.EndsWith("...", StringComparison.Ordinal)) text = text[..^3].TrimEnd();
        return text == "{}" ? "" : text;
    }

    // ---- frontmatter fields -------------------------------------------------------------------------------------

    public string Id
    {
        get => GetString("id") ?? "";
        set => SetString("id", value);
    }

    public string Title
    {
        get => GetString("title") ?? "";
        set => SetString("title", SingleLine(value));
    }

    public TaskState State
    {
        get => Enum.TryParse<TaskState>(GetString("state"), ignoreCase: true, out var s) ? s : TaskState.Backlog;
        set => SetString("state", value.ToString().ToLowerInvariant());
    }

    public DateTimeOffset? Created => GetTimestamp("created");

    public DateTimeOffset? Updated
    {
        get => GetTimestamp("updated");
        set
        {
            if (value is { } v) SetTimestamp("updated", v);
        }
    }

    public int? Order
    {
        get => int.TryParse(GetString("order"), NumberStyles.Integer, CultureInfo.InvariantCulture, out var o) ? o : null;
        set
        {
            if (value is { } v) SetString("order", v.ToString(CultureInfo.InvariantCulture));
            else Remove("order");
        }
    }

    public IReadOnlyList<string> Repos =>
        _front.Children.TryGetValue(new YamlScalarNode("repos"), out var node) && node is YamlSequenceNode seq
            ? seq.Children.OfType<YamlScalarNode>().Select(s => s.Value ?? "").Where(s => s.Length > 0).ToList()
            : [];

    public void SetRepos(IEnumerable<string> repos)
    {
        var seq = new YamlSequenceNode(repos.Select(r => (YamlNode)new YamlScalarNode(SingleLine(r))));
        if (seq.Children.Count == 0) Remove("repos");
        else Set("repos", seq);
    }

    public IReadOnlyList<TaskLink> Links => Mappings("links")
        .Select(m => new TaskLink(Scalar(m, "id") ?? "", Scalar(m, "kind") ?? "", Scalar(m, "ref") ?? "", Scalar(m, "title"), Scalar(m, "summary")))
        .ToList();

    // Files from before ADR 0023 name an agent by its role; that's read as its name.
    public IReadOnlyList<TaskSessionRef> Sessions => Mappings("sessions")
        .Select(m => new TaskSessionRef(Scalar(m, "id") ?? "", Scalar(m, "cwd") ?? "", Scalar(m, "configDir"), Scalar(m, "binding") ?? "launched", Scalar(m, "name") ?? Scalar(m, "role")))
        .ToList();

    public void AddSession(TaskSessionRef session)
    {
        var map = new YamlMappingNode { { "id", session.Id }, { "cwd", session.Cwd } };
        if (session.ConfigDir is { } dir) map.Add("configDir", dir);
        map.Add("binding", session.Binding);
        if (session.Name is { } name) map.Add("name", name);
        SequenceFor("sessions").Add(map);
        _frontDirty = true;
    }

    /// <summary>Names (or, with null, unnames) one of the task's agents. False when it isn't on the task or is already so.</summary>
    public bool SetSessionName(string id, string? name)
    {
        if (!_front.Children.TryGetValue(new YamlScalarNode("sessions"), out var node) || node is not YamlSequenceNode seq) return false;
        if (seq.Children.OfType<YamlMappingNode>().FirstOrDefault(m => Scalar(m, "id") == id) is not { } match) return false;
        if ((Scalar(match, "name") ?? Scalar(match, "role")) == name) return false;
        match.Children.Remove(new YamlScalarNode("role"));
        match.Children.Remove(new YamlScalarNode("name"));
        if (name is not null) match.Add("name", name);
        _frontDirty = true;
        return true;
    }

    /// <summary>Changes how one of the task's sessions is bound (an outside one Ochre took over becomes
    /// <c>launched</c>). False when it isn't on the task or already is.</summary>
    public bool SetSessionBinding(string id, string binding)
    {
        if (!_front.Children.TryGetValue(new YamlScalarNode("sessions"), out var node) || node is not YamlSequenceNode seq) return false;
        if (seq.Children.OfType<YamlMappingNode>().FirstOrDefault(m => Scalar(m, "id") == id) is not { } match) return false;
        if (Scalar(match, "binding") == binding) return false;
        match.Children[new YamlScalarNode("binding")] = new YamlScalarNode(binding);
        _frontDirty = true;
        return true;
    }

    /// <summary>Takes the session off the task. False when it wasn't there.</summary>
    public bool RemoveSession(string id)
    {
        if (!_front.Children.TryGetValue(new YamlScalarNode("sessions"), out var node) || node is not YamlSequenceNode seq) return false;
        var match = seq.Children.OfType<YamlMappingNode>().FirstOrDefault(m => Scalar(m, "id") == id);
        if (match is null) return false;
        seq.Children.Remove(match);
        if (seq.Children.Count == 0) Remove("sessions");
        _frontDirty = true;
        return true;
    }

    /// <summary>Entries without a path or provider are left out here but kept in the file.</summary>
    public IReadOnlyList<TaskWorktree> Worktrees => Mappings("worktrees")
        .Select(m => new TaskWorktree(Scalar(m, "path") ?? "", Scalar(m, "repo") ?? "", Scalar(m, "provider") ?? "", Scalar(m, "branch"), ParseTimestamp(Scalar(m, "created")), Scalar(m, "key")))
        .Where(w => w.Path.Length > 0 && w.Provider.Length > 0)
        .ToList();

    public void AddWorktree(TaskWorktree worktree)
    {
        var map = new YamlMappingNode { { "path", SingleLine(worktree.Path) }, { "repo", SingleLine(worktree.Repo) }, { "provider", SingleLine(worktree.Provider) } };
        if (worktree.Branch is { } branch) map.Add("branch", SingleLine(branch));
        if (worktree.Created is { } created) map.Add("created", Format(created));
        if (worktree.Key is { } key) map.Add("key", SingleLine(key));
        SequenceFor("worktrees").Add(map);
        _frontDirty = true;
    }

    /// <summary>Takes the worktree off the task; the folder itself is the provider's business. False when it wasn't there.</summary>
    public bool RemoveWorktree(string path)
    {
        if (!_front.Children.TryGetValue(new YamlScalarNode("worktrees"), out var node) || node is not YamlSequenceNode seq) return false;
        var match = seq.Children.OfType<YamlMappingNode>().FirstOrDefault(m => string.Equals(Scalar(m, "path"), path, StringComparison.OrdinalIgnoreCase));
        if (match is null) return false;
        seq.Children.Remove(match);
        if (seq.Children.Count == 0) Remove("worktrees");
        _frontDirty = true;
        return true;
    }

    /// <summary>The branches the task owns (ADR 0027). Entries without a repo or name are left out here but kept in
    /// the file; duplicates written by hand are returned as written, for the page to warn about.</summary>
    public IReadOnlyList<TaskBranch> Branches => Mappings("branches")
        .Select(m => new TaskBranch(Scalar(m, "repo") ?? "", Scalar(m, "name") ?? "", Scalar(m, "seen")))
        .Where(b => b.Repo.Length > 0 && b.Name.Length > 0)
        .ToList();

    /// <summary>Adds a branch the task owns. False when it already owns that branch in that repo.</summary>
    public bool AddBranch(TaskBranch branch)
    {
        if (Branches.Any(b => string.Equals(b.Repo, branch.Repo, StringComparison.OrdinalIgnoreCase) && b.Name == branch.Name)) return false;
        var map = new YamlMappingNode { { "repo", SingleLine(branch.Repo) }, { "name", SingleLine(branch.Name) } };
        if (branch.Seen is { } seen) map.Add("seen", SingleLine(seen));
        SequenceFor("branches").Add(map);
        _frontDirty = true;
        return true;
    }

    /// <summary>Stops owning a branch: every entry for it in that repo goes, hand-written duplicates included. False
    /// when the task didn't list it.</summary>
    public bool RemoveBranch(string repo, string name)
    {
        if (!_front.Children.TryGetValue(new YamlScalarNode("branches"), out var node) || node is not YamlSequenceNode seq) return false;
        var matches = seq.Children.OfType<YamlMappingNode>()
            .Where(m => string.Equals(Scalar(m, "repo"), repo, StringComparison.OrdinalIgnoreCase) && Scalar(m, "name") == name).ToList();
        if (matches.Count == 0) return false;
        foreach (var m in matches) seq.Children.Remove(m);
        if (seq.Children.Count == 0) Remove("branches");
        _frontDirty = true;
        return true;
    }

    /// <summary>Points an owned branch at its new name (it was renamed), keeping any other keys of the entry. False
    /// when the task didn't list it.</summary>
    public bool RenameBranch(string repo, string from, string to, string? seen)
    {
        if (!_front.Children.TryGetValue(new YamlScalarNode("branches"), out var node) || node is not YamlSequenceNode seq) return false;
        var matches = seq.Children.OfType<YamlMappingNode>()
            .Where(m => string.Equals(Scalar(m, "repo"), repo, StringComparison.OrdinalIgnoreCase) && Scalar(m, "name") == from).ToList();
        if (matches.Count == 0) return false;
        matches[0].Children[new YamlScalarNode("name")] = new YamlScalarNode(SingleLine(to));
        if (seen is not null) matches[0].Children[new YamlScalarNode("seen")] = new YamlScalarNode(SingleLine(seen));
        foreach (var extra in matches.Skip(1)) seq.Children.Remove(extra);
        _frontDirty = true;
        return true;
    }

    public ParkNote? Park
    {
        get
        {
            if (!_front.Children.TryGetValue(new YamlScalarNode("park"), out var node) || node is not YamlMappingNode m) return null;
            var note = Scalar(m, "note");
            return note is null ? null : new ParkNote(ParseTimestamp(Scalar(m, "at")) ?? DateTimeOffset.MinValue, note.TrimEnd());
        }
        set
        {
            if (value is null)
            {
                Remove("park");
                return;
            }
            var note = new YamlScalarNode(value.Note.TrimEnd() + "\n") { Style = ScalarStyle.Literal };
            Set("park", new YamlMappingNode { { "at", Format(value.At) }, { new YamlScalarNode("note"), note } });
        }
    }

    // ---- body: plan ---------------------------------------------------------------------------------------------

    // A bare bullet ("- step") counts as an unticked item: people type plans that way in an editor, and an item
    // Ochre can't see would be a silently lost edit.
    [GeneratedRegex(@"^(?<indent>[ \t]*)[-*+] (?:\[(?<mark>[ xX])\] )?(?<text>\S.*?)(?:\s*\{#(?<id>[\w-]+)\})?\s*$")]
    private static partial Regex PlanLine();

    /// <summary>Text in the plan section that isn't a plan item, shown as-is so nothing written there is hidden.</summary>
    public string PlanText
    {
        get
        {
            if (FindKind(TaskSectionKind.Plan) is not { } plan) return "";
            var lines = _body.Skip(plan.ContentStart).Take(plan.End - plan.ContentStart).Where(l => !PlanLine().IsMatch(l));
            return string.Join("\n", lines).Trim();
        }
    }

    /// <summary>The plan section's name as the user wrote it ("Plan" by default); null when the task has no plan.</summary>
    public string? PlanName => FindKind(TaskSectionKind.Plan)?.Name;

    public IReadOnlyList<PlanItem> Plan
    {
        get
        {
            if (FindKind(TaskSectionKind.Plan) is not { } plan) return [];

            // Collect checkbox lines with their indents, then nest by indentation.
            var flat = new List<(string? Id, string Text, bool Done, int Indent, int Line)>();
            for (var i = plan.ContentStart; i < plan.End; i++)
            {
                var m = PlanLine().Match(_body[i]);
                if (!m.Success) continue;
                var done = m.Groups["mark"].Success && m.Groups["mark"].Value != " ";
                flat.Add((m.Groups["id"].Success ? m.Groups["id"].Value : null, m.Groups["text"].Value, done, IndentWidth(m.Groups["indent"].Value), i));
            }
            return Nest(flat, 0, flat.Count);
        }
    }

    private static List<PlanItem> Nest(List<(string? Id, string Text, bool Done, int Indent, int Line)> flat, int from, int to)
    {
        var items = new List<PlanItem>();
        var i = from;
        while (i < to)
        {
            var (id, text, done, indent, line) = flat[i];
            var j = i + 1;
            while (j < to && flat[j].Indent > indent) j++;
            items.Add(new PlanItem(id, text, done, indent, line, Nest(flat, i + 1, j)));
            i = j;
        }
        return items;
    }

    public IEnumerable<PlanItem> AllPlanItems() => Plan.SelectMany(p => p.SelfAndDescendants());

    public PlanItem? FindItem(string id) => AllPlanItems().FirstOrDefault(p => p.Id == id);

    /// <summary>Returns false when there's no item with that id, or it was already in that state.</summary>
    public bool SetItemDone(string id, bool done)
    {
        if (FindItem(id) is not { } item || item.Done == done) return false;
        _body[item.Line] = WithMark(_body[item.Line], done);
        return true;
    }

    /// <summary>Adds a plan item at the end of the plan, or as the last child of <paramref name="parentId"/>.</summary>
    public string AddItem(string text, string? parentId = null)
    {
        text = SingleLine(text).Replace("{#", "{ #", StringComparison.Ordinal);
        if (text.Length == 0) throw new ArgumentException("plan item text is empty", nameof(text));
        var id = NextItemId();

        if (parentId is not null)
        {
            var parent = FindItem(parentId) ?? throw new KeyNotFoundException($"no plan item '{parentId}'");
            var last = parent.SelfAndDescendants().Max(p => p.Line);
            var indent = new string(' ', parent.Indent + 2);
            _body.Insert(last + 1, $"{indent}- [ ] {text} {{#{id}}}");
            return id;
        }

        // A task without a plan gets one at the top, above everything but the untitled text.
        var plan = FindKind(TaskSectionKind.Plan) ?? SpanAt(InsertSection(Spans().Skip(1).FirstOrDefault()?.Start ?? _body.Count, "# Plan {#plan}", []));
        var items = AllPlanItems().ToList();
        var line = $"- [ ] {text} {{#{id}}}";
        if (items.Count > 0) _body.Insert(items.Max(p => p.Line) + 1, line);
        else InsertInSection(plan.Start, plan.End, [line]);
        return id;
    }

    /// <summary>Gives every plan item a unique id, so agents can address items by id rather than position.</summary>
    public bool EnsureItemIds()
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var changed = false;
        foreach (var item in AllPlanItems().OrderBy(p => p.Line))
        {
            if (item.Id is { } id && seen.Add(id)) continue;
            var newId = NextItemId(seen);
            seen.Add(newId);
            // A bare bullet becomes a checkbox item as it gets its id, so the file settles into the documented form.
            var line = WithMark(_body[item.Line], item.Done);
            var withoutId = item.Id is null ? line.TrimEnd() : Regex.Replace(line, @"\s*\{#[\w-]+\}\s*$", "");
            _body[item.Line] = $"{withoutId} {{#{newId}}}";
            changed = true;
        }
        return changed;
    }

    /// <summary>Sets the checkbox on a plan line, adding one to a bare bullet.</summary>
    private static string WithMark(string line, bool done)
    {
        var m = PlanLine().Match(line);
        if (!m.Success) return line;
        var mark = done ? 'x' : ' ';
        if (m.Groups["mark"].Success)
        {
            var at = m.Groups["mark"].Index;
            return line[..at] + mark + line[(at + 1)..];
        }
        var textAt = m.Groups["text"].Index;
        return line[..textAt] + $"[{mark}] " + line[textAt..];
    }

    private string NextItemId(HashSet<string>? taken = null)
    {
        var max = AllPlanItems().Select(p => p.Id).Concat(taken ?? []).Select(NumericSuffix).DefaultIfEmpty(0).Max();
        return $"p{max + 1}";

        static int NumericSuffix(string? id) =>
            id is { Length: > 1 } && id[0] == 'p' && int.TryParse(id.AsSpan(1), NumberStyles.None, CultureInfo.InvariantCulture, out var n) ? n : 0;
    }

    // ---- body: description, notes and log -----------------------------------------------------------------------

    /// <summary>The description's text; empty when the task has none.</summary>
    public string Description => FindKind(TaskSectionKind.Description) is { } d ? BodyOf(d) : "";

    /// <summary>
    /// Sets the description, adding it at the top (under any untitled text) when the task has none. Throws
    /// <see cref="TaskEditException"/> for a single # line.
    /// </summary>
    public void SetDescription(string text)
    {
        var lines = BodyLines(text);
        var span = FindKind(TaskSectionKind.Description) ?? SpanAt(InsertSection(Spans().Skip(1).FirstOrDefault()?.Start ?? _body.Count, "# Description {#description}", []));
        ReplaceContent(span, lines);
    }

    /// <summary>The text of the free section called Notes, where agents' notes go.</summary>
    public string Notes => NotesSpan() is { } notes ? BodyOf(notes) : "";

    /// <summary>Throws <see cref="TaskEditException"/> for a single # line, which would start a section of its own.</summary>
    public void SetNotes(string notes)
    {
        var lines = BodyLines(notes);
        var span = NotesSpan() ?? SpanAt(InsertSection(PositionBeforeLog(Spans()), "# Notes", []));
        ReplaceContent(span, lines);
    }

    private Span? NotesSpan() =>
        Spans().FirstOrDefault(s => s.Kind == TaskSectionKind.Free && s.Heading is { } h && h.Name.Trim().Equals("Notes", StringComparison.OrdinalIgnoreCase));

    public void AppendNote(string note)
    {
        var current = Notes;
        SetNotes(current.Length == 0 ? note : current + "\n\n" + note.Trim());
    }

    public IReadOnlyList<LogEntry> Log
    {
        get
        {
            if (FindKind(TaskSectionKind.Log) is not { } log) return [];
            return _body.Skip(log.ContentStart).Take(log.End - log.ContentStart).Where(l => l.StartsWith("- ", StringComparison.Ordinal)).Select(l => new LogEntry(l[2..])).ToList();
        }
    }

    public void AppendLog(DateTimeOffset at, string author, string message)
    {
        var log = FindKind(TaskSectionKind.Log) ?? SpanAt(InsertSection(_body.Count, "# Log {#log}", []));
        var line = $"- {at.UtcDateTime.ToString("yyyy-MM-ddTHH:mmZ", CultureInfo.InvariantCulture)} {SingleLine(author)} {SingleLine(message)}";
        InsertInSection(log.Start, log.End, [line]);
    }

    // ---- summary ------------------------------------------------------------------------------------------------

    public TaskSummary ToSummary(string id)
    {
        var items = AllPlanItems().ToList();
        return new TaskSummary(
            id,
            Title,
            State,
            Updated,
            Order,
            items.Count(i => i.Done),
            items.Count,
            items.FirstOrDefault(i => !i.Done)?.Text,
            Park?.Note,
            Park?.At,
            Links,
            Sessions,
            Repos,
            Worktrees,
            Branches);
    }

    // ---- helpers ------------------------------------------------------------------------------------------------

    /// <summary>
    /// Appends lines after the section's last non-blank line (straight under the heading if it's empty), keeping a
    /// blank line before the next heading.
    /// </summary>
    private void InsertInSection(int start, int end, IReadOnlyList<string> lines)
    {
        var at = end;
        while (at > start + 1 && _body[at - 1].Trim().Length == 0) at--;
        _body.InsertRange(at, lines);
        var after = at + lines.Count;
        if (after < _body.Count && HeadingLine().IsMatch(_body[after])) _body.Insert(after, "");
    }

    private static string SingleLine(string value) => Regex.Replace(value, @"[\r\n]+", " ").Trim();

    private static int IndentWidth(string indent) => indent.Sum(c => c == '\t' ? 4 : 1);

    private string? GetString(string key) =>
        _front.Children.TryGetValue(new YamlScalarNode(key), out var node) && node is YamlScalarNode s ? s.Value : null;

    private void SetString(string key, string value)
    {
        if (GetString(key) == value) return;
        Set(key, new YamlScalarNode(value));
    }

    private void Set(string key, YamlNode node)
    {
        _front.Children[new YamlScalarNode(key)] = node;
        _frontDirty = true;
    }

    private void Remove(string key)
    {
        if (_front.Children.Remove(new YamlScalarNode(key))) _frontDirty = true;
    }

    private YamlSequenceNode SequenceFor(string key)
    {
        if (_front.Children.TryGetValue(new YamlScalarNode(key), out var node) && node is YamlSequenceNode seq) return seq;
        seq = new YamlSequenceNode();
        Set(key, seq);
        return seq;
    }

    private IEnumerable<YamlMappingNode> Mappings(string key) =>
        _front.Children.TryGetValue(new YamlScalarNode(key), out var node) && node is YamlSequenceNode seq
            ? seq.Children.OfType<YamlMappingNode>()
            : [];

    private static string? Scalar(YamlMappingNode map, string key) =>
        map.Children.TryGetValue(new YamlScalarNode(key), out var node) && node is YamlScalarNode s ? s.Value : null;

    private DateTimeOffset? GetTimestamp(string key) => ParseTimestamp(GetString(key));

    private void SetTimestamp(string key, DateTimeOffset value) => SetString(key, Format(value));

    private static string Format(DateTimeOffset value) => value.UtcDateTime.ToString(TimestampFormat, CultureInfo.InvariantCulture);

    private static DateTimeOffset? ParseTimestamp(string? value) =>
        DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var t) ? t : null;
}
