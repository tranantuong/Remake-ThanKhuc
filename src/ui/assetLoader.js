import { SPIRIT_LIST } from '../data/spirits.js';
import { getSpiritSpriteEntry, preloadSpiritSprites } from '../utils/spiritSlicer.js';
import {
  getAssimilationSprite,
  preloadAssimilationSprites,
} from '../utils/assimilationSlicer.js';

const EMPTY_ASSET_ENTRY = Object.freeze({
  loaded: false,
  isFallback: true,
  image: null,
  meta: null,
});

function createImageAsset(meta) {
  if (!meta || typeof meta.src !== 'string' || !meta.src.trim()) {
    return Promise.resolve({
      loaded: false,
      isFallback: true,
      image: null,
      meta: meta || null,
    });
  }

  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;

    const finish = (loaded) => {
      if (settled) return;
      settled = true;
      img.onload = null;
      img.onerror = null;
      resolve({
        loaded,
        isFallback: !loaded,
        image: loaded ? img : null,
        meta,
      });
    };

    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = meta.src;
  });
}

export class AssetLoader {
  constructor() {
    this.manifest = null;
    this.manifestLoaded = false;
    this.backgrounds = new Map();
    this.buildings = new Map();
    this.characters = new Map();
    this.enemies = new Map();
    this.companions = new Map();
    this.troops = new Map();
    this.wings = new Map();
    this.vfx = new Map();
    this.ui = new Map();
    this.summary = {
      total: 0,
      loaded: 0,
      fallback: 0,
      manifestLoaded: false,
    };
  }

  async loadManifest(manifestUrl = './assets/manifest.json') {
    this.backgrounds.clear();
    this.buildings.clear();
    this.characters.clear();
    this.enemies.clear();
    this.companions.clear();
    this.troops.clear();
    this.wings.clear();
    this.vfx.clear();
    this.ui.clear();

    let data = null;
    try {
      const response = await fetch(manifestUrl, { cache: 'no-store' });
      if (response.ok) {
        data = await response.json();
        this.manifestLoaded = true;
      }
    } catch {
      this.manifestLoaded = false;
    }

    this.manifest = data || {};
    const tasks = [];

    const queueFlatCategory = (categoryObj, targetMap) => {
      if (!categoryObj || typeof categoryObj !== 'object') return;
      for (const [key, meta] of Object.entries(categoryObj)) {
        tasks.push(
          createImageAsset(meta).then((entry) => {
            targetMap.set(key, entry);
            return entry;
          })
        );
      }
    };

    const queueAnimCategory = (categoryObj, targetMap) => {
      if (!categoryObj || typeof categoryObj !== 'object') return;
      for (const [entityKey, anims] of Object.entries(categoryObj)) {
        if (!anims || typeof anims !== 'object') continue;
        const animMap = {};
        targetMap.set(entityKey, animMap);

        for (const [animName, meta] of Object.entries(anims)) {
          tasks.push(
            createImageAsset(meta).then((entry) => {
              animMap[animName] = entry;
              return entry;
            })
          );
        }
      }
    };

    queueFlatCategory(this.manifest.backgrounds, this.backgrounds);
    queueFlatCategory(this.manifest.buildings, this.buildings);
    queueFlatCategory(this.manifest.wings, this.wings);
    queueFlatCategory(this.manifest.vfx, this.vfx);
    queueFlatCategory(this.manifest.ui, this.ui);

    queueAnimCategory(this.manifest.characters, this.characters);
    queueAnimCategory(this.manifest.enemies, this.enemies);
    queueAnimCategory(this.manifest.companions, this.companions);
    queueAnimCategory(this.manifest.troops, this.troops);

    const spiritTask = preloadSpiritSprites(this.manifest.spiritSheets);
    const assimilationTask = preloadAssimilationSprites(this.manifest.assimilationSheets);
    const [results, spiritSummary, assimilationSummary] = await Promise.all([
      Promise.all(tasks),
      spiritTask,
      assimilationTask,
    ]);

    for (const spirit of SPIRIT_LIST) {
      this.companions.set(spirit.id, {
        idle: getSpiritSpriteEntry(spirit.id),
      });
    }

    const loadedCount =
      results.filter((entry) => entry.loaded).length +
      (spiritSummary?.loaded || 0) +
      (assimilationSummary?.loaded || 0);
    const totalCount =
      results.length + (spiritSummary?.total || 0) + (assimilationSummary?.total || 0);

    this.summary = {
      total: totalCount,
      loaded: loadedCount,
      fallback: Math.max(0, totalCount - loadedCount),
      manifestLoaded: this.manifestLoaded,
    };

    return this.getSummary();
  }

  getBackground(key) {
    return this.backgrounds.get(key) || EMPTY_ASSET_ENTRY;
  }

  getBuilding(key) {
    return this.buildings.get(key) || EMPTY_ASSET_ENTRY;
  }

  getCharacterAnims(charId) {
    return this.characters.get(charId) || {};
  }

  getCharacterAnim(charId, animName) {
    const anims = this.characters.get(charId);
    return (anims && anims[animName]) || EMPTY_ASSET_ENTRY;
  }

  getEnemyAnims(enemyId) {
    return this.enemies.get(enemyId) || {};
  }

  getCompanionAnims(compId) {
    return this.companions.get(compId) || {};
  }

  getTroopAnims(troopId) {
    return this.troops.get(troopId) || {};
  }

  getWing(wingId) {
    return this.wings.get(wingId) || EMPTY_ASSET_ENTRY;
  }

  getVfx(vfxId) {
    return this.vfx.get(vfxId) || EMPTY_ASSET_ENTRY;
  }

  getUiAsset(uiId) {
    return this.ui.get(uiId) || EMPTY_ASSET_ENTRY;
  }

  getAssimilationSprite(classId, spiritId) {
    return getAssimilationSprite(classId, spiritId);
  }

  getSummary() {
    return { ...this.summary };
  }
}
