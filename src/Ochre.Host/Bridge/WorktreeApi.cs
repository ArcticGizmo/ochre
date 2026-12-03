using System.Globalization;
using Ochre.Core.Bridge;
using Ochre.Core.Modules;
using Ochre.Core.Sessions;
using Ochre.Core.Tasks;

namespace Ochre.Host.Bridge;

/// <summary>
/// A task's worktrees (ADR 0012). The renderer names only a task, one of its repos, a provider and a branch; the
/// folder comes from the provider, and removal acts only on a worktree the task records.
/// </summary>
internal static class WorktreeApi
{
    private const string UserAuthor = "user";
    private const int MaxBranch = 100;

    public static void Register(BridgeDispatcher bridge, TaskStore store, ModuleHost modules, SessionManager sessions)
    {
        var j = AppJson.Default;

        bridge.Handle("worktrees.providers", j.Empty, j.IReadOnlyListWorktreeProviderDto, _ =>
            (IReadOnlyList<WorktreeProviderDto>)modules.WorktreeProviders.Select(p => new WorktreeProviderDto(p.Id, p.Name)).ToList());

        bridge.Handle("worktrees.plan", j.WorktreeRequest, j.WorktreePlanDto, async r =>
        {
            var (_, repo, provider, branch) = Check(r, store, modules);
            var plan = await Refusing(() => provider.PlanAsync(repo, branch, CancellationToken.None)).ConfigureAwait(true);
            return new WorktreePlanDto(plan.Path, plan.Branch, plan.NewBranch, plan.Base);
        });

        bridge.Handle("worktrees.create", j.WorktreeRequest, j.WorktreeDto, async r =>
        {
            var (id, repo, provider, branch) = Check(r, store, modules);
            var plan = await Refusing(() => provider.CreateAsync(repo, branch, CancellationToken.None)).ConfigureAwait(true);
            var path = plan.Path ?? throw new BridgeRejectException($"{provider.Name} made the checkout but didn't say where");
            var worktree = new TaskWorktree(path, repo, provider.Id, plan.Branch, DateTimeOffset.UtcNow, plan.Key);
            try
            {
                await store.UpdateAsync(id, UserAuthor, doc =>
                {
                    doc.AddWorktree(worktree);
                    return $"added worktree {plan.Branch} ({provider.Id})";
                }).ConfigureAwait(true);
            }
            catch (Exception ex) when (ex is KeyNotFoundException or TaskFormatException)
            {
                throw new BridgeRejectException($"the worktree was made at {path}, but the task couldn't record it: {ex.Message}");
            }
            TaskFolders.Forget(repo);
            return ToDto(worktree);
        });

        bridge.Handle("worktrees.check", j.WorktreePathRequest, j.WorktreeCheckDto, async r =>
        {
            var worktree = Find(r.TaskId, r.Path, store);
            var agents = RunningAgentsIn(worktree.Path, sessions);
            if (modules.WorktreeProvider(worktree.Provider) is not { } provider)
                return new WorktreeCheckDto(Directory.Exists(worktree.Path), worktree.Branch, 0, null, agents, false, false, "Remove", "");
            var check = await Refusing(() => provider.CheckAsync(worktree, CancellationToken.None)).ConfigureAwait(true);
            return new WorktreeCheckDto(check.Exists, check.Branch, check.Changed, check.UnpushedCommits, agents, true, check.CanDiscardChanges, provider.RemoveLabel, provider.RemoveDescription);
        });

        bridge.Handle("worktrees.remove", j.RemoveWorktreeRequest, j.Ack, async r =>
        {
            var worktree = Find(r.TaskId, r.Path, store);
            var provider = modules.WorktreeProvider(worktree.Provider)
                ?? throw new BridgeRejectException($"nothing that can remove a {worktree.Provider} checkout is running; turn its module on");
            if (RunningAgentsIn(worktree.Path, sessions) > 0) throw new BridgeRejectException("agents are working in this folder; stop them first");
            await Refusing(async () =>
            {
                await provider.RemoveAsync(worktree, r.DiscardChanges, r.DeleteBranch, CancellationToken.None).ConfigureAwait(false);
                return 0;
            }).ConfigureAwait(true);
            try
            {
                await store.UpdateAsync(r.TaskId, UserAuthor, doc =>
                    doc.RemoveWorktree(worktree.Path) ? $"removed worktree {worktree.Branch ?? worktree.Path}{(r.DeleteBranch ? " and its branch" : "")}" : null).ConfigureAwait(true);
            }
            catch (Exception ex) when (ex is KeyNotFoundException or TaskFormatException)
            {
                throw new BridgeRejectException($"the worktree was removed, but the task couldn't be updated: {ex.Message}");
            }
            TaskFolders.Forget(worktree.Repo);
            return new Ack();
        });

        bridge.Handle("worktrees.existing", j.ExistingWorktreesRequest, j.ExistingWorktreesDto, async r =>
        {
            var (doc, repo) = TaskRepo(r.TaskId, r.Repo, store);
            var (found, problems) = await Existing(doc, repo, modules).ConfigureAwait(true);
            return new ExistingWorktreesDto(
                found.Select(c => new ExistingWorktreeDto(c.Worktree.Path, c.Worktree.Branch, c.Provider.Id, c.Provider.Name, c.Worktree.Key, c.Worktree.Unavailable)).ToList(),
                problems);
        });

        // The folder must be one the providers list for the repo now: the renderer only picks from that list.
        bridge.Handle("worktrees.link", j.LinkWorktreeRequest, j.WorktreeDto, async r =>
        {
            var (doc, repo) = TaskRepo(r.TaskId, r.Repo, store);
            var (found, problems) = await Existing(doc, repo, modules).ConfigureAwait(true);
            if (problems.Count > 0) throw new BridgeRejectException($"not every kind of worktree could be checked, so this one can't be linked yet: {problems[0]}");
            var pick = found.FirstOrDefault(c => ExistingWorktrees.SamePath(c.Worktree.Path, r.Path))
                ?? throw new BridgeRejectException("that folder isn't a worktree of this repo that the task can link");
            if (pick.Worktree.Unavailable is { } why) throw new BridgeRejectException($"it can't be linked: {why}");
            var worktree = new TaskWorktree(pick.Worktree.Path, repo, pick.Provider.Id, pick.Worktree.Branch, DateTimeOffset.UtcNow, pick.Worktree.Key);
            try
            {
                await store.UpdateAsync(r.TaskId, UserAuthor, d =>
                {
                    if (d.Worktrees.Any(w => ExistingWorktrees.SamePath(w.Path, worktree.Path))) return null;
                    d.AddWorktree(worktree);
                    return $"linked worktree {worktree.Branch ?? worktree.Path} ({pick.Provider.Id})";
                }).ConfigureAwait(true);
            }
            catch (Exception ex) when (ex is KeyNotFoundException or TaskFormatException)
            {
                throw new BridgeRejectException($"the task couldn't record the worktree: {ex.Message}");
            }
            return ToDto(worktree);
        });

        // Where the page should take a path (an agent's folder): the task folder holding it, or the checkout of a task
        // repo whose branch a claim would add. Fresh from disk, since the page's task list may be a moment old.
        bridge.Handle("tasks.locateFolder", j.LocateFolderRequest, j.LocatedFolderDto, async r =>
        {
            if (!TaskStore.IsTaskId(r.TaskId)) throw new BridgeRejectException("invalid task id");
            var doc = store.Get(r.TaskId) ?? throw new BridgeRejectException("no such task");
            if (r.Path.Length is 0 or > 1024 || !Path.IsPathFullyQualified(r.Path)) throw new BridgeRejectException("not a full path");
            return await Task.Run(() =>
            {
                if (TaskFolders.Holding(TaskFolders.Of(doc), r.Path) is { } folder)
                    return new LocatedFolderDto(folder.Path, folder.Kind != TaskFolderKind.Repo, null);
                return new LocatedFolderDto(null, false,
                    TaskFolders.Unowned(doc.Repos, r.Path) is { } c ? new UnownedCheckoutDto(c.Path, c.Repo, c.Branch, c.IsDefault) : null);
            }).ConfigureAwait(true);
        });

        // A claim names one of the task's repos and a branch that exists in it now; the host records the tip it saw.
        bridge.Handle("tasks.claimBranch", j.ClaimBranchRequest, j.Ack, async r =>
        {
            var (_, repo) = TaskRepo(r.TaskId, r.Repo, store);
            if (!Core.Git.GitWorktreeScanner.IsValidBranchName(r.Branch)) throw new BridgeRejectException("that isn't a branch name");
            var tip = await Task.Run(() => Core.Git.GitWorktreeScanner.BranchTip(repo, r.Branch)).ConfigureAwait(true)
                ?? throw new BridgeRejectException($"{Path.GetFileName(repo)} has no branch {r.Branch}");
            try
            {
                await store.UpdateAsync(r.TaskId, UserAuthor, d =>
                    d.AddBranch(new TaskBranch(repo, r.Branch, tip)) ? $"claimed branch {r.Branch} in {Path.GetFileName(repo)}" : null).ConfigureAwait(true);
            }
            catch (Exception ex) when (ex is KeyNotFoundException or TaskFormatException)
            {
                throw new BridgeRejectException($"the task couldn't record the branch: {ex.Message}");
            }
            TaskFolders.Forget(repo);
            return new Ack();
        });

        bridge.Handle("worktrees.unlink", j.WorktreePathRequest, j.Ack, async r =>
        {
            var worktree = Find(r.TaskId, r.Path, store);
            try
            {
                await store.UpdateAsync(r.TaskId, UserAuthor, d =>
                    d.RemoveWorktree(worktree.Path) ? $"unlinked worktree {worktree.Branch ?? worktree.Path}; its folder stays" : null).ConfigureAwait(true);
            }
            catch (Exception ex) when (ex is KeyNotFoundException or TaskFormatException)
            {
                throw new BridgeRejectException($"the task couldn't be updated: {ex.Message}");
            }
            return new Ack();
        });
    }

    public static WorktreeDto ToDto(TaskWorktree w) =>
        new(w.Path, w.Repo, w.Provider, w.Branch, w.Created?.UtcDateTime.ToString("O", CultureInfo.InvariantCulture), Directory.Exists(w.Path), w.Key);

    private static (TaskDocument Doc, string Repo) TaskRepo(string taskId, string repo, TaskStore store)
    {
        if (!TaskStore.IsTaskId(taskId)) throw new BridgeRejectException("invalid task id");
        var doc = store.Get(taskId) ?? throw new BridgeRejectException("no such task");
        var match = doc.Repos.FirstOrDefault(x => string.Equals(x, repo, StringComparison.OrdinalIgnoreCase))
            ?? throw new BridgeRejectException("choose one of the task's repos");
        return (doc, match);
    }

    // Every running provider's answer, merged so each folder has one owner; a provider that can't answer is a problem
    // rather than a failure, so the others still show.
    private sealed record Found(IWorktreeProvider Provider, ExistingWorktree Worktree);

    private static async Task<(IReadOnlyList<Found> Found, IReadOnlyList<string> Problems)> Existing(
        TaskDocument doc, string repo, ModuleHost modules)
    {
        var providers = modules.WorktreeProviders;
        var listed = new List<ClaimedWorktree>();
        var problems = new List<string>();
        foreach (var p in providers)
        {
            try
            {
                var found = await p.ExistingAsync(repo, CancellationToken.None).ConfigureAwait(true);
                listed.AddRange(found.Select(w => new ClaimedWorktree(p.Id, w)));
            }
            catch (WorktreeException ex)
            {
                problems.Add($"{p.Name}: {ex.Message}");
            }
        }
        var merged = ExistingWorktrees.Merge(listed, TaskFolders.Of(doc).Select(f => f.Path));
        return (merged.Select(c => new Found(providers.First(p => p.Id == c.Provider), c.Worktree)).ToList(), problems);
    }

    private static (string Id, string Repo, IWorktreeProvider Provider, string Branch) Check(WorktreeRequest r, TaskStore store, ModuleHost modules)
    {
        var (_, repo) = TaskRepo(r.TaskId, r.Repo, store);
        var provider = modules.WorktreeProvider(r.Provider) ?? throw new BridgeRejectException("that kind of worktree isn't available");
        var branch = r.Branch.Trim();
        if (branch.Length == 0 || branch.Length > MaxBranch) throw new BridgeRejectException($"a branch name is 1 to {MaxBranch} characters");
        return (r.TaskId, repo, provider, branch);
    }

    private static TaskWorktree Find(string taskId, string path, TaskStore store)
    {
        if (!TaskStore.IsTaskId(taskId)) throw new BridgeRejectException("invalid task id");
        var doc = store.Get(taskId) ?? throw new BridgeRejectException("no such task");
        return doc.Worktrees.FirstOrDefault(w => string.Equals(w.Path, path, StringComparison.OrdinalIgnoreCase))
            ?? throw new BridgeRejectException("the task has no such worktree");
    }

    private static int RunningAgentsIn(string folder, SessionManager sessions) =>
        sessions.All.Count(s =>
        {
            bool running;
            lock (s.Gate) running = s.Observed ? s.ObservedStatus != "closed" : !s.Dormant;
            return running && BindSuggestions.IsInside(s.Cwd, folder);
        });

    private static async Task<T> Refusing<T>(Func<Task<T>> action)
    {
        try
        {
            return await action().ConfigureAwait(false);
        }
        catch (WorktreeException ex)
        {
            throw new BridgeRejectException(ex.Message);
        }
    }
}
