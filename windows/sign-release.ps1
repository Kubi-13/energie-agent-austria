# Signs one candidate MSI in the build directory. The private key remains in CurrentUser\My.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$MsiPath,
    [Parameter(Mandatory=$true)][string]$SignToolPath,
    [Parameter(Mandatory=$true)][ValidatePattern('^[0-9a-fA-F]{40}$')][string]$Thumbprint
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$msi = Get-Item -LiteralPath $MsiPath
$tool = Get-Item -LiteralPath $SignToolPath
if ($msi.Extension -ne '.msi' -or $tool.Name -ne 'signtool.exe') {
    throw 'Expected an MSI and the Windows SDK signtool.exe.'
}
$toolSignature = Get-AuthenticodeSignature -LiteralPath $tool.FullName
if ($toolSignature.Status -ne 'Valid' -or
    $toolSignature.SignerCertificate.Subject -notmatch '(?:^|,\s*)O=Microsoft Corporation(?:,|$)') {
    throw 'The Windows SDK signing tool must have a valid Microsoft signature.'
}
$timestampUrl = 'https://timestamp.digicert.com'
$signOutput = & $tool.FullName sign /s My /sha1 $Thumbprint /fd SHA256 /tr $timestampUrl /td SHA256 $msi.FullName 2>&1
if ($LASTEXITCODE -ne 0) { throw ('MSI signing failed: ' + ($signOutput -join ' ')) }
$verifyOutput = & $tool.FullName verify /pa /all /tw $msi.FullName 2>&1
if ($LASTEXITCODE -ne 0) { throw ('Authenticode or timestamp verification failed: ' + ($verifyOutput -join ' ')) }
$signature = Get-AuthenticodeSignature -LiteralPath $msi.FullName
if ($signature.Status -ne 'Valid' -or $signature.SignatureType -ne 'Authenticode' -or
    $null -eq $signature.SignerCertificate -or $signature.SignerCertificate.Thumbprint -ne $Thumbprint -or
    $null -eq $signature.TimeStamperCertificate) {
    throw 'Windows did not verify the expected embedded signer and timestamp.'
}
function Get-CertSha256($Certificate) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash($Certificate.RawData)).Replace('-','').ToLowerInvariant() }
    finally { $sha.Dispose() }
}
[ordered]@{
    signer_sha1 = $signature.SignerCertificate.Thumbprint
    signer_sha256 = Get-CertSha256 $signature.SignerCertificate
    timestamp_certificate_sha256 = Get-CertSha256 $signature.TimeStamperCertificate
    timestamp_url = $timestampUrl
} | ConvertTo-Json -Compress
