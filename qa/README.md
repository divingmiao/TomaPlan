# TomaPlan QA 使用说明

## 日常入口

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\qa\run-smoke.ps1
```

- 每次改动后先跑这一条。
- 自动把 `qa/fixtures/smoke-store.json` 复制到 `qa/test-data/data/store.json`，每个脚本独立起步。
- 不读写真实存档 `%APPDATA%\YanTuTomato`；`run-smoke.ps1` 会在跑前/跑后对真实存档做 SHA-256 + 大小比对，被改动直接失败。
- 目标：180 秒内跑完；失败返回非 0。

## 三档分类

| 档位 | 含义 | 入口 |
|---|---|---|
| smoke | 每次改动必跑的核心回归 | `manifest.json` 的 `smoke`，由 `run-smoke.ps1` 执行 |
| special | 按改动范围单独跑，不进入日常冒烟 | `manifest.json` 的 `special`，用 `run-eval.ps1` 单跑 |
| quarantine | 已知过期或依赖旧结构，不作为验收依据 | `manifest.json` 的 `quarantine` |
| unclassified | 尚未归类的历史脚本，默认不进入日常回归 | `inventory.csv` |

## 规则

1. 新增 QA 脚本必须登记到 `manifest.json`；没有登记的脚本不算验收依据。
2. 冒烟脚本必须自己造数据，或明确依赖 `fixtures/smoke-store.json`，不能依赖上一个脚本的残留状态。
3. 脚本只能写 `qa/test-data` 或 `qa/capture-data`，不能碰 `%APPDATA%\YanTuTomato`；主进程会按 `dataMode` 拒绝越界写入。
4. 修 bug 必须留下一个能复现它的回归脚本；脚本名称写清模块和边界。
5. 过期脚本先进 `quarantine`，确认无人引用后再移到 `qa/_archive`，不直接删除。
6. `qa/_archive` 只做追溯，不参与日常回归；要恢复先移回 `qa/` 再登记 `manifest.json`。

## 清单

- `manifest.json`：权威的 smoke / special / quarantine 列表。
- `data-guard-check.js`：数据目录隔离 + 主进程写入闸门 + 写前快照的 11 项专项断言。
- `inventory.csv`：全部 QA 脚本的自动分类；`archive-candidate` 已移到 `qa/_archive`。
- `fixtures/smoke-store.json`：冒烟基线存档，2 个任务 / 3 个倒数日，不含真实用户数据。
- `_archive/`：131 个历史脚本，保留可追溯，不参与回归。

当前 `qa` 根目录 281 个 `.js/.mjs`，`_archive` 131 个文件。最近一次完整冒烟 12/12 测试全过，约 160 秒；用户本机有真实专注在计时时，外部存档 SHA-256 闸门会因应用每 15 秒自动补存而 exit 2，此时需先确认变化仅来自计时字段，不能当作 QA 写入了真实存档。

2026-12-06 专项：`r125-tools-check.js` 30/30（Lab P1 移除、多等待闹钟、计数器迁移）、`r125-whiteboard-obsidian-check.js` 37/37（上栏、四端口连线、边颜色、KaTeX、框选、右键平移、标签中点）、`pages-check.js` 13 页。`r125-visual-shot.js` 生成三联视觉图 `r125-tools-whiteboard.png`。旧 `whiteboard-check.js` 因仍断言 `.wb-node-actions` 等旧结构，已放入 `quarantine`。

2026-12-06 专项（2.5.18）：`r127-whiteboard-layer-memory-check.js` 20/20（三层 DOM 顺序、分组半透明、16px 实心箭头、拖动不重建 marker、单个 defs、切页卸载、DOM 与 JS 堆不增长）、`r126-whiteboard-group-check.js` 27/27、`r126-theme-layout-check.js` 23/23（新增计数器与双骰子同高断言）、`r125-whiteboard-obsidian-check.js` 37/37、`r125-tools-check.js` 30/30。`r126-visual-shot.js` 重新生成 2×2 视觉图 `r127-visual.png`。

2026-12-06 专项（2.5.17）：`r126-whiteboard-group-check.js` 27/27（双击空白新建流程卡、Shift 多选分组、组框与成员整体拖动、四边端口显式连线、边宽与箭头、顶部色条移除、切页保留）、`r126-theme-layout-check.js` 22/22（等待闹钟与计数器深色、计数器位于双骰子右侧、日历 350% 缩放与半点刻度）、`r73-calendar-timeline-zoom-check.js` 21/21、`r125-tools-check.js` 30/30（`counter-card-first` 已按新布局改为 `counter-after-double`）。`r126-visual-shot.js` 生成 2×2 视觉图 `r126-visual.png`。

2026-12-06 清理：`qa` 从 909.6 MB 降到 101.8 MB；保留 13 张仍被当前文档引用的基线截图（`r19-stats-review`、`r18-stats-view`、`r18-full-garden`、`满园花草效果`、`r20-stats-heat`、`r20-stats-heat-dark`、`r20-guide-1`、`r20-guide-6`、`r21-stats-heat`、`r21-stats-heat-dark`、`r21-nav-badges`、`r21-stats-realdata`、`r21-stats-realdata-lower`），删除其余历史截图、`qa/polish` 截图和全部 `.log`。脚本、`_archive`、`fixtures`、素材备份与测试数据目录未动。
