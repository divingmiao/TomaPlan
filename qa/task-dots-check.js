(async () => {
  const { registry, theme } = window.__ff;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  theme.apply('dark');
  registry.activate('tasks');
  await sleep(700);
  const dots = Array.from(document.querySelectorAll('.template-dot'));
  const styleOf = (el) => {
    const s = getComputedStyle(el);
    return {
      cls: el.className,
      w: s.width,
      h: s.height,
      bg: s.backgroundColor,
      border: s.borderTopWidth + ' ' + s.borderTopColor,
      shadow: s.boxShadow,
      after: getComputedStyle(el, '::after').content,
    };
  };
  return {
    ok: dots.length === 7 && dots.filter(d => d.classList.contains('is-done')).length === 3,
    count: dots.length,
    done: dots.filter(d => d.classList.contains('is-done')).length,
    open: dots.filter(d => d.classList.contains('is-open')).length,
    none: dots.filter(d => !d.classList.contains('is-done') && !d.classList.contains('is-open')).length,
    dots: dots.map(styleOf),
    theme: document.documentElement.dataset.theme,
    rowText: (document.querySelector('.template-recent') || {}).textContent || '',
  };
})()
