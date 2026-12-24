import {
  ACADEMY_MAX_LEVEL,
  ACADEMY_TECH_LIST,
  computeAcademyBonuses,
  formatAcademyBonus,
  getAcademyResearchCost,
  getAcademyTechById,
} from '../data/academy.js';
import {
  getBuildingById,
  getBuildingLevelConfig,
  getBuildingUpgradeCost,
} from '../data/buildings.js';
import {
  FARM_MAX_PLOTS,
  FARM_SPEEDUP_MS,
  getSeedById,
  getSeedRewardAmount,
} from '../data/farm.js';
import {
  grantHeroExp,
  sanitizeCityState,
  sanitizeTroopsState,
} from '../data/progression.js';
import {
  TROOP_LIST,
  TROOP_TRAINING_CONFIG,
  getTroopById,
  getTroopEffectiveStats,
  getTroopTrainCost,
} from '../data/troops.js';

export class CityManager {
  constructor(progress, { onPersist, getClassData } = {}) {
    this.progress = progress;
    this.onPersist = typeof onPersist === 'function' ? onPersist : () => {};
    this.getClassData = typeof getClassData === 'function' ? getClassData : () => null;
    this.getCity();
  }

  setProgress(progress) {
    this.progress = progress;
    this.getCity();
  }

  getCity() {
    if (!this.progress) return null;
    if (!this.progress.city || typeof this.progress.city !== 'object') {
      this.progress.city = sanitizeCityState(null);
    }
    if (!this.progress.city.buildings.barracks) {
      this.progress.city.buildings.barracks = 1;
    }
    return this.progress.city;
  }

  getTroopsData() {
    if (!this.progress) return sanitizeTroopsState(null);
    if (!this.progress.troops || typeof this.progress.troops !== 'object') {
      this.progress.troops = sanitizeTroopsState(null);
    } else {
      this.progress.troops = sanitizeTroopsState(this.progress.troops);
    }
    return this.progress.troops;
  }

  getTroopFormation() {
    return [...this.getTroopsData().formation];
  }

  getTroopState(troopId) {
    const troop = getTroopById(troopId);
    if (!troop) return null;
    const city = this.getCity();
    const troopsData = this.getTroopsData();
    const barracksLevel = city.buildings.barracks || 1;
    const barracksCfg = getBuildingLevelConfig('barracks', barracksLevel);
    const maxTrainLevel = barracksCfg?.troopMaxLevel || 5;
    const level = troopsData.levels[troopId] || 1;
    const stats = getTroopEffectiveStats(troopId, level);
    const isMax = level >= TROOP_TRAINING_CONFIG.maxLevel;
    const nextStats = isMax ? null : getTroopEffectiveStats(troopId, level + 1);
    const trainCostGold = isMax ? null : getTroopTrainCost(troopId, level);
    const blockedByBarracks = !isMax && level >= maxTrainLevel;
    const canAfford = trainCostGold !== null && (this.progress.gold || 0) >= trainCostGold;
    const deployedSlot = troopsData.formation.indexOf(troopId);

    return {
      ...troop,
      level,
      maxLevel: TROOP_TRAINING_CONFIG.maxLevel,
      maxTrainLevel,
      barracksLevel,
      stats,
      nextStats,
      isMax,
      blockedByBarracks,
      trainCostGold,
      canAfford,
      canTrain: !isMax && !blockedByBarracks && canAfford,
      deployedSlot,
    };
  }

  getAllTroopStates() {
    return TROOP_LIST.map((t) => this.getTroopState(t.id));
  }

  trainTroop(troopId) {
    const state = this.getTroopState(troopId);
    if (!state) return { ok: false, reason: 'Không tìm thấy binh lính.' };
    if (state.isMax) {
      return { ok: false, reason: `${state.name} đã đạt cấp tối đa!` };
    }
    if (state.blockedByBarracks) {
      return {
        ok: false,
        reason: `Cần nâng cấp Doanh Trại lên Lv.${state.barracksLevel + 1} để huấn luyện vượt Lv.${state.maxTrainLevel}!`,
      };
    }
    if (!state.canAfford) {
      return {
        ok: false,
        reason: `Không đủ Vàng! Cần ${state.trainCostGold} Vàng để huấn luyện ${state.name}.`,
      };
    }

    const troopsData = this.getTroopsData();
    this.progress.gold = (this.progress.gold || 0) - state.trainCostGold;
    troopsData.levels[troopId] = state.level + 1;
    this.persist();

    return {
      ok: true,
      troopId,
      troopName: state.name,
      prevLevel: state.level,
      newLevel: state.level + 1,
      costGold: state.trainCostGold,
      nextStats: getTroopEffectiveStats(troopId, state.level + 1),
    };
  }

  setTroopFormationSlot(slotIndex, troopIdOrNull) {
    const slot = Number(slotIndex);
    if (slot !== 0 && slot !== 1) {
      return { ok: false, reason: 'Vị trí đội hình không hợp lệ.' };
    }
    const troopsData = this.getTroopsData();
    if (!troopIdOrNull) {
      const removedId = troopsData.formation[slot];
      troopsData.formation[slot] = null;
      this.persist();
      const removedTroop = removedId ? getTroopById(removedId) : null;
      return {
        ok: true,
        slot,
        troopId: null,
        removedName: removedTroop?.name || null,
        formation: [...troopsData.formation],
      };
    }

    const troop = getTroopById(troopIdOrNull);
    if (!troop) {
      return { ok: false, reason: 'Binh lính không hợp lệ.' };
    }
    const otherSlot = slot === 0 ? 1 : 0;
    if (troopsData.formation[otherSlot] === troopIdOrNull) {
      return {
        ok: false,
        reason: `${troop.name} đã có trong đội hình! Mỗi loại chỉ được mang 1 lần.`,
      };
    }

    troopsData.formation[slot] = troopIdOrNull;
    this.persist();
    return {
      ok: true,
      slot,
      troopId: troopIdOrNull,
      troopName: troop.name,
      formation: [...troopsData.formation],
    };
  }

  swapTroopFormation() {
    const troopsData = this.getTroopsData();
    const tmp = troopsData.formation[0];
    troopsData.formation[0] = troopsData.formation[1];
    troopsData.formation[1] = tmp;
    this.persist();
    return {
      ok: true,
      formation: [...troopsData.formation],
    };
  }

  getSoulPoints() {
    return Math.max(0, Math.floor(Number(this.progress?.soulPoints) || 0));
  }

  persist() {
    this.onPersist(this.progress);
  }

  getTownHallStats(now = Date.now()) {
    const city = this.getCity();
    const level = city.buildings.town_hall || 1;
    const cfg = getBuildingLevelConfig('town_hall', level);
    const academyBonuses = computeAcademyBonuses(city.academy);
    const baseGoldPerMinute = cfg.goldPerMinute;
    const economyBonusPct = Math.round(academyBonuses.goldRatePct * 100);
    const effectiveGoldPerMinute = Number(
      (baseGoldPerMinute * (1 + academyBonuses.goldRatePct)).toFixed(2)
    );
    const goldPerHour = Math.round(effectiveGoldPerMinute * 60);
    const goldCap = cfg.goldCap;

    const elapsedMs = Math.max(0, now - (city.lastGoldCollectAt || now));
    const exactAccumulated = (elapsedMs / 60000) * effectiveGoldPerMinute;
    const pendingRaw = Math.min(goldCap, exactAccumulated);
    const pendingGold = Math.floor(pendingRaw);
    const fillPct = goldCap > 0 ? Math.max(0, Math.min(100, (pendingRaw / goldCap) * 100)) : 0;
    const isFull = pendingRaw >= goldCap;
    const remainingGold = Math.max(0, goldCap - pendingRaw);
    const timeToFullSec =
      effectiveGoldPerMinute > 0 && !isFull
        ? Math.ceil((remainingGold / effectiveGoldPerMinute) * 60)
        : 0;

    return {
      level,
      maxLevel: getBuildingById('town_hall').maxLevel,
      baseGoldPerMinute,
      economyBonusPct,
      effectiveGoldPerMinute,
      goldPerHour,
      goldCap,
      pendingExact: pendingRaw,
      pendingGold,
      fillPct,
      isFull,
      timeToFullSec,
    };
  }

  preserveAccumulatedGoldAtRate(accumulatedGold, newGoldPerMinute, newGoldCap, now) {
    const city = this.getCity();
    const clampedGold = Math.max(0, Math.min(newGoldCap, accumulatedGold));
    if (newGoldPerMinute <= 0) {
      city.lastGoldCollectAt = now;
      return;
    }
    const equivElapsedMs = (clampedGold / newGoldPerMinute) * 60000;
    city.lastGoldCollectAt = now - equivElapsedMs;
  }

  collectTownHallGold(now = Date.now()) {
    const stats = this.getTownHallStats(now);
    if (stats.pendingGold <= 0) {
      return {
        ok: false,
        amount: 0,
        newGold: this.progress.gold || 0,
        reason: 'Chưa có đủ Vàng để thu hoạch. Hãy chờ thêm vài giây!',
      };
    }

    const city = this.getCity();
    const harvested = stats.pendingGold;
    const leftoverFrac = Math.max(0, stats.pendingExact - harvested);
    this.progress.gold = (this.progress.gold || 0) + harvested;
    this.preserveAccumulatedGoldAtRate(
      leftoverFrac,
      stats.effectiveGoldPerMinute,
      stats.goldCap,
      now
    );
    if (!Number.isFinite(city.lastGoldCollectAt)) {
      city.lastGoldCollectAt = now;
    }
    this.persist();

    return {
      ok: true,
      amount: harvested,
      newGold: this.progress.gold,
    };
  }

  getBuildingState(buildingId, now = Date.now()) {
    const building = getBuildingById(buildingId);
    if (!building) return null;
    if (!building.unlocked) {
      return {
        ...building,
        level: 0,
        canUpgrade: false,
        isMax: false,
        blockedByTownHall: false,
        upgradeCostGold: null,
        canAfford: false,
        reason: building.comingSoonLabel || 'Sắp ra mắt',
      };
    }

    const city = this.getCity();
    const level = city.buildings[buildingId] || 1;
    const townHallLevel = city.buildings.town_hall || 1;
    const isMax = level >= building.maxLevel;
    const upgradeCostGold = isMax ? null : getBuildingUpgradeCost(buildingId, level);
    const blockedByTownHall = Boolean(
      !isMax && building.requiresTownHall && level >= townHallLevel
    );
    const gold = this.progress.gold || 0;
    const canAfford = upgradeCostGold !== null && gold >= upgradeCostGold;
    const canUpgrade = !isMax && !blockedByTownHall && canAfford;

    let reason = '';
    if (isMax) {
      reason = 'Đã đạt cấp tối đa';
    } else if (blockedByTownHall) {
      reason = `Cần Tòa Thị Chính Lv.${level + 1}`;
    } else if (!canAfford) {
      reason = `Cần ${upgradeCostGold} Vàng`;
    }

    return {
      ...building,
      level,
      townHallLevel,
      levelConfig: getBuildingLevelConfig(buildingId, level),
      nextLevelConfig: isMax ? null : getBuildingLevelConfig(buildingId, level + 1),
      isMax,
      blockedByTownHall,
      upgradeCostGold,
      canAfford,
      canUpgrade,
      reason,
      townHallStats: buildingId === 'town_hall' ? this.getTownHallStats(now) : null,
    };
  }

  upgradeBuilding(buildingId, now = Date.now()) {
    const state = this.getBuildingState(buildingId, now);
    if (!state || !state.unlocked) {
      return { ok: false, reason: 'Công trình chưa mở khóa.' };
    }
    if (state.isMax) {
      return { ok: false, reason: `${state.name} đã đạt cấp tối đa!` };
    }
    if (state.blockedByTownHall) {
      return { ok: false, reason: `Cần nâng Tòa Thị Chính lên Lv.${state.level + 1} trước!` };
    }
    if (!state.canAfford) {
      return {
        ok: false,
        reason: `Không đủ Vàng! Cần ${state.upgradeCostGold} Vàng để nâng ${state.name}.`,
      };
    }

    const city = this.getCity();
    let prevExactGold = 0;
    if (buildingId === 'town_hall') {
      prevExactGold = this.getTownHallStats(now).pendingExact;
    }

    this.progress.gold = (this.progress.gold || 0) - state.upgradeCostGold;
    const nextLevel = state.level + 1;
    city.buildings[buildingId] = nextLevel;

    if (buildingId === 'town_hall') {
      const nextStats = this.getTownHallStats(now);
      this.preserveAccumulatedGoldAtRate(
        prevExactGold,
        nextStats.effectiveGoldPerMinute,
        nextStats.goldCap,
        now
      );
    }

    this.persist();
    return {
      ok: true,
      buildingId,
      buildingName: state.name,
      prevLevel: state.level,
      newLevel: nextLevel,
      costGold: state.upgradeCostGold,
    };
  }

  getTechState(techId) {
    const tech = getAcademyTechById(techId);
    if (!tech) return null;
    const city = this.getCity();
    const academyLevel = city.buildings.academy || 1;
    const level = city.academy[techId] || 0;
    const isMax = level >= ACADEMY_MAX_LEVEL;
    const blockedByAcademy = !isMax && level >= academyLevel;
    const cost = isMax ? null : getAcademyResearchCost(techId, level);
    const soul = this.getSoulPoints();

    return {
      ...tech,
      level,
      maxLevel: ACADEMY_MAX_LEVEL,
      academyLevel,
      isMax,
      blockedByAcademy,
      cost,
      canAffordSoul: Boolean(cost && soul >= cost.soul),
      canResearchSoul: Boolean(!isMax && !blockedByAcademy && cost && soul >= cost.soul),
      currentBonusText: formatAcademyBonus(techId, level),
      nextBonusText: isMax ? 'TỐI ĐA' : formatAcademyBonus(techId, level + 1),
    };
  }

  getAllTechStates() {
    return ACADEMY_TECH_LIST.map((tech) => this.getTechState(tech.id));
  }

  researchTech(techId, now = Date.now()) {
    const state = this.getTechState(techId);
    if (!state) return { ok: false, reason: 'Không tìm thấy công nghệ.' };
    if (state.isMax) {
      return { ok: false, reason: `${state.name} đã đạt cấp tối đa!` };
    }
    if (state.blockedByAcademy) {
      return {
        ok: false,
        reason: `Cần nâng Học Viện lên Lv.${state.level + 1} để tiếp tục nghiên cứu ${state.name}!`,
      };
    }

    if (!state.canAffordSoul) {
      return {
        ok: false,
        reason: `Không đủ Chiến Hồn! Cần ${state.cost.soul} Chiến Hồn (kiếm ở Tháp Thí Luyện & Nông Trại).`,
      };
    }

    const city = this.getCity();
    let prevExactGold = 0;
    if (techId === 'economy') {
      prevExactGold = this.getTownHallStats(now).pendingExact;
    }

    this.progress.soulPoints = this.getSoulPoints() - state.cost.soul;

    const nextLevel = state.level + 1;
    city.academy[techId] = nextLevel;

    if (techId === 'economy') {
      const nextStats = this.getTownHallStats(now);
      this.preserveAccumulatedGoldAtRate(
        prevExactGold,
        nextStats.effectiveGoldPerMinute,
        nextStats.goldCap,
        now
      );
    }

    this.persist();
    return {
      ok: true,
      techId,
      techName: state.name,
      currency: 'soul',
      cost: state.cost.soul,
      prevLevel: state.level,
      newLevel: nextLevel,
      bonusText: formatAcademyBonus(techId, nextLevel),
    };
  }

  getFarmPlotsState(now = Date.now()) {
    const city = this.getCity();
    const farmLevel = city.buildings.farm || 1;
    const farmCfg = getBuildingLevelConfig('farm', farmLevel);
    const unlockedCount = farmCfg ? farmCfg.unlockedPlots : 1;
    const plots = [];

    for (let i = 0; i < FARM_MAX_PLOTS; i += 1) {
      if (i >= unlockedCount) {
        plots.push({
          index: i,
          status: 'locked',
          requiredFarmLevel: i + 1,
          seed: null,
          remainingMs: 0,
          progressPct: 0,
          rewardAmount: 0,
        });
        continue;
      }

      const rawPlot = city.farmPlots[i];
      if (!rawPlot) {
        plots.push({
          index: i,
          status: 'empty',
          requiredFarmLevel: i + 1,
          seed: null,
          remainingMs: 0,
          progressPct: 0,
          rewardAmount: 0,
        });
        continue;
      }

      const seed = getSeedById(rawPlot.seedId);
      if (!seed) {
        plots.push({
          index: i,
          status: 'empty',
          requiredFarmLevel: i + 1,
          seed: null,
          remainingMs: 0,
          progressPct: 0,
          rewardAmount: 0,
        });
        continue;
      }

      const durationMs = rawPlot.durationMs || seed.durationMs;
      const elapsedMs = Math.max(0, now - rawPlot.plantedAt);
      const remainingMs = Math.max(0, durationMs - elapsedMs);
      const progressPct = Math.max(0, Math.min(100, (elapsedMs / durationMs) * 100));
      const isReady = remainingMs <= 0;

      plots.push({
        index: i,
        status: isReady ? 'ready' : 'growing',
        requiredFarmLevel: i + 1,
        seed,
        plantedAt: rawPlot.plantedAt,
        durationMs,
        remainingMs,
        progressPct,
        rewardAmount: getSeedRewardAmount(seed.id, farmLevel),
      });
    }

    return plots;
  }

  plantSeed(plotIndex, seedId, now = Date.now()) {
    const city = this.getCity();
    const plots = this.getFarmPlotsState(now);
    const plot = plots[plotIndex];
    if (!plot) return { ok: false, reason: 'Ô đất không hợp lệ.' };
    if (plot.status === 'locked') {
      return { ok: false, reason: `Cần nâng Nông Trại lên Lv.${plot.requiredFarmLevel} để mở ô này.` };
    }
    if (plot.status !== 'empty') {
      return { ok: false, reason: 'Ô đất này đang có cây trồng.' };
    }
    const seed = getSeedById(seedId);
    if (!seed) return { ok: false, reason: 'Loại hạt giống không tồn tại.' };

    const cost = seed.costGold || 0;
    if (cost > 0 && (this.progress.gold || 0) < cost) {
      return { ok: false, reason: `Không đủ Vàng! Cần ${cost} Vàng.` };
    }
    if (cost > 0) {
      this.progress.gold -= cost;
    }

    city.farmPlots[plotIndex] = {
      seedId: seed.id,
      plantedAt: now,
      durationMs: seed.durationMs,
    };
    this.persist();

    return {
      ok: true,
      plotIndex,
      seed,
      rewardAmount: getSeedRewardAmount(seed.id, city.buildings.farm || 1),
    };
  }

  applyPlotReward(seed, rewardAmount) {
    if (seed.rewardType === 'gold') {
      this.progress.gold = (this.progress.gold || 0) + rewardAmount;
      return { gold: rewardAmount, exp: 0, soul: 0, levelsGained: 0, newLevel: this.progress.level };
    }
    if (seed.rewardType === 'exp') {
      const expReport = grantHeroExp(this.progress, rewardAmount, this.getClassData());
      return {
        gold: 0,
        exp: rewardAmount,
        soul: 0,
        levelsGained: expReport.levelsGained,
        newLevel: expReport.newLevel,
      };
    }
    this.progress.soulPoints = this.getSoulPoints() + rewardAmount;
    return { gold: 0, exp: 0, soul: rewardAmount, levelsGained: 0, newLevel: this.progress.level };
  }

  harvestPlot(plotIndex, now = Date.now()) {
    const plots = this.getFarmPlotsState(now);
    const plot = plots[plotIndex];
    if (!plot || plot.status !== 'ready') {
      return { ok: false, reason: 'Cây trồng chưa chín để thu hoạch.' };
    }
    const city = this.getCity();
    const result = this.applyPlotReward(plot.seed, plot.rewardAmount);
    city.farmPlots[plotIndex] = null;
    this.persist();

    return {
      ok: true,
      plotIndex,
      seed: plot.seed,
      ...result,
    };
  }

  harvestAllReady(now = Date.now()) {
    const plots = this.getFarmPlotsState(now);
    const readyPlots = plots.filter((p) => p.status === 'ready');
    if (readyPlots.length === 0) {
      return { ok: false, count: 0, reason: 'Chưa có ô đất nào chín để thu hoạch.' };
    }

    const city = this.getCity();
    let totalGold = 0;
    let totalExp = 0;
    let totalSoul = 0;
    let totalLevelsGained = 0;

    for (const plot of readyPlots) {
      const reward = this.applyPlotReward(plot.seed, plot.rewardAmount);
      totalGold += reward.gold;
      totalExp += reward.exp;
      totalSoul += reward.soul;
      totalLevelsGained += reward.levelsGained;
      city.farmPlots[plot.index] = null;
    }

    this.persist();
    return {
      ok: true,
      count: readyPlots.length,
      gold: totalGold,
      exp: totalExp,
      soul: totalSoul,
      levelsGained: totalLevelsGained,
      newLevel: this.progress.level,
    };
  }

  speedUpFarm(ms = FARM_SPEEDUP_MS, now = Date.now()) {
    const city = this.getCity();
    const farmCfg = getBuildingLevelConfig('farm', city.buildings.farm || 1);
    const unlockedCount = farmCfg ? farmCfg.unlockedPlots : 1;
    const safeMs = Math.max(0, Number(ms) || 0);
    let affected = 0;

    for (let i = 0; i < unlockedCount; i += 1) {
      const raw = city.farmPlots[i];
      if (!raw) continue;
      const elapsed = Math.max(0, now - raw.plantedAt);
      if (elapsed < raw.durationMs) {
        raw.plantedAt -= safeMs;
        affected += 1;
      }
    }

    if (affected === 0) {
      return { ok: false, affected: 0, reason: 'Không có cây nào đang lớn để tăng tốc.' };
    }

    this.persist();
    return {
      ok: true,
      affected,
      secondsAdded: Math.round(safeMs / 1000),
    };
  }

  getNotifications(now = Date.now()) {
    const thStats = this.getTownHallStats(now);
    const plots = this.getFarmPlotsState(now);
    const readyCount = plots.filter((p) => p.status === 'ready').length;
    const growingCount = plots.filter((p) => p.status === 'growing').length;
    const techs = this.getAllTechStates();
    const researchableCount = techs.filter((t) => t.canResearchSoul).length;
    const townHallUpgrade = this.getBuildingState('town_hall', now);
    const barracksUpgrade = this.getBuildingState('barracks', now);
    const formation = this.getTroopFormation();
    const emptySlots = formation.filter((id) => !id).length;

    return {
      townHall: {
        hasGold: thStats.pendingGold >= 10,
        pendingGold: thStats.pendingGold,
        isFull: thStats.isFull,
        fillPct: thStats.fillPct,
        canUpgrade: Boolean(townHallUpgrade?.canUpgrade),
        showRedDot: thStats.isFull || thStats.fillPct >= 80 || Boolean(townHallUpgrade?.canUpgrade),
      },
      farm: {
        readyCount,
        growingCount,
        showRedDot: readyCount > 0,
      },
      academy: {
        researchableCount,
        showRedDot: researchableCount > 0,
      },
      barracks: {
        emptySlots,
        canUpgrade: Boolean(barracksUpgrade?.canUpgrade),
        showRedDot: emptySlots > 0 || Boolean(barracksUpgrade?.canUpgrade),
      },
    };
  }
}
