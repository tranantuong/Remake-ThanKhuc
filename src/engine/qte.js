import { QTE_CONFIG } from '../data/skills.js';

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

  update(dt) {
    if (!this.active || this.resolved) return;

    this.elapsed += dt;
    this.progress = clamp(this.elapsed / this.duration, 0, 1);

    if (this.markerEl) {
      this.markerEl.style.left = `${(this.progress * 100).toFixed(2)}%`;
    }

    if (this.progress >= 1) {
      this.finish(QTE_CONFIG.grades.MISS);
    }
  }

  trigger() {
    if (!this.active || this.resolved) return false;
    if (this.elapsed < QTE_CONFIG.armDelaySec) return false;

    const p = this.progress;
    let gradeData = QTE_CONFIG.grades.MISS;

    if (p >= this.zones.perfectStart && p <= this.zones.perfectEnd) {
      gradeData = QTE_CONFIG.grades.PERFECT;
    } else if (p >= this.zones.goodStart && p <= this.zones.goodEnd) {
      gradeData = QTE_CONFIG.grades.GOOD;
    }

    this.finish(gradeData);
    return true;
  }

  finish(gradeData) {
    this.resolved = true;

    const result = {
      ...gradeData,
      progress: this.progress,
    };

    const gradeClass = `grade-${gradeData.grade.toLowerCase()}`;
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

      if (doneCallback) {
        doneCallback(result);
      }
    }, QTE_CONFIG.resolveHoldMs);
  }

  cancel() {
    if (this.holdTimer !== null) {
      window.clearTimeout(this.holdTimer);
      this.holdTimer = null;
    }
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
  }

  isActive() {
    return this.active;
  }

  getState() {
    return {
      active: this.active,
      resolved: this.resolved,
      progress: this.progress,
      duration: this.duration,
      zones: { ...this.zones },
    };
  }
}
