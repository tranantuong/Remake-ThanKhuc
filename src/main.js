import {
  BATTLE_FORMATION,
  CLASSES,
  CLASS_LIST,
  STAGE_CONFIG,
} from './data/classes.js';
import {
  COMPANION_LIST,
  DEFAULT_COMPANION_BY_CLASS,
  getCompanionById,
} from './data/companions.js';
import {
  FUSION_CONFIG,
  SPIRIT_LIST,
  RARITY_META,
  computeSpiritEffectiveStats,
  computeSpiritPassive,
  formatStars,
  getOwnedSpiritIds,
  getSpiritBreakthrough,
  getSpiritById,
  getSpiritFusionInfo,
  getStarterSpiritForClass,
  isSpiritOwned,
} from './data/spirits.js';
import {
  UPGRADE_CONFIG,
  applyBattleVictoryRewards,
  applySpireVictoryRewards,
  clearSaveData,
  computeCombatPower,
  computeHeroEffectiveStats,
  createDefaultSave,
  executeSpireSweep,
  getUpgradeCost,
  initializeCreatedCharacterSave,
  loadSaveData,
  persistSaveData,
} from './data/progression.js';
import { DEFAULT_WING_ID, getWingById } from './data/wings.js';
import { getClassSkills } from './data/skills.js';
import { generateSpireFloor, getSpireSweepStatus } from './data/spire.js';
import { STAGES, getStageByNumber } from './data/stages.js';
import { getTroopById, getTroopEffectiveStats } from './data/troops.js';
import { BATTLE_STATES, MELEE_PHASES } from './engine/stateMachine.js';
import { CombatEngine } from './engine/combat.js';
import { executeGachaPull } from './engine/gacha.js';
import { QteController } from './engine/qte.js';
import { SoundEngine } from './engine/audio.js';
import { CityManager } from './engine/cityManager.js';
import { AssetLoader } from './ui/assetLoader.js';
import { SpritePlayer } from './ui/spritePlayer.js';
import { BattleRenderer } from './ui/renderer.js';
import { VfxSystem } from './ui/vfx.js';
import { BattleHud } from './ui/hud.js';
import { CityView } from './ui/cityView.js';
import { AstrologyView, renderSpiritVisualHtml } from './ui/astrologyView.js';
import { getSpiritDataUrl } from './utils/spiritSlicer.js';

const CHAR_CREATE_CLASS_ORDER = ['knight', 'dual_blade', 'archer', 'mage'];
const RANDOM_HERO_NAMES = [
  'Thiên Kiếm',
  'Lôi Đế',
  'Tinh Linh Vương',
  'Bạch Ảnh',
  'Hỏa Phượng',
  'Phong Sát',
  'Hàn Nguyệt',
  'Quang Minh',
  'Hắc Dạ',
  'Thần Vũ',
];

export class GameApp {
  constructor() {
    this.canvas = document.getElementById('battle-canvas');
    this.stageEl = document.getElementById('game-stage');
    this.cityScreenEl = document.getElementById('city-hub-screen');
    this.charCreateScreenEl = document.getElementById('char-create-screen');
    this.charCreateCardsEl = document.getElementById('char-create-cards');
    this.charCreateNameInputEl = document.getElementById('char-create-name-input');
    this.selectScreenEl = document.getElementById('class-select-screen');
    this.battleHudEl = document.getElementById('battle-hud');
    this.classCardsEl = document.getElementById('class-cards');
    this.companionCardsEl = document.getElementById('companion-cards');

    this.assetLoader = new AssetLoader();
    this.renderer = new BattleRenderer(this.canvas, this.assetLoader);
    this.hud = new BattleHud();
    this.audio = new SoundEngine();
    this.vfx = new VfxSystem(this.assetLoader);
    this.qte = new QteController();
    this.autoSkipDefenseQte = false;
    try {
      this.autoSkipDefenseQte = window.localStorage.getItem('than_khuc_remake_skip_def_qte') === '1';
    } catch {
      this.autoSkipDefenseQte = false;
    }

    this.progress = loadSaveData(
      CLASS_LIST.map((c) => c.id),
      SPIRIT_LIST.map((c) => c.id),
      STAGES.length
    );
    this.mode = 'city';
    this.pendingCreateClassId = 'knight';
    this.currentBattleMode = 'story';
    this.currentSpireFloor = Math.max(1, (this.progress.maxSpireFloor || 0) + 1);
    this.activeCampaignTab = 'story';
    this.selectedSpireFloor = this.currentSpireFloor;
    this.cityTickAcc = 0;
    this.selectedClassId = this.progress.selectedClassId;
    this.selectedCompanionId = this.progress.selectedCompanionId;
    this.currentStageNumber = Math.min(
      this.progress.highestUnlockedStage || 1,
      Math.max(1, this.progress.lastStageNumber || 1)
    );

    this.cityManager = new CityManager(this.progress, {
      onPersist: (nextProgress) => {
        persistSaveData(nextProgress);
      },
      getClassData: () => CLASSES[this.selectedClassId] || CLASSES.knight,
    });
    this.cityView = new CityView({
      cityManager: this.cityManager,
      assetLoader: this.assetLoader,
      audio: this.audio,
      callbacks: {
        getHeroContext: () => this.getCityHeroContext(),
        onOpenCampaign: (tab) => this.openStageMap(tab || this.activeCampaignTab || 'story'),
        onOpenAstrology: () => this.openAstrologyModal(),
        onCityChanged: () => this.handleCityStateChanged(),
      },
    });
    this.astrologyView = new AstrologyView({
      audio: this.audio,
      callbacks: {
        getProgress: () => this.progress,
        onPull: (count) => this.handleGachaPull(count),
        onEquipSpirit: (spiritId) => this.selectOwnedCompanion(spiritId),
        onClose: () => this.refreshAllUiAfterSpiritChange(),
      },
    });
    this.rafId = null;
    this.lastFrameTime = 0;
    this.elapsedTime = 0;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.shakeDuration = 0.22;
    this.shakeMagnitude = 0;

    this.state = {
      stage: getStageByNumber(1),
      player: null,
      companion: null,
      troops: [],
      wingsPlayer: null,
      enemies: [],
      selectedEnemyId: null,
      activeVfx: [],
      floatingTexts: [],
      vfxSystem: this.vfx,
      cameraShake: { x: 0, y: 0 },
    };

    this.combat = new CombatEngine({
      getSelectedEnemy: () => this.getSelectedEnemy(),
      setSelectedEnemy: (enemyId) => {
        this.state.selectedEnemyId = enemyId;
      },
      onHudSync: () => this.syncBattleHud(),
      onStateChange: () => this.syncBattleHud(),
      onTicker: (text) => this.hud.setTicker(text),
      onQteRequest: (skill, done) => {
        this.audio.playQteStart();
        this.hud.setTicker(`Canh thời gian QTE cho "${skill.name}" — Bấm Space hoặc Click!`);
        this.qte.start(skill, {
          onFeedback: (qteResult) => this.handleQteFeedback(skill, qteResult),
          onComplete: (qteResult) => {
            this.syncBattleHud();
            done(qteResult);
          },
        });
        this.syncBattleHud();
      },
      onDefenseQteRequest: (payload, done) => {
        this.audio.playParryStart();
        this.qte.startDefense({
          ...payload,
          onFeedback: () => {},
          onComplete: (parryResult) => {
            this.syncBattleHud();
            done(parryResult);
          },
        });
        this.syncBattleHud();
      },
      isDefenseQteAutoSkip: () => Boolean(this.autoSkipDefenseQte),
      onVfx: (vfxKey, vfxType, x, y, color, scale, meta) => {
        this.spawnVfx(vfxKey, vfxType, x, y, color, scale, meta);
      },
      onGroundDecal: (payload) => {
        this.vfx.spawnGroundDecal(payload);
      },
      onFloatingText: (x, y, text, color, fontSize, options) => {
        this.spawnFloatingText(x, y, text, color, fontSize, options);
      },
      onShake: (magnitude, duration) => this.triggerShake(magnitude, duration),
      onHitstop: (ms) => this.triggerHitstop(ms),
      onSfx: (eventName, payload) => this.handleSfxEvent(eventName, payload),
      onDashDust: (x, y, dir) => this.vfx.spawnDashDust(x, y, dir),
      onProjectile: (payload) => this.vfx.spawnProjectile(payload),
      onFlash: (color, alpha, duration) => this.vfx.triggerFlash(color, alpha, duration),
      onFusionBurst: ({ x, y, spirit }) => {
        if (!spirit) return;
        this.vfx.spawnFusionBurst({
          x,
          y,
          primaryColor: spirit.palette?.primary || '#ffe066',
          secondaryColor: spirit.palette?.secondary || '#ffffff',
          accentColor: spirit.palette?.accent || '#fff8d6',
          element: spirit.element || 'fire',
        });
      },
      onSkillTriggered: (slotIndex) => {
        this.hud.flashButton(`.skill-slot[data-slot-index="${slotIndex}"]`);
      },
      onBattleEnd: (payload) => this.handleBattleEnd(payload),
    });

    this.init();
  }

  async init() {
    this.updateStageScale();
    window.addEventListener('resize', () => this.updateStageScale());

    this.renderClassCards();
    this.renderCompanionCards();
    this.hud.populateQuickEquipmentSelects(this.progress, {
      onChangeClass: (classId) => this.applyQuickClassChange(classId),
      onChangeCompanion: (compId) => this.applyQuickCompanionChange(compId),
      onChangeWing: (wingId) => this.applyQuickWingChange(wingId),
      onChangeWeaponEnhance: (lv) => this.applyQuickWeaponEnhanceChange(lv),
    });
    this.refreshSelectProgress();
    this.hud.updateAudioButton(this.audio.isMuted());
    this.hud.updateDefenseQteToggle(this.autoSkipDefenseQte);
    this.hud.updateHudGold(this.progress.gold);
    this.bindEvents();

    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready.catch(() => {}),
        new Promise((resolve) => window.setTimeout(resolve, 1200)),
      ]);
    }

    const summary = await this.assetLoader.loadManifest('./assets/manifest.json');
    this.hud.updateManifestStatus(summary);
    this.cityView.applyLoadedAssets();
    this.renderCompanionCards();

    this.setupBattleEntities(this.selectedClassId, this.currentStageNumber);
    if (!this.progress.characterCreated) {
      this.showCharacterCreation();
    } else {
      this.showCityHub();
    }
    this.startLoop();
  }

  getCityHeroContext() {
    const cls = CLASSES[this.selectedClassId] || CLASSES.knight;
    const companionData = getCompanionById(this.selectedCompanionId);
    const effectiveStats = computeHeroEffectiveStats(cls, this.progress);
    const combatPower = computeCombatPower(effectiveStats);
    return {
      progress: this.progress,
      classData: cls,
      companionData,
      effectiveStats,
      combatPower,
      currentStageNumber: this.currentStageNumber,
    };
  }

  handleCityStateChanged() {
    this.refreshSelectProgress();
    this.hud.updateHudGold(this.progress.gold);
    this.cityView.updateTopBar();
    this.cityView.updateMapBadges();
    this.refreshHeroEquipmentInPlace();
  }

  updateStageScale() {
    const scaleX = window.innerWidth / STAGE_CONFIG.width;
    const scaleY = window.innerHeight / STAGE_CONFIG.height;
    const scale = Math.min(scaleX, scaleY);
    const clamped = Math.max(0.35, Math.min(scale, 1.5));
    this.stageEl.style.setProperty('--stage-scale', clamped.toFixed(4));
    this.renderer.syncResolution();
    if (this.cityView) this.cityView.handleViewportResize();
  }

  openAstrologyModal(initialTab = 'summon') {
    this.audio.unlock();
    this.audio.playUiClick();
    this.astrologyView.open(initialTab);
  }

  handleGachaPull(count) {
    const result = executeGachaPull(this.progress, count);
    if (!result.ok) {
      return result;
    }
    persistSaveData(this.progress);
    this.refreshAllUiAfterSpiritChange();
    return result;
  }

  refreshAllUiAfterSpiritChange() {
    this.renderClassCards();
    this.renderCompanionCards();
    this.hud.populateQuickEquipmentSelects(this.progress, {
      onChangeClass: (classId) => this.applyQuickClassChange(classId),
      onChangeCompanion: (compId) => this.applyQuickCompanionChange(compId),
      onChangeWing: (wingId) => this.applyQuickWingChange(wingId),
      onChangeWeaponEnhance: (lv) => this.applyQuickWeaponEnhanceChange(lv),
    });
    this.refreshSelectProgress();
    this.hud.updateHudGold(this.progress.gold);
    this.cityView.updateTopBar();
    this.cityView.updateMapBadges();
    this.refreshHeroEquipmentInPlace();
  }

  selectOwnedCompanion(spiritId) {
    if (!isSpiritOwned(this.progress, spiritId)) return false;
    const spirit = getSpiritById(spiritId);
    this.selectedCompanionId = spirit.id;
    this.saveProgressPatch({
      selectedCompanionId: spirit.id,
      spiritFormation: [spirit.id],
    });
    this.highlightSelectedCompanionCard();
    if (this.mode === 'battle') {
      if (this.combat.isFused() || (this.state.companion && this.state.companion.fusionState !== 'idle')) {
        this.combat.endFusion({ silent: true });
      }
      const prevRage = this.state.companion ? this.state.companion.rage : FUSION_CONFIG.startEnergy;
      const nextEntity = this.createCompanionEntity(spirit, prevRage);
      this.state.companion = nextEntity;
      this.combat.setCompanion(nextEntity);
      this.refreshHeroEquipmentInPlace();
      this.syncBattleHud();
    } else {
      this.setupBattleEntities(this.selectedClassId, this.currentStageNumber);
    }
    this.renderCompanionCards();
    this.cityView.updateTopBar();
    this.cityView.updateMapBadges();
    return true;
  }

  showCharacterCreation() {
    this.combat.abort();
    this.qte.cancel();
    this.vfx.clear();
    this.hitstopTimer = 0;
    this.hud.hideResultModal();
    this.hud.hideStageMapModal();
    this.hud.hideUpgradeModal();
    this.hud.hideResetConfirmModal();
    this.cityView.closeBuildingModal();
    this.astrologyView.modalEl?.classList.add('hidden');
    this.astrologyView.clearTimers();
    this.cityView.stopAmbientVfx();

    this.mode = 'create';
    if (this.cityScreenEl) this.cityScreenEl.classList.add('hidden');
    this.selectScreenEl.classList.add('hidden');
    this.battleHudEl.classList.add('hidden');
    if (this.charCreateScreenEl) this.charCreateScreenEl.classList.remove('hidden');

    this.pendingCreateClassId = 'knight';
    if (this.charCreateNameInputEl) {
      this.charCreateNameInputEl.value = '';
    }
    this.renderCharCreateCards();
  }

  renderCharCreateCards() {
    if (!this.charCreateCardsEl) return;
    this.charCreateCardsEl.innerHTML = '';

    for (const classId of CHAR_CREATE_CLASS_ORDER) {
      const cls = CLASSES[classId];
      if (!cls) continue;
      const displayName = classId === 'knight' ? 'Hiệp Sĩ' : cls.name;
      const starterId = getStarterSpiritForClass(classId);
      const starterSpirit = getSpiritById(starterId);
      const starterSpriteUrl = getSpiritDataUrl(starterSpirit.id);
      const starterVisual = starterSpriteUrl
        ? `<img class="char-starter-spirit-img" src="${starterSpriteUrl}" alt="${starterSpirit.name}" draggable="false" />`
        : `${starterSpirit.icon} `;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `char-create-card${classId === this.pendingCreateClassId ? ' selected' : ''}`;
      card.dataset.createClassId = classId;

      card.innerHTML = `
        <span class="card-selected-badge">ĐÃ CHỌN</span>
        <div class="char-create-portrait" style="background: radial-gradient(circle at 50% 60%, ${cls.palette.primary}38 0%, rgba(16,12,24,0.92) 78%);">
          <img src="assets/characters/${cls.spriteKey}_idle.png" alt="${displayName}" draggable="false" />
        </div>
        <div class="char-create-head">
          <span class="char-create-emblem" style="border-color:${cls.palette.accent};color:${cls.palette.accent};">${cls.emblem}</span>
          <div>
            <h3>${displayName}</h3>
            <div class="char-create-role">${cls.role}</div>
          </div>
        </div>
        <div class="card-stats">
          ${this.renderStatBar('HP', cls.statRatings.hp, cls.baseStats.maxHp, 'linear-gradient(90deg,#a61e26,#f05a3c)')}
          ${this.renderStatBar('Công', cls.statRatings.atk, cls.baseStats.atk, 'linear-gradient(90deg,#c96f16,#ffca4f)')}
          ${this.renderStatBar('Thủ', cls.statRatings.def, cls.baseStats.def, 'linear-gradient(90deg,#2d6a9f,#66c2ff)')}
          ${this.renderStatBar('Bạo', cls.statRatings.crit, `${Math.round(cls.baseStats.critRate * 100)}%`, 'linear-gradient(90deg,#7036b8,#d08cff)')}
        </div>
        <div class="char-starter-spirit">
          <span>Anh Linh khởi đầu (4★):</span>
          <strong>${starterVisual}${starterSpirit.name}</strong>
        </div>
      `;

      card.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.pendingCreateClassId = classId;
        const cards = this.charCreateCardsEl.querySelectorAll('.char-create-card');
        for (const el of cards) {
          el.classList.toggle('selected', el.dataset.createClassId === classId);
        }
      });

      this.charCreateCardsEl.appendChild(card);
    }
  }

  confirmCharacterCreation() {
    this.audio.unlock();
    const rawName = this.charCreateNameInputEl ? this.charCreateNameInputEl.value : '';
    const nextSave = initializeCreatedCharacterSave(this.pendingCreateClassId, rawName);
    this.progress = nextSave;
    this.cityManager.setProgress(this.progress);
    persistSaveData(this.progress);

    this.selectedClassId = this.progress.selectedClassId;
    this.selectedCompanionId = this.progress.selectedCompanionId;
    this.currentStageNumber = 1;
    this.currentBattleMode = 'story';
    this.currentSpireFloor = 1;
    this.selectedSpireFloor = 1;
    this.activeCampaignTab = 'story';

    this.renderClassCards();
    this.renderCompanionCards();
    this.hud.populateQuickEquipmentSelects(this.progress, {
      onChangeClass: (classId) => this.applyQuickClassChange(classId),
      onChangeCompanion: (compId) => this.applyQuickCompanionChange(compId),
      onChangeWing: (wingId) => this.applyQuickWingChange(wingId),
      onChangeWeaponEnhance: (lv) => this.applyQuickWeaponEnhanceChange(lv),
    });
    this.refreshSelectProgress();
    this.hud.updateHudGold(this.progress.gold);
    this.setupBattleEntities(this.selectedClassId, this.currentStageNumber);

    this.audio.playLevelUp();
    if (this.charCreateScreenEl) this.charCreateScreenEl.classList.add('hidden');
    this.showCityHub();
    const starter = getSpiritById(this.selectedCompanionId);
    this.cityView.showToast(
      `Chào mừng ${this.progress.heroName}! Nhận 💎 1.200 Tinh Thạch & ${starter.name} (4★) — hãy ghé Đài Tinh Chiêm!`
    );
  }

  renderClassCards() {
    this.classCardsEl.innerHTML = '';
    const isLocked = Boolean(this.progress.characterCreated);
    const lockBanner = document.getElementById('class-lock-banner');
    if (lockBanner) {
      const currentCls = CLASSES[this.selectedClassId] || CLASSES.knight;
      const heroLabel = this.progress.heroName || currentCls.name;
      lockBanner.textContent = isLocked
        ? `🔒 Nhân vật "${heroLabel}" — Hệ ${currentCls.name} đã khóa cố định (muốn đổi hệ hãy chọn Tạo Nhân Vật Mới)`
        : 'Chọn hệ nhân vật cho hành trình';
    }

    for (const cls of CLASS_LIST) {
      const isSelected = cls.id === this.selectedClassId;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `class-card${isSelected ? ' selected' : ''}${isLocked && isSelected ? ' locked-active' : ''}${isLocked && !isSelected ? ' locked-other' : ''}`;
      card.dataset.classId = cls.id;
      if (isLocked && !isSelected) {
        card.disabled = true;
      }

      const badgeLabel = isLocked
        ? isSelected
          ? '🔒 CLASS CỐ ĐỊNH'
          : '🔒 ĐÃ KHÓA'
        : 'ĐÃ CHỌN';

      card.innerHTML = `
        <span class="card-selected-badge${isLocked && !isSelected ? ' locked' : ''}">${badgeLabel}</span>
        <div class="card-top">
          <div class="card-emblem" style="background: radial-gradient(circle, ${cls.palette.primary}44 0%, #171020 80%); border-color: ${cls.palette.accent}; color: ${cls.palette.accent};">
            ${cls.emblem}
          </div>
          <div class="card-title-group">
            <h2>${cls.name}</h2>
            <div class="card-role">${cls.role}</div>
          </div>
        </div>
        <p class="card-desc">${cls.description}</p>
        <div class="card-stats">
          ${this.renderStatBar('HP', cls.statRatings.hp, cls.baseStats.maxHp, 'linear-gradient(90deg,#a61e26,#f05a3c)')}
          ${this.renderStatBar('Công', cls.statRatings.atk, cls.baseStats.atk, 'linear-gradient(90deg,#c96f16,#ffca4f)')}
          ${this.renderStatBar('Thủ', cls.statRatings.def, cls.baseStats.def, 'linear-gradient(90deg,#2d6a9f,#66c2ff)')}
          ${this.renderStatBar('Bạo', cls.statRatings.crit, `${Math.round(cls.baseStats.critRate * 100)}%`, 'linear-gradient(90deg,#7036b8,#d08cff)')}
        </div>
        <div class="card-companion">
          <span>${isLocked ? (isSelected ? 'Hệ đang sử dụng' : 'Không thể đổi hệ') : `Anh Linh: ${cls.companion.name}`}</span>
          <span>${cls.companion.elementLabel}</span>
        </div>
      `;

      if (!isLocked) {
        card.addEventListener('click', () => {
          this.audio.unlock();
          this.audio.playUiClick();
          this.selectedClassId = cls.id;
          this.selectedCompanionId =
            cls.defaultCompanionId ||
            DEFAULT_COMPANION_BY_CLASS[cls.id] ||
            this.selectedCompanionId;
          this.saveProgressPatch({
            selectedClassId: cls.id,
            selectedCompanionId: this.selectedCompanionId,
          });
          this.highlightSelectedCard();
          this.highlightSelectedCompanionCard();
          this.setupBattleEntities(cls.id, this.currentStageNumber);
        });
      }

      this.classCardsEl.appendChild(card);
    }
  }

  renderCompanionCards() {
    if (!this.companionCardsEl) return;
    this.companionCardsEl.innerHTML = '';

    const ownedIds = getOwnedSpiritIds(this.progress);
    const listIds = ownedIds.length > 0 ? ownedIds : [this.selectedCompanionId];

    for (const id of listIds) {
      const comp = getSpiritById(id);
      const bt = getSpiritBreakthrough(this.progress, comp.id);
      const stats = computeSpiritEffectiveStats(comp, bt);
      const passive = computeSpiritPassive(comp, bt, 1);
      const fusion = getSpiritFusionInfo(comp);
      const rarityInfo = RARITY_META[comp.rarity] || RARITY_META[3];

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `companion-card element-${comp.element} rarity-${comp.rarity}${comp.id === this.selectedCompanionId ? ' selected' : ''}`;
      card.dataset.companionId = comp.id;

      card.innerHTML = `
        <div class="comp-card-art">
          ${renderSpiritVisualHtml(comp, 'select-sm')}
        </div>
        <div class="comp-card-body">
          <div class="comp-card-title-row">
            <span class="comp-card-name">${comp.name}</span>
            <span class="rarity-tag rarity-tag-${comp.rarity}">${rarityInfo.code}</span>
            <span class="comp-card-badge">RA TRẬN</span>
          </div>
          <div class="comp-card-stars-row">
            <span class="comp-stars rarity-${comp.rarity}">${formatStars(comp.rarity)}</span>
            ${
              bt > 0
                ? `<span class="spirit-bt-pill active">Đột phá +${bt} (+${passive.passiveBonusPct}% NT)</span>`
                : `<span class="spirit-bt-pill">ĐP +0/5</span>`
            }
          </div>
          <div class="comp-card-role">+${stats.hp} HP • +${stats.atk} Công • +${stats.def} Thủ</div>
          <div class="comp-card-passive">✦ Nội tại: ${passive.description}</div>
          <div class="comp-card-fusion">⚡ Đồng Hóa [Q]: ${fusion.summary}</div>
        </div>
      `;

      card.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.selectOwnedCompanion(comp.id);
      });

      this.companionCardsEl.appendChild(card);
    }
  }

  highlightSelectedCompanionCard() {
    if (!this.companionCardsEl) return;
    const cards = this.companionCardsEl.querySelectorAll('.companion-card');
    for (const card of cards) {
      card.classList.toggle('selected', card.dataset.companionId === this.selectedCompanionId);
    }
  }

  createCompanionEntity(companionData, preserveRage = null) {
    const spriteKey = companionData.asset?.spriteKey ?? companionData.spriteKey ?? null;
    const compAnims = spriteKey ? this.assetLoader.getCompanionAnims(spriteKey) : {};
    const companionSprite = new SpritePlayer(compAnims, 'idle');
    const breakthrough = getSpiritBreakthrough(this.progress, companionData.id);
    const effectiveStats = computeSpiritEffectiveStats(companionData, breakthrough);
    const followOffsetX = BATTLE_FORMATION.companion.followOffsetX ?? 80;
    const followOffsetY = BATTLE_FORMATION.companion.followOffsetY ?? 22;
    const anchorX = this.state.player ? (this.state.player.homeX ?? this.state.player.x) : BATTLE_FORMATION.player.x;
    const anchorY = this.state.player ? (this.state.player.homeY ?? this.state.player.y) : BATTLE_FORMATION.player.y;
    return {
      id: companionData.id,
      species: companionData.species || 'orb',
      spriteKey,
      activeSpriteFilter: null,
      rarity: companionData.rarity || 3,
      renderHeight:
        companionData.renderHeight ||
        (companionData.rarity === 5 ? 118 : companionData.rarity === 4 ? 113 : 108),
      breakthrough,
      effectiveStats,
      kind: 'companion',
      isCompanion: true,
      name: companionData.name,
      icon: companionData.icon,
      element: companionData.element,
      elementLabel: companionData.elementLabel,
      ultimateName: 'Đồng Hóa',
      passive: companionData.passive,
      fusion: companionData.fusion,
      fusionState: 'idle',
      mergeAnim: null,
      vfxKey: companionData.vfxKey,
      vfxType: companionData.vfxType,
      followOffsetX,
      followOffsetY,
      x: anchorX + followOffsetX,
      y: anchorY + followOffsetY,
      scale: BATTLE_FORMATION.companion.scale,
      facing: BATTLE_FORMATION.companion.facing,
      palette: companionData.palette,
      maxRage: FUSION_CONFIG.maxEnergy,
      rage:
        preserveRage !== null
          ? Math.max(0, Math.min(FUSION_CONFIG.maxEnergy, preserveRage))
          : FUSION_CONFIG.startEnergy,
      statuses: [],
      idlePhase: 1.4,
      spritePlayer: companionSprite,
    };
  }

  renderStatBar(label, percent, valueText, gradient) {
    return `
      <div class="stat-row">
        <span class="stat-label">${label}</span>
        <div class="stat-bar">
          <div class="stat-fill" style="width:${percent}%; background:${gradient};"></div>
        </div>
        <span class="stat-num">${valueText}</span>
      </div>
    `;
  }

  highlightSelectedCard() {
    const cards = this.classCardsEl.querySelectorAll('.class-card');
    for (const card of cards) {
      card.classList.toggle('selected', card.dataset.classId === this.selectedClassId);
    }
  }

  bindEvents() {
    // Unlock Web Audio API strictly on first user gesture
    const unlockAudio = () => {
      this.audio.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true, capture: true });
    window.addEventListener('keydown', unlockAudio, { once: true, capture: true });

    document.getElementById('btn-enter-battle').addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiClick();
      const targetStage = Math.min(
        this.progress.highestUnlockedStage || 1,
        Math.max(1, this.currentStageNumber || 1)
      );
      this.enterBattle(this.selectedClassId, targetStage);
    });

    const openMapSelectBtn = document.getElementById('btn-open-stage-map-select');
    if (openMapSelectBtn) {
      openMapSelectBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.openStageMap();
      });
    }

    const backCitySelectBtn = document.getElementById('btn-back-to-city-select');
    if (backCitySelectBtn) {
      backCitySelectBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.showCityHub();
      });
    }

    const cityCharBtn = document.getElementById('btn-city-character');
    if (cityCharBtn) {
      cityCharBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.showClassSelect();
      });
    }

    const cityUpgradeBtn = document.getElementById('btn-city-upgrade');
    if (cityUpgradeBtn) {
      cityUpgradeBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.openUpgradeShop();
      });
    }

    const cityAudioBtn = document.getElementById('btn-city-audio');
    if (cityAudioBtn) {
      cityAudioBtn.addEventListener('click', () => {
        this.audio.unlock();
        const muted = this.audio.toggleMute();
        this.hud.updateAudioButton(muted);
        if (!muted) this.audio.playUiClick();
      });
    }

    const returnCityHudBtn = document.getElementById('btn-return-city-hud');
    if (returnCityHudBtn) {
      returnCityHudBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.showCityHub();
      });
    }

    const randomNameBtn = document.getElementById('btn-char-random-name');
    if (randomNameBtn && this.charCreateNameInputEl) {
      randomNameBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        const name = RANDOM_HERO_NAMES[Math.floor(Math.random() * RANDOM_HERO_NAMES.length)];
        this.charCreateNameInputEl.value = name;
      });
    }

    const confirmCreateBtn = document.getElementById('btn-char-create-confirm');
    if (confirmCreateBtn) {
      confirmCreateBtn.addEventListener('click', () => {
        this.confirmCharacterCreation();
      });
    }

    if (this.charCreateNameInputEl) {
      this.charCreateNameInputEl.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          this.confirmCharacterCreation();
        }
      });
    }

    const openAstroSelectBtn = document.getElementById('btn-open-astrology-select');
    if (openAstroSelectBtn) {
      openAstroSelectBtn.addEventListener('click', () => {
        this.openAstrologyModal('summon');
      });
    }

    const compSummonBtn = document.getElementById('btn-comp-summon-shortcut');
    if (compSummonBtn) {
      compSummonBtn.addEventListener('click', () => {
        this.openAstrologyModal('summon');
      });
    }

    const openUpgradeSelectBtn = document.getElementById('btn-open-upgrade-select');
    if (openUpgradeSelectBtn) {
      openUpgradeSelectBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.openUpgradeShop();
      });
    }

    const resetSelectBtn = document.getElementById('btn-reset-save-select');
    if (resetSelectBtn) {
      resetSelectBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.requestResetSave();
      });
    }

    const openMapHudBtn = document.getElementById('btn-open-stage-map-hud');
    if (openMapHudBtn) {
      openMapHudBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.openStageMap();
      });
    }

    const openUpgradeHudBtn = document.getElementById('btn-open-upgrade-hud');
    if (openUpgradeHudBtn) {
      openUpgradeHudBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.openUpgradeShop();
      });
    }

    document.getElementById('btn-change-class').addEventListener('click', () => {
      this.audio.playUiClick();
      this.showClassSelect();
    });

    const audioBtn = document.getElementById('btn-toggle-audio');
    if (audioBtn) {
      audioBtn.addEventListener('click', () => {
        this.audio.unlock();
        const muted = this.audio.toggleMute();
        this.hud.updateAudioButton(muted);
        if (!muted) this.audio.playUiClick();
      });
    }

    document.getElementById('btn-companion-skill').addEventListener('click', () => {
      if (this.mode !== 'battle') return;
      this.hud.flashButton('#btn-companion-skill');
      this.combat.useCompanionSkill();
    });

    const parryToggleBtn = document.getElementById('btn-toggle-defense-qte');
    if (parryToggleBtn) {
      parryToggleBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.autoSkipDefenseQte = !this.autoSkipDefenseQte;
        try {
          window.localStorage.setItem(
            'than_khuc_remake_skip_def_qte',
            this.autoSkipDefenseQte ? '1' : '0'
          );
        } catch {
          // ignore storage error
        }
        this.hud.updateDefenseQteToggle(this.autoSkipDefenseQte);
        this.hud.setTicker(
          this.autoSkipDefenseQte
            ? 'Đã tắt QTE phòng thủ (tự bỏ qua khi quái đánh).'
            : 'Đã bật QTE phòng thủ (Parry/Counter bằng Space hoặc Click).'
        );
      });
    }

    const parryOverlayEl = document.getElementById('parry-ring-overlay');
    if (parryOverlayEl) {
      parryOverlayEl.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.audio.unlock();
        if (this.qte.isActive()) {
          this.qte.trigger();
        }
      });
    }

    const qteContainerEl = document.getElementById('qte-container');
    if (qteContainerEl) {
      qteContainerEl.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.audio.unlock();
        if (this.qte.isActive()) {
          this.qte.trigger();
        }
      });
    }

    document.getElementById('btn-qte-hint').addEventListener('click', () => {
      this.audio.unlock();
      if (this.qte.isActive()) {
        this.hud.flashButton('#btn-qte-hint');
        this.qte.trigger();
      } else {
        this.triggerQtePreviewHint();
      }
    });

    this.canvas.addEventListener('pointerdown', (event) => {
      if (this.mode !== 'battle') return;
      this.audio.unlock();
      if (this.qte.isActive()) {
        event.preventDefault();
        this.qte.trigger();
        return;
      }
      const rect = this.canvas.getBoundingClientRect();
      // Convert using logical 1280x720 dimensions (independent of devicePixelRatio)
      const logicalX = (event.clientX - rect.left) * (STAGE_CONFIG.width / rect.width);
      const logicalY = (event.clientY - rect.top) * (STAGE_CONFIG.height / rect.height);
      const hitEnemy = this.renderer.hitTestEnemy(logicalX, logicalY, this.state.enemies);
      if (hitEnemy) {
        this.audio.playUiClick();
        this.state.selectedEnemyId = hitEnemy.id;
        this.syncBattleHud();
        this.hud.setTicker(`Đã chọn mục tiêu: ${hitEnemy.name} (Lv.${hitEnemy.level}).`);
        this.spawnFloatingText(
          hitEnemy.x,
          hitEnemy.y - (hitEnemy.headHeight || 168) * hitEnemy.scale - 62,
          'MỤC TIÊU',
          '#ffe082',
          18,
          { variant: 'status' }
        );
      }
    });

    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.astrologyView?.isOpen()) {
        this.astrologyView.handleEscape();
        return;
      }
      if (event.key === 'Escape' && this.cityView.isModalOpen()) {
        this.cityView.closeBuildingModal();
        return;
      }
      if (this.mode !== 'battle') return;
      if (this.hud.isAnyModalOpen()) return;
      if (event.repeat) return;
      this.audio.unlock();

      const key = event.key.toLowerCase();
      if (key >= '1' && key <= '6') {
        if (this.qte.isActive()) return;
        const slotIndex = Number(key) - 1;
        this.combat.useSkill(slotIndex);
      } else if (key === 'q') {
        if (this.qte.isActive()) return;
        this.hud.flashButton('#btn-companion-skill');
        this.combat.useCompanionSkill();
      } else if (event.code === 'Space') {
        event.preventDefault();
        if (this.qte.isActive()) {
          this.hud.flashButton('#btn-qte-hint');
          this.qte.trigger();
        } else {
          this.triggerQtePreviewHint();
        }
      }
    });
  }

  enterBattle(classId, stageNumber = 1) {
    if (!CLASSES[classId]) return;
    const safeStage = Math.min(
      this.progress.highestUnlockedStage || 1,
      Math.max(1, Math.min(STAGES.length, Number(stageNumber) || 1))
    );
    this.combat.abort();
    this.qte.cancel();
    this.vfx.clear();
    this.hitstopTimer = 0;
    this.hud.hideResultModal();
    this.hud.hideStageMapModal();
    this.hud.hideUpgradeModal();
    this.hud.hideResetConfirmModal();

    this.selectedClassId = classId;
    this.currentBattleMode = 'story';
    this.currentStageNumber = safeStage;
    this.saveProgressPatch({
      selectedClassId: classId,
      selectedCompanionId: this.selectedCompanionId,
      lastStageNumber: safeStage,
    });

    const cls = CLASSES[classId];
    const stageData = getStageByNumber(safeStage);
    this.setupBattleEntitiesForStage(classId, stageData);

    this.mode = 'battle';
    this.cityView.stopAmbientVfx();
    if (this.cityScreenEl) this.cityScreenEl.classList.add('hidden');
    if (this.charCreateScreenEl) this.charCreateScreenEl.classList.add('hidden');
    this.cityView.closeBuildingModal();
    this.astrologyView.modalEl?.classList.add('hidden');
    this.selectScreenEl.classList.add('hidden');
    this.battleHudEl.classList.remove('hidden');

    const skills = getClassSkills(classId);
    this.hud.renderSkillBar(skills, (slotIndex) => {
      this.audio.unlock();
      this.combat.useSkill(slotIndex);
    });

    this.combat.startBattle({
      classData: cls,
      stageData,
      player: this.state.player,
      companion: this.state.companion,
      troops: this.state.troops,
      enemies: this.state.enemies,
    });
    this.syncBattleHud();
  }

  enterSpireBattle(classId, floorNumber = 1) {
    if (!CLASSES[classId]) return;
    const maxUnlockedFloor = Math.max(1, (this.progress.maxSpireFloor || 0) + 1);
    const safeFloor = Math.max(1, Math.min(maxUnlockedFloor, Math.floor(Number(floorNumber) || 1)));

    this.combat.abort();
    this.qte.cancel();
    this.vfx.clear();
    this.hitstopTimer = 0;
    this.hud.hideResultModal();
    this.hud.hideStageMapModal();
    this.hud.hideUpgradeModal();
    this.hud.hideResetConfirmModal();

    this.selectedClassId = classId;
    this.currentBattleMode = 'spire';
    this.currentSpireFloor = safeFloor;
    this.selectedSpireFloor = safeFloor;
    this.activeCampaignTab = 'spire';
    this.saveProgressPatch({
      selectedClassId: classId,
      selectedCompanionId: this.selectedCompanionId,
    });

    const cls = CLASSES[classId];
    const stageData = generateSpireFloor(safeFloor);
    this.setupBattleEntitiesForStage(classId, stageData);

    this.mode = 'battle';
    this.cityView.stopAmbientVfx();
    if (this.cityScreenEl) this.cityScreenEl.classList.add('hidden');
    if (this.charCreateScreenEl) this.charCreateScreenEl.classList.add('hidden');
    this.cityView.closeBuildingModal();
    this.astrologyView.modalEl?.classList.add('hidden');
    this.selectScreenEl.classList.add('hidden');
    this.battleHudEl.classList.remove('hidden');

    const skills = getClassSkills(classId);
    this.hud.renderSkillBar(skills, (slotIndex) => {
      this.audio.unlock();
      this.combat.useSkill(slotIndex);
    });

    this.combat.startBattle({
      classData: cls,
      stageData,
      player: this.state.player,
      companion: this.state.companion,
      troops: this.state.troops,
      enemies: this.state.enemies,
    });
    this.syncBattleHud();
  }

  showCityHub() {
    this.combat.abort();
    this.qte.cancel();
    this.vfx.clear();
    this.hitstopTimer = 0;
    this.hud.hideResultModal();
    this.hud.hideStageMapModal();
    this.hud.hideUpgradeModal();
    this.hud.hideResetConfirmModal();
    this.cityView.closeBuildingModal();
    this.mode = 'city';
    if (this.charCreateScreenEl) this.charCreateScreenEl.classList.add('hidden');
    this.astrologyView.modalEl?.classList.add('hidden');
    this.battleHudEl.classList.add('hidden');
    this.selectScreenEl.classList.add('hidden');
    if (this.cityScreenEl) this.cityScreenEl.classList.remove('hidden');
    this.refreshSelectProgress();
    this.hud.updateHudGold(this.progress.gold);
    this.cityView.syncAll();
    this.cityView.startAmbientVfx();
  }

  showClassSelect() {
    this.combat.abort();
    this.qte.cancel();
    this.vfx.clear();
    this.hitstopTimer = 0;
    this.hud.hideResultModal();
    this.hud.hideStageMapModal();
    this.hud.hideUpgradeModal();
    this.hud.hideResetConfirmModal();
    this.cityView.closeBuildingModal();
    this.mode = 'select';
    this.cityView.stopAmbientVfx();
    if (this.cityScreenEl) this.cityScreenEl.classList.add('hidden');
    if (this.charCreateScreenEl) this.charCreateScreenEl.classList.add('hidden');
    this.battleHudEl.classList.add('hidden');
    this.selectScreenEl.classList.remove('hidden');
    this.renderClassCards();
    this.renderCompanionCards();
    this.refreshSelectProgress();
    this.setupBattleEntities(this.selectedClassId, this.currentStageNumber);
  }

  saveProgressPatch(patch = {}) {
    this.progress = { ...this.progress, ...patch };
    this.cityManager.setProgress(this.progress);
    persistSaveData(this.progress);
    this.refreshSelectProgress();
    this.hud.syncQuickEquipmentBadges(this.progress);
    this.hud.updateHudGold(this.progress.gold);
    this.cityView.updateTopBar();
    this.cityView.updateMapBadges();
  }

  refreshHeroEquipmentInPlace() {
    if (!this.state.player) return;
    const cls = CLASSES[this.selectedClassId] || CLASSES.knight;
    const effectiveStats = computeHeroEffectiveStats(cls, this.progress);
    const hpRatio = this.state.player.maxHp > 0 ? this.state.player.hp / this.state.player.maxHp : 1;
    this.state.player.level = effectiveStats.level;
    this.state.player.maxHp = effectiveStats.maxHp;
    this.state.player.hp = Math.max(1, Math.min(effectiveStats.maxHp, Math.round(effectiveStats.maxHp * hpRatio)));
    this.state.player.atk = effectiveStats.atk;
    this.state.player.def = effectiveStats.def;
    this.state.player.speed = effectiveStats.speed;
    this.state.player.evasion = effectiveStats.evasion;
    this.state.player.critRate = effectiveStats.critRate;
    this.state.player.skillDamageMultiplier = effectiveStats.skillDamageMultiplier;
    this.state.player.baseBattleStats = {
      maxHp: effectiveStats.maxHp,
      atk: effectiveStats.atk,
      def: effectiveStats.def,
      critRate: effectiveStats.critRate,
      critDamage: effectiveStats.critDamage,
    };
    this.state.player.wing = effectiveStats.wing;
    this.state.player.weaponEnhance = effectiveStats.weaponEnhance;
    this.state.player.weaponVisual = effectiveStats.weaponVisual;
    const wingKey = effectiveStats.wing?.visual?.spriteKey || cls.wingsKey;
    const wingEntry = this.assetLoader.getWing(wingKey);
    this.state.wingsPlayer = new SpritePlayer({ idle: wingEntry }, 'idle');
    if (this.mode === 'battle') {
      this.combat.recalculateHeroCombatStats();
      this.syncBattleHud();
    }
  }

  applyQuickClassChange(classId) {
    if (this.progress.characterCreated) return;
    if (!CLASSES[classId]) return;
    this.audio.unlock();
    this.audio.playUiClick();
    this.selectedClassId = classId;
    this.saveProgressPatch({ selectedClassId: classId });
    this.highlightSelectedCard();
    if (this.mode === 'battle') {
      if (this.currentBattleMode === 'spire') {
        this.enterSpireBattle(classId, this.currentSpireFloor);
      } else {
        this.enterBattle(classId, this.currentStageNumber);
      }
      this.openUpgradeShop(`Đã chuyển sang Class ${CLASSES[classId].name}!`);
    } else {
      this.setupBattleEntities(classId, this.currentStageNumber);
      if (!this.hud.upgradeModalEl.classList.contains('hidden')) {
        this.openUpgradeShop(`Đã chuyển sang Class ${CLASSES[classId].name}!`);
      }
    }
  }

  applyQuickCompanionChange(companionId) {
    if (!isSpiritOwned(this.progress, companionId)) return;
    const compData = getSpiritById(companionId);
    if (!compData) return;
    this.audio.unlock();
    this.audio.playUiClick();
    this.selectOwnedCompanion(compData.id);
    if (!this.hud.upgradeModalEl.classList.contains('hidden')) {
      this.openUpgradeShop(`Đã đổi Anh Linh sang ${compData.name}!`);
    }
  }

  applyQuickWingChange(wingId) {
    const wing = getWingById(wingId || DEFAULT_WING_ID);
    this.audio.unlock();
    this.audio.playUiClick();
    this.saveProgressPatch({ equippedWingId: wing.id });
    this.refreshHeroEquipmentInPlace();
    if (!this.hud.upgradeModalEl.classList.contains('hidden')) {
      this.openUpgradeShop(`Đã trang bị ${wing.name} (Bậc ${wing.tier})!`);
    }
  }

  applyQuickWeaponEnhanceChange(enhanceLevel) {
    const lv = Math.max(0, Math.min(UPGRADE_CONFIG.weapon.maxLevel, Math.floor(Number(enhanceLevel) || 0)));
    this.audio.unlock();
    this.audio.playUiClick();
    this.progress.upgrades = {
      ...this.progress.upgrades,
      weapon: lv,
    };
    this.saveProgressPatch({});
    this.refreshHeroEquipmentInPlace();
    if (!this.hud.upgradeModalEl.classList.contains('hidden')) {
      this.openUpgradeShop(`Đã chỉnh cường hóa Vũ Khí sang +${lv}!`);
    }
  }

  refreshSelectProgress() {
    this.hud.updateSelectProgress({
      progress: this.progress,
      currentStageNumber: this.currentStageNumber,
      totalStages: STAGES.length,
    });
  }

  openStageMap(initialTab = null, feedbackText = '', feedbackIsError = false) {
    if (initialTab === 'story' || initialTab === 'spire') {
      this.activeCampaignTab = initialTab;
    }
    const maxUnlockedFloor = (this.progress.maxSpireFloor || 0) + 1;
    if (!this.selectedSpireFloor || this.selectedSpireFloor < 1) {
      this.selectedSpireFloor = maxUnlockedFloor;
    }
    const spireSweepStatus = getSpireSweepStatus(this.progress);

    this.hud.showStageMapModal({
      stages: STAGES,
      progress: this.progress,
      currentStageNumber: this.currentStageNumber,
      activeTab: this.activeCampaignTab,
      selectedSpireFloor: this.selectedSpireFloor,
      spireSweepStatus,
      spireFeedback: feedbackText,
      spireFeedbackIsError: feedbackIsError,
      onTabChange: (tab) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.activeCampaignTab = tab;
        if (tab === 'spire') {
          this.selectedSpireFloor = Math.max(1, (this.progress.maxSpireFloor || 0) + 1);
        }
        this.openStageMap(tab);
      },
      onSelectStage: (stageNumber) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.enterBattle(this.selectedClassId, stageNumber);
      },
      onSelectSpireFloor: (floorNumber) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.selectedSpireFloor = floorNumber;
        this.openStageMap('spire');
      },
      onChallengeSpireFloor: (floorNumber) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.enterSpireBattle(this.selectedClassId, floorNumber);
      },
      onSweepSpire: () => {
        this.handleSpireSweep();
      },
      onReturnCity: () => {
        this.audio.playUiClick();
        this.showCityHub();
      },
      onOpenUpgrade: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.openUpgradeShop();
      },
      onChangeClass: () => {
        this.audio.playUiClick();
        this.showClassSelect();
      },
      onRequestReset: () => {
        this.audio.playUiClick();
        this.requestResetSave();
      },
      onClose: () => {
        this.audio.playUiClick();
      },
    });
  }

  handleSpireSweep() {
    this.audio.unlock();
    const cls = CLASSES[this.selectedClassId] || CLASSES.knight;
    const res = executeSpireSweep(this.progress, cls);
    if (!res.ok) {
      this.openStageMap('spire', res.reason, true);
      return;
    }
    persistSaveData(this.progress);
    this.refreshSelectProgress();
    this.hud.updateHudGold(this.progress.gold);
    this.cityView.updateTopBar();
    this.cityView.updateMapBadges();
    if (res.levelsGained > 0) this.audio.playLevelUp();
    else this.audio.playUpgrade();

    const costNote = res.isFree ? 'miễn phí' : `tốn ${res.costGold} Vàng`;
    const lvNote = res.levelsGained > 0 ? ` • 🎉 Lên cấp Lv.${res.newLevel}!` : '';
    const msg = `✓ Càn quét Tầng 1→${res.targetFloor} (${costNote}): +${res.goldGained} Vàng • +${res.soulGained} Chiến Hồn • +${res.expGained} EXP (${res.chestCount} rương)${lvNote}`;
    this.cityView.showToast(msg, false);
    this.openStageMap('spire', msg, false);
  }

  openUpgradeShop(feedbackText = '', feedbackIsError = false, flashedId = null) {
    const cls = CLASSES[this.selectedClassId] || CLASSES.knight;
    const effectiveStats = computeHeroEffectiveStats(cls, this.progress);
    this.hud.showUpgradeModal({
      classData: cls,
      progress: this.progress,
      effectiveStats,
      feedbackText,
      feedbackIsError,
      flashedId,
      onBuyUpgrade: (upgradeId) => this.buyUpgrade(upgradeId),
      onQuickChangeClass: (classId) => this.applyQuickClassChange(classId),
      onQuickChangeCompanion: (compId) => this.applyQuickCompanionChange(compId),
      onQuickChangeWing: (wingId) => this.applyQuickWingChange(wingId),
      onQuickChangeWeaponEnhance: (lv) => this.applyQuickWeaponEnhanceChange(lv),
      onClose: () => {
        this.audio.playUiClick();
        this.refreshSelectProgress();
        this.hud.updateHudGold(this.progress.gold);
        if (!this.hud.stageMapModalEl.classList.contains('hidden')) {
          this.openStageMap();
        }
      },
    });
  }

  buyUpgrade(upgradeId) {
    const cfg = UPGRADE_CONFIG[upgradeId];
    if (!cfg) return;
    const curLv = (this.progress.upgrades && this.progress.upgrades[upgradeId]) || 0;
    const cost = getUpgradeCost(upgradeId, curLv);
    if (cost === null) {
      this.openUpgradeShop(`${cfg.name} đã đạt cấp tối đa!`, true);
      return;
    }
    if (this.progress.gold < cost) {
      this.openUpgradeShop(`Không đủ Vàng! Cần ${cost} Vàng để nâng ${cfg.name}.`, true);
      return;
    }

    this.audio.unlock();
    this.progress.gold -= cost;
    this.progress.upgrades = {
      ...this.progress.upgrades,
      [upgradeId]: curLv + 1,
    };
    persistSaveData(this.progress);
    this.audio.playUpgrade();

    this.refreshSelectProgress();
    this.hud.updateHudGold(this.progress.gold);
    if (this.mode === 'battle') {
      this.refreshHeroEquipmentInPlace();
    } else {
      this.setupBattleEntities(this.selectedClassId, this.currentStageNumber);
      this.cityView.updateTopBar();
      this.cityView.updateMapBadges();
    }
    this.openUpgradeShop(
      `✓ Cường hóa thành công ${cfg.name} lên Cấp ${curLv + 1}! Tiến độ đã tự động lưu.`,
      false,
      upgradeId
    );
  }

  requestResetSave() {
    this.hud.showResetConfirmModal({
      onConfirm: () => this.performResetSave(),
      onCancel: () => this.audio.playUiClick(),
    });
  }

  performResetSave() {
    clearSaveData();
    this.progress = createDefaultSave('knight', 'stone_golem');
    this.cityManager.setProgress(this.progress);
    this.selectedClassId = this.progress.selectedClassId;
    this.selectedCompanionId = this.progress.selectedCompanionId;
    this.currentStageNumber = 1;
    this.currentBattleMode = 'story';
    this.currentSpireFloor = 1;
    this.selectedSpireFloor = 1;
    this.activeCampaignTab = 'story';
    this.audio.playUiClick();
    this.hud.syncQuickEquipmentBadges(this.progress);
    this.setupBattleEntities(this.selectedClassId, this.currentStageNumber);
    this.hud.updateHudGold(this.progress.gold);
    this.showCharacterCreation();
  }

  setupBattleEntities(classId, stageNumber = 1) {
    const stage = getStageByNumber(stageNumber);
    this.setupBattleEntitiesForStage(classId, stage);
  }

  createTroopEntity(troopId, slotIndex) {
    const troopData = getTroopById(troopId);
    if (!troopData) return null;
    const slotCfg =
      (BATTLE_FORMATION.troops && BATTLE_FORMATION.troops[slotIndex]) || {
        slot: slotIndex,
        label: slotIndex === 0 ? 'Hàng Sau Trên' : 'Hàng Sau Dưới',
        x: slotIndex === 0 ? 320 : 178,
        y: slotIndex === 0 ? 472 : 532,
        scale: slotIndex === 0 ? 0.96 : 0.98,
        facing: 'right',
      };
    const troopLevel = (this.progress?.troops?.levels && this.progress.troops.levels[troopId]) || 1;
    const stats = getTroopEffectiveStats(troopId, troopLevel);
    const troopAnims = this.assetLoader.getTroopAnims(troopData.spriteKey);
    const troopSprite = new SpritePlayer(troopAnims, 'idle');
    const attackClip = troopSprite.getClip('attack');

    return {
      id: `troop_${slotIndex}_${troopData.id}`,
      troopId: troopData.id,
      kind: 'troop',
      isTroop: true,
      slotIndex,
      slotLabel: slotCfg.label,
      name: troopData.name,
      shortName: troopData.shortName,
      role: troopData.role,
      icon: troopData.icon,
      level: stats.level,
      maxHp: stats.maxHp,
      hp: stats.maxHp,
      shieldHp: 0,
      atk: stats.atk,
      def: stats.def,
      speed: stats.speed,
      critRate: stats.critRate,
      critDamage: stats.critDamage,
      skillDamageMultiplier: 1.0,
      x: slotCfg.x,
      y: slotCfg.y,
      homeX: slotCfg.x,
      homeY: slotCfg.y,
      scale: slotCfg.scale,
      facing: slotCfg.facing || 'right',
      headHeight: troopData.headHeight || 156,
      attackType: attackClip?.attackType || troopData.attackType || 'ranged',
      meleeOffset: attackClip?.meleeOffset || troopData.meleeOffset || 105,
      isAttackingForeground: false,
      dashState: { phase: MELEE_PHASES.IDLE, afterimages: [] },
      palette: troopData.palette,
      basicAttack: troopData.basicAttack,
      skill: troopData.skill,
      turnCounter: 0,
      statuses: [],
      isDefeated: false,
      impactFlash: 0,
      idlePhase: 0.65 * (slotIndex + 1),
      spritePlayer: troopSprite,
    };
  }

  setupBattleEntitiesForStage(classId, stage) {
    const cls = CLASSES[classId] || CLASSES.knight;
    const companionData = getCompanionById(this.selectedCompanionId);
    const effectiveStats = computeHeroEffectiveStats(cls, this.progress);

    const charAnims = this.assetLoader.getCharacterAnims(cls.spriteKey);
    const playerSprite = new SpritePlayer(charAnims, 'idle');

    const wingKey = effectiveStats.wing?.visual?.spriteKey || cls.wingsKey;
    const wingEntry = this.assetLoader.getWing(wingKey);
    const wingsPlayer = new SpritePlayer({ idle: wingEntry }, 'idle');

    this.state.stage = stage;
    this.state.wingsPlayer = wingsPlayer;
    this.state.activeVfx = [];
    this.state.floatingTexts = [];

    const playerAttackClip = playerSprite.getClip('attack');
    this.state.player = {
      id: cls.id,
      kind: 'player',
      name: this.progress.heroName || cls.name,
      archetype: cls.id,
      level: effectiveStats.level,
      x: BATTLE_FORMATION.player.x,
      y: BATTLE_FORMATION.player.y,
      homeX: BATTLE_FORMATION.player.x,
      homeY: BATTLE_FORMATION.player.y,
      attackType: playerAttackClip?.attackType || cls.attackType || 'ranged',
      meleeOffset: playerAttackClip?.meleeOffset || cls.meleeOffset || 128,
      isAttackingForeground: false,
      dashState: { phase: MELEE_PHASES.IDLE, afterimages: [] },
      scale: BATTLE_FORMATION.player.scale,
      facing: BATTLE_FORMATION.player.facing,
      headHeight: 215,
      palette: cls.palette,
      maxHp: effectiveStats.maxHp,
      hp: effectiveStats.maxHp,
      atk: effectiveStats.atk,
      def: effectiveStats.def,
      speed: effectiveStats.speed,
      evasion: effectiveStats.evasion,
      critRate: effectiveStats.critRate,
      critDamage: effectiveStats.critDamage,
      maxRage: effectiveStats.maxRage,
      rage: effectiveStats.startRage,
      skillDamageMultiplier: effectiveStats.skillDamageMultiplier,
      wing: effectiveStats.wing,
      weaponEnhance: effectiveStats.weaponEnhance,
      weaponVisual: effectiveStats.weaponVisual,
      statuses: [],
      emblem: cls.emblem,
      idlePhase: 0,
      spritePlayer: playerSprite,
    };

    this.state.companion = this.createCompanionEntity(companionData);

    const formation = Array.isArray(this.progress?.troops?.formation)
      ? this.progress.troops.formation
      : [null, null];
    this.state.troops = [];
    for (let slotIdx = 0; slotIdx < 2; slotIdx += 1) {
      const troopId = formation[slotIdx];
      if (!troopId) continue;
      const entity = this.createTroopEntity(troopId, slotIdx);
      if (entity) this.state.troops.push(entity);
    }

    this.state.enemies = stage.enemies.map((enemyData, idx) => {
      const slot =
        enemyData.positionOverride ||
        BATTLE_FORMATION.enemies[enemyData.slotIndex] ||
        BATTLE_FORMATION.enemies[idx];
      const primaryAnims = this.assetLoader.getEnemyAnims(enemyData.spriteKey);
      const hasPrimaryIdle = Boolean(primaryAnims?.idle?.loaded && primaryAnims.idle.image);
      const useFallback = !hasPrimaryIdle && Boolean(enemyData.fallbackSpriteKey);
      const enemyAnims = useFallback
        ? this.assetLoader.getEnemyAnims(enemyData.fallbackSpriteKey)
        : primaryAnims;
      const activeSpriteFilter = useFallback
        ? enemyData.fallbackSpriteFilter || enemyData.spriteFilter || null
        : enemyData.spriteFilter || null;
      const enemySpritePlayer = new SpritePlayer(enemyAnims, 'idle');
      const enemyAttackClip = enemySpritePlayer.getClip('attack');
      const fallbackAttackType = enemyData.archetype === 'orc_shaman' ? 'ranged' : 'melee';
      const fallbackMeleeOffset =
        enemyData.archetype === 'goblin_raider' ? 112 : 124;

      return {
        ...enemyData,
        kind: 'enemy',
        x: slot.x,
        y: slot.y,
        homeX: slot.x,
        homeY: slot.y,
        attackType: enemyAttackClip?.attackType || enemyData.attackType || fallbackAttackType,
        meleeOffset: enemyAttackClip?.meleeOffset || enemyData.meleeOffset || fallbackMeleeOffset,
        isAttackingForeground: false,
        dashState: { phase: MELEE_PHASES.IDLE, afterimages: [] },
        scale: slot.scale,
        facing: slot.facing || 'left',
        activeSpriteFilter,
        statuses: [],
        maxBreak: enemyData.maxBreak ?? (enemyData.isBoss ? 100 : enemyData.isElite ? 60 : 0),
        breakPoints: enemyData.maxBreak ?? (enemyData.isBoss ? 100 : enemyData.isElite ? 60 : 0),
        isBroken: false,
        brokenTurnsRemaining: 0,
        chargingSkill: null,
        idlePhase: 0.9 * (idx + 1),
        spritePlayer: enemySpritePlayer,
      };
    });

    this.state.selectedEnemyId = this.state.enemies[0] ? this.state.enemies[0].id : null;
  }

  syncBattleHud() {
    const canInput = this.combat.state === BATTLE_STATES.PLAYER_INPUT;
    const skills = getClassSkills(this.selectedClassId);
    const aliveCount = this.state.enemies.filter((e) => e.hp > 0).length;

    this.hud.updateHero(this.state.player);
    this.hud.updateCompanion(this.state.companion, canInput, this.state.player);
    this.hud.updateTarget(this.getSelectedEnemy(), aliveCount, this.state.enemies.length);
    this.hud.updateStageHeader(this.state.stage, this.combat.turn, this.combat.state);
    this.hud.updateSkillBar(
      skills,
      this.state.player ? this.state.player.rage : 0,
      this.combat.cooldowns,
      canInput
    );
    this.hud.updateQteHintActive(this.qte.isActive());
  }

  handleBattleEnd({ outcome, stage, stats }) {
    const isSpire = stage && stage.mode === 'spire';
    let rewardReport = null;
    if (outcome === 'VICTORY') {
      const cls = CLASSES[this.selectedClassId] || CLASSES.knight;
      if (isSpire) {
        rewardReport = applySpireVictoryRewards(this.progress, stage, cls);
        this.currentSpireFloor = rewardReport.floorNumber;
        this.selectedSpireFloor = (this.progress.maxSpireFloor || 0) + 1;
      } else {
        rewardReport = applyBattleVictoryRewards(this.progress, stage, STAGES.length, cls);
        if (rewardReport.newlyUnlockedStageNumber) {
          this.currentStageNumber = Math.max(
            this.currentStageNumber,
            rewardReport.newlyUnlockedStageNumber
          );
        }
      }
      persistSaveData(this.progress);
      this.refreshSelectProgress();
      this.hud.updateHudGold(this.progress.gold);
      this.cityView.updateTopBar();
      this.cityView.updateMapBadges();
      if (rewardReport.levelsGained > 0) {
        this.audio.playLevelUp();
      }
    }

    const hasNextStage = isSpire
      ? true
      : STAGES.some((s) => s.number === stage.number + 1);
    this.hud.showResultModal({
      outcome,
      stage,
      stats,
      progress: this.progress,
      rewardReport,
      hasNextStage,
      isSpire,
      onNextStage: () => {
        if (isSpire) {
          this.enterSpireBattle(this.selectedClassId, (stage.floorNumber || stage.number) + 1);
        } else {
          this.enterBattle(this.selectedClassId, stage.number + 1);
        }
      },
      onReturnCity: () => {
        this.audio.playUiClick();
        this.showCityHub();
      },
      onOpenUpgrade: () => {
        this.audio.playUiClick();
        this.openUpgradeShop();
      },
      onOpenStageMap: () => {
        this.audio.playUiClick();
        this.openStageMap(isSpire ? 'spire' : 'story');
      },
      onRetry: () => {
        if (isSpire) {
          this.enterSpireBattle(this.selectedClassId, stage.floorNumber || stage.number);
        } else {
          this.enterBattle(this.selectedClassId, stage.number);
        }
      },
      onChangeClass: () => this.showClassSelect(),
    });
  }

  getSelectedEnemy() {
    return (
      this.state.enemies.find((e) => e.id === this.state.selectedEnemyId && e.hp > 0) ||
      this.state.enemies.find((e) => e.hp > 0) ||
      null
    );
  }

  triggerQtePreviewHint() {
    if (!this.state.player) return;
    this.hud.flashButton('#btn-qte-hint');
    this.hud.setTicker('Tung kỹ năng chủ động (2–6) để kích hoạt thanh QTE — bấm Space/Click trúng vùng vàng!');
  }

  handleQteFeedback(skill, qteResult) {
    this.audio.playQteResult(qteResult.grade);
    const hero = this.state.player;
    const calloutX = hero ? hero.x + 18 : STAGE_CONFIG.width * 0.5;
    const calloutY = hero ? hero.y - 196 : 300;

    if (qteResult.grade === 'PERFECT') {
      if (hero) {
        this.vfx.spawnPerfectBurst(hero.x, hero.y - 108);
      }
      this.vfx.triggerFlash('#ffe066', qteResult.flashAlpha || 0.32, 0.22);
      this.spawnFloatingText(calloutX, calloutY, 'PERFECT! +35%', '#ffe066', 34, {
        variant: 'perfect',
      });
      this.triggerShake(7, 0.16);
      this.hud.setTicker(`${skill.name}: PERFECT! +35% sát thương & kích hoạt hiệu ứng phụ!`);
    } else if (qteResult.grade === 'GOOD') {
      this.vfx.triggerFlash('#69f0ae', qteResult.flashAlpha || 0.14, 0.16);
      this.spawnFloatingText(calloutX, calloutY, 'GOOD! +15%', '#69f0ae', 28, {
        variant: 'good',
      });
      this.hud.setTicker(`${skill.name}: GOOD! +15% sát thương.`);
    } else {
      this.spawnFloatingText(calloutX, calloutY, 'MISS', '#ff8a80', 22, {
        variant: 'miss',
      });
      this.hud.setTicker(`${skill.name}: MISS — gây sát thương gốc.`);
    }
  }

  handleSfxEvent(eventName, payload = {}) {
    if (eventName === 'skill') {
      this.audio.playSkill(payload.vfxType, payload);
    } else if (eventName === 'hit') {
      this.audio.playHit(payload.isCrit);
    } else if (eventName === 'companionAssist') {
      this.audio.playCompanionAssist(payload.element);
    } else if (eventName === 'companionUltimate') {
      this.audio.playCompanionUltimate(payload.element);
    } else if (eventName === 'parryPerfect') {
      this.audio.playParryPerfect();
    } else if (eventName === 'parryGood') {
      this.audio.playParryGood();
    } else if (eventName === 'armorBreak') {
      this.audio.playArmorBreak();
    } else if (eventName === 'bossCharge') {
      this.audio.playBossCharge();
    } else if (eventName === 'victory') {
      this.audio.playVictory();
    } else if (eventName === 'defeat') {
      this.audio.playDefeat();
    }
  }

  spawnVfx(vfxKey, fallbackType, x, y, color, scale = 1, meta = {}) {
    this.vfx.spawnSkillVfx({
      vfxKey,
      vfxType: fallbackType || 'slash',
      x,
      y,
      color,
      scale,
      isPerfect: Boolean(meta.isPerfect),
      isCrit: Boolean(meta.isCrit),
      isUltimate: Boolean(meta.isUltimate),
      flipX: Boolean(meta.flipX),
      skipGroundDecal: Boolean(meta.skipGroundDecal),
      equipProfile: meta.equipProfile || null,
    });
  }

  spawnFloatingText(x, y, text, color = '#ffe082', fontSize = 24, options = {}) {
    this.vfx.spawnFloatingText(x, y, text, color, fontSize, options);
  }

  triggerHitstop(ms = 60) {
    this.hitstopTimer = Math.max(this.hitstopTimer, Math.min(0.12, ms / 1000));
  }

  triggerShake(magnitude = 6, duration = 0.16) {
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
    this.shakeDuration = Math.max(0.06, duration);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  startLoop() {
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.update(dt);
      if (this.mode !== 'city') {
        this.renderer.render(this.state, this.elapsedTime);
      }
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  updateEntityDash(entity, dt) {
    if (!entity || !entity.dashState) return;
    const ds = entity.dashState;

    // Fade active afterimage trails even after dash ends
    if (Array.isArray(ds.afterimages) && ds.afterimages.length > 0) {
      for (let i = ds.afterimages.length - 1; i >= 0; i -= 1) {
        ds.afterimages[i].alpha -= dt / 0.18;
        if (ds.afterimages[i].alpha <= 0) {
          ds.afterimages.splice(i, 1);
        }
      }
    }

    if (ds.phase !== MELEE_PHASES.DASH_IN && ds.phase !== MELEE_PHASES.RETURN) {
      return;
    }

    ds.elapsed += dt;
    const duration = Math.max(0.05, ds.duration || 0.22);
    const t = Math.max(0, Math.min(1, ds.elapsed / duration));
    const eased =
      ds.phase === MELEE_PHASES.DASH_IN
        ? 1 - Math.pow(1 - t, 3)
        : 1 - Math.pow(1 - t, 2.4);

    entity.x = ds.fromX + (ds.toX - ds.fromX) * eased;
    entity.y = ds.fromY + (ds.toY - ds.fromY) * eased;

    // Spawn 2–3 translucent ghost afterimages during movement
    ds.ghostTimer = (ds.ghostTimer || 0) + dt;
    if (ds.ghostTimer >= 0.055 && t < 0.9) {
      ds.ghostTimer = 0;
      if (!Array.isArray(ds.afterimages)) ds.afterimages = [];
      ds.afterimages.push({ x: entity.x, y: entity.y, alpha: 0.85 });
      if (ds.afterimages.length > 3) {
        ds.afterimages.shift();
      }
    }

    if (t >= 1) {
      const cb = ds.onArrive;
      ds.onArrive = null;
      if (typeof cb === 'function') cb();
    }
  }

  update(dt) {
    // Live City Hub timer updates (real-time Date.now() progress)
    if (this.mode === 'city') {
      this.cityTickAcc += dt;
      if (this.cityTickAcc >= 0.5) {
        this.cityTickAcc = 0;
        this.cityView.refreshLiveState();
      }
      return;
    }

    // QTE bar always advances smoothly in real time
    this.qte.update(dt);

    // Camera shake continues vibrating even during hitstop for punchy impact feel
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const ratio = this.shakeTimer / Math.max(0.01, this.shakeDuration);
      const strength = this.shakeMagnitude * ratio;
      this.state.cameraShake.x = (Math.random() * 2 - 1) * strength;
      this.state.cameraShake.y = (Math.random() * 2 - 1) * strength * 0.65;
      if (this.shakeTimer === 0) {
        this.shakeMagnitude = 0;
      }
    } else {
      this.state.cameraShake.x = 0;
      this.state.cameraShake.y = 0;
    }

    // Hitstop freezes combat/sprite motion briefly on PERFECT/CRIT impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.vfx.update(dt, { flashOnly: true });
      return;
    }

    this.elapsedTime += dt;

    if (this.state.player) {
      this.updateEntityDash(this.state.player, dt);
      this.state.player.spritePlayer?.update(dt);
      if (this.state.player.impactFlash > 0) {
        this.state.player.impactFlash = Math.max(0, this.state.player.impactFlash - dt * 4.5);
      }
      if (this.state.player.parryAction) {
        this.state.player.parryAction.elapsed += dt;
        if (this.state.player.parryAction.elapsed >= this.state.player.parryAction.duration) {
          this.state.player.parryAction = null;
        }
      }
      const hasAssimSprite = Boolean(
        this.state.player.fusion?.active &&
          this.assetLoader.getAssimilationSprite(
            this.state.player.id || this.state.player.archetype,
            this.state.player.fusion.spiritId
          )
      );
      const targetScale =
        this.state.player.fusion?.active && this.state.companion?.fusionState === 'merged'
          ? (hasAssimSprite ? 1.13 : 1.1)
          : 1.0;
      const currentScale = this.state.player.fusionVisualScale || 1.0;
      const scaleLerp = 1 - Math.exp(-10 * dt);
      this.state.player.fusionVisualScale = currentScale + (targetScale - currentScale) * scaleLerp;
    }
    if (this.state.companion) {
      if (this.state.companion.fusionState === 'merging' && this.state.companion.mergeAnim && this.state.player) {
        const anim = this.state.companion.mergeAnim;
        anim.elapsed += dt;
        const duration = Math.max(0.05, anim.duration || 0.28);
        const t = Math.max(0, Math.min(1, anim.elapsed / duration));
        const eased = t * t * t;
        const targetX = this.state.player.x;
        const targetY = this.state.player.y - 100;
        this.state.companion.x = anim.fromX + (targetX - anim.fromX) * eased;
        this.state.companion.y = anim.fromY + (targetY - anim.fromY) * eased;
        if (t >= 1) {
          this.combat.completeFusionMergeVisual();
        }
      } else if (this.state.companion.fusionState === 'idle' && this.state.player) {
        const anchorX = this.state.player.homeX ?? this.state.player.x;
        const anchorY = this.state.player.homeY ?? this.state.player.y;
        const targetX = anchorX + (this.state.companion.followOffsetX ?? 80);
        const targetY = anchorY + (this.state.companion.followOffsetY ?? 22);
        const followLerp = 1 - Math.exp(-9.5 * dt);
        this.state.companion.x += (targetX - this.state.companion.x) * followLerp;
        this.state.companion.y += (targetY - this.state.companion.y) * followLerp;
      }
      this.state.companion.spritePlayer?.update(dt);
      if (this.state.companion.impactFlash > 0) {
        this.state.companion.impactFlash = Math.max(0, this.state.companion.impactFlash - dt * 4.5);
      }
    }
    if (this.state.wingsPlayer) {
      this.state.wingsPlayer.update(dt);
    }
    if (Array.isArray(this.state.troops)) {
      for (const troop of this.state.troops) {
        this.updateEntityDash(troop, dt);
        troop.spritePlayer?.update(dt);
        if (troop.impactFlash > 0) {
          troop.impactFlash = Math.max(0, troop.impactFlash - dt * 4.5);
        }
      }
    }
    for (const enemy of this.state.enemies) {
      this.updateEntityDash(enemy, dt);
      enemy.spritePlayer?.update(dt);
      if (enemy.impactFlash > 0) {
        enemy.impactFlash = Math.max(0, enemy.impactFlash - dt * 4.5);
      }
      if (enemy.isDying && enemy.deathAnimDone) {
        enemy.deathFade = Math.max(0, (enemy.deathFade ?? 1) - dt / 0.28);
        if (enemy.deathFade <= 0) {
          enemy.isDying = false;
        }
      }
    }

    this.vfx.update(dt);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.thanKhucApp = new GameApp();
});
