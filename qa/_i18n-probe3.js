// 词条探针 3：二分定位是哪一段让整句翻译整体失败。
(async () => {
  const i18n = await import('./core/i18n.js');
  const cases = [
    '进行中 0 个 · 明天 0 个 · 未完成 0 个',
    '进行中 0 个 · 明天 0 个 · 今日完成 0 个',
    '明天 0 个 · 未完成 0 个 · 今日完成 0 个',
    '未完成 0 个 · 今日完成 0 个',
    '明日 0 个',
    '进行中 0 个 · 明天 0 个 · 未完成 1 个 · 今日完成 0 个',
  ];
  return { checks: [{ name: 'probe3', pass: true, detail: '' }], out: cases.map(s => ({ zh: s, en: i18n.t(s) })) };
})();
