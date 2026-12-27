// 日历页保活、时间轴对准现在、统计对准当周、节日问候弹窗的运行时验证。
(async () => {
  const checks = [];
  const add = (name, ok, extra) => checks.push({ name, ok: !!ok, extra: extra === undefined ? '' : String(extra) });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const dk = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const todayStr = () => dk(new Date());

  const { store, registry } = window.__ff;

  // 1) 先停在日历（启动页不一定是它），再切到统计，最后切回日历
  registry.activate('calendar');
  await wait(700);
  const page1 = document.querySelector('.calendar-page');
  registry.activate('stats');
  await wait(600);
  const label = document.querySelector('.stats-period-label');
  const nextBtn = document.querySelector('.stats-period-btn[data-ref="periodNext"]')
    || document.querySelectorAll('.stats-period-btn')[1];
  add('统计打开就停在当前周期（「下一段」不可点）', !!label && !!nextBtn && nextBtn.disabled === true,
    label ? label.textContent.trim() : 'missing');

  registry.activate('calendar');
  await wait(600);
  const page2 = document.querySelector('.calendar-page');
  add('日历切回来复用同一份 DOM（保活）', !!page1 && !!page2 && page1 === page2, page1 === page2 ? 'same' : 'rebuilt');

  // 2) 时间轴打开落在当前时刻附近
  const scroll = document.querySelector('.tl-scroll');
  const line = document.querySelector('.tl-stage .tl-now');
  add('时间轴有「现在」线', !!line, line ? line.textContent.trim() : 'missing');
  if (scroll && line) {
    const top = parseFloat(line.style.top || 'NaN');
    const center = scroll.scrollTop + scroll.clientHeight / 2;
    add('时间轴打开时视口对着当前时刻', Number.isFinite(top) && Math.abs(center - top) <= 140,
      '中线=' + Math.round(center) + 'px 现在线=' + Math.round(top) + 'px scrollTop=' + Math.round(scroll.scrollTop));
  } else {
    add('时间轴打开时视口对着当前时刻', false, '缺少时间轴节点');
  }

  // 3) 待办卡上的闹钟图标放大了（14px 左右，原 10.5px）
  const todoCol = document.querySelector('.tl-todo');
  if (todoCol) {
    const probe = document.createElement('span');
    probe.className = 'tl-todo-alarm';
    todoCol.append(probe);
    const fs = parseFloat(getComputedStyle(probe).fontSize);
    probe.remove();
    add('待办闹钟图标字号 >= 12px', fs >= 12, fs + 'px');
  } else {
    add('待办闹钟图标字号 >= 12px', false, '缺少待办列');
  }

  // 4) 节日 / 节气 / 普通日识别
  const fest = window.__ff.festival;
  const gNewYear = fest.of('2027-01-01');
  add('元旦 → 新年问候', gNewYear && gNewYear.key === 'newyear', gNewYear && gNewYear.title);
  const gXmas = fest.of('2026-12-25');
  add('圣诞节 → 节日问候', gXmas && gXmas.key === 'festival' && gXmas.title === '圣诞节', gXmas && gXmas.title);

  let term = null;
  for (let i = 1; i <= 60 && !term; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const k = dk(d);
    const g = fest.of(k);
    if (g && g.key === 'term') term = { k, title: g.title, body: g.body };
  }
  add('节气日 → 节气提醒', !!term, term ? term.k + ' ' + term.title : '60 天内未找到');

  const gPlain = fest.of('2026-12-27');
  add('普通日子不弹问候', gPlain === null, gPlain && gPlain.title);

  // 5) 弹窗能弹出来、关掉后宿主干净
  if (gXmas) {
    const shown = fest.popup(gXmas);
    await wait(220);
    const dlg = document.querySelector('#dialog-host .festival-greet-dialog');
    add('节日问候弹窗渲染', shown && !!dlg, dlg ? dlg.querySelector('h3').textContent : 'missing');
    const btn = dlg && dlg.querySelector('.dialog-actions button');
    if (btn) btn.click();
    await wait(150);
    const host = document.getElementById('dialog-host');
    add('弹窗关闭后宿主清空', !!host && host.hidden === true && host.childElementCount === 0);
  }

  // 6) 英文模式下弹窗文案要一起翻译（弹窗是运行时插进 DOM 的，最容易漏）
  try {
    store.commit('settings:app', (d) => { d.settings.app.lang = 'en'; });
    window.__ff.bus.emit('settings:app');
    await wait(600);
    if (gXmas) {
      fest.popup(gXmas);
      await wait(500);
      const dlgEn = document.querySelector('#dialog-host .festival-greet-dialog');
      const txt = dlgEn ? dlgEn.textContent.replace(/\s+/g, ' ').trim() : '';
      add('英文模式下问候弹窗没有中文残留', !!dlgEn && !/[\u4e00-\u9fa5]/.test(txt), txt.slice(0, 70));
      const btnEn = dlgEn && dlgEn.querySelector('.dialog-actions button');
      if (btnEn) btnEn.click();
      await wait(150);
    }
  } finally {
    store.commit('settings:app', (d) => { d.settings.app.lang = 'zh'; });
    window.__ff.bus.emit('settings:app');
    await wait(450);
  }

  const fails = checks.filter((c) => !c.ok);
  return {
    checks,
    ok: fails.length === 0,
    fails: fails.map((c) => c.name + '（' + c.extra + '）'),
    detail: checks.length + ' 项，失败 ' + fails.length + '：' + checks.map((c) => (c.ok ? '√' : '×') + c.name).join(' | '),
  };
})()
