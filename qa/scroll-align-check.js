// 时间轴「对准此刻 / 不打扰手动浏览」与保活页滚动位置保持的运行时验证。
// A) 设置页滚到 700，切走再切回，滚动位置应保持。
// B) 打开日历时现在线在视口里。
// C) 手动把时间轴拖到顶（只改 scrollTop，等同拖滚动条）后过一整轮 20s 定时器，不应被拽回此刻。
// D) 切到别的页面再切回，应重新对准此刻。
(async () => {
  const reg = window.__ff.registry;
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const host = document.getElementById('page-host');
  const checks = [];
  const add = (name, ok, extra) => checks.push({ name, ok: !!ok, extra: extra == null ? '' : String(extra) });

  const tl = () => document.querySelector('.tl-scroll');
  const readTop = () => { const s = tl(); return s ? Math.round(s.scrollTop) : null; };
  const readNowOffset = () => {
    const s = tl();
    const line = s && s.querySelector('.tl-now');
    if (!s || !line) return null;
    return Math.round(line.getBoundingClientRect().top - s.getBoundingClientRect().top);
  };
  const inView = (off, ch) => off !== null && off >= 0 && off <= ch;

  // A) 设置页滚动位置
  reg.activate('settings');
  await sleep(600);
  host.scrollTop = 700;
  await sleep(120);
  const before = Math.round(host.scrollTop);
  reg.activate('tasks');
  await sleep(400);
  reg.activate('settings');
  await sleep(600);
  const after = Math.round(host.scrollTop);
  add('设置页滚到 700 后切走再切回，位置保持', before > 600 && after === before, before + ' -> ' + after);

  // B) 首次打开日历对准此刻
  reg.activate('calendar');
  await sleep(1000);
  const ch = tl() ? tl().clientHeight : 0;
  const openTop = readTop();
  const openOff = readNowOffset();
  add('打开日历时「现在」线在视口里', openTop > 0 && inView(openOff, ch), 'top=' + openTop + ' off=' + openOff + '/' + ch);

  // C) 手动滚到顶后，20s 定时器不抢
  if (tl()) tl().scrollTop = 0;
  await sleep(250);
  const at0 = readTop();
  await sleep(21000);
  const afterTick = readTop();
  add('手动滚到顶后过一轮定时器仍停在原处', at0 === 0 && afterTick === 0, at0 + ' -> ' + afterTick);

  // D) 切走再切回重新对准
  reg.activate('tasks');
  await sleep(500);
  reg.activate('calendar');
  await sleep(1200);
  const reopenTop = readTop();
  const reopenOff = readNowOffset();
  add('切走再切回重新对准此刻', reopenTop > 0 && inView(reopenOff, ch), 'top=' + reopenTop + ' off=' + reopenOff);

  // 只留一个时间轴容器，别出现叠加副本
  add('页面里只有一份时间轴容器', document.querySelectorAll('.tl-scroll').length === 1, document.querySelectorAll('.tl-scroll').length);

  const fails = checks.filter(c => !c.ok);
  console.log('EVAL_RESULT ' + JSON.stringify({ ok: fails.length === 0, checks }));
})();
