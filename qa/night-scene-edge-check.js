// 夜间专注背景：边界与并发检查
// 覆盖：快速连切主题、面板开着时切主题、两层图层只能有一张 is-on、空花园夜间托盘
(async () => {
  const out = [];
  const fails = [];
  const ok = (name, cond, extra) => {
    out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' → ' + extra : ''));
    if (!cond) fails.push(name);
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const ff = window.__ff;
  const fm = ff.focusMode;
  const layers = () => Array.from(document.querySelectorAll('.fm-scenes > .fm-scene'));
  const onLayer = () => layers().filter((n) => n.classList.contains('is-on'));
  const frontSrc = () => { const on = onLayer(); return on.length ? (on[0].getAttribute('src') || '') : ''; };
  const landSrc = () => { const n = document.querySelector('.fm-land'); return n ? (n.getAttribute('src') || '') : ''; };

  ff.theme.apply('dark');
  fm.open();
  await sleep(1200);

  // 1) 快速连切 5 次，最后停在深色
  for (let i = 0; i < 5; i += 1) {
    ff.theme.apply(i % 2 === 0 ? 'light' : 'dark');
    await sleep(80);
  }
  ff.theme.apply('dark');
  await sleep(1600);
  ok('连切主题后停在深色 · 背景夜间', /_night\.webp$/.test(frontSrc()), frontSrc());
  ok('连切主题后停在深色 · 托盘夜间', /_night\.webp$/.test(landSrc()), landSrc());
  ok('任何时候只有一层 is-on', onLayer().length === 1, 'is-on 层数=' + onLayer().length);

  // 2) 面板开着时切主题：缩略图要跟着换
  const bgBtn = document.querySelector('.fm-bg');
  if (bgBtn) bgBtn.click();
  await sleep(250);
  const thumbsDark = Array.from(document.querySelectorAll('.fm-scene-thumb')).map((t) => t.style.backgroundImage || '');
  ff.theme.apply('light');
  await sleep(500);
  const thumbsLight = Array.from(document.querySelectorAll('.fm-scene-thumb')).map((t) => t.style.backgroundImage || '');
  ok('面板开着切深色 → 缩略图夜间', thumbsDark.length === 4 && thumbsDark.every((s) => /_night\.webp/.test(s)), thumbsDark.join(' | '));
  ok('面板开着切浅色 → 缩略图白天', thumbsLight.length === 4 && thumbsLight.every((s) => !/_night\.webp/.test(s)), thumbsLight.join(' | '));
  ok('面板开着切浅色 → 背景也回白天', !/_night\.webp/.test(frontSrc()), frontSrc());
  if (bgBtn) bgBtn.click();
  await sleep(200);

  // 3) 空花园（还没种植物）在深色下也要有夜间托盘
  const g = ff.store.get('garden') || {};
  ok('花园数据可读', typeof g === 'object', Object.keys(g).length + ' 个字段');
  const land = document.querySelector('.fm-land');
  ok('夜间托盘已解码', !!land && land.complete && land.naturalWidth > 0, land ? land.naturalWidth + 'px' : '无节点');
  ok('托盘未被隐藏', !!land && getComputedStyle(land).display !== 'none' && getComputedStyle(land).opacity !== '0');

  // 4) 退出后两层 src 清空，避免下次进页面拿旧图闪一下
  ff.theme.apply('dark');
  await sleep(400);
  fm.close();
  await sleep(800); // 收起动画 + 420ms 释放位图之后再看
  const left = layers().map((n) => n.getAttribute('src') || '(空)');
  ok('退出后背景层已清空', left.every((s) => s === '(空)'), left.join(' / '));

  return JSON.stringify({ total: out.length, passed: out.filter((r) => r.startsWith('PASS')).length, failed: fails, rows: out });
})();
