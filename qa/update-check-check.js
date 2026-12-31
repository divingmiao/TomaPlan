// 「自动检测新版本」功能的运行时验证。
// 1) 通道在：window.ff.checkUpdate 与 window.__ff.updater 都存在
// 2) 真联网查一次：能拿到 GitHub 最新 release，版本比较结果正确（本地 2.5.59 > 线上 2.5.55）
// 3) 设置页关于卡片里有状态行、上次检测时间、检查按钮
// 4) 灌一份「有新版本」的假结果：状态行变「有新版本」、出现「去下载」
// 5) 更新提示弹窗能弹出、点「以后再说」会关掉并把版本记进存档（同版本不再弹）
(async () => {
  const ff = window.__ff;
  const checks = [];
  const add = (name, ok, extra) => checks.push({ name, ok: !!ok, extra: extra == null ? '' : String(extra) });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const txt = (n) => (n ? (n.textContent || '').trim() : '');

  // ---------- 1. 通道 ----------
  add('主进程通道 ff.checkUpdate 存在', typeof window.ff.checkUpdate === 'function');
  add('调试句柄 __ff.updater 存在', !!(ff && ff.updater && typeof ff.updater.check === 'function'));

  // ---------- 2. 真联网 ----------
  const st0 = await ff.updater.check({ force: true });
  add('联网检测返回 ok', st0.status === 'ok', st0.error);
  const res = st0.result || {};
  add('拿到当前版本号', !!res.current, res.current);
  add('拿到线上最新版本号', !!(res.latest && res.latest.version), res.latest && res.latest.version);
  add('线上版本低于本地 → 判断为已最新', res.hasUpdate === false, 'hasUpdate=' + res.hasUpdate);
  add('给出发布页地址', /^https:\/\//.test((res.latest && res.latest.pageUrl) || ''), res.latest && res.latest.pageUrl);

  // ---------- 3. 设置页 UI ----------
  ff.registry.activate('settings');
  await wait(600);
  const box = document.querySelector('.update-box');
  add('关于卡片里有版本检测块', !!box);
  const label = box && box.querySelector('.update-label');
  add('状态行显示「已是最新版本」', txt(label) === '已是最新版本', txt(label));
  const meta = box && box.querySelector('.update-meta');
  add('显示上次检测时间', /上次检测：\s*\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(txt(meta)), txt(meta));
  const btns = box ? Array.from(box.querySelectorAll('.update-acts .btn')).map(txt) : [];
  add('有「检查更新」按钮', btns.includes('检查更新'), btns.join('|'));
  add('已最新时不出现「去下载」', !btns.includes('去下载'), btns.join('|'));

  // ---------- 4. 失败态 ----------
  ff.updater.apply({ ok: false, reason: 'net', error: 'net::ERR_INTERNET_DISCONNECTED', current: res.current || '2.5.59', checkedAt: Date.now() });
  await wait(300);
  const boxErr = document.querySelector('.update-box');
  add('失败时状态行显示「检查失败」', txt(boxErr && boxErr.querySelector('.update-label')) === '检查失败', txt(boxErr && boxErr.querySelector('.update-label')));
  const errMeta = boxErr && boxErr.querySelector('.update-meta');
  add('失败原因给出人话', /原因：网络不通，稍后再试/.test(txt(errMeta)), txt(errMeta));
  add('原始报错留在 title 里', (errMeta && /ERR_INTERNET_DISCONNECTED/.test(errMeta.title || '')), errMeta && errMeta.title);

  // ---------- 5. 有新版本的界面 ----------
  ff.updater.apply({
    ok: true,
    current: res.current || '2.5.59',
    latest: {
      version: '2.5.60-164.6', tag: 'v2.5.60-164.6', name: 'TomaPlan 2.5.60',
      pageUrl: 'https://github.com/divingmiao/TomaPlan/releases/latest',
      downloadUrl: 'https://github.com/divingmiao/TomaPlan/releases/download/v2.5.60-164.6/TomaPlan-2.5.60-win32-x64-164.6.zip',
      assetName: 'TomaPlan-2.5.60-win32-x64-164.6.zip', sizeBytes: 209715200, notes: '',
    },
    hasUpdate: true,
    checkedAt: Date.now(),
  });
  await wait(300);
  const box2 = document.querySelector('.update-box');
  add('假结果后状态行变「有新版本」', txt(box2 && box2.querySelector('.update-label')) === '有新版本', txt(box2 && box2.querySelector('.update-label')));
  add('显示最新版本号', txt(box2 && box2.querySelector('.update-ver')) === '2.5.60-164.6', txt(box2 && box2.querySelector('.update-ver')));
  const btns2 = box2 ? Array.from(box2.querySelectorAll('.update-acts .btn')).map(txt) : [];
  add('出现「去下载」按钮', btns2.includes('去下载'), btns2.join('|'));
  add('「检查更新」仍在', btns2.includes('检查更新'), btns2.join('|'));

  // ---------- 6. 提示弹窗 ----------
  const host = document.getElementById('dialog-host');
  if (host) { host.hidden = true; host.innerHTML = ''; }
  try {
    ff.store.commit('qa:update-notice-reset', (d) => {
      if (!d.settings.ui) d.settings.ui = {};
      d.settings.ui.lastUpdateNotice = '';
    });
  } catch (e) { /* 忽略 */ }

  ff.updater.schedule({ delay: 0, tries: 20 });
  await wait(1400);
  const dlg = host && host.querySelector('.update-dialog');
  add('更新提示弹窗弹出', !!dlg && host.hidden === false);
  add('弹窗标题为「有新版本可用」', txt(dlg && dlg.querySelector('h3')) === '有新版本可用', txt(dlg && dlg.querySelector('h3')));
  const rows = dlg ? Array.from(dlg.querySelectorAll('.update-row')).map((r) => txt(r.querySelector('.update-row-key')) + '=' + txt(r.querySelector('.update-row-val'))) : [];
  add('弹窗列出当前/最新版本', rows.length === 2 && rows[1].indexOf('2.5.60-164.6') >= 0, rows.join(' '));

  const laterBtn = dlg ? Array.from(dlg.querySelectorAll('.dialog-actions .btn')).find((b) => txt(b) === '以后再说') : null;
  add('弹窗有「以后再说」', !!laterBtn);
  if (laterBtn) laterBtn.click();
  await wait(300);
  add('点「以后再说」后弹窗关闭', host.hidden === true && host.childElementCount === 0);
  const noticed = ff.store.get().settings.ui.lastUpdateNotice;
  add('已记下提示过的版本', noticed === '2.5.60-164.6', noticed);

  // 同版本不再弹
  ff.updater.schedule({ delay: 0, tries: 4 });
  await wait(900);
  add('同一版本不再重复弹窗', document.getElementById('dialog-host').hidden === true);

  // 复位，别把假结果留在存档里
  try {
    ff.store.commit('qa:update-restore', (d) => {
      if (!d.settings.ui) d.settings.ui = {};
      d.settings.ui.lastUpdateNotice = '';
      d.settings.ui.updateLast = { at: 0, version: '', tag: '', pageUrl: '', hasUpdate: false };
    });
  } catch (e) { /* 忽略 */ }

  const passed = checks.filter((c) => c.ok).length;
  return {
    total: checks.length,
    passed,
    failed: checks.filter((c) => !c.ok).map((c) => c.name + (c.extra ? ' :: ' + c.extra : '')),
    checks,
    ok: passed === checks.length,
  };
})();
