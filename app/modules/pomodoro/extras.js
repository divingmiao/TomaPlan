// 专注页实验工具：等待闹钟 + 计数器。
// 这两个工具和 core/timer.js 完全解耦：不调用 startFocus / recordFocus，
// 不写 sessions，也不广播 focus:recorded，所以不会计专注分钟、不会浇灌植物。
import { el, svg } from '../../core/dom.js';
import { icon } from '../../core/icons.js';
import { fmtClock } from '../../core/time.js';
import { startAlarmLoop, stopAlarmLoop } from '../../core/sound.js';
import { buildLab } from './lab.js';

const WAIT_RING_R = 43;
const WAIT_RING_C = 2 * Math.PI * WAIT_RING_R;
const WAIT_PRESETS = [5, 10, 20, 30, 60];
const MAX_WAIT_MIN = 1440;
const MAX_COUNTER = 999999999;
// 到点后最长循环 10 分钟；正常由等待闹钟卡片上的“关闭闹铃”或点击卡片停止。
const WAIT_ALARM_MAX_MS = 10 * 60 * 1000;
const WAIT_ALARM_INTERVAL_MS = 3400;

// 等待闹钟的响铃状态放在模块级：initTools 常驻，页面卸载 / 切页后状态不会丢。
let waitAlarmActive = false;
let waitAlarmTimer = 0;
let waitAlarmCtx = null;

export function isWaitAlarmActive() {
  return waitAlarmActive;
}

export function stopWaitAlarm(manual = true) {
  if (waitAlarmTimer) {
    try { clearTimeout(waitAlarmTimer); } catch (e) { /* 忽略 */ }
    waitAlarmTimer = 0;
  }
  if (!waitAlarmActive) {
    stopAlarmLoop();
    try { if (window.ff && window.ff.setWaitAlarmActive) window.ff.setWaitAlarmActive(false); } catch (e) { /* 忽略 */ }
    return;
  }
  waitAlarmActive = false;
  try { stopAlarmLoop(); } catch (e) { /* 忽略 */ }
  try { if (window.ff && window.ff.setWaitAlarmActive) window.ff.setWaitAlarmActive(false); } catch (e) { /* 忽略 */ }
  if (waitAlarmCtx) {
    try { waitAlarmCtx.bus.emit('wait:alarm-stop', { manual: !!manual }); } catch (e) { /* 忽略 */ }
  }
}

function startWaitAlarm() {
  if (waitAlarmActive) return;
  waitAlarmActive = true;
  try { if (window.ff && window.ff.setWaitAlarmActive) window.ff.setWaitAlarmActive(true); } catch (e) { /* 忽略 */ }
  try {
    startAlarmLoop({ intervalMs: WAIT_ALARM_INTERVAL_MS, durationMs: WAIT_ALARM_MAX_MS });
  } catch (e) { /* 音频失败不影响可视提醒 */ }
  if (waitAlarmTimer) {
    try { clearTimeout(waitAlarmTimer); } catch (e) { /* 忽略 */ }
  }
  waitAlarmTimer = setTimeout(() => stopWaitAlarm(false), WAIT_ALARM_MAX_MS);
  if (waitAlarmCtx) {
    try { waitAlarmCtx.bus.emit('wait:alarm-start'); } catch (e) { /* 忽略 */ }
  }
}

/** 常驻逻辑：页面切走后倒计时仍按真实时间走；应用重启后也按墙钟补算。 */
export function initTools(ctx) {
  let finishing = false;
  waitAlarmCtx = ctx;

  function waitState() {
    const t = ctx.data && ctx.data.tools;
    return (t && t.wait) || null;
  }

  function elapsedOf(w) {
    if (!w) return 0;
    const running = w.status === 'running' && w.startedAt ? Math.max(0, Date.now() - w.startedAt) : 0;
    return Math.max(0, Math.min(Number(w.targetMs) || 0, (Number(w.baseMs) || 0) + running));
  }

  function finish(w) {
    if (!w || finishing) return;
    finishing = true;
    try {
      const now = Date.now();
      ctx.save('wait:done', (d) => {
        const x = d.tools && d.tools.wait;
        if (!x || x.status !== 'running') return;
        x.status = 'done';
        x.baseMs = Number(x.targetMs) || 0;
        x.startedAt = 0;
        x.doneAt = now;
      });
      const settings = (ctx.data.settings && ctx.data.settings.timer) || {};
      if (settings.notify !== false) {
        try {
          ctx.notifier.notify({
            title: '等待结束 · ' + (w.name || '等待闹钟'),
            body: '设定的 ' + Math.round((Number(w.targetMs) || 0) / 60000) + ' 分钟已到。等待不计入专注，也不影响小森林。',
          });
        } catch (e) { /* 通知失败不影响结束状态 */ }
      }
      if (settings.sound !== false) {
        try { startWaitAlarm(); } catch (e) { /* 忽略 */ }
      }
      ctx.bus.emit('wait:done', {
        name: w.name || '等待闹钟',
        durationMin: Math.round((Number(w.targetMs) || 0) / 60000),
      });
    } finally {
      finishing = false;
    }
  }

  function check() {
    const w = waitState();
    if (!w || w.status !== 'running') return;
    if (elapsedOf(w) >= Number(w.targetMs)) finish(w);
  }

  // 启动时先结算：应用关闭期间到点的，打开后直接标成结束，并补一条通知。
  check();
  ctx.interval(check, 500);
  ctx.on('data', check);
}

/** 专注页里的实验工具卡。 */
export function buildTools(ctx) {
  let waitSig = '';
  let waitTickAt = 0;

  const nameInput = el('input', {
    class: 'input tools-name',
    type: 'text',
    maxlength: '30',
    placeholder: '给这次等待命名',
    'aria-label': '等待闹钟名称',
  });
  const minInput = el('input', {
    class: 'input tools-min',
    type: 'number',
    min: '1',
    max: String(MAX_WAIT_MIN),
    step: '1',
    'aria-label': '等待时长（分钟）',
  });
  const waitClock = el('strong', { class: 'tools-clock num', text: '20:00' });
  const waitPhase = el('span', { class: 'tools-phase', text: '等待闹钟' });
  const waitRing = svg(
    '<circle class="tools-ring-track" cx="50" cy="50" r="' + WAIT_RING_R + '" fill="none" stroke-width="6"/>' +
    '<circle class="tools-ring-progress" cx="50" cy="50" r="' + WAIT_RING_R + '" fill="none" stroke-width="6" stroke-linecap="round" transform="rotate(-90 50 50)"/>',
    { class: 'tools-ring', viewBox: '0 0 100 100', 'aria-hidden': 'true' }
  );
  const ringProgress = waitRing.querySelector('.tools-ring-progress');
  const startBtn = el('button', { class: 'btn btn-primary btn-sm tools-start' }, [
    el('span', { html: icon('play') }),
    el('span', { text: '开始等待' }),
  ]);
  const resetBtn = el('button', { class: 'btn btn-ghost btn-sm tools-reset', text: '重置', hidden: true });
  const stopAlarmBtn = el('button', {
    class: 'btn btn-danger btn-sm tools-alarm-stop',
    text: '关闭闹铃',
    title: '停止等待闹钟的循环响铃',
    hidden: true,
  });
  const alarmBanner = el('button', {
    class: 'tools-alarm-banner',
    type: 'button',
    hidden: true,
    'aria-live': 'assertive',
    title: '点击关闭闹铃',
  }, [
    el('span', { class: 'tools-alarm-ico', html: icon('bell') }),
    el('span', { class: 'tools-alarm-copy' }, [
      el('strong', { text: '等待结束，闹钟正在响' }),
      el('span', { text: '点这里关闭闹铃；点卡片空白处也可以' }),
    ]),
  ]);
  const hint = el('p', { class: 'tools-hint', text: '倒计时只用于实验等待，不计入专注分钟，也不会让植物生长。' });
  const countText = el('strong', { class: 'counter-num num', text: '0' });
  const counterHint = el('span', { class: 'counter-sub', text: '点一下加一' });

  const waitPanel = el('div', { class: 'tools-wait' }, [
    alarmBanner,
    el('div', { class: 'tools-wait-top' }, [
      el('div', { class: 'tools-wait-ring' }, [
        waitRing,
        el('div', { class: 'tools-ring-center' }, [
          waitPhase,
          waitClock,
        ]),
      ]),
      el('div', { class: 'tools-wait-form' }, [
        el('label', { class: 'tools-field' }, [
          el('span', { class: 'tools-label', text: '名称' }),
          nameInput,
        ]),
        el('label', { class: 'tools-field tools-field-min' }, [
          el('span', { class: 'tools-label', text: '时长（分钟）' }),
          el('div', { class: 'tools-min-row' }, [
            minInput,
            el('button', { class: 'btn btn-ghost btn-xs tools-apply', text: '应用' }),
          ]),
        ]),
        el('div', { class: 'tools-presets' }, WAIT_PRESETS.map(m => el('button', {
          class: 'chip chip-xs',
          dataset: { min: String(m) },
          text: m + ' 分',
        }))),
      ]),
    ]),
    el('div', { class: 'tools-actions' }, [startBtn, resetBtn, stopAlarmBtn]),
    hint,
  ]);

  const counterPanel = el('div', { class: 'tools-counter' }, [
    el('div', { class: 'tools-counter-head' }, [
      el('div', { class: 'tools-counter-title' }, [
        el('span', { class: 'tools-counter-icon', html: icon('plus') }),
        el('span', { text: '计数器' }),
      ]),
      counterHint,
    ]),
    el('div', { class: 'counter-main' }, [
      countText,
      el('span', { class: 'counter-unit', text: '次' }),
    ]),
    el('div', { class: 'counter-actions' }, [
      el('button', { class: 'btn btn-primary counter-add' }, [
        el('span', { html: icon('plus') }),
        el('span', { text: '点一下 +1' }),
      ]),
      el('button', { class: 'btn btn-ghost btn-sm counter-minus', text: '−1' }),
      el('button', { class: 'btn btn-ghost btn-sm counter-clear', text: '清零' }),
    ]),
  ]);

  const labPanel = buildLab(ctx);
  const card = el('section', { class: 'card pomo-tools' }, [
    el('div', { class: 'tools-head' }, [
      el('div', { class: 'tools-title-wrap' }, [
        el('h3', { class: 'card-title' }, [el('span', { html: icon('spark') }), el('span', { text: '实验工具' })]),
        el('span', { class: 'card-sub', text: '等待闹钟、计数器与实验室 P1 · 不影响专注和植物' }),
      ]),
    ]),
    el('div', { class: 'tools-grid' }, [waitPanel, counterPanel]),
    labPanel,
  ]);

  function waitOf() {
    const t = ctx.data && ctx.data.tools;
    return (t && t.wait) || {
      name: '等待闹钟', durationMin: 20, targetMs: 20 * 60000, status: 'idle', baseMs: 0, startedAt: 0, doneAt: 0,
    };
  }

  function elapsedOf(w) {
    const running = w.status === 'running' && w.startedAt ? Math.max(0, Date.now() - w.startedAt) : 0;
    return Math.max(0, Math.min(Number(w.targetMs) || 0, (Number(w.baseMs) || 0) + running));
  }

  function saveWait(patch) {
    ctx.save('wait:state', (d) => {
      if (!d.tools) d.tools = {};
      if (!d.tools.wait) d.tools.wait = {};
      Object.assign(d.tools.wait, patch);
    });
  }

  function renderWait() {
    const w = waitOf();
    const elapsed = elapsedOf(w);
    const target = Math.max(60000, Number(w.targetMs) || 60000);
    const remain = Math.max(0, target - elapsed);
    const done = w.status === 'done' || (w.status === 'running' && remain <= 0);
    const ratio = Math.min(1, Math.max(0, elapsed / target));
    const phase = done ? '等待结束' : w.status === 'paused' ? '已暂停' : w.status === 'running' ? '等待中' : '等待闹钟';

    if (waitPhase.textContent !== phase) waitPhase.textContent = phase;
    waitClock.textContent = done ? '00:00' : fmtClock(remain);
    waitClock.classList.toggle('is-done', done);
    ringProgress.setAttribute('stroke-dasharray', String(WAIT_RING_C));
    ringProgress.setAttribute('stroke-dashoffset', String(WAIT_RING_C * (1 - (done ? 1 : ratio))));
    card.dataset.waitStatus = done ? 'done' : w.status;
    const ringing = waitAlarmActive;
    waitPanel.classList.toggle('is-ringing', ringing);
    alarmBanner.hidden = !ringing;
    stopAlarmBtn.hidden = !ringing;
    card.dataset.alarm = ringing ? 'ringing' : 'off';

    startBtn.innerHTML = '';
    const iconName = w.status === 'running' ? 'pause' : w.status === 'paused' ? 'play' : 'play';
    startBtn.append(el('span', { html: icon(iconName) }));
    startBtn.append(el('span', {
      text: w.status === 'running' ? '暂停' : w.status === 'paused' ? '继续' : done ? '再等一次' : '开始等待',
    }));
    resetBtn.hidden = !(w.status === 'running' || w.status === 'paused' || done);

    if (document.activeElement !== nameInput) nameInput.value = w.name || '';
    if (document.activeElement !== minInput) minInput.value = String(Math.round(target / 60000));
    minInput.disabled = w.status === 'running' || w.status === 'paused';
    hint.textContent = ringing
      ? '闹钟正在响：点“关闭闹铃”或卡片空白处才会停。等待不计入专注，也不影响小森林。'
      : done
        ? '时间到了，可以去做下一步了。等待不计入专注，也不影响小森林。'
        : w.status === 'running'
          ? '倒计时正在走；切到别的页面或最小化也继续计时。'
          : '倒计时只用于实验等待，不计入专注分钟，也不会让植物生长。';
  }

  function renderCounter() {
    const count = Math.max(0, Math.min(MAX_COUNTER, Math.round(Number(ctx.data.tools && ctx.data.tools.counter && ctx.data.tools.counter.value) || 0)));
    if (countText.textContent !== String(count)) countText.textContent = String(count);
    countText.classList.toggle('is-zero', count === 0);
  }

  function render() {
    renderWait();
    renderCounter();
  }

  function applyDuration(value, resetStatus = true) {
    let min = Math.round(Number(value));
    if (!Number.isFinite(min)) min = 20;
    min = Math.max(1, Math.min(MAX_WAIT_MIN, min));
    const w = waitOf();
    if (w.status === 'running' || w.status === 'paused') {
      minInput.value = String(Math.round(Number(w.targetMs) / 60000));
      ctx.toast('先暂停并重置，才能修改等待时长');
      return;
    }
    stopWaitAlarm(false);
    saveWait({
      durationMin: min,
      targetMs: min * 60000,
      status: 'idle',
      baseMs: 0,
      startedAt: 0,
      doneAt: 0,
    });
    if (resetStatus) {
      minInput.value = String(min);
      render();
    }
  }

  function toggleWait() {
    const w = waitOf();
    if (w.status === 'running') {
      const elapsed = elapsedOf(w);
      saveWait({ status: 'paused', baseMs: elapsed, startedAt: 0 });
      return;
    }
    if (w.status === 'paused') {
      saveWait({ status: 'running', startedAt: Date.now() });
      return;
    }
    stopWaitAlarm(true);
    const min = Math.max(1, Math.min(MAX_WAIT_MIN, Math.round(Number(minInput.value) || w.durationMin || 20)));
    saveWait({
      name: String(nameInput.value || '').trim().slice(0, 30) || '等待闹钟',
      durationMin: min,
      targetMs: min * 60000,
      status: 'running',
      baseMs: 0,
      startedAt: Date.now(),
      doneAt: 0,
    });
  }

  async function resetWait() {
    const w = waitOf();
    if (w.status === 'running' || w.status === 'paused') {
      const ok = await ctx.confirm({
        title: '重置等待闹钟？',
        body: '当前等待进度会清空；它本来也不会留下专注记录。',
        okText: '重置',
        danger: true,
      });
      if (!ok) return;
    }
    stopWaitAlarm(true);
    const min = Math.max(1, Math.min(MAX_WAIT_MIN, Math.round(Number(w.targetMs) / 60000) || Number(w.durationMin) || 20));
    saveWait({ status: 'idle', baseMs: 0, startedAt: 0, doneAt: 0, targetMs: min * 60000, durationMin: min });
  }

  function changeCounter(delta) {
    ctx.save('counter:change', (d) => {
      if (!d.tools) d.tools = {};
      if (!d.tools.counter) d.tools.counter = { value: 0, updatedAt: 0 };
      d.tools.counter.value = Math.max(0, Math.min(MAX_COUNTER, Math.round(Number(d.tools.counter.value) || 0) + delta));
      d.tools.counter.updatedAt = Date.now();
    });
  }

  async function clearCounter() {
    const value = Number(ctx.data.tools && ctx.data.tools.counter && ctx.data.tools.counter.value) || 0;
    if (value <= 0) return;
    const ok = await ctx.confirm({
      title: '清零计数器？',
      body: '当前计数值 ' + value + ' 会归零，这个操作不能撤回。',
      okText: '清零',
      danger: true,
    });
    if (!ok) return;
    ctx.save('counter:clear', (d) => {
      if (!d.tools) d.tools = {};
      d.tools.counter = { value: 0, updatedAt: Date.now() };
    });
  }

  nameInput.addEventListener('change', () => {
    const name = String(nameInput.value || '').replace(/\s+/g, ' ').trim().slice(0, 30) || '等待闹钟';
    nameInput.value = name;
    saveWait({ name });
  });
  minInput.addEventListener('change', () => applyDuration(minInput.value));
  minInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); applyDuration(minInput.value); }
  });
  waitPanel.querySelector('.tools-apply').addEventListener('click', () => applyDuration(minInput.value));
  for (const chip of waitPanel.querySelectorAll('.tools-presets .chip')) {
    chip.addEventListener('click', () => {
      if (waitOf().status === 'running' || waitOf().status === 'paused') {
        ctx.toast('先暂停并重置，才能修改等待时长');
        return;
      }
      minInput.value = chip.dataset.min;
      applyDuration(chip.dataset.min);
    });
  }
  startBtn.addEventListener('click', toggleWait);
  resetBtn.addEventListener('click', resetWait);

  function dismissAlarm() {
    const was = waitAlarmActive;
    stopWaitAlarm(true);
    if (was) ctx.toast('闹铃已关闭');
    renderWait();
  }

  alarmBanner.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dismissAlarm();
  });
  stopAlarmBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dismissAlarm();
  });
  // 点等待闹钟卡片空白处也能关；输入、按钮和预设 chip 保持原行为。
  waitPanel.addEventListener('click', (e) => {
    if (!waitAlarmActive) return;
    if (e.target.closest('button, input, label, .chip, a')) return;
    dismissAlarm();
  });
  counterPanel.querySelector('.counter-add').addEventListener('click', () => changeCounter(1));
  counterPanel.querySelector('.counter-minus').addEventListener('click', () => changeCounter(-1));
  counterPanel.querySelector('.counter-clear').addEventListener('click', clearCounter);

  ctx.on('data', () => {
    const w = waitOf();
    const sig = [w.status, w.name, w.targetMs, w.baseMs, w.startedAt, w.doneAt, ctx.data.tools && ctx.data.tools.counter && ctx.data.tools.counter.value].join('|');
    if (sig !== waitSig) { waitSig = sig; render(); }
  });
  // 每半秒只刷新可见的倒计时文字，不重建 DOM，避免按钮/输入焦点被抢走。
  ctx.interval(() => {
    const w = waitOf();
    if (w.status !== 'running') return;
    const now = Date.now();
    if (now - waitTickAt < 450) return;
    waitTickAt = now;
    const elapsed = elapsedOf(w);
    const target = Math.max(60000, Number(w.targetMs) || 60000);
    const remain = Math.max(0, target - elapsed);
    waitClock.textContent = remain <= 0 ? '00:00' : fmtClock(remain);
    ringProgress.setAttribute('stroke-dasharray', String(WAIT_RING_C));
    ringProgress.setAttribute('stroke-dashoffset', String(WAIT_RING_C * (1 - Math.min(1, elapsed / target))));
  }, 500);

  ctx.on('wait:done', ({ name }) => {
    ctx.toast('「' + (name || '等待闹钟') + '」等待结束', 3200);
    render();
  });
  ctx.on('wait:alarm-start', () => renderWait());
  ctx.on('wait:alarm-stop', () => renderWait());

  render();
  return card;
}
