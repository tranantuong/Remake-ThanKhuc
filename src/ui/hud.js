import { CLASS_LIST } from '../data/classes.js';
import {
  FUSION_CONFIG,
  computeSpiritPassive,
  getOwnedSpiritIds,
  getSpiritBreakthrough,
  getSpiritById,
  getSpiritFusionInfo,
} from '../data/spirits.js';
import { getSpiritDataUrl } from '../utils/spiritSlicer.js';
import { MAX_WEAPON_ENHANCE, getRarityByEnhance, getRarityById } from '../data/items.js';
import {
  PROGRESSION_CONFIG,
  UPGRADE_CONFIG,
  UPGRADE_LIST,
  getExpToNextLevel,
  getUpgradeCost,
} from '../data/progression.js';
import { DEFAULT_WING_ID, WING_LIST, getWingById } from '../data/wings.js';
import {
  SPIRE_CONFIG,
  generateSpireFloor,
  getSpireDisplayFloorCount,
  getSpireFloorRewards,
} from '../data/spire.js';
import { BATTLE_STATES } from '../engine/stateMachine.js';

const STATE_LABELS = {
  [BATTLE_STATES.INIT]: { text: 'KHỞI TẠO', cls: 'waiting' },
  [BATTLE_STATES.TURN_START]: { text: 'ĐẦU LƯỢT', cls: 'waiting' },
  [BATTLE_STATES.PLAYER_INPUT]: { text: 'LƯỢT CỦA BẠN', cls: 'ready' },
  [BATTLE_STATES.QTE_ACTIVE]: { text: 'BẤM QTE!', cls: 'qte' },
  [BATTLE_STATES.SKILL_RESOLVE]: { text: 'THI TRIỂN', cls: 'acting' },
  [BATTLE_STATES.COMPANION_ACTION]: { text: 'ANH LINH', cls: 'acting' },
  [BATTLE_STATES.ENEMY_TURN]: { text: 'LƯỢT QUÁI', cls: 'enemy' },
  [BATTLE_STATES.CHECK_RESULT]: { text: 'KIỂM TRA', cls: 'waiting' },
  [BATTLE_STATES.BATTLE_END]: { text: 'KẾT THÚC', cls: 'waiting' },
};

const STATUS_ICONS = {
  shield: '🛡',
  burn: '🔥',
  bleed: '🩸',
  poison: '☠',
  stun: '⚡',
  armor_break: '💔',
  crit_buff: '👁',
  evasion_buff: '💨',
  freeze: '❄',
  superconduct: '⚡',
  taunt: '🛡',
  def_buff: '🔰',
  slow: '❄️',
  atk_down: '⬇',
  atk_buff: '⚔',
  regen: '💚',
  hp_shield: '🛡',
  broken: '💥',
};

export class BattleHud {
  constructor() {
    this.skillBarEl = document.getElementById('skill-bar');
    this.tickerEl = document.getElementById('battle-ticker');
    this.resultModalEl = document.getElementById('battle-result-modal');
    this.stageMapModalEl = document.getElementById('stage-map-modal');
    this.upgradeModalEl = document.getElementById('upgrade-modal');
    this.resetModalEl = document.getElementById('confirm-reset-modal');
    this.skillButtons = [];
  }

  renderSkillBar(skills, onSkillClick) {
    this.skillBarEl.innerHTML = '';
    this.skillButtons = [];

    skills.forEach((skill, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `skill-slot${skill.slot === 6 ? ' ultimate-slot' : ''}`;
      btn.dataset.slotIndex = String(idx);
      btn.title = `${skill.name} — ${skill.description}`;

      const costText = skill.rageCost > 0 ? `-${skill.rageCost} Nộ` : `+${skill.rageGain} Nộ`;
      const costClass = skill.rageCost > 0 ? 'skill-cost' : 'skill-cost gain';

      btn.innerHTML = `
        <span class="hotkey-badge">${skill.hotkey}</span>
        <span class="skill-icon">${skill.icon}</span>
        <span class="skill-name">${skill.name}</span>
        <span class="${costClass}">${costText}</span>
        <span class="skill-cd-overlay hidden" aria-hidden="true"></span>
      `;

      btn.addEventListener('click', () => onSkillClick(idx));
      this.skillBarEl.appendChild(btn);
      this.skillButtons.push(btn);
    });
  }

  updateSkillBar(skills, playerRage, cooldowns, canInput) {
    skills.forEach((skill, idx) => {
      const btn = this.skillButtons[idx];
      if (!btn) return;
      const cd = cooldowns[skill.id] || 0;
      const notEnoughRage = playerRage < skill.rageCost;
      const onCooldown = cd > 0;
      const disabled = !canInput || onCooldown || notEnoughRage;

      btn.classList.toggle('disabled', !canInput);
      btn.classList.toggle('on-cooldown', onCooldown);
      btn.classList.toggle('insufficient-rage', !onCooldown && notEnoughRage);
      btn.disabled = disabled;

      const overlay = btn.querySelector('.skill-cd-overlay');
      if (overlay) {
        if (onCooldown) {
          overlay.textContent = `${cd}`;
          overlay.classList.remove('hidden');
        } else {
          overlay.textContent = '';
          overlay.classList.add('hidden');
        }
      }
    });
  }

  updateHero(player) {
    if (!player) return;
    document.getElementById('hero-emblem').textContent = player.emblem;
    document.getElementById('hero-name').textContent = player.name;
    document.getElementById('hero-level').textContent = `Lv.${player.level}`;

    const hpPct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
    document.getElementById('hero-hp-fill').style.width = `${hpPct}%`;
    const shieldSuffix = (player.shieldHp || 0) > 0 ? ` (+${player.shieldHp}🛡)` : '';
    document.getElementById('hero-hp-text').textContent = `${player.hp} / ${player.maxHp}${shieldSuffix}`;

    const ragePct = Math.max(0, Math.min(100, (player.rage / player.maxRage) * 100));
    document.getElementById('hero-rage-fill').style.width = `${ragePct}%`;
    document.getElementById('hero-rage-text').textContent = `NỘ ${player.rage} / ${player.maxRage}`;

    const statsEl = document.getElementById('hero-combat-stats');
    if (statsEl) {
      statsEl.textContent = `⚔ ${player.atk} • 🛡 ${player.def} • ✦ ${Math.round((player.critRate || 0) * 100)}%`;
    }

    document.getElementById('rage-orb-liquid').style.height = `${ragePct}%`;
    document.getElementById('rage-orb-value').textContent = String(player.rage);

    this.renderStatusChips(document.getElementById('hero-statuses'), player.statuses || []);
  }

  updateCompanion(companion, canInput, player = null) {
    if (!companion) return;
    const fusion = player?.fusion || null;
    const isFused = Boolean(fusion?.active);
    const maxEnergy = companion.maxRage || FUSION_CONFIG.maxEnergy;
    const energy = Math.max(0, Math.min(maxEnergy, companion.rage || 0));
    const passiveInfo = computeSpiritPassive(
      companion,
      companion.breakthrough || 0,
      isFused && fusion.doublePassive ? 2 : 1
    );
    const fusionInfo = getSpiritFusionInfo(companion);

    const emblemEl = document.getElementById('companion-emblem');
    const compIcon =
      companion.icon ||
      (companion.element === 'fire'
        ? '🔥'
        : companion.element === 'water'
          ? '🌊'
          : companion.element === 'ice'
            ? '❄️'
            : companion.element === 'wind'
              ? '🌪️'
              : companion.element === 'wood'
                ? '🌿'
                : companion.element === 'earth'
                  ? '🪨'
                  : '⚡');
    if (emblemEl) {
      const spriteDataUrl = getSpiritDataUrl(companion.id);
      if (spriteDataUrl) {
        emblemEl.innerHTML = `<img class="companion-emblem-img" src="${spriteDataUrl}" alt="${companion.name}" draggable="false" />`;
      } else {
        emblemEl.textContent = compIcon;
      }
      emblemEl.style.borderColor = companion.palette?.accent || '#ffe08a';
      emblemEl.style.background = `radial-gradient(circle, ${companion.palette?.primary || '#4a3518'}55 0%, #16101e 100%)`;
    }

    const btSuffix = companion.breakthrough > 0 ? ` (+${companion.breakthrough})` : '';
    document.getElementById('companion-name').textContent = `${companion.name}${btSuffix}`;
    const elemBadge = document.getElementById('companion-element');
    elemBadge.textContent = companion.elementLabel;
    elemBadge.className = `element-badge element-${companion.element}`;

    const compFrame = document.querySelector('.companion-frame');
    if (compFrame) {
      compFrame.classList.toggle('fusion-active', isFused);
    }

    const fusionBadgeEl = document.getElementById('companion-fusion-badge');
    if (fusionBadgeEl) {
      if (isFused) {
        fusionBadgeEl.textContent = `✦ ĐỒNG HÓA (${fusion.turnsRemaining} lượt)`;
        fusionBadgeEl.style.borderColor = companion.palette?.accent || '#fde047';
        fusionBadgeEl.style.boxShadow = `0 0 10px ${companion.palette?.primary || '#f59e0b'}88`;
        fusionBadgeEl.classList.remove('hidden');
      } else {
        fusionBadgeEl.classList.add('hidden');
      }
    }

    const fillEl = document.getElementById('companion-rage-fill');
    const compPct = isFused
      ? Math.max(0, Math.min(100, (fusion.turnsRemaining / FUSION_CONFIG.durationTurns) * 100))
      : Math.max(0, Math.min(100, (energy / maxEnergy) * 100));
    fillEl.style.width = `${compPct}%`;
    fillEl.style.background = `linear-gradient(90deg, ${companion.palette?.primary || '#2e5cb8'}, ${companion.palette?.accent || '#67d4ff'})`;
    document.getElementById('companion-rage-text').textContent = isFused
      ? `ĐỒNG HÓA • CÒN ${fusion.turnsRemaining}/${FUSION_CONFIG.durationTurns} LƯỢT`
      : `ĐỒNG HÓA ${energy} / ${maxEnergy}`;

    document.getElementById('comp-skill-icon').textContent = compIcon;
    document.getElementById('comp-skill-name').textContent = 'Đồng Hóa';

    const compBtn = document.getElementById('btn-companion-skill');
    compBtn.classList.remove(
      'element-fire',
      'element-water',
      'element-ice',
      'element-lightning',
      'element-wind',
      'element-wood',
      'element-earth'
    );
    compBtn.classList.add(`element-${companion.element}`);
    compBtn.title = `Đồng Hóa (Q): ${fusionInfo.summary} | Nội tại: ${passiveInfo.description}`;

    const ready =
      canInput &&
      !isFused &&
      (companion.fusionState || 'idle') === 'idle' &&
      energy >= maxEnergy;
    const compCost = compBtn.querySelector('.skill-cost');
    if (compCost) {
      if (isFused) {
        compCost.textContent = `CÒN ${fusion.turnsRemaining}L`;
      } else if (energy >= maxEnergy) {
        compCost.textContent = 'SẴN SÀNG!';
      } else {
        compCost.textContent = `${energy}/${maxEnergy}`;
      }
    }

    compBtn.classList.toggle('ready-pulse', ready);
    compBtn.classList.toggle('fusion-active', isFused);
    compBtn.classList.toggle('insufficient-rage', !isFused && energy < maxEnergy);
    compBtn.disabled = !ready;
  }

  updateTarget(enemy, aliveCount, totalCount) {
    document.getElementById('enemy-count').textContent = `Quái: ${aliveCount}/${totalCount}`;
    const statusesEl = document.getElementById('target-statuses');
    const breakWrap = document.getElementById('target-break-wrap');
    const breakFill = document.getElementById('target-break-fill');
    const breakText = document.getElementById('target-break-text');
    const bossWrap = document.getElementById('target-boss-rage-wrap');
    const bossFill = document.getElementById('target-boss-rage-fill');
    const bossText = document.getElementById('target-boss-rage-text');
    const bossWarn = document.getElementById('target-boss-warning');

    if (!enemy) {
      document.getElementById('target-name').textContent = 'Đã hạ hết quái';
      document.getElementById('target-level').textContent = '-';
      document.getElementById('target-hp-fill').style.width = '0%';
      document.getElementById('target-hp-text').textContent = '0 / 0';
      if (breakWrap) breakWrap.classList.add('hidden');
      if (bossWrap) bossWrap.classList.add('hidden');
      if (bossWarn) bossWarn.classList.add('hidden');
      this.renderStatusChips(statusesEl, []);
      return;
    }

    const prefix = enemy.isBoss ? '👑 ' : enemy.isElite ? '✦ ' : '';
    document.getElementById('target-name').textContent = `${prefix}${enemy.name}`;
    document.getElementById('target-level').textContent = enemy.isBoss
      ? `BOSS Lv.${enemy.level}`
      : enemy.isElite
        ? `TINH ANH Lv.${enemy.level}`
        : `Lv.${enemy.level}`;
    const hpPct = Math.max(0, Math.min(100, (enemy.hp / enemy.maxHp) * 100));
    document.getElementById('target-hp-fill').style.width = `${hpPct}%`;
    document.getElementById('target-hp-text').textContent = `${enemy.hp} / ${enemy.maxHp}`;

    if (breakWrap && breakFill && breakText) {
      const maxBreak = Math.max(0, Number(enemy.maxBreak) || 0);
      if (maxBreak > 0) {
        const bp = Math.max(0, Math.min(maxBreak, Number(enemy.breakPoints ?? maxBreak)));
        const brPct = enemy.isBroken ? 100 : (bp / maxBreak) * 100;
        breakFill.style.width = `${brPct}%`;
        breakFill.classList.toggle('broken', Boolean(enemy.isBroken));
        breakText.textContent = enemy.isBroken
          ? '💥 VỠ GIÁP (+50% ST)'
          : `GIÁP ${bp} / ${maxBreak}`;
        breakWrap.classList.remove('hidden');
      } else {
        breakWrap.classList.add('hidden');
      }
    }

    if (bossWrap && bossFill && bossText && bossWarn) {
      if (enemy.isBoss) {
        const rageMax = enemy.maxRage || 100;
        const rageVal = Math.max(0, Math.min(rageMax, enemy.rage || 0));
        bossFill.style.width = `${(rageVal / rageMax) * 100}%`;
        bossText.textContent = `NỘ BOSS ${rageVal} / ${rageMax}`;
        bossWrap.classList.remove('hidden');
        if (enemy.chargingSkill) {
          bossWarn.textContent = `⚠ ${enemy.chargingSkill.chargeLabel} — SẮP TUNG TUYỆT KỸ!`;
          bossWarn.classList.remove('hidden');
        } else {
          bossWarn.classList.add('hidden');
        }
      } else {
        bossWrap.classList.add('hidden');
        bossWarn.classList.add('hidden');
      }
    }

    const chips = Array.isArray(enemy.statuses) ? [...enemy.statuses] : [];
    this.renderStatusChips(statusesEl, chips);
  }

  updateDefenseQteToggle(autoSkip) {
    const el = document.getElementById('btn-toggle-defense-qte');
    if (!el) return;
    const enabled = !autoSkip;
    el.classList.toggle('active', enabled);
    el.textContent = enabled ? '🛡 Parry: BẬT' : '🛡 Parry: TẮT';
    el.title = enabled
      ? 'Đang bật QTE phòng thủ (bấm để tự bỏ qua)'
      : 'Đang tự bỏ qua QTE phòng thủ (bấm để bật lại)';
  }

  renderStatusChips(container, statuses) {
    if (!container) return;
    container.innerHTML = '';
    for (const s of statuses) {
      if (s.duration <= 0) continue;
      const chip = document.createElement('span');
      chip.className = `status-chip status-${s.type}`;
      const icon = STATUS_ICONS[s.type] || '✦';
      chip.textContent = `${icon} ${s.label} ${s.duration}`;
      container.appendChild(chip);
    }
  }

  updateStageHeader(stage, turn, battleState) {
    if (stage) {
      document.getElementById('stage-name').textContent = stage.name;
    }
    const turnEl = document.getElementById('turn-counter');
    if (turnEl) {
      turnEl.textContent = `Lượt ${Math.max(1, turn || 1)}`;
    }
    const badge = document.getElementById('battle-state-badge');
    if (badge) {
      const info = STATE_LABELS[battleState] || { text: String(battleState), cls: 'waiting' };
      badge.textContent = info.text;
      badge.className = `state-badge ${info.cls}`;
    }
  }

  updateManifestStatus(summary) {
    const selectEl = document.getElementById('manifest-status-select');
    const hudEl = document.getElementById('manifest-status-hud');

    if (!summary.manifestLoaded) {
      if (selectEl) selectEl.textContent = 'Chưa đọc được manifest.json — Fallback Canvas';
      if (hudEl) hudEl.textContent = 'Fallback Canvas';
      return;
    }

    if (selectEl) {
      selectEl.textContent = `Manifest: ${summary.loaded}/${summary.total} ảnh thật • ${summary.fallback} Fallback Canvas`;
    }
    if (hudEl) {
      hudEl.textContent = `Asset: ${summary.loaded}/${summary.total}`;
    }
  }

  setTicker(text) {
    if (this.tickerEl) this.tickerEl.textContent = text;
  }

  flashButton(selector) {
    const el = document.querySelector(selector);
    if (!el) return;
    el.classList.remove('active-flash');
    void el.offsetWidth;
    el.classList.add('active-flash');
    window.setTimeout(() => el.classList.remove('active-flash'), 180);
  }

  updateQteHintActive(isQteActive) {
    const el = document.getElementById('btn-qte-hint');
    if (el) {
      el.classList.toggle('qte-live', Boolean(isQteActive));
    }
  }

  updateAudioButton(muted) {
    const ids = ['btn-toggle-audio', 'btn-city-audio'];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = muted ? '🔇' : '🔊';
        el.title = muted ? 'Bật âm thanh' : 'Tắt âm thanh';
      }
    }
  }

  updateHudGold(gold) {
    const el = document.getElementById('hero-gold-pill');
    if (el) {
      el.textContent = `💰 ${Math.max(0, Math.floor(gold || 0))}`;
    }
  }

  updateSelectProgress({ progress, currentStageNumber, totalStages }) {
    const lvEl = document.getElementById('select-hero-level');
    const expEl = document.getElementById('select-exp-text');
    const goldEl = document.getElementById('select-gold-text');
    const starStoneEl = document.getElementById('select-starstone-text');
    const stageEl = document.getElementById('select-stage-progress');
    const enterBtn = document.getElementById('btn-enter-battle');

    const needed = getExpToNextLevel(progress.level);
    if (lvEl) lvEl.textContent = `Lv.${progress.level}`;
    if (expEl) {
      expEl.textContent =
        progress.level >= PROGRESSION_CONFIG.maxLevel
          ? 'EXP TỐI ĐA'
          : `EXP ${progress.exp} / ${needed}`;
    }
    if (goldEl) goldEl.textContent = `💰 ${progress.gold} Vàng`;
    if (starStoneEl) {
      starStoneEl.textContent = `💎 ${Math.floor(progress.starStones || 0).toLocaleString('vi-VN')} Tinh Thạch`;
    }
    if (stageEl) stageEl.textContent = `Ải mở: ${progress.highestUnlockedStage} / ${totalStages}`;
    if (enterBtn) {
      const targetStage = Math.min(
        progress.highestUnlockedStage || 1,
        Math.max(1, currentStageNumber || 1)
      );
      enterBtn.textContent = targetStage === 5 ? '👑 VÀO ẢI 5 (BOSS)' : `⚔ VÀO ẢI ${targetStage}`;
    }
  }

  isAnyModalOpen() {
    const cityModalEl = document.getElementById('city-building-modal');
    const astrologyModalEl = document.getElementById('astrology-modal');
    const charCreateEl = document.getElementById('char-create-screen');
    return [
      this.resultModalEl,
      this.stageMapModalEl,
      this.upgradeModalEl,
      this.resetModalEl,
      cityModalEl,
      astrologyModalEl,
      charCreateEl,
    ].some((el) => el && !el.classList.contains('hidden'));
  }

  showResultModal({
    outcome,
    stage,
    stats,
    progress,
    rewardReport,
    hasNextStage,
    isSpire = false,
    onRetry,
    onNextStage,
    onReturnCity,
    onOpenUpgrade,
    onOpenStageMap,
    onChangeClass,
  }) {
    if (!this.resultModalEl) return;
    const isVictory = outcome === 'VICTORY';

    const titleEl = document.getElementById('result-title');
    titleEl.textContent = isVictory
      ? isSpire
        ? `VƯỢT TẦNG ${stage.floorNumber || stage.number}!`
        : stage.isBossStage
          ? 'HẠ GỤC MA VƯƠNG!'
          : 'CHIẾN THẮNG!'
      : 'THẤT BẠI';
    titleEl.className = `result-title ${isVictory ? 'victory' : 'defeat'}`;

    document.getElementById('result-subtitle').textContent = isVictory
      ? `Bạn đã chinh phục ${stage.name}`
      : `Bạn đã gục ngã tại ${stage.name}`;

    document.getElementById('result-turns').textContent = `${stats.turns} lượt`;
    document.getElementById('result-damage').textContent = String(stats.totalDamage);
    document.getElementById('result-crits').textContent = String(stats.crits);
    const qtePerfectEl = document.getElementById('result-qte-perfects');
    if (qtePerfectEl) {
      qtePerfectEl.textContent = String(stats.qtePerfects || 0);
    }

    const rewardBox = document.getElementById('result-reward-row');
    const summaryEl = document.getElementById('result-reward-summary');
    const expLabelEl = document.getElementById('result-exp-label');
    const expFillEl = document.getElementById('result-exp-fill');
    const expNumbersEl = document.getElementById('result-exp-numbers');
    const levelupEl = document.getElementById('result-levelup-banner');
    const unlockEl = document.getElementById('result-unlock-banner');

    if (isVictory && rewardReport && progress && rewardBox) {
      const needed = getExpToNextLevel(progress.level);
      const expPct =
        progress.level >= PROGRESSION_CONFIG.maxLevel || needed <= 0
          ? 100
          : Math.max(0, Math.min(100, (progress.exp / needed) * 100));

      if (summaryEl) {
        const stonePart =
          rewardReport.starStonesGained > 0
            ? ` • +${rewardReport.starStonesGained} 💎`
            : '';
        if (isSpire) {
          summaryEl.textContent = `Nhận thưởng: +${rewardReport.goldGained} Vàng • +${rewardReport.soulGained} Chiến Hồn • +${rewardReport.expGained} EXP${stonePart} (🎁 ${rewardReport.chestName}: +${rewardReport.chestGold}V, +${rewardReport.chestSoul} Hồn)`;
        } else {
          summaryEl.textContent = `Nhận thưởng: +${rewardReport.goldGained} Vàng • +${rewardReport.expGained} EXP${stonePart} (Hiện có: ${progress.gold} Vàng)`;
        }
      }
      if (expLabelEl) expLabelEl.textContent = `Lv.${progress.level}`;
      if (expFillEl) expFillEl.style.width = `${expPct}%`;
      if (expNumbersEl) {
        expNumbersEl.textContent =
          progress.level >= PROGRESSION_CONFIG.maxLevel ? 'MAX' : `${progress.exp} / ${needed}`;
      }

      if (levelupEl) {
        if (rewardReport.levelsGained > 0) {
          const g = rewardReport.statGains;
          levelupEl.textContent = `🎉 LÊN CẤP! Lv.${rewardReport.prevLevel} → Lv.${rewardReport.newLevel} (+${g.maxHp} HP • +${g.atk} Công • +${g.def} Thủ)`;
          levelupEl.classList.remove('hidden');
        } else {
          levelupEl.classList.add('hidden');
        }
      }

      if (unlockEl) {
        if (isSpire) {
          if (rewardReport.isNewRecord) {
            unlockEl.textContent = `🏆 KỶ LỤC MỚI: Tầng ${rewardReport.newMaxFloor}! Đã mở khóa Tầng ${rewardReport.newMaxFloor + 1}!`;
            unlockEl.classList.remove('hidden');
          } else {
            unlockEl.textContent = `🗼 Đã vượt lại Tầng ${rewardReport.floorNumber} (Kỷ lục cao nhất: Tầng ${rewardReport.newMaxFloor})`;
            unlockEl.classList.remove('hidden');
          }
        } else if (rewardReport.newlyUnlockedStageNumber) {
          unlockEl.textContent = `🔓 Đã mở khóa Ải ${rewardReport.newlyUnlockedStageNumber}!`;
          unlockEl.classList.remove('hidden');
        } else if (stage.isBossStage) {
          unlockEl.textContent = '👑 Chúc mừng! Bạn đã chinh phục toàn bộ 5 ải Thần Khúc Remake!';
          unlockEl.classList.remove('hidden');
        } else {
          unlockEl.classList.add('hidden');
        }
      }

      rewardBox.classList.remove('hidden');
    } else if (rewardBox) {
      rewardBox.classList.add('hidden');
    }

    const nextBtn = document.getElementById('btn-result-next');
    const cityBtn = document.getElementById('btn-result-city');
    const upgradeBtn = document.getElementById('btn-result-upgrade');
    const mapBtn = document.getElementById('btn-result-stage-map');
    const retryBtn = document.getElementById('btn-result-retry');
    const changeBtn = document.getElementById('btn-result-change-class');

    nextBtn.textContent = isSpire
      ? `🗼 Tầng tiếp theo (Tầng ${(stage.floorNumber || stage.number) + 1})`
      : 'Ải tiếp theo';
    if (mapBtn) {
      mapBtn.textContent = isSpire ? '🗼 Về Tháp Thí Luyện' : '🗺 Về chọn ải';
    }
    nextBtn.classList.toggle('hidden', !(isVictory && hasNextStage));
    nextBtn.onclick = () => {
      this.hideResultModal();
      onNextStage();
    };
    if (cityBtn) {
      cityBtn.onclick = () => {
        this.hideResultModal();
        if (onReturnCity) onReturnCity();
      };
    }
    if (upgradeBtn) {
      upgradeBtn.onclick = () => {
        if (onOpenUpgrade) onOpenUpgrade();
      };
    }
    if (mapBtn) {
      mapBtn.onclick = () => {
        this.hideResultModal();
        if (onOpenStageMap) onOpenStageMap();
      };
    }
    retryBtn.onclick = () => {
      this.hideResultModal();
      onRetry();
    };
    changeBtn.onclick = () => {
      this.hideResultModal();
      onChangeClass();
    };

    this.resultModalEl.classList.remove('hidden');
  }

  hideResultModal() {
    if (this.resultModalEl) {
      this.resultModalEl.classList.add('hidden');
    }
  }

  showStageMapModal({
    stages,
    progress,
    currentStageNumber,
    activeTab = 'story',
    selectedSpireFloor = 1,
    spireSweepStatus = null,
    spireFeedback = '',
    spireFeedbackIsError = false,
    onTabChange,
    onSelectStage,
    onSelectSpireFloor,
    onChallengeSpireFloor,
    onSweepSpire,
    onReturnCity,
    onOpenUpgrade,
    onChangeClass,
    onRequestReset,
    onClose,
  }) {
    if (!this.stageMapModalEl) return;
    const grid = document.getElementById('stage-map-grid');
    const spirePanel = document.getElementById('spire-panel');
    const heroPill = document.getElementById('stage-map-hero-pill');
    const goldPill = document.getElementById('stage-map-gold-pill');
    const soulPill = document.getElementById('stage-map-soul-pill');
    const storyTabBtn = document.getElementById('btn-campaign-tab-story');
    const spireTabBtn = document.getElementById('btn-campaign-tab-spire');

    if (heroPill) heroPill.textContent = `Lv.${progress.level}`;
    if (goldPill) goldPill.textContent = `💰 ${Math.floor(progress.gold || 0).toLocaleString('vi-VN')} Vàng`;
    if (soulPill) soulPill.textContent = `💠 ${Math.floor(progress.soulPoints || 0).toLocaleString('vi-VN')} Hồn`;

    const isSpireTab = activeTab === 'spire';
    if (storyTabBtn) {
      storyTabBtn.classList.toggle('active', !isSpireTab);
      storyTabBtn.setAttribute('aria-selected', String(!isSpireTab));
      storyTabBtn.onclick = () => {
        if (onTabChange) onTabChange('story');
      };
    }
    if (spireTabBtn) {
      spireTabBtn.classList.toggle('active', isSpireTab);
      spireTabBtn.setAttribute('aria-selected', String(isSpireTab));
      spireTabBtn.onclick = () => {
        if (onTabChange) onTabChange('spire');
      };
    }

    if (grid) grid.classList.toggle('hidden', isSpireTab);
    if (spirePanel) spirePanel.classList.toggle('hidden', !isSpireTab);

    if (grid) {
      grid.innerHTML = '';
      for (const stage of stages) {
        const unlocked = stage.number <= (progress.highestUnlockedStage || 1);
        const cleared =
          Array.isArray(progress.clearedStages) && progress.clearedStages.includes(stage.number);
        const isCurrent = stage.number === currentStageNumber;

        const card = document.createElement('div');
        card.className = [
          'stage-map-card',
          unlocked ? '' : 'locked',
          cleared ? 'cleared' : '',
          stage.isBossStage ? 'boss-card' : '',
          isCurrent && unlocked ? 'current' : '',
        ]
          .filter(Boolean)
          .join(' ');

        const stateTagClass = cleared ? 'cleared' : unlocked ? 'open' : 'locked';
        const stateTagLabel = cleared ? 'ĐÃ THẮNG' : unlocked ? 'ĐÃ MỞ' : 'KHÓA';
        const shortName = stage.name.replace(/^Ải \d+:\s*/i, '');
        const btnLabel = !unlocked
          ? `Cần thắng Ải ${stage.number - 1}`
          : cleared
            ? `Đánh lại (+${stage.rewards.gold}V)`
            : stage.isBossStage
              ? '👑 Khiêu chiến Boss'
              : '⚔ Vào chiến đấu';

        card.innerHTML = `
          <div>
            <div class="stage-map-top">
              <span class="stage-num-badge">${stage.isBossStage ? `👑 ẢI ${stage.number}` : `ẢI ${stage.number}`}</span>
              <span class="stage-state-tag ${stateTagClass}">${stateTagLabel}</span>
            </div>
            <div class="stage-map-name" style="margin-top:8px;">${shortName}</div>
            <div class="stage-map-sub">${stage.subtitle}</div>
          </div>
          <div class="stage-map-meta">
            <span>Khuyến nghị: <strong>Lv.${stage.recommendedLevel || stage.number}</strong></span>
            <span>Thưởng: <strong>${stage.rewards.gold}V • ${stage.rewards.exp} EXP${stage.rewards.starStones ? ` • ${stage.rewards.starStones}💎` : ''}</strong></span>
            <span>${stage.isBossStage ? 'Boss + 2 Hộ vệ' : `${stage.enemies.length} Quái vật`}</span>
          </div>
          <button class="stage-map-btn" type="button" ${unlocked ? '' : 'disabled'}>${btnLabel}</button>
        `;

        const btn = card.querySelector('.stage-map-btn');
        if (btn && unlocked) {
          btn.addEventListener('click', () => {
            this.hideStageMapModal();
            if (onSelectStage) onSelectStage(stage.number);
          });
        }
        grid.appendChild(card);
      }
    }

    if (spirePanel && isSpireTab) {
      this.renderSpirePanel(spirePanel, {
        progress,
        selectedSpireFloor,
        spireSweepStatus,
        spireFeedback,
        spireFeedbackIsError,
        onSelectSpireFloor,
        onChallengeSpireFloor,
        onSweepSpire,
      });
    }

    document.getElementById('btn-stage-map-close').onclick = () => {
      this.hideStageMapModal();
      if (onClose) onClose();
    };
    const stageMapCityBtn = document.getElementById('btn-stage-map-city');
    if (stageMapCityBtn) {
      stageMapCityBtn.onclick = () => {
        this.hideStageMapModal();
        if (onReturnCity) onReturnCity();
      };
    }
    document.getElementById('btn-stage-map-upgrade').onclick = () => {
      if (onOpenUpgrade) onOpenUpgrade();
    };
    document.getElementById('btn-stage-map-change-class').onclick = () => {
      this.hideStageMapModal();
      if (onChangeClass) onChangeClass();
    };
    document.getElementById('btn-stage-map-reset').onclick = () => {
      if (onRequestReset) onRequestReset();
    };

    this.stageMapModalEl.classList.remove('hidden');
  }

  renderSpirePanel(
    container,
    {
      progress,
      selectedSpireFloor,
      spireSweepStatus,
      spireFeedback,
      spireFeedbackIsError,
      onSelectSpireFloor,
      onChallengeSpireFloor,
      onSweepSpire,
    }
  ) {
    const maxSpireFloor = Math.max(0, Math.floor(Number(progress?.maxSpireFloor) || 0));
    const highestUnlocked = maxSpireFloor + 1;
    const totalDisplayFloors = getSpireDisplayFloorCount(maxSpireFloor);
    const activeFloor = Math.max(1, Math.min(totalDisplayFloors, Math.floor(Number(selectedSpireFloor) || highestUnlocked)));
    const floorData = generateSpireFloor(activeFloor);
    const isFloorUnlocked = activeFloor <= highestUnlocked;
    const isFloorCleared = activeFloor <= maxSpireFloor;
    const sweep = spireSweepStatus || {
      available: false,
      canSweep: false,
      isFree: true,
      costGold: 0,
      paidRemaining: 0,
      targetFloor: 0,
      rewards: { gold: 0, soul: 0, exp: 0, chestCount: 0 },
      reason: 'Hãy vượt Tầng 1 để mở khóa Càn Quét!',
    };

    const floorRowsHtml = [];
    for (let f = 1; f <= totalDisplayFloors; f += 1) {
      const isBoss = f % SPIRE_CONFIG.bossInterval === 0;
      const cleared = f <= maxSpireFloor;
      const unlocked = f <= highestUnlocked;
      const selected = f === activeFloor;
      const rw = getSpireFloorRewards(f);
      const badgeCls = cleared ? 'cleared' : unlocked ? 'current' : 'locked';
      const badgeText = cleared ? '✓ ĐÃ QUA' : unlocked ? '⚔ MỞ' : '🔒 KHÓA';
      floorRowsHtml.push(`
        <button type="button" class="spire-floor-row${selected ? ' selected' : ''}${isBoss ? ' boss' : ''}${unlocked ? '' : ' locked'}" data-spire-floor="${f}">
          <span class="spire-floor-row-left">
            <span>${isBoss ? '👑' : '🗼'}</span>
            <span>Tầng ${f}</span>
            <small style="color:#a9e7ff;font-weight:600;">+${rw.totalSoul}💠</small>
          </span>
          <span class="spire-floor-badge ${badgeCls}">${badgeText}</span>
        </button>
      `);
    }

    const enemiesHtml = floorData.enemies
      .map(
        (enemy) => `
          <div class="spire-enemy-card${enemy.isBoss ? ' boss' : ''}">
            <div class="spire-enemy-name">${enemy.isBoss ? '👑 ' : ''}${enemy.name.replace(/\s*\(T\.\d+\)$/, '')}</div>
            <div class="spire-enemy-lv">${enemy.isBoss ? `BOSS Lv.${enemy.level}` : `Quái Lv.${enemy.level}`}</div>
            <div class="spire-enemy-stats">
              <span>❤ ${enemy.maxHp.toLocaleString('vi-VN')}</span>
              <span>⚔ ${enemy.atk.toLocaleString('vi-VN')}</span>
              <span>🛡 ${enemy.def.toLocaleString('vi-VN')}</span>
              <span>✦ ${Math.round(enemy.critRate * 100)}%</span>
            </div>
          </div>
        `
      )
      .join('');

    const sweepBtnLabel = !sweep.available
      ? '⚡ Càn Quét (Mở sau Tầng 1)'
      : sweep.isFree
        ? `⚡ Càn Quét Miễn Phí (T.1→${sweep.targetFloor})`
        : `⚡ Càn Quét (💰 ${sweep.costGold}V • Còn ${sweep.paidRemaining} lần)`;

    container.innerHTML = `
      <div class="spire-sweep-bar">
        <div class="spire-summary-pills">
          <span class="prog-pill level">🏆 Kỷ lục: Tầng ${maxSpireFloor}</span>
          <span class="prog-pill stage">Đang mở: Tầng ${highestUnlocked}</span>
          <span class="spire-sweep-info">
            ${
              sweep.available
                ? `Thưởng Càn Quét: +${sweep.rewards.gold}V • +${sweep.rewards.soul} Hồn • +${sweep.rewards.exp} EXP${sweep.rewards.starStones ? ` • +${sweep.rewards.starStones}💎` : ''}`
                : sweep.reason
            }
          </span>
        </div>
        <div class="spire-sweep-actions">
          <button id="btn-spire-sweep" type="button" class="btn-spire-sweep${sweep.isFree && sweep.available ? ' free' : ''}" ${sweep.canSweep ? '' : 'disabled'}>
            ${sweepBtnLabel}
          </button>
        </div>
      </div>
      ${
        spireFeedback
          ? `<div class="spire-feedback-banner${spireFeedbackIsError ? ' error' : ''}">${spireFeedback}</div>`
          : ''
      }
      <div class="spire-layout">
        <div id="spire-floor-list" class="spire-floor-list">
          ${floorRowsHtml.join('')}
        </div>
        <div class="spire-detail-pane">
          <div class="spire-detail-header">
            <div>
              <div class="spire-detail-title">${floorData.isBossStage ? '👑 ' : '🗼 '}${floorData.name}</div>
              <div class="spire-detail-sub">${floorData.subtitle} • Khuyến nghị Lv.${floorData.recommendedLevel}</div>
            </div>
            <span class="spire-diff-pill">Độ khó x${floorData.difficultyIndex.toFixed(2)}</span>
          </div>

          <div class="spire-section-label">Quái vật &amp; Chỉ số tầng ${activeFloor}</div>
          <div class="spire-enemy-grid">${enemiesHtml}</div>

          <div class="spire-section-label">Phần thưởng vượt tầng</div>
          <div class="spire-reward-strip">
            <span class="spire-reward-pill">💰 +${floorData.rewards.gold} Vàng</span>
            <span class="spire-reward-pill soul">💠 +${floorData.rewards.soul} Chiến Hồn</span>
            <span class="spire-reward-pill">✨ +${floorData.rewards.exp} EXP</span>
            <span class="spire-reward-pill starstone">💎 +${floorData.rewards.starStones || 0} Tinh Thạch</span>
            <span class="spire-reward-pill chest">🎁 ${floorData.rewards.chestName}: +${floorData.rewards.chestGold}V, +${floorData.rewards.chestSoul} Hồn</span>
          </div>

          <div class="spire-detail-footer">
            <span class="upgrade-feedback">
              ${
                !isFloorUnlocked
                  ? `🔒 Hãy vượt Tầng ${activeFloor - 1} để mở khóa tầng này.`
                  : isFloorCleared
                    ? `✓ Đã chinh phục — có thể đánh lại để cày Chiến Hồn & Vàng.`
                    : `⚔ Vượt tầng sẽ tự động mở khóa Tầng ${activeFloor + 1} và lưu kỷ lục.`
              }
            </span>
            <button id="btn-spire-challenge" type="button" class="btn-primary-gold spire-challenge-btn" ${isFloorUnlocked ? '' : 'disabled'}>
              ${
                !isFloorUnlocked
                  ? `🔒 Khóa (Cần T.${activeFloor - 1})`
                  : isFloorCleared
                    ? `⚔ Đánh lại Tầng ${activeFloor}`
                    : `⚔ Khiêu Chiến Tầng ${activeFloor}`
              }
            </button>
          </div>
        </div>
      </div>
    `;

    const listEl = container.querySelector('#spire-floor-list');
    const selectedEl = listEl?.querySelector('.spire-floor-row.selected');
    if (selectedEl && typeof selectedEl.scrollIntoView === 'function') {
      selectedEl.scrollIntoView({ block: 'nearest' });
    }

    const rows = container.querySelectorAll('[data-spire-floor]');
    for (const row of rows) {
      row.addEventListener('click', () => {
        const floor = Number(row.dataset.spireFloor);
        if (onSelectSpireFloor) onSelectSpireFloor(floor);
      });
    }

    const sweepBtn = container.querySelector('#btn-spire-sweep');
    if (sweepBtn) {
      sweepBtn.addEventListener('click', () => {
        if (onSweepSpire) onSweepSpire();
      });
    }

    const challengeBtn = container.querySelector('#btn-spire-challenge');
    if (challengeBtn && isFloorUnlocked) {
      challengeBtn.addEventListener('click', () => {
        this.hideStageMapModal();
        if (onChallengeSpireFloor) onChallengeSpireFloor(activeFloor);
      });
    }
  }

  hideStageMapModal() {
    if (this.stageMapModalEl) {
      this.stageMapModalEl.classList.add('hidden');
    }
  }

  populateQuickEquipmentSelects(progress, callbacks = {}) {
    const { onChangeClass, onChangeCompanion, onChangeWing, onChangeWeaponEnhance } = callbacks;
    const fillWing = (el) => {
      if (!el) return;
      el.innerHTML = WING_LIST.map(
        (w) => `<option value="${w.id}">Bậc ${w.tier}: ${w.name}</option>`
      ).join('');
      el.value = progress.equippedWingId || DEFAULT_WING_ID;
      el.onchange = () => {
        if (onChangeWing) onChangeWing(el.value);
      };
    };
    const fillEnhance = (el) => {
      if (!el) return;
      const opts = [];
      for (let i = 0; i <= MAX_WEAPON_ENHANCE; i += 1) {
        const r = getRarityByEnhance(i);
        opts.push(`<option value="${i}">+${i} (${r.name})</option>`);
      }
      el.innerHTML = opts.join('');
      el.value = String((progress.upgrades && progress.upgrades.weapon) || 0);
      el.onchange = () => {
        if (onChangeWeaponEnhance) onChangeWeaponEnhance(Number(el.value));
      };
    };
    const fillClass = (el) => {
      if (!el) return;
      el.innerHTML = CLASS_LIST.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
      el.value = progress.selectedClassId;
      const locked = Boolean(progress.characterCreated);
      el.disabled = locked;
      el.title = locked ? 'Hệ nhân vật đã được khóa cố định' : '';
      el.onchange = () => {
        if (locked) return;
        if (onChangeClass) onChangeClass(el.value);
      };
    };
    const fillComp = (el) => {
      if (!el) return;
      const ownedIds = getOwnedSpiritIds(progress);
      const listIds = ownedIds.length > 0 ? ownedIds : [progress.selectedCompanionId];
      el.innerHTML = listIds
        .map((id) => {
          const s = getSpiritById(id);
          const bt = getSpiritBreakthrough(progress, id);
          const btText = bt > 0 ? ` • ĐP+${bt}` : '';
          return `<option value="${s.id}">${s.icon} ${s.name} (${s.rarity}★${btText})</option>`;
        })
        .join('');
      el.value = progress.selectedCompanionId;
      el.onchange = () => {
        if (onChangeCompanion) onChangeCompanion(el.value);
      };
    };

    fillWing(document.getElementById('select-wing-tier'));
    fillEnhance(document.getElementById('select-weapon-enhance'));
    fillClass(document.getElementById('forge-select-class'));
    fillComp(document.getElementById('forge-select-companion'));
    fillWing(document.getElementById('forge-select-wing'));
    fillEnhance(document.getElementById('forge-select-weapon-enhance'));

    this.syncQuickEquipmentBadges(progress);
  }

  syncQuickEquipmentBadges(progress) {
    const wing = getWingById(progress.equippedWingId || DEFAULT_WING_ID);
    const wingRarity = getRarityById(wing.rarity);
    const weaponLv = (progress.upgrades && progress.upgrades.weapon) || 0;
    const weaponRarity = getRarityByEnhance(weaponLv);

    const setSelectVal = (id, val) => {
      const el = document.getElementById(id);
      if (el && el.value !== String(val)) el.value = String(val);
    };
    setSelectVal('select-wing-tier', wing.id);
    setSelectVal('forge-select-wing', wing.id);
    setSelectVal('select-weapon-enhance', weaponLv);
    setSelectVal('forge-select-weapon-enhance', weaponLv);
    setSelectVal('forge-select-class', progress.selectedClassId);
    setSelectVal('forge-select-companion', progress.selectedCompanionId);

    const setPill = (id, rarity, label) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = label || rarity.name;
      el.className = `rarity-pill rarity-${rarity.id}`;
    };
    setPill('select-wing-rarity', wingRarity, `${wingRarity.name} (B${wing.tier})`);
    setPill('select-weapon-rarity', weaponRarity, `${weaponRarity.name} +${weaponLv}`);
    setPill('forge-weapon-rarity', weaponRarity, weaponRarity.name);
  }

  showUpgradeModal({
    classData,
    progress,
    effectiveStats,
    feedbackText = '',
    feedbackIsError = false,
    flashedId = null,
    onBuyUpgrade,
    onQuickChangeClass,
    onQuickChangeCompanion,
    onQuickChangeWing,
    onQuickChangeWeaponEnhance,
    onClose,
  }) {
    if (!this.upgradeModalEl) return;

    this.populateQuickEquipmentSelects(progress, {
      onChangeClass: onQuickChangeClass,
      onChangeCompanion: onQuickChangeCompanion,
      onChangeWing: onQuickChangeWing,
      onChangeWeaponEnhance: onQuickChangeWeaponEnhance,
    });

    const heroBadge = document.getElementById('upgrade-hero-badge');
    const goldVal = document.getElementById('upgrade-gold-value');
    const statsStrip = document.getElementById('upgrade-stats-strip');
    const grid = document.getElementById('upgrade-cards-grid');
    const feedbackEl = document.getElementById('upgrade-feedback');

    if (heroBadge) {
      const wLv = (progress.upgrades && progress.upgrades.weapon) || 0;
      const wing = getWingById(progress.equippedWingId || DEFAULT_WING_ID);
      const heroDisplay = progress.heroName
        ? `${progress.heroName} • ${classData.name}`
        : classData.name;
      heroBadge.textContent = `${heroDisplay} Lv.${effectiveStats.level} • Cánh B${wing.tier} • +${wLv}`;
    }
    if (goldVal) goldVal.textContent = `💰 ${progress.gold} Vàng`;

    if (statsStrip) {
      const skillBonusPct = effectiveStats.bonuses.skillPct || 0;
      statsStrip.innerHTML = `
        <div class="upgrade-stat-box">
          <span class="upgrade-stat-label">HP tối đa</span>
          <span class="upgrade-stat-val">${effectiveStats.maxHp}</span>
        </div>
        <div class="upgrade-stat-box">
          <span class="upgrade-stat-label">Công kích</span>
          <span class="upgrade-stat-val">${effectiveStats.atk}</span>
        </div>
        <div class="upgrade-stat-box">
          <span class="upgrade-stat-label">Phòng thủ</span>
          <span class="upgrade-stat-val">${effectiveStats.def}</span>
        </div>
        <div class="upgrade-stat-box">
          <span class="upgrade-stat-label">Tỉ lệ Bạo</span>
          <span class="upgrade-stat-val">${Math.round(effectiveStats.critRate * 100)}%</span>
        </div>
        <div class="upgrade-stat-box">
          <span class="upgrade-stat-label">Kỹ năng &amp; AL</span>
          <span class="upgrade-stat-val">+${skillBonusPct}%</span>
        </div>
      `;
    }

    if (grid) {
      grid.innerHTML = '';
      for (const cfg of UPGRADE_LIST) {
        const curLv = (progress.upgrades && progress.upgrades[cfg.id]) || 0;
        const nextCost = getUpgradeCost(cfg.id, curLv);
        const isMax = curLv >= cfg.maxLevel || nextCost === null;
        const canAfford = !isMax && progress.gold >= nextCost;

        let currentText = '';
        let nextText = '';
        if (cfg.id === 'weapon') {
          currentText = `Hiện tại: +${curLv * cfg.atkPerLevel} Công • +${(curLv * cfg.critRatePerLevel * 100).toFixed(1)}% Bạo`;
          nextText = isMax
            ? 'Đã đạt cấp cường hóa tối đa!'
            : `Cấp kế: +${cfg.atkPerLevel} Công • +${(cfg.critRatePerLevel * 100).toFixed(1)}% Bạo`;
        } else if (cfg.id === 'armor') {
          currentText = `Hiện tại: +${curLv * cfg.hpPerLevel} HP • +${curLv * cfg.defPerLevel} Thủ`;
          nextText = isMax
            ? 'Đã đạt cấp cường hóa tối đa!'
            : `Cấp kế: +${cfg.hpPerLevel} HP • +${cfg.defPerLevel} Thủ`;
        } else {
          currentText = `Hiện tại: +${Math.round(curLv * cfg.skillMultPerLevel * 100)}% sát thương Kỹ năng & AL`;
          nextText = isMax
            ? 'Đã đạt cấp cường hóa tối đa!'
            : `Cấp kế: +${Math.round(cfg.skillMultPerLevel * 100)}% sát thương Kỹ năng & AL`;
        }

        const card = document.createElement('div');
        card.className = `upgrade-card${flashedId === cfg.id ? ' upgraded-flash' : ''}`;
        card.dataset.upgradeId = cfg.id;
        card.innerHTML = `
          <div class="upgrade-card-head">
            <div class="upgrade-icon">${cfg.icon}</div>
            <div style="flex:1; min-width:0;">
              <div class="upgrade-title-row">
                <span class="upgrade-name">${cfg.name}</span>
                <span class="upgrade-lv-badge">Cấp ${curLv}/${cfg.maxLevel}</span>
              </div>
              <div class="upgrade-desc">${cfg.desc}</div>
            </div>
          </div>
          <div class="upgrade-bonus-box">
            <div class="upgrade-bonus-current">${currentText}</div>
            <div class="upgrade-bonus-next">${nextText}</div>
          </div>
          <button class="btn-upgrade-buy" type="button" ${canAfford ? '' : 'disabled'}>
            ${isMax ? 'ĐÃ TỐI ĐA' : canAfford ? `Cường hóa — 💰 ${nextCost} Vàng` : `Thiếu Vàng (cần ${nextCost}V)`}
          </button>
        `;

        const btn = card.querySelector('.btn-upgrade-buy');
        if (btn && !isMax) {
          btn.addEventListener('click', () => {
            if (onBuyUpgrade) onBuyUpgrade(cfg.id);
          });
        }
        grid.appendChild(card);
      }
    }

    if (feedbackEl) {
      feedbackEl.textContent =
        feedbackText ||
        `Mỗi cấp nâng cấp có hiệu lực ngay lập tức (tối đa cấp ${UPGRADE_CONFIG.weapon.maxLevel}).`;
      feedbackEl.className = `upgrade-feedback${feedbackIsError ? ' error' : ''}`;
    }

    const closeHandler = () => {
      this.hideUpgradeModal();
      if (onClose) onClose();
    };
    document.getElementById('btn-upgrade-close').onclick = closeHandler;
    document.getElementById('btn-upgrade-done').onclick = closeHandler;

    this.upgradeModalEl.classList.remove('hidden');
  }

  hideUpgradeModal() {
    if (this.upgradeModalEl) {
      this.upgradeModalEl.classList.add('hidden');
    }
  }

  showResetConfirmModal({ onConfirm, onCancel }) {
    if (!this.resetModalEl) return;
    document.getElementById('btn-reset-cancel').onclick = () => {
      this.hideResetConfirmModal();
      if (onCancel) onCancel();
    };
    document.getElementById('btn-reset-confirm').onclick = () => {
      this.hideResetConfirmModal();
      if (onConfirm) onConfirm();
    };
    this.resetModalEl.classList.remove('hidden');
  }

  hideResetConfirmModal() {
    if (this.resetModalEl) {
      this.resetModalEl.classList.add('hidden');
    }
  }
}
