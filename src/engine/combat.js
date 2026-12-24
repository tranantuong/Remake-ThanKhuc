import {
  ELEMENT_MARK_CONFIG,
  ELEMENT_META,
  resolveElementalReaction,
} from '../data/companions.js';
import {
  BOSS_SPECIAL_SKILLS,
  COMBAT_CONSTANTS,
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
      reactions: 0,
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
      this.companion.x = this.player.homeX + (this.companion.followOffsetX ?? -112);
      this.companion.y = this.player.homeY + (this.companion.followOffsetY ?? -18);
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
    this.player.isDying = false;
    this.player.deathAnimDone = false;
    this.player.deathFade = 1;
    this.player.impactFlash = 0;
    if (typeof this.player.homeX !== 'number') this.player.homeX = this.player.x;
    if (typeof this.player.homeY !== 'number') this.player.homeY = this.player.y;
    this.resetEntityPosition(this.player);
    this.companion.statuses = [];
    this.companion.impactFlash = 0;
    this.companion.x = this.player.homeX + (this.companion.followOffsetX ?? -112);
    this.companion.y = this.player.homeY + (this.companion.followOffsetY ?? -18);
    for (const enemy of this.enemies) {
      enemy.statuses = [];
      enemy.elementMark = null;
      enemy.chargingSkill = null;
      enemy.isDying = false;
      enemy.deathAnimDone = false;
      enemy.deathFade = 1;
      enemy.impactFlash = 0;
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
      reactions: 0,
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

    // Resolve DoTs on player at start of player turn
    const dotLogs = this.processDotEffects(this.player);
    tickDownStatuses(this.player, ['shield', 'crit_buff', 'evasion_buff', 'armor_break', 'def_buff']);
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

  tickDownElementMark(enemy) {
    if (!enemy || !enemy.elementMark) return;
    enemy.elementMark.duration -= 1;
    if (enemy.elementMark.duration <= 0) {
      enemy.elementMark = null;
    }
  }

  applyElementalHit(enemy, incomingElement, { isUltimate = false } = {}) {
    if (!incomingElement || !ELEMENT_META[incomingElement] || !enemy || enemy.hp <= 0) {
      return null;
    }
    const meta = ELEMENT_META[incomingElement];

    if (enemy.elementMark && enemy.elementMark.duration > 0) {
      const reaction = resolveElementalReaction(enemy.elementMark.element, incomingElement);
      if (reaction) {
        enemy.elementMark = null;
        const sourceAtk = this.player ? this.player.atk : 100;
        const skillMult = this.player?.skillDamageMultiplier || 1.0;
        const bonusScale = isUltimate ? 1.18 : 1.0;
        const reactionDmg = Math.max(
          COMBAT_CONSTANTS.minDamage,
          Math.round(sourceAtk * reaction.bonusMultiplier * bonusScale * skillMult)
        );
        enemy.hp = Math.max(0, enemy.hp - reactionDmg);
        this.stats.totalDamage += reactionDmg;
        this.stats.reactions = (this.stats.reactions || 0) + 1;

        if (enemy.hp > 0 && reaction.statusEffect) {
          upsertStatus(enemy, reaction.statusEffect);
        }

        this.emitVfx(
          reaction.vfxKey,
          reaction.vfxType,
          enemy.x,
          enemy.y,
          reaction.color,
          isUltimate ? 1.32 : 1.2,
          { isReaction: true, isUltimate }
        );
        this.emitSfx('reaction', { reactionId: reaction.id, vfxType: reaction.vfxType });
        this.emitHitstop(40);
        this.emitShake(8.5, 0.2);

        const topY = enemy.y - (enemy.headHeight || 168) * enemy.scale;
        this.emitFloatingText(
          enemy.x,
          topY - 44,
          reaction.callout,
          reaction.color,
          30,
          { variant: 'reaction' }
        );
        this.emitFloatingText(
          enemy.x + 28,
          topY - 14,
          `-${reactionDmg}`,
          reaction.color,
          20,
          { variant: 'status' }
        );

        if (enemy.hp <= 0) {
          this.triggerEntityDeath(enemy);
          this.emitFloatingText(enemy.x, enemy.y - 84, 'HẠ GỤC!', '#ff8a65', 22, {
            variant: 'crit',
          });
        }

        return { type: 'reaction', reaction, damage: reactionDmg };
      }

      // Same non-reacting element refreshes mark duration
      enemy.elementMark.duration = ELEMENT_MARK_CONFIG.duration;
      return { type: 'refresh', element: incomingElement };
    }

    // Apply fresh elemental mark
    enemy.elementMark = {
      element: incomingElement,
      duration: ELEMENT_MARK_CONFIG.duration,
    };
    const topY = enemy.y - (enemy.headHeight || 168) * enemy.scale;
    this.emitFloatingText(
      enemy.x,
      topY - 24,
      `${meta.icon} ${meta.markLabel.toUpperCase()}`,
      meta.color,
      17,
      { variant: 'status' }
    );
    return { type: 'mark', element: incomingElement };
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
      triggeredReactions: [],
      appliedElementEnemies: new Set(),
      appliedEffectsEnemies: new Set(),
      hitCount: 0,
    };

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

          // Elemental reaction check (once per target per cast)
          let reactionStatusType = null;
          if (enemy.hp > 0 && skill.element && !castStats.appliedElementEnemies.has(enemy.id)) {
            castStats.appliedElementEnemies.add(enemy.id);
            const elRes = this.applyElementalHit(enemy, skill.element, { isUltimate });
            if (elRes && elRes.type === 'reaction') {
              castStats.totalDealt += elRes.damage;
              reactionStatusType = elRes.reaction.statusEffect?.type || null;
              if (!castStats.triggeredReactions.includes(elRes.reaction.name)) {
                castStats.triggeredReactions.push(elRes.reaction.name);
              }
            }
          }

          // Apply secondary effects once per enemy per cast
          if (
            enemy.hp > 0 &&
            Array.isArray(skill.effects) &&
            !castStats.appliedEffectsEnemies.has(enemy.id)
          ) {
            castStats.appliedEffectsEnemies.add(enemy.id);
            this.applyTargetEffects(enemy, skill.effects, qteResult, reactionStatusType);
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

        const reactionSuffix =
          castStats.triggeredReactions.length > 0
            ? ` • Phản ứng: ${castStats.triggeredReactions.join(', ')}!`
            : '';
        const hitSuffix = hits > 1 ? ` (${hitIndex + 1}/${hits} hit)` : '';
        const summary = `${skill.name}${qteTag}${hitSuffix} gây tổng ${castStats.totalDealt} sát thương${castStats.anyCrit ? ' (BẠO KÍCH!)' : ''}${isLastHit && skill.rageGain > 0 ? ` • +${skill.rageGain} Nộ` : ''}${reactionSuffix}`;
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
    const targets = this.getAliveEnemies();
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

    this.fsm.transition(BATTLE_STATES.COMPANION_ACTION, { companionSkill: true });
    comp.rage = 0;
    this.emitHudSync();
    this.emitTicker(`${comp.name} kích hoạt Tuyệt Kỹ "${ult.name}" diện rộng!`);
    this.emitFlash(comp.palette.primary, 0.28, 0.3);
    this.emitSfx('companionUltimate', { element: comp.element, vfxType: ult.vfxType });

    this.emitGroundDecal({
      x: comp.x,
      y: comp.y,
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
        const triggeredReactions = [];

        const compAttacker = {
          atk: this.player.atk,
          critRate: this.player.critRate,
          critDamage: this.player.critDamage,
          skillDamageMultiplier: this.player.skillDamageMultiplier || 1.0,
          statuses: [],
        };

        for (const enemy of targets) {
          if (enemy.hp <= 0) continue;
          const result = this.calculateDamage(compAttacker, enemy, ult, {
            grade: 'NONE',
            multiplier: 1.0,
          });
          enemy.hp = Math.max(0, enemy.hp - result.damage);
          enemy.impactFlash = 1.0;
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

          let reactionStatusType = null;
          if (enemy.hp > 0 && ult.element) {
            const elRes = this.applyElementalHit(enemy, ult.element, { isUltimate: true });
            if (elRes && elRes.type === 'reaction') {
              totalDealt += elRes.damage;
              reactionStatusType = elRes.reaction.statusEffect?.type || null;
              if (!triggeredReactions.includes(elRes.reaction.name)) {
                triggeredReactions.push(elRes.reaction.name);
              }
            }
          }

          if (enemy.hp > 0 && Array.isArray(ult.effects)) {
            this.applyTargetEffects(
              enemy,
              ult.effects,
              { grade: 'NONE', multiplier: 1.0 },
              reactionStatusType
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

        const reactionSuffix =
          triggeredReactions.length > 0 ? ` • Phản ứng: ${triggeredReactions.join(', ')}!` : '';
        this.emitTicker(
          `${comp.name} — "${ult.name}" gây tổng ${totalDealt} sát thương diện rộng${reactionSuffix}`
        );
        this.emitHudSync();
      },
      onComplete: () => {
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
    this.emitProjectile({
      fromX: comp.x + 28,
      fromY: comp.y - 108,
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

        const compAttacker = {
          atk: this.player.atk,
          critRate: this.player.critRate,
          critDamage: this.player.critDamage,
          skillDamageMultiplier: this.player.skillDamageMultiplier || 1.0,
          statuses: [],
        };

        const result = this.calculateDamage(compAttacker, target, assist, {
          grade: 'NONE',
          multiplier: 1.0,
        });
        target.hp = Math.max(0, target.hp - result.damage);
        target.impactFlash = 1.0;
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
        } else {
          this.triggerEntityDeath(target);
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

        let reactionText = '';
        if (target.hp > 0) {
          const elRes = this.applyElementalHit(target, assist.element, { isUltimate: false });
          if (elRes && elRes.type === 'reaction') {
            reactionText = ` • Phản ứng ${elRes.reaction.name}!`;
          } else if (elRes && elRes.type === 'mark') {
            reactionText = ` • Áp ${ELEMENT_META[elRes.element].markLabel}`;
          }
        } else {
          this.emitFloatingText(target.x, target.y - 84, 'HẠ GỤC!', '#ff8a65', 22, {
            variant: 'crit',
          });
        }

        let rageFullText = '';
        if (prevRage < comp.maxRage && comp.rage >= comp.maxRage) {
          this.emitFloatingText(
            comp.x,
            comp.y - 138,
            'NỘ ĐẦY! BẤM [Q]',
            comp.palette.accent,
            20,
            { variant: 'perfect' }
          );
          rageFullText = ' • Nộ Anh Linh đầy 100/100 — Bấm Q!';
        }

        this.emitTicker(
          `${comp.name} hỗ trợ -${result.damage}${reactionText}${rageFullText}`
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
          if (Math.random() < (sk.markChance || 0.4)) {
            this.applyElementalHit(target, chosenElement, { isUltimate: false });
          }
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

  applyDamageToAlly(target, rawDamage) {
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
      target.rage = clamp(
        target.rage + COMBAT_CONSTANTS.rageOnHitTaken,
        0,
        target.maxRage
      );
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

    // Check freeze first (elemental reaction)
    const freezeStatus = getStatus(enemy, 'freeze');
    if (freezeStatus) {
      tickDownStatuses(enemy, ['freeze', 'stun', 'armor_break', 'superconduct']);
      this.tickDownElementMark(enemy);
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
      tickDownStatuses(enemy, ['stun', 'armor_break', 'superconduct']);
      this.tickDownElementMark(enemy);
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

      this.emitGroundDecal({
        x: enemy.x,
        y: enemy.y,
        vfxType: special.vfxType,
        color: special.vfxColor || '#ff2e5b',
        scale: 1.32,
        isUltimate: true,
        style: 'magic_circle',
        duration: 0.72,
      });

      const specialTarget = this.pickEnemyTarget();
      this.executeEntityAttack({
        attacker: enemy,
        target: specialTarget,
        animState: getSkillAnimState(special),
        skill: special,
        sid,
        onHitFrame: () => {
          if (!this.isActiveSession(sid)) return;
          const result = this.calculateDamage(enemy, specialTarget, special, {
            grade: 'NONE',
            multiplier: 1.0,
          });
          const dmgInfo = this.applyDamageToAlly(specialTarget, result.damage);

          this.emitSfx('skill', { vfxType: special.vfxType, isCrit: true, isUltimate: true });
          this.emitSfx('hit', { isCrit: true });
          this.emitVfx(
            special.vfxKey,
            special.vfxType,
            specialTarget.x,
            specialTarget.y,
            special.vfxColor || '#ff2e5b',
            1.35,
            { isCrit: true, isUltimate: true, flipX: true }
          );
          this.emitHitstop(COMBAT_CONSTANTS.hitFrameHitstopMs);
          this.emitShake(13, 0.3);
          this.emitFloatingText(
            specialTarget.x,
            specialTarget.y - 152,
            dmgInfo.hpDamage > 0 ? `-${dmgInfo.hpDamage}!` : 'ĐỠ ĐÒN!',
            '#ff4f70',
            32,
            { variant: 'crit' }
          );

          if (specialTarget.hp > 0 && special.effect && Math.random() < special.effect.chance) {
            upsertStatus(specialTarget, special.effect);
            this.emitFloatingText(
              specialTarget.x,
              specialTarget.y - 188,
              special.effect.label.toUpperCase(),
              EFFECT_COLORS[special.effect.type] || '#ff9e80',
              19
            );
          }
          this.emitHudSync();
        },
        onFinish: () => {
          if (!this.isActiveSession(sid)) return;
          tickDownStatuses(enemy, ['armor_break', 'superconduct']);
          this.tickDownElementMark(enemy);
          this.emitHudSync();
          this.schedule(() => this.processEnemyQueue(queue, index + 1, sid), 300, sid);
        },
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
      tickDownStatuses(enemy, ['armor_break', 'superconduct']);
      this.tickDownElementMark(enemy);
      this.emitHudSync();
      this.schedule(() => this.processEnemyQueue(queue, index + 1, sid), 720, sid);
      return;
    }

    const enemySkill = this.pickEnemySkill(enemy.archetype);
    const enemyAnimState = getSkillAnimState(enemySkill);
    const targetAlly = this.pickEnemyTarget();
    const isTaunted = targetAlly.kind === 'troop' && Boolean(getStatus(targetAlly, 'taunt'));
    this.emitTicker(
      isTaunted
        ? `${enemy.name} bị khiêu khích, lao vào đánh ${targetAlly.name}!`
        : `${enemy.name} dùng "${enemySkill.name}" lên ${targetAlly.name}!`
    );

    if (!this.isMeleeAttack(enemy, enemySkill)) {
      this.emitProjectile({
        fromX: enemy.x - 36,
        fromY: enemy.y - 110,
        toX: targetAlly.x,
        toY: targetAlly.y - 84,
        color: enemySkill.vfxColor || '#ff7b3b',
        secondaryColor: '#fff4d1',
        element: enemy.element || 'fire',
        duration: 0.26,
      });
    }

    this.emitGroundDecal({
      x: enemy.x,
      y: enemy.y,
      vfxType: enemySkill.vfxType,
      color: enemySkill.vfxColor,
      scale: enemy.isBoss ? 1.15 : 0.85,
      style: enemyAnimState === 'cast' ? 'magic_circle' : null,
      duration: 0.56,
    });

    this.executeEntityAttack({
      attacker: enemy,
      target: targetAlly,
      animState: enemyAnimState,
      skill: enemySkill,
      sid,
      onHitFrame: () => {
        if (!this.isActiveSession(sid)) return;
        if (targetAlly.kind === 'player') {
          const evBuff = getStatus(this.player, 'evasion_buff');
          const dodgeChance = Math.min(
            0.65,
            (this.player.evasion || 0) + (evBuff ? evBuff.value : 0)
          );
          if (Math.random() < dodgeChance) {
            this.emitFloatingText(
              this.player.x,
              this.player.y - 168,
              'NÉ TRÁNH!',
              '#67e8f9',
              24,
              { variant: 'good' }
            );
            this.emitTicker(`${this.player.name} nhanh nhẹn né tránh "${enemySkill.name}"!`);
            if (enemy.isBoss && enemy.hp > 0) {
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

        const result = this.calculateDamage(
          enemy,
          targetAlly,
          enemySkill,
          { grade: 'NONE', multiplier: 1.0 }
        );
        const dmgInfo = this.applyDamageToAlly(targetAlly, result.damage);

        this.emitSfx('skill', { vfxType: enemySkill.vfxType, isCrit: result.isCrit });
        this.emitSfx('hit', { isCrit: result.isCrit });
        this.emitVfx(
          enemySkill.vfxKey,
          enemySkill.vfxType,
          targetAlly.x,
          targetAlly.y,
          enemySkill.vfxColor,
          0.95,
          { isCrit: result.isCrit, flipX: true }
        );
        this.emitHitstop(result.isCrit ? COMBAT_CONSTANTS.hitFrameHitstopMs : 60);
        this.emitShake(result.isCrit ? 7.5 : 4.5, 0.16);
        this.emitFloatingText(
          targetAlly.x,
          targetAlly.y - (targetAlly.headHeight || 150) * targetAlly.scale - 4,
          dmgInfo.hpDamage > 0 ? `-${dmgInfo.hpDamage}` : 'CHẶN ĐÒN!',
          '#ff6b6b',
          result.isCrit ? 28 : 23,
          { variant: result.isCrit ? 'crit' : 'normal' }
        );

        if (targetAlly.hp > 0 && enemySkill.effect && Math.random() < enemySkill.effect.chance) {
          upsertStatus(targetAlly, enemySkill.effect);
          this.emitFloatingText(
            targetAlly.x,
            targetAlly.y - (targetAlly.headHeight || 150) * targetAlly.scale - 32,
            enemySkill.effect.label.toUpperCase(),
            EFFECT_COLORS[enemySkill.effect.type] || '#ff9e80',
            18
          );
        }

        if (enemy.isBoss && enemy.hp > 0) {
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
        tickDownStatuses(enemy, ['armor_break', 'superconduct']);
        this.tickDownElementMark(enemy);
        this.emitHudSync();
        this.schedule(() => this.processEnemyQueue(queue, index + 1, sid), 260, sid);
      },
    });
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
    const atk = attacker.atk || 60;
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
    const effectiveDef = boostedDef * (1 - defReduction);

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

    const shield = getStatus(defender, 'shield');
    if (shield) {
      dmg *= 1 - shield.value;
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
