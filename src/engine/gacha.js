import {
  BREAKTHROUGH_CONFIG,
  GACHA_CONFIG,
  RARITY_META,
  getSpiritsByRarity,
} from '../data/spirits.js';

export function getPullCost(count = 1) {
  const safeCount = Math.max(1, Math.floor(Number(count) || 1));
  return safeCount === 10 ? GACHA_CONFIG.tenCost : GACHA_CONFIG.singleCost * safeCount;
}

export function canAffordPull(progress, count = 1) {
  const stones = Math.max(0, Math.floor(Number(progress?.starStones) || 0));
  return stones >= getPullCost(count);
}

function rollBaseRarity() {
  const r = Math.random();
  if (r < GACHA_CONFIG.rates[5]) return 5;
  if (r < GACHA_CONFIG.rates[5] + GACHA_CONFIG.rates[4]) return 4;
  return 3;
}

function pickRandomSpirit(rarity) {
  const pool = getSpiritsByRarity(rarity);
  if (!pool.length) {
    const fallback = getSpiritsByRarity(3);
    return fallback[0];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export function executeGachaPull(progress, count = 1) {
  const pullCount = count === 10 ? 10 : 1;
  const cost = getPullCost(pullCount);
  const currentStones = Math.max(0, Math.floor(Number(progress?.starStones) || 0));

  if (currentStones < cost) {
    return {
      ok: false,
      reason: `Không đủ Tinh Thạch! Cần ${cost.toLocaleString('vi-VN')} Tinh Thạch.`,
    };
  }

  progress.starStones = currentStones - cost;
  if (!progress.ownedSpirits || typeof progress.ownedSpirits !== 'object') {
    progress.ownedSpirits = {};
  }
  progress.pityCount = Math.max(
    0,
    Math.min(GACHA_CONFIG.hardPity - 1, Math.floor(Number(progress.pityCount) || 0))
  );

  const results = [];
  let highestRarity = 3;
  let highestRaritySoFar = 0;
  let totalRefundStones = 0;

  for (let i = 0; i < pullCount; i += 1) {
    const nextPity = progress.pityCount + 1;
    let rarity = nextPity >= GACHA_CONFIG.hardPity ? 5 : rollBaseRarity();

    if (
      pullCount === 10 &&
      i === 9 &&
      highestRaritySoFar < GACHA_CONFIG.tenPullMinRarity &&
      rarity < GACHA_CONFIG.tenPullMinRarity
    ) {
      rarity = GACHA_CONFIG.tenPullMinRarity;
    }

    progress.pityCount = rarity === 5 ? 0 : nextPity;
    if (rarity > highestRaritySoFar) highestRaritySoFar = rarity;
    if (rarity > highestRarity) highestRarity = rarity;

    const spirit = pickRandomSpirit(rarity);
    const existing = progress.ownedSpirits[spirit.id];

    if (!existing) {
      progress.ownedSpirits[spirit.id] = { breakthrough: 0 };
      results.push({
        spirit,
        rarity,
        isNew: true,
        isDuplicate: false,
        isMaxRefund: false,
        refundStones: 0,
        breakthroughBefore: null,
        breakthroughAfter: 0,
        pityAfter: progress.pityCount,
      });
    } else {
      const before = Math.max(
        0,
        Math.min(BREAKTHROUGH_CONFIG.maxLevel, Math.floor(Number(existing.breakthrough) || 0))
      );
      if (before < BREAKTHROUGH_CONFIG.maxLevel) {
        const after = before + 1;
        progress.ownedSpirits[spirit.id] = { breakthrough: after };
        results.push({
          spirit,
          rarity,
          isNew: false,
          isDuplicate: true,
          isMaxRefund: false,
          refundStones: 0,
          breakthroughBefore: before,
          breakthroughAfter: after,
          pityAfter: progress.pityCount,
        });
      } else {
        const refund = RARITY_META[rarity]?.refundStones || 50;
        progress.starStones += refund;
        totalRefundStones += refund;
        results.push({
          spirit,
          rarity,
          isNew: false,
          isDuplicate: true,
          isMaxRefund: true,
          refundStones: refund,
          breakthroughBefore: BREAKTHROUGH_CONFIG.maxLevel,
          breakthroughAfter: BREAKTHROUGH_CONFIG.maxLevel,
          pityAfter: progress.pityCount,
        });
      }
    }
  }

  return {
    ok: true,
    count: pullCount,
    cost,
    highestRarity,
    totalRefundStones,
    results,
    pityCount: progress.pityCount,
    remainingStones: progress.starStones,
  };
}
