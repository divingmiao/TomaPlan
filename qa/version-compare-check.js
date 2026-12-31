// 版本比较纯逻辑单测（不需要 electron，直接 node 跑）：
//   node qa\version-compare-check.js
// 重点防回归：发布包自己这一版不能判成「有新版本」，包号要按段比数字。
const path = require('path');
const { parseVersion, compareVersions, versionOfTag, normalize } = require(path.join(__dirname, '..', 'update-service.js'));

const cases = [
  // [当前版本, Release tag, 期望 hasUpdate]
  ['2.5.60-164.6', 'v2.5.60-164.6', false], // 发布包自己这一版
  ['2.5.60-164.6', 'v2.5.60-164.7', true],
  ['2.5.60-164.7', 'v2.5.60-164.6', false],
  ['2.5.60-164.10', 'v2.5.60-164.9', false], // 包号按段比数字：164.10 比 164.9 新
  ['2.5.60-164.9', 'v2.5.60-164.10', true],
  ['2.5.60', 'v2.5.60-164.6', false], // 开发态没包号：同 base 视为同级，不误报
  ['2.5.59-164', 'v2.5.60-164.6', true],
  ['2.5.60', 'v2.5.59-164', false],
  ['2.5.60-164.6', 'v2.5.61-164.1', true],
  ['2.5.55-164', 'v2.5.55-164', false],
];

let pass = 0;
const failList = [];
for (const [cur, tag, want] of cases) {
  const res = normalize({ tag_name: tag, assets: [], html_url: 'https://github.com/divingmiao/TomaPlan/releases/latest' }, cur);
  const got = !!res.hasUpdate;
  const ok = got === want;
  if (ok) pass++; else failList.push(`${cur} vs ${tag} 期望 ${want} 实际 ${got}`);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${cur} vs ${tag} -> hasUpdate=${got}（期望 ${want}）`);
}

const extra = [
  ['版本展示', versionOfTag('v2.5.60-164.6') === '2.5.60-164.6', versionOfTag('v2.5.60-164.6')],
  ['解析包号', parseVersion('v2.5.60-164.6').build === '164.6', parseVersion('v2.5.60-164.6').build],
  ['比较自反', compareVersions(parseVersion('2.5.60-164.6'), parseVersion('v2.5.60-164.6')) === 0, ''],
];
for (const [name, ok, extraVal] of extra) {
  if (ok) pass++; else failList.push(name + ' ' + extraVal);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${extraVal}`);
}

const total = cases.length + extra.length;
if (failList.length) console.log('FAILED:\n  ' + failList.join('\n  '));
console.log(`\n${pass}/${total}`);
process.exit(failList.length ? 1 : 0);
