import { DEFENSE_QTE_CONFIG, QTE_CONFIG } from '../data/skills.js';

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export class QteController {
  constructor() {
    this.containerEl = document.getElementById('qte-container');
    this.labelEl =
      document.getElementById('qte-label') ||
      (this.containerEl ? this.containerEl.querySelector('.qte-label') : null);
    this.goodZoneEl =
      document.getElementById('qte-zone-good') ||
      (this.containerEl ? this.containerEl.querySelector('.qte-zone-good') : null);
    this.perfectZoneEl =
      document.getElementById('qte-zone-perfect') ||
      (this.containerEl ? this.containerEl.querySelector('.qte-zone-perfect') : null);
    this.markerEl = document.getElementById('qte-marker');
    this.feedbackEl = document.getElementById('qte-feedback');

    // Defense Parry Ring elements
    this.parryOverlayEl = document.getElementById('parry-ring-overlay');
    this.parryOuterEl = document.getElementById('parry-ring-outer');
    this.parryLabelEl = document.getElementById('parry-ring-label');
    this.parryFeedbackEl = document.getElementById('parry-ring-feedback');

    this.mode = 'offense';
    this.active = false;
    this.resolved = false;
    this.elapsed = 0;
    this.duration = QTE_CONFIG.durationBySlot.default;
    this.progress = 0;
    this.zones = { ...QTE_CONFIG.zones };
    this.skill = null;
    this.holdTimer = null;
    this.onFeedback = null;
    this.onComplete = null;
  }

  start(skill, { onFeedback, onComplete } = {}) {
    this.cancel();

    this.mode = 'offense';
    this.skill = skill;
    this.duration =
      (skill && QTE_CONFIG.durationBySlot[skill.slot]) || QTE_CONFIG.durationBySlot.default;
    this.zones = { ...QTE_CONFIG.zones };
    this.elapsed = 0;
    this.progress = 0;
    this.resolved = false;
    this.active = true;
    this.onFeedback = onFeedback || null;
    this.onComplete = onComplete || null;

    if (this.goodZoneEl) {
      this.goodZoneEl.style.left = `${(this.zones.goodStart * 100).toFixed(2)}%`;
      this.goodZoneEl.style.width = `${((this.zones.goodEnd - this.zones.goodStart) * 100).toFixed(2)}%`;
    }
    if (this.perfectZoneEl) {
      this.perfectZoneEl.style.left = `${(this.zones.perfectStart * 100).toFixed(2)}%`;
      this.perfectZoneEl.style.width = `${((this.zones.perfectEnd - this.zones.perfectStart) * 100).toFixed(2)}%`;
    }
    if (this.markerEl) {
      this.markerEl.style.left = '0%';
    }
    if (this.labelEl) {
      const skillName = skill ? skill.name.toUpperCase() : 'KỸ NĂNG';
      this.labelEl.textContent = `${skillName} — BẤM SPACE HOẶC CLICK!`;
    }
    if (this.feedbackEl) {
      this.feedbackEl.textContent = '';
      this.feedbackEl.className = 'qte-feedback';
    }
    if (this.containerEl) {
      this.containerEl.classList.remove('hidden', 'grade-perfect', 'grade-good', 'grade-miss');
      this.containerEl.setAttribute('aria-hidden', 'false');
    }
  }

  startDefense({
    enemyName = 'Kẻ địch',
    skillName = 'Đòn đánh',
    isBoss = false,
    heroX = 486,
    heroY = 526,
    onFeedback,
    onComplete,
  } = {}) {
    this.cancel();

    this.mode = 'defense';
    this.skill = { name: skillName, enemyName, isBoss };
    this.duration = isBoss
      ? DEFENSE_QTE_CONFIG.durationBoss
      : DEFENSE_QTE_CONFIG.durationNormal;
    this.zones = { ...DEFENSE_QTE_CONFIG.zones };
    this.elapsed = 0;
    this.progress = 0;
    this.resolved = false;
    this.active = true;
    this.onFeedback = onFeedback || null;
    this.onComplete = onComplete || null;

    if (this.parryOverlayEl) {
      const clampedX = Math.max(150, Math.min(1130, Math.round(heroX)));
      const clampedY = Math.max(180, Math.min(540, Math.round(heroY - 118)));
      this.parryOverlayEl.style.left = `${clampedX}px`;
      this.parryOverlayEl.style.top = `${clampedY}px`;
      this.parryOverlayEl.classList.remove(
        'hidden',
        'in-good',
        'in-perfect',
        'grade-perfect',
        'grade-good',
        'grade-miss'
      );
      this.parryOverlayEl.setAttribute('aria-hidden', 'false');
    }
    if (this.parryOuterEl) {
      this.parryOuterEl.style.transform = 'translate(-50%, -50%) scale(2.35)';
    }
    if (this.parryLabelEl) {
      this.parryLabelEl.textContent = isBoss
        ? `⚠ PARRY ${skillName.toUpperCase()} — [SPACE / CLICK]`
        : '🛡 ĐỠ ĐÒN — [SPACE / CLICK]';
    }
    if (this.parryFeedbackEl) {
      this.parryFeedbackEl.textContent = '';
      this.parryFeedbackEl.className = 'parry-ring-feedback';
    }
  }

  update(dt) {
    if (!this.active || this.resolved) return;

    this.elapsed += dt;
    this.progress = clamp(this.elapsed / this.duration, 0, 1);

    if (this.mode === 'defense') {
      // Scale smoothly from 2.35 down to 0.55; target ring 1.0 aligns with center of Perfect zone (~0.70)
      const scale = Math.max(0.52, 2.35 - (this.progress / 0.7) * 1.35);
      if (this.parryOuterEl) {
        this.parryOuterEl.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      }
      if (this.parryOverlayEl) {
        const inPerfect =
          this.progress >= this.zones.perfectStart && this.progress <= this.zones.perfectEnd;
        const inGood =
          this.progress >= this.zones.goodStart && this.progress <= this.zones.goodEnd;
        this.parryOverlayEl.classList.toggle('in-perfect', inPerfect);
        this.parryOverlayEl.classList.toggle('in-good', !inPerfect && inGood);
      }
      if (this.progress >= 1) {
        this.finish(DEFENSE_QTE_CONFIG.grades.MISS);
      }
      return;
    }

    if (this.markerEl) {
      this.markerEl.style.left = `${(this.progress * 100).toFixed(2)}%`;
    }

    if (this.progress >= 1) {
      this.finish(QTE_CONFIG.grades.MISS);
    }
  }

  trigger() {
    if (!this.active || this.resolved) return false;
    const armDelay =
      this.mode === 'defense' ? DEFENSE_QTE_CONFIG.armDelaySec : QTE_CONFIG.armDelaySec;
    if (this.elapsed < armDelay) return false;

    const p = this.progress;
    const table = this.mode === 'defense' ? DEFENSE_QTE_CONFIG.grades : QTE_CONFIG.grades;
    let gradeData = table.MISS;

    if (p >= this.zones.perfectStart && p <= this.zones.perfectEnd) {
      gradeData = table.PERFECT;
    } else if (p >= this.zones.goodStart && p <= this.zones.goodEnd) {
      gradeData = table.GOOD;
    }

    this.finish(gradeData);
    return true;
  }

  finish(gradeData) {
    this.resolved = true;

    const result = {
      ...gradeData,
      mode: this.mode,
      progress: this.progress,
    };

    const gradeClass = `grade-${gradeData.grade.toLowerCase()}`;
    const holdMs =
      this.mode === 'defense' ? DEFENSE_QTE_CONFIG.resolveHoldMs : QTE_CONFIG.resolveHoldMs;

    if (this.mode === 'defense') {
      if (this.parryOverlayEl) {
        this.parryOverlayEl.classList.remove(
          'in-good',
          'in-perfect',
          'grade-perfect',
          'grade-good',
          'grade-miss'
        );
        this.parryOverlayEl.classList.add(gradeClass);
      }
      if (this.parryFeedbackEl) {
        this.parryFeedbackEl.textContent = gradeData.label;
        this.parryFeedbackEl.className = `parry-ring-feedback visible ${gradeClass}`;
      }
    } else {
      if (this.containerEl) {
        this.containerEl.classList.remove('grade-perfect', 'grade-good', 'grade-miss');
        this.containerEl.classList.add(gradeClass);
      }
      if (this.feedbackEl) {
        const pctBonus =
          gradeData.multiplier > 1 ? ` +${Math.round((gradeData.multiplier - 1) * 100)}%` : '';
        this.feedbackEl.textContent = `${gradeData.label}${pctBonus}`;
        this.feedbackEl.className = `qte-feedback visible ${gradeClass}`;
      }
    }

    if (this.onFeedback) {
      this.onFeedback(result);
    }

    const doneCallback = this.onComplete;
    this.holdTimer = window.setTimeout(() => {
      this.holdTimer = null;
      this.active = false;
      this.resolved = false;
      this.skill = null;
      this.onFeedback = null;
      this.onComplete = null;

      if (this.containerEl) {
        this.containerEl.classList.add('hidden');
        this.containerEl.classList.remove('grade-perfect', 'grade-good', 'grade-miss');
        this.containerEl.setAttribute('aria-hidden', 'true');
      }
      if (this.feedbackEl) {
        this.feedbackEl.textContent = '';
        this.feedbackEl.className = 'qte-feedback';
      }
      if (this.parryOverlayEl) {
        this.parryOverlayEl.classList.add('hidden');
        this.parryOverlayEl.classList.remove(
          'in-good',
          'in-perfect',
          'grade-perfect',
          'grade-good',
          'grade-miss'
        );
        this.parryOverlayEl.setAttribute('aria-hidden', 'true');
      }
      if (this.parryFeedbackEl) {
        this.parryFeedbackEl.textContent = '';
        this.parryFeedbackEl.className = 'parry-ring-feedback';
      }

      if (doneCallback) {
        doneCallback(result);
      }
    }, holdMs);
  }

  cancel() {
    if (this.holdTimer !== null) {
      window.clearTimeout(this.holdTimer);
      this.holdTimer = null;
    }
    this.mode = 'offense';
    this.active = false;
    this.resolved = false;
    this.elapsed = 0;
    this.progress = 0;
    this.skill = null;
    this.onFeedback = null;
    this.onComplete = null;

    if (this.containerEl) {
      this.containerEl.classList.add('hidden');
      this.containerEl.classList.remove('grade-perfect', 'grade-good', 'grade-miss');
      this.containerEl.setAttribute('aria-hidden', 'true');
    }
    if (this.markerEl) {
      this.markerEl.style.left = '0%';
    }
    if (this.feedbackEl) {
      this.feedbackEl.textContent = '';
      this.feedbackEl.className = 'qte-feedback';
    }
    if (this.parryOverlayEl) {
      this.parryOverlayEl.classList.add('hidden');
      this.parryOverlayEl.classList.remove(
        'in-good',
        'in-perfect',
        'grade-perfect',
        'grade-good',
        'grade-miss'
      );
      this.parryOverlayEl.setAttribute('aria-hidden', 'true');
    }
    if (this.parryFeedbackEl) {
      this.parryFeedbackEl.textContent = '';
      this.parryFeedbackEl.className = 'parry-ring-feedback';
    }
  }

  isActive() {
    return this.active;
  }

  isDefenseMode() {
    return this.active && this.mode === 'defense';
  }

  getState() {
    return {
      mode: this.mode,
      active: this.active,
      resolved: this.resolved,
      progress: this.progress,
      duration: this.duration,
      zones: { ...this.zones },
    };
  }
}
