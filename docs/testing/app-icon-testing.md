# App icon

`ochre.svg` at the repo root is the one source of the logo. `tools\gen-icons.cmd` renders it through SkiaSharp and Svg.Skia (`tools/Ochre.IconGen`) into `src/Ochre.Platform.Windows/Assets/ochre.ico` (13 frames, 16 to 256 px, each drawn from the vector at its own size), `ochre-256.png` beside it (the notification identity's logo) and `docs/assets/ochre-icon.png` (512 px, the README header). Small frames are 32-bit DIBs with straight alpha; only the 256 px frame is PNG.

The tray always takes the 32 px frame, as Shrike does, and Explorer shrinks it to the taskbar's current size (16 px at 100 % up to 32 px at 200 %). The frame isn't picked for the system DPI because that only updates at sign-in: after a scale change Explorer would stretch a smaller frame, which blurs. Windows get every frame and pick their own per monitor. The `.exe` carries the same icon.

| Try | Before | After |
|---|---|---|
| Look at the tray at 100 % scale | A plain ochre disc | The Ochre ring, crisp, with no grey or dark fringe on a light or dark taskbar |
| Change the display scale to 125 %, 150 % and 175 % without signing out, then restart Ochre | Soft and stretched | Crisp at each, like Shrike's |
| Change the scale while Ochre runs | | Crisp at the new scale without a restart |
| A window's title bar and the taskbar button; Alt+Tab | Disc | The ring at each size |
| `ochre.exe` in Explorer (large icons) | Generic app icon | The ring |
| A notification's app name in the notification centre (normal run, not headless) | Disc | The ring |
| The README on GitHub | No logo | The ring centred above the title |
| Edit `ochre.svg`, run `tools\gen-icons.cmd --preview captures\<timestamp>-icon-frames.png` | | All three assets rewritten; the preview shows each frame up to 48 px at 8×, on light and dark |

Checked 2026-11-26: the generator's preview sheet, every tray size loaded back through `System.Drawing.Icon` (the same call the tray makes) and drawn at 8×, and the dev host starting with the embedded icons. The tray, title bars and notification centre on a real screen are for the user to check.
