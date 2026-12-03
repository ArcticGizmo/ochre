using System.Text.Json.Serialization;
using Ochre.Core.Bridge;

namespace Ochre.Host.Bridge;

// Bridge shapes for controlled sessions. The thread is sent as a list of items addressed by index; an update carries
// only the items that changed (or a reset flag, after which the UI fetches the whole thread again).

[JsonConverter(typeof(JsonStringEnumConverter<SessionStatusDto>))]
public enum SessionStatusDto
{
    [JsonStringEnumMemberName("idle")]
    Idle,

    [JsonStringEnumMemberName("busy")]
    Busy,

    [JsonStringEnumMemberName("waiting")]
    Waiting,

    /// <summary>No process (it ended, or ran before the host restarted). Sending resumes it.</summary>
    [JsonStringEnumMemberName("dormant")]
    Dormant,
}

[JsonConverter(typeof(JsonStringEnumConverter<ItemKindDto>))]
public enum ItemKindDto
{
    [JsonStringEnumMemberName("user")]
    User,

    [JsonStringEnumMemberName("assistant")]
    Assistant,

    [JsonStringEnumMemberName("note")]
    Note,

    [JsonStringEnumMemberName("permission")]
    Permission,
}

[JsonConverter(typeof(JsonStringEnumConverter<PartKindDto>))]
public enum PartKindDto
{
    [JsonStringEnumMemberName("text")]
    Text,

    [JsonStringEnumMemberName("thinking")]
    Thinking,

    [JsonStringEnumMemberName("tool")]
    Tool,
}

[JsonConverter(typeof(JsonStringEnumConverter<ToolStatusDto>))]
public enum ToolStatusDto
{
    [JsonStringEnumMemberName("running")]
    Running,

    [JsonStringEnumMemberName("done")]
    Done,

    [JsonStringEnumMemberName("failed")]
    Failed,
}

[JsonConverter(typeof(JsonStringEnumConverter<ResolutionDto>))]
public enum ResolutionDto
{
    [JsonStringEnumMemberName("pending")]
    Pending,

    [JsonStringEnumMemberName("allowed")]
    Allowed,

    [JsonStringEnumMemberName("denied")]
    Denied,

    [JsonStringEnumMemberName("expired")]
    Expired,

    [JsonStringEnumMemberName("answeredElsewhere")]
    AnsweredElsewhere,
}

/// <param name="Description">What it was asked to do.</param>
/// <param name="Progress">Its latest progress line, for a background agent that reports one.</param>
public sealed record SubagentDto(string Description, string? Progress);

/// <param name="Reason">Why it might belong there, e.g. "folder is in ochre, branch names PROJ-142".</param>
public sealed record BindSuggestionDto(string TaskId, string Reason);

/// <param name="Id">The id the session was launched with (also its id on the task); for an observed session, its Claude id.</param>
/// <param name="TaskId">Its task; empty for a session nobody has linked (outside Ochre, or one of Ochre's started with no task).</param>
/// <param name="Name">What it's called: the name given in Ochre, else in Claude Code (/rename); null shows its folder.</param>
/// <param name="Activity">What it's doing in the current turn (the running tool, "thinking", "writing"); null when idle.</param>
/// <param name="Observed">Started outside Ochre: read-only here. Dormant then means its process has closed.</param>
/// <param name="Branch">The git branch its transcript last recorded (observed sessions).</param>
/// <param name="Suggestions">Tasks a session with no task looks like it belongs to, best first.</param>
/// <param name="Since">When its current status began, as this host saw it.</param>
/// <param name="Elsewhere">For a session on a task: routes that tie it to other tasks too (its folder is another
/// task's worktree, or on another task's branch). Empty when they agree.</param>
public sealed record SessionSummary(
    string Id,
    string TaskId,
    string Cwd,
    string? Name,
    SessionStatusDto Status,
    string StartedAt,
    string? Activity,
    IReadOnlyList<SubagentDto> Subagents,
    bool Observed,
    string? Branch,
    IReadOnlyList<BindSuggestionDto> Suggestions,
    string Since,
    IReadOnlyList<TaskRouteDto> Elsewhere);

/// <param name="Model">The model the user picked, else the one the CLI reported; empty before either.</param>
/// <param name="Effort">The effort level the user picked, or "auto".</param>
/// <param name="EffortInUse">The level it runs at, as Claude Code works it out; empty when its model takes none or isn't known.</param>
/// <param name="EffortFrom">What decided <paramref name="EffortInUse"/>.</param>
/// <param name="EffortDefault">The level it would run at with none picked.</param>
/// <param name="PermissionModeDefault">The mode Claude starts in when none is passed (settings' <c>permissions.defaultMode</c>, else "default").</param>
public sealed record SessionHeader(
    string Id,
    string TaskId,
    string Cwd,
    string? Name,
    SessionStatusDto Status,
    string Model,
    string Effort,
    string EffortInUse,
    string EffortFrom,
    string EffortDefault,
    string PermissionMode,
    string PermissionModeDefault,
    double CostUsd,
    long ContextTokens,
    int QueuedPrompts,
    string? Activity,
    IReadOnlyList<SubagentDto> Subagents,
    bool Observed,
    string? Branch,
    string Since,
    IReadOnlyList<TaskRouteDto> Elsewhere);

/// <param name="Diff">For an edit or write: the change as diff lines ("+", "-" or " " followed by the text).</param>
public sealed record AssistantPartDto(
    PartKindDto Kind,
    string Text,
    bool Streaming,
    string? ToolName,
    string? InputJson,
    ToolStatusDto? Status,
    string? Result,
    IReadOnlyList<string>? Diff);

public sealed record QuestionOptionDto(string Label, string Description);

public sealed record QuestionDto(string Question, string Header, IReadOnlyList<QuestionOptionDto> Options, bool MultiSelect);

/// <param name="Plan">For a plan approval (ExitPlanMode): the plan markdown.</param>
public sealed record PermissionDto(
    string RequestId,
    string ToolName,
    string Description,
    string InputJson,
    string? SuggestedMode,
    ResolutionDto Resolution,
    IReadOnlyList<QuestionDto>? Questions,
    string? Plan,
    string? AnswerSummary,
    string? SwitchedMode);

/// <param name="Text">User text, or a note's text.</param>
/// <param name="Error">A note reporting a failure.</param>
/// <param name="Complete">An assistant item whose turn has finished.</param>
public sealed record SessionItemDto(
    int Index,
    ItemKindDto Kind,
    string Text,
    bool Error,
    bool Complete,
    IReadOnlyList<AssistantPartDto>? Parts,
    PermissionDto? Permission);

public sealed record SessionSnapshot(SessionHeader Header, bool TurnActive, IReadOnlyList<SessionItemDto> Items);

public sealed record SessionIdRequest(string Id);

/// <param name="FirstPrompt">Sent as soon as the session starts; empty leaves it waiting for a message.</param>
/// <param name="TrustFolder">The user agreed to trust <c>Cwd</c> (asked after a <c>NeedsTrust</c> reply).</param>
/// <param name="TaskId">Null starts an agent with no task (ADR 0023).</param>
/// <param name="Name">What to call it; null shows its folder until it's renamed.</param>
public sealed record StartSessionRequest(string? TaskId, string Cwd, string? Name, string? PermissionMode, string? FirstPrompt, bool TrustFolder);

/// <param name="Name">The new name; empty goes back to the folder's name.</param>
public sealed record RenameSessionRequest(string Id, string Name);

/// <param name="NeedsTrust">Nothing started: Claude Code hasn't been told to trust the folder. Ask, then retry with TrustFolder.</param>
public sealed record StartSessionResult(string? SessionId, bool NeedsTrust);

public sealed record SendPromptRequest(string Id, string Text);

/// <param name="Model">A Claude model id such as <c>claude-opus-5-5</c>, or an alias the CLI accepts.</param>
public sealed record SetModelRequest(string Id, string Model);

/// <param name="Effort">"auto" or one of the CLI's levels (low, medium, high, xhigh, max).</param>
public sealed record SetEffortRequest(string Id, string Effort);

/// <param name="Mode">default, acceptEdits, plan or auto.</param>
public sealed record SetPermissionModeRequest(string Id, string Mode);

/// <summary>Links a session with no task to a task: one the host holds, or a past one from sessions.history.</summary>
public sealed record BindSessionRequest(string Id, string TaskId);

/// <summary>A Claude session on disk that the host doesn't hold: not running, not one of Ochre's agents, on no task.</summary>
/// <param name="Name">Its /rename name; null shows its folder.</param>
/// <param name="LastUpdated">When its transcript last changed.</param>
/// <param name="Size">The transcript's size in bytes.</param>
public sealed record PastSessionDto(string Id, string Cwd, string? Name, string LastUpdated, long Size);

public sealed record QuestionAnswerDto(string Question, IReadOnlyList<string> Labels);

/// <param name="SwitchMode">With an allow: the permission mode to switch to afterwards (the CLI's suggestion).</param>
/// <param name="Answers">For a question: the chosen option labels per question.</param>
/// <param name="DenyMessage">With a deny: what to tell Claude instead, e.g. what to change in a plan; null for the default.</param>
public sealed record RespondRequest(string Id, string RequestId, bool Allow, string? SwitchMode, IReadOnlyList<QuestionAnswerDto>? Answers, string? DenyMessage);

/// <param name="Reset">The thread changed shape; fetch it again with sessions.get.</param>
/// <param name="Items">The items that changed, by index. An index past the end is a new item.</param>
public sealed record SessionUpdateEvent(string Id, bool Reset, SessionHeader Header, bool TurnActive, IReadOnlyList<SessionItemDto> Items);
