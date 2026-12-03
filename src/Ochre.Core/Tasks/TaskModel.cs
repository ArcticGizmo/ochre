namespace Ochre.Core.Tasks;

public enum TaskState
{
    Backlog,
    Active,
    Parked,
    Done,
}

public sealed record TaskLink(string Id, string Kind, string Ref, string? Title, string? Summary);

/// <param name="Binding">"launched" (started from the task) or "confirmed" (an observed session the user bound).</param>
/// <param name="Name">The name the user gave the agent (ADR 0023); null shows its folder.</param>
public sealed record TaskSessionRef(string Id, string Cwd, string? ConfigDir, string Binding, string? Name);

public sealed record ParkNote(DateTimeOffset At, string Note);

/// <summary>A checkout made for the task by a worktree provider (ADR 0012).</summary>
/// <param name="Path">The checkout's folder; also its key on the task.</param>
/// <param name="Repo">The task repo it was made from.</param>
/// <param name="Provider">The provider that made it and can remove it (<c>git-worktree</c>).</param>
/// <param name="Branch">The branch checked out there, as created.</param>
/// <param name="Key">The provider's own name for it, e.g. a sprig workspace key (<c>shop/2</c>).</param>
public sealed record TaskWorktree(string Path, string Repo, string Provider, string? Branch, DateTimeOffset? Created, string? Key = null);

/// <summary>A branch the task owns (ADR 0027): any checkout of <paramref name="Repo"/> on it is one of the task's folders.</summary>
/// <param name="Seen">The commit last seen at the branch's tip, to suggest where it went if the name disappears.</param>
public sealed record TaskBranch(string Repo, string Name, string? Seen);

/// <param name="Line">Index of the item's line in the task body; only valid for the document it came from.</param>
public sealed record PlanItem(string? Id, string Text, bool Done, int Indent, int Line, IReadOnlyList<PlanItem> Children)
{
    public IEnumerable<PlanItem> SelfAndDescendants()
    {
        yield return this;
        foreach (var child in Children)
        foreach (var item in child.SelfAndDescendants())
            yield return item;
    }
}

public sealed record LogEntry(string Text);

/// <summary>The list view of a task: enough to sort, filter and show "where was I".</summary>
public sealed record TaskSummary(
    string Id,
    string Title,
    TaskState State,
    DateTimeOffset? Updated,
    int? Order,
    int PlanDone,
    int PlanTotal,
    string? NextStep,
    string? ParkNote,
    DateTimeOffset? ParkedAt,
    IReadOnlyList<TaskLink> Links,
    IReadOnlyList<TaskSessionRef> Sessions,
    IReadOnlyList<string> Repos,
    IReadOnlyList<TaskWorktree> Worktrees,
    IReadOnlyList<TaskBranch> Branches);

public sealed class TaskFormatException(string message) : Exception(message);

/// <summary>A task whose file can't be read and never could be since Ochre started (see <see cref="TaskStore.Unreadable"/>).</summary>
/// <param name="Title">Picked out of the file's <c>title:</c> line, if it has one.</param>
/// <param name="State">From its <c>state:</c> line, else Backlog.</param>
public sealed record UnreadableTask(string Id, string Problem, string? Title, TaskState State);

/// <summary>An edit the task file can't take as asked; the message says why, in words fit to show the user.</summary>
public sealed class TaskEditException(string message) : Exception(message);

/// <summary>What a section of a task's body is for (ADR 0016).</summary>
public enum TaskSectionKind
{
    /// <summary>Markdown the user owns, shown as written.</summary>
    Free,
    /// <summary>What the task is, in the user's words: markdown like a free section, always first on the page and never removed.</summary>
    Description,
    Plan,
    Log,
    /// <summary>Places the live block its <see cref="TaskSection.Id"/> names (agents, repos, a module's block).</summary>
    Block,
}

/// <param name="Name">The heading without its markers; empty for the untitled text before the first heading.</param>
/// <param name="Id">The reserved id in the heading (<c>{#plan}</c> gives <c>plan</c>), if any.</param>
/// <param name="Classes">Display hints in the heading (<c>{.collapsed}</c> gives <c>collapsed</c>), known or not.</param>
/// <param name="Body">The section's text with its leading and trailing blank lines left out.</param>
/// <param name="Duplicate">The id of a description, plan, log or block that an earlier section already has; shown as free text.</param>
public sealed record TaskSection(string Name, string? Id, IReadOnlyList<string> Classes, TaskSectionKind Kind, string Body, bool Duplicate);
