param([switch]$Scale)
$ErrorActionPreference="Stop"
Set-Location (Join-Path $PSScriptRoot "..")
node scripts/setup.mjs
if ($LASTEXITCODE -ne 0) {throw "Setup failed"}
$opts=@("-f","compose.yaml")
if ($Scale) { $opts += @("-f","compose.scale.yaml") }
docker compose @opts up -d --build --wait --wait-timeout 420
if ($LASTEXITCODE -ne 0) {throw "Check docker compose logs before continuing"}
node qa/seed.mjs
if ($LASTEXITCODE -ne 0) {throw "Seed failed"}
Write-Host "Open https://localhost:8443 in a browser. This local demo uses a self-signed certificate."

