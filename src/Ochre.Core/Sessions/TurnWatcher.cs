using System.Collections.Concurrent;

namespace Ochre.Core.Sessions;

/// <summary>
/// Calls back when a session on a task goes from working to not working: its turn ended, so whatever it changed on
/// disk is worth reading again.
/// </summary>
internal sealed class TurnWatcher : IDisposable
{
    private readonly SessionManager _sessions;
    private readonly Action<string> _turnEnded;
    private readonly ConcurrentDictionary<string, bool> _busy = new(StringComparer.Ordinal);

    public TurnWatcher(SessionManager sessions, Action<string> turnEnded)
    {
        _sessions = sessions;
        _turnEnded = turnEnded;
        _sessions.Changed += OnChanged;
    }

    private void OnChanged(LiveSession s, SessionChanges changes)
    {
        bool busy;
        string taskId;
        lock (s.Gate)
        {
            busy = s.Observed ? s.ObservedStatus == "busy" : !s.Dormant && s.Conversation.TurnActive;
            taskId = s.TaskId;
        }
        var was = _busy.TryGetValue(s.Id, out var w) && w;
        _busy[s.Id] = busy;
        if (was && !busy && taskId.Length > 0) _turnEnded(taskId);
    }

    public void Dispose() => _sessions.Changed -= OnChanged;
}
