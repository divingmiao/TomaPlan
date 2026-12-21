// 词条探针 4：热力图右上角那行「2026 年 · 下半年 · …」到底卡在哪一段。
(async () => {
  const i18n = await import('./core/i18n.js');
  const cases = [
    '2026 年', '下半年', '1 天有记录', '共 410 h',
    '2026 年 · 下半年', '1 天有记录 · 共 410 h',
    '2026 年 · 下半年 · 1 天有记录 · 共 410 h',
  ];
  return { checks: [{ name: 'probe4', pass: true, detail: '' }], out: cases.map(s => ({ zh: s, en: i18n.t(s) })) };
})();
