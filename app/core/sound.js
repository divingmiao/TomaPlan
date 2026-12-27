// 提示音：用 WebAudio 合成，不依赖音频文件，避免素材缺失导致静音。
let ctx = null;

function audioCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, startAt, duration, gainValue = 0.22) {
  const ac = audioCtx();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, startAt);
  gain.gain.setValueAtTime(0, startAt);
  gain.gain.linearRampToValueAtTime(gainValue, startAt + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.02);
}

/** 完成专注：上行两声，柔和但清晰 */
export function chimeDone() {
  const ac = audioCtx();
  if (!ac) return;
  const t = ac.currentTime;
  tone(660, t, 0.55, 0.2);
  tone(880, t + 0.28, 0.75, 0.18);
}

/** 休息结束：单声短提示 */
export function chimeBreak() {
  const ac = audioCtx();
  if (!ac) return;
  tone(520, ac.currentTime, 0.5, 0.16);
}

/** 只响一遍：给「一天只响一次」的提醒用，不登记闹铃源，也不会被 stopAlarmLoop 牵连 */
export function playAlarmOnce() {
  try { chimeDone(); } catch (e) { /* 音频失败不影响可视提醒 */ }
}

let alarmTimer = 0;
let alarmUntil = 0;
// 谁在响：等待闹钟（wait）和待办闹钟（todo）可能撞在一起，
// 各自停各自的，只有最后一个来源也停了才真的停声音。
const alarmSources = new Set();

/**
 * 闹铃循环：每 3.4 秒重复一次完成提示音，直到 stopAlarmLoop 或到达上限。
 * 上限只是防止无人值守时无限响；正常使用时由卡片上的「关闭闹铃」停止。
 * source 用来区分来源，不传就当成一个不记名的来源。
 */
export function startAlarmLoop({ intervalMs = 3400, durationMs = 10 * 60 * 1000, source = 'default' } = {}) {
  const started = Date.now();
  const until = started + Math.max(1000, Number(durationMs) || 0);
  alarmUntil = Math.max(alarmUntil || 0, until);
  alarmSources.add(String(source));
  if (alarmTimer) return; // 已经在响：加进来一起算，不重建定时器
  const beat = () => {
    if (!alarmTimer) return;
    if (Date.now() >= alarmUntil) {
      stopAlarmLoop();
      return;
    }
    chimeDone();
  };
  alarmTimer = window.setInterval(beat, Math.max(1500, Number(intervalMs) || 3400));
  beat();
}

/** 停掉某个来源；不传 source 表示全部停掉 */
export function stopAlarmLoop(source) {
  if (source == null) alarmSources.clear();
  else alarmSources.delete(String(source));
  if (alarmSources.size) return;
  if (alarmTimer) {
    try { window.clearInterval(alarmTimer); } catch (e) { /* 忽略 */ }
  }
  alarmTimer = 0;
  alarmUntil = 0;
}

export function isAlarmLooping() {
  return !!alarmTimer;
}

/** 点击反馈音（很轻） */
export function tick() {
  const ac = audioCtx();
  if (!ac) return;
  tone(420, ac.currentTime, 0.12, 0.06);
}

export function warmUpAudio() {
  audioCtx();
}
