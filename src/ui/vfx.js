import { VFX_ELEMENT_PRESETS } from '../data/skills.js';
import { SpritePlayer } from './spritePlayer.js';

const CANVAS_FONT = '"Be Vietnam Pro", "Segoe UI", "Roboto", Arial, sans-serif';
const MAX_PARTICLES = 260;

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export class VfxSystem {
  constructor(assetLoader = null) {
    this.assetLoader = assetLoader;
    this.spriteEffects = [];
    this.particles = [];
    this.rings = [];
    this.projectiles = [];
    this.floatingTexts = [];
    this.screenFlash = null;
  }

  clear() {
    this.spriteEffects = [];
    this.particles = [];
    this.rings = [];
    this.projectiles = [];
    this.floatingTexts = [];
    this.screenFlash = null;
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
  }) {
    const entry = this.assetLoader ? this.assetLoader.getVfx(vfxKey) : null;
    const hasMeta = entry && entry.meta && entry.loaded;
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

    const boostScale = scale * (isPerfect ? 1.18 : 1) * (isCrit ? 1.08 : 1);

    this.spriteEffects.push({
      type: vfxType,
      x,
      y,
      color,
      scale: boostScale,
      elapsed: 0,
      duration,
      spritePlayer,
    });

    const preset = VFX_ELEMENT_PRESETS[vfxType] || VFX_ELEMENT_PRESETS.slash;
    const boostMult = (isPerfect ? 1.45 : 1) * (isCrit ? 1.2 : 1) * (isUltimate ? 1.35 : 1);
    const count = Math.min(64, Math.round(preset.count * boostMult));
    const originY = vfxType === 'shield' ? y - 72 : y - 56;

    this.spawnParticles(x, originY, preset, color || preset.ringColor, count, boostMult);

    // Expanding shockwave ring(s)
    this.rings.push({
      x,
      y: preset.groundRing ? y + 6 : originY,
      color: color || preset.ringColor,
      radius: 18 * boostScale,
      maxRadius: (preset.groundRing ? 128 : 98) * boostScale,
      lineWidth: (isUltimate || isPerfect ? 6 : 4),
      flattenY: preset.groundRing ? 0.34 : 1,
      elapsed: 0,
      duration: isUltimate ? 0.48 : 0.36,
    });

    if (isPerfect || isCrit || isUltimate) {
      this.rings.push({
        x,
        y: originY,
        color: '#fff4b8',
        radius: 12,
        maxRadius: 122 * boostScale,
        lineWidth: 3.2,
        flattenY: 1,
        elapsed: -0.04,
        duration: 0.42,
      });
    }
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
      maxRadius: 128,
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
      maxRadius: 96,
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

    for (let i = this.spriteEffects.length - 1; i >= 0; i -= 1) {
      const fx = this.spriteEffects[i];
      fx.elapsed += simDt;
      if (fx.spritePlayer) fx.spritePlayer.update(simDt);
      if (fx.elapsed >= fx.duration) {
        this.spriteEffects.splice(i, 1);
      }
    }

    const dragFactor = Math.pow(0.92, simDt * 60);
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.elapsed += simDt;
      if (p.elapsed >= p.duration) {
        this.particles.splice(i, 1);
        continue;
      }
      const stepDrag = p.drag ? Math.pow(p.drag, simDt * 60) : dragFactor;
      p.vx *= stepDrag;
      p.vy = p.vy * stepDrag + p.gravity * simDt;
      p.x += p.vx * simDt;
      p.y += p.vy * simDt;
      p.rotation += p.spin * simDt;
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

  renderVfxLayer(ctx) {
    // 1. Sprite or procedural geometric skill effects
    for (const fx of this.spriteEffects) {
      const t = Math.max(0, Math.min(1, fx.elapsed / fx.duration));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      const drewSprite =
        fx.spritePlayer &&
        fx.spritePlayer.draw(ctx, fx.x, fx.y, {
          scale: fx.scale || 1,
          alpha: 1 - t * 0.25,
          blend: 'lighter',
        });

      if (!drewSprite) {
        this.drawFallbackEffect(ctx, fx, t);
      }
      ctx.restore();
    }

    // 2. Expanding shockwave rings
    if (this.rings.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const ring of this.rings) {
        if (ring.elapsed < 0) continue;
        const t = Math.max(0, Math.min(1, ring.elapsed / ring.duration));
        const eased = 1 - Math.pow(1 - t, 3);
        const r = ring.radius + (ring.maxRadius - ring.radius) * eased;
        const alpha = (1 - t) * 0.85;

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

    // 3. Companion elemental projectiles & trails
    if (this.projectiles.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const proj of this.projectiles) {
        const t = Math.max(0, Math.min(1, proj.elapsed / proj.duration));
        const eased = 1 - Math.pow(1 - t, 2);
        const arcY = -Math.sin(t * Math.PI) * 58;
        const px = proj.fromX + (proj.toX - proj.fromX) * eased;
        const py = proj.fromY + (proj.toY - proj.fromY) * eased + arcY;

        // Tapered glowing trail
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

        // Inner white-hot streak
        ctx.strokeStyle = proj.secondaryColor;
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 4;
        ctx.stroke();

        // Core orb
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

    // 4. Elemental particles
    if (this.particles.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.particles) {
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
          ctx.moveTo(0, -size * 1.45);
          ctx.lineTo(size * 0.68, 0);
          ctx.lineTo(0, size * 1.45);
          ctx.lineTo(-size * 0.68, 0);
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
          // Soft glowing ember
          ctx.beginPath();
          ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  drawFallbackEffect(ctx, fx, t) {
    const fade = 1 - t;
    const expand = 0.55 + t * 0.9;
    ctx.save();
    ctx.translate(fx.x, fx.y);

    if (fx.type === 'thunder') {
      ctx.globalAlpha = fade;
      const beamGrad = ctx.createLinearGradient(0, -360, 0, 20);
      beamGrad.addColorStop(0, 'rgba(130, 220, 255, 0)');
      beamGrad.addColorStop(0.3, '#88d8ff');
      beamGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(-20 * fade, -360, 40 * fade, 380);

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.5 * fade;
      ctx.beginPath();
      ctx.moveTo(0, -360);
      ctx.lineTo(-24, -260);
      ctx.lineTo(20, -170);
      ctx.lineTo(-14, -84);
      ctx.lineTo(4, 12);
      ctx.stroke();

      ctx.strokeStyle = fx.color || '#64d2ff';
      ctx.lineWidth = 3.2 * fade;
      ctx.beginPath();
      ctx.ellipse(0, 12, 96 * expand, 30 * expand, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.type === 'shield') {
      ctx.globalAlpha = Math.sin(t * Math.PI);
      const shieldGrad = ctx.createRadialGradient(0, -70, 12, 0, -70, 96 * expand);
      shieldGrad.addColorStop(0, 'rgba(255, 240, 180, 0)');
      shieldGrad.addColorStop(0.65, fx.color || 'rgba(255, 212, 96, 0.45)');
      shieldGrad.addColorStop(1, 'rgba(255, 240, 180, 0.9)');
      ctx.fillStyle = shieldGrad;
      ctx.beginPath();
      ctx.arc(0, -70, 88, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff5cc';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (fx.type === 'frost_nova') {
      ctx.globalAlpha = fade;
      ctx.strokeStyle = fx.color || '#7ae7ff';
      ctx.lineWidth = 5 * fade;
      for (let i = 0; i < 8; i += 1) {
        const a = (i * Math.PI) / 4 + t * 0.4;
        ctx.beginPath();
        ctx.moveTo(0, -48);
        ctx.lineTo(Math.cos(a) * 118 * expand, -48 + Math.sin(a) * 74 * expand);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(0, -24, 112 * expand, 42 * expand, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.type === 'arrow_rain') {
      ctx.globalAlpha = fade;
      ctx.strokeStyle = fx.color || '#7cffb2';
      ctx.lineWidth = 3.6;
      for (let i = -2; i <= 2; i += 1) {
        const sx = i * 28 - 90 + t * 130;
        const sy = -220 + t * 230 + Math.abs(i) * 14;
        ctx.beginPath();
        ctx.moveTo(sx - 34, sy - 42);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6 * fade;
      ctx.beginPath();
      ctx.arc(0, -48, 56 * expand, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.type === 'fire_burst') {
      ctx.globalAlpha = fade;
      const fireGrad = ctx.createRadialGradient(0, -56, 6, 0, -56, 134 * expand);
      fireGrad.addColorStop(0, '#fff7cc');
      fireGrad.addColorStop(0.38, fx.color || '#ff8a2a');
      fireGrad.addColorStop(1, 'rgba(255, 60, 10, 0)');
      ctx.fillStyle = fireGrad;
      ctx.beginPath();
      ctx.arc(0, -56, 134 * expand, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = fade;
      ctx.translate(0, -56);
      ctx.rotate(-0.5 + t * 0.8);
      ctx.strokeStyle = fx.color || '#ff9f43';
      ctx.lineWidth = 24 * fade;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 84 * expand, -Math.PI * 0.65, Math.PI * 0.25);
      ctx.stroke();

      ctx.strokeStyle = '#fff9d6';
      ctx.lineWidth = 8 * fade;
      ctx.beginPath();
      ctx.arc(0, 0, 84 * expand, -Math.PI * 0.58, Math.PI * 0.2);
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
        ctx.shadowColor = item.variant === 'perfect' ? 'rgba(255, 224, 92, 0.95)' : 'rgba(255, 196, 61, 0.85)';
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
