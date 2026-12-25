import { STAGE_CONFIG } from '../data/classes.js';

const CANVAS_FONT = '"Be Vietnam Pro", "Segoe UI", "Roboto", Arial, sans-serif';

const STATUS_BADGE_MAP = {
  freeze: { icon: '❄', label: 'Đóng Băng', color: '#78eaff', bg: 'rgba(30, 120, 175, 0.82)' },
  superconduct: { icon: '⚡', label: 'Siêu Dẫn', color: '#d7a8ff', bg: 'rgba(98, 45, 165, 0.82)' },
  burn: { icon: '🔥', label: 'Đốt', color: '#ff9652', bg: 'rgba(150, 48, 16, 0.82)' },
  bleed: { icon: '🩸', label: 'Xuất Huyết', color: '#fb7185', bg: 'rgba(145, 22, 46, 0.85)' },
  poison: { icon: '☠', label: 'Độc', color: '#8dff5e', bg: 'rgba(34, 98, 32, 0.82)' },
  stun: { icon: '⚡', label: 'Choáng', color: '#ffeb3b', bg: 'rgba(130, 102, 16, 0.82)' },
  armor_break: { icon: '💔', label: 'Phá Giáp', color: '#ff8a80', bg: 'rgba(135, 34, 34, 0.82)' },
  shield: { icon: '🛡', label: 'Khiên', color: '#ffe082', bg: 'rgba(128, 96, 22, 0.82)' },
  crit_buff: { icon: '👁', label: 'Bạo', color: '#80ffbf', bg: 'rgba(20, 110, 74, 0.82)' },
  evasion_buff: { icon: '💨', label: 'Ảnh Bộ', color: '#38bdf8', bg: 'rgba(14, 92, 138, 0.84)' },
  taunt: { icon: '🛡', label: 'Khiêu Khích', color: '#fbbf24', bg: 'rgba(146, 64, 14, 0.9)' },
  def_buff: { icon: '🔰', label: '+Thủ', color: '#93c5fd', bg: 'rgba(30, 58, 138, 0.86)' },
  slow: { icon: '❄️', label: 'Chậm', color: '#7dd3fc', bg: 'rgba(14, 116, 144, 0.86)' },
  atk_down: { icon: '⬇', label: 'Giảm Công', color: '#60a5fa', bg: 'rgba(30, 64, 175, 0.86)' },
  broken: { icon: '💥', label: 'Vỡ Giáp +50%', color: '#fde047', bg: 'rgba(133, 77, 14, 0.92)' },
};

function createAmbientParticles(count = 28) {
  const particles = [];
  for (let i = 0; i < count; i += 1) {
    particles.push({
      x: (i * 97) % STAGE_CONFIG.width,
      y: 80 + ((i * 61) % 480),
      size: 1.5 + (i % 4) * 0.9,
      speedX: -8 + (i % 5) * 4,
      speedY: -12 - (i % 4) * 5,
      phase: i * 0.7,
      hue: i % 3 === 0 ? '#ffe08a' : i % 3 === 1 ? '#9ad7ff' : '#d6a4ff',
    });
  }
  return particles;
}

function createStarField(count = 54) {
  const stars = [];
  for (let i = 0; i < count; i += 1) {
    stars.push({
      x: ((i * 193) % 1240) + 20,
      y: ((i * 71) % 250) + 18,
      r: 0.7 + (i % 3) * 0.65,
      twinkle: i * 1.13,
    });
  }
  return stars;
}

export class BattleRenderer {
  constructor(canvas, assetLoader) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.assetLoader = assetLoader;
    this.width = STAGE_CONFIG.width;
    this.height = STAGE_CONFIG.height;
    this.dpr = 1;
    this.ambientParticles = createAmbientParticles(30);
    this.stars = createStarField(54);
    this.syncResolution();
  }

  syncResolution() {
    const nextDpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2.5));
    const targetW = Math.round(this.width * nextDpr);
    const targetH = Math.round(this.height * nextDpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH || this.dpr !== nextDpr) {
      this.dpr = nextDpr;
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
    }
  }

  drawCrispText(ctx, text, x, y, options = {}) {
    const {
      font = `700 13px ${CANVAS_FONT}`,
      fillStyle = '#f6edd8',
      strokeStyle = '#000000',
      lineWidth = 2.2,
      textAlign = 'center',
      textBaseline = 'alphabetic',
    } = options;
    const rx = Math.round(x);
    const ry = Math.round(y);
    ctx.font = font;
    ctx.textAlign = textAlign;
    ctx.textBaseline = textBaseline;
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = strokeStyle;
    ctx.strokeText(text, rx, ry);
    ctx.fillStyle = fillStyle;
    ctx.fillText(text, rx, ry);
  }

  render(state, elapsedTime = 0) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    const shake = state.cameraShake || { x: 0, y: 0 };
    if (shake.x || shake.y) {
      ctx.translate(shake.x, shake.y);
    }

    // Layer 1: Stage background (bg)
    this.drawBackground(ctx, state.stage, elapsedTime);

    // Layer 2: Ground shadows & target rings + VFX Layer 1 (Ground Decals under feet)
    this.drawShadows(ctx, state, elapsedTime);
    if (state.vfxSystem && typeof state.vfxSystem.renderGroundDecals === 'function') {
      state.vfxSystem.renderGroundDecals(ctx);
    }

    // Layer 3: Wings & Rear Auras (wings)
    this.drawWingsAndAuras(ctx, state, elapsedTime);

    // Layer 4: Characters, Companion & Enemies (depth-sorted by y)
    this.drawEntities(ctx, state, elapsedTime);

    // Layer 5: Skill & elemental VFX (additive blending)
    if (state.vfxSystem) {
      state.vfxSystem.renderVfxLayer(ctx);
      state.vfxSystem.renderScreenFlash(ctx, this.width, this.height);
    } else {
      this.drawVfxEffects(ctx, state.activeVfx || []);
    }

    // Layer 6: Floating damage numbers & callouts (PERFECT / CRIT / preview labels)
    if (state.vfxSystem) {
      state.vfxSystem.renderFloatingLayer(ctx, (c, text, x, y, opts) =>
        this.drawCrispText(c, text, x, y, opts)
      );
    } else {
      this.drawFloatingTexts(ctx, state.floatingTexts || []);
    }

    ctx.restore();
  }

  // Layer 1: Background
  drawBackground(ctx, stage, time) {
    const bgEntry = this.assetLoader && stage ? this.assetLoader.getBackground(stage.bgKey) : null;
    if (bgEntry && bgEntry.loaded && bgEntry.image) {
      ctx.drawImage(bgEntry.image, 0, 0, this.width, this.height);
      if (stage && stage.bgKey === 'volcano_sanctum') {
        this.drawVolcanoEmbers(ctx, time);
      }
      if (stage && stage.isBossStage) {
        this.drawBossStageOverlay(ctx, stage, time);
      }
      this.drawAmbientMotes(ctx, time);
      return;
    }

    const fallbackBg =
      this.assetLoader && stage && stage.fallbackBgKey
        ? this.assetLoader.getBackground(stage.fallbackBgKey)
        : null;
    if (fallbackBg && fallbackBg.loaded && fallbackBg.image) {
      ctx.save();
      if (stage.bgFilter && 'filter' in ctx) {
        ctx.filter = stage.bgFilter;
      }
      ctx.drawImage(fallbackBg.image, 0, 0, this.width, this.height);
      ctx.restore();

      if (stage.bgTint) {
        const tintGrad = ctx.createLinearGradient(0, 0, 0, this.height);
        tintGrad.addColorStop(0, stage.bgTint);
        tintGrad.addColorStop(0.65, stage.bgTint);
        tintGrad.addColorStop(1, 'rgba(6, 4, 10, 0.5)');
        ctx.fillStyle = tintGrad;
        ctx.fillRect(0, 0, this.width, this.height);
      }

      if (stage.isBossStage) {
        this.drawBossStageOverlay(ctx, stage, time);
      }
      if (stage.bgKey === 'volcano_sanctum') {
        this.drawVolcanoEmbers(ctx, time);
      }

      // Subtle atmospheric vignette for tinted stages
      const vignette = ctx.createRadialGradient(640, 360, 260, 640, 360, 760);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, stage.isBossStage ? 'rgba(18, 2, 10, 0.62)' : 'rgba(6, 4, 10, 0.42)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, this.width, this.height);

      this.drawAmbientMotes(ctx, time);
      return;
    }

    const pal = (stage && stage.bgPalette) || {
      skyTop: '#0d0c1c',
      skyMid: '#241b38',
      skyBottom: '#4a2b36',
      horizonGlow: '#d18a49',
      fog: 'rgba(130, 102, 165, 0.22)',
      groundTop: '#262030',
      groundBottom: '#131018',
      runeGlow: 'rgba(229, 181, 88, 0.38)',
    };

    const horizonY = 390;

    // Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, pal.skyTop);
    skyGrad.addColorStop(0.55, pal.skyMid);
    skyGrad.addColorStop(1, pal.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.width, horizonY);

    // Distant stars
    for (const star of this.stars) {
      const alpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(time * 2.1 + star.twinkle));
      ctx.fillStyle = `rgba(255, 245, 220, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Moon & atmospheric halo
    const moonX = 950;
    const moonY = 128;
    const moonHalo = ctx.createRadialGradient(moonX, moonY, 16, moonX, moonY, 165);
    moonHalo.addColorStop(0, 'rgba(255, 236, 179, 0.5)');
    moonHalo.addColorStop(0.45, 'rgba(230, 166, 98, 0.16)');
    moonHalo.addColorStop(1, 'rgba(230, 166, 98, 0)');
    ctx.fillStyle = moonHalo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 165, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff0c7';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(218, 186, 128, 0.25)';
    ctx.beginPath();
    ctx.arc(moonX - 10, moonY - 8, 12, 0, Math.PI * 2);
    ctx.arc(moonX + 14, moonY + 12, 8, 0, Math.PI * 2);
    ctx.fill();

    // Horizon glow
    const hGlow = ctx.createRadialGradient(640, horizonY, 20, 640, horizonY, 560);
    hGlow.addColorStop(0, pal.horizonGlow);
    hGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = hGlow;
    ctx.fillRect(0, horizonY - 220, this.width, 240);
    ctx.restore();

    // Distant mountain ridge
    ctx.fillStyle = '#1b1429';
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(0, 318);
    ctx.lineTo(130, 255);
    ctx.lineTo(260, 305);
    ctx.lineTo(395, 240);
    ctx.lineTo(540, 298);
    ctx.lineTo(680, 258);
    ctx.lineTo(830, 286);
    ctx.lineTo(970, 232);
    ctx.lineTo(1110, 292);
    ctx.lineTo(1280, 248);
    ctx.lineTo(1280, horizonY);
    ctx.closePath();
    ctx.fill();

    // Distant gothic citadel silhouette
    ctx.fillStyle = '#140f20';
    const castleX = 560;
    ctx.fillRect(castleX, 278, 160, 112);
    ctx.fillRect(castleX + 14, 236, 26, 52);
    ctx.fillRect(castleX + 66, 206, 32, 82);
    ctx.fillRect(castleX + 122, 242, 24, 48);
    ctx.beginPath();
    ctx.moveTo(castleX + 14, 236);
    ctx.lineTo(castleX + 27, 202);
    ctx.lineTo(castleX + 40, 236);
    ctx.moveTo(castleX + 66, 206);
    ctx.lineTo(castleX + 82, 162);
    ctx.lineTo(castleX + 98, 206);
    ctx.moveTo(castleX + 122, 242);
    ctx.lineTo(castleX + 134, 208);
    ctx.lineTo(castleX + 146, 242);
    ctx.fill();

    // Lit citadel windows
    ctx.fillStyle = '#ffcf70';
    ctx.fillRect(castleX + 78, 232, 8, 14);
    ctx.fillRect(castleX + 23, 258, 6, 10);
    ctx.fillRect(castleX + 131, 262, 6, 10);

    // Side ruined pillars & ancient forest silhouettes
    this.drawSideRuins(ctx, horizonY);

    // Fog band along horizon
    const fogGrad = ctx.createLinearGradient(0, horizonY - 56, 0, horizonY + 42);
    fogGrad.addColorStop(0, 'rgba(0,0,0,0)');
    fogGrad.addColorStop(0.55, pal.fog);
    fogGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, horizonY - 56, this.width, 98);

    // 2.5D Stone arena floor
    const groundGrad = ctx.createLinearGradient(0, horizonY, 0, this.height);
    groundGrad.addColorStop(0, pal.groundTop);
    groundGrad.addColorStop(0.5, '#1d1725');
    groundGrad.addColorStop(1, pal.groundBottom);
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, horizonY, this.width, this.height - horizonY);

    // Perspective stone tiles
    ctx.save();
    ctx.strokeStyle = 'rgba(210, 175, 110, 0.14)';
    ctx.lineWidth = 1.2;
    const vanishX = 640;
    const vanishY = horizonY - 75;
    for (let i = -8; i <= 8; i += 1) {
      const bottomX = 640 + i * 165;
      ctx.beginPath();
      ctx.moveTo(vanishX + i * 32, horizonY);
      ctx.lineTo(bottomX, this.height);
      ctx.stroke();
    }
    const rows = [horizonY + 28, horizonY + 62, horizonY + 106, horizonY + 162, horizonY + 230];
    for (const ry of rows) {
      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.lineTo(this.width, ry);
      ctx.stroke();
    }
    ctx.restore();

    // Central ancient rune circle on floor
    ctx.save();
    ctx.translate(640, 515);
    ctx.scale(1, 0.28);
    const pulse = 0.72 + 0.28 * Math.sin(time * 2.2);
    ctx.strokeStyle = pal.runeGlow;
    ctx.globalAlpha = pulse;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 290, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 232, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(time * 0.15);
    ctx.setLineDash([18, 22]);
    ctx.beginPath();
    ctx.arc(0, 0, 260, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Top border glow on arena horizon
    ctx.strokeStyle = 'rgba(232, 184, 92, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(this.width, horizonY);
    ctx.stroke();

    // Subtle edge vignette
    const vignette = ctx.createRadialGradient(640, 360, 280, 640, 360, 760);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(6, 4, 10, 0.55)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, this.width, this.height);

    this.drawAmbientMotes(ctx, time);
  }

  drawVolcanoEmbers(ctx, time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 24; i += 1) {
      const cycle = (time * (0.28 + (i % 5) * 0.06) + i * 0.13) % 1;
      const ex = ((i * 89 + Math.sin(time * 1.4 + i) * 34) % this.width + this.width) % this.width;
      const ey = this.height - cycle * (this.height * 0.72);
      const r = 1.8 + (i % 3) * 1.2;
      ctx.globalAlpha = Math.sin(cycle * Math.PI) * 0.72;
      ctx.fillStyle = i % 3 === 0 ? '#fde047' : i % 2 === 0 ? '#fb923c' : '#ef4444';
      ctx.beginPath();
      ctx.arc(ex, ey, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const lavaGlow = ctx.createLinearGradient(0, this.height - 150, 0, this.height);
    lavaGlow.addColorStop(0, 'rgba(239, 68, 68, 0)');
    lavaGlow.addColorStop(1, 'rgba(234, 88, 12, 0.22)');
    ctx.globalAlpha = 0.7 + 0.2 * Math.sin(time * 2.2);
    ctx.fillStyle = lavaGlow;
    ctx.fillRect(0, this.height - 150, this.width, 150);
    ctx.restore();
  }

  drawBossStageOverlay(ctx, stage, time) {
    const runeColor = (stage && stage.bgPalette && stage.bgPalette.runeGlow) || 'rgba(255, 56, 92, 0.5)';
    ctx.save();
    ctx.translate(965, 536);
    ctx.scale(1, 0.28);
    const pulse = 0.68 + 0.32 * Math.sin(time * 2.8);
    ctx.strokeStyle = runeColor;
    ctx.globalAlpha = pulse;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 175, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(-time * 0.45);
    ctx.setLineDash([16, 14]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 140, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawSideRuins(ctx, horizonY) {
    ctx.fillStyle = '#181222';
    // Left broken pillar
    ctx.fillRect(72, horizonY - 178, 38, 178);
    ctx.fillRect(62, horizonY - 188, 58, 14);
    ctx.fillRect(148, horizonY - 122, 30, 122);

    // Right broken pillar
    ctx.fillRect(1148, horizonY - 196, 42, 196);
    ctx.fillRect(1138, horizonY - 206, 62, 14);
    ctx.fillRect(1082, horizonY - 108, 28, 108);

    // Subtle glowing braziers on pillars
    const flamePoints = [
      { x: 91, y: horizonY - 194 },
      { x: 1169, y: horizonY - 212 },
    ];
    for (const pt of flamePoints) {
      const glow = ctx.createRadialGradient(pt.x, pt.y, 4, pt.x, pt.y, 64);
      glow.addColorStop(0, 'rgba(255, 196, 92, 0.75)');
      glow.addColorStop(0.4, 'rgba(255, 118, 38, 0.25)');
      glow.addColorStop(1, 'rgba(255, 118, 38, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 64, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffda79';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawAmbientMotes(ctx, time) {
    ctx.save();
    for (const p of this.ambientParticles) {
      const px = ((p.x + p.speedX * time) % this.width + this.width) % this.width;
      const py = 540 - (((540 - p.y - p.speedY * time) % 440 + 440) % 440);
      const alpha = 0.2 + 0.45 * (0.5 + 0.5 * Math.sin(time * 2.5 + p.phase));
      ctx.fillStyle = p.hue;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(px, py, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Layer 2: Shadows & target rings
  drawShadows(ctx, state, time) {
    const drawShadowEllipse = (x, y, rx, ry, alpha = 0.58) => {
      const grad = ctx.createRadialGradient(x, y, rx * 0.1, x, y, rx);
      grad.addColorStop(0, `rgba(0, 0, 0, ${alpha})`);
      grad.addColorStop(0.7, `rgba(0, 0, 0, ${alpha * 0.45})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    if (state.player) {
      drawShadowEllipse(state.player.x, state.player.y + 4, 62, 18, 0.62);
      if (!state.player.isAttackingForeground) {
        this.drawPlayerEquipmentAura(ctx, state.player, time);
      } else {
        this.drawGroundRing(
          ctx,
          state.player.x,
          state.player.y + 4,
          66,
          state.player.palette.accent,
          time,
          0.35
        );
      }
    }

    if (state.companion && state.companion.fusionState !== 'merged' && state.companion.fusionState !== 'merging') {
      const compShadowR = Math.round((state.companion.renderHeight || 113) * 0.34);
      const compShadowY = state.companion.y + 3;
      drawShadowEllipse(state.companion.x, compShadowY, compShadowR, Math.round(compShadowR * 0.28), 0.46);
    }

    if (Array.isArray(state.troops)) {
      for (const troop of state.troops) {
        if (!troop) continue;
        drawShadowEllipse(troop.x, troop.y + 4, 48 * troop.scale, 14 * troop.scale, troop.isDefeated ? 0.2 : 0.35);
      }
    }

    if (Array.isArray(state.enemies)) {
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0) continue;
        const isSelected = enemy.id === state.selectedEnemyId;
        drawShadowEllipse(enemy.x, enemy.y + 4, 54 * enemy.scale, 16 * enemy.scale, 0.58);
        if (isSelected) {
          this.drawTargetReticle(ctx, enemy.x, enemy.y + 4, 64 * enemy.scale, time);
        }
      }
    }
  }

  drawGroundRing(ctx, x, y, radius, color, time, baseAlpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.28);
    ctx.strokeStyle = color;
    ctx.globalAlpha = baseAlpha + 0.14 * Math.sin(time * 3);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawTargetReticle(ctx, x, y, radius, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.3);
    const pulse = 1 + 0.05 * Math.sin(time * 6);
    ctx.scale(pulse, pulse);
    ctx.strokeStyle = '#ff5b47';
    ctx.lineWidth = 4.5;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffe082';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([14, 10]);
    ctx.rotate(time * 1.4);
    ctx.beginPath();
    ctx.arc(0, 0, radius + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Layer 3: Wings & Rear Auras (companion halo is drawn on its own aerial layer inside drawEntities)
  drawWingsAndAuras(ctx, state, time) {
    const heroForeground = Boolean(state.player && state.player.isAttackingForeground);
    const heroFusion = this.getHeroFusionRenderConfig(state.player, state.companion);

    if (state.player && !heroForeground && !heroFusion?.hasAssimilationSprite) {
      this.drawPlayerWings(ctx, state.player, state.wingsPlayer, time);
    }

    if (Array.isArray(state.enemies)) {
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0 || !enemy.isBoss) continue;
        this.drawBossAura(ctx, enemy, time);
      }
    }
  }

  // Layer 1 (under feet): Weapon Enhancement & Rarity Magic Circle Aura
  drawPlayerEquipmentAura(ctx, player, time) {
    if (!player) return;
    const x = player.x;
    const y = player.y + 4;
    const visual = player.weaponVisual;
    const style = visual?.auraStyle || 'faint';
    const rarity = visual?.rarity || {
      color: player.palette?.accent || '#cbd5e1',
      secondaryColor: '#94a3b8',
    };

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.3);

    if (style === 'faint') {
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const pulse = 0.8 + 0.2 * Math.sin(time * 3.8);

    if (style === 'bright_ring') {
      const r = 74;
      const glow = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.4);
      glow.addColorStop(0, rarity.color);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.28 * pulse;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.8 * pulse;
      ctx.strokeStyle = rarity.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(time * 0.9);
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.45 * pulse;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, r - 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (style === 'rotating_purple') {
      const r = 86;
      const glow = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.5);
      glow.addColorStop(0, '#e879f9');
      glow.addColorStop(0.5, '#9333ea');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.36 * pulse;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.88;
      ctx.rotate(time * 1.25);
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#f5d0fe';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rotating arcane triangles
      ctx.rotate(-time * 2.1);
      ctx.strokeStyle = '#d8b4fe';
      ctx.lineWidth = 2.4;
      for (let tri = 0; tri < 2; tri += 1) {
        ctx.beginPath();
        for (let v = 0; v < 3; v += 1) {
          const a = tri * (Math.PI / 3) + (v * Math.PI * 2) / 3;
          const px = Math.cos(a) * r * 0.72;
          const py = Math.sin(a) * r * 0.72;
          if (v === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // double_gold_crimson (+14 ~ +15 Legendary)
    const r = 98;
    const glow = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r * 1.55);
    glow.addColorStop(0, 'rgba(255, 245, 190, 0.75)');
    glow.addColorStop(0.45, 'rgba(251, 146, 60, 0.45)');
    glow.addColorStop(0.8, 'rgba(239, 68, 68, 0.25)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.65 * pulse;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    // Outer crimson-orange ring
    ctx.save();
    ctx.rotate(-time * 1.15);
    ctx.strokeStyle = '#ef4444';
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Inner counter-rotating golden magic circle & hexagram
    ctx.save();
    ctx.rotate(time * 1.7);
    ctx.strokeStyle = '#fbbf24';
    ctx.globalAlpha = 0.96;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 2.2;
    for (let tri = 0; tri < 2; tri += 1) {
      ctx.beginPath();
      for (let v = 0; v < 3; v += 1) {
        const a = tri * (Math.PI / 3) + (v * Math.PI * 2) / 3;
        const px = Math.cos(a) * r * 0.68;
        const py = Math.sin(a) * r * 0.68;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }

    // 8 radiant rune nodes
    ctx.fillStyle = '#fde68a';
    for (let n = 0; n < 8; n += 1) {
      const a = (n * Math.PI * 2) / 8;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  drawPlayerWings(ctx, player, wingsPlayer, time) {
    if (!player) return;
    const motion = this.computeEntityMotion(player, time);
    const wingX = player.x + motion.offsetX;
    const wingY = player.y + motion.offsetY;
    const wing = player.wing || null;
    const wVis = wing?.visual || {
      scale: 0.96,
      glowColor: '#fbbf24',
      glowBlur: 18,
      spriteKey: 'angel_gold',
      style: 'seraph',
    };

    const flapScaleX = 1 + Math.sin(time * 2.8) * 0.06;
    const flapScaleY = 1 + Math.cos(time * 2.8) * 0.022;
    const flapSkew = Math.sin(time * 2.8) * 0.045;

    // Check optional custom PNG for this specific wing tier first, then spriteKey (angel_gold for tier 5)
    let customEntry = null;
    if (this.assetLoader && wing?.id) {
      const e = this.assetLoader.getWing(wing.id);
      if (e && e.loaded && e.image) customEntry = e;
    }
    const useSpriteKey =
      Boolean(wVis.spriteKey) &&
      wingsPlayer &&
      wingsPlayer.hasLoadedImage('idle');

    if (customEntry || useSpriteKey) {
      ctx.save();
      const centerX = wingX - 10 * player.scale;
      const centerY = wingY - 128 * player.scale;

      // Radiant halo behind Tier 5 sprite wings
      const haloR = 135 * player.scale * (wVis.scale || 1);
      const halo = ctx.createRadialGradient(centerX, centerY, haloR * 0.12, centerX, centerY, haloR);
      halo.addColorStop(0, 'rgba(255, 248, 200, 0.5)');
      halo.addColorStop(0.5, wVis.glowColor ? `${wVis.glowColor}55` : 'rgba(251, 191, 36, 0.28)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(centerX, centerY, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(wingX, wingY);
      ctx.transform(flapScaleX, flapSkew * 0.25, flapSkew, flapScaleY, 0, 0);
      ctx.shadowColor = wVis.glowColor || '#fbbf24';
      ctx.shadowBlur = Math.min(28, wVis.glowBlur || 20);
      if (customEntry) {
        const img = customEntry.image;
        const dw = 290 * player.scale * (wVis.scale || 1);
        const dh = dw * ((img.naturalHeight || img.height) / Math.max(1, img.naturalWidth || img.width));
        ctx.drawImage(img, -14 * player.scale - dw * 0.5, -132 * player.scale - dh * 0.5, dw, dh);
      } else {
        wingsPlayer.draw(ctx, 0, 0, {
          scale: player.scale * (wVis.scale || 0.96),
          alpha: 0.96,
        });
      }
      ctx.restore();
      return;
    }

    this.drawTieredVectorWings(
      ctx,
      wingX - 10 * player.scale,
      wingY - 122 * player.scale,
      player.scale * (wVis.scale || 0.9),
      wing,
      time
    );
  }

  drawTieredVectorWings(ctx, x, y, scale, wing, time) {
    const vis = wing?.visual || {
      span: 118,
      colorPrimary: '#f1f5f9',
      colorSecondary: '#cbd5e1',
      colorAccent: '#ffffff',
      glowColor: '#cbd5e1',
      glowBlur: 8,
      featherLayers: 4,
      style: 'simple',
    };
    const flap = Math.sin(time * 2.8) * 0.085;
    const flapScaleX = 1 + Math.sin(time * 2.8) * 0.06;
    const flapSkew = Math.sin(time * 2.8) * 0.04;
    const span = vis.span || 120;
    const layers = vis.featherLayers || 5;

    ctx.save();
    ctx.translate(x, y);
    ctx.transform(flapScaleX, 0, flapSkew, 1 + Math.cos(time * 2.8) * 0.02, 0, 0);
    ctx.scale(scale, scale);

    // Rear glow halo scaled by wing tier
    if (vis.glowBlur >= 10) {
      const hGrad = ctx.createRadialGradient(0, -10, 12, 0, -10, span * 0.95);
      hGrad.addColorStop(0, `${vis.colorAccent}66`);
      hGrad.addColorStop(0.45, `${vis.glowColor}38`);
      hGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hGrad;
      ctx.beginPath();
      ctx.arc(0, -10, span * 0.95, 0, Math.PI * 2);
      ctx.fill();
    }

    // Arcane/Seraph sacred shoulder ring on Tier 4–5
    if (vis.style === 'arcane' || vis.style === 'seraph') {
      ctx.save();
      ctx.strokeStyle = vis.glowColor;
      ctx.globalAlpha = 0.48 + 0.16 * Math.sin(time * 3.1);
      ctx.lineWidth = vis.style === 'seraph' ? 3 : 2.2;
      ctx.rotate(time * (vis.style === 'seraph' ? 0.55 : -0.45));
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(4, -22, 66, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const drawWingSide = (dir) => {
      ctx.save();
      ctx.scale(dir, 1);
      ctx.rotate(flap);
      ctx.shadowColor = vis.glowColor;
      ctx.shadowBlur = Math.min(26, vis.glowBlur || 8);

      // Upper sweeping wing ridge
      const grad = ctx.createLinearGradient(0, -45, span, 42);
      grad.addColorStop(0, vis.colorAccent);
      grad.addColorStop(0.45, vis.colorPrimary);
      grad.addColorStop(1, vis.colorSecondary);

      for (let i = 0; i < layers; i += 1) {
        const frac = layers > 1 ? i / (layers - 1) : 0;
        const len = span * (1.0 - frac * 0.46);
        const angle = -0.68 + frac * 1.18;
        const width = 22 - frac * 7;

        ctx.save();
        ctx.rotate(angle);
        ctx.fillStyle = grad;
        ctx.strokeStyle = vis.colorAccent;
        ctx.globalAlpha = 0.94 - frac * 0.08;
        ctx.lineWidth = vis.style === 'simple' ? 1.1 : 1.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        if (vis.style === 'crystal') {
          ctx.lineTo(len * 0.58, -width);
          ctx.lineTo(len, -width * 0.1);
          ctx.lineTo(len * 0.62, width * 0.6);
          ctx.lineTo(0, 7);
        } else {
          ctx.quadraticCurveTo(len * 0.55, -width, len, -width * 0.18);
          ctx.quadraticCurveTo(len * 0.55, width * 0.72, 0, 8);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Secondary inner accent plume row for Tier 2+
      if (layers >= 5) {
        const innerCount = Math.min(4, layers - 2);
        for (let j = 0; j < innerCount; j += 1) {
          const f2 = j / Math.max(1, innerCount - 1);
          const len2 = span * (0.58 - f2 * 0.22);
          const ang2 = -0.45 + f2 * 0.72;
          ctx.save();
          ctx.rotate(ang2);
          ctx.fillStyle = vis.colorAccent;
          ctx.globalAlpha = 0.55;
          ctx.beginPath();
          ctx.moveTo(4, -2);
          ctx.quadraticCurveTo(len2 * 0.5, -13, len2, 0);
          ctx.quadraticCurveTo(len2 * 0.5, 11, 4, 6);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore();
    };

    drawWingSide(-1);
    drawWingSide(1);
    ctx.restore();
  }

  // Layer 4 (foreground): Ambient energy particles & feathers orbiting the hero
  drawPlayerEquipmentParticles(ctx, player, time) {
    if (!player) return;
    const wing = player.wing;
    const wVis = player.weaponVisual;
    const wingCount = wing?.tier >= 5 ? 10 : wing?.tier >= 4 ? 7 : wing?.tier >= 3 ? 5 : wing?.tier >= 2 ? 3 : 0;
    const eqCount = wVis?.ambientParticleCount || 0;
    const total = Math.min(18, Math.max(wingCount, eqCount));
    if (total <= 0) return;

    const pType = wing?.visual?.particleType || 'dust';
    const primary = wVis?.rarity?.color || wing?.visual?.glowColor || '#fbbf24';
    const secondary = wing?.visual?.colorAccent || wVis?.rarity?.secondaryColor || '#ffffff';

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < total; i += 1) {
      const seed = i * 1.73;
      const cycle = (time * (0.38 + (i % 4) * 0.08) + i / total) % 1;
      const orbitAngle = time * (1.2 + (i % 3) * 0.35) + seed * 2.1;
      const rx = 56 + (i % 4) * 18;
      const px = player.x + Math.cos(orbitAngle) * rx;
      const py = player.y - 26 - cycle * 195 + Math.sin(orbitAngle * 1.5) * 12;
      const alpha = Math.sin(cycle * Math.PI) * (total >= 12 ? 0.92 : 0.72);
      if (alpha <= 0.05) continue;

      ctx.save();
      ctx.translate(px, py);
      ctx.globalAlpha = alpha;

      if (pType === 'gold_feather' || pType === 'rune_feather') {
        ctx.rotate(Math.sin(time * 2.5 + seed) * 0.9 + 0.4);
        ctx.fillStyle = i % 2 === 0 ? primary : secondary;
        ctx.beginPath();
        ctx.ellipse(0, 0, 7.5, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (pType === 'crystal') {
        ctx.rotate(time * 2.2 + seed);
        ctx.fillStyle = i % 2 === 0 ? primary : '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(3.8, 0);
        ctx.lineTo(0, 6);
        ctx.lineTo(-3.8, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = i % 2 === 0 ? primary : secondary;
        ctx.beginPath();
        ctx.arc(0, 0, 2.6 + (i % 3) * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  drawBossAura(ctx, boss, time) {
    const isCharging = Boolean(boss.chargingSkill);
    const auraColor = boss.bossAuraColor || '#ff385c';
    const centerX = boss.x;
    const centerY = boss.y - 128 * boss.scale;
    const pulse = 0.5 + 0.5 * Math.sin(time * (isCharging ? 8.5 : 3.2));
    const baseRadius = (isCharging ? 158 : 132) * boss.scale;

    ctx.save();
    // Pulsing dark-crimson radial glow
    const grad = ctx.createRadialGradient(
      centerX,
      centerY,
      baseRadius * 0.14,
      centerX,
      centerY,
      baseRadius * (1.28 + pulse * 0.12)
    );
    grad.addColorStop(0, isCharging ? 'rgba(255, 224, 102, 0.48)' : 'rgba(255, 56, 92, 0.34)');
    grad.addColorStop(0.5, isCharging ? 'rgba(255, 42, 82, 0.42)' : 'rgba(180, 18, 52, 0.24)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(centerX, centerY, baseRadius * 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Rotating demonic rune halo behind Boss
    ctx.translate(centerX, centerY);
    ctx.rotate(time * (isCharging ? 1.8 : 0.65));
    ctx.strokeStyle = isCharging ? '#ffe066' : auraColor;
    ctx.globalAlpha = isCharging ? 0.88 : 0.58;
    ctx.lineWidth = isCharging ? 3.5 : 2.5;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, baseRadius * 0.86, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(-time * (isCharging ? 3.0 : 1.2));
    ctx.setLineDash([]);
    ctx.strokeStyle = isCharging ? '#ff5277' : 'rgba(255, 196, 112, 0.62)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const spikes = 8;
    for (let i = 0; i < spikes; i += 1) {
      const a = (i * Math.PI * 2) / spikes;
      ctx.moveTo(Math.cos(a) * (baseRadius * 0.72), Math.sin(a) * (baseRadius * 0.72));
      ctx.lineTo(Math.cos(a) * (baseRadius * (isCharging ? 1.06 : 0.94)), Math.sin(a) * (baseRadius * (isCharging ? 1.06 : 0.94)));
    }
    ctx.stroke();

    // Rising ember sparks while Boss is charging its special skill
    if (isCharging) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 8; i += 1) {
        const phase = (time * 1.9 + i * 0.125) % 1;
        const sx = Math.sin(i * 2.1 + time * 4) * (58 * boss.scale);
        const sy = baseRadius * 0.75 - phase * baseRadius * 1.7;
        ctx.fillStyle = i % 2 === 0 ? '#ffe066' : '#ff4d6d';
        ctx.globalAlpha = (1 - phase) * 0.9;
        ctx.beginPath();
        ctx.arc(sx, sy, 4 + (1 - phase) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawElementalHalo(ctx, x, y, radius, palette, time, isFull = false) {
    ctx.save();
    ctx.translate(x, y);
    const glow = ctx.createRadialGradient(0, 0, radius * 0.2, 0, 0, radius * (isFull ? 1.85 : 1.6));
    glow.addColorStop(0, palette.accent);
    glow.addColorStop(0.45, palette.primary);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = isFull ? 0.44 + 0.16 * Math.sin(time * 7) : 0.28;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, radius * (isFull ? 1.85 : 1.6), 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = isFull ? 0.96 : 0.72;
    ctx.strokeStyle = isFull ? palette.accent : palette.secondary;
    ctx.lineWidth = isFull ? 3 : 2;
    ctx.rotate(-time * (isFull ? 2.1 : 1.1));
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.rotate(time * (isFull ? 3.8 : 2.2));
    ctx.strokeStyle = palette.accent;
    ctx.beginPath();
    for (let i = 0; i < (isFull ? 6 : 4); i += 1) {
      const a = (i * Math.PI * 2) / (isFull ? 6 : 4);
      ctx.moveTo(Math.cos(a) * (radius - 6), Math.sin(a) * (radius - 6));
      ctx.lineTo(Math.cos(a) * (radius + (isFull ? 10 : 6)), Math.sin(a) * (radius + (isFull ? 10 : 6)));
    }
    ctx.stroke();
    ctx.restore();
  }

  drawFallbackAngelWings(ctx, x, y, scale, palette, time) {
    const flap = Math.sin(time * 2.9) * 0.08;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Subtle sacred halo behind shoulders
    ctx.save();
    ctx.strokeStyle = palette.accent;
    ctx.globalAlpha = 0.25 + 0.1 * Math.sin(time * 2.4);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(6, -18, 66, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const drawWingSide = (dir) => {
      ctx.save();
      ctx.scale(dir, 1);
      ctx.rotate(flap);

      const grad = ctx.createLinearGradient(0, -40, 120, 40);
      grad.addColorStop(0, 'rgba(255, 244, 198, 0.9)');
      grad.addColorStop(0.55, 'rgba(232, 184, 78, 0.8)');
      grad.addColorStop(1, 'rgba(186, 114, 30, 0.25)');

      const feathers = [
        { len: 122, angle: -0.58, width: 22 },
        { len: 108, angle: -0.32, width: 20 },
        { len: 92, angle: -0.06, width: 18 },
        { len: 74, angle: 0.2, width: 16 },
        { len: 56, angle: 0.44, width: 14 },
      ];

      ctx.fillStyle = grad;
      ctx.strokeStyle = 'rgba(255, 248, 220, 0.65)';
      ctx.lineWidth = 1.2;

      for (const f of feathers) {
        ctx.save();
        ctx.rotate(f.angle);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(f.len * 0.55, -f.width, f.len, -f.width * 0.15);
        ctx.quadraticCurveTo(f.len * 0.55, f.width * 0.65, 0, 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    };

    drawWingSide(-1);
    drawWingSide(1);
    ctx.restore();
  }

  computeEntityMotion(entity, time, options = {}) {
    const { forceProceduralMotion = false } = options;
    const dir = entity.facing === 'left' ? -1 : 1;
    let offsetX = 0;
    let offsetY = 0;
    let scaleX = 1;
    let scaleY = 1;
    let flash = 0;
    let castGlow = 0;
    let actionFlash = 0;
    let parryFlash = 0;
    let parryColor = null;
    let rotation = 0;
    let alpha = 1;

    const sp = entity.spritePlayer;
    const anim = sp ? sp.currentAnim : 'idle';
    const progress = sp ? sp.getProgress() : 0;
    const usingSheet = Boolean(sp && typeof sp.isUsingSpriteSheet === 'function' && sp.isUsingSpriteSheet());
    const effectiveUsingSheet = forceProceduralMotion ? false : usingSheet;

    if (anim === 'attack') {
      const lunge = Math.sin(progress * Math.PI);
      const inMeleeAttack = Boolean(entity.dashState && entity.dashState.phase === 'attack');
      if (forceProceduralMotion) {
        const strike = Math.sin(Math.min(1, progress * 1.15) * Math.PI);
        if (inMeleeAttack) {
          offsetX = dir * strike * 26;
          offsetY = -lunge * 12;
          rotation = dir * strike * 0.15;
          scaleX = 1 + lunge * 0.08;
          scaleY = 1 - lunge * 0.04;
        } else {
          offsetX = dir * lunge * 34;
          offsetY = -lunge * 14;
          rotation = dir * lunge * 0.09;
          scaleX = 1 + lunge * 0.06;
          scaleY = 1 + lunge * 0.03;
        }
        actionFlash = lunge;
      } else if (inMeleeAttack) {
        offsetX = dir * lunge * 6;
        offsetY = 0;
      } else if (effectiveUsingSheet) {
        offsetX = dir * lunge * (entity.isCompanion ? 20 : 18);
        offsetY = 0;
      } else {
        offsetX = dir * lunge * (entity.isCompanion ? 85 : 88);
        offsetY = -lunge * (entity.isCompanion ? 18 : 10);
        rotation = dir * lunge * 0.08;
        scaleX = 1 + lunge * 0.06;
        scaleY = 1 - lunge * 0.03;
      }
    } else if (anim === 'cast') {
      const wave = Math.sin(progress * Math.PI);
      castGlow = wave;
      if (forceProceduralMotion) {
        offsetY = -wave * 20;
        scaleX = 1 + wave * 0.06;
        scaleY = 1 + wave * 0.07;
        actionFlash = wave * 0.85;
      } else if (entity.isCompanion) {
        offsetX = dir * wave * 165;
        offsetY = -wave * 32;
        rotation = dir * wave * 0.14;
        scaleX = 1 + wave * 0.12;
        scaleY = 1 + wave * 0.12;
      } else if (effectiveUsingSheet) {
        offsetY = -wave * 6;
      } else {
        offsetY = -wave * 14;
        scaleX = 1 + wave * 0.035;
        scaleY = 1 + wave * 0.045;
      }
    } else if (anim === 'hurt') {
      const recoil = Math.sin(progress * Math.PI);
      if (forceProceduralMotion) {
        offsetX = -dir * recoil * 24;
        offsetY = -Math.abs(Math.sin(progress * Math.PI * 2)) * 5;
        rotation = -dir * recoil * 0.11;
        flash = recoil * 0.78;
      } else {
        const mult = effectiveUsingSheet ? 0.35 : 1.0;
        offsetX = -dir * recoil * 22 * mult;
        offsetY = -Math.abs(Math.sin(progress * Math.PI * 2)) * 4 * mult;
        flash = recoil * 0.72;
        if (!effectiveUsingSheet) {
          rotation = -dir * recoil * 0.12;
        }
      }
    } else if (anim === 'death') {
      const p = Math.max(0, Math.min(1, progress));
      const fadeBase = typeof entity.deathFade === 'number' ? entity.deathFade : 1;
      if (effectiveUsingSheet) {
        alpha = fadeBase;
      } else {
        const eased = 1 - Math.pow(1 - p, 2);
        rotation = -dir * eased * 0.65;
        offsetY = eased * 24;
        scaleY = Math.max(0.55, 1 - eased * 0.38);
        scaleX = 1 + eased * 0.08;
        alpha = (p > 0.45 ? Math.max(0, 1 - (p - 0.45) / 0.55) : 1) * fadeBase;
      }
    } else {
      const phase = entity.idlePhase || 0;
      const breath = Math.sin(time * 2.8 + phase);
      const breathAmp = effectiveUsingSheet ? 0.008 : 0.018;
      scaleY = 1 + breath * breathAmp;
      scaleX = 1 - breath * (breathAmp * 0.55);
      if (forceProceduralMotion) {
        offsetY = Math.sin(time * 3.0 + phase) * 3.5;
      }
    }

    // Forward lean while dashing in for melee strike (stronger on locked assimilation sprite)
    if (entity.dashState && entity.dashState.phase === 'dash_in') {
      if (forceProceduralMotion) {
        rotation += dir * 0.11;
        scaleX *= 1.05;
        scaleY *= 0.96;
      } else {
        rotation += dir * 0.04;
      }
    } else if (forceProceduralMotion && entity.dashState && entity.dashState.phase === 'return') {
      rotation -= dir * 0.07;
    }

    // Parry / Counter motion overlay on Hero
    if (entity.parryAction && entity.parryAction.elapsed < entity.parryAction.duration) {
      const p = Math.max(
        0,
        Math.min(1, entity.parryAction.elapsed / Math.max(0.05, entity.parryAction.duration))
      );
      const wave = Math.sin(p * Math.PI);
      if (entity.parryAction.type === 'counter') {
        offsetX += dir * wave * 42;
        offsetY -= wave * 14;
        rotation += dir * wave * 0.14;
        scaleX *= 1 + wave * 0.07;
        scaleY *= 1 - wave * 0.03;
        parryFlash = wave;
        parryColor = entity.parryAction.color || '#ffe066';
      } else if (entity.parryAction.type === 'guard') {
        offsetX -= dir * wave * 10;
        rotation -= dir * wave * 0.06;
        parryFlash = wave * 0.65;
        parryColor = entity.parryAction.color || '#69f0ae';
      }
    }

    // Continuous rhythmic ~1.5s sine hovering (amplitude 4.5px) for spirit companion
    if (entity.isCompanion) {
      const phase = entity.idlePhase || 0;
      const bobY = Math.sin(time * ((Math.PI * 2) / 1.5) + phase) * 4.5;
      offsetY += bobY;
      rotation += Math.sin(time * 2.1 + phase) * 0.025;
    }

    return {
      offsetX,
      offsetY,
      scaleX,
      scaleY,
      flash,
      castGlow,
      actionFlash,
      parryFlash,
      parryColor,
      rotation,
      alpha,
    };
  }

  // Separated Fusion (Đồng Hóa) render config hook — resolves cached 5★ class×spirit transformation sprites.
  getHeroFusionRenderConfig(player, companion = null) {
    if (!player || !player.fusion || !player.fusion.active) return null;
    const spiritId = player.fusion.spiritId;
    const isMerged = !companion || companion.fusionState !== 'merging';
    const classId = player.id || player.archetype;
    const assimilationSprite =
      isMerged &&
      this.assetLoader &&
      typeof this.assetLoader.getAssimilationSprite === 'function'
        ? this.assetLoader.getAssimilationSprite(classId, spiritId)
        : null;
    const customSpriteAnims =
      spiritId && this.assetLoader && typeof this.assetLoader.getCharacterAnims === 'function'
        ? this.assetLoader.getCharacterAnims(`fusion_${spiritId}`)
        : null;
    return {
      spiritId,
      rarity: player.fusion.rarity || 3,
      element: player.fusion.element || 'fire',
      palette: player.fusion.palette || {
        primary: '#f59e0b',
        secondary: '#fde68a',
        accent: '#fffbeb',
      },
      scaleMultiplier: player.fusionVisualScale || (assimilationSprite ? 1.13 : 1.1),
      assimilationSprite,
      hasAssimilationSprite: Boolean(assimilationSprite),
      isMerged,
      customSpriteAnims,
    };
  }

  drawAssimilationSprite(ctx, sprite, x, y, options = {}) {
    if (!sprite || !sprite.canvas) return false;
    const {
      scale = 1,
      scaleX = 1,
      scaleY = 1,
      flipX = false,
      alpha = 1,
      rotation = 0,
      offsetX = 0,
      offsetY = 0,
      blend = 'source-over',
      filter = null,
    } = options;

    const dw = sprite.renderWidth;
    const dh = sprite.renderHeight;
    const drawX = -dw * sprite.anchorX;
    const drawY = -dh * sprite.anchorY;

    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.globalCompositeOperation = blend || 'source-over';
    if (filter && filter !== 'none' && 'filter' in ctx) {
      ctx.filter = filter;
    }
    ctx.translate(x + offsetX, y + offsetY);
    if (rotation) ctx.rotate(rotation);
    ctx.scale((flipX ? -1 : 1) * scale * scaleX, scale * scaleY);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sprite.canvas, 0, 0, sprite.width, sprite.height, drawX, drawY, dw, dh);
    ctx.restore();
    return true;
  }

  drawHeroFusionAuraBack(ctx, player, fusionCfg, time) {
    if (!player || !fusionCfg) return;
    const x = player.x;
    const y = player.y;
    const pal = fusionCfg.palette;
    const intensity = fusionCfg.rarity >= 5 ? 1.2 : fusionCfg.rarity >= 4 ? 1.05 : 0.9;
    const pulse = 0.8 + 0.2 * Math.sin(time * 5.2);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Perspective elemental ground circle
    ctx.save();
    ctx.translate(x, y + 4);
    ctx.scale(1, 0.3);
    const groundR = 112 * player.scale * intensity;
    const gGrad = ctx.createRadialGradient(0, 0, groundR * 0.1, 0, 0, groundR * 1.45);
    gGrad.addColorStop(0, pal.accent);
    gGrad.addColorStop(0.45, pal.primary);
    gGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.56 * pulse;
    ctx.fillStyle = gGrad;
    ctx.beginPath();
    ctx.arc(0, 0, groundR * 1.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(time * 1.9);
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, groundR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, groundR * 0.82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Rising vertical aura pillar
    const pillarW = 78 * player.scale * intensity;
    const pillarH = 265 * player.scale;
    const pillarGrad = ctx.createLinearGradient(x, y + 6, x, y - pillarH);
    pillarGrad.addColorStop(0, `${pal.primary}aa`);
    pillarGrad.addColorStop(0.55, `${pal.secondary}55`);
    pillarGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.55 * pulse;
    ctx.fillStyle = pillarGrad;
    ctx.beginPath();
    ctx.moveTo(x - pillarW, y + 6);
    ctx.quadraticCurveTo(x - pillarW * 1.18, y - pillarH * 0.45, x - pillarW * 0.45, y - pillarH);
    ctx.lineTo(x + pillarW * 0.45, y - pillarH);
    ctx.quadraticCurveTo(x + pillarW * 1.18, y - pillarH * 0.45, x + pillarW, y + 6);
    ctx.closePath();
    ctx.fill();

    // Rotating elemental sigil halo behind shoulders
    ctx.save();
    ctx.translate(x, y - 122 * player.scale);
    ctx.rotate(-time * 1.5);
    const sigilR = 96 * player.scale * intensity;
    ctx.globalAlpha = 0.66 * pulse;
    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 3.2;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, sigilR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.rotate(time * 2.8);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    const spikes = fusionCfg.rarity >= 5 ? 8 : 6;
    for (let i = 0; i < spikes; i += 1) {
      const a = (i * Math.PI * 2) / spikes;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * sigilR * 0.84, Math.sin(a) * sigilR * 0.84);
      ctx.lineTo(Math.cos(a) * sigilR * 1.08, Math.sin(a) * sigilR * 1.08);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();
  }

  drawHeroFusionParticlesFront(ctx, player, fusionCfg, time) {
    if (!player || !fusionCfg) return;
    const pal = fusionCfg.palette;
    const element = fusionCfg.element || 'fire';
    const count = fusionCfg.rarity >= 5 ? 22 : fusionCfg.rarity >= 4 ? 19 : 16;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < count; i += 1) {
      const seed = i * 2.13;
      const cycle = (time * (0.55 + (i % 4) * 0.1) + i / count) % 1;
      const orbitAngle = time * (2.1 + (i % 3) * 0.45) + seed;
      const rx = (52 + (i % 4) * 20) * player.scale;
      const px = player.x + Math.cos(orbitAngle) * rx;
      const py = player.y - 16 - cycle * 228 * player.scale + Math.sin(orbitAngle * 1.6) * 10;
      const alpha = Math.sin(cycle * Math.PI) * 0.9;
      if (alpha <= 0.05) continue;

      ctx.save();
      ctx.translate(px, py);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = i % 3 === 0 ? pal.accent : i % 2 === 0 ? pal.primary : pal.secondary;
      ctx.strokeStyle = pal.accent;

      if (element === 'ice' || element === 'water') {
        ctx.rotate(time * 2.8 + seed);
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(4.2, 0);
        ctx.lineTo(0, 7);
        ctx.lineTo(-4.2, 0);
        ctx.closePath();
        ctx.fill();
      } else if (element === 'lightning') {
        ctx.rotate(Math.sin(time * 8 + seed) * 0.9);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-4, -8);
        ctx.lineTo(3, -1);
        ctx.lineTo(-2, 2);
        ctx.lineTo(5, 9);
        ctx.stroke();
      } else if (element === 'wind') {
        ctx.rotate(-0.5 + Math.sin(time * 4 + seed) * 0.25);
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (element === 'wood') {
        ctx.rotate(Math.sin(time * 3.2 + seed) * 1.1);
        ctx.beginPath();
        ctx.ellipse(0, 0, 6.5, 3, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (element === 'earth') {
        ctx.rotate(time * 1.8 + seed);
        ctx.fillRect(-4, -4, 8, 8);
      } else {
        // fire ember droplet
        ctx.beginPath();
        ctx.arc(0, 0, 3.2 + (i % 3) * 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // Layer 4: Characters & Enemies (depth-sorted by ground y)
  drawEntities(ctx, state, time) {
    const list = [];
    if (state.companion && state.companion.fusionState !== 'merged') {
      list.push(state.companion);
    }
    if (state.player) list.push(state.player);
    if (Array.isArray(state.troops)) {
      for (const troop of state.troops) {
        if (troop) list.push(troop);
      }
    }
    if (Array.isArray(state.enemies)) {
      for (const enemy of state.enemies) {
        if (enemy.hp > 0 || enemy.isDying) list.push(enemy);
      }
    }

    const zRank = (e) => {
      if (e.isCompanion && e.fusionState === 'merging') return 3;
      if (e.isAttackingForeground) return 2;
      return 0;
    };
    list.sort((a, b) => zRank(a) - zRank(b) || a.y - b.y);

    const overheadQueue = [];
    for (const entity of list) {
      // Draw translucent afterimage trails behind dashing melee attacker
      const entityFusion =
        entity.kind === 'player' ? this.getHeroFusionRenderConfig(entity, state.companion) : null;
      if (entity.dashState && Array.isArray(entity.dashState.afterimages) && entity.dashState.afterimages.length > 0) {
        const flipX = entity.facing === 'left';
        for (const ghost of entity.dashState.afterimages) {
          if (ghost.alpha <= 0.02) continue;
          if (entityFusion?.hasAssimilationSprite) {
            this.drawAssimilationSprite(ctx, entityFusion.assimilationSprite, ghost.x, ghost.y, {
              scale: entity.scale * entityFusion.scaleMultiplier,
              flipX,
              alpha: ghost.alpha * 0.36,
              filter: entity.activeSpriteFilter || null,
            });
          } else if (entity.spritePlayer) {
            entity.spritePlayer.draw(ctx, ghost.x, ghost.y, {
              scale: entity.scale,
              flipX,
              alpha: ghost.alpha * 0.36,
              filter: entity.activeSpriteFilter || null,
            });
          }
        }
      }

      // Draw Player equipment aura + wings right behind foreground-dashing entities
      if (entity.kind === 'player' && entity.isAttackingForeground) {
        this.drawPlayerEquipmentAura(ctx, entity, time);
        if (!entityFusion?.hasAssimilationSprite) {
          this.drawPlayerWings(ctx, entity, state.wingsPlayer, time);
        }
      } else if (entity.isCompanion && entity.fusionState !== 'merging') {
        const h = entity.renderHeight || 113;
        const bobY = Math.sin(time * ((Math.PI * 2) / 1.5) + (entity.idlePhase || 0)) * 4.5;
        const isFull = entity.rage >= entity.maxRage;
        this.drawElementalHalo(
          ctx,
          entity.x,
          entity.y - Math.round(h * 0.45 * entity.scale) + bobY,
          (isFull ? h * 0.42 : h * 0.34) * entity.scale,
          entity.palette,
          time,
          isFull
        );
      }

      const coords = this.drawSingleEntity(ctx, entity, state, time);
      if (entity.kind === 'player' && entity.hp > 0) {
        this.drawPlayerEquipmentParticles(ctx, entity, time);
        if (entityFusion) {
          this.drawHeroFusionParticlesFront(ctx, entity, entityFusion, time);
        }
      }
      if (entity.isCompanion && entity.fusionState === 'merging') {
        continue;
      }
      if (entity.hp > 0 || entity.isCompanion || entity.isTroop) {
        overheadQueue.push({ entity, coords });
      }
    }

    // Separate pass for nameplates/HP bars so text stays sharp and never hides behind models
    const enemyOverheads = [];
    for (const { entity, coords } of overheadQueue) {
      if (entity.kind === 'enemy') {
        const isSelected = entity.id === state.selectedEnemyId;
        const headH = entity.headHeight || 168;
        const displayName = entity.isBoss
          ? `👑 ${entity.name}`
          : entity.isElite
            ? `✦ ${entity.name}`
            : entity.name;
        const font = `${isSelected || entity.isBoss || entity.isElite ? 700 : 600} ${entity.isBoss ? 14 : 13}px ${CANVAS_FONT}`;
        ctx.font = font;
        const textW = Math.ceil(ctx.measureText(displayName).width);
        const minHalfW = entity.isBoss ? 92 : 58;
        const halfW = Math.max(minHalfW, Math.ceil(textW / 2) + 12);
        const baseBarTopY = Math.max(158, Math.round(coords.y - headH * entity.scale - (entity.isBoss ? 36 : 46)));
        const clampedX = Math.max(halfW + 10, Math.min(this.width - halfW - 10, Math.round(coords.x)));
        enemyOverheads.push({
          entity,
          isSelected,
          x: clampedX,
          barTopY: baseBarTopY,
          halfW,
          font,
        });
      } else if (entity.isCompanion) {
        const barY = Math.round(coords.y + 6);
        const nameY = barY + 17;
        const headY = Math.round(coords.y - (entity.renderHeight || 113) * entity.scale - 8);
        this.drawCompanionRageBar(ctx, entity, Math.round(coords.x), barY, headY);
        this.drawCrispText(ctx, entity.name, Math.round(coords.x), nameY, {
          font: `700 11px ${CANVAS_FONT}`,
          fillStyle: entity.palette.accent || '#ffe082',
          strokeStyle: '#000000',
          lineWidth: 2.2,
          textAlign: 'center',
        });
      } else if (entity.kind === 'player' && (Array.isArray(entity.statuses) || (entity.shieldHp || 0) > 0)) {
        const hasShield =
          (Array.isArray(entity.statuses) &&
            entity.statuses.some((s) => (s.type === 'shield' || s.type === 'hp_shield') && s.duration > 0)) ||
          (entity.shieldHp || 0) > 0;
        if (hasShield) {
          this.drawPlayerShieldAura(ctx, coords.x, coords.y - 118 * entity.scale, 92 * entity.scale, time);
        }
      } else if (entity.isTroop) {
        if (!entity.isDefeated && Array.isArray(entity.statuses)) {
          const hasShield = entity.statuses.some((s) => s.type === 'shield' && s.duration > 0) || (entity.shieldHp || 0) > 0;
          if (hasShield) {
            this.drawPlayerShieldAura(ctx, coords.x, coords.y - 98 * entity.scale, 84 * entity.scale, time);
          }
        }
        this.drawTroopUnderfootBar(ctx, entity, Math.round(coords.x), Math.round(coords.y + 8));
      }
    }

    // Resolve vertical overlaps among enemy overhead badges (sorted bottom-to-top)
    enemyOverheads.sort((a, b) => b.barTopY - a.barTopY);
    for (let i = 0; i < enemyOverheads.length; i += 1) {
      const upper = enemyOverheads[i];
      for (let j = 0; j < i; j += 1) {
        const lower = enemyOverheads[j];
        const overlapX = Math.abs(upper.x - lower.x) < upper.halfW + lower.halfW + 8;
        const overlapY = upper.barTopY - 34 < lower.barTopY + 32 && lower.barTopY - 34 < upper.barTopY + 32;
        if (overlapX && overlapY) {
          upper.barTopY = Math.max(176, lower.barTopY - 62);
        }
      }
    }

    for (const item of enemyOverheads) {
      this.drawEnemyOverhead(ctx, item.entity, item.x, item.barTopY, item.isSelected);
    }
  }

  drawPlayerShieldAura(ctx, x, y, radius, time) {
    ctx.save();
    const pulse = 0.28 + 0.12 * Math.sin(time * 4);
    ctx.strokeStyle = `rgba(255, 224, 130, ${0.58 + pulse * 0.6})`;
    ctx.fillStyle = `rgba(255, 218, 110, ${pulse * 0.35})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawSingleEntity(ctx, entity, state, time) {
    const fusionCfg =
      entity.kind === 'player' ? this.getHeroFusionRenderConfig(entity, state.companion) : null;
    const isLockedAssimilation = Boolean(fusionCfg?.hasAssimilationSprite);
    const motion = this.computeEntityMotion(entity, time, {
      forceProceduralMotion: isLockedAssimilation,
    });
    const drawX = entity.x + motion.offsetX;
    const drawY = entity.y + motion.offsetY;
    const flipX = entity.facing === 'left';

    // Cast channeling aura behind/around entity
    if (motion.castGlow > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = motion.castGlow * 0.42 * motion.alpha;
      const glowColor = (entity.palette && (entity.palette.accent || entity.palette.primary)) || '#ffe082';
      const castGrad = ctx.createRadialGradient(
        drawX,
        drawY - 92 * entity.scale,
        10,
        drawX,
        drawY - 92 * entity.scale,
        118 * entity.scale
      );
      castGrad.addColorStop(0, '#ffffff');
      castGrad.addColorStop(0.45, glowColor);
      castGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = castGrad;
      ctx.beginPath();
      ctx.arc(drawX, drawY - 92 * entity.scale, 118 * entity.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Layer 3 enhancement glow around hero body (scales with weapon enhancement +0 -> +15)
    if (entity.kind === 'player' && entity.weaponVisual && entity.weaponVisual.bodyGlowAlpha > 0) {
      const wv = entity.weaponVisual;
      const gColor = wv.rarity?.color || '#fbbf24';
      const pulse = 0.82 + 0.18 * Math.sin(time * 4.2);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = wv.bodyGlowAlpha * pulse * motion.alpha;
      const bodyGrad = ctx.createRadialGradient(
        drawX,
        drawY - 118 * entity.scale,
        14,
        drawX,
        drawY - 118 * entity.scale,
        118 * entity.scale
      );
      bodyGrad.addColorStop(0, gColor);
      bodyGrad.addColorStop(0.5, `${gColor}55`);
      bodyGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.arc(drawX, drawY - 118 * entity.scale, 118 * entity.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (fusionCfg) {
      this.drawHeroFusionAuraBack(ctx, entity, fusionCfg, time);
    }

    let mergeScale = 1;
    let mergeAlpha = 1;
    if (entity.isCompanion && entity.fusionState === 'merging' && entity.mergeAnim) {
      const mt = Math.max(0, Math.min(1, entity.mergeAnim.elapsed / Math.max(0.05, entity.mergeAnim.duration)));
      mergeScale = 1 - 0.55 * mt;
      mergeAlpha = 1 - 0.15 * mt;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.65 * (1 - mt * 0.4);
      const mGrad = ctx.createRadialGradient(drawX, drawY - 36, 4, drawX, drawY - 36, 62);
      mGrad.addColorStop(0, '#ffffff');
      mGrad.addColorStop(0.5, entity.palette?.primary || '#ffe066');
      mGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.arc(drawX, drawY - 36, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const effectiveScale =
      entity.scale *
      (fusionCfg ? fusionCfg.scaleMultiplier : entity.kind === 'player' ? entity.fusionVisualScale || 1 : 1) *
      mergeScale;

    const troopDefeated = Boolean(entity.isTroop && entity.isDefeated);
    const flashPeak = isLockedAssimilation
      ? Math.max(motion.actionFlash || 0, motion.parryFlash || 0, motion.flash || 0, entity.impactFlash || 0)
      : 0;
    let drawFilter = troopDefeated
      ? 'grayscale(0.75) brightness(0.65)'
      : entity.activeSpriteFilter || null;
    if (isLockedAssimilation && !troopDefeated && flashPeak > 0.06) {
      const brightnessVal = (1 + flashPeak * 0.38).toFixed(2);
      drawFilter = drawFilter ? `${drawFilter} brightness(${brightnessVal})` : `brightness(${brightnessVal})`;
    }
    const drawAlpha = (troopDefeated ? motion.alpha * 0.48 : motion.alpha) * mergeAlpha;

    const drawCurrentHeroSprite = (opts) => {
      if (isLockedAssimilation) {
        return this.drawAssimilationSprite(ctx, fusionCfg.assimilationSprite, drawX, drawY, opts);
      }
      return entity.spritePlayer ? entity.spritePlayer.draw(ctx, drawX, drawY, opts) : false;
    };

    const drewSprite = drawCurrentHeroSprite({
      scale: effectiveScale,
      scaleX: motion.scaleX,
      scaleY: motion.scaleY,
      flipX,
      alpha: drawAlpha,
      rotation: motion.rotation,
      filter: drawFilter,
    });

    // Additive elemental rim pass when Hero is in Fusion (Đồng Hóa) state
    if (drewSprite && fusionCfg) {
      const rimAlpha = isLockedAssimilation
        ? Math.min(0.62, 0.22 + flashPeak * 0.38)
        : 0.24;
      ctx.save();
      drawCurrentHeroSprite({
        scale: effectiveScale * 1.02,
        scaleX: motion.scaleX,
        scaleY: motion.scaleY,
        flipX,
        alpha: rimAlpha,
        rotation: motion.rotation,
        blend: 'lighter',
      });
      ctx.restore();
    }

    // Elemental/white flash aura during locked assimilation attack, skill, or parry/counter
    if (isLockedAssimilation && (motion.parryFlash > 0.05 || motion.actionFlash > 0.25)) {
      const burstStrength = Math.max(motion.parryFlash || 0, (motion.actionFlash || 0) * 0.72);
      const burstColor = motion.parryColor || fusionCfg.palette?.primary || '#ffe066';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.68, burstStrength * 0.56) * motion.alpha;
      const bGrad = ctx.createRadialGradient(
        drawX,
        drawY - 122 * effectiveScale,
        10,
        drawX,
        drawY - 122 * effectiveScale,
        136 * effectiveScale
      );
      bGrad.addColorStop(0, '#ffffff');
      bGrad.addColorStop(0.42, burstColor);
      bGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.arc(drawX, drawY - 122 * effectiveScale, 136 * effectiveScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle additive rim pass on high-tier enhanced weapons (+11 ~ +15)
    if (
      drewSprite &&
      entity.kind === 'player' &&
      entity.weaponVisual &&
      entity.weaponVisual.enhanceLevel >= 11
    ) {
      ctx.save();
      drawCurrentHeroSprite({
        scale: effectiveScale * 1.015,
        scaleX: motion.scaleX,
        scaleY: motion.scaleY,
        flipX,
        alpha: entity.weaponVisual.enhanceLevel >= 14 ? 0.24 : 0.14,
        rotation: motion.rotation,
        blend: 'lighter',
      });
      ctx.restore();
    }

    if (!drewSprite) {
      ctx.save();
      ctx.globalAlpha *= drawAlpha;
      ctx.translate(drawX, drawY);
      ctx.scale((flipX ? -1 : 1) * effectiveScale * motion.scaleX, effectiveScale * motion.scaleY);
      if (motion.rotation) ctx.rotate(flipX ? -motion.rotation : motion.rotation);

      if (entity.isCompanion) {
        this.drawFallbackCompanion(ctx, entity.palette, time, entity.element, entity.species);
      } else if (entity.isTroop) {
        this.drawFallbackTroop(ctx, entity);
      } else if (entity.kind === 'player') {
        this.drawFallbackHero(ctx, entity.archetype, entity.palette, entity.spritePlayer?.currentAnim, time);
      } else {
        this.drawFallbackEnemy(ctx, entity.archetype, entity.palette, entity.spritePlayer?.currentAnim, time);
      }

      ctx.restore();
    }

    // Active elemental reaction body overlays on enemies
    if (entity.kind === 'enemy' && entity.hp > 0 && Array.isArray(entity.statuses) && entity.statuses.length > 0) {
      this.drawEnemyStatusOverlays(ctx, entity, drawX, drawY, time);
    }

    // Layer 3 white-hot impact flash directly over struck target at hitFrame
    const whiteFlash = Math.max(0, Math.min(1, entity.impactFlash || 0));
    if (whiteFlash > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = whiteFlash * 0.82 * motion.alpha;
      const wfGrad = ctx.createRadialGradient(
        drawX,
        drawY - 96 * entity.scale,
        6,
        drawX,
        drawY - 96 * entity.scale,
        92 * entity.scale
      );
      wfGrad.addColorStop(0, '#ffffff');
      wfGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.72)');
      wfGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = wfGrad;
      ctx.beginPath();
      ctx.arc(drawX, drawY - 96 * entity.scale, 92 * entity.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Hurt impact flash overlay
    if (motion.flash > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = motion.flash * 0.55 * motion.alpha;
      const hitGlow = ctx.createRadialGradient(drawX, drawY - 78 * entity.scale, 8, drawX, drawY - 78 * entity.scale, 68 * entity.scale);
      hitGlow.addColorStop(0, '#ffffff');
      hitGlow.addColorStop(0.5, '#ff7350');
      hitGlow.addColorStop(1, 'rgba(255, 80, 50, 0)');
      ctx.fillStyle = hitGlow;
      ctx.beginPath();
      ctx.arc(drawX, drawY - 78 * entity.scale, 68 * entity.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    return { x: drawX, y: drawY };
  }

  drawFallbackHero(ctx, archetype, pal, anim, time) {
    const swing =
      anim === 'attack'
        ? -0.95
        : anim === 'cast'
          ? -1.25
          : anim === 'death'
            ? 0.55
            : Math.sin(time * 2.5) * 0.06;

    // Flowing cape
    ctx.fillStyle = pal.cloak;
    ctx.beginPath();
    ctx.moveTo(-16, -124);
    ctx.quadraticCurveTo(-56, -74, -48 - Math.sin(time * 3.6) * 6, -18);
    ctx.lineTo(-10, -24);
    ctx.closePath();
    ctx.fill();

    // Legs & greaves
    ctx.fillStyle = '#2b2434';
    ctx.fillRect(-18, -56, 15, 48);
    ctx.fillRect(6, -56, 15, 48);
    ctx.fillStyle = pal.metal;
    ctx.fillRect(-20, -24, 21, 18);
    ctx.fillRect(5, -24, 22, 18);

    if (archetype === 'knight') {
      // Heavy chest armor
      ctx.fillStyle = pal.metal;
      ctx.beginPath();
      ctx.roundRect(-28, -128, 56, 74, 12);
      ctx.fill();
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Gold tabard & pauldrons
      ctx.fillStyle = pal.secondary;
      ctx.fillRect(-10, -104, 20, 62);
      ctx.fillStyle = pal.primary;
      ctx.beginPath();
      ctx.arc(-28, -118, 17, 0, Math.PI * 2);
      ctx.arc(28, -118, 17, 0, Math.PI * 2);
      ctx.fill();

      // Helm & plume
      ctx.fillStyle = pal.metal;
      ctx.beginPath();
      ctx.arc(0, -148, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#18141f';
      ctx.fillRect(-4, -153, 20, 7);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(2, -152, 12, 4);
      ctx.fillStyle = pal.secondary;
      ctx.beginPath();
      ctx.moveTo(-4, -168);
      ctx.quadraticCurveTo(-34, -196, -42, -154);
      ctx.quadraticCurveTo(-20, -168, -2, -162);
      ctx.fill();

      // Great sword
      ctx.save();
      ctx.translate(22, -96);
      ctx.rotate(swing);
      ctx.fillStyle = pal.primary;
      ctx.fillRect(-12, -12, 34, 8);
      ctx.fillStyle = '#eef5ff';
      ctx.beginPath();
      ctx.moveTo(4, -12);
      ctx.lineTo(14, -112);
      ctx.lineTo(0, -130);
      ctx.lineTo(-10, -112);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.glow;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Tower shield
      ctx.fillStyle = pal.secondary;
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-34, -112);
      ctx.lineTo(-4, -112);
      ctx.lineTo(-4, -64);
      ctx.lineTo(-19, -44);
      ctx.lineTo(-34, -64);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(-19, -82, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (archetype === 'dual_blade') {
      // Agile leather & slate rogue coat
      ctx.fillStyle = pal.secondary;
      ctx.beginPath();
      ctx.moveTo(-22, -124);
      ctx.lineTo(22, -124);
      ctx.lineTo(30, -30);
      ctx.lineTo(-28, -30);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Sash & gold buckle
      ctx.fillStyle = '#5c2b2f';
      ctx.fillRect(-14, -108, 28, 36);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(-8, -76, 16, 7);

      // Hooded head
      ctx.fillStyle = '#f2d9c2';
      ctx.beginPath();
      ctx.arc(3, -145, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.cloak;
      ctx.beginPath();
      ctx.arc(-1, -148, 21, Math.PI * 0.68, Math.PI * 2.02);
      ctx.lineTo(-26, -118);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.glow;
      ctx.fillRect(6, -149, 6, 3.5);

      // Twin glowing curved daggers
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * 24, -84);
        ctx.rotate(side === 1 ? swing : -0.65 - swing * 0.45);
        ctx.fillStyle = '#e0f2fe';
        ctx.strokeStyle = pal.glow;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.quadraticCurveTo(side * 12, -38, side * 4, -76);
        ctx.quadraticCurveTo(-side * 8, -40, 4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    } else if (archetype === 'mage') {
      // Arcane robe
      const robeGrad = ctx.createLinearGradient(0, -126, 0, -6);
      robeGrad.addColorStop(0, pal.secondary);
      robeGrad.addColorStop(1, '#18112e');
      ctx.fillStyle = robeGrad;
      ctx.beginPath();
      ctx.moveTo(-22, -124);
      ctx.lineTo(22, -124);
      ctx.lineTo(36, -6);
      ctx.lineTo(-38, -6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Center rune sash
      ctx.fillStyle = pal.primary;
      ctx.fillRect(-7, -122, 14, 114);

      // Head & wizard hat
      ctx.fillStyle = '#f2d9c2';
      ctx.beginPath();
      ctx.arc(2, -146, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.primary;
      ctx.fillRect(6, -150, 5, 4);
      ctx.fillStyle = pal.secondary;
      ctx.beginPath();
      ctx.ellipse(0, -158, 34, 8, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-22, -158);
      ctx.lineTo(4, -206);
      ctx.lineTo(22, -158);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Arcane staff & floating orb
      ctx.save();
      ctx.translate(28, -94);
      ctx.rotate(anim === 'attack' ? 0.35 : -0.1);
      ctx.fillStyle = '#6c4d2e';
      ctx.fillRect(-3, -72, 6, 146);
      ctx.strokeStyle = pal.metal;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -82, 16, 0, Math.PI * 2);
      ctx.stroke();
      const orbGlow = ctx.createRadialGradient(0, -82, 2, 0, -82, 26);
      orbGlow.addColorStop(0, '#ffffff');
      orbGlow.addColorStop(0.35, pal.accent);
      orbGlow.addColorStop(0.7, pal.primary);
      orbGlow.addColorStop(1, 'rgba(74, 168, 255, 0)');
      ctx.fillStyle = orbGlow;
      ctx.beginPath();
      ctx.arc(0, -82, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // Archer tunic
      ctx.fillStyle = pal.secondary;
      ctx.beginPath();
      ctx.moveTo(-20, -124);
      ctx.lineTo(20, -124);
      ctx.lineTo(28, -32);
      ctx.lineTo(-26, -32);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Belt & quiver on back
      ctx.fillStyle = '#5c3c20';
      ctx.fillRect(-20, -76, 40, 9);
      ctx.save();
      ctx.translate(-22, -110);
      ctx.rotate(-0.35);
      ctx.fillStyle = '#704724';
      ctx.fillRect(-6, -24, 12, 46);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(-5, -34, 3, 12);
      ctx.fillRect(2, -36, 3, 14);
      ctx.restore();

      // Hooded head
      ctx.fillStyle = '#f2d9c2';
      ctx.beginPath();
      ctx.arc(3, -145, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.secondary;
      ctx.beginPath();
      ctx.arc(-1, -148, 20, Math.PI * 0.72, Math.PI * 2.02);
      ctx.lineTo(-26, -122);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.accent;
      ctx.fillRect(7, -149, 6, 4);

      // Energy longbow
      ctx.save();
      ctx.translate(22, -96);
      ctx.strokeStyle = pal.metal;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(-10, 0, 48, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(2, -46);
      ctx.lineTo(anim === 'attack' ? -18 : -4, 0);
      ctx.lineTo(2, 46);
      ctx.stroke();

      // Glowing arrow
      ctx.strokeStyle = pal.glow;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(anim === 'attack' ? -18 : -4, 0);
      ctx.lineTo(48, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(56, 0);
      ctx.lineTo(44, -6);
      ctx.lineTo(44, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawEnemyStatusOverlays(ctx, enemy, x, y, time) {
    const isFrozen = enemy.statuses.some((s) => s.type === 'freeze' && s.duration > 0);
    const isSuperconduct = enemy.statuses.some((s) => s.type === 'superconduct' && s.duration > 0);
    const isBurning = enemy.statuses.some((s) => s.type === 'burn' && s.duration > 0);
    const s = enemy.scale || 1;

    if (isFrozen) {
      ctx.save();
      ctx.translate(x, y - 82 * s);
      ctx.fillStyle = 'rgba(120, 234, 255, 0.22)';
      ctx.strokeStyle = 'rgba(195, 248, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -82 * s);
      ctx.lineTo(44 * s, -48 * s);
      ctx.lineTo(50 * s, 52 * s);
      ctx.lineTo(0, 76 * s);
      ctx.lineTo(-48 * s, 46 * s);
      ctx.lineTo(-42 * s, -52 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner crystal facet glint
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-22 * s, -36 * s);
      ctx.lineTo(8 * s, -68 * s);
      ctx.lineTo(24 * s, -12 * s);
      ctx.stroke();
      ctx.restore();
    }

    if (isSuperconduct) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(x, y - 82 * s);
      ctx.strokeStyle = '#d7a8ff';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 3; i += 1) {
        const angle = time * 4.5 + i * 2.1;
        const rx = Math.cos(angle) * 44 * s;
        const ry = Math.sin(angle) * 56 * s;
        ctx.beginPath();
        ctx.moveTo(rx - 10, ry - 12);
        ctx.lineTo(rx + 4, ry - 2);
        ctx.lineTo(rx - 6, ry + 8);
        ctx.lineTo(rx + 12, ry + 16);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (isBurning) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i += 1) {
        const phase = (time * 2.6 + i * 0.25) % 1;
        const fx = x + Math.sin(time * 5 + i * 1.9) * 28 * s;
        const fy = y - 16 * s - phase * 110 * s;
        const r = (1 - phase) * 14 * s + 4;
        const flameGrad = ctx.createRadialGradient(fx, fy, 1, fx, fy, r);
        flameGrad.addColorStop(0, 'rgba(255, 240, 160, 0.8)');
        flameGrad.addColorStop(0.5, 'rgba(255, 110, 32, 0.55)');
        flameGrad.addColorStop(1, 'rgba(255, 60, 10, 0)');
        ctx.fillStyle = flameGrad;
        ctx.beginPath();
        ctx.arc(fx, fy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawFallbackCompanion(ctx, pal, time, element = 'fire', species = 'orb') {
    const bob = Math.sin(time * 4.2) * 3;
    ctx.save();
    ctx.translate(0, -48 + bob);
    ctx.scale(0.65, 0.65);

    // Ambient halo core shared across bespoke species
    const core = ctx.createRadialGradient(0, 0, 6, 0, 0, 44);
    core.addColorStop(0, pal.accent || '#ffffff');
    core.addColorStop(0.5, `${pal.primary}55`);
    core.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();

    if (species === 'fox') {
      // Băng Hồ — crystalline arctic fox with 3 glowing ice tails
      const sway = Math.sin(time * 5.2) * 0.12;
      for (const ang of [-0.65, 0, 0.65]) {
        ctx.save();
        ctx.translate(-12, 8);
        ctx.rotate(ang + sway - 0.7);
        ctx.fillStyle = pal.secondary;
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-18, -28, -6, -42);
        ctx.quadraticCurveTo(10, -24, 0, 0);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#e0f2fe';
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(2, 6, 17, 13, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, -10, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Pointed fox ears
      ctx.fillStyle = pal.primary;
      ctx.beginPath();
      ctx.moveTo(6, -19);
      ctx.lineTo(2, -34);
      ctx.lineTo(13, -22);
      ctx.moveTo(15, -21);
      ctx.lineTo(22, -35);
      ctx.lineTo(23, -16);
      ctx.fill();
      ctx.fillStyle = '#083344';
      ctx.beginPath();
      ctx.arc(17, -11, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (species === 'golem') {
      // Thổ Golem — levitating rune-carved boulder guardian
      const hover = Math.sin(time * 3.1) * 3;
      ctx.fillStyle = '#57534e';
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 2.4;
      // Floating shoulder boulders
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.roundRect(dir * 26 - 10, -18 + hover * dir * 0.5, 20, 22, 5);
        ctx.fill();
        ctx.stroke();
      }
      // Main torso stone
      ctx.fillStyle = '#44403c';
      ctx.beginPath();
      ctx.moveTo(-22, -12);
      ctx.lineTo(-14, -32);
      ctx.lineTo(14, -32);
      ctx.lineTo(22, -12);
      ctx.lineTo(15, 22);
      ctx.lineTo(-15, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Glowing amber core
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(10, -2);
      ctx.lineTo(0, 10);
      ctx.lineTo(-10, -2);
      ctx.closePath();
      ctx.fill();
      // Glowing visor eyes
      ctx.fillStyle = '#fff5d6';
      ctx.fillRect(-8, -26, 6, 4);
      ctx.fillRect(2, -26, 6, 4);
    } else if (species === 'hawk') {
      // Phong Ưng — swept emerald-cyan wind falcon
      const flap = Math.sin(time * 7.2) * 0.22;
      ctx.strokeStyle = pal.secondary;
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(0, 0, 34, time * 1.6, time * 1.6 + Math.PI * 1.3);
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.scale(dir, 1);
        ctx.rotate(flap);
        ctx.fillStyle = pal.primary;
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(4, -2);
        ctx.quadraticCurveTo(26, -34, 46, -16);
        ctx.quadraticCurveTo(32, -4, 40, 8);
        ctx.quadraticCurveTo(18, 4, 4, 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 17, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(9, -12);
      ctx.lineTo(20, -8);
      ctx.lineTo(10, -4);
      ctx.closePath();
      ctx.fill();
    } else if (species === 'stag') {
      // Mộc Lộc — spirit forest stag with glowing antlers
      ctx.strokeStyle = '#bef264';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * 6, -20);
        ctx.lineTo(dir * 16, -38);
        ctx.lineTo(dir * 26, -34);
        ctx.moveTo(dir * 13, -32);
        ctx.lineTo(dir * 12, -44);
        ctx.stroke();
      }
      ctx.fillStyle = '#14532d';
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 6, 16, 12, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dcfce7';
      ctx.beginPath();
      ctx.arc(8, -12, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(14, -12, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 3★ Elemental Sprites (7 elements)
      ctx.save();
      ctx.fillStyle = pal.secondary;
      ctx.globalAlpha = 0.78;
      const flap = Math.sin(time * 6.5) * 0.14;
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.scale(dir, 1);
        ctx.rotate(flap);
        ctx.beginPath();
        if (element === 'ice' || element === 'water') {
          ctx.moveTo(6, -6);
          ctx.lineTo(34, -22);
          ctx.lineTo(26, 2);
          ctx.lineTo(36, 14);
          ctx.lineTo(8, 10);
        } else if (element === 'lightning' || element === 'wind') {
          ctx.moveTo(6, -12);
          ctx.lineTo(36, -24);
          ctx.lineTo(20, -4);
          ctx.lineTo(40, 6);
          ctx.lineTo(10, 14);
        } else if (element === 'earth' || element === 'wood') {
          ctx.moveTo(8, -10);
          ctx.lineTo(28, -20);
          ctx.lineTo(38, -2);
          ctx.lineTo(30, 14);
          ctx.lineTo(10, 12);
        } else {
          ctx.ellipse(22, -6, 20, 10, 0.35, 0, Math.PI * 2);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(0, -8, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.primary;
      ctx.beginPath();
      ctx.moveTo(-11, 5);
      ctx.lineTo(11, 5);
      ctx.lineTo(0, 32);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff9db';
      ctx.beginPath();
      ctx.arc(0, -23, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawCompanionRageBar(ctx, companion, x, y, readyY = null) {
    const barW = 72;
    const barH = 6;
    const bx = Math.round(x - barW / 2);
    const by = Math.round(y);
    const ratio = Math.max(0, Math.min(1, (companion.rage || 0) / Math.max(1, companion.maxRage || 100)));
    const isFull = ratio >= 1;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 8, 16, 0.86)';
    ctx.strokeStyle = isFull ? companion.palette.accent : 'rgba(201, 162, 75, 0.65)';
    ctx.lineWidth = isFull ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.roundRect(bx - 1, by - 1, barW + 2, barH + 2, 4);
    ctx.fill();
    ctx.stroke();

    if (ratio > 0) {
      const grad = ctx.createLinearGradient(bx, by, bx + barW, by);
      grad.addColorStop(0, companion.palette.primary);
      grad.addColorStop(1, companion.palette.accent);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(bx, by, Math.max(3, Math.round(barW * ratio)), barH, 3);
      ctx.fill();
    }

    if (isFull) {
      const textY = readyY !== null ? readyY : y - 25;
      this.drawCrispText(ctx, 'ĐỒNG HÓA [Q]', x, textY, {
        font: `800 10.5px ${CANVAS_FONT}`,
        fillStyle: companion.palette.accent,
        strokeStyle: '#000000',
        lineWidth: 2.2,
      });
    }
    ctx.restore();
  }

  drawFallbackEnemy(ctx, archetype, pal, anim, time) {
    const swing =
      anim === 'attack'
        ? -0.9
        : anim === 'cast'
          ? -1.22
          : anim === 'death'
            ? 0.65
            : Math.sin(time * 2.2) * 0.08;

    // Legs
    ctx.fillStyle = '#241e26';
    ctx.fillRect(-16, -46, 14, 42);
    ctx.fillRect(6, -46, 14, 42);

    if (archetype === 'skeleton_knight') {
      // Ribbed dark armor
      ctx.fillStyle = pal.armor;
      ctx.beginPath();
      ctx.roundRect(-28, -124, 56, 78, 10);
      ctx.fill();
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Skull head
      ctx.fillStyle = pal.skin;
      ctx.beginPath();
      ctx.arc(0, -142, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#14121b';
      ctx.fillRect(-2, -147, 12, 8);
      ctx.fillStyle = pal.eye;
      ctx.beginPath();
      ctx.arc(8, -143, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Horns
      ctx.fillStyle = pal.weapon;
      ctx.beginPath();
      ctx.moveTo(-12, -158);
      ctx.lineTo(-26, -182);
      ctx.lineTo(-2, -162);
      ctx.moveTo(12, -158);
      ctx.lineTo(26, -182);
      ctx.lineTo(2, -162);
      ctx.fill();

      // Dark blade
      ctx.save();
      ctx.translate(22, -92);
      ctx.rotate(swing);
      ctx.fillStyle = pal.weapon;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, -104);
      ctx.lineTo(0, -118);
      ctx.lineTo(-10, -100);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (archetype === 'orc_shaman') {
      // Shaman robe
      ctx.fillStyle = pal.armor;
      ctx.beginPath();
      ctx.moveTo(-26, -118);
      ctx.lineTo(26, -118);
      ctx.lineTo(34, -12);
      ctx.lineTo(-34, -12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Orc head & tusks
      ctx.fillStyle = pal.skin;
      ctx.beginPath();
      ctx.arc(0, -138, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.eye;
      ctx.fillRect(4, -142, 8, 5);
      ctx.fillStyle = '#f5ebd6';
      ctx.beginPath();
      ctx.moveTo(12, -126);
      ctx.lineTo(18, -136);
      ctx.lineTo(18, -124);
      ctx.fill();

      // Totem staff
      ctx.save();
      ctx.translate(26, -86);
      ctx.rotate(swing * 0.5);
      ctx.fillStyle = '#5c3c20';
      ctx.fillRect(-3, -64, 6, 128);
      const fire = ctx.createRadialGradient(0, -72, 2, 0, -72, 20);
      fire.addColorStop(0, '#fff3b0');
      fire.addColorStop(0.5, pal.weapon);
      fire.addColorStop(1, 'rgba(255, 80, 20, 0)');
      ctx.fillStyle = fire;
      ctx.beginPath();
      ctx.arc(0, -72, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // Goblin raider
      ctx.fillStyle = pal.armor;
      ctx.beginPath();
      ctx.roundRect(-22, -104, 44, 60, 10);
      ctx.fill();
      ctx.fillStyle = pal.skin;
      ctx.beginPath();
      ctx.arc(0, -120, 19, 0, Math.PI * 2);
      ctx.fill();
      // Pointy ears
      ctx.beginPath();
      ctx.moveTo(-16, -122);
      ctx.lineTo(-34, -134);
      ctx.lineTo(-14, -110);
      ctx.fill();
      ctx.fillStyle = pal.eye;
      ctx.fillRect(6, -124, 7, 5);

      // Jagged dagger
      ctx.save();
      ctx.translate(22, -78);
      ctx.rotate(swing);
      ctx.fillStyle = pal.weapon;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(8, -58);
      ctx.lineTo(-6, -42);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawEnemyOverhead(ctx, enemy, x, barTopY, isSelected) {
    const isBoss = Boolean(enemy.isBoss);
    const isElite = !isBoss && Boolean(enemy.isElite);
    const barW = isBoss ? 166 : isElite ? 116 : 98;
    const barH = isBoss ? 13 : 10;
    const bx = Math.round(x - barW / 2);
    const by = Math.round(barTopY);
    const nameY = by - (isBoss ? 10 : 9);
    const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
    const displayName = isBoss
      ? `👑 ${enemy.name}`
      : isElite
        ? `✦ ${enemy.name}`
        : enemy.name;

    ctx.save();
    // Dark backing pill behind enemy name for clarity
    const font = `${isSelected || isBoss || isElite ? 700 : 600} ${isBoss ? 14 : 13}px ${CANVAS_FONT}`;
    ctx.font = font;
    const textW = Math.ceil(ctx.measureText(displayName).width);
    const pillPadX = isBoss ? 10 : 8;
    const pillX = Math.round(x - textW / 2 - pillPadX);
    const pillW = textW + pillPadX * 2;
    const pillY = nameY - (isBoss ? 16 : 15);
    const pillH = isBoss ? 22 : 20;
    ctx.fillStyle = isBoss ? 'rgba(32, 6, 16, 0.88)' : 'rgba(8, 6, 12, 0.78)';
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 5);
    ctx.fill();
    if (isSelected || isBoss || isElite) {
      ctx.strokeStyle = isBoss ? '#ff4d6d' : isElite ? '#fde047' : 'rgba(255, 224, 130, 0.65)';
      ctx.lineWidth = isBoss ? 1.5 : 1.1;
      ctx.stroke();
    }

    this.drawCrispText(ctx, displayName, x, nameY, {
      font,
      fillStyle: isBoss ? '#ffd4dc' : isElite ? '#fef08a' : isSelected ? '#ffe082' : '#f5ebd6',
      strokeStyle: '#000000',
      lineWidth: 2.2,
      textAlign: 'center',
    });

    // Boss 1-turn charge warning badge above Boss name
    if (isBoss && enemy.chargingSkill) {
      const warnText = `⚠ ${enemy.chargingSkill.chargeLabel}!`;
      const warnFont = `800 11px ${CANVAS_FONT}`;
      ctx.font = warnFont;
      const ww = Math.ceil(ctx.measureText(warnText).width) + 14;
      const wh = 20;
      const wx = Math.round(x - ww / 2);
      const wy = Math.max(118, pillY - wh - 6);
      ctx.fillStyle = 'rgba(150, 12, 34, 0.94)';
      ctx.strokeStyle = '#ffea00';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(wx, wy, ww, wh, 6);
      ctx.fill();
      ctx.stroke();
      this.drawCrispText(ctx, warnText, x, wy + wh / 2 + 0.5, {
        font: warnFont,
        fillStyle: '#fff4a3',
        strokeStyle: '#000000',
        lineWidth: 2,
        textAlign: 'center',
        textBaseline: 'middle',
      });
    }

    // HP Bar frame
    ctx.fillStyle = '#120d16';
    ctx.strokeStyle = isBoss ? '#ffcf5a' : isSelected ? '#ffcf5a' : '#8d6c37';
    ctx.lineWidth = isSelected || isBoss ? 2 : 1.5;
    ctx.beginPath();
    ctx.roundRect(bx - 1, by - 1, barW + 2, barH + 2, 4);
    ctx.fill();
    ctx.stroke();

    // HP Fill
    const hpGrad = ctx.createLinearGradient(bx, by, bx + barW, by);
    if (isBoss) {
      hpGrad.addColorStop(0, '#9e0f2b');
      hpGrad.addColorStop(0.55, '#e62e50');
      hpGrad.addColorStop(1, '#ff7043');
    } else {
      hpGrad.addColorStop(0, '#c92a2a');
      hpGrad.addColorStop(1, '#ff6b4a');
    }
    ctx.fillStyle = hpGrad;
    if (ratio > 0) {
      ctx.beginPath();
      ctx.roundRect(bx, by, Math.max(2, Math.round(barW * ratio)), barH, 3);
      ctx.fill();
    }

    if (isBoss) {
      this.drawCrispText(ctx, `${enemy.hp} / ${enemy.maxHp}`, x, by + barH / 2 + 0.5, {
        font: `700 10px ${CANVAS_FONT}`,
        fillStyle: '#fff9ee',
        strokeStyle: '#000000',
        lineWidth: 2,
        textAlign: 'center',
        textBaseline: 'middle',
      });
    }

    // Break Bar (White-Gold Armor Bar) directly under HP bar for Boss & Elite
    let bottomAfterBars = by + barH;
    const maxBreak = Math.max(0, Number(enemy.maxBreak) || 0);
    if (maxBreak > 0) {
      const breakVal = Math.max(0, Math.min(maxBreak, Number(enemy.breakPoints ?? maxBreak)));
      const breakRatio = breakVal / maxBreak;
      const brH = isBoss ? 7 : 6;
      const brY = bottomAfterBars + 3;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = enemy.isBroken ? '#f59e0b' : '#f8fafc';
      ctx.lineWidth = enemy.isBroken ? 1.5 : 1.1;
      ctx.beginPath();
      ctx.roundRect(bx - 1, brY - 1, barW + 2, brH + 2, 3);
      ctx.fill();
      ctx.stroke();

      if (enemy.isBroken) {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
        ctx.beginPath();
        ctx.roundRect(bx, brY, barW, brH, 2);
        ctx.fill();
        this.drawCrispText(ctx, 'VỠ GIÁP!', x, brY + brH / 2 + 0.5, {
          font: `800 8.5px ${CANVAS_FONT}`,
          fillStyle: '#fef08a',
          strokeStyle: '#000000',
          lineWidth: 1.8,
          textAlign: 'center',
          textBaseline: 'middle',
        });
      } else if (breakRatio > 0) {
        const brGrad = ctx.createLinearGradient(bx, brY, bx + barW, brY);
        brGrad.addColorStop(0, '#f8fafc');
        brGrad.addColorStop(0.55, '#fef9c3');
        brGrad.addColorStop(1, '#facc15');
        ctx.fillStyle = brGrad;
        ctx.beginPath();
        ctx.roundRect(bx, brY, Math.max(3, Math.round(barW * breakRatio)), brH, 2);
        ctx.fill();
      }
      bottomAfterBars = brY + brH;
    }

    // Boss Rage bar directly under Break Bar
    if (isBoss) {
      const rageMax = enemy.maxRage || 100;
      const rageVal = Math.max(0, Math.min(rageMax, enemy.rage || 0));
      const rageRatio = rageVal / rageMax;
      const rH = 6;
      const rY = bottomAfterBars + 4;
      ctx.fillStyle = '#120816';
      ctx.strokeStyle = rageVal >= rageMax ? '#ffea00' : '#a83c5c';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(bx - 1, rY - 1, barW + 2, rH + 2, 3);
      ctx.fill();
      ctx.stroke();

      if (rageRatio > 0) {
        const rageGrad = ctx.createLinearGradient(bx, rY, bx + barW, rY);
        rageGrad.addColorStop(0, '#7c1fa2');
        rageGrad.addColorStop(0.55, '#e91e63');
        rageGrad.addColorStop(1, '#ffca28');
        ctx.fillStyle = rageGrad;
        ctx.beginPath();
        ctx.roundRect(bx, rY, Math.max(3, Math.round(barW * rageRatio)), rH, 2);
        ctx.fill();
      }
      bottomAfterBars = rY + rH;
    }

    // Active status micro-pills below HP/Boss Rage bars
    if (Array.isArray(enemy.statuses) && enemy.statuses.length > 0) {
      const active = enemy.statuses.filter((s) => s.duration > 0);
      if (active.length > 0) {
        const chipFont = `700 10px ${CANVAS_FONT}`;
        ctx.font = chipFont;
        const chips = active.map((s) => {
          const info = STATUS_BADGE_MAP[s.type] || {
            icon: '✦',
            label: s.label || s.type,
            color: '#ffe8a3',
            bg: 'rgba(16, 12, 24, 0.85)',
          };
          const text = `${info.icon} ${s.label || info.label} ${s.duration}`;
          const w = Math.ceil(ctx.measureText(text).width) + 10;
          return { text, w, color: info.color, bg: info.bg };
        });
        const gap = 4;
        const totalW = chips.reduce((sum, c) => sum + c.w, 0) + gap * (chips.length - 1);
        let curX = Math.max(8, Math.min(this.width - totalW - 8, Math.round(x - totalW / 2)));
        const chipY = bottomAfterBars + 5;
        const chipH = 16;

        for (const c of chips) {
          ctx.fillStyle = c.bg;
          ctx.strokeStyle = c.color;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.roundRect(curX, chipY, c.w, chipH, 4);
          ctx.fill();
          ctx.stroke();

          this.drawCrispText(ctx, c.text, curX + c.w / 2, chipY + chipH / 2 + 0.5, {
            font: chipFont,
            fillStyle: '#fff9e6',
            strokeStyle: '#000000',
            lineWidth: 1.8,
            textAlign: 'center',
            textBaseline: 'middle',
          });
          curX += c.w + gap;
        }
      }
    }

    // Selected target chevron above name (or warning badge)
    if (isSelected && !(isBoss && enemy.chargingSkill)) {
      const chevronY = pillY - 5;
      ctx.fillStyle = '#ffe082';
      ctx.strokeStyle = '#1c1205';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, chevronY);
      ctx.lineTo(x - 7, chevronY - 10);
      ctx.lineTo(x + 7, chevronY - 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  drawCompactLabel(ctx, text, x, y, color) {
    ctx.save();
    const font = `700 13px ${CANVAS_FONT}`;
    ctx.font = font;
    const textW = Math.ceil(ctx.measureText(text).width);
    const pillPadX = 8;
    ctx.fillStyle = 'rgba(8, 6, 12, 0.72)';
    ctx.beginPath();
    ctx.roundRect(Math.round(x - textW / 2 - pillPadX), Math.round(y - 15), textW + pillPadX * 2, 20, 5);
    ctx.fill();
    this.drawCrispText(ctx, text, x, y, {
      font,
      fillStyle: color,
      strokeStyle: '#000000',
      lineWidth: 2.2,
      textAlign: 'center',
    });
    ctx.restore();
  }

  drawFallbackTroop(ctx, troop) {
    const color = troop.palette?.primary || '#94a3b8';
    const accent = troop.palette?.accent || '#f8fafc';
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-22, -98, 44, 68, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, -116, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-14, -30, 10, 26);
    ctx.fillRect(4, -30, 10, 26);
    ctx.restore();
  }

  drawTroopUnderfootBar(ctx, troop, x, topY) {
    const barW = 86;
    const barH = 8;
    const bx = Math.round(x - barW / 2);
    const by = Math.round(topY);
    const maxHp = Math.max(1, troop.maxHp || 1);
    const hpRatio = Math.max(0, Math.min(1, (troop.hp || 0) / maxHp));
    const shieldRatio = Math.max(0, Math.min(1, (troop.shieldHp || 0) / maxHp));
    const hasTaunt =
      !troop.isDefeated &&
      Array.isArray(troop.statuses) &&
      troop.statuses.some((s) => s.type === 'taunt' && s.duration > 0);
    const hasDefBuff =
      !troop.isDefeated &&
      Array.isArray(troop.statuses) &&
      troop.statuses.some((s) => s.type === 'def_buff' && s.duration > 0);

    ctx.save();
    // HP Bar background
    ctx.fillStyle = 'rgba(10, 8, 16, 0.88)';
    ctx.strokeStyle = hasTaunt ? '#fbbf24' : troop.isDefeated ? '#64748b' : '#c9a24b';
    ctx.lineWidth = hasTaunt ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.roundRect(bx - 1, by - 1, barW + 2, barH + 2, 4);
    ctx.fill();
    ctx.stroke();

    if (hpRatio > 0 && !troop.isDefeated) {
      const hpGrad = ctx.createLinearGradient(bx, by, bx + barW, by);
      hpGrad.addColorStop(0, '#16a34a');
      hpGrad.addColorStop(1, '#4ade80');
      ctx.fillStyle = hpGrad;
      ctx.beginPath();
      ctx.roundRect(bx, by, Math.max(3, Math.round(barW * hpRatio)), barH, 3);
      ctx.fill();
    }

    if (shieldRatio > 0 && !troop.isDefeated) {
      const shW = Math.min(barW, Math.max(4, Math.round(barW * shieldRatio)));
      ctx.fillStyle = 'rgba(253, 224, 71, 0.88)';
      ctx.beginPath();
      ctx.roundRect(bx, by, shW, 3, 2);
      ctx.fill();
    }

    // 2-pip skill cycle indicator to the left of the bar
    const pipCycle = troop.skill?.cycleTurns || 2;
    const pipReady = !troop.isDefeated && (troop.turnCounter || 0) % pipCycle === 1;
    for (let i = 0; i < 2; i += 1) {
      const px = bx - 8;
      const py = by + 2 + i * 5;
      ctx.fillStyle = pipReady && i === 0 ? '#fde047' : 'rgba(148, 163, 184, 0.42)';
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Short name & level line right below HP bar
    const label = troop.isDefeated
      ? `${troop.shortName} (NGẤT)`
      : `${troop.shortName} Lv.${troop.level}`;
    this.drawCrispText(ctx, label, x, by + barH + 11, {
      font: `700 10.5px ${CANVAS_FONT}`,
      fillStyle: troop.isDefeated ? '#fca5a5' : troop.palette?.accent || '#f8fafc',
      strokeStyle: '#000000',
      lineWidth: 2.1,
    });

    // Active status micro-chip under label
    if (hasTaunt || hasDefBuff) {
      const chipText = hasTaunt ? '🛡 Khiêu Khích' : '🔰 +10% Thủ';
      const chipColor = hasTaunt ? '#fbbf24' : '#93c5fd';
      this.drawCrispText(ctx, chipText, x, by + barH + 23, {
        font: `700 9.5px ${CANVAS_FONT}`,
        fillStyle: chipColor,
        strokeStyle: '#000000',
        lineWidth: 2,
      });
    }
    ctx.restore();
  }

  // Layer 5: Additive VFX
  drawVfxEffects(ctx, effects) {
    for (const fx of effects) {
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
        this.drawFallbackVfx(ctx, fx, t);
      }

      ctx.restore();
    }
  }

  drawFallbackVfx(ctx, fx, t) {
    const fade = 1 - t;
    const expand = 0.55 + t * 0.9;
    ctx.save();
    ctx.translate(fx.x, fx.y);

    if (fx.type === 'thunder') {
      // Branching lightning column from sky
      ctx.globalAlpha = fade;
      const beamGrad = ctx.createLinearGradient(0, -360, 0, 20);
      beamGrad.addColorStop(0, 'rgba(130, 220, 255, 0)');
      beamGrad.addColorStop(0.3, '#88d8ff');
      beamGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(-18 * fade, -360, 36 * fade, 380);

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4 * fade;
      ctx.beginPath();
      ctx.moveTo(0, -360);
      ctx.lineTo(-22, -260);
      ctx.lineTo(18, -170);
      ctx.lineTo(-14, -84);
      ctx.lineTo(4, 12);
      ctx.stroke();

      ctx.strokeStyle = fx.color || '#64d2ff';
      ctx.lineWidth = 3 * fade;
      ctx.beginPath();
      ctx.ellipse(0, 12, 92 * expand, 28 * expand, 0, 0, Math.PI * 2);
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
        ctx.lineTo(Math.cos(a) * 115 * expand, -48 + Math.sin(a) * 72 * expand);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(0, -24, 110 * expand, 42 * expand, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.type === 'arrow_rain') {
      ctx.globalAlpha = fade;
      ctx.strokeStyle = fx.color || '#7cffb2';
      ctx.lineWidth = 3.5;
      for (let i = -2; i <= 2; i += 1) {
        const sx = i * 28 - 90 + t * 130;
        const sy = -220 + t * 230 + Math.abs(i) * 14;
        ctx.beginPath();
        ctx.moveTo(sx - 34, sy - 42);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5 * fade;
      ctx.beginPath();
      ctx.arc(0, -48, 56 * expand, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.type === 'fire_burst') {
      ctx.globalAlpha = fade;
      const fireGrad = ctx.createRadialGradient(0, -56, 6, 0, -56, 130 * expand);
      fireGrad.addColorStop(0, '#fff7cc');
      fireGrad.addColorStop(0.38, fx.color || '#ff8a2a');
      fireGrad.addColorStop(1, 'rgba(255, 60, 10, 0)');
      ctx.fillStyle = fireGrad;
      ctx.beginPath();
      ctx.arc(0, -56, 130 * expand, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 10; i += 1) {
        const a = (i * Math.PI) / 5 + t * 0.6;
        const r = 40 + t * 110;
        ctx.fillStyle = '#ffe599';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r, -56 + Math.sin(a) * r * 0.7, 6 * fade, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Classic fiery slash arc
      ctx.globalAlpha = fade;
      ctx.translate(0, -56);
      ctx.rotate(-0.5 + t * 0.8);
      ctx.strokeStyle = fx.color || '#ff9f43';
      ctx.lineWidth = 24 * fade;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 82 * expand, -Math.PI * 0.65, Math.PI * 0.25);
      ctx.stroke();

      ctx.strokeStyle = '#fff9d6';
      ctx.lineWidth = 8 * fade;
      ctx.beginPath();
      ctx.arc(0, 0, 82 * expand, -Math.PI * 0.58, Math.PI * 0.2);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Layer 6: Floating combat text & labels
  drawFloatingTexts(ctx, texts) {
    for (const item of texts) {
      const t = Math.max(0, Math.min(1, item.elapsed / item.duration));
      const yOffset = -t * 58;
      const alpha = t < 0.72 ? 1 : 1 - (t - 0.72) / 0.28;
      const scale = t < 0.14 ? 0.65 + (t / 0.14) * 0.5 : t < 0.28 ? 1.15 - ((t - 0.14) / 0.14) * 0.15 : 1;

      ctx.save();
      ctx.translate(Math.round(item.x), Math.round(item.y + yOffset));
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.max(0, alpha);
      this.drawCrispText(ctx, item.text, 0, 0, {
        font: `800 ${item.fontSize || 24}px ${CANVAS_FONT}`,
        fillStyle: item.color || '#ffe082',
        strokeStyle: '#000000',
        lineWidth: 2.8,
        textAlign: 'center',
      });
      ctx.restore();
    }
  }

  hitTestEnemy(logicalX, logicalY, enemies) {
    if (!Array.isArray(enemies)) return null;
    const alive = enemies.filter((e) => e.hp > 0).sort((a, b) => b.y - a.y);
    for (const enemy of alive) {
      const halfW = 72 * enemy.scale;
      const topY = enemy.y - (enemy.headHeight || 190) * enemy.scale;
      const bottomY = enemy.y + 18 * enemy.scale;
      if (
        logicalX >= enemy.x - halfW &&
        logicalX <= enemy.x + halfW &&
        logicalY >= topY &&
        logicalY <= bottomY
      ) {
        return enemy;
      }
    }
    return null;
  }
}
