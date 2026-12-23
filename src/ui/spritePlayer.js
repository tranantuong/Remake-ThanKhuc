export const DEFAULT_CLIP_CONFIG = {
  idle: {
    frameWidth: 256,
    frameHeight: 256,
    frameCount: 6,
    fps: 8,
    loop: true,
    hitFrame: -1,
    anchorX: 0.5,
    anchorY: 0.9,
    offsetX: 0,
    offsetY: 0,
    blend: 'source-over',
  },
  attack: {
    frameWidth: 256,
    frameHeight: 256,
    frameCount: 8,
    fps: 14,
    loop: false,
    hitFrame: 4,
    anchorX: 0.5,
    anchorY: 0.9,
    offsetX: 0,
    offsetY: 0,
    blend: 'source-over',
  },
  hurt: {
    frameWidth: 256,
    frameHeight: 256,
    frameCount: 3,
    fps: 10,
    loop: false,
    hitFrame: -1,
    anchorX: 0.5,
    anchorY: 0.9,
    offsetX: 0,
    offsetY: 0,
    blend: 'source-over',
  },
};

function normalizeClip(entry, animName) {
  const base = DEFAULT_CLIP_CONFIG[animName] || DEFAULT_CLIP_CONFIG.idle;
  const meta = (entry && entry.meta) || (entry && !entry.loaded && !entry.isFallback ? entry : null) || {};
  const image = entry && entry.loaded && entry.image ? entry.image : null;

  const declaredCount = Number(meta.frameCount);
  let frameCount = Number.isFinite(declaredCount) && declaredCount > 0 ? Math.floor(declaredCount) : base.frameCount;

  let frameWidth = Number(meta.frameWidth) > 0 ? Number(meta.frameWidth) : base.frameWidth;
  let frameHeight = Number(meta.frameHeight) > 0 ? Number(meta.frameHeight) : base.frameHeight;
  let isStatic = false;

  if (image) {
    const natW = image.naturalWidth || image.width;
    const natH = image.naturalHeight || image.height;
    if (!Number.isFinite(declaredCount) || declaredCount <= 1 || natW <= frameWidth) {
      isStatic = true;
      frameCount = 1;
      frameWidth = natW;
      frameHeight = natH;
    } else if (natH > 0 && !(Number(meta.frameHeight) > 0)) {
      frameHeight = natH;
    }
  } else if (Number.isFinite(declaredCount) && declaredCount === 1) {
    isStatic = true;
    frameCount = 1;
  }

  const fps = Number(meta.fps) > 0 ? Number(meta.fps) : base.fps;
  const loop = typeof meta.loop === 'boolean' ? meta.loop : base.loop;
  const hitFrame =
    meta.hitFrame !== undefined && meta.hitFrame !== null ? Number(meta.hitFrame) : base.hitFrame;
  const anchorX = Number.isFinite(Number(meta.anchorX)) ? Number(meta.anchorX) : base.anchorX;
  const anchorY = Number.isFinite(Number(meta.anchorY)) ? Number(meta.anchorY) : base.anchorY;
  const offsetX = Number.isFinite(Number(meta.offsetX)) ? Number(meta.offsetX) : base.offsetX;
  const offsetY = Number.isFinite(Number(meta.offsetY)) ? Number(meta.offsetY) : base.offsetY;
  const blend = typeof meta.blend === 'string' && meta.blend ? meta.blend : base.blend;
  const renderWidth = Number(meta.renderWidth) > 0 ? Number(meta.renderWidth) : 0;
  const renderHeight = Number(meta.renderHeight) > 0 ? Number(meta.renderHeight) : 0;
  const spriteScale = Number(meta.scale) > 0 ? Number(meta.scale) : 0;
  const defaultFacing = meta.defaultFacing === 'left' ? 'left' : 'right';

  return {
    name: animName,
    image,
    isStatic,
    frameWidth,
    frameHeight,
    frameCount,
    fps,
    loop,
    hitFrame,
    anchorX,
    anchorY,
    offsetX,
    offsetY,
    blend,
    renderWidth,
    renderHeight,
    spriteScale,
    defaultFacing,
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
    this.hitTriggered = false;
    this.onHitFrame = null;
    this.onComplete = null;
    this.returnTo = defaultAnim;
    this.setClips(clips, defaultAnim);
  }

  setClips(clips = {}, defaultAnim = 'idle') {
    this.clips.clear();
    this.defaultAnim = defaultAnim;

    for (const [animName, entry] of Object.entries(clips || {})) {
      this.clips.set(animName, normalizeClip(entry, animName));
    }

    for (const fallbackName of Object.keys(DEFAULT_CLIP_CONFIG)) {
      if (!this.clips.has(fallbackName)) {
        this.clips.set(fallbackName, normalizeClip(null, fallbackName));
      }
    }

    if (!this.clips.has(defaultAnim)) {
      this.clips.set(defaultAnim, normalizeClip(null, defaultAnim));
    }

    this.currentAnim = defaultAnim;
    this.elapsed = 0;
    this.currentFrame = 0;
    this.playing = true;
    this.hitTriggered = false;
    this.returnTo = defaultAnim;
  }

  getClip(animName = this.currentAnim) {
    return this.clips.get(animName) || this.clips.get(this.defaultAnim) || normalizeClip(null, animName);
  }

  play(animName, options = {}) {
    const {
      restart = true,
      onHitFrame = null,
      onComplete = null,
      returnTo = null,
    } = options;

    const targetAnim = this.clips.has(animName) ? animName : this.defaultAnim;
    const clip = this.getClip(targetAnim);

    if (!restart && this.currentAnim === targetAnim && this.playing) {
      return;
    }

    this.currentAnim = targetAnim;
    this.elapsed = 0;
    this.currentFrame = 0;
    this.playing = true;
    this.hitTriggered = false;
    this.onHitFrame = typeof onHitFrame === 'function' ? onHitFrame : null;
    this.onComplete = typeof onComplete === 'function' ? onComplete : null;
    this.returnTo = returnTo !== null ? returnTo : clip.loop ? targetAnim : this.defaultAnim;
  }

  update(dt) {
    if (!this.playing) return;
    const safeDt = Math.max(0, Math.min(dt, 0.1));
    const clip = this.getClip(this.currentAnim);
    this.elapsed += safeDt;

    const timelineDuration = clip.isStatic
      ? Math.max(0.28, (DEFAULT_CLIP_CONFIG[this.currentAnim]?.frameCount || 4) / clip.fps)
      : clip.duration;

    const effectiveFrames = clip.isStatic ? 1 : clip.frameCount;
    const virtualFrame = this.elapsed * clip.fps;

    if (clip.hitFrame >= 0 && !this.hitTriggered) {
      const hitThreshold = clip.isStatic ? Math.min(0.45, timelineDuration * 0.5) : clip.hitFrame / clip.fps;
      if (this.elapsed >= hitThreshold) {
        this.hitTriggered = true;
        const hitCb = this.onHitFrame;
        this.onHitFrame = null;
        if (hitCb) hitCb();
      }
    }

    if (clip.loop) {
      const loopTime = timelineDuration > 0 ? this.elapsed % timelineDuration : 0;
      this.currentFrame = Math.min(effectiveFrames - 1, Math.floor(loopTime * clip.fps));
      return;
    }

    if (this.elapsed >= timelineDuration || (!clip.isStatic && virtualFrame >= effectiveFrames)) {
      this.currentFrame = effectiveFrames - 1;
      const doneCb = this.onComplete;
      const nextAnim = this.returnTo;
      this.onComplete = null;
      this.onHitFrame = null;

      if (nextAnim && nextAnim !== this.currentAnim) {
        this.play(nextAnim, { restart: true });
      } else {
        this.playing = false;
      }

      if (doneCb) doneCb();
    } else {
      this.currentFrame = Math.min(effectiveFrames - 1, Math.floor(virtualFrame));
    }
  }

  getProgress() {
    const clip = this.getClip(this.currentAnim);
    const timelineDuration = clip.isStatic
      ? Math.max(0.28, (DEFAULT_CLIP_CONFIG[this.currentAnim]?.frameCount || 4) / clip.fps)
      : clip.duration;
    if (timelineDuration <= 0) return 0;
    if (clip.loop) {
      return (this.elapsed % timelineDuration) / timelineDuration;
    }
    return Math.max(0, Math.min(1, this.elapsed / timelineDuration));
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

    const sx =
      drawClip.isStatic || drawClip !== activeClip ? 0 : this.currentFrame * drawClip.frameWidth;
    const sy = 0;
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
