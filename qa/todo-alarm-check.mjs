// 待办闹钟的口径自检：只验数据层与触发节流，不碰真实音频
import { todoAlarmTimeOf, todayTodoAlarms, fmtAlarmClock, startTodoAlarms, stopTodoAlarm, clearTodoAlarmFired } from '../app/core/todo-alarms.js';
import { keyToTime, dateKey } from '../app/core/time.js';

let fail = 0;
function check(name, cond, extra = '') {
  if (cond) console.log('ok   ', name);
  else { fail++; console.log('FAIL ', name, extra); }
}

const REAL_NOW = Date.now;
let now = REAL_NOW();
Date.now = () => now;

// localStorage / document 最小 stub（todo-alarms 用它们记「今天响过」与挂可见性监听）
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
};
globalThis.document = { addEventListener: () => {}, removeEventListener: () => {}, visibilityState: 'visible' };

const today = dateKey();
const dayStart = keyToTime(today);

check('09:30 格式化', fmtAlarmClock(9 * 60 + 30) === '09:30', fmtAlarmClock(9 * 60 + 30));

const baseTodo = { id: 'td1', text: '写报告', start: 9 * 60, end: 10 * 60, done: false, alarmAt: 9 * 60 + 30, alarmOn: true };
check('闹铃时刻落到当天 09:30', todoAlarmTimeOf(baseTodo, today) === dayStart + (9 * 60 + 30) * 60000,
  String(todoAlarmTimeOf(baseTodo, today)));
check('关掉的闹铃返回 0', todoAlarmTimeOf({ ...baseTodo, alarmOn: false }, today) === 0);
check('alarmAt=-1 返回 0', todoAlarmTimeOf({ ...baseTodo, alarmAt: -1 }, today) === 0);
check('非法 alarmAt 返回 0', todoAlarmTimeOf({ ...baseTodo, alarmAt: 2000 }, today) === 0);

const data = {
  timelineTodos: {
    [today]: [
      baseTodo,
      { id: 'td2', text: '开会', start: 14 * 60, end: 15 * 60, done: false, alarmAt: 14 * 60, alarmOn: true },
      { id: 'td3', text: '没设闹钟', start: 16 * 60, end: 17 * 60, done: false, alarmAt: -1, alarmOn: false },
      { id: 'td4', text: '已完成也列出来', start: 8 * 60, end: 9 * 60, done: true, alarmAt: 8 * 60, alarmOn: true },
    ],
  },
  settings: { timer: { notify: true, sound: false } },
};
const list = todayTodoAlarms(data, today);
check('只列出设了闹铃的待办', list.length === 3, String(list.length));
check('按时间升序', list.map(x => x.clock).join(',') === '08:00,09:30,14:00', list.map(x => x.clock).join(','));

// ---------- 到点触发 ----------
{
  let notified = 0;
  let alarmed = 0;
  const bus = { emit: (type) => { if (type === 'todo:alarm') alarmed++; } };
  const store = { get: () => data };
  const notifier = { notify: () => { notified++; } };
  const stop = startTodoAlarms({ store, notifier, bus });

  // 09:30 之前不响
  now = dayStart + (9 * 60 + 20) * 60000;
  check('09:20 还没响', alarmed === 0, String(alarmed));

  // 刚好到点
  now = dayStart + (9 * 60 + 30) * 60000 + 1000;
  // 内部 check 已跑过一次，这里靠可见性切换再跑一次（stub 里没存回调，直接手动等下一次）
  // 用一个临时钩子：重新挂一个实例太绕，改为直接调用导出函数不足，所以这里改用「等 20 秒的定时器」
  // 简化：直接把 startTodoAlarms 的 check 通过再次 start 触发一次
  stop();
  const bus2 = { emit: (type) => { if (type === 'todo:alarm') alarmed++; } };
  const stop2 = startTodoAlarms({ store, notifier, bus: bus2 });
  check('到点触发一次响铃', alarmed === 1, String(alarmed));
  check('到点发一条通知', notified === 1, String(notified));
  check('同一分钟不重复响', (() => { stop2(); const s3 = startTodoAlarms({ store, notifier, bus: bus2 }); s3(); return alarmed === 1; })(), String(alarmed));

  // 迟到 3 分钟内仍然补响
  now = dayStart + (14 * 60) * 60000 + 3 * 60000;
  stop2();
  const stop4 = startTodoAlarms({ store, notifier, bus: bus2 });
  check('迟到 3 分钟仍补响 14:00 那条', alarmed === 2, String(alarmed));
  stop4();

  // 迟到 30 分钟不响
  now = dayStart + (23 * 60) * 60000;
  const before = alarmed;
  stopTodoAlarm();
  const stop5 = startTodoAlarms({ store, notifier, bus: bus2 });
  check('错过窗口不再补响', alarmed === before, String(alarmed));
  stop5();
}

// ---------- 取消 / 改时间后再设同一时刻，应该能再响一次 ----------
{
  let alarmed = 0;
  const bus = { emit: (t) => { if (t === 'todo:alarm') alarmed++; } };
  const store = { get: () => data };
  const notifier = { notify: () => {} };
  now = dayStart + (9 * 60 + 31) * 60000; // 距 09:30 只差 1 分钟，仍在 5 分钟容忍内
  const s1 = startTodoAlarms({ store, notifier, bus });
  s1();
  check('响过的同一时刻不会重复响', alarmed === 0, String(alarmed));
  clearTodoAlarmFired('td1');
  const s2 = startTodoAlarms({ store, notifier, bus });
  s2();
  check('清掉「已响过」后同一时刻能再响', alarmed === 1, String(alarmed));
  s2();
}

console.log(fail ? '\n有 ' + fail + ' 项不通过' : '\n全部通过');
Date.now = REAL_NOW;
process.exit(fail ? 1 : 0);
