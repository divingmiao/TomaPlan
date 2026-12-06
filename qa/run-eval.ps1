param(
  [Parameter(Mandatory = $true)][string]$Script,
  [string]$Log = '',
  [int]$TimeoutSec = 90,
  [switch]$Demo,
  # 预置 GPU 档位：auto / fallback / off（只改 qa\test-data，不碰真实存档）
  [ValidateSet('', 'auto', 'fallback', 'off', 'retry', 'crashloop', 'onretry', 'corrupt', 'bomoff')][string]$Gpu = ''
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Qa = $PSScriptRoot
$Eval = Join-Path $Qa $Script
if (-not (Test-Path -LiteralPath $Eval)) { throw "找不到脚本：$Eval" }
if (-not $Log) { $Log = Join-Path $Qa ([IO.Path]::GetFileNameWithoutExtension($Script) + '.log') }
Remove-Item -LiteralPath $Log -Force -ErrorAction SilentlyContinue
# 预置 GPU 档位（只写 qa/test-data，FF_EVAL 会把 userData 指到这里）
if ($Gpu) {
  $dataDir = Join-Path $Root 'qa\test-data\data'
  New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
  $storePath = Join-Path $dataDir 'store.json'
  if (Test-Path -LiteralPath $storePath) {
    $obj = Get-Content -LiteralPath $storePath -Raw -Encoding UTF8 | ConvertFrom-Json
    $seedMode = switch ($Gpu) { 'fallback' { 'auto' } 'retry' { 'auto' } 'crashloop' { 'on' } 'onretry' { 'on' } 'corrupt' { 'auto' } 'bomoff' { 'off' } default { $Gpu } }
    if ($obj.settings -and $obj.settings.app) { $obj.settings.app | Add-Member -NotePropertyName gpuMode -NotePropertyValue $seedMode -Force }
    $storeText = $obj | ConvertTo-Json -Depth 20 -Compress
    $storeEnc = if ($Gpu -eq 'bomoff') { New-Object System.Text.UTF8Encoding($true) } else { New-Object System.Text.UTF8Encoding($false) }
    [IO.File]::WriteAllText($storePath, $storeText, $storeEnc)
  }
  $statePath = Join-Path $dataDir 'gpu-state.json'
  # 用无 BOM 的 UTF-8 写，PowerShell 5.1 的 -Encoding UTF8 会带 BOM，JSON.parse 会失败
  if ($Gpu -eq 'corrupt') {
    [IO.File]::WriteAllText($statePath, '{ "softwareFallback": true, ', (New-Object System.Text.UTF8Encoding($false)))
  } else {
  $state = switch ($Gpu) {
    'fallback' { @{ softwareFallback = $true; fallbackReason = 'qa-seed'; crashCount = 0; softwareBoots = 0 } }
    'retry' { @{ softwareFallback = $true; fallbackReason = 'qa-retry'; crashCount = 1; softwareBoots = 3 } }
    'crashloop' { @{ softwareFallback = $false; crashCount = 3; softwareBoots = 0; lastCrash = @{ reason = 'crashed'; exitCode = 1; at = [DateTimeOffset]::Now.ToUnixTimeMilliseconds() } } }
    'onretry' { @{ softwareFallback = $false; crashCount = 3; softwareBoots = 3; lastCrash = @{ reason = 'crashed'; exitCode = 1; at = [DateTimeOffset]::Now.ToUnixTimeMilliseconds() } } }
    default { $null }
  }
  if ($null -ne $state) {
    $json = $state | ConvertTo-Json -Depth 6
    [IO.File]::WriteAllText($statePath, $json, (New-Object System.Text.UTF8Encoding($false)))
  } else {
    Remove-Item -LiteralPath $statePath -Force -ErrorAction SilentlyContinue
  }
  }
}
$env:FF_EVAL = $Eval
$env:FF_LOG = $Log
if ($Demo) { $env:FF_DEMO = '1' }
# 宿主的 crashpad 管道不要传给子进程，避免跑完在工程根写 debug.log
$hostCrashpad = $env:CHROME_CRASHPAD_PIPE_NAME
Remove-Item Env:CHROME_CRASHPAD_PIPE_NAME -ErrorAction SilentlyContinue
$exe = Join-Path $Root 'node_modules\electron\dist\electron.exe'
$p = Start-Process -FilePath $exe -ArgumentList '.' -WorkingDirectory $Root -PassThru -NoNewWindow
$deadline = (Get-Date).AddSeconds($TimeoutSec)
while (-not $p.HasExited -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 300 }
if (-not $p.HasExited) {
  try { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } catch { }
  Get-Process -Name electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($Root) } | Stop-Process -Force -ErrorAction SilentlyContinue
}
if ($hostCrashpad) { $env:CHROME_CRASHPAD_PIPE_NAME = $hostCrashpad }
Remove-Item Env:FF_EVAL, Env:FF_LOG, Env:FF_DEMO -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500
if (-not (Test-Path -LiteralPath $Log)) { throw "没有生成日志：$Log" }
$text = Get-Content -LiteralPath $Log -Raw -Encoding UTF8
$line = ($text -split "`n" | Where-Object { $_ -match 'EVAL_RESULT \{' } | Select-Object -Last 1)
if (-not $line) { throw "日志里没有 EVAL_RESULT：$Log" }
$json = ($line -replace '.*EVAL_RESULT ', '').Trim()
try {
  $obj = $json | ConvertFrom-Json
  $total = @($obj.checks).Count
  # 兼容两套断言字段：新脚本用 pass，旧脚本用 ok；只认 pass 会把通过显示成 0/N。
  $pass = @($obj.checks | Where-Object { $_.pass -or $_.ok }).Count
  "{0}  {1}/{2}  ok={3}" -f $Script, $pass, $total, $obj.ok
  if (-not $obj.ok) {
    $obj.errors | ForEach-Object { "  FAIL " + $_.name + " :: " + ($_.detail | Out-String).Trim() }
    exit 1
  }
} catch {
  "RAW " + $json
  "ERR " + $_.Exception.Message
  exit 1
}
