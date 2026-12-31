// 版本检测（渲染层）：启动自动查一次、设置页可手动再查、发现新版时在每日弹窗之后提示一次。
// 状态只在这里维护，设置页和提示弹窗都读同一份，避免两套「有没有新版」的判断。
import { el } from './dom.js';
import { icon } from './icons.js';

// idle = 还没查过 / checking = 正在查 / ok = 查到了 / error = 查失败
const state = {
  status: 'idle',
  result: null,
  error: '',
  reason: '',
  checkedAt: 0,
};

const listeners = new Set();
let storeRef = null;

export function getUpdateState() {
  return {
    status: state.status,
    result: state.result,
    error: state.error,
    reason: state.reason,
    checkedAt: state.checkedAt,
  };
}

/** 设置页订阅状态变化：手动检查、启动检查都会让它重绘自己那一块。 */
export function onUpdateChange(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  const snapshot = getUpdateState();
  for (const fn of listeners) {
    try { fn(snapshot); } catch (e) { /* 单个订阅出错不影响其它 */ }
  }
}

function persist(result) {
  if (!storeRef || !result) return;
  try {
    storeRef.commit('update:check', (d) => {
      if (!d.settings.ui) d.settings.ui = {};
      d.settings.ui.updateLast = {
        at: result.checkedAt || Date.now(),
        version: (result.latest && result.latest.version) || '',
        tag: (result.latest && result.latest.tag) || '',
        pageUrl: (result.latest && result.latest.pageUrl) || '',
        hasUpdate: !!result.hasUpdate,
      };
    });
  } catch (e) { /* 落盘失败只影响下次启动的「上次检测」显示 */ }
}

/** 启动时调一次：把上次成功的结果垫上，界面上先有「上次检测」再看新结果。 */
export function initUpdater({ store = null, currentVersion = '' } = {}) {
  storeRef = store || null;
  if (!storeRef) return;
  let last = null;
  try { last = (storeRef.get().settings && storeRef.get().settings.ui && storeRef.get().settings.ui.updateLast) || null; } catch (e) { last = null; }
  if (!last || !last.at) return;
  state.checkedAt = last.at;
  state.status = 'ok';
  // 上次记下的「有新版本」如果就是这个应用版本（用户已经替换过包），就不再当作待更新；
  // 版本串可能带包号（2.5.59-164.5），比较时只看点号三段。
  const base = (s) => String(s || '').replace(/^v/i, '').split('-')[0];
  const same = !!last.version && !!currentVersion && base(last.version) === base(currentVersion);
  state.result = {
    ok: true,
    current: currentVersion || '',
    latest: { version: last.version || '', tag: last.tag || '', pageUrl: last.pageUrl || '', downloadUrl: '' },
    hasUpdate: !!last.hasUpdate && !same,
    cached: true,
    checkedAt: last.at,
  };
  emit();
}

/** 真正发起一次检测；force=true 时不吃主进程缓存。 */
export async function checkUpdate({ force = false } = {}) {
  if (state.status === 'checking') return getUpdateState();
  const desktop = window.ff && typeof window.ff.checkUpdate === 'function';
  if (!desktop) {
    state.status = 'error';
    state.error = 'only desktop build';
    state.reason = 'unsupported';
    state.checkedAt = Date.now();
    emit();
    return getUpdateState();
  }
  state.status = 'checking';
  state.error = '';
  state.reason = '';
  emit();
  let res = null;
  try {
    res = await window.ff.checkUpdate(force);
  } catch (e) {
    res = { ok: false, error: (e && e.message) || String(e) };
  }
  if (res && res.ok) {
    state.status = 'ok';
    state.result = res;
    state.error = '';
    state.checkedAt = res.checkedAt || Date.now();
    persist(res);
  } else {
    state.status = 'error';
    state.error = (res && res.error) || '未知错误';
    state.reason = (res && res.reason) || '';
    state.checkedAt = Date.now();
    // 失败时保留上次结果，界面能显示「上次检测」而不是一片空白
    if (res && res.cached) state.result = Object.assign({ ok: true }, res.cached);
  }
  emit();
  return getUpdateState();
}

/** 仅调试 / 截图 / 异常态走查用：直接灌一份结果（ok:false 就是失败态），不联网、不落盘。 */
export function applyUpdateResult(result) {
  if (result && result.ok === false) {
    state.status = 'error';
    state.error = result.error || '';
    state.reason = result.reason || '';
    state.checkedAt = result.checkedAt || Date.now();
    emit();
    return getUpdateState();
  }
  state.status = 'ok';
  state.result = result || null;
  state.error = '';
  state.reason = '';
  state.checkedAt = (result && result.checkedAt) || Date.now();
  emit();
  return getUpdateState();
}

function dialogHostBusy(host) {
  return !host || !host.hidden || host.childElementCount > 0;
}

function rememberNotice(version) {
  if (!storeRef) return;
  try {
    storeRef.commit('update:notice', (d) => {
      if (!d.settings.ui) d.settings.ui = {};
      d.settings.ui.lastUpdateNotice = version || '';
    });
  } catch (e) { /* 标记失败只是下次还会提示 */ }
}

function openRelease(url) {
  const target = url || 'https://github.com/divingmiao/TomaPlan/releases/latest';
  if (window.ff && typeof window.ff.openExternal === 'function') {
    window.ff.openExternal(target);
  } else {
    try { window.open(target, '_blank', 'noopener'); } catch (e) { /* 忽略 */ }
  }
}

/** 把「发现新版本」的弹窗摆到 #dialog-host 上；宿主忙（礼物 / 节日问候在显示）时返回 false。 */
export function showUpdateNotice({ onClose = null } = {}) {
  const res = state.result;
  if (!res || !res.latest || !res.latest.version) return false;
  const host = document.getElementById('dialog-host');
  if (dialogHostBusy(host)) return false;
  host.innerHTML = '';

  const latestVer = res.latest.version;
  const currentVer = res.current || '';
  let closed = false;

  const closeBtn = el('button', { class: 'gift-close', title: '关闭', 'aria-label': '关闭', html: icon('close') });
  const laterBtn = el('button', { class: 'btn btn-sm', text: '以后再说' });
  const goBtn = el('button', { class: 'btn btn-primary btn-sm', text: '去下载' });

  const close = (remember) => {
    if (closed) return;
    closed = true;
    host.hidden = true;
    host.innerHTML = '';
    document.removeEventListener('keydown', onKey);
    if (remember) rememberNotice(latestVer);
    if (typeof onClose === 'function') setTimeout(() => { try { onClose(); } catch (e) { /* 忽略 */ } }, 0);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(true); }
  };
  closeBtn.addEventListener('click', () => close(true));
  laterBtn.addEventListener('click', () => close(true));
  goBtn.addEventListener('click', () => {
    openRelease(res.latest.downloadUrl || res.latest.pageUrl);
    close(true);
  });

  const row = (k, v) => el('div', { class: 'update-row' }, [
    el('span', { class: 'update-row-key', text: k }),
    el('span', { class: 'update-row-val', text: v }),
  ]);

  const dlg = el('div', { class: 'dialog festival-greet-dialog update-dialog' }, [
    closeBtn,
    el('div', { class: 'festival-greet-head' }, [
      el('span', { class: 'festival-greet-ico', html: icon('download') }),
      el('div', { class: 'festival-greet-head-text' }, [
        el('span', { class: 'festival-greet-kicker', text: '版本更新' }),
        el('h3', { text: '有新版本可用' }),
      ]),
    ]),
    el('div', { class: 'update-rows' }, [
      row('当前版本', currentVer || '—'),
      row('最新版本', latestVer),
    ]),
    el('p', { class: 'festival-greet-body update-body', text: '更新包在 GitHub Releases 上；下载后解压替换，记录不受影响。想留在这一版也完全没问题，点「以后再说」即可。' }),
    el('div', { class: 'dialog-actions' }, [laterBtn, goBtn]),
  ]);

  host.append(dlg);
  host.hidden = false;
  document.addEventListener('keydown', onKey);
  setTimeout(() => goBtn.focus(), 30);
  return true;
}

/**
 * 等 #dialog-host 空下来再提示更新：每日礼物、节日问候、首次引导都关掉之后才轮到它。
 * 同一个版本只提示一次（记在 settings.ui.lastUpdateNotice），下次换新版才会再弹。
 */
export function scheduleUpdateNotice({ delay = 1200, tries = 60 } = {}) {
  let left = tries;
  const tick = () => {
    if (left-- <= 0) return;
    if (state.status === 'idle' || state.status === 'checking') { setTimeout(tick, 400); return; }
    if (state.status !== 'ok' || !state.result || !state.result.hasUpdate) return;
    const version = (state.result.latest && state.result.latest.version) || '';
    if (!version) return;
    let seen = '';
    try { seen = (storeRef && storeRef.get().settings.ui.lastUpdateNotice) || ''; } catch (e) { seen = ''; }
    if (seen === version) return;
    const host = document.getElementById('dialog-host');
    if (dialogHostBusy(host)) { setTimeout(tick, 400); return; }
    if (!showUpdateNotice()) setTimeout(tick, 400);
  };
  setTimeout(tick, delay);
}
