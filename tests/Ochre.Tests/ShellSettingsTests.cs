using Ochre.Modules.Terminals;
using Xunit;

namespace Ochre.Tests;

// Security boundary: which programs the host will start as a terminal. The "programs" are empty planted files, so
// nothing here can run.
public sealed class ShellSettingsTests : IDisposable
{
    private readonly string _root = Path.Combine(Path.GetTempPath(), "ochre-tests", Guid.NewGuid().ToString("N"));

    public ShellSettingsTests() => Directory.CreateDirectory(_root);

    public void Dispose()
    {
        try
        {
            Directory.Delete(_root, recursive: true);
        }
        catch (IOException)
        {
        }
    }

    private string Plant(string name)
    {
        var path = Path.Combine(_root, name);
        File.WriteAllBytes(path, []);
        return path;
    }

    [Fact]
    public void Adds_a_program_that_exists_and_keeps_it()
    {
        var program = Plant("devshell.exe");
        var settings = new ShellSettings(Path.Combine(_root, "data"));
        var added = settings.Save(null, " Developer PowerShell ", program, "-NoExit -Command x");

        Assert.Matches(ShellSettings.AddedId(), added.Id);
        var again = new ShellSettings(Path.Combine(_root, "data")).Load().Added;
        Assert.Equal([added with { Name = "Developer PowerShell" }], again);
    }

    [Theory]
    [InlineData("relative.exe")]
    [InlineData("missing")]
    [InlineData("script")]
    public void Refuses_what_isnt_an_existing_program(string kind)
    {
        var program = kind switch
        {
            "relative.exe" => "relative.exe",
            "missing" => Path.Combine(_root, "nothing-here.exe"),
            _ => Plant("run.bat"),
        };
        var settings = new ShellSettings(_root);
        Assert.Throws<ArgumentException>(() => settings.Save(null, "x", program, ""));
        Assert.Empty(settings.Load().Added);
    }

    [Fact]
    public void Refuses_a_second_line_in_the_arguments_or_name()
    {
        var program = Plant("sh.exe");
        var settings = new ShellSettings(_root);
        Assert.Throws<ArgumentException>(() => settings.Save(null, "x", program, "a\nb"));
        Assert.Throws<ArgumentException>(() => settings.Save(null, "x\ry", program, ""));
    }

    [Fact]
    public void A_hand_edited_entry_that_no_longer_holds_is_left_out()
    {
        var good = Plant("good.exe");
        File.WriteAllText(Path.Combine(_root, "shells.json"),
            $$"""{"hidden":["cmd"],"added":[{"id":"custom-0000000a","name":"Gone","program":"C:\\nowhere\\x.exe","arguments":""},{"id":"../escape","name":"Bad id","program":{{System.Text.Json.JsonSerializer.Serialize(good)}},"arguments":""},{"id":"custom-0000000b","name":"Good","program":{{System.Text.Json.JsonSerializer.Serialize(good)}},"arguments":""}]}""");

        var (hidden, added) = new ShellSettings(_root).Load();

        Assert.Contains("cmd", hidden);
        Assert.Equal(["custom-0000000b"], added.Select(s => s.Id));
    }

    [Fact]
    public void Removing_an_added_shell_forgets_that_it_was_hidden()
    {
        var program = Plant("p.exe");
        var settings = new ShellSettings(_root);
        var s = settings.Save(null, "P", program, "");
        settings.SetHidden(s.Id, true);
        settings.Remove(s.Id);

        var (hidden, added) = settings.Load();
        Assert.Empty(added);
        Assert.DoesNotContain(s.Id, hidden);
    }
}
