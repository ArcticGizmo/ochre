using System.Globalization;
using Ochre.Core.Bridge;
using Ochre.Core.Tasks;

namespace Ochre.Modules.Terminals.Bridge;

/// <summary>
/// Terminal messages from the UI. The renderer chooses a shell only by profile id and a folder; it never sends a
/// command line to start. What it types is the user's input, so it's passed on as is (ADR 0011, Consequences).
/// </summary>
internal static class TerminalApi
{
    private const int MaxInput = 200_000;
    private const int MaxCommand = 1000;

    public static void Register(BridgeDispatcher bridge, TerminalManager terminals, ShellSettings shells, TaskStore tasks)
    {
        var j = TerminalsJson.Default;

        // The picker's shells: those found and those added, less the ones hidden in Settings.
        bridge.Handle("terminals.profiles", j.Empty, j.IReadOnlyListShellProfileDto, _ =>
        {
            var hidden = shells.Load().Hidden;
            return (IReadOnlyList<ShellProfileDto>)terminals.Profiles
                .Where(p => !hidden.Contains(p.Id))
                .Select(p => new ShellProfileDto(p.Id, p.Name, p.Executable, ShellSettings.AddedId().IsMatch(p.Id)))
                .ToList();
        });

        // Adding a shell gives the window no power it lacks: it can already type any command into a terminal.
        bridge.Handle("terminals.shells", j.Empty, j.ShellSettingsDto, _ => Shells(terminals, shells));

        bridge.Handle("terminals.setShellHidden", j.ShellHiddenRequest, j.ShellSettingsDto, r =>
        {
            if (terminals.Profiles.All(p => p.Id != r.Id)) throw new BridgeRejectException("unknown shell");
            shells.SetHidden(r.Id, r.Hidden);
            return Shells(terminals, shells);
        });

        bridge.Handle("terminals.saveShell", j.SaveShellRequest, j.ShellSettingsDto, r =>
        {
            try
            {
                shells.Save(r.Id, r.Name, r.Program, r.Arguments);
            }
            catch (ArgumentException ex)
            {
                throw new BridgeRejectException(ex.Message);
            }
            return Shells(terminals, shells);
        });

        bridge.Handle("terminals.removeShell", j.ShellIdRequest, j.ShellSettingsDto, r =>
        {
            shells.Remove(r.Id);
            return Shells(terminals, shells);
        });

        bridge.Handle("terminals.list", j.Empty, j.IReadOnlyListTerminalDto, _ =>
        {
            var all = tasks.List();
            return (IReadOnlyList<TerminalDto>)terminals.All.Select(t => TerminalApi.Dto(t, all)).ToList();
        });

        TerminalDto Dto(Terminal t) => TerminalApi.Dto(t, tasks.List());

        bridge.Handle("terminals.open", j.OpenTerminalRequest, j.TerminalDto, r =>
        {
            var folder = r.Folder.Trim();
            if (folder.Length == 0) folder = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            if (folder.Length > 1024 || !Path.IsPathFullyQualified(folder)) throw new BridgeRejectException("choose an absolute folder");
            folder = Path.TrimEndingDirectorySeparator(Path.GetFullPath(folder));
            if (!Directory.Exists(folder)) throw new BridgeRejectException($"folder not found: {folder}");
            var taskId = CheckTask(r.TaskId, tasks);
            var command = string.IsNullOrWhiteSpace(r.StartupCommand) ? null : r.StartupCommand.Trim();
            if (command is not null && (command.Length > MaxCommand || command.Any(char.IsControl)))
                throw new BridgeRejectException($"a startup command is one line of at most {MaxCommand} characters");
            CheckSize(r.Cols, r.Rows);
            try
            {
                return Dto(terminals.Open(r.Profile, folder, taskId, command, r.Cols, r.Rows, r.KeepScrollback));
            }
            catch (ArgumentException)
            {
                throw new BridgeRejectException("unknown shell");
            }
            catch (System.ComponentModel.Win32Exception ex)
            {
                throw new BridgeRejectException($"the shell could not be started: {ex.Message}");
            }
        });

        bridge.Handle("terminals.attach", j.TerminalIdRequest, j.TerminalSnapshot, r =>
        {
            var t = Find(terminals, r.Id);
            var (text, seq) = terminals.Snapshot(t);
            return new TerminalSnapshot(t.Id, text, seq);
        });

        bridge.Handle("terminals.input", j.TerminalInputRequest, j.Ack, r =>
        {
            if (r.Data.Length > MaxInput) throw new BridgeRejectException("input is too long");
            Refusing(() => terminals.Input(Find(terminals, r.Id), r.Data));
            return new Ack();
        });

        bridge.Handle("terminals.resize", j.TerminalResizeRequest, j.Ack, r =>
        {
            CheckSize(r.Cols, r.Rows);
            terminals.Resize(Find(terminals, r.Id), r.Cols, r.Rows);
            return new Ack();
        });

        bridge.Handle("terminals.restart", j.TerminalIdRequest, j.TerminalDto, r =>
        {
            var t = Find(terminals, r.Id);
            try
            {
                terminals.Restart(t);
            }
            catch (InvalidOperationException ex)
            {
                throw new BridgeRejectException(ex.Message);
            }
            catch (System.ComponentModel.Win32Exception ex)
            {
                throw new BridgeRejectException($"the shell could not be started: {ex.Message}");
            }
            return Dto(t);
        });

        bridge.Handle("terminals.setTask", j.TerminalSetTaskRequest, j.TerminalDto, r =>
        {
            var t = Find(terminals, r.Id);
            terminals.SetTask(t, CheckTask(r.TaskId, tasks));
            return Dto(t);
        });

        bridge.Handle("terminals.keepTask", j.TerminalIdRequest, j.TerminalDto, r =>
        {
            var t = Find(terminals, r.Id);
            terminals.KeepItsTask(t);
            return Dto(t);
        });

        bridge.Handle("terminals.setKeepScrollback", j.TerminalKeepScrollbackRequest, j.TerminalDto, r =>
        {
            var t = Find(terminals, r.Id);
            terminals.SetKeepScrollback(t, r.Keep);
            return Dto(t);
        });

        bridge.Handle("terminals.rerun", j.TerminalIdRequest, j.Ack, r =>
        {
            Refusing(() => terminals.Rerun(Find(terminals, r.Id)));
            return new Ack();
        });

        bridge.Handle("terminals.dismissRestore", j.TerminalIdRequest, j.Ack, r =>
        {
            terminals.DismissRestore(Find(terminals, r.Id));
            return new Ack();
        });

        bridge.Handle("terminals.close", j.TerminalIdRequest, j.Ack, r =>
        {
            terminals.Close(Find(terminals, r.Id));
            return new Ack();
        });
    }

    private static string? CheckTask(string? taskId, TaskStore tasks)
    {
        if (string.IsNullOrEmpty(taskId)) return null;
        if (!TaskStore.IsTaskId(taskId)) throw new BridgeRejectException("invalid task id");
        if (tasks.Get(taskId) is null) throw new BridgeRejectException("no such task");
        return taskId;
    }

    private static void CheckSize(int cols, int rows)
    {
        if (cols is < 2 or > 1000 || rows is < 1 or > 500) throw new BridgeRejectException("terminal size out of range");
    }

    private static void Refusing(Action action)
    {
        try
        {
            action();
        }
        catch (InvalidOperationException ex)
        {
            throw new BridgeRejectException(ex.Message);
        }
    }

    private static ShellSettingsDto Shells(TerminalManager terminals, ShellSettings shells)
    {
        var (hidden, added) = shells.Load();
        return new ShellSettingsDto(
            terminals.Found.Select(p => new FoundShellDto(p.Id, p.Name, p.Executable, hidden.Contains(p.Id))).ToList(),
            added.Select(s => new AddedShellDto(s.Id, s.Name, s.Program, s.Arguments, hidden.Contains(s.Id))).ToList());
    }

    private static Terminal Find(TerminalManager terminals, string id) =>
        terminals.Get(id) ?? throw new BridgeRejectException("no such terminal");

    public static TerminalDto Dto(Terminal t, IReadOnlyList<TaskSummary> tasks) => new(
        t.Id,
        t.Profile.Id,
        t.Profile.Name,
        t.Folder,
        t.TaskId,
        t.Title,
        t.StartupCommand,
        t.Running,
        t.ExitCode,
        t.OpenedAt.UtcDateTime.ToString("O", CultureInfo.InvariantCulture),
        t.KeepScrollback,
        t.RestoredFrom?.UtcDateTime.ToString("O", CultureInfo.InvariantCulture),
        t.OfferRerun,
        Elsewhere(t, tasks));

    // The terminal keeps its stored task, and is also resolved by its folder (ADR 0027); a disagreement is a warning.
    private static IReadOnlyList<TaskRouteDto> Elsewhere(Terminal t, IReadOnlyList<TaskSummary> tasks) =>
        t.TaskId is null || t.KeepTask ? [] : TaskResolver.Resolve(t.TaskId, "opened on it", t.Folder, null, tasks).Besides(t.TaskId).Select(TaskRouteDto.From).ToList();
}
