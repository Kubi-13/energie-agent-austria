# Builds an offline, per-user MSI with Windows' own Installer API and makecab.
# No custom actions, downloaded tools, service, firewall changes or user data removal.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$PayloadDirectory,
    [Parameter(Mandatory=$true)][string]$OutputPath,
    [Parameter(Mandatory=$true)][ValidatePattern('^[0-9]+\.[0-9]+\.[0-9]+$')][string]$Version,
    [string]$ProductCode,
    [switch]$PublisherSigned,
    [string]$SchemaDatabase
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Assert-UnlinkedPath([string]$Path) {
    $current = [IO.Path]::GetFullPath($Path)
    while ($current) {
        if (Test-Path -LiteralPath $current) {
            if ((Get-Item -LiteralPath $current -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
                throw 'Build paths must not contain symbolic links or junctions.'
            }
        }
        $parent = [IO.Path]::GetDirectoryName($current)
        if ($parent -eq $current) { break }
        $current = $parent
    }
}
function Stable-Guid([string]$Name) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $bytes = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes('EnergieAgentAustria.WindowsMSI.v1/' + $Name)) }
    finally { $sha.Dispose() }
    $guidBytes = New-Object byte[] 16
    [Array]::Copy($bytes, $guidBytes, 16)
    $guidBytes[7] = ($guidBytes[7] -band 15) -bor 80
    $guidBytes[8] = ($guidBytes[8] -band 63) -bor 128
    return ('{' + (New-Object Guid (,$guidBytes)).ToString().ToUpperInvariant() + '}')
}
function Msi-Execute([string]$Sql) {
    $view = $script:database.OpenView($Sql)
    try { $view.Execute() } finally { $view.Close(); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($view) }
}
function Msi-Insert([string]$Table, [string[]]$Columns, [object[]]$Values) {
    if ($Columns.Count -ne $Values.Count) { throw ('Invalid row for ' + $Table) }
    $quoted = @($Columns | ForEach-Object { '`' + $_ + '`' }) -join ', '
    $placeholders = @($Columns | ForEach-Object { '?' }) -join ', '
    $view = $script:database.OpenView('INSERT INTO `' + $Table + '` (' + $quoted + ') VALUES (' + $placeholders + ')')
    $record = $script:installer.CreateRecord($Values.Count)
    try {
        for ($i=0; $i -lt $Values.Count; $i++) {
            if ($null -eq $Values[$i]) { continue }
            if ($Values[$i] -is [int] -or $Values[$i] -is [long]) { $record.IntegerData($i+1) = [int]$Values[$i] }
            else { $record.StringData($i+1) = [string]$Values[$i] }
        }
        $view.Execute($record)
    } finally { $view.Close(); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($record); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($view) }
}
function Msi-Stream([string]$Table,[string]$Name,[string]$File) {
    $view = $script:database.OpenView('INSERT INTO `' + $Table + '` (`Name`, `Data`) VALUES (?, ?)')
    $record = $script:installer.CreateRecord(2)
    try { $record.StringData(1)=$Name; $record.SetStream(2,$File); $view.Execute($record) }
    finally { $view.Close(); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($record); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($view) }
}
function Add-Property([string]$Name,[string]$Value) { Msi-Insert 'Property' @('Property','Value') @($Name,$Value) }
function Add-Component([string]$Id,[string]$Directory) {
    Msi-Insert 'Registry' @('Registry','Root','Key','Name','Value','Component_') @(('R'+$Id),1,'Software\EnergieAgentAustria\Installer\Components',$Id,$Version,$Id)
    Msi-Insert 'Component' @('Component','ComponentId','Directory_','Attributes','KeyPath') @($Id,(Stable-Guid ('component/'+$Id)),$Directory,260,('R'+$Id))
    Msi-Insert 'FeatureComponents' @('Feature_','Component_') @('Application',$Id)
}
function Add-Control([string]$Dialog,[string]$Name,[string]$Type,[int]$X,[int]$Y,[int]$Width,[int]$Height,[string]$Text,[string]$Next) {
    Msi-Insert 'Control' @('Dialog_','Control','Type','X','Y','Width','Height','Attributes','Text','Control_Next') @($Dialog,$Name,$Type,$X,$Y,$Width,$Height,3,$Text,$Next)
}
function Add-Event([string]$Dialog,[string]$Control,[string]$Event,[string]$Argument,[int]$Order=1) {
    Msi-Insert 'ControlEvent' @('Dialog_','Control_','Event','Argument','Condition','Ordering') @($Dialog,$Control,$Event,$Argument,'1',$Order)
}
function Find-SdkSchema([string]$Destination) {
    $sdkRoot=Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Windows Kits\10\bin'
    if (!(Test-Path -LiteralPath $sdkRoot)) { throw 'Windows SDK Orca schema is required; install the official Windows SDK or pass -SchemaDatabase.' }
    $packages=@(Get-ChildItem -LiteralPath $sdkRoot -Directory | Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName 'x86\Orca-x86_en-us.msi' } | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf })
    if (!$packages.Count) { throw 'The Windows SDK Orca schema package was not found.' }
    $package=$packages[0]
    $signature=Get-AuthenticodeSignature -LiteralPath $package
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') { throw 'The Windows SDK schema package does not have a valid Microsoft signature.' }
    $source=$script:installer.OpenDatabase($package,0)
    try {
        $view=$source.OpenView('SELECT `File`,`FileName`,`Sequence` FROM `File`'); [void]$view.Execute()
        $fileId=$null; $sequence=0
        while($row=$view.Fetch()) { if($row.StringData(2) -match '(^|\|)orca\.dat$') { $fileId=$row.StringData(1); $sequence=$row.IntegerData(3) }; [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($row) }
        [void]$view.Close(); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($view)
        if (!$fileId -or $fileId -notmatch '^[A-Za-z0-9_.-]{1,72}$') { throw 'SDK schema file metadata is invalid.' }
        $view=$source.OpenView('SELECT `LastSequence`,`Cabinet` FROM `Media` ORDER BY `DiskId`'); [void]$view.Execute()
        $cabinet=$null
        while($row=$view.Fetch()) { if(!$cabinet -and $row.IntegerData(1) -ge $sequence) { $cabinet=$row.StringData(2) }; [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($row) }
        [void]$view.Close(); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($view)
        if (!$cabinet -or $cabinet -notmatch '^[A-Za-z0-9_-]+\.cab$') { throw 'SDK schema cabinet metadata is invalid.' }
        $cab=Join-Path ([IO.Path]::GetDirectoryName($package)) $cabinet
        Assert-UnlinkedPath $cab
        $cabSignature=Get-AuthenticodeSignature -LiteralPath $cab
        if ($cabSignature.Status -ne 'Valid' -or $cabSignature.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') { throw 'The Windows SDK schema cabinet does not have a valid Microsoft signature.' }
        $expandOutput=& "$env:SystemRoot\System32\expand.exe" $cab ('-F:'+$fileId) $Destination 2>&1
        $result=Join-Path $Destination $fileId
        if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $result -PathType Leaf)) { throw 'Could not extract the official SDK schema.' }
        return $result
    } finally { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($source) }
}
function Copy-Validation([string]$SourcePath,[string[]]$Schemas) {
    Assert-UnlinkedPath $SourcePath
    $source=$script:installer.OpenDatabase([IO.Path]::GetFullPath($SourcePath),0)
    try {
        foreach($schema in $Schemas) {
            $table=[regex]::Match($schema,'^CREATE TABLE `([^`]+)`').Groups[1].Value
            foreach($match in [regex]::Matches($schema,'`([^`]+)` (?:CHAR\(|SHORT|LONG|OBJECT)')) {
                $column=$match.Groups[1].Value
                $view=$source.OpenView('SELECT * FROM `_Validation` WHERE `Table` = ? AND `Column` = ?')
                $query=$script:installer.CreateRecord(2); $query.StringData(1)=$table; $query.StringData(2)=$column
                try {
                    [void]$view.Execute($query); $row=$view.Fetch()
                    if (!$row) { throw ('Official SDK validation metadata is missing: '+$table+'.'+$column) }
                    $values=New-Object 'System.Collections.Generic.List[object]'
                    for($i=1;$i -le 10;$i++) { if($row.IsNull($i)) { $values.Add($null) } elseif($i -in @(4,5,7)) { $values.Add([int]$row.IntegerData($i)) } else { $values.Add($row.StringData($i)) } }
                    Msi-Insert '_Validation' @('Table','Column','Nullable','MinValue','MaxValue','KeyTable','KeyColumn','Category','Set','Description') $values.ToArray()
                    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($row)
                } finally { [void]$view.Close(); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($query); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($view) }
            }
        }
    } finally { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($source) }
}

if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { throw 'MSI builds require Windows.' }
$versionParts = @($Version.Split('.') | ForEach-Object { [int]$_ })
if ($versionParts[0] -gt 255 -or $versionParts[1] -gt 255 -or $versionParts[2] -gt 65535) { throw 'Version exceeds Windows Installer limits.' }
$payload = [IO.Path]::GetFullPath($PayloadDirectory).TrimEnd('\')
$output = [IO.Path]::GetFullPath($OutputPath)
if ($payload -match '["%\r\n]' -or $output -match '["%\r\n]' -or [IO.Path]::GetExtension($output) -ne '.msi') { throw 'Unsupported build path.' }
Assert-UnlinkedPath $payload
Assert-UnlinkedPath $output
if (!(Test-Path -LiteralPath $payload -PathType Container)) { throw 'Payload folder is missing.' }
if (Test-Path -LiteralPath $output) { throw 'Refusing to overwrite an existing MSI.' }
foreach ($required in @('EnergieAgentAustria.exe','LICENSE')) {
    if (!(Test-Path -LiteralPath (Join-Path $payload $required) -PathType Leaf)) { throw ('Payload file is missing: ' + $required) }
}
$files = New-Object 'System.Collections.Generic.List[object]'
$folders = New-Object 'System.Collections.Generic.List[string]'
$queue = New-Object 'System.Collections.Generic.Queue[string]'
$queue.Enqueue($payload)
while ($queue.Count) {
    $directory = $queue.Dequeue()
    foreach ($entry in Get-ChildItem -LiteralPath $directory -Force) {
        if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Links are not accepted in the payload.' }
        $relative = $entry.FullName.Substring($payload.Length+1)
        if ($relative -notmatch '^[A-Za-z0-9_. \\-]+$' -or $entry.Name.StartsWith('.') -or
            $relative -match '(^|\\)(private|imports|exports|backups|node_modules)(\\|$)' -or
            $entry.Extension -match '^\.(pem|key|pfx|p12|jks|keystore|cred|db|log|sqlite.*)$') { throw ('Non-public payload path rejected: ' + $relative) }
        if ($entry.PSIsContainer) { $folders.Add($relative); $queue.Enqueue($entry.FullName) }
        else { if ($entry.Length -gt 512MB) { throw 'Payload file is too large.' }; $files.Add($entry) }
    }
}
$files = @($files | Sort-Object FullName)
if ($files.Count -gt 1000 -or $files.Count -lt 2) { throw 'Unsupported payload file count.' }
if (!$ProductCode) { $ProductCode = Stable-Guid ('product/'+$Version) }
else { $ProductCode = '{' + ([Guid]::Parse($ProductCode)).ToString().ToUpperInvariant() + '}' }
$upgradeCode = Stable-Guid 'upgrade/x64/per-user'
$parent = [IO.Path]::GetDirectoryName($output)
[void][IO.Directory]::CreateDirectory($parent)
Assert-UnlinkedPath $parent
$work = Join-Path $parent ('eaa-msi-build-' + [Guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($work)
$database = $null; $installer = $null
try {
    $installer = New-Object -ComObject WindowsInstaller.Installer
    $database = $installer.OpenDatabase((Join-Path $work 'package.msi'),3)
    # Set the database's string-pool codepage before writing localized strings.
    [IO.File]::WriteAllText((Join-Path $work '_ForceCodepage.idt'),"`r`n`r`n1252`t_ForceCodepage`r`n",[Text.Encoding]::ASCII)
    [void]$database.Import($work,'_ForceCodepage.idt')
    # Windows Installer's own standard schemas; no CustomAction table is created.
    $schemas = @(
        'CREATE TABLE `_Validation` (`Table` CHAR(32) NOT NULL, `Column` CHAR(32) NOT NULL, `Nullable` CHAR(4) NOT NULL, `MinValue` LONG, `MaxValue` LONG, `KeyTable` CHAR(255), `KeyColumn` SHORT, `Category` CHAR(32), `Set` CHAR(255), `Description` CHAR(255) PRIMARY KEY `Table`, `Column`)',
        'CREATE TABLE `Property` (`Property` CHAR(72) NOT NULL, `Value` CHAR(0) LOCALIZABLE PRIMARY KEY `Property`)',
        'CREATE TABLE `Directory` (`Directory` CHAR(72) NOT NULL, `Directory_Parent` CHAR(72), `DefaultDir` CHAR(255) NOT NULL LOCALIZABLE PRIMARY KEY `Directory`)',
        'CREATE TABLE `Component` (`Component` CHAR(72) NOT NULL, `ComponentId` CHAR(38), `Directory_` CHAR(72) NOT NULL, `Attributes` SHORT NOT NULL, `Condition` CHAR(255), `KeyPath` CHAR(72) PRIMARY KEY `Component`)',
        'CREATE TABLE `Feature` (`Feature` CHAR(38) NOT NULL, `Feature_Parent` CHAR(38), `Title` CHAR(64) LOCALIZABLE, `Description` CHAR(255) LOCALIZABLE, `Display` SHORT, `Level` SHORT NOT NULL, `Directory_` CHAR(72), `Attributes` SHORT NOT NULL PRIMARY KEY `Feature`)',
        'CREATE TABLE `FeatureComponents` (`Feature_` CHAR(38) NOT NULL, `Component_` CHAR(72) NOT NULL PRIMARY KEY `Feature_`, `Component_`)',
        'CREATE TABLE `File` (`File` CHAR(72) NOT NULL, `Component_` CHAR(72) NOT NULL, `FileName` CHAR(255) NOT NULL LOCALIZABLE, `FileSize` LONG NOT NULL, `Version` CHAR(72), `Language` CHAR(20), `Attributes` SHORT, `Sequence` SHORT NOT NULL PRIMARY KEY `File`)',
        'CREATE TABLE `MsiFileHash` (`File_` CHAR(72) NOT NULL, `Options` SHORT NOT NULL, `HashPart1` LONG NOT NULL, `HashPart2` LONG NOT NULL, `HashPart3` LONG NOT NULL, `HashPart4` LONG NOT NULL PRIMARY KEY `File_`)',
        'CREATE TABLE `Media` (`DiskId` SHORT NOT NULL, `LastSequence` SHORT NOT NULL, `DiskPrompt` CHAR(64) LOCALIZABLE, `Cabinet` CHAR(255), `VolumeLabel` CHAR(32), `Source` CHAR(72) PRIMARY KEY `DiskId`)',
        'CREATE TABLE `Registry` (`Registry` CHAR(72) NOT NULL, `Root` SHORT NOT NULL, `Key` CHAR(255) NOT NULL LOCALIZABLE, `Name` CHAR(255) LOCALIZABLE, `Value` CHAR(0) LOCALIZABLE, `Component_` CHAR(72) NOT NULL PRIMARY KEY `Registry`)',
        'CREATE TABLE `Shortcut` (`Shortcut` CHAR(72) NOT NULL, `Directory_` CHAR(72) NOT NULL, `Name` CHAR(128) NOT NULL LOCALIZABLE, `Component_` CHAR(72) NOT NULL, `Target` CHAR(72) NOT NULL, `Arguments` CHAR(255), `Description` CHAR(255) LOCALIZABLE, `Hotkey` SHORT, `Icon_` CHAR(72), `IconIndex` SHORT, `ShowCmd` SHORT, `WkDir` CHAR(72), `DisplayResourceDLL` CHAR(255), `DisplayResourceId` LONG, `DescriptionResourceDLL` CHAR(255), `DescriptionResourceId` LONG PRIMARY KEY `Shortcut`)',
        'CREATE TABLE `RemoveFile` (`FileKey` CHAR(72) NOT NULL, `Component_` CHAR(72) NOT NULL, `FileName` CHAR(255) LOCALIZABLE, `DirProperty` CHAR(72) NOT NULL, `InstallMode` SHORT NOT NULL PRIMARY KEY `FileKey`)',
        'CREATE TABLE `Icon` (`Name` CHAR(72) NOT NULL, `Data` OBJECT NOT NULL PRIMARY KEY `Name`)',
        'CREATE TABLE `Upgrade` (`UpgradeCode` CHAR(38) NOT NULL, `VersionMin` CHAR(20), `VersionMax` CHAR(20), `Language` CHAR(255), `Attributes` LONG NOT NULL, `Remove` CHAR(255), `ActionProperty` CHAR(72) NOT NULL PRIMARY KEY `UpgradeCode`, `VersionMin`, `VersionMax`, `Language`, `Attributes`)',
        'CREATE TABLE `LaunchCondition` (`Condition` CHAR(255) NOT NULL, `Description` CHAR(255) NOT NULL LOCALIZABLE PRIMARY KEY `Condition`)',
        'CREATE TABLE `AppSearch` (`Property` CHAR(72) NOT NULL, `Signature_` CHAR(72) NOT NULL PRIMARY KEY `Property`, `Signature_`)',
        'CREATE TABLE `Signature` (`Signature` CHAR(72) NOT NULL, `FileName` CHAR(255) NOT NULL, `MinVersion` CHAR(20), `MaxVersion` CHAR(20), `MinSize` LONG, `MaxSize` LONG, `MinDate` LONG, `MaxDate` LONG, `Languages` CHAR(255) PRIMARY KEY `Signature`)',
        'CREATE TABLE `RegLocator` (`Signature_` CHAR(72) NOT NULL, `Root` SHORT NOT NULL, `Key` CHAR(255) NOT NULL, `Name` CHAR(255), `Type` SHORT PRIMARY KEY `Signature_`)',
        'CREATE TABLE `InstallExecuteSequence` (`Action` CHAR(72) NOT NULL, `Condition` CHAR(255), `Sequence` SHORT PRIMARY KEY `Action`)',
        'CREATE TABLE `InstallUISequence` (`Action` CHAR(72) NOT NULL, `Condition` CHAR(255), `Sequence` SHORT PRIMARY KEY `Action`)',
        'CREATE TABLE `Dialog` (`Dialog` CHAR(72) NOT NULL, `HCentering` SHORT NOT NULL, `VCentering` SHORT NOT NULL, `Width` SHORT NOT NULL, `Height` SHORT NOT NULL, `Attributes` LONG, `Title` CHAR(128) LOCALIZABLE, `Control_First` CHAR(50), `Control_Default` CHAR(50), `Control_Cancel` CHAR(50) PRIMARY KEY `Dialog`)',
        'CREATE TABLE `Control` (`Dialog_` CHAR(72) NOT NULL, `Control` CHAR(50) NOT NULL, `Type` CHAR(20) NOT NULL, `X` SHORT NOT NULL, `Y` SHORT NOT NULL, `Width` SHORT NOT NULL, `Height` SHORT NOT NULL, `Attributes` LONG, `Property` CHAR(72), `Text` CHAR(0) LOCALIZABLE, `Control_Next` CHAR(50), `Help` CHAR(50) LOCALIZABLE PRIMARY KEY `Dialog_`, `Control`)',
        'CREATE TABLE `ControlEvent` (`Dialog_` CHAR(72) NOT NULL, `Control_` CHAR(50) NOT NULL, `Event` CHAR(50) NOT NULL, `Argument` CHAR(255), `Condition` CHAR(255), `Ordering` SHORT PRIMARY KEY `Dialog_`, `Control_`, `Event`, `Argument`, `Condition`)',
        'CREATE TABLE `EventMapping` (`Dialog_` CHAR(72) NOT NULL, `Control_` CHAR(50) NOT NULL, `Event` CHAR(50) NOT NULL, `Attribute` CHAR(50) NOT NULL PRIMARY KEY `Dialog_`, `Control_`, `Event`)',
        'CREATE TABLE `TextStyle` (`TextStyle` CHAR(72) NOT NULL, `FaceName` CHAR(32) NOT NULL, `Size` SHORT NOT NULL, `Color` LONG, `StyleBits` SHORT PRIMARY KEY `TextStyle`)',
        'CREATE TABLE `ListBox` (`Property` CHAR(72) NOT NULL, `Order` SHORT NOT NULL, `Value` CHAR(64) NOT NULL, `Text` CHAR(64) LOCALIZABLE PRIMARY KEY `Property`, `Order`)',
        'CREATE TABLE `ActionText` (`Action` CHAR(72) NOT NULL, `Description` CHAR(64) LOCALIZABLE, `Template` CHAR(128) LOCALIZABLE PRIMARY KEY `Action`)'
    )
    foreach ($sql in $schemas) { Msi-Execute $sql }
    if (!$SchemaDatabase) { $SchemaDatabase=Find-SdkSchema $work }
    Copy-Validation $SchemaDatabase $schemas
    $properties = [ordered]@{
        ProductCode=$ProductCode; UpgradeCode=$upgradeCode; ProductName='Energie Agent Austria'; ProductVersion=$Version;
        ProductLanguage='1031'; Manufacturer='Energie Agent Austria contributors'; INSTALLLEVEL='1';
        ARPNOMODIFY='1'; ARPCOMMENTS='Privater Portaltest. Keine eigene Cloud. MIT-Lizenz. Noch kein bestaetigter Echtabruf.';
        ARPURLINFOABOUT='https://github.com/Kubi-13/energie-agent-austria';
        SecureCustomProperties='EAAOLDPRODUCTS;EAANEWERPRODUCTS;EAAWINDOWSBUILD';
        DefaultUIFont='Normal'; REBOOT='ReallySuppress'; MSIRESTARTMANAGERCONTROL='Disable'; ErrorDialog='ErrorDlg'
    }
    foreach ($name in $properties.Keys) { if ($properties[$name]) { Add-Property $name $properties[$name] } }
    Msi-Insert 'AppSearch' @('Property','Signature_') @('EAAWINDOWSBUILD','WindowsBuild')
    Msi-Insert 'RegLocator' @('Signature_','Root','Key','Name','Type') @('WindowsBuild',2,'SOFTWARE\Microsoft\Windows NT\CurrentVersion','CurrentBuildNumber',18)
    # Remember the chosen directory so repair/upgrade/uninstall cost the original files.
    # This is local HKCU installer metadata, never a path accepted from the web UI.
    Msi-Insert 'AppSearch' @('Property','Signature_') @('INSTALLDIR','PreviousInstallDirectory')
    Msi-Insert 'RegLocator' @('Signature_','Root','Key','Name','Type') @('PreviousInstallDirectory',1,'Software\EnergieAgentAustria\Installer','InstallDir',18)
    Msi-Insert 'LaunchCondition' @('Condition','Description') @('NOT ALLUSERS','Dieses Paket installiert nur fuer dein eigenes Windows-Benutzerkonto.')
    Msi-Insert 'LaunchCondition' @('Condition','Description') @('Installed OR (VersionNT64 AND MsiNTProductType = 1 AND EAAWINDOWSBUILD >= 22000)','Windows 11 auf einem 64-Bit-PC wird benoetigt.')
    Msi-Insert 'LaunchCondition' @('Condition','Description') @('NOT EAANEWERPRODUCTS','Eine neuere Version ist bereits installiert. Eine aeltere Version wird nicht darueber installiert.')
    Msi-Insert 'Upgrade' @('UpgradeCode','VersionMax','Attributes','Remove','ActionProperty') @($upgradeCode,$Version,1,'ALL','EAAOLDPRODUCTS')
    Msi-Insert 'Upgrade' @('UpgradeCode','VersionMin','Attributes','ActionProperty') @($upgradeCode,$Version,2,'EAANEWERPRODUCTS')
    Msi-Insert 'Directory' @('Directory','Directory_Parent','DefaultDir') @('TARGETDIR',$null,'SourceDir')
    Msi-Insert 'Directory' @('Directory','Directory_Parent','DefaultDir') @('LocalAppDataFolder','TARGETDIR','.')
    Msi-Insert 'Directory' @('Directory','Directory_Parent','DefaultDir') @('ProgramsDirectory','LocalAppDataFolder','Programs')
    Msi-Insert 'Directory' @('Directory','Directory_Parent','DefaultDir') @('INSTALLDIR','ProgramsDirectory','EAA|EnergieAgentAustria')
    Msi-Insert 'Directory' @('Directory','Directory_Parent','DefaultDir') @('ProgramMenuFolder','TARGETDIR','.')
    Msi-Insert 'Directory' @('Directory','Directory_Parent','DefaultDir') @('ApplicationMenu','ProgramMenuFolder','EAA|Energie Agent Austria')
    $directoryIds = @{ ''='INSTALLDIR' }
    $folderNumber=0
    foreach ($relative in @($folders | Sort-Object { $_.Split('\').Length }, { $_ })) {
        $folderNumber++; $id='D'+$folderNumber.ToString('D6'); $directoryIds[$relative]=$id
        $parentRelative=[IO.Path]::GetDirectoryName($relative); if (!$parentRelative) { $parentRelative='' }
        Msi-Insert 'Directory' @('Directory','Directory_Parent','DefaultDir') @($id,$directoryIds[$parentRelative],($id+'|'+[IO.Path]::GetFileName($relative)))
    }
    Msi-Insert 'Feature' @('Feature','Title','Description','Display','Level','Directory_','Attributes') @('Application','Energie Agent Austria','Privater lokaler Verbrauchstest',1,1,'INSTALLDIR',0)
    $cabLines = New-Object 'System.Collections.Generic.List[string]'
    foreach ($line in @('.OPTION EXPLICIT','.Set CabinetNameTemplate=payload.cab',('.Set DiskDirectoryTemplate="'+$work+'"'),'.Set CompressionType=MSZIP','.Set Cabinet=on','.Set Compress=on','.Set MaxDiskSize=0','.Set MaxCabinetSize=0',('.Set RptFileName="'+ (Join-Path $work 'cab.rpt')+'"'),('.Set InfFileName="'+ (Join-Path $work 'cab.inf')+'"'))) { $cabLines.Add($line) }
    $fileNumber=0; $launcherId=$null; $launcherComponent=$null
    foreach ($file in $files) {
        $fileNumber++; $relative=$file.FullName.Substring($payload.Length+1); $id='F'+$fileNumber.ToString('D6')
        $parentRelative=[IO.Path]::GetDirectoryName($relative); if (!$parentRelative) { $parentRelative='' }
        $component='C'+(Stable-Guid ('file/'+$relative.Replace('\','/').ToLowerInvariant())).Replace('-','').Trim('{}')
        Add-Component $component $directoryIds[$parentRelative]
        $fileVersion=$null; $fileLanguage=$null
        if ($file.Extension -in @('.exe','.dll')) { $info=[Diagnostics.FileVersionInfo]::GetVersionInfo($file.FullName); if ($info.FileVersion) { $fileVersion=('{0}.{1}.{2}.{3}' -f $info.FileMajorPart,$info.FileMinorPart,$info.FileBuildPart,$info.FilePrivatePart); $fileLanguage=$installer.FileVersion($file.FullName,$true) } }
        Msi-Insert 'File' @('File','Component_','FileName','FileSize','Version','Language','Attributes','Sequence') @($id,$component,($id+'|'+$file.Name),[int]$file.Length,$fileVersion,$fileLanguage,512,$fileNumber)
        if (!$fileVersion) {
            $hash=$installer.FileHash($file.FullName,0)
            try { Msi-Insert 'MsiFileHash' @('File_','Options','HashPart1','HashPart2','HashPart3','HashPart4') @($id,0,[int]$hash.IntegerData(1),[int]$hash.IntegerData(2),[int]$hash.IntegerData(3),[int]$hash.IntegerData(4)) }
            finally { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($hash) }
        }
        $cabLines.Add('"'+$file.FullName+'" '+$id)
        if ($relative -eq 'EnergieAgentAustria.exe') { $launcherId=$id; $launcherComponent=$component }
    }
    Add-Component 'MenuComponent' 'ApplicationMenu'
    Msi-Insert 'Registry' @('Registry','Root','Key','Name','Value','Component_') @('RInstallDirectory',1,'Software\EnergieAgentAustria\Installer','InstallDir','[INSTALLDIR]','MenuComponent')
    $iconName=$null
    if (Test-Path -LiteralPath (Join-Path $payload 'app.ico') -PathType Leaf) { $iconName='app.ico'; Msi-Stream 'Icon' $iconName (Join-Path $payload 'app.ico'); Add-Property 'ARPPRODUCTICON' $iconName }
    Msi-Insert 'Shortcut' @('Shortcut','Directory_','Name','Component_','Target','Description','Icon_','ShowCmd','WkDir') @('Launch','ApplicationMenu','EAA|Energie Agent Austria',$launcherComponent,('[#'+$launcherId+']'),'Energie Agent Austria starten',$iconName,1,'INSTALLDIR')
    Msi-Insert 'Shortcut' @('Shortcut','Directory_','Name','Component_','Target','Arguments','Description','Icon_','ShowCmd','WkDir') @('Simulation','ApplicationMenu','EAADEMO|Mit Beispieldaten ausprobieren',$launcherComponent,('[#'+$launcherId+']'),'--simulation','Nur erfundene Verbrauchswerte',$iconName,1,'INSTALLDIR')
    foreach ($dir in @('ApplicationMenu','INSTALLDIR','ProgramsDirectory') + @($directoryIds.Values | Where-Object { $_ -ne 'INSTALLDIR' })) {
        Msi-Insert 'RemoveFile' @('FileKey','Component_','DirProperty','InstallMode') @(('Empty'+$dir),'MenuComponent',$dir,2)
    }
    Msi-Insert 'Media' @('DiskId','LastSequence','Cabinet') @(1,$fileNumber,'#payload.cab')
    $ddf=Join-Path $work 'payload.ddf'; [IO.File]::WriteAllLines($ddf,$cabLines,[Text.Encoding]::Default)
    $cabOutput = & "$env:SystemRoot\System32\makecab.exe" /F $ddf 2>&1
    if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath (Join-Path $work 'payload.cab'))) { throw ('makecab failed: ' + ($cabOutput -join ' ')) }
    Msi-Stream '_Streams' 'payload.cab' (Join-Path $work 'payload.cab')
    # All mutations are Windows Installer standard actions with built-in rollback.
    $execute = [ordered]@{
        FindRelatedProducts=50; AppSearch=60; LaunchConditions=100; ValidateProductID=700; CostInitialize=800; FileCost=900; CostFinalize=1000;
        MigrateFeatureStates=1200; InstallValidate=1400; InstallInitialize=1500; RemoveExistingProducts=1501; ProcessComponents=1600;
        UnpublishFeatures=1800; RemoveRegistryValues=2600; RemoveShortcuts=3200; RemoveFiles=3500; RemoveFolders=3600;
        CreateFolders=3700; InstallFiles=4000; CreateShortcuts=4500; WriteRegistryValues=5000; RegisterUser=6000; RegisterProduct=6100;
        PublishFeatures=6300; PublishProduct=6400; InstallFinalize=6600
    }
    foreach ($action in $execute.Keys) { Msi-Insert 'InstallExecuteSequence' @('Action','Sequence') @($action,[int]$execute[$action]) }
    $ui = [ordered]@{ FindRelatedProducts=50; AppSearch=60; LaunchConditions=100; ValidateProductID=700; CostInitialize=800; FileCost=900; CostFinalize=1000; MigrateFeatureStates=1200; ExecuteAction=1300 }
    foreach ($action in $ui.Keys) { Msi-Insert 'InstallUISequence' @('Action','Sequence') @($action,[int]$ui[$action]) }
    Msi-Insert 'TextStyle' @('TextStyle','FaceName','Size') @('Normal','Segoe UI',10)
    Msi-Insert 'TextStyle' @('TextStyle','FaceName','Size','Color','StyleBits') @('Heading','Segoe UI',16,10053270,1)
    foreach ($dialog in @('WelcomeDlg','MaintenanceDlg')) {
        $first=if($dialog -eq 'WelcomeDlg'){'Install'}else{'Repair'}
        Msi-Insert 'Dialog' @('Dialog','HCentering','VCentering','Width','Height','Attributes','Title','Control_First','Control_Default','Control_Cancel') @($dialog,50,50,480,370,3,'Energie Agent Austria - Installation',$first,$first,'Cancel')
        Add-Control $dialog 'Heading' 'Text' 20 12 440 28 '{\Heading}Energie Agent Austria' $null
        Add-Control $dialog 'Details' 'Text' 20 46 440 55 'Private Testversion fuer Windows 11. Nur dein Benutzerkonto. Keine eigene Cloud, kein Autostart. Chrome oder Edge wird benoetigt. Echtabruf noch nicht bestaetigt. Vor Update/Entfernen: App mit Test beenden schliessen.' $null
        $notice=if($PublisherSigned){'MIT gilt fuer den Projektcode. Hinweise zu mitgelieferter Software werden mitinstalliert.'}else{'Dieses Testpaket ist nicht digital signiert. MIT gilt fuer den Projektcode; Hinweise zu mitgelieferter Software werden mitinstalliert.'}
        Add-Control $dialog 'Notice' 'Text' 20 294 440 28 $notice $null
        Add-Control $dialog 'Cancel' 'PushButton' 365 335 95 23 'Abbrechen' $first
        Add-Event $dialog 'Cancel' 'EndDialog' 'Exit'
    }
    $license=[IO.File]::ReadAllText((Join-Path $payload 'LICENSE')).Replace('\','\\').Replace('{','\{').Replace('}','\}').Replace("`r",'').Replace("`n",'\par ')
    $licenseRtf='{\rtf1\ansi\deff0{\fonttbl{\f0 Segoe UI;}}\f0\fs18 '+$license+'}'
    Add-Control 'WelcomeDlg' 'License' 'ScrollableText' 20 108 440 178 $licenseRtf $null
    Add-Control 'WelcomeDlg' 'Install' 'PushButton' 255 335 100 23 'Installieren' 'Cancel'
    Add-Event 'WelcomeDlg' 'Install' 'EndDialog' 'Return'
    Add-Control 'MaintenanceDlg' 'Existing' 'Text' 20 112 440 150 'Diese Version ist bereits installiert. Reparieren stellt die Programmdateien wieder her. Entfernen deinstalliert Programm und Startmenue-Eintraege. Private Daten werden nicht automatisch geloescht. Bitte die App vorher ueber Test beenden schliessen.' $null
    Add-Control 'MaintenanceDlg' 'Repair' 'PushButton' 145 335 100 23 'Reparieren' 'Remove'
    Add-Control 'MaintenanceDlg' 'Remove' 'PushButton' 255 335 100 23 'Entfernen' 'Cancel'
    Add-Event 'MaintenanceDlg' 'Repair' '[REINSTALL]' 'ALL' 1
    Add-Event 'MaintenanceDlg' 'Repair' '[REINSTALLMODE]' 'amus' 2
    Add-Event 'MaintenanceDlg' 'Repair' 'EndDialog' 'Return' 3
    Add-Event 'MaintenanceDlg' 'Remove' '[REMOVE]' 'ALL' 1
    Add-Event 'MaintenanceDlg' 'Remove' 'EndDialog' 'Return' 2
    Msi-Insert 'InstallUISequence' @('Action','Condition','Sequence') @('WelcomeDlg','NOT Installed',1230)
    Msi-Insert 'InstallUISequence' @('Action','Condition','Sequence') @('MaintenanceDlg','Installed AND NOT RESUME AND NOT REMOVE AND NOT REINSTALL',1240)
    Msi-Insert 'Dialog' @('Dialog','HCentering','VCentering','Width','Height','Attributes','Title','Control_First') @('ProgressDlg',50,50,480,150,1,'Energie Agent Austria - bitte warten','Heading')
    Add-Control 'ProgressDlg' 'Heading' 'Text' 20 15 440 28 '{\Heading}Die Programmdateien werden verarbeitet' $null
    Add-Control 'ProgressDlg' 'Activity' 'Text' 20 53 440 25 'Bitte warten ...' $null
    Add-Control 'ProgressDlg' 'Progress' 'ProgressBar' 20 92 440 18 $null $null
    Msi-Insert 'EventMapping' @('Dialog_','Control_','Event','Attribute') @('ProgressDlg','Progress','SetProgress','Progress')
    Msi-Insert 'EventMapping' @('Dialog_','Control_','Event','Attribute') @('ProgressDlg','Activity','ActionText','Text')
    Msi-Insert 'InstallUISequence' @('Action','Sequence') @('ProgressDlg',1290)
    Msi-Insert 'Dialog' @('Dialog','HCentering','VCentering','Width','Height','Attributes','Title','Control_First','Control_Default','Control_Cancel') @('FilesInUse',50,50,480,250,3,'Energie Agent Austria - App noch geoeffnet','Retry','Retry','Cancel')
    Add-Control 'FilesInUse' 'Details' 'Text' 20 15 440 65 'Bitte zuerst Energie Agent Austria ueber Test beenden schliessen. Danach erneut versuchen. Es werden keine fremden Browserfenster automatisch beendet.' $null
    Msi-Insert 'Control' @('Dialog_','Control','Type','X','Y','Width','Height','Attributes','Property','Control_Next') @('FilesInUse','Processes','ListBox',20,90,440,105,3,'FileInUseProcess','Retry')
    Add-Control 'FilesInUse' 'Retry' 'PushButton' 255 215 100 23 'Erneut versuchen' 'Cancel'
    Add-Control 'FilesInUse' 'Cancel' 'PushButton' 365 215 95 23 'Abbrechen' 'Processes'
    Add-Event 'FilesInUse' 'Retry' 'EndDialog' 'Retry'
    Add-Event 'FilesInUse' 'Cancel' 'EndDialog' 'Exit'
    # Required by the MSI standard dialog contract, deliberately hidden/disabled:
    # do not offer to overwrite a running application's files after a reboot.
    Msi-Insert 'Control' @('Dialog_','Control','Type','X','Y','Width','Height','Attributes','Text') @('FilesInUse','Ignore','PushButton',145,215,100,23,0,'Nach Neustart')
    Add-Event 'FilesInUse' 'Ignore' 'EndDialog' 'Ignore'
    Msi-Insert 'Dialog' @('Dialog','HCentering','VCentering','Width','Height','Attributes','Title','Control_First') @('ErrorDlg',50,50,480,195,65539,'Energie Agent Austria - Meldung','ErrorText')
    Add-Control 'ErrorDlg' 'ErrorText' 'Text' 20 20 440 100 $null $null
    $buttons=@(@('A','Abbrechen','ErrorAbort'),@('C','Abbrechen','ErrorCancel'),@('I','Ignorieren','ErrorIgnore'),@('N','Nein','ErrorNo'),@('O','OK','ErrorOk'),@('R','Wiederholen','ErrorRetry'),@('Y','Ja','ErrorYes'))
    for($i=0;$i -lt $buttons.Count;$i++) {
        $button=$buttons[$i]
        Add-Control 'ErrorDlg' $button[0] 'PushButton' 20 145 95 23 $button[1] $null
        Add-Event 'ErrorDlg' $button[0] 'EndDialog' $button[2]
    }
    foreach ($item in @(@('ExitDlg',-1,'Abgeschlossen. Du findest Energie Agent Austria im Startmenue. Bei einer Deinstallation wurden Programm und Verknuepfungen entfernt; private Daten bleiben erhalten.'),@('CancelDlg',-2,'Die Installation wurde abgebrochen.'),@('FailureDlg',-3,'Die Installation konnte nicht abgeschlossen werden. Es wurde keine erfolgreiche Installation bestaetigt.'))) {
        Msi-Insert 'Dialog' @('Dialog','HCentering','VCentering','Width','Height','Attributes','Title','Control_First','Control_Default') @($item[0],50,50,480,190,3,'Energie Agent Austria','OK','OK')
        Add-Control $item[0] 'Heading' 'Text' 20 15 440 28 '{\Heading}Energie Agent Austria' $null
        Add-Control $item[0] 'Message' 'Text' 20 55 440 75 $item[2] $null
        Add-Control $item[0] 'OK' 'PushButton' 365 150 95 23 'Schliessen' 'OK'
        Add-Event $item[0] 'OK' 'EndDialog' 'Return'
        Msi-Insert 'InstallUISequence' @('Action','Sequence') @($item[0],[int]$item[1])
    }
    foreach ($entry in @(@('InstallFiles','Programmdateien werden installiert'),@('RemoveFiles','Programmdateien werden entfernt'),@('CreateShortcuts','Startmenue wird eingerichtet'),@('WriteRegistryValues','Benutzerinstallation wird registriert'),@('InstallFinalize','Installation wird abgeschlossen'))) {
        Msi-Insert 'ActionText' @('Action','Description') @($entry[0],$entry[1])
    }
    $summary=$database.SummaryInformation(20)
    $summary.Property(1)=1252; $summary.Property(2)='Energie Agent Austria'; $summary.Property(3)='Privater Windows-Test';
    $summary.Property(4)='Energie Agent Austria contributors'; $summary.Property(7)='x64;1031';
    $summary.Property(9)='{'+[Guid]::NewGuid().ToString().ToUpperInvariant()+'}'; $summary.Property(14)=500;
    $summary.Property(15)=10; $summary.Property(18)='Energie Agent Austria MSI builder'; $summary.Persist()
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($summary)
    $database.Commit()
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($database); $database=$null
    # Publish only a fully built database. No half-written output is advertised.
    [IO.File]::Move((Join-Path $work 'package.msi'),$output)
    Write-Output ('MSI built: ' + $output)
    Write-Output ('ProductCode: ' + $ProductCode)
    Write-Output ('UpgradeCode: ' + $upgradeCode)
    Write-Output ('Payload files: ' + $files.Count)
} finally {
    if ($database) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($database) }
    if ($installer) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($installer) }
    [GC]::Collect(); [GC]::WaitForPendingFinalizers()
    # This one freshly created, verified builder directory is disposable.
    if ([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($work)) -ne $parent -or [IO.Path]::GetFileName($work) -notlike 'eaa-msi-build-*') { throw 'Unsafe cleanup target.' }
    Assert-UnlinkedPath $work
    Remove-Item -LiteralPath $work -Recurse -Force
}
