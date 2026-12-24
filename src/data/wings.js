export const DEFAULT_WING_ID = 'wing_tier_1';

export const WINGS = {
  wing_tier_1: {
    id: 'wing_tier_1',
    tier: 1,
    name: 'Cánh Bạch Vũ',
    rarity: 'common',
    description: 'Đôi cánh lông vũ sơ khai, ánh bạc nhẹ nhàng.',
    stats: {
      hp: 60,
      atk: 8,
      def: 6,
      critRate: 0.01,
    },
    visual: {
      scale: 0.82,
      span: 108,
      colorPrimary: '#f1f5f9',
      colorSecondary: '#cbd5e1',
      colorAccent: '#ffffff',
      glowColor: '#cbd5e1',
      glowBlur: 6,
      particleType: 'dust',
      featherLayers: 4,
      style: 'simple',
      spriteKey: null,
    },
  },
  wing_tier_2: {
    id: 'wing_tier_2',
    tier: 2,
    name: 'Cánh Lục Phong',
    rarity: 'uncommon',
    description: 'Cánh gió ngọc lục bảo tỏa bụi sáng thanh khiết.',
    stats: {
      hp: 140,
      atk: 18,
      def: 14,
      critRate: 0.025,
    },
    visual: {
      scale: 0.92,
      span: 122,
      colorPrimary: '#86efac',
      colorSecondary: '#22c55e',
      colorAccent: '#dcfce7',
      glowColor: '#4ade80',
      glowBlur: 12,
      particleType: 'leaf_spark',
      featherLayers: 5,
      style: 'wind',
      spriteKey: null,
    },
  },
  wing_tier_3: {
    id: 'wing_tier_3',
    tier: 3,
    name: 'Cánh Thiên Lam',
    rarity: 'rare',
    description: 'Kết tinh băng lam lấp lánh, khuếch đại tốc độ ra đòn.',
    stats: {
      hp: 250,
      atk: 32,
      def: 24,
      critRate: 0.045,
    },
    visual: {
      scale: 1.02,
      span: 136,
      colorPrimary: '#7dd3fc',
      colorSecondary: '#0284c7',
      colorAccent: '#e0f2fe',
      glowColor: '#38bdf8',
      glowBlur: 18,
      particleType: 'crystal',
      featherLayers: 6,
      style: 'crystal',
      spriteKey: null,
    },
  },
  wing_tier_4: {
    id: 'wing_tier_4',
    tier: 4,
    name: 'Cánh Hư Không',
    rarity: 'epic',
    description: 'Đôi cánh ma thuật tím huyền bí vương vòng cổ ngữ.',
    stats: {
      hp: 400,
      atk: 52,
      def: 38,
      critRate: 0.07,
    },
    visual: {
      scale: 1.12,
      span: 150,
      colorPrimary: '#d8b4fe',
      colorSecondary: '#7e22ce',
      colorAccent: '#f5d0fe',
      glowColor: '#c084fc',
      glowBlur: 24,
      particleType: 'rune_feather',
      featherLayers: 6,
      style: 'arcane',
      spriteKey: null,
    },
  },
  wing_tier_5: {
    id: 'wing_tier_5',
    tier: 5,
    name: 'Thánh Dực Thần Khúc',
    rarity: 'legendary',
    description: 'Thánh dực hoàng kim tối thượng, tỏa hào quang thiên sứ rực lửa.',
    stats: {
      hp: 620,
      atk: 80,
      def: 56,
      critRate: 0.1,
    },
    visual: {
      scale: 1.24,
      span: 168,
      colorPrimary: '#fde68a',
      colorSecondary: '#ea580c',
      colorAccent: '#fffbeb',
      glowColor: '#fbbf24',
      glowBlur: 32,
      particleType: 'gold_feather',
      featherLayers: 7,
      style: 'seraph',
      spriteKey: 'angel_gold',
    },
  },
};

export const WING_LIST = [
  WINGS.wing_tier_1,
  WINGS.wing_tier_2,
  WINGS.wing_tier_3,
  WINGS.wing_tier_4,
  WINGS.wing_tier_5,
];

export function getWingById(wingId) {
  return WINGS[wingId] || WINGS[DEFAULT_WING_ID];
}

export function getWingByTier(tier) {
  const safeTier = Math.max(1, Math.min(5, Math.floor(Number(tier) || 1)));
  return WING_LIST.find((w) => w.tier === safeTier) || WINGS[DEFAULT_WING_ID];
}
