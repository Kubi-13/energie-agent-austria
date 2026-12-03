// MIT License. Synthetic data only; test-root constructor is absent from production builds.
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

internal static class HistoryStoreTests
{
    private static string workspace;
    private static int passed, skipped;
    private static readonly byte[] Example = Encoding.UTF8.GetBytes("{\"meter\":\"SYNTHETIC-NOT-A-PERSON\",\"value\":1.25,\"label\":\"Strom für Österreich\"}");
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.U1)]
    private static extern bool CreateSymbolicLink(string link, string target, int flags);

    private static int Main(string[] args)
    {
        try
        {
            if (args.Length != 1 || !Directory.Exists(args[0]) || Directory.GetFileSystemEntries(args[0]).Length != 0)
                throw new Exception("A new empty test workspace is required.");
            workspace = Path.GetFullPath(args[0]);
            Run("empty read and exact revision", Empty);
            Run("DPAPI roundtrip, reopen and no plaintext", Roundtrip);
            Run("CAS rejects another instance's stale write", Cas);
            Run("tombstone prevents stale and zero-revision writes", Tombstone);
            Run("corrupt containers never auto-overwrite", Tamper);
            Run("header nonce is authenticated by encrypted nonce", Nonce);
            Run("invalid decrypted UTF-8 is unavailable", InvalidStoredUtf8);
            Run("unfinished encrypted .new requires explicit removal", Pending);
            Run("failed replace keeps old file and encrypted pending file", FailedReplace);
            Run("exclusive lock rejects all competing operations", Lock);
            Run("maximum payload and input validation", Limits);
            Run("unsafe path forms and directory aliases rejected", Paths);
            Run("binary protocol roundtrip and sanitised errors", Protocol);
            Run("malformed protocol never performs storage operations", InvalidProtocol);
            Run("filesystem links rejected when available", Links);
            Console.WriteLine("PASS " + passed + " native tests; " + skipped + " optional checks skipped.");
            return 0;
        }
        catch (Exception error)
        {
            // Test diagnostics contain only test names and synthetic data; production emits none.
            Console.Error.WriteLine("FAIL " + error.GetType().Name + ": " + error.Message);
            return 1;
        }
    }

    private static void Run(string name, Action<string> action)
    {
        string directory = Path.Combine(workspace, "case-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(directory);
        int previousSkipped = skipped;
        action(directory);
        if (skipped == previousSkipped)
        {
            passed++;
            Console.WriteLine("OK " + name);
        }
    }

    private static void Empty(string directory)
    {
        HistorySnapshot value = new WindowsHistoryStore(directory).Read();
        Assert(value.Payload.Length == 0 && IsZero(value.Revision), "empty state");
        Assert(!File.Exists(Path.Combine(directory, WindowsHistoryStore.DataName)), "empty read created personal record");
        Assert(File.Exists(Path.Combine(directory, WindowsHistoryStore.LockName)), "persistent lock missing");
    }

    private static void Roundtrip(string directory)
    {
        var store = new WindowsHistoryStore(directory);
        HistorySnapshot saved = store.Write(new byte[32], Example);
        byte[] container = File.ReadAllBytes(Path.Combine(directory, WindowsHistoryStore.DataName));
        Assert(Encoding.ASCII.GetString(container, 0, 8) == "EAAHST01", "container magic");
        Assert(!Contains(container, Example) && !Contains(container, Encoding.UTF8.GetBytes("SYNTHETIC-NOT-A-PERSON")), "plaintext on disk");
        Assert(Equal(Hash(container), saved.Revision), "revision is not the container hash");
        HistorySnapshot restored = new WindowsHistoryStore(directory).Read();
        Assert(Equal(restored.Payload, Example) && Equal(restored.Revision, saved.Revision), "reopen mismatch");
        Assert(Directory.GetFiles(directory).Length == 2, "unexpected files");
    }

    private static void Cas(string directory)
    {
        var first = new WindowsHistoryStore(directory);
        var second = new WindowsHistoryStore(directory);
        byte[] stale = second.Read().Revision;
        HistorySnapshot saved = first.Write(first.Read().Revision, Example);
        byte[] original = File.ReadAllBytes(Path.Combine(directory, WindowsHistoryStore.DataName));
        Expect(3, delegate { second.Write(stale, Example); });
        Assert(Equal(original, File.ReadAllBytes(Path.Combine(directory, WindowsHistoryStore.DataName))), "stale write changed record");
        HistorySnapshot update = second.Write(saved.Revision, Encoding.UTF8.GetBytes("{\"value\":2}"));
        Assert(!Equal(update.Revision, saved.Revision), "new revision not generated");
        Expect(3, delegate { first.Write(saved.Revision, Example); });
    }

    private static void Tombstone(string directory)
    {
        var store = new WindowsHistoryStore(directory);
        HistorySnapshot saved = store.Write(new byte[32], Example);
        HistorySnapshot removed = new WindowsHistoryStore(directory).Remove();
        byte[] container = File.ReadAllBytes(Path.Combine(directory, WindowsHistoryStore.DataName));
        Assert(container.Length == 44 && WindowsHistoryStore.ReadUInt32(container, 40) == 0, "tombstone contains payload");
        Assert(!IsZero(removed.Revision) && !Equal(removed.Revision, saved.Revision), "tombstone revision");
        Assert(store.Read().Payload.Length == 0, "removed payload returned");
        Expect(3, delegate { store.Write(saved.Revision, Example); });
        Expect(3, delegate { store.Write(new byte[32], Example); });
        HistorySnapshot again = store.Remove();
        Assert(!Equal(again.Revision, removed.Revision), "repeated removal reused revision");
        Expect(3, delegate { store.Write(removed.Revision, Example); });
        store.Write(again.Revision, Example);
        Assert(Equal(store.Read().Payload, Example), "explicit new write after deletion failed");
    }

    private static void Tamper(string directory)
    {
        var store = new WindowsHistoryStore(directory);
        HistorySnapshot saved = store.Write(new byte[32], Example);
        string filename = Path.Combine(directory, WindowsHistoryStore.DataName);
        byte[] original = File.ReadAllBytes(filename);
        var mutations = new List<byte[]>();
        byte[] magic = (byte[])original.Clone(); magic[0] ^= 1; mutations.Add(magic);
        byte[] cipher = (byte[])original.Clone(); cipher[cipher.Length - 1] ^= 1; mutations.Add(cipher);
        byte[] length = (byte[])original.Clone(); WindowsHistoryStore.WriteUInt32(length, 40, UInt32.MaxValue); mutations.Add(length);
        byte[] truncated = new byte[43]; Buffer.BlockCopy(original, 0, truncated, 0, truncated.Length); mutations.Add(truncated);
        byte[] extra = new byte[original.Length + 1]; Buffer.BlockCopy(original, 0, extra, 0, original.Length); mutations.Add(extra);
        foreach (byte[] broken in mutations)
        {
            File.WriteAllBytes(filename, broken);
            Expect(2, delegate { store.Read(); });
            Expect(2, delegate { store.Write(saved.Revision, Example); });
            Expect(2, delegate { store.Write(new byte[32], Example); });
            Assert(Equal(broken, File.ReadAllBytes(filename)), "corrupt file overwritten");
        }
        store.Remove();
        Assert(store.Read().Payload.Length == 0, "explicit removal of corrupt file failed");
    }

    private static void Nonce(string directory)
    {
        var store = new WindowsHistoryStore(directory);
        store.Write(new byte[32], Example);
        string filename = Path.Combine(directory, WindowsHistoryStore.DataName);
        byte[] bytes = File.ReadAllBytes(filename); bytes[8] ^= 1; File.WriteAllBytes(filename, bytes);
        Expect(2, delegate { store.Read(); });
        Assert(Equal(bytes, File.ReadAllBytes(filename)), "nonce corruption overwritten");
    }

    private static void InvalidStoredUtf8(string directory)
    {
        byte[] nonce = new byte[32]; nonce[0] = 17;
        byte[] plain = new byte[34]; Buffer.BlockCopy(nonce, 0, plain, 0, 32); plain[32] = 0xc0; plain[33] = 0xaf;
        byte[] encrypted = ProtectedData.Protect(plain, null, DataProtectionScope.CurrentUser);
        byte[] container = new byte[44 + encrypted.Length];
        Buffer.BlockCopy(Encoding.ASCII.GetBytes("EAAHST01"), 0, container, 0, 8);
        Buffer.BlockCopy(nonce, 0, container, 8, 32);
        WindowsHistoryStore.WriteUInt32(container, 40, (uint)encrypted.Length);
        Buffer.BlockCopy(encrypted, 0, container, 44, encrypted.Length);
        File.WriteAllBytes(Path.Combine(directory, WindowsHistoryStore.DataName), container);
        Expect(2, delegate { new WindowsHistoryStore(directory).Read(); });
    }

    private static void Pending(string directory)
    {
        var store = new WindowsHistoryStore(directory);
        HistorySnapshot saved = store.Write(new byte[32], Example);
        string data = Path.Combine(directory, WindowsHistoryStore.DataName), pending = Path.Combine(directory, WindowsHistoryStore.PendingName);
        byte[] original = File.ReadAllBytes(data); File.WriteAllBytes(pending, original);
        Expect(2, delegate { store.Read(); });
        Expect(2, delegate { store.Write(saved.Revision, Example); });
        Assert(Equal(original, File.ReadAllBytes(data)) && Equal(original, File.ReadAllBytes(pending)), "unfinished file auto-recovered");
        store.Remove();
        Assert(!File.Exists(pending) && store.Read().Payload.Length == 0, "explicit removal left pending data");
        Expect(3, delegate { store.Write(saved.Revision, Example); });
    }

    private static void FailedReplace(string directory)
    {
        var store = new WindowsHistoryStore(directory);
        HistorySnapshot saved = store.Write(new byte[32], Example);
        string filename = Path.Combine(directory, WindowsHistoryStore.DataName);
        byte[] original = File.ReadAllBytes(filename);
        byte[] next = Encoding.UTF8.GetBytes("{\"unique\":\"NEVER-PLAINTEXT-TEMP-FILE\"}");
        using (var held = new FileStream(filename, FileMode.Open, FileAccess.Read, FileShare.Read))
            Expect(2, delegate { store.Write(saved.Revision, next); });
        Assert(Equal(original, File.ReadAllBytes(filename)), "failed replace lost original");
        byte[] pending = File.ReadAllBytes(Path.Combine(directory, WindowsHistoryStore.PendingName));
        Assert(pending.Length > 44 && !Contains(pending, next), "pending file contains plaintext");
        Expect(2, delegate { store.Read(); });
        store.Remove();
        Assert(store.Read().Payload.Length == 0, "pending failure not removable");
    }

    private static void Lock(string directory)
    {
        var store = new WindowsHistoryStore(directory);
        HistorySnapshot saved = store.Write(new byte[32], Example);
        using (var held = new FileStream(Path.Combine(directory, WindowsHistoryStore.LockName), FileMode.Open, FileAccess.ReadWrite, FileShare.None))
        {
            Expect(4, delegate { store.Read(); });
            Expect(4, delegate { store.Write(saved.Revision, Example); });
            Expect(4, delegate { store.Remove(); });
        }
        Assert(Equal(store.Read().Payload, Example), "lock changed data");
    }

    private static void Limits(string directory)
    {
        var store = new WindowsHistoryStore(directory);
        byte[] maximum = new byte[WindowsHistoryStore.MaximumPayload];
        for (int i = 0; i < maximum.Length; i++) maximum[i] = 97;
        HistorySnapshot saved = store.Write(new byte[32], maximum);
        Assert(Equal(store.Read().Payload, maximum), "maximum-sized roundtrip failed");
        Expect(1, delegate { store.Write(saved.Revision, new byte[WindowsHistoryStore.MaximumPayload + 1]); });
        Expect(1, delegate { store.Write(saved.Revision, new byte[0]); });
        Expect(1, delegate { store.Write(saved.Revision, new byte[] { 0xc0, 0xaf }); });
        Expect(1, delegate { store.Write(new byte[31], Example); });
        Assert(Equal(store.Read().Revision, saved.Revision), "invalid input changed data");
    }

    private static void Paths(string directory)
    {
        foreach (string value in new[] { "relative", "\\\\server\\share\\history", "\\\\?\\C:\\history", directory + "\\..\\alias", directory + ":ads", directory + "\\trailing.", directory + "\\CON", directory + "\\a/b" })
            Expect(2, delegate { new WindowsHistoryStore(value); });
        string data = Path.Combine(directory, WindowsHistoryStore.DataName);
        Directory.CreateDirectory(data);
        Expect(2, delegate { new WindowsHistoryStore(directory).Read(); });
        Expect(2, delegate { new WindowsHistoryStore(directory).Remove(); });
        Assert(Directory.Exists(data), "directory alias was deleted");
    }

    private static void Protocol(string directory)
    {
        byte[] initial = Call(directory, Frame(1, new byte[32], new byte[0]));
        Assert(initial.Length == 45 && initial[8] == 0, "initial response");
        byte[] saved = Call(directory, Frame(2, new byte[32], Example));
        Assert(saved.Length == 45 && saved[8] == 0, "write response");
        byte[] current = Call(directory, Frame(1, new byte[32], new byte[0]));
        Assert(current[8] == 0 && WindowsHistoryStore.ReadUInt32(current, 41) == Example.Length, "read response length");
        Assert(Encoding.ASCII.GetString(current, 0, 8) == "EAAST001", "response magic");
        byte[] payload = new byte[Example.Length]; Buffer.BlockCopy(current, 45, payload, 0, payload.Length);
        Assert(Equal(payload, Example), "read response payload");
        byte[] conflict = Call(directory, Frame(2, new byte[32], Example));
        AssertError(conflict, 3);
        byte[] removed = Call(directory, Frame(3, new byte[32], new byte[0]));
        Assert(removed[8] == 0 && removed.Length == 45, "remove response");
    }

    private static void InvalidProtocol(string directory)
    {
        var malformed = new List<byte[]>();
        malformed.Add(new byte[0]);
        byte[] badMagic = Frame(1, new byte[32], new byte[0]); badMagic[0] ^= 1; malformed.Add(badMagic);
        malformed.Add(Frame(4, new byte[32], new byte[0]));
        malformed.Add(Frame(2, new byte[32], new byte[0]));
        malformed.Add(Frame(1, new byte[32], new byte[] { 1 }));
        byte[] nonzero = new byte[32]; nonzero[0] = 1;
        malformed.Add(Frame(1, nonzero, new byte[0])); malformed.Add(Frame(3, nonzero, new byte[0]));
        byte[] extra = new byte[46]; Buffer.BlockCopy(Frame(1, new byte[32], new byte[0]), 0, extra, 0, 45); malformed.Add(extra);
        byte[] huge = Frame(2, new byte[32], new byte[0]); WindowsHistoryStore.WriteUInt32(huge, 41, UInt32.MaxValue); malformed.Add(huge);
        byte[] truncated = Frame(2, new byte[32], new byte[0]); WindowsHistoryStore.WriteUInt32(truncated, 41, 5); malformed.Add(truncated);
        foreach (byte[] request in malformed)
        {
            int calls = 0;
            using (var input = new MemoryStream(request))
            using (var output = new MemoryStream())
            {
                int exit = HistoryHost.Run(new string[0], input, output, delegate { calls++; return new WindowsHistoryStore(directory); });
                Assert(exit == 0 && calls == 0, "malformed request reached storage");
                AssertError(output.ToArray(), 1);
            }
        }
        using (var input = new MemoryStream(Frame(1, new byte[32], new byte[0])))
        using (var output = new MemoryStream())
        {
            HistoryHost.Run(new[] { "--path" }, input, output, delegate { throw new Exception("must not run"); });
            AssertError(output.ToArray(), 1);
        }
        AssertError(Call(directory, Frame(2, new byte[32], new byte[] { 0xc0, 0xaf })), 1);
        Assert(Directory.GetFileSystemEntries(directory).Length == 0, "invalid protocol created files");
    }

    private static void Links(string directory)
    {
        string target = Path.Combine(directory, "target"), link = Path.Combine(directory, "alias");
        Directory.CreateDirectory(target);
        if (!CreateSymbolicLink(link, target, 3))
        {
            int error = Marshal.GetLastWin32Error();
            skipped++;
            Console.WriteLine("SKIP optional symbolic-link check: Windows denied link creation (" + error + ").");
            return;
        }
        try
        {
            Expect(2, delegate { new WindowsHistoryStore(link).Read(); });
            Expect(2, delegate { new WindowsHistoryStore(link).Remove(); });
            Assert(Directory.GetFileSystemEntries(target).Length == 0, "linked directory touched");
        }
        finally { Directory.Delete(link); }
    }

    private static byte[] Frame(byte operation, byte[] revision, byte[] payload)
    {
        byte[] frame = new byte[45 + payload.Length];
        Buffer.BlockCopy(Encoding.ASCII.GetBytes("EAAST001"), 0, frame, 0, 8);
        frame[8] = operation; Buffer.BlockCopy(revision, 0, frame, 9, 32);
        WindowsHistoryStore.WriteUInt32(frame, 41, (uint)payload.Length);
        Buffer.BlockCopy(payload, 0, frame, 45, payload.Length);
        return frame;
    }

    private static byte[] Call(string directory, byte[] request)
    {
        using (var input = new MemoryStream(request))
        using (var output = new MemoryStream())
        {
            Assert(HistoryHost.Run(new string[0], input, output, delegate { return new WindowsHistoryStore(directory); }) == 0, "host exit");
            return output.ToArray();
        }
    }

    private static void AssertError(byte[] response, byte status)
    {
        Assert(response.Length == 45 && response[8] == status, "wrong error response");
        Assert(Encoding.ASCII.GetString(response, 0, 8) == "EAAST001", "wrong error magic");
        for (int i = 9; i < response.Length; i++) Assert(response[i] == 0, "error leaked revision/payload");
    }

    private static void Expect(byte status, Action action)
    {
        try { action(); }
        catch (HistoryStoreException error) { Assert(error.Status == status, "wrong storage status " + error.Status + ", expected " + status); return; }
        throw new Exception("Expected storage status " + status + ".");
    }
    private static bool IsZero(byte[] value) { foreach (byte item in value) if (item != 0) return false; return true; }
    private static void Assert(bool condition, string message) { if (!condition) throw new Exception(message); }
    private static byte[] Hash(byte[] bytes) { using (var sha = SHA256.Create()) return sha.ComputeHash(bytes); }
    private static bool Equal(byte[] left, byte[] right)
    {
        if (left.Length != right.Length) return false;
        for (int i = 0; i < left.Length; i++) if (left[i] != right[i]) return false;
        return true;
    }
    private static bool Contains(byte[] haystack, byte[] needle)
    {
        for (int i = 0; i <= haystack.Length - needle.Length; i++)
        {
            bool same = true;
            for (int j = 0; j < needle.Length; j++) if (haystack[i + j] != needle[j]) { same = false; break; }
            if (same) return true;
        }
        return false;
    }
}
