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
try {
  $env:FZ_BACKUP_SOURCE = [System.Net.NetworkCredential]::new('', $password).Password
  # keytool prompts twice for a new backup password without displaying it.
  & $keytool -importkeystore -srckeystore (Join-Path $root 'focuzzz.p12') -srcstorepass env:FZ_BACKUP_SOURCE -srcalias focuzzz -destkeystore $Destination -deststoretype PKCS12
  if ($LASTEXITCODE) { throw 'Could not export the signing key' }
} finally {
  Remove-Item Env:FZ_BACKUP_SOURCE -ErrorAction SilentlyContinue
  $password.Dispose()
}
