"""Extract clean transparent 4x5 troop sprite sheet from assets/troops/troops_sheet.png.

Output:
  - assets/troops/troops_clean_sheet.png (1280x1024 RGBA: 5 cols x 4 rows of 256x256)
  - QA preview image in scratch/troops_qa.png
"""

from __future__ import annotations

from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = Path("assets/troops/troops_sheet.png")
DST = Path("assets/troops/troops_clean_sheet.png")
QA_OUT = Path(
    r"C:\Users\admin\.gemini\antigravity\brain\4ea15f55-4fc9-400b-bf83-7c48fae0151e\scratch\troops_qa.png"
)

CELL = 256
COLS = 5
ROWS = 4
BASELINE_Y = 232  # 232 / 256 ≈ 0.906 (matches anchorY: 0.9)

COL_BOUNDS = [
    (454, 874),   # IDLE
    (884, 1305),  # RUN
    (1316, 1737), # PREPARE
    (1748, 2168), # ATTACK / CAST
    (2179, 2600), # HURT / DEFEND
]

ROW_BOUNDS = [
    (128, 455),   # Row 0: shield_guard
    (462, 790),   # Row 1: crossbowman
    (797, 1125),  # Row 2: light_bard
    (1132, 1495), # Row 3: five_elements_mage
]

ROW_NAMES = [
    "shield_guard",
    "crossbowman",
    "light_bard",
    "five_elements_mage",
]

# Guide line rows in full image coordinates (horizontal faint brownish-tan guide lines)
GUIDE_ROWS = [279, 280, 427, 428, 614, 615, 616, 763, 764, 950, 951, 1097, 1098, 1099, 1284, 1285, 1286, 1438, 1439]
ROW_FOOT_GUIDE_Y = [427, 763, 1098, 1438]


def gaussian_proximity_mask(mask: np.ndarray, radius: float) -> np.ndarray:
    if radius <= 0:
        return mask.astype(np.float32)
    img = Image.fromarray((mask.astype(np.uint8)) * 255, mode="L")
    img = img.filter(ImageFilter.GaussianBlur(radius=radius))
    return np.asarray(img, dtype=np.float32) / 255.0


def flood_fill_from_borders(cand: np.ndarray) -> np.ndarray:
    h, w = cand.shape
    filled = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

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


def remove_enclosed_pockets(
    bg_mask: np.ndarray, pocket_cand: np.ndarray, min_area: int = 45
) -> tuple[np.ndarray, int]:
    h, w = pocket_cand.shape
    target = pocket_cand & (~bg_mask)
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


def clean_cell(rgb: np.ndarray, y0_full: int, row_idx: int, col_idx: int) -> tuple[np.ndarray, int]:
    """Remove parchment bg + faint horizontal guide lines + light_bard outer yellow glow."""
    padded = np.pad(rgb, ((2, 2), (2, 2), (0, 0)), mode="edge")
    arr_i = padded.astype(np.int16)

    # Border median RGB for local parchment color
    border_px = np.concatenate(
        [
            arr_i[0, :, :],
            arr_i[-1, :, :],
            arr_i[:, 0, :],
            arr_i[:, -1, :],
        ],
        axis=0,
    )
    bg_rgb = np.median(border_px, axis=0)

    diff_max = np.max(np.abs(arr_i - bg_rgb[None, None, :]), axis=2)
    sat = arr_i.max(axis=2) - arr_i.min(axis=2)
    r_ch = arr_i[:, :, 0]
    g_ch = arr_i[:, :, 1]
    b_ch = arr_i[:, :, 2]
    lum = 0.299 * r_ch + 0.587 * g_ch + 0.114 * b_ch

    bg_cand = (diff_max <= 26) & (sat <= 34)

    # Allow flood fill to pass across faint brownish-tan horizontal guide lines
    h_pad = padded.shape[0]
    guide_mask = np.zeros((h_pad, padded.shape[1]), dtype=bool)
    tan_line = (
        (r_ch >= 195) & (r_ch <= 238)
        & (g_ch >= 185) & (g_ch <= 232)
        & (b_ch >= 168) & (b_ch <= 220)
        & (sat <= 36)
    )
    for gy in GUIDE_ROWS:
        local_y = gy - y0_full + 2  # +2 for padding
        for dy in (-1, 0, 1):
            ry = local_y + dy
            if 0 <= ry < h_pad:
                guide_mask[ry, :] |= tan_line[ry, :]
    bg_cand |= guide_mask

    # For Light Bard (row 2), remove outer pale warm-yellow glow/halo from borders
    # (her white hooded robe & harp are enclosed by a dark brown outline, so border flood-fill stays outside!)
    if row_idx == 2:
        if col_idx in (0, 1):
            pale_halo = (
                (r_ch >= 216) & (g_ch >= 196) & (b_ch >= 118)
                & (r_ch >= g_ch - 6) & (g_ch >= b_ch - 6)
                & (lum >= 185)
            )
            bg_cand |= pale_halo
        else:
            pale_fringe = (
                (r_ch >= 232) & (g_ch >= 216) & (b_ch >= 158)
                & (r_ch >= g_ch - 6) & (g_ch >= b_ch - 6)
            )
            bg_cand |= pale_fringe

    # Strip baked-in light-grey drop-shadow oval discs under boots in the foot band
    foot_y_local = ROW_FOOT_GUIDE_Y[row_idx] - y0_full + 2
    foot_band = np.zeros_like(bg_cand)
    fb0 = max(0, foot_y_local - 24)
    fb1 = min(h_pad, foot_y_local + 28)
    foot_band[fb0:fb1, :] = True
    grey_disc = (
        foot_band
        & (r_ch >= 145) & (r_ch <= 234)
        & (g_ch >= 143) & (g_ch <= 232)
        & (b_ch >= 138) & (b_ch <= 230)
        & (sat <= 28)
    )
    bg_cand |= grey_disc

    bg_mask = flood_fill_from_borders(bg_cand)

    # Remove enclosed pure-parchment pockets between legs/arms for rows 0, 1, 3 ONLY
    # NEVER touch row 2 (light_bard) because of her white hooded robe!
    pockets = 0
    if row_idx != 2:
        pocket_cand = ((diff_max <= 16) & (sat <= 28)) | guide_mask | grey_disc
        bg_mask, pockets = remove_enclosed_pockets(bg_mask, pocket_cand, min_area=45)
        # Smaller min_area specifically for grey disc segments trapped between boots
        bg_mask, foot_pockets = remove_enclosed_pockets(bg_mask, grey_disc, min_area=16)
        pockets += foot_pockets

    # Soft anti-alias edge despill on border-adjacent pixels close to parchment color
    prox_edge = gaussian_proximity_mask(bg_mask, 1.4)
    near_edge = (~bg_mask) & (prox_edge > 0.08)

    rgb_f = padded.astype(np.float32)
    alpha = np.ones(bg_mask.shape, dtype=np.float32)
    alpha[bg_mask] = 0.0

    edge_parch = near_edge & (diff_max < 58) & (sat < 48)
    edge_parch |= near_edge & foot_band & (r_ch >= 135) & (sat <= 32)
    if row_idx == 2:
        edge_parch |= near_edge & (r_ch >= 215) & (g_ch >= 195) & (b_ch >= 125) & (r_ch >= g_ch - 6) & (g_ch >= b_ch - 6)
    if np.any(edge_parch):
        dist_norm = np.clip((diff_max[edge_parch].astype(np.float32) - 18.0) / 40.0, 0.0, 1.0)
        strength = np.clip(prox_edge[edge_parch] * 1.9, 0.0, 1.0)
        e_a = 1.0 - strength * (1.0 - dist_norm)
        alpha[edge_parch] = np.minimum(alpha[edge_parch], e_a)
        a_safe = np.maximum(alpha[edge_parch], 0.25)[:, None]
        bg_f = bg_rgb.astype(np.float32)[None, :]
        unmixed = (rgb_f[edge_parch] - (1.0 - alpha[edge_parch])[:, None] * bg_f) / a_safe
        rgb_f[edge_parch] = np.clip(unmixed, 0.0, 255.0)

    # Strip padding
    alpha = alpha[2:-2, 2:-2]
    rgb_f = rgb_f[2:-2, 2:-2]

    a_u8 = np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8)
    rgb_u8 = np.clip(np.round(rgb_f), 0, 255).astype(np.uint8)
    dead = a_u8 <= 4
    a_u8[dead] = 0
    rgb_u8[dead] = 0

    return np.dstack([rgb_u8, a_u8]), pockets


def remove_tiny_components(rgba: np.ndarray, min_area: int = 18) -> np.ndarray:
    """Erase stray 1-17px parchment/line specks far from the main body."""
    out = rgba.copy()
    a = out[:, :, 3]
    fg = a > 12
    h, w = fg.shape
    visited = np.zeros((h, w), dtype=bool)
    ys, xs = np.where(fg)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if visited[y0, x0]:
            continue
        q: deque[tuple[int, int]] = deque([(y0, x0)])
        visited[y0, x0] = True
        pts = [(y0, x0)]
        while q:
            cy, cx = q.popleft()
            for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < h and 0 <= nx < w and fg[ny, nx] and not visited[ny, nx]:
                    visited[ny, nx] = True
                    q.append((ny, nx))
                    pts.append((ny, nx))
        if len(pts) < min_area:
            for py, px in pts:
                out[py, px] = 0
    return out


def detect_solid_metrics(rgba: np.ndarray) -> tuple[int, int, int, int, int, float]:
    a = rgba[:, :, 3]
    solid = a >= 180
    if int(solid.sum()) < 30:
        solid = a >= 25
    ys, xs = np.where(solid)
    if ys.size == 0:
        return 0, 0, rgba.shape[1], rgba.shape[0], rgba.shape[0] - 1, rgba.shape[1] * 0.5

    row_counts = solid.sum(axis=1)
    valid_rows = np.where(row_counts >= 4)[0]
    foot_y = int(valid_rows.max()) if valid_rows.size else int(ys.max())

    vis_y, vis_x = np.where(a > 12)
    x0, x1 = int(vis_x.min()), int(vis_x.max()) + 1
    y0, y1 = int(vis_y.min()), int(vis_y.max()) + 1

    body_h = max(1, foot_y - int(ys.min()))
    lower_top = foot_y - int(body_h * 0.42)
    _, lx = np.where(solid[lower_top : foot_y + 1, :])
    center_x = float(np.median(lx)) if lx.size else float(np.median(xs))
    return x0, y0, x1, y1, foot_y, center_x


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
    final_u8[final_u8[:, :, 3] <= 2] = 0
    return Image.fromarray(final_u8, mode="RGBA")


def make_checkerboard(w: int, h: int, sq: int = 16) -> Image.Image:
    yy, xx = np.indices((h, w))
    grid = (((yy // sq) + (xx // sq)) % 2).astype(np.uint8)
    c1 = np.array([76, 80, 92, 255], dtype=np.uint8)
    c2 = np.array([122, 126, 138, 255], dtype=np.uint8)
    return Image.fromarray(np.where(grid[:, :, None] == 0, c1, c2), mode="RGBA")


def main() -> int:
    src_img = Image.open(SRC).convert("RGB")
    full_rgb = np.asarray(src_img, dtype=np.uint8).copy()

    # Blank bottom-right Gemini star watermark to median parchment color before cropping
    parch_med = np.median(full_rgb[20:80, 20:80].reshape(-1, 3), axis=0).astype(np.uint8)
    full_rgb[1375:, 2500:] = parch_med

    sheet = Image.new("RGBA", (CELL * COLS, CELL * ROWS), (0, 0, 0, 0))

    for row_idx, (ry0, ry1) in enumerate(ROW_BOUNDS):
        row_cells = []
        max_above_foot = 1
        max_below_foot = 1
        max_half_left = 1.0
        max_half_right = 1.0
        total_pockets = 0

        for col_idx, (cx0, cx1) in enumerate(COL_BOUNDS):
            crop_rgb = full_rgb[ry0:ry1, cx0:cx1]
            cleaned, pockets = clean_cell(crop_rgb, ry0, row_idx, col_idx)
            cleaned = remove_tiny_components(cleaned, min_area=18)
            total_pockets += pockets

            x0, y0, x1, y1, foot_y, center_x = detect_solid_metrics(cleaned)
            # For light_bard (hovering with glowing ground ring), include ring neatly
            sprite_crop = cleaned[y0:y1, x0:x1]
            ch, cw = sprite_crop.shape[:2]
            local_foot = foot_y - y0
            local_cx = center_x - x0

            max_above_foot = max(max_above_foot, max(1, local_foot))
            max_below_foot = max(max_below_foot, max(1, ch - local_foot))
            max_half_left = max(max_half_left, max(1.0, local_cx))
            max_half_right = max(max_half_right, max(1.0, cw - local_cx))

            row_cells.append(
                {
                    "col": col_idx,
                    "crop": sprite_crop,
                    "cw": cw,
                    "ch": ch,
                    "local_foot": local_foot,
                    "local_cx": local_cx,
                }
            )

        # Single uniform scale per troop row so all 5 states keep identical proportions
        avail_above = BASELINE_Y - 12.0
        avail_below = (CELL - 8.0) - BASELINE_Y
        avail_half_w = (CELL - 16.0) * 0.5
        scale = min(
            avail_above / max_above_foot,
            avail_below / max_below_foot,
            avail_half_w / max_half_left,
            avail_half_w / max_half_right,
        )

        # Clamp visual height slightly nicer when a single frame is super wide
        foot_ys = []
        for rc in row_cells:
            tw = max(1, int(round(rc["cw"] * scale)))
            th = max(1, int(round(rc["ch"] * scale)))
            resized = resize_premultiplied_rgba(rc["crop"], tw, th)

            paste_x = int(round(CELL * 0.5 - rc["local_cx"] * scale))
            paste_y = int(round(BASELINE_Y - rc["local_foot"] * scale))
            paste_x = max(0, min(CELL - tw, paste_x))
            paste_y = max(0, min(CELL - th, paste_y))

            cell_canvas = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
            cell_canvas.paste(resized, (paste_x, paste_y), resized)
            sheet.paste(cell_canvas, (rc["col"] * CELL, row_idx * CELL), cell_canvas)

            fa = np.asarray(cell_canvas)[:, :, 3]
            fys = np.where(fa >= 180)[0]
            foot_ys.append(int(fys.max()) if fys.size else -1)

        idle_cell = np.asarray(sheet.crop((0, row_idx * CELL, CELL, (row_idx + 1) * CELL)))
        iys = np.where(idle_cell[:, :, 3] >= 180)[0]
        idle_h = int(iys.max() - iys.min() + 1) if iys.size else 1
        frac = idle_h / float(CELL)
        target_pct = 0.72 if row_idx == 2 else 0.75
        req_rh = int(round((target_pct * 235.3) / frac / 0.97))
        band = idle_cell[218:236, :]
        op = band[band[:, :, 3] > 100][:, :3]
        disc_left = int(((op.min(axis=1) > 140) & ((op.max(axis=1) - op.min(axis=1)) < 32)).sum()) if len(op) else 0
        print(
            f"[ROW {row_idx}] {ROW_NAMES[row_idx]:18s} scale={scale:.4f} pockets={total_pockets:2d} foot_ys={foot_ys} idle_h={idle_h}px ({frac:.3f}) disc_left={disc_left} -> rh_{int(target_pct*100)}%={req_rh}"
        )

    DST.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(DST, format="PNG", optimize=True)
    print(f"[OUT ] {DST}: size={sheet.size}, kb={DST.stat().st_size / 1024:.1f}")

    # Build visual QA sheet: checkerboard on top, dark #1c1826 on bottom
    w, h = sheet.size
    header = 34
    qa = Image.new("RGBA", (w, header + h + header + h), (22, 18, 30, 255))
    draw = ImageDraw.Draw(qa)

    draw.text((14, 10), "troops_clean_sheet.png (1280x1024) — CHECKERBOARD (red = baseline y=232)", fill=(255, 224, 130, 255))
    qa.paste(make_checkerboard(w, h, sq=16), (0, header))
    qa.alpha_composite(sheet, (0, header))

    y_dark_hdr = header + h
    draw.text((14, y_dark_hdr + 10), "troops_clean_sheet.png (1280x1024) — DARK STAGE (#1c1826)", fill=(255, 224, 130, 255))
    y_dark = y_dark_hdr + header
    qa.paste(Image.new("RGBA", (w, h), (28, 24, 38, 255)), (0, y_dark))
    qa.alpha_composite(sheet, (0, y_dark))

    for base_y_off in (header, y_dark):
        for r in range(ROWS):
            ry = base_y_off + r * CELL + BASELINE_Y
            draw.line([(0, ry), (w, ry)], fill=(255, 65, 65, 160), width=1)
        for c in range(1, COLS):
            cx = c * CELL
            draw.line([(cx, base_y_off), (cx, base_y_off + h)], fill=(255, 224, 102, 90), width=1)

    QA_OUT.parent.mkdir(parents=True, exist_ok=True)
    qa.convert("RGB").save(QA_OUT, format="PNG")
    print(f"[QA  ] {QA_OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
