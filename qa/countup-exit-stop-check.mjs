// 正计时「关掉就停」的口径自检：不依赖 Electron，用最小 stub 模拟 store / notifier / bus
import { createTimer } from '../app/core/timer.js';

let fail = 0;
function check(name, cond, extra = '') {
  if (cond) console.log('ok   ', name);
  else { fail++; console.log('FAIL ', name, extra); }
}

// 固定时钟，方便精确推演
const REAL_NOW = Date.now;
let now = REAL_NOW();
Date.now = () => now;

// window / document 只用来挂事件，收下来手动触发
const listeners = { beforeunload: [], visibility: [] };
globalThis.window = {
  addEventListener: (type, fn) => { if (type === 'beforeunload') listeners.beforeunload.push(fn); },
};
globalThis.document = {
  addEventListener: (type, fn) => { if (type === 'visibilitychange') listeners.visibility.push(fn); },
  visibilityState: 'visible',
};

function makeStore(seed) {
  const state = JSON.parse(JSON.stringify(seed));
  return {
    state,
    get: () => state,
    commit: (reason, mutator) => { mutator(state); return true; },
    commitSilent: (reason, mutator) => { mutator(state); return true; },
    flush: () => {},
  };
}

const SETTINGS = {
  timer: {
    focusMin: 25, breakMin: 5, longBreakMin: 15, roundsPerLong: 4,
    notify: false, sound: false, autoStartBreak: false, autoStartFocus: false, dailyGoal: 4,
  },
  app: { keepDisplay: false },
};
const notifier = { notify: () => {}, trayText: () => {} };
const bus = { emit: () => {}, on: () => {} };

// ---------- 场景 1：正计时跑着，关窗口 → 落一笔、回到空闲、模式仍是正计时 ----------
{
  const store = makeStore({ tasks: [], sessions: [], settings: SETTINGS, timerState: null });
  const timer = createTimer({ store, bus, notifier });
  timer.startFocus({ mode: 'countup' });
  now += 95 * 1000; // 1 分 35 秒
  listeners.beforeunload.forEach(fn => fn());
  const snap = timer.snapshot();
  check('关闭后状态是空闲', snap.status === 'idle', snap.status);
  check('关闭后模式仍是正计时', snap.mode === 'countup', snap.mode);
  check('关闭后已计时长归零', snap.elapsedMs === 0, String(snap.elapsedMs));
  const ss = store.state.sessions;
  check('关闭时落了一笔记录', ss.length === 1, String(ss.length));
  check('按 1 分钟落账', ss[0] && ss[0].min === 1, JSON.stringify(ss[0] && ss[0].min));
  check('记录是重点而非完成', ss[0] && ss[0].completed === false, String(ss[0] && ss[0].completed));
  check('记录模式是 countup', ss[0] && ss[0].mode === 'countup', String(ss[0] && ss[0].mode));
}

// ---------- 场景 2：不到 1 分钟就关 → 不落账，也不留着继续跑 ----------
{
  const store = makeStore({ tasks: [], sessions: [], settings: SETTINGS, timerState: null });
  const timer = createTimer({ store, bus, notifier });
  timer.startFocus({ mode: 'countup' });
  now += 20 * 1000;
  listeners.beforeunload.forEach(fn => fn());
  check('不满 1 分钟不落账', store.state.sessions.length === 0, String(store.state.sessions.length));
  check('不满 1 分钟也回到空闲', timer.snapshot().status === 'idle', timer.snapshot().status);
}

// ---------- 场景 3：异常退出（崩溃）后重启 → 用最后自动保存的时长补记，不接着跑 ----------
{
  const savedAt = now;
  const store = makeStore({
    tasks: [], sessions: [], settings: SETTINGS,
    timerState: {
      status: 'running', mode: 'countup', kind: 'focus', targetMs: 0,
      baseMs: 42 * 60000, savedElapsedMs: 42 * 60000,
      startedAt: savedAt - 42 * 60000, sessionStartAt: savedAt - 42 * 60000,
      splitMs: 0, pauses: [], taskId: null, taskTitle: '', round: 1, stopAfterBreak: false,
    },
  });
  const timer = createTimer({ store, bus, notifier });
  timer.restore();
  const snap = timer.snapshot();
  check('重启后不再续跑', snap.status === 'idle', snap.status);
  check('重启后仍是正计时模式', snap.mode === 'countup', snap.mode);
  const ss = store.state.sessions;
  check('崩溃兜底补记一笔', ss.length === 1, String(ss.length));
  check('补记 42 分钟', ss[0] && ss[0].min === 42, String(ss[0] && ss[0].min));
}

// ---------- 场景 4：番茄钟不受影响（暂停态照旧恢复） ----------
{
  const store = makeStore({
    tasks: [], sessions: [], settings: SETTINGS,
    timerState: {
      status: 'paused', mode: 'pomodoro', kind: 'focus', targetMs: 25 * 60000,
      baseMs: 5 * 60000, savedElapsedMs: 5 * 60000,
      startedAt: 0, sessionStartAt: now - 5 * 60000,
      splitMs: 0, pauses: [], taskId: null, taskTitle: '', round: 1, stopAfterBreak: false,
    },
  });
  const timer = createTimer({ store, bus, notifier });
  timer.restore();
  check('番茄暂停态仍然恢复成暂停', timer.snapshot().status === 'paused', timer.snapshot().status);
  check('番茄暂停不清空记录', store.state.sessions.length === 0, String(store.state.sessions.length));
}

console.log(fail ? '\n有 ' + fail + ' 项不通过' : '\n全部通过');
Date.now = REAL_NOW;
process.exit(fail ? 1 : 0);
