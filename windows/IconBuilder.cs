// Render the project's own violet vector mark for the Windows executable icon.
// MIT License. No external images, libraries, network requests or design assets.
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
internal static class IconBuilder
{
    private static int Main(string[] args)
    {
        if (args.Length != 1) return 64;
        using (var bitmap = new Bitmap(192, 192, PixelFormat.Format32bppArgb))
        using (var graphics = Graphics.FromImage(bitmap))
        using (var background = new SolidBrush(Color.FromArgb(198, 184, 238)))
        using (var outline = new GraphicsPath())
        using (var pen = new Pen(Color.FromArgb(56, 45, 76), 12.8f))
        {
            graphics.SmoothingMode = SmoothingMode.AntiAlias;
            outline.AddArc(0, 0, 104, 104, 180, 90);
            outline.AddArc(88, 0, 104, 104, 270, 90);
            outline.AddArc(88, 88, 104, 104, 0, 90);
            outline.AddArc(0, 88, 104, 104, 90, 90);
            outline.CloseFigure();
            graphics.FillPath(background, outline);
            pen.StartCap = LineCap.Round; pen.EndCap = LineCap.Round; pen.LineJoin = LineJoin.Round;
            graphics.DrawLines(pen, new PointF[] {new PointF(28,100),new PointF(60,100),new PointF(80,52),new PointF(100,144),new PointF(120,80),new PointF(132,100),new PointF(164,100)});
            bitmap.Save(args[0], ImageFormat.Png);
        }
        return 0;
    }
}
