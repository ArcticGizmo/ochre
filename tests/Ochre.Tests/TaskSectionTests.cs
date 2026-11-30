using Ochre.Core.Tasks;
using Xunit;

namespace Ochre.Tests;

/// <summary>
/// Sections and markers (ADR 0016). The task file is the user's document, so every section edit must leave each
/// line outside that section exactly as it was, and an edit that's refused must change nothing.
/// </summary>
public class TaskSectionTests
{
    private const string Marked = """
        ---
        id: T-0042
        title: Fix the login redirect
        state: active
        ---

        Picked up from the standup thread.

        # Context
        After signing in from a deep link, users land on home.

        ## Repro
        - Open /reports/42 signed out

        # Steps {#plan .collapsed}
        Prose above the steps.
        - [x] Reproduce {#p1}
        - [ ] Keep the return URL {#p2}

        # Acceptance criteria {.checklist .wide}
        - [ ] Deep links survive sign-in

        # Agents {#agents}

        # Old plan {#plan}
        - [ ] Try a cookie

        # Agents again {#agents}

        # Braces {in the name}
        Kept.
        \## An escaped line from before markers

        # Log {#log}
        - 2026-11-27T09:12Z user created

        """;

    private const string Legacy = """
        ---
        id: T-0007
        title: Usage readout
        state: parked
        ---

        # Plan
        - [x] Reproduce {#p1}
        - [ ] Per-account bar {#p2}

        # Notes
        Parser fix done.

        # Log
        - 2026-11-20T15:10Z user created

        """;

    private static string Lf(string s) => s.Replace("\r\n", "\n", StringComparison.Ordinal);

    private static TaskDocument Doc(string text) => TaskDocument.Parse(Lf(text));

    [Theory]
    [InlineData(Marked)]
    [InlineData(Legacy)]
    public void An_unchanged_file_serialises_byte_identical(string text)
    {
        foreach (var variant in new[] { Lf(text), Lf(text).Replace("\n", "\r\n", StringComparison.Ordinal) })
            Assert.Equal(variant, TaskDocument.Parse(variant).Serialize());
    }

    [Fact]
    public void Sections_are_read_in_file_order_with_their_meaning()
    {
        var sections = Doc(Marked).Sections;

        Assert.Equal(
            ["", "Context", "Steps", "Acceptance criteria", "Agents", "Old plan", "Agents again", "Braces {in the name}", "Log"],
            sections.Select(s => s.Name));
        Assert.Equal(
            [TaskSectionKind.Free, TaskSectionKind.Free, TaskSectionKind.Plan, TaskSectionKind.Free, TaskSectionKind.Block, TaskSectionKind.Free, TaskSectionKind.Free, TaskSectionKind.Free, TaskSectionKind.Log],
            sections.Select(s => s.Kind));
        Assert.Equal([false, false, false, false, false, true, true, false, false], sections.Select(s => s.Duplicate));

        Assert.Equal("Picked up from the standup thread.", sections[0].Body);
        Assert.Equal("After signing in from a deep link, users land on home.\n\n## Repro\n- Open /reports/42 signed out", sections[1].Body);
        Assert.Equal(["collapsed"], sections[2].Classes);
        Assert.Equal(["checklist", "wide"], sections[3].Classes);
        Assert.Equal("agents", sections[4].Id);
        Assert.Null(sections[7].Id);
        Assert.Equal("Kept.\n\\## An escaped line from before markers", sections[7].Body);
    }

    [Fact]
    public void The_plan_is_found_by_its_marker_whatever_it_is_called()
    {
        var doc = Doc(Marked);

        Assert.Equal("Steps", doc.PlanName);
        Assert.Equal(["p1", "p2"], doc.Plan.Select(p => p.Id));
        Assert.Equal("Prose above the steps.", doc.PlanText);
        Assert.Equal("2026-11-27T09:12Z user created", Assert.Single(doc.Log).Text);
    }

    [Fact]
    public void Files_from_before_markers_find_the_plan_and_log_by_name()
    {
        var doc = Doc(Legacy);

        Assert.Equal([TaskSectionKind.Plan, TaskSectionKind.Free, TaskSectionKind.Log], doc.Sections.Select(s => s.Kind));
        Assert.Equal(2, doc.Plan.Count);
        Assert.Equal("Parser fix done.", doc.Notes);
    }

    [Fact]
    public void A_marker_beats_a_section_named_plan()
    {
        var doc = TaskDocument.Parse("---\nid: T-1\n---\n\n# Plan\n- [ ] a {#p1}\n\n# Real {#plan}\n- [ ] b {#p2}\n");

        Assert.Equal("b", Assert.Single(doc.Plan).Text);
        Assert.Equal(TaskSectionKind.Free, doc.Sections.Single(s => s.Name == "Plan").Kind);
    }

    [Fact]
    public void Editing_a_section_changes_only_its_own_lines()
    {
        var before = Lf(Marked);
        var doc = TaskDocument.Parse(before);

        doc.SetSectionBody("context", "New context.\n\n## Still a heading inside it");
        var after = doc.Serialize();

        AssertSameOutside(before, after, "# Context", "# Steps {#plan .collapsed}");
        Assert.Contains("# Context\nNew context.\n\n## Still a heading inside it\n\n# Steps", after, StringComparison.Ordinal);
    }

    [Fact]
    public void The_untitled_text_at_the_top_can_be_edited()
    {
        var doc = Doc(Marked);

        doc.SetSectionBody("", "A new intro.");

        Assert.Contains("---\n\nA new intro.\n\n# Context\n", doc.Serialize(), StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("# A title")]
    [InlineData("Text\n# Something")]
    [InlineData("#")]
    [InlineData("```\ncode\n```\n# After the code")]
    public void A_heading_that_would_start_a_section_is_refused_and_nothing_changes(string body)
    {
        var before = Lf(Marked);
        var doc = TaskDocument.Parse(before);

        Assert.Throws<TaskEditException>(() => doc.SetSectionBody("Context", body));
        Assert.Throws<TaskEditException>(() => doc.SetNotes(body));
        Assert.Equal(before, doc.Serialize());
    }

    [Fact]
    public void Notes_with_a_heading_and_an_empty_bullet_are_refused_not_escaped()
    {
        // What the M6 hand run typed: it used to be saved as "\## Something" and shown with a literal ##.
        var doc = Doc(Legacy);

        var ex = Assert.Throws<TaskEditException>(() => doc.SetNotes("# Something\n- \n\n# something else"));
        Assert.Contains("##", ex.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Two_hashes_are_a_heading_inside_the_section()
    {
        var doc = Doc(Marked);

        doc.SetSectionBody("Context", "Intro.\n\n## Repro\n- step\n\n### Detail");
        var reparsed = TaskDocument.Parse(doc.Serialize());

        Assert.Equal("Intro.\n\n## Repro\n- step\n\n### Detail", reparsed.Sections.Single(s => s.Name == "Context").Body);
        Assert.DoesNotContain(reparsed.Sections, s => s.Name == "Repro");
    }

    [Fact]
    public void A_hash_line_in_a_code_block_stays_in_its_section()
    {
        var doc = Doc(Marked);

        doc.SetSectionBody("Context", "Run it:\n\n```sh\n# install first\nnpm install\n```");
        var reparsed = TaskDocument.Parse(doc.Serialize());

        Assert.Equal("Run it:\n\n```sh\n# install first\nnpm install\n```", reparsed.Sections.Single(s => s.Name == "Context").Body);
        Assert.DoesNotContain(reparsed.Sections, s => s.Name == "install first");
    }

    [Theory]
    [InlineData("Steps")]
    [InlineData("Log")]
    [InlineData("Agents")]
    public void The_plan_the_log_and_a_placed_block_have_no_text_to_replace(string name)
    {
        var before = Lf(Marked);
        var doc = TaskDocument.Parse(before);

        Assert.Throws<TaskEditException>(() => doc.SetSectionBody(name, "text"));
        Assert.Equal(before, doc.Serialize());
    }

    [Fact]
    public void A_section_is_added_after_the_one_named_or_before_the_log()
    {
        var doc = Doc(Marked);

        doc.AddSection("Risks", after: "Context", body: "Cookies expire.");
        doc.AddSection("Follow-up");
        doc.AddSection("Top", after: "");
        var text = doc.Serialize();

        Assert.Contains("- Open /reports/42 signed out\n\n# Risks\nCookies expire.\n\n# Steps {#plan .collapsed}", text, StringComparison.Ordinal);
        Assert.Contains("\\## An escaped line from before markers\n\n# Follow-up\n\n# Log {#log}", text, StringComparison.Ordinal);
        Assert.Contains("Picked up from the standup thread.\n\n# Top\n\n# Context", text, StringComparison.Ordinal);
    }

    [Fact]
    public void A_heading_cannot_place_one_of_Ochres_blocks()
    {
        var before = Lf(Legacy);
        var doc = TaskDocument.Parse(before);

        Assert.Throws<TaskEditException>(() => doc.AddSection("Repos", id: "repos"));
        Assert.Throws<TaskEditException>(() => doc.AddSection("Who's on it", id: "agents"));
        Assert.Equal(before, doc.Serialize());
    }

    [Fact]
    public void A_section_added_at_the_end_keeps_the_final_newline()
    {
        var doc = TaskDocument.Parse("---\nid: T-1\n---\n\n# Notes\nA.\n");

        doc.AddSection("More", body: "B.");

        Assert.Equal("---\nid: T-1\n---\n\n# Notes\nA.\n\n# More\nB.\n", doc.Serialize());
    }

    public static TheoryData<string, string?, string> RefusedAdds => new()
    {
        { "Another plan", "plan", "" },
        { "Second agents", "agents", "" },
        { "context", null, "" },
        { "Plan", null, "" },
        { "Log", null, "" },
        { "Sneaky {#plan}", null, "" },
        { "Repos", "repos", "text under a block" },
        { "Bad id", "Not An Id", "" },
        { "  ", null, "" },
    };

    [Theory]
    [MemberData(nameof(RefusedAdds))]
    public void Adds_that_would_confuse_the_file_are_refused_and_change_nothing(string name, string? id, string body)
    {
        var before = Lf(Marked);
        var doc = TaskDocument.Parse(before);

        Assert.Throws<TaskEditException>(() => doc.AddSection(name, id, body: body));
        Assert.Throws<TaskEditException>(() => doc.AddSection("Fine", classes: ["wide"]));
        Assert.Equal(before, doc.Serialize());
    }

    [Theory]
    [InlineData("Context")]
    [InlineData("Steps")]
    [InlineData("Acceptance criteria")]
    [InlineData("Agents")]
    [InlineData("Old plan")]
    [InlineData("Braces {in the name}")]
    public void Moving_a_section_down_and_back_up_restores_the_file_exactly(string name)
    {
        var before = Lf(Marked);
        var doc = TaskDocument.Parse(before);

        Assert.True(doc.MoveSection(name, 1));
        Assert.NotEqual(before, doc.Serialize());
        Assert.True(doc.MoveSection(name, -1));

        Assert.Equal(before, doc.Serialize());
    }

    [Fact]
    public void A_moved_section_keeps_its_meaning_and_text()
    {
        var doc = Doc(Marked);

        doc.MoveSection("Agents", -1);
        doc.MoveSection("Agents", -1);
        var reparsed = TaskDocument.Parse(doc.Serialize());

        Assert.Equal(["", "Context", "Agents", "Steps", "Acceptance criteria"], reparsed.Sections.Take(5).Select(s => s.Name));
        Assert.Equal(["p1", "p2"], reparsed.Plan.Select(p => p.Id));
        Assert.False(doc.MoveSection("Context", -1));
        Assert.False(doc.MoveSection("Log", 1));
        Assert.Throws<TaskEditException>(() => doc.MoveSection("", 1));
    }

    [Fact]
    public void Renaming_keeps_the_markers_and_changes_only_the_heading()
    {
        var before = Lf(Marked);
        var doc = TaskDocument.Parse(before);

        doc.RenameSection("Acceptance criteria", "Done when");
        var after = doc.Serialize();

        Assert.Equal(before.Replace("# Acceptance criteria {.checklist .wide}", "# Done when {.checklist .wide}", StringComparison.Ordinal), after);
        doc.RenameSection("Agents", "Who's on it");
        Assert.Contains("# Who's on it {#agents}", doc.Serialize(), StringComparison.Ordinal);
    }

    [Fact]
    public void The_plan_keeps_its_name()
    {
        var marked = Lf(Marked);
        var doc = TaskDocument.Parse(marked);
        var legacy = Doc(Legacy);
        var legacyBefore = legacy.Serialize();

        Assert.Throws<TaskEditException>(() => doc.RenameSection("Steps", "Plan of attack"));
        Assert.Throws<TaskEditException>(() => legacy.RenameSection("Plan", "Steps"));

        Assert.Equal(marked, doc.Serialize());
        Assert.Equal(legacyBefore, legacy.Serialize());
    }

    [Fact]
    public void Renames_that_would_confuse_the_file_are_refused()
    {
        var before = Lf(Marked);
        var doc = TaskDocument.Parse(before);

        Assert.Throws<TaskEditException>(() => doc.RenameSection("Context", "steps"));
        Assert.Throws<TaskEditException>(() => doc.RenameSection("Context", "Log"));
        Assert.Throws<TaskEditException>(() => doc.RenameSection("Context", "Ctx {.x}"));
        Assert.Throws<TaskEditException>(() => doc.RenameSection("Nowhere", "Fine"));
        Assert.Equal(before, doc.Serialize());
    }

    [Fact]
    public void Naming_the_untitled_text_gives_it_a_heading()
    {
        var doc = Doc(Marked);

        doc.RenameSection("", "Intro");

        Assert.Contains("---\n\n# Intro\nPicked up from the standup thread.\n\n# Context", doc.Serialize(), StringComparison.Ordinal);
    }

    [Fact]
    public void Display_hints_are_added_and_removed_keeping_unknown_ones()
    {
        var before = Lf(Marked);
        var doc = TaskDocument.Parse(before);

        Assert.True(doc.SetSectionClass("Acceptance criteria", "collapsed", true));
        Assert.Contains("# Acceptance criteria {.checklist .wide .collapsed}\n", doc.Serialize(), StringComparison.Ordinal);
        Assert.True(doc.SetSectionClass("Acceptance criteria", "collapsed", false));
        Assert.Equal(before, doc.Serialize());

        Assert.False(doc.SetSectionClass("Steps", "collapsed", true));
        Assert.Throws<TaskEditException>(() => doc.SetSectionClass("Steps", "checklist", true));
        Assert.Throws<TaskEditException>(() => doc.SetSectionClass("Context", "wide", true));
    }

    [Fact]
    public void Removing_a_section_takes_only_its_lines()
    {
        var doc = Doc(Marked);

        doc.RemoveSection("Braces {in the name}");
        doc.RemoveSection("Agents");

        var text = doc.Serialize();
        Assert.Contains("# Agents again {#agents}\n\n# Log {#log}\n", text, StringComparison.Ordinal);
        Assert.Contains("- [ ] Deep links survive sign-in\n\n# Old plan {#plan}", text, StringComparison.Ordinal);
        Assert.DoesNotContain("Kept.", text, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("---\nid: T-1\n---\n\n# Notes\nA.\n\n# More\nB.\n")]
    [InlineData("---\nid: T-1\n---\n\n# Notes\nA.\n# More\nB.\n")]
    public void Removing_the_last_section_keeps_the_final_newline(string text)
    {
        var doc = TaskDocument.Parse(text);

        doc.RemoveSection("More");

        Assert.EndsWith("# Notes\nA.\n", doc.Serialize(), StringComparison.Ordinal);
    }

    [Fact]
    public void The_plan_the_log_and_a_block_with_text_under_it_stay()
    {
        var before = Lf(Marked);
        var doc = TaskDocument.Parse(before);
        var withText = TaskDocument.Parse("---\nid: T-1\n---\n\n# Agents {#agents}\nA note under it.\n");

        Assert.Throws<TaskEditException>(() => doc.RemoveSection("Steps"));
        Assert.Throws<TaskEditException>(() => doc.RemoveSection("Log"));
        Assert.Throws<TaskEditException>(() => doc.RemoveSection(""));
        Assert.Throws<TaskEditException>(() => withText.RemoveSection("Agents"));
        Assert.Equal(before, doc.Serialize());
    }

    [Fact]
    public void A_step_added_to_a_task_with_no_plan_creates_one_at_the_top()
    {
        var doc = TaskDocument.Parse("---\nid: T-1\n---\n\nIntro.\n\n# Notes\nA.\n");

        doc.AddItem("Step");

        Assert.Equal("---\nid: T-1\n---\n\nIntro.\n\n# Plan {#plan}\n- [ ] Step {#p1}\n\n# Notes\nA.\n", doc.Serialize());
    }

    [Fact]
    public void Notes_on_a_task_without_them_go_before_the_log()
    {
        var doc = TaskDocument.Parse("---\nid: T-1\n---\n\n# Plan {#plan}\n\n# Log {#log}\n- x\n");

        doc.SetNotes("Hi");

        Assert.Equal("---\nid: T-1\n---\n\n# Plan {#plan}\n\n# Notes\nHi\n\n# Log {#log}\n- x\n", doc.Serialize());
    }

    [Fact]
    public void The_description_is_found_by_its_marker_or_its_name_and_a_second_marker_is_text()
    {
        var marked = TaskDocument.Parse("---\nid: T-1\n---\n\n# Plan {#plan}\n\n# About {#description}\nWhat.\n\n# Again {#description}\nMore.\n");
        Assert.Equal("What.", marked.Description);
        Assert.Equal(TaskSectionKind.Description, marked.Sections.Single(s => s.Name == "About").Kind);
        Assert.True(marked.Sections.Single(s => s.Name == "Again").Duplicate);

        var byName = TaskDocument.Parse("---\nid: T-1\n---\n\n# Description\nWhy.\n\n# Notes\nA.\n");
        Assert.Equal("Why.", byName.Description);
        Assert.Equal(TaskSectionKind.Free, byName.Sections.Single(s => s.Name == "Notes").Kind);
    }

    [Fact]
    public void A_description_set_on_a_task_without_one_goes_at_the_top_and_touches_nothing_else()
    {
        var doc = TaskDocument.Parse("---\nid: T-1\n---\n\nIntro.\n\n# Plan {#plan}\n- [ ] a {#p1}\n\n# Notes\nA.\n");

        doc.SetDescription("What it's for.");

        Assert.Equal("---\nid: T-1\n---\n\nIntro.\n\n# Description {#description}\nWhat it's for.\n\n# Plan {#plan}\n- [ ] a {#p1}\n\n# Notes\nA.\n", doc.Serialize());
    }

    [Fact]
    public void The_description_stays_and_its_name_is_reserved()
    {
        var before = "---\nid: T-1\n---\n\n# Description\nWhy.\n\n# Notes\nA.\n";
        var doc = TaskDocument.Parse(before);

        Assert.Throws<TaskEditException>(() => doc.RemoveSection("Description"));
        Assert.Throws<TaskEditException>(() => doc.AddSection("description"));
        Assert.Throws<TaskEditException>(() => doc.RenameSection("Notes", "Description"));
        Assert.Throws<TaskEditException>(() => doc.AddSection("Another", id: "description"));
        Assert.Throws<TaskEditException>(() => doc.RenameSection("Description", "Background"));
        Assert.Equal(before, doc.Serialize());
    }

    private const string Checklist = """
        ---
        id: T-1
        ---

        # Criteria {.checklist}
        - [ ] First
        ```
        - [ ] Not an item: inside code
        ```
          - [x] Nested and done
        1. [ ] Numbered
        > - [ ] Quoted
        - [ ]no space, so not an item
        - Plain bullet

        # Log {#log}

        """;

    [Theory]
    [InlineData(0, "- [x] First")]
    [InlineData(2, "1. [x] Numbered")]
    [InlineData(3, "> - [x] Quoted")]
    public void A_checklist_item_is_ticked_by_its_place_as_the_page_counts_them(int index, string expected)
    {
        var before = Lf(Checklist);
        var doc = TaskDocument.Parse(before);

        Assert.True(doc.SetChecklistItem("Criteria", index, true));
        var after = doc.Serialize();

        var diff = before.Split('\n').Zip(after.Split('\n')).Where(p => p.First != p.Second).ToList();
        Assert.Equal(expected, Assert.Single(diff).Second);
    }

    [Fact]
    public void Ticking_skips_code_and_refuses_what_isnt_there()
    {
        var before = Lf(Checklist);
        var doc = TaskDocument.Parse(before);

        Assert.True(doc.SetChecklistItem("Criteria", 1, false));
        Assert.Contains("  - [ ] Nested and done\n", doc.Serialize(), StringComparison.Ordinal);
        Assert.False(doc.SetChecklistItem("Criteria", 1, false));
        Assert.Contains("- [ ] Not an item: inside code\n", doc.Serialize(), StringComparison.Ordinal);

        Assert.Throws<TaskEditException>(() => doc.SetChecklistItem("Criteria", 4, true));
        Assert.Throws<TaskEditException>(() => doc.SetChecklistItem("Log", 0, true));
        Assert.Throws<TaskEditException>(() => Doc(Marked).SetChecklistItem("Steps", 0, true));
    }

    [Fact]
    public void A_duplicate_marker_is_removed_from_its_heading_only()
    {
        var before = Lf(Marked);
        var doc = TaskDocument.Parse(before);

        doc.RemoveDuplicateMarker("Old plan");

        Assert.Equal(before.Replace("# Old plan {#plan}\n", "# Old plan\n", StringComparison.Ordinal), doc.Serialize());
        Assert.Throws<TaskEditException>(() => doc.RemoveDuplicateMarker("Steps"));
        Assert.Throws<TaskEditException>(() => doc.RemoveDuplicateMarker("Context"));
    }

    /// <summary>Every line before <paramref name="from"/> and from <paramref name="until"/> on is unchanged.</summary>
    private static void AssertSameOutside(string before, string after, string from, string until)
    {
        var b = before.Split('\n');
        var a = after.Split('\n');
        var bFrom = Array.IndexOf(b, from);
        var aFrom = Array.IndexOf(a, from);
        Assert.Equal(b[..bFrom], a[..aFrom]);
        Assert.Equal(b[Array.IndexOf(b, until)..], a[Array.IndexOf(a, until)..]);
    }
}
