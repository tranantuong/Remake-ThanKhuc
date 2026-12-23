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
  UPGRADE_CONFIG,
  applyBattleVictoryRewards,
  clearSaveData,
  computeHeroEffectiveStats,
  createDefaultSave,
  getUpgradeCost,
  loadSaveData,
  persistSaveData,
} from './data/progression.js';
import { getClassSkills } from './data/skills.js';
import { STAGES, getStageByNumber } from './data/stages.js';
import { BATTLE_STATES, MELEE_PHASES } from './engine/stateMachine.js';
import { CombatEngine } from './engine/combat.js';
import { QteController } from './engine/qte.js';
import { SoundEngine } from './engine/audio.js';
import { AssetLoader } from './ui/assetLoader.js';
import { SpritePlayer } from './ui/spritePlayer.js';
import { BattleRenderer } from './ui/renderer.js';
import { VfxSystem } from './ui/vfx.js';
import { BattleHud } from './ui/hud.js';

export class GameApp {
  constructor() {
    this.canvas = document.getElementById('battle-canvas');
    this.stageEl = document.getElementById('game-stage');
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

    this.progress = loadSaveData(
      CLASS_LIST.map((c) => c.id),
      COMPANION_LIST.map((c) => c.id),
      STAGES.length
    );
    this.mode = 'select';
    this.selectedClassId = this.progress.selectedClassId;
    this.selectedCompanionId = this.progress.selectedCompanionId;
    this.currentStageNumber = Math.min(
      this.progress.highestUnlockedStage || 1,
      Math.max(1, this.progress.lastStageNumber || 1)
    );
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
    this.refreshSelectProgress();
    this.hud.updateAudioButton(this.audio.isMuted());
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

    this.setupBattleEntities(this.selectedClassId, this.currentStageNumber);
    this.startLoop();
  }

  updateStageScale() {
    const scaleX = window.innerWidth / STAGE_CONFIG.width;
    const scaleY = window.innerHeight / STAGE_CONFIG.height;
    const scale = Math.min(scaleX, scaleY);
    const clamped = Math.max(0.35, Math.min(scale, 1.5));
    this.stageEl.style.setProperty('--stage-scale', clamped.toFixed(4));
    this.renderer.syncResolution();
  }

  renderClassCards() {
    this.classCardsEl.innerHTML = '';

    for (const cls of CLASS_LIST) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `class-card${cls.id === this.selectedClassId ? ' selected' : ''}`;
      card.dataset.classId = cls.id;

      card.innerHTML = `
        <span class="card-selected-badge">ĐÃ CHỌN</span>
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
          <span>Anh Linh: <strong>${cls.companion.name}</strong></span>
          <span>Hệ ${cls.companion.elementLabel}</span>
        </div>
      `;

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

      this.classCardsEl.appendChild(card);
    }
  }

  renderCompanionCards() {
    if (!this.companionCardsEl) return;
    this.companionCardsEl.innerHTML = '';

    for (const comp of COMPANION_LIST) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `companion-card element-${comp.element}${comp.id === this.selectedCompanionId ? ' selected' : ''}`;
      card.dataset.companionId = comp.id;

      card.innerHTML = `
        <div class="comp-card-icon" style="background: radial-gradient(circle, ${comp.palette.primary}55 0%, #16101e 85%); border-color: ${comp.palette.accent};">
          ${comp.icon}
        </div>
        <div class="comp-card-body">
          <div class="comp-card-title-row">
            <span class="comp-card-name">${comp.name}</span>
            <span class="comp-card-badge">ĐANG CHỌN</span>
          </div>
          <div class="comp-card-role">${comp.shortRole}</div>
          <div class="comp-card-ult">Tuyệt kỹ [Q]: ${comp.ultimateName}</div>
        </div>
      `;

      card.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.selectedCompanionId = comp.id;
        this.saveProgressPatch({ selectedCompanionId: comp.id });
        this.highlightSelectedCompanionCard();
        this.setupBattleEntities(this.selectedClassId, this.currentStageNumber);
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
    const spriteKey = companionData.spriteKey || companionData.id;
    const compAnims = this.assetLoader.getCompanionAnims(spriteKey);
    const companionSprite = new SpritePlayer(compAnims, 'idle');
    const followOffsetX = BATTLE_FORMATION.companion.followOffsetX ?? -112;
    const followOffsetY = BATTLE_FORMATION.companion.followOffsetY ?? -18;
    const anchorX = this.state.player ? this.state.player.x : BATTLE_FORMATION.player.x;
    const anchorY = this.state.player ? this.state.player.y : BATTLE_FORMATION.player.y;
    return {
      id: companionData.id,
      spriteKey,
      kind: 'companion',
      isCompanion: true,
      name: companionData.name,
      icon: companionData.icon,
      element: companionData.element,
      elementLabel: companionData.elementLabel,
      ultimateName: companionData.ultimateName,
      assistRageGain: companionData.assistRageGain,
      assistSkill: companionData.assistSkill,
      ultimateSkill: companionData.ultimateSkill,
      vfxKey: companionData.vfxKey,
      vfxType: companionData.vfxType,
      followOffsetX,
      followOffsetY,
      x: anchorX + followOffsetX,
      y: anchorY + followOffsetY,
      scale: BATTLE_FORMATION.companion.scale,
      facing: BATTLE_FORMATION.companion.facing,
      palette: companionData.palette,
      maxRage: companionData.maxRage,
      rage: preserveRage !== null ? Math.min(companionData.maxRage, preserveRage) : companionData.startRage,
      statuses: [],
      idlePhase: 1.4,
      spritePlayer: companionSprite,
    };
  }

  cycleCompanionInBattle() {
    if (this.mode !== 'battle') return;
    if (this.combat.state !== BATTLE_STATES.PLAYER_INPUT) {
      this.hud.setTicker('Chỉ có thể đổi Anh Linh trong lượt của bạn.');
      return;
    }
    const idx = COMPANION_LIST.findIndex((c) => c.id === this.selectedCompanionId);
    const nextCompData = COMPANION_LIST[(idx + 1) % COMPANION_LIST.length];
    const currentRage = this.state.companion ? this.state.companion.rage : nextCompData.startRage;

    this.selectedCompanionId = nextCompData.id;
    this.saveProgressPatch({ selectedCompanionId: nextCompData.id });

    const nextEntity = this.createCompanionEntity(nextCompData, currentRage);
    this.state.companion = nextEntity;
    this.combat.setCompanion(nextEntity);

    this.audio.unlock();
    this.audio.playUiClick();
    this.vfx.spawnSkillVfx({
      vfxKey: nextCompData.vfxKey,
      vfxType: nextCompData.vfxType,
      x: nextEntity.x,
      y: nextEntity.y,
      color: nextCompData.palette.primary,
      scale: 0.72,
    });
    this.spawnFloatingText(
      nextEntity.x,
      nextEntity.y - 128,
      `${nextCompData.icon} ${nextCompData.name}`,
      nextCompData.palette.accent,
      18,
      { variant: 'status' }
    );
    this.hud.setTicker(`Đã đổi sang ${nextCompData.name} (Hệ ${nextCompData.elementLabel})!`);
    this.syncBattleHud();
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

    const switchCompBtn = document.getElementById('btn-switch-companion');
    if (switchCompBtn) {
      switchCompBtn.addEventListener('click', () => {
        this.cycleCompanionInBattle();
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
    this.currentStageNumber = safeStage;
    this.saveProgressPatch({
      selectedClassId: classId,
      selectedCompanionId: this.selectedCompanionId,
      lastStageNumber: safeStage,
    });

    const cls = CLASSES[classId];
    const stageData = getStageByNumber(safeStage);
    this.setupBattleEntities(classId, safeStage);

    this.mode = 'battle';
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
      enemies: this.state.enemies,
    });
    this.syncBattleHud();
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
    this.mode = 'select';
    this.battleHudEl.classList.add('hidden');
    this.selectScreenEl.classList.remove('hidden');
    this.highlightSelectedCard();
    this.highlightSelectedCompanionCard();
    this.refreshSelectProgress();
    this.setupBattleEntities(this.selectedClassId, this.currentStageNumber);
  }

  saveProgressPatch(patch = {}) {
    this.progress = { ...this.progress, ...patch };
    persistSaveData(this.progress);
    this.refreshSelectProgress();
    this.hud.updateHudGold(this.progress.gold);
  }

  refreshSelectProgress() {
    this.hud.updateSelectProgress({
      progress: this.progress,
      currentStageNumber: this.currentStageNumber,
      totalStages: STAGES.length,
    });
  }

  openStageMap() {
    this.hud.showStageMapModal({
      stages: STAGES,
      progress: this.progress,
      currentStageNumber: this.currentStageNumber,
      onSelectStage: (stageNumber) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.enterBattle(this.selectedClassId, stageNumber);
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
    if (this.mode === 'select') {
      this.setupBattleEntities(this.selectedClassId, this.currentStageNumber);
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
    this.progress = createDefaultSave('knight', 'solaris_ignis');
    persistSaveData(this.progress);
    this.selectedClassId = this.progress.selectedClassId;
    this.selectedCompanionId = this.progress.selectedCompanionId;
    this.currentStageNumber = 1;
    this.audio.playUiClick();
    this.hud.updateHudGold(this.progress.gold);
    this.showClassSelect();
    this.hud.setTicker('Đã đặt lại tiến độ game về Lv.1, 0 Vàng, mở khóa Ải 1.');
  }

  setupBattleEntities(classId, stageNumber = 1) {
    const cls = CLASSES[classId] || CLASSES.knight;
    const stage = getStageByNumber(stageNumber);
    const companionData = getCompanionById(this.selectedCompanionId);
    const effectiveStats = computeHeroEffectiveStats(cls, this.progress);

    const charAnims = this.assetLoader.getCharacterAnims(cls.spriteKey);
    const playerSprite = new SpritePlayer(charAnims, 'idle');

    const wingEntry = this.assetLoader.getWing(cls.wingsKey);
    const wingsPlayer = new SpritePlayer({ idle: wingEntry }, 'idle');

    this.state.stage = stage;
    this.state.wingsPlayer = wingsPlayer;
    this.state.activeVfx = [];
    this.state.floatingTexts = [];

    const playerAttackClip = playerSprite.getClip('attack');
    this.state.player = {
      id: cls.id,
      kind: 'player',
      name: cls.name,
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
      critRate: effectiveStats.critRate,
      critDamage: effectiveStats.critDamage,
      maxRage: effectiveStats.maxRage,
      rage: effectiveStats.startRage,
      skillDamageMultiplier: effectiveStats.skillDamageMultiplier,
      statuses: [],
      emblem: cls.emblem,
      idlePhase: 0,
      spritePlayer: playerSprite,
    };

    this.state.companion = this.createCompanionEntity(companionData);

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
        elementMark: null,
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
    this.hud.updateCompanion(this.state.companion, canInput);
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
    let rewardReport = null;
    if (outcome === 'VICTORY') {
      const cls = CLASSES[this.selectedClassId] || CLASSES.knight;
      rewardReport = applyBattleVictoryRewards(this.progress, stage, STAGES.length, cls);
      persistSaveData(this.progress);
      this.refreshSelectProgress();
      this.hud.updateHudGold(this.progress.gold);
      if (rewardReport.levelsGained > 0) {
        this.audio.playLevelUp();
      }
    }

    const hasNextStage = STAGES.some((s) => s.number === stage.number + 1);
    this.hud.showResultModal({
      outcome,
      stage,
      stats,
      progress: this.progress,
      rewardReport,
      hasNextStage,
      onNextStage: () => this.enterBattle(this.selectedClassId, stage.number + 1),
      onOpenUpgrade: () => {
        this.audio.playUiClick();
        this.openUpgradeShop();
      },
      onOpenStageMap: () => {
        this.audio.playUiClick();
        this.openStageMap();
      },
      onRetry: () => this.enterBattle(this.selectedClassId, stage.number),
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
    } else if (eventName === 'reaction') {
      this.audio.playElementalReaction(payload.reactionId);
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
      this.renderer.render(this.state, this.elapsedTime);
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
    }
    if (this.state.companion) {
      if (this.state.player) {
        const targetX = this.state.player.x + (this.state.companion.followOffsetX ?? -112);
        const targetY = this.state.player.y + (this.state.companion.followOffsetY ?? -18);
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
