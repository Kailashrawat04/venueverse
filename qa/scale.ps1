param([ValidateSet("short","normal","spike","soak")][string]$Profile="short")
$ErrorActionPreference="Stop"
Set-Location (Join-Path $PSScriptRoot "..")
New-Item -ItemType Directory -Force -Path reports | Out-Null
$compose=@("-f","compose.yaml","-f","compose.scale.yaml")
$env:PROFILE=$Profile
$failures=0
foreach($i in 1..3){
  docker compose @compose run --rm load 2>&1 | Tee-Object -FilePath "reports/$Profile-$i.log"
  if($LASTEXITCODE -ne 0){$failures++}
  Start-Sleep -Seconds 10
  Get-Content qa/invariants.sql | docker compose @compose exec -T db psql -U bootstrap -d venueverse | Tee-Object -FilePath "reports/$Profile-$i-db.log"
  if($LASTEXITCODE -ne 0){$failures++}
}
if($failures -gt 0){throw "Review failed runs and database assertions in reports"}
