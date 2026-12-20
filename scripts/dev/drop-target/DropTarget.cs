// Dev-only drop target for testing RuForge's file drag-out. Each mode answers the OLE drag the way a
// kind of real app does, so the log shows what that app would see and whether it would take the drop.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

public static class DropTargetApp {
    static readonly Color Bg = Color.FromArgb(18, 18, 18);
    static readonly Color Surface = Color.FromArgb(30, 30, 30);
    static readonly Color Raised = Color.FromArgb(44, 44, 44);
    static readonly Color Text = Color.FromArgb(235, 235, 235);
    static readonly Color Muted = Color.FromArgb(150, 150, 150);
    static readonly Color Ok = Color.FromArgb(60, 110, 70);
    static readonly Color No = Color.FromArgb(120, 50, 50);
    static readonly string[] VideoExts = { ".mp4", ".mkv", ".webm", ".mov", ".avi", ".m4v" };

    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hwnd, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd, StringBuilder sb, int max);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd, StringBuilder sb, int max);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hwnd, int index);

    class Mode {
        public string Name, About;
        public Func<DragEventArgs, DragDropEffects> Accept;
        public Action<DragEventArgs, DropTargetApp.Ctx> Drop;
    }

    public class Ctx {
        public string Out;
        public Action<string> Log;
    }

    static DragDropEffects Pick(DragEventArgs e, DragDropEffects wanted) {
        return (e.AllowedEffect & wanted) != 0 ? wanted : DragDropEffects.None;
    }

    static bool Has(DragEventArgs e, string format) {
        return e.Data.GetDataPresent(format);
    }

    static string[] Files(DragEventArgs e) {
        return Has(e, DataFormats.FileDrop) ? (string[])e.Data.GetData(DataFormats.FileDrop) : new string[0];
    }

    // Explorer's rules: Copy by default between drives, Shift moves, Alt links, Ctrl forces Copy.
    static DragDropEffects ExplorerEffect(DragEventArgs e) {
        if (!Has(e, DataFormats.FileDrop)) return DragDropEffects.None;
        if ((e.KeyState & 4) != 0) return Pick(e, DragDropEffects.Move);
        if ((e.KeyState & 32) != 0) return Pick(e, DragDropEffects.Link);
        return Pick(e, DragDropEffects.Copy);
    }

    static void CopyInto(DragEventArgs e, Ctx c) {
        Directory.CreateDirectory(c.Out);
        foreach (var p in Files(e)) {
            var to = Path.Combine(c.Out, Path.GetFileName(p));
            File.Copy(p, to, true);
            c.Log("copied " + Path.GetFileName(p) + " -> " + to);
        }
    }

    static void ReadLikeUpload(DragEventArgs e, Ctx c) {
        foreach (var p in Files(e)) {
            var sw = Stopwatch.StartNew();
            long n = 0;
            var buf = new byte[1 << 20];
            using (var s = File.OpenRead(p)) { int r; while ((r = s.Read(buf, 0, buf.Length)) > 0) n += r; }
            c.Log("uploaded " + Path.GetFileName(p) + ": " + (n / 1024) + " KB read in " + sw.ElapsedMilliseconds + " ms");
        }
    }

    static void DumpFormats(DragEventArgs e, Ctx c) {
        foreach (var f in e.Data.GetFormats(false)) {
            object v = null;
            try { v = e.Data.GetData(f); } catch (Exception ex) { c.Log("  " + f + ": throws " + ex.GetType().Name); continue; }
            var ms = v as MemoryStream;
            var arr = v as string[];
            var desc = v == null ? "null" : ms != null ? ms.Length + " bytes" : arr != null ? string.Join(" | ", arr) : v.GetType().Name + " " + v;
            c.Log("  " + f + ": " + desc);
        }
    }

    static List<Mode> Modes() {
        return new List<Mode> {
            new Mode { Name = "File Explorer folder", About = "Takes FileDrop. Copy by default, Shift asks Move, Alt asks Link. Copies the files into the out folder (never moves the source).",
                Accept = ExplorerEffect, Drop = CopyInto },
            new Mode { Name = "Chat app (Discord, Slack, Electron)", About = "Takes FileDrop as Copy and reads every byte like an upload would.",
                Accept = e => Has(e, DataFormats.FileDrop) ? Pick(e, DragDropEffects.Copy) : DragDropEffects.None, Drop = ReadLikeUpload },
            new Mode { Name = "Browser upload box (accept=video/*)", About = "Chromium file input with an accept filter: refuses the whole drag if any file is not a video.",
                Accept = e => Files(e).Length > 0 && Files(e).All(p => VideoExts.Contains(Path.GetExtension(p).ToLowerInvariant())) ? Pick(e, DragDropEffects.Copy) : DragDropEffects.None,
                Drop = ReadLikeUpload },
            new Mode { Name = "Move-only app", About = "Some file managers and sync clients only take a Move. RuForge offers Copy only, so this should refuse.",
                Accept = e => Has(e, DataFormats.FileDrop) ? Pick(e, DragDropEffects.Move) : DragDropEffects.None, Drop = (e, c) => c.Log("would move: " + string.Join(", ", Files(e))) },
            new Mode { Name = "Text editor (text only)", About = "Notepad-style: takes Text or UnicodeText only. A pure file drag gets refused.",
                Accept = e => Has(e, DataFormats.UnicodeText) || Has(e, DataFormats.Text) ? Pick(e, DragDropEffects.Copy) : DragDropEffects.None,
                Drop = (e, c) => c.Log("text: " + e.Data.GetData(DataFormats.UnicodeText)) },
            new Mode { Name = "Virtual files (Outlook-style)", About = "Wants FileGroupDescriptorW + FileContents, the format mail clients use for attachments.",
                Accept = e => Has(e, "FileGroupDescriptorW") ? Pick(e, DragDropEffects.Copy) : DragDropEffects.None, Drop = DumpFormats },
            new Mode { Name = "Shell item app (Shell IDList Array)", About = "Some shell extensions and pickers read Shell IDList Array instead of FileDrop.",
                Accept = e => Has(e, "Shell IDList Array") ? Pick(e, DragDropEffects.Copy) : DragDropEffects.None, Drop = DumpFormats },
            new Mode { Name = "Inspector (accept, dump every format)", About = "Takes anything as Copy and logs every format and its value. Copies nothing.",
                Accept = e => Pick(e, DragDropEffects.Copy), Drop = DumpFormats },
            new Mode { Name = "Refuse everything", About = "Never accepts. The source should see the drop cancelled.",
                Accept = e => DragDropEffects.None, Drop = (e, c) => { } },
        };
    }

    static string Keys(int k) {
        var parts = new List<string>();
        if ((k & 1) != 0) parts.Add("L");
        if ((k & 2) != 0) parts.Add("R");
        if ((k & 16) != 0) parts.Add("M");
        if ((k & 4) != 0) parts.Add("Shift");
        if ((k & 8) != 0) parts.Add("Ctrl");
        if ((k & 32) != 0) parts.Add("Alt");
        return parts.Count == 0 ? "none" : string.Join("+", parts);
    }

    static string Under(Point p) {
        var h = GetAncestor(WindowFromPoint(p), 2);
        var cls = new StringBuilder(128);
        var title = new StringBuilder(128);
        GetClassName(h, cls, 128);
        GetWindowText(h, title, 128);
        var ex = GetWindowLong(h, -20);
        var through = (ex & 0x20) != 0 ? " click-through" : "";
        return cls + " \"" + title + "\"" + through;
    }

    static Label Row(TableLayoutPanel t, string name) {
        t.Controls.Add(new Label { Text = name, ForeColor = Muted, AutoSize = true, Margin = new Padding(0, 3, 12, 3) });
        var v = new Label { Text = "-", ForeColor = Text, AutoSize = true, Margin = new Padding(0, 3, 0, 3) };
        t.Controls.Add(v);
        return v;
    }

    [STAThread]
    public static void Main(string[] args) {
        var ctx = new Ctx { Out = args.Length > 0 ? args[0] : Path.Combine(Path.GetTempPath(), "ruforge-drop-target") };
        var modes = Modes();
        var font = new Font("Segoe UI", 9.5f);
        var form = new Form { Text = "Drop target (RuForge dev)", Width = 620, Height = 760, TopMost = true, BackColor = Bg, ForeColor = Text, Font = font };

        var log = new ListBox { Dock = DockStyle.Fill, BackColor = Surface, ForeColor = Text, BorderStyle = BorderStyle.None, HorizontalScrollbar = true, IntegralHeight = false, SelectionMode = SelectionMode.MultiExtended };
        // The same lines go to a file next to the out folder, so an agent can read a test run.
        Directory.CreateDirectory(ctx.Out);
        var logFile = Path.Combine(ctx.Out, "drop-target.log");
        File.WriteAllText(logFile, "");
        ctx.Log = s => {
            var line = DateTime.Now.ToString("HH:mm:ss.fff") + "  " + s;
            log.Items.Add(line);
            log.TopIndex = Math.Max(0, log.Items.Count - 1);
            try { File.AppendAllText(logFile, line + Environment.NewLine); } catch (IOException) { }
        };
        log.KeyDown += (s, e) => {
            if (e.Control && e.KeyCode == System.Windows.Forms.Keys.A) { for (int i = 0; i < log.Items.Count; i++) log.SetSelected(i, true); e.Handled = true; }
            if (e.Control && e.KeyCode == System.Windows.Forms.Keys.C && log.SelectedItems.Count > 0) { Clipboard.SetText(string.Join(Environment.NewLine, log.SelectedItems.Cast<string>())); e.Handled = true; }
        };

        var top = new FlowLayoutPanel { Dock = DockStyle.Top, Height = 92, Padding = new Padding(12, 10, 12, 0), FlowDirection = FlowDirection.TopDown, WrapContents = false };
        var picker = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 580, BackColor = Raised, ForeColor = Text, FlatStyle = FlatStyle.Flat };
        foreach (var m in modes) picker.Items.Add(m.Name);
        var about = new Label { ForeColor = Muted, Width = 580, Height = 40, Margin = new Padding(0, 6, 0, 0) };
        top.Controls.Add(picker);
        top.Controls.Add(about);

        var zone = new Label { Dock = DockStyle.Top, Height = 150, AllowDrop = true, TextAlign = ContentAlignment.MiddleCenter, BackColor = Raised, Font = new Font("Segoe UI Semibold", 14f), Text = "Drop here" };

        var state = new TableLayoutPanel { Dock = DockStyle.Top, AutoSize = true, ColumnCount = 2, Padding = new Padding(12, 10, 12, 10) };
        var cursor = Row(state, "Cursor");
        var buttons = Row(state, "Buttons / keys");
        var under = Row(state, "Window under cursor");
        var phase = Row(state, "Drag phase");
        var keyState = Row(state, "OLE KeyState");
        var allowed = Row(state, "Source allows");
        var answer = Row(state, "We answer");
        var formats = Row(state, "Formats offered");
        var outDir = Row(state, "Out folder");
        formats.MaximumSize = new Size(440, 0);
        outDir.Text = ctx.Out;

        picker.SelectedIndexChanged += (s, e) => { about.Text = modes[picker.SelectedIndex].About; ctx.Log("mode: " + picker.SelectedItem); };
        picker.SelectedIndex = 0;

        int overs = 0;
        Action<DragEventArgs, string> show = (e, name) => {
            var mode = modes[picker.SelectedIndex];
            e.Effect = mode.Accept(e);
            phase.Text = name + (name == "Over" ? " x" + overs : "");
            keyState.Text = e.KeyState + " (" + Keys(e.KeyState) + ")";
            allowed.Text = e.AllowedEffect.ToString();
            answer.Text = e.Effect.ToString();
            zone.BackColor = e.Effect == DragDropEffects.None ? No : Ok;
        };
        zone.DragEnter += (s, e) => {
            overs = 0;
            show(e, "Enter");
            formats.Text = string.Join(", ", e.Data.GetFormats(false));
            ctx.Log("enter at " + e.X + "," + e.Y + " allowed=" + e.AllowedEffect + " answer=" + e.Effect + " files=" + Files(e).Length);
        };
        zone.DragOver += (s, e) => { overs++; show(e, "Over"); };
        zone.DragLeave += (s, e) => { phase.Text = "Leave after " + overs + " moves"; zone.BackColor = Raised; ctx.Log("leave"); };
        zone.DragDrop += (s, e) => {
            show(e, "Drop");
            zone.BackColor = Raised;
            ctx.Log("drop as " + e.Effect + ": " + string.Join(" | ", Files(e)));
            if (e.Effect == DragDropEffects.None) return;
            try { modes[picker.SelectedIndex].Drop(e, ctx); } catch (Exception ex) { ctx.Log("drop handler failed: " + ex.Message); }
        };

        // Polls outside of drags too, so the cursor and button state stay visible while RuForge owns the mouse.
        var timer = new Timer { Interval = 30 };
        timer.Tick += (s, e) => {
            var p = Cursor.Position;
            var c = zone.PointToClient(p);
            cursor.Text = p.X + ", " + p.Y + "  (zone " + c.X + ", " + c.Y + ")";
            buttons.Text = Control.MouseButtons + " / " + Control.ModifierKeys;
            under.Text = Under(p);
        };
        timer.Start();

        form.Controls.Add(log);
        form.Controls.Add(state);
        form.Controls.Add(zone);
        form.Controls.Add(top);
        ctx.Log("ready, out folder " + ctx.Out + ", log file " + logFile + " (Ctrl+A, Ctrl+C copies the list)");
        Application.Run(form);
    }
}
