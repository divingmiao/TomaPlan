// 待办闹钟：给时间轴上某一条待办设一个「几点几分」的闹铃。
// 和等待闹钟（tools.waits）不同，这里不自己计时，只看那一天的待办时间是否已经过了设定点；
// 到点只响铃 + 发系统通知，不写 sessions，也不影响专注统计与小森林。
import { dateKey, keyToTime, pad2 } from './time.js';
import { startAlarmLoop, stopAlarmLoop } from './sound.js';

const FIRED_KEY = 'ff:todo-alarm:fired';
// 迟到的容忍窗口：应用刚好卡一下 / 唤醒晚了几秒，仍然要响；超过就当作错过了
const LATE_MS = 5 * 60 * 1000;
const RING_MS = 10 * 60 * 1000;
const RING_INTERVAL_MS = 3400;

// 响铃中的实例句柄：界面上点「关闭闹铃」时不需要再绕一层事件
let ringStop = null;

function readFired() {
  try {
    const raw = localStorage.getItem(FIRED_KEY);
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === 'object' ? obj : {};
  } catch (e) { return {}; }
}

function writeFired(obj) {
  try {
    const keys = Object.keys(obj);
    if (keys.length > 200) for (const k of keys.slice(0, keys.length - 200)) delete obj[k];
    localStorage.setItem(FIRED_KEY, JSON.stringify(obj));
  } catch (e) { /* 忽略 */ }
}

/** 分钟 → 09:05 */
export function fmtAlarmClock(min) {
  const v = Math.max(0, Math.min(1439, Math.round(Number(min) || 0)));
  return pad2(Math.floor(v / 60)) + ':' + pad2(v % 60);
}

/** 这条待办今天的闹铃时刻（ms），没设或已关返回 0 */
export function todoAlarmTimeOf(todo, dayKey = dateKey()) {
  if (!todo || todo.alarmOn === false) return 0;
  const at = Number(todo.alarmAt);
  if (!Number.isFinite(at) || at < 0 || at > 1439) return 0;
  const base = keyToTime(dayKey);
  if (!Number.isFinite(base)) return 0;
  return base + Math.round(at) * 60000;
}

/** 今天设置了闹钟、还没完成的待办，按时间升序 */
export function todayTodoAlarms(data, dayKey = dateKey()) {
  const list = ((data && data.timelineTodos) || {})[dayKey] || [];
  return list
    .filter(t => t && t.text && todoAlarmTimeOf(t, dayKey) > 0)
    .map(t => ({
      id: t.id,
      text: String(t.text || ''),
      at: Math.round(Number(t.alarmAt)),
      clock: fmtAlarmClock(t.alarmAt),
      done: !!t.done,
      due: todoAlarmTimeOf(t, dayKey),
    }))
    .sort((a, b) => a.at - b.at);
}

export function startTodoAlarms({ store, notifier, bus }) {
  const fired = readFired();
  let ringing = false;
  let ringTimer = 0;
  function stopRing(manual = true) {
    if (ringTimer) { try { clearTimeout(ringTimer); } catch (e) { /* 忽略 */ } ringTimer = 0; }
    const had = ringing;
    ringing = false;
    try { stopAlarmLoop('todo'); } catch (e) { /* 忽略 */ }
    if (had) { try { bus.emit('todo:alarm-stop', { manual: !!manual }); } catch (e) { /* 忽略 */ } }
  }
  ringStop = () => stopRing(true);

  function startRing(items) {
    ringing = true;
    try { startAlarmLoop({ intervalMs: RING_INTERVAL_MS, durationMs: RING_MS, source: 'todo' }); } catch (e) { /* 音频失败不影响可视提醒 */ }
    if (ringTimer) { try { clearTimeout(ringTimer); } catch (e) { /* 忽略 */ } }
    ringTimer = setTimeout(() => stopRing(false), RING_MS);
    try { bus.emit('todo:alarm', { items }); } catch (e) { /* 忽略 */ }
  }

  function check() {
    const data = store.get();
    const today = dateKey();
    const list = ((data && data.timelineTodos) || {})[today] || [];
    const now = Date.now();
    const settings = (data.settings && data.settings.timer) || {};
    const due = [];
    for (const t of list) {
      if (!t || !t.text || t.done) continue;
      const target = todoAlarmTimeOf(t, today);
      if (!target) continue;
      if (now < target || now - target > LATE_MS) continue;
      const key = today + ':' + String(t.id) + ':' + Math.round(Number(t.alarmAt));
      if (fired[key]) continue;
      fired[key] = 1;
      due.push({ id: t.id, text: String(t.text || ''), clock: fmtAlarmClock(t.alarmAt) });
    }
    if (!due.length) return;
    writeFired(fired);

    if (settings.notify !== false) {
      try {
        if (due.length === 1) {
          notifier.notify({
            title: '待办闹钟 · ' + due[0].clock,
            body: '「' + due[0].text + '」到点了。',
          });
        } else {
          notifier.notify({
            title: '待办闹钟 · ' + due.length + ' 条',
            body: due.map(x => x.clock + ' ' + x.text).slice(0, 3).join('；') + (due.length > 3 ? ' 等' : '') + ' 到点了。',
          });
        }
      } catch (e) { /* 通知失败不影响响铃 */ }
    }
    if (settings.sound !== false) startRing(due);
    else {
      try { bus.emit('todo:alarm', { items: due }); } catch (e) { /* 忽略 */ }
    }
  }

  // 启动先查一遍：刚开机 / 应用刚打开时漏掉的几分钟内到点的闹铃补响
  check();
  const timer = setInterval(check, 20000);

  // 切回前台时墙钟可能已经跨过好几个检查点，立刻补查一次
  const onVisible = () => { if (document.visibilityState === 'visible') check(); };
  document.addEventListener('visibilitychange', onVisible);

  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
    stopRing(false);
  };
}

export function stopTodoAlarm() {
  if (ringStop) { try { ringStop(); } catch (e) { /* 忽略 */ } return; }
  try { stopAlarmLoop('todo'); } catch (e) { /* 忽略 */ }
}

/**
 * 清掉某条待办当天的「已响过」记录。
 * 改时间 / 取消后重设同一时刻都要能再响一次，否则同一天第二次设同一分钟会永远静音。
 */
export function clearTodoAlarmFired(todoId) {
  const id = String(todoId || '');
  if (!id) return;
  const fired = readFired();
  let changed = false;
  for (const k of Object.keys(fired)) {
    const parts = k.split(':');
    if (parts.length >= 2 && parts[1] === id) { delete fired[k]; changed = true; }
  }
  if (changed) writeFired(fired);
}
