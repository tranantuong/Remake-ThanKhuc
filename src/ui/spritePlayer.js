export const DEFAULT_CLIP_CONFIG = {
  idle: {
    frameWidth: 512,
    frameHeight: 512,
    frameCount: 6,
    fps: 8,
    loop: true,
    hitFrame: -1,
    holdLastFrame: false,
    anchorX: 0.5,
    anchorY: 0.9,
    offsetX: 0,
    offsetY: 0,
    blend: 'source-over',
  },
  run: {
    frameWidth: 256,
    frameHeight: 256,
    frameCount: 1,
    fps: 8,
    loop: true,
    hitFrame: -1,
    holdLastFrame: false,
    anchorX: 0.5,
    anchorY: 0.9,
    offsetX: 0,
    offsetY: 0,
    blend: 'source-over',
  },
  prepare: {
    frameWidth: 256,
    frameHeight: 256,
    frameCount: 1,
    fps: 4,
    loop: false,
    hitFrame: -1,
    holdLastFrame: false,
    anchorX: 0.5,
    anchorY: 0.9,
    offsetX: 0,
    offsetY: 0,
    blend: 'source-over',
  },
  attack: {
    frameWidth: 512,
    frameHeight: 512,
    frameCount: 8,
    fps: 14,
    loop: false,
    hitFrame: 4,
    holdLastFrame: false,
    anchorX: 0.5,
    anchorY: 0.9,
    offsetX: 0,
    offsetY: 0,
    blend: 'source-over',
  },
  cast: {
    frameWidth: 512,
    frameHeight: 512,
    frameCount: 8,
    fps: 12,
    loop: false,
    hitFrame: 5,
    holdLastFrame: false,
    anchorX: 0.5,
    anchorY: 0.9,
    offsetX: 0,
    offsetY: 0,
    blend: 'source-over',
  },
  hurt: {
    frameWidth: 512,
    frameHeight: 512,
    frameCount: 4,
    fps: 12,
    loop: false,
    hitFrame: -1,
    holdLastFrame: false,
    anchorX: 0.5,
    anchorY: 0.9,
    offsetX: 0,
    offsetY: 0,
    blend: 'source-over',
  },
  death: {
    frameWidth: 512,
    frameHeight: 512,
    frameCount: 6,
    fps: 10,
    loop: false,
    hitFrame: -1,
    holdLastFrame: true,
    anchorX: 0.5,
    anchorY: 0.9,
    offsetX: 0,
    offsetY: 0,
    blend: 'source-over',
  },
};

function normalizeClip(entry, animName, inheritFromIdle = null) {
  const base = DEFAULT_CLIP_CONFIG[animName] || DEFAULT_CLIP_CONFIG.idle;
  const meta =
    (entry && entry.meta) ||
    (entry && !entry.loaded && !entry.isFallback ? entry : null) ||
    {};
  const image = entry && entry.loaded && entry.image ? entry.image : null;

  const declaredCount = Number(meta.frameCount);
  const validDeclaredCount =
    Number.isFinite(declaredCount) && declaredCount > 0 ? Math.floor(declaredCount) : base.frameCount;

  let frameCount = validDeclaredCount;
  let frameWidth = Number(meta.frameWidth) > 0 ? Number(meta.frameWidth) : base.frameWidth;
  let frameHeight = Number(meta.frameHeight) > 0 ? Number(meta.frameHeight) : base.frameHeight;
  const srcX = Number.isFinite(Number(meta.srcX)) ? Math.max(0, Math.floor(Number(meta.srcX))) : 0;
  const srcY = Number.isFinite(Number(meta.srcY)) ? Math.max(0, Math.floor(Number(meta.srcY))) : 0;
  let isStatic = false;
  let hasSpriteSheet = false;

  if (image) {
    const natW = image.naturalWidth || image.width;
    const natH = image.naturalHeight || image.height;
    const availW = Math.max(0, natW - srcX);
    if (validDeclaredCount > 1) {
      const resolvedFw = Number(meta.frameWidth) > 0 ? Number(meta.frameWidth) : Math.floor(availW / validDeclaredCount);
      const resolvedFh = Number(meta.frameHeight) > 0 ? Number(meta.frameHeight) : natH;
      if (resolvedFw > 0 && availW >= resolvedFw * 2) {
        isStatic = false;
        hasSpriteSheet = true;
        frameWidth = resolvedFw;
        frameHeight = resolvedFh > 0 ? resolvedFh : natH;
        frameCount = Math.max(1, Math.min(validDeclaredCount, Math.floor(availW / resolvedFw)));
      } else {
        isStatic = true;
        hasSpriteSheet = false;
        frameCount = 1;
        frameWidth = Number(meta.frameWidth) > 0 ? Number(meta.frameWidth) : natW;
        frameHeight = Number(meta.frameHeight) > 0 ? Number(meta.frameHeight) : natH;
      }
    } else {
      isStatic = true;
      hasSpriteSheet = false;
      frameCount = 1;
      frameWidth = Number(meta.frameWidth) > 0 ? Number(meta.frameWidth) : natW;
      frameHeight = Number(meta.frameHeight) > 0 ? Number(meta.frameHeight) : natH;
    }
  } else {
    // Missing asset file: keep virtual multi-frame timeline so hitFrame & duration stay accurate
    isStatic = false;
    hasSpriteSheet = false;
    frameCount = validDeclaredCount;
  }

  const fps = Number(meta.fps) > 0 ? Number(meta.fps) : base.fps;
  const loop = typeof meta.loop === 'boolean' ? meta.loop : base.loop;
  let hitFrames = [];
  if (Array.isArray(meta.hitFrame)) {
    const parsed = meta.hitFrame
      .map((n) => Math.floor(Number(n)))
      .filter((n) => Number.isFinite(n) && n >= 0);
    hitFrames = Array.from(new Set(parsed)).sort((a, b) => a - b);
  } else if (meta.hitFrame !== undefined && meta.hitFrame !== null) {
    const n = Math.floor(Number(meta.hitFrame));
    if (Number.isFinite(n) && n >= 0) hitFrames = [n];
  } else if (Number.isFinite(Number(base.hitFrame)) && Number(base.hitFrame) >= 0) {
    hitFrames = [Math.floor(Number(base.hitFrame))];
  }
  const hitFrame = hitFrames.length > 0 ? hitFrames[0] : -1;
  const holdLastFrame =
    typeof meta.holdLastFrame === 'boolean' ? meta.holdLastFrame : Boolean(base.holdLastFrame);
  const anchorX = Number.isFinite(Number(meta.anchorX)) ? Number(meta.anchorX) : base.anchorX;
  const anchorY = Number.isFinite(Number(meta.anchorY)) ? Number(meta.anchorY) : base.anchorY;
  const offsetX = Number.isFinite(Number(meta.offsetX)) ? Number(meta.offsetX) : base.offsetX;
  const offsetY = Number.isFinite(Number(meta.offsetY)) ? Number(meta.offsetY) : base.offsetY;
  const blend = typeof meta.blend === 'string' && meta.blend ? meta.blend : base.blend;

  const renderWidth =
    Number(meta.renderWidth) > 0
      ? Number(meta.renderWidth)
      : inheritFromIdle
        ? inheritFromIdle.renderWidth
        : 0;
  const renderHeight =
    Number(meta.renderHeight) > 0
      ? Number(meta.renderHeight)
      : inheritFromIdle
        ? inheritFromIdle.renderHeight
        : 0;
  const spriteScale =
    Number(meta.scale) > 0
      ? Number(meta.scale)
      : inheritFromIdle
        ? inheritFromIdle.spriteScale
        : 0;
  const defaultFacing =
    meta.defaultFacing === 'left' || meta.defaultFacing === 'right'
      ? meta.defaultFacing
      : inheritFromIdle
        ? inheritFromIdle.defaultFacing
        : 'right';
  const attackType =
    meta.attackType === 'melee' || meta.attackType === 'ranged'
      ? meta.attackType
      : inheritFromIdle
        ? inheritFromIdle.attackType
        : null;
  const meleeOffset =
    Number(meta.meleeOffset) > 0
      ? Number(meta.meleeOffset)
      : inheritFromIdle
        ? inheritFromIdle.meleeOffset
        : 0;

  return {
    name: animName,
    image,
    isStatic,
    hasSpriteSheet,
    srcX,
    srcY,
    frameWidth,
    frameHeight,
    frameCount,
    fps,
    loop,
    hitFrame,
    hitFrames,
    holdLastFrame,
    anchorX,
    anchorY,
    offsetX,
    offsetY,
    blend,
    renderWidth,
    renderHeight,
    spriteScale,
    defaultFacing,
    attackType,
    meleeOffset,
    duration: frameCount / fps,
  };
}

export class SpritePlayer {
  constructor(clips = {}, defaultAnim = 'idle') {
    this.clips = new Map();
    this.defaultAnim = defaultAnim;
    this.currentAnim = defaultAnim;
    this.elapsed = 0;
    this.currentFrame = 0;
    this.playing = true;
    this.finished = false;
    this.holdLastFrame = false;
    this.hitTriggered = false;
    this.hitCursor = 0;
    this.onHitFrame = null;
    this.onComplete = null;
    this.returnTo = defaultAnim;
    this.setClips(clips, defaultAnim);
  }

  setClips(clips = {}, defaultAnim = 'idle') {
    this.clips.clear();
    this.defaultAnim = defaultAnim;

    const idleEntry = clips && clips[defaultAnim] ? clips[defaultAnim] : clips && clips.idle;
    const idleClip = idleEntry ? normalizeClip(idleEntry, defaultAnim) : normalizeClip(null, defaultAnim);

    for (const [animName, entry] of Object.entries(clips || {})) {
      const inherit = animName === defaultAnim ? null : idleClip;
      this.clips.set(animName, normalizeClip(entry, animName, inherit));
    }

    for (const fallbackName of Object.keys(DEFAULT_CLIP_CONFIG)) {
      if (!this.clips.has(fallbackName)) {
        const inherit = fallbackName === defaultAnim ? null : idleClip;
        this.clips.set(fallbackName, normalizeClip(null, fallbackName, inherit));
      }
    }

    if (!this.clips.has(defaultAnim)) {
      this.clips.set(defaultAnim, idleClip);
    }

    this.currentAnim = defaultAnim;
    this.elapsed = 0;
    this.currentFrame = 0;
    this.playing = true;
    this.finished = false;
    this.holdLastFrame = false;
    this.hitTriggered = false;
    this.hitCursor = 0;
    this.returnTo = defaultAnim;
  }

  getClip(animName = this.currentAnim) {
    return (
      this.clips.get(animName) ||
      this.clips.get(this.defaultAnim) ||
      normalizeClip(null, animName)
    );
  }

  isUsingSpriteSheet(animName = this.currentAnim) {
    const clip = this.getClip(animName);
    return Boolean(clip && clip.image && clip.hasSpriteSheet && clip.frameCount > 1);
  }

  getTimelineInfo(clip = this.getClip(this.currentAnim)) {
    const fallbackCfg = DEFAULT_CLIP_CONFIG[this.currentAnim] || DEFAULT_CLIP_CONFIG.idle;
    if (clip.isStatic) {
      const virtualFrames = Math.max(1, fallbackCfg.frameCount || 4);
      const virtualFps = Math.max(1, clip.fps > 1 ? clip.fps : fallbackCfg.fps || 10);
      const duration = Math.max(0.28, virtualFrames / virtualFps);
      const rawFrames =
        Array.isArray(clip.hitFrames) && clip.hitFrames.length > 0
          ? clip.hitFrames
          : clip.hitFrame >= 0
            ? [clip.hitFrame]
            : fallbackCfg.hitFrame >= 0
              ? [fallbackCfg.hitFrame]
              : [];
      const effectiveHitFrames = rawFrames.map((f) => Math.min(f, virtualFrames - 1));
      const hitThresholds = effectiveHitFrames.map((f) => f / virtualFps);
      return {
        duration,
        virtualFps,
        virtualFrames,
        effectiveHitFrame: effectiveHitFrames.length > 0 ? effectiveHitFrames[0] : -1,
        hitThreshold: hitThresholds.length > 0 ? hitThresholds[0] : -1,
        effectiveHitFrames,
        hitThresholds,
      };
    }

    const virtualFrames = Math.max(1, clip.frameCount);
    const virtualFps = Math.max(1, clip.fps);
    const duration = virtualFrames / virtualFps;
    const rawFrames =
      Array.isArray(clip.hitFrames) && clip.hitFrames.length > 0
        ? clip.hitFrames
        : clip.hitFrame >= 0
          ? [clip.hitFrame]
          : [];
    const effectiveHitFrames = rawFrames.map((f) => Math.min(f, virtualFrames - 1));
    const hitThresholds = effectiveHitFrames.map((f) => f / virtualFps);
    return {
      duration,
      virtualFps,
      virtualFrames,
      effectiveHitFrame: effectiveHitFrames.length > 0 ? effectiveHitFrames[0] : -1,
      hitThreshold: hitThresholds.length > 0 ? hitThresholds[0] : -1,
      effectiveHitFrames,
      hitThresholds,
    };
  }

  play(animName, options = {}) {
    const {
      restart = true,
      onHitFrame = null,
      onComplete = null,
      returnTo = undefined,
      holdLastFrame = null,
      allowAttackFallback = true,
    } = options;

    let targetAnim = this.clips.has(animName) ? animName : this.defaultAnim;
    if (
      targetAnim === 'cast' &&
      allowAttackFallback &&
      !this.hasLoadedImage('cast') &&
      this.isUsingSpriteSheet('attack')
    ) {
      targetAnim = 'attack';
    }
    const clip = this.getClip(targetAnim);

    if (!restart && this.currentAnim === targetAnim && this.playing) {
      return;
    }

    const shouldHold =
      typeof holdLastFrame === 'boolean'
        ? holdLastFrame
        : Boolean(clip.holdLastFrame || targetAnim === 'death');

    this.currentAnim = targetAnim;
    this.elapsed = 0;
    this.currentFrame = 0;
    this.playing = true;
    this.finished = false;
    this.holdLastFrame = shouldHold;
    this.hitTriggered = false;
    this.hitCursor = 0;
    this.onHitFrame = typeof onHitFrame === 'function' ? onHitFrame : null;
    this.onComplete = typeof onComplete === 'function' ? onComplete : null;

    if (returnTo !== undefined) {
      this.returnTo = returnTo;
    } else if (shouldHold) {
      this.returnTo = null;
    } else {
      this.returnTo = clip.loop ? targetAnim : this.defaultAnim;
    }
  }

  update(dt) {
    if (!this.playing) return;
    const safeDt = Math.max(0, Math.min(dt, 0.1));
    const clip = this.getClip(this.currentAnim);
    this.elapsed += safeDt;

    const info = this.getTimelineInfo(clip);
    const virtualFrameIndex = Math.floor(this.elapsed * info.virtualFps);

    // Trigger onHitFrame for every hitFrame entry in order (supports single number or array like [3, 5])
    const hitFrames = info.effectiveHitFrames || [];
    const totalHits = hitFrames.length;
    if (totalHits > 0 && this.onHitFrame && this.hitCursor < totalHits) {
      const clipFinishing = !clip.loop && this.elapsed >= info.duration;
      while (this.hitCursor < totalHits && this.onHitFrame) {
        const targetFrame = hitFrames[this.hitCursor];
        const threshold = info.hitThresholds[this.hitCursor];
        if (virtualFrameIndex >= targetFrame || this.elapsed >= threshold || clipFinishing) {
          const hitIndex = this.hitCursor;
          this.hitCursor += 1;
          this.hitTriggered = this.hitCursor >= totalHits;
          const hitCb = this.onHitFrame;
          if (this.hitCursor >= totalHits) {
            this.onHitFrame = null;
          }
          hitCb(hitIndex, totalHits, targetFrame);
        } else {
          break;
        }
      }
    }

    if (clip.loop) {
      const loopTime = info.duration > 0 ? this.elapsed % info.duration : 0;
      const maxFrame = clip.isStatic ? 0 : Math.max(0, clip.frameCount - 1);
      this.currentFrame = clip.isStatic
        ? 0
        : Math.min(maxFrame, Math.floor(loopTime * clip.fps));
      return;
    }

    if (this.elapsed >= info.duration || (!clip.isStatic && virtualFrameIndex >= clip.frameCount)) {
      this.currentFrame = clip.isStatic ? 0 : Math.max(0, clip.frameCount - 1);
      const doneCb = this.onComplete;
      const nextAnim = this.returnTo;
      const shouldHold = this.holdLastFrame;
      this.onComplete = null;
      this.onHitFrame = null;

      if (!shouldHold && nextAnim && nextAnim !== this.currentAnim) {
        this.play(nextAnim, { restart: true });
      } else {
        this.playing = false;
        this.finished = true;
      }

      if (doneCb) doneCb();
    } else {
      this.currentFrame = clip.isStatic
        ? 0
        : Math.min(Math.max(0, clip.frameCount - 1), virtualFrameIndex);
    }
  }

  getProgress() {
    const clip = this.getClip(this.currentAnim);
    const info = this.getTimelineInfo(clip);
    if (info.duration <= 0) return 0;
    if (clip.loop) {
      return (this.elapsed % info.duration) / info.duration;
    }
    return Math.max(0, Math.min(1, this.elapsed / info.duration));
  }

  hasLoadedImage(animName = this.currentAnim) {
    const clip = this.getClip(animName);
    return Boolean(clip && clip.image);
  }

  draw(ctx, x, y, options = {}) {
    const activeClip = this.getClip(this.currentAnim);
    const fallbackClip = this.getClip(this.defaultAnim);
    const drawClip = activeClip && activeClip.image ? activeClip : fallbackClip;
    if (!drawClip || !drawClip.image) {
      return false;
    }

    const {
      scale = 1,
      scaleX = 1,
      scaleY = 1,
      flipX = false,
      alpha = 1,
      rotation = 0,
      offsetX = 0,
      offsetY = 0,
      blend = null,
      filter = null,
    } = options;

    const usingActiveSheet = drawClip === activeClip && !drawClip.isStatic;
    const frameIndex = usingActiveSheet
      ? Math.max(0, Math.min(drawClip.frameCount - 1, this.currentFrame))
      : 0;
    const sx = (drawClip.srcX || 0) + frameIndex * drawClip.frameWidth;
    const sy = drawClip.srcY || 0;
    const sw = drawClip.frameWidth;
    const sh = drawClip.frameHeight;

    let dw = sw;
    let dh = sh;
    if (drawClip.renderWidth > 0 && drawClip.renderHeight > 0) {
      dw = drawClip.renderWidth;
      dh = drawClip.renderHeight;
    } else if (drawClip.renderHeight > 0) {
      dh = drawClip.renderHeight;
      dw = dh * (sw / sh);
    } else if (drawClip.renderWidth > 0) {
      dw = drawClip.renderWidth;
      dh = dw * (sh / sw);
    } else if (drawClip.spriteScale > 0) {
      dw = sw * drawClip.spriteScale;
      dh = sh * drawClip.spriteScale;
    }

    const drawX = -dw * drawClip.anchorX;
    const drawY = -dh * drawClip.anchorY;

    const effectiveFlipX = drawClip.defaultFacing === 'left' ? !flipX : flipX;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.globalCompositeOperation = blend || drawClip.blend || 'source-over';
    if (filter && filter !== 'none' && 'filter' in ctx) {
      ctx.filter = filter;
    }
    ctx.translate(x + drawClip.offsetX * scale + offsetX, y + drawClip.offsetY * scale + offsetY);
    if (rotation) ctx.rotate(rotation);
    ctx.scale((effectiveFlipX ? -1 : 1) * scale * scaleX, scale * scaleY);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(drawClip.image, sx, sy, sw, sh, drawX, drawY, dw, dh);
    ctx.restore();
    return true;
  }
}
