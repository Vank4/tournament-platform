$ErrorActionPreference = 'Stop'
$pgBin = 'C:/Program Files/PostgreSQL/18/bin'
$testRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('tournament-pg-' + [guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory -Path $testRoot)
$testData = Join-Path $testRoot 'data'
$testPort = 55432
$started = $false
try {
  & "$pgBin/initdb.exe" -D $testData -U tournament --auth=trust --encoding=UTF8 --no-locale
  if ($LASTEXITCODE -ne 0) { throw 'Isolated initdb failed' }
  & "$pgBin/pg_ctl.exe" -D $testData -l (Join-Path $testRoot 'server.log') -o "-h 127.0.0.1 -p $testPort" -w start
  if ($LASTEXITCODE -ne 0) { throw 'Isolated PostgreSQL start failed' }
  $started = $true
  & "$pgBin/createdb.exe" -h 127.0.0.1 -p $testPort -U tournament tournament_test
  if ($LASTEXITCODE -ne 0) { throw 'Isolated database creation failed' }
  $env:RUN_BACKEND_INTEGRATION = '1'
  $env:MIGRATION_DATABASE_URL = "postgresql://tournament@127.0.0.1:$testPort/tournament_test"
  $env:DATABASE_URL = "postgresql://tournament_runtime:local-runtime-only@127.0.0.1:$testPort/tournament_test"
  node scripts/provision-test-role.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Test role provisioning failed' }
  npm.cmd run test:backend-integration
  if ($LASTEXITCODE -ne 0) { throw 'Real PostgreSQL integration tests failed' }
  if ($env:RUN_LOCAL_AUTH_INTEGRATION -eq '1') {
    npm.cmd run test:local-auth-integration
    if ($LASTEXITCODE -ne 0) { throw 'Local Auth integration tests failed' }
  }
  if ($env:RUN_LOCAL_ADMIN_BROWSER -eq '1') {
    npm.cmd run test:local-admin-browser
    if ($LASTEXITCODE -ne 0) { throw 'Local Admin browser tests failed' }
  }
  if ($env:RUN_LOCAL_GAME_ACCOUNT_INTEGRATION -eq '1') {
    npm.cmd run test:local-game-account-integration
    if ($LASTEXITCODE -ne 0) { throw 'Local GameAccount integration tests failed' }
  }
  if ($env:RUN_LOCAL_WALLET_INTEGRATION -eq '1') {
    npm.cmd run test:local-wallet-integration
    if ($LASTEXITCODE -ne 0) { throw 'Local Fake Wallet integration tests failed' }
  }
  if ($env:RUN_LOCAL_OPERATOR_INTEGRATION -eq '1') {
    npm.cmd run test:local-operator-integration
    if ($LASTEXITCODE -ne 0) { throw 'Local Operator integration tests failed' }
  }
  if ($env:RUN_LOCAL_SLICES_ROLLOUT_AUDIT -eq '1') {
    npm.cmd run test:local-slices-rollout-audit
    if ($LASTEXITCODE -ne 0) { throw 'Rollout audit failed: do not deploy pending slices' }
  }
  if ($env:RUN_LOCAL_ASSIGNMENT_INTEGRATION -eq '1') {
    npm.cmd run test:local-assignment-integration
    if ($LASTEXITCODE -ne 0) { throw 'Assignment authorization/eligibility integration failed' }
  }
  if ($env:RUN_LOCAL_PRIVILEGED_ADMIN_INTEGRATION -eq '1') {
    npm.cmd run test:local-privileged-admin-integration
    if ($LASTEXITCODE -ne 0) { throw 'Privileged admin/provider boundary integration failed' }
  }
  if ($env:RUN_LOCAL_REGISTRATION_PREREQUISITES -eq '1') {
    npm.cmd run test:local-registration-prerequisites
    if ($LASTEXITCODE -ne 0) { throw 'Registration prerequisites integration failed' }
  }
  if ($env:RUN_LOCAL_REVIEWED_REGISTRATION -eq '1') {
    npm.cmd run test:local-reviewed-registration
    if ($LASTEXITCODE -ne 0) { throw 'Reviewed registration/lifecycle/sandbox settlement integration failed' }
  }
  if ($env:RUN_LOCAL_FRONTEND_INTEGRATION -eq '1') {
    npm.cmd run test:local-frontend-integration
    if ($LASTEXITCODE -ne 0) { throw 'Frontend SDK/CORS/session integration failed' }
  }
} finally {
  if ($started) { & "$pgBin/pg_ctl.exe" -D $testData -m fast -w stop }
  Write-Output "Isolated artifacts retained for inspection: $testRoot"
}
