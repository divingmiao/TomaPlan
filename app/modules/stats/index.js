// 统计复盘模块：全部数字从 sessions 现算，没有第二份统计存储。
import { el, clear, svg } from '../../core/dom.js';
import { icon } from '../../core/icons.js';
import {
  dateKey, lastNDays, humanDuration, humanDurationShort, keyToTime,
} from '../../core/time.js';
import {
  todayStats, weekStats, totalStats, streakDays, minutesByDay, heatLevel,
  tagStats, taskStats, slotStats, weekKeys,
} from '../../core/selectors.js';
import weeklyView from '../weekly/index.js';

// 热力图粒度：默认近半年（格子更大更好认），可切到近一年
const HEAT_RANGES = {
  26: '最近半年',
  52: '最近一年',
};

// 热力图五档：和 heatLevel 的 1–5 档一一对应，图例写这一档的下限。
const HEAT_LEGEND = [
  { lv: 1, text: '1h', tip: '达到 1 小时（不足 1 小时也归入此档）' },
  { lv: 2, text: '2h', tip: '达到 2 小时' },
  { lv: 3, text: '3h', tip: '达到 3 小时' },
  { lv: 4, text: '4h', tip: '达到 4 小时' },
  { lv: 5, text: '6h', tip: '达到 6 小时（6 小时以上同色）' },
];

// 连续色阶的锚点用原来的五档绿色：0 分钟保持中性底，1 分钟起进入第一档绿，
// 之后在五档之间连续插值，不再只剩五个硬切颜色，也不会出现大块近白格。
const HEAT_STOPS_LIGHT = ['#d8eed8', '#a8d8a9', '#6cb77c', '#357a4e', '#1f5534'];
const HEAT_STOPS_DARK = ['#2d4a35', '#3f704b', '#559764', '#74bd84', '#9edbae'];
const HEAT_ZERO = { light: '#eef3ec', dark: '#233128' };

function heatIntensity(minutes) {
  if (!minutes) return 0;
  if (minutes < 120) return 1 + (minutes - 1) / 119;
  if (minutes < 180) return 2 + (minutes - 120) / 60;
  if (minutes < 240) return 3 + (minutes - 180) / 60;
  if (minutes < 360) return 4 + (minutes - 240) / 120;
  return 5;
}

function mixHex(a, b, ratio) {
  const n = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [ar, ag, ab] = n(a);
  const [br, bg, bb] = n(b);
  const k = Math.max(0, Math.min(1, ratio));
  const c = (x, y) => Math.round(x + (y - x) * k).toString(16).padStart(2, '0');
  return '#' + c(ar, br) + c(ag, bg) + c(ab, bb);
}

function heatColor(minutes, dark) {
  if (!minutes) return dark ? HEAT_ZERO.dark : HEAT_ZERO.light;
  const stops = dark ? HEAT_STOPS_DARK : HEAT_STOPS_LIGHT;
  const t = heatIntensity(minutes);
  const i = Math.min(stops.length - 2, Math.max(0, Math.floor(t) - 1));
  return mixHex(stops[i], stops[i + 1], t - i - 1);
}


// 分类环图配色（最多 7 段，多出来的合并成「其他」）
const DONUT_COLORS = ['#357a4e', '#7cc78f', '#b9d98a', '#e4cd8b', '#d99b8f', '#9aa9c9', '#c9d6c4'];
const DONUT_RANGE_LABEL = { today: '今日', month: '本月', quarter: '本季', year: '今年' };


export default {
  id: 'stats',
  title: '统计',
  icon: 'chart',
  order: 3,
  canDisable: true,
  styles: ['./modules/stats/view.css', './modules/weekly/view.css'],

  mount(root, ctx) {
    let barDays = Number(ctx.ui.get('statsBarDays', 7)) === 14 ? 14 : 7;
    let heatWeeks = Number(ctx.ui.get('statsHeatWeeks', 26)) === 52 ? 52 : 26;
    let donutRange = ['today', 'month', 'quarter', 'year'].includes(ctx.ui.get('statsDonutRange', 'month'))
      ? ctx.ui.get('statsDonutRange', 'month') : 'month';
    let donutGroup = ['tag', 'task'].includes(ctx.ui.get('statsDonutGroup', 'tag'))
      ? ctx.ui.get('statsDonutGroup', 'tag') : 'tag';
    let slotRange = ['today', 'week'].includes(ctx.ui.get('statsSlotRange', 'week'))
      ? ctx.ui.get('statsSlotRange', 'week') : 'week';
    let distRange = ['all', 'week', 'month', 'quarter', 'year'].includes(ctx.ui.get('statsDistRange', 'all'))
      ? ctx.ui.get('statsDistRange', 'all') : 'all';
    let statsView = ['data', 'review'].includes(ctx.ui.get('statsView', 'data'))
      ? ctx.ui.get('statsView', 'data') : 'data';
    let tagFilter = String(ctx.ui.get('statsTagFilter', '') || '').slice(0, 12);
    let taskFilter = String(ctx.ui.get('statsTaskFilter', '') || '').slice(0, 120);
    const NONE = '__none__';

    const page = el('div', { class: 'page stats-page' });
    const dataPane = el('div', { class: 'stats-pane stats-data-pane', 'data-ref': 'dataPane' });
    const reviewPane = el('div', { class: 'stats-pane stats-review-pane', 'data-ref': 'reviewPane', hidden: true });
    root.append(page);
    page.append(
      el('header', { class: 'page-head page-head-row' }, [
        el('div', {}, [
          el('h1', { text: '统计' }),
          el('p', { text: '日常看数据，阶段看回顾。' }),
        ]),
        el('div', { class: 'seg stats-view-tabs', 'data-ref': 'viewTabs' }, [
          el('button', { dataset: { view: 'data' }, text: '数据统计' }),
          el('button', { dataset: { view: 'review' }, text: '阶段回顾' }),
        ]),
      ]),
      dataPane,
      reviewPane,
    );
    dataPane.append(
      el('div', { class: 'stats-filter card' }, [
        el('span', { class: 'stats-filter-label', text: '筛选' }),
        el('select', { class: 'select stats-filter-select', 'data-ref': 'filterTag', title: '按标签筛选统计' }),
        el('select', { class: 'select stats-filter-select stats-filter-task', 'data-ref': 'filterTask', title: '按任务筛选统计' }),
        el('button', {
          class: 'btn btn-ghost btn-sm stats-filter-clear',
          'data-ref': 'filterClear',
          text: '清除筛选',
          title: '恢复全部记录',
        }),
        el('span', { class: 'stats-filter-hint', 'data-ref': 'filterHint' }),
      ]),

      el('div', { class: 'stat-cards' }, [
        statCard('today', '今日专注', '分钟', icon('clock')),
        statCard('week', '本周专注', '分钟', icon('calendar')),
        statCard('count', '完成番茄', '个', icon('target')),
        statCard('streak', '连续专注', '天', icon('spark')),
      ]),

      el('div', { class: 'card card-pad chart-card' }, [
        el('div', { class: 'card-head' }, [
          el('h3', { class: 'card-title' }, [el('span', { html: icon('chart') }), el('span', { text: '每日专注时长' })]),
          el('div', { class: 'seg', 'data-ref': 'range' }, [
            el('button', { dataset: { d: '7' }, text: '近 7 天' }),
            el('button', { dataset: { d: '14' }, text: '近 14 天' }),
          ]),
        ]),
        el('div', { class: 'bars', 'data-ref': 'bars' }),
      ]),

      el('div', { class: 'card card-pad heat-card' }, [
        el('div', { class: 'card-head' }, [
          el('h3', { class: 'card-title' }, [el('span', { html: icon('calendar') }), el('span', { text: '专注热力图' })]),
          el('div', { class: 'seg', 'data-ref': 'heatRange' }, [
            el('button', { dataset: { w: '26' }, text: '近半年' }),
            el('button', { dataset: { w: '52' }, text: '近一年' }),
          ]),
          el('span', { class: 'card-sub', 'data-ref': 'heatSum', text: '' }),
        ]),
        el('div', { class: 'heat-body' }, [
          el('div', { class: 'heat-days', 'data-ref': 'heatDays' }),
          el('div', { class: 'heat-main' }, [
            el('div', { class: 'heat-months', 'data-ref': 'heatMonths' }),
            el('div', { class: 'heat-grid', 'data-ref': 'heat' }),
          ]),
        ]),
        el('div', { class: 'heat-legend' }, [
          el('span', { class: 'heat-legend-note', text: '少' }),
          el('i', { class: 'heat-legend-bar', title: '颜色越深，专注时间越长' }),
          el('span', { class: 'heat-legend-note', text: '多' }),
        ]),
      ]),

      el('div', { class: 'stats-duo' }, [
        el('div', { class: 'card card-pad donut-card' }, [
          el('div', { class: 'card-head donut-head' }, [
            el('h3', { class: 'card-title', 'data-ref': 'donutTitle' }, [el('span', { html: icon('chart') }), el('span', { text: '分类占比' })]),
            el('div', { class: 'seg seg-sm', 'data-ref': 'donutGroup' }, [
              el('button', { dataset: { gp: 'tag' }, text: '按标签' }),
              el('button', { dataset: { gp: 'task' }, text: '按任务' }),
            ]),
            el('div', { class: 'seg', 'data-ref': 'donutRange' }, [
              el('button', { dataset: { rg: 'today' }, text: '今日' }),
              el('button', { dataset: { rg: 'month' }, text: '本月' }),
              el('button', { dataset: { rg: 'quarter' }, text: '本季' }),
              el('button', { dataset: { rg: 'year' }, text: '今年' }),
            ]),
          ]),
          el('div', { class: 'donut-wrap' }, [
            el('div', { class: 'donut-ring', 'data-ref': 'donutRing' }),
            el('div', { class: 'donut-legend', 'data-ref': 'donutLegend' }),
          ]),
        ]),

        el('div', { class: 'card card-pad slot-card' }, [
          el('div', { class: 'card-head' }, [
            el('h3', { class: 'card-title' }, [el('span', { html: icon('clock') }), el('span', { text: '时段分布' })]),
            el('div', { class: 'seg', 'data-ref': 'slotRange' }, [
              el('button', { dataset: { rg: 'today' }, text: '今天' }),
              el('button', { dataset: { rg: 'week' }, text: '本周' }),
            ]),
          ]),
          el('div', { class: 'slot-list', 'data-ref': 'slots' }),
          el('p', { class: 'slot-insight', 'data-ref': 'slotInsight', text: '' }),
        ]),
      ]),

      el('div', { class: 'card card-pad dist-card' }, [
        el('div', { class: 'card-head' }, [
          el('h3', { class: 'card-title' }, [el('span', { html: icon('target') }), el('span', { text: '任务时间分布' })]),
          el('div', { class: 'seg', 'data-ref': 'distRange' }, [
            el('button', { dataset: { rg: 'all' }, text: '全部', title: '全部时间' }),
            el('button', { dataset: { rg: 'week' }, text: '本周', title: '本周' }),
            el('button', { dataset: { rg: 'month' }, text: '本月', title: '本月' }),
            el('button', { dataset: { rg: 'quarter' }, text: '本季度', title: '本季度' }),
            el('button', { dataset: { rg: 'year' }, text: '本年', title: '本年' }),
          ]),
          el('span', { class: 'card-sub', 'data-ref': 'total', text: '' }),
        ]),
        el('div', { class: 'dist-list', 'data-ref': 'dist' }),
      ]),
    );

    const refs = {
      viewTabs: root.querySelector('[data-ref="viewTabs"]'),
      dataPane,
      reviewPane,
      filterTag: root.querySelector('[data-ref="filterTag"]'),
      filterTask: root.querySelector('[data-ref="filterTask"]'),
      filterClear: root.querySelector('[data-ref="filterClear"]'),
      filterHint: root.querySelector('[data-ref="filterHint"]'),
      today: root.querySelector('[data-ref="today"]'),
      week: root.querySelector('[data-ref="week"]'),
      count: root.querySelector('[data-ref="count"]'),
      streak: root.querySelector('[data-ref="streak"]'),
      range: root.querySelector('[data-ref="range"]'),
      bars: root.querySelector('[data-ref="bars"]'),
      heat: root.querySelector('[data-ref="heat"]'),
      heatDays: root.querySelector('[data-ref="heatDays"]'),
      heatMonths: root.querySelector('[data-ref="heatMonths"]'),
      heatSum: root.querySelector('[data-ref="heatSum"]'),
      heatRange: root.querySelector('[data-ref="heatRange"]'),
      dist: root.querySelector('[data-ref="dist"]'),
      total: root.querySelector('[data-ref="total"]'),
      distRange: root.querySelector('[data-ref="distRange"]'),
      donutRange: root.querySelector('[data-ref="donutRange"]'),
      donutGroup: root.querySelector('[data-ref="donutGroup"]'),
      donutTitle: root.querySelector('[data-ref="donutTitle"]'),
      donutRing: root.querySelector('[data-ref="donutRing"]'),
      donutLegend: root.querySelector('[data-ref="donutLegend"]'),
      slotRange: root.querySelector('[data-ref="slotRange"]'),
      slots: root.querySelector('[data-ref="slots"]'),
      slotInsight: root.querySelector('[data-ref="slotInsight"]'),
    };

    // 统计页重绘只换局部内容，但浏览器偶发会重新挑滚动锚点；
    // 所有分段/筛选操作都把原 scrollTop 锁回去，避免用户点一下页面就自己动。
    const scrollHost = root.closest('#page-host');
    function keepScroll(fn) {
      if (!scrollHost) { fn(); return; }
      const top = scrollHost.scrollTop;
      fn();
      scrollHost.scrollTop = top;
      requestAnimationFrame(() => {
        if (scrollHost.isConnected) scrollHost.scrollTop = top;
      });
    }

    // 统计与阶段回顾共用一个导航页：数据看图表，回顾看一段时间的人和植物。
    // 回顾视图按需挂载，没切过去时不重复算一遍报告。
    let reviewMounted = false;
    function ensureReview() {
      if (reviewMounted) return;
      reviewMounted = true;
      weeklyView.mount(reviewPane, ctx, { embedded: true });
    }
    function syncView(top) {
      const review = statsView === 'review';
      refs.dataPane.hidden = review;
      refs.reviewPane.hidden = !review;
      for (const b of refs.viewTabs.children) b.classList.toggle('is-active', b.dataset.view === statsView);
      if (review) ensureReview();
      if (top && scrollHost) {
        scrollHost.scrollTop = 0;
        requestAnimationFrame(() => { if (scrollHost.isConnected) scrollHost.scrollTop = 0; });
      }
    }
    refs.viewTabs.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('button[data-view]') : null;
      if (!btn) return;
      const next = btn.dataset.view === 'review' ? 'review' : 'data';
      if (next === statsView) return;
      statsView = next;
      ctx.ui.set({ statsView });
      syncView(true);
    });

    // 点击分段按钮时不把焦点交给按钮：按钮若刚好贴着滚动容器上沿，
    // 浏览器会为了显示焦点自动把页面往下顶几像素，造成“点一下页面就动”的错觉。
    // 键盘 Tab 仍可正常聚焦，鼠标点击的 click 事件也不受影响。
    for (const seg of root.querySelectorAll('.seg')) {
      seg.addEventListener('mousedown', (e) => {
        if (e.target instanceof Element && e.target.closest('button')) e.preventDefault();
      });
    }

    refs.donutRange.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('button[data-rg]') : null;
      if (!btn) return;
      donutRange = btn.dataset.rg;
      keepScroll(() => ctx.ui.set({ statsDonutRange: donutRange }));
    });

    refs.donutGroup.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('button[data-gp]') : null;
      if (!btn) return;
      donutGroup = btn.dataset.gp;
      keepScroll(() => ctx.ui.set({ statsDonutGroup: donutGroup }));
    });

    refs.slotRange.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('button[data-rg]') : null;
      if (!btn) return;
      slotRange = btn.dataset.rg;
      keepScroll(() => ctx.ui.set({ statsSlotRange: slotRange }));
    });

    refs.distRange.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('button[data-rg]') : null;
      if (!btn) return;
      distRange = btn.dataset.rg;
      keepScroll(() => ctx.ui.set({ statsDistRange: distRange }));
    });

    refs.heatRange.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('button[data-w]') : null;
      if (!btn) return;
      heatWeeks = Number(btn.dataset.w);
      keepScroll(() => ctx.ui.set({ statsHeatWeeks: heatWeeks }));
    });

    refs.range.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('button[data-d]') : null;
      if (!btn) return;
      barDays = Number(btn.dataset.d);
      keepScroll(() => ctx.ui.set({ statsBarDays: barDays }));
    });

    refs.filterTag.addEventListener('change', () => {
      tagFilter = refs.filterTag.value || '';
      keepScroll(() => {
        ctx.ui.set({ statsTagFilter: tagFilter });
        render();
      });
    });

    refs.filterTask.addEventListener('change', () => {
      taskFilter = refs.filterTask.value || '';
      keepScroll(() => {
        ctx.ui.set({ statsTaskFilter: taskFilter });
        render();
      });
    });

    refs.filterClear.addEventListener('click', () => {
      if (!tagFilter && !taskFilter) return;
      tagFilter = '';
      taskFilter = '';
      keepScroll(() => {
        ctx.ui.set({ statsTagFilter: '', statsTaskFilter: '' });
        render();
      });
    });

    /** 与 selectors 的 tagStats / taskStats 保持同一口径：删掉任务的历史记录归「未指定」 */
    function taskNameOf(s, taskById) {
      const task = s.taskId ? taskById.get(s.taskId) : null;
      return s.taskTitle || (task && task.title) || '未指定任务';
    }

    function tagNameOf(s, taskById) {
      const task = s.taskId ? taskById.get(s.taskId) : null;
      return s.tag || (task && task.tag) || '未指定';
    }

    /** 只过滤专注段；休息段不参与统计，保留不影响任何数字 */
    function filteredData(data) {
      if (!tagFilter && !taskFilter) return data;
      const taskById = new Map((data.tasks || []).map(t => [t.id, t]));
      const sessions = data.sessions.filter(s => {
        if (s.kind !== 'focus') return true;
        if (tagFilter) {
          const tag = tagNameOf(s, taskById);
          if (tagFilter === NONE ? tag !== '未指定' : tag !== tagFilter) return false;
        }
        if (taskFilter) {
          const name = taskNameOf(s, taskById);
          if (taskFilter === NONE ? name !== '未指定任务' : name !== taskFilter) return false;
        }
        return true;
      });
      return { ...data, sessions };
    }

    function option(value, label) {
      return el('option', { value, text: label });
    }

    function fillFilterOptions(data) {
      const tagRows = tagStats(data, 0).tags;
      const taskRows = taskStats(data, 0).tasks;

      const tags = tagRows.map(x => x.tag).filter(x => x !== '未指定');
      const tasks = taskRows.map(x => x.task).filter(x => x !== '未指定任务');

      clear(refs.filterTag);
      refs.filterTag.append(option('', '全部标签'));
      for (const tag of tags) refs.filterTag.append(option(tag, tag));
      refs.filterTag.append(option(NONE, '未指定标签'));
      if (tagFilter && tagFilter !== NONE && !tags.includes(tagFilter)) {
        refs.filterTag.append(option(tagFilter, tagFilter + '（无记录）'));
      }
      refs.filterTag.value = tagFilter || '';

      clear(refs.filterTask);
      refs.filterTask.append(option('', '全部任务'));
      for (const task of tasks) refs.filterTask.append(option(task, task));
      refs.filterTask.append(option(NONE, '未指定任务'));
      if (taskFilter && taskFilter !== NONE && !tasks.includes(taskFilter)) {
        refs.filterTask.append(option(taskFilter, taskFilter + '（无记录）'));
      }
      refs.filterTask.value = taskFilter || '';

      const bits = [];
      if (tagFilter) bits.push('标签：' + (tagFilter === NONE ? '未指定' : tagFilter));
      if (taskFilter) bits.push('任务：' + (taskFilter === NONE ? '未指定' : taskFilter));
      refs.filterHint.textContent = bits.length
        ? '当前只统计 ' + bits.join(' · ') + ' 的专注记录'
        : '按标签或任务看整页数据；只影响统计页，不改动记录';
      refs.filterClear.disabled = !bits.length;
      refs.filterTask.classList.toggle('is-active', !!taskFilter);
      refs.filterTag.classList.toggle('is-active', !!tagFilter);
    }

    function render() {
      fillFilterOptions(ctx.data);
      const data = filteredData(ctx.data);
      const t = todayStats(data);
      const w = weekStats(data);
      const all = totalStats(data);

      refs.today.textContent = String(t.minutes);
      refs.week.textContent = String(w.minutes);
      refs.count.textContent = String(all.count);
      refs.streak.textContent = String(streakDays(data));

      for (const b of refs.range.children) b.classList.toggle('is-active', Number(b.dataset.d) === barDays);

      renderBars(data);
      renderHeat(data);
      renderDonut(data);
      renderSlots(data);
      renderDist(data);
    }

    function renderBars(data) {
      const { keys, map } = minutesByDay(data, dateKey(), barDays);
      const values = keys.map(k => map.get(k) || 0);
      const max = Math.max(60, ...values);

      clear(refs.bars);
      const total = values.reduce((a, b) => a + b, 0);
      for (let i = 0; i < keys.length; i++) {
        const min = values[i];
        const h = Math.max(min ? 4 : 2, Math.round((min / max) * 100));
        const isToday = keys[i] === dateKey();
        refs.bars.append(el('div', { class: 'bar-col' + (isToday ? ' is-today' : ''), title: keys[i] + '：' + humanDuration(min) }, [
          el('span', { class: 'bar-value', text: min ? humanDurationShort(min) : '' }),
          el('div', { class: 'bar-track' }, [
            el('div', { class: 'bar-fill' + (min ? '' : ' is-empty'), style: 'height:' + h + '%' }),
          ]),
          el('span', { class: 'bar-label', text: barDays <= 7 ? '周' + ['日', '一', '二', '三', '四', '五', '六'][new Date(keys[i].replace(/-/g, '/')).getDay()] : keys[i].slice(5).replace('-', '/') }),
        ]));
      }
      if (!total) {
        refs.bars.append(el('span', { class: 'bars-hint', text: '这 ' + barDays + ' 天还没有专注记录' }));
      }
    }

    function renderHeat(data) {
      const todayKey = dateKey();
      const heatLabel = HEAT_RANGES[heatWeeks] || HEAT_RANGES[26];
      const totalDays = heatWeeks * 7;
      const keys = lastNDays(totalDays, todayKey);

      // 对齐周一起始：算出起始日期需要前补几天
      const firstDow = new Date(keys[0].replace(/-/g, '/')).getDay(); // 0=周日
      const lead = (firstDow + 6) % 7; // 周日->6，周一->0
      const padded = [];
      for (let i = 0; i < lead; i++) padded.push(null);
      for (const k of keys) padded.push(k);

      const map = new Map();
      for (const s of data.sessions) {
        if (s.kind !== 'focus') continue;
        const k = dateKey(s.start);
        map.set(k, (map.get(k) || 0) + s.min);
      }

      clear(refs.heat);
      clear(refs.heatDays);
      clear(refs.heatMonths);
      // 每列一周，7 行（周一→周日），由 CSS 的 grid-auto-flow: column 完成排布
      const cols = Math.ceil(padded.length / 7);

      // 左侧星期标签（只在周一/三/五/日写字，避免挤）
      const DOW_LABEL = ['一', '', '三', '', '五', '', '日'];
      DOW_LABEL.forEach((t, i) => {
        refs.heatDays.append(el('span', { class: 'heat-day' + (i === 0 || i === 6 ? ' is-edge' : ''), text: t }));
      });

      // 顶部月份标签：每列取第一个有日期的格子，月份变了且间距够才写字
      let lastMonth = '';
      let lastLabelCol = -9;
      for (let c = 0; c < cols; c++) {
        let label = '';
        for (let r = 0; r < 7; r++) {
          const k = padded[c * 7 + r];
          if (!k) continue;
          const m = String(Number(k.slice(5, 7)));
          if (m !== lastMonth) {
            lastMonth = m;
            if (c - lastLabelCol >= 3) { label = m + '月'; lastLabelCol = c; }
          }
          break;
        }
        refs.heatMonths.append(el('span', { class: 'heat-month', text: label }));
      }

      for (let i = 0; i < cols * 7; i++) {
        const k = padded[i];
        if (!k) {
          refs.heat.append(el('i', { class: 'heat-cell is-blank' }));
          continue;
        }
        const min = map.get(k) || 0;
        const lv = heatLevel(min);
        const lvText = lv ? ' · 达到 ' + HEAT_LEGEND[lv - 1].text + ' 档' : '';
        const cell = el('i', {
          class: 'heat-cell' + (k === todayKey ? ' is-today' : ''),
          title: k + '：' + humanDuration(min) + lvText,
        });
        cell.style.setProperty('--heat-light', heatColor(min, false));
        cell.style.setProperty('--heat-dark', heatColor(min, true));
        refs.heat.append(cell);
      }

      const activeDays = keys.filter(k => (map.get(k) || 0) > 0).length;
      const sumMin = keys.reduce((a, k) => a + (map.get(k) || 0), 0);
      refs.heatSum.textContent = activeDays
        ? heatLabel + ' · ' + activeDays + ' 天有记录 · 共 ' + humanDuration(sumMin)
        : heatLabel + ' · 还没有记录';
      for (const b of refs.heatRange.children) b.classList.toggle('is-active', Number(b.dataset.w) === heatWeeks);
    }

    // ---------- 分类占比：按任务标签把时间分块 ----------
    function rangeStart(kind) {
      const d = new Date();
      if (kind === 'today') return keyToTime(dateKey());
      if (kind === 'week') return keyToTime(weekKeys()[0]);
      if (kind === 'month') return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
      if (kind === 'quarter') return new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1).getTime();
      return new Date(d.getFullYear(), 0, 1).getTime();
    }

    // 「今日」按自然日收口，手动补记的晚些时段也算进来，和日历里同一天的口径一致
    function rangeEnd(kind) {
      return kind === 'today' ? keyToTime(dateKey()) + 86400000 - 1 : Date.now();
    }

    function renderDonut(data) {
      for (const b of refs.donutRange.children) b.classList.toggle('is-active', b.dataset.rg === donutRange);
      for (const b of refs.donutGroup.children) b.classList.toggle('is-active', b.dataset.gp === donutGroup);
      if (refs.donutTitle && refs.donutTitle.lastElementChild) {
        refs.donutTitle.lastElementChild.textContent = donutGroup === 'task' ? '任务占比' : '分类占比';
      }
      clear(refs.donutRing);
      clear(refs.donutLegend);

      const from = rangeStart(donutRange);
      const to = rangeEnd(donutRange);
      const byTag = tagStats(data, from, to);
      const byTask = donutGroup === 'task' ? taskStats(data, from, to) : null;
      const total = byTask ? byTask.total : byTag.total;
      const rows = byTask
        ? byTask.tasks.map(t => ({ name: t.task, min: t.min }))
        : byTag.tags.map(t => ({ name: t.tag, min: t.min }));

      if (!total) {
        refs.donutRing.append(el('div', { class: 'donut-empty' }, [
          el('span', { html: icon('chart') }),
          el('strong', { text: '这段时间还没有记录' }),
          el('span', { text: donutGroup === 'task' ? '做一次专注并选上任务，这里会按任务分块' : '做一次专注，这里会按任务标签分块' }),
        ]));
        return;
      }

      // 最多画 6 段，剩下的合并成「其他」，避免图例挤成一片
      const parts = rows.slice(0, 6);
      const restMin = rows.slice(6).reduce((a, t) => a + t.min, 0);
      if (restMin) parts.push({ name: '其他', min: restMin });

      const C = 2 * Math.PI * 42;
      let offset = 0;
      let markup = '';
      parts.forEach((p, i) => {
        const len = (p.min / total) * C;
        const color = DONUT_COLORS[i % DONUT_COLORS.length];
        markup += '<circle class="donut-seg" cx="50" cy="50" r="42" fill="none" stroke="' + color
          + '" stroke-width="15" stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2)
          + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 50 50)"/>';
        offset += len;
      });
      refs.donutRing.append(svg(markup, { viewBox: '0 0 100 100', class: 'donut-svg' }));
      refs.donutRing.append(el('div', { class: 'donut-center' }, [
        el('strong', { class: 'num', text: humanDurationShort(total) }),
        el('span', { text: DONUT_RANGE_LABEL[donutRange] + '专注' }),
      ]));

      parts.forEach((p, i) => {
        const pct = Math.max(1, Math.round((p.min / total) * 100));
        refs.donutLegend.append(el('div', { class: 'donut-row' }, [
          el('i', { class: 'donut-dot', style: 'background:' + DONUT_COLORS[i % DONUT_COLORS.length] }),
          el('span', { class: 'donut-name', text: p.name, title: p.name }),
          el('span', { class: 'donut-pct num', text: pct + '%' }),
          el('span', { class: 'donut-min num', text: humanDurationShort(p.min) }),
        ]));
      });
    }

    // ---------- 时段分布：上午 / 下午 / 晚上 / 深夜 ----------
    function renderSlots(data) {
      for (const b of refs.slotRange.children) b.classList.toggle('is-active', b.dataset.rg === slotRange);
      const from = slotRange === 'today' ? keyToTime(dateKey()) : keyToTime(weekKeys()[0]);
      const { slots, total, peak } = slotStats(data, from, Date.now());

      clear(refs.slots);
      const max = Math.max(1, ...slots.map(s => s.min));
      slots.forEach(s => {
        const pct = total ? Math.round((s.min / total) * 100) : 0;
        refs.slots.append(el('div', { class: 'slot-row' }, [
          el('div', { class: 'slot-label' }, [
            el('strong', { text: s.label }),
            el('span', { text: s.hint }),
          ]),
          el('div', { class: 'slot-track' }, [
            el('div', { class: 'slot-fill' + (s.min ? '' : ' is-empty'), style: 'width:' + (s.min ? Math.max(6, Math.round((s.min / max) * 100)) : 0) + '%' }),
          ]),
          el('span', { class: 'slot-val num', text: s.min ? humanDurationShort(s.min) : '—', title: pct + '%' }),
        ]));
      });

      if (!total) {
        refs.slotInsight.textContent = (slotRange === 'today' ? '今天' : '本周') + '还没有专注记录，开一个番茄就能看到时段分布';
      } else {
        refs.slotInsight.textContent = (slotRange === 'today' ? '今天' : '本周') + '最常在「' + peak.label
          + '」专注：' + humanDuration(peak.min) + '，占 ' + Math.round((peak.min / total) * 100) + '%';
      }
    }


    function renderDist(data) {
      for (const b of refs.distRange.children) b.classList.toggle('is-active', b.dataset.rg === distRange);
      const from = distRange === 'all' ? 0 : rangeStart(distRange);
      const byTitle = new Map();
      const taskById = new Map((Array.isArray(data.tasks) ? data.tasks : []).map(t => [t.id, t]));
      for (const s of data.sessions) {
        if (s.kind !== 'focus') continue;
        if (s.start < from) continue;
        let label = s.taskTitle || '';
        if (s.taskId) {
          const task = taskById.get(s.taskId);
          label = task ? task.title : (s.taskTitle || '已删除的任务');
        }
        if (!label) label = '未指定任务';
        byTitle.set(label, (byTitle.get(label) || 0) + s.min);
      }

      const list = Array.from(byTitle.entries())
        .map(([title, min]) => ({ title, min }))
        .sort((a, b) => b.min - a.min)
        .slice(0, 6);

      clear(refs.dist);
      const total = Array.from(byTitle.values()).reduce((a, n) => a + n, 0);
      const rangeLabel = { all: '', week: '本周', month: '本月', quarter: '本季度', year: '本年' }[distRange];
      refs.total.textContent = total ? rangeLabel + '累计 ' + humanDuration(total) : '';

      if (!list.length) {
        refs.dist.append(el('div', { class: 'empty' }, [
          el('span', { html: icon('target') }),
          el('strong', { text: rangeLabel ? rangeLabel + '还没有专注记录' : '还没有专注记录' }),
          el('span', { text: '完成第一个番茄后，这里会显示时间花在了哪些任务上' }),
        ]));
        return;
      }

      const max = Math.max(...list.map(x => x.min), 1);
      for (const item of list) {
        refs.dist.append(el('div', { class: 'dist-row' }, [
          el('span', { class: 'dist-name', text: item.title, title: item.title }),
          el('div', { class: 'dist-track' }, [
            el('div', { class: 'dist-fill', style: 'width:' + Math.max(4, Math.round((item.min / max) * 100)) + '%' }),
          ]),
          el('span', { class: 'dist-val num', text: humanDurationShort(item.min) }),
        ]));
      }
    }

    ctx.on('data', render);
    render();
    syncView(false);
    return () => {
      if (!reviewMounted) return;
      try { weeklyView.unmount(); } catch (e) { /* 忽略分享层收尾失败 */ }
    };
  },
};

function statCard(refName, label, unit, ico) {
  return el('div', { class: 'card stat-card' }, [
    el('div', { class: 'stat-ico', html: ico }),
    el('div', { class: 'stat-body' }, [
      el('div', { class: 'stat-num' }, [
        el('strong', { class: 'num', dataset: { ref: refName }, text: '0' }),
        el('span', { class: 'stat-unit', text: unit }),
      ]),
      el('span', { class: 'stat-label', text: label }),
    ]),
  ]);
}
