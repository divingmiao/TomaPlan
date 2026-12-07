/* 统计页专项：热力图连续渐变 / 渐变图例 / 日历仍保留五档语义。 */
(async () => {
  const { store, registry } = window.__ff;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 15000) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      const v = fn();
      if (v) return v;
      await sleep(120);
    }
    return null;
  };
  const out = { ok: false, cases: [], errors: [] };
  try {
    await waitFor(() => registry.activeId, 15000);
    await sleep(1600);
    registry.setEnabled('stats', true);
    registry.activate('stats');
    const page = await waitFor(() => document.querySelector('.stats-page'), 8000);
    if (!page) throw new Error('统计页没有挂载（.stats-page 不存在）');
    await sleep(900);

    const legend = page.querySelector('.heat-legend');
    const bar = legend.querySelector('.heat-legend-bar');
    out.legendBar = Boolean(bar);
    out.legendChips = legend.querySelectorAll('.heat-cell').length;
    out.legendText = (legend.textContent || '').replace(/\s+/g, '');
    out.legendGradient = bar ? getComputedStyle(bar).backgroundImage : '';
    out.legendOk = out.legendBar && out.legendChips === 0
      && /^少多/.test(out.legendText)
      && /linear-gradient/.test(out.legendGradient);

    const base = JSON.parse(JSON.stringify(store.get()));
    const now = new Date();
    const cases = [
      { min: 0, lv: 0 },
      { min: 1, lv: 1 },
      { min: 60, lv: 1 },
      { min: 119, lv: 1 },
      { min: 120, lv: 2 },
      { min: 180, lv: 3 },
      { min: 240, lv: 4 },
      { min: 300, lv: 4 },
      { min: 359, lv: 4 },
      { min: 360, lv: 5 },
      { min: 720, lv: 5 },
    ];
    const start0 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0).getTime();
    for (const c of cases) {
      const d = JSON.parse(JSON.stringify(base));
      d.sessions = c.min
        ? [{ id: 'qa-r59', start: start0, end: start0 + c.min * 60000, min: c.min, kind: 'focus', taskId: null, taskTitle: '', taskTag: '' }]
        : [];
      store.replace(d, 'qa-r59-heat-' + c.min);
      await sleep(120);
      registry.activate('stats');
      await sleep(240);
      const heatCell = document.querySelector('.heat-grid .heat-cell.is-today');
      const heatClass = heatCell ? heatCell.className : '';
      const bg = heatCell ? getComputedStyle(heatCell).backgroundColor : '';
      registry.activate('calendar');
      await waitFor(() => document.querySelector('.cal-grid'), 8000);
      await sleep(220);
      const calCell = document.querySelector('.cal-cell.is-today');
      const calLv = Number((calCell.className.match(/\blv(\d+)\b/) || [])[1]);
      out.cases.push({ min: c.min, heatClass, bg, calLv, calExpect: c.lv });
    }

    const bgColors = out.cases.map(x => x.bg);
    out.noHeatClasses = out.cases.every(x => !/\blv\d+\b/.test(x.heatClass));
    out.calendarOk = out.cases.every(x => x.calLv === x.calExpect);
    out.distinctColors = new Set(bgColors).size >= 8;
    out.zeroOk = bgColors[0] === 'rgb(238, 243, 236)';
    out.lowOk = bgColors[1] === 'rgb(216, 238, 216)';
    out.highOk = bgColors[bgColors.length - 1] === 'rgb(31, 85, 52)';
    out.casesOk = out.noHeatClasses && out.calendarOk && out.distinctColors && out.zeroOk && out.lowOk && out.highOk;
    out.ok = out.legendOk && out.casesOk;
    out.checks = [
      { name: '图例是一条连续渐变条', pass: out.legendOk, detail: out.legendText + ' / ' + out.legendGradient },
      { name: '热力格不再用 lv 固定档位', pass: out.noHeatClasses, detail: JSON.stringify(out.cases.map(x => [x.min, x.heatClass])) },
      { name: '日历仍是五档', pass: out.calendarOk, detail: JSON.stringify(out.cases.map(x => [x.min, x.calLv])) },
      { name: '11 个时长产生至少 8 种颜色（多于五档）', pass: out.distinctColors, detail: new Set(bgColors).size + ' colors' },
      { name: '0 分钟中性底 / 1 分钟首档绿 / 6h+ 最深绿', pass: out.zeroOk && out.lowOk && out.highOk, detail: JSON.stringify([bgColors[0], bgColors[1], bgColors[bgColors.length - 1]]) },
    ];
    store.replace(base, 'qa-r59-heat-restore');
    await sleep(180);
  } catch (e) {
    out.errors.push(String(e && e.stack || e));
  }
  return out;
})()
