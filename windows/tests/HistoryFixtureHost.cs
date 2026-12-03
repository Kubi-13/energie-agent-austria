// MIT License. Test-only process entry point. Never include in the product payload.
#if !HISTORY_TESTS
#error HistoryFixtureHost must only be compiled with HISTORY_TESTS.
#endif
using System;
using System.IO;
using System.Text.RegularExpressions;

internal static class HistoryFixtureHost
{
    private static int Main(string[] args)
    {
        try
        {
            // The output boundary is baked into the test executable by the test runner.
            // Neither environment variables nor the working directory can move it.
            string root = args.Length == 1 ? ValidateRoot(args[0]) : null;
            return HistoryHost.Run(root == null ? new[] { "invalid-test-root" } : new string[0],
                Console.OpenStandardInput(), Console.OpenStandardOutput(),
                delegate { return new WindowsHistoryStore(root); });
        }
        catch { return 1; }
    }

    private static string ValidateRoot(string candidate)
    {
        try
        {
            if (String.IsNullOrEmpty(candidate) || candidate.Length > 240 || candidate.Length < 4 ||
                candidate[1] != ':' || candidate[2] != '\\' || candidate.IndexOf('/') >= 0 ||
                !String.Equals(Path.GetFullPath(candidate), candidate, StringComparison.OrdinalIgnoreCase) ||
                !String.Equals(Path.GetFileName(candidate), "store", StringComparison.Ordinal)) return null;
            string runDirectory = Path.GetDirectoryName(candidate);
            if (!Regex.IsMatch(Path.GetFileName(runDirectory), "\\Awindows-history-e2e-[A-Za-z0-9][A-Za-z0-9_-]{0,63}\\z",
                RegexOptions.CultureInvariant)) return null;
            if (!String.Equals(Path.GetDirectoryName(runDirectory), HistoryFixturePaths.OutputRoot, StringComparison.OrdinalIgnoreCase)) return null;
            // Full alias/reparse checks occur in the same store operations used by production.
            return candidate;
        }
        catch { return null; }
    }
}
