import { BUILDINGS } from '../data/buildings.js';

const RIVER_CONTROL_POINTS = [
  { x: 0.14, y: 0.38 },
  { x: 0.11, y: 0.54 },
  { x: 0.13, y: 0.70 },
  { x: 0.22, y: 0.85 },
  { x: 0.28, y: 0.96 },
];

const FOUNTAIN_POINTS = [
  { x: 0.255, y: 0.39, phaseOffset: 0 },
  { x: 0.405, y: 0.39, phaseOffset: 0.48 },
];

const ANCHORED_BUILDING_IDS = ['academy', 'farm', 'town_hall', 'campaign_gate'];

const PARALLAX_LERP = 0.035;
const PARALLAX_BG_SCALE = 1.01;
const PARALLAX_BG_MAX_X = 2.5;
const PARALLAX_BG_MAX_Y = 1.5;
const PARALLAX_FG_MAX_X = 3.5;
const PARALLAX_FG_MAX_Y = 2.0;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleRiverSpline(u) {
  const pts = RIVER_CONTROL_POINTS;
  const segCount = pts.length - 1;
  const scaled = clamp(u, 0, 1) * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - idx;

  const p0 = pts[Math.max(0, idx - 1)];
  const p1 = pts[idx];
  const p2 = pts[Math.min(pts.length - 1, idx + 1)];
  const p3 = pts[Math.min(pts.length - 1, idx + 2)];

  const x = catmullRom(p0.x, p1.x, p2.x, p3.x, localT);
  const y = catmullRom(p0.y, p1.y, p2.y, p3.y, localT);

  const eps = 0.004;
  const uNext = Math.min(1, clamp(u, 0, 1) + eps);
  const uPrev = Math.max(0, clamp(u, 0, 1) - eps);
  const scN = uNext * segCount;
  const iN = Math.min(segCount - 1, Math.floor(scN));
  const ltN = scN - iN;
  const scP = uPrev * segCount;
  const iP = Math.min(segCount - 1, Math.floor(scP));
  const ltP = scP - iP;

  const xNext = catmullRom(
    pts[Math.max(0, iN - 1)].x,
    pts[iN].x,
    pts[Math.min(pts.length - 1, iN + 1)].x,
    pts[Math.min(pts.length - 1, iN + 2)].x,
    ltN
  );
  const yNext = catmullRom(
    pts[Math.max(0, iN - 1)].y,
    pts[iN].y,
    pts[Math.min(pts.length - 1, iN + 1)].y,
    pts[Math.min(pts.length - 1, iN + 2)].y,
    ltN
  );
  const xPrev = catmullRom(
    pts[Math.max(0, iP - 1)].x,
    pts[iP].x,
    pts[Math.min(pts.length - 1, iP + 1)].x,
    pts[Math.min(pts.length - 1, iP + 2)].x,
    ltP
  );
  const yPrev = catmullRom(
    pts[Math.max(0, iP - 1)].y,
    pts[iP].y,
    pts[Math.min(pts.length - 1, iP + 1)].y,
    pts[Math.min(pts.length - 1, iP + 2)].y,
    ltP
  );

  const dx = xNext - xPrev;
  const dy = yNext - yPrev;
  const mag = Math.hypot(dx, dy) || 1;
  const tx = dx / mag;
  const ty = dy / mag;
  // Normal perpendicular to flow direction
  const nx = -ty;
  const ny = tx;
  // Perspective river half-width (narrower upstream, wider near bridge/foreground)
  const halfWidth = 0.014 + (0.042 - 0.014) * Math.pow(clamp(u, 0, 1), 1.25);

  return { x, y, tx, ty, nx, ny, halfWidth };
}

function getFallbackAnchor(id) {
  const b = BUILDINGS[id];
  if (!b) return { u: 0.5, v: 0.5, rw: 0.12, rh: 0.12 };
  const rw = (b.mapWidthPct || 13) / 100;
  // Preserve 16:9 aspect approximation when node rect is unavailable
  const rh = b.mapHeightPct ? b.mapHeightPct / 100 : rw * (16 / 9);
  const cx = (b.mapPosition?.x ?? 50) / 100;
  const cy = (b.mapPosition?.y ?? 50) / 100;
  const anchorY = b.isHotspot || !b.unlocked ? 0.5 : 0.85;
  return {
    u: cx - rw * 0.5,
    v: cy - rh * anchorY,
    rw,
    rh,
  };
}

export class CityAmbientVfx {
  constructor({ containerEl, canvasEl, backdropEl, mapLayerEl, getBuildingNode }) {
    this.containerEl = containerEl;
    this.canvasEl = canvasEl;
    this.ctx = canvasEl ? canvasEl.getContext('2d') : null;
    this.backdropEl = backdropEl;
    this.mapLayerEl = mapLayerEl;
    this.getBuildingNode = typeof getBuildingNode === 'function' ? getBuildingNode : () => null;

    this.width = 1280;
    this.height = 720;
    this.dpr = 1;
    this.running = false;
    this.rafId = null;
    this.lastTime = 0;
    this.time = 0;

    // Parallax state
    this.parallaxDisabled = false;
    this.targetMouseX = 0;
    this.targetMouseY = 0;
    this.smoothMouseX = 0;
    this.smoothMouseY = 0;
    this.bgOffsetX = 0;
    this.bgOffsetY = 0;
    this.bgScale = PARALLAX_BG_SCALE;
    this.fgOffsetX = 0;
    this.fgOffsetY = 0;
    this.lastBgTransform = '';
    this.lastFgTransform = '';

    // Cached DOM building boxes in normalized [0..1] coords relative to mapLayerEl
    this.anchors = new Map();
    for (const id of ANCHORED_BUILDING_IDS) {
      this.anchors.set(id, getFallbackAnchor(id));
    }

    // Ambient particle systems
    this.clouds = this.createClouds();
    this.birds = [];
    this.birdSpawnTimer = 3.0 + Math.random() * 1.5;

    this.riverStreaks = this.createRiverStreaks(30);
    this.riverSparkles = this.createRiverSparkles(22);

    this.academyMotes = this.createAcademyMotes(10);
    this.farmSmoke = this.createFarmSmoke(9);
    this.farmGardenCritters = this.createFarmGardenCritters();
    this.townHallMotes = this.createTownHallMotes(7);
    this.townHallGlintTimer = 2.6 + Math.random() * 2.2;
    this.townHallGlintAge = -1;
    this.townHallGlintDuration = 0.9;
    this.portalEmbers = this.createPortalEmbers(12);

    this.boundTick = (now) => this.tick(now);
    this.boundPointerMove = (e) => this.onPointerMove(e);
    this.boundPointerLeave = () => this.onPointerLeave();
    this.boundVisibilityChange = () => this.onVisibilityChange();

    window.addEventListener('pointermove', this.boundPointerMove, { passive: true });
    document.addEventListener('mouseleave', this.boundPointerLeave, { passive: true });
    window.addEventListener('blur', this.boundPointerLeave);
    document.addEventListener('visibilitychange', this.boundVisibilityChange);

    this.resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined' && this.containerEl) {
      this.resizeObserver = new ResizeObserver(() => {
        this.syncResolution();
        this.refreshBuildingAnchors();
      });
      this.resizeObserver.observe(this.containerEl);
    }

    this.syncResolution();
    this.refreshBuildingAnchors();
  }

  /* ==================== Particle Factories ==================== */

  createClouds() {
    return [
      { x: 0.14, y: 0.055, w: 0.24, h: 0.042, speed: 0.0085, alpha: 0.11, puffs: 4, seed: 1.1 },
      { x: 0.56, y: 0.105, w: 0.30, h: 0.048, speed: 0.0062, alpha: 0.10, puffs: 4, seed: 2.7 },
      { x: 0.84, y: 0.165, w: 0.26, h: 0.040, speed: 0.0098, alpha: 0.125, puffs: 3, seed: 4.3 },
    ];
  }

  createRiverStreaks(count) {
    const arr = [];
    for (let i = 0; i < count; i += 1) {
      arr.push({
        t: i / count + (Math.random() * 0.03),
        speed: 0.052 + Math.random() * 0.042,
        len: 0.055 + Math.random() * 0.055,
        lane: (Math.random() * 2 - 1) * 0.72,
        width: 1.1 + Math.random() * 1.15,
        peakAlpha: 0.22 + Math.random() * 0.13,
      });
    }
    return arr;
  }

  resetRiverSparkle(sparkle, randomAge = false) {
    if (sparkle.zone === 'bridge') {
      sparkle.x = 0.22 + Math.random() * 0.09;
      sparkle.y = 0.855 + Math.random() * 0.11;
    } else {
      let t = 0.06 + Math.random() * 0.88;
      if (t > 0.65 && t < 0.775) {
        t = t < 0.71 ? 0.62 - Math.random() * 0.15 : 0.79 + Math.random() * 0.12;
      }
      const sp = sampleRiverSpline(t);
      const lane = (Math.random() * 2 - 1) * 0.74;
      sparkle.x = sp.x + sp.nx * lane * sp.halfWidth;
      sparkle.y = sp.y + sp.ny * lane * sp.halfWidth;
    }
    sparkle.size = 2.0 + Math.random() * 2.8;
    sparkle.cycleSpeed = 1.6 + Math.random() * 1.8;
    sparkle.age = randomAge ? Math.random() * (Math.PI / sparkle.cycleSpeed) : 0;
  }

  createRiverSparkles(count) {
    const arr = [];
    for (let i = 0; i < count; i += 1) {
      const sp = {
        zone: i < 7 ? 'bridge' : 'river',
        x: 0,
        y: 0,
        size: 2.5,
        cycleSpeed: 2,
        age: 0,
      };
      this.resetRiverSparkle(sp, true);
      arr.push(sp);
    }
    return arr;
  }

  createAcademyMotes(count) {
    const arr = [];
    for (let i = 0; i < count; i += 1) {
      arr.push({
        life: Math.random(),
        speed: 0.22 + Math.random() * 0.22,
        ox: (Math.random() * 2 - 1) * 0.13,
        rise: 0.10 + Math.random() * 0.14,
        swayAmp: 0.012 + Math.random() * 0.018,
        swayFreq: 2.0 + Math.random() * 2.0,
        phase: Math.random() * Math.PI * 2,
        radius: 1.4 + Math.random() * 1.8,
      });
    }
    return arr;
  }

  createFarmSmoke(count) {
    const arr = [];
    for (let i = 0; i < count; i += 1) {
      arr.push({
        life: i / count,
        speed: 0.19 + Math.random() * 0.07,
        driftX: 16 + Math.random() * 16,
        riseY: 36 + Math.random() * 22,
        swayAmp: 4 + Math.random() * 5,
        phase: Math.random() * Math.PI * 2,
        startR: 3.4 + Math.random() * 1.8,
        endR: 11.5 + Math.random() * 4.5,
      });
    }
    return arr;
  }

  createFarmGardenCritters() {
    return [
      { type: 'butterfly', angle: 0.2, speed: 0.55, rx: 0.24, ry: 0.11, bobFreq: 2.3, flapSpeed: 11, color: '#ffe57f', size: 3.8 },
      { type: 'butterfly', angle: 3.3, speed: -0.44, rx: 0.20, ry: 0.13, bobFreq: 2.9, flapSpeed: 13, color: '#ffd180', size: 3.2 },
      { type: 'pollen', angle: 1.4, speed: 0.34, rx: 0.26, ry: 0.12, bobFreq: 1.9, flapSpeed: 0, color: '#fff3a8', size: 2.1 },
      { type: 'pollen', angle: 4.5, speed: 0.42, rx: 0.22, ry: 0.10, bobFreq: 2.1, flapSpeed: 0, color: '#ffe066', size: 1.8 },
    ];
  }

  createTownHallMotes(count) {
    const arr = [];
    for (let i = 0; i < count; i += 1) {
      arr.push({
        u: 0.16 + Math.random() * 0.68,
        v: 0.38 + Math.random() * 0.50,
        driftAmpX: 0.025 + Math.random() * 0.03,
        driftAmpY: 0.02 + Math.random() * 0.03,
        speed: 0.45 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        radius: 1.4 + Math.random() * 1.6,
      });
    }
    return arr;
  }

  createPortalEmbers(count) {
    const arr = [];
    for (let i = 0; i < count; i += 1) {
      arr.push({
        life: Math.random(),
        speed: 0.42 + Math.random() * 0.46,
        angle: -Math.PI * 0.5 + (Math.random() * 2 - 1) * 1.35,
        dist: 18 + Math.random() * 26,
        size: 1.3 + Math.random() * 1.9,
        wobblePhase: Math.random() * Math.PI * 2,
      });
    }
    return arr;
  }

  spawnBirdFlock() {
    const count = 2 + Math.floor(Math.random() * 2); // 2 or 3 birds
    const goRight = Math.random() < 0.65;
    const startX = goRight ? -0.04 : 1.04;
    const startY = 0.07 + Math.random() * 0.13;
    const speedX = (goRight ? 1 : -1) * (0.046 + Math.random() * 0.020);
    const speedY = -0.008 + Math.random() * 0.005;

    for (let i = 0; i < count; i += 1) {
      const trailSign = goRight ? -1 : 1;
      const vOffset = i === 0 ? 0 : (i % 2 === 1 ? -1 : 1);
      this.birds.push({
        x: startX + trailSign * i * (0.018 + Math.random() * 0.008),
        y: startY + vOffset * (0.012 + Math.random() * 0.008),
        vx: speedX * (0.96 + Math.random() * 0.08),
        vy: speedY + (Math.random() * 0.003 - 0.0015),
        size: 4.5 + Math.random() * 2.2,
        flapSpeed: 6.5 + Math.random() * 2.0,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  /* ==================== Lifecycle & Sizing ==================== */

  syncResolution() {
    if (!this.canvasEl) return;
    const logicalW = (this.containerEl && this.containerEl.clientWidth) || 1280;
    const logicalH = (this.containerEl && this.containerEl.clientHeight) || 720;
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 1.5));
    const targetW = Math.round(logicalW * dpr);
    const targetH = Math.round(logicalH * dpr);

    this.width = logicalW;
    this.height = logicalH;
    this.dpr = dpr;

    if (this.canvasEl.width !== targetW || this.canvasEl.height !== targetH) {
      this.canvasEl.width = targetW;
      this.canvasEl.height = targetH;
    }
  }

  refreshBuildingAnchors() {
    const layerRect = this.mapLayerEl ? this.mapLayerEl.getBoundingClientRect() : null;
    if (!layerRect || !layerRect.width || !layerRect.height) {
      for (const id of ANCHORED_BUILDING_IDS) {
        this.anchors.set(id, getFallbackAnchor(id));
      }
      return;
    }

    for (const id of ANCHORED_BUILDING_IDS) {
      const node = this.getBuildingNode(id);
      if (!node) {
        this.anchors.set(id, getFallbackAnchor(id));
        continue;
      }
      const nodeRect = node.getBoundingClientRect();
      if (!nodeRect.width || !nodeRect.height) {
        this.anchors.set(id, getFallbackAnchor(id));
        continue;
      }
      this.anchors.set(id, {
        u: (nodeRect.left - layerRect.left) / layerRect.width,
        v: (nodeRect.top - layerRect.top) / layerRect.height,
        rw: nodeRect.width / layerRect.width,
        rh: nodeRect.height / layerRect.height,
      });
    }
  }

  getBuildingBox(id) {
    const a = this.anchors.get(id) || getFallbackAnchor(id);
    return {
      x: a.u * this.width,
      y: a.v * this.height,
      w: a.rw * this.width,
      h: a.rh * this.height,
    };
  }

  onPointerMove(event) {
    if (!this.running || this.parallaxDisabled || !this.containerEl) return;
    if (document.querySelector('.result-modal:not(.hidden)')) return;
    const rect = this.containerEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = clamp(((event.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1);
    const ny = clamp(((event.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1);
    this.targetMouseX = nx;
    this.targetMouseY = ny;
  }

  onPointerLeave() {
    this.targetMouseX = 0;
    this.targetMouseY = 0;
  }

  onVisibilityChange() {
    if (!document.hidden) {
      this.lastTime = performance.now();
    }
  }

  setParallaxDisabled(disabled) {
    this.parallaxDisabled = Boolean(disabled);
    if (this.parallaxDisabled) {
      this.targetMouseX = 0;
      this.targetMouseY = 0;
      this.smoothMouseX = 0;
      this.smoothMouseY = 0;
      this.bgOffsetX = 0;
      this.bgOffsetY = 0;
      this.fgOffsetX = 0;
      this.fgOffsetY = 0;
      this.bgScale = 1;
      this.lastBgTransform = '';
      this.lastFgTransform = '';
      if (this.backdropEl) this.backdropEl.style.transform = '';
      if (this.mapLayerEl) this.mapLayerEl.style.transform = '';
      if (this.canvasEl) this.canvasEl.style.transform = '';
    } else {
      this.bgScale = PARALLAX_BG_SCALE;
      this.applyParallaxTransforms();
    }
  }

  applyParallaxTransforms() {
    if (this.parallaxDisabled) return;
    const bgTransform = `translate3d(${this.bgOffsetX.toFixed(2)}px, ${this.bgOffsetY.toFixed(2)}px, 0) scale(${PARALLAX_BG_SCALE})`;
    if (this.backdropEl && bgTransform !== this.lastBgTransform) {
      this.lastBgTransform = bgTransform;
      this.backdropEl.style.transform = bgTransform;
    }
    const fgTransform = `translate3d(${this.fgOffsetX.toFixed(2)}px, ${this.fgOffsetY.toFixed(2)}px, 0)`;
    if (fgTransform !== this.lastFgTransform) {
      this.lastFgTransform = fgTransform;
      if (this.mapLayerEl) {
        this.mapLayerEl.style.transform = fgTransform;
      }
      if (this.canvasEl) {
        this.canvasEl.style.transform = fgTransform;
      }
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.syncResolution();
    this.refreshBuildingAnchors();
    if (!this.parallaxDisabled) {
      this.bgScale = PARALLAX_BG_SCALE;
      this.applyParallaxTransforms();
    }
    this.lastTime = performance.now();
    this.rafId = window.requestAnimationFrame(this.boundTick);
  }

  stop() {
    this.running = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  destroy() {
    this.stop();
    window.removeEventListener('pointermove', this.boundPointerMove);
    document.removeEventListener('mouseleave', this.boundPointerLeave);
    window.removeEventListener('blur', this.boundPointerLeave);
    document.removeEventListener('visibilitychange', this.boundVisibilityChange);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }

  /* ==================== Update & Render Loop ==================== */

  tick(now) {
    if (!this.running) return;
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = clamp(rawDt, 0.001, 0.05);

    this.update(dt);
    this.render();
    this.rafId = window.requestAnimationFrame(this.boundTick);
  }

  updateParallax(dt) {
    if (this.parallaxDisabled) {
      this.bgOffsetX = 0;
      this.bgOffsetY = 0;
      this.fgOffsetX = 0;
      this.fgOffsetY = 0;
      this.bgScale = 1;
      return;
    }
    // Frame-rate-normalized heavy-inertia lerp (0.035 per 60fps frame)
    const lerpFactor = 1 - Math.pow(1 - PARALLAX_LERP, dt * 60);
    this.smoothMouseX += (this.targetMouseX - this.smoothMouseX) * lerpFactor;
    this.smoothMouseY += (this.targetMouseY - this.smoothMouseY) * lerpFactor;

    if (Math.abs(this.targetMouseX - this.smoothMouseX) < 0.0005) {
      this.smoothMouseX = this.targetMouseX;
    }
    if (Math.abs(this.targetMouseY - this.smoothMouseY) < 0.0005) {
      this.smoothMouseY = this.targetMouseY;
    }

    this.bgOffsetX = this.smoothMouseX * -PARALLAX_BG_MAX_X;
    this.bgOffsetY = this.smoothMouseY * -PARALLAX_BG_MAX_Y;
    this.bgScale = PARALLAX_BG_SCALE;

    this.fgOffsetX = this.smoothMouseX * -PARALLAX_FG_MAX_X;
    this.fgOffsetY = this.smoothMouseY * -PARALLAX_FG_MAX_Y;

    this.applyParallaxTransforms();
  }

  update(dt) {
    this.time += dt;
    this.updateParallax(dt);

    // Clouds
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > 1.25) c.x = -0.25;
    }

    // Birds
    if (this.birds.length === 0) {
      this.birdSpawnTimer -= dt;
      if (this.birdSpawnTimer <= 0) {
        this.spawnBirdFlock();
        this.birdSpawnTimer = 6.0 + Math.random() * 4.0;
      }
    } else {
      for (let i = this.birds.length - 1; i >= 0; i -= 1) {
        const b = this.birds[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.x < -0.10 || b.x > 1.10 || b.y < -0.06 || b.y > 0.35) {
          this.birds.splice(i, 1);
        }
      }
    }

    // River streaks
    for (const s of this.riverStreaks) {
      s.t += s.speed * dt;
      if (s.t >= 1) s.t -= 1;
    }

    // River sparkles
    for (const sp of this.riverSparkles) {
      sp.age += dt;
      const period = Math.PI / sp.cycleSpeed;
      if (sp.age >= period) {
        this.resetRiverSparkle(sp, false);
      }
    }

    // Academy energy motes
    for (const m of this.academyMotes) {
      m.life += m.speed * dt;
      if (m.life >= 1) {
        m.life -= 1;
        m.ox = (Math.random() * 2 - 1) * 0.13;
        m.rise = 0.10 + Math.random() * 0.14;
      }
    }

    // Farm chimney smoke
    for (const sm of this.farmSmoke) {
      sm.life += sm.speed * dt;
      if (sm.life >= 1) sm.life -= 1;
    }

    // Farm butterflies / pollen
    for (const cr of this.farmGardenCritters) {
      cr.angle += cr.speed * dt;
    }

    // Town hall spire glint
    if (this.townHallGlintAge >= 0) {
      this.townHallGlintAge += dt;
      if (this.townHallGlintAge >= this.townHallGlintDuration) {
        this.townHallGlintAge = -1;
        this.townHallGlintTimer = 4.5 + Math.random() * 3.0;
      }
    } else {
      this.townHallGlintTimer -= dt;
      if (this.townHallGlintTimer <= 0) {
        this.townHallGlintAge = 0;
      }
    }

    // Campaign portal embers
    for (const e of this.portalEmbers) {
      e.life += e.speed * dt;
      if (e.life >= 1) {
        e.life -= 1;
        e.angle = -Math.PI * 0.5 + (Math.random() * 2 - 1) * 1.35;
        e.dist = 18 + Math.random() * 26;
      }
    }
  }

  render() {
    if (!this.ctx) return;
    const ctx = this.ctx;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Background-locked layer (keeps clouds, birds, river, sparkles, fountains glued to city_hub.png)
    ctx.save();
    if (!this.parallaxDisabled) {
      const cx = this.width * 0.5;
      const cy = this.height * 0.5;
      ctx.translate(
        cx + (this.bgOffsetX - this.fgOffsetX),
        cy + (this.bgOffsetY - this.fgOffsetY)
      );
      ctx.scale(this.bgScale, this.bgScale);
      ctx.translate(-cx, -cy);
    }

    this.drawClouds(ctx);
    this.drawBirds(ctx);
    this.drawRiverStreaks(ctx);
    this.drawRiverSparkles(ctx);
    this.drawFountains(ctx);
    ctx.restore();

    // 2. Foreground building-locked layer (shares mapLayerEl's translate3d directly)
    this.drawAcademyVfx(ctx);
    this.drawFarmVfx(ctx);
    this.drawTownHallVfx(ctx);
    this.drawCampaignGateVfx(ctx);
  }

  /* ==================== Background-Locked Renderers ==================== */

  drawClouds(ctx) {
    const w = this.width;
    const h = this.height;
    for (const c of this.clouds) {
      const cx = c.x * w;
      const cy = c.y * h;
      const rx = c.w * w * 0.5;
      const ry = c.h * h * 0.5;

      for (let i = 0; i < c.puffs; i += 1) {
        const frac = c.puffs === 1 ? 0 : i / (c.puffs - 1) - 0.5;
        const px = cx + frac * rx * 1.15 + Math.sin(this.time * 0.22 + c.seed + i) * 6;
        const py = cy + Math.cos(c.seed + i * 1.7) * ry * 0.36;
        const prx = rx * (0.72 + (i % 2) * 0.24);
        const pry = ry * (0.85 + (i % 2) * 0.22);

        ctx.save();
        ctx.translate(px, py);
        ctx.scale(1, pry / prx);
        const grad = ctx.createRadialGradient(0, 0, prx * 0.08, 0, 0, prx);
        grad.addColorStop(0, `rgba(255, 250, 240, ${c.alpha})`);
        grad.addColorStop(0.55, `rgba(245, 246, 252, ${c.alpha * 0.48})`);
        grad.addColorStop(1, 'rgba(245, 246, 252, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, prx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  drawBirds(ctx) {
    if (this.birds.length === 0) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(36, 32, 46, 0.62)';
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';

    for (const b of this.birds) {
      const bx = b.x * this.width;
      const by = b.y * this.height;
      const s = b.size;
      const flap = Math.sin(this.time * b.flapSpeed + b.phase);
      const wingTipY = -s * (0.48 * flap + 0.12);
      const wingMidY = -s * (0.34 + 0.26 * flap);

      ctx.beginPath();
      ctx.moveTo(bx - s, by + wingTipY);
      ctx.quadraticCurveTo(bx - s * 0.45, by + wingMidY, bx, by);
      ctx.quadraticCurveTo(bx + s * 0.45, by + wingMidY, bx + s, by + wingTipY);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawRiverStreaks(ctx) {
    const w = this.width;
    const h = this.height;
    const samples = 7;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const s of this.riverStreaks) {
      const tMid = s.t;
      const tStart = tMid - s.len * 0.5;
      const tEnd = tMid + s.len * 0.5;
      if (tEnd <= 0 || tStart >= 1) continue;

      // Soft fade at river entrance and bottom exit
      let endFade = 1;
      if (tMid < 0.12) endFade = clamp(tMid / 0.12, 0, 1);
      else if (tMid > 0.88) endFade = clamp((1 - tMid) / 0.12, 0, 1);

      // Subtle dip where the stone bridge deck crosses over
      const bridgeDip = tMid >= 0.65 && tMid <= 0.77 ? 0.22 : 1;
      const alpha = s.peakAlpha * endFade * bridgeDip;
      if (alpha <= 0.015) continue;

      ctx.strokeStyle = `rgba(215, 245, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = s.width;
      ctx.beginPath();

      let started = false;
      for (let i = 0; i < samples; i += 1) {
        const frac = i / (samples - 1);
        const u = clamp(tStart + (tEnd - tStart) * frac, 0, 1);
        const sp = sampleRiverSpline(u);
        const wobble = Math.sin(this.time * 1.4 + s.lane * 8 + frac * 3) * 0.08;
        const px = (sp.x + sp.nx * (s.lane + wobble) * sp.halfWidth) * w;
        const py = (sp.y + sp.ny * (s.lane + wobble) * sp.halfWidth) * h;
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  drawRiverSparkles(ctx) {
    const w = this.width;
    const h = this.height;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sp of this.riverSparkles) {
      const sVal = Math.max(0, Math.sin(sp.age * sp.cycleSpeed));
      const brightness = Math.pow(sVal, 4);
      if (brightness < 0.04) continue;

      const x = sp.x * w;
      const y = sp.y * h;
      const r = sp.size * (0.55 + brightness * 0.75);

      ctx.fillStyle = `rgba(235, 252, 255, ${(brightness * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(x, y - r * 1.4);
      ctx.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r * 1.4, y);
      ctx.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r * 1.4);
      ctx.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r * 1.4, y);
      ctx.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r * 1.4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = `rgba(180, 238, 255, ${(brightness * 0.4).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawFountains(ctx) {
    const w = this.width;
    const h = this.height;

    ctx.save();
    for (const f of FOUNTAIN_POINTS) {
      const cx = f.x * w;
      const cy = f.y * h;

      for (let i = 0; i < 2; i += 1) {
        const progress = (this.time * 0.52 + f.phaseOffset + i * 0.5) % 1;
        const rx = (0.004 + progress * 0.013) * w;
        const ry = rx * 0.46;
        const alpha = (1 - progress) * 0.52;

        ctx.strokeStyle = `rgba(210, 245, 255, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.25 - progress * 0.45;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Subtle water crown sparkle at the spout
      const spoutPulse = 0.5 + 0.5 * Math.sin(this.time * 4.2 + f.phaseOffset * 6);
      ctx.fillStyle = `rgba(235, 252, 255, ${(0.35 + spoutPulse * 0.4).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(cx, cy - h * 0.012, 1.8 + spoutPulse * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ==================== Building-Anchored Renderers ==================== */

  drawAcademyVfx(ctx) {
    const box = this.getBuildingBox('academy');
    const cx = box.x + box.w * 0.355;
    const cy = box.y + box.h * 0.095;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.2);
    const glowR = box.w * (0.14 + 0.035 * pulse);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
    grad.addColorStop(0, `rgba(200, 248, 255, ${(0.36 + pulse * 0.14).toFixed(3)})`);
    grad.addColorStop(0.45, `rgba(72, 190, 255, ${(0.18 + pulse * 0.08).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(50, 140, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Floating cyan energy motes
    for (const m of this.academyMotes) {
      const fade = Math.sin(m.life * Math.PI);
      const mx = cx + box.w * (m.ox + Math.sin(this.time * m.swayFreq + m.phase) * m.swayAmp);
      const my = cy + box.h * 0.03 - box.h * m.rise * m.life;

      ctx.fillStyle = `rgba(170, 242, 255, ${(fade * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(mx, my, m.radius * (0.7 + fade * 0.5), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(80, 195, 255, ${(fade * 0.35).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(mx, my, m.radius * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawFarmVfx(ctx) {
    const box = this.getBuildingBox('farm');
    const chimneyX = box.x + box.w * 0.295;
    const chimneyY = box.y + box.h * 0.245;

    // 1. Wavy kitchen smoke puffs
    ctx.save();
    for (const sm of this.farmSmoke) {
      const t = sm.life;
      const sx =
        chimneyX +
        t * sm.driftX +
        Math.sin(t * Math.PI * 2.2 + sm.phase + this.time * 0.6) * sm.swayAmp;
      const sy = chimneyY - t * sm.riseY;
      const r = sm.startR + (sm.endR - sm.startR) * t;
      const alpha = Math.sin(t * Math.PI) * 0.26;
      if (alpha <= 0.01) continue;

      const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      grad.addColorStop(0, `rgba(244, 242, 238, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.6, `rgba(235, 234, 230, ${(alpha * 0.5).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(235, 234, 230, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. Golden pollen motes / tiny butterflies over the fenced garden
    const gardenX = box.x + box.w * 0.56;
    const gardenY = box.y + box.h * 0.72;
    ctx.save();
    for (const cr of this.farmGardenCritters) {
      const x = gardenX + Math.cos(cr.angle) * box.w * cr.rx;
      const y =
        gardenY +
        Math.sin(cr.angle * 1.3) * box.h * cr.ry +
        Math.sin(this.time * cr.bobFreq + cr.angle) * 4.5;

      if (cr.type === 'butterfly') {
        const wingOpen = 0.25 + 0.75 * Math.abs(Math.sin(this.time * cr.flapSpeed + cr.angle));
        const s = cr.size;
        ctx.fillStyle = cr.color;
        ctx.beginPath();
        ctx.ellipse(x - s * 0.55 * wingOpen, y - s * 0.15, s * 0.65 * wingOpen, s * 0.42, -0.35, 0, Math.PI * 2);
        ctx.ellipse(x + s * 0.55 * wingOpen, y - s * 0.15, s * 0.65 * wingOpen, s * 0.42, 0.35, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const pulse = 0.45 + 0.55 * Math.sin(this.time * 3.1 + cr.angle * 3);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(255, 232, 128, ${(0.35 + pulse * 0.5).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, cr.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.restore();
  }

  drawTownHallVfx(ctx) {
    const box = this.getBuildingBox('town_hall');

    // Warm golden floating motes around the central plaza
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of this.townHallMotes) {
      const mx =
        box.x +
        box.w * (m.u + Math.sin(this.time * m.speed + m.phase) * m.driftAmpX);
      const my =
        box.y +
        box.h * (m.v + Math.cos(this.time * m.speed * 0.8 + m.phase) * m.driftAmpY);
      const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * 2.4 + m.phase * 2));

      ctx.fillStyle = `rgba(255, 224, 130, ${(pulse * 0.72).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(mx, my, m.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 196, 86, ${(pulse * 0.25).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(mx, my, m.radius * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Periodic roof-spire glint
    if (this.townHallGlintAge >= 0) {
      const progress = clamp(this.townHallGlintAge / this.townHallGlintDuration, 0, 1);
      const intensity = Math.sin(progress * Math.PI);
      const sx = box.x + box.w * 0.50;
      const sy = box.y + box.h * 0.105;
      const rayLen = 14 + intensity * 18;

      const sheen = ctx.createRadialGradient(sx, sy, 0, sx, sy, rayLen * 0.9);
      sheen.addColorStop(0, `rgba(255, 252, 225, ${(intensity * 0.75).toFixed(3)})`);
      sheen.addColorStop(0.5, `rgba(255, 224, 128, ${(intensity * 0.28).toFixed(3)})`);
      sheen.addColorStop(1, 'rgba(255, 224, 128, 0)');
      ctx.fillStyle = sheen;
      ctx.beginPath();
      ctx.arc(sx, sy, rayLen * 0.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(sx, sy);
      ctx.rotate(Math.PI * 0.25 + progress * 0.35);
      ctx.strokeStyle = `rgba(255, 252, 220, ${(intensity * 0.9).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-rayLen, 0);
      ctx.lineTo(rayLen, 0);
      ctx.moveTo(0, -rayLen * 0.7);
      ctx.lineTo(0, rayLen * 0.7);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawCampaignGateVfx(ctx) {
    const box = this.getBuildingBox('campaign_gate');
    const cx = box.x + box.w * 0.50;
    const cy = box.y + box.h * 0.50;
    const rx = Math.max(12, box.w * 0.17);
    const ry = Math.max(14, box.h * 0.25);
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.8);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Warm radial portal aura
    const auraR = Math.max(rx, ry) * (1.8 + pulse * 0.25);
    const aura = ctx.createRadialGradient(cx, cy, 0, cx, cy, auraR);
    aura.addColorStop(0, `rgba(255, 228, 130, ${(0.42 + pulse * 0.12).toFixed(3)})`);
    aura.addColorStop(0.5, `rgba(255, 148, 42, ${(0.22 + pulse * 0.08).toFixed(3)})`);
    aura.addColorStop(1, 'rgba(255, 120, 20, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
    ctx.fill();

    // 3 concentric gently rotating elliptical energy swirl arcs
    for (let i = 0; i < 3; i += 1) {
      const scale = 0.62 + i * 0.24;
      const startAngle = this.time * (1.5 - i * 0.35) * (i % 2 === 0 ? 1 : -1) + i * 2.1;
      const arcLen = Math.PI * (0.95 + i * 0.18);
      ctx.strokeStyle =
        i === 0
          ? 'rgba(255, 220, 115, 0.48)'
          : i === 1
            ? 'rgba(255, 172, 68, 0.38)'
            : 'rgba(255, 145, 38, 0.30)';
      ctx.lineWidth = 2.0 - i * 0.35;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * scale, ry * scale, 0, startAngle, startAngle + arcLen);
      ctx.stroke();
    }

    // Outward / upward amber embers
    for (const e of this.portalEmbers) {
      const t = e.life;
      const fade = Math.sin(t * Math.PI);
      const ex =
        cx +
        Math.cos(e.angle) * e.dist * t +
        Math.sin(this.time * 4 + e.wobblePhase) * 2.5;
      const ey = cy + Math.sin(e.angle) * e.dist * t - t * 14;
      const r = e.size * (1 - t * 0.55);

      ctx.fillStyle = `rgba(255, 212, 92, ${(fade * 0.9).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(0.5, r), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
