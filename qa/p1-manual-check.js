(async () => {
  const ff = window.__ff;
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const now = Date.now();
  const task = { id: 'qa_p1_manual_task', title: '补记任务', tag: '论文', done: false, createdAt: now };
  ff.store.replace({ tasks: [task], sessions: [] }, 'qa-p1-manual');
  await sleep(250);
  ff.registry.activate('pomodoro');
  await sleep(300);
  const add = document.querySelector('[data-ref="manualAdd"]');
  if (add) add.click();
  await sleep(200);
  const min = document.querySelector('[data-ref="logMin"]');
  const taskSel = document.querySelector('[data-ref="logTask"]');
  const save = document.querySelector('[data-ref="logSave"]');
  if (min) min.value = '5';
  if (taskSel) taskSel.value = task.id;
  if (save) save.click();
  await sleep(350);
  const sessions = ff.store.get().sessions || [];
  const added = sessions.find(s => s.manual && s.taskId === task.id);
  return {
    added: !!added,
    min: added ? added.min : null,
    title: added ? added.taskTitle : null,
    tag: added ? added.tag : null,
    ok: !!added && added.taskTitle === '补记任务' && added.tag === '论文' && added.min === 5,
  };
})()
