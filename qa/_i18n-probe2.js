// 词条探针 2：把整句拆成片段，找出到底哪一段没翻出来。
(async () => {
  const i18n = await import('./core/i18n.js');
  const cases = [
    '进行中', '个', '明天', '今日完成', '未完成',
    '进行中 0 个', '进行中 0 个 · 明天 0 个',
    '进行中 0 个 · 明天 0 个 · 未完成 0 个 · 今日完成 0 个',
  ];
  return { checks: [{ name: 'probe2', pass: true, detail: '' }], out: cases.map(s => ({ zh: s, en: i18n.t(s) })) };
})();
