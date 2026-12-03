using System.Text.Json.Serialization;

namespace Ochre.Host.Bridge;

// Bridge shapes for tasks. Deliberately separate from Ochre.Core.Tasks so the UI contract changes only on purpose.

[JsonConverter(typeof(JsonStringEnumConverter<TaskStateDto>))]
public enum TaskStateDto
{
    [JsonStringEnumMemberName("backlog")]
    Backlog,

    [JsonStringEnumMemberName("active")]
    Active,

    [JsonStringEnumMemberName("parked")]
    Parked,

    [JsonStringEnumMemberName("done")]
    Done,
}

/// <param name="FileProblem">Why the task's file can't be read right now, or null. A task whose file has never been readable since Ochre started is listed with what could be picked out of it (its id, and its title and state where they can be found) and nothing else.</param>
/// <param name="File">The task's file, for opening it as text (the editor's task-file folder is its directory).</param>
/// <param name="Branches">The branches the task owns, written in its file (ADR 0027).</param>
/// <param name="Checkouts">Checkouts of the task's repos on branches it owns that it doesn't record: also its folders.</param>
public sealed record TaskListItem(
    string Id,
    string Title,
    TaskStateDto State,
    string? Updated,
    int PlanDone,
    int PlanTotal,
    string? NextStep,
    string? ParkNote,
    string? ParkedAt,
    IReadOnlyList<LinkDto> Links,
    IReadOnlyList<SessionRefDto> Sessions,
    IReadOnlyList<string> Repos,
    IReadOnlyList<WorktreeDto> Worktrees,
    IReadOnlyList<BranchDto> Branches,
    IReadOnlyList<CheckoutDto> Checkouts,
    string? FileProblem,
    string File);

/// <param name="Id">The step's id (<c>p3</c>); for a step typed into the file without one yet, its place among the plan's steps (<c>@2</c>), which the host turns into an id when the step is changed.</param>
public sealed record PlanItemDto(string Id, string Text, bool Done, IReadOnlyList<PlanItemDto> Children);

public sealed record LinkDto(string Id, string Kind, string Ref, string? Title, string? Summary);

/// <param name="Name">The name the user gave the agent; null shows its folder.</param>
public sealed record SessionRefDto(string Id, string Cwd, string Binding, string? Name);

public sealed record ParkDto(string At, string Note);

[JsonConverter(typeof(JsonStringEnumConverter<TaskSectionKindDto>))]
public enum TaskSectionKindDto
{
    [JsonStringEnumMemberName("free")]
    Free,

    [JsonStringEnumMemberName("description")]
    Description,

    [JsonStringEnumMemberName("plan")]
    Plan,

    [JsonStringEnumMemberName("log")]
    Log,

    [JsonStringEnumMemberName("block")]
    Block,
}

/// <summary>One section of the task's body, in file order (ADR 0016).</summary>
/// <param name="Name">The heading without its markers; empty for the untitled text at the top.</param>
/// <param name="Id">The reserved id that gives the section its meaning, e.g. <c>plan</c> or <c>agents</c>.</param>
/// <param name="Classes">Display hints, e.g. <c>collapsed</c>, <c>checklist</c>; unknown ones too.</param>
/// <param name="Body">Markdown, for a free section; the raw lines for the others.</param>
/// <param name="Duplicate">A second description, plan, log or block marker, shown as free text.</param>
public sealed record TaskSectionDto(string Name, string? Id, IReadOnlyList<string> Classes, TaskSectionKindDto Kind, string Body, bool Duplicate);

/// <param name="Sections">The body's sections in file order; the plan's steps are in <see cref="Plan"/>.</param>
/// <param name="AgentChangedNotes">An agent added to the section called Notes since the user last reviewed.</param>
/// <param name="FileProblem">Why the file on disk can't be read right now (broken in an editor); the rest is the last version that could be. Null when it's fine.</param>
public sealed record TaskDetail(
    string Id,
    string Title,
    TaskStateDto State,
    string? Created,
    string? Updated,
    IReadOnlyList<string> Repos,
    IReadOnlyList<WorktreeDto> Worktrees,
    IReadOnlyList<LinkDto> Links,
    IReadOnlyList<SessionRefDto> Sessions,
    ParkDto? Park,
    IReadOnlyList<PlanItemDto> Plan,
    string PlanText,
    IReadOnlyList<TaskSectionDto> Sections,
    IReadOnlyList<string> Log,
    IReadOnlyList<string> AgentChangedItems,
    bool AgentChangedNotes,
    IReadOnlyList<string> ParkingWaitingFor,
    string? FileProblem);

/// <param name="Note">Your own note; the agents' notes are added below it, one line each.</param>
public sealed record ParkTaskRequest(string Id, string? Note);

public sealed record TaskIdRequest(string Id);

/// <param name="Description">Becomes the task's Description section.</param>
public sealed record CreateTaskRequest(string Title, string? Description, IReadOnlyList<string>? Repos);

/// <summary>Only the fields that are present change. Section text changes through the section messages.</summary>
public sealed record UpdateTaskRequest(string Id, string? Title, IReadOnlyList<string>? Repos);

// Sections are named by their heading (case doesn't matter); an empty name is the untitled text at the top.

/// <param name="Expected">The text the edit started from; the save is refused if the section no longer has it. Null overwrites.</param>
public sealed record SectionTextRequest(string Id, string Name, string Text, string? Expected);

/// <param name="SectionId">A reserved id (<c>plan</c>, <c>agents</c>, a module's) to place that block; absent for text.</param>
/// <param name="After">The section to add it after; empty for the top; absent for just before the log.</param>
public sealed record AddSectionRequest(string Id, string Name, string? SectionId, IReadOnlyList<string>? Classes, string? After, string? Text);

public sealed record RenameSectionRequest(string Id, string Name, string NewName);

/// <param name="Direction">-1 moves it up, 1 down.</param>
public sealed record MoveSectionRequest(string Id, string Name, int Direction);

public sealed record SectionClassRequest(string Id, string Name, string Class, bool On);

public sealed record SectionRequest(string Id, string Name);

/// <param name="Index">The item's place among the section's task-list items, as the page numbers its boxes.</param>
public sealed record ChecklistItemRequest(string Id, string Name, int Index, bool Done);

public sealed record SetStateRequest(string Id, TaskStateDto State);

public sealed record CheckItemRequest(string Id, string ItemId, bool Done);

public sealed record AddItemRequest(string Id, string Text, string? ParentId);

public sealed record TaskChangedEvent(string Id);
