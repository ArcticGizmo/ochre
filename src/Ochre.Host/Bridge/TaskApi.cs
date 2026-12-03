using Ochre.Core.Bridge;
using Ochre.Core.Sessions;
using Ochre.Core.Tasks;

namespace Ochre.Host.Bridge;

/// <summary>
/// Task messages from the UI. The UI acts as the user, so it may do what agents may not (change state, edit
/// sections); every input is still validated here because the renderer is untrusted.
/// </summary>
internal static class TaskApi
{
    private const string UserAuthor = "user";
    private const int MaxTitle = 200;
    private const int MaxItemText = 500;
    private const int MaxNotes = 100_000;
    private const int MaxRepos = 20;

    // The page recognises this refusal by its opening words and offers to overwrite or discard (ui/src/tasks/sections.tsx).
    private const string SectionConflict = "This section changed while you were editing it (an agent, another window or an editor). Save yours over it, or discard yours to see theirs.";

    public static void Register(BridgeDispatcher bridge, TaskStore store, ParkCoordinator parking)
    {
        var j = AppJson.Default;
        TaskDetail Detail(string id, TaskDocument doc) => ToDetail(id, doc, parking.WaitingFor(id), store.FileProblem(id));

        bridge.Handle("tasks.park", j.ParkTaskRequest, j.Ack, async r =>
        {
            if (r.Note is { Length: > MaxNotes }) throw new BridgeRejectException("note too long");
            var doc = store.Get(ValidId(r.Id)) ?? throw new BridgeRejectException("no such task");
            if (doc.State is TaskState.Parked or TaskState.Done) throw new BridgeRejectException($"the task is already {doc.State.ToString().ToLowerInvariant()}");
            try
            {
                // Returns once the task is Parked; collecting the agents' notes carries on and shows as it lands.
                _ = await parking.ParkAsync(r.Id, r.Note).ConfigureAwait(true);
            }
            catch (TaskFormatException ex)
            {
                throw new BridgeRejectException(Unreadable(ex.Message));
            }
            return new Ack();
        });

        // Tasks whose files can't be read are listed too, so a mangled file never just disappears from the list.
        bridge.Handle("tasks.list", j.Empty, j.IReadOnlyListTaskListItem, _ =>
            (IReadOnlyList<TaskListItem>)store.List().Select(s => ToListItem(s, store))
                .Concat(store.Unreadable().Select(u => Unreadable(u, store)))
                .OrderBy(t => t.Id, StringComparer.OrdinalIgnoreCase)
                .ToList());

        bridge.Handle("tasks.get", j.TaskIdRequest, j.TaskDetail, r =>
            Detail(r.Id, store.Get(ValidId(r.Id)) ?? throw new BridgeRejectException(store.FileProblem(r.Id) is { } problem ? Unreadable(problem) : "no such task")));

        bridge.Handle("tasks.create", j.CreateTaskRequest, j.TaskDetail, async r =>
        {
            var title = Text(r.Title, MaxTitle, "title");
            if (r.Description is { Length: > MaxNotes }) throw new BridgeRejectException("description too long");
            var repos = r.Repos is null ? [] : ValidRepos(r.Repos);
            string id;
            try
            {
                id = await store.CreateAsync(title, UserAuthor, doc =>
                {
                    if (!string.IsNullOrWhiteSpace(r.Description)) doc.SetDescription(r.Description);
                    if (repos.Count > 0) doc.SetRepos(repos);
                }).ConfigureAwait(true);
            }
            catch (TaskEditException ex)
            {
                throw new BridgeRejectException(ex.Message);
            }
            return Detail(id, store.Get(id)!);
        });

        bridge.Handle("tasks.delete", j.TaskIdRequest, j.Ack, async r =>
        {
            try
            {
                await store.DeleteAsync(ValidId(r.Id), UserAuthor).ConfigureAwait(true);
            }
            catch (KeyNotFoundException)
            {
                throw new BridgeRejectException("no such task");
            }
            return new Ack();
        });

        bridge.Handle("tasks.update", j.UpdateTaskRequest, j.TaskDetail, r => Update(store, Detail, r.Id, doc =>
        {
            var changes = new List<string>();
            if (r.Title is not null && Text(r.Title, MaxTitle, "title") is var title && title != doc.Title)
            {
                doc.Title = title;
                changes.Add("renamed");
            }
            if (r.Repos is { } repos)
            {
                var clean = ValidRepos(repos);
                if (!clean.SequenceEqual(doc.Repos, StringComparer.Ordinal))
                {
                    doc.SetRepos(clean);
                    changes.Add("set repos");
                }
            }
            return changes.Count == 0 ? null : string.Join(", ", changes);
        }));

        // Section edits (ADR 0016). The rules (no single # line in a body, one plan, unique names) live in TaskDocument and
        // come back as TaskEditException, which Update turns into a refusal the page shows as it is.
        bridge.Handle("tasks.setSectionText", j.SectionTextRequest, j.TaskDetail, r => Update(store, Detail, r.Id, doc =>
        {
            if (r.Text.Length > MaxNotes) throw new BridgeRejectException("the text is too long");
            var current = doc.Sections.FirstOrDefault(s => SameName(s.Name, r.Name))?.Body ?? "";
            if (Normalised(r.Text) == Normalised(current)) return null;
            if (r.Expected is { } expected && Normalised(expected) != Normalised(current)) throw new BridgeRejectException(SectionConflict);
            doc.SetSectionBody(r.Name, r.Text);
            return $"edited {Called(r.Name)}";
        }));

        bridge.Handle("tasks.addSection", j.AddSectionRequest, j.TaskDetail, r => Update(store, Detail, r.Id, doc =>
        {
            if (r.Text is { Length: > MaxNotes }) throw new BridgeRejectException("the text is too long");
            if (r.Classes is { Count: > 8 }) throw new BridgeRejectException("too many display options");
            doc.AddSection(r.Name, r.SectionId, r.Classes, r.After, r.Text ?? "");
            return $"added section {r.Name.Trim()}";
        }));

        bridge.Handle("tasks.renameSection", j.RenameSectionRequest, j.TaskDetail, r => Update(store, Detail, r.Id, doc =>
        {
            if (SameName(r.Name, r.NewName) && r.Name.Trim() == r.NewName.Trim()) return null;
            doc.RenameSection(r.Name, r.NewName);
            return $"renamed {Called(r.Name)} to {r.NewName.Trim()}";
        }));

        bridge.Handle("tasks.moveSection", j.MoveSectionRequest, j.TaskDetail, r => Update(store, Detail, r.Id, doc =>
        {
            if (r.Direction is not (-1 or 1)) throw new BridgeRejectException("direction is -1 or 1");
            return doc.MoveSection(r.Name, r.Direction) ? $"moved {Called(r.Name)} {(r.Direction < 0 ? "up" : "down")}" : null;
        }));

        bridge.Handle("tasks.setSectionClass", j.SectionClassRequest, j.TaskDetail, r => Update(store, Detail, r.Id, doc =>
            doc.SetSectionClass(r.Name, r.Class, r.On) ? $"{(r.On ? "set" : "cleared")} {r.Class} on {Called(r.Name)}" : null));

        bridge.Handle("tasks.removeSection", j.SectionRequest, j.TaskDetail, r => Update(store, Detail, r.Id, doc =>
        {
            doc.RemoveSection(r.Name);
            return $"removed section {r.Name.Trim()}";
        }));

        bridge.Handle("tasks.setChecklistItem", j.ChecklistItemRequest, j.TaskDetail, r => Update(store, Detail, r.Id, doc =>
        {
            if (r.Index is < 0 or > 10_000) throw new BridgeRejectException("no such item");
            return doc.SetChecklistItem(r.Name, r.Index, r.Done) ? $"{(r.Done ? "ticked" : "unticked")} item {r.Index + 1} in {Called(r.Name)}" : null;
        }));

        bridge.Handle("tasks.removeDuplicateMarker", j.SectionRequest, j.TaskDetail, r => Update(store, Detail, r.Id, doc =>
        {
            doc.RemoveDuplicateMarker(r.Name);
            return $"removed a second marker from {Called(r.Name)}";
        }));

        bridge.Handle("tasks.setState", j.SetStateRequest, j.TaskDetail, r => Update(store, Detail, r.Id, doc =>
        {
            var state = FromDto(r.State);
            if (doc.State == state) return null;
            doc.State = state;
            return $"set state {state.ToString().ToLowerInvariant()}";
        }));

        bridge.Handle("plan.check", j.CheckItemRequest, j.TaskDetail, r => Update(store, Detail, r.Id, doc =>
        {
            var itemId = ItemId(doc, r.ItemId) ?? throw new BridgeRejectException("no such plan item");
            return doc.SetItemDone(itemId, r.Done) ? $"{(r.Done ? "checked" : "unchecked")} {itemId}" : null;
        }));

        bridge.Handle("tasks.reviewAgentChanges", j.TaskIdRequest, j.TaskDetail, r => Update(store, Detail, r.Id, doc =>
        {
            var pending = AgentChanges.Unreviewed(doc);
            return pending.PlanItems.Count == 0 && !pending.Notes ? null : AgentChanges.ReviewedMessage;
        }));

        bridge.Handle("plan.add", j.AddItemRequest, j.TaskDetail, r => Update(store, Detail, r.Id, doc =>
        {
            var text = Text(r.Text, MaxItemText, "step");
            var parentId = r.ParentId is { } parent ? ItemId(doc, parent) ?? throw new BridgeRejectException("no such plan item") : null;
            return $"added {doc.AddItem(text, parentId)}";
        }));
    }

    private static async ValueTask<TaskDetail> Update(TaskStore store, Func<string, TaskDocument, TaskDetail> detail, string id, Func<TaskDocument, string?> mutate)
    {
        try
        {
            var doc = await store.UpdateAsync(ValidId(id), UserAuthor, mutate).ConfigureAwait(true);
            return detail(id, doc);
        }
        catch (KeyNotFoundException)
        {
            throw new BridgeRejectException("no such task");
        }
        catch (TaskFormatException ex)
        {
            throw new BridgeRejectException(Unreadable(ex.Message));
        }
        catch (TaskEditException ex)
        {
            throw new BridgeRejectException(ex.Message);
        }
    }

    private static string ValidId(string id) =>
        TaskStore.IsTaskId(id) ? id : throw new BridgeRejectException("invalid task id");

    private static string Text(string value, int max, string what)
    {
        var trimmed = value.Trim();
        if (trimmed.Length == 0) throw new BridgeRejectException($"{what} is empty");
        if (trimmed.Length > max) throw new BridgeRejectException($"{what} is longer than {max} characters");
        return trimmed;
    }

    private static List<string> ValidRepos(IReadOnlyList<string> repos)
    {
        if (repos.Count > MaxRepos) throw new BridgeRejectException($"at most {MaxRepos} repos");
        var clean = new List<string>();
        foreach (var repo in repos)
        {
            var path = repo.Trim();
            if (path.Length == 0) continue;
            if (path.Length > 1024 || !Path.IsPathFullyQualified(path)) throw new BridgeRejectException($"not an absolute path: {path}");
            // One spelling per folder (separators, "..", a trailing slash), so matching and display agree.
            path = Path.TrimEndingDirectorySeparator(Path.GetFullPath(path));
            if (!clean.Contains(path, StringComparer.OrdinalIgnoreCase)) clean.Add(path);
        }
        return clean;
    }

    private static bool SameName(string a, string b) => a.Trim().Equals(b.Trim(), StringComparison.OrdinalIgnoreCase);

    private static string Called(string name) => name.Trim().Length == 0 ? "the untitled text" : name.Trim();

    private static string Normalised(string text) => text.Replace("\r\n", "\n", StringComparison.Ordinal).Trim();

    private static TaskSectionDto ToDto(TaskSection s) => new(s.Name, s.Id, s.Classes, s.Kind switch
    {
        TaskSectionKind.Description => TaskSectionKindDto.Description,
        TaskSectionKind.Plan => TaskSectionKindDto.Plan,
        TaskSectionKind.Log => TaskSectionKindDto.Log,
        TaskSectionKind.Block => TaskSectionKindDto.Block,
        _ => TaskSectionKindDto.Free,
    }, s.Body, s.Duplicate);

    private static TaskState FromDto(TaskStateDto s) => s switch
    {
        TaskStateDto.Active => TaskState.Active,
        TaskStateDto.Parked => TaskState.Parked,
        TaskStateDto.Done => TaskState.Done,
        _ => TaskState.Backlog,
    };

    private static TaskStateDto ToDto(TaskState s) => s switch
    {
        TaskState.Active => TaskStateDto.Active,
        TaskState.Parked => TaskStateDto.Parked,
        TaskState.Done => TaskStateDto.Done,
        _ => TaskStateDto.Backlog,
    };

    private static string? Iso(DateTimeOffset? t) => t?.UtcDateTime.ToString("O", System.Globalization.CultureInfo.InvariantCulture);

    private static TaskListItem ToListItem(TaskSummary s, TaskStore store) =>
        new(s.Id, s.Title, ToDto(s.State), Iso(s.Updated), s.PlanDone, s.PlanTotal, s.NextStep, s.ParkNote, Iso(s.ParkedAt), s.Links.Select(ToDto).ToList(), s.Sessions.Select(ToDto).ToList(),
            s.Repos, s.Worktrees.Select(WorktreeApi.ToDto).ToList(), s.Branches.Select(b => new BranchDto(b.Repo, b.Name)).ToList(),
            TaskFolders.Of(s).Where(f => f.Kind == TaskFolderKind.Checkout).Select(f => new CheckoutDto(f.Path, f.Repo, f.Branch)).ToList(),
            store.FileProblem(s.Id), Path.Combine(store.Folder, TaskStore.FileName(s.Id)));

    private static TaskListItem Unreadable(UnreadableTask u, TaskStore store) =>
        new(u.Id, u.Title ?? u.Id, ToDto(u.State), null, 0, 0, null, null, null, [], [], [], [], [], [], u.Problem, Path.Combine(store.Folder, TaskStore.FileName(u.Id)));

    // The page recognises this refusal by its opening words (ui/src/tasks/TaskView.tsx) and offers to open the file.
    internal const string UnreadableStart = "the task file can't be read";

    private static string Unreadable(string problem) => $"{UnreadableStart} ({problem}); fix it in an editor and try again";

    private static LinkDto ToDto(TaskLink l) => new(l.Id, l.Kind, l.Ref, l.Title, l.Summary);

    private static SessionRefDto ToDto(TaskSessionRef s) => new(s.Id, s.Cwd, s.Binding, s.Name);

    /// <summary>
    /// The id of the step the page named, or null if there's none. A step typed into the file by hand has no id until
    /// Ochre next writes the file, so the page names it by its place ("@2", see <see cref="PlanItemDto"/>); every step
    /// is given its id first, which doesn't move any, so that place then has one.
    /// </summary>
    private static string? ItemId(TaskDocument doc, string named)
    {
        if (named.Length is > 1 and <= 6 && named[0] == '@' && int.TryParse(named.AsSpan(1), System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out var place))
        {
            doc.EnsureItemIds();
            return doc.AllPlanItems().ElementAtOrDefault(place)?.Id;
        }
        return doc.FindItem(named) is null ? null : named;
    }

    private static TaskDetail ToDetail(string id, TaskDocument doc, IReadOnlyList<string> parkingWaitingFor, string? fileProblem)
    {
        var unreviewed = AgentChanges.Unreviewed(doc);
        var place = 0;
        // In the same order as AllPlanItems, so a step without an id can be named by its place.
        PlanItemDto Step(PlanItem item)
        {
            var named = item.Id ?? $"@{place}";
            place++;
            return new(named, item.Text, item.Done, item.Children.Select(Step).ToList());
        }
        return new(
            id,
            doc.Title,
            ToDto(doc.State),
            Iso(doc.Created),
            Iso(doc.Updated),
            doc.Repos,
            doc.Worktrees.Select(WorktreeApi.ToDto).ToList(),
            doc.Links.Select(ToDto).ToList(),
            doc.Sessions.Select(ToDto).ToList(),
            doc.Park is { } p ? new ParkDto(Iso(p.At)!, p.Note) : null,
            doc.Plan.Select(Step).ToList(),
            doc.PlanText,
            doc.Sections.Select(ToDto).ToList(),
            doc.Log.Select(l => l.Text).ToList(),
            unreviewed.PlanItems,
            unreviewed.Notes,
            parkingWaitingFor,
            fileProblem);
    }
}
