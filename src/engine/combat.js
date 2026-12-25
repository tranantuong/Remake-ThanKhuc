import { ELEMENT_META } from '../data/companions.js';
import {
  BOSS_SPECIAL_SKILLS,
  BREAK_CONFIG,
  COMBAT_CONSTANTS,
  DEFENSE_QTE_CONFIG,
  ENEMY_SKILLS,
  QTE_CONFIG,
  getClassSkills,
} from '../data/skills.js';
import { BATTLE_STATES, BattleStateMachine, MELEE_PHASES } from './stateMachine.js';

const EFFECT_COLORS = {
  shield: '#ffe082',
  heal: '#69f0ae',
  stun: '#ffeb3b',
  burn: '#ff7d30',
  bleed: '#fb7185',
  poison: '#8dff5e',
  armor_break: '#ff8a80',
  crit_buff: '#b9ffcf',
  evasion_buff: '#38bdf8',
  freeze: '#78eaff',
  superconduct: '#c997ff',
  taunt: '#fbbf24',
  def_buff: '#93c5fd',
  slow: '#7dd3fc',
  atk_down: '#60a5fa',
  atk_buff: '#5eead4',
  regen: '#4ade80',
  hp_shield: '#ffe082',
  broken: '#fde047',
};

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function getStatus(entity, type) {
  if (!entity || !Array.isArray(entity.statuses)) return null;
  return entity.statuses.find((s) => s.type === type && s.duration > 0) || null;
}

function upsertStatus(entity, effect) {
  if (!entity) return;
  if (!Array.isArray(entity.statuses)) entity.statuses = [];
  const existing = entity.statuses.find((s) => s.type === effect.type);
  if (existing) {
    existing.duration = Math.max(existing.duration, effect.duration);
    existing.value = Math.max(existing.value, effect.value);
    existing.label = effect.label;
  } else {
    entity.statuses.push({
      type: effect.type,
      label: effect.label,
      value: effect.value,
      duration: effect.duration,
    });
  }
}

function tickDownStatuses(entity, types) {
  if (!entity || !Array.isArray(entity.statuses)) return;
  const targetSet = types ? new Set(types) : null;
  for (const status of entity.statuses) {
    if (!targetSet || targetSet.has(status.type)) {
      status.duration -= 1;
    }
  }
  entity.statuses = entity.statuses.filter((s) => s.duration > 0);
}

function getSkillAnimState(skill) {
  if (skill && (skill.animState === 'cast' || skill.animState === 'attack')) {
    return skill.animState;
  }
  if (skill && skill.targetType === 'self') return 'cast';
  return 'attack';
}

export class CombatEngine {
  constructor(callbacks = {}) {
    this.fsm = new BattleStateMachine(BATTLE_STATES.INIT);
    this.callbacks = callbacks;
    this.onQteRequest = callbacks.onQteRequest || null;
    this.onDefenseQteRequest = callbacks.onDefenseQteRequest || null;
    this.isDefenseQteAutoSkip = callbacks.isDefenseQteAutoSkip || (() => false);

    this.sessionId = 0;
    this.timers = new Set();

    this.classData = null;
    this.stageData = null;
    this.skills = [];
    this.player = null;
    this.companion = null;
    this.troops = [];
    this.enemies = [];
    this.getSelectedEnemy = callbacks.getSelectedEnemy || (() => null);
    this.setSelectedEnemy = callbacks.setSelectedEnemy || (() => {});

    this.turn = 0;
    this.cooldowns = {};
    this.stats = {
      turns: 0,
      totalDamage: 0,
      crits: 0,
      qtePerfects: 0,
    };

    this.fsm.onChange((next, prev, payload) => {
      if (this.callbacks.onStateChange) {
        this.callbacks.onStateChange(next, prev, payload);
      }
    });
  }

  get state() {
    return this.fsm.state;
  }

  isActiveSession(id) {
    return id === this.sessionId;
  }

  schedule(fn, delayMs, sessionId = this.sessionId) {
    const timerId = window.setTimeout(() => {
      this.timers.delete(timerId);
      if (!this.isActiveSession(sessionId)) return;
      fn();
    }, delayMs);
    this.timers.add(timerId);
    return timerId;
  }

  clearTimers() {
    for (const timerId of this.timers) {
      window.clearTimeout(timerId);
    }
    this.timers.clear();
  }

  resetEntityPosition(entity) {
    if (!entity) return;
    if (typeof entity.homeX === 'number') entity.x = entity.homeX;
    if (typeof entity.homeY === 'number') entity.y = entity.homeY;
    entity.isAttackingForeground = false;
    entity.dashState = { phase: MELEE_PHASES.IDLE, afterimages: [] };
  }

  isMeleeAttack(entity, skill = null) {
    if (!entity) return false;
    if (skill && skill.targetType === 'self') return false;
    const clipType = entity.spritePlayer?.getClip('attack')?.attackType;
    const resolvedType = clipType || entity.attackType || 'ranged';
    return resolvedType === 'melee';
  }

  getMeleeStopPoint(attacker, target) {
    const baseOffset =
      attacker.spritePlayer?.getClip('attack')?.meleeOffset ||
      attacker.meleeOffset ||
      120;
    const avgScale = ((attacker.scale || 1) + (target.scale || 1)) * 0.5;
    const scaledOffset = Math.round(baseOffset * avgScale);
    const dir = attacker.facing === 'right' ? 1 : -1;
    const stopX = clamp(target.x - dir * scaledOffset, 140, 1140);
    const stopY = target.y + 4;
    return { x: stopX, y: stopY };
  }

  executeEntityAttack({
    attacker,
    target,
    animState = 'attack',
    playOptions = {},
    skill = null,
    sid = this.sessionId,
    onHitFrame,
    onFinish,
  }) {
    const finishSafe = () => {
      if (!this.isActiveSession(sid)) return;
      if (typeof onFinish === 'function') onFinish();
    };

    if (!this.isMeleeAttack(attacker, skill) || !target) {
      attacker.spritePlayer.play(animState, {
        restart: true,
        returnTo: 'idle',
        ...playOptions,
        onHitFrame,
        onComplete: finishSafe,
      });
      return;
    }

    if (typeof attacker.homeX !== 'number') attacker.homeX = attacker.x;
    if (typeof attacker.homeY !== 'number') attacker.homeY = attacker.y;
    const { x: stopX, y: stopY } = this.getMeleeStopPoint(attacker, target);
    const dashDir = attacker.facing === 'right' ? 1 : -1;

    // Phase 1: Dash In (220ms ease-out) with dust + afterimages
    attacker.isAttackingForeground = true;
    this.emitDashDust(attacker.x, attacker.y, dashDir);
    if (attacker.spritePlayer && typeof attacker.spritePlayer.hasLoadedImage === 'function' && attacker.spritePlayer.hasLoadedImage('run')) {
      attacker.spritePlayer.play('run', { restart: true });
    }
    attacker.dashState = {
      phase: MELEE_PHASES.DASH_IN,
      fromX: attacker.x,
      fromY: attacker.y,
      toX: stopX,
      toY: stopY,
      elapsed: 0,
      duration: 0.22,
      ghostTimer: 0,
      afterimages: [],
      onArrive: () => {
        if (!this.isActiveSession(sid)) return;
        attacker.x = stopX;
        attacker.y = stopY;
        if (attacker.dashState) {
          attacker.dashState.phase = MELEE_PHASES.ATTACK;
          attacker.dashState.onArrive = null;
        }

        // Phase 2: Play attack sprite sheet right in front of target
        attacker.spritePlayer.play(animState, {
          restart: true,
          returnTo: 'idle',
          ...playOptions,
          onHitFrame,
          onComplete: () => {
            if (!this.isActiveSession(sid)) return;
            // Phase 3: Always hold briefly (80ms) then return to (homeX, homeY) over 220ms,
            // even if the target died immediately on hitFrame.
            this.schedule(() => {
              if (!this.isActiveSession(sid)) return;
              const prevGhosts = attacker.dashState?.afterimages || [];
              if (attacker.spritePlayer && typeof attacker.spritePlayer.hasLoadedImage === 'function' && attacker.spritePlayer.hasLoadedImage('run')) {
                attacker.spritePlayer.play('run', { restart: true });
              }
              attacker.dashState = {
                phase: MELEE_PHASES.RETURN,
                fromX: attacker.x,
                fromY: attacker.y,
                toX: attacker.homeX,
                toY: attacker.homeY,
                elapsed: 0,
                duration: 0.22,
                ghostTimer: 0,
                afterimages: prevGhosts,
                onArrive: () => {
                  if (!this.isActiveSession(sid)) return;
                  attacker.x = attacker.homeX;
                  attacker.y = attacker.homeY;
                  attacker.isAttackingForeground = false;
                  attacker.dashState = {
                    phase: MELEE_PHASES.IDLE,
                    afterimages: attacker.dashState?.afterimages || [],
                  };
                  if (attacker.spritePlayer && attacker.hp > 0 && attacker.spritePlayer.currentAnim !== 'idle') {
                    attacker.spritePlayer.play('idle', { restart: true });
                  }
                  finishSafe();
                },
              };
            }, 80, sid);
          },
        });
      },
    };
  }

  abort() {
    this.sessionId += 1;
    this.clearTimers();
    this.resetEntityPosition(this.player);
    for (const troop of this.troops || []) {
      this.resetEntityPosition(troop);
    }
    for (const enemy of this.enemies || []) {
      this.resetEntityPosition(enemy);
    }
    if (this.companion && this.player && typeof this.player.homeX === 'number') {
      this.companion.x = this.player.homeX + (this.companion.followOffsetX ?? 80);
      this.companion.y = this.player.homeY + (this.companion.followOffsetY ?? 22);
    }
  }

  startBattle({ classData, stageData, player, companion, troops = [], enemies }) {
    this.abort();
    const sid = this.sessionId;

    this.classData = classData;
    this.stageData = stageData;
    this.skills = getClassSkills(classData.id);
    this.player = player;
    this.companion = companion;
    this.troops = Array.isArray(troops) ? troops : [];
    this.enemies = enemies;

    for (const troop of this.troops) {
      troop.statuses = [];
      troop.turnCounter = 0;
      troop.shieldHp = 0;
      troop.isDefeated = false;
      troop.impactFlash = 0;
      if (typeof troop.homeX !== 'number') troop.homeX = troop.x;
      if (typeof troop.homeY !== 'number') troop.homeY = troop.y;
      this.resetEntityPosition(troop);
    }

    this.player.statuses = [];
    this.player.shieldHp = 0;
    this.player.isDying = false;
    this.player.deathAnimDone = false;
    this.player.deathFade = 1;
    this.player.impactFlash = 0;
    if (typeof this.player.homeX !== 'number') this.player.homeX = this.player.x;
    if (typeof this.player.homeY !== 'number') this.player.homeY = this.player.y;
    this.resetEntityPosition(this.player);
    this.companion.statuses = [];
    this.companion.impactFlash = 0;
    this.companion.x = this.player.homeX + (this.companion.followOffsetX ?? 80);
    this.companion.y = this.player.homeY + (this.companion.followOffsetY ?? 22);
    for (const enemy of this.enemies) {
      enemy.statuses = [];
      enemy.chargingSkill = null;
      enemy.isDying = false;
      enemy.deathAnimDone = false;
      enemy.deathFade = 1;
      enemy.impactFlash = 0;
      enemy.maxBreak =
        enemy.maxBreak !== undefined
          ? enemy.maxBreak
          : enemy.isBoss
            ? BREAK_CONFIG.bossMaxBreak
            : enemy.isElite
              ? BREAK_CONFIG.eliteMaxBreak
              : 0;
      enemy.breakPoints = enemy.maxBreak;
      enemy.isBroken = false;
      enemy.brokenTurnsRemaining = 0;
      if (typeof enemy.homeX !== 'number') enemy.homeX = enemy.x;
      if (typeof enemy.homeY !== 'number') enemy.homeY = enemy.y;
      this.resetEntityPosition(enemy);
      if (enemy.isBoss) {
        enemy.maxRage = enemy.maxRage || COMBAT_CONSTANTS.maxRage;
        enemy.rage = clamp(
          typeof enemy.rage === 'number' ? enemy.rage : 50,
          0,
          enemy.maxRage
        );
      }
    }

    this.turn = 0;
    this.cooldowns = {};
    for (const skill of this.skills) {
      this.cooldowns[skill.id] = 0;
    }

    this.stats = {
      turns: 0,
      totalDamage: 0,
      crits: 0,
      qtePerfects: 0,
    };

    this.fsm.reset(BATTLE_STATES.INIT);
    this.emitHudSync();
    this.emitTicker(
      `${player.name} tiến vào ${stageData.name}! Đánh thường (1) để tích Nộ hoặc tung chiêu (2–6).`
    );

    this.schedule(() => this.beginTurn(sid), 260, sid);
  }

  beginTurn(sid) {
    if (!this.isActiveSession(sid)) return;
    if (this.fsm.is(BATTLE_STATES.BATTLE_END)) return;

    this.fsm.transition(BATTLE_STATES.TURN_START);
    this.turn += 1;
    this.stats.turns = this.turn;

    for (const skill of this.skills) {
      if ((this.cooldowns[skill.id] || 0) > 0) {
        this.cooldowns[skill.id] -= 1;
      }
    }

    // Resolve DoTs & Regen on player at start of player turn
    const dotLogs = this.processDotEffects(this.player);
    if (this.player.hp > 0) {
      const regenStatus = getStatus(this.player, 'regen');
      if (regenStatus) {
        const healAmt = Math.max(1, Math.round(this.player.maxHp * regenStatus.value));
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
        this.emitFloatingText(
          this.player.x,
          this.player.y - 166,
          `TÁI TẠO +${healAmt}`,
          EFFECT_COLORS.regen,
          20,
          { variant: 'heal' }
        );
        dotLogs.push(`${this.player.name} hồi ${healAmt} HP (Tái Tạo)`);
      }
    }
    tickDownStatuses(this.player, [
      'shield',
      'crit_buff',
      'evasion_buff',
      'armor_break',
      'def_buff',
      'atk_buff',
      'regen',
      'hp_shield',
    ]);
    if (!getStatus(this.player, 'hp_shield')) {
      this.player.shieldHp = 0;
    }
    for (const troop of this.troops || []) {
      if (troop.hp <= 0 || troop.isDefeated) continue;
      tickDownStatuses(troop, ['shield', 'taunt', 'def_buff']);
      if (!getStatus(troop, 'shield')) {
        troop.shieldHp = 0;
      }
    }

    this.emitHudSync();

    if (this.player.hp <= 0) {
      this.schedule(() => this.checkResult(sid), 420, sid);
      return;
    }

    if (dotLogs.length > 0) {
      this.emitTicker(`Lượt ${this.turn}: ${dotLogs.join(' • ')}`);
    } else {
      this.emitTicker(`Lượt ${this.turn}: Hãy chọn kỹ năng (1–6) hoặc click mục tiêu trên sân!`);
    }

    this.schedule(() => {
      if (!this.isActiveSession(sid)) return;
      this.ensureValidTarget();
      this.fsm.transition(BATTLE_STATES.PLAYER_INPUT);
      this.emitHudSync();
    }, dotLogs.length > 0 ? 480 : 120, sid);
  }

  processDotEffects(entity) {
    const logs = [];
    if (!entity || entity.hp <= 0 || !Array.isArray(entity.statuses)) return logs;

    const dotTypes = ['burn', 'bleed', 'poison'];
    for (const type of dotTypes) {
      const status = getStatus(entity, type);
      if (!status) continue;
      const sourceAtk = this.player ? this.player.atk : 80;
      const dotDamage = Math.max(
        COMBAT_CONSTANTS.minDamage,
        Math.round((entity.kind === 'player' ? entity.maxHp * 0.06 : sourceAtk * status.value))
      );
      entity.hp = Math.max(0, entity.hp - dotDamage);
      const label =
        type === 'burn' ? 'THIÊU ĐỐT' : type === 'bleed' ? 'XUẤT HUYẾT' : 'TRÚNG ĐỘC';
      this.emitFloatingText(
        entity.x,
        entity.y - (entity.headHeight || 150) * entity.scale - 4,
        `${label} -${dotDamage}`,
        EFFECT_COLORS[type],
        20
      );
      logs.push(`${entity.name} mất ${dotDamage} HP (${status.label})`);
    }
    tickDownStatuses(entity, dotTypes);
    return logs;
  }

  setCompanion(newCompanion) {
    this.companion = newCompanion;
    if (this.companion && !Array.isArray(this.companion.statuses)) {
      this.companion.statuses = [];
    }
    this.emitHudSync();
  }

  applySpiritSelfEffects(selfEffects) {
    if (!Array.isArray(selfEffects) || selfEffects.length === 0) return;
    for (const eff of selfEffects) {
      if (eff.type === 'heal_hero' && this.player && this.player.hp > 0) {
        const healAmt = Math.max(1, Math.round(this.player.maxHp * eff.value));
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
        this.emitFloatingText(
          this.player.x,
          this.player.y - 166,
          `+${healAmt} HP`,
          EFFECT_COLORS.heal,
          20,
          { variant: 'heal' }
        );
      } else if (eff.type === 'heal_team') {
        const allies = [this.player, ...this.getAliveTroops()];
        for (const ally of allies) {
          if (!ally || ally.hp <= 0) continue;
          const healAmt = Math.max(1, Math.round(ally.maxHp * eff.value));
          ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
          this.emitFloatingText(
            ally.x,
            ally.y - (ally.headHeight || 150) * ally.scale - 14,
            `+${healAmt} HP`,
            EFFECT_COLORS.heal,
            19,
            { variant: 'heal' }
          );
        }
      } else if (eff.type === 'hero_rage' && this.player && this.player.hp > 0) {
        this.player.rage = clamp(this.player.rage + eff.value, 0, this.player.maxRage);
        this.emitFloatingText(
          this.player.x,
          this.player.y - 188,
          `+${eff.value} NỘ`,
          '#fde047',
          19,
          { variant: 'status' }
        );
      } else if (eff.type === 'hero_shield' && this.player && this.player.hp > 0) {
        upsertStatus(this.player, {
          type: 'shield',
          label: eff.label || 'Khiên Thổ',
          value: eff.value,
          duration: eff.duration || 1,
        });
        this.emitFloatingText(
          this.player.x,
          this.player.y - 190,
          `${(eff.label || 'KHIÊN').toUpperCase()}!`,
          '#ffe082',
          18,
          { variant: 'status' }
        );
      } else if (eff.type === 'hero_evasion' && this.player && this.player.hp > 0) {
        upsertStatus(this.player, {
          type: 'evasion_buff',
          label: eff.label || 'Phong Bộ',
          value: eff.value,
          duration: eff.duration || 1,
        });
        this.emitFloatingText(
          this.player.x,
          this.player.y - 190,
          `${(eff.label || 'NÉ TRÁNH').toUpperCase()}!`,
          '#5eead4',
          18,
          { variant: 'status' }
        );
      } else if (eff.type === 'hero_crit' && this.player && this.player.hp > 0) {
        upsertStatus(this.player, {
          type: 'crit_buff',
          label: eff.label || 'Lôi Tốc',
          value: eff.value,
          duration: eff.duration || 2,
        });
        this.emitFloatingText(
          this.player.x,
          this.player.y - 190,
          `${(eff.label || 'BẠO KÍCH').toUpperCase()}!`,
          '#d8b4fe',
          18,
          { variant: 'status' }
        );
      } else if (eff.type === 'hero_hp_shield' && this.player && this.player.hp > 0) {
        const shieldAmt = Math.max(1, Math.round(this.player.maxHp * eff.value));
        this.player.shieldHp = Math.max(this.player.shieldHp || 0, shieldAmt);
        upsertStatus(this.player, {
          type: 'hp_shield',
          label: eff.label || 'Khiên Hộ Thể',
          value: eff.value,
          duration: eff.duration || 2,
        });
        this.emitFloatingText(
          this.player.x,
          this.player.y - 192,
          `KHIÊN +${shieldAmt}`,
          EFFECT_COLORS.hp_shield,
          19,
          { variant: 'status' }
        );
      } else if (eff.type === 'hero_atk' && this.player && this.player.hp > 0) {
        upsertStatus(this.player, {
          type: 'atk_buff',
          label: eff.label || 'Tăng Công',
          value: eff.value,
          duration: eff.duration || 2,
        });
        this.emitFloatingText(
          this.player.x,
          this.player.y - 192,
          `TĂNG CÔNG +${Math.round(eff.value * 100)}%`,
          EFFECT_COLORS.atk_buff,
          19,
          { variant: 'status' }
        );
      } else if (eff.type === 'hero_regen' && this.player && this.player.hp > 0) {
        upsertStatus(this.player, {
          type: 'regen',
          label: eff.label || 'Tái Tạo',
          value: eff.value,
          duration: eff.duration || 2,
        });
        this.emitFloatingText(
          this.player.x,
          this.player.y - 192,
          `TÁI TẠO (${eff.duration || 2}L)`,
          EFFECT_COLORS.regen,
          18,
          { variant: 'status' }
        );
      } else if (eff.type === 'cleanse_hero' || eff.type === 'cleanse_team') {
        const negativeTypes = new Set([
          'burn',
          'bleed',
          'poison',
          'stun',
          'freeze',
          'armor_break',
          'slow',
          'atk_down',
          'superconduct',
        ]);
        const allies =
          eff.type === 'cleanse_team'
            ? [this.player, ...this.getAliveTroops()]
            : [this.player];
        for (const ally of allies) {
          if (!ally || ally.hp <= 0) continue;
          if (Array.isArray(ally.statuses)) {
            ally.statuses = ally.statuses.filter((s) => !negativeTypes.has(s.type));
          }
          this.emitFloatingText(
            ally.x,
            ally.y - (ally.headHeight || 150) * ally.scale - 34,
            'THANH TẨY!',
            '#86efac',
            18,
            { variant: 'status' }
          );
        }
      }
    }
  }

  applyBreakDamage(enemy, amount) {
    if (!enemy || enemy.hp <= 0 || !enemy.maxBreak || enemy.maxBreak <= 0) return false;
    if (enemy.isBroken) return false;
    const dmg = Math.max(0, Math.round(Number(amount) || 0));
    if (dmg <= 0) return false;

    enemy.breakPoints = Math.max(0, (enemy.breakPoints ?? enemy.maxBreak) - dmg);
    if (enemy.breakPoints <= 0) {
      enemy.breakPoints = 0;
      enemy.isBroken = true;
      enemy.brokenTurnsRemaining = BREAK_CONFIG.brokenStunTurns;
      if (Array.isArray(enemy.statuses)) {
        enemy.statuses = enemy.statuses.filter(
          (s) => s.type !== 'shield' && s.type !== 'def_buff'
        );
      }
      upsertStatus(enemy, {
        type: 'broken',
        label: 'Vỡ Giáp +50%',
        value: 0.5,
        duration: BREAK_CONFIG.brokenStunTurns,
      });
      this.emitSfx('armorBreak');
      this.emitFlash('#fff3b0', 0.34, 0.28);
      this.emitHitstop(85);
      this.emitShake(14, 0.32);
      this.emitFloatingText(
        enemy.x,
        enemy.y - (enemy.headHeight || 176) * enemy.scale - 48,
        'PHÁ GIÁP!',
        '#ffe066',
        34,
        { variant: 'reaction' }
      );
      this.emitTicker(`💥 PHÁ GIÁP! ${enemy.name} bị choáng 1 lượt và nhận +50% sát thương!`);
      return true;
    }
    return false;
  }

  canUseSkill(slotIndex) {
    if (!this.fsm.is(BATTLE_STATES.PLAYER_INPUT)) {
      return { ok: false, reason: 'Chưa tới lượt của bạn.' };
    }
    const skill = this.skills[slotIndex];
    if (!skill) {
      return { ok: false, reason: 'Kỹ năng không hợp lệ.' };
    }
    const cd = this.cooldowns[skill.id] || 0;
    if (cd > 0) {
      return { ok: false, reason: `${skill.name} đang hồi chiêu (${cd} lượt).` };
    }
    if (this.player.rage < skill.rageCost) {
      return { ok: false, reason: `Không đủ Nộ! Cần ${skill.rageCost} Nộ để dùng ${skill.name}.` };
    }
    return { ok: true, skill };
  }

  canUseCompanionSkill() {
    if (!this.fsm.is(BATTLE_STATES.PLAYER_INPUT)) return { ok: false, reason: 'Chưa tới lượt của bạn.' };
    if (!this.companion) return { ok: false, reason: 'Chưa có Anh Linh.' };
    if (this.companion.rage < this.companion.maxRage) {
      return {
        ok: false,
        reason: `${this.companion.name} cần đủ ${this.companion.maxRage} Nộ (${this.companion.rage}/${this.companion.maxRage}).`,
      };
    }
    return { ok: true };
  }

  useSkill(slotIndex) {
    const check = this.canUseSkill(slotIndex);
    if (!check.ok) {
      this.emitTicker(check.reason);
      return false;
    }

    const sid = this.sessionId;
    const skill = check.skill;
    this.ensureValidTarget();

    if (this.callbacks.onSkillTriggered) {
      this.callbacks.onSkillTriggered(slotIndex, skill);
    }

    if (skill.hasQte && typeof this.onQteRequest === 'function') {
      this.fsm.transition(BATTLE_STATES.QTE_ACTIVE, { skill });
      this.onQteRequest(skill, (qteResult) => {
        if (!this.isActiveSession(sid)) return;
        this.resolvePlayerSkill(skill, qteResult, sid);
      });
      return true;
    }

    this.resolvePlayerSkill(
      skill,
      { grade: 'NONE', multiplier: 1.0, bonusEffect: false },
      sid
    );
    return true;
  }

  resolvePlayerSkill(skill, qteResult, sid) {
    if (!this.isActiveSession(sid)) return;
    this.fsm.transition(BATTLE_STATES.SKILL_RESOLVE, { skill, qteResult });

    if (qteResult && qteResult.grade === 'PERFECT') {
      this.stats.qtePerfects += 1;
    }

    // Apply Rage cost/gain & Cooldown
    this.player.rage = clamp(
      this.player.rage - skill.rageCost + skill.rageGain,
      0,
      this.player.maxRage
    );
    if (skill.cooldown > 0) {
      this.cooldowns[skill.id] = skill.cooldown;
    }

    this.emitHudSync();

    const aliveEnemies = this.getAliveEnemies();
    const target = this.ensureValidTarget();

    const isPerfect = Boolean(qteResult && qteResult.grade === 'PERFECT');
    const isUltimate = skill.slot === 6;
    const animState = getSkillAnimState(skill);

    if (skill.targetType === 'self') {
      this.emitTicker(`${this.player.name} kích hoạt "${skill.name}"${isPerfect ? ' [PERFECT!]' : ''}!`);
      // Layer 1 (Ground Decal) during windup (~150ms before hitFrame)
      this.emitGroundDecal({
        x: this.player.x,
        y: this.player.y,
        vfxType: skill.vfxType,
        color: skill.vfxColor,
        scale: 1.08,
        isPerfect,
        isUltimate,
        duration: 0.72,
      });
      this.player.spritePlayer.play(animState, {
        restart: true,
        returnTo: 'idle',
        allowAttackFallback: this.player.id === 'mage',
        onHitFrame: () => {
          if (!this.isActiveSession(sid)) return;
          this.emitSfx('skill', { vfxType: skill.vfxType, isPerfect, isUltimate });
          this.emitVfx(skill.vfxKey, skill.vfxType, this.player.x, this.player.y, skill.vfxColor, 1.05, {
            isPerfect,
            isUltimate,
            skipGroundDecal: true,
          });
          this.applySelfEffects(skill.effects, qteResult);
          if (isPerfect) {
            this.emitHitstop(COMBAT_CONSTANTS.hitFrameHitstopMs);
            this.emitShake(5.5, 0.16);
          }
          this.emitHudSync();
        },
        onComplete: () => {
          if (!this.isActiveSession(sid)) return;
          this.schedule(() => this.runCompanionAction(sid), 240, sid);
        },
      });
      return;
    }

    const targets = skill.targetType === 'aoe' ? aliveEnemies : target ? [target] : [];
    if (targets.length === 0) {
      this.checkResult(sid);
      return;
    }

    const qteTag =
      qteResult && qteResult.grade && qteResult.grade !== 'NONE' && qteResult.grade !== 'MISS'
        ? ` [${qteResult.grade}!]`
        : '';
    this.emitTicker(`${this.player.name} tung "${skill.name}"${qteTag}!`);

    // Layer 1 (Ground Decal): rotating magic circle / crack under caster during windup (~150ms)
    this.emitGroundDecal({
      x: this.player.x,
      y: this.player.y,
      vfxType: skill.vfxType,
      color: skill.vfxColor,
      scale: isUltimate ? 1.15 : 0.94,
      isPerfect,
      isUltimate,
      style: animState === 'cast' ? 'magic_circle' : null,
      duration: 0.62,
    });

    const castStats = {
      anyCrit: false,
      totalDealt: 0,
      appliedEffectsEnemies: new Set(),
      hitCount: 0,
    };

    const baseBreakDmg = isUltimate
      ? BREAK_CONFIG.breakDamage.ultimate
      : skill.rageCost > 0
        ? BREAK_CONFIG.breakDamage.skill
        : BREAK_CONFIG.breakDamage.basic;
    const totalBreakForCast = baseBreakDmg + (isPerfect ? BREAK_CONFIG.breakDamage.qtePerfectBonus : 0);

    this.executeEntityAttack({
      attacker: this.player,
      target: target || targets[0],
      animState,
      skill,
      sid,
      onHitFrame: (hitIndex = 0, totalHits = 1) => {
        if (!this.isActiveSession(sid)) return;
        const hits = Math.max(1, Number(totalHits) || 1);
        const isLastHit = hitIndex >= hits - 1;
        castStats.hitCount += 1;

        const equipProfile = this.player.weaponVisual || null;

        for (const enemy of targets) {
          if (enemy.hp <= 0) continue;
          const rawResult = this.calculateDamage(this.player, enemy, skill, qteResult);
          const hitDamage = Math.max(
            COMBAT_CONSTANTS.minDamage,
            Math.round(rawResult.damage / hits)
          );
          const result = { damage: hitDamage, isCrit: rawResult.isCrit };
          enemy.hp = Math.max(0, enemy.hp - result.damage);
          enemy.impactFlash = 1.0;
          this.applyBreakDamage(enemy, Math.round(totalBreakForCast / hits));
          this.gainBossRageOnHit(enemy);
          castStats.totalDealt += result.damage;
          this.stats.totalDamage += result.damage;
          if (result.isCrit) {
            castStats.anyCrit = true;
            this.stats.crits += 1;
          }

          this.emitVfx(
            skill.vfxKey,
            skill.vfxType,
            enemy.x + (hits > 1 ? (hitIndex % 2 === 0 ? -12 : 12) : 0),
            enemy.y,
            skill.vfxColor,
            (isUltimate ? 1.24 : 1.0) * (hits > 1 && !isLastHit ? 0.88 : 1.0),
            {
              isPerfect,
              isCrit: result.isCrit,
              isUltimate,
              equipProfile,
              flipX: hits > 1 && hitIndex % 2 === 1,
            }
          );
          if (enemy.hp > 0) {
            enemy.spritePlayer.play('hurt', { restart: true, returnTo: 'idle' });
          } else {
            this.triggerEntityDeath(enemy);
          }

          const textLabel = result.isCrit
            ? `BẠO KÍCH -${result.damage}`
            : isPerfect
              ? `-${result.damage}!`
              : `-${result.damage}`;
          const textColor = result.isCrit ? '#ffe066' : isPerfect ? '#ffea80' : '#ffdf9e';
          const textVariant = result.isCrit ? 'crit' : isPerfect ? 'perfect' : 'normal';
          const staggerX = hits > 1 ? (hitIndex % 2 === 0 ? -20 : 22) : 0;
          const staggerY = hits > 1 ? -hitIndex * 22 : 0;
          this.emitFloatingText(
            enemy.x + staggerX,
            enemy.y - (enemy.headHeight || 150) * enemy.scale - 6 + staggerY,
            textLabel,
            textColor,
            result.isCrit ? 30 : isPerfect ? 28 : 24,
            { variant: textVariant }
          );

          // Apply secondary effects once per enemy per cast
          if (
            enemy.hp > 0 &&
            Array.isArray(skill.effects) &&
            !castStats.appliedEffectsEnemies.has(enemy.id)
          ) {
            castStats.appliedEffectsEnemies.add(enemy.id);
            this.applyTargetEffects(enemy, skill.effects, qteResult);
          } else if (enemy.hp <= 0) {
            this.emitFloatingText(
              enemy.x,
              enemy.y - 84,
              'HẠ GỤC!',
              '#ff8a65',
              22,
              { variant: 'crit' }
            );
          }
        }

        this.emitSfx('skill', {
          vfxType: skill.vfxType,
          isPerfect,
          isCrit: castStats.anyCrit,
          isUltimate,
        });
        this.emitSfx('hit', { isCrit: castStats.anyCrit || isPerfect });

        // Synchronized hitstop (~50ms intermediate hits, ~70ms final/perfect hit)
        const hitstopMs = !isLastHit
          ? 48
          : isPerfect || isUltimate || castStats.anyCrit || skill.hasQte
            ? Math.max(QTE_CONFIG.grades.PERFECT.hitstopMs, COMBAT_CONSTANTS.hitFrameHitstopMs)
            : 65;
        this.emitHitstop(hitstopMs);

        const shakeMag = !isLastHit
          ? 5.5
          : isPerfect
            ? Math.max(QTE_CONFIG.grades.PERFECT.shakeMagnitude, castStats.anyCrit || isUltimate ? 13 : 11)
            : castStats.anyCrit || isUltimate
              ? 9.5
              : qteResult && qteResult.grade === 'GOOD'
                ? 7
                : 5.5;
        const shakeDur = !isLastHit ? 0.12 : isPerfect ? 0.26 : castStats.anyCrit || isUltimate ? 0.22 : 0.14;
        this.emitShake(shakeMag, shakeDur);
        this.emitHudSync();

        const hitSuffix = hits > 1 ? ` (${hitIndex + 1}/${hits} hit)` : '';
        const summary = `${skill.name}${qteTag}${hitSuffix} gây tổng ${castStats.totalDealt} sát thương${castStats.anyCrit ? ' (BẠO KÍCH!)' : ''}${isLastHit && skill.rageGain > 0 ? ` • +${skill.rageGain} Nộ` : ''}`;
        this.emitTicker(summary);
      },
      onFinish: () => {
        if (!this.isActiveSession(sid)) return;
        if (this.getAliveEnemies().length === 0) {
          this.schedule(() => this.checkResult(sid), 380, sid);
        } else {
          this.schedule(() => this.runCompanionAction(sid), 240, sid);
        }
      },
    });
  }

  useCompanionSkill() {
    const check = this.canUseCompanionSkill();
    if (!check.ok) {
      this.emitTicker(check.reason);
      return false;
    }

    const sid = this.sessionId;
    const comp = this.companion;
    const preliminaryUlt = comp?.ultimateSkill || {};
    const isSingle = preliminaryUlt.targetType === 'single';
    const primaryTarget = this.ensureValidTarget();
    const targets = isSingle
      ? primaryTarget
        ? [primaryTarget]
        : []
      : this.getAliveEnemies();
    if (targets.length === 0) return false;

    const ult = comp.ultimateSkill || {
      id: `${comp.id}_ult`,
      name: comp.ultimateName,
      element: comp.element,
      targetType: 'aoe',
      multiplier: 1.75,
      bonusCritRate: 0.15,
      vfxKey: comp.vfxKey,
      vfxType: comp.vfxType,
      vfxColor: comp.palette.primary,
      effects: [],
    };

    const scopeLabel = isSingle ? 'đơn mục tiêu' : 'diện rộng';
    this.fsm.transition(BATTLE_STATES.COMPANION_ACTION, { companionSkill: true });
    comp.rage = 0;
    comp.isAttackingForeground = true;
    this.emitHudSync();
    this.emitTicker(`${comp.name} kích hoạt Tuyệt Kỹ "${ult.name}" ${scopeLabel}!`);
    this.emitFlash(comp.palette.primary, 0.28, 0.3);
    this.emitSfx('companionUltimate', { element: comp.element, vfxType: ult.vfxType });

    this.emitFloatingText(
      comp.x,
      comp.y - (comp.renderHeight || 113) - 6,
      `✦ ${ult.name.toUpperCase()}!`,
      comp.palette.accent,
      25,
      { variant: 'perfect' }
    );

    for (const enemy of targets) {
      if (enemy.hp <= 0) continue;
      this.emitProjectile({
        fromX: comp.x + 36,
        fromY: comp.y - 36,
        toX: enemy.x,
        toY: enemy.y - 78 * (enemy.scale || 1),
        color: ult.vfxColor || comp.palette.primary,
        secondaryColor: comp.palette.accent || '#ffffff',
        element: comp.element,
        duration: 0.28,
      });
    }

    this.emitGroundDecal({
      x: comp.x,
      y: comp.y + 84,
      vfxType: ult.vfxType,
      color: ult.vfxColor || comp.palette.primary,
      scale: 1.15,
      isUltimate: true,
      style: 'magic_circle',
      duration: 0.68,
    });

    comp.spritePlayer.play('cast', {
      restart: true,
      returnTo: 'idle',
      onHitFrame: () => {
        if (!this.isActiveSession(sid)) return;
        let totalDealt = 0;
        let anyCrit = false;

        const spiritAtkBonus = Math.round((comp.effectiveStats?.atk || 0) * 0.5);
        const compAttacker = {
          atk: this.player.atk + spiritAtkBonus,
          critRate: this.player.critRate + (comp.effectiveStats?.critRate || 0),
          critDamage: this.player.critDamage,
          skillDamageMultiplier: this.player.skillDamageMultiplier || 1.0,
          statuses: [],
        };

        if (Array.isArray(ult.selfEffects)) {
          this.applySpiritSelfEffects(ult.selfEffects);
        }

        const ultBreakDmg = ult.breakDamage || BREAK_CONFIG.breakDamage.companionUltimate;
        for (const enemy of targets) {
          if (enemy.hp <= 0) continue;
          const result = this.calculateDamage(compAttacker, enemy, ult, {
            grade: 'NONE',
            multiplier: 1.0,
          });
          enemy.hp = Math.max(0, enemy.hp - result.damage);
          enemy.impactFlash = 1.0;
          this.applyBreakDamage(enemy, ultBreakDmg);
          this.gainBossRageOnHit(enemy);
          totalDealt += result.damage;
          this.stats.totalDamage += result.damage;
          if (result.isCrit) {
            anyCrit = true;
            this.stats.crits += 1;
          }

          this.emitVfx(ult.vfxKey, ult.vfxType, enemy.x, enemy.y, ult.vfxColor || comp.palette.primary, 1.28, {
            isCrit: result.isCrit,
            isUltimate: true,
          });
          if (enemy.hp > 0) {
            enemy.spritePlayer.play('hurt', { restart: true, returnTo: 'idle' });
          } else {
            this.triggerEntityDeath(enemy);
          }
          this.emitFloatingText(
            enemy.x,
            enemy.y - (enemy.headHeight || 150) * enemy.scale - 6,
            `${comp.elementLabel.toUpperCase()} -${result.damage}`,
            comp.palette.accent,
            result.isCrit ? 29 : 26,
            { variant: result.isCrit ? 'crit' : 'normal' }
          );

          if (enemy.hp > 0 && Array.isArray(ult.effects)) {
            this.applyTargetEffects(
              enemy,
              ult.effects,
              { grade: 'NONE', multiplier: 1.0 }
            );
          } else if (enemy.hp <= 0) {
            this.emitFloatingText(enemy.x, enemy.y - 84, 'HẠ GỤC!', '#ff8a65', 22, {
              variant: 'crit',
            });
          }
        }

        this.emitSfx('hit', { isCrit: anyCrit || true });
        this.emitHitstop(COMBAT_CONSTANTS.hitFrameHitstopMs);
        this.emitShake(12, 0.28);

        this.emitTicker(
          `${comp.name} — "${ult.name}" gây tổng ${totalDealt} sát thương ${scopeLabel}!`
        );
        this.emitHudSync();
      },
      onComplete: () => {
        comp.isAttackingForeground = false;
        if (!this.isActiveSession(sid)) return;
        if (this.getAliveEnemies().length === 0) {
          this.schedule(() => this.checkResult(sid), 380, sid);
        } else {
          this.schedule(() => this.runTroopsAction(sid), 280, sid);
        }
      },
    });
    return true;
  }

  runCompanionAction(sid) {
    if (!this.isActiveSession(sid)) return;
    if (this.getAliveEnemies().length === 0 || this.player.hp <= 0) {
      this.checkResult(sid);
      return;
    }

    this.fsm.transition(BATTLE_STATES.COMPANION_ACTION, { autoAssist: true });
    const comp = this.companion;
    const target = this.ensureValidTarget();

    if (!comp || !target) {
      this.schedule(() => this.runTroopsAction(sid), 200, sid);
      return;
    }

    const assist = comp.assistSkill || {
      id: `${comp.id}_assist`,
      name: `${comp.elementLabel} Hỗ Trợ`,
      element: comp.element,
      multiplier: 0.5,
      bonusCritRate: 0.08,
      vfxKey: comp.vfxKey,
      vfxType: comp.vfxType,
      vfxColor: comp.palette.primary,
    };

    this.emitTicker(`${comp.name} tung "${assist.name}" hỗ trợ lên ${target.name}!`);
    this.emitFloatingText(
      comp.x,
      comp.y - (comp.renderHeight || 113) - 6,
      `${assist.name}`,
      comp.palette.accent,
      17,
      { variant: 'status' }
    );
    this.emitProjectile({
      fromX: comp.x + 28,
      fromY: comp.y - Math.round((comp.renderHeight || 113) * 0.48),
      toX: target.x,
      toY: target.y - 78,
      color: assist.vfxColor || comp.palette.primary,
      secondaryColor: comp.palette.accent || '#ffffff',
      element: comp.element,
      duration: 0.24,
    });

    comp.spritePlayer.play('attack', {
      restart: true,
      returnTo: 'idle',
      onHitFrame: () => {
        if (!this.isActiveSession(sid)) return;
        if (target.hp <= 0) {
          this.emitHudSync();
          return;
        }

        const spiritAtkBonus = Math.round((comp.effectiveStats?.atk || 0) * 0.5);
        const compAttacker = {
          atk: this.player.atk + spiritAtkBonus,
          critRate: this.player.critRate + (comp.effectiveStats?.critRate || 0),
          critDamage: this.player.critDamage,
          skillDamageMultiplier: this.player.skillDamageMultiplier || 1.0,
          statuses: [],
        };

        if (Array.isArray(assist.selfEffects)) {
          this.applySpiritSelfEffects(assist.selfEffects);
        }

        const result = this.calculateDamage(compAttacker, target, assist, {
          grade: 'NONE',
          multiplier: 1.0,
        });
        target.hp = Math.max(0, target.hp - result.damage);
        target.impactFlash = 1.0;
        this.applyBreakDamage(target, assist.breakDamage || BREAK_CONFIG.breakDamage.companionAssist);
        this.gainBossRageOnHit(target);
        this.stats.totalDamage += result.damage;
        if (result.isCrit) this.stats.crits += 1;

        const prevRage = comp.rage;
        const rageGain = comp.assistRageGain || COMBAT_CONSTANTS.companionTurnRageGain;
        comp.rage = clamp(comp.rage + rageGain, 0, comp.maxRage);

        this.emitSfx('companionAssist', {
          element: comp.element,
          vfxType: assist.vfxType,
          isCrit: result.isCrit,
        });
        this.emitSfx('hit', { isCrit: result.isCrit });
        this.emitVfx(
          assist.vfxKey,
          assist.vfxType,
          target.x,
          target.y,
          assist.vfxColor || comp.palette.primary,
          0.95,
          { isCrit: result.isCrit }
        );
        if (target.hp > 0) {
          target.spritePlayer.play('hurt', { restart: true, returnTo: 'idle' });
          if (Array.isArray(assist.effects)) {
            this.applyTargetEffects(target, assist.effects, { grade: 'NONE', multiplier: 1.0 });
          }
        } else {
          this.triggerEntityDeath(target);
          this.emitFloatingText(target.x, target.y - 84, 'HẠ GỤC!', '#ff8a65', 22, {
            variant: 'crit',
          });
        }
        this.emitShake(4.5, 0.14);
        this.emitFloatingText(
          target.x,
          target.y - (target.headHeight || 150) * target.scale - 6,
          `${comp.elementLabel.toUpperCase()} -${result.damage}`,
          comp.palette.accent,
          22,
          { variant: result.isCrit ? 'crit' : 'normal' }
        );

        let rageFullText = '';
        if (prevRage < comp.maxRage && comp.rage >= comp.maxRage) {
          this.emitFloatingText(
            comp.x,
            comp.y - (comp.renderHeight || 113) - 6,
            'NỘ ĐẦY! BẤM [Q]',
            comp.palette.accent,
            20,
            { variant: 'perfect' }
          );
          rageFullText = ' • Nộ Anh Linh đầy 100/100 — Bấm Q!';
        }

        this.emitTicker(
          `${comp.name} hỗ trợ -${result.damage}${rageFullText}`
        );
        this.emitHudSync();
      },
      onComplete: () => {
        if (!this.isActiveSession(sid)) return;
        if (this.getAliveEnemies().length === 0) {
          this.schedule(() => this.checkResult(sid), 360, sid);
        } else {
          this.schedule(() => this.runTroopsAction(sid), 240, sid);
        }
      },
    });
  }

  getAliveTroops() {
    return (this.troops || []).filter((t) => t && t.hp > 0 && !t.isDefeated);
  }

  runTroopsAction(sid) {
    if (!this.isActiveSession(sid)) return;
    if (this.getAliveEnemies().length === 0 || this.player.hp <= 0) {
      this.checkResult(sid);
      return;
    }
    const queue = this.getAliveTroops().sort((a, b) => (b.speed || 100) - (a.speed || 100));
    if (queue.length === 0) {
      this.schedule(() => this.runEnemyTurn(sid), 220, sid);
      return;
    }
    this.processTroopQueue(queue, 0, sid);
  }

  processTroopQueue(queue, index, sid) {
    if (!this.isActiveSession(sid)) return;
    if (this.getAliveEnemies().length === 0 || this.player.hp <= 0 || index >= queue.length) {
      if (this.getAliveEnemies().length === 0 || this.player.hp <= 0) {
        this.schedule(() => this.checkResult(sid), 320, sid);
      } else {
        this.schedule(() => this.runEnemyTurn(sid), 280, sid);
      }
      return;
    }

    const troop = queue[index];
    if (!troop || troop.hp <= 0 || troop.isDefeated) {
      this.processTroopQueue(queue, index + 1, sid);
      return;
    }

    troop.turnCounter = (troop.turnCounter || 0) + 1;
    const cycle = troop.skill?.cycleTurns || 2;
    const useSpecial = troop.turnCounter % cycle === 0;
    const nextStep = () => {
      if (!this.isActiveSession(sid)) return;
      this.schedule(() => this.processTroopQueue(queue, index + 1, sid), 240, sid);
    };

    if (useSpecial && troop.skill) {
      this.executeTroopSkill(troop, sid, nextStep);
    } else {
      this.executeTroopBasicAttack(troop, sid, nextStep);
    }
  }

  executeTroopBasicAttack(troop, sid, onDone) {
    const target = this.ensureValidTarget();
    if (!target) {
      onDone();
      return;
    }
    const basic = troop.basicAttack || {
      name: 'Tấn công',
      multiplier: 0.9,
      vfxKey: 'slash_fire',
      vfxType: 'slash',
      vfxColor: troop.palette?.primary || '#e2e8f0',
    };

    this.emitTicker(`${troop.name} đánh thường "${basic.name}" lên ${target.name}!`);
    if (!this.isMeleeAttack(troop, basic)) {
      this.emitProjectile({
        fromX: troop.x + 28,
        fromY: troop.y - 82 * troop.scale,
        toX: target.x,
        toY: target.y - 76 * target.scale,
        color: basic.vfxColor,
        secondaryColor: troop.palette?.accent || '#ffffff',
        element: troop.troopId === 'five_elements_mage' ? 'ice' : 'fire',
        duration: 0.22,
      });
    }

    this.executeEntityAttack({
      attacker: troop,
      target,
      animState: 'attack',
      skill: basic,
      sid,
      onHitFrame: () => {
        if (!this.isActiveSession(sid) || target.hp <= 0) return;
        const result = this.calculateDamage(troop, target, basic, { grade: 'NONE', multiplier: 1.0 });
        target.hp = Math.max(0, target.hp - result.damage);
        target.impactFlash = 0.85;
        this.applyBreakDamage(target, BREAK_CONFIG.breakDamage.troopBasic);
        this.gainBossRageOnHit(target);
        this.stats.totalDamage += result.damage;
        if (result.isCrit) this.stats.crits += 1;

        this.emitSfx('hit', { isCrit: result.isCrit });
        this.emitVfx(basic.vfxKey, basic.vfxType, target.x, target.y, basic.vfxColor, 0.78, {
          isCrit: result.isCrit,
        });
        if (target.hp > 0) {
          target.spritePlayer.play('hurt', { restart: true, returnTo: 'idle' });
        } else {
          this.triggerEntityDeath(target);
          this.emitFloatingText(target.x, target.y - 84, 'HẠ GỤC!', '#ff8a65', 22, { variant: 'crit' });
        }
        this.emitShake(3.8, 0.12);
        this.emitFloatingText(
          target.x,
          target.y - (target.headHeight || 150) * target.scale - 6,
          `${result.isCrit ? 'CRIT ' : ''}-${result.damage}`,
          troop.palette?.accent || '#ffe082',
          result.isCrit ? 24 : 20,
          { variant: result.isCrit ? 'crit' : 'normal' }
        );
        this.emitHudSync();
      },
      onFinish: onDone,
    });
  }

  executeTroopSkill(troop, sid, onDone) {
    const sk = troop.skill;
    this.emitTicker(`✦ ${troop.name} thi triển "${sk.name}"!`);
    this.emitFloatingText(
      troop.x,
      troop.y - (troop.headHeight || 150) * troop.scale - 26,
      sk.callout || `${sk.name}!`,
      troop.palette?.accent || '#ffe082',
      21,
      { variant: 'perfect' }
    );

    if (sk.type === 'shield_taunt') {
      const anim = troop.spritePlayer?.hasLoadedImage('prepare') ? 'prepare' : 'cast';
      let applied = false;
      const applyShieldTaunt = () => {
        if (applied || !this.isActiveSession(sid)) return;
        applied = true;
        const shieldAmt = Math.round(troop.maxHp * (sk.shieldHpPct || 0.3));
        troop.shieldHp = Math.max(troop.shieldHp || 0, shieldAmt);
        upsertStatus(troop, {
          type: 'shield',
          label: 'Khiên Thép',
          value: sk.damageReduction || 0.35,
          duration: 1,
        });
        upsertStatus(troop, {
          type: 'taunt',
          label: 'Khiêu Khích',
          value: 1,
          duration: sk.tauntTurns || 1,
        });
        this.emitSfx('skill', { vfxType: 'shield', isPerfect: true });
        this.emitVfx(sk.vfxKey, 'shield', troop.x, troop.y, sk.vfxColor, 0.9, { isPerfect: true });
        this.emitFloatingText(troop.x, troop.y - 122, `KHIÊN +${shieldAmt}`, '#ffe082', 19, { variant: 'status' });
        this.emitFloatingText(troop.x, troop.y - 146, 'KHIÊU KHÍCH!', '#fbbf24', 18, { variant: 'status' });
        this.emitHudSync();
      };
      troop.spritePlayer.play(anim, {
        restart: true,
        returnTo: 'idle',
        onHitFrame: applyShieldTaunt,
        onComplete: () => {
          applyShieldTaunt();
          onDone();
        },
      });
      return;
    }

    if (sk.type === 'team_heal_def') {
      troop.spritePlayer.play('cast', {
        restart: true,
        returnTo: 'idle',
        onHitFrame: () => {
          if (!this.isActiveSession(sid)) return;
          const allies = [this.player, ...this.getAliveTroops()];
          this.emitSfx('skill', { vfxType: 'shield', isPerfect: true });
          for (const ally of allies) {
            if (!ally || ally.hp <= 0) continue;
            const healAmt = Math.round(ally.maxHp * (sk.healPct || 0.15));
            ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
            upsertStatus(ally, {
              type: 'def_buff',
              label: '+10% Thủ',
              value: sk.defBuffPct || 0.1,
              duration: sk.defBuffTurns || 2,
            });
            this.emitVfx(sk.vfxKey, 'shield', ally.x, ally.y, '#fef08a', 0.72);
            this.emitFloatingText(
              ally.x,
              ally.y - (ally.headHeight || 150) * ally.scale - 14,
              `+${healAmt} HP`,
              EFFECT_COLORS.heal,
              19,
              { variant: 'heal' }
            );
          }
          this.emitHudSync();
        },
        onComplete: onDone,
      });
      return;
    }

    const target = this.ensureValidTarget();
    if (!target) {
      onDone();
      return;
    }

    if (sk.type === 'double_pierce') {
      const hitCount = sk.hits || 2;
      troop.spritePlayer.play('attack', {
        restart: true,
        returnTo: 'idle',
        onHitFrame: () => {
          if (!this.isActiveSession(sid)) return;
          for (let h = 0; h < hitCount; h += 1) {
            this.emitProjectile({
              fromX: troop.x + 32,
              fromY: troop.y - 84 * troop.scale - h * 10,
              toX: target.x,
              toY: target.y - 78 * target.scale + h * 8,
              color: sk.vfxColor,
              secondaryColor: '#ffffff',
              element: 'ice',
              duration: 0.16 + h * 0.08,
            });
            if (target.hp <= 0) continue;
            const hitSkill = {
              multiplier: sk.multiplierPerHit || 0.95,
              armorPen: sk.armorPen || 0.25,
            };
            const res = this.calculateDamage(troop, target, hitSkill, { grade: 'NONE', multiplier: 1.0 });
            target.hp = Math.max(0, target.hp - res.damage);
            target.impactFlash = 0.9;
            this.applyBreakDamage(target, Math.round(BREAK_CONFIG.breakDamage.troopSkill / hitCount));
            this.gainBossRageOnHit(target);
            this.stats.totalDamage += res.damage;
            if (res.isCrit) this.stats.crits += 1;
            this.emitFloatingText(
              target.x + (h === 0 ? -18 : 20),
              target.y - (target.headHeight || 150) * target.scale - 6 - h * 24,
              `${res.isCrit ? 'CRIT ' : ''}-${res.damage}`,
              res.isCrit ? '#ffe066' : '#86efac',
              res.isCrit ? 26 : 21,
              { variant: res.isCrit ? 'crit' : 'normal' }
            );
          }
          this.emitSfx('skill', { vfxType: 'arrow_rain', isCrit: true });
          this.emitSfx('hit', { isCrit: true });
          this.emitVfx(sk.vfxKey, 'arrow_rain', target.x, target.y, sk.vfxColor, 0.98, { isCrit: true });
          if (target.hp > 0) {
            target.spritePlayer.play('hurt', { restart: true, returnTo: 'idle' });
          } else {
            this.triggerEntityDeath(target);
            this.emitFloatingText(target.x, target.y - 84, 'HẠ GỤC!', '#ff8a65', 22, { variant: 'crit' });
          }
          this.emitShake(6, 0.16);
          this.emitHudSync();
        },
        onComplete: onDone,
      });
      return;
    }

    // five_elements_mage: elemental_orbs
    const elements = sk.elements || ['fire', 'ice', 'lightning'];
    const chosenElement = elements[Math.floor(Math.random() * elements.length)];
    const elMeta = ELEMENT_META[chosenElement] || ELEMENT_META.fire;
    troop.spritePlayer.play('cast', {
      restart: true,
      returnTo: 'idle',
      onHitFrame: () => {
        if (!this.isActiveSession(sid)) return;
        const orbCount = sk.orbCount || 5;
        for (let i = 0; i < orbCount; i += 1) {
          const orbEl = elements[i % elements.length];
          const orbMeta = ELEMENT_META[orbEl] || elMeta;
          this.emitProjectile({
            fromX: troop.x + 26,
            fromY: troop.y - 78 * troop.scale + (i - 2) * 14,
            toX: target.x + (i - 2) * 8,
            toY: target.y - 76 * target.scale,
            color: orbMeta.color,
            secondaryColor: '#ffffff',
            element: orbEl,
            duration: 0.18 + i * 0.04,
          });
        }
        if (target.hp <= 0) return;
        const res = this.calculateDamage(troop, target, { multiplier: sk.multiplier || 1.55 }, {
          grade: 'NONE',
          multiplier: 1.0,
        });
        target.hp = Math.max(0, target.hp - res.damage);
        target.impactFlash = 0.95;
        this.applyBreakDamage(target, BREAK_CONFIG.breakDamage.troopSkill);
        this.gainBossRageOnHit(target);
        this.stats.totalDamage += res.damage;
        if (res.isCrit) this.stats.crits += 1;

        this.emitSfx('skill', { vfxType: sk.vfxType, isCrit: res.isCrit });
        this.emitSfx('hit', { isCrit: res.isCrit });
        this.emitVfx(sk.vfxKey, elMeta.vfxType || 'fire_burst', target.x, target.y, elMeta.color, 1.0, {
          isCrit: res.isCrit,
        });
        this.emitFloatingText(
          target.x,
          target.y - (target.headHeight || 150) * target.scale - 6,
          `${elMeta.label.toUpperCase()} -${res.damage}`,
          elMeta.accentColor || elMeta.color,
          res.isCrit ? 26 : 22,
          { variant: res.isCrit ? 'crit' : 'normal' }
        );

        if (target.hp > 0) {
          target.spritePlayer.play('hurt', { restart: true, returnTo: 'idle' });
        } else {
          this.triggerEntityDeath(target);
          this.emitFloatingText(target.x, target.y - 84, 'HẠ GỤC!', '#ff8a65', 22, { variant: 'crit' });
        }
        this.emitShake(6.5, 0.18);
        this.emitHudSync();
      },
      onComplete: onDone,
    });
  }

  pickEnemyTarget() {
    const aliveTroops = this.getAliveTroops();
    const taunter = aliveTroops.find((t) => getStatus(t, 'taunt'));
    if (taunter) return taunter;

    const candidates = [{ unit: this.player, weight: 48 }];
    for (const t of aliveTroops) {
      candidates.push({ unit: t, weight: t.slotIndex === 0 ? 38 : 14 });
    }
    const totalW = candidates.reduce((sum, c) => sum + c.weight, 0);
    let roll = Math.random() * totalW;
    for (const c of candidates) {
      roll -= c.weight;
      if (roll <= 0) return c.unit;
    }
    return this.player;
  }

  applyDamageToAlly(target, rawDamage, { skipRageGain = false } = {}) {
    let remaining = Math.max(1, Math.round(rawDamage));
    let absorbed = 0;

    if (target.shieldHp && target.shieldHp > 0) {
      absorbed = Math.min(target.shieldHp, remaining);
      target.shieldHp -= absorbed;
      remaining -= absorbed;
      if (target.shieldHp <= 0) {
        target.shieldHp = 0;
      }
      this.emitFloatingText(
        target.x,
        target.y - (target.headHeight || 150) * target.scale - 32,
        `HẤP THỤ -${absorbed}`,
        '#ffe082',
        18,
        { variant: 'status' }
      );
    }

    target.hp = Math.max(0, target.hp - remaining);
    target.impactFlash = 1.0;

    if (target.kind === 'player') {
      if (!skipRageGain) {
        target.rage = clamp(
          target.rage + COMBAT_CONSTANTS.rageOnHitTaken,
          0,
          target.maxRage
        );
      }
      if (target.hp > 0) {
        target.spritePlayer.play('hurt', { restart: true, returnTo: 'idle' });
      } else {
        this.triggerEntityDeath(target);
      }
    } else if (target.kind === 'troop') {
      if (target.hp > 0) {
        target.spritePlayer.play('hurt', { restart: true, returnTo: 'idle' });
      } else {
        target.isDefeated = true;
        target.shieldHp = 0;
        target.statuses = [];
        target.spritePlayer.play('hurt', {
          restart: true,
          returnTo: null,
          holdLastFrame: true,
        });
        this.emitFloatingText(target.x, target.y - 102, 'NGẤT!', '#fca5a5', 22, {
          variant: 'crit',
        });
      }
    }

    return { hpDamage: remaining, absorbed };
  }

  runEnemyTurn(sid) {
    if (!this.isActiveSession(sid)) return;
    if (this.getAliveEnemies().length === 0 || this.player.hp <= 0) {
      this.checkResult(sid);
      return;
    }

    this.fsm.transition(BATTLE_STATES.ENEMY_TURN);
    const queue = this.getAliveEnemies();
    this.processEnemyQueue(queue, 0, sid);
  }

  processEnemyQueue(queue, index, sid) {
    if (!this.isActiveSession(sid)) return;
    if (this.player.hp <= 0 || this.getAliveEnemies().length === 0 || index >= queue.length) {
      this.schedule(() => this.checkResult(sid), 260, sid);
      return;
    }

    const enemy = queue[index];
    if (!enemy || enemy.hp <= 0) {
      this.processEnemyQueue(queue, index + 1, sid);
      return;
    }

    // DoT damage at enemy's turn start
    const dotLogs = this.processDotEffects(enemy);
    this.emitHudSync();
    if (enemy.hp <= 0) {
      this.triggerEntityDeath(enemy);
      this.emitFloatingText(enemy.x, enemy.y - 84, 'HẠ GỤC!', '#ff8a65', 22);
      if (dotLogs.length > 0) this.emitTicker(`${dotLogs.join(' • ')} — đã gục!`);
      this.schedule(() => this.processEnemyQueue(queue, index + 1, sid), 480, sid);
      return;
    }

    // Check BROKEN (Break Bar shattered -> stunned 1 turn, then refills)
    if (enemy.isBroken) {
      const isCharging = Boolean(enemy.isBoss && enemy.chargingSkill);
      this.emitFloatingText(
        enemy.x,
        enemy.y - (enemy.headHeight || 150) * enemy.scale - 14,
        isCharging ? 'VỠ GIÁP — HOÃN TUYỆT KỸ!' : 'VỠ GIÁP — CHOÁNG!',
        '#fde047',
        isCharging ? 22 : 24,
        { variant: 'reaction' }
      );
      this.emitTicker(`${enemy.name} đang VỠ GIÁP, mất lượt tấn công!`);
      enemy.brokenTurnsRemaining = Math.max(0, (enemy.brokenTurnsRemaining || 1) - 1);
      if (enemy.brokenTurnsRemaining <= 0) {
        enemy.isBroken = false;
        enemy.breakPoints = enemy.maxBreak;
        if (Array.isArray(enemy.statuses)) {
          enemy.statuses = enemy.statuses.filter((s) => s.type !== 'broken');
        }
        this.emitFloatingText(
          enemy.x,
          enemy.y - (enemy.headHeight || 150) * enemy.scale - 44,
          'HỒI GIÁP!',
          '#e2e8f0',
          18,
          { variant: 'status' }
        );
      }
      tickDownStatuses(enemy, ['stun', 'armor_break', 'superconduct', 'slow', 'atk_down']);
      this.emitHudSync();
      this.schedule(() => this.processEnemyQueue(queue, index + 1, sid), 620, sid);
      return;
    }

    // Check freeze
    const freezeStatus = getStatus(enemy, 'freeze');
    if (freezeStatus) {
      tickDownStatuses(enemy, ['freeze', 'stun', 'armor_break', 'superconduct', 'slow', 'atk_down']);
      const isCharging = Boolean(enemy.isBoss && enemy.chargingSkill);
      this.emitFloatingText(
        enemy.x,
        enemy.y - (enemy.headHeight || 150) * enemy.scale - 12,
        isCharging ? 'ĐÓNG BĂNG — HOÃN TUYỆT KỸ!' : 'BỊ ĐÓNG BĂNG!',
        '#78eaff',
        isCharging ? 21 : 24,
        { variant: 'reaction' }
      );
      this.emitTicker(
        isCharging
          ? `${enemy.name} bị Đóng Băng, tạm hoãn "${enemy.chargingSkill.name}"!`
          : `${enemy.name} bị Đóng Băng, mất lượt đánh!`
      );
      this.emitHudSync();
      this.schedule(() => this.processEnemyQueue(queue, index + 1, sid), 560, sid);
      return;
    }

    // Check stun
    const stunStatus = getStatus(enemy, 'stun');
    if (stunStatus) {
      tickDownStatuses(enemy, ['stun', 'armor_break', 'superconduct', 'slow', 'atk_down']);
      const isCharging = Boolean(enemy.isBoss && enemy.chargingSkill);
      this.emitFloatingText(
        enemy.x,
        enemy.y - (enemy.headHeight || 150) * enemy.scale - 6,
        isCharging ? 'CHOÁNG — HOÃN TUYỆT KỸ!' : 'BỊ CHOÁNG!',
        '#ffeb3b',
        isCharging ? 20 : 22
      );
      this.emitTicker(
        isCharging
          ? `${enemy.name} bị Choáng, tạm hoãn "${enemy.chargingSkill.name}"!`
          : `${enemy.name} bị Choáng, bỏ lượt!`
      );
      this.emitHudSync();
      this.schedule(() => this.processEnemyQueue(queue, index + 1, sid), 560, sid);
      return;
    }

    // Boss 1-turn charge telegraph: unleash special skill on the following turn
    if (enemy.isBoss && enemy.chargingSkill) {
      const special = enemy.chargingSkill;
      enemy.chargingSkill = null;
      enemy.rage = 0;
      this.emitTicker(`🔥 ${enemy.name} tung Tuyệt Kỹ "${special.name}"!`);
      this.emitFlash(special.vfxColor || '#ff2e5b', 0.34, 0.32);
      this.emitFloatingText(
        enemy.x,
        enemy.y - (enemy.headHeight || 190) * enemy.scale - 38,
        `${special.name.toUpperCase()}!`,
        '#ff5277',
        26,
        { variant: 'reaction' }
      );
      this.emitHudSync();

      const specialTarget = this.pickEnemyTarget();
      this.executeEnemyStrikeWithDefenseQte({
        enemy,
        targetAlly: specialTarget,
        skill: special,
        isBossSpecial: true,
        queue,
        index,
        sid,
      });
      return;
    }

    // Boss reaches max rage -> enter 1-turn charge warning instead of attacking immediately
    if (enemy.isBoss && (enemy.rage || 0) >= (enemy.maxRage || COMBAT_CONSTANTS.maxRage)) {
      const special =
        BOSS_SPECIAL_SKILLS[enemy.specialSkillId] || BOSS_SPECIAL_SKILLS.boss_cataclysm;
      enemy.chargingSkill = special;
      this.emitSfx('bossCharge');
      this.emitFlash(special.vfxColor || '#ff2e5b', 0.24, 0.28);
      this.emitShake(7, 0.2);
      this.emitVfx(
        special.vfxKey,
        special.vfxType,
        enemy.x,
        enemy.y - 24,
        special.vfxColor || '#ff2e5b',
        1.18,
        { isUltimate: true }
      );
      this.emitFloatingText(
        enemy.x,
        enemy.y - (enemy.headHeight || 190) * enemy.scale - 38,
        '⚠ TỤ LỰC!',
        '#ffea00',
        26,
        { variant: 'reaction' }
      );
      this.emitTicker(`⚠ CẢNH BÁO BOSS: ${special.warningText}`);
      tickDownStatuses(enemy, ['armor_break', 'superconduct', 'slow', 'atk_down']);
      this.emitHudSync();
      this.schedule(() => this.processEnemyQueue(queue, index + 1, sid), 720, sid);
      return;
    }

    const enemySkill = this.pickEnemySkill(enemy.archetype);
    const targetAlly = this.pickEnemyTarget();
    const isTaunted = targetAlly.kind === 'troop' && Boolean(getStatus(targetAlly, 'taunt'));
    this.emitTicker(
      isTaunted
        ? `${enemy.name} bị khiêu khích, lao vào đánh ${targetAlly.name}!`
        : `${enemy.name} dùng "${enemySkill.name}" lên ${targetAlly.name}!`
    );

    this.executeEnemyStrikeWithDefenseQte({
      enemy,
      targetAlly,
      skill: enemySkill,
      isBossSpecial: false,
      queue,
      index,
      sid,
    });
  }

  executeEnemyStrikeWithDefenseQte({
    enemy,
    targetAlly,
    skill,
    isBossSpecial,
    queue,
    index,
    sid,
  }) {
    const launchStrike = (parryResult) => {
      if (!this.isActiveSession(sid)) return;
      const enemyAnimState = getSkillAnimState(skill);
      let counterKilledEnemy = false;
      let counterHurtEnemy = false;

      if (isBossSpecial) {
        this.emitGroundDecal({
          x: enemy.x,
          y: enemy.y,
          vfxType: skill.vfxType,
          color: skill.vfxColor || '#ff2e5b',
          scale: 1.32,
          isUltimate: true,
          style: 'magic_circle',
          duration: 0.72,
        });
      } else {
        if (!this.isMeleeAttack(enemy, skill)) {
          this.emitProjectile({
            fromX: enemy.x - 36,
            fromY: enemy.y - 110,
            toX: targetAlly.x,
            toY: targetAlly.y - 84,
            color: skill.vfxColor || '#ff7b3b',
            secondaryColor: '#fff4d1',
            element: enemy.element || 'fire',
            duration: 0.26,
          });
        }
        this.emitGroundDecal({
          x: enemy.x,
          y: enemy.y,
          vfxType: skill.vfxType,
          color: skill.vfxColor,
          scale: enemy.isBoss ? 1.15 : 0.85,
          style: enemyAnimState === 'cast' ? 'magic_circle' : null,
          duration: 0.56,
        });
      }

      this.executeEntityAttack({
        attacker: enemy,
        target: targetAlly,
        animState: enemyAnimState,
        skill,
        sid,
        onHitFrame: () => {
          if (!this.isActiveSession(sid)) return;
          const isParryPerfect =
            targetAlly.kind === 'player' && parryResult?.grade === 'PERFECT';
          const isParryGood =
            targetAlly.kind === 'player' && parryResult?.grade === 'GOOD';

          // Normal evasion check only when not actively parrying/guarding
          if (targetAlly.kind === 'player' && !isParryPerfect && !isParryGood) {
            const evBuff = getStatus(this.player, 'evasion_buff');
            const dodgeChance = Math.min(
              0.65,
              (this.player.evasion || 0) + (evBuff ? evBuff.value : 0)
            );
            if (!isBossSpecial && Math.random() < dodgeChance) {
              this.emitFloatingText(
                this.player.x,
                this.player.y - 168,
                'NÉ TRÁNH!',
                '#67e8f9',
                24,
                { variant: 'good' }
              );
              this.emitTicker(`${this.player.name} nhanh nhẹn né tránh "${skill.name}"!`);
              if (enemy.isBoss && enemy.hp > 0 && !isBossSpecial) {
                enemy.rage = clamp(
                  (enemy.rage || 0) + (enemy.ragePerTurn || 35),
                  0,
                  enemy.maxRage || COMBAT_CONSTANTS.maxRage
                );
              }
              this.emitHudSync();
              return;
            }
          }

          const result = this.calculateDamage(enemy, targetAlly, skill, {
            grade: 'NONE',
            multiplier: 1.0,
          });

          if (isParryPerfect) {
            const pCfg = DEFENSE_QTE_CONFIG.grades.PERFECT;
            const reducedDmg = Math.max(1, Math.round(result.damage * pCfg.damageMultiplier));
            const dmgInfo = this.applyDamageToAlly(targetAlly, reducedDmg, {
              skipRageGain: true,
            });
            this.player.rage = clamp(
              this.player.rage + pCfg.rageGain,
              0,
              this.player.maxRage
            );
            this.emitSfx('parryPerfect');
            this.emitVfx('holy_shield', 'shield', this.player.x, this.player.y, '#ffe066', 1.15, {
              isPerfect: true,
            });
            this.emitHitstop(pCfg.hitstopMs);
            this.emitShake(pCfg.shakeMagnitude, 0.22);
            this.emitFloatingText(
              this.player.x,
              this.player.y - 196,
              `PARRY! +${pCfg.rageGain} NỘ`,
              '#ffe066',
              28,
              { variant: 'perfect' }
            );
            if (dmgInfo.hpDamage > 0) {
              this.emitFloatingText(
                this.player.x,
                this.player.y - 154,
                `-${dmgInfo.hpDamage}`,
                '#fde68a',
                20
              );
            }

            // Immediate Counter-Attack (60% ATK) + high Break damage
            if (enemy.hp > 0 && this.player.hp > 0) {
              const counterRes = this.calculateDamage(
                this.player,
                enemy,
                { multiplier: pCfg.counterMultiplier },
                { grade: 'NONE', multiplier: 1.0 }
              );
              enemy.hp = Math.max(0, enemy.hp - counterRes.damage);
              enemy.impactFlash = 1.0;
              this.stats.totalDamage += counterRes.damage;
              if (counterRes.isCrit) this.stats.crits += 1;
              this.applyBreakDamage(enemy, pCfg.counterBreakDamage);
              this.gainBossRageOnHit(enemy);
              this.emitVfx('slash_fire', 'slash', enemy.x, enemy.y, '#ffe066', 1.12, {
                isPerfect: true,
              });
              this.emitFloatingText(
                enemy.x,
                enemy.y - (enemy.headHeight || 168) * enemy.scale - 22,
                `PHẢN ĐÒN! -${counterRes.damage}`,
                '#ffe066',
                26,
                { variant: 'crit' }
              );
              if (enemy.hp <= 0) {
                counterKilledEnemy = true;
                this.emitFloatingText(enemy.x, enemy.y - 84, 'HẠ GỤC!', '#ff8a65', 22, {
                  variant: 'crit',
                });
              } else {
                counterHurtEnemy = true;
              }
              this.emitTicker(
                `⚡ PARRY HOÀN HẢO! Giảm 80% ST, +15 Nộ & Phản Đòn ${counterRes.damage} ST!`
              );
            }
          } else if (isParryGood) {
            const gCfg = DEFENSE_QTE_CONFIG.grades.GOOD;
            const reducedDmg = Math.max(1, Math.round(result.damage * gCfg.damageMultiplier));
            const dmgInfo = this.applyDamageToAlly(targetAlly, reducedDmg, {
              skipRageGain: true,
            });
            this.player.rage = clamp(
              this.player.rage + gCfg.rageGain,
              0,
              this.player.maxRage
            );
            this.emitSfx('parryGood');
            this.emitVfx('holy_shield', 'shield', this.player.x, this.player.y, '#69f0ae', 0.92);
            this.emitHitstop(gCfg.hitstopMs);
            this.emitShake(gCfg.shakeMagnitude, 0.14);
            this.emitFloatingText(
              this.player.x,
              this.player.y - 188,
              `CHẮN ĐÒN! +${gCfg.rageGain} NỘ`,
              '#69f0ae',
              23,
              { variant: 'good' }
            );
            if (dmgInfo.hpDamage > 0) {
              this.emitFloatingText(
                this.player.x,
                this.player.y - 152,
                `-${dmgInfo.hpDamage}`,
                '#a7f3d0',
                20
              );
            }
            this.emitTicker(`🛡 Chắn đòn tốt! Giảm 40% sát thương & hồi +5 Nộ.`);
          } else {
            const dmgInfo = this.applyDamageToAlly(targetAlly, result.damage);
            this.emitSfx('skill', {
              vfxType: skill.vfxType,
              isCrit: isBossSpecial || result.isCrit,
              isUltimate: isBossSpecial,
            });
            this.emitSfx('hit', { isCrit: isBossSpecial || result.isCrit });
            this.emitVfx(
              skill.vfxKey,
              skill.vfxType,
              targetAlly.x,
              targetAlly.y,
              skill.vfxColor || '#ff2e5b',
              isBossSpecial ? 1.35 : 0.95,
              { isCrit: isBossSpecial || result.isCrit, isUltimate: isBossSpecial, flipX: true }
            );
            this.emitHitstop(
              isBossSpecial || result.isCrit ? COMBAT_CONSTANTS.hitFrameHitstopMs : 60
            );
            this.emitShake(isBossSpecial ? 13 : result.isCrit ? 7.5 : 4.5, isBossSpecial ? 0.3 : 0.16);
            this.emitFloatingText(
              targetAlly.x,
              targetAlly.y - (targetAlly.headHeight || 150) * targetAlly.scale - 4,
              dmgInfo.hpDamage > 0
                ? isBossSpecial
                  ? `-${dmgInfo.hpDamage}!`
                  : `-${dmgInfo.hpDamage}`
                : 'CHẶN ĐÒN!',
              isBossSpecial ? '#ff4f70' : '#ff6b6b',
              isBossSpecial ? 32 : result.isCrit ? 28 : 23,
              { variant: isBossSpecial || result.isCrit ? 'crit' : 'normal' }
            );

            if (targetAlly.hp > 0 && skill.effect && Math.random() < skill.effect.chance) {
              upsertStatus(targetAlly, skill.effect);
              this.emitFloatingText(
                targetAlly.x,
                targetAlly.y - (targetAlly.headHeight || 150) * targetAlly.scale - 32,
                skill.effect.label.toUpperCase(),
                EFFECT_COLORS[skill.effect.type] || '#ff9e80',
                18
              );
            }
          }

          if (enemy.isBoss && enemy.hp > 0 && !isBossSpecial) {
            enemy.rage = clamp(
              (enemy.rage || 0) + (enemy.ragePerTurn || 35),
              0,
              enemy.maxRage || COMBAT_CONSTANTS.maxRage
            );
          }

          this.emitHudSync();
        },
        onFinish: () => {
          if (!this.isActiveSession(sid)) return;
          if (counterKilledEnemy || enemy.hp <= 0) {
            this.triggerEntityDeath(enemy);
          } else if (counterHurtEnemy && enemy.spritePlayer) {
            enemy.spritePlayer.play('hurt', { restart: true, returnTo: 'idle' });
          }
          tickDownStatuses(enemy, ['armor_break', 'superconduct', 'slow', 'atk_down']);
          this.emitHudSync();
          this.schedule(
            () => this.processEnemyQueue(queue, index + 1, sid),
            isBossSpecial ? 300 : 260,
            sid
          );
        },
      });
    };

    if (
      targetAlly.kind === 'player' &&
      this.player.hp > 0 &&
      !this.isDefenseQteAutoSkip() &&
      typeof this.onDefenseQteRequest === 'function'
    ) {
      this.onDefenseQteRequest(
        {
          enemy,
          enemyName: enemy.name,
          skillName: skill.name,
          isBoss: Boolean(enemy.isBoss || isBossSpecial),
          heroX: this.player.x,
          heroY: this.player.y,
        },
        (parryResult) => launchStrike(parryResult)
      );
      return;
    }

    launchStrike(null);
  }

  checkResult(sid) {
    if (!this.isActiveSession(sid)) return;
    if (!this.fsm.is(BATTLE_STATES.CHECK_RESULT)) {
      this.fsm.transition(BATTLE_STATES.CHECK_RESULT);
    }

    const aliveEnemies = this.getAliveEnemies();
    if (aliveEnemies.length === 0) {
      this.fsm.transition(BATTLE_STATES.BATTLE_END, { outcome: 'VICTORY' });
      this.emitSfx('victory');
      this.emitTicker(`Chiến thắng ${this.stageData.name}!`);
      this.emitHudSync();
      if (this.callbacks.onBattleEnd) {
        this.callbacks.onBattleEnd({
          outcome: 'VICTORY',
          stage: this.stageData,
          stats: { ...this.stats },
        });
      }
      return;
    }

    if (this.player.hp <= 0) {
      this.fsm.transition(BATTLE_STATES.BATTLE_END, { outcome: 'DEFEAT' });
      this.emitSfx('defeat');
      this.emitTicker(`Bạn đã thất bại ở ${this.stageData.name}. Hãy thử lại hoặc đổi Class!`);
      this.emitHudSync();
      if (this.callbacks.onBattleEnd) {
        this.callbacks.onBattleEnd({
          outcome: 'DEFEAT',
          stage: this.stageData,
          stats: { ...this.stats },
        });
      }
      return;
    }

    this.ensureValidTarget();
    this.schedule(() => this.beginTurn(sid), 200, sid);
  }

  applySelfEffects(effects, qteResult) {
    if (!Array.isArray(effects)) return;
    const isPerfect = Boolean(qteResult && qteResult.grade === 'PERFECT');
    for (const eff of effects) {
      if (eff.type === 'heal') {
        const healScale = qteResult && qteResult.multiplier ? qteResult.multiplier : 1.0;
        const healAmount = Math.round(this.player.maxHp * eff.value * healScale);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmount);
        this.emitFloatingText(
          this.player.x,
          this.player.y - 160,
          `+${healAmount} HP`,
          EFFECT_COLORS.heal,
          24,
          { variant: 'heal' }
        );
      } else {
        const buffEff = isPerfect ? { ...eff, duration: eff.duration + 1 } : eff;
        upsertStatus(this.player, buffEff);
        this.emitFloatingText(
          this.player.x,
          this.player.y - 188,
          `${buffEff.label.toUpperCase()} (${buffEff.duration}L)`,
          EFFECT_COLORS[buffEff.type] || '#ffe082',
          20,
          { variant: 'status' }
        );
      }
    }
  }

  applyTargetEffects(enemy, effects, qteResult, skipStatusType = null) {
    const isPerfect = qteResult && qteResult.grade === 'PERFECT';
    let offset = 28;
    for (const eff of effects) {
      const guaranteed = Boolean(eff.bonusOnQtePerfect && isPerfect);
      if (guaranteed || Math.random() < eff.chance) {
        upsertStatus(enemy, eff);
        if (eff.type !== skipStatusType) {
          this.emitFloatingText(
            enemy.x,
            enemy.y - (enemy.headHeight || 150) * enemy.scale - offset,
            `${eff.label.toUpperCase()}!`,
            EFFECT_COLORS[eff.type] || '#ffe082',
            18
          );
          offset += 24;
        }
      }
    }
  }

  calculateDamage(attacker, defender, skill, qteResult) {
    let atk = attacker.atk || 60;
    const atkBuff = getStatus(attacker, 'atk_buff');
    if (atkBuff) atk *= 1 + atkBuff.value;
    const atkDown = getStatus(attacker, 'atk_down');
    if (atkDown) atk *= Math.max(0.4, 1 - atkDown.value);
    const slowDebuff = getStatus(attacker, 'slow');
    if (slowDebuff) atk *= Math.max(0.55, 1 - slowDebuff.value);

    const rawDef = defender.def || 0;
    const defBuff = getStatus(defender, 'def_buff');
    const boostedDef = rawDef * (1 + (defBuff ? defBuff.value : 0));
    const armorBreak = getStatus(defender, 'armor_break');
    const superconduct = getStatus(defender, 'superconduct');
    const armorPen = skill && skill.armorPen ? skill.armorPen : 0;
    const defReduction = Math.min(
      0.85,
      (armorBreak ? armorBreak.value : 0) + (superconduct ? superconduct.value : 0) + armorPen
    );
    const effectiveDef = defender.isBroken ? 0 : boostedDef * (1 - defReduction);

    const mitigation =
      COMBAT_CONSTANTS.defMitigationBase / (COMBAT_CONSTANTS.defMitigationBase + effectiveDef);
    const variance =
      COMBAT_CONSTANTS.varianceMin +
      Math.random() * (COMBAT_CONSTANTS.varianceMax - COMBAT_CONSTANTS.varianceMin);
    const qteMult = qteResult && qteResult.multiplier ? qteResult.multiplier : 1.0;
    const skillUpgradeMult = attacker.skillDamageMultiplier || 1.0;

    let dmg = atk * (skill.multiplier || 1.0) * skillUpgradeMult * mitigation * qteMult * variance;

    const critBuff = getStatus(attacker, 'crit_buff');
    const critRate =
      (attacker.critRate || 0.1) + (skill.bonusCritRate || 0) + (critBuff ? critBuff.value : 0);
    const isCrit = Math.random() < critRate;
    if (isCrit) {
      dmg *= attacker.critDamage || 1.6;
    }

    if (defender.isBroken) {
      dmg *= BREAK_CONFIG.brokenDamageMultiplier;
    } else {
      const shield = getStatus(defender, 'shield');
      if (shield) {
        dmg *= 1 - shield.value;
      }
    }

    return {
      damage: Math.max(COMBAT_CONSTANTS.minDamage, Math.round(dmg)),
      isCrit,
    };
  }

  gainBossRageOnHit(enemy) {
    if (!enemy || !enemy.isBoss || enemy.hp <= 0 || enemy.chargingSkill) return;
    enemy.rage = clamp(
      (enemy.rage || 0) + (enemy.rageOnHit || 12),
      0,
      enemy.maxRage || COMBAT_CONSTANTS.maxRage
    );
  }

  pickEnemySkill(archetype) {
    const list = ENEMY_SKILLS[archetype] || ENEMY_SKILLS.goblin_raider;
    const roll = Math.random();
    let acc = 0;
    for (const sk of list) {
      acc += sk.chance;
      if (roll <= acc) return sk;
    }
    return list[0];
  }

  getAliveEnemies() {
    return this.enemies.filter((e) => e.hp > 0);
  }

  ensureValidTarget() {
    const current = this.getSelectedEnemy();
    if (current && current.hp > 0) return current;
    const next = this.getAliveEnemies()[0] || null;
    this.setSelectedEnemy(next ? next.id : null);
    return next;
  }

  emitHudSync() {
    if (this.callbacks.onHudSync) this.callbacks.onHudSync();
  }

  emitTicker(text) {
    if (this.callbacks.onTicker) this.callbacks.onTicker(text);
  }

  triggerEntityDeath(entity) {
    if (!entity || entity.isDying) return;
    entity.isDying = true;
    entity.deathAnimDone = false;
    entity.deathFade = 1;
    if (entity.spritePlayer) {
      entity.spritePlayer.play('death', {
        restart: true,
        returnTo: null,
        holdLastFrame: true,
        onComplete: () => {
          entity.deathAnimDone = true;
        },
      });
    } else {
      entity.deathAnimDone = true;
    }
  }

  emitVfx(vfxKey, vfxType, x, y, color, scale, meta = {}) {
    if (this.callbacks.onVfx) this.callbacks.onVfx(vfxKey, vfxType, x, y, color, scale, meta);
  }

  emitGroundDecal(payload) {
    if (this.callbacks.onGroundDecal) this.callbacks.onGroundDecal(payload);
  }

  emitFloatingText(x, y, text, color, fontSize, options = {}) {
    if (this.callbacks.onFloatingText) {
      this.callbacks.onFloatingText(x, y, text, color, fontSize, options);
    }
  }

  emitShake(magnitude, duration) {
    if (this.callbacks.onShake) this.callbacks.onShake(magnitude, duration);
  }

  emitHitstop(ms) {
    if (this.callbacks.onHitstop) this.callbacks.onHitstop(ms);
  }

  emitSfx(eventName, payload = {}) {
    if (this.callbacks.onSfx) this.callbacks.onSfx(eventName, payload);
  }

  emitDashDust(x, y, dir = 1) {
    if (this.callbacks.onDashDust) {
      this.callbacks.onDashDust(x, y, dir);
    }
  }

  emitProjectile(payload) {
    if (this.callbacks.onProjectile) this.callbacks.onProjectile(payload);
  }

  emitFlash(color, alpha = 0.28, duration = 0.26) {
    if (this.callbacks.onFlash) this.callbacks.onFlash(color, alpha, duration);
  }
}
