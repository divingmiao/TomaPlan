// 实验室 P1：流程模板、实验记录、仪器占用看板。
// 全部是本地记录，不写 sessions，不影响专注分钟，也不影响小森林。
import { clear, el } from '../../core/dom.js';

const MAX_PROTOCOLS = 20;
const MAX_STEPS = 12;
const MAX_EXPERIMENTS = 50;
const MAX_INSTRUMENTS = 30;
const STATUS_LABEL = { idle: '空闲', running: '运行中', dirty: '待清洗' };
const RECORD_LABEL = { running: '进行中', done: '已完成', failed: '失败' };

function uid(prefix) {
  return prefix + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

function minutesText(n) {
  const min = Math.max(0, Math.round(Number(n) || 0));
  if (min < 60) return min + ' 分钟';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h + ' 小时' + (m ? ' ' + m + ' 分钟' : '');
}

function elapsedText(startedAt, endedAt) {
  if (!startedAt) return '未计时';
  const end = endedAt || Date.now();
  return minutesText((end - startedAt) / 60000);
}

export function buildLab(ctx) {
  const lab = () => (ctx.data && ctx.data.tools && ctx.data.tools.lab) || {
    protocols: [], experiments: [], instruments: [],
  };

  function update(label, fn) {
    ctx.save(label, (d) => {
      if (!d.tools) d.tools = {};
      if (!d.tools.lab) d.tools.lab = { protocols: [], experiments: [], instruments: [] };
      fn(d.tools.lab);
    });
  }

  function toast(text, ms) {
    try { ctx.toast(text, ms); } catch (e) { /* 忽略 */ }
  }

  // ---------- 流程模板 ----------
  const pName = el('input', { class: 'input lab-input', type: 'text', maxlength: '40', placeholder: '流程名称，如：水稻采样', 'data-lab': 'protocol-name' });
  const pSteps = el('textarea', {
    class: 'input lab-textarea', rows: '3', maxlength: '800',
    placeholder: '每行一步：离心 10\n孵育 30\n检测 5',
    'data-lab': 'protocol-steps',
  });
  const pSave = el('button', { class: 'btn btn-primary btn-xs', type: 'button', text: '保存流程' });
  const pList = el('div', { class: 'lab-list', 'data-lab': 'protocol-list' });
  const pBlock = el('section', { class: 'lab-block' }, [
    el('div', { class: 'lab-block-head' }, [
      el('h4', { class: 'lab-block-title', text: '实验流程模板' }),
      el('span', { class: 'lab-block-sub', text: '把多步实验存成一套模板' }),
    ]),
    el('div', { class: 'lab-form' }, [pName, pSteps]),
    pList,
    el('div', { class: 'lab-actions' }, [pSave]),
  ]);

  // ---------- 实验记录 ----------
  const rTitle = el('input', { class: 'input lab-input', type: 'text', maxlength: '80', placeholder: '实验标题，如：批次 A 采样', 'data-lab': 'record-title' });
  const rBatch = el('input', { class: 'input lab-compact', type: 'text', maxlength: '40', placeholder: '批次 / 样品（可选）', 'data-lab': 'record-batch' });
  const rProtocol = el('select', { class: 'input lab-compact', 'data-lab': 'record-protocol' });
  const rStart = el('button', { class: 'btn btn-primary btn-xs', type: 'button', text: '开始记录' });
  const rList = el('div', { class: 'lab-list', 'data-lab': 'record-list' });
  const rBlock = el('section', { class: 'lab-block' }, [
    el('div', { class: 'lab-block-head' }, [
      el('h4', { class: 'lab-block-title', text: '实验记录' }),
      el('span', { class: 'lab-block-sub', text: '开始、完成或失败，形成可复盘记录' }),
    ]),
    el('div', { class: 'lab-form lab-record-form' }, [rTitle, rBatch, rProtocol]),
    rList,
    el('div', { class: 'lab-actions' }, [rStart]),
  ]);

  // ---------- 仪器占用 ----------
  const iName = el('input', { class: 'input lab-input', type: 'text', maxlength: '40', placeholder: '仪器名称，如：离心机 1 号', 'data-lab': 'instrument-name' });
  const iAdd = el('button', { class: 'btn btn-primary btn-xs', type: 'button', text: '添加仪器' });
  const iList = el('div', { class: 'lab-list', 'data-lab': 'instrument-list' });
  const iBlock = el('section', { class: 'lab-block' }, [
    el('div', { class: 'lab-block-head' }, [
      el('h4', { class: 'lab-block-title', text: '仪器占用看板' }),
      el('span', { class: 'lab-block-sub', text: '点状态按钮在 空闲 / 运行中 / 待清洗 间切换' }),
    ]),
    el('div', { class: 'lab-form' }, [
      iName,
      el('p', { class: 'lab-form-hint', text: '空闲 / 运行中 / 待清洗，点一下循环切换' }),
    ]),
    iList,
    el('div', { class: 'lab-actions' }, [iAdd]),
  ]);

  const root = el('div', { class: 'lab-p1', 'data-lab': 'root' }, [
    el('div', { class: 'lab-p1-head' }, [
      el('span', { class: 'lab-p1-kicker', text: 'LAB P1' }),
      el('span', { class: 'lab-p1-note', text: '流程、记录与仪器状态都只保存在本地，不计入专注。' }),
    ]),
    el('div', { class: 'lab-grid' }, [pBlock, rBlock, iBlock]),
  ]);

  function protocolOptions() {
    const selected = rProtocol.value;
    clear(rProtocol);
    rProtocol.append(el('option', { value: '', text: '不关联流程' }));
    for (const p of lab().protocols) {
      rProtocol.append(el('option', { value: p.id, text: p.name + ' · ' + p.steps.length + ' 步' }));
    }
    if ([...rProtocol.options].some((o) => o.value === selected)) rProtocol.value = selected;
  }

  function renderProtocols() {
    clear(pList);
    const protocols = lab().protocols;
    if (!protocols.length) {
      pList.append(el('p', { class: 'lab-empty', text: '还没有流程模板。先在上面写一套步骤。' }));
      return;
    }
    const count = el('span', { class: 'lab-count', text: protocols.length + ' / ' + MAX_PROTOCOLS });
    pList.append(count);
    for (const p of protocols) {
      const total = p.steps.reduce((n, s) => n + s.minutes, 0);
      const use = el('button', { class: 'btn btn-ghost btn-xs', type: 'button', text: '用于等待' });
      const del = el('button', { class: 'btn btn-ghost btn-xs lab-danger', type: 'button', text: '删除' });
      use.addEventListener('click', () => {
        const w = (ctx.data.tools && ctx.data.tools.wait) || {};
        if (w.status === 'running' || w.status === 'paused') {
          toast('等待闹钟正在使用中，先重置再套用流程');
          return;
        }
        ctx.save('lab:use-protocol', (d) => {
          if (!d.tools) d.tools = {};
          d.tools.wait = {
            name: p.name.slice(0, 30),
            durationMin: Math.max(1, Math.min(1440, total)),
            targetMs: Math.max(1, Math.min(1440, total)) * 60000,
            status: 'idle',
            baseMs: 0,
            startedAt: 0,
            doneAt: 0,
          };
        });
        toast('已把「' + p.name + '」设为等待闹钟，共 ' + minutesText(total));
      });
      del.addEventListener('click', async () => {
        const ok = await ctx.confirm({
          title: '删除流程模板？',
          body: '「' + p.name + '」会从模板列表移除，已开始的记录不受影响。',
          okText: '删除',
          danger: true,
        });
        if (!ok) return;
        update('lab:delete-protocol', (d) => {
          d.protocols = d.protocols.filter((x) => x.id !== p.id);
        });
      });
      pList.append(el('div', { class: 'lab-row lab-protocol-row', 'data-lab-protocol': p.id }, [
        el('div', { class: 'lab-row-main' }, [
          el('strong', { class: 'lab-row-title', text: p.name }),
          el('span', { class: 'lab-row-meta', text: p.steps.map((s) => s.name + ' ' + s.minutes + '分').join(' → ') + ' · 共 ' + minutesText(total) }),
        ]),
        el('div', { class: 'lab-row-actions' }, [use, del]),
      ]));
    }
  }

  function renderRecords() {
    clear(rList);
    const records = lab().experiments.slice().sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
    if (!records.length) {
      rList.append(el('p', { class: 'lab-empty', text: '还没有实验记录。开始一次记录后，这里会按时间倒序保存。' }));
      return;
    }
    rList.append(el('span', { class: 'lab-count', text: records.length + ' / ' + MAX_EXPERIMENTS }));
    const protocolName = (id) => (lab().protocols.find((p) => p.id === id) || {}).name || '';
    for (const r of records) {
      const actions = [];
      if (r.status === 'running') {
        const done = el('button', { class: 'btn btn-primary btn-xs', type: 'button', text: '完成' });
        const fail = el('button', { class: 'btn btn-ghost btn-xs lab-danger', type: 'button', text: '失败' });
        done.addEventListener('click', () => finishRecord(r.id, 'done'));
        fail.addEventListener('click', () => finishRecord(r.id, 'failed'));
        actions.push(done, fail);
      }
      const del = el('button', { class: 'btn btn-ghost btn-xs lab-danger', type: 'button', text: '删除' });
      del.addEventListener('click', async () => {
        const ok = await ctx.confirm({
          title: '删除实验记录？',
          body: '「' + r.title + '」删除后不可恢复。',
          okText: '删除',
          danger: true,
        });
        if (!ok) return;
        update('lab:delete-record', (d) => {
          d.experiments = d.experiments.filter((x) => x.id !== r.id);
        });
      });
      actions.push(del);
      rList.append(el('div', { class: 'lab-row lab-record-row is-' + r.status, 'data-lab-record': r.id }, [
        el('div', { class: 'lab-row-main' }, [
          el('div', { class: 'lab-row-heading' }, [
            el('strong', { class: 'lab-row-title', text: r.title }),
            el('span', { class: 'lab-status is-' + r.status, text: RECORD_LABEL[r.status] }),
          ]),
          el('span', { class: 'lab-row-meta', text: [r.batch, protocolName(r.protocolId)].filter(Boolean).join(' · ') || '未填写批次 / 流程' }),
        ]),
        el('span', {
          class: 'lab-row-time',
          'data-lab-start': String(r.startedAt || 0),
          'data-lab-end': String(r.endedAt || 0),
          text: elapsedText(r.startedAt, r.endedAt),
        }),
        el('div', { class: 'lab-row-actions' }, actions),
      ]));
    }
  }

  function renderInstruments() {
    clear(iList);
    const instruments = lab().instruments;
    if (!instruments.length) {
      iList.append(el('p', { class: 'lab-empty', text: '还没有登记仪器。添加一台后可以标记占用状态。' }));
      return;
    }
    iList.append(el('span', { class: 'lab-count', text: instruments.length + ' / ' + MAX_INSTRUMENTS }));
    for (const it of instruments) {
      const cycle = el('button', { class: 'btn btn-ghost btn-xs lab-status-btn', type: 'button', text: '切换状态' });
      const del = el('button', { class: 'btn btn-ghost btn-xs lab-danger', type: 'button', text: '删除' });
      cycle.addEventListener('click', () => {
        const next = it.status === 'idle' ? 'running' : it.status === 'running' ? 'dirty' : 'idle';
        update('lab:instrument-cycle', (d) => {
          const x = d.instruments.find((v) => v.id === it.id);
          if (!x) return;
          x.status = next;
          x.startedAt = next === 'running' ? Date.now() : 0;
          x.updatedAt = Date.now();
        });
        toast('「' + it.name + '」已切换为' + STATUS_LABEL[next]);
      });
      del.addEventListener('click', async () => {
        const ok = await ctx.confirm({
          title: '删除仪器？',
          body: '「' + it.name + '」会从看板移除。',
          okText: '删除',
          danger: true,
        });
        if (!ok) return;
        update('lab:delete-instrument', (d) => {
          d.instruments = d.instruments.filter((x) => x.id !== it.id);
        });
      });
      iList.append(el('div', { class: 'lab-row lab-instrument-row is-' + it.status, 'data-lab-instrument': it.id }, [
        el('div', { class: 'lab-row-main' }, [
          el('div', { class: 'lab-row-heading' }, [
            el('span', { class: 'lab-dot is-' + it.status }),
            el('strong', { class: 'lab-row-title', text: it.name }),
            el('span', { class: 'lab-status is-' + it.status, text: STATUS_LABEL[it.status] }),
          ]),
          el('span', {
            class: 'lab-row-meta',
            'data-lab-inst-start': String(it.startedAt || 0),
            text: it.status === 'running' ? '运行中 · ' + elapsedText(it.startedAt) : (it.note || '本地状态，仅自己可见'),
          }),
        ]),
        el('div', { class: 'lab-row-actions' }, [cycle, del]),
      ]));
    }
  }

  function renderAll() {
    protocolOptions();
    renderProtocols();
    renderRecords();
    renderInstruments();
  }

  function finishRecord(id, status) {
    update('lab:finish-record', (d) => {
      const r = d.experiments.find((x) => x.id === id);
      if (!r || r.status !== 'running') return;
      r.status = status;
      r.endedAt = Date.now();
    });
  }

  pSave.addEventListener('click', () => {
    const name = String(pName.value || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!name) { toast('先给流程起一个名字'); pName.focus(); return; }
    if (lab().protocols.length >= MAX_PROTOCOLS) { toast('流程模板最多 ' + MAX_PROTOCOLS + ' 个'); return; }
    const steps = [];
    for (const rawLine of String(pSteps.value || '').split(/\r?\n/)) {
      if (steps.length >= MAX_STEPS) break;
      const line = rawLine.trim();
      if (!line) continue;
      const match = line.match(/^(.+?)[：:\s]\s*(\d{1,4})\s*(?:分钟|min|m)?$/i);
      if (!match) continue;
      const stepName = match[1].replace(/[：:]/g, '').trim().slice(0, 40);
      const minutes = Math.max(1, Math.min(1440, Math.round(Number(match[2]))));
      if (stepName) steps.push({ name: stepName, minutes });
    }
    if (!steps.length) { toast('步骤格式：每行“名称 分钟”，例如“离心 10”'); pSteps.focus(); return; }
    update('lab:add-protocol', (d) => {
      d.protocols.unshift({ id: uid('p_'), name, steps, updatedAt: Date.now() });
      if (d.protocols.length > MAX_PROTOCOLS) d.protocols.length = MAX_PROTOCOLS;
    });
    pName.value = '';
    pSteps.value = '';
    toast('已保存流程「' + name + '」');
  });

  rStart.addEventListener('click', () => {
    const title = String(rTitle.value || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!title) { toast('先填写实验标题'); rTitle.focus(); return; }
    if (lab().experiments.length >= MAX_EXPERIMENTS) { toast('实验记录最多 ' + MAX_EXPERIMENTS + ' 条'); return; }
    update('lab:add-record', (d) => {
      d.experiments.unshift({
        id: uid('e_'),
        title,
        batch: String(rBatch.value || '').replace(/\s+/g, ' ').trim().slice(0, 40),
        protocolId: rProtocol.value || '',
        status: 'running',
        startedAt: Date.now(),
        endedAt: 0,
        note: '',
      });
      if (d.experiments.length > MAX_EXPERIMENTS) d.experiments.length = MAX_EXPERIMENTS;
    });
    rTitle.value = '';
    rBatch.value = '';
    toast('已开始记录「' + title + '」');
  });

  iAdd.addEventListener('click', () => {
    const name = String(iName.value || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!name) { toast('先填写仪器名称'); iName.focus(); return; }
    if (lab().instruments.length >= MAX_INSTRUMENTS) { toast('仪器最多 ' + MAX_INSTRUMENTS + ' 台'); return; }
    update('lab:add-instrument', (d) => {
      d.instruments.unshift({
        id: uid('i_'), name, status: 'idle', note: '', startedAt: 0, updatedAt: Date.now(),
      });
      if (d.instruments.length > MAX_INSTRUMENTS) d.instruments.length = MAX_INSTRUMENTS;
    });
    iName.value = '';
    toast('已添加仪器「' + name + '」');
  });

  // 进行中的记录和运行中的仪器只刷新时长文字，不重建列表，避免输入框和按钮失焦。
  let tickAt = 0;
  ctx.interval(() => {
    const now = Date.now();
    if (now - tickAt < 900) return;
    tickAt = now;
    for (const node of root.querySelectorAll('.lab-record-row.is-running .lab-row-time')) {
      const started = Number(node.dataset.labStart) || 0;
      const ended = Number(node.dataset.labEnd) || 0;
      if (started && !ended) node.textContent = elapsedText(started, 0);
    }
    for (const node of root.querySelectorAll('.lab-instrument-row.is-running .lab-row-meta')) {
      const started = Number(node.dataset.labInstStart) || 0;
      if (started) node.textContent = '运行中 · ' + elapsedText(started, 0);
    }
  }, 900);

  ctx.on('data', renderAll);
  renderAll();
  return root;
}
