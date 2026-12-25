export const MAX_EQUIPPED_SPIRITS = 1;

export const BREAKTHROUGH_CONFIG = {
  maxLevel: 5,
  statBonusPerLevel: 0.12,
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

function buildSpirit(data) {
  const rarityInfo = RARITY_META[data.rarity] || RARITY_META[3];
  const renderHeight = data.rarity === 5 ? 232 : data.rarity === 4 ? 198 : 178;
  return {
    ...data,
    rarityLabel: rarityInfo.label,
    sheetKey: data.sheetKey,
    frameIndex: data.frameIndex,
    defaultFacing: data.defaultFacing || 'right',
    renderHeight,
    maxRage: data.maxRage ?? 100,
    startRage: data.startRage ?? 60,
    assistRageGain: data.assistRageGain ?? 20,
    ultimateName: data.activeSkill.name,
    ultimateSkill: data.activeSkill,
    skills: {
      assist: data.assistSkill,
      active: data.activeSkill,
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
    shortRole: 'Thủy • Hồi 15% HP Đội & Giảm 25% Công Địch',
    baseStats: { hp: 310, atk: 44, def: 28, critRate: 0.045 },
    palette: {
      primary: '#0ea5e9',
      secondary: '#7dd3fc',
      accent: '#e0f2fe',
      glow: '#0284c7',
    },
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
    assistSkill: {
      id: 'water_shark_assist',
      name: 'Thủy Triều Phục Hồi',
      element: 'water',
      multiplier: 0.5,
      bonusCritRate: 0.08,
      breakDamage: 14,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#38bdf8',
      selfEffects: [{ type: 'heal_hero', value: 0.06 }],
    },
    activeSkill: {
      id: 'water_shark_ultimate',
      name: 'Hải Vương Chấn Nộ',
      element: 'water',
      targetType: 'aoe',
      multiplier: 1.62,
      bonusCritRate: 0.14,
      breakDamage: 40,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#38bdf8',
      selfEffects: [{ type: 'heal_team', value: 0.15 }],
      effects: [
        { type: 'atk_down', label: 'Giảm Công', value: 0.25, duration: 2, chance: 1.0 },
      ],
      description: 'Sát thương diện rộng, hồi 15% HP phe ta và giảm 25% ATK địch (2 lượt).',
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
    shortRole: 'Hỏa • Diện Rộng Cực Lớn & Bào Break Bar',
    baseStats: { hp: 270, atk: 52, def: 22, critRate: 0.055 },
    palette: {
      primary: '#ff6f20',
      secondary: '#ffb347',
      accent: '#fff0b3',
      glow: '#ff4500',
    },
    vfxKey: 'slash_fire',
    vfxType: 'fire_burst',
    assistSkill: {
      id: 'fire_dragon_assist',
      name: 'Long Viêm Phun Trào',
      element: 'fire',
      multiplier: 0.6,
      bonusCritRate: 0.1,
      breakDamage: 18,
      vfxKey: 'slash_fire',
      vfxType: 'fire_burst',
      vfxColor: '#ff6f20',
      effects: [
        { type: 'burn', label: 'Thiêu Đốt', value: 0.3, duration: 2, chance: 0.6 },
      ],
    },
    activeSkill: {
      id: 'fire_dragon_ultimate',
      name: 'Thiên Hỏa Phần Thiên',
      element: 'fire',
      targetType: 'aoe',
      multiplier: 1.98,
      bonusCritRate: 0.18,
      breakDamage: 55,
      vfxKey: 'slash_fire',
      vfxType: 'fire_burst',
      vfxColor: '#ff5722',
      effects: [
        { type: 'burn', label: 'Thiêu Đốt', value: 0.45, duration: 2, chance: 1.0 },
      ],
      description: 'Sát thương diện rộng cực lớn, Thiêu Đốt nặng (2 lượt) và bào mạnh Break Bar.',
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
    shortRole: 'Lôi • +25% Chí Mạng & Hồi 25 Nộ',
    baseStats: { hp: 250, atk: 54, def: 20, critRate: 0.085 },
    palette: {
      primary: '#a77dff',
      secondary: '#d7b8ff',
      accent: '#f7ecff',
      glow: '#8e44ff',
    },
    vfxKey: 'thunder_strike',
    vfxType: 'thunder',
    assistSkill: {
      id: 'thunder_bird_assist',
      name: 'Lôi Vũ Xung Kích',
      element: 'lightning',
      multiplier: 0.56,
      bonusCritRate: 0.2,
      breakDamage: 15,
      vfxKey: 'thunder_strike',
      vfxType: 'thunder',
      vfxColor: '#b78bff',
      selfEffects: [{ type: 'hero_rage', value: 8 }],
    },
    activeSkill: {
      id: 'thunder_bird_ultimate',
      name: 'Thiên Lôi Xuyên Phá',
      element: 'lightning',
      targetType: 'aoe',
      multiplier: 1.86,
      bonusCritRate: 0.26,
      breakDamage: 42,
      vfxKey: 'thunder_strike',
      vfxType: 'thunder',
      vfxColor: '#c090ff',
      selfEffects: [
        { type: 'hero_crit', label: 'Lôi Tốc +25%', value: 0.25, duration: 2 },
        { type: 'hero_rage', value: 25 },
      ],
      description: 'Sát thương chuỗi lôi đình, tăng 25% chí mạng cho Hero (2 lượt) và hồi 25 Nộ.',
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
    shortRole: 'Băng • +20% Chí Mạng & Làm Chậm Địch',
    baseStats: { hp: 180, atk: 33, def: 16, critRate: 0.045 },
    palette: {
      primary: '#67e8f9',
      secondary: '#cffafe',
      accent: '#ecfeff',
      glow: '#22d3ee',
    },
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
    assistSkill: {
      id: 'frost_fox_assist',
      name: 'Hàn Sương Trảo',
      element: 'ice',
      multiplier: 0.46,
      bonusCritRate: 0.1,
      breakDamage: 12,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#67e8f9',
      effects: [
        { type: 'slow', label: 'Làm Chậm', value: 0.2, duration: 2, chance: 0.6 },
      ],
    },
    activeSkill: {
      id: 'frost_fox_ultimate',
      name: 'Cửu Vĩ Băng Phong',
      element: 'ice',
      targetType: 'aoe',
      multiplier: 1.54,
      bonusCritRate: 0.14,
      breakDamage: 34,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#67e8f9',
      selfEffects: [
        { type: 'hero_crit', label: 'Hàn Tâm +20%', value: 0.2, duration: 2 },
      ],
      effects: [
        { type: 'slow', label: 'Làm Chậm', value: 0.25, duration: 2, chance: 1.0 },
      ],
      description: 'Gây sát thương băng, tăng 20% chí mạng cho Hero và Làm chậm tốc độ địch.',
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
    shortRole: 'Thổ • Khiên 30% Max HP (2 Lượt)',
    baseStats: { hp: 228, atk: 27, def: 26, critRate: 0.02 },
    palette: {
      primary: '#d9a441',
      secondary: '#f0cf7b',
      accent: '#fff5d6',
      glow: '#b47b1e',
    },
    vfxKey: 'slash_fire',
    vfxType: 'shield',
    assistSkill: {
      id: 'stone_golem_assist',
      name: 'Nham Thạch Hộ Chủ',
      element: 'earth',
      multiplier: 0.42,
      bonusCritRate: 0.05,
      breakDamage: 16,
      vfxKey: 'slash_fire',
      vfxType: 'fire_burst',
      vfxColor: '#d9a441',
      selfEffects: [
        { type: 'hero_hp_shield', label: 'Khiên Thổ', value: 0.12, duration: 1 },
      ],
    },
    activeSkill: {
      id: 'stone_golem_ultimate',
      name: 'Đại Địa Bất Hoại',
      element: 'earth',
      targetType: 'aoe',
      multiplier: 1.44,
      bonusCritRate: 0.08,
      breakDamage: 38,
      vfxKey: 'slash_fire',
      vfxType: 'fire_burst',
      vfxColor: '#d9a441',
      selfEffects: [
        { type: 'hero_hp_shield', label: 'Khiên Cổ Đại', value: 0.3, duration: 2 },
      ],
      description: 'Gây sát thương địa chấn và tạo Khiên hấp thụ 30% Max HP cho Hero (2 lượt).',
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
    shortRole: 'Phong • Sát Thương Lan & +25% ATK Hero',
    baseStats: { hp: 168, atk: 37, def: 15, critRate: 0.055 },
    palette: {
      primary: '#2dd4bf',
      secondary: '#99f6e4',
      accent: '#f0fdfa',
      glow: '#14b8a6',
    },
    vfxKey: 'slash_fire',
    vfxType: 'arrow_rain',
    assistSkill: {
      id: 'gale_griffin_assist',
      name: 'Phong Nhận Cắt Gió',
      element: 'wind',
      multiplier: 0.48,
      bonusCritRate: 0.12,
      armorPen: 0.2,
      breakDamage: 14,
      vfxKey: 'slash_fire',
      vfxType: 'arrow_rain',
      vfxColor: '#2dd4bf',
      selfEffects: [
        { type: 'hero_evasion', label: 'Phong Bộ', value: 0.1, duration: 1 },
      ],
    },
    activeSkill: {
      id: 'gale_griffin_ultimate',
      name: 'Cuồng Phong Trảm',
      element: 'wind',
      targetType: 'aoe',
      multiplier: 1.58,
      bonusCritRate: 0.15,
      armorPen: 0.25,
      breakDamage: 36,
      vfxKey: 'slash_fire',
      vfxType: 'arrow_rain',
      vfxColor: '#5eead4',
      selfEffects: [
        { type: 'hero_atk', label: 'Phong Lực +25%', value: 0.25, duration: 2 },
      ],
      description: 'Sát thương lan xuyên giáp và buff +25% ATK cho Hero (2 lượt).',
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
    shortRole: 'Mộc • Hồi 22% HP, Giải Độc & Tái Tạo',
    baseStats: { hp: 205, atk: 28, def: 19, critRate: 0.03 },
    palette: {
      primary: '#4ade80',
      secondary: '#bbf7d0',
      accent: '#f0fdf4',
      glow: '#22c55e',
    },
    vfxKey: 'thunder_strike',
    vfxType: 'shield',
    assistSkill: {
      id: 'elder_stag_assist',
      name: 'Lục Diệp Chữa Lành',
      element: 'wood',
      multiplier: 0.4,
      bonusCritRate: 0.06,
      breakDamage: 12,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#4ade80',
      selfEffects: [{ type: 'heal_hero', value: 0.06 }],
    },
    activeSkill: {
      id: 'elder_stag_ultimate',
      name: 'Rừng Già Sinh Mệnh',
      element: 'wood',
      targetType: 'aoe',
      multiplier: 1.28,
      bonusCritRate: 0.08,
      breakDamage: 30,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#4ade80',
      selfEffects: [
        { type: 'heal_team', value: 0.22 },
        { type: 'cleanse_team', value: 1 },
        { type: 'hero_regen', label: 'Sinh Mệnh +8%', value: 0.08, duration: 2 },
      ],
      description: 'Hồi 22% HP, giải toàn bộ hiệu ứng xấu và hồi 8% HP/lượt (2 lượt).',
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
    shortRole: 'Hỏa • Dồn Sát Thương Đơn & Thiêu Đốt',
    baseStats: { hp: 186, atk: 40, def: 17, critRate: 0.06 },
    palette: {
      primary: '#f97316',
      secondary: '#fdba74',
      accent: '#fef3c7',
      glow: '#ea580c',
    },
    vfxKey: 'slash_fire',
    vfxType: 'fire_burst',
    assistSkill: {
      id: 'magma_lion_assist',
      name: 'Viêm Trảo Cuồng Nộ',
      element: 'fire',
      multiplier: 0.52,
      bonusCritRate: 0.12,
      breakDamage: 15,
      vfxKey: 'slash_fire',
      vfxType: 'fire_burst',
      vfxColor: '#f97316',
      effects: [
        { type: 'burn', label: 'Thiêu Đốt', value: 0.28, duration: 2, chance: 0.55 },
      ],
    },
    activeSkill: {
      id: 'magma_lion_ultimate',
      name: 'Liệt Hỏa Sư Hống',
      element: 'fire',
      targetType: 'single',
      multiplier: 2.35,
      bonusCritRate: 0.18,
      breakDamage: 46,
      vfxKey: 'slash_fire',
      vfxType: 'fire_burst',
      vfxColor: '#ea580c',
      effects: [
        { type: 'burn', label: 'Thiêu Đốt', value: 0.38, duration: 2, chance: 1.0 },
      ],
      description: 'Dồn sát thương đơn mục tiêu cực mạnh và gây Thiêu Đốt 2 lượt.',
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
    shortRole: 'Hỏa • Thiêu Đốt & Hồi Nộ Nhẹ',
    baseStats: { hp: 102, atk: 20, def: 10, critRate: 0.025 },
    palette: { primary: '#f97316', secondary: '#fdba74', accent: '#ffedd5', glow: '#ea580c' },
    vfxKey: 'slash_fire',
    vfxType: 'fire_burst',
    assistSkill: {
      id: 'ember_fox_assist',
      name: 'Tia Lửa Hồ Ly',
      element: 'fire',
      multiplier: 0.36,
      bonusCritRate: 0.06,
      breakDamage: 10,
      vfxKey: 'slash_fire',
      vfxType: 'fire_burst',
      vfxColor: '#f97316',
    },
    activeSkill: {
      id: 'ember_fox_ultimate',
      name: 'Hồ Hỏa Bùng Cháy',
      element: 'fire',
      targetType: 'aoe',
      multiplier: 1.3,
      bonusCritRate: 0.08,
      breakDamage: 28,
      vfxKey: 'slash_fire',
      vfxType: 'fire_burst',
      vfxColor: '#fb923c',
      selfEffects: [{ type: 'hero_rage', value: 8 }],
      effects: [{ type: 'burn', label: 'Thiêu Đốt', value: 0.25, duration: 2, chance: 0.8 }],
      description: 'Gây sát thương lửa, Thiêu Đốt (2 lượt) và hồi +8 Nộ cho Hero.',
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
    shortRole: 'Thủy • Hồi 12% HP Cho Hero',
    baseStats: { hp: 120, atk: 16, def: 12, critRate: 0.015 },
    palette: { primary: '#0ea5e9', secondary: '#7dd3fc', accent: '#e0f2fe', glow: '#0284c7' },
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
    assistSkill: {
      id: 'bubble_slime_assist',
      name: 'Bọt Nước Dịu Êm',
      element: 'water',
      multiplier: 0.32,
      bonusCritRate: 0.05,
      breakDamage: 10,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#38bdf8',
      selfEffects: [{ type: 'heal_hero', value: 0.03 }],
    },
    activeSkill: {
      id: 'bubble_slime_ultimate',
      name: 'Sóng Bọt Thanh Tẩy',
      element: 'water',
      targetType: 'aoe',
      multiplier: 1.22,
      bonusCritRate: 0.06,
      breakDamage: 26,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#38bdf8',
      selfEffects: [{ type: 'heal_hero', value: 0.12 }],
      description: 'Gây sát thương thủy và hồi 12% HP cho Hero.',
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
    shortRole: 'Lôi • Hồi +15 Nộ Cho Hero',
    baseStats: { hp: 98, atk: 21, def: 9, critRate: 0.03 },
    palette: { primary: '#a855f7', secondary: '#d8b4fe', accent: '#f3e8ff', glow: '#9333ea' },
    vfxKey: 'thunder_strike',
    vfxType: 'thunder',
    assistSkill: {
      id: 'spark_bat_assist',
      name: 'Sóng Âm Lôi Điện',
      element: 'lightning',
      multiplier: 0.36,
      bonusCritRate: 0.08,
      breakDamage: 11,
      vfxKey: 'thunder_strike',
      vfxType: 'thunder',
      vfxColor: '#c084fc',
    },
    activeSkill: {
      id: 'spark_bat_ultimate',
      name: 'Tia Chớp Liên Hoàn',
      element: 'lightning',
      targetType: 'aoe',
      multiplier: 1.32,
      bonusCritRate: 0.12,
      breakDamage: 30,
      vfxKey: 'thunder_strike',
      vfxType: 'thunder',
      vfxColor: '#c084fc',
      selfEffects: [{ type: 'hero_rage', value: 15 }],
      description: 'Đánh lan tia sét và hồi +15 Nộ cho Hero.',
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
    shortRole: 'Phong • Phá Giáp 22% (2 Lượt)',
    baseStats: { hp: 100, atk: 19, def: 11, critRate: 0.025 },
    palette: { primary: '#2dd4bf', secondary: '#99f6e4', accent: '#f0fdfa', glow: '#0d9488' },
    vfxKey: 'slash_fire',
    vfxType: 'arrow_rain',
    assistSkill: {
      id: 'breeze_owl_assist',
      name: 'Lông Vũ Xé Gió',
      element: 'wind',
      multiplier: 0.35,
      bonusCritRate: 0.07,
      breakDamage: 11,
      vfxKey: 'slash_fire',
      vfxType: 'arrow_rain',
      vfxColor: '#2dd4bf',
    },
    activeSkill: {
      id: 'breeze_owl_ultimate',
      name: 'Lốc Gió Phá Giáp',
      element: 'wind',
      targetType: 'aoe',
      multiplier: 1.28,
      bonusCritRate: 0.1,
      armorPen: 0.18,
      breakDamage: 30,
      vfxKey: 'slash_fire',
      vfxType: 'arrow_rain',
      vfxColor: '#5eead4',
      effects: [{ type: 'armor_break', label: 'Phá Giáp', value: 0.22, duration: 2, chance: 0.85 }],
      description: 'Tạo cơn lốc xuyên giáp và Phá Giáp 22% toàn bộ địch (2 lượt).',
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
    shortRole: 'Mộc • Hồi 8% HP & Tái Tạo 5%/Lượt',
    baseStats: { hp: 118, atk: 16, def: 13, critRate: 0.015 },
    palette: { primary: '#4ade80', secondary: '#bbf7d0', accent: '#f0fdf4', glow: '#16a34a' },
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
    assistSkill: {
      id: 'sprout_spirit_assist',
      name: 'Mầm Xanh Che Chở',
      element: 'wood',
      multiplier: 0.33,
      bonusCritRate: 0.05,
      breakDamage: 10,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#4ade80',
    },
    activeSkill: {
      id: 'sprout_spirit_ultimate',
      name: 'Lộc Biếc Hồi Xuân',
      element: 'wood',
      targetType: 'aoe',
      multiplier: 1.24,
      bonusCritRate: 0.07,
      breakDamage: 26,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#4ade80',
      selfEffects: [
        { type: 'heal_hero', value: 0.08 },
        { type: 'hero_regen', label: 'Tái Tạo +5%', value: 0.05, duration: 2 },
      ],
      description: 'Hồi ngay 8% HP cho Hero và tái tạo 5% HP/lượt trong 2 lượt.',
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
    shortRole: 'Thổ • Khiên 16% Max HP (2 Lượt)',
    baseStats: { hp: 134, atk: 15, def: 17, critRate: 0.015 },
    palette: { primary: '#d9a441', secondary: '#f0cf7b', accent: '#fff5d6', glow: '#b47b1e' },
    vfxKey: 'slash_fire',
    vfxType: 'fire_burst',
    assistSkill: {
      id: 'pebble_turtle_assist',
      name: 'Mai Đá Xung Kích',
      element: 'earth',
      multiplier: 0.34,
      bonusCritRate: 0.05,
      breakDamage: 12,
      vfxKey: 'slash_fire',
      vfxType: 'fire_burst',
      vfxColor: '#d9a441',
    },
    activeSkill: {
      id: 'pebble_turtle_ultimate',
      name: 'Thạch Giáp Hộ Thể',
      element: 'earth',
      targetType: 'aoe',
      multiplier: 1.24,
      bonusCritRate: 0.07,
      breakDamage: 30,
      vfxKey: 'slash_fire',
      vfxType: 'fire_burst',
      vfxColor: '#d9a441',
      selfEffects: [
        { type: 'hero_hp_shield', label: 'Khiên Đá', value: 0.16, duration: 2 },
      ],
      description: 'Gây rung chấn nhẹ và tạo Khiên hấp thụ 16% Max HP cho Hero (2 lượt).',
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
    shortRole: 'Băng • Làm Chậm & +10% Chí Mạng',
    baseStats: { hp: 112, atk: 18, def: 12, critRate: 0.02 },
    palette: { primary: '#67e8f9', secondary: '#a5f3fc', accent: '#ecfeff', glow: '#06b6d4' },
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
    assistSkill: {
      id: 'frost_hare_assist',
      name: 'Bông Tuyết Bay',
      element: 'ice',
      multiplier: 0.34,
      bonusCritRate: 0.06,
      breakDamage: 10,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#67e8f9',
    },
    activeSkill: {
      id: 'frost_hare_ultimate',
      name: 'Tuyết Vũ Đóng Kết',
      element: 'ice',
      targetType: 'aoe',
      multiplier: 1.26,
      bonusCritRate: 0.08,
      breakDamage: 28,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#67e8f9',
      selfEffects: [
        { type: 'hero_crit', label: 'Tuyết Nhãn +10%', value: 0.1, duration: 1 },
      ],
      effects: [{ type: 'slow', label: 'Làm Chậm', value: 0.18, duration: 2, chance: 0.85 }],
      description: 'Làm chậm địch (2 lượt) và tăng 10% chí mạng cho Hero (1 lượt).',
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
