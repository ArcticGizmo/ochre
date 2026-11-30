using System.Text.Json.Nodes;
using Ochre.Core;
using Ochre.Core.Claude;
using Ochre.Core.Sessions;
using Ochre.Core.Tasks;
using Xunit;

namespace Ochre.Tests;

/// <summary>
/// <c>agents.json</c> and <c>open-agent</c> (ADR 0024): what Ochre tells another program about its agents, and which
/// ids that program can make it show. Both cross a boundary to a program Ochre doesn't control, so the file must never
/// carry what an agent said or was told, and an id must only ever find one of Ochre's own agents.
/// </summary>
public sealed class AgentsFileTests : IDisposable
{
    private const string Outside = "0b7e1c3a-5d2f-4e8b-9a61-3c4d5e6f7a8b";

    private readonly string _root = Path.Combine(Path.GetTempPath(), "ochre-tests", Guid.NewGuid().ToString("N"));
    private readonly string _repo;
    private readonly AppLog _log;
    private readonly TaskStore _store;
    private readonly FakeClaudeLauncher _claude = new();
    private readonly List<LiveClaudeSession> _outside = [];
    private readonly SessionManager _sessions;
    private readonly string _path;

    public AgentsFileTests()
    {
        _repo = Directory.CreateDirectory(Path.Combine(_root, "repo")).FullName;
        _log = new AppLog(Path.Combine(_root, "logs"));
        _store = new TaskStore(Path.Combine(_root, "tasks"), _log);
        _store.Start();
        _sessions = new SessionManager(_store, new SessionLedger(Path.Combine(_root, "sessions.json")), _log, OchreProfile.Current, new SessionSystem
        {
            Launcher = _claude,
            LocateCli = () => @"C:\fake\bin\ochre.com",
            IsTrusted = _ => true,
            GrantTrust = _ => true,
            FindLive = _ => null,
            ReadLive = () => [.. _outside],
            ResolveTranscript = (_, _) => null,
            FolderExists = Directory.Exists,
        });
        _path = Path.Combine(_root, "local", "agents.json");
    }

    private AgentsFile NewFile() => new(_path, _sessions, _store, new AgentsFileHost(4321, @"C:\fake\bin\ochre.com", "dev"), _log, TimeSpan.FromHours(1));

    private JsonNode Read() => JsonNode.Parse(File.ReadAllText(_path))!;

    [Fact]
    public async Task Lists_Ochres_agents_with_their_task_and_status_and_nothing_they_said()
    {
        var taskId = await _store.CreateAsync("Heading check", "user", _ => { });
        var (onTask, _) = await _sessions.StartAsync(taskId, _repo, "greeting scout", null, "SECRET PROMPT", trustFolder: false);
        _claude.Last.Emit(StreamJson.Init(onTask!.Id));
        _claude.Last.Emit(StreamJson.Text("SECRET REPLY"));
        var (loose, _) = await _sessions.StartAsync(null, _repo, null, null, null, trustFolder: false);
        _outside.Add(new LiveClaudeSession(4242, Outside, _repo, "busy", "cli", null));
        _sessions.ScanObserved();
        Assert.True(SpinWait.SpinUntil(() => { lock (onTask.Gate) return onTask.Conversation.TurnActive; }, TimeSpan.FromSeconds(5)));

        using var file = NewFile();
        file.Publish();

        var text = File.ReadAllText(_path);
        Assert.DoesNotContain("SECRET", text, StringComparison.Ordinal);
        Assert.DoesNotContain(Outside, text, StringComparison.Ordinal);

        var root = Read();
        Assert.Equal(1, (int)root["v"]!);
        Assert.Equal(4321, (int)root["host"]!["pid"]!);
        Assert.Equal(@"C:\fake\bin\ochre.com", (string?)root["host"]!["cli"]);
        Assert.Equal("dev", (string?)root["host"]!["profile"]);

        var agents = root["agents"]!.AsArray();
        Assert.Equal(2, agents.Count);
        var first = agents.Single(a => (string?)a!["ochreId"] == onTask.Id)!;
        Assert.Equal(onTask.Id, (string?)first["claudeId"]);
        Assert.Equal("greeting scout", (string?)first["name"]);
        Assert.Equal(_repo, (string?)first["cwd"]);
        Assert.Equal(taskId, (string?)first["task"]!["id"]);
        Assert.Equal("Heading check", (string?)first["task"]!["title"]);
        Assert.Equal("busy", (string?)first["status"]);
        Assert.NotNull((string?)first["since"]);

        var second = agents.Single(a => (string?)a!["ochreId"] == loose!.Id)!;
        Assert.Null(second["task"]);
        Assert.Null(second["name"]);
        Assert.Equal("idle", (string?)second["status"]);

        // Every key is one the schema names, so nothing else can leak in unnoticed.
        string[] keys = ["claudeId", "ochreId", "name", "cwd", "task", "status", "since"];
        foreach (var a in agents) Assert.Equal(keys.Order(), a!.AsObject().Select(p => p.Key).Order());
    }

    [Fact]
    public async Task A_clear_moves_the_claude_id_and_stopping_the_host_deletes_the_file()
    {
        var (s, _) = await _sessions.StartAsync(null, _repo, null, null, null, trustFolder: false);
        const string cleared = "9f8e7d6c-5b4a-4321-8fed-cba987654321";
        _claude.Last.Emit(StreamJson.Init(s!.Id));
        _claude.Last.Emit(StreamJson.Init(cleared));
        Assert.True(SpinWait.SpinUntil(() => s.ClaudeId == cleared, TimeSpan.FromSeconds(5)));

        var file = NewFile();
        file.Publish();
        var agent = Assert.Single(Read()["agents"]!.AsArray())!;
        Assert.Equal((cleared, s.Id), ((string?)agent["claudeId"], (string?)agent["ochreId"]));

        file.Dispose();
        Assert.False(File.Exists(_path));
    }

    [Fact]
    public async Task Open_agent_finds_only_Ochres_own_agents()
    {
        var (s, _) = await _sessions.StartAsync(null, _repo, null, null, null, trustFolder: false);
        _outside.Add(new LiveClaudeSession(4242, Outside, _repo, "busy", "cli", null));
        _sessions.ScanObserved();
        Assert.NotNull(_sessions.Get(Outside));

        Assert.Same(s, _sessions.FindAgent(s!.Id));
        Assert.Null(_sessions.FindAgent(Outside));
        Assert.Null(_sessions.FindAgent(Guid.NewGuid().ToString()));
        Assert.Null(_sessions.FindAgent(""));
        Assert.Null(_sessions.FindAgent("T-0001"));
        Assert.Null(_sessions.FindAgent(s.Id + " bring"));
        Assert.Null(_sessions.FindAgent(@"..\..\x"));
        Assert.Null(_sessions.FindAgent(new string('a', 65)));
    }

    public void Dispose()
    {
        _sessions.Dispose();
        _store.Dispose();
        _log.Dispose();
        try
        {
            Directory.Delete(_root, recursive: true);
        }
        catch (IOException)
        {
        }
    }
}
