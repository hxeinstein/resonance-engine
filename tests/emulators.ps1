# 시험용 에뮬레이터를 켜요. 창을 닫거나 멈추면 함께 꺼져요. 실행: powershell -File emulators.ps1
# firebase-tools 새 버전은 자바 25를 요구해서, 로그인은 firebase-tools로, 데이터베이스는 받아 둔 jar로 따로 켜요(자바 11 이상).
param([string]$Java)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not $Java) {
  $found = @()
  if ($env:JAVA_HOME) { $found += Join-Path $env:JAVA_HOME 'bin\java.exe' }
  $found += @(Get-Command java.exe -ErrorAction SilentlyContinue | ForEach-Object { $_.Source })
  $found += @(Get-ChildItem 'C:\Program Files\*\*\bin\java.exe', 'C:\Program Files\*\bin\java.exe' -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
  $Java = $found | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
}
$jar = Get-ChildItem "$env:USERPROFILE\.cache\firebase\emulators\firebase-database-emulator-*.jar" -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -Last 1
if (-not $Java) { throw 'java.exe not found. Pass -Java with a full path.' }
if (-not $jar) { throw 'Database emulator jar not found. Run: firebase setup:emulators:database' }
$data = Start-Process $Java -ArgumentList '-jar', "`"$($jar.FullName)`"", '--host', '127.0.0.1', '--port', '9000' -PassThru -NoNewWindow
try { firebase.cmd emulators:start --only auth --project demo-resonance } finally { if (-not $data.HasExited) { Stop-Process -Id $data.Id -Confirm:$false } }
