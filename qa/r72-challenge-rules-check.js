/* 挑战规则调整：朝朝暮暮六档、C 赛季 VI 圣代树、赛季掉 3 段、夜猫子 18:00 起。 */
(async () => {
  const ff = window.__ff;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 10000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const v = fn();
      if (v) return v;
      await sleep(100);
    }
    return null;
  };
  const out = { ok: false, checks: [], errors: [] };
  const check = (name, pass, detail) => {
    out.checks.push({ name, pass: !!pass, detail });
    if (!pass) out.errors.push({ name, detail });
  };

  try {
    const C = await import(new URL('app://local/data/challenges.js', location.href).href);
    const core = await import(new URL('app://local/core/challenge-core.js', location.href).href);

    // 1. 朝朝暮暮六档
    const streak = C.CHALLENGE_BY_ID.get('streak');
    const streakRows = (streak?.tiers || []).map((t) => ({
      id: t.id,
      threshold: t.threshold,
      type: t.reward?.type,
      speciesId: t.reward?.speciesId || '',
      count: t.reward?.count || 0,
    }));
    check('streak-six-tiers', streakRows.length === 6, streakRows);
    check('streak-thresholds', JSON.stringify(streakRows.map((t) => t.threshold)) === JSON.stringify([31, 62, 93, 124, 155, 186]), streakRows);
    check('streak-reward-sequence', JSON.stringify(streakRows.map((t) => t.type + ':' + (t.speciesId || t.count)))
      === JSON.stringify([
        'gift:5',
        'plant:special_糖果树',
        'gift:8',
        'plant:special_布谷鸟钟',
        'gift:12',
        'plant:special_Lumine',
      ]), streakRows);
    check('streak-copy-six-months', (C.CHALLENGE_CONTENT.streak.summary || '').includes('六档')
      && (C.CHALLENGE_CONTENT.streak.summary || '').includes('186 天'), C.CHALLENGE_CONTENT.streak.summary);

    // 2. 圣代树改为赛季 C 的 VI 奖励：圣代树种子 + 5 份礼物
    const cvi = C.RANK_SEASONS.find((s) => s.id === 'C')?.tiers.find((t) => t.id === 'VI');
    check('season-c-vi-sundae', cvi?.reward?.type === 'plant'
      && cvi?.reward?.speciesId === 'special_圣代树' && Number(cvi?.reward?.bonusGift) === 5, cvi?.reward);
    const bvi = C.RANK_SEASONS.find((s) => s.id === 'B')?.tiers.find((t) => t.id === 'VI');
    check('season-b-vi-unchanged', bvi?.reward?.type === 'gift' && Number(bvi?.reward?.count) === 12
      && Number(bvi?.reward?.bonusGift) === 5, bvi?.reward);

    // 3. 夜猫子 18:00–次日 05:00
    const night = C.CHALLENGE_BY_ID.get('night-owl');
    check('night-owl-start-18', Number(night?.window?.startHour) === 18 && Number(night?.window?.endHour) === 5, night?.window);
    const sessionAt = (hour, minute = 0) => ({
      kind: 'focus',
      start: new Date(2026, 6, 15, hour, minute, 0, 0).getTime(),
      min: 60,
      completed: true,
    });
    check('night-owl-18-counts', core.sessionCountsInClockWindow(sessionAt(18, 30), 18, 5) === true, '18:30');
    check('night-owl-17-not-counts', core.sessionCountsInClockWindow(sessionAt(16, 30), 18, 5) === false, '16:30');

    // 4. 赛季继承：上季最终段位掉 3 段，最低 I
    const seasonNow = new Date('2026-12-07T12:00:00+08:00').getTime();
    const rankData = (minutes) => ({
      sessions: minutes > 0 ? [{
        kind: 'focus',
        start: new Date('2026-10-01T08:00:00+08:00').getTime(),
        min: minutes,
        completed: true,
      }] : [],
      garden: { challenges: { records: {}, pending: [], bestStreak: 0, bestStreakAt: 0 } },
    });
    const rankOf = (minutes) => core.evaluateChallenge('rank', rankData(minutes), seasonNow);

    const drop8 = rankOf(410 * 60);
    check('rank-viii-to-v', drop8.rankInheritance?.previousTier?.id === 'VIII'
      && drop8.rankInheritance?.entryTier?.id === 'V' && drop8.currentTier?.id === 'V'
      && drop8.rankInheritance?.dropped === 3, {
      prev: drop8.rankInheritance?.previousTier?.id,
      entry: drop8.rankInheritance?.entryTier?.id,
      current: drop8.currentTier?.id,
      dropped: drop8.rankInheritance?.dropped,
    });
    check('rank-inherited-claimable', drop8.tiers.find((t) => t.id === 'II')?.inherited === true
      && drop8.tiers.find((t) => t.id === 'II')?.claimable === true, drop8.tiers.find((t) => t.id === 'II'));

    const drop2 = rankOf(100 * 60);
    check('rank-floor-i', drop2.rankInheritance?.previousTier?.id === 'II'
      && drop2.rankInheritance?.entryTier?.id === 'I' && drop2.currentTier?.id === 'I', {
      prev: drop2.rankInheritance?.previousTier?.id,
      entry: drop2.rankInheritance?.entryTier?.id,
      current: drop2.currentTier?.id,
    });

    const fresh = rankOf(0);
    check('rank-new-player-zero', fresh.rankInheritance?.previousTier?.id === '0'
      && fresh.rankInheritance?.entryTier?.id === '0' && fresh.currentTier?.id === '0', {
      prev: fresh.rankInheritance?.previousTier?.id,
      entry: fresh.rankInheritance?.entryTier?.id,
      current: fresh.currentTier?.id,
    });

    // 5. UI：上季 VIII 410h → 本赛季起始 V，低档标继承且可领
    ff.registry.activate('forest');
    await sleep(650);
    const base = ff.store.get();
    const seasonSessions = (hours) => {
      const start = new Date('2026-10-01T08:00:00+08:00').getTime();
      const count = Math.ceil(hours * 60 / 600);
      return Array.from({ length: count }, (_, i) => ({
        kind: 'focus',
        start: start + i * 60000,
        min: 600,
        completed: true,
      }));
    };
    const setData = (sessions) => ff.store.replace({
      ...base,
      sessions,
      garden: {
        ...(base.garden || {}),
        challenges: { records: {}, pending: [], bestStreak: 0, bestStreakAt: 0 },
      },
    }, 'qa-r72-rules');
    const closeCenter = async () => {
      document.querySelector('.challenge-center-dialog .challenge-close')?.click();
      await sleep(220);
    };
    const openCenter = async () => {
      document.querySelector('[data-ref="challengeBtn"]')?.click();
      return waitFor(() => document.querySelector('.challenge-center-dialog'), 6000);
    };

    setData(seasonSessions(410));
    await sleep(500);
    const dlg = await openCenter();
    await sleep(300);
    const currentStep = dlg?.querySelector('.rank-step.is-current')?.textContent?.trim() || '';
    const inheritedSteps = dlg?.querySelectorAll('.rank-step.is-inherited').length || 0;
    const heroText = dlg?.querySelector('.challenge-rank-value')?.textContent || '';
    const row2 = dlg?.querySelector('[data-rank-claim="II"]')?.closest('.rank-row');
    const row2Text = row2?.textContent || '';
    const row2Btn = row2?.querySelector('button');
    check('ui-rank-entry-v', currentStep === 'V', { currentStep, inheritedSteps });
    check('ui-rank-inherit-note', heroText.includes('起始 V') && heroText.includes('上季 VIII'), heroText);
    check('ui-rank-inherited-row', inheritedSteps === 5 && row2Text.includes('继承段位')
      && row2Btn?.disabled === false && row2Btn?.textContent === '领取', {
      inheritedSteps,
      row2Text,
      row2Disabled: row2Btn?.disabled,
      row2TextBtn: row2Btn?.textContent,
    });
    await closeCenter();

    setData([]);
    await sleep(450);
    const dlg2 = await openCenter();
    await sleep(250);
    const freshStep = dlg2?.querySelector('.rank-step.is-current')?.textContent?.trim() || '';
    const freshInherited = dlg2?.querySelectorAll('.rank-step.is-inherited').length || 0;
    const freshHero = dlg2?.querySelector('.challenge-rank-value')?.textContent || '';
    check('ui-new-player-zero', freshStep === '0' && freshInherited === 0 && !freshHero.includes('起始'), {
      freshStep,
      freshInherited,
      freshHero,
    });
    await closeCenter();

    out.ok = out.errors.length === 0;
  } catch (err) {
    out.error = err && err.stack ? err.stack : String(err);
  }
  return out;
})()
