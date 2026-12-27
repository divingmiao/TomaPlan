/* 待办闹钟视觉：日历时间轴上方的闹钟条 + 待办卡右上角 ⏰（浅/深两套由 --Theme 控制） */
(async () => {
  const { store, registry, bus } = window.__ff;
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + day;
  const base = store.get();
  store.replace({
    ...base,
    timelineTodos: {
      ...(base.timelineTodos || {}),
      [key]: [
        { id: 'qa-alarm-1', text: '整理实验数据', start: 9 * 60, end: 10 * 60 + 30, done: false, color: 'violet', alarmAt: 9 * 60 + 15, alarmOn: true },
        { id: 'qa-alarm-2', text: '和导师对进度', start: 14 * 60, end: 15 * 60, done: false, color: 'sky', alarmAt: 14 * 60, alarmOn: true },
        { id: 'qa-alarm-3', text: '写周报（没设闹铃）', start: 16 * 60, end: 17 * 60, done: false, color: 'mint' },
        { id: 'qa-alarm-4', text: '复习热力学', start: 20 * 60, end: 21 * 60, done: true, color: 'amber', alarmAt: 20 * 60, alarmOn: true },
      ],
    },
    sessions: [],
  }, 'qa-alarm-shot');
  await sleep(700);
  registry.activate('calendar');
  await sleep(1600);
  const barEl = document.querySelector('.tl-alarm-bar');
  if (!barEl) return { ok: false, error: 'no alarm bar' };
  const stage = document.querySelector('.tl-stage');
  if (stage) stage.scrollIntoView({ block: 'center' });
  await sleep(500);
  const cap = await window.ff.capturePage();
  if (!cap.ok) return { ok: false, error: cap.error };
  const saved = await window.ff.savePng({ dataUrl: cap.dataUrl, name: 'todo-alarm-bar.png' });
  const info = {
    ok: !!saved.ok,
    saved,
    hidden: barEl.hidden,
    barH: Math.round(barEl.getBoundingClientRect().height),
    chips: [...barEl.querySelectorAll('.tl-alarm-chip')].map(c => c.textContent.trim()),
    marks: [...document.querySelectorAll('.tl-todo-alarm')].map(b => b.textContent.trim() + ' | ' + Math.round(b.getBoundingClientRect().width)),
  };
  console.log('ALARM_SHOT ' + JSON.stringify(info));
  return info;
})()
