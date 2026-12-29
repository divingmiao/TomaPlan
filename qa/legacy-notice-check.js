(async () => {
  // 1) 老模板「每周 + 指定星期几」的一次性迁移提示；2) 清明同时按节日与节气问候
  const { store, registry } = window.__ff;
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const checks = [];
  const check = (name, ok, info) => checks.push({ name, ok: Boolean(ok), info });

  const pad2 = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());

  // 旧存档：没有 weekGoal，靠 repeat + weekday 决定哪天生成
  const legacy = {
    settings: { ui: {} },
    tasks: [],
    taskTemplates: [
      { id: 'r_old1', title: '周日复盘', tag: '学习', repeat: 'weekly', weekday: 0, enabled: true, createdAt: Date.now() - 86400000 },
      { id: 'r_old2', title: '每天背单词', tag: '学习', repeat: 'daily', weekday: 1, enabled: true, createdAt: Date.now() - 86400000 },
    ],
  };
  store.replace(legacy, 'qa-legacy-reset');
  await sleep(300);

  const tpls = store.get().taskTemplates;
  const old1 = tpls.find(t => t.id === 'r_old1');
  const old2 = tpls.find(t => t.id === 'r_old2');
  check('旧 weekly 模板记住了原周几', old1 && old1.legacyWeekday === 0 && old1.weekGoal === 1, old1 && { legacy: old1.legacyWeekday, goal: old1.weekGoal });
  check('旧 daily 模板不记周几', old2 && old2.legacyWeekday === undefined && old2.weekGoal === 7, old2 && { legacy: old2.legacyWeekday, goal: old2.weekGoal });

  // 进任务页，等 1.2s 的延迟提示
  registry.activate('tasks');
  await sleep(2000);
  const host = document.getElementById('dialog-host');
  const dlgText = (host && host.textContent) || '';
  check('弹出迁移提示', dlgText.includes('重复任务的规则更新了') && dlgText.includes('周日复盘'), dlgText.slice(0, 80));
  check('提示不列每天类模板', !dlgText.includes('每天背单词'), '');

  const btn = host && host.querySelector('.dialog-actions .btn');
  if (btn) btn.click();
  await sleep(300);
  const ui = (store.get().settings.ui) || {};
  const afterTpls = store.get().taskTemplates;
  check('关闭后写入提示标记', ui.tplWeekdayNotice === true, ui.tplWeekdayNotice);
  check('关闭后清掉 legacyWeekday', afterTpls.every(t => t.legacyWeekday === undefined), afterTpls.map(t => t.legacyWeekday));

  // 再进一次任务页：不应再弹
  registry.activate('pomodoro');
  await sleep(300);
  registry.activate('tasks');
  await sleep(1800);
  const dlgText2 = (document.getElementById('dialog-host') || {}).textContent || '';
  check('第二次不再提示', !dlgText2.includes('重复任务的规则更新了'), dlgText2.slice(0, 40));

  // 清明：在 2027 年里找节气，检查问候类型
  const lunar = await import('app://local/core/lunar.js');
  const fest = await import('app://local/core/festival-greet.js');
  const findDay = (year, term) => {
    for (let d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
      const info = lunar.festivalInfo(keyOf(d));
      if (info && info.solarTerm === term) return keyOf(d);
    }
    return '';
  };
  const qmKey = findDay(2027, '清明');
  const lcKey = findDay(2027, '立春');
  const qm = qmKey ? fest.festivalGreeting(qmKey) : null;
  const lc = lcKey ? fest.festivalGreeting(lcKey) : null;
  check('清明有专门问候', qm && qm.key === 'memorial' && qm.title === '清明', qm && { key: qm.key, title: qm.title, kicker: qm.kicker });
  check('清明文案含节气意思', qm && qm.body.includes('清明到了') && qm.body.includes('外套'), qm && qm.body);
  check('其他节气仍走节气问候', lc && lc.key === 'term', lc && { key: lc.key, title: lc.title });
  check('清明当天也能取到节气名', !!qmKey && lunar.festivalInfo(qmKey).solarTerm === '清明', qmKey);

  return { ok: checks.every(c => c.ok), checks };
})()
