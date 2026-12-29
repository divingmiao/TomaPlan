(async () => {
  // 清明问候在英文界面下是否翻干净（标题/小标签/正文/按钮）
  const { festival } = window.__ff;
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const checks = [];
  const check = (name, ok, info) => checks.push({ name, ok: Boolean(ok), info });
  const zhRe = /[\u4e00-\u9fa5]/;

  const i18n = await import('app://local/core/i18n.js');
  i18n.applyLang('en');
  await sleep(400);

  const host = document.getElementById('dialog-host');
  // 需要等宿主空出来（capture / qa 环境里可能还有别的弹窗）
  for (let i = 0; i < 40; i++) {
    if (!host || host.hidden || !host.childElementCount) break;
    await sleep(200);
  }
  host.innerHTML = '';
  host.hidden = true;

  const g = festival.of('2027-04-05');
  check('取到清明问候', g && g.key === 'memorial', g && g.key);
  const shown = festival.popup(g, {});
  check('弹窗显示成功', shown === true, shown);
  await sleep(600);

  const text = (host.textContent || '').replace(/\s+/g, ' ').trim();
  const btn = host.querySelector('.dialog-actions .btn');
  check('弹窗内没有中文残留', !zhRe.test(text), text);
  check('标题是英文', text.includes('Pure Brightness'), text.slice(0, 60));
  check('正文是英文', text.includes('wind and rain') || text.includes('spring'), text.slice(0, 120));
  check('按钮是英文', btn && btn.textContent.trim() === 'Got it', btn && btn.textContent);

  // 收掉弹窗并切回中文，别把状态留给后续用例
  if (btn) btn.click();
  await sleep(200);
  i18n.applyLang('zh');
  await sleep(300);

  return { ok: checks.every(c => c.ok), checks };
})()
