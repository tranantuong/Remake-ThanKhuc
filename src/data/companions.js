export const ELEMENT_META = {
  fire: {
    id: 'fire',
    label: 'Hỏa',
    markLabel: 'Ấn Hỏa',
    icon: '🔥',
    color: '#ff7d30',
    accentColor: '#ffd2a6',
    bgColor: 'rgba(255, 110, 38, 0.24)',
    borderColor: '#ff7d30',
    vfxKey: 'slash_fire',
    vfxType: 'fire_burst',
  },
  ice: {
    id: 'ice',
    label: 'Băng',
    markLabel: 'Ấn Băng',
    icon: '❄',
    color: '#6be0ff',
    accentColor: '#d9f8ff',
    bgColor: 'rgba(92, 214, 255, 0.24)',
    borderColor: '#6be0ff',
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
  },
  lightning: {
    id: 'lightning',
    label: 'Lôi',
    markLabel: 'Ấn Lôi',
    icon: '⚡',
    color: '#c48bff',
    accentColor: '#f0dcff',
    bgColor: 'rgba(176, 120, 255, 0.24)',
    borderColor: '#b983ff',
    vfxKey: 'thunder_strike',
    vfxType: 'thunder',
  },
};

export const ELEMENT_MARK_CONFIG = {
  duration: 2,
};

export const ELEMENTAL_REACTIONS = {
  burn_overload: {
    id: 'burn_overload',
    name: 'Thiêu Đốt',
    callout: 'THIÊU ĐỐT!',
    pairs: [
      ['fire', 'lightning'],
      ['lightning', 'fire'],
      ['fire', 'fire'],
    ],
    bonusMultiplier: 0.45,
    color: '#ff7028',
    vfxKey: 'slash_fire',
    vfxType: 'fire_burst',
    statusEffect: {
      type: 'burn',
      label: 'Thiêu Đốt',
      value: 0.42,
      duration: 2,
    },
  },
  freeze: {
    id: 'freeze',
    name: 'Đóng Băng',
    callout: 'ĐÓNG BĂNG!',
    pairs: [
      ['ice', 'fire'],
      ['fire', 'ice'],
      ['ice', 'ice'],
    ],
    bonusMultiplier: 0.36,
    color: '#78eaff',
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
    statusEffect: {
      type: 'freeze',
      label: 'Đóng Băng',
      value: 1,
      duration: 1,
    },
  },
  superconduct: {
    id: 'superconduct',
    name: 'Siêu Dẫn',
    callout: 'SIÊU DẪN!',
    pairs: [
      ['ice', 'lightning'],
      ['lightning', 'ice'],
    ],
    bonusMultiplier: 0.42,
    color: '#c997ff',
    vfxKey: 'thunder_strike',
    vfxType: 'thunder',
    statusEffect: {
      type: 'superconduct',
      label: 'Siêu Dẫn',
      value: 0.45,
      duration: 2,
    },
  },
};

const REACTION_LIST = Object.values(ELEMENTAL_REACTIONS);

export function resolveElementalReaction(existingElement, incomingElement) {
  if (!existingElement || !incomingElement) return null;
  for (const reaction of REACTION_LIST) {
    const matched = reaction.pairs.some(
      ([a, b]) => a === existingElement && b === incomingElement
    );
    if (matched) return reaction;
  }
  return null;
}

export const COMPANIONS = {
  solaris_ignis: {
    id: 'solaris_ignis',
    spriteKey: 'fire_dragon',
    name: 'Hỏa Linh Ignis',
    element: 'fire',
    elementLabel: 'Hỏa',
    icon: '🔥',
    maxRage: 100,
    startRage: 60,
    assistRageGain: 20,
    vfxKey: 'slash_fire',
    vfxType: 'fire_burst',
    ultimateName: 'Thiên Hỏa Phần Thiên',
    shortRole: 'Hỏa • Thiêu Đốt / Đóng Băng',
    palette: {
      primary: '#ff6f20',
      secondary: '#ffb347',
      accent: '#fff0b3',
      glow: '#ff4500',
    },
    assistSkill: {
      id: 'ignis_assist',
      name: 'Hỏa Cầu Hỗ Trợ',
      element: 'fire',
      multiplier: 0.52,
      bonusCritRate: 0.08,
      vfxKey: 'slash_fire',
      vfxType: 'fire_burst',
      vfxColor: '#ff6f20',
    },
    ultimateSkill: {
      id: 'ignis_ultimate',
      name: 'Thiên Hỏa Phần Thiên',
      element: 'fire',
      targetType: 'aoe',
      multiplier: 1.75,
      bonusCritRate: 0.16,
      vfxKey: 'slash_fire',
      vfxType: 'fire_burst',
      vfxColor: '#ff5722',
      effects: [
        { type: 'burn', label: 'Thiêu Đốt', value: 0.36, duration: 2, chance: 1.0 },
      ],
      description: 'Giáng mưa thiên hỏa toàn sân, áp Ấn Hỏa và Thiêu Đốt.',
    },
  },

  glacia_frost: {
    id: 'glacia_frost',
    spriteKey: 'water_shark',
    name: 'Băng Linh Glacia',
    element: 'ice',
    elementLabel: 'Băng',
    icon: '❄',
    maxRage: 100,
    startRage: 60,
    assistRageGain: 20,
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
    ultimateName: 'Tuyệt Đối Linh Độ',
    shortRole: 'Băng • Đóng Băng / Siêu Dẫn',
    palette: {
      primary: '#5fd4ff',
      secondary: '#9ceeff',
      accent: '#e8fbff',
      glow: '#2498ff',
    },
    assistSkill: {
      id: 'glacia_assist',
      name: 'Hàn Tiễn Hỗ Trợ',
      element: 'ice',
      multiplier: 0.5,
      bonusCritRate: 0.1,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#5fd4ff',
    },
    ultimateSkill: {
      id: 'glacia_ultimate',
      name: 'Tuyệt Đối Linh Độ',
      element: 'ice',
      targetType: 'aoe',
      multiplier: 1.65,
      bonusCritRate: 0.15,
      vfxKey: 'thunder_strike',
      vfxType: 'frost_nova',
      vfxColor: '#7ae7ff',
      effects: [
        { type: 'freeze', label: 'Đóng Băng', value: 1, duration: 1, chance: 0.7 },
      ],
      description: 'Đóng băng toàn bộ chiến trường, áp Ấn Băng và có tỉ lệ Đóng Băng.',
    },
  },

  volt_zephyr: {
    id: 'volt_zephyr',
    spriteKey: 'thunder_bird',
    name: 'Lôi Linh Zephyr',
    element: 'lightning',
    elementLabel: 'Lôi',
    icon: '⚡',
    maxRage: 100,
    startRage: 60,
    assistRageGain: 20,
    vfxKey: 'thunder_strike',
    vfxType: 'thunder',
    ultimateName: 'Thiên Lôi Xuyên Phá',
    shortRole: 'Lôi • Siêu Dẫn / Thiêu Đốt',
    palette: {
      primary: '#a77dff',
      secondary: '#d7b8ff',
      accent: '#f7ecff',
      glow: '#8e44ff',
    },
    assistSkill: {
      id: 'zephyr_assist',
      name: 'Lôi Điện Hỗ Trợ',
      element: 'lightning',
      multiplier: 0.54,
      bonusCritRate: 0.14,
      vfxKey: 'thunder_strike',
      vfxType: 'thunder',
      vfxColor: '#b78bff',
    },
    ultimateSkill: {
      id: 'zephyr_ultimate',
      name: 'Thiên Lôi Xuyên Phá',
      element: 'lightning',
      targetType: 'aoe',
      multiplier: 1.78,
      bonusCritRate: 0.2,
      vfxKey: 'thunder_strike',
      vfxType: 'thunder',
      vfxColor: '#c090ff',
      effects: [
        { type: 'superconduct', label: 'Siêu Dẫn', value: 0.4, duration: 2, chance: 0.85 },
      ],
      description: 'Bão lôi đình diện rộng, áp Ấn Lôi và giảm mạnh phòng thủ địch.',
    },
  },
};

export const COMPANION_LIST = [
  COMPANIONS.solaris_ignis,
  COMPANIONS.glacia_frost,
  COMPANIONS.volt_zephyr,
];

export const DEFAULT_COMPANION_BY_CLASS = {
  knight: 'solaris_ignis',
  dual_blade: 'volt_zephyr',
  mage: 'glacia_frost',
  archer: 'volt_zephyr',
};

export function getCompanionById(id) {
  return COMPANIONS[id] || COMPANIONS.solaris_ignis;
}
