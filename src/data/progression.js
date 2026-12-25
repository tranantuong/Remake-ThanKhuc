import {
  ACADEMY_MAX_LEVEL,
  ACADEMY_TECH_LIST,
  computeAcademyBonuses,
} from './academy.js';
import { BUILDINGS } from './buildings.js';
import { FARM_MAX_PLOTS, getSeedById } from './farm.js';
import { MAX_WEAPON_ENHANCE, getWeaponVisualProfile } from './items.js';
import { getLocalDateKey, getSpireSweepStatus } from './spire.js';
import { TROOP_LIST, TROOP_TRAINING_CONFIG } from './troops.js';
import { DEFAULT_WING_ID, WING_LIST, getWingById } from './wings.js';
import {
  BREAKTHROUGH_CONFIG,
  GACHA_CONFIG,
  LEGACY_DEFAULT_OWNED_IDS,
  LEGACY_SPIRIT_ID_MAP,
  MAX_EQUIPPED_SPIRITS,
  REMOVED_SPIRIT_REFUND_BASE,
  SPIRITS,
  computeSpiritEffectiveStats,
  getOwnedSpiritIds,
  getSpiritBreakthrough,
  getStarterSpiritForClass,
  isSpiritOwned,
  normalizeSpiritId,
} from './spirits.js';

const DEFAULT_HERO_NAMES_BY_CLASS = {
  knight: 'Hiệp Sĩ',
  dual_blade: 'Song Kiếm',
  archer: 'Cung Thủ',
  mage: 'Pháp Sư',
};

export const SAVE_STORAGE_KEY = 'than_khuc_remake_save_v1';

export const PROGRESSION_CONFIG = {
  maxLevel: 20,
  baseExpToLevel: 100,
  expGrowthRate: 1.42,
  levelGrowth: {
    hpPct: 0.1,
    atkPct: 0.11,
    defPct: 0.09,
    critRateFlat: 0.008,
  },
};

export const UPGRADE_CONFIG = {
  weapon: {
    id: 'weapon',
    name: 'Vũ Khí',
    icon: '⚔',
    baseCost: 120,
    costScale: 1.4,
    maxLevel: MAX_WEAPON_ENHANCE,
    atkPerLevel: 16,
    critRatePerLevel: 0.015,
    desc: 'Tăng Công kích, Bạo kích & hiệu ứng phẩm chất (+0 → +15)',
  },
  armor: {
    id: 'armor',
    name: 'Giáp Trụ',
    icon: '🛡',
    baseCost: 110,
    costScale: 1.45,
    maxLevel: 10,
    hpPerLevel: 130,
    defPerLevel: 10,
    desc: 'Tăng HP tối đa & Phòng thủ',
  },
  skill: {
    id: 'skill',
    name: 'Kỹ Năng & Anh Linh',
    icon: '✦',
    baseCost: 140,
    costScale: 1.48,
    maxLevel: 10,
    skillMultPerLevel: 0.07,
    desc: 'Tăng hệ số sát thương Kỹ năng & Anh Linh',
  },
};

export const UPGRADE_LIST = [
  UPGRADE_CONFIG.weapon,
  UPGRADE_CONFIG.armor,
  UPGRADE_CONFIG.skill,
];

function clampInt(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

export function createDefaultCityState(now = Date.now()) {
  return {
    buildings: {
      town_hall: 1,
      academy: 1,
      farm: 1,
      barracks: 1,
    },
    academy: {
      atk: 0,
      def: 0,
      hp: 0,
      crit: 0,
      economy: 0,
    },
    lastGoldCollectAt: now,
    farmPlots: Array(FARM_MAX_PLOTS).fill(null),
  };
}

export function sanitizeCityState(rawCity, now = Date.now()) {
  const base = createDefaultCityState(now);
  if (!rawCity || typeof rawCity !== 'object') return base;

  const rawBuildings =
    rawCity.buildings && typeof rawCity.buildings === 'object' ? rawCity.buildings : {};
  const townHallLv = clampInt(rawBuildings.town_hall, 1, BUILDINGS.town_hall.maxLevel, 1);
  const academyLv = clampInt(
    rawBuildings.academy,
    1,
    Math.min(BUILDINGS.academy.maxLevel, townHallLv),
    1
  );
  const farmLv = clampInt(
    rawBuildings.farm,
    1,
    Math.min(BUILDINGS.farm.maxLevel, townHallLv),
    1
  );
  const barracksLv = clampInt(
    rawBuildings.barracks,
    1,
    Math.min(BUILDINGS.barracks.maxLevel, townHallLv),
    1
  );

  // Migrate safely from old `academyLevels` or new `academy`
  const rawAcademy =
    rawCity.academy && typeof rawCity.academy === 'object'
      ? rawCity.academy
      : rawCity.academyLevels && typeof rawCity.academyLevels === 'object'
        ? rawCity.academyLevels
        : {};
  const academyCap = Math.min(ACADEMY_MAX_LEVEL, academyLv);
  const academy = {};
  for (const tech of ACADEMY_TECH_LIST) {
    academy[tech.id] = clampInt(rawAcademy[tech.id], 0, academyCap, 0);
  }

  const rawLastCollect = Number(rawCity.lastGoldCollectAt);
  const lastGoldCollectAt =
    Number.isFinite(rawLastCollect) && rawLastCollect > 0 && rawLastCollect <= now + 60000
      ? rawLastCollect
      : now;

  const farmPlots = Array(FARM_MAX_PLOTS).fill(null);
  if (Array.isArray(rawCity.farmPlots)) {
    for (let i = 0; i < FARM_MAX_PLOTS; i += 1) {
      const plot = rawCity.farmPlots[i];
      if (!plot || typeof plot !== 'object') continue;
      const seed = getSeedById(plot.seedId);
      if (!seed) continue;
      const plantedAt = Number(plot.plantedAt);
      const durationMs = Number(plot.durationMs);
      if (!Number.isFinite(plantedAt) || plantedAt <= 0) continue;
      farmPlots[i] = {
        seedId: seed.id,
        plantedAt,
        durationMs:
          Number.isFinite(durationMs) && durationMs > 0 ? durationMs : seed.durationMs,
      };
    }
  }

  return {
    buildings: {
      town_hall: townHallLv,
      academy: academyLv,
      farm: farmLv,
      barracks: barracksLv,
    },
    academy,
    lastGoldCollectAt,
    farmPlots,
  };
}

export function createDefaultTroopsState() {
  const levels = {};
  for (const troop of TROOP_LIST) {
    levels[troop.id] = 1;
  }
  return {
    levels,
    formation: [null, null],
  };
}

export function sanitizeTroopsState(rawTroops) {
  const base = createDefaultTroopsState();
  if (!rawTroops || typeof rawTroops !== 'object') return base;

  const validIds = new Set(TROOP_LIST.map((t) => t.id));
  const rawLevels =
    rawTroops.levels && typeof rawTroops.levels === 'object' ? rawTroops.levels : {};
  const levels = {};
  for (const troop of TROOP_LIST) {
    levels[troop.id] = clampInt(rawLevels[troop.id], 1, TROOP_TRAINING_CONFIG.maxLevel, 1);
  }

  const formation = [null, null];
  const used = new Set();
  if (Array.isArray(rawTroops.formation)) {
    for (let i = 0; i < 2; i += 1) {
      const candidate = rawTroops.formation[i];
      if (typeof candidate === 'string' && validIds.has(candidate) && !used.has(candidate)) {
        formation[i] = candidate;
        used.add(candidate);
      }
    }
  }

  return { levels, formation };
}

export function createDefaultSave(
  defaultClassId = 'knight',
  defaultCompanionId = 'stone_golem',
  defaultWingId = DEFAULT_WING_ID
) {
  return {
    version: 9,
    characterCreated: false,
    heroName: '',
    selectedClassId: defaultClassId,
    selectedCompanionId: normalizeSpiritId(defaultCompanionId),
    equippedWingId: defaultWingId,
    level: 1,
    exp: 0,
    gold: 0,
    soulPoints: 0,
    starStones: GACHA_CONFIG.starterStarStones,
    pityCount: 0,
    ownedSpirits: {},
    spiritFormation: [],
    maxSpireFloor: 0,
    spireLastFreeSweepDate: null,
    spireGoldSweepsToday: 0,
    spireGoldSweepDate: null,
    highestUnlockedStage: 1,
    clearedStages: [],
    lastStageNumber: 1,
    upgrades: {
      weapon: 0,
      armor: 0,
      skill: 0,
    },
    city: createDefaultCityState(),
    troops: createDefaultTroopsState(),
  };
}

export function initializeCreatedCharacterSave(classId = 'knight', heroName = '') {
  const validClass = DEFAULT_HERO_NAMES_BY_CLASS[classId] ? classId : 'knight';
  const starterSpiritId = getStarterSpiritForClass(validClass);
  const trimmedName = typeof heroName === 'string' ? heroName.trim().slice(0, 20) : '';
  const save = createDefaultSave(validClass, starterSpiritId, DEFAULT_WING_ID);
  save.characterCreated = true;
  save.heroName = trimmedName || DEFAULT_HERO_NAMES_BY_CLASS[validClass];
  save.starStones = GACHA_CONFIG.starterStarStones;
  save.pityCount = 0;
  save.ownedSpirits = {
    [starterSpiritId]: { breakthrough: 0 },
  };
  save.selectedCompanionId = starterSpiritId;
  save.spiritFormation = [starterSpiritId];
  return save;
}

export function sanitizeSaveData(
  raw,
  validClassIds,
  validCompanionIds,
  maxStageNumber = 5,
  { isExistingSave = false } = {}
) {
  const classSet = new Set(
    Array.isArray(validClassIds) ? validClassIds : ['knight', 'dual_blade', 'mage', 'archer']
  );
  const defaultClass = Array.isArray(validClassIds) && validClassIds[0] ? validClassIds[0] : 'knight';
  const defaultComp = getStarterSpiritForClass(defaultClass);

  const base = createDefaultSave(defaultClass, defaultComp, DEFAULT_WING_ID);
  if (!raw || typeof raw !== 'object') return base;

  const isLegacySave = Boolean(isExistingSave && raw.characterCreated === undefined);
  const characterCreated = isLegacySave ? true : Boolean(raw.characterCreated);

  const selectedClassId = classSet.has(raw.selectedClassId) ? raw.selectedClassId : base.selectedClassId;
  const rawHeroName = typeof raw.heroName === 'string' ? raw.heroName.trim().slice(0, 20) : '';
  const heroName =
    rawHeroName || (characterCreated ? DEFAULT_HERO_NAMES_BY_CLASS[selectedClassId] || 'Anh Hùng' : '');

  const wingSet = new Set(WING_LIST.map((w) => w.id));
  const equippedWingId = wingSet.has(raw.equippedWingId) ? raw.equippedWingId : base.equippedWingId;

  const level = clampInt(raw.level, 1, PROGRESSION_CONFIG.maxLevel, 1);
  const exp = clampInt(raw.exp, 0, 9999999, 0);
  const gold = clampInt(raw.gold, 0, 99999999, 0);
  const rawSoul =
    raw.soulPoints !== undefined && raw.soulPoints !== null
      ? raw.soulPoints
      : raw.city && raw.city.soulPoints !== undefined
        ? raw.city.soulPoints
        : 0;
  const soulPoints = clampInt(rawSoul, 0, 99999999, 0);

  const starStones =
    raw.starStones === undefined || raw.starStones === null
      ? GACHA_CONFIG.starterStarStones
      : clampInt(raw.starStones, 0, 99999999, 0);
  const pityCount = clampInt(raw.pityCount, 0, GACHA_CONFIG.hardPity - 1, 0);

  let refundedStones = 0;
  const ownedSpirits = {};
  if (raw.ownedSpirits && typeof raw.ownedSpirits === 'object') {
    for (const [rawId, entry] of Object.entries(raw.ownedSpirits)) {
      const btRaw =
        entry && typeof entry === 'object'
          ? entry.breakthrough
          : typeof entry === 'number'
            ? entry
            : 0;
      const bt = clampInt(btRaw, 0, BREAKTHROUGH_CONFIG.maxLevel, 0);
      const normalizedId = SPIRITS[rawId] ? rawId : LEGACY_SPIRIT_ID_MAP[rawId];
      if (!normalizedId) {
        refundedStones += REMOVED_SPIRIT_REFUND_BASE * (1 + bt);
        continue;
      }
      const prevBt = ownedSpirits[normalizedId]?.breakthrough ?? -1;
      ownedSpirits[normalizedId] = { breakthrough: Math.max(prevBt, bt) };
    }
  }
  const adjustedStarStones = Math.min(99999999, starStones + refundedStones);

  const rawCompNormalized = normalizeSpiritId(raw.selectedCompanionId);

  if (characterCreated && Object.keys(ownedSpirits).length === 0) {
    if (isLegacySave) {
      for (const id of LEGACY_DEFAULT_OWNED_IDS) {
        ownedSpirits[id] = { breakthrough: 0 };
      }
      if (rawCompNormalized && SPIRITS[rawCompNormalized]) {
        ownedSpirits[rawCompNormalized] = ownedSpirits[rawCompNormalized] || { breakthrough: 0 };
      }
    } else {
      const starterId = getStarterSpiritForClass(selectedClassId);
      ownedSpirits[starterId] = { breakthrough: 0 };
    }
  }

  const tempProgress = { ownedSpirits };
  const sortedOwned = getOwnedSpiritIds(tempProgress);

  let selectedCompanionId = rawCompNormalized;
  if (characterCreated && sortedOwned.length > 0 && !ownedSpirits[selectedCompanionId]) {
    selectedCompanionId = sortedOwned[0];
  } else if (!SPIRITS[selectedCompanionId]) {
    selectedCompanionId = sortedOwned[0] || defaultComp;
  }

  const spiritFormation = [];
  if (Array.isArray(raw.spiritFormation)) {
    const used = new Set();
    for (const rawId of raw.spiritFormation) {
      if (spiritFormation.length >= MAX_EQUIPPED_SPIRITS) break;
      const normalizedId = SPIRITS[rawId] ? rawId : LEGACY_SPIRIT_ID_MAP[rawId];
      if (!normalizedId || used.has(normalizedId)) continue;
      if (characterCreated && !ownedSpirits[normalizedId]) continue;
      spiritFormation.push(normalizedId);
      used.add(normalizedId);
    }
  }
  if (characterCreated && selectedCompanionId && spiritFormation.length === 0) {
    spiritFormation.push(selectedCompanionId);
  }
  if (spiritFormation[0]) {
    selectedCompanionId = spiritFormation[0];
  }

  const maxSpireFloor = clampInt(raw.maxSpireFloor, 0, 9999, 0);
  const spireLastFreeSweepDate =
    typeof raw.spireLastFreeSweepDate === 'string' && raw.spireLastFreeSweepDate.trim()
      ? raw.spireLastFreeSweepDate.trim()
      : null;
  const spireGoldSweepDate =
    typeof raw.spireGoldSweepDate === 'string' && raw.spireGoldSweepDate.trim()
      ? raw.spireGoldSweepDate.trim()
      : null;
  const spireGoldSweepsToday = clampInt(raw.spireGoldSweepsToday, 0, 99, 0);
  const highestUnlockedStage = clampInt(raw.highestUnlockedStage, 1, maxStageNumber, 1);
  const lastStageNumber = clampInt(raw.lastStageNumber, 1, highestUnlockedStage, 1);

  const clearedSet = new Set();
  if (Array.isArray(raw.clearedStages)) {
    for (const s of raw.clearedStages) {
      const n = Number(s);
      if (Number.isInteger(n) && n >= 1 && n <= maxStageNumber) {
        clearedSet.add(n);
      }
    }
  }
  const clearedStages = Array.from(clearedSet).sort((a, b) => a - b);

  const rawUpgrades = raw.upgrades && typeof raw.upgrades === 'object' ? raw.upgrades : {};
  const upgrades = {
    weapon: clampInt(rawUpgrades.weapon, 0, UPGRADE_CONFIG.weapon.maxLevel, 0),
    armor: clampInt(rawUpgrades.armor, 0, UPGRADE_CONFIG.armor.maxLevel, 0),
    skill: clampInt(rawUpgrades.skill, 0, UPGRADE_CONFIG.skill.maxLevel, 0),
  };

  return {
    version: 9,
    characterCreated,
    heroName,
    selectedClassId,
    selectedCompanionId,
    equippedWingId,
    level,
    exp,
    gold,
    soulPoints,
    starStones: adjustedStarStones,
    pityCount,
    ownedSpirits,
    spiritFormation: characterCreated && selectedCompanionId ? [selectedCompanionId] : [],
    maxSpireFloor,
    spireLastFreeSweepDate,
    spireGoldSweepsToday,
    spireGoldSweepDate,
    highestUnlockedStage,
    clearedStages,
    lastStageNumber,
    upgrades,
    city: sanitizeCityState(raw.city),
    troops: sanitizeTroopsState(raw.troops),
  };
}

export function loadSaveData(validClassIds, validCompanionIds, maxStageNumber = 5) {
  try {
    const rawText = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!rawText) {
      return sanitizeSaveData(null, validClassIds, validCompanionIds, maxStageNumber, {
        isExistingSave: false,
      });
    }
    const parsed = JSON.parse(rawText);
    const sanitized = sanitizeSaveData(parsed, validClassIds, validCompanionIds, maxStageNumber, {
      isExistingSave: true,
    });
    if (!parsed || typeof parsed !== 'object' || Number(parsed.version || 0) < 9) {
      persistSaveData(sanitized);
    }
    return sanitized;
  } catch {
    return sanitizeSaveData(null, validClassIds, validCompanionIds, maxStageNumber, {
      isExistingSave: false,
    });
  }
}

export function persistSaveData(data) {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearSaveData() {
  try {
    window.localStorage.removeItem(SAVE_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function getExpToNextLevel(level) {
  const safeLevel = Math.max(1, Math.floor(Number(level) || 1));
  if (safeLevel >= PROGRESSION_CONFIG.maxLevel) return 0;
  return Math.round(
    PROGRESSION_CONFIG.baseExpToLevel *
      Math.pow(PROGRESSION_CONFIG.expGrowthRate, Math.max(0, safeLevel - 1))
  );
}

export function getUpgradeCost(upgradeId, currentLevel) {
  const cfg = UPGRADE_CONFIG[upgradeId];
  if (!cfg) return null;
  const lv = Math.max(0, Math.floor(Number(currentLevel) || 0));
  if (lv >= cfg.maxLevel) return null;
  return Math.round(cfg.baseCost * Math.pow(cfg.costScale, lv));
}

export function computeHeroEffectiveStats(classData, progress) {
  const base = classData.baseStats;
  const lv = Math.max(1, Math.min(PROGRESSION_CONFIG.maxLevel, progress?.level || 1));
  const extraLevels = lv - 1;
  const upg = progress?.upgrades || { weapon: 0, armor: 0, skill: 0 };
  const weaponLv = Math.max(0, Math.min(UPGRADE_CONFIG.weapon.maxLevel, upg.weapon || 0));
  const armorLv = Math.max(0, Math.min(UPGRADE_CONFIG.armor.maxLevel, upg.armor || 0));
  const skillLv = Math.max(0, Math.min(UPGRADE_CONFIG.skill.maxLevel, upg.skill || 0));

  const wing = getWingById(progress?.equippedWingId || DEFAULT_WING_ID);
  const wingStats = wing.stats || { hp: 0, atk: 0, def: 0, critRate: 0 };
  const weaponVisual = getWeaponVisualProfile(weaponLv);

  let spiritStats = { hp: 0, atk: 0, def: 0, critRate: 0, breakthrough: 0 };
  if (progress?.characterCreated && isSpiritOwned(progress, progress.selectedCompanionId)) {
    const bt = getSpiritBreakthrough(progress, progress.selectedCompanionId);
    spiritStats = computeSpiritEffectiveStats(progress.selectedCompanionId, bt);
  }

  const growth = PROGRESSION_CONFIG.levelGrowth;
  const levelHp = Math.round(base.maxHp * growth.hpPct * extraLevels);
  const levelAtk = Math.round(base.atk * growth.atkPct * extraLevels);
  const levelDef = Math.round(base.def * growth.defPct * extraLevels);
  const levelCrit = growth.critRateFlat * extraLevels;

  const weaponAtk = weaponLv * UPGRADE_CONFIG.weapon.atkPerLevel;
  const weaponCrit = weaponLv * UPGRADE_CONFIG.weapon.critRatePerLevel;

  const armorHp = armorLv * UPGRADE_CONFIG.armor.hpPerLevel;
  const armorDef = armorLv * UPGRADE_CONFIG.armor.defPerLevel;

  const skillBonusMult = skillLv * UPGRADE_CONFIG.skill.skillMultPerLevel;
  const skillDamageMultiplier = Number((1 + skillBonusMult).toFixed(4));

  const rawMaxHp = base.maxHp + levelHp + armorHp + (wingStats.hp || 0) + (spiritStats.hp || 0);
  const rawAtk = base.atk + levelAtk + weaponAtk + (wingStats.atk || 0) + (spiritStats.atk || 0);
  const rawDef = base.def + levelDef + armorDef + (wingStats.def || 0) + (spiritStats.def || 0);
  const rawCritRate =
    base.critRate + levelCrit + weaponCrit + (wingStats.critRate || 0) + (spiritStats.critRate || 0);

  const academy = computeAcademyBonuses(progress?.city?.academy || progress?.city?.academyLevels);
  const academyHp = Math.round(rawMaxHp * academy.hpPct);
  const academyAtk = Math.round(rawAtk * academy.atkPct);
  const academyDef = Math.round(rawDef * academy.defPct);
  const academyCrit = academy.critPct;

  return {
    level: lv,
    maxHp: rawMaxHp + academyHp,
    atk: rawAtk + academyAtk,
    def: rawDef + academyDef,
    speed: base.speed || 100,
    evasion: Math.min(0.55, base.evasion || 0.05),
    critRate: Math.min(0.95, rawCritRate + academyCrit),
    critDamage: base.critDamage,
    maxRage: base.maxRage,
    startRage: base.startRage,
    skillDamageMultiplier,
    wing,
    weaponEnhance: weaponLv,
    weaponVisual,
    bonuses: {
      levelHp,
      levelAtk,
      levelDef,
      levelCrit,
      weaponAtk,
      weaponCrit,
      armorHp,
      armorDef,
      wingHp: wingStats.hp || 0,
      wingAtk: wingStats.atk || 0,
      wingDef: wingStats.def || 0,
      wingCrit: wingStats.critRate || 0,
      spiritHp: spiritStats.hp || 0,
      spiritAtk: spiritStats.atk || 0,
      spiritDef: spiritStats.def || 0,
      spiritCrit: spiritStats.critRate || 0,
      spiritBreakthrough: spiritStats.breakthrough || 0,
      skillPct: Math.round(skillBonusMult * 100),
      academyHp,
      academyAtk,
      academyDef,
      academyCrit,
      academyAtkPct: Math.round(academy.atkPct * 100),
      academyHpPct: Math.round(academy.hpPct * 100),
      academyDefPct: Math.round(academy.defPct * 100),
      academyCritPct: Math.round(academy.critPct * 100),
      academyGoldRatePct: Math.round(academy.goldRatePct * 100),
    },
  };
}

export function computeCombatPower(effectiveStats) {
  if (!effectiveStats) return 0;
  const hpScore = (effectiveStats.maxHp || 0) * 0.45;
  const atkScore = (effectiveStats.atk || 0) * 6.2;
  const defScore = (effectiveStats.def || 0) * 3.8;
  const critScore = (effectiveStats.critRate || 0) * 100 * 12;
  const skillScore = ((effectiveStats.skillDamageMultiplier || 1) - 1) * 100 * 15;
  return Math.max(0, Math.round(hpScore + atkScore + defScore + critScore + skillScore));
}

export function grantHeroExp(progress, expAmount, classData) {
  const safeExp = Math.max(0, Math.round(Number(expAmount) || 0));
  const statsBefore = classData ? computeHeroEffectiveStats(classData, progress) : null;
  const prevLevel = progress.level || 1;

  progress.exp = (progress.exp || 0) + safeExp;

  let levelsGained = 0;
  while (progress.level < PROGRESSION_CONFIG.maxLevel) {
    const needed = getExpToNextLevel(progress.level);
    if (needed <= 0 || progress.exp < needed) break;
    progress.exp -= needed;
    progress.level += 1;
    levelsGained += 1;
  }
  if (progress.level >= PROGRESSION_CONFIG.maxLevel) {
    progress.exp = 0;
  }

  const statsAfter = classData ? computeHeroEffectiveStats(classData, progress) : null;

  return {
    expGained: safeExp,
    prevLevel,
    newLevel: progress.level,
    levelsGained,
    statGains:
      statsBefore && statsAfter
        ? {
            maxHp: statsAfter.maxHp - statsBefore.maxHp,
            atk: statsAfter.atk - statsBefore.atk,
            def: statsAfter.def - statsBefore.def,
            critRate: Number((statsAfter.critRate - statsBefore.critRate).toFixed(4)),
          }
        : { maxHp: 0, atk: 0, def: 0, critRate: 0 },
  };
}

export function applyBattleVictoryRewards(progress, stage, totalStages, classData) {
  const rewards = (stage && stage.rewards) || { gold: 100, exp: 80, starStones: 0 };
  const goldGained = Math.max(0, Math.round(rewards.gold || 0));
  const expGained = Math.max(0, Math.round(rewards.exp || 0));
  const starStonesGained = Math.max(0, Math.round(rewards.starStones || 0));

  progress.gold = (progress.gold || 0) + goldGained;
  progress.starStones = (progress.starStones || 0) + starStonesGained;
  const expReport = grantHeroExp(progress, expGained, classData);

  if (!Array.isArray(progress.clearedStages)) {
    progress.clearedStages = [];
  }
  if (!progress.clearedStages.includes(stage.number)) {
    progress.clearedStages.push(stage.number);
    progress.clearedStages.sort((a, b) => a - b);
  }

  const prevUnlocked = progress.highestUnlockedStage || 1;
  const nextUnlocked = Math.min(totalStages, Math.max(prevUnlocked, stage.number + 1));
  progress.highestUnlockedStage = nextUnlocked;
  progress.lastStageNumber = stage.number;

  return {
    goldGained,
    expGained,
    starStonesGained,
    prevLevel: expReport.prevLevel,
    newLevel: expReport.newLevel,
    levelsGained: expReport.levelsGained,
    statGains: expReport.statGains,
    newlyUnlockedStageNumber: nextUnlocked > prevUnlocked ? nextUnlocked : null,
  };
}

export function applySpireVictoryRewards(progress, spireStage, classData) {
  const rw = (spireStage && spireStage.rewards) || {
    gold: 85,
    soul: 30,
    exp: 70,
    starStones: 40,
    chestName: 'Rương Thí Luyện',
    chestGold: 35,
    chestSoul: 20,
  };
  const chestGold = Math.max(0, Math.round(rw.chestGold || 0));
  const chestSoul = Math.max(0, Math.round(rw.chestSoul || 0));
  const goldGained = Math.max(0, Math.round((rw.gold || 0) + chestGold));
  const soulGained = Math.max(0, Math.round((rw.soul || 0) + chestSoul));
  const expGained = Math.max(0, Math.round(rw.exp || 0));
  const starStonesGained = Math.max(0, Math.round(rw.starStones || 0));
  const floorNumber = Math.max(1, Math.floor(Number(spireStage?.floorNumber || spireStage?.number) || 1));

  progress.gold = (progress.gold || 0) + goldGained;
  progress.soulPoints = (progress.soulPoints || 0) + soulGained;
  progress.starStones = (progress.starStones || 0) + starStonesGained;
  const expReport = grantHeroExp(progress, expGained, classData);

  const prevMaxFloor = Math.max(0, Math.floor(Number(progress.maxSpireFloor) || 0));
  const isNewRecord = floorNumber > prevMaxFloor;
  if (isNewRecord) {
    progress.maxSpireFloor = floorNumber;
  }

  return {
    goldGained,
    soulGained,
    expGained,
    starStonesGained,
    chestName: rw.chestName || 'Rương Thí Luyện',
    chestGold,
    chestSoul,
    floorNumber,
    isNewRecord,
    newMaxFloor: progress.maxSpireFloor || 0,
    prevLevel: expReport.prevLevel,
    newLevel: expReport.newLevel,
    levelsGained: expReport.levelsGained,
    statGains: expReport.statGains,
  };
}

export function executeSpireSweep(progress, classData, now = Date.now()) {
  const status = getSpireSweepStatus(progress, now);
  if (!status.available) {
    return { ok: false, reason: status.reason };
  }
  if (!status.canSweep) {
    return { ok: false, reason: status.reason };
  }

  const todayKey = getLocalDateKey(now);
  if (status.isFree) {
    progress.spireLastFreeSweepDate = todayKey;
  } else {
    progress.gold = Math.max(0, (progress.gold || 0) - status.costGold);
    if (progress.spireGoldSweepDate !== todayKey) {
      progress.spireGoldSweepDate = todayKey;
      progress.spireGoldSweepsToday = 1;
    } else {
      progress.spireGoldSweepsToday = (progress.spireGoldSweepsToday || 0) + 1;
    }
  }

  const starStonesGained = Math.max(0, Math.round(status.rewards.starStones || 0));
  progress.gold = (progress.gold || 0) + status.rewards.gold;
  progress.soulPoints = (progress.soulPoints || 0) + status.rewards.soul;
  progress.starStones = (progress.starStones || 0) + starStonesGained;
  const expReport = grantHeroExp(progress, status.rewards.exp, classData);

  return {
    ok: true,
    isFree: status.isFree,
    costGold: status.costGold,
    targetFloor: status.targetFloor,
    goldGained: status.rewards.gold,
    soulGained: status.rewards.soul,
    expGained: status.rewards.exp,
    starStonesGained,
    chestCount: status.rewards.chestCount,
    levelsGained: expReport.levelsGained,
    prevLevel: expReport.prevLevel,
    newLevel: expReport.newLevel,
  };
}
