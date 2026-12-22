# Run locally under the same Windows account used to create the Neon site.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$path = Join-Path $PSScriptRoot 'backend\private-neon\profile.key'
$wrapped = [System.IO.File]::ReadAllBytes($path)
$key = [System.Security.Cryptography.ProtectedData]::Unprotect($wrapped, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)
try {
    if ($key.Length -ne 32) { throw 'Unexpected Neon key length' }
    Set-Clipboard -Value ([Convert]::ToBase64String($key))
    Write-Host 'Paste into PATHLAB_KEY in Railway, then clear the clipboard and its history.'
} finally {
    [Array]::Clear($key, 0, $key.Length)
}
