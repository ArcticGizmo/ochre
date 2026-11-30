using System.Globalization;
using System.Text.Json.Nodes;
using Ochre.Core.Claude;
using Ochre.Core.Tasks;

namespace Ochre.Core.Sessions;

/// <param name="Pid">The host's process, so a reader can tell a file left by a host that died from a live one.</param>
/// <param name="Cli">The console CLI that jumps to an agent (<c>open-agent</c>); null when it wasn't found.</param>
/// <param name="Profile">The profile the CLI must run under (<c>OCHRE_PROFILE</c>); empty for the normal one.</param>
internal sealed record AgentsFileHost(int Pid, string? Cli, string Profile);

/// <summary>
/// Ochre's own agents, published in <c>agents.json</c> in the profile's local data folder so another program on this
/// machine (Perch) can recognise them among Claude's sessions and jump into Ochre to them (ADR 0024). Only what
/// identifies an agent and its state: never a prompt, output or anything from its thread. Sessions Ochre merely
/// observes are left out; they are the other program's to show as it finds them. Rewritten atomically a moment after
/// a change, and deleted when the host stops.
/// </summary>
internal sealed class AgentsFile : IDisposable
{
    public const int Version = 1;

    private readonly string _path;
    private readonly SessionManager _sessions;
    private readonly TaskStore _tasks;
    private readonly AgentsFileHost _host;
    private readonly AppLog _log;
    private readonly TimeProvider _clock;
    private readonly TimeSpan _delay;
    private readonly Timer _timer;
    private readonly Lock _gate = new();
    // When each agent entered its current status, which the agent itself doesn't keep.
    private readonly Dictionary<string, (string Status, DateTimeOffset Since)> _since = new(StringComparer.Ordinal);
    private int _pending;
    private bool _disposed;

    public AgentsFile(string path, SessionManager sessions, TaskStore tasks, AgentsFileHost host, AppLog log, TimeSpan delay, TimeProvider? clock = null)
    {
        _path = path;
        _sessions = sessions;
        _tasks = tasks;
        _host = host;
        _log = log;
        _delay = delay;
        _clock = clock ?? TimeProvider.System;
        _timer = new Timer(_ =>
        {
            Volatile.Write(ref _pending, 0);
            Publish();
        });
        _sessions.ListChanged += Schedule;
        _sessions.Changed += OnChanged;
        _tasks.Changed += OnTaskChanged;
        // A file a crashed host left behind is replaced straight away.
        Schedule();
    }

    private void OnChanged(LiveSession session, SessionChanges changes)
    {
        if (changes.Header && !session.Observed) Schedule();
    }

    // A task's title may have changed.
    private void OnTaskChanged(string _) => Schedule();

    // Streaming flushes several times a second; one write after the burst is enough.
    private void Schedule()
    {
        if (Interlocked.Exchange(ref _pending, 1) == 1) return;
        try
        {
            _timer.Change(_delay, Timeout.InfiniteTimeSpan);
        }
        catch (ObjectDisposedException)
        {
            // Stopping.
        }
    }

    /// <summary>Writes the file now if what it would hold changed.</summary>
    public void Publish()
    {
        lock (_gate)
        {
            if (_disposed) return;
            try
            {
                AtomicFile.WriteIfChanged(_path, Build());
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                // The next change writes it again.
                _log.Warn($"could not write {_path}: {ex.Message}");
            }
        }
    }

    // Caller holds _gate.
    private string Build()
    {
        var titles = _tasks.List().ToDictionary(t => t.Id, t => t.Title, StringComparer.OrdinalIgnoreCase);
        var now = _clock.GetUtcNow();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var agents = new JsonArray();
        foreach (var s in _sessions.All.Where(s => !s.Observed))
        {
            string claudeId, taskId, status;
            string? name;
            lock (s.Gate)
            {
                claudeId = s.ClaudeId;
                taskId = s.TaskId;
                name = s.DisplayName;
                status = StatusOf(s);
            }
            seen.Add(s.Id);
            if (!_since.TryGetValue(s.Id, out var last) || last.Status != status) _since[s.Id] = last = (status, now);
            agents.Add((JsonNode)new JsonObject
            {
                ["claudeId"] = claudeId,
                ["ochreId"] = s.Id,
                ["name"] = name,
                ["cwd"] = s.Cwd,
                ["task"] = taskId.Length == 0 ? null : new JsonObject { ["id"] = taskId, ["title"] = titles.GetValueOrDefault(taskId) },
                ["status"] = status,
                ["since"] = last.Since.UtcDateTime.ToString("yyyy-MM-ddTHH:mm:ss.fffZ", CultureInfo.InvariantCulture),
            });
        }
        foreach (var gone in _since.Keys.Where(k => !seen.Contains(k)).ToList()) _since.Remove(gone);

        var root = new JsonObject
        {
            ["v"] = Version,
            ["host"] = new JsonObject { ["pid"] = _host.Pid, ["cli"] = _host.Cli, ["profile"] = _host.Profile },
            ["agents"] = agents,
        };
        return root.ToJsonString();
    }

    /// <summary>What the agent is doing, in the words Claude's own session files use (<c>busy</c>, <c>waiting</c>,
    /// <c>idle</c>), plus <c>dormant</c> for one with no process. Caller holds the session's gate.</summary>
    internal static string StatusOf(LiveSession s) =>
        s.Dormant ? "dormant"
        : s.Conversation.PendingPermission is not null || s.Conversation.WaitingElsewhere ? "waiting"
        : s.Conversation.TurnActive ? "busy"
        : "idle";

    public void Dispose()
    {
        _sessions.ListChanged -= Schedule;
        _sessions.Changed -= OnChanged;
        _tasks.Changed -= OnTaskChanged;
        _timer.Dispose();
        lock (_gate)
        {
            _disposed = true;
            // A reader must never trust agents a stopped host listed; host.pid only catches a host that died.
            try
            {
                File.Delete(_path);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                _log.Warn($"could not delete {_path}: {ex.Message}");
            }
        }
    }
}
