import { getBuildingLevelConfig } from './buildings.js';

export const FARM_MAX_PLOTS = 6;
export const FARM_SPEEDUP_MS = 60 * 1000;

export const FARM_SEEDS = {
  gold_seed: {
    id: 'gold_seed',
    name: 'Hạt Vàng',
    shortDesc: 'Thu hoạch nhanh (1 phút) — sinh Vàng ổn định.',
    icon: '🌻',
    durationSec: 60,
    durationMs: 60 * 1000,
    rewardType: 'gold',
    rewardLabel: 'Vàng',
    baseReward: 150,
    costGold: 0,
    accent: '#ffd863',
  },
  exp_seed: {
    id: 'exp_seed',
    name: 'Hạt Kinh Nghiệm',
    shortDesc: 'Chín sau 2 phút — tăng EXP cho Tướng.',
    icon: '🌿',
    durationSec: 120,
    durationMs: 120 * 1000,
    rewardType: 'exp',
    rewardLabel: 'EXP',
    baseReward: 85,
    costGold: 0,
    accent: '#69f0ae',
  },
  soul_seed: {
    id: 'soul_seed',
    name: 'Hạt Chiến Hồn',
    shortDesc: 'Chín sau 3 phút — dùng nghiên cứu Học Viện.',
    icon: '💠',
    durationSec: 180,
    durationMs: 180 * 1000,
    rewardType: 'soul',
    rewardLabel: 'Chiến Hồn',
    baseReward: 65,
    costGold: 0,
    accent: '#7cd8ff',
  },
};

export const FARM_SEED_LIST = [
  FARM_SEEDS.gold_seed,
  FARM_SEEDS.exp_seed,
  FARM_SEEDS.soul_seed,
];

export function getSeedById(seedId) {
  return FARM_SEEDS[seedId] || null;
}

export function getSeedRewardAmount(seedId, farmLevel = 1) {
  const seed = getSeedById(seedId);
  if (!seed) return 0;
  const farmCfg = getBuildingLevelConfig('farm', farmLevel);
  const mult = farmCfg && typeof farmCfg.yieldMultiplier === 'number' ? farmCfg.yieldMultiplier : 1.0;
  return Math.round(seed.baseReward * mult);
}
