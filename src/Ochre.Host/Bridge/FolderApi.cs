using Ochre.Core.Bridge;
using Ochre.Core.Folders;
using Ochre.Core.Hosting;

namespace Ochre.Host.Bridge;

public sealed record FolderCompleteRequest(string Text);

/// <param name="IsRepo">It holds a <c>.git</c> folder or file.</param>
public sealed record FolderSuggestionDto(string Path, string Name, bool IsRepo);

/// <param name="Start">The folder to open the picker in; ignored unless it's an absolute path that exists.</param>
public sealed record FolderPickRequest(string? Start);

/// <param name="Path">The folder chosen, or null when the picker was cancelled or can't be shown.</param>
public sealed record FolderPickResult(string? Path, bool IsRepo);

/// <summary>
/// Choosing a task's repos (ADR 0018): folder names as a path is typed, and the OS folder picker. Neither reads a
/// file; adding the folder to the task still goes through <c>tasks.update</c>, which checks it.
/// </summary>
internal static class FolderApi
{
    public static void Register(BridgeDispatcher bridge, IShellWindow window)
    {
        var j = AppJson.Default;

        bridge.Handle("folders.complete", j.FolderCompleteRequest, j.IReadOnlyListFolderSuggestionDto, async r =>
        {
            if (r.Text.Length > FolderCompletion.MaxText) throw new BridgeRejectException("path too long");
            // A slow drive (a network share) mustn't hold up the bridge.
            var found = await Task.Run(() => FolderCompletion.Complete(r.Text)).ConfigureAwait(false);
            return (IReadOnlyList<FolderSuggestionDto>)found.Select(f => new FolderSuggestionDto(f.Path, f.Name, f.IsRepo)).ToList();
        });

        bridge.Handle("folders.pick", j.FolderPickRequest, j.FolderPickResult, async r =>
        {
            var start = r.Start is { Length: > 0 and <= FolderCompletion.MaxText } s && Path.IsPathFullyQualified(s) && Directory.Exists(s) ? s : null;
            var path = await window.PickFolderAsync(start).ConfigureAwait(false);
            return new FolderPickResult(path, path is not null && FolderCompletion.IsRepo(path));
        });
    }
}
