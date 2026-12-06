# TomaPlan · 打包成桌面版（无需 electron-builder）
# 做法：把 node_modules\electron\dist 的运行时整体复制一份，再把 app 代码放进 resources\app。
# 优点：不依赖网络、不动 npm 依赖、随时可以重跑；产物双击 exe 就能用。
#
# 用法（在工程根目录）：
#   powershell -ExecutionPolicy Bypass -File .\build-app.ps1
#   powershell -ExecutionPolicy Bypass -File .\build-app.ps1 -Shortcut     # 顺便在桌面放一个快捷方式
#   powershell -ExecutionPolicy Bypass -File .\build-app.ps1 -Qa           # 仅测试用：构建包内开放 FF_* QA 通道

param(
  [switch]$Shortcut,
  [switch]$Qa,
  [string]$OutDir = ''
)

$ErrorActionPreference = 'Stop'

$Root = $PSScriptRoot
$AppName = 'TomaPlan'
if (-not $OutDir) { $OutDir = Join-Path (Join-Path $Root 'dist') "$AppName-win32-x64" }
$OutDir = [IO.Path]::GetFullPath($OutDir)
$ElectronDist = Join-Path $Root 'node_modules\electron\dist'
$ExeOut = Join-Path $OutDir "$AppName.exe"

if (-not (Test-Path -LiteralPath (Join-Path $ElectronDist 'electron.exe'))) {
  throw "找不到 Electron 运行时：$ElectronDist（先 npm install）"
}

Write-Host "1/4 清理旧的产物目录"
if (Test-Path -LiteralPath $OutDir) { Remove-Item -LiteralPath $OutDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

Write-Host "2/4 复制 Electron 运行时（约 300MB，慢一点）"
Copy-Item -Path (Join-Path $ElectronDist '*') -Destination $OutDir -Recurse -Force
Rename-Item -LiteralPath (Join-Path $OutDir 'electron.exe') -NewName "$AppName.exe"
$defaultAsar = Join-Path $OutDir 'resources\default_app.asar'
if (Test-Path -LiteralPath $defaultAsar) { Remove-Item -LiteralPath $defaultAsar -Force }

Write-Host "3/4 放入应用代码 resources\app"
$AppOut = Join-Path $OutDir 'resources\app'
New-Item -ItemType Directory -Force -Path $AppOut | Out-Null
Copy-Item -LiteralPath (Join-Path $Root 'main.js') -Destination $AppOut -Force
Copy-Item -LiteralPath (Join-Path $Root 'weather-service.js') -Destination $AppOut -Force
Copy-Item -LiteralPath (Join-Path $Root 'preload.js') -Destination $AppOut -Force
Copy-Item -LiteralPath (Join-Path $Root 'app') -Destination $AppOut -Recurse -Force
Copy-Item -LiteralPath (Join-Path $Root 'assets') -Destination $AppOut -Recurse -Force

# 发布包不带 QA 沙箱和测试数据
$qaOut = Join-Path $AppOut 'qa'
if (Test-Path -LiteralPath $qaOut) { Remove-Item -LiteralPath $qaOut -Recurse -Force }
$debugOut = Join-Path $OutDir 'debug.log'
if (Test-Path -LiteralPath $debugOut) { Remove-Item -LiteralPath $debugOut -Force }

# 死重剔除：源码里的历史 .bak 备份、只在打包时用的 rcedit，都不进成品
$bakFiles = Get-ChildItem -LiteralPath (Join-Path $AppOut 'app') -Recurse -File -Filter '*.bak*'
if ($bakFiles) {
  $bakKB = [int](((($bakFiles | Measure-Object Length -Sum).Sum) / 1KB))
  $bakFiles | Remove-Item -Force
  Write-Host "   已剔除 app 内历史备份 $($bakFiles.Count) 个（约 $bakKB KB）"
}
$rceditInPkg = Join-Path $AppOut 'assets\rcedit-x64.exe'
if (Test-Path -LiteralPath $rceditInPkg) { Remove-Item -LiteralPath $rceditInPkg -Force; Write-Host "   已剔除成品内的 rcedit-x64.exe（仅打包时需要）" }

$pkg = [ordered]@{
  name = 'tomaplan'
  productName = $AppName
  version = '2.0.0'
  description = 'TomaPlan —— 面向日常专注与学习工作的模块化计时软件'
  main = 'main.js'
  author = 'TomaPlan'
  license = 'MIT'
  buildChannel = $(if ($Qa) { 'qa' } else { 'release' })
}
$pkgJson = $pkg | ConvertTo-Json -Depth 4
$pkgPath = Join-Path $AppOut 'package.json'
[IO.File]::WriteAllText($pkgPath, $pkgJson, (New-Object Text.UTF8Encoding $false))

# 有 rcedit 就把 exe 的图标/产品名/版本换成本软件的；没有就保持 Electron 默认图标
$RcEdit = Join-Path $Root 'assets\rcedit-x64.exe'
if (Test-Path -LiteralPath $RcEdit) {
  Write-Host "   用 rcedit 写入 exe 图标与版本信息"
  $rceditOk = $false
  for ($attempt = 0; $attempt -lt 3; $attempt++) {
    & $RcEdit $ExeOut --set-icon (Join-Path $Root 'assets\icon.ico') `
      --set-file-version '2.0.0.0' --set-product-version '2.0.0.0' `
      --set-version-string 'ProductName' $AppName `
      --set-version-string 'FileDescription' "$AppName · 专注计时" `
      --set-version-string 'CompanyName' 'TomaPlan' 2>$null
    if ($LASTEXITCODE -eq 0) { $rceditOk = $true; break }
    Start-Sleep -Milliseconds 800
  }
  if (-not $rceditOk) { Write-Host "   rcedit 连续 3 次失败（exit $LASTEXITCODE），exe 图标保持默认" }
} else {
  Write-Host "   未找到 assets\rcedit-x64.exe：exe 图标仍是 Electron 默认（窗口与托盘图标已是本软件的）"
}

$readme = @"
$AppName 桌面版（免安装）
====================

双击「$AppName.exe」即可启动，不用 npm start，也不用装 Node。

- 数据位置：%APPDATA%\YanTuTomato\data\store.json（产品名改为 TomaPlan 后仍沿用旧目录，旧存档直接可用）
- 备份位置：%APPDATA%\YanTuTomato\data\backup\
- 周报分享图默认目录：%APPDATA%\YanTuTomato\data\reports\
- 关窗口默认收进托盘；想开机自动启动：设置 → 提醒与窗口 → 打开「开机自动启动」
- 想放到桌面/开始菜单：右键这个 exe → 发送到 → 桌面快捷方式

整个文件夹可以一起挪到别处或拷到另一台 Windows（x64）机器，保持文件夹完整即可。
"@
$readmePath = Join-Path $OutDir '使用说明.txt'
[IO.File]::WriteAllText($readmePath, $readme, (New-Object Text.UTF8Encoding $true))

Write-Host "4/4 完成：$OutDir"

if ($Shortcut) {
  $desktop = [Environment]::GetFolderPath('Desktop')
  $lnk = Join-Path $desktop "$AppName.lnk"
  $ws = New-Object -ComObject WScript.Shell
  $s = $ws.CreateShortcut($lnk)
  $s.TargetPath = $ExeOut
  $s.WorkingDirectory = $OutDir
  $s.IconLocation = $ExeOut
  $s.Description = "$AppName · 专注 · 记录 · 生长"
  $s.Save()
  Write-Host "   已创建桌面快捷方式：$lnk"
  $oldLnk = Join-Path $desktop '研途番茄.lnk'
  if (Test-Path -LiteralPath $oldLnk) {
    try {
      $old = $ws.CreateShortcut($oldLnk)
      if ($old.TargetPath -like '*研途番茄*') { Remove-Item -LiteralPath $oldLnk -Force }
    } catch { /* 旧快捷方式读取失败就保留 */ }
  }
}

$size = [math]::Round(((Get-ChildItem -LiteralPath $OutDir -Recurse -File | Measure-Object Length -Sum).Sum / 1MB), 1)
Write-Host "   体积：$size MB"
