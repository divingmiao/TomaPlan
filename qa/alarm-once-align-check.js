// 待办闹钟「一天只响一次」+ 时间轴「每次打开对准此刻」的运行时验证。
// 1) 造一条 1 分钟前到点、带闹钟的待办，等一轮 20s 检查，事件应只来 1 次，且 localStorage 记下 fired。
// 2) 时间轴：首次进入、切走再切回，现在线都要落在视口里。
(async () => {
  const ff = window.__ff;
  const reg = ff.registry;
  const checks = [];
  const add = (name, ok, extra) => checks.push({ name, ok: !!ok, extra: extra == null ? '' : String(extra) });
  const pad2 = (n) => String(n).padStart(2, '0');
  const now = new Date();
  const dayKey = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate());
  const nowMin = now.getHours() * 60 + now.getMinutes();

  // ---------- 1. 闹钟只响一次 ----------
  const todoId = 'qa-alarm-' + Date.now();
  const alarmAt = Math.max(0, nowMin - 1);
  let alarms = [];
  const onAlarm = (e) => { alarms.push((e && e.items) ? e.items.length : 0); };
  try { ff.bus.on('todo:alarm', onAlarm); } catch (e) { /* 忽略 */ }

  ff.store.commit('qa:alarm', (d) => {
    if (!d.timelineTodos) d.timelineTodos = {};
    if (!Array.isArray(d.timelineTodos[dayKey])) d.timelineTodos[dayKey] = [];
    d.timelineTodos[dayKey].push({
      id: todoId,
      text: 'QA 闹钟测试',
      start: Math.max(0, alarmAt - 10),
      end: Math.min(1439, alarmAt + 20),
      alarmAt,
      alarmOn: true,
      done: false,
    });
  });

  // 等一轮检查（20s）+ 余量
  await new Promise(r => setTimeout(r, 24000));

  const firedRaw = localStorage.getItem('ff:todo-alarm:fired');
  let firedKeys = [];
  try { firedKeys = Object.keys(JSON.parse(firedRaw || '{}')); } catch (e) { firedKeys = []; }
  const myKey = dayKey + ':' + todoId + ':' + alarmAt;

  add('待办闹钟只响一次（一轮检查只来一条事件）', alarms.length === 1, 'events=' + alarms.length);
  add('响过的闹钟写进了 fired 记录（带日期，重启也不会再响）', firedKeys.includes(myKey), firedKeys.filter(k => k.includes(todoId)).join(',') || 'none');

  // 再等一轮，确认不再响
  await new Promise(r => setTimeout(r, 22000));
  add('第二轮检查不再响同一闹钟', alarms.length === 1, 'events=' + alarms.length);

  // 收尾：删掉测试待办与 fired 记录
  try {
    ff.store.commit('qa:alarm:clean', (d) => {
      const list = (d.timelineTodos || {})[dayKey] || [];
      d.timelineTodos[dayKey] = list.filter(t => t.id !== todoId);
    });
  } catch (e) { /* 忽略 */ }
  try {
    const obj = JSON.parse(localStorage.getItem('ff:todo-alarm:fired') || '{}');
    for (const k of Object.keys(obj)) if (k.includes(todoId)) delete obj[k];
    localStorage.setItem('ff:todo-alarm:fired', JSON.stringify(obj));
  } catch (e) { /* 忽略 */ }
  try { ff.bus.off('todo:alarm', onAlarm); } catch (e) { /* 忽略 */ }

  // ---------- 2. 时间轴对准此刻 ----------
  const readTimeline = () => {
    const sc = document.querySelector('.tl-scroll');
    const line = document.querySelector('.tl-now');
    if (!sc || !line) return null;
    const off = line.getBoundingClientRect().top - sc.getBoundingClientRect().top;
    return { top: Math.round(sc.scrollTop), ch: sc.clientHeight, off: Math.round(off) };
  };

  reg.activate('calendar');
  await new Promise(r => setTimeout(r, 1000));
  const first = readTimeline();
  add('打开日历：现在线在时间轴视口里', !!first && first.off >= 0 && first.off <= first.ch, first ? ('off=' + first.off + '/' + first.ch) : 'no-timeline');

  reg.activate('focus');
  await new Promise(r => setTimeout(r, 300));
  reg.activate('calendar');
  await new Promise(r => setTimeout(r, 900));
  const back = readTimeline();
  add('切走再切回：现在线仍在视口里', !!back && back.off >= 0 && back.off <= back.ch, back ? ('off=' + back.off + '/' + back.ch) : 'no-timeline');

  // 被手动滚开后，从后台恢复应拉回此刻
  const sc = document.querySelector('.tl-scroll');
  if (sc) sc.scrollTop = 0;
  await new Promise(r => setTimeout(r, 120));
  document.dispatchEvent(new Event('visibilitychange'));
  await new Promise(r => setTimeout(r, 500));
  const revived = readTimeline();
  add('从后台恢复：现在线被拉回视口', !!revived && revived.off >= 0 && revived.off <= revived.ch, revived ? ('off=' + revived.off + '/' + revived.ch) : 'no-timeline');

  const fails = checks.filter(c => !c.ok);
  console.log('EVAL_RESULT ' + JSON.stringify({ ok: fails.length === 0, checks }));
})();
