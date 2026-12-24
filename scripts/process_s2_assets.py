"""Season 2 Asset Processor for Thần Khúc Remake.

Processes (using Pillow + numpy, optional opencv-python fallback):
  1. scripts/dual_blade_idle_raw.png -> assets/characters/dual_blade_idle.png (1728x2304 RGBA)
  2. scripts/dual_blade_attack_raw.png (1x8 row) -> assets/characters/dual_blade_attack_sheet.png (3072x384 RGBA)
  3. assets/spirits/fire_dragon.png, water_shark.png, thunder_bird.png (512x512 RGBA, clean trapped dark pockets)
  4. Saves a combined visual QA sheet to scratch/s2_assets_qa.png.
"""

from __future__ import annotations

from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

try:
    import cv2  # type: ignore  # noqa: F401
except ImportError:
    cv2 = None

CELL = 384
FRAMES = 8
BASELINE_Y = 346  # 346 / 384 ≈ 0.901 (matches anchorY: 0.9)
IDLE_W, IDLE_H = 1728, 2304
IDLE_BASELINE_Y = 2074  # 2074 / 2304 ≈ 0.900

QA_OUT = Path(
    r"C:\Users\admin\.gemini\antigravity\brain\c8578dbb-789c-42ae-878e-f611aabe8045\scratch\s2_assets_qa.png"
)

SPIRIT_FILES = [
    ("fire_dragon", Path("assets/spirits/fire_dragon.png")),
    ("water_shark", Path("assets/spirits/water_shark.png")),
    ("thunder_bird", Path("assets/spirits/thunder_bird.png")),
]


def gaussian_proximity_mask(mask: np.ndarray, radius: float) -> np.ndarray:
    """Smooth circular distance proxy via Gaussian blur of a boolean mask."""
    if radius <= 0:
        return mask.astype(np.float32)
    img = Image.fromarray((mask.astype(np.uint8)) * 255, mode="L")
    img = img.filter(ImageFilter.GaussianBlur(radius=radius))
    return np.asarray(img, dtype=np.float32) / 255.0


def flood_fill_from_border(cand: np.ndarray, seed_mask: np.ndarray | None = None) -> np.ndarray:
    """4-connected BFS flood fill starting from border pixels (and optional seed_mask) inside cand."""
    h, w = cand.shape
    filled = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    if seed_mask is not None:
        sy, sx = np.where(seed_mask)
        for y, x in zip(sy.tolist(), sx.tolist()):
            if not filled[y, x]:
                filled[y, x] = True
                q.append((y, x))

    # Border seeds
    for x in range(w):
        if cand[0, x] and not filled[0, x]:
            filled[0, x] = True
            q.append((0, x))
        if cand[h - 1, x] and not filled[h - 1, x]:
            filled[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if cand[y, 0] and not filled[y, 0]:
            filled[y, 0] = True
            q.append((y, 0))
        if cand[y, w - 1] and not filled[y, w - 1]:
            filled[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        if cy > 0 and cand[cy - 1, cx] and not filled[cy - 1, cx]:
            filled[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < h and cand[cy + 1, cx] and not filled[cy + 1, cx]:
            filled[cy + 1, cx] = True
            q.append((cy + 1, cx))
        if cx > 0 and cand[cy, cx - 1] and not filled[cy, cx - 1]:
            filled[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < w and cand[cy, cx + 1] and not filled[cy, cx + 1]:
            filled[cy, cx + 1] = True
            q.append((cy, cx + 1))
    return filled


def remove_enclosed_dark_pockets(
    bg_mask: np.ndarray, cand_mask: np.ndarray, min_area: int
) -> tuple[np.ndarray, int]:
    """Find connected components inside cand_mask (not yet in bg_mask) with area >= min_area."""
    h, w = cand_mask.shape
    target = cand_mask & (~bg_mask)
    visited = np.zeros((h, w), dtype=bool)
    out = bg_mask.copy()
    pockets = 0

    ys, xs = np.where(target)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if visited[y0, x0]:
            continue
        q: deque[tuple[int, int]] = deque([(y0, x0)])
        visited[y0, x0] = True
        pts: list[tuple[int, int]] = [(y0, x0)]
        while q:
            cy, cx = q.popleft()
            if cy > 0 and target[cy - 1, cx] and not visited[cy - 1, cx]:
                visited[cy - 1, cx] = True
                q.append((cy - 1, cx))
                pts.append((cy - 1, cx))
            if cy + 1 < h and target[cy + 1, cx] and not visited[cy + 1, cx]:
                visited[cy + 1, cx] = True
                q.append((cy + 1, cx))
                pts.append((cy + 1, cx))
            if cx > 0 and target[cy, cx - 1] and not visited[cy, cx - 1]:
                visited[cy, cx - 1] = True
                q.append((cy, cx - 1))
                pts.append((cy, cx - 1))
            if cx + 1 < w and target[cy, cx + 1] and not visited[cy, cx + 1]:
                visited[cy, cx + 1] = True
                q.append((cy, cx + 1))
                pts.append((cy, cx + 1))
        if len(pts) >= min_area:
            pockets += 1
            for py, px in pts:
                out[py, px] = True
    return out, pockets


def clear_bottom_right_watermark(rgb: np.ndarray, box_size: int = 240) -> np.ndarray:
    """Erase bottom-right Gemini 4-point star watermark safely to pure black."""
    out = rgb.copy()
    h, w, _ = out.shape
    sz = min(box_size, h, w)
    y0, x0 = h - sz, w - sz
    sub = out[y0:h, x0:w].astype(np.int16)
    mx = sub.max(axis=2)
    mn = sub.min(axis=2)
    sat = mx - mn
    # Check if there is any saturated colored character artwork in corner
    colored_px = int(((mx > 55) & (sat > 32)).sum())
    if colored_px < 120:
        out[y0:h, x0:w] = 0
        return out

    # Otherwise selectively erase only the neutral-bright star cluster
    star_cand = (mx > 45) & (sat < 26)
    h_s, w_s = star_cand.shape
    visited = np.zeros((h_s, w_s), dtype=bool)
    best_pts: list[tuple[int, int]] = []
    ys, xs = np.where(star_cand)
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if visited[sy, sx]:
            continue
        q: deque[tuple[int, int]] = deque([(sy, sx)])
        visited[sy, sx] = True
        pts = [(sy, sx)]
        while q:
            cy, cx = q.popleft()
            for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < h_s and 0 <= nx < w_s and star_cand[ny, nx] and not visited[ny, nx]:
                    visited[ny, nx] = True
                    q.append((ny, nx))
                    pts.append((ny, nx))
        if len(pts) > len(best_pts):
            best_pts = pts
    if len(best_pts) >= 200:
        star_mask = np.zeros((h_s, w_s), dtype=bool)
        for py, px in best_pts:
            star_mask[py, px] = True
        soft = gaussian_proximity_mask(star_mask, 3.0) > 0.1
        out_roi = out[y0:h, x0:w]
        out_roi[soft] = 0
    return out


def remove_black_bg_character(
    rgb: np.ndarray,
    *,
    bg_v_max: int = 20,
    bg_v_lowsat: int = 34,
    bg_c_lowsat: int = 10,
    pocket_v_max: int = 14,
    pocket_c_max: int = 8,
    pocket_min_area: int = 80,
    edge_blur: float = 2.2,
    glow_blur: float = 9.0,
) -> tuple[np.ndarray, int]:
    """Flood-fill exterior black bg, remove pure-black gaps, soft-despill edge & unmix glow."""
    padded = np.pad(rgb, ((2, 2), (2, 2), (0, 0)), mode="constant", constant_values=0)
    rgb_i = padded.astype(np.int16)
    v = rgb_i.max(axis=2)
    c = v - rgb_i.min(axis=2)

    bg_cand = (v <= bg_v_max) | ((v <= bg_v_lowsat) & (c <= bg_c_lowsat))
    bg_mask = flood_fill_from_border(bg_cand)

    # Strict pure-black interior gap removal so dark hood/cloak/hair is NEVER pierced
    pocket_cand = (v <= pocket_v_max) & (c <= pocket_c_max)
    bg_mask, pockets = remove_enclosed_dark_pockets(bg_mask, pocket_cand, min_area=pocket_min_area)

    # Smooth circular proximity maps using Gaussian blur (not square MaxFilter)
    prox_edge = gaussian_proximity_mask(bg_mask, edge_blur)
    prox_glow = gaussian_proximity_mask(bg_mask, glow_blur)
    near_edge = (~bg_mask) & (prox_edge > 0.04)
    near_glow = (~bg_mask) & (prox_glow > 0.015)

    rgb_f = padded.astype(np.float32)
    v_f = v.astype(np.float32)
    c_f = c.astype(np.float32)
    alpha = np.ones(bg_mask.shape, dtype=np.float32)
    alpha[bg_mask] = 0.0

    # Unmix soft colored luminous glow (cyan/gold blade aura & slash arcs)
    glow_zone = near_glow & (v_f < 125.0) & (c_f >= 10.0)
    if np.any(glow_zone):
        strength = np.clip(prox_glow[glow_zone] * 1.4, 0.0, 1.0)
        raw_ga = np.clip((v_f[glow_zone] - 10.0) / 100.0, 0.0, 1.0)
        # Stronger unmix closer to bg, full opacity inside solid colored body
        g_a = 1.0 - strength * (1.0 - raw_ga)
        alpha[glow_zone] = np.minimum(alpha[glow_zone], g_a)
        denom = np.maximum(alpha[glow_zone], 0.18)[:, None]
        rgb_f[glow_zone] = np.clip(rgb_f[glow_zone] / denom, 0.0, 255.0)

    # Soft dark-halo despill around crisp anti-aliased silhouette edges
    edge_zone = near_edge & (v_f < 68.0) & (~glow_zone)
    if np.any(edge_zone):
        strength = np.clip(prox_edge[edge_zone] * 1.8, 0.0, 1.0)
        raw_ea = np.clip((v_f[edge_zone] - 14.0) / 48.0, 0.0, 1.0)
        e_a = 1.0 - strength * (1.0 - raw_ea)
        alpha[edge_zone] = np.minimum(alpha[edge_zone], e_a)
        denom = np.maximum(alpha[edge_zone], 0.42)[:, None]
        rgb_f[edge_zone] = np.clip(rgb_f[edge_zone] / denom, 0.0, 255.0)

    # Strip padding
    alpha = alpha[2:-2, 2:-2]
    rgb_f = rgb_f[2:-2, 2:-2]
    a_u8 = np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8)
    rgb_u8 = np.clip(np.round(rgb_f), 0, 255).astype(np.uint8)
    dead = a_u8 <= 2
    a_u8[dead] = 0
    rgb_u8[dead] = 0
    return np.dstack([rgb_u8, a_u8]), pockets


def resize_premultiplied_rgba(img_rgba: np.ndarray, target_w: int, target_h: int) -> Image.Image:
    arr = img_rgba.astype(np.float32) / 255.0
    a = arr[:, :, 3:4]
    pre = np.concatenate([arr[:, :, :3] * a, a], axis=-1)
    pre_u8 = np.clip(np.round(pre * 255.0), 0, 255).astype(np.uint8)
    resized = Image.fromarray(pre_u8, mode="RGBA").resize(
        (target_w, target_h), resample=Image.Resampling.LANCZOS
    )
    out = np.asarray(resized, dtype=np.float32) / 255.0
    oa = out[:, :, 3:4]
    orgb = np.where(oa > 1e-4, out[:, :, :3] / np.maximum(oa, 1e-4), 0.0)
    final_u8 = np.clip(np.round(np.concatenate([orgb, oa], axis=-1) * 255.0), 0, 255).astype(
        np.uint8
    )
    final_u8[final_u8[:, :, 3] <= 1] = 0
    return Image.fromarray(final_u8, mode="RGBA")


def find_adaptive_seams(rgba: np.ndarray, n_frames: int = 8, search_radius: int = 45) -> list[int]:
    """Find minimum-energy vertical seams near k*(w/n_frames) to avoid clipping limbs."""
    h, w, _ = rgba.shape
    a = rgba[:, :, 3]
    # Weight solid body pixels heavily so seams pass between bodies or through faint slash trails
    solid = (a >= 200).astype(np.float32)
    semi = ((a >= 20) & (a < 200)).astype(np.float32)
    col_energy = (solid * 4.0 + semi * 0.6).sum(axis=0)

    # Smooth slightly to prefer open gaps over 1px pinholes
    kernel = np.array([1, 2, 3, 2, 1], dtype=np.float32) / 9.0
    col_smooth = np.convolve(col_energy, kernel, mode="same")

    seams = [0]
    for k in range(1, n_frames):
        center = int(round(k * w / n_frames))
        lo = max(seams[-1] + 80, center - search_radius)
        hi = min(w - 80, center + search_radius)
        # Mild preference for staying close to nominal grid line when tied
        xs = np.arange(lo, hi + 1)
        penalty = np.abs(xs - center) * 0.04
        best = int(xs[int(np.argmin(col_smooth[lo : hi + 1] + penalty))])
        seams.append(best)
    seams.append(w)
    return seams


def detect_solid_metrics(rgba: np.ndarray) -> tuple[int, int, int, int, int, float]:
    """Return (x0, y0, x1, y1, foot_y, center_x) using solid pixels, ignoring tiny sparks."""
    a = rgba[:, :, 3]
    solid = a >= 180
    if int(solid.sum()) < 30:
        solid = a >= 25
    ys, xs = np.where(solid)
    if ys.size == 0:
        return 0, 0, rgba.shape[1], rgba.shape[0], rgba.shape[0] - 1, rgba.shape[1] * 0.5

    # Foot baseline: robust lowest row with at least 4 solid pixels
    row_counts = solid.sum(axis=1)
    valid_rows = np.where(row_counts >= 4)[0]
    foot_y = int(valid_rows.max()) if valid_rows.size else int(ys.max())

    # Full visible bbox (alpha > 12) for safe clamping
    vis_y, vis_x = np.where(a > 12)
    x0, x1 = int(vis_x.min()), int(vis_x.max()) + 1
    y0, y1 = int(vis_y.min()), int(vis_y.max()) + 1

    # Lower-body median x (bottom 38% of solid height) for rock-steady foot anchoring
    body_h = max(1, foot_y - int(ys.min()))
    lower_top = foot_y - int(body_h * 0.38)
    ly, lx = np.where(solid[lower_top : foot_y + 1, :])
    center_x = float(np.median(lx)) if lx.size else float(np.median(xs))
    return x0, y0, x1, y1, foot_y, center_x


def process_dual_blade_idle() -> tuple[Image.Image, dict]:
    src = Path("scripts/dual_blade_idle_raw.png")
    dst = Path("assets/characters/dual_blade_idle.png")
    rgb = np.asarray(Image.open(src).convert("RGB"), dtype=np.uint8)
    rgb = clear_bottom_right_watermark(rgb, box_size=240)

    rgba, pockets = remove_black_bg_character(
        rgb,
        bg_v_max=20,
        bg_v_lowsat=34,
        bg_c_lowsat=10,
        pocket_v_max=14,
        pocket_c_max=8,
        pocket_min_area=80,
        edge_blur=2.2,
        glow_blur=9.5,
    )

    x0, y0, x1, y1, foot_y, center_x = detect_solid_metrics(rgba)
    crop = rgba[y0:y1, x0:x1]
    ch, cw = crop.shape[:2]

    # Scale gently if needed so idle stands nicely from ~y=240 to y=2074 (height ~1834)
    target_stand_h = 1835.0
    cur_stand_h = max(1.0, foot_y - int(np.where(rgba[:, :, 3] >= 180)[0].min()))
    scale = min(1.0, target_stand_h / cur_stand_h, (IDLE_W - 120) / max(1, cw))

    tw = max(1, int(round(cw * scale)))
    th = max(1, int(round(ch * scale)))
    resized = resize_premultiplied_rgba(crop, tw, th)

    local_foot_y = (foot_y - y0) * scale
    local_cx = (center_x - x0) * scale

    canvas = Image.new("RGBA", (IDLE_W, IDLE_H), (0, 0, 0, 0))
    paste_x = int(round(IDLE_W * 0.5 - local_cx))
    paste_y = int(round(IDLE_BASELINE_Y - local_foot_y))
    paste_x = max(0, min(IDLE_W - tw, paste_x))
    paste_y = max(0, min(IDLE_H - th, paste_y))
    canvas.paste(resized, (paste_x, paste_y), resized)

    dst.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(dst, format="PNG", optimize=True)

    # Measure final standing height in canvas
    out_arr = np.asarray(canvas)
    solid_ys = np.where(out_arr[:, :, 3] >= 180)[0]
    final_stand_h = int(solid_ys.max() - solid_ys.min() + 1) if solid_ys.size else th
    info = {
        "size": canvas.size,
        "pockets_cleared": pockets,
        "stand_h_px": final_stand_h,
        "foot_y": int(solid_ys.max()) if solid_ys.size else -1,
        "kb": round(dst.stat().st_size / 1024.0, 1),
    }
    print(f"[IDLE] {dst}: {info}")
    return canvas, info


def process_dual_blade_attack(idle_info: dict) -> tuple[Image.Image, dict]:
    src = Path("scripts/dual_blade_attack_raw.png")
    dst = Path("assets/characters/dual_blade_attack_sheet.png")
    rgb = np.asarray(Image.open(src).convert("RGB"), dtype=np.uint8)
    h, w, _ = rgb.shape

    # Zero bottom-right Gemini watermark (sprites sit in y=503..1017, completely clear)
    rgb = clear_bottom_right_watermark(rgb, box_size=240)

    fg_y = np.where(rgb.max(axis=2) > 20)[0]
    y_top = max(0, int(fg_y.min()) - 28)
    y_bot = min(h, int(fg_y.max()) + 28)
    strip_rgb = rgb[y_top:y_bot, :]

    strip_rgba, pockets = remove_black_bg_character(
        strip_rgb,
        bg_v_max=20,
        bg_v_lowsat=34,
        bg_c_lowsat=10,
        pocket_v_max=14,
        pocket_c_max=8,
        pocket_min_area=55,
        edge_blur=1.8,
        glow_blur=7.5,
    )

    seams = find_adaptive_seams(strip_rgba, n_frames=FRAMES, search_radius=45)
    print(f"[ATK ] Adaptive seams (strip {strip_rgba.shape[1]}x{strip_rgba.shape[0]}): {seams}")

    frames_meta = []
    max_above_foot = 1
    max_below_foot = 1
    max_w = 1
    for i in range(FRAMES):
        sx0, sx1 = seams[i], seams[i + 1]
        cell = strip_rgba[:, sx0:sx1]
        x0, y0, x1, y1, foot_y, center_x = detect_solid_metrics(cell)
        crop = cell[y0:y1, x0:x1]
        ch, cw = crop.shape[:2]
        above = max(1, foot_y - y0)
        below = max(1, y1 - foot_y)
        max_above_foot = max(max_above_foot, above)
        max_below_foot = max(max_below_foot, below)
        max_w = max(max_w, cw)
        frames_meta.append(
            {
                "idx": i,
                "seam": (sx0, sx1),
                "crop": crop,
                "cw": cw,
                "ch": ch,
                "local_foot_y": foot_y - y0,
                "local_cx": center_x - x0,
            }
        )

    # Single uniform scale across all 8 frames so every frame stays inside 384x384 cleanly
    max_h_above = BASELINE_Y - 22.0
    max_h_below = (CELL - 10.0) - BASELINE_Y
    scale = min(
        max_h_above / max_above_foot,
        max_h_below / max_below_foot,
        (CELL - 16.0) / max_w,
    )

    sheet = Image.new("RGBA", (CELL * FRAMES, CELL), (0, 0, 0, 0))
    stand_heights = []
    foot_ys = []
    for fm in frames_meta:
        tw = max(1, int(round(fm["cw"] * scale)))
        th = max(1, int(round(fm["ch"] * scale)))
        resized = resize_premultiplied_rgba(fm["crop"], tw, th)

        paste_x = int(round(CELL * 0.5 - fm["local_cx"] * scale))
        paste_y = int(round(BASELINE_Y - fm["local_foot_y"] * scale))
        paste_x = max(0, min(CELL - tw, paste_x))
        paste_y = max(0, min(CELL - th, paste_y))

        frame_canvas = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
        frame_canvas.paste(resized, (paste_x, paste_y), resized)
        sheet.paste(frame_canvas, (fm["idx"] * CELL, 0), frame_canvas)

        fa = np.asarray(frame_canvas)[:, :, 3]
        fys = np.where(fa >= 180)[0]
        if fys.size:
            stand_heights.append(int(fys.max() - fys.min() + 1))
            foot_ys.append(int(fys.max()))

    dst.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(dst, format="PNG", optimize=True)

    # Recommend renderHeight matching idle standing height at renderHeight=265
    idle_rendered_stand = 265.0 * (idle_info["stand_h_px"] / float(IDLE_H))
    f0_stand = stand_heights[0] if stand_heights else 200
    rec_render_h = int(round(idle_rendered_stand * (float(CELL) / max(1.0, float(f0_stand)))))
    info = {
        "size": sheet.size,
        "pockets_cleared": pockets,
        "scale": round(scale, 4),
        "foot_ys": foot_ys,
        "f0_stand_px": f0_stand,
        "recommended_anchorX": 0.5,
        "recommended_anchorY": 0.9,
        "recommended_renderHeight": rec_render_h,
        "kb": round(dst.stat().st_size / 1024.0, 1),
    }
    print(f"[ATK ] {dst}: {info}")
    return sheet, info


def process_spirit(name: str, path: Path) -> tuple[Image.Image, dict]:
    """Clean trapped dark background pockets in spirit PNGs while preserving glowing edges."""
    img = Image.open(path).convert("RGBA")
    arr = np.asarray(img, dtype=np.uint8).copy()
    rgb_i = arr[:, :, :3].astype(np.int16)
    alpha_u8 = arr[:, :, 3]
    v = rgb_i.max(axis=2)
    c = v - rgb_i.min(axis=2)
    lum = 0.299 * rgb_i[:, :, 0] + 0.587 * rgb_i[:, :, 1] + 0.114 * rgb_i[:, :, 2]

    # Seed bg_mask with already-transparent pixels + exterior dark pixels (idempotent on raw or cut PNGs)
    already_bg = alpha_u8 <= 8
    ext_cand = already_bg | (v <= 22) | ((v <= 36) & (c <= 10))
    bg_mask = flood_fill_from_border(ext_cand, seed_mask=already_bg)

    # Detect trapped dark background pockets (including dark-tinted matte cutouts)
    pocket_cand = (alpha_u8 > 8) & (lum < 34.0) & (v < 60)
    bg_mask, pockets = remove_enclosed_dark_pockets(bg_mask, pocket_cand, min_area=40)

    # Smooth circular glow unmixing using Gaussian blur proximity (never blocky square MaxFilter)
    prox_edge = gaussian_proximity_mask(bg_mask, 1.8)
    prox_glow = gaussian_proximity_mask(bg_mask, 7.5)
    near_edge = (~bg_mask) & (prox_edge > 0.06)
    near_glow = (~bg_mask) & (prox_glow > 0.02)

    rgb_f = arr[:, :, :3].astype(np.float32)
    alpha_f = alpha_u8.astype(np.float32) / 255.0
    alpha_f[bg_mask] = 0.0

    v_f = v.astype(np.float32)
    c_f = c.astype(np.float32)

    # Luminous aura unmixing for fire flames, water sprays, and lightning arcs
    glow_zone = near_glow & (v_f < 110.0) & (c_f >= 10.0)
    if np.any(glow_zone):
        strength = np.clip(prox_glow[glow_zone] * 1.45, 0.0, 1.0)
        g_raw = np.clip((v_f[glow_zone] - 12.0) / 92.0, 0.0, 1.0)
        g_a = 1.0 - strength * (1.0 - g_raw)
        alpha_f[glow_zone] = np.minimum(alpha_f[glow_zone], g_a)
        denom = np.maximum(alpha_f[glow_zone], 0.16)[:, None]
        rgb_f[glow_zone] = np.clip(rgb_f[glow_zone] / denom, 0.0, 255.0)

    # Soft anti-aliased edge cleanup for very dark border pixels
    edge_zone = near_edge & (lum < 48.0) & (~glow_zone)
    if np.any(edge_zone):
        strength = np.clip(prox_edge[edge_zone] * 1.7, 0.0, 1.0)
        e_raw = np.clip((lum[edge_zone] - 14.0) / 38.0, 0.0, 1.0)
        e_a = 1.0 - strength * (1.0 - e_raw)
        alpha_f[edge_zone] = np.minimum(alpha_f[edge_zone], e_a)
        denom = np.maximum(alpha_f[edge_zone], 0.42)[:, None]
        rgb_f[edge_zone] = np.clip(rgb_f[edge_zone] / denom, 0.0, 255.0)

    out_a = np.clip(np.round(alpha_f * 255.0), 0, 255).astype(np.uint8)
    out_rgb = np.clip(np.round(rgb_f), 0, 255).astype(np.uint8)
    dead = out_a <= 2
    out_a[dead] = 0
    out_rgb[dead] = 0

    out_img = Image.fromarray(np.dstack([out_rgb, out_a]), mode="RGBA")
    out_img.save(path, format="PNG", optimize=True)

    rem_dark = int(((out_a > 200) & (lum < 34.0) & (v < 60)).sum())
    info = {
        "size": out_img.size,
        "pockets_cleared": pockets,
        "remaining_dark_opaque_px": rem_dark,
        "opaque_pct": round(float((out_a >= 240).mean() * 100.0), 1),
        "kb": round(path.stat().st_size / 1024.0, 1),
    }
    print(f"[SPIR] {path}: {info}")
    return out_img, info


def make_checkerboard(w: int, h: int, sq: int = 16) -> Image.Image:
    yy, xx = np.indices((h, w))
    grid = (((yy // sq) + (xx // sq)) % 2).astype(np.uint8)
    c1 = np.array([76, 80, 92, 255], dtype=np.uint8)
    c2 = np.array([122, 126, 138, 255], dtype=np.uint8)
    return Image.fromarray(np.where(grid[:, :, None] == 0, c1, c2), mode="RGBA")


def build_qa_sheet(
    idle_img: Image.Image,
    attack_sheet: Image.Image,
    spirits: list[tuple[str, Image.Image]],
) -> None:
    w = 1920
    # Row 1: attack sheet (8x240=1920, height=240)
    # Row 2: idle (280x373) + 3 spirits (360x360 on checkerboard & dark #1c1826)
    atk_h = 240
    row2_h = 370
    header = 34
    h = header + atk_h + header + row2_h * 2

    qa = Image.new("RGBA", (w, h), (22, 18, 30, 255))
    draw = ImageDraw.Draw(qa)

    # Header 1: attack sheet
    draw.text((14, 10), "dual_blade_attack_sheet.png (8 frames, red line = baseline y=346/384)", fill=(255, 224, 130, 255))
    checker_atk = make_checkerboard(w, atk_h, sq=14)
    qa.paste(checker_atk, (0, header))
    atk_scaled = attack_sheet.resize((w, atk_h), resample=Image.Resampling.LANCZOS)
    qa.alpha_composite(atk_scaled, (0, header))
    # Draw frame dividers and baseline
    base_y_qa = header + int(round(atk_h * BASELINE_Y / CELL))
    draw.line([(0, base_y_qa), (w, base_y_qa)], fill=(255, 60, 60, 220), width=2)
    for i in range(1, FRAMES):
        fx = i * (w // FRAMES)
        draw.line([(fx, header), (fx, header + atk_h)], fill=(255, 224, 102, 120), width=1)

    # Header 2: idle + 3 spirits (row A: checkerboard, row B: dark stage #1c1826)
    r2_top = header + atk_h
    draw.text((14, r2_top + 10), "Top: Checkerboard  |  Bottom: Dark Stage (#1c1826)  —  dual_blade_idle + 3 Spirits", fill=(255, 224, 130, 255))
    y_chk = r2_top + header
    y_drk = y_chk + row2_h

    qa.paste(make_checkerboard(w, row2_h, sq=16), (0, y_chk))
    qa.paste(Image.new("RGBA", (w, row2_h), (28, 24, 38, 255)), (0, y_drk))

    # Column 0: dual_blade_idle (480px wide)
    col_w = 480
    idle_thumb = idle_img.resize((int(row2_h * 0.72), int(row2_h * 0.96)), resample=Image.Resampling.LANCZOS)
    ix = (col_w - idle_thumb.width) // 2
    iy = (row2_h - idle_thumb.height) // 2
    qa.alpha_composite(idle_thumb, (ix, y_chk + iy))
    qa.alpha_composite(idle_thumb, (ix, y_drk + iy))
    draw.text((12, y_chk + 6), "dual_blade_idle (1728x2304)", fill=(255, 240, 180, 255))

    # Columns 1..3: spirits
    for idx, (label, sp_img) in enumerate(spirits):
        cx0 = col_w * (idx + 1)
        sz = row2_h - 16
        thumb = sp_img.resize((sz, sz), resample=Image.Resampling.LANCZOS)
        ox = cx0 + (col_w - sz) // 2
        qa.alpha_composite(thumb, (ox, y_chk + 8))
        qa.alpha_composite(thumb, (ox, y_drk + 8))
        draw.text((cx0 + 12, y_chk + 6), f"{label} (512x512)", fill=(255, 240, 180, 255))
        draw.line([(cx0, y_chk), (cx0, y_drk + row2_h)], fill=(200, 200, 200, 80), width=1)

    QA_OUT.parent.mkdir(parents=True, exist_ok=True)
    qa.convert("RGB").save(QA_OUT, format="PNG")
    print(f"[QA  ] Saved: {QA_OUT}")


def main() -> int:
    print(f"cv2 available: {cv2 is not None} (using Pillow + numpy)")
    idle_img, idle_info = process_dual_blade_idle()
    atk_sheet, _ = process_dual_blade_attack(idle_info)
    spirits_out = []
    for name, path in SPIRIT_FILES:
        img, _ = process_spirit(name, path)
        spirits_out.append((name, img))
    build_qa_sheet(idle_img, atk_sheet, spirits_out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
