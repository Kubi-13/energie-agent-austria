// MIT License. Native current-user storage; no credentials, network or configurable paths.
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

internal sealed class HistoryStoreException : Exception
{
    internal readonly byte Status;
    internal HistoryStoreException(byte status) : base("History storage is unavailable.") { Status = status; }
}

internal sealed class HistorySnapshot
{
    internal readonly byte[] Revision;
    internal readonly byte[] Payload;
    internal HistorySnapshot(byte[] revision, byte[] payload) { Revision = revision; Payload = payload; }
}

internal sealed class WindowsHistoryStore
{
    internal const int MaximumPayload = 2 * 1024 * 1024;
    internal const int MaximumCiphertext = MaximumPayload + 64 * 1024;
    internal const string DataName = "household.bin";
    internal const string PendingName = "household.bin.new";
    internal const string LockName = "household.bin.lock";
    private const int HeaderSize = 44;
    private static readonly byte[] Magic = Encoding.ASCII.GetBytes("EAAHST01");
    private static readonly UTF8Encoding StrictUtf8 = new UTF8Encoding(false, true);
    private readonly string root;

    [DllImport("shell32.dll")]
    private static extern int SHGetKnownFolderPath(ref Guid folder, uint flags, IntPtr token, out IntPtr path);

    internal WindowsHistoryStore()
    {
        // Do not trust environment variables or a caller-provided product path.
        Guid localAppData = new Guid("F1B32785-6FBA-4FCF-9D55-7B8E7F157091");
        IntPtr pointer = IntPtr.Zero;
        try
        {
            if (SHGetKnownFolderPath(ref localAppData, 0, IntPtr.Zero, out pointer) != 0 || pointer == IntPtr.Zero)
                throw Unavailable();
            string directory = Marshal.PtrToStringUni(pointer);
            ValidatePath(directory);
            CheckDirectories(directory, false);
            root = Path.Combine(directory, "EnergieAgentAustria", "history");
            ValidatePath(root);
        }
        finally { if (pointer != IntPtr.Zero) Marshal.FreeCoTaskMem(pointer); }
    }

#if HISTORY_TESTS
    // Compiled exclusively into the separate test executable, never the shipped host.
    internal WindowsHistoryStore(string testRoot)
    {
        ValidatePath(testRoot);
        root = testRoot;
    }
#endif

    internal HistorySnapshot Read()
    {
        return Guard(delegate
        {
            using (Acquire())
            {
                RejectPending();
                return Load();
            }
        });
    }

    internal HistorySnapshot Write(byte[] expectedRevision, byte[] payload)
    {
        if (expectedRevision == null || expectedRevision.Length != 32 || payload == null ||
            payload.Length == 0 || payload.Length > MaximumPayload) throw new HistoryStoreException(1);
        ValidateUtf8(payload, 0, payload.Length, 1);
        return Guard(delegate
        {
            using (Acquire())
            {
                RejectPending();
                HistorySnapshot previous = Load();
                try
                {
                    // Validate/decrypt the previous record even when the expected revision differs.
                    if (!Equal(previous.Revision, expectedRevision)) throw new HistoryStoreException(3);
                }
                finally { Array.Clear(previous.Payload, 0, previous.Payload.Length); }
                byte[] nonce = NewNonce();
                byte[] plaintext = new byte[32 + payload.Length];
                byte[] ciphertext;
                try
                {
                    Buffer.BlockCopy(nonce, 0, plaintext, 0, 32);
                    Buffer.BlockCopy(payload, 0, plaintext, 32, payload.Length);
                    ciphertext = ProtectedData.Protect(plaintext, null, DataProtectionScope.CurrentUser);
                }
                finally { Array.Clear(plaintext, 0, plaintext.Length); }
                if (ciphertext.Length == 0 || ciphertext.Length > payload.Length + 64 * 1024) throw Unavailable();
                byte[] container = Container(nonce, ciphertext);
                Commit(container);
                return new HistorySnapshot(Hash(container), new byte[0]);
            }
        });
    }

    internal HistorySnapshot Remove()
    {
        return Guard(delegate
        {
            using (Acquire())
            {
                // Explicit deletion may replace a corrupt record, but never follows links.
                string destination = FixedFile(DataName);
                CheckFile(destination);
                string pending = FixedFile(PendingName);
                if (CheckFile(pending)) File.Delete(pending);
                byte[] tombstone = Container(NewNonce(), new byte[0]);
                // Atomic replacement avoids an absent-file gap that could revive revision zero.
                Commit(tombstone);
                return new HistorySnapshot(Hash(tombstone), new byte[0]);
            }
        });
    }

    private static HistorySnapshot Guard(Func<HistorySnapshot> operation)
    {
        try { return operation(); }
        catch (HistoryStoreException) { throw; }
        catch { throw Unavailable(); }
    }

    private FileStream Acquire()
    {
        CheckDirectories(root, true);
        string filename = FixedFile(LockName);
        CheckFile(filename);
        FileStream handle;
        try { handle = new FileStream(filename, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None); }
        catch (IOException error)
        {
            int code = Marshal.GetHRForException(error) & 0xffff;
            if (code == 32 || code == 33) throw new HistoryStoreException(4);
            throw;
        }
        try
        {
            CheckDirectories(root, false);
            CheckFile(filename);
            return handle;
        }
        catch { handle.Dispose(); throw; }
    }

    private HistorySnapshot Load()
    {
        string filename = FixedFile(DataName);
        if (!CheckFile(filename)) return new HistorySnapshot(new byte[32], new byte[0]);
        byte[] container;
        using (var stream = new FileStream(filename, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            if (stream.Length < HeaderSize || stream.Length > HeaderSize + MaximumCiphertext) throw Unavailable();
            container = new byte[(int)stream.Length];
            ReadExactly(stream, container, 0, container.Length);
            if (stream.ReadByte() != -1) throw Unavailable();
        }
        for (int i = 0; i < Magic.Length; i++) if (container[i] != Magic[i]) throw Unavailable();
        uint cipherLength = ReadUInt32(container, 40);
        if (cipherLength > MaximumCiphertext || container.Length != HeaderSize + (long)cipherLength) throw Unavailable();
        byte[] revision = Hash(container);
        if (cipherLength == 0) return new HistorySnapshot(revision, new byte[0]);
        byte[] encrypted = new byte[(int)cipherLength];
        Buffer.BlockCopy(container, HeaderSize, encrypted, 0, encrypted.Length);
        byte[] plaintext = ProtectedData.Unprotect(encrypted, null, DataProtectionScope.CurrentUser);
        try
        {
            if (plaintext.Length <= 32 || plaintext.Length > MaximumPayload + 32 ||
                cipherLength > plaintext.Length - 32 + 64 * 1024) throw Unavailable();
            int difference = 0;
            for (int i = 0; i < 32; i++) difference |= plaintext[i] ^ container[8 + i];
            if (difference != 0) throw Unavailable();
            ValidateUtf8(plaintext, 32, plaintext.Length - 32, 2);
            byte[] payload = new byte[plaintext.Length - 32];
            Buffer.BlockCopy(plaintext, 32, payload, 0, payload.Length);
            return new HistorySnapshot(revision, payload);
        }
        finally { Array.Clear(plaintext, 0, plaintext.Length); }
    }

    private void RejectPending()
    {
        if (CheckFile(FixedFile(PendingName))) throw Unavailable();
    }

    private void Commit(byte[] container)
    {
        CheckDirectories(root, false);
        string pending = FixedFile(PendingName), destination = FixedFile(DataName);
        if (CheckFile(pending)) throw Unavailable();
        bool exists = CheckFile(destination);
        using (var stream = new FileStream(pending, FileMode.CreateNew, FileAccess.Write, FileShare.None,
            4096, FileOptions.WriteThrough))
        {
            stream.Write(container, 0, container.Length);
            stream.Flush(true);
        }
        CheckDirectories(root, false);
        CheckFile(pending);
        CheckFile(destination);
        // Never recover an interrupted .new automatically. It contains ciphertext only.
        if (exists) File.Replace(pending, destination, null);
        else File.Move(pending, destination);
    }

    private string FixedFile(string name) { return Path.Combine(root, name); }

    private static bool CheckFile(string filename)
    {
        FileAttributes attributes;
        try { attributes = File.GetAttributes(filename); }
        catch (FileNotFoundException) { return false; }
        catch (DirectoryNotFoundException) { return false; }
        if ((attributes & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != 0) throw Unavailable();
        return true;
    }

    private static void ValidatePath(string directory)
    {
        if (String.IsNullOrEmpty(directory) || directory.Length > 240 || directory.Length < 4 ||
            !((directory[0] >= 'A' && directory[0] <= 'Z') || (directory[0] >= 'a' && directory[0] <= 'z')) ||
            directory[1] != ':' || directory[2] != '\\' || directory.IndexOf('/') >= 0)
            throw Unavailable();
        string[] parts = directory.Substring(3).Split('\\');
        foreach (string part in parts)
        {
            if (part.Length == 0 || part == "." || part == ".." || part.EndsWith(".") || part.EndsWith(" ")) throw Unavailable();
            foreach (char character in part)
                if (character < 32 || "<>:\"|?*".IndexOf(character) >= 0) throw Unavailable();
            string device = part.Split('.')[0].ToUpperInvariant();
            if (device == "CON" || device == "PRN" || device == "AUX" || device == "NUL" ||
                (device.Length == 4 && (device.StartsWith("COM") || device.StartsWith("LPT")) && Char.IsDigit(device[3])))
                throw Unavailable();
        }
        try
        {
            if (!String.Equals(Path.GetFullPath(directory), directory, StringComparison.OrdinalIgnoreCase)) throw Unavailable();
        }
        catch { throw Unavailable(); }
    }

    private static void CheckDirectories(string directory, bool create)
    {
        ValidatePath(directory);
        string current = directory.Substring(0, 3);
        if ((File.GetAttributes(current) & FileAttributes.ReparsePoint) != 0) throw Unavailable();
        foreach (string part in directory.Substring(3).Split('\\'))
        {
            current = Path.Combine(current, part);
            FileAttributes attributes;
            try { attributes = File.GetAttributes(current); }
            catch (FileNotFoundException)
            {
                if (!create) throw;
                Directory.CreateDirectory(current);
                attributes = File.GetAttributes(current);
            }
            catch (DirectoryNotFoundException)
            {
                if (!create) throw;
                Directory.CreateDirectory(current);
                attributes = File.GetAttributes(current);
            }
            if ((attributes & FileAttributes.Directory) == 0 || (attributes & FileAttributes.ReparsePoint) != 0) throw Unavailable();
        }
    }

    private static void ValidateUtf8(byte[] value, int offset, int count, byte errorStatus)
    {
        try { StrictUtf8.GetCharCount(value, offset, count); }
        catch (DecoderFallbackException) { throw new HistoryStoreException(errorStatus); }
    }

    private static byte[] Container(byte[] nonce, byte[] ciphertext)
    {
        byte[] result = new byte[HeaderSize + ciphertext.Length];
        Buffer.BlockCopy(Magic, 0, result, 0, Magic.Length);
        Buffer.BlockCopy(nonce, 0, result, 8, 32);
        WriteUInt32(result, 40, (uint)ciphertext.Length);
        Buffer.BlockCopy(ciphertext, 0, result, HeaderSize, ciphertext.Length);
        return result;
    }

    internal static void ReadExactly(Stream stream, byte[] target, int offset, int count)
    {
        while (count != 0)
        {
            int read = stream.Read(target, offset, count);
            if (read == 0) throw new EndOfStreamException();
            offset += read; count -= read;
        }
    }

    internal static uint ReadUInt32(byte[] bytes, int offset)
    {
        return (uint)bytes[offset] | ((uint)bytes[offset + 1] << 8) | ((uint)bytes[offset + 2] << 16) | ((uint)bytes[offset + 3] << 24);
    }

    internal static void WriteUInt32(byte[] bytes, int offset, uint value)
    {
        for (int i = 0; i < 4; i++) bytes[offset + i] = (byte)((value >> (8 * i)) & 255);
    }

    private static byte[] NewNonce()
    {
        byte[] result = new byte[32];
        using (var random = RandomNumberGenerator.Create()) random.GetBytes(result);
        return result;
    }

    private static byte[] Hash(byte[] value) { using (var sha = SHA256.Create()) return sha.ComputeHash(value); }
    private static bool Equal(byte[] left, byte[] right)
    {
        int difference = 0;
        for (int i = 0; i < left.Length; i++) difference |= left[i] ^ right[i];
        return difference == 0;
    }
    private static HistoryStoreException Unavailable() { return new HistoryStoreException(2); }
}
