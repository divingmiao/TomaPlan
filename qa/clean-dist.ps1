# 清理 dist：只保留最近 N 个版本的 zip 与 M 个安装目录
#
# 为什么单独一个脚本：打包脚本每次都会生成新目录和新 zip，不清理的话 dist 会无限长大
# （一个 win32-x64 目录约 200 MB，一个 zip 同量级）。这里只动「TomaPlan-win32-x64-*」
# 与「TomaPlan-*-win32-x64-*.zip」两类自己产出的东西，别的一概不碰。
#
# 用法：
#   .\qa\clean-dist.ps1                 # 删到只剩 2 个目录、4 个 zip
#   .\qa\clean-dist.ps1 -DryRun         # 只打印要删什么
#   .\qa\clean-dist.ps1 -KeepDirs 2 -KeepZips 4
param(
  [int]$KeepDirs = 2,
  [int]$KeepZips = 4,
  [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Dist = Join-Path $Root 'dist'
if (-not (Test-Path -LiteralPath $Dist)) { "dist 不存在，跳过清理"; exit 0 }

# 排序：以写入时间为主（打包当下生成的就是最新的），再按名字里的版本号兜底。
# 名字形态现在有两套——「日期-包号」（164.3）和「应用版本-包号」（2.5.59-164.5），
# 直接按名字排序会把刚打好的新包判成最旧而删掉，所以名字只用来做同时间的次序。
function Ver-Score([string]$text) {
  $nums = @()
  foreach ($p in $text.Split('.')) {
    $v = 0
    if ([int]::TryParse($p, [ref]$v)) { $nums += $v }
  }
  if ($nums.Count -eq 0) { return 0 }
  # 应用版本 2.5.59 → 259；包号 164.5 → 1645，两种都单调递增即可，只用于同时间的先后
  $score = 0
  for ($i = 0; $i -lt $nums.Count -and $i -lt 3; $i += 1) { $score = $score * 100 + $nums[$i] }
  return $score
}

function Sort-Key($item) {
  $tail = [regex]::Match($item.Name, '-(\d{8}-\d{3}(?:\.\d+)?|\d+\.\d+\.\d+-\d+(?:\.\d+)?)(?:\.zip)?$')
  $score = if ($tail.Success) { Ver-Score ($tail.Groups[1].Value) } else { 0 }
  return ('{0}-{1:000000000}' -f $item.LastWriteTime.ToString('yyyyMMddHHmmss'), $score)
}

$dirs = Get-ChildItem -LiteralPath $Dist -Directory -Filter 'TomaPlan-win32-x64-*' |
  Sort-Object { Sort-Key $_ } -Descending
$zips = Get-ChildItem -LiteralPath $Dist -File -Filter 'TomaPlan-*-win32-x64-*.zip' |
  Sort-Object { Sort-Key $_ } -Descending

$killDirs = @($dirs | Select-Object -Skip $KeepDirs)
$killZips = @($zips | Select-Object -Skip $KeepZips)

$freed = 0
foreach ($d in $killDirs) {
  $size = (Get-ChildItem -LiteralPath $d.FullName -Recurse -File -ErrorAction SilentlyContinue |
    Measure-Object Length -Sum).Sum
  $freed += [long]$size
  if ($DryRun) { "would remove dir  $($d.Name)  $([math]::Round($size / 1MB, 1)) MB"; continue }
  try {
    Remove-Item -LiteralPath $d.FullName -Recurse -Force
    "removed dir  $($d.Name)"
  } catch {
    # exe 还开着时 Windows 会锁文件：留着下轮再删，不中断打包
    "skip dir     $($d.Name)  被占用（$($_.Exception.Message.Split([char]10)[0])）"
  }
}
foreach ($z in $killZips) {
  $freed += [long]$z.Length
  if ($DryRun) { "would remove zip  $($z.Name)  $([math]::Round($z.Length / 1MB, 1)) MB"; continue }
  try {
    Remove-Item -LiteralPath $z.FullName -Force
    "removed zip  $($z.Name)"
  } catch {
    "skip zip     $($z.Name)  被占用"
  }
}

"dist 现状：目录 $((Get-ChildItem -LiteralPath $Dist -Directory -Filter 'TomaPlan-win32-x64-*').Count) 个，zip $((Get-ChildItem -LiteralPath $Dist -File -Filter 'TomaPlan-*-win32-x64-*.zip').Count) 个；本次释放 $([math]::Round($freed / 1MB, 0)) MB"
