# MIT License. Builds/runs native tests in a fresh workspace folder; no installation or downloads.
[CmdletBinding()]
param([switch]$BuildOnly)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Assert-UnlinkedDirectory([string]$Path) {
    $item = [IO.DirectoryInfo]::new([IO.Path]::GetFullPath($Path))
    while ($null -ne $item) {
        if ($item.Exists -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'Linked test directories are not supported.'
        }
        $item = $item.Parent
    }
}

$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$outputRoot = [IO.Path]::GetFullPath((Join-Path $repo 'output\native-history-tests'))
if (!$outputRoot.StartsWith($repo + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Invalid test output root.' }
Assert-UnlinkedDirectory $outputRoot
[void][IO.Directory]::CreateDirectory($outputRoot)
$work = Join-Path $outputRoot ('run-' + [Guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($work)
Assert-UnlinkedDirectory $work
$fixtures = Join-Path $work 'fixtures'
$compiler = Join-Path ([Environment]::GetFolderPath([Environment+SpecialFolder]::Windows)) 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $compiler -PathType Leaf)) { throw 'Existing .NET Framework compiler is required.' }
$store = Join-Path $repo 'windows\WindowsHistoryStore.cs'
$hostSource = Join-Path $repo 'windows\HistoryHost.cs'
$tests = Join-Path $PSScriptRoot 'HistoryStoreTests.cs'
$testExe = Join-Path $work 'HistoryStoreTests.exe'
$hostExe = Join-Path $work 'HistoryHost.exe'
$fixtureExe = Join-Path $work 'HistoryFixtureHost.exe'
$fixtureSource = Join-Path $PSScriptRoot 'HistoryFixtureHost.cs'
$fixturePaths = Join-Path $work 'HistoryFixturePaths.g.cs'
$allowedOutput = [IO.Path]::GetFullPath((Join-Path $repo 'output'))
[IO.File]::WriteAllText($fixturePaths, ('internal static class HistoryFixturePaths { internal const string OutputRoot = @"' + $allowedOutput.Replace('"', '""') + '"; }'), [Text.UTF8Encoding]::new($false))

& $compiler /nologo /target:exe /platform:x64 /checked+ /optimize+ /r:System.Security.dll "/out:$hostExe" $store $hostSource
if ($LASTEXITCODE -ne 0) { throw 'Production history host compilation failed.' }
# Loading metadata does not invoke Main or create product data. The shipped build must
# not contain the test-only path constructor, even though tests compile the same sources.
$productionAssembly = [Reflection.Assembly]::LoadFile($hostExe)
$storeType = $productionAssembly.GetType('WindowsHistoryStore', $true)
$constructors = @($storeType.GetConstructors([Reflection.BindingFlags]'Instance,NonPublic'))
if ($constructors.Count -ne 1 -or $constructors[0].GetParameters().Length -ne 0) {
    throw 'Production history host exposes a configurable test path.'
}
& $compiler /nologo /target:exe /platform:x64 /checked+ /optimize+ /define:HISTORY_TESTS /main:HistoryStoreTests /r:System.Security.dll "/out:$testExe" $store $hostSource $tests
if ($LASTEXITCODE -ne 0) { throw 'Native history test compilation failed.' }
& $compiler /nologo /target:exe /platform:x64 /checked+ /optimize+ /define:HISTORY_TESTS /main:HistoryFixtureHost /r:System.Security.dll "/out:$fixtureExe" $store $hostSource $fixtureSource $fixturePaths
if ($LASTEXITCODE -ne 0) { throw 'Native history fixture host compilation failed.' }
Write-Output "Fixture host: $fixtureExe"
Write-Output "Fixture root contract: $allowedOutput\windows-history-e2e-<safeID>\store"
if ($BuildOnly) {
    Write-Output "Build only; no storage or tests executed. Compiled artifacts: $work"
    return
}
[void][IO.Directory]::CreateDirectory($fixtures)
& $testExe $fixtures
if ($LASTEXITCODE -ne 0) { throw "Native history tests failed. Synthetic fixtures retained at $fixtures" }

# Only this newly created fixture tree is removed, after checking its absolute boundary and links.
$resolvedFixtures = [IO.Path]::GetFullPath($fixtures)
$resolvedWork = [IO.Path]::GetFullPath($work)
if ($resolvedFixtures -ne (Join-Path $resolvedWork 'fixtures') -or !$resolvedWork.StartsWith($outputRoot + '\', [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Refusing cleanup outside the owned test workspace.'
}
Assert-UnlinkedDirectory $resolvedFixtures
foreach ($entry in Get-ChildItem -LiteralPath $resolvedFixtures -Force -Recurse) {
    if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Refusing recursive cleanup containing a link.' }
}
Remove-Item -LiteralPath $resolvedFixtures -Recurse -Force
Write-Output "Compiled test artifacts: $work"
