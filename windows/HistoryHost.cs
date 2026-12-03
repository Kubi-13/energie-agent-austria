// MIT License. One bounded binary request on stdin; one response on stdout; no logs.
using System;
using System.IO;
using System.Text;

internal static class HistoryHost
{
    private static readonly byte[] Magic = Encoding.ASCII.GetBytes("EAAST001");
    private const int HeaderSize = 45;

    private static int Main(string[] args)
    {
        try { return Run(args, Console.OpenStandardInput(), Console.OpenStandardOutput(), delegate { return new WindowsHistoryStore(); }); }
        catch { return 1; }
    }

    internal static int Run(string[] args, Stream input, Stream output, Func<WindowsHistoryStore> factory)
    {
        byte status = 0;
        HistorySnapshot result = new HistorySnapshot(new byte[32], new byte[0]);
        byte[] requestPayload = null;
        try
        {
            if (args.Length != 0) throw new HistoryStoreException(1);
            byte[] header = new byte[HeaderSize];
            try { WindowsHistoryStore.ReadExactly(input, header, 0, header.Length); }
            catch (EndOfStreamException) { throw new HistoryStoreException(1); }
            for (int i = 0; i < Magic.Length; i++) if (header[i] != Magic[i]) throw new HistoryStoreException(1);
            byte operation = header[8];
            uint length = WindowsHistoryStore.ReadUInt32(header, 41);
            if (operation < 1 || operation > 3 || length > WindowsHistoryStore.MaximumPayload ||
                (operation == 2 ? length == 0 : length != 0)) throw new HistoryStoreException(1);
            byte[] revision = new byte[32];
            Buffer.BlockCopy(header, 9, revision, 0, revision.Length);
            if (operation != 2)
                foreach (byte value in revision) if (value != 0) throw new HistoryStoreException(1);
            requestPayload = new byte[(int)length];
            try { WindowsHistoryStore.ReadExactly(input, requestPayload, 0, requestPayload.Length); }
            catch (EndOfStreamException) { throw new HistoryStoreException(1); }
            if (input.ReadByte() != -1) throw new HistoryStoreException(1);
            WindowsHistoryStore store = factory();
            result = operation == 1 ? store.Read() : operation == 2 ? store.Write(revision, requestPayload) : store.Remove();
        }
        catch (HistoryStoreException error) { status = error.Status; }
        catch { status = 2; }
        finally { if (requestPayload != null) Array.Clear(requestPayload, 0, requestPayload.Length); }

        try
        {
            byte[] response = new byte[HeaderSize];
            Buffer.BlockCopy(Magic, 0, response, 0, Magic.Length);
            response[8] = status;
            if (status == 0)
            {
                Buffer.BlockCopy(result.Revision, 0, response, 9, 32);
                WindowsHistoryStore.WriteUInt32(response, 41, (uint)result.Payload.Length);
            }
            output.Write(response, 0, response.Length);
            if (status == 0 && result.Payload.Length != 0) output.Write(result.Payload, 0, result.Payload.Length);
            output.Flush();
            return 0;
        }
        catch { return 1; }
        finally { Array.Clear(result.Payload, 0, result.Payload.Length); }
    }
}
