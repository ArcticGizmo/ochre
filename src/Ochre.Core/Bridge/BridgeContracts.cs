namespace Ochre.Core.Bridge;

/// <summary>A message the UI may send, with its request and response records (ADR 0009).</summary>
public sealed record RequestContract(string Type, Type Request, Type Response);

/// <summary>An event the host may push to every window, with its payload record.</summary>
public sealed record EventContract(string Name, Type Payload);

public sealed record Empty;

public sealed record Ack(bool Ok = true);

/// <summary>A route by which a thing reaches a task (ADR 0027), for a warning that names it and offers its fix.</summary>
/// <param name="Route">stored, worktree, branch, jira or repo.</param>
/// <param name="Strong">A route that says the thing was made for the task, rather than only near it.</param>
/// <param name="Reason">In a few words: "folder is on its branch feature/x".</param>
/// <param name="Repo">For a folder route: the task repo it went through, for Claim.</param>
/// <param name="Branch">For a folder route: what's checked out there, when known.</param>
public sealed record TaskRouteDto(string TaskId, string Route, bool Strong, string Reason, string? Repo, string? Branch)
{
    public static TaskRouteDto From(Tasks.TaskRoute r) =>
        new(r.TaskId, r.Kind.ToString().ToLowerInvariant(), r.Strong, r.Reason, r.Repo, r.Branch);
}
