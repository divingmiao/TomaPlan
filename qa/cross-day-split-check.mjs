// 跨天拆分的口径自检：只在 node 里跑数据层，不碰 DOM
import { splitSessionByDay, todayStats, minutesByDay, weekReport, taskMinutes, taskPomoCount, taskStats, tagStats } from '../app/core/selectors.js';
import { keyToTime, dateKey } from '../app/core/time.js';

let fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { fail++; console.log('FAIL', name, 'got=', JSON.stringify(got), 'want=', JSON.stringify(want)); }
  else console.log('ok  ', name);
}

const d1 = '2026-12-26';
const d2 = '2026-12-27';
const t0 = keyToTime(d1);

// 1) 23:30 → 次日 00:30，共 60 分钟：两天各 30
{
  const s = { kind: 'focus', start: t0 + 23.5 * 3600000, end: t0 + 24.5 * 3600000, min: 60, completed: true, mode: 'pomodoro' };
  const segs = splitSessionByDay(s);
  eq('跨零点 60 分钟 → 30/30', segs.map(x => [x.key, x.min]), [[d1, 30], [d2, 30]]);
}

// 2) 23:50 → 次日 00:15，共 25 分钟：10 / 15
{
  const s = { kind: 'focus', start: t0 + 23 * 3600000 + 50 * 60000, end: t0 + 24 * 3600000 + 15 * 60000, min: 25, completed: false };
  const segs = splitSessionByDay(s);
  eq('跨零点 25 分钟 → 10/15', segs.map(x => [x.key, x.min]), [[d1, 10], [d2, 15]]);
}

// 3) 结束正好压在零点：整段算前一天，不凭空多一天
{
  const s = { kind: 'focus', start: t0 + 23 * 3600000 + 40 * 60000, end: t0 + 24 * 3600000, min: 20, completed: true };
  const segs = splitSessionByDay(s);
  eq('23:40 + 20min 到 00:00 → 只算前一天', segs.map(x => [x.key, x.min]), [[d1, 20]]);
}

// 4) 普通单日记录不受影响
{
  const s = { kind: 'focus', start: t0 + 9 * 3600000, end: t0 + 9.5 * 3600000, min: 30, completed: true };
  eq('单日 30 分钟原样', splitSessionByDay(s).map(x => [x.key, x.min]), [[d1, 30]]);
}

// 5) 缺 end 的老记录按 min 推算
{
  const s = { kind: 'focus', start: t0 + 23 * 3600000 + 30 * 60000, min: 40 };
  eq('缺 end 也按 min 推', splitSessionByDay(s).map(x => [x.key, x.min]), [[d1, 30], [d2, 10]]);
}

// 6) 跨天三分（23:00 → 次日 01:00，120 分钟）：60/60
{
  const s = { kind: 'focus', start: t0 + 23 * 3600000, end: t0 + 25 * 3600000, min: 120, completed: true };
  eq('23:00 → 次日 01:00', splitSessionByDay(s).map(x => [x.key, x.min]), [[d1, 60], [d2, 60]]);
}

// 7) 汇总口径：两天都能看到自己的那一半
{
  const data = {
    sessions: [
      { kind: 'focus', start: t0 + 23 * 3600000 + 30 * 60000, end: t0 + 24 * 3600000 + 30 * 60000, min: 60, completed: true, mode: 'pomodoro', taskTitle: '跨天' },
    ],
    tasks: [],
    timelineTodos: {},
    timelineNotes: {},
    garden: {},
    settings: { timer: { dailyGoal: 4 } },
  };
  const m = minutesByDay(data, d2, 2);
  eq('minutesByDay 两天各 30', [m.map.get(d1), m.map.get(d2)], [30, 30]);
  const rep = weekReport(data, 0);
  const day1 = rep.days.find(x => x.key === d1);
  const day2 = rep.days.find(x => x.key === d2);
  eq('weekReport 两天各 30', [day1 && day1.min, day2 && day2.min], [30, 30]);
}

// 8) 拆分后总和守恒（1 分钟也要落在某一天，不丢也不多）
{
  for (const min of [1, 3, 7, 25, 47, 90, 181]) {
    const s = { kind: 'focus', start: t0 + 23 * 3600000 + 33 * 60000, end: t0 + 24 * 3600000 + 12 * 60000, min, completed: false };
    const total = splitSessionByDay(s).reduce((n, x) => n + x.min, 0);
    if (total !== min) { fail++; console.log('FAIL 守恒', min, 'got', total); }
  }
  console.log('ok   总和守恒（1/3/7/25/47/90/181 分钟）');
}

// 9) 区间类统计也按段折算：任务分钟 / 任务番茄 / 任务排行 / 标签排行
{
  const data = {
    sessions: [
      { kind: 'focus', start: t0 + 23 * 3600000 + 30 * 60000, end: t0 + 24 * 3600000 + 30 * 60000, min: 60, completed: true, mode: 'pomodoro', taskId: 't1', taskTitle: '跨天', tag: '学习' },
    ],
    tasks: [{ id: 't1', title: '跨天', tag: '学习' }],
  };
  const d2Start = keyToTime(d2);
  eq('taskMinutes 从今天零点起算只有今天那半', taskMinutes(data, 't1', '跨天', d2Start, Infinity), 30);
  eq('taskMinutes 全区间仍是 60', taskMinutes(data, 't1', '跨天', 0, Infinity), 60);
  eq('taskPomoCount 归落账日（今天 1 个）', taskPomoCount(data, 't1', '跨天', d2Start, Infinity), 1);
  eq('taskPomoCount 前一天不算', taskPomoCount(data, 't1', '跨天', 0, d2Start - 1), 0);
  eq('taskStats 从今天起算', taskStats(data, d2Start, Infinity).total, 30);
  eq('tagStats 从今天起算', tagStats(data, d2Start, Infinity).total, 30);
}

console.log(fail ? '\n有 ' + fail + ' 项不通过' : '\n全部通过');
process.exit(fail ? 1 : 0);
