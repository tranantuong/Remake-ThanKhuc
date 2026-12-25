const AUDIO_MUTE_STORAGE_KEY = 'than_khuc_remake_audio_muted';

function loadMutedState() {
  try {
    return window.localStorage.getItem(AUDIO_MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveMutedState(muted) {
  try {
    window.localStorage.setItem(AUDIO_MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.muted = loadMutedState();
    this.baseVolume = 0.32;
  }

  // Must only be called inside a user interaction (pointerdown / keydown / click)
  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(
          this.muted ? 0 : this.baseVolume,
          this.ctx.currentTime
        );
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuffer = this.createNoiseBuffer(1.0);
      } catch {
        this.ctx = null;
        this.masterGain = null;
        return false;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    return Boolean(this.ctx);
  }

  createNoiseBuffer(durationSec) {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  canPlay() {
    return !this.muted && Boolean(this.ctx) && this.ctx.state !== 'closed' && Boolean(this.masterGain);
  }

  isMuted() {
    return this.muted;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    saveMutedState(this.muted);
    if (this.ctx && this.masterGain && this.ctx.state !== 'closed') {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.baseVolume, now, 0.02);
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  playTone({
    type = 'sine',
    freq = 440,
    endFreq = null,
    duration = 0.12,
    gain = 0.3,
    delay = 0,
    filterType = null,
    filterFreq = 2400,
  }) {
    if (!this.canPlay()) return;
    try {
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(gain, now + Math.min(0.012, duration * 0.2));
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      if (filterType) {
        const filter = this.ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.setValueAtTime(filterFreq, now);
        osc.connect(filter);
        filter.connect(env);
      } else {
        osc.connect(env);
      }

      env.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Never let Web Audio scheduling errors interrupt combat flow
    }
  }

  playNoise({
    duration = 0.18,
    gain = 0.32,
    delay = 0,
    filterType = 'bandpass',
    startFreq = 1600,
    endFreq = 450,
    q = 1.2,
  }) {
    if (!this.canPlay() || !this.noiseBuffer) return;
    try {
      const now = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.Q.setValueAtTime(q, now);
      filter.frequency.setValueAtTime(Math.max(40, startFreq), now);
      if (endFreq !== null) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(gain, now + Math.min(0.015, duration * 0.25));
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);

      src.start(now);
      src.stop(now + duration + 0.02);
    } catch {
      // Never let Web Audio scheduling errors interrupt combat flow
    }
  }

  playUiClick() {
    this.playTone({ type: 'triangle', freq: 920, endFreq: 420, duration: 0.045, gain: 0.2 });
    this.playTone({ type: 'sine', freq: 1480, endFreq: 980, duration: 0.03, gain: 0.08 });
  }

  playQteStart() {
    this.playTone({ type: 'sine', freq: 520, endFreq: 780, duration: 0.095, gain: 0.2 });
    this.playTone({ type: 'triangle', freq: 780, endFreq: 1040, duration: 0.08, delay: 0.03, gain: 0.1 });
  }

  playQteResult(grade) {
    if (grade === 'PERFECT') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        this.playTone({
          type: idx === notes.length - 1 ? 'triangle' : 'sine',
          freq,
          duration: 0.34,
          delay: idx * 0.035,
          gain: 0.24 - idx * 0.025,
        });
      });
      this.playTone({ type: 'sine', freq: 1567.98, duration: 0.42, delay: 0.12, gain: 0.12 });
    } else if (grade === 'GOOD') {
      this.playTone({ type: 'triangle', freq: 587.33, duration: 0.14, gain: 0.2 });
      this.playTone({ type: 'sine', freq: 880, duration: 0.2, delay: 0.055, gain: 0.18 });
    } else {
      this.playTone({
        type: 'sawtooth',
        freq: 170,
        endFreq: 115,
        duration: 0.11,
        gain: 0.18,
        filterType: 'lowpass',
        filterFreq: 420,
      });
    }
  }

  playSkill(vfxType = 'slash', { isPerfect = false, isCrit = false, isUltimate = false } = {}) {
    if (!this.canPlay()) return;

    if (vfxType === 'fire_burst') {
      this.playTone({ type: 'sine', freq: 140, endFreq: 36, duration: 0.28, gain: 0.42 });
      this.playNoise({
        duration: 0.38,
        gain: 0.38,
        filterType: 'lowpass',
        startFreq: 1400,
        endFreq: 180,
        q: 0.8,
      });
    } else if (vfxType === 'thunder') {
      this.playNoise({
        duration: 0.18,
        gain: 0.36,
        filterType: 'highpass',
        startFreq: 2600,
        endFreq: 900,
        q: 0.9,
      });
      this.playTone({ type: 'sawtooth', freq: 980, endFreq: 110, duration: 0.2, gain: 0.24 });
      this.playTone({ type: 'sine', freq: 95, endFreq: 34, duration: 0.32, delay: 0.03, gain: 0.36 });
    } else if (vfxType === 'frost_nova') {
      const chimes = [1480, 1865, 2217, 2489];
      chimes.forEach((freq, idx) => {
        this.playTone({
          type: 'triangle',
          freq,
          endFreq: freq * 1.06,
          duration: 0.24,
          delay: idx * 0.025,
          gain: 0.12,
        });
      });
      this.playNoise({
        duration: 0.28,
        gain: 0.24,
        filterType: 'bandpass',
        startFreq: 3200,
        endFreq: 1200,
        q: 2.2,
      });
    } else if (vfxType === 'arrow_rain') {
      for (let i = 0; i < 3; i += 1) {
        this.playNoise({
          duration: 0.09,
          gain: 0.22,
          delay: i * 0.055,
          filterType: 'bandpass',
          startFreq: 2800,
          endFreq: 900,
          q: 3.0,
        });
      }
      this.playTone({ type: 'triangle', freq: 340, endFreq: 190, duration: 0.09, gain: 0.2 });
    } else if (vfxType === 'shield') {
      [523.25, 783.99, 1046.5].forEach((freq, idx) => {
        this.playTone({
          type: idx === 0 ? 'sine' : 'triangle',
          freq,
          endFreq: freq * 1.02,
          duration: 0.42,
          delay: idx * 0.04,
          gain: 0.16,
        });
      });
    } else {
      // Default steel slash
      this.playNoise({
        duration: 0.19,
        gain: 0.34,
        filterType: 'bandpass',
        startFreq: 1850,
        endFreq: 420,
        q: 1.6,
      });
      this.playTone({ type: 'triangle', freq: 680, endFreq: 220, duration: 0.12, gain: 0.18 });
    }

    if (isPerfect || isCrit || isUltimate) {
      this.playTone({ type: 'sine', freq: 112, endFreq: 32, duration: 0.24, gain: 0.38 });
      this.playNoise({
        duration: 0.16,
        gain: 0.22,
        filterType: 'lowpass',
        startFreq: 900,
        endFreq: 160,
      });
    }
  }

  playHit(isCrit = false) {
    if (!this.canPlay()) return;
    this.playTone({ type: 'triangle', freq: 165, endFreq: 55, duration: 0.11, gain: 0.32 });
    this.playNoise({
      duration: 0.08,
      gain: 0.2,
      filterType: 'bandpass',
      startFreq: 1100,
      endFreq: 320,
    });
    if (isCrit) {
      this.playTone({ type: 'sine', freq: 1320, endFreq: 1760, duration: 0.14, gain: 0.16 });
      this.playTone({ type: 'triangle', freq: 1975, duration: 0.18, delay: 0.03, gain: 0.12 });
    }
  }

  playCompanionAssist(element = 'fire') {
    if (!this.canPlay()) return;
    if (element === 'ice') {
      this.playTone({ type: 'triangle', freq: 1320, endFreq: 1980, duration: 0.14, gain: 0.18 });
      this.playTone({ type: 'sine', freq: 1760, endFreq: 2349, duration: 0.16, delay: 0.04, gain: 0.14 });
    } else if (element === 'lightning') {
      this.playNoise({
        duration: 0.11,
        gain: 0.24,
        filterType: 'highpass',
        startFreq: 2800,
        endFreq: 1100,
      });
      this.playTone({ type: 'sawtooth', freq: 1180, endFreq: 260, duration: 0.14, gain: 0.18 });
    } else {
      this.playNoise({
        duration: 0.18,
        gain: 0.24,
        filterType: 'bandpass',
        startFreq: 950,
        endFreq: 280,
      });
      this.playTone({ type: 'triangle', freq: 420, endFreq: 140, duration: 0.16, gain: 0.2 });
    }
  }

  playCompanionUltimate(element = 'fire') {
    if (!this.canPlay()) return;
    const chord =
      element === 'ice'
        ? [783.99, 1174.66, 1567.98, 2093.0]
        : element === 'lightning'
          ? [440, 659.25, 880, 1318.5]
          : [293.66, 440, 587.33, 880];

    chord.forEach((freq, idx) => {
      this.playTone({
        type: idx % 2 === 0 ? 'triangle' : 'sine',
        freq,
        endFreq: freq * 1.04,
        duration: 0.45,
        delay: idx * 0.045,
        gain: 0.2 - idx * 0.02,
      });
    });

    this.playSkill(
      element === 'ice' ? 'frost_nova' : element === 'lightning' ? 'thunder' : 'fire_burst',
      { isUltimate: true }
    );
  }

  playElementalReaction(reactionId = 'burn_overload') {
    if (!this.canPlay()) return;
    if (reactionId === 'freeze') {
      [1567.98, 2093.0, 2637.02].forEach((freq, idx) => {
        this.playTone({
          type: 'sine',
          freq,
          endFreq: freq * 0.98,
          duration: 0.34,
          delay: idx * 0.03,
          gain: 0.18,
        });
      });
      this.playNoise({
        duration: 0.22,
        gain: 0.26,
        filterType: 'bandpass',
        startFreq: 4200,
        endFreq: 1400,
        q: 2.8,
      });
    } else if (reactionId === 'superconduct') {
      this.playNoise({
        duration: 0.18,
        gain: 0.32,
        filterType: 'highpass',
        startFreq: 3200,
        endFreq: 850,
      });
      this.playTone({ type: 'sawtooth', freq: 1480, endFreq: 180, duration: 0.26, gain: 0.22 });
      this.playTone({ type: 'triangle', freq: 740, endFreq: 110, duration: 0.28, delay: 0.03, gain: 0.24 });
    } else {
      // burn_overload
      this.playTone({ type: 'sine', freq: 160, endFreq: 42, duration: 0.3, gain: 0.42 });
      this.playNoise({
        duration: 0.34,
        gain: 0.34,
        filterType: 'lowpass',
        startFreq: 1800,
        endFreq: 220,
      });
      this.playTone({ type: 'triangle', freq: 520, endFreq: 260, duration: 0.18, delay: 0.04, gain: 0.18 });
    }
  }

  playUpgrade() {
    if (!this.canPlay()) return;
    this.playTone({ type: 'triangle', freq: 1180, endFreq: 860, duration: 0.14, gain: 0.22 });
    this.playTone({ type: 'sine', freq: 1760, duration: 0.24, delay: 0.02, gain: 0.14 });
    [523.25, 659.25, 987.77].forEach((freq, idx) => {
      this.playTone({
        type: 'triangle',
        freq,
        duration: 0.28,
        delay: 0.05 + idx * 0.04,
        gain: 0.14,
      });
    });
  }

  playLevelUp() {
    if (!this.canPlay()) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      this.playTone({
        type: idx === notes.length - 1 ? 'triangle' : 'sine',
        freq,
        duration: idx === notes.length - 1 ? 0.56 : 0.2,
        delay: idx * 0.08,
        gain: 0.22,
      });
    });
  }

  playBossCharge() {
    if (!this.canPlay()) return;
    this.playTone({
      type: 'sawtooth',
      freq: 78,
      endFreq: 165,
      duration: 0.52,
      gain: 0.26,
      filterType: 'lowpass',
      filterFreq: 520,
    });
    this.playTone({ type: 'sine', freq: 440, endFreq: 587.33, duration: 0.18, delay: 0.12, gain: 0.16 });
    this.playTone({ type: 'sine', freq: 440, endFreq: 659.25, duration: 0.22, delay: 0.3, gain: 0.18 });
  }

  playVictory() {
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((freq, idx) => {
      this.playTone({
        type: idx === fanfare.length - 1 ? 'triangle' : 'sine',
        freq,
        duration: idx === fanfare.length - 1 ? 0.62 : 0.24,
        delay: idx * 0.12,
        gain: 0.24,
      });
    });
  }

  playDefeat() {
    const cadence = [349.23, 311.13, 261.63];
    cadence.forEach((freq, idx) => {
      this.playTone({
        type: 'sawtooth',
        freq,
        endFreq: freq * 0.96,
        duration: idx === cadence.length - 1 ? 0.58 : 0.3,
        delay: idx * 0.18,
        gain: 0.14,
        filterType: 'lowpass',
        filterFreq: 860,
      });
    });
  }

  playGachaSummon(highestRarity = 3) {
    if (!this.canPlay()) return;
    this.playNoise({
      duration: 0.42,
      gain: 0.18,
      filterType: 'bandpass',
      startFreq: 900,
      endFreq: highestRarity === 5 ? 3800 : 2400,
      q: 1.8,
    });
    const baseNotes =
      highestRarity === 5
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : highestRarity === 4
          ? [440, 554.37, 659.25, 880]
          : [392, 523.25, 659.25];
    baseNotes.forEach((freq, idx) => {
      this.playTone({
        type: idx % 2 === 0 ? 'triangle' : 'sine',
        freq,
        endFreq: freq * 1.03,
        duration: highestRarity === 5 ? 0.52 : 0.34,
        delay: idx * 0.055,
        gain: highestRarity === 5 ? 0.2 : 0.15,
      });
    });
  }

  playGachaCardFlip(rarity = 3) {
    if (!this.canPlay()) return;
    this.playTone({ type: 'triangle', freq: 720, endFreq: 1180, duration: 0.06, gain: 0.12 });
    if (rarity === 5) {
      [783.99, 1046.5, 1318.5, 1567.98].forEach((freq, idx) => {
        this.playTone({
          type: idx === 3 ? 'triangle' : 'sine',
          freq,
          duration: 0.42,
          delay: 0.03 + idx * 0.045,
          gain: 0.2 - idx * 0.02,
        });
      });
    } else if (rarity === 4) {
      [587.33, 880, 1174.66].forEach((freq, idx) => {
        this.playTone({
          type: 'sine',
          freq,
          duration: 0.28,
          delay: 0.02 + idx * 0.04,
          gain: 0.15,
        });
      });
    } else {
      this.playTone({ type: 'sine', freq: 659.25, duration: 0.16, delay: 0.02, gain: 0.1 });
    }
  }

  playParryStart() {
    if (!this.canPlay()) return;
    this.playTone({ type: 'triangle', freq: 880, endFreq: 1174.66, duration: 0.08, gain: 0.16 });
  }

  playParryPerfect() {
    if (!this.canPlay()) return;
    this.playTone({ type: 'triangle', freq: 1480, endFreq: 2093, duration: 0.16, gain: 0.28 });
    this.playTone({ type: 'sine', freq: 1975, duration: 0.34, delay: 0.02, gain: 0.22 });
    this.playNoise({
      duration: 0.09,
      gain: 0.28,
      filterType: 'highpass',
      startFreq: 2800,
      endFreq: 1400,
    });
  }

  playParryGood() {
    if (!this.canPlay()) return;
    this.playTone({ type: 'triangle', freq: 320, endFreq: 160, duration: 0.12, gain: 0.24 });
    this.playNoise({
      duration: 0.08,
      gain: 0.18,
      filterType: 'lowpass',
      startFreq: 1200,
      endFreq: 380,
    });
  }

  playArmorBreak() {
    if (!this.canPlay()) return;
    this.playTone({ type: 'sine', freq: 145, endFreq: 32, duration: 0.38, gain: 0.44 });
    this.playNoise({
      duration: 0.28,
      gain: 0.4,
      filterType: 'bandpass',
      startFreq: 2400,
      endFreq: 420,
      q: 0.9,
    });
    [987.77, 1318.5, 1760].forEach((freq, idx) => {
      this.playTone({
        type: 'sawtooth',
        freq,
        endFreq: freq * 0.62,
        duration: 0.22,
        delay: idx * 0.025,
        gain: 0.12,
        filterType: 'highpass',
        filterFreq: 800,
      });
    });
  }
}
