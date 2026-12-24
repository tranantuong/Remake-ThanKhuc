export const TROOP_SPRITE_CONFIG = {
  sheetSrc: 'assets/troops/troops_clean_sheet.png',
  rawSheetSrc: 'assets/troops/troops_sheet.png',
  frameWidth: 256,
  frameHeight: 256,
  rawFrameWidth: 128,
  rawFrameHeight: 128,
  cols: 5,
  rows: 4,
  states: ['idle', 'run', 'prepare', 'attack', 'hurt'],
};

export const TROOP_TRAINING_CONFIG = {
  maxLevel: 20,
  baseCostGold: 100,
  costScale: 1.38,
  hpGrowthPct: 0.12,
  atkGrowthPct: 0.11,
  defGrowthPct: 0.1,
};

export const TROOPS = {
  shield_guard: {
    id: 'shield_guard',
    name: 'Vệ Binh Khiên Sắt',
    shortName: 'Vệ Binh',
    role: 'Tiên Phong (Tank)',
    roleShort: 'Tank',
    icon: '🛡',
    row: 0,
    preferredSlot: 0,
    attackType: 'melee',
    meleeOffset: 105,
    spriteKey: 'shield_guard',
    headHeight: 180,
    palette: {
      primary: '#94a3b8',
      accent: '#e2e8f0',
      glow: '#60a5fa',
      badgeBg: 'rgba(51, 65, 85, 0.9)',
      border: '#94a3b8',
    },
    baseStats: {
      maxHp: 1800,
      def: 140,
      atk: 110,
      speed: 88,
      critRate: 0.08,
      critDamage: 1.5,
    },
    basicAttack: {
      id: 'shield_guard_basic',
      name: 'Kiếm Khiên Trảm',
      multiplier: 0.9,
      vfxKey: 'slash_fire',
      vfxType: 'slash',
      vfxColor: '#cbd5e1',
    },
    skill: {
      id: 'steel_wall_taunt',
      name: 'Khiên Chắn Thép',
      callout: 'Khiên Chắn Thép!',
      cycleTurns: 2,
      type: 'shield_taunt',
      shieldHpPct: 0.3,
      damageReduction: 0.35,
      tauntTurns: 1,
      vfxKey: 'slash_fire',
      vfxType: 'shield',
      vfxColor: '#ffe082',
      description:
        'Tạo khiên hấp thụ sát thương (30% HP tối đa + giảm 35% sát thương) cho bản thân và khiêu khích (Taunt) quái đánh vào mình trong 1 lượt.',
    },
  },

  crossbowman: {
    id: 'crossbowman',
    name: 'Nỏ Thủ Giáp Sắt',
    shortName: 'Nỏ Thủ',
    role: 'Xung Kích (DPS)',
    roleShort: 'DPS',
    icon: '🏹',
    row: 1,
    preferredSlot: 1,
    attackType: 'ranged',
    spriteKey: 'crossbowman',
    headHeight: 180,
    palette: {
      primary: '#4ade80',
      accent: '#bbf7d0',
      glow: '#22c55e',
      badgeBg: 'rgba(20, 83, 45, 0.88)',
      border: '#4ade80',
    },
    baseStats: {
      maxHp: 1050,
      def: 70,
      atk: 220,
      speed: 116,
      critRate: 0.22,
      critDamage: 1.7,
    },
    basicAttack: {
      id: 'crossbowman_basic',
      name: 'Bắn Nỏ Sắt',
      multiplier: 0.95,
      vfxKey: 'slash_fire',
      vfxType: 'arrow_rain',
      vfxColor: '#86efac',
    },
    skill: {
      id: 'volley_pierce',
      name: 'Tiễn Trận Liên Hoàn',
      callout: 'Tiễn Trận Liên Hoàn!',
      cycleTurns: 2,
      type: 'double_pierce',
      hits: 2,
      multiplierPerHit: 0.95,
      armorPen: 0.25,
      vfxKey: 'slash_fire',
      vfxType: 'arrow_rain',
      vfxColor: '#6ee7b7',
      description:
        'Bắn 2 mũi tên xuyên thấu (mỗi mũi 95% ATK, bỏ qua 25% DEF) gây sát thương lớn lên mục tiêu hàng đầu.',
    },
  },

  light_bard: {
    id: 'light_bard',
    name: 'Cầm Sư Ánh Sáng',
    shortName: 'Cầm Sư',
    role: 'Hỗ Trợ (Healer)',
    roleShort: 'Healer',
    icon: '🎵',
    row: 2,
    preferredSlot: 1,
    attackType: 'ranged',
    spriteKey: 'light_bard',
    headHeight: 174,
    palette: {
      primary: '#facc15',
      accent: '#fef08a',
      glow: '#fde047',
      badgeBg: 'rgba(113, 63, 18, 0.88)',
      border: '#facc15',
    },
    baseStats: {
      maxHp: 1200,
      def: 60,
      atk: 90,
      speed: 108,
      critRate: 0.1,
      critDamage: 1.5,
    },
    basicAttack: {
      id: 'light_bard_basic',
      name: 'Âm Sóng Quang Minh',
      multiplier: 0.85,
      vfxKey: 'thunder_strike',
      vfxType: 'shield',
      vfxColor: '#fef08a',
    },
    skill: {
      id: 'sacred_hymn',
      name: 'Thánh Âm Phục Hồi',
      callout: 'Thánh Âm Phục Hồi!',
      cycleTurns: 2,
      type: 'team_heal_def',
      healPct: 0.15,
      defBuffPct: 0.1,
      defBuffTurns: 2,
      vfxKey: 'thunder_strike',
      vfxType: 'shield',
      vfxColor: '#ffe082',
      description:
        'Gảy đàn hồi 15% HP tối đa cho toàn đội (tướng & lính phụ còn sống) và tăng 10% DEF trong 2 lượt.',
    },
  },

  five_elements_mage: {
    id: 'five_elements_mage',
    name: 'Ngũ Hành Sư',
    shortName: 'Ngũ Hành',
    role: 'Học Giả Ngũ Hành',
    roleShort: 'Tactical',
    icon: '☯',
    row: 3,
    preferredSlot: 1,
    attackType: 'ranged',
    spriteKey: 'five_elements_mage',
    headHeight: 180,
    palette: {
      primary: '#38bdf8',
      accent: '#bae6fd',
      glow: '#0ea5e9',
      badgeBg: 'rgba(12, 74, 110, 0.88)',
      border: '#38bdf8',
    },
    baseStats: {
      maxHp: 1100,
      def: 65,
      atk: 195,
      speed: 102,
      critRate: 0.16,
      critDamage: 1.65,
    },
    basicAttack: {
      id: 'five_elements_basic',
      name: 'Linh Cầu Ngũ Hành',
      multiplier: 0.92,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#7dd3fc',
    },
    skill: {
      id: 'five_elements_cycle',
      name: 'Ngũ Hành Luân Chuyển',
      callout: 'Ngũ Hành Luân Chuyển!',
      cycleTurns: 2,
      type: 'elemental_orbs',
      orbCount: 5,
      multiplier: 1.55,
      markChance: 0.4,
      elements: ['fire', 'ice', 'lightning'],
      vfxKey: 'thunder_strike',
      vfxType: 'fire_burst',
      vfxColor: '#38bdf8',
      description:
        'Tung 5 linh cầu gây sát thương nguyên tố ngẫu nhiên (Hỏa/Thủy/Lôi) và có 40% đính kèm ấn nguyên tố tương ứng.',
    },
  },
};

export const TROOP_LIST = [
  TROOPS.shield_guard,
  TROOPS.crossbowman,
  TROOPS.light_bard,
  TROOPS.five_elements_mage,
];

export function getTroopById(troopId) {
  return TROOPS[troopId] || null;
}

export function getTroopEffectiveStats(troopId, level = 1) {
  const troop = getTroopById(troopId);
  if (!troop) return null;
  const lv = Math.max(1, Math.min(TROOP_TRAINING_CONFIG.maxLevel, Math.floor(Number(level) || 1)));
  const extra = lv - 1;
  const base = troop.baseStats;

  return {
    level: lv,
    maxHp: Math.round(base.maxHp * (1 + extra * TROOP_TRAINING_CONFIG.hpGrowthPct)),
    atk: Math.round(base.atk * (1 + extra * TROOP_TRAINING_CONFIG.atkGrowthPct)),
    def: Math.round(base.def * (1 + extra * TROOP_TRAINING_CONFIG.defGrowthPct)),
    speed: base.speed,
    critRate: base.critRate,
    critDamage: base.critDamage,
  };
}

export function getTroopTrainCost(troopId, currentLevel = 1) {
  if (!getTroopById(troopId)) return null;
  const lv = Math.max(1, Math.floor(Number(currentLevel) || 1));
  if (lv >= TROOP_TRAINING_CONFIG.maxLevel) return null;
  return Math.round(
    TROOP_TRAINING_CONFIG.baseCostGold * Math.pow(TROOP_TRAINING_CONFIG.costScale, lv - 1)
  );
}
