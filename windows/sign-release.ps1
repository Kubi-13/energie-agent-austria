# Disabled entry point. The ordinary build/output tree is not a trusted signing workspace.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$MsiPath,
    [Parameter(Mandatory=$true)][string]$SignToolPath,
    [Parameter(Mandatory=$true)][ValidatePattern('^[0-9a-fA-F]{40}$')][string]$Thumbprint
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
# No filesystem, certificate-store, SignTool or network operation may precede this
# refusal. Re-enabling requires a distinct reviewed design: private non-inheriting
# signer DACLs and trusted ancestors, stable file custody, final MSI attestation,
# and end-to-end substitution tests. A random path or post-sign hash is not enough.
throw 'Publisher signing is disabled: a signer-private workspace, candidate custody and final MSI content attestation have not been verified. Only the unsigned local demo can be built.'
