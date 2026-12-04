# 有人正在用 dist\StarryNightrider-Windows\Nightrider.exe 时，等它退出再把新版拷过去。
# 用法：pwsh -File scripts\sync-dist-when-free.ps1
param([int]$Minutes = 60)

$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root "dist\Nightrider.exe"
$dstDir = Join-Path $root "dist\StarryNightrider-Windows"
$log = Join-Path $root "dist\.sync-log.txt"

$deadline = (Get-Date).AddMinutes($Minutes)
while ((Get-Date) -lt $deadline) {
  try {
    Copy-Item -LiteralPath $src -Destination (Join-Path $dstDir "Nightrider.exe") -Force -ErrorAction Stop
    "$(Get-Date -Format 'HH:mm:ss') synced" | Out-File -FilePath $log -Append -Encoding utf8
    exit 0
  } catch {
    Start-Sleep -Seconds 5
  }
}
"$(Get-Date -Format 'HH:mm:ss') gave up (still locked)" | Out-File -FilePath $log -Append -Encoding utf8
