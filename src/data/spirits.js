export const MAX_EQUIPPED_SPIRITS = 1;

export const BREAKTHROUGH_CONFIG = {
  maxLevel: 5,
  statBonusPerLevel: 0.12,
  passiveBonusPerLevel: 0.10,
};

export const FUSION_CONFIG = {
  maxEnergy: 100,
  startEnergy: 0,
  durationTurns: 3,
  energyGain: {
    basicAttack: 15,
    skill: 20,
    damageTaken: 10,
    perfectParry: 25,
  },
  byRarity: {
    3: {
      atkPct: 0.25,
      defPct: 0.25,
      healPct: 0,
      doublePassive: false,
      summary: '+25% ATK & DEF trong 3 lượt',
    },
    4: {
      atkPct: 0.4,
      defPct: 0.4,
      healPct: 0.1,
      doublePassive: false,
      summary: '+40% ATK & DEF trong 3 lượt + Hồi ngay 10% HP',
    },
    5: {
      atkPct: 0.6,
      defPct: 0.6,
      healPct: 0.2,
      doublePassive: true,
      summary: '+60% ATK & DEF trong 3 lượt + Hồi ngay 20% HP + x2 hiệu quả Nội tại',
    },
  },
};

export const RARITY_META = {
  3: {
    stars: 3,
    code: 'R',
    label: '3★ Tiểu Tinh Linh',
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.55)',
    refundStones: 50,
  },
  4: {
    stars: 4,
    code: 'SR',
    label: '4★ Linh Thú',
    color: '#c084fc',
    glow: 'rgba(192, 132, 252, 0.65)',
    refundStones: 120,
  },
  5: {
    stars: 5,
    code: 'SSR',
    label: '5★ Thần Thú',
    color: '#f59e0b',
    glow: 'rgba(251, 191, 36, 0.85)',
    refundStones: 300,
  },
};

export const GACHA_CONFIG = {
  singleCost: 100,
  tenCost: 1000,
  starterStarStones: 1200,
  rates: {
    5: 0.03,
    4: 0.17,
    3: 0.8,
  },
  hardPity: 50,
  tenPullMinRarity: 4,
};

export const REMOVED_SPIRIT_REFUND_BASE = 120;

export const LEGACY_SPIRIT_ID_MAP = {
  // Legacy canonical IDs & removed dragon color variants -> fire_dragon
  solaris_ignis: 'fire_dragon',
  ice_dragon: 'fire_dragon',
  wind_dragon: 'fire_dragon',
  thunder_dragon: 'fire_dragon',
  water_dragon: 'fire_dragon',
  earth_dragon: 'fire_dragon',
  wood_dragon: 'fire_dragon',
  // Legacy canonical IDs & removed shark color variants -> water_shark
  glacia_frost: 'water_shark',
  fire_shark: 'water_shark',
  thunder_shark: 'water_shark',
  ice_shark: 'water_shark',
  wind_shark: 'water_shark',
  // Legacy canonical IDs & removed bird color variants -> thunder_bird
  volt_zephyr: 'thunder_bird',
  fire_bird: 'thunder_bird',
  ice_bird: 'thunder_bird',
  water_bird: 'thunder_bird',
  // Prior 4-star species -> new 4-star species
  earth_golem: 'stone_golem',
  wind_hawk: 'gale_griffin',
  flame_bird: 'gale_griffin',
  wood_stag: 'elder_stag',
  thunder_wolf: 'frost_fox',
  // Prior 3-star elemental orbs -> new 3-star sprite sheet species
  fire_spirit: 'ember_fox',
  water_spirit: 'bubble_slime',
  thunder_spirit: 'spark_bat',
  wind_spirit: 'breeze_owl',
  wood_spirit: 'sprout_spirit',
  earth_spirit: 'pebble_turtle',
  ice_spirit: 'frost_hare',
};

export const LEGACY_DEFAULT_OWNED_IDS = [
  'water_shark',
  'fire_dragon',
  'thunder_bird',
];

function formatPct(value) {
  const pct = Math.round((Number(value) || 0) * 1000) / 10;
  return `${pct}%`;
}

function buildPassiveDescription(effects) {
  if (!effects || typeof effects !== 'object') return '';
  const parts = [];
  if (effects.atkPct > 0) parts.push(`+${formatPct(effects.atkPct)} ATK`);
  if (effects.maxHpPct > 0) parts.push(`+${formatPct(effects.maxHpPct)} Max HP`);
  if (effects.defPct > 0) parts.push(`+${formatPct(effects.defPct)} DEF`);
  if (effects.critRate > 0) parts.push(`+${formatPct(effects.critRate)} Tỉ lệ Chí mạng`);
  if (effects.critDamage > 0) parts.push(`+${formatPct(effects.critDamage)} ST Chí mạng`);
  if (effects.startShieldPct > 0) parts.push(`Bắt đầu trận nhận Khiên ${formatPct(effects.startShieldPct)} Max HP`);
  if (effects.regenPerTurnPct > 0) parts.push(`Hồi ${formatPct(effects.regenPerTurnPct)} Max HP mỗi lượt`);
  if (effects.damageReductionPct > 0) parts.push(`Giảm ${formatPct(effects.damageReductionPct)} ST nhận vào`);
  if (effects.ragePerTurn > 0) parts.push(`Hồi +${effects.ragePerTurn} Nộ mỗi lượt`);
  if (effects.rageOnAttack > 0) parts.push(`Hồi +${effects.rageOnAttack} Nộ khi Hero tấn công`);
  if (effects.onHitBurnChance > 0) {
    const dur = effects.onHitBurnDuration || 2;
    if (effects.onHitBurnChance >= 1) {
      parts.push(`Mọi đòn đánh gây Thiêu Đốt (${dur} lượt)`);
    } else {
      parts.push(`Đòn đánh có ${formatPct(effects.onHitBurnChance)} gây Thiêu Đốt (${dur} lượt)`);
    }
  }
  if (effects.breakDamagePct > 0) parts.push(`+${formatPct(effects.breakDamagePct)} ST Phá Giáp`);
  if (effects.parryCounterDmgPct > 0) parts.push(`+${formatPct(effects.parryCounterDmgPct)} ST Phản Công (Perfect Parry)`);
  if (effects.bonusDmgVsBurnOrBrokenPct > 0) {
    parts.push(`+${formatPct(effects.bonusDmgVsBurnOrBrokenPct)} ST lên địch Thiêu Đốt/Vỡ Giáp`);
  }
  return parts.join(' • ');
}

function buildSpirit(data) {
  const rarityInfo = RARITY_META[data.rarity] || RARITY_META[3];
  const fusionPreset = FUSION_CONFIG.byRarity[data.rarity] || FUSION_CONFIG.byRarity[3];
  const renderHeight = data.rarity === 5 ? 118 : data.rarity === 4 ? 113 : 108;
  const passiveSummary = buildPassiveDescription(data.passive?.effects);
  return {
    ...data,
    rarityLabel: rarityInfo.label,
    sheetKey: data.sheetKey,
    frameIndex: data.frameIndex,
    defaultFacing: data.defaultFacing || 'right',
    renderHeight,
    maxRage: FUSION_CONFIG.maxEnergy,
    startRage: FUSION_CONFIG.startEnergy,
    ultimateName: 'Đồng Hóa',
    shortRole: `${data.elementLabel} • ${passiveSummary}`,
    passive: {
      name: data.passive?.name || 'Nội Tại Anh Linh',
      effects: { ...(data.passive?.effects || {}) },
      description: passiveSummary,
    },
    fusion: {
      durationTurns: FUSION_CONFIG.durationTurns,
      ...fusionPreset,
    },
    spriteKey: data.id,
    asset: {
      spriteKey: data.id,
      sheetKey: data.sheetKey,
      frameIndex: data.frameIndex,
      imageSrc: null,
      filter: null,
      emblemStyle: 'sprite_sheet',
    },
  };
}

export const SPIRITS = {
  // ==================== 5★ (SSR - Thần Thú) — spirits_5star_sheet.png (1x3) ====================
  water_shark: buildSpirit({
    id: 'water_shark',
    species: 'shark',
    sheetKey: 'spirits_5star',
    frameIndex: 0,
    name: 'Cá Mập Thần Biển',
    rarity: 5,
    element: 'water',
    elementLabel: 'Thủy',
    icon: '🌊',
    baseStats: { hp: 310, atk: 44, def: 28, critRate: 0.045 },
    palette: {
      primary: '#0ea5e9',
      secondary: '#7dd3fc',
      accent: '#e0f2fe',
      glow: '#0284c7',
    },
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
    passive: {
      name: 'Hải Vương Bất Tử',
      effects: {
        maxHpPct: 0.2,
        regenPerTurnPct: 0.08,
        damageReductionPct: 0.15,
      },
    },
  }),

  fire_dragon: buildSpirit({
    id: 'fire_dragon',
    species: 'dragon',
    sheetKey: 'spirits_5star',
    frameIndex: 1,
    name: 'Thượng Cổ Hỏa Long Ignis',
    rarity: 5,
    element: 'fire',
    elementLabel: 'Hỏa',
    icon: '🔥',
    baseStats: { hp: 270, atk: 52, def: 22, critRate: 0.055 },
    palette: {
      primary: '#ff6f20',
      secondary: '#ffb347',
      accent: '#fff0b3',
      glow: '#ff4500',
    },
    vfxKey: 'slash_fire',
    vfxType: 'fire_burst',
    passive: {
      name: 'Long Viêm Phần Thiên',
      effects: {
        atkPct: 0.25,
        onHitBurnChance: 1.0,
        onHitBurnDuration: 2,
        onHitBurnValue: 0.25,
        breakDamagePct: 0.35,
      },
    },
  }),

  thunder_bird: buildSpirit({
    id: 'thunder_bird',
    species: 'bird',
    sheetKey: 'spirits_5star',
    frameIndex: 2,
    name: 'Lôi Thần Phượng Hoàng',
    rarity: 5,
    element: 'lightning',
    elementLabel: 'Lôi',
    icon: '⚡',
    baseStats: { hp: 250, atk: 54, def: 20, critRate: 0.085 },
    palette: {
      primary: '#a77dff',
      secondary: '#d7b8ff',
      accent: '#f7ecff',
      glow: '#8e44ff',
    },
    vfxKey: 'thunder_strike',
    vfxType: 'thunder',
    passive: {
      name: 'Thiên Lôi Cực Tốc',
      effects: {
        critRate: 0.2,
        critDamage: 0.3,
        ragePerTurn: 8,
      },
    },
  }),

  // ==================== 4★ (SR - Linh Thú) — spirits_4star_sheet.png (2x3) ====================
  frost_fox: buildSpirit({
    id: 'frost_fox',
    species: 'fox',
    sheetKey: 'spirits_4star',
    frameIndex: 0,
    name: 'Băng Hồ Cửu Vĩ',
    rarity: 4,
    element: 'ice',
    elementLabel: 'Băng',
    icon: '❄️',
    baseStats: { hp: 180, atk: 33, def: 16, critRate: 0.045 },
    palette: {
      primary: '#67e8f9',
      secondary: '#cffafe',
      accent: '#ecfeff',
      glow: '#22d3ee',
    },
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
    passive: {
      name: 'Hàn Tâm Cửu Vĩ',
      effects: {
        critRate: 0.15,
        critDamage: 0.2,
      },
    },
  }),

  stone_golem: buildSpirit({
    id: 'stone_golem',
    species: 'golem',
    sheetKey: 'spirits_4star',
    frameIndex: 1,
    name: 'Thổ Golem Cổ Đại',
    rarity: 4,
    element: 'earth',
    elementLabel: 'Thổ',
    icon: '🪨',
    baseStats: { hp: 228, atk: 27, def: 26, critRate: 0.02 },
    palette: {
      primary: '#d9a441',
      secondary: '#f0cf7b',
      accent: '#fff5d6',
      glow: '#b47b1e',
    },
    vfxKey: 'slash_fire',
    vfxType: 'shield',
    passive: {
      name: 'Đại Địa Bất Hoại',
      effects: {
        defPct: 0.18,
        startShieldPct: 0.2,
        breakDamagePct: 0.2,
      },
    },
  }),

  gale_griffin: buildSpirit({
    id: 'gale_griffin',
    species: 'griffin',
    sheetKey: 'spirits_4star',
    frameIndex: 2,
    name: 'Phong Ưng Chiến',
    rarity: 4,
    element: 'wind',
    elementLabel: 'Phong',
    icon: '🌪️',
    baseStats: { hp: 168, atk: 37, def: 15, critRate: 0.055 },
    palette: {
      primary: '#2dd4bf',
      secondary: '#99f6e4',
      accent: '#f0fdfa',
      glow: '#14b8a6',
    },
    vfxKey: 'slash_fire',
    vfxType: 'arrow_rain',
    passive: {
      name: 'Cuồng Phong Phản Kích',
      effects: {
        atkPct: 0.15,
        parryCounterDmgPct: 0.25,
      },
    },
  }),

  elder_stag: buildSpirit({
    id: 'elder_stag',
    species: 'stag',
    sheetKey: 'spirits_4star',
    frameIndex: 3,
    name: 'Mộc Lộc Thần',
    rarity: 4,
    element: 'wood',
    elementLabel: 'Mộc',
    icon: '🌿',
    baseStats: { hp: 205, atk: 28, def: 19, critRate: 0.03 },
    palette: {
      primary: '#4ade80',
      secondary: '#bbf7d0',
      accent: '#f0fdf4',
      glow: '#22c55e',
    },
    vfxKey: 'thunder_strike',
    vfxType: 'shield',
    passive: {
      name: 'Rừng Già Sinh Mệnh',
      effects: {
        maxHpPct: 0.15,
        regenPerTurnPct: 0.06,
      },
    },
  }),

  magma_lion: buildSpirit({
    id: 'magma_lion',
    species: 'lion',
    sheetKey: 'spirits_4star',
    frameIndex: 4,
    name: 'Viêm Sư Tử',
    rarity: 4,
    element: 'fire',
    elementLabel: 'Hỏa',
    icon: '🦁',
    baseStats: { hp: 186, atk: 40, def: 17, critRate: 0.06 },
    palette: {
      primary: '#f97316',
      secondary: '#fdba74',
      accent: '#fef3c7',
      glow: '#ea580c',
    },
    vfxKey: 'slash_fire',
    vfxType: 'fire_burst',
    passive: {
      name: 'Liệt Hỏa Cuồng Sư',
      effects: {
        atkPct: 0.18,
        bonusDmgVsBurnOrBrokenPct: 0.15,
      },
    },
  }),

  // ==================== 3★ (R - Tiểu Tinh Linh) — spirits_3star_sheet.png (2x4) ====================
  ember_fox: buildSpirit({
    id: 'ember_fox',
    species: 'ember_fox',
    sheetKey: 'spirits_3star',
    frameIndex: 0,
    name: 'Tiểu Hồ Lửa',
    rarity: 3,
    element: 'fire',
    elementLabel: 'Hỏa',
    icon: '🔥',
    baseStats: { hp: 102, atk: 20, def: 10, critRate: 0.025 },
    palette: { primary: '#f97316', secondary: '#fdba74', accent: '#ffedd5', glow: '#ea580c' },
    vfxKey: 'slash_fire',
    vfxType: 'fire_burst',
    passive: {
      name: 'Tia Lửa Hồ Ly',
      effects: {
        atkPct: 0.08,
        onHitBurnChance: 0.25,
        onHitBurnDuration: 2,
        onHitBurnValue: 0.22,
      },
    },
  }),

  bubble_slime: buildSpirit({
    id: 'bubble_slime',
    species: 'slime',
    sheetKey: 'spirits_3star',
    frameIndex: 1,
    name: 'Bọt Biển Tinh',
    rarity: 3,
    element: 'water',
    elementLabel: 'Thủy',
    icon: '💧',
    baseStats: { hp: 120, atk: 16, def: 12, critRate: 0.015 },
    palette: { primary: '#0ea5e9', secondary: '#7dd3fc', accent: '#e0f2fe', glow: '#0284c7' },
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
    passive: {
      name: 'Bọt Nước Dịu Êm',
      effects: {
        regenPerTurnPct: 0.04,
      },
    },
  }),

  spark_bat: buildSpirit({
    id: 'spark_bat',
    species: 'bat',
    sheetKey: 'spirits_3star',
    frameIndex: 2,
    name: 'Dơi Tia Chớp',
    rarity: 3,
    element: 'lightning',
    elementLabel: 'Lôi',
    icon: '⚡',
    baseStats: { hp: 98, atk: 21, def: 9, critRate: 0.03 },
    palette: { primary: '#a855f7', secondary: '#d8b4fe', accent: '#f3e8ff', glow: '#9333ea' },
    vfxKey: 'thunder_strike',
    vfxType: 'thunder',
    passive: {
      name: 'Xung Điện Tụ Nộ',
      effects: {
        rageOnAttack: 4,
      },
    },
  }),

  breeze_owl: buildSpirit({
    id: 'breeze_owl',
    species: 'owl',
    sheetKey: 'spirits_3star',
    frameIndex: 3,
    name: 'Cú Gió Xanh',
    rarity: 3,
    element: 'wind',
    elementLabel: 'Phong',
    icon: '🌪️',
    baseStats: { hp: 100, atk: 19, def: 11, critRate: 0.025 },
    palette: { primary: '#2dd4bf', secondary: '#99f6e4', accent: '#f0fdfa', glow: '#0d9488' },
    vfxKey: 'slash_fire',
    vfxType: 'arrow_rain',
    passive: {
      name: 'Cánh Gió Che Chở',
      effects: {
        damageReductionPct: 0.1,
      },
    },
  }),

  sprout_spirit: buildSpirit({
    id: 'sprout_spirit',
    species: 'sprout',
    sheetKey: 'spirits_3star',
    frameIndex: 4,
    name: 'Mầm Cổ Thụ',
    rarity: 3,
    element: 'wood',
    elementLabel: 'Mộc',
    icon: '🌿',
    baseStats: { hp: 118, atk: 16, def: 13, critRate: 0.015 },
    palette: { primary: '#4ade80', secondary: '#bbf7d0', accent: '#f0fdf4', glow: '#16a34a' },
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
    passive: {
      name: 'Sức Sống Mầm Xanh',
      effects: {
        maxHpPct: 0.1,
      },
    },
  }),

  pebble_turtle: buildSpirit({
    id: 'pebble_turtle',
    species: 'turtle',
    sheetKey: 'spirits_3star',
    frameIndex: 5,
    defaultFacing: 'left',
    name: 'Rùa Đá Nhỏ',
    rarity: 3,
    element: 'earth',
    elementLabel: 'Thổ',
    icon: '🪨',
    baseStats: { hp: 134, atk: 15, def: 17, critRate: 0.015 },
    palette: { primary: '#d9a441', secondary: '#f0cf7b', accent: '#fff5d6', glow: '#b47b1e' },
    vfxKey: 'slash_fire',
    vfxType: 'fire_burst',
    passive: {
      name: 'Mai Đá Hộ Thể',
      effects: {
        startShieldPct: 0.12,
      },
    },
  }),

  frost_hare: buildSpirit({
    id: 'frost_hare',
    species: 'hare',
    sheetKey: 'spirits_3star',
    frameIndex: 6,
    defaultFacing: 'left',
    name: 'Thỏ Tuyết',
    rarity: 3,
    element: 'ice',
    elementLabel: 'Băng',
    icon: '❄️',
    baseStats: { hp: 112, atk: 18, def: 12, critRate: 0.02 },
    palette: { primary: '#67e8f9', secondary: '#a5f3fc', accent: '#ecfeff', glow: '#06b6d4' },
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
    passive: {
      name: 'Tuyết Nhãn Tinh Anh',
      effects: {
        critRate: 0.08,
      },
    },
  }),
};

export const SPIRIT_LIST = [
  SPIRITS.water_shark,
  SPIRITS.fire_dragon,
  SPIRITS.thunder_bird,
  SPIRITS.frost_fox,
  SPIRITS.stone_golem,
  SPIRITS.gale_griffin,
  SPIRITS.elder_stag,
  SPIRITS.magma_lion,
  SPIRITS.ember_fox,
  SPIRITS.bubble_slime,
  SPIRITS.spark_bat,
  SPIRITS.breeze_owl,
  SPIRITS.sprout_spirit,
  SPIRITS.pebble_turtle,
  SPIRITS.frost_hare,
];

const SPIRIT_ORDER = new Map(SPIRIT_LIST.map((s, idx) => [s.id, idx]));

export function normalizeSpiritId(id) {
  if (typeof id !== 'string') return 'fire_dragon';
  if (SPIRITS[id]) return id;
  if (LEGACY_SPIRIT_ID_MAP[id]) return LEGACY_SPIRIT_ID_MAP[id];
  return 'fire_dragon';
}

export function getSpiritById(id) {
  const normalized = normalizeSpiritId(id);
  return SPIRITS[normalized] || SPIRITS.fire_dragon;
}

export function getSpiritsByRarity(rarity) {
  const target = Number(rarity);
  return SPIRIT_LIST.filter((s) => s.rarity === target);
}

export function getStarterSpiritForClass(classId) {
  if (classId === 'knight') return 'stone_golem';
  if (classId === 'mage') return 'frost_fox';
  if (classId === 'archer' || classId === 'dual_blade') return 'gale_griffin';
  return 'stone_golem';
}

export function getSpiritFusionInfo(spiritOrId) {
  const spirit =
    typeof spiritOrId === 'string'
      ? getSpiritById(spiritOrId)
      : spiritOrId && SPIRITS[spiritOrId.id]
        ? SPIRITS[spiritOrId.id]
        : spiritOrId || SPIRITS.fire_dragon;
  const rarity = Number(spirit?.rarity) || 3;
  const preset = FUSION_CONFIG.byRarity[rarity] || FUSION_CONFIG.byRarity[3];
  return {
    durationTurns: FUSION_CONFIG.durationTurns,
    atkPct: preset.atkPct,
    defPct: preset.defPct,
    healPct: preset.healPct,
    doublePassive: Boolean(preset.doublePassive),
    summary: preset.summary,
  };
}

export function computeSpiritPassive(spiritOrId, breakthroughLevel = 0, fusionMultiplier = 1) {
  const spirit =
    typeof spiritOrId === 'string'
      ? getSpiritById(spiritOrId)
      : spiritOrId && SPIRITS[spiritOrId.id]
        ? SPIRITS[spiritOrId.id]
        : spiritOrId || SPIRITS.fire_dragon;
  const bt = Math.max(
    0,
    Math.min(BREAKTHROUGH_CONFIG.maxLevel, Math.floor(Number(breakthroughLevel) || 0))
  );
  const btScale = 1 + bt * BREAKTHROUGH_CONFIG.passiveBonusPerLevel;
  const mult = Number(fusionMultiplier) > 0 ? Number(fusionMultiplier) : 1;
  const totalScale = btScale * mult;
  const baseEffects = (spirit?.passive && spirit.passive.effects) || {};
  const scaled = {};

  const pctKeys = [
    'atkPct',
    'maxHpPct',
    'defPct',
    'critRate',
    'critDamage',
    'regenPerTurnPct',
    'breakDamagePct',
    'parryCounterDmgPct',
    'bonusDmgVsBurnOrBrokenPct',
    'startShieldPct',
    'onHitBurnValue',
  ];
  for (const key of pctKeys) {
    if (baseEffects[key] !== undefined && baseEffects[key] !== null) {
      scaled[key] = Number((baseEffects[key] * totalScale).toFixed(4));
    }
  }
  if (baseEffects.damageReductionPct !== undefined && baseEffects.damageReductionPct !== null) {
    scaled.damageReductionPct = Math.min(
      0.75,
      Number((baseEffects.damageReductionPct * totalScale).toFixed(4))
    );
  }
  if (baseEffects.onHitBurnChance !== undefined && baseEffects.onHitBurnChance !== null) {
    scaled.onHitBurnChance = Math.min(
      1.0,
      Number((baseEffects.onHitBurnChance * totalScale).toFixed(4))
    );
  }
  if (baseEffects.onHitBurnDuration !== undefined && baseEffects.onHitBurnDuration !== null) {
    scaled.onHitBurnDuration = baseEffects.onHitBurnDuration || 2;
  }
  if (baseEffects.ragePerTurn !== undefined && baseEffects.ragePerTurn !== null) {
    scaled.ragePerTurn = Math.round(baseEffects.ragePerTurn * totalScale);
  }
  if (baseEffects.rageOnAttack !== undefined && baseEffects.rageOnAttack !== null) {
    scaled.rageOnAttack = Math.round(baseEffects.rageOnAttack * totalScale);
  }

  return {
    name: spirit?.passive?.name || 'Nội Tại Anh Linh',
    effects: scaled,
    description: buildPassiveDescription(scaled),
    breakthrough: bt,
    passiveBonusPct: Math.round(bt * BREAKTHROUGH_CONFIG.passiveBonusPerLevel * 100),
    totalScale: Number(totalScale.toFixed(4)),
  };
}

export function computeSpiritEffectiveStats(spiritOrId, breakthroughLevel = 0) {
  const spirit =
    typeof spiritOrId === 'string' ? getSpiritById(spiritOrId) : spiritOrId || SPIRITS.fire_dragon;
  const bt = Math.max(
    0,
    Math.min(BREAKTHROUGH_CONFIG.maxLevel, Math.floor(Number(breakthroughLevel) || 0))
  );
  const multiplier = Number((1 + bt * BREAKTHROUGH_CONFIG.statBonusPerLevel).toFixed(4));
  const base = spirit.baseStats || { hp: 0, atk: 0, def: 0, critRate: 0 };
  const hp = Math.round(base.hp * multiplier);
  const atk = Math.round(base.atk * multiplier);
  const def = Math.round(base.def * multiplier);
  const critRate = Number((base.critRate * multiplier).toFixed(4));
  const power = Math.round(hp * 0.45 + atk * 6.2 + def * 3.8 + critRate * 100 * 12);

  return {
    hp,
    atk,
    def,
    critRate,
    breakthrough: bt,
    multiplier,
    bonusPct: Math.round(bt * BREAKTHROUGH_CONFIG.statBonusPerLevel * 100),
    power,
  };
}

export function getSpiritBreakthrough(progress, spiritId) {
  const normalized = normalizeSpiritId(spiritId);
  const owned = progress?.ownedSpirits;
  if (!owned || typeof owned !== 'object' || !owned[normalized]) return 0;
  return Math.max(
    0,
    Math.min(
      BREAKTHROUGH_CONFIG.maxLevel,
      Math.floor(Number(owned[normalized].breakthrough) || 0)
    )
  );
}

export function isSpiritOwned(progress, spiritId) {
  if (typeof spiritId !== 'string') return false;
  const normalized = SPIRITS[spiritId] ? spiritId : LEGACY_SPIRIT_ID_MAP[spiritId];
  if (!normalized) return false;
  return Boolean(
    progress?.ownedSpirits &&
      typeof progress.ownedSpirits === 'object' &&
      progress.ownedSpirits[normalized]
  );
}

export function getOwnedSpiritIds(progress) {
  const owned = progress?.ownedSpirits;
  if (!owned || typeof owned !== 'object') return [];
  const ids = Object.keys(owned).filter((id) => Boolean(SPIRITS[id]));
  ids.sort((a, b) => {
    const sa = SPIRITS[a];
    const sb = SPIRITS[b];
    if (sb.rarity !== sa.rarity) return sb.rarity - sa.rarity;
    const bta = getSpiritBreakthrough(progress, a);
    const btb = getSpiritBreakthrough(progress, b);
    if (btb !== bta) return btb - bta;
    return (SPIRIT_ORDER.get(a) ?? 99) - (SPIRIT_ORDER.get(b) ?? 99);
  });
  return ids;
}

export function formatStars(rarity) {
  const count = Math.max(1, Math.min(5, Math.floor(Number(rarity) || 3)));
  return '★'.repeat(count);
}
