(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await sleep(1400);
  const card = document.querySelector('.seed-hero.is-bloom');
  const garden = window.__ff?.store?.get?.().garden || {};
  return {
    ok: !!card && !!card.textContent.includes('今天不再种第二株')
      && garden.daily?.harvested === true,
    cardText: card ? card.textContent : '',
    current: garden.current || null,
    harvested: garden.daily?.harvested || false,
    collectionCount: garden.collection?.find?.((x) => x.speciesId === 'autumn_非洲菊')?.count || 0,
  };
})()
