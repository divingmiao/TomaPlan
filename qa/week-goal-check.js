(async () => {
  // 重复任务「每周 N 天」：达标后不再生成、改目标能重新生成、超额天数是金色圈。
  const { store, registry, theme } = window.__ff;
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const checks = [];
  const check = (name, ok, info) => checks.push({ name, ok: Boolean(ok), info });

  store.replace({}, 'qa-week-goal-reset');
  await sleep(300);
  const model = await import('app://local/core/model.js');
  const tpl = await import('app://local/core/task-templates.js');

  const pad2 = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const weekStart = tpl.weekStartKey();
  const startDate = new Date(weekStart + 'T00:00:00');
  const todayKey = (() => { const d = new Date(); return keyOf(d); })();

  // 模板 A：每周 1 天，本周一已经做完 1 天 → 已达标，不该再生成
  const tplA = model.makeTemplate({ title: '每周跑一次步', tag: '生活', weekGoal: 1 });
  store.commit('qa-week-add', (d) => {
    d.taskTemplates = [tplA];
    d.tasks = [model.makeTask({
      title: '每周跑一次步', tag: '生活', templateId: tplA.id,
      templateDate: weekStart, planDate: weekStart,
    })];
    d.tasks[0].done = true;
    d.tasks[0].doneAt = startDate.getTime() + 20 * 3600000;
  });
  const spawnMet = tpl.spawnDueTemplates(store);
  check('达标后不再生成', spawnMet === 0 && !store.get().tasks.some(t => t.templateId === tplA.id && t.templateDate === todayKey), spawnMet);

  // 把目标改成 2 → 本周还差 1 天，应该补生成今天这条
  store.commit('qa-week-goal-2', (d) => { d.taskTemplates[0].weekGoal = 2; d.taskTemplates[0].lastSpawnKey = ''; });
  const spawnNeed = tpl.spawnDueTemplates(store);
  const todayTask = store.get().tasks.find(t => t.templateId === tplA.id && t.templateDate === todayKey);
  check('未达标会补今天', spawnNeed === 1 && !!todayTask, { spawnNeed, has: !!todayTask });

  // 勾完今天这条 → 本周 2 天，刚好达标，再生成应为 0
  store.commit('qa-week-finish', (d) => {
    const t = d.tasks.find(x => x.templateId === tplA.id && x.templateDate === todayKey);
    if (t) t.done = true;
  });
  const spawnFull = tpl.spawnDueTemplates(store);
  check('刚好达标不再生成', spawnFull === 0, spawnFull);

  // 目标回退到 1：本周完成 2 天 > 目标 1 天 → 超额 1 天
  store.commit('qa-week-goal-1', (d) => { d.taskTemplates[0].weekGoal = 1; d.taskTemplates[0].lastSpawnKey = ''; });
  const data = store.get();
  const doneDays = tpl.weekDoneDays(data, tplA.id);
  const goal = tpl.weekGoalOf(data.taskTemplates[0]);
  const spawnOver = tpl.spawnDueTemplates(store);
  check('超额不重复生成', spawnOver === 0 && doneDays === 2 && goal === 1, { spawnOver, doneDays, goal });

  // UI：模板行应是 1 个绿勾 + 1 个金色勾，计数 2/1
  if (!data.settings.ui) data.settings.ui = {};
  store.commit('qa-week-ui', (d) => { d.settings.ui.taskFilter = 'all'; d.settings.ui.taskTag = '全部'; });
  theme.apply('dark');
  registry.activate('tasks');
  await sleep(700);
  const dots = Array.from(document.querySelectorAll('.template-dot'));
  const doneDots = dots.filter(d => d.classList.contains('is-done'));
  const extraDots = dots.filter(d => d.classList.contains('is-extra'));
  const countText = (document.querySelector('.template-week-count') || {}).textContent || '';
  check('UI 1 绿 + 1 金', doneDots.length === 1 && extraDots.length === 1, { dots: dots.length, done: doneDots.length, extra: extraDots.length, countText });
  check('计数 2/1', countText === '2/1', countText);

  // 点一下今天已存在的完成任务不重复补生成（仍是 2 条）
  const before = store.get().tasks.filter(t => t.templateId === tplA.id).length;
  const checkBtn = document.querySelector('.template-check');
  if (checkBtn) checkBtn.click();
  await sleep(300);
  const after = store.get().tasks.filter(t => t.templateId === tplA.id).length;
  check('撤销完成不多生成', after === before, { before, after });

  return { ok: checks.every(c => c.ok), checks };
})()
