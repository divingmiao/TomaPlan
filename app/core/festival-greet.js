// 节日 / 节气 / 元旦当天的一次问候：只在新的一天第一次打开时出现一次，
// 排在每日礼物之后（时序由 boot 负责），和礼物共用 #dialog-host。
// 数据源直接用 core/lunar.js 的 festivalInfo，不另维护一份日历。
import { el } from './dom.js';
import { icon } from './icons.js';
import { dateKey } from './time.js';
import { festivalInfo } from './lunar.js';

// 节日按语气分三组：团圆类说「吃好休息」，庆祝类说「玩得开心」，纪念类说「辛苦了」。
const FESTIVAL_TONE = {
  '春节': 'warm', '元宵节': 'warm', '除夕': 'warm', '小年': 'warm', '腊八节': 'warm',
  '中秋节': 'warm', '重阳节': 'warm', '端午节': 'warm', '中元节': 'warm', '龙抬头': 'warm',
  '情人节': 'joy', '七夕': 'joy', '平安夜': 'joy', '圣诞节': 'joy', '儿童节': 'joy', '青年节': 'joy', '愚人节': 'joy',
  '妇女节': 'honor', '植树节': 'honor', '劳动节': 'honor', '建党节': 'honor', '建军节': 'honor', '教师节': 'honor', '国庆节': 'honor',
};

const TONE_TEXT = {
  warm: '今天记得好好吃一顿，也给自己留一点休息的时间。',
  joy: '今天适合轻松一点，玩得开心，也别忘了早点休息。',
  honor: '认真生活的你值得被感谢，今天也给自己留一点空闲。',
};

// 节气按季节给不一样的身体提醒：转暖 / 变热 / 转凉 / 变冷。
const TERM_SEASON = {
  '立春': 'spring', '雨水': 'spring', '惊蛰': 'spring', '春分': 'spring', '清明': 'spring', '谷雨': 'spring',
  '立夏': 'summer', '小满': 'summer', '芒种': 'summer', '夏至': 'summer', '小暑': 'summer', '大暑': 'summer',
  '立秋': 'autumn', '处暑': 'autumn', '白露': 'autumn', '秋分': 'autumn', '寒露': 'autumn', '霜降': 'autumn',
  '立冬': 'winter', '小雪': 'winter', '大雪': 'winter', '冬至': 'winter', '小寒': 'winter', '大寒': 'winter',
};

const TERM_TEXT = {
  spring: '天气在转暖，早晚还凉，出门记得带件外套。',
  summer: '白天变长、天气也热，记得多喝水，别熬太晚。',
  autumn: '天气开始转凉，早晚添件衣服，早点休息。',
  winter: '天冷了，注意手脚保暖，也别忙到忘了吃饭。',
};

/** 这一天要问候什么：元旦 > 节日 > 节气；都不是就返回 null。 */
export function festivalGreeting(key = dateKey()) {
  let info = null;
  try { info = festivalInfo(key); } catch (e) { return null; }
  if (!info) return null;
  const name = (info.festivals && info.festivals[0]) || info.solarFestival || info.lunarFestival || '';
  if (name === '元旦') {
    return {
      key: 'newyear',
      title: name,
      kicker: '新的一年',
      body: '新的一年开始了。今天不用把安排排得太满，挑一件小事做完，就是很好的开头。',
    };
  }
  if (name) {
    const tone = FESTIVAL_TONE[name] || 'warm';
    return { key: 'festival', title: name, kicker: '节日快乐', body: TONE_TEXT[tone] };
  }
  // 清明是节气也是节日：不按「节气到了」的通用提醒走，单独一条把两种味道都带上
  if (info.solarTerm === '清明') {
    return {
      key: 'memorial',
      title: '清明',
      kicker: '清明 · 节气',
      body: '清明到了，风和雨都轻了下来。今天可以出门看看春天，也给心里留一点安静的时间；早晚还凉，记得带件外套。',
    };
  }
  if (info.solarTerm) {
    return {
      key: 'term',
      title: info.solarTerm,
      kicker: '节气到了',
      body: TERM_TEXT[TERM_SEASON[info.solarTerm] || 'spring'],
    };
  }
  return null;
}

function dialogHostBusy(host) {
  return !host || !host.hidden || host.childElementCount > 0;
}

/** 真正把问候弹出来；宿主忙（礼物 / 引导在显示）时返回 false，交给调用方重试。 */
export function showFestivalGreeting(greeting, { onClose = null } = {}) {
  const host = document.getElementById('dialog-host');
  if (!greeting || dialogHostBusy(host)) return false;
  host.innerHTML = '';

  const closeBtn = el('button', { class: 'gift-close', title: '关闭', 'aria-label': '关闭', html: icon('close') });
  const okBtn = el('button', { class: 'btn btn-primary btn-sm', text: '知道啦' });

  let closed = false;
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  };
  const close = () => {
    if (closed) return;
    closed = true;
    host.hidden = true;
    host.innerHTML = '';
    document.removeEventListener('keydown', onKey);
    if (typeof onClose === 'function') setTimeout(() => { try { onClose(); } catch (e) { /* 忽略 */ } }, 0);
  };
  closeBtn.addEventListener('click', close);
  okBtn.addEventListener('click', close);

  const dlg = el('div', { class: 'dialog festival-greet-dialog is-' + greeting.key }, [
    closeBtn,
    el('div', { class: 'festival-greet-head' }, [
      el('span', { class: 'festival-greet-ico', html: icon(greeting.key === 'term' ? 'sun' : 'spark') }),
      el('div', { class: 'festival-greet-head-text' }, [
        el('span', { class: 'festival-greet-kicker', text: greeting.kicker }),
        el('h3', { text: greeting.title }),
      ]),
    ]),
    el('p', { class: 'festival-greet-body', text: greeting.body }),
    el('div', { class: 'dialog-actions' }, [okBtn]),
  ]);

  host.append(dlg);
  host.hidden = false;
  document.addEventListener('keydown', onKey);
  setTimeout(() => okBtn.focus(), 30);
  return true;
}

/**
 * 每天第一次打开时调用。不写任何持久化数据，只读 store 里的「今天问候过」标记。
 * 自动化（qa / force）走 force 时不看日期。
 */
export function maybeShowFestivalGreeting({ store, qa = false, force = false } = {}) {
  if (!store) return { shown: false, reason: 'no-store' };
  if (!force && qa) return { shown: false, reason: 'qa' };
  const today = dateKey();
  let ui = {};
  try { ui = (store.get().settings && store.get().settings.ui) || {}; } catch (e) { ui = {}; }
  if (!force && ui.lastFestivalGreet === today) return { shown: false, reason: 'done' };
  const greeting = festivalGreeting(today);
  if (!greeting) return { shown: false, reason: 'no-greeting' };
  const ok = showFestivalGreeting(greeting, {
    onClose: () => {
      try {
        store.commit('festival:greet', (d) => {
          if (!d.settings.ui) d.settings.ui = {};
          d.settings.ui.lastFestivalGreet = today;
        });
      } catch (e) { /* 标记失败下次还会弹，不影响其它功能 */ }
    },
  });
  if (!ok) return { shown: false, reason: 'busy' };
  return { shown: true, greeting };
}

/**
 * 等 #dialog-host 空下来再弹节日问候：每日礼物 / 首次引导关掉之后才轮到它。
 * 轮询比「给礼物弹窗加回调」稳，礼物弹窗被任何途径关掉都能接上。
 */
export function scheduleFestivalGreeting({ store, delay = 500, tries = 90 } = {}) {
  let left = tries;
  const tick = () => {
    if (left-- <= 0) return;
    const host = document.getElementById('dialog-host');
    if (dialogHostBusy(host)) { setTimeout(tick, 400); return; }
    const r = maybeShowFestivalGreeting({ store });
    // 宿主空着但没弹（今天已经问候过 / 今天不是节日）：结束；
    // 若是被别的弹窗抢先占住，下一轮再看。
    if (!r.shown && r.reason === 'busy') setTimeout(tick, 400);
  };
  setTimeout(tick, delay);
}
