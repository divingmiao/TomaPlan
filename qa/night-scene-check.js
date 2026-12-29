// 夜间专注背景：素材随主题切换的专项检查
// 覆盖：深色进专注 / 开着专注切浅色 / 关着切深色再进 / 背景面板缩略图 / 夜间托盘 / 四套背景齐全
(async () => {
  const out = [];
  const fails = [];
  const ok = (name, cond, extra) => {
    out.push({ name, pass: !!cond, extra });
    if (!cond) fails.push(name + (extra ? ' · ' + extra : ''));
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const wait = async (fn, ms = 6000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(120); }
    return false;
  };
  const ff = window.__ff;
  const html = document.documentElement;
  const fm = ff.focusMode;

  const sceneImg = () => {
    const list = Array.from(document.querySelectorAll('.fm-scenes > .fm-scene'));
    if (!list.length) return null;
    const on = list.filter((n) => n.classList.contains('is-on'));
    return on.length ? on[0] : list[0];
  };
  const allScenes = () => Array.from(document.querySelectorAll('.fm-scenes > .fm-scene'))
    .map((n) => (n.getAttribute('src') || '(空)') + (n.classList.contains('is-on') ? ' [on]' : ''));
  const frontSrc = () => { const n = sceneImg(); return n ? n.getAttribute('src') : ''; };
  const landSrc = () => { const n = document.querySelector('.fm-land'); return n ? n.getAttribute('src') : ''; };
  const waitImg = () => wait(() => { const n = sceneImg(); return n && n.complete && n.naturalWidth > 0; }, 8000);

  // 1) 四套背景都备了夜间素材，且文件真的存在（用 Image 探一次）
  const keys = ['meadow', 'pond', 'underwater', 'snow'];
  for (const k of keys) {
    const hit = await new Promise((resolve) => {
      const probe = new Image();
      probe.onload = () => resolve(probe.naturalWidth > 0);
      probe.onerror = () => resolve(false);
      probe.src = 'assets/focus/scene_' + k + '_night.webp';
    });
    ok('夜间背景可加载 · ' + k, hit);
    const landHit = await new Promise((resolve) => {
      const probe = new Image();
      probe.onload = () => resolve(probe.naturalWidth > 0);
      probe.onerror = () => resolve(false);
      probe.src = 'assets/focus/land_' + k + '_night.webp';
    });
    ok('夜间托盘可加载 · ' + k, landHit);
  }

  // 2) 深色主题进专注 → 夜间素材
  ff.theme.apply('dark');
  ok('主题切到深色', html.dataset.theme === 'dark', html.dataset.theme);
  fm.open();
  await sleep(600);
  await waitImg();
  ok('深色 · 背景走夜间素材', /_night\.webp$/.test(frontSrc()), frontSrc());
  ok('深色 · 托盘走夜间素材', /_night\.webp$/.test(landSrc()), landSrc());

  // 3) 开着专注切回浅色 → 立刻回白天素材
  ff.theme.apply('light');
  await sleep(400);
  await waitImg();
  ok('浅色 · 背景回白天素材', !/_night\.webp$/.test(frontSrc()), frontSrc());
  ok('浅色 · 托盘回白天素材', !/_night\.webp$/.test(landSrc()), landSrc());

  // 4) 开着专注切回深色 → 又回夜间素材
  ff.theme.apply('dark');
  await sleep(400);
  await waitImg();
  ok('切回深色 · 背景再回夜间素材', /_night\.webp$/.test(frontSrc()), frontSrc());

  // 5) 背景面板缩略图跟随主题
  const bgBtn = document.querySelector('.fm-bg');
  if (bgBtn) bgBtn.click();
  await sleep(300);
  const thumbs = Array.from(document.querySelectorAll('.fm-scene-thumb')).map((t) => t.style.backgroundImage || '');
  ok('面板打开', document.querySelector('.fm-scene-picker') && !document.querySelector('.fm-scene-picker').hidden);
  ok('缩略图数量 = 4', thumbs.length === 4, String(thumbs.length));
  ok('深色下缩略图都是夜间版', thumbs.length > 0 && thumbs.every((s) => /_night\.webp/.test(s)), thumbs.join(' | '));
  if (bgBtn) bgBtn.click();
  await sleep(200);

  // 6) 逐场景在深色下切换：每个都应是夜间版，且立绘托盘跟着换
  const order = ['pond', 'underwater', 'snow', 'meadow'];
  for (const k of order) {
    const btn = document.querySelector('.fm-scene-opt[data-scene="' + k + '"]');
    if (!btn) { ok('找到背景按钮 · ' + k, false); continue; }
    btn.click();
    await sleep(1400);
    await waitImg();
    ok('深色切换 · ' + k + ' 背景是夜间版', frontSrc().includes('scene_' + k + '_night'), frontSrc() + ' ‖ 两层：' + allScenes().join(' / '));
    ok('深色切换 · ' + k + ' 托盘是夜间版', landSrc().includes('land_' + k + '_night'), landSrc());
  }

  // 7) 关掉专注、切浅色、再进 → 白天素材（关着切主题不会残留）
  fm.close();
  await sleep(300);
  ff.theme.apply('light');
  await sleep(300);
  fm.open();
  await sleep(600);
  await waitImg();
  ok('关着切浅色再进 · 白天素材', !/_night\.webp/.test(frontSrc()) && !/_night\.webp/.test(landSrc()),
    frontSrc() + ' / ' + landSrc());

  // 8) 场景偏好写在 localStorage，重进保持
  const saved = localStorage.getItem('yantu.focus.scene');
  ok('场景偏好已持久化', typeof saved === 'string' && saved.length > 0, String(saved));

  fm.close();
  await sleep(200);

  return JSON.stringify({
    total: out.length,
    passed: out.filter((r) => r.pass).length,
    failed: fails,
    rows: out.map((r) => (r.pass ? 'PASS ' : 'FAIL ') + r.name + (r.extra ? ' → ' + r.extra : '')),
  });
})();
