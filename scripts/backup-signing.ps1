# Export a portable password-protected PKCS12 copy to offline storage.
param([Parameter(Mandatory)][string]$Destination)
$ErrorActionPreference = 'Stop'
if (Test-Path -LiteralPath $Destination) { throw 'Choose a new backup filename' }
$root = Join-Path $HOME '.focuzzz-signing'
$keytool = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME 'bin\keytool.exe' } elseif (Get-Command keytool.exe -ErrorAction SilentlyContinue) {
  (Get-Command keytool.exe).Source
} else {
  (Get-ChildItem "$env:ProgramFiles/Java/jdk-*/bin/keytool.exe" | Sort-Object FullName -Descending | Select-Object -First 1).FullName
}
if (!$keytool) { throw 'Install a JDK and set JAVA_HOME' }
$password = Get-Content -LiteralPath (Join-Path $root 'release.dpapi') | ConvertTo-SecureString
$newPassword = Read-Host 'Choose a strong backup password (at least 14 characters)' -AsSecureString
$confirm = Read-Host 'Confirm the backup password' -AsSecureString
$temp = Join-Path $root ("backup-" + [guid]::NewGuid() + ".p12")
try {
  $env:FZ_BACKUP_DEST = [System.Net.NetworkCredential]::new('', $newPassword).Password
  if ($newPassword.Length -lt 14 -or $env:FZ_BACKUP_DEST -cne [System.Net.NetworkCredential]::new('', $confirm).Password) {
    throw 'Passwords must match and contain at least 14 characters'
  }
  $env:FZ_BACKUP_SOURCE = [System.Net.NetworkCredential]::new('', $password).Password
  [IO.File]::Copy((Join-Path $root 'focuzzz.p12'), $temp)
  & $keytool -storepasswd -keystore $temp -storetype PKCS12 -storepass:env FZ_BACKUP_SOURCE -new:env FZ_BACKUP_DEST
  if ($LASTEXITCODE) { throw 'Could not export signing key' }
  & $keytool -list -keystore $temp -storepass:env FZ_BACKUP_DEST -alias focuzzz | Out-Null
  if ($LASTEXITCODE) { throw 'Backup verification failed' }
  $path = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)
  [IO.File]::Copy($temp, $path)
  Write-Output 'Encrypted backup verified. Keep the backup password separate.'
} finally {
  Remove-Item Env:FZ_BACKUP_SOURCE,Env:FZ_BACKUP_DEST -ErrorAction SilentlyContinue
  if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
  $password.Dispose()
  $newPassword.Dispose()
  $confirm.Dispose()
}
