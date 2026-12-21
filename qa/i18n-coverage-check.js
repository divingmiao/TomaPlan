// 英文覆盖率扫描：切到英文后逐页统计「还剩下的中文」，用于补词条。
// 它不是发布门槛，而是维护工具：samples 里就是下一批要翻译的原句。
(async () => {
  const ff = window.__ff;
  const wait = (ms) => new Promise(r => setTimeout(r, ms));

  const CJK = /[\u4e00-\u9fa5]/;
  function collect(root) {
    const hits = new Map();
    if (!root) return [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        let p = n.parentElement;
        while (p && p !== document.body) {
          const tag = p.tagName;
          if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA') return NodeFilter.FILTER_REJECT;
          if (p.hasAttribute && p.hasAttribute('data-i18n-skip')) return NodeFilter.FILTER_REJECT;
          p = p.parentElement;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let n;
    while ((n = walker.nextNode())) {
      const v = (n.nodeValue || '').trim();
      if (!v || !CJK.test(v)) continue;
      hits.set(v, (hits.get(v) || 0) + 1);
    }
    return [...hits.entries()].map(([text, n]) => ({ text, n }));
  }

  const before = {
    htmlLang: document.documentElement.lang,
    navSample: (document.querySelector('.nav-item .nav-text span') || {}).textContent || '',
  };

  // 切到英文（走设置页同一套写入口径）
  ff.store.commit('settings:app', (d) => { d.settings.app.lang = 'en'; });
  ff.bus.emit('settings:app');
  await wait(400);

  const after = {
    htmlLang: document.documentElement.lang,
    dataLang: document.documentElement.dataset.lang,
    stored: ff.store.get().settings.app.lang,
    navSample: (document.querySelector('.nav-item .nav-text span') || {}).textContent || '',
    navTexts: [...document.querySelectorAll('.nav-item .nav-text span')].map(x => x.textContent),
    brandSub: (document.querySelector('.brand-text span') || {}).textContent || '',
  };

  const pages = {};
  const ids = ff.registry.navIds();
  for (const id of ids) {
    try {
      ff.registry.activate(id);
    } catch (e) { /* 单个页面失败不影响其他页 */ }
    await wait(520);
    const host = document.getElementById('page-host');
    const bad = collect(host);
    pages[id] = {
      total: bad.reduce((s, x) => s + x.n, 0),
      unique: bad.length,
      samples: bad.sort((a, b) => b.n - a.n).slice(0, 80).map(x => x.text.length > 120 ? x.text.slice(0, 120) + '…' : x.text),
    };
  }

  const shell = collect(document.getElementById('sidebar')).concat(collect(document.getElementById('toast-host')));

  return {
    ok: after.htmlLang === 'en' && after.dataLang === 'en' && after.stored === 'en'
      && /[A-Za-z]/.test(after.navSample),
    before, after, shell, pages,
  };
})()
