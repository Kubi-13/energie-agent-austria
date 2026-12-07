param([string]$Jdk = 'C:\Program Files\Android\openjdk\jdk-21.0.8')
$ErrorActionPreference = 'Stop'
$AndroidRoot = Split-Path -Parent $PSScriptRoot
$TestOutput = Join-Path $PSScriptRoot '.build'
New-Item -ItemType Directory -Force -Path $TestOutput | Out-Null
$Sources = @(
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\EncryptedStore.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\StoreLease.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\HouseholdLease.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\WienerNetzeSession.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\WienerNetzeApiPolicy.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\WienerNetzeHttpsTransport.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\WienerNetzeJsonDecoder.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\WienerNetzePilotVault.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\WienerNetzePilotConnector.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\WienerNetzeHttpsTransportTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\WienerNetzeJsonDecoderTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\WienerNetzePilotVaultTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\WienerNetzePilotConnectorTest.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\ExampleHistory.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\ExampleScenario.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\ExampleJobRuns.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\CanonicalExampleDays.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\NetzNoeExampleSession.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\HistoryBackupLease.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\ExampleAccessVault.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\ContentPolicy.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\InvoicePolicy.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\InvoiceCapture.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\InvoiceReadDeadline.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\InvoiceCameraShot.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\InvoiceCameraGeometry.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\BackupFilePolicy.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\BackupTransferBudget.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\BackupTransferBudgetTest.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\MeasurementFilePolicy.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\MeterDocumentsPolicy.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\MeterDocumentsImport.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\MeterDocumentsImportTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\NativeCoreTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\InvoiceReadDeadlineTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\InvoiceCameraShotTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\InvoiceCameraGeometryTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\HouseholdLeaseTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\WienerNetzeSessionTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\ExampleAccessVaultTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\ExampleHistoryTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\ExampleScenarioHistoryTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\ExampleJobRunsTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\WienerNetzeHistorySessionTest.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\HistoryBackupLeaseTest.java')
)
$PilotSources = @('WienerNetzeSystemConnections','WienerNetzeTokenClient','WienerNetzePilotRuntime','WienerNetzeRealData','PilotLoginRecord','PilotConnectionPolicy','PilotHistory','PilotHistoryStore','PilotHistoryController','PilotJobGuard','PilotLocalAnalysis','PilotConnectionCore','PilotChartModel','PilotHistoryBackup','PilotArchiveCore','PilotArchiveIO','PilotArchiveLease','PilotArchiveTask')
$PilotTests = @('WienerNetzeSystemConnectionsTest','WienerNetzeTokenClientTest','WienerNetzePilotRuntimeTest','WienerNetzeRealDataTest','PilotHistoryTest','PilotHistoryStressTest','PilotJobGuardTest','PilotLoginRecordTest','PilotLocalAnalysisTest','PilotConnectionCoreTest','PilotChartModelTest','PilotHistoryBackupTest','PilotArchiveCoreTest','PilotArchiveIOTest','PilotArchiveLifecycleTest','PilotPipelineBenchmark')
foreach ($name in $PilotSources) { $Sources += Join-Path $AndroidRoot ('src\at\energieagent\austria\' + $name + '.java') }
foreach ($name in $PilotTests) { $Sources += Join-Path $PSScriptRoot ('at\energieagent\austria\' + $name + '.java') }
& (Join-Path $Jdk 'bin\javac.exe') -encoding UTF-8 --release 8 -d $TestOutput $Sources
if ($LASTEXITCODE -ne 0) { throw 'Java test compilation failed.' }
& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.NativeCoreTest
if ($LASTEXITCODE -ne 0) { throw 'Java tests failed.' }
& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.InvoiceReadDeadlineTest
if ($LASTEXITCODE -ne 0) { throw 'Invoice read deadline tests failed.' }
& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.InvoiceCameraShotTest
if ($LASTEXITCODE -ne 0) { throw 'Invoice camera shot tests failed.' }
& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.InvoiceCameraGeometryTest
if ($LASTEXITCODE -ne 0) { throw 'Invoice camera geometry tests failed.' }
& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.HouseholdLeaseTest
if ($LASTEXITCODE -ne 0) { throw 'Household lease tests failed.' }
& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.MeterDocumentsImportTest
if ($LASTEXITCODE -ne 0) { throw 'Meter photo import tests failed.' }
& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.WienerNetzeSessionTest
if ($LASTEXITCODE -ne 0) { throw 'Wiener Netze example session tests failed.' }

& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.ExampleAccessVaultTest
if ($LASTEXITCODE -ne 0) { throw 'Example access vault tests failed.' }

& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.ExampleHistoryTest
if ($LASTEXITCODE -ne 0) { throw 'Example history tests failed.' }
& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.WienerNetzeHistorySessionTest
if ($LASTEXITCODE -ne 0) { throw 'History session boundary tests failed.' }

& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.HistoryBackupLeaseTest
if ($LASTEXITCODE -ne 0) { throw 'History backup lease tests failed.' }

& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.ExampleScenarioHistoryTest
if ($LASTEXITCODE -ne 0) { throw 'Scoped example history tests failed.' }

& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.ExampleJobRunsTest
if ($LASTEXITCODE -ne 0) { throw 'Scoped serial example job tests failed.' }

foreach ($test in @('WienerNetzeHttpsTransportTest', 'WienerNetzeJsonDecoderTest', 'WienerNetzePilotVaultTest', 'WienerNetzePilotConnectorTest', 'BackupTransferBudgetTest')) {
    & (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput ('at.energieagent.austria.' + $test)
    if ($LASTEXITCODE -ne 0) { throw ('Native API preparation test failed: ' + $test) }
}
foreach ($test in $PilotTests) {
    & (Join-Path $Jdk 'bin\java.exe') -Xmx256m -cp $TestOutput ('at.energieagent.austria.' + $test)
    if ($LASTEXITCODE -ne 0) { throw ('Private pilot preparation test failed: ' + $test) }
}
