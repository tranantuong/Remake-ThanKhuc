import {
  SPIRITS,
  SPIRIT_LIST,
  getSpiritById,
  getStarterSpiritForClass,
} from './spirits.js';

export const ELEMENT_META = {
  fire: {
    id: 'fire',
    label: 'Hỏa',
    icon: '🔥',
    color: '#ff7d30',
    accentColor: '#ffd2a6',
    bgColor: 'rgba(255, 110, 38, 0.24)',
    borderColor: '#ff7d30',
    vfxKey: 'slash_fire',
    vfxType: 'fire_burst',
  },
  water: {
    id: 'water',
    label: 'Thủy',
    icon: '🌊',
    color: '#0ea5e9',
    accentColor: '#bae6fd',
    bgColor: 'rgba(14, 165, 233, 0.24)',
    borderColor: '#38bdf8',
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
  },
  lightning: {
    id: 'lightning',
    label: 'Lôi',
    icon: '⚡',
    color: '#c48bff',
    accentColor: '#f0dcff',
    bgColor: 'rgba(176, 120, 255, 0.24)',
    borderColor: '#b983ff',
    vfxKey: 'thunder_strike',
    vfxType: 'thunder',
  },
  ice: {
    id: 'ice',
    label: 'Băng',
    icon: '❄️',
    color: '#67e8f9',
    accentColor: '#ecfeff',
    bgColor: 'rgba(92, 214, 255, 0.24)',
    borderColor: '#67e8f9',
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
  },
  wind: {
    id: 'wind',
    label: 'Phong',
    icon: '🌪️',
    color: '#2dd4bf',
    accentColor: '#ccfbf1',
    bgColor: 'rgba(45, 212, 191, 0.24)',
    borderColor: '#2dd4bf',
    vfxKey: 'slash_fire',
    vfxType: 'arrow_rain',
  },
  wood: {
    id: 'wood',
    label: 'Mộc',
    icon: '🌿',
    color: '#4ade80',
    accentColor: '#dcfce7',
    bgColor: 'rgba(74, 222, 128, 0.22)',
    borderColor: '#4ade80',
    vfxKey: 'thunder_strike',
    vfxType: 'frost_nova',
  },
  earth: {
    id: 'earth',
    label: 'Thổ',
    icon: '🪨',
    color: '#d9a441',
    accentColor: '#ffe9b0',
    bgColor: 'rgba(217, 164, 65, 0.24)',
    borderColor: '#d9a441',
    vfxKey: 'slash_fire',
    vfxType: 'fire_burst',
  },
};

export const COMPANIONS = {
  ...SPIRITS,
  // Legacy aliases retained so classes.js remains compatible
  solaris_ignis: SPIRITS.fire_dragon,
  glacia_frost: SPIRITS.water_shark,
  volt_zephyr: SPIRITS.thunder_bird,
};

export const COMPANION_LIST = SPIRIT_LIST;

export const DEFAULT_COMPANION_BY_CLASS = {
  knight: getStarterSpiritForClass('knight'),
  dual_blade: getStarterSpiritForClass('dual_blade'),
  mage: getStarterSpiritForClass('mage'),
  archer: getStarterSpiritForClass('archer'),
};

export function getCompanionById(id) {
  return getSpiritById(id);
}
