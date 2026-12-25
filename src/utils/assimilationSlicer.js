export const ASSIMILATION_SPIRIT_ORDER = ['water_shark', 'fire_dragon', 'thunder_bird'];

export const ASSIMILATION_SHEET_CONFIGS = {
  knight: {
    key: 'knight',
    src: 'assets/assimilation/knight_5star_sheet.png',
    cols: 3,
    topCropRatio: 0.245,
  },
  mage: {
    key: 'mage',
    src: 'assets/assimilation/mage_5star_sheet.png',
    cols: 3,
    topCropRatio: 0.24,
  },
  archer: {
    key: 'archer',
    src: 'assets/assimilation/archer_5star_sheet.png',
    cols: 3,
    topCropRatio: 0.24,
  },
  dual_blade: {
    key: 'dual_blade',
    src: 'assets/assimilation/dual_blade_5star_sheet.png',
    cols: 3,
    topCropRatio: 0.24,
  },
};

const CLASS_RENDER_HEIGHT = {
  knight: 244,
  mage: 236,
  archer: 242,
  dual_blade: 234,
};

const MAX_RENDER_WIDTH = 268;
const assimilationCache = new Map();
let preloadPromise = null;
let ready = false;

function buildCacheKey(classId, spiritId) {
  return `${classId}_${spiritId}`;
}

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

/**
 * Crop a single column from a 5★ assimilation sheet (stripping the header/label band),
 * remove exterior white background via 4-edge BFS flood-fill, clean enclosed white pockets,
 * apply light edge feathering/decontamination, and auto-crop tightly to the character bounds.
 */
function sliceAndCleanAssimilationCell(sheetImage, col, cols, topCropRatio, classId, spiritId) {
  const natW = sheetImage.naturalWidth || sheetImage.width;
  const natH = sheetImage.naturalHeight || sheetImage.height;
  const sy = Math.ceil(natH * topCropRatio);
  const sh = Math.max(1, natH - sy);
  const cellW = natW / cols;
  const sx = col * cellW;

  const maxDim = 768;
  let workW = Math.max(1, Math.round(cellW));
  let workH = Math.max(1, Math.round(sh));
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
  ctx.drawImage(sheetImage, sx, sy, cellW, sh, 0, 0, workW, workH);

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

  // Seed flood-fill from all 4 outer edges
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

  for (let i = 0; i < totalPixels; i += 1) {
    if (bgMask[i] === 1) {
      data[i * 4 + 3] = 0;
    }
  }

  // Remove enclosed white background pockets trapped between legs/wings/effects
  const isPhoenix = spiritId === 'thunder_bird';
  const encMinRgb = isPhoenix ? 234 : 238;
  const encMaxSat = isPhoenix ? 22 : 16;
  const minCompSize = isPhoenix ? 24 : 50;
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

  // Edge feathering and white-matte halo decontamination
  const isFire = spiritId === 'fire_dragon';
  const maxHaloRadius = isPhoenix ? 6 : 3;
  const glowDenom = isPhoenix ? 68 : 64;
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
    if (isPhoenix) {
      return (minRGB > 208 && sat < 35) || (r > 232 && g > 224 && b > 180 && (r - b) < 70);
    }
    if (isFire) {
      return (minRGB > 208 && sat < 35) || (r > 236 && g > 212 && b > 176 && (r - b) < 74);
    }
    return minRGB > 208 && sat < 35;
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

    if (sat < 22 && minRGB > 232) {
      data[off + 3] = 0;
      bgMask[nIdx] = 1;
    } else if (isPhoenix || isFire) {
      const alphaFactor = Math.max(0, Math.min(1, (255 - minRGB) / glowDenom));
      const newA = Math.round(a * Math.pow(alphaFactor, 1.3));
      if (newA <= 8) {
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
    } else if (minRGB > 214 && sat < 35) {
      const t = Math.max(0, Math.min(1, (246 - minRGB) / 36));
      const pull = Math.round((1 - t) * 24);
      data[off] = Math.max(0, r - pull);
      data[off + 1] = Math.max(0, g - pull);
      data[off + 2] = Math.max(0, b - pull);
      data[off + 3] = Math.round(a * t * 0.72);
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

  // Auto-crop bounding box tightly around alpha > 14 with 4px padding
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

  const pad = 4;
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

  const aspect = finalW / Math.max(1, finalH);
  let renderHeight = CLASS_RENDER_HEIGHT[classId] || 240;
  let renderWidth = Math.round(renderHeight * aspect);
  if (renderWidth > MAX_RENDER_WIDTH) {
    renderWidth = MAX_RENDER_WIDTH;
    renderHeight = Math.round(renderWidth / Math.max(0.01, aspect));
  }

  return {
    key: buildCacheKey(classId, spiritId),
    classId,
    spiritId,
    canvas: finalCanvas,
    width: finalW,
    height: finalH,
    renderWidth,
    renderHeight,
    anchorX: 0.5,
    anchorY: 0.96,
  };
}

export function preloadAssimilationSprites(sheetOverrides = null) {
  if (preloadPromise) return preloadPromise;

  preloadPromise = (async () => {
    const configs = Object.values(ASSIMILATION_SHEET_CONFIGS);
    const totalExpected = configs.length * ASSIMILATION_SPIRIT_ORDER.length;

    const tasks = configs.map(async (cfg) => {
      const override = sheetOverrides && sheetOverrides[cfg.key];
      const src =
        override && typeof override.src === 'string' && override.src.trim()
          ? override.src
          : cfg.src;
      const cols =
        Number(override?.cols) > 0 ? Math.floor(Number(override.cols)) : cfg.cols;
      const topCropRatio =
        Number.isFinite(Number(override?.topCropRatio)) &&
        Number(override.topCropRatio) >= 0 &&
        Number(override.topCropRatio) < 0.8
          ? Number(override.topCropRatio)
          : cfg.topCropRatio;

      const img = await loadImage(src);
      if (!img) return 0;

      let loadedCount = 0;
      const count = Math.min(cols, ASSIMILATION_SPIRIT_ORDER.length);
      for (let col = 0; col < count; col += 1) {
        const spiritId = ASSIMILATION_SPIRIT_ORDER[col];
        try {
          const entry = sliceAndCleanAssimilationCell(
            img,
            col,
            cols,
            topCropRatio,
            cfg.key,
            spiritId
          );
          if (entry) {
            assimilationCache.set(entry.key, entry);
            loadedCount += 1;
          }
        } catch {
          // Graceful fallback: keep entry absent so Hero renders default sprite + aura
        }
      }
      return loadedCount;
    });

    const counts = await Promise.all(tasks);
    const loaded = counts.reduce((sum, n) => sum + n, 0);
    ready = true;

    return {
      total: totalExpected,
      loaded,
      fallback: Math.max(0, totalExpected - loaded),
    };
  })();

  return preloadPromise;
}

export function getAssimilationSprite(classId, spiritId) {
  if (!classId || !spiritId) return null;
  return assimilationCache.get(buildCacheKey(classId, spiritId)) || null;
}

export function hasAssimilationSprite(classId, spiritId) {
  return Boolean(getAssimilationSprite(classId, spiritId));
}

export function isAssimilationSpritesReady() {
  return ready;
}
