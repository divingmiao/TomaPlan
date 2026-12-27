// 节日 / 节气名与问候文案的英文覆盖检查（纯 Node，不启动应用）。
// 为什么要单独一条门槛：这些文案是运行时拼出来的，页面扫描扫不到，
// 以后往 lunar.js 加节日、往 festival-greet.js 加句子，漏翻不会有人发现。
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const lunar = read('app/core/lunar.js');
const greet = read('app/core/festival-greet.js');
const dict = read('app/i18n/data.festivals.js');

const checks = [];
const add = (name, ok, extra) => checks.push({ name, ok: !!ok, extra: extra || '' });

// 农历 / 阳历节日名 + 节气名
const names = new Set();
const block = (src, startMark) => {
  const i = src.indexOf(startMark);
  if (i < 0) return '';
  const j = src.indexOf('};', i);
  return src.slice(i, j < 0 ? src.length : j);
};
for (const ch of block(lunar, 'const SOLAR_FESTIVALS').matchAll(/'([^']*[\u4e00-\u9fa5][^']*)'/g)) names.add(ch[1]);
for (const ch of block(lunar, 'const LUNAR_FESTIVALS').matchAll(/'([^']*[\u4e00-\u9fa5][^']*)'/g)) names.add(ch[1]);
for (const ch of lunar.matchAll(/name:\s*'([^']*[\u4e00-\u9fa5][^']*)'/g)) names.add(ch[1]);
names.add('除夕'); // festivalInfo 里单独拼出来的

// 词典键
const keys = new Set();
for (const m of dict.matchAll(/^\s*'([^']+)':/gm)) keys.add(m[1]);

const missingNames = [...names].filter((n) => !keys.has(n));
add('节日与节气名都有英文（' + names.size + ' 个）', missingNames.length === 0, missingNames.join(' , '));

// 问候模块里出现的中文字面量
const literals = new Set();
greet.split('\n').forEach((line) => {
  const t = line.trim();
  if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
  for (const m of line.matchAll(/'([^'\n]*[\u4e00-\u9fa5][^'\n]*)'/g)) literals.add(m[1]);
});
const missingText = [...literals].filter((s) => !keys.has(s) && !names.has(s));
add('问候文案都有英文（' + literals.size + ' 条）', missingText.length === 0, missingText.join(' , '));

// 反向：词典里不该有空英文
const emptyValues = [];
for (const m of dict.matchAll(/^\s*'([^']+)':\s*'([^']*)'/gm)) {
  if (!m[2].trim()) emptyValues.push(m[1]);
}
add('词典没有空英文', emptyValues.length === 0, emptyValues.join(' , '));

const fails = checks.filter((c) => !c.ok);
console.log(checks.map((c) => (c.ok ? '√ ' : '× ') + c.name + (c.extra ? ' → ' + c.extra : '')).join('\n'));
console.log(fails.length ? 'FAILED ' + fails.length + ' / ' + checks.length : 'OK ' + checks.length + ' / ' + checks.length);
process.exit(fails.length ? 1 : 0);
