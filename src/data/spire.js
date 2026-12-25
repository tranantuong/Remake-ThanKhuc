export const SPIRE_CONFIG = {
  minDisplayFloors: 50,
  bossInterval: 5,
  maxPaidSweepsPerDay: 5,
  sweepRewardFactor: 0.6,
  sweepBaseGoldCost: 60,
  sweepGoldCostPerFloor: 15,
};

export function getLocalDateKey(now = Date.now()) {
  const d = new Date(now);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createSeededRng(seed) {
  let state = (Math.floor(Number(seed) || 1) * 1664525 + 1013904223) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const ENEMY_TEMPLATES = {
  goblin_raider: {
    baseName: 'Yêu Tinh Đột Kích',
    spriteKey: 'goblin_raider',
    archetype: 'goblin_raider',
    attackType: 'melee',
    element: 'earth',
    headHeight: 176,
    baseHp: 390,
    baseAtk: 56,
    baseDef: 18,
    baseCrit: 0.08,
    critDamage: 1.5,
    palette: {
      skin: '#5f8f47',
      armor: '#6b4f32',
      accent: '#c89b46',
      eye: '#ffe066',
      weapon: '#b8c0c8',
    },
  },
  orc_shaman: {
    baseName: 'Pháp Sư Thú Nhân',
    spriteKey: 'orc_shaman',
    archetype: 'orc_shaman',
    attackType: 'ranged',
    element: 'fire',
    headHeight: 200,
    baseHp: 430,
    baseAtk: 68,
    baseDef: 22,
    baseCrit: 0.1,
    critDamage: 1.55,
    palette: {
      skin: '#4f7a4b',
      armor: '#5b2833',
      accent: '#ff8a3d',
      eye: '#ff5252',
      weapon: '#ffaa44',
    },
  },
  skeleton_knight: {
    baseName: 'Kỵ Sĩ Khô Lâu',
    spriteKey: 'skeleton_knight',
    archetype: 'skeleton_knight',
    attackType: 'melee',
    element: 'dark',
    headHeight: 212,
    baseHp: 520,
    baseAtk: 64,
    baseDef: 30,
    baseCrit: 0.09,
    critDamage: 1.55,
    palette: {
      skin: '#d9d3c3',
      armor: '#3f4454',
      accent: '#7cd1ff',
      eye: '#59e0ff',
      weapon: '#9cb0c9',
    },
  },
};

const ENEMY_POOL = ['goblin_raider', 'orc_shaman', 'skeleton_knight'];

const BOSS_NAMES = [
  'Thủ Lĩnh Hắc Thiết',
  'Đại Tế Tư Vực Thẳm',
  'Bạo Chúa Dung Nham',
  'Ám Ảnh Cổ Vương',
  'Ma Tướng Malakor',
];

const SPIRE_THEMES = [
  {
    subtitle: 'Tầng Tháp Đá Cổ',
    bgFilter: 'saturate(0.95) brightness(0.86) contrast(1.06)',
    bgTint: 'rgba(34, 42, 78, 0.22)',
    spriteFilter: null,
    bgPalette: {
      skyTop: '#0d1020',
      skyMid: '#1f2340',
      skyBottom: '#3e2d48',
      horizonGlow: '#d1a25a',
      fog: 'rgba(130, 120, 180, 0.22)',
      groundTop: '#262436',
      groundBottom: '#110f1a',
      runeGlow: 'rgba(235, 198, 102, 0.36)',
    },
  },
  {
    subtitle: 'Hành Lang Lôi Điện',
    bgFilter: 'hue-rotate(36deg) saturate(1.08) brightness(0.82) contrast(1.1)',
    bgTint: 'rgba(54, 30, 118, 0.26)',
    spriteFilter: 'hue-rotate(32deg) saturate(1.15)',
    bgPalette: {
      skyTop: '#0a0b1f',
      skyMid: '#1d1c44',
      skyBottom: '#3e235c',
      horizonGlow: '#9d74ff',
      fog: 'rgba(128, 96, 200, 0.24)',
      groundTop: '#211c38',
      groundBottom: '#0e0b1a',
      runeGlow: 'rgba(160, 132, 255, 0.42)',
    },
  },
  {
    subtitle: 'Tầng Đầm Độc Bích Ngọc',
    bgFilter: 'hue-rotate(92deg) saturate(1.12) brightness(0.78) contrast(1.12)',
    bgTint: 'rgba(20, 88, 60, 0.26)',
    spriteFilter: 'hue-rotate(84deg) saturate(1.22)',
    bgPalette: {
      skyTop: '#061410',
      skyMid: '#122f26',
      skyBottom: '#214839',
      horizonGlow: '#52e0a8',
      fog: 'rgba(72, 180, 138, 0.22)',
      groundTop: '#1a2e26',
      groundBottom: '#091410',
      runeGlow: 'rgba(104, 240, 180, 0.38)',
    },
  },
  {
    subtitle: 'Đỉnh Luyện Ngục Hắc Hỏa',
    bgFilter: 'hue-rotate(-36deg) saturate(1.3) brightness(0.72) contrast(1.18)',
    bgTint: 'rgba(138, 26, 26, 0.3)',
    spriteFilter: 'hue-rotate(-30deg) saturate(1.35)',
    bgPalette: {
      skyTop: '#19060a',
      skyMid: '#361115',
      skyBottom: '#621d1a',
      horizonGlow: '#ff5e3a',
      fog: 'rgba(196, 62, 42, 0.28)',
      groundTop: '#2b1514',
      groundBottom: '#120607',
      runeGlow: 'rgba(255, 108, 68, 0.46)',
    },
  },
];

function getThemeForFloor(floorNumber) {
  const idx = Math.floor((Math.max(1, floorNumber) - 1) / 10) % SPIRE_THEMES.length;
  return SPIRE_THEMES[idx];
}

export function getSpireFloorRewards(floorNumber) {
  const floor = Math.max(1, Math.floor(Number(floorNumber) || 1));
  const isBossFloor = floor % SPIRE_CONFIG.bossInterval === 0;
  const f = floor - 1;

  const gold = Math.round((85 + f * 24) * (isBossFloor ? 1.5 : 1));
  const soul = Math.round((30 + f * 9) * (isBossFloor ? 1.45 : 1));
  const exp = Math.round((70 + f * 18) * (isBossFloor ? 1.45 : 1));

  const chestGold = Math.round((35 + f * 12) * (isBossFloor ? 2.1 : 1));
  const chestSoul = Math.round((20 + f * 6) * (isBossFloor ? 1.9 : 1));
  const chestName = isBossFloor ? 'Rương Hoàng Kim' : 'Rương Thí Luyện';
  const starStones = Math.round((40 + f * 5) * (isBossFloor ? 2 : 1));

  return {
    gold,
    soul,
    exp,
    starStones,
    chestName,
    chestGold,
    chestSoul,
    totalGold: gold + chestGold,
    totalSoul: soul + chestSoul,
    isBossFloor,
  };
}

export function generateSpireFloor(floorNumber) {
  const floor = Math.max(1, Math.floor(Number(floorNumber) || 1));
  const f = floor - 1;
  const isBossFloor = floor % SPIRE_CONFIG.bossInterval === 0;
  const rng = createSeededRng(floor * 97 + 13);
  const theme = getThemeForFloor(floor);

  const hpMult = Math.pow(1.135, f);
  const atkMult = Math.pow(1.105, f);
  const defMult = Math.pow(1.09, f);
  const critBonus = Math.min(0.45, f * 0.008);
  const difficultyIndex = Number(Math.pow(1.12, f).toFixed(2));
  const enemyLevel = Math.max(1, Math.round(1 + f * 0.65));

  const enemies = [];

  const createRegularEnemy = (key, slotIndex, posOverride = null, scaleBoost = 1) => {
    const tpl = ENEMY_TEMPLATES[key];
    const maxHp = Math.round(tpl.baseHp * hpMult * scaleBoost);
    const atk = Math.round(tpl.baseAtk * atkMult * scaleBoost);
    const def = Math.round(tpl.baseDef * defMult * scaleBoost);
    const critRate = Number(Math.min(0.65, tpl.baseCrit + critBonus).toFixed(3));
    const enemyObj = {
      id: `spire_${floor}_${key}_${slotIndex}`,
      name: `${tpl.baseName} (T.${floor})`,
      level: enemyLevel,
      maxHp,
      hp: maxHp,
      atk,
      def,
      critRate,
      critDamage: tpl.critDamage,
      headHeight: tpl.headHeight,
      slotIndex,
      spriteKey: tpl.spriteKey,
      spriteFilter: theme.spriteFilter,
      archetype: tpl.archetype,
      attackType: tpl.attackType,
      element: tpl.element,
      palette: { ...tpl.palette },
    };
    if (posOverride) {
      enemyObj.positionOverride = posOverride;
    }
    return enemyObj;
  };

  if (isBossFloor) {
    const bossIdx = Math.floor(floor / SPIRE_CONFIG.bossInterval - 1) % BOSS_NAMES.length;
    const guardA = ENEMY_POOL[Math.floor(rng() * ENEMY_POOL.length)];
    const guardB = ENEMY_POOL[Math.floor(rng() * ENEMY_POOL.length)];

    enemies.push(
      createRegularEnemy(guardA, 0, { x: 775, y: 552, scale: 0.86 }, 0.82)
    );

    const bossHp = Math.round(1280 * hpMult);
    const bossAtk = Math.round(92 * atkMult);
    const bossDef = Math.round(42 * defMult);
    const bossCrit = Number(Math.min(0.7, 0.14 + critBonus).toFixed(3));

    enemies.push({
      id: `spire_${floor}_boss`,
      name: `${BOSS_NAMES[bossIdx]} (T.${floor})`,
      level: enemyLevel + 2,
      isBoss: true,
      maxBreak: 100,
      maxHp: bossHp,
      hp: bossHp,
      atk: bossAtk,
      def: bossDef,
      critRate: bossCrit,
      critDamage: 1.65,
      maxRage: 100,
      rage: 40,
      ragePerTurn: 35,
      rageOnHit: 12,
      headHeight: 215,
      slotIndex: 1,
      positionOverride: { x: 965, y: 534, scale: 1.2 },
      spriteKey: 'boss_malakor',
      fallbackSpriteKey: 'skeleton_knight',
      fallbackSpriteFilter: 'hue-rotate(-46deg) saturate(1.48) contrast(1.15) brightness(0.92)',
      bossAuraColor: '#ff385c',
      archetype: 'dark_lord_boss',
      attackType: 'melee',
      specialSkillId: 'boss_cataclysm',
      element: 'dark',
      palette: {
        skin: '#f0cfd8',
        armor: '#330d1e',
        accent: '#ff385c',
        eye: '#ffea00',
        weapon: '#ff4d6d',
      },
    });

    enemies.push(
      createRegularEnemy(guardB, 2, { x: 1148, y: 552, scale: 0.86 }, 0.82)
    );
  } else if (floor === 1) {
    enemies.push(createRegularEnemy('goblin_raider', 0));
    enemies.push(createRegularEnemy('orc_shaman', 2));
  } else {
    for (let i = 0; i < 3; i += 1) {
      const picked = ENEMY_POOL[Math.floor(rng() * ENEMY_POOL.length)];
      const created = createRegularEnemy(picked, i);
      if (floor >= 3 && i === 1) {
        created.isElite = true;
        created.maxBreak = 60;
      }
      enemies.push(created);
    }
  }

  const rewards = getSpireFloorRewards(floor);
  const useVolcanoBg =
    floor >= 20 || (isBossFloor && floor >= 10) || Math.floor((floor - 1) / 10) % 4 === 3;

  return {
    id: `spire_floor_${floor}`,
    mode: 'spire',
    floorNumber: floor,
    number: floor,
    name: `Tháp Thí Luyện — Tầng ${floor}`,
    subtitle: isBossFloor ? `${theme.subtitle} • BOSS` : theme.subtitle,
    recommendedLevel: enemyLevel,
    isBossStage: isBossFloor,
    difficultyIndex,
    bgKey: useVolcanoBg ? 'volcano_sanctum' : 'stage_1',
    fallbackBgKey: 'stage_1',
    bgFilter: theme.bgFilter,
    bgTint: theme.bgTint,
    bgPalette: theme.bgPalette,
    rewards,
    enemies,
  };
}

export function getSpireDisplayFloorCount(maxSpireFloor = 0) {
  const safeMax = Math.max(0, Math.floor(Number(maxSpireFloor) || 0));
  return Math.max(SPIRE_CONFIG.minDisplayFloors, safeMax + 10);
}

export function getSpireSweepStatus(progress, now = Date.now()) {
  const maxFloor = Math.max(0, Math.floor(Number(progress?.maxSpireFloor) || 0));
  if (maxFloor < 1) {
    return {
      available: false,
      canSweep: false,
      isFree: true,
      costGold: 0,
      paidRemaining: SPIRE_CONFIG.maxPaidSweepsPerDay,
      maxPaidPerDay: SPIRE_CONFIG.maxPaidSweepsPerDay,
      targetFloor: 0,
      rewards: { gold: 0, soul: 0, exp: 0, starStones: 0, chestCount: 0 },
      reason: 'Hãy vượt qua Tầng 1 để mở khóa tính năng Càn Quét!',
    };
  }

  const todayKey = getLocalDateKey(now);
  const isFree = progress?.spireLastFreeSweepDate !== todayKey;
  const paidUsedToday =
    progress?.spireGoldSweepDate === todayKey
      ? Math.max(0, Math.floor(Number(progress?.spireGoldSweepsToday) || 0))
      : 0;
  const paidRemaining = Math.max(0, SPIRE_CONFIG.maxPaidSweepsPerDay - paidUsedToday);
  const costGold = isFree
    ? 0
    : SPIRE_CONFIG.sweepBaseGoldCost + maxFloor * SPIRE_CONFIG.sweepGoldCostPerFloor;

  let totalGold = 0;
  let totalSoul = 0;
  let totalExp = 0;
  let totalStarStones = 0;
  for (let floor = 1; floor <= maxFloor; floor += 1) {
    const rw = getSpireFloorRewards(floor);
    totalGold += Math.round(rw.totalGold * SPIRE_CONFIG.sweepRewardFactor);
    totalSoul += Math.round(rw.totalSoul * SPIRE_CONFIG.sweepRewardFactor);
    totalExp += Math.round(rw.exp * SPIRE_CONFIG.sweepRewardFactor);
    totalStarStones += Math.round((rw.starStones || 0) * SPIRE_CONFIG.sweepRewardFactor);
  }

  const canAfford = isFree || (progress?.gold || 0) >= costGold;
  const hasAttempt = isFree || paidRemaining > 0;
  const canSweep = hasAttempt && canAfford;

  let reason = '';
  if (!hasAttempt) {
    reason = 'Đã hết lượt càn quét hôm nay.';
  } else if (!canAfford) {
    reason = `Cần ${costGold} Vàng để càn quét thêm.`;
  }

  return {
    available: true,
    canSweep,
    isFree,
    costGold,
    paidRemaining,
    maxPaidPerDay: SPIRE_CONFIG.maxPaidSweepsPerDay,
    targetFloor: maxFloor,
    rewards: {
      gold: totalGold,
      soul: totalSoul,
      exp: totalExp,
      starStones: totalStarStones,
      chestCount: maxFloor,
    },
    reason,
  };
}
