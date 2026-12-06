/* 统计页合并阶段回顾：一个导航页、两个视图；回顾里不再重复数据图表。 */
(async () => {
  const { store, registry } = window.__ff;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 12000) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      const v = fn();
      if (v) return v;
      await sleep(120);
    }
    return null;
  };
  const out = { ok: false, checks: [], errors: [] };
  const check = (name, pass, detail) => {
    out.checks.push({ name, pass: !!pass, detail });
    if (!pass) out.errors.push({ name, detail });
  };
  try {
    await waitFor(() => registry.activeId, 15000);
    await sleep(1400);
    const base = JSON.parse(JSON.stringify(store.get()));
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0).getTime();
    store.replace({
      ...base,
      sessions: [{ start, end: start + 50 * 60000, min: 50, kind: 'focus', taskId: null, taskTitle: '整理方案', taskTag: '工作' }],
      notes: [{ id: 'qa-note-1', text: '今天把方案骨架搭完。', date: new Date().toISOString().slice(0, 10), createdAt: Date.now(), updatedAt: Date.now() }],
      settings: { ...base.settings, ui: { ...base.settings.ui, statsView: 'data' } },
    }, 'qa-stats-merge-seed');
    registry.activate('pomodoro');
    await sleep(500);
    registry.activate('stats');
    await waitFor(() => document.querySelector('.stats-page'), 8000);
    await sleep(900);

    const tabs = [...document.querySelectorAll('.stats-view-tabs button')];
    out.tabs = tabs.map(b => b.textContent.trim());
    check('two stats views', tabs.length === 2 && out.tabs.join(',') === '数据统计,阶段回顾', out.tabs.join(','));
    check('data view default', tabs[0]?.classList.contains('is-active'));
    check('nav has no weekly', !document.querySelector('.nav-item[data-id="weekly"], [data-nav="weekly"]'));
    check('data pane visible', !document.querySelector('[data-ref="dataPane"]').hidden);
    check('review pane hidden', document.querySelector('[data-ref="reviewPane"]').hidden);

    tabs[1].click();
    const weekly = await waitFor(() => document.querySelector('.weekly-page.is-embedded'), 8000);
    await sleep(700);
    check('review pane mounted', !!weekly);
    check('review pane visible', !document.querySelector('[data-ref="reviewPane"]').hidden && document.querySelector('[data-ref="dataPane"]').hidden);
    check('review tab active', tabs[1].classList.contains('is-active'));
    check('range select present', !!weekly?.querySelector('[data-ref="range"]'));
    check('share button present', !!weekly?.querySelector('[data-act="share"]'));
    check('overview cards present', weekly?.querySelectorAll('.wk-metric').length >= 4, weekly?.querySelectorAll('.wk-metric').length);
    check('overview card visible', getComputedStyle(weekly.querySelector('.wk-hero')).display !== 'none');
    check('plants card visible', !!weekly?.querySelector('.wk-plants') && getComputedStyle(weekly.querySelector('.wk-plants')).display !== 'none');
    check('diary card visible', !!weekly?.querySelector('.wk-diary') && getComputedStyle(weekly.querySelector('.wk-diary')).display !== 'none');
    check('duplicate chart hidden', getComputedStyle(weekly.querySelector('.wk-chart')).display === 'none');
    check('duplicate tasks hidden', getComputedStyle(weekly.querySelector('.wk-tasks')).display === 'none');
    check('duplicate tags hidden', getComputedStyle(weekly.querySelector('.wk-tags-card')).display === 'none');
    check('no weekly h1', !weekly.querySelector('h1'));

    tabs[0].click();
    await sleep(350);
    check('back to data', !document.querySelector('[data-ref="dataPane"]').hidden && document.querySelector('[data-ref="reviewPane"]').hidden);

    out.ok = out.errors.length === 0;
    store.replace(base, 'qa-stats-merge-restore');
  } catch (e) {
    out.errors.push(String(e && e.stack || e));
    out.ok = false;
  }
  return out;
})()
