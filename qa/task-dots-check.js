(async () => {
  // 重复任务「每周 N 天」圈组：圈数 = 每周目标，做完的圈打勾，超出目标的多余天数是金色勾。
  // 用本周已过的天数造数据，周一到周日都能跑；金色样式另外用克隆节点验证。
  const { store, registry, theme } = window.__ff;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const seed = JSON.parse(JSON.stringify(store.get()));
  const pad2 = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());

  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const start = new Date(now);
  const dow = start.getDay() || 7;
  start.setDate(start.getDate() - (dow - 1));
  const elapsed = Math.round((now - start) / 86400000) + 1; // 本周已过天数（含今天）
  const k = Math.min(5, elapsed);
  const goal = 3;

  seed.taskTemplates = [{
    id: 'qa_week_tpl', title: '每周读三次文献', tag: '学习', estPomodoros: 1,
    repeat: 'weekly', weekday: 0, weekGoal: goal, enabled: true,
    createdAt: Date.now() - 30 * 86400000, lastSpawnKey: '', skipKey: '',
  }];
  seed.tasks = [];
  for (let i = 0; i < k; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const key = keyOf(d);
    seed.tasks.push({
      id: 'qa_week_' + i, title: '每周读三次文献 ' + key, tag: '学习', estPomodoros: 1,
      done: true, doneAt: d.getTime() + 20 * 3600000, createdAt: d.getTime(),
      note: '', planDate: key, templateId: 'qa_week_tpl', templateDate: key,
    });
  }
  if (!seed.settings.ui) seed.settings.ui = {};
  seed.settings.ui.taskFilter = 'doing';
  seed.settings.ui.taskTag = '全部';
  store.replace(seed, 'qa-week-dots');
  theme.apply('dark');
  registry.activate('tasks');
  await sleep(700);

  const dots = Array.from(document.querySelectorAll('.template-dot'));
  const doneDots = dots.filter(d => d.classList.contains('is-done'));
  const extraDots = dots.filter(d => d.classList.contains('is-extra'));
  const expectedDots = Math.max(goal, k);
  const expectedDone = Math.min(goal, k);
  const expectedExtra = Math.max(0, k - goal);

  // 金色样式验证：直接给一个圈加 is-extra，读真实计算样式（不依赖数据里有没有超额）
  let goldBg = '';
  let probeInfo = {};
  if (dots[0]) {
    const probe = dots[0].cloneNode();
    probe.className = 'template-dot is-extra';
    dots[0].parentNode.append(probe);
    const s = getComputedStyle(probe);
    goldBg = s.backgroundColor + '|' + s.backgroundImage + '|' + s.borderTopColor;
    probeInfo = {
      cls: probe.className,
      w: s.width,
      shadow: s.boxShadow,
      doneBg: doneDots[0] ? getComputedStyle(doneDots[0]).backgroundColor : '',
    };
    probe.remove();
  }
  const goldOk = /rgb\(\s*2\d\d,\s*1\d\d,\s*\d+\s*\)/.test(goldBg) || /194,\s*151,\s*31/.test(goldBg);

  // 浅色主题下同一个金色规则也要在：切过去再量一次
  theme.apply('light');
  await sleep(120);
  let goldLight = '';
  if (dots[0] && dots[0].isConnected) {
    const probe = dots[0].cloneNode();
    probe.className = 'template-dot is-extra';
    dots[0].parentNode.append(probe);
    const s = getComputedStyle(probe);
    goldLight = s.backgroundImage + '|' + s.borderTopColor;
    probe.remove();
  } else {
    const probe = document.createElement('span');
    probe.className = 'template-dot is-extra';
    document.body.append(probe);
    const s = getComputedStyle(probe);
    goldLight = s.backgroundImage + '|' + s.borderTopColor;
    probe.remove();
  }
  theme.apply('dark');
  await sleep(80);
  const goldLightOk = /linear-gradient/.test(goldLight) && /201,\s*151,\s*31/.test(goldLight);

  const countText = (document.querySelector('.template-week-count') || {}).textContent || '';
  const rowMeta = (document.querySelector('.template-meta') || {}).textContent || '';

  return {
    ok: dots.length === expectedDots
      && doneDots.length === expectedDone
      && extraDots.length === expectedExtra
      && goldOk
      && goldLightOk
      && countText === k + '/' + goal
      && /每周 3 天/.test(rowMeta),
    elapsed, k, goal,
    dots: dots.length, done: doneDots.length, extra: extraDots.length,
    expected: { dots: expectedDots, done: expectedDone, extra: expectedExtra },
    goldBg, goldOk, goldLight, goldLightOk, probeInfo, countText, rowMeta,
    theme: document.documentElement.dataset.theme,
  };
})()
