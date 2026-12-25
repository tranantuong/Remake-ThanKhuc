import { VFX_ELEMENT_PRESETS } from '../data/skills.js';
import { SpritePlayer } from './spritePlayer.js';

const CANVAS_FONT = '"Be Vietnam Pro", "Segoe UI", "Roboto", Arial, sans-serif';
const MAX_PARTICLES = 340;
const MAX_SMOKE_PUFFS = 64;

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function parseHexColor(hex) {
  if (typeof hex !== 'string') return null;
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function blendHexColors(baseHex, tintHex, strength = 0.5) {
  const a = parseHexColor(baseHex);
  const b = parseHexColor(tintHex);
  if (!a || !b) return tintHex || baseHex;
  const t = Math.max(0, Math.min(1, strength));
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

export class VfxSystem {
  constructor(assetLoader = null) {
    this.assetLoader = assetLoader;
    this.groundDecals = [];
    this.spriteEffects = [];
    this.impacts = [];
    this.rings = [];
    this.particles = [];
    this.smokePuffs = [];
    this.projectiles = [];
    this.floatingTexts = [];
    this.screenFlash = null;
  }

  clear() {
    this.groundDecals = [];
    this.spriteEffects = [];
    this.impacts = [];
    this.rings = [];
    this.particles = [];
    this.smokePuffs = [];
    this.projectiles = [];
    this.floatingTexts = [];
    this.screenFlash = null;
  }

  spawnDashDust(x, y, dir = 1) {
    const count = 8;
    for (let i = 0; i < count; i += 1) {
      if (this.smokePuffs.length >= MAX_SMOKE_PUFFS) {
        this.smokePuffs.shift();
      }
      this.smokePuffs.push({
        x: x - dir * rand(4, 24) + rand(-6, 6),
        y: y + rand(-10, 4),
        vx: -dir * rand(65, 160),
        vy: rand(-38, -8),
        radius: rand(10, 18),
        maxRadius: rand(26, 40),
        color: 'rgba(218, 198, 168, 0.42)',
        elapsed: 0,
        duration: rand(0.24, 0.44),
      });
    }
  }

  spawnProjectile({
    fromX,
    fromY,
    toX,
    toY,
    color = '#ff7d30',
    secondaryColor = '#ffffff',
    element = 'fire',
    duration = 0.24,
  }) {
    this.projectiles.push({
      fromX,
      fromY,
      toX,
      toY,
      color,
      secondaryColor,
      element,
      elapsed: 0,
      duration: Math.max(0.1, duration),
    });
  }

  // Layer 1: Ground Decal (magic circle or glowing ground crack under feet, ~150ms windup)
  spawnGroundDecal({
    x,
    y,
    vfxType = 'slash',
    color,
    scale = 1,
    isPerfect = false,
    isUltimate = false,
    style = null,
    duration = 0.56,
  }) {
    const preset = VFX_ELEMENT_PRESETS[vfxType] || VFX_ELEMENT_PRESETS.slash;
    const decalStyle = style || preset.groundDecalStyle || 'magic_circle';
    const resolvedColor = color || preset.ringColor || '#ffe082';
    const perfectBoost = isPerfect ? 1.35 : 1.0;
    const radius = (isUltimate ? 108 : 84) * scale * perfectBoost;

    const entry = this.assetLoader ? this.assetLoader.getVfx('ground_circle') : null;
    const hasSprite = Boolean(entry && entry.loaded && entry.image);
    const spritePlayer = hasSprite ? new SpritePlayer({ play: entry }, 'play') : null;
    if (spritePlayer) {
      spritePlayer.play('play', { restart: true, holdLastFrame: true, returnTo: null });
    }

    // Pre-generate deterministic crack veins for crisp non-flickering fractures
    const cracks = [];
    if (decalStyle === 'ground_crack') {
      const rayCount = isUltimate ? 9 : 7;
      for (let i = 0; i < rayCount; i += 1) {
        const baseAngle = (i * Math.PI * 2) / rayCount + rand(-0.2, 0.2);
        const segs = [];
        const len = radius * rand(0.78, 1.16);
        const steps = 4;
        let cx = 0;
        let cy = 0;
        for (let s = 1; s <= steps; s += 1) {
          const d = (len * s) / steps;
          const jitter = s < steps ? rand(-0.18, 0.18) : 0;
          cx = Math.cos(baseAngle + jitter) * d;
          cy = Math.sin(baseAngle + jitter) * d;
          segs.push({ x: cx, y: cy });
        }
        cracks.push({ segs, width: rand(2.2, 4.2) });
      }
    }

    this.groundDecals.push({
      x,
      y: y + 6,
      style: decalStyle,
      color: resolvedColor,
      secondaryColor: preset.secondaryColor || '#ffffff',
      radius,
      scale: scale * perfectBoost,
      elapsed: 0,
      windup: 0.15,
      duration: Math.max(0.32, duration),
      rotation: rand(0, Math.PI * 2),
      spin: decalStyle === 'magic_circle' ? (isUltimate ? 2.4 : 1.7) : 0,
      cracks,
      spritePlayer,
    });
  }

  // Layer 3: Impact (white-hot target flash + shockwave rings, 35% larger on QTE PERFECT)
  spawnImpact({
    x,
    y,
    color = '#ffffff',
    scale = 1,
    isPerfect = false,
    isCrit = false,
    isUltimate = false,
    groundRing = false,
  }) {
    const perfectBoost = isPerfect ? 1.35 : 1.0;
    const impactScale = scale * perfectBoost * (isCrit ? 1.1 : 1.0) * (isUltimate ? 1.16 : 1.0);
    const originY = y - 68;

    const ringEntry = this.assetLoader ? this.assetLoader.getVfx('impact_ring') : null;
    const hasRingSprite = Boolean(ringEntry && ringEntry.loaded && ringEntry.image);
    const spritePlayer = hasRingSprite ? new SpritePlayer({ play: ringEntry }, 'play') : null;
    if (spritePlayer) {
      spritePlayer.play('play', { restart: true, holdLastFrame: false, returnTo: null });
    }

    this.impacts.push({
      x,
      y: originY,
      color,
      radius: 56 * impactScale,
      scale: impactScale,
      isPerfect,
      isCrit,
      isUltimate,
      angle: rand(-0.4, 0.4),
      elapsed: 0,
      duration: isUltimate || isPerfect ? 0.34 : 0.24,
      spritePlayer,
    });

    // Primary shockwave ring (explicitly +35% larger radius on QTE PERFECT)
    this.rings.push({
      x,
      y: groundRing ? y + 6 : originY,
      color,
      radius: 18 * impactScale,
      maxRadius: (groundRing ? 128 : 98) * impactScale,
      lineWidth: isUltimate || isPerfect ? 6.2 : 4.2,
      flattenY: groundRing ? 0.32 : 1,
      elapsed: 0,
      duration: isUltimate || isPerfect ? 0.46 : 0.34,
    });

    // Extra double golden-white shockwave ring on QTE PERFECT / CRIT / Ultimate
    if (isPerfect || isCrit || isUltimate) {
      this.rings.push({
        x,
        y: originY,
        color: isPerfect ? '#fff4a8' : '#fff8d6',
        radius: 12 * impactScale,
        maxRadius: 118 * impactScale,
        lineWidth: isPerfect ? 4.2 : 3.2,
        flattenY: 1,
        elapsed: -0.04,
        duration: 0.42,
      });
    }
    if (isPerfect) {
      this.rings.push({
        x,
        y: y + 6,
        color: '#ffe066',
        radius: 22 * impactScale,
        maxRadius: 142 * impactScale,
        lineWidth: 3.4,
        flattenY: 0.3,
        elapsed: -0.02,
        duration: 0.44,
      });
    }
  }

  // Layer 4: Aftermath (lingering embers, frost crystals, micro-bolts, and dissipating smoke/mist)
  spawnAftermath(x, y, preset, primaryColor, { isPerfect = false, isCrit = false, isUltimate = false } = {}) {
    const aftermath = preset.aftermath || {
      smokeColor: 'rgba(130, 118, 108, 0.3)',
      emberCount: 10,
      mistStyle: 'smoke',
    };
    const boostMult = (isPerfect ? 1.35 : 1) * (isCrit ? 1.15 : 1) * (isUltimate ? 1.28 : 1);
    const emberTotal = Math.min(28, Math.round((aftermath.emberCount || 10) * boostMult));
    const secondaryColor = preset.secondaryColor || '#ffffff';

    for (let i = 0; i < emberTotal; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const isIce = aftermath.mistStyle === 'frost';
      const isOzone = aftermath.mistStyle === 'ozone';
      const isHoly = aftermath.mistStyle === 'holy';
      const shape = isIce ? 'shard' : isOzone ? 'bolt' : isHoly ? 'rune' : 'ember';
      const speedX = rand(-85, 85) * (isPerfect ? 1.15 : 1);
      const speedY = isIce ? rand(-45, 55) : rand(-145, -35);

      this.particles.push({
        x: x + rand(-36, 36),
        y: y + rand(-78, -6),
        vx: speedX,
        vy: speedY,
        size: rand(isIce ? 4.5 : 2.6, isIce ? 8.5 : 5.8),
        color: Math.random() < 0.45 ? secondaryColor : primaryColor,
        shape,
        gravity: isIce ? 42 : isHoly ? -38 : -68,
        drag: 0.96,
        swayAmp: rand(16, 42),
        swayFreq: rand(3.2, 6.2),
        swayPhase: rand(0, Math.PI * 2),
        rotation: rand(0, Math.PI * 2),
        spin: rand(-6, 6),
        elapsed: -rand(0.03, 0.12),
        duration: rand(0.55, 1.15),
      });
    }

    const puffCount = Math.min(10, Math.round((isUltimate ? 7 : 5) * (isPerfect ? 1.25 : 1)));
    for (let i = 0; i < puffCount; i += 1) {
      if (this.smokePuffs.length >= MAX_SMOKE_PUFFS) {
        this.smokePuffs.shift();
      }
      this.smokePuffs.push({
        x: x + rand(-32, 32),
        y: y + rand(-68, -8),
        vx: rand(-34, 34),
        vy: aftermath.mistStyle === 'frost' ? rand(-18, 10) : rand(-56, -20),
        radius: rand(16, 30) * (isUltimate ? 1.18 : 1),
        maxRadius: rand(44, 72) * (isPerfect ? 1.25 : 1),
        color: aftermath.smokeColor,
        elapsed: -rand(0.04, 0.14),
        duration: rand(0.52, 0.96),
      });
    }
  }

  spawnSkillVfx({
    vfxKey,
    vfxType = 'slash',
    x,
    y,
    color,
    scale = 1,
    isPerfect = false,
    isCrit = false,
    isUltimate = false,
    flipX = false,
    skipGroundDecal = false,
    equipProfile = null,
  }) {
    const preset = VFX_ELEMENT_PRESETS[vfxType] || VFX_ELEMENT_PRESETS.slash;
    const eqScale = equipProfile && Number(equipProfile.vfxScale) > 0 ? equipProfile.vfxScale : 1.0;
    const eqParticleMult =
      equipProfile && Number(equipProfile.particleMult) > 0 ? equipProfile.particleMult : 1.0;
    const eqTintStrength =
      equipProfile && Number(equipProfile.tintStrength) > 0 ? equipProfile.tintStrength : 0;
    const baseColor = color || preset.ringColor;
    const resolvedColor =
      eqTintStrength > 0 && equipProfile.vfxTint
        ? blendHexColors(baseColor, equipProfile.vfxTint, vfxType === 'slash' ? Math.max(0.55, eqTintStrength) : eqTintStrength * 0.65)
        : baseColor;
    const scaledSize = scale * eqScale;
    const perfectBoost = isPerfect ? 1.35 : 1.0;

    // Layer 1: Ground Decal (if not already spawned during cast/attack windup)
    if (!skipGroundDecal) {
      this.spawnGroundDecal({
        x,
        y,
        vfxType,
        color: resolvedColor,
        scale: scaledSize,
        isPerfect,
        isUltimate,
      });
    }

    // Layer 2: Core (additive black-background sprite sheet or upgraded Canvas fallback)
    const entry = this.assetLoader ? this.assetLoader.getVfx(vfxKey) : null;
    const hasMeta = Boolean(entry && entry.meta && entry.loaded && entry.image);
    const duration =
      hasMeta && entry.meta.frameCount && entry.meta.fps
        ? entry.meta.frameCount / entry.meta.fps
        : isUltimate
          ? 0.64
          : 0.52;

    const spritePlayer = hasMeta ? new SpritePlayer({ play: entry }, 'play') : null;
    if (spritePlayer) {
      spritePlayer.play('play', { restart: true, returnTo: 'play' });
    }

    const coreScale = scaledSize * (isPerfect ? 1.2 : 1) * (isCrit ? 1.08 : 1);

    this.spriteEffects.push({
      type: vfxType,
      x,
      y,
      color: resolvedColor,
      secondaryColor:
        eqTintStrength >= 0.7 && equipProfile?.rarity?.secondaryColor
          ? equipProfile.rarity.secondaryColor
          : preset.secondaryColor || '#ffffff',
      scale: coreScale,
      flipX,
      elapsed: 0,
      duration,
      spritePlayer,
    });

    // Core burst sparks (amplified by equipment rarity/enhancement)
    const burstMult = (isPerfect ? 1.45 : 1) * (isCrit ? 1.2 : 1) * (isUltimate ? 1.35 : 1) * eqParticleMult;
    const count = Math.min(92, Math.round(preset.count * burstMult));
    const originY = vfxType === 'shield' ? y - 72 : y - 56;
    this.spawnParticles(x, originY, preset, resolvedColor, count, burstMult);

    // Extra rarity highlight sparks on +11/+14+ weapons
    if (eqTintStrength >= 0.7 && equipProfile?.rarity?.color) {
      const bonusColor = equipProfile.rarity.secondaryColor || equipProfile.rarity.color;
      this.spawnParticles(
        x,
        originY,
        preset,
        bonusColor,
        Math.round(8 * eqParticleMult),
        Math.min(1.4, burstMult)
      );
    }

    // Layer 3: Impact (white-hot flash + shockwave rings, +35% on PERFECT)
    this.spawnImpact({
      x,
      y,
      color: resolvedColor,
      scale: scaledSize,
      isPerfect,
      isCrit,
      isUltimate,
      groundRing: Boolean(preset.groundRing && perfectBoost >= 1),
    });

    // Layer 4: Aftermath (lingering embers / frost crystals / micro-bolts / smoke)
    this.spawnAftermath(x, y, preset, resolvedColor, {
      isPerfect,
      isCrit,
      isUltimate: isUltimate || eqTintStrength >= 0.85,
    });
  }

  spawnParticles(x, y, preset, primaryColor, count, speedScale = 1) {
    const shapes = preset.shapes || ['spark'];
    const secondaryColor = preset.secondaryColor || '#ffffff';

    for (let i = 0; i < count; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const angle = rand(0, Math.PI * 2);
      const speed = rand(preset.speedMin, preset.speedMax) * Math.min(1.5, 0.85 + speedScale * 0.2);
      const shape = pick(shapes);
      this.particles.push({
        x: x + rand(-14, 14),
        y: y + rand(-18, 18),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * (preset.groundRing ? 0.78 : 0.92),
        size: rand(preset.sizeMin, preset.sizeMax),
        color: Math.random() < 0.38 ? secondaryColor : primaryColor,
        shape,
        gravity: preset.gravity,
        drag: preset.drag,
        swayAmp: 0,
        swayFreq: 0,
        swayPhase: 0,
        rotation: rand(0, Math.PI * 2),
        spin: rand(-8, 8),
        elapsed: 0,
        duration: rand(preset.lifeMin, preset.lifeMax),
      });
    }
  }

  spawnPerfectBurst(x, y) {
    const preset = VFX_ELEMENT_PRESETS.qte_perfect;
    this.spawnParticles(x, y, preset, '#ffe066', 24, 1.25);

    this.rings.push({
      x,
      y,
      color: '#ffe066',
      radius: 16,
      maxRadius: 135,
      lineWidth: 5.5,
      flattenY: 1,
      elapsed: 0,
      duration: 0.38,
    });
    this.rings.push({
      x,
      y,
      color: '#ffffff',
      radius: 10,
      maxRadius: 102,
      lineWidth: 3,
      flattenY: 1,
      elapsed: -0.05,
      duration: 0.32,
    });
  }

  triggerFlash(color = '#ffe066', alpha = 0.28, duration = 0.2) {
    const existingAlpha =
      this.screenFlash && this.screenFlash.elapsed < this.screenFlash.duration
        ? this.screenFlash.alpha * (1 - this.screenFlash.elapsed / this.screenFlash.duration)
        : 0;

    if (alpha >= existingAlpha) {
      this.screenFlash = {
        color,
        alpha,
        duration: Math.max(0.06, duration),
        elapsed: 0,
      };
    }
  }

  spawnFusionBurst({
    x,
    y,
    primaryColor = '#ffe066',
    secondaryColor = '#ffffff',
    accentColor = '#fff8d6',
    element = 'fire',
  }) {
    const centerY = y - 100;
    const vfxType =
      element === 'ice' || element === 'water'
        ? 'frost_nova'
        : element === 'lightning'
          ? 'thunder'
          : element === 'wind'
            ? 'arrow_rain'
            : 'fire_burst';

    // Ground elemental circle decal
    this.spawnGroundDecal({
      x,
      y,
      vfxType,
      color: primaryColor,
      scale: 1.32,
      isUltimate: true,
      style: 'magic_circle',
      duration: 0.78,
    });

    // 3 expanding shockwave rings (ground + 2 radial rings)
    this.rings.push({
      x,
      y: y + 6,
      color: primaryColor,
      radius: 20,
      maxRadius: 175,
      lineWidth: 6.5,
      flattenY: 0.3,
      elapsed: 0,
      duration: 0.54,
    });
    this.rings.push({
      x,
      y: centerY,
      color: primaryColor,
      radius: 16,
      maxRadius: 148,
      lineWidth: 5.5,
      flattenY: 1,
      elapsed: 0,
      duration: 0.44,
    });
    this.rings.push({
      x,
      y: centerY,
      color: accentColor,
      radius: 10,
      maxRadius: 172,
      lineWidth: 3.6,
      flattenY: 1,
      elapsed: -0.05,
      duration: 0.48,
    });

    // Radial elemental particle burst
    const shape =
      element === 'ice' || element === 'water'
        ? 'shard'
        : element === 'lightning' || element === 'wind'
          ? 'bolt'
          : element === 'earth' || element === 'wood'
            ? 'rune'
            : 'ember';
    const count = 28;
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const angle = (i * Math.PI * 2) / count + rand(-0.18, 0.18);
      const speed = rand(120, 310);
      this.particles.push({
        x: x + Math.cos(angle) * 14,
        y: centerY + Math.sin(angle) * 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - rand(20, 90),
        size: rand(3.5, 7.2),
        color: i % 3 === 0 ? accentColor : i % 2 === 0 ? primaryColor : secondaryColor,
        shape,
        gravity: -45,
        drag: 0.94,
        swayAmp: rand(12, 30),
        swayFreq: rand(3, 6),
        swayPhase: rand(0, Math.PI * 2),
        rotation: rand(0, Math.PI * 2),
        spin: rand(-7, 7),
        elapsed: 0,
        duration: rand(0.45, 0.9),
      });
    }
  }

  spawnFloatingText(x, y, text, color = '#ffe082', fontSize = 24, options = {}) {
    const variant = options.variant || 'normal';
    let targetY = y;

    // Auto-stagger recent nearby floating texts to keep numbers legible
    for (const existing of this.floatingTexts) {
      if (
        existing.elapsed < 0.18 &&
        Math.abs(existing.x - x) < 55 &&
        Math.abs(existing.y - targetY) < 26
      ) {
        targetY -= 28;
      }
    }

    const duration =
      options.duration ||
      (variant === 'reaction'
        ? 1.42
        : variant === 'perfect'
          ? 1.18
          : variant === 'crit'
            ? 1.12
            : variant === 'good'
              ? 1.0
              : 1.02);

    this.floatingTexts.push({
      x,
      y: targetY,
      vx: options.vx || 0,
      rise:
        options.rise ||
        (variant === 'reaction' ? 76 : variant === 'perfect' ? 68 : variant === 'crit' ? 64 : 56),
      text,
      color,
      fontSize,
      variant,
      elapsed: 0,
      duration,
    });
  }

  update(dt, { flashOnly = false } = {}) {
    if (this.screenFlash) {
      this.screenFlash.elapsed += dt;
      if (this.screenFlash.elapsed >= this.screenFlash.duration) {
        this.screenFlash = null;
      }
    }

    const simDt = flashOnly ? dt * 0.12 : dt;
    if (simDt <= 0) return;

    for (let i = this.groundDecals.length - 1; i >= 0; i -= 1) {
      const decal = this.groundDecals[i];
      decal.elapsed += simDt;
      decal.rotation += decal.spin * simDt;
      if (decal.spritePlayer) decal.spritePlayer.update(simDt);
      if (decal.elapsed >= decal.duration) {
        this.groundDecals.splice(i, 1);
      }
    }

    for (let i = this.spriteEffects.length - 1; i >= 0; i -= 1) {
      const fx = this.spriteEffects[i];
      fx.elapsed += simDt;
      if (fx.spritePlayer) fx.spritePlayer.update(simDt);
      if (fx.elapsed >= fx.duration) {
        this.spriteEffects.splice(i, 1);
      }
    }

    for (let i = this.impacts.length - 1; i >= 0; i -= 1) {
      const imp = this.impacts[i];
      imp.elapsed += flashOnly ? dt * 0.35 : dt;
      if (imp.spritePlayer) imp.spritePlayer.update(simDt);
      if (imp.elapsed >= imp.duration) {
        this.impacts.splice(i, 1);
      }
    }

    const dragFactor = Math.pow(0.92, simDt * 60);
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.elapsed += simDt;
      if (p.elapsed < 0) continue;
      if (p.elapsed >= p.duration) {
        this.particles.splice(i, 1);
        continue;
      }
      const stepDrag = p.drag ? Math.pow(p.drag, simDt * 60) : dragFactor;
      p.vx *= stepDrag;
      p.vy = p.vy * stepDrag + p.gravity * simDt;
      const swayX = p.swayAmp
        ? Math.sin(p.elapsed * p.swayFreq + p.swayPhase) * p.swayAmp * simDt
        : 0;
      p.x += p.vx * simDt + swayX;
      p.y += p.vy * simDt;
      p.rotation += p.spin * simDt;
    }

    for (let i = this.smokePuffs.length - 1; i >= 0; i -= 1) {
      const puff = this.smokePuffs[i];
      puff.elapsed += simDt;
      if (puff.elapsed < 0) continue;
      if (puff.elapsed >= puff.duration) {
        this.smokePuffs.splice(i, 1);
        continue;
      }
      puff.x += puff.vx * simDt;
      puff.y += puff.vy * simDt;
      puff.vx *= Math.pow(0.96, simDt * 60);
    }

    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const ring = this.rings[i];
      ring.elapsed += simDt;
      if (ring.elapsed >= ring.duration) {
        this.rings.splice(i, 1);
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const proj = this.projectiles[i];
      proj.elapsed += simDt;
      if (proj.elapsed >= proj.duration) {
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
      const txt = this.floatingTexts[i];
      txt.elapsed += simDt;
      if (txt.vx) txt.x += txt.vx * simDt;
      if (txt.elapsed >= txt.duration) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  // Layer 1 renderer (called on the ground plane beneath characters)
  renderGroundDecals(ctx) {
    if (this.groundDecals.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const decal of this.groundDecals) {
      const t = Math.max(0, Math.min(1, decal.elapsed / decal.duration));
      const windupRatio = Math.min(1, decal.elapsed / Math.max(0.05, decal.windup));
      const fadeOut = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1;
      const alpha = Math.max(0, Math.min(1, windupRatio * fadeOut));
      const scaleEase = 0.65 + 0.35 * (1 - Math.pow(1 - windupRatio, 3));

      ctx.save();
      ctx.translate(decal.x, decal.y);
      ctx.scale(1, 0.3);
      ctx.globalAlpha = alpha * 0.92;

      if (decal.spritePlayer) {
        const drew = decal.spritePlayer.draw(ctx, 0, 0, {
          scale: decal.scale * scaleEase,
          rotation: decal.rotation,
          alpha: alpha * 0.92,
          blend: 'lighter',
        });
        if (drew) {
          ctx.restore();
          continue;
        }
      }

      if (decal.style === 'ground_crack') {
        const r = decal.radius * scaleEase;
        const glow = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
        glow.addColorStop(0, decal.secondaryColor);
        glow.addColorStop(0.45, decal.color);
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = alpha * 0.52;
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // Jagged glowing fracture veins
        ctx.globalAlpha = alpha * 0.95;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const crack of decal.cracks) {
          ctx.strokeStyle = decal.color;
          ctx.lineWidth = crack.width * 2.2 * fadeOut;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          for (const seg of crack.segs) {
            ctx.lineTo(seg.x * scaleEase, seg.y * scaleEase);
          }
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = crack.width * 0.75 * fadeOut;
          ctx.stroke();
        }
      } else {
        // Perspective-flattened dual counter-rotating arcane magic circle
        const r = decal.radius * scaleEase;
        const baseGlow = ctx.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
        baseGlow.addColorStop(0, decal.secondaryColor);
        baseGlow.addColorStop(0.35, decal.color);
        baseGlow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = alpha * 0.4;
        ctx.fillStyle = baseGlow;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = alpha * 0.92;
        ctx.rotate(decal.rotation);
        ctx.strokeStyle = decal.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = decal.secondaryColor;
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Counter-rotating hexagram star
        ctx.rotate(-decal.rotation * 2.2);
        ctx.strokeStyle = decal.color;
        ctx.lineWidth = 2.6;
        for (let tri = 0; tri < 2; tri += 1) {
          ctx.beginPath();
          for (let v = 0; v < 3; v += 1) {
            const a = tri * (Math.PI / 3) + (v * Math.PI * 2) / 3;
            const px = Math.cos(a) * r * 0.78;
            const py = Math.sin(a) * r * 0.78;
            if (v === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }

        // Glowing rune notches around outer rim
        ctx.fillStyle = decal.secondaryColor;
        for (let n = 0; n < 8; n += 1) {
          const a = (n * Math.PI * 2) / 8;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }
    ctx.restore();
  }

  // Layers 2, 3, and 4 renderer (additive VFX + impact flashes + aftermath smoke/particles)
  renderVfxLayer(ctx) {
    // Layer 4 (background pass): Translucent aftermath smoke/mist puffs
    if (this.smokePuffs.length > 0) {
      ctx.save();
      for (const puff of this.smokePuffs) {
        if (puff.elapsed < 0) continue;
        const t = Math.max(0, Math.min(1, puff.elapsed / puff.duration));
        const eased = 1 - Math.pow(1 - t, 2);
        const r = puff.radius + (puff.maxRadius - puff.radius) * eased;
        const alpha = Math.sin(Math.min(1, t * 2.6) * (Math.PI / 2)) * (1 - t);

        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        const grad = ctx.createRadialGradient(puff.x, puff.y, r * 0.1, puff.x, puff.y, r);
        grad.addColorStop(0, puff.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(puff.x, puff.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // Layer 2: Core sprite sheet (black bg -> transparent via 'lighter') or enhanced Canvas fallback
    for (const fx of this.spriteEffects) {
      const t = Math.max(0, Math.min(1, fx.elapsed / fx.duration));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      const drewSprite =
        fx.spritePlayer &&
        fx.spritePlayer.draw(ctx, fx.x, fx.y, {
          scale: fx.scale || 1,
          flipX: Boolean(fx.flipX),
          alpha: 1 - t * 0.2,
          blend: 'lighter',
        });

      if (!drewSprite) {
        this.drawFallbackEffect(ctx, fx, t);
      }
      ctx.restore();
    }

    // Layer 3a: Expanding shockwave rings (+35% larger on QTE PERFECT)
    if (this.rings.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const ring of this.rings) {
        if (ring.elapsed < 0) continue;
        const t = Math.max(0, Math.min(1, ring.elapsed / ring.duration));
        const eased = 1 - Math.pow(1 - t, 3);
        const r = ring.radius + (ring.maxRadius - ring.radius) * eased;
        const alpha = (1 - t) * 0.88;

        ctx.save();
        ctx.translate(ring.x, ring.y);
        if (ring.flattenY !== 1) ctx.scale(1, ring.flattenY);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = Math.max(0.8, ring.lineWidth * (1 - t * 0.72));
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // Layer 3b: White-hot impact flash & starburst glint over struck target
    if (this.impacts.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const imp of this.impacts) {
        const t = Math.max(0, Math.min(1, imp.elapsed / imp.duration));
        const alpha = Math.pow(1 - t, 1.8);

        if (imp.spritePlayer) {
          const drew = imp.spritePlayer.draw(ctx, imp.x, imp.y, {
            scale: imp.scale * (0.75 + t * 0.45),
            alpha,
            blend: 'lighter',
          });
          if (drew) continue;
        }

        const r = imp.radius * (0.65 + t * 0.85);
        ctx.save();
        ctx.translate(imp.x, imp.y);
        ctx.globalAlpha = alpha;

        // Intense white-hot bloom core
        const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
        grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
        grad.addColorStop(0.32, 'rgba(255, 252, 232, 0.82)');
        grad.addColorStop(0.62, imp.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // Crisp 4-point impact starburst glint
        ctx.rotate(imp.angle);
        ctx.fillStyle = '#ffffff';
        const spikeLen = r * (imp.isPerfect ? 1.55 : 1.25);
        const spikeW = Math.max(2, r * 0.14 * (1 - t * 0.5));
        ctx.beginPath();
        ctx.moveTo(-spikeLen, 0);
        ctx.lineTo(-spikeW, -spikeW);
        ctx.lineTo(0, -spikeLen * 0.72);
        ctx.lineTo(spikeW, -spikeW);
        ctx.lineTo(spikeLen, 0);
        ctx.lineTo(spikeW, spikeW);
        ctx.lineTo(0, spikeLen * 0.72);
        ctx.lineTo(-spikeW, spikeW);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }
      ctx.restore();
    }

    // Companion elemental projectiles & trails
    if (this.projectiles.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const proj of this.projectiles) {
        const t = Math.max(0, Math.min(1, proj.elapsed / proj.duration));
        const eased = 1 - Math.pow(1 - t, 2);
        const arcY = -Math.sin(t * Math.PI) * 58;
        const px = proj.fromX + (proj.toX - proj.fromX) * eased;
        const py = proj.fromY + (proj.toY - proj.fromY) * eased + arcY;

        ctx.beginPath();
        for (let step = 0; step <= 6; step += 1) {
          const st = Math.max(0, t - step * 0.045);
          const se = 1 - Math.pow(1 - st, 2);
          const sx = proj.fromX + (proj.toX - proj.fromX) * se;
          const sy = proj.fromY + (proj.toY - proj.fromY) * se - Math.sin(st * Math.PI) * 58;
          if (step === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.strokeStyle = proj.color;
        ctx.globalAlpha = 0.72 * (1 - t * 0.25);
        ctx.lineWidth = proj.element === 'lightning' ? 7 : 11;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.strokeStyle = proj.secondaryColor;
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 4;
        ctx.stroke();

        const grad = ctx.createRadialGradient(px, py, 2, px, py, 22);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.35, proj.secondaryColor);
        grad.addColorStop(0.7, proj.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, 22, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Layer 4 (foreground pass): Embers, frost crystals, sparks, micro-bolts & runes
    if (this.particles.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.particles) {
        if (p.elapsed < 0) continue;
        const t = Math.max(0, Math.min(1, p.elapsed / p.duration));
        const alpha = 1 - t * t;
        const size = Math.max(0.8, p.size * (1 - t * 0.55));

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.color;

        if (p.shape === 'spark') {
          const angle = Math.atan2(p.vy, p.vx);
          const len = Math.max(size * 2.2, Math.hypot(p.vx, p.vy) * 0.04);
          ctx.translate(p.x, p.y);
          ctx.rotate(angle);
          ctx.lineWidth = Math.max(1.2, size * 0.55);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-len, 0);
          ctx.lineTo(len * 0.4, 0);
          ctx.stroke();
        } else if (p.shape === 'shard') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.beginPath();
          ctx.moveTo(0, -size * 1.5);
          ctx.lineTo(size * 0.72, 0);
          ctx.lineTo(0, size * 1.5);
          ctx.lineTo(-size * 0.72, 0);
          ctx.closePath();
          ctx.fill();
        } else if (p.shape === 'bolt') {
          const angle = Math.atan2(p.vy, p.vx);
          const len = size * 2.8;
          ctx.translate(p.x, p.y);
          ctx.rotate(angle);
          ctx.lineWidth = Math.max(1.5, size * 0.45);
          ctx.beginPath();
          ctx.moveTo(-len, 0);
          ctx.lineTo(-len * 0.3, -size * 0.7);
          ctx.lineTo(len * 0.3, size * 0.7);
          ctx.lineTo(len, 0);
          ctx.stroke();
        } else if (p.shape === 'rune') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          const outer = size * 1.65;
          const inner = size * 0.42;
          ctx.beginPath();
          for (let k = 0; k < 8; k += 1) {
            const rad = k % 2 === 0 ? outer : inner;
            const a = (k * Math.PI) / 4;
            if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  // Enhanced multi-pass Canvas procedural fallbacks for Layer 2 (when VFX sprite sheets are absent)
  drawFallbackEffect(ctx, fx, t) {
    const fade = 1 - t;
    const expand = 0.55 + t * 0.92;
    const sc = fx.scale || 1;
    ctx.save();
    ctx.translate(fx.x, fx.y);
    ctx.scale((fx.flipX ? -1 : 1) * sc, sc);

    if (fx.type === 'thunder') {
      // Plasma column glow
      ctx.globalAlpha = fade;
      const beamGrad = ctx.createLinearGradient(0, -400, 0, 24);
      beamGrad.addColorStop(0, 'rgba(130, 220, 255, 0)');
      beamGrad.addColorStop(0.28, fx.color || '#64d2ff');
      beamGrad.addColorStop(0.88, '#dff6ff');
      beamGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(-30 * fade, -400, 60 * fade, 424);

      // Primary jagged lightning bolt
      const mainPts = [
        [0, -400],
        [-28, -305],
        [24, -225],
        [-22, -148],
        [18, -74],
        [-4, 14],
      ];
      ctx.strokeStyle = fx.color || '#64d2ff';
      ctx.lineWidth = 12 * fade;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      mainPts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.6 * fade;
      ctx.stroke();

      // Secondary crackling forks
      ctx.strokeStyle = fx.secondaryColor || '#dff6ff';
      ctx.lineWidth = 2.6 * fade;
      ctx.beginPath();
      ctx.moveTo(24, -225);
      ctx.lineTo(64, -182);
      ctx.lineTo(48, -138);
      ctx.moveTo(-22, -148);
      ctx.lineTo(-68, -112);
      ctx.lineTo(-50, -68);
      ctx.moveTo(18, -74);
      ctx.lineTo(54, -42);
      ctx.stroke();

      // Ground scorch flare
      const scGrad = ctx.createRadialGradient(0, 12, 4, 0, 12, 108 * expand);
      scGrad.addColorStop(0, '#ffffff');
      scGrad.addColorStop(0.35, fx.color || '#64d2ff');
      scGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.scale(1, 0.32);
      ctx.fillStyle = scGrad;
      ctx.beginPath();
      ctx.arc(0, 36, 108 * expand, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (fx.type === 'shield') {
      const pulse = Math.sin(t * Math.PI);
      ctx.globalAlpha = pulse;
      const cy = -74;
      const shieldGrad = ctx.createRadialGradient(0, cy, 12, 0, cy, 104 * expand);
      shieldGrad.addColorStop(0, 'rgba(255, 240, 180, 0)');
      shieldGrad.addColorStop(0.62, fx.color || 'rgba(255, 212, 96, 0.45)');
      shieldGrad.addColorStop(1, 'rgba(255, 248, 210, 0.92)');
      ctx.fillStyle = shieldGrad;
      ctx.beginPath();
      ctx.arc(0, cy, 92, 0, Math.PI * 2);
      ctx.fill();

      // Hexagonal energy lattice
      ctx.strokeStyle = '#fff6cc';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3 + t * 1.1;
        const hx = Math.cos(a) * 68;
        const hy = cy + Math.sin(a) * 68;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();

      // Tilted orbiting halo ribbons
      ctx.save();
      ctx.translate(0, cy);
      ctx.rotate(-0.4 + t * 2.2);
      ctx.scale(1, 0.38);
      ctx.strokeStyle = fx.color || '#ffe082';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 102, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (fx.type === 'frost_nova') {
      ctx.globalAlpha = fade;
      // Central erupting crystal pillar
      const pillarH = 220 * Math.min(1, t * 2.8) * (0.85 + fade * 0.15);
      const pillarGrad = ctx.createLinearGradient(0, 10, 0, -pillarH);
      pillarGrad.addColorStop(0, '#e8fbff');
      pillarGrad.addColorStop(0.55, fx.color || '#7ae7ff');
      pillarGrad.addColorStop(1, 'rgba(122, 231, 255, 0)');
      ctx.fillStyle = pillarGrad;
      ctx.beginPath();
      ctx.moveTo(-42 * fade, 12);
      ctx.lineTo(-18 * fade, -pillarH * 0.86);
      ctx.lineTo(0, -pillarH);
      ctx.lineTo(22 * fade, -pillarH * 0.82);
      ctx.lineTo(44 * fade, 12);
      ctx.closePath();
      ctx.fill();

      // Rotating 6-point snowflake lattice & shards
      ctx.save();
      ctx.translate(0, -56);
      ctx.rotate(t * 0.9);
      ctx.strokeStyle = '#e8fbff';
      ctx.lineWidth = 4.2 * fade;
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3;
        const tipX = Math.cos(a) * 116 * expand;
        const tipY = Math.sin(a) * 86 * expand;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();

        // Crystal side barbs
        const mx = Math.cos(a) * 72 * expand;
        const my = Math.sin(a) * 52 * expand;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a + 0.8) * 26 * fade, my + Math.sin(a + 0.8) * 20 * fade);
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a - 0.8) * 26 * fade, my + Math.sin(a - 0.8) * 20 * fade);
        ctx.stroke();
      }
      ctx.restore();

      ctx.strokeStyle = fx.color || '#7ae7ff';
      ctx.lineWidth = 3.2 * fade;
      ctx.beginPath();
      ctx.ellipse(0, -18, 122 * expand, 42 * expand, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.type === 'arrow_rain') {
      ctx.globalAlpha = fade;
      for (let i = -3; i <= 3; i += 1) {
        const progress = Math.min(1, t * 1.45 - Math.abs(i) * 0.05);
        if (progress <= 0) continue;
        const sx = i * 24 - 96 + progress * 136;
        const sy = -260 + progress * 266 + Math.abs(i) * 12;

        // Luminous arrow trail
        ctx.strokeStyle = fx.color || '#7cffb2';
        ctx.lineWidth = 5.2 * fade;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx - 56, sy - 74);
        ctx.lineTo(sx, sy);
        ctx.stroke();

        // White-hot shaft core
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.1 * fade;
        ctx.beginPath();
        ctx.moveTo(sx - 34, sy - 44);
        ctx.lineTo(sx + 4, sy + 5);
        ctx.stroke();
      }

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3 * fade;
      ctx.beginPath();
      ctx.arc(0, -52, 62 * expand, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.type === 'fire_burst') {
      ctx.globalAlpha = fade;
      // Outer crimson/orange inferno sphere
      const fireGrad = ctx.createRadialGradient(0, -64, 8, 0, -64, 142 * expand);
      fireGrad.addColorStop(0, '#fff9d1');
      fireGrad.addColorStop(0.28, '#ffd15c');
      fireGrad.addColorStop(0.58, fx.color || '#ff7b24');
      fireGrad.addColorStop(1, 'rgba(255, 40, 0, 0)');
      ctx.fillStyle = fireGrad;
      ctx.beginPath();
      ctx.arc(0, -64, 142 * expand, 0, Math.PI * 2);
      ctx.fill();

      // Rising swirling flame column tongues
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3 + t * 2.1;
        const fxX = Math.cos(a) * 54 * expand;
        const fxY = -44 - t * 88 - Math.abs(Math.sin(a)) * 36;
        const fg = ctx.createRadialGradient(fxX, fxY, 2, fxX, fxY, 44 * fade);
        fg.addColorStop(0, '#fff4b8');
        fg.addColorStop(0.5, fx.color || '#ff6d1f');
        fg.addColorStop(1, 'rgba(255, 50, 0, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(fxX, fxY, Math.max(2, 44 * fade), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Multi-pass energy crescent slash
      ctx.globalAlpha = fade;
      ctx.translate(0, -62);
      ctx.rotate(-0.55 + t * 0.92);
      ctx.lineCap = 'round';

      // Pass 1: wide outer bloom crescent
      ctx.strokeStyle = fx.color || '#ff9f43';
      ctx.globalAlpha = fade * 0.48;
      ctx.lineWidth = 42 * fade;
      ctx.beginPath();
      ctx.arc(0, 0, 90 * expand, -Math.PI * 0.72, Math.PI * 0.28);
      ctx.stroke();

      // Pass 2: saturated blade arc
      ctx.strokeStyle = fx.color || '#ff9f43';
      ctx.globalAlpha = fade * 0.92;
      ctx.lineWidth = 22 * fade;
      ctx.beginPath();
      ctx.arc(0, 0, 90 * expand, -Math.PI * 0.66, Math.PI * 0.24);
      ctx.stroke();

      // Pass 3: white-hot razor leading edge
      ctx.strokeStyle = '#fffce0';
      ctx.globalAlpha = fade;
      ctx.lineWidth = 7.5 * fade;
      ctx.beginPath();
      ctx.arc(0, 0, 92 * expand, -Math.PI * 0.58, Math.PI * 0.2);
      ctx.stroke();
    }

    ctx.restore();
  }

  renderScreenFlash(ctx, width, height) {
    if (!this.screenFlash) return;
    const t = Math.max(0, Math.min(1, this.screenFlash.elapsed / this.screenFlash.duration));
    const alpha = this.screenFlash.alpha * Math.pow(1 - t, 1.8);
    if (alpha <= 0.005) return;

    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      width * 0.12,
      width * 0.5,
      height * 0.5,
      width * 0.72
    );
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, this.screenFlash.color);
    grad.addColorStop(1, this.screenFlash.color);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  renderFloatingLayer(ctx, drawCrispText) {
    for (const item of this.floatingTexts) {
      const t = Math.max(0, Math.min(1, item.elapsed / item.duration));
      const yOffset = -Math.pow(t, 0.78) * item.rise;
      const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;

      let scale = 1;
      if (item.variant === 'reaction') {
        if (t < 0.1) {
          scale = 0.4 + (t / 0.1) * 1.02;
        } else if (t < 0.24) {
          scale = 1.42 - ((t - 0.1) / 0.14) * 0.38;
        } else {
          scale = 1.04;
        }
      } else if (t < 0.11) {
        scale = 0.5 + (t / 0.11) * 0.78;
      } else if (t < 0.24) {
        scale = 1.28 - ((t - 0.11) / 0.13) * 0.28;
      }

      ctx.save();
      ctx.translate(Math.round(item.x), Math.round(item.y + yOffset));
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.max(0, alpha);

      if (item.variant === 'reaction') {
        ctx.shadowColor = item.color || 'rgba(255, 224, 92, 0.95)';
        ctx.shadowBlur = 18;
      } else if (item.variant === 'perfect' || item.variant === 'crit') {
        ctx.shadowColor =
          item.variant === 'perfect' ? 'rgba(255, 224, 92, 0.95)' : 'rgba(255, 196, 61, 0.85)';
        ctx.shadowBlur = item.variant === 'perfect' ? 16 : 10;
      }

      drawCrispText(ctx, item.text, 0, 0, {
        font: `800 ${item.fontSize || 24}px ${CANVAS_FONT}`,
        fillStyle: item.color || '#ffe082',
        strokeStyle: '#000000',
        lineWidth:
          item.variant === 'reaction'
            ? 4.2
            : item.variant === 'perfect'
              ? 3.8
              : item.variant === 'crit'
                ? 3.2
                : 2.8,
        textAlign: 'center',
      });
      ctx.restore();
    }
  }
}
