using System.Text.RegularExpressions;

namespace Ochre.Core.Tasks;

/// <summary>
/// The body as an ordered list of sections (ADR 0016). Every edit here rewrites only the lines of the section it
/// names, so whatever else the user wrote in the file stays exactly as it was.
/// </summary>
public sealed partial class TaskDocument
{
    /// <summary>The display hints the UI can set. Others found in a file are kept, but never added.</summary>
    public static readonly IReadOnlySet<string> KnownClasses = new HashSet<string>(StringComparer.Ordinal) { "collapsed", "checklist" };

    private const int MaxSectionName = 100;

    // Only a "#" line starts a section (ADR 0020); "##" and deeper are content inside one, so a section's text is
    // structured the way any markdown is.
    [GeneratedRegex(@"^#(?:[ \t]+(?<text>.*?))?[ \t]*$")]
    private static partial Regex HeadingLine();

    // Markers sit in one {...} at the end of a heading, each "#id" or ".class". Braces holding anything else are
    // part of the name, so a heading that only looks like it has markers isn't misread.
    [GeneratedRegex(@"^(?<name>.*?)[ \t]*\{(?<markers>[ \t]*[#.][A-Za-z][\w-]*(?:[ \t]+[#.][A-Za-z][\w-]*)*[ \t]*)\}$")]
    private static partial Regex HeadingMarkers();

    [GeneratedRegex(@"^[a-z][a-z0-9-]{0,39}$")]
    private static partial Regex SectionId();

    private sealed record Heading(string Name, IReadOnlyList<string> Markers)
    {
        public string? Id => Markers.FirstOrDefault(m => m[0] == '#')?[1..];

        public IReadOnlyList<string> Classes => Markers.Where(m => m[0] == '.').Select(m => m[1..]).ToList();

        public string Line =>
            Markers.Count > 0 ? $"# {Name} {{{string.Join(' ', Markers)}}}"
            : Name.Length > 0 ? $"# {Name}"
            : "#";
    }

    /// <param name="Start">The heading's line, or 0 for the untitled text before the first heading.</param>
    /// <param name="End">Exclusive: the next heading's line, or the end of the body.</param>
    private sealed record Span(int Start, int End, Heading? Heading, TaskSectionKind Kind, bool Duplicate)
    {
        public int ContentStart => Heading is null ? Start : Start + 1;

        public string Name => Heading?.Name ?? "";
    }

    public IReadOnlyList<TaskSection> Sections =>
        Spans()
            .Where(s => s.Heading is not null || BodyOf(s).Length > 0)
            .Select(s => new TaskSection(s.Name, s.Heading?.Id, s.Heading?.Classes ?? [], s.Kind, BodyOf(s), s.Duplicate))
            .ToList();

    /// <summary>Replaces a free section's text. An empty <paramref name="name"/> is the untitled text at the top.</summary>
    public void SetSectionBody(string name, string body)
    {
        var span = Find(name);
        switch (span.Kind)
        {
            case TaskSectionKind.Plan: throw new TaskEditException("The plan's steps are edited one at a time, not as text.");
            case TaskSectionKind.Log: throw new TaskEditException("Only Ochre writes the log.");
            case TaskSectionKind.Block: throw new TaskEditException("This section places a block on the page; it has no text of its own.");
        }
        ReplaceContent(span, BodyLines(body));
    }

    /// <summary>
    /// Adds a section after <paramref name="after"/> (empty: at the top), or before the log when that's null. An
    /// <paramref name="id"/> makes it the description, the plan, the log or a placed block; all but the description start empty.
    /// </summary>
    public void AddSection(string name, string? id = null, IEnumerable<string>? classes = null, string? after = null, string body = "")
    {
        var spans = Spans();
        var n = ValidName(name, spans, except: null, becomes: id);
        var cls = (classes ?? []).Distinct(StringComparer.Ordinal).ToList();
        if (cls.FirstOrDefault(c => !KnownClasses.Contains(c)) is { } unknown) throw new TaskEditException($"\"{unknown}\" isn't a display option Ochre knows.");
        if (id is not null)
        {
            if (!SectionId().IsMatch(id)) throw new TaskEditException($"\"{id}\" isn't a valid section id.");
            // Ochre's blocks always show in their own place on the page (ADR 0021), so a heading can't place one.
            if (!ReservedIds.Contains(id)) throw new TaskEditException("Ochre's own blocks always show in their place; add a section with a name instead.");
            var taken = id switch
            {
                "description" => spans.Any(s => s.Kind == TaskSectionKind.Description),
                "plan" => spans.Any(s => s.Kind == TaskSectionKind.Plan),
                "log" => spans.Any(s => s.Kind == TaskSectionKind.Log),
                _ => spans.Any(s => s.Kind == TaskSectionKind.Block && s.Heading?.Id == id),
            };
            if (taken) throw new TaskEditException(ReservedIds.Contains(id) ? $"This task already has a {id}." : "That block is already placed on this task.");
            if (id != "description")
            {
                if (!string.IsNullOrWhiteSpace(body)) throw new TaskEditException("A section with an id starts empty.");
                if (cls.Contains("checklist")) throw new TaskEditException("Only a text section can be a checklist.");
            }
        }
        var lines = BodyLines(body);
        var markers = (id is null ? Enumerable.Empty<string>() : ["#" + id]).Concat(cls.Select(c => "." + c)).ToList();
        var at = after is null ? PositionBeforeLog(spans) : Find(after).End;
        InsertSection(at, new Heading(n, markers).Line, lines);
    }

    /// <summary>
    /// Renames a section, keeping its markers. Naming the untitled text at the top gives it a heading. The description
    /// and the plan keep their names (ADR 0017), so every task reads the same at a glance.
    /// </summary>
    public void RenameSection(string name, string newName)
    {
        var spans = Spans();
        var span = Find(name);
        if (span.Kind == TaskSectionKind.Description) throw new TaskEditException("The description keeps its name.");
        if (span.Kind == TaskSectionKind.Plan) throw new TaskEditException("The plan keeps its name.");
        var n = ValidName(newName, spans, except: span, becomes: ReservedId(span.Kind) ?? span.Heading?.Id);
        if (span.Heading is null)
        {
            var (from, to) = Content(span);
            if (from == to) throw new TaskEditException("There's no untitled text to name.");
            _body.Insert(from, $"# {n}");
            return;
        }
        var markers = span.Heading.Markers.ToList();
        // A log found by its name alone would stop being one under a new name, so it takes its marker.
        if (span.Heading.Id is null && ReservedId(span.Kind) is { } reserved)
            markers.Insert(0, "#" + reserved);
        _body[span.Start] = (span.Heading with { Name = n, Markers = markers }).Line;
    }

    /// <summary>Turns a display hint on or off. False when it was already that way.</summary>
    public bool SetSectionClass(string name, string cls, bool on)
    {
        if (!KnownClasses.Contains(cls)) throw new TaskEditException($"\"{cls}\" isn't a display option Ochre knows.");
        var span = Find(name);
        if (span.Heading is null) throw new TaskEditException("Give the untitled text a name first.");
        if (cls == "checklist" && on && !IsText(span.Kind)) throw new TaskEditException("Only a text section can be a checklist.");
        var markers = span.Heading.Markers.Where(m => m != "." + cls).ToList();
        if (on) markers.Add("." + cls);
        if (markers.SequenceEqual(span.Heading.Markers, StringComparer.Ordinal)) return false;
        _body[span.Start] = (span.Heading with { Markers = markers }).Line;
        return true;
    }

    /// <summary>Swaps a section with the one above (<paramref name="direction"/> -1) or below (+1). False at an end.</summary>
    public bool MoveSection(string name, int direction)
    {
        if (direction is not (-1 or 1)) throw new ArgumentOutOfRangeException(nameof(direction));
        var span = Find(name);
        if (span.Heading is null) throw new TaskEditException("The untitled text always stays at the top.");
        var headed = Spans().Where(s => s.Heading is not null).ToList();
        var k = headed.FindIndex(s => s.Start == span.Start);
        var j = k + direction;
        if (j < 0 || j >= headed.Count) return false;
        var (a, b) = direction < 0 ? (headed[j], headed[k]) : (headed[k], headed[j]);

        var aLines = _body.GetRange(a.Start, a.End - a.Start);
        var bLines = _body.GetRange(b.Start, b.End - b.Start);
        var aTail = TrailingBlanks(aLines);
        var bTail = TrailingBlanks(bLines);
        var swapped = bLines.Take(bLines.Count - bTail)
            .Concat(Enumerable.Repeat("", Math.Max(1, aTail)))
            .Concat(aLines.Take(aLines.Count - aTail))
            .Concat(Enumerable.Repeat("", bTail))
            .ToList();
        _body.RemoveRange(a.Start, b.End - a.Start);
        _body.InsertRange(a.Start, swapped);
        return true;
    }

    /// <summary>
    /// Removes a section and its text. A placed block's heading can go (the block returns to its default place),
    /// but the description, the plan and the log stay.
    /// </summary>
    public void RemoveSection(string name)
    {
        var span = Find(name);
        if (span.Heading is null) throw new TaskEditException("Edit the untitled text to clear it.");
        if (span.Kind == TaskSectionKind.Description) throw new TaskEditException("The description stays. Edit it to clear it.");
        if (span.Kind == TaskSectionKind.Plan) throw new TaskEditException("The plan stays: it holds the steps agents check. It can be moved.");
        if (span.Kind == TaskSectionKind.Log) throw new TaskEditException("The log stays. It can be renamed or moved.");
        if (span.Kind == TaskSectionKind.Block && BodyOf(span).Length > 0) throw new TaskEditException("There's text under this block's heading; move or delete it first.");
        var endedFile = span.End == _body.Count && _body.Count > 0 && _body[^1].Length == 0;
        _body.RemoveRange(span.Start, span.End - span.Start);
        // The removed section held the file's final newline; the one now last takes it over.
        if (endedFile && (_body.Count == 0 || _body[^1].Length > 0)) _body.Add("");
    }

    // A task-list item as the page's markdown renderer finds one: in a bullet or numbered list, possibly nested or in
    // a quote, with a space after the box. The page names an item by its place in this count.
    [GeneratedRegex(@"^(?:[ \t]*>[ \t]?)*[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[(?<mark>[ xX])\](?=[ \t])")]
    private static partial Regex ChecklistLine();

    [GeneratedRegex(@"^[ ]{0,3}(?:```|~~~)")]
    private static partial Regex Fence();

    /// <summary>
    /// Ticks or clears the <paramref name="index"/>th task-list item of a free section, counted as the page shows
    /// them (code blocks skipped). False when it was already that way.
    /// </summary>
    public bool SetChecklistItem(string name, int index, bool done)
    {
        var span = Find(name);
        if (!IsText(span.Kind)) throw new TaskEditException("Only a text section's items are ticked here; the plan has its own steps.");
        var fenced = false;
        var n = 0;
        for (var i = span.ContentStart; i < span.End; i++)
        {
            var line = _body[i];
            if (Fence().IsMatch(line))
            {
                fenced = !fenced;
                continue;
            }
            if (fenced || ChecklistLine().Match(line) is not { Success: true } m || n++ != index) continue;
            var at = m.Groups["mark"].Index;
            if (line[at] != ' ' == done) return false;
            _body[i] = line[..at] + (done ? 'x' : ' ') + line[(at + 1)..];
            return true;
        }
        throw new TaskEditException("That item isn't in the section any more; it may have just been edited.");
    }

    /// <summary>Takes the id off a section whose description, plan, log or block marker an earlier section already has.</summary>
    public void RemoveDuplicateMarker(string name)
    {
        var span = Find(name);
        if (!span.Duplicate || span.Heading?.Id is not { } id) throw new TaskEditException("Only a second description, plan, log or block marker can be removed this way.");
        _body[span.Start] = (span.Heading with { Markers = span.Heading.Markers.Where(m => m != "#" + id).ToList() }).Line;
    }

    // ---- helpers ------------------------------------------------------------------------------------------------

    private List<Span> Spans()
    {
        var starts = new List<int>();
        var fenced = false;
        for (var i = 0; i < _body.Count; i++)
        {
            if (Fence().IsMatch(_body[i])) fenced = !fenced;
            else if (!fenced && HeadingLine().IsMatch(_body[i])) starts.Add(i);
        }

        var raw = new List<(int Start, int End, Heading? Heading)> { (0, starts.Count > 0 ? starts[0] : _body.Count, null) };
        for (var k = 0; k < starts.Count; k++)
            raw.Add((starts[k], k + 1 < starts.Count ? starts[k + 1] : _body.Count, ParseHeading(_body[starts[k]])));

        // A marker wins; a section is the plan or the log by its name only when no section carries the marker, so
        // files from before markers keep working.
        int Pick(string id)
        {
            var byId = raw.FindIndex(r => r.Heading?.Id == id);
            return byId >= 0 ? byId : raw.FindIndex(r => r.Heading is { Id: null } h && h.Name.Trim().Equals(id, StringComparison.OrdinalIgnoreCase));
        }
        var description = Pick("description");
        var plan = Pick("plan");
        var log = Pick("log");
        var placed = new HashSet<string>(StringComparer.Ordinal);

        var spans = new List<Span>(raw.Count);
        for (var k = 0; k < raw.Count; k++)
        {
            var (start, end, heading) = raw[k];
            var id = heading?.Id;
            var (kind, duplicate) =
                k == description ? (TaskSectionKind.Description, false)
                : k == plan ? (TaskSectionKind.Plan, false)
                : k == log ? (TaskSectionKind.Log, false)
                : id is not null && ReservedIds.Contains(id) ? (TaskSectionKind.Free, true)
                : id is null ? (TaskSectionKind.Free, false)
                : placed.Add(id) ? (TaskSectionKind.Block, false)
                : (TaskSectionKind.Free, true);
            spans.Add(new Span(start, end, heading, kind, duplicate));
        }
        return spans;
    }

    private static Heading? ParseHeading(string line)
    {
        var m = HeadingLine().Match(line);
        if (!m.Success) return null;
        var text = m.Groups["text"].Value;
        var markers = HeadingMarkers().Match(text);
        return markers.Success
            ? new Heading(markers.Groups["name"].Value, markers.Groups["markers"].Value.Split([' ', '\t'], StringSplitOptions.RemoveEmptyEntries))
            : new Heading(text, []);
    }

    private Span Find(string name)
    {
        var wanted = name.Trim();
        return Spans().FirstOrDefault(s => s.Heading is null ? wanted.Length == 0 : wanted.Length > 0 && s.Name.Trim().Equals(wanted, StringComparison.OrdinalIgnoreCase))
            ?? throw new TaskEditException($"There's no section called \"{wanted}\".");
    }

    private Span? FindKind(TaskSectionKind kind) => Spans().FirstOrDefault(s => s.Kind == kind);

    private Span SpanAt(int start) => Spans().First(s => s.Start == start);

    /// <summary>The section's text without its leading and trailing blank lines; (n, n) when it has none.</summary>
    private (int From, int To) Content(Span span)
    {
        var from = span.ContentStart;
        var to = span.End;
        while (from < to && IsBlank(_body[from])) from++;
        while (to > from && IsBlank(_body[to - 1])) to--;
        return (from, to);
    }

    private string BodyOf(Span span)
    {
        var (from, to) = Content(span);
        return string.Join("\n", _body.Skip(from).Take(to - from));
    }

    /// <summary>Swaps a section's text for <paramref name="lines"/>, leaving its heading and spacing around it.</summary>
    private void ReplaceContent(Span span, List<string> lines)
    {
        var (from, to) = Content(span);
        if (from == to) from = to = span.Heading is null ? span.End : span.ContentStart;
        _body.RemoveRange(from, to - from);
        _body.InsertRange(from, lines);
        var after = from + lines.Count;
        if (lines.Count > 0 && after < _body.Count && HeadingLine().IsMatch(_body[after])) _body.Insert(after, "");
    }

    /// <summary>Inserts a section at a section boundary, with a blank line either side. Returns the heading's line.</summary>
    private int InsertSection(int at, string heading, IReadOnlyList<string> body)
    {
        // At the very end, go before the file's final newline so it still ends with one.
        if (at == _body.Count && at > 0 && _body[at - 1].Length == 0) at--;
        var lines = new List<string>();
        if (at > 0 && !IsBlank(_body[at - 1])) lines.Add("");
        var headingAt = at + lines.Count;
        lines.Add(heading);
        lines.AddRange(body);
        if (at < _body.Count && HeadingLine().IsMatch(_body[at])) lines.Add("");
        _body.InsertRange(at, lines);
        return headingAt;
    }

    private int PositionBeforeLog(List<Span> spans) => spans.FirstOrDefault(s => s.Kind == TaskSectionKind.Log)?.Start ?? _body.Count;

    /// <summary>A section's text as lines, refusing any that would start a section of its own.</summary>
    private static List<string> BodyLines(string body)
    {
        var lines = body.Replace("\r\n", "\n", StringComparison.Ordinal).Replace('\r', '\n').Split('\n').ToList();
        while (lines.Count > 0 && IsBlank(lines[0])) lines.RemoveAt(0);
        while (lines.Count > 0 && IsBlank(lines[^1])) lines.RemoveAt(lines.Count - 1);
        var fenced = false;
        foreach (var line in lines)
        {
            if (Fence().IsMatch(line)) fenced = !fenced;
            else if (!fenced && HeadingLine().IsMatch(line))
                throw new TaskEditException("A line starting with a single # would start a new section. Inside a section, headings start at ##.");
        }
        return lines;
    }

    private static string ValidName(string name, List<Span> spans, Span? except, string? becomes)
    {
        var n = SingleLine(name);
        if (n.Length == 0) throw new TaskEditException("A section needs a name.");
        if (n.Length > MaxSectionName) throw new TaskEditException($"A section's name is at most {MaxSectionName} characters.");
        if (n.Contains('{', StringComparison.Ordinal) || n.Contains('}', StringComparison.Ordinal))
            throw new TaskEditException("A section's name can't contain { or }; they mark what a section is for.");
        // Without its marker, a section named Description, Plan or Log would read as the task's own.
        if (ReservedIds.FirstOrDefault(r => n.Equals(r, StringComparison.OrdinalIgnoreCase)) is { } reserved && becomes != reserved)
            throw new TaskEditException($"\"{n}\" is the name of the task's own {reserved}; pick another.");
        if (spans.Any(s => s.Heading is not null && s.Start != except?.Start && s.Name.Trim().Equals(n, StringComparison.OrdinalIgnoreCase)))
            throw new TaskEditException($"There's already a section called \"{n}\".");
        return n;
    }

    /// <summary>The ids of the task's own sections, each also found by its name in a file without markers.</summary>
    private static readonly string[] ReservedIds = ["description", "plan", "log"];

    private static string? ReservedId(TaskSectionKind kind) => kind switch
    {
        TaskSectionKind.Description => "description",
        TaskSectionKind.Plan => "plan",
        TaskSectionKind.Log => "log",
        _ => null,
    };

    private static bool IsText(TaskSectionKind kind) => kind is TaskSectionKind.Free or TaskSectionKind.Description;

    private static bool IsBlank(string line) => line.Trim().Length == 0;

    private static int TrailingBlanks(List<string> lines)
    {
        var n = 0;
        while (n < lines.Count && IsBlank(lines[^(n + 1)])) n++;
        return n;
    }
}
