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
    costScale: 1.45,
    maxLevel: 10,
    atkPerLevel: 16,
    critRatePerLevel: 0.015,
    desc: 'Tăng Công kích & tỉ lệ Bạo kích',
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

export function createDefaultSave(
  defaultClassId = 'knight',
  defaultCompanionId = 'solaris_ignis'
) {
  return {
    version: 2,
    selectedClassId: defaultClassId,
    selectedCompanionId: defaultCompanionId,
    level: 1,
    exp: 0,
    gold: 0,
    highestUnlockedStage: 1,
    clearedStages: [],
    lastStageNumber: 1,
    upgrades: {
      weapon: 0,
      armor: 0,
      skill: 0,
    },
  };
}

export function sanitizeSaveData(raw, validClassIds, validCompanionIds, maxStageNumber = 5) {
  const classSet = new Set(Array.isArray(validClassIds) ? validClassIds : ['knight', 'mage', 'archer']);
  const compSet = new Set(
    Array.isArray(validCompanionIds)
      ? validCompanionIds
      : ['solaris_ignis', 'glacia_frost', 'volt_zephyr']
  );
  const defaultClass = Array.isArray(validClassIds) && validClassIds[0] ? validClassIds[0] : 'knight';
  const defaultComp =
    Array.isArray(validCompanionIds) && validCompanionIds[0] ? validCompanionIds[0] : 'solaris_ignis';

  const base = createDefaultSave(defaultClass, defaultComp);
  if (!raw || typeof raw !== 'object') return base;

  const selectedClassId = classSet.has(raw.selectedClassId) ? raw.selectedClassId : base.selectedClassId;
  const selectedCompanionId = compSet.has(raw.selectedCompanionId)
    ? raw.selectedCompanionId
    : base.selectedCompanionId;

  const level = clampInt(raw.level, 1, PROGRESSION_CONFIG.maxLevel, 1);
  const exp = clampInt(raw.exp, 0, 9999999, 0);
  const gold = clampInt(raw.gold, 0, 99999999, 0);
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
    version: 2,
    selectedClassId,
    selectedCompanionId,
    level,
    exp,
    gold,
    highestUnlockedStage,
    clearedStages,
    lastStageNumber,
    upgrades,
  };
}

export function loadSaveData(validClassIds, validCompanionIds, maxStageNumber = 5) {
  try {
    const rawText = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!rawText) {
      return sanitizeSaveData(null, validClassIds, validCompanionIds, maxStageNumber);
    }
    const parsed = JSON.parse(rawText);
    return sanitizeSaveData(parsed, validClassIds, validCompanionIds, maxStageNumber);
  } catch {
    return sanitizeSaveData(null, validClassIds, validCompanionIds, maxStageNumber);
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

  return {
    level: lv,
    maxHp: base.maxHp + levelHp + armorHp,
    atk: base.atk + levelAtk + weaponAtk,
    def: base.def + levelDef + armorDef,
    critRate: Math.min(0.85, base.critRate + levelCrit + weaponCrit),
    critDamage: base.critDamage,
    maxRage: base.maxRage,
    startRage: base.startRage,
    skillDamageMultiplier,
    bonuses: {
      levelHp,
      levelAtk,
      levelDef,
      levelCrit,
      weaponAtk,
      weaponCrit,
      armorHp,
      armorDef,
      skillPct: Math.round(skillBonusMult * 100),
    },
  };
}

export function applyBattleVictoryRewards(progress, stage, totalStages, classData) {
  const rewards = (stage && stage.rewards) || { gold: 100, exp: 80 };
  const goldGained = Math.max(0, Math.round(rewards.gold || 0));
  const expGained = Math.max(0, Math.round(rewards.exp || 0));

  const statsBefore = computeHeroEffectiveStats(classData, progress);
  const prevLevel = progress.level;

  progress.gold = (progress.gold || 0) + goldGained;
  progress.exp = (progress.exp || 0) + expGained;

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

  const statsAfter = computeHeroEffectiveStats(classData, progress);

  return {
    goldGained,
    expGained,
    prevLevel,
    newLevel: progress.level,
    levelsGained,
    statGains: {
      maxHp: statsAfter.maxHp - statsBefore.maxHp,
      atk: statsAfter.atk - statsBefore.atk,
      def: statsAfter.def - statsBefore.def,
      critRate: Number((statsAfter.critRate - statsBefore.critRate).toFixed(4)),
    },
    newlyUnlockedStageNumber: nextUnlocked > prevUnlocked ? nextUnlocked : null,
  };
}
