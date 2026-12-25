export const SPIRIT_SHEET_CONFIGS = {
  spirits_3star: {
    key: 'spirits_3star',
    src: 'assets/spirits/spirits_3star_sheet.png',
    rows: 2,
    cols: 4,
    rarity: 3,
    frames: [
      'ember_fox',
      'bubble_slime',
      'spark_bat',
      'breeze_owl',
      'sprout_spirit',
      'pebble_turtle',
      'frost_hare',
    ],
  },
  spirits_4star: {
    key: 'spirits_4star',
    src: 'assets/spirits/spirits_4star_sheet.png',
    rows: 2,
    cols: 3,
    rarity: 4,
    frames: [
      'frost_fox',
      'stone_golem',
      'gale_griffin',
      'elder_stag',
      'magma_lion',
    ],
  },
  spirits_5star: {
    key: 'spirits_5star',
    src: 'assets/spirits/spirits_5star_sheet.png',
    rows: 1,
    cols: 3,
    rarity: 5,
    frames: [
      'water_shark',
      'fire_dragon',
      'thunder_bird',
    ],
  },
};

const LEFT_FACING_SPIRITS = new Set(['pebble_turtle', 'frost_hare']);

export const SPIRIT_VISUAL_META = {
  3: { renderHeight: 178, maxWidth: 205, offsetY: -36 },
  4: { renderHeight: 198, maxWidth: 230, offsetY: -36 },
  5: { renderHeight: 232, maxWidth: 260, offsetY: -36 },
};

const EMPTY_SPRITE_ENTRY = Object.freeze({
  loaded: false,
  isFallback: true,
  image: null,
  meta: null,
});

const spriteCache = new Map();
let preloadPromise = null;
let spritesReady = false;

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src || typeof src !== 'string') {
      resolve(null);
      return;
    }
    const img = new Image();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      img.onload = null;
      img.onerror = null;
      resolve(ok ? img : null);
    };
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = src;
  });
}

function getVisualMeta(spiritId, rarity) {
  const base = SPIRIT_VISUAL_META[rarity] || SPIRIT_VISUAL_META[3];
  return {
    targetHeight: base.renderHeight,
    maxWidth: base.maxWidth,
    offsetY: base.offsetY,
    defaultFacing: LEFT_FACING_SPIRITS.has(spiritId) ? 'left' : 'right',
  };
}

/**
 * Slice a single frame from a sprite sheet, remove exterior near-white background
 * via edge-seeded BFS flood-fill (preserving interior white fur such as frost_hare
 * and frost_fox), apply light edge feathering to remove white halos, and auto-crop.
 */
function sliceAndCleanCell(sheetImage, col, row, cellW, cellH, spiritId, rarity) {
  const maxDim = 640;
  let workW = Math.max(1, Math.round(cellW));
  let workH = Math.max(1, Math.round(cellH));
  if (workW > maxDim || workH > maxDim) {
    const scale = maxDim / Math.max(workW, workH);
    workW = Math.max(1, Math.round(workW * scale));
    workH = Math.max(1, Math.round(workH * scale));
  }

  const workCanvas = document.createElement('canvas');
  workCanvas.width = workW;
  workCanvas.height = workH;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, workW, workH);
  ctx.drawImage(sheetImage, col * cellW, row * cellH, cellW, cellH, 0, 0, workW, workH);

  const imageData = ctx.getImageData(0, 0, workW, workH);
  const data = imageData.data;
  const totalPixels = workW * workH;
  const bgMask = new Uint8Array(totalPixels);
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const isNearWhite = (pIdx) => {
    const off = pIdx * 4;
    const a = data[off + 3];
    if (a < 16) return true;
    return data[off] > 240 && data[off + 1] > 240 && data[off + 2] > 240;
  };

  const enqueue = (x, y) => {
    const pIdx = y * workW + x;
    if (visited[pIdx]) return;
    visited[pIdx] = 1;
    if (isNearWhite(pIdx)) {
      bgMask[pIdx] = 1;
      queue[tail] = pIdx;
      tail += 1;
    }
  };

  // Seed ONLY from the 4 outer border edges so interior white fur remains intact
  for (let x = 0; x < workW; x += 1) {
    enqueue(x, 0);
    if (workH > 1) enqueue(x, workH - 1);
  }
  for (let y = 1; y < workH - 1; y += 1) {
    enqueue(0, y);
    if (workW > 1) enqueue(workW - 1, y);
  }

  // 4-connected BFS flood-fill
  while (head < tail) {
    const cur = queue[head];
    head += 1;
    const cx = cur % workW;
    const cy = (cur - cx) / workW;

    if (cx > 0) {
      const nIdx = cur - 1;
      if (!visited[nIdx]) {
        visited[nIdx] = 1;
        if (isNearWhite(nIdx)) {
          bgMask[nIdx] = 1;
          queue[tail] = nIdx;
          tail += 1;
        }
      }
    }
    if (cx + 1 < workW) {
      const nIdx = cur + 1;
      if (!visited[nIdx]) {
        visited[nIdx] = 1;
        if (isNearWhite(nIdx)) {
          bgMask[nIdx] = 1;
          queue[tail] = nIdx;
          tail += 1;
        }
      }
    }
    if (cy > 0) {
      const nIdx = cur - workW;
      if (!visited[nIdx]) {
        visited[nIdx] = 1;
        if (isNearWhite(nIdx)) {
          bgMask[nIdx] = 1;
          queue[tail] = nIdx;
          tail += 1;
        }
      }
    }
    if (cy + 1 < workH) {
      const nIdx = cur + workW;
      if (!visited[nIdx]) {
        visited[nIdx] = 1;
        if (isNearWhite(nIdx)) {
          bgMask[nIdx] = 1;
          queue[tail] = nIdx;
          tail += 1;
        }
      }
    }
  }

  // Clear exterior background pixels
  for (let i = 0; i < totalPixels; i += 1) {
    if (bgMask[i] === 1) {
      data[i * 4 + 3] = 0;
    }
  }

  // Feather Pass 1: soften foreground pixels touching transparent background (8-connected)
  const pass1Alpha = new Uint8Array(totalPixels);
  for (let i = 0; i < totalPixels; i += 1) {
    pass1Alpha[i] = data[i * 4 + 3];
  }

  for (let y = 0; y < workH; y += 1) {
    const yMin = y > 0 ? y - 1 : 0;
    const yMax = y + 1 < workH ? y + 1 : workH - 1;
    for (let x = 0; x < workW; x += 1) {
      const pIdx = y * workW + x;
      if (bgMask[pIdx] === 1) continue;

      const xMin = x > 0 ? x - 1 : 0;
      const xMax = x + 1 < workW ? x + 1 : workW - 1;
      let touchesBg = false;
      for (let ny = yMin; ny <= yMax && !touchesBg; ny += 1) {
        const rowOff = ny * workW;
        for (let nx = xMin; nx <= xMax; nx += 1) {
          if (bgMask[rowOff + nx] === 1) {
            touchesBg = true;
            break;
          }
        }
      }
      if (!touchesBg) continue;

      const off = pIdx * 4;
      const r = data[off];
      const g = data[off + 1];
      const b = data[off + 2];
      const a = data[off + 3];
      const minRGB = Math.min(r, g, b);
      const maxRGB = Math.max(r, g, b);
      const sat = maxRGB - minRGB;

      if (minRGB > 216 && sat < 30) {
        const t = Math.max(0, Math.min(1, (245 - minRGB) / 34));
        const nextAlpha = Math.round(a * t * 0.65);
        const pull = Math.round((1 - t) * 24);
        data[off] = Math.max(0, r - pull);
        data[off + 1] = Math.max(0, g - pull);
        data[off + 2] = Math.max(0, b - pull);
        data[off + 3] = nextAlpha;
        pass1Alpha[pIdx] = nextAlpha;
      } else if (minRGB > 195 && sat < 24) {
        const nextAlpha = Math.round(a * 0.85);
        data[off + 3] = nextAlpha;
        pass1Alpha[pIdx] = nextAlpha;
      }
    }
  }

  // Feather Pass 2: soften light anti-aliased fringe adjacent (4-connected) to feathered edge
  for (let y = 0; y < workH; y += 1) {
    for (let x = 0; x < workW; x += 1) {
      const pIdx = y * workW + x;
      if (bgMask[pIdx] === 1) continue;

      const nearSoft =
        (x > 0 && pass1Alpha[pIdx - 1] < 180) ||
        (x + 1 < workW && pass1Alpha[pIdx + 1] < 180) ||
        (y > 0 && pass1Alpha[pIdx - workW] < 180) ||
        (y + 1 < workH && pass1Alpha[pIdx + workW] < 180);
      if (!nearSoft) continue;

      const off = pIdx * 4;
      const r = data[off];
      const g = data[off + 1];
      const b = data[off + 2];
      const minRGB = Math.min(r, g, b);
      const maxRGB = Math.max(r, g, b);
      const sat = maxRGB - minRGB;
      if (minRGB > 226 && sat < 22) {
        data[off + 3] = Math.round(data[off + 3] * 0.65);
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);

  // Tight auto-crop around alpha > 14 with 6px transparent padding
  let minX = workW;
  let minY = workH;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < workH; y += 1) {
    const rowOff = y * workW;
    for (let x = 0; x < workW; x += 1) {
      if (data[(rowOff + x) * 4 + 3] > 14) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  const pad = 6;
  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const finalW = cropW + pad * 2;
  const finalH = cropH + pad * 2;

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = finalW;
  finalCanvas.height = finalH;
  const fCtx = finalCanvas.getContext('2d');
  fCtx.imageSmoothingEnabled = true;
  fCtx.imageSmoothingQuality = 'high';
  fCtx.drawImage(workCanvas, minX, minY, cropW, cropH, pad, pad, cropW, cropH);

  const meta = getVisualMeta(spiritId, rarity);
  const aspect = finalW / Math.max(1, finalH);
  let renderHeight = meta.targetHeight;
  let renderWidth = Math.round(renderHeight * aspect);
  if (renderWidth > meta.maxWidth) {
    renderWidth = meta.maxWidth;
    renderHeight = Math.round(renderWidth / Math.max(0.01, aspect));
  }

  let dataUrl = null;
  try {
    dataUrl = finalCanvas.toDataURL('image/png');
  } catch {
    dataUrl = null;
  }

  return {
    canvas: finalCanvas,
    dataUrl,
    width: finalW,
    height: finalH,
    renderWidth,
    renderHeight,
    defaultFacing: meta.defaultFacing,
    offsetY: meta.offsetY,
  };
}

export function preloadSpiritSprites(sheetOverrides = null) {
  if (preloadPromise) return preloadPromise;

  preloadPromise = (async () => {
    const configs = Object.values(SPIRIT_SHEET_CONFIGS);
    const totalExpected = configs.reduce((sum, cfg) => sum + cfg.frames.length, 0);

    const tasks = configs.map(async (cfg) => {
      const override = sheetOverrides && sheetOverrides[cfg.key];
      const src = (override && typeof override.src === 'string' && override.src.trim())
        ? override.src
        : cfg.src;
      const rows = Number(override?.rows) > 0 ? Math.floor(Number(override.rows)) : cfg.rows;
      const cols = Number(override?.cols) > 0 ? Math.floor(Number(override.cols)) : cfg.cols;

      const img = await loadImage(src);
      if (!img) return 0;

      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;
      const cellW = natW / cols;
      const cellH = natH / rows;

      let loadedCount = 0;
      for (let i = 0; i < cfg.frames.length; i += 1) {
        const spiritId = cfg.frames[i];
        const col = i % cols;
        const row = Math.floor(i / cols);
        if (row >= rows) continue;
        try {
          const entry = sliceAndCleanCell(img, col, row, cellW, cellH, spiritId, cfg.rarity);
          if (entry) {
            spriteCache.set(spiritId, entry);
            loadedCount += 1;
          }
        } catch {
          // Graceful fallback: leave spirit absent from cache so procedural orb/sprite fallback runs
        }
      }
      return loadedCount;
    });

    const counts = await Promise.all(tasks);
    const loaded = counts.reduce((sum, n) => sum + n, 0);
    spritesReady = true;

    return {
      total: totalExpected,
      loaded,
      fallback: Math.max(0, totalExpected - loaded),
    };
  })();

  return preloadPromise;
}

export function getSpiritCanvas(spiritId) {
  const entry = spriteCache.get(spiritId);
  return entry ? entry.canvas : null;
}

export function getSpiritDataUrl(spiritId) {
  const entry = spriteCache.get(spiritId);
  return entry ? entry.dataUrl : null;
}

export function getSpiritSpriteEntry(spiritId) {
  const entry = spriteCache.get(spiritId);
  if (!entry) return EMPTY_SPRITE_ENTRY;
  return {
    loaded: true,
    isFallback: false,
    image: entry.canvas,
    meta: {
      frameWidth: entry.width,
      frameHeight: entry.height,
      frameCount: 1,
      fps: 1,
      loop: true,
      hitFrame: -1,
      anchorX: 0.5,
      anchorY: 0.5,
      offsetY: entry.offsetY,
      renderWidth: entry.renderWidth,
      renderHeight: entry.renderHeight,
      defaultFacing: entry.defaultFacing,
    },
  };
}

export function isSpiritSpritesReady() {
  return spritesReady;
}
