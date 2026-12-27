/* 待办闹钟 UI 接线：卡片 ⏰ 标记、时间轴上方闹钟条、点开小窗改时间、取消 */
(async () => {
  const fails = [];
  const ok = (name, cond, extra) => { if (!cond) fails.push(name + (extra ? ' :: ' + extra : '')); };
  const { store, registry, bus } = window.__ff;
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const d = new Date();
  const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const base = store.get();
  store.replace({
    ...base,
    timelineTodos: {
      ...(base.timelineTodos || {}),
      [key]: [
        { id: 'ta1', text: '整理实验数据', start: 9 * 60, end: 10 * 60 + 30, done: false, color: 'violet', alarmAt: 9 * 60 + 15, alarmOn: true },
        { id: 'ta2', text: '和导师对进度', start: 14 * 60, end: 15 * 60, done: false, color: 'sky', alarmAt: 14 * 60, alarmOn: true },
        { id: 'ta3', text: '写周报', start: 16 * 60, end: 17 * 60, done: false, color: 'mint' },
        { id: 'ta4', text: '复习热力学', start: 20 * 60, end: 21 * 60, done: true, color: 'amber', alarmAt: 20 * 60, alarmOn: true },
      ],
    },
  }, 'qa-todo-alarm-ui');
  await sleep(700);
  registry.activate('calendar');
  await sleep(1500);

  const cards = [...document.querySelectorAll('.tl-todo-block')];
  ok('四张待办卡都在', cards.length === 4, String(cards.length));

  const marks = [...document.querySelectorAll('.tl-todo-block .tl-todo-alarm')];
  ok('每张卡都有 ⏰ 位', marks.length === 4, String(marks.length));
  const on = marks.filter(m => m.classList.contains('is-on'));
  ok('设了闹铃的是 3 张', on.length === 3, String(on.length));
  ok('标记带时刻', on.every(m => /^⏰ \d{2}:\d{2}$/.test(m.textContent.trim())),
    on.map(m => m.textContent.trim()).join(' | '));
  ok('没设闹铃的只显示铃铛', marks.some(m => !m.classList.contains('is-on') && m.textContent.trim() === '⏰'));
  ok('标记是可见的（有底色）', on.every(m => getComputedStyle(m).backgroundColor !== 'rgba(0, 0, 0, 0)'),
    getComputedStyle(on[0]).backgroundColor);
  ok('标记宽度容得下时刻', on.every(m => m.getBoundingClientRect().width >= 34),
    on.map(m => Math.round(m.getBoundingClientRect().width)).join(','));
  ok('标题给 ⏰ 留了位置', cards.filter(c => c.classList.contains('has-alarm')).length === 3);

  const bar = document.querySelector('.tl-alarm-bar');
  ok('闹钟条可见', bar && !bar.hidden);
  const chips = [...bar.querySelectorAll('.tl-alarm-chip')];
  ok('三个闹铃 chip', chips.length === 3, String(chips.length));
  ok('chip 按时间升序', chips.map(c => c.firstChild.textContent).join(',') === '09:15,14:00,20:00',
    chips.map(c => c.firstChild.textContent).join(','));
  ok('已完成的 chip 有标记', chips.filter(c => c.classList.contains('is-done')).length === 1);

  // 点 chip 打开小窗，确认默认值是该条闹铃时刻
  chips[0].click();
  await sleep(400);
  const dlg = document.getElementById('dialog-host');
  const input = document.querySelector('#dialog-host input');
  ok('点 chip 弹出输入小窗', !!input, dlg ? dlg.className : 'no-dialog');
  ok('默认填的就是这条的闹铃时刻', !!input && input.value.trim() === '09:15', input ? input.value : '');
  if (input) {
    input.value = '07:40';
    const okBtn = [...document.querySelectorAll('#dialog-host button')]
      .find(b => /保存|确定|Save|OK/i.test(b.textContent));
    if (okBtn) okBtn.click();
  }
  await sleep(600);
  const after = store.get().timelineTodos[key].find(t => t.id === 'ta1');
  ok('改时间写回了数据', after && after.alarmAt === 7 * 60 + 40, after ? String(after.alarmAt) : 'missing');
  const chipNow = [...document.querySelectorAll('.tl-alarm-chip')].map(c => c.firstChild.textContent).join(',');
  ok('闹钟条跟着刷新', chipNow === '07:40,14:00,20:00', chipNow);

  // 英文模式：闹钟条与 ⏰ 的提示语不能留中文（这些是属性文案，页级扫描扫不到）
  try {
    store.commit('settings:app', (s) => { s.settings.app.lang = 'en'; });
    bus.emit('settings:app');
    await sleep(900);
    const CJK = /[\u4e00-\u9fa5]/;
    const bar2 = document.querySelector('.tl-alarm-bar');
    const title2 = bar2 ? (bar2.querySelector('.tl-alarm-title') || {}).textContent || '' : '';
    const hint2 = bar2 ? (bar2.querySelector('.tl-alarm-hint') || {}).textContent || '' : '';
    ok('英文下闹钟条标题已翻译', !!title2 && !CJK.test(title2) && /alarm/i.test(title2), title2);
    ok('英文下闹钟条提示已翻译', !!hint2 && !CJK.test(hint2), hint2);
    const marks2 = [...document.querySelectorAll('.tl-todo-block .tl-todo-alarm')];
    ok('英文下 ⏰ 悬浮提示已翻译', marks2.length === 4 && marks2.every(m => !CJK.test(m.title || '')),
      marks2.map(m => m.title).join(' | '));
    ok('英文下 ⏰ 无障碍名已翻译', marks2.every(m => !CJK.test(m.getAttribute('aria-label') || '')),
      marks2.map(m => m.getAttribute('aria-label')).join(' | '));
    const chip2 = document.querySelector('.tl-alarm-chip');
    ok('英文下 chip 提示已翻译', !!chip2 && !CJK.test(chip2.title || ''), chip2 ? chip2.title : '');
  } finally {
    store.commit('settings:app', (s) => { s.settings.app.lang = 'zh'; });
    bus.emit('settings:app');
    await sleep(400);
  }

  return { ok: fails.length === 0, fails };
})()
