export const CITY_HUB_CONFIG = {
  bgManifestKey: 'city_hub',
  bgExpectedPath: 'assets/bg/city_hub.png',
  tickIntervalMs: 500,
};

export const BUILDINGS = {
  town_hall: {
    id: 'town_hall',
    name: 'Tòa Thị Chính',
    shortDesc: 'Tự động sinh Vàng theo thời gian thực & giới hạn cấp công trình khác.',
    icon: '🏰',
    imageKey: 'town_hall',
    unlocked: true,
    isPortal: false,
    requiresTownHall: false,
    maxLevel: 10,
    mapPosition: { x: 54.5, y: 51 },
    mapWidthPct: 16.5,
    zIndex: 5,
    levels: [
      { level: 1, goldPerMinute: 120, goldCap: 600, upgradeCostGold: 100 },
      { level: 2, goldPerMinute: 180, goldCap: 1100, upgradeCostGold: 240 },
      { level: 3, goldPerMinute: 250, goldCap: 1800, upgradeCostGold: 450 },
      { level: 4, goldPerMinute: 330, goldCap: 2700, upgradeCostGold: 750 },
      { level: 5, goldPerMinute: 420, goldCap: 3800, upgradeCostGold: 1150 },
      { level: 6, goldPerMinute: 520, goldCap: 5200, upgradeCostGold: 1650 },
      { level: 7, goldPerMinute: 640, goldCap: 6800, upgradeCostGold: 2300 },
      { level: 8, goldPerMinute: 780, goldCap: 8800, upgradeCostGold: 3100 },
      { level: 9, goldPerMinute: 940, goldCap: 11200, upgradeCostGold: 4200 },
      { level: 10, goldPerMinute: 1120, goldCap: 15000, upgradeCostGold: null },
    ],
  },

  academy: {
    id: 'academy',
    name: 'Học Viện',
    shortDesc: 'Nghiên cứu 5 nhánh công nghệ bằng Chiến Hồn tăng chỉ số Tướng & sản lượng Vàng.',
    icon: '📘',
    imageKey: 'academy',
    unlocked: true,
    isPortal: false,
    requiresTownHall: true,
    maxLevel: 10,
    mapPosition: { x: 73, y: 27.5 },
    mapWidthPct: 15,
    zIndex: 3,
    levels: [
      { level: 1, techMaxLevel: 1, upgradeCostGold: 120 },
      { level: 2, techMaxLevel: 2, upgradeCostGold: 260 },
      { level: 3, techMaxLevel: 3, upgradeCostGold: 480 },
      { level: 4, techMaxLevel: 4, upgradeCostGold: 780 },
      { level: 5, techMaxLevel: 5, upgradeCostGold: 1200 },
      { level: 6, techMaxLevel: 6, upgradeCostGold: 1750 },
      { level: 7, techMaxLevel: 7, upgradeCostGold: 2400 },
      { level: 8, techMaxLevel: 8, upgradeCostGold: 3200 },
      { level: 9, techMaxLevel: 9, upgradeCostGold: 4300 },
      { level: 10, techMaxLevel: 10, upgradeCostGold: null },
    ],
  },

  farm: {
    id: 'farm',
    name: 'Nông Trại',
    shortDesc: 'Gieo trồng Hạt Vàng, EXP & Chiến Hồn — mỗi cấp mở thêm 1 ô đất.',
    icon: '🌾',
    imageKey: 'farm',
    unlocked: true,
    isPortal: false,
    requiresTownHall: true,
    maxLevel: 6,
    mapPosition: { x: 54.5, y: 79 },
    mapWidthPct: 13.5,
    zIndex: 6,
    levels: [
      { level: 1, unlockedPlots: 1, yieldMultiplier: 1.0, upgradeCostGold: 110 },
      { level: 2, unlockedPlots: 2, yieldMultiplier: 1.2, upgradeCostGold: 250 },
      { level: 3, unlockedPlots: 3, yieldMultiplier: 1.45, upgradeCostGold: 480 },
      { level: 4, unlockedPlots: 4, yieldMultiplier: 1.75, upgradeCostGold: 850 },
      { level: 5, unlockedPlots: 5, yieldMultiplier: 2.1, upgradeCostGold: 1400 },
      { level: 6, unlockedPlots: 6, yieldMultiplier: 2.5, upgradeCostGold: null },
    ],
  },

  campaign_gate: {
    id: 'campaign_gate',
    name: 'Cổng Chinh Chiến',
    shortDesc: 'Mở Phó bản cốt truyện (5 ải) và Tháp Thí Luyện (Tầng 1 → 50+).',
    icon: '⚔',
    imageKey: null,
    unlocked: true,
    isPortal: true,
    isHotspot: true,
    requiresTownHall: false,
    maxLevel: 1,
    mapPosition: { x: 28.8, y: 74.5 },
    mapWidthPct: 10,
    mapHeightPct: 12,
    zIndex: 3,
    levels: [],
  },

  barracks: {
    id: 'barracks',
    name: 'Doanh Trại',
    shortDesc: 'Chiêu mộ, huấn luyện binh lính & sắp xếp đội hình 2 lính phụ ra trận.',
    icon: '🛡',
    imageKey: 'barracks',
    unlocked: true,
    isPortal: false,
    requiresTownHall: true,
    maxLevel: 10,
    mapPosition: { x: 40.1, y: 33.7 },
    mapWidthPct: 14,
    zIndex: 2,
    levels: [
      { level: 1, troopMaxLevel: 5, upgradeCostGold: 120 },
      { level: 2, troopMaxLevel: 7, upgradeCostGold: 260 },
      { level: 3, troopMaxLevel: 9, upgradeCostGold: 480 },
      { level: 4, troopMaxLevel: 11, upgradeCostGold: 780 },
      { level: 5, troopMaxLevel: 13, upgradeCostGold: 1200 },
      { level: 6, troopMaxLevel: 15, upgradeCostGold: 1750 },
      { level: 7, troopMaxLevel: 17, upgradeCostGold: 2400 },
      { level: 8, troopMaxLevel: 18, upgradeCostGold: 3200 },
      { level: 9, troopMaxLevel: 19, upgradeCostGold: 4300 },
      { level: 10, troopMaxLevel: 20, upgradeCostGold: null },
    ],
  },

  blacksmith: {
    id: 'blacksmith',
    name: 'Lò Rèn',
    shortDesc: 'Chế tạo & tinh luyện trang bị cổ đại.',
    icon: '⚒',
    unlocked: false,
    isPortal: false,
    comingSoonLabel: 'Sắp ra mắt',
    requiresTownHall: true,
    maxLevel: 10,
    mapPosition: { x: 29.5, y: 50.7 },
    mapWidthPct: 12.5,
    zIndex: 4,
    levels: [],
  },

  arena_astrology: {
    id: 'arena_astrology',
    name: 'Đài Tinh Chiêm',
    shortDesc: 'Triệu hồi Anh Linh 3★ – 5★ bằng Tinh Thạch & Đột phá sức mạnh.',
    icon: '✨',
    imageKey: null,
    unlocked: true,
    isPortal: false,
    isAstrology: true,
    requiresTownHall: false,
    maxLevel: 1,
    mapPosition: { x: 77.5, y: 54.5 },
    mapWidthPct: 14,
    zIndex: 5,
    levels: [],
  },
};

export const BUILDING_LIST = [
  BUILDINGS.town_hall,
  BUILDINGS.academy,
  BUILDINGS.farm,
  BUILDINGS.campaign_gate,
  BUILDINGS.barracks,
  BUILDINGS.blacksmith,
  BUILDINGS.arena_astrology,
];

export function getBuildingById(id) {
  return BUILDINGS[id] || null;
}

export function getBuildingLevelConfig(buildingId, level) {
  const building = getBuildingById(buildingId);
  if (!building || !Array.isArray(building.levels) || building.levels.length === 0) {
    return null;
  }
  const safeLv = Math.max(1, Math.min(building.maxLevel, Math.floor(Number(level) || 1)));
  return building.levels.find((entry) => entry.level === safeLv) || building.levels[0];
}

export function getBuildingUpgradeCost(buildingId, currentLevel) {
  const building = getBuildingById(buildingId);
  if (!building || !building.unlocked || building.isPortal) return null;
  const safeLv = Math.max(1, Math.floor(Number(currentLevel) || 1));
  if (safeLv >= building.maxLevel) return null;
  const cfg = getBuildingLevelConfig(buildingId, safeLv);
  if (!cfg || cfg.upgradeCostGold === null || cfg.upgradeCostGold === undefined) {
    return null;
  }
  return cfg.upgradeCostGold;
}
