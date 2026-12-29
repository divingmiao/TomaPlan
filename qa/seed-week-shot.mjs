// 截图用种子：给 capture-data 存档放进三条「每周 N 天」模板，
// 分别展示 未达标 / 全部空圈 / 超额金色勾 三种状态。
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'), '..');
const storePath = path.join(root, 'qa', 'capture-data', 'data', 'store.json');
const backupPath = path.join(root, 'qa', 'capture-data', 'store.before-week-goal.json');
const data = JSON.parse(fs.readFileSync(storePath, 'utf8'));
if (!fs.existsSync(backupPath)) fs.writeFileSync(backupPath, JSON.stringify(data, null, 2));

const now = Date.now();
const pad2 = (n) => String(n).padStart(2, '0');
const keyOf = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const start = new Date();
start.setHours(0, 0, 0, 0);
const dow = start.getDay() || 7;
start.setDate(start.getDate() - (dow - 1));
const dayKey = (offset) => {
  const d = new Date(start);
  d.setDate(d.getDate() + offset);
  return keyOf(d);
};
const today = keyOf(new Date());

const mkTpl = (id, title, tag, est, goal) => ({
  id, title, tag, estPomodoros: est, repeat: goal >= 7 ? 'daily' : 'weekly', weekday: 0,
  weekGoal: goal, enabled: true, createdAt: now - 20 * 86400000, lastSpawnKey: '', skipKey: '',
});
const mkTask = (id, tpl, title, key, done) => ({
  id, title, tag: tpl.tag, estPomodoros: tpl.estPomodoros, done,
  doneAt: done ? new Date(key + 'T20:10:00').getTime() : null,
  createdAt: new Date(key + 'T08:00:00').getTime(), note: '', planDate: key,
  templateId: tpl.id, templateDate: key,
});

const tplA = mkTpl('shot_tpl_a', '看文献/整理笔记/写论文等', '学习', 2, 3);
const tplB = mkTpl('shot_tpl_b', '每天练 20 分钟听力', '学习', 1, 7);
const tplC = mkTpl('shot_tpl_c', '每周跑一次步', '生活', 1, 1);

const tasks = [
  mkTask('shot_a1', tplA, tplA.title, dayKey(0), true),
  mkTask('shot_a2', tplA, tplA.title, dayKey(1), true),
  mkTask('shot_a3', tplA, tplA.title, today, false),
  mkTask('shot_b1', tplB, tplB.title, dayKey(0), true),
  mkTask('shot_b2', tplB, tplB.title, dayKey(1), true),
  mkTask('shot_c1', tplC, tplC.title, dayKey(0), true),
  mkTask('shot_c2', tplC, tplC.title, dayKey(1), true),
];

data.taskTemplates = [tplA, tplB, tplC];
data.tasks = tasks;
if (!data.settings) data.settings = {};
if (!data.settings.ui) data.settings.ui = {};
data.settings.ui.taskFilter = 'all';
data.settings.ui.taskTag = '全部';

fs.writeFileSync(storePath, JSON.stringify(data, null, 2));
console.log('seeded', storePath, 'templates', data.taskTemplates.length, 'tasks', data.tasks.length);
