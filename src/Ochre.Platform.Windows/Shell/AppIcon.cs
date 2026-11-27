namespace Ochre.Platform.Windows.Shell;

/// <summary>
/// Ochre's icon, from the frames tools/Ochre.IconGen renders out of ochre.svg. Both icons live for the whole process.
/// </summary>
internal static class AppIcon
{
    private const int TraySize = 32;

    /// <summary>
    /// Explorer draws the tray icon at the taskbar's current scale, which the process can't rely on reading: the system
    /// DPI is fixed at sign-in. A 32 px frame is only ever shrunk, up to 200 %, and a stretched frame is what blurs.
    /// </summary>
    public static Icon Tray()
    {
        using var stream = Open("ochre.ico");
        return new Icon(stream, TraySize, TraySize);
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
}
