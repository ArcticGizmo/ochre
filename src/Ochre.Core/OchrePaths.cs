namespace Ochre.Core;

/// <summary>Where Ochre keeps its data. Roaming data (tasks, settings) is separate from local caches and logs.</summary>
public sealed class OchrePaths
{
    public OchrePaths(OchreProfile profile)
        : this(
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), profile.AppFolder),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), profile.AppFolder))
    {
    }

    public OchrePaths(string roamingRoot, string localRoot)
    {
        RoamingRoot = roamingRoot;
        LocalRoot = localRoot;
    }

    public string RoamingRoot { get; }
    public string LocalRoot { get; }

    public string Tasks => Path.Combine(RoamingRoot, "tasks");
    public string Settings => Path.Combine(RoamingRoot, "settings.json");
    public string Logs => Path.Combine(LocalRoot, "logs");
    public string WebView => Path.Combine(LocalRoot, "webview");
    public string SessionLedger => Path.Combine(LocalRoot, "sessions.json");
    public string WindowLayout => Path.Combine(LocalRoot, "windows.json");

    /// <summary>Ochre's live agents, for other programs to recognise (ADR 0024). Here rather than in the install
    /// folder, which an update replaces.</summary>
    public string AgentsFile => Path.Combine(LocalRoot, "agents.json");
}
