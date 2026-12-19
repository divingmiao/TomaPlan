// 第四座园（溪畔花圃）专项：
// 1) 数据层：四个园类型、同株可跨园各摆一次、溪畔花圃的槽位/类型校验、旧 decor 只回落花草花园；
// 2) 界面：切到溪畔花圃能渲染背景与植物、仓库文案按园的数量说话、左右箭头四个园循环、
//    深色模式下背景仍然是同一张图加暗色遮罩（不是白天亮草地）。
(async () => {
  const R = {};
  const { store, registry } = window.__ff;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const model = await import('app://local/core/model.js');
  const plants = await import('app://local/data/plants.js');

  const flower = plants.PLANTS.find((p) => p.type === 'flower');
  const tree = plants.PLANTS.find((p) => p.type === 'tree');
  const kindIds = Object.keys(plants.GARDEN_KINDS);

  R.kinds = kindIds;
  R.creek = plants.GARDEN_KINDS.creek || null;
  R.kindsOk = kindIds.length === 4
    && kindIds.includes('creek')
    && plants.GARDEN_KINDS.creek.type === 'flower'
    && plants.GARDEN_KINDS.creek.cells === plants.GARDEN_KINDS.flower.cells;

  const collection = [
    { speciesId: flower.id, count: 2 },
    { speciesId: tree.id, count: 1 },
  ];

  // 同一株花草在花草花园和溪畔花圃各摆一次：两份列表都要留住
  const both = model.normalizeData({
    garden: {
      collection,
      placed: {
        flower: [flower.id + '#0'],
        creek: [flower.id + '#0', flower.id + '#1'],
        tree: [],
        grove: [],
      },
      decor: [flower.id + '#0', flower.id + '#1'],
    },
  }).data.garden;
  R.placedBoth = both.placed;
  R.placedBothOk = both.placed.flower.length === 1
    && both.placed.creek.length === 2
    && both.decor.length === 3;

  // 溪畔花圃只收花草：树木 key、越界槽位都要被丢掉
  const guard = model.normalizeData({
    garden: {
      collection,
      placed: { flower: [], creek: [tree.id + '#0', flower.id + '#0'], tree: [], grove: [] },
      slots: {
        creek: {
          [flower.id + '#0']: 159,
          [flower.id + '#1']: 160,
          [tree.id + '#0']: 3,
        },
      },
    },
  }).data.garden;
  R.guardPlaced = guard.placed.creek;
  R.guardSlots = guard.slots.creek;
  R.guardOk = guard.placed.creek.length === 1
    && guard.placed.creek[0] === flower.id + '#0'
    && Object.keys(guard.slots.creek).length === 1
    && guard.slots.creek[flower.id + '#0'] === 159;

  // 旧存档只有 decor：花草仍只回落到花草花园，溪畔花圃留空等用户自己搬
  const legacy = model.normalizeData({
    garden: { collection, decor: [flower.id + '#0'] },
  }).data.garden;
  R.legacyPlaced = legacy.placed;
  R.legacyOk = legacy.placed.flower.length === 1 && legacy.placed.creek.length === 0;

  // ---- 界面 ----
  const now = Date.now();
  store.replace({}, 'qa-creek-reset');
  await sleep(300);
  const keys = [flower.id + '#0', flower.id + '#1'];
  store.commit('qa-creek-seed', (d) => {
    d.settings.ui.gardenTab = 'creek';
    d.garden.collection = [{ speciesId: flower.id, firstAt: now - 86400000, lastAt: now, totalMin: 120, count: 2 }];
    d.garden.placed = { flower: [], creek: keys.slice(), tree: [], grove: [] };
    d.garden.decor = keys.slice();
    d.garden.slots = { flower: {}, creek: { [keys[0]]: 0, [keys[1]]: 161 }, tree: {}, grove: {} };
  });
  await sleep(300);
  registry.activate('forest');

  const waitFor = async (fn, ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (fn()) return true; await sleep(200); }
    return false;
  };
  await waitFor(() => document.querySelector('.garden-scene.is-creek'), 12000);
  await sleep(900);

  const scene = document.querySelector('.garden-scene');
  const nameEl = document.querySelector('.garden-switch-name');
  const hintEl = document.querySelector('.garden-warehouse-hint');
  R.sceneClass = scene ? scene.className : '';
  R.gardenName = nameEl ? nameEl.textContent.trim() : '';
  R.hint = hintEl ? hintEl.textContent.trim() : '';
  R.plantCount = scene ? scene.querySelectorAll('.garden-plant').length : 0;
  const bg = scene ? getComputedStyle(scene).backgroundImage : '';
  R.lightBgHasCreek = bg.includes('creek-garden.png');

  const html = document.documentElement;
  const prevTheme = html.dataset.theme;
  html.dataset.theme = 'dark';
  await sleep(260);
  const darkBg = scene ? getComputedStyle(scene).backgroundImage : '';
  R.darkBgHasCreek = darkBg.includes('creek-garden.png');
  // 深色那条规则是「暗色渐变 + 同一张图」，浅色那条是「白色淡渐变」
  R.darkHasOverlay = /rgba\(8|rgba\(10|rgba\(11/.test(darkBg);
  html.dataset.theme = prevTheme || 'light';
  await sleep(200);

  // 几何必须和花草花园一模一样：切过去量第一个格子相对场景的位置，误差要 < 1px
  const cellBox = () => {
    const cells = document.querySelectorAll('.garden-scene .garden-plot');
    const c = cells[0];
    if (!c) return null;
    const a = c.getBoundingClientRect();
    const b = scene.getBoundingClientRect();
    return {
      count: cells.length,
      x: a.left - b.left,
      y: a.top - b.top,
      w: a.width,
      h: a.height,
      areaW: b.width,
      areaH: b.height,
    };
  };
  const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;
  const sameBox = (a, b) => !!a && !!b
    && a.count === b.count
    && near(a.x, b.x) && near(a.y, b.y)
    && near(a.w, b.w) && near(a.h, b.h);

  R.creekBox = cellBox();
  const navBtn = (label) => document.querySelector('.garden-switch-btn[aria-label="' + label + '"]');
  const toFlower = navBtn('上一个花园');
  if (toFlower) { toFlower.click(); await sleep(600); }
  R.flowerBox = cellBox();
  const toCreek = navBtn('下一个花园');
  if (toCreek) { toCreek.click(); await sleep(600); }
  R.backToCreekClass = (document.querySelector('.garden-scene') || {}).className || '';
  R.geometryOk = sameBox(R.creekBox, R.flowerBox)
    && R.backToCreekClass.includes('is-creek')
    && R.creekBox && R.creekBox.count === 160;

  // 左右箭头：四个园的名称循环一圈要能回到原点
  const readName = () => (document.querySelector('.garden-switch-name') || {}).textContent;
  const names = [readName()];
  const nextBtn = document.querySelector('.garden-switch-btn[aria-label="下一个花园"]');
  const prevBtn = document.querySelector('.garden-switch-btn[aria-label="上一个花园"]');
  for (let i = 0; i < 3 && nextBtn; i++) {
    nextBtn.click();
    await sleep(420);
    names.push(readName());
  }
  if (nextBtn) { nextBtn.click(); await sleep(420); names.push(readName()); }
  R.cycleNext = names;
  const cycleOk = names.length === 5
    && new Set(names.slice(0, 4)).size === 4
    && names[4] === names[0]
    && names[1] === '树木花园'
    && names.includes('溪畔花圃');

  // 反向：从花草花园往前一次应回到溪畔花圃（最后一个园）
  if (prevBtn) {
    // 此刻应已回到溪畔花圃
    prevBtn.click();
    await sleep(420);
  }
  const backName = readName();
  R.cyclePrevBack = backName;
  R.prevOk = !prevBtn || backName === '花草花园';

  R.uiOk = R.sceneClass.includes('is-creek')
    && R.gardenName === '溪畔花圃'
    && R.plantCount === 2
    && R.hint.includes('2座花草花园')
    && R.lightBgHasCreek
    && R.darkBgHasCreek
    && R.darkHasOverlay
    && R.geometryOk
    && cycleOk
    && R.prevOk;

  R.ok = R.kindsOk && R.placedBothOk && R.guardOk && R.legacyOk && R.uiOk;
  return R;
})();
