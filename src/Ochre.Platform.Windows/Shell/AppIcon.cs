using System.Runtime.InteropServices;

namespace Ochre.Platform.Windows.Shell;

/// <summary>
/// Ochre's icon, from the frames tools/Ochre.IconGen renders out of ochre.svg. Both icons live for the whole process.
/// </summary>
internal static partial class AppIcon
{
    private const int SmCxSmIcon = 49;

    /// <summary>
    /// The notification area shows a small icon at the system DPI. Handing it the frame drawn for exactly that size
    /// keeps Windows from shrinking a larger one, which is what blurs tray icons.
    /// </summary>
    public static Icon Tray()
    {
        var size = GetSystemMetricsForDpi(SmCxSmIcon, GetDpiForSystem());
        using var stream = Open("ochre.ico");
        return new Icon(stream, size, size);
    }

    /// <summary>
    /// The tray icon for a headless dev run: greyed, with a blue badge, so it isn't mistaken for a normal Ochre whose
    /// window won't open (its windows are off-screen on purpose).
    /// </summary>
    public static Icon TrayHeadless()
    {
        using var normal = Tray();
        using var bmp = normal.ToBitmap();
        for (var y = 0; y < bmp.Height; y++)
        {
            for (var x = 0; x < bmp.Width; x++)
            {
                var c = bmp.GetPixel(x, y);
                var grey = (int)(c.R * 0.3 + c.G * 0.59 + c.B * 0.11);
                bmp.SetPixel(x, y, Color.FromArgb(c.A * 3 / 4, grey, grey, grey));
            }
        }
        using (var g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            var d = bmp.Width * 0.55f;
            var badge = new RectangleF(bmp.Width - d, bmp.Height - d, d - 1, d - 1);
            using var fill = new SolidBrush(Color.FromArgb(0x52, 0xB2, 0xDF));
            using var edge = new Pen(Color.FromArgb(0x1B, 0x1A, 0x19), Math.Max(1f, bmp.Width / 16f));
            g.FillEllipse(fill, badge);
            g.DrawEllipse(edge, badge);
        }
        // The handle lives as long as the process, like the other icons.
        return Icon.FromHandle(bmp.GetHicon());
    }

    /// <summary>Every frame, so each window takes the sizes it needs for its own monitor's DPI.</summary>
    public static Icon Window()
    {
        using var stream = Open("ochre.ico");
        return new Icon(stream);
    }

    /// <summary>The logo as a 256 px PNG, for places that take an image file rather than an icon.</summary>
    public static void WriteLogo(string path)
    {
        using var stream = Open("ochre-256.png");
        using var file = File.Create(path);
        stream.CopyTo(file);
    }

    private static Stream Open(string name) =>
        typeof(AppIcon).Assembly.GetManifestResourceStream($"Ochre.Assets.{name}") ?? throw new InvalidOperationException($"missing resource {name}");

    [LibraryImport("user32.dll")]
    private static partial int GetSystemMetricsForDpi(int index, uint dpi);

    [LibraryImport("user32.dll")]
    private static partial uint GetDpiForSystem();
}
