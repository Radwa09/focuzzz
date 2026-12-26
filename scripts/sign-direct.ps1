# Sign only the Focuzzz direct APK built by the mobile workflow.
[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$Apk,
  [Parameter(Mandatory)][string]$Output,
  [string]$BuildTools,
  [string]$Previous
)
$ErrorActionPreference = 'Stop'
$identity = 'dfcdc342e8add15a45fe043eeea7dc930a1d2758ec9ebaaccb3a165933893dff'
$root = Join-Path $HOME '.focuzzz-signing'
if (!$BuildTools) {
  $sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
  $BuildTools = (Get-ChildItem (Join-Path $sdk 'build-tools') -Directory |
    Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' } |
    Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1).FullName
}
$signer = Join-Path $BuildTools 'apksigner.bat'
function Get-FocuzzzVersion([string]$File) {
  $meta = & (Join-Path $BuildTools 'aapt.exe') dump badging $File
  if ($LASTEXITCODE -or $meta[0] -notmatch "^package: name='app\.focuzzz\.mobile\.direct' versionCode='(\d+)'") {
    throw 'Unexpected Android application ID'
  }
  $version = [int]$Matches[1]
  if ($meta -match '^application-debuggable') { throw 'Refusing a debug build' }
  return $version
}
function Assert-FocuzzzSignature([string]$File) {
  $cert = & $signer verify --print-certs $File
  $signers = @($cert | Where-Object { $_ -match '^Signer #\d+ certificate SHA-256 digest:' })
  if ($LASTEXITCODE -or $signers.Count -ne 1 -or $signers[0] -ne "Signer #1 certificate SHA-256 digest: $identity") {
    throw 'The APK does not have the pinned Focuzzz Stable signature'
  }
}
if (Test-Path -LiteralPath $Output) { throw 'Choose a new output file to preserve existing builds' }
$version = Get-FocuzzzVersion $Apk
if ($Previous) {
  Assert-FocuzzzSignature $Previous
  if ($version -le (Get-FocuzzzVersion $Previous)) { throw 'Increase versionCode before publishing an update' }
} elseif ($version -ne 5) {
  throw 'Pass the previous signed Stable APK using -Previous for every update'
}
$password = Get-Content -LiteralPath (Join-Path $root 'release.dpapi') | ConvertTo-SecureString
$temp = "$Output.$([guid]::NewGuid()).apk"
try {
  $env:FZ_APK_STORE_PASS = [System.Net.NetworkCredential]::new('', $password).Password
  & $signer sign --ks (Join-Path $root 'focuzzz.p12') --ks-key-alias focuzzz --ks-pass env:FZ_APK_STORE_PASS --key-pass env:FZ_APK_STORE_PASS --v4-signing-enabled false --out $temp $Apk
  if ($LASTEXITCODE) { throw 'APK signing failed' }
  Remove-Item Env:FZ_APK_STORE_PASS
  Assert-FocuzzzSignature $temp
  if ((Get-FocuzzzVersion $temp) -ne $version) { throw 'Unexpected version' }
  Move-Item -LiteralPath $temp -Destination $Output
  Write-Output "Verified Focuzzz Stable build $version, certificate $identity"
} finally {
  Remove-Item Env:FZ_APK_STORE_PASS -ErrorAction SilentlyContinue
  if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
  $password.Dispose()
}
