param([string]$Jdk = 'C:\Program Files\Android\openjdk\jdk-21.0.8')
$ErrorActionPreference = 'Stop'
$AndroidRoot = Split-Path -Parent $PSScriptRoot
$TestOutput = Join-Path $PSScriptRoot '.build'
New-Item -ItemType Directory -Force -Path $TestOutput | Out-Null
$Sources = @(
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\EncryptedStore.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\StoreLease.java'),
    (Join-Path $AndroidRoot 'src\at\energieagent\austria\ContentPolicy.java'),
    (Join-Path $PSScriptRoot 'at\energieagent\austria\NativeCoreTest.java')
)
& (Join-Path $Jdk 'bin\javac.exe') -encoding UTF-8 --release 8 -d $TestOutput $Sources
if ($LASTEXITCODE -ne 0) { throw 'Java test compilation failed.' }
& (Join-Path $Jdk 'bin\java.exe') -cp $TestOutput at.energieagent.austria.NativeCoreTest
if ($LASTEXITCODE -ne 0) { throw 'Java tests failed.' }
