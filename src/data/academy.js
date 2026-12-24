export const ACADEMY_MAX_LEVEL = 10;

export const ACADEMY_TECHS = {
  atk: {
    id: 'atk',
    name: 'Cường Lực',
    icon: '⚔',
    statKey: 'atkPct',
    perLevel: 0.05,
    unitLabel: 'ATK',
    desc: 'Tăng phần trăm Sát thương (ATK) tổng của Tướng trong Cốt truyện & Tháp.',
    costScale: 1.42,
    baseCostSoul: 35,
    accent: '#ff9d4d',
  },
  def: {
    id: 'def',
    name: 'Hộ Thể',
    icon: '🛡',
    statKey: 'defPct',
    perLevel: 0.06,
    unitLabel: 'DEF',
    desc: 'Tăng phần trăm Phòng thủ (DEF) giúp giảm sát thương từ quái & Boss.',
    costScale: 1.42,
    baseCostSoul: 30,
    accent: '#63b8ff',
  },
  hp: {
    id: 'hp',
    name: 'Sinh Mệnh',
    icon: '❤',
    statKey: 'hpPct',
    perLevel: 0.06,
    unitLabel: 'HP',
    desc: 'Tăng phần trăm Máu tối đa (HP) trong toàn bộ trận đấu.',
    costScale: 1.42,
    baseCostSoul: 35,
    accent: '#ff6b6b',
  },
  crit: {
    id: 'crit',
    name: 'Tất Sát',
    icon: '✦',
    statKey: 'critPct',
    perLevel: 0.02,
    unitLabel: 'Crit',
    desc: 'Cộng trực tiếp tỷ lệ Bạo kích (Crit) cho mọi kỹ năng & đòn đánh thường.',
    costScale: 1.45,
    baseCostSoul: 40,
    accent: '#d39bff',
  },
  economy: {
    id: 'economy',
    name: 'Thông Thương',
    icon: '💰',
    statKey: 'goldRatePct',
    perLevel: 0.1,
    unitLabel: 'tốc độ Vàng',
    desc: 'Tăng phần trăm tốc độ sinh Vàng theo thời gian thực ở Tòa Thị Chính.',
    costScale: 1.4,
    baseCostSoul: 30,
    accent: '#ffe074',
  },
};

export const ACADEMY_TECH_LIST = [
  ACADEMY_TECHS.atk,
  ACADEMY_TECHS.def,
  ACADEMY_TECHS.hp,
  ACADEMY_TECHS.crit,
  ACADEMY_TECHS.economy,
];

export function getAcademyTechById(techId) {
  return ACADEMY_TECHS[techId] || null;
}

export function getAcademyResearchCost(techId, currentLevel) {
  const tech = getAcademyTechById(techId);
  if (!tech) return null;
  const lv = Math.max(0, Math.floor(Number(currentLevel) || 0));
  if (lv >= ACADEMY_MAX_LEVEL) return null;
  const factor = Math.pow(tech.costScale, lv);
  return {
    soul: Math.round(tech.baseCostSoul * factor),
  };
}

export function formatAcademyBonus(techId, level) {
  const tech = getAcademyTechById(techId);
  if (!tech) return '+0%';
  const lv = Math.max(0, Math.min(ACADEMY_MAX_LEVEL, Math.floor(Number(level) || 0)));
  const pct = Math.round(lv * tech.perLevel * 100);
  return `+${pct}% ${tech.unitLabel}`;
}

export function computeAcademyBonuses(academyLevels) {
  const safeLevels = academyLevels && typeof academyLevels === 'object' ? academyLevels : {};
  const result = {
    atkPct: 0,
    hpPct: 0,
    defPct: 0,
    critPct: 0,
    goldRatePct: 0,
  };

  for (const tech of ACADEMY_TECH_LIST) {
    const rawLv = Number(safeLevels[tech.id]);
    const lv = Number.isFinite(rawLv)
      ? Math.max(0, Math.min(ACADEMY_MAX_LEVEL, Math.floor(rawLv)))
      : 0;
    result[tech.statKey] = Number((lv * tech.perLevel).toFixed(4));
  }

  return result;
}
