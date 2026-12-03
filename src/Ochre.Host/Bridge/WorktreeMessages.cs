namespace Ochre.Host.Bridge;

// Bridge shapes for a task's worktrees (ADR 0012). The kernel keeps the list on the task; the module that made a
// worktree removes it.

/// <param name="Path">The checkout's folder; also its key on the task.</param>
/// <param name="Repo">The task repo it was made from.</param>
/// <param name="Provider">The provider that made it, e.g. <c>git-worktree</c>.</param>
/// <param name="Exists">The folder is still there.</param>
/// <param name="Key">The provider's own name for it, e.g. a sprig workspace key.</param>
public sealed record WorktreeDto(string Path, string Repo, string Provider, string? Branch, string? Created, bool Exists, string? Key);

public sealed record WorktreeProviderDto(string Id, string Name);

/// <param name="Repo">One of the task's repos.</param>
/// <param name="Provider">A running provider's id, from worktrees.providers.</param>
/// <param name="Branch">An existing branch to check out, or a new one to make.</param>
public sealed record WorktreeRequest(string TaskId, string Repo, string Provider, string Branch);

/// <param name="Path">Where it will go; null when the provider picks the folder as it makes it (a sprig slot).</param>
/// <param name="NewBranch">The branch will be made from <paramref name="Base"/>; otherwise the existing one is checked out.</param>
public sealed record WorktreePlanDto(string? Path, string Branch, bool NewBranch, string? Base);

public sealed record WorktreePathRequest(string TaskId, string Path);

/// <param name="Branch">What it has checked out now; null when detached or gone.</param>
/// <param name="Changed">Uncommitted and untracked paths, lost if it's removed.</param>
/// <param name="UnpushedCommits">Commits only this branch has; lost if the branch is deleted. Null when unknown.</param>
/// <param name="RunningAgents">Agents working in the folder; it can't be removed while any are.</param>
/// <param name="ProviderRunning">The module that made it is on, so it can be removed from here.</param>
/// <param name="CanDiscardChanges">Its provider removes it with changes in it when told to; otherwise they must be committed or stashed first.</param>
/// <param name="RemoveLabel">The remove button's words, from its provider ("Give slot back").</param>
/// <param name="RemoveDescription">What removing does to the folder, from its provider.</param>
public sealed record WorktreeCheckDto(bool Exists, string? Branch, int Changed, int? UnpushedCommits, int RunningAgents, bool ProviderRunning, bool CanDiscardChanges, string RemoveLabel, string RemoveDescription);

/// <summary>A branch the task owns (ADR 0027).</summary>
public sealed record BranchDto(string Repo, string Name);

/// <summary>A checkout of a task repo on a branch the task owns, found from git's records rather than recorded.</summary>
public sealed record CheckoutDto(string Path, string Repo, string? Branch);

/// <param name="Path">An absolute path, e.g. an agent's folder.</param>
public sealed record LocateFolderRequest(string TaskId, string Path);

/// <param name="Folder">The task folder that is or holds the path, as the task spells it; null when none does.</param>
/// <param name="Worktree">That folder is a worktree or checkout rather than one of the task's repos.</param>
/// <param name="Unowned">When no task folder holds the path: the checkout of a task repo that does. Claiming its branch would make it the task's.</param>
public sealed record LocatedFolderDto(string? Folder, bool Worktree, UnownedCheckoutDto? Unowned);

/// <param name="Branch">What it has checked out; null when detached, which can't be claimed.</param>
/// <param name="IsDefault">The repo's default branch, which every task on the repo shares, so Ochre doesn't offer it.</param>
public sealed record UnownedCheckoutDto(string Path, string Repo, string? Branch, bool IsDefault);

/// <param name="Repo">One of the task's repos.</param>
/// <param name="Branch">A local branch of that repo.</param>
public sealed record ClaimBranchRequest(string TaskId, string Repo, string Branch);

/// <param name="Branch">A branch the task owns in that repo.</param>
public sealed record ReleaseBranchRequest(string TaskId, string Repo, string Branch);

/// <param name="From">A branch the task owns that the repo no longer has.</param>
/// <param name="To">A local branch of the repo, usually one <c>RenamedTo</c> suggested.</param>
public sealed record RenameBranchRequest(string TaskId, string Repo, string From, string To);

public sealed record RepoBranchesRequest(string TaskId, string Repo);

/// <param name="Owned">This task owns it already.</param>
/// <param name="OwnedBy">Other open tasks that own it.</param>
public sealed record RepoBranchDto(string Name, bool IsDefault, bool Owned, IReadOnlyList<string> OwnedBy);

/// <param name="Kind">"recorded" (a worktree the task records), "found" (on a branch the task owns) or "other".</param>
/// <param name="Label">What kind of checkout it is, from the module that manages it ("Git worktree", "Sprig slot").</param>
/// <param name="Recorded">The task's entry for it, when it records it.</param>
/// <param name="OwnedBy">For another checkout: the other open tasks that own its branch.</param>
/// <param name="NowOn">A recorded worktree has moved off the branch it was made on: what it's on now.</param>
public sealed record RepoCheckoutDto(string Path, string? Branch, bool Exists, string Kind, string Label, WorktreeDto? Recorded, IReadOnlyList<string> OwnedBy, string? NowOn);

/// <param name="Claimed">In the task's branches list, so it can be released; false for a recorded worktree's branch.</param>
/// <param name="Exists">The repo has it now.</param>
/// <param name="IsDefault">The repo's default branch, which every task on the repo shares.</param>
/// <param name="AlsoOwnedBy">Other open tasks that own it too.</param>
/// <param name="RenamedTo">When it's gone: the branches that held its last seen commit.</param>
public sealed record OwnedBranchDto(string Name, bool Claimed, bool Exists, bool IsDefault, IReadOnlyList<string> AlsoOwnedBy, IReadOnlyList<string> RenamedTo);

/// <param name="OnTask">One of the task's repos; false for the repo of a recorded worktree the task no longer lists.</param>
/// <param name="Branch">What its main checkout has checked out.</param>
public sealed record RepoViewDto(string Repo, bool OnTask, bool Exists, string? Branch, string? DefaultBranch, IReadOnlyList<RepoCheckoutDto> Checkouts, IReadOnlyList<OwnedBranchDto> Branches);

/// <param name="DiscardChanges">Remove it even with uncommitted changes (the user saw the count).</param>
/// <param name="DeleteBranch">Also delete its branch.</param>
public sealed record RemoveWorktreeRequest(string TaskId, string Path, bool DiscardChanges, bool DeleteBranch);
