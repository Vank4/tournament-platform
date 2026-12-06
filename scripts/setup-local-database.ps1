$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$previousPassword = $env:PGPASSWORD
$securePassword = Read-Host 'Nhap mat khau PostgreSQL postgres (khong gui qua chat)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
  $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  Push-Location $projectRoot
  try {
    node scripts/setup-local-database.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Database setup failed; see sanitized message above' }
  } finally { Pop-Location }
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  $env:PGPASSWORD = $previousPassword
  $securePassword.Dispose()
}
