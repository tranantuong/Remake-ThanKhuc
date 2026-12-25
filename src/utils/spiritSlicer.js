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

const WHITE_FUR_SPIRITS = new Set([
  'frost_hare',
  'frost_fox',
  'breeze_owl',
  'bubble_slime',
  'elder_stag',
]);

const GLOW_HALO_SPIRITS = new Set(['thunder_bird', 'fire_dragon']);

export const SPIRIT_VISUAL_META = {
  3: { renderHeight: 108, maxWidth: 120, offsetY: 0 },
  4: { renderHeight: 113, maxWidth: 126, offsetY: 0 },
  5: { renderHeight: 118, maxWidth: 132, offsetY: 0 },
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

  // Enclosed white pocket removal (e.g., background trapped inside phoenix lightning loops
  // or dragon flame arcs). Skip spirits with intentional white fur/body interiors.
  if (!WHITE_FUR_SPIRITS.has(spiritId)) {
    const isPhoenix = spiritId === 'thunder_bird';
    const encMinRgb = isPhoenix ? 228 : 234;
    const encMaxSat = isPhoenix ? 22 : 26;
    const minCompSize = isPhoenix ? 10 : 40;
    const encVisited = new Uint8Array(totalPixels);
    const encQueue = new Int32Array(totalPixels);

    const isEnclosedWhite = (pIdx) => {
      const off = pIdx * 4;
      const a = data[off + 3];
      if (a < 16) return false;
      const r = data[off];
      const g = data[off + 1];
      const b = data[off + 2];
      const minRGB = Math.min(r, g, b);
      const maxRGB = Math.max(r, g, b);
      return minRGB > encMinRgb && (maxRGB - minRGB) < encMaxSat;
    };

    for (let start = 0; start < totalPixels; start += 1) {
      if (bgMask[start] === 1 || encVisited[start] === 1 || !isEnclosedWhite(start)) {
        continue;
      }
      let compHead = 0;
      let compTail = 0;
      encVisited[start] = 1;
      encQueue[compTail] = start;
      compTail += 1;

      while (compHead < compTail) {
        const cur = encQueue[compHead];
        compHead += 1;
        const cx = cur % workW;
        const cy = (cur - cx) / workW;

        if (cx > 0) {
          const nIdx = cur - 1;
          if (bgMask[nIdx] === 0 && encVisited[nIdx] === 0 && isEnclosedWhite(nIdx)) {
            encVisited[nIdx] = 1;
            encQueue[compTail] = nIdx;
            compTail += 1;
          }
        }
        if (cx + 1 < workW) {
          const nIdx = cur + 1;
          if (bgMask[nIdx] === 0 && encVisited[nIdx] === 0 && isEnclosedWhite(nIdx)) {
            encVisited[nIdx] = 1;
            encQueue[compTail] = nIdx;
            compTail += 1;
          }
        }
        if (cy > 0) {
          const nIdx = cur - workW;
          if (bgMask[nIdx] === 0 && encVisited[nIdx] === 0 && isEnclosedWhite(nIdx)) {
            encVisited[nIdx] = 1;
            encQueue[compTail] = nIdx;
            compTail += 1;
          }
        }
        if (cy + 1 < workH) {
          const nIdx = cur + workW;
          if (bgMask[nIdx] === 0 && encVisited[nIdx] === 0 && isEnclosedWhite(nIdx)) {
            encVisited[nIdx] = 1;
            encQueue[compTail] = nIdx;
            compTail += 1;
          }
        }
      }

      if (compTail >= minCompSize) {
        for (let k = 0; k < compTail; k += 1) {
          const pIdx = encQueue[k];
          bgMask[pIdx] = 1;
          data[pIdx * 4 + 3] = 0;
        }
      }
    }
  }

  // White-matte halo decontamination: 4-connected BFS outward from all background pixels
  // strictly through pale white-matted halo/glow pixels (stops at dark outlines & saturated art).
  const isGlowSpirit = GLOW_HALO_SPIRITS.has(spiritId);
  const maxHaloRadius = spiritId === 'thunder_bird' ? 12 : (spiritId === 'fire_dragon' ? 4 : 2);
  const glowDenom = spiritId === 'thunder_bird' ? 72 : 68;
  const haloDist = new Int16Array(totalPixels);
  haloDist.fill(-1);
  let hHead = 0;
  let hTail = 0;

  for (let i = 0; i < totalPixels; i += 1) {
    if (bgMask[i] === 1) {
      haloDist[i] = 0;
      queue[hTail] = i;
      hTail += 1;
    }
  }

  const isHaloCandidate = (pIdx) => {
    const off = pIdx * 4;
    const r = data[off];
    const g = data[off + 1];
    const b = data[off + 2];
    const minRGB = Math.min(r, g, b);
    const maxRGB = Math.max(r, g, b);
    const sat = maxRGB - minRGB;
    if (spiritId === 'thunder_bird') {
      return (minRGB > 206 && sat < 44) || (r > 232 && g > 225 && b > 180 && (r - b) < 72);
    }
    if (spiritId === 'fire_dragon') {
      return (minRGB > 205 && sat < 30) || (r > 238 && g > 215 && b > 180 && (r - b) < 75);
    }
    return minRGB > 205 && sat < 30;
  };

  const processHaloNeighbor = (nIdx, nextDist) => {
    if (haloDist[nIdx] !== -1 || bgMask[nIdx] === 1) return;
    if (!isHaloCandidate(nIdx)) return;
    haloDist[nIdx] = nextDist;
    queue[hTail] = nIdx;
    hTail += 1;

    const off = nIdx * 4;
    const r = data[off];
    const g = data[off + 1];
    const b = data[off + 2];
    const a = data[off + 3];
    const minRGB = Math.min(r, g, b);
    const maxRGB = Math.max(r, g, b);
    const sat = maxRGB - minRGB;

    if (sat < 22 && minRGB > 230) {
      data[off + 3] = 0;
      bgMask[nIdx] = 1;
    } else if (isGlowSpirit) {
      const alphaFactor = Math.max(0, Math.min(1, (255 - minRGB) / glowDenom));
      const newA = Math.round(a * Math.pow(alphaFactor, 1.35));
      if (newA <= 6) {
        data[off + 3] = 0;
        bgMask[nIdx] = 1;
      } else {
        const aN = newA / 255;
        const inv = 1 - aN;
        data[off] = Math.max(0, Math.min(255, Math.round((r - 255 * inv) / aN)));
        data[off + 1] = Math.max(0, Math.min(255, Math.round((g - 255 * inv) / aN)));
        data[off + 2] = Math.max(0, Math.min(255, Math.round((b - 255 * inv) / aN)));
        data[off + 3] = newA;
      }
    } else if (minRGB > 216 && sat < 30) {
      const t = Math.max(0, Math.min(1, (245 - minRGB) / 34));
      const pull = Math.round((1 - t) * 24);
      data[off] = Math.max(0, r - pull);
      data[off + 1] = Math.max(0, g - pull);
      data[off + 2] = Math.max(0, b - pull);
      data[off + 3] = Math.round(a * t * 0.65);
    }
  };

  while (hHead < hTail) {
    const cur = queue[hHead];
    hHead += 1;
    const d = haloDist[cur];
    if (d >= maxHaloRadius) continue;
    const nextDist = d + 1;
    const cx = cur % workW;
    const cy = (cur - cx) / workW;

    if (cx > 0) processHaloNeighbor(cur - 1, nextDist);
    if (cx + 1 < workW) processHaloNeighbor(cur + 1, nextDist);
    if (cy > 0) processHaloNeighbor(cur - workW, nextDist);
    if (cy + 1 < workH) processHaloNeighbor(cur + workW, nextDist);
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
      anchorY: 0.9,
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
