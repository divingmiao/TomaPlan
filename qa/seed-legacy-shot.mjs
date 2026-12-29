// 截图用种子：给 capture-data 存档放进两条「老格式」重复任务（无 weekGoal，靠 repeat + weekday），
// 用来截「重复任务规则更新了」的一次性迁移提示。截图完可以再跑 qa/seed-week-shot.mjs 覆盖回去。
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'), '..');
const storePath = path.join(root, 'qa', 'capture-data', 'data', 'store.json');
const backupPath = path.join(root, 'qa', 'capture-data', 'store.before-legacy-shot.json');
const data = JSON.parse(fs.readFileSync(storePath, 'utf8'));
if (!fs.existsSync(backupPath)) fs.writeFileSync(backupPath, JSON.stringify(data, null, 2));

const now = Date.now();
const mkOld = (id, title, tag, est, weekday) => ({
  id, title, tag, estPomodoros: est, repeat: 'weekly', weekday, enabled: true,
  createdAt: now - 30 * 86400000, lastSpawnKey: '', skipKey: '',
});

data.taskTemplates = [
  mkOld('shot_old1', '周日复盘', '学习', 1, 0),
  mkOld('shot_old2', '每周三整理相册', '生活', 1, 3),
];
data.tasks = [];
if (!data.settings) data.settings = {};
if (!data.settings.ui) data.settings.ui = {};
data.settings.ui.taskFilter = 'all';
data.settings.ui.taskTag = '全部';
delete data.settings.ui.tplWeekdayNotice;

fs.writeFileSync(storePath, JSON.stringify(data, null, 2));
console.log('seeded legacy', storePath, 'templates', data.taskTemplates.length);
