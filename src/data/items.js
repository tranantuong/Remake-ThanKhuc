export const MAX_WEAPON_ENHANCE = 15;

export const RARITY_TIERS = {
  common: {
    id: 'common',
    name: 'Thường',
    color: '#cbd5e1',
    secondaryColor: '#94a3b8',
    glowColor: 'rgba(203, 213, 225, 0.45)',
    vfxTint: '#cbd5e1',
    vfxScale: 1.0,
    particleMult: 1.0,
    minEnhance: 0,
    maxEnhance: 4,
  },
  uncommon: {
    id: 'uncommon',
    name: 'Tinh Lương',
    color: '#4ade80',
    secondaryColor: '#22c55e',
    glowColor: 'rgba(74, 222, 128, 0.58)',
    vfxTint: '#4ade80',
    vfxScale: 1.06,
    particleMult: 1.15,
    minEnhance: 5,
    maxEnhance: 7,
  },
  rare: {
    id: 'rare',
    name: 'Hiếm',
    color: '#38bdf8',
    secondaryColor: '#0ea5e9',
    glowColor: 'rgba(56, 189, 248, 0.68)',
    vfxTint: '#38bdf8',
    vfxScale: 1.12,
    particleMult: 1.32,
    minEnhance: 8,
    maxEnhance: 10,
  },
  epic: {
    id: 'epic',
    name: 'Sử Thi',
    color: '#c084fc',
    secondaryColor: '#9333ea',
    glowColor: 'rgba(192, 132, 252, 0.8)',
    vfxTint: '#c084fc',
    vfxScale: 1.18,
    particleMult: 1.52,
    minEnhance: 11,
    maxEnhance: 13,
  },
  legendary: {
    id: 'legendary',
    name: 'Truyền Thuyết',
    color: '#fbbf24',
    secondaryColor: '#fb923c',
    accentCrimson: '#ef4444',
    glowColor: 'rgba(251, 191, 36, 0.92)',
    vfxTint: '#fbbf24',
    vfxScale: 1.25,
    particleMult: 1.8,
    minEnhance: 14,
    maxEnhance: 15,
  },
};

export const RARITY_LIST = [
  RARITY_TIERS.common,
  RARITY_TIERS.uncommon,
  RARITY_TIERS.rare,
  RARITY_TIERS.epic,
  RARITY_TIERS.legendary,
];

function clampEnhance(level) {
  const num = Number(level);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(MAX_WEAPON_ENHANCE, Math.floor(num)));
}

export function getRarityById(rarityId) {
  return RARITY_TIERS[rarityId] || RARITY_TIERS.common;
}

export function getRarityByEnhance(level) {
  const lv = clampEnhance(level);
  for (const tier of RARITY_LIST) {
    if (lv >= tier.minEnhance && lv <= tier.maxEnhance) {
      return tier;
    }
  }
  return RARITY_TIERS.common;
}

export function getWeaponVisualProfile(enhanceLevel) {
  const lv = clampEnhance(enhanceLevel);
  const rarity = getRarityByEnhance(lv);

  let auraStyle = 'faint';
  let bodyGlowAlpha = 0;
  let ambientParticleCount = 0;
  let tintStrength = 0;

  if (lv >= 14) {
    auraStyle = 'double_gold_crimson';
    bodyGlowAlpha = 0.45;
    ambientParticleCount = 14;
    tintStrength = 0.85;
  } else if (lv >= 11) {
    auraStyle = 'rotating_purple';
    bodyGlowAlpha = 0.33;
    ambientParticleCount = 9;
    tintStrength = 0.7;
  } else if (lv >= 8) {
    auraStyle = 'bright_ring';
    bodyGlowAlpha = 0.23;
    ambientParticleCount = 6;
    tintStrength = 0.5;
  } else if (lv >= 5) {
    auraStyle = 'bright_ring';
    bodyGlowAlpha = 0.15;
    ambientParticleCount = 4;
    tintStrength = 0.35;
  }

  return {
    enhanceLevel: lv,
    rarity,
    auraStyle,
    bodyGlowAlpha,
    ambientParticleCount,
    vfxScale: rarity.vfxScale,
    particleMult: rarity.particleMult,
    vfxTint: rarity.vfxTint,
    tintStrength,
  };
}
