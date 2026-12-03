// MIT License. See LICENSE. No credential collection, shell execution or network client.
using System;
using System.Collections;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Threading;
using System.Windows.Forms;

internal static class Launcher
{
    private const string Title = "Energie Agent Austria";
    private static bool selfTest;

    [STAThread]
    private static int Main(string[] args)
    {
        selfTest = args.Length == 1 && args[0] == "--self-test";
        bool simulation = args.Length == 1 && args[0] == "--simulation";
        if (args.Length != 0 && !selfTest && !simulation) return 64;
        Application.EnableVisualStyles();
        try
        {
            // Version-specific local mutex: parallel shortcuts must not start duplicate sessions.
            string identity = System.Security.Principal.WindowsIdentity.GetCurrent().User.Value;
            using (var mutex = new Mutex(false, "Local\\EnergieAgentAustria-" + identity))
            {
                bool owned;
                try { owned = mutex.WaitOne(0); } catch (AbandonedMutexException) { owned = true; }
                if (!owned) return Fail("Die Anwendung läuft bereits. Öffne das vorhandene Energie-Agent-Austria-Fenster.", 2);
                try { return Run(simulation); } finally { mutex.ReleaseMutex(); }
            }
        }
        catch { return Fail("Die Anwendung konnte nicht sicher gestartet werden. Repariere die Installation über Windows → Installierte Apps. Es wurden keine Zugangsdaten protokolliert.", 1); }
    }

    private static int Run(bool simulation)
    {
        string root = Path.GetFullPath(AppDomain.CurrentDomain.BaseDirectory);
        CheckDirectoryChain(root);
        // Hashes are compiled into this launcher, not read from an editable sidecar file.
        foreach (var item in PayloadIntegrity.Files)
        {
            string filename = Path.GetFullPath(Path.Combine(root, item.Key));
            if (!filename.StartsWith(root, StringComparison.OrdinalIgnoreCase)) throw new IOException();
            CheckDirectoryChain(Path.GetDirectoryName(filename));
            if (!File.Exists(filename) || (File.GetAttributes(filename) & FileAttributes.ReparsePoint) != 0) throw new IOException();
            using (var hash = SHA256.Create())
            using (var stream = new FileStream(filename, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                string actual = BitConverter.ToString(hash.ComputeHash(stream)).Replace("-", "").ToLowerInvariant();
                if (actual != item.Value) return Fail("Programmdateien fehlen oder wurden verändert. Bitte die Installation reparieren. Der Portaltest wurde nicht gestartet.", 3);
            }
        }
        if (selfTest) return 0;
        string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        if (String.IsNullOrEmpty(local) || !Directory.Exists(local)) throw new IOException();
        CheckDirectoryChain(local);
        var start = new ProcessStartInfo
        {
            FileName = Path.Combine(root, "runtime", "node.exe"),
            Arguments = "\"" + Path.Combine(root, "portal_test", "main.cjs") + "\" --installed" + (simulation ? " --simulation" : ""),
            WorkingDirectory = root,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            RedirectStandardInput = true
        };
        // Inherited interpreter/debug/TLS overrides must not load code, capture keys or bypass TLS.
        var keys = new System.Collections.Generic.List<string>();
        foreach (DictionaryEntry pair in start.EnvironmentVariables) keys.Add((string)pair.Key);
        foreach (string key in keys)
        {
            string upper = key.ToUpperInvariant();
            if (upper.StartsWith("NODE_") || upper.StartsWith("OPENSSL_") || upper.StartsWith("SSL_") ||
                upper.StartsWith("ELECTRON_") || upper.StartsWith("CHROME_") || upper.StartsWith("EDGE_") ||
                upper == "SSLKEYLOGFILE" || upper == "HTTP_PROXY" || upper == "HTTPS_PROXY" || upper == "ALL_PROXY" || upper == "NO_PROXY")
                start.EnvironmentVariables.Remove(key);
        }
        start.EnvironmentVariables["LOCALAPPDATA"] = local;
        start.EnvironmentVariables["PATH"] = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "System32");
        using (var child = new Process { StartInfo = start })
        {
            // Drain output without saving it or displaying arbitrary process messages.
            child.OutputDataReceived += delegate { };
            child.ErrorDataReceived += delegate { };
            if (!child.Start()) throw new IOException();
            child.StandardInput.Close();
            child.BeginOutputReadLine();
            child.BeginErrorReadLine();
            child.WaitForExit();
            if (child.ExitCode != 0) return Fail("Der Test konnte nicht vollständig ausgeführt oder bereinigt werden. Prüfe, ob Chrome oder Edge installiert ist. Hinweise zu möglichen temporären Restdateien stehen in der mitgelieferten Anleitung.", 4);
        }
        return 0;
    }

    private static void CheckDirectoryChain(string directory)
    {
        if (String.IsNullOrEmpty(directory) || directory.StartsWith("\\\\", StringComparison.Ordinal)) throw new IOException();
        for (var item = new DirectoryInfo(directory); item != null; item = item.Parent)
            if (!item.Exists || (item.Attributes & FileAttributes.ReparsePoint) != 0) throw new IOException();
    }

    private static int Fail(string text, int code)
    {
        if (!selfTest) MessageBox.Show(text, Title, MessageBoxButtons.OK, MessageBoxIcon.Information);
        return code;
    }
}
