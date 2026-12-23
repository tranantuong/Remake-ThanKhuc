"""Split 2 raw 3x8 attack sprite sheets into 6 aligned 3072x384 RGBA horizontal sheets.

Inputs (black background, 3 rows x 8 frames each):
  - scripts/all_classes_attack_raw.png  -> archer, knight, mage
  - scripts/all_enemies_attack_raw.png  -> goblin_raider, orc_shaman, skeleton_knight

Uses Pillow + numpy (optional opencv-python fallback not required).
Generates:
  - assets/characters/{archer,knight,mage}_attack_sheet.png
  - assets/enemies/{goblin_raider,orc_shaman,skeleton_knight}_attack_sheet.png
  - QA contact sheet (if --qa-out is specified or default scratch path exists)
"""

from __future__ import annotations

import argparse
import json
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
ANCHOR_Y = round(BASELINE_Y / CELL, 2)

JOBS = [
    {
        "raw": "scripts/all_classes_attack_raw.png",
        "rows": [
            ("archer", "assets/characters/archer_attack_sheet.png", "assets/characters/archer_idle.png", 255, 5, "right"),
            ("knight", "assets/characters/knight_attack_sheet.png", "assets/characters/knight_idle.png", 270, 3, "right"),
            ("mage", "assets/characters/mage_attack_sheet.png", "assets/characters/mage_idle.png", 270, 4, "right"),
        ],
    },
    {
        "raw": "scripts/all_enemies_attack_raw.png",
        "rows": [
            ("goblin_raider", "assets/enemies/goblin_raider_attack_sheet.png", "assets/enemies/goblin_raider.png", 245, 4, "left"),
            ("orc_shaman", "assets/enemies/orc_shaman_attack_sheet.png", "assets/enemies/orc_shaman.png", 265, 4, "left"),
            ("skeleton_knight", "assets/enemies/skeleton_knight_attack_sheet.png", "assets/enemies/skeleton_knight.png", 265, 3, "left"),
        ],
    },
]


def dilate_bool(mask: np.ndarray, radius: int) -> np.ndarray:
    if radius <= 0:
        return mask
    img = Image.fromarray((mask.astype(np.uint8)) * 255, mode="L")
    img = img.filter(ImageFilter.MaxFilter(size=radius * 2 + 1))
    return np.asarray(img) > 127


def blur_mask_float(mask: np.ndarray, radius: float) -> np.ndarray:
    img = Image.fromarray(np.clip(mask * 255.0, 0, 255).astype(np.uint8), mode="L")
    img = img.filter(ImageFilter.GaussianBlur(radius=radius))
    return np.asarray(img, dtype=np.float32) / 255.0


def find_row_bands(rgb: np.ndarray) -> list[tuple[int, int]]:
    """Detect horizontal divider lines or darkest gap bands to split image into 3 rows."""
    h, w, _ = rgb.shape
    row_max = rgb.max(axis=2)
    sep_frac = (row_max > 15).mean(axis=1)
    sep_rows = np.where(sep_frac > 0.85)[0]

    # Cluster detected separator rows into contiguous bands
    clusters: list[tuple[int, int]] = []
    if sep_rows.size > 0:
        s = int(sep_rows[0])
        p = int(sep_rows[0])
        for y in sep_rows[1:]:
            yi = int(y)
            if yi <= p + 4:
                p = yi
            else:
                clusters.append((s, p))
                s = p = yi
        clusters.append((s, p))

    # Keep only thin horizontal divider lines near h/3 or 2*h/3 (exclude wide character silhouettes)
    clusters = [
        (s, e)
        for (s, e) in clusters
        if (e - s + 1) <= 8
        and (abs((s + e) * 0.5 - h / 3.0) <= 80 or abs((s + e) * 0.5 - 2.0 * h / 3.0) <= 80)
    ]

    if len(clusters) == 2:
        margin = 3
        b0 = (0, max(0, clusters[0][0] - margin))
        b1 = (min(h, clusters[0][1] + margin + 1), max(0, clusters[1][0] - margin))
        b2 = (min(h, clusters[1][1] + margin + 1), h)
        return [b0, b1, b2]

    # Fallback: no separator lines — pick midpoint of darkest horizontal gaps near h/3 and 2h/3
    fg_per_row = (row_max > 25).sum(axis=1)
    cuts: list[int] = []
    for search_lo, search_hi in ((460, 540), (960, 1050)):
        lo = max(0, search_lo)
        hi = min(h, search_hi)
        sub = fg_per_row[lo:hi]
        min_v = int(sub.min())
        best_rows = np.where(sub <= min_v + 2)[0]
        # Take longest contiguous run of near-zero rows
        runs: list[tuple[int, int]] = []
        rs = rp = int(best_rows[0])
        for r in best_rows[1:]:
            ri = int(r)
            if ri == rp + 1:
                rp = ri
            else:
                runs.append((rs, rp))
                rs = rp = ri
        runs.append((rs, rp))
        longest = max(runs, key=lambda t: t[1] - t[0])
        cuts.append(lo + (longest[0] + longest[1]) // 2)

    return [(0, cuts[0]), (cuts[0], cuts[1]), (cuts[1], h)]


def remove_gemini_watermark(band_rgb: np.ndarray, row_name: str) -> tuple[np.ndarray, bool]:
    """Erase bottom-right Gemini star watermark and restore occluded pixels using aligned Frame 0."""
    bh, bw, _ = band_rgb.shape
    roi_size = min(200, bh, bw)
    y0, x0 = bh - roi_size, bw - roi_size
    sub = band_rgb[y0:bh, x0:bw].astype(np.int16)

    mx = sub.max(axis=2)
    mn = sub.min(axis=2)
    sat = mx - mn
    neutral_bright = (mx > 110) & (sat < 24)
    if int(neutral_bright.sum()) <= 400:
        return band_rgb, False

    # Keep only the largest neutral-bright cluster in bottom-right corner (the 4-point star)
    labeled = np.zeros((roi_size, roi_size), dtype=np.int32)
    cur = 0
    best_label = 0
    best_count = 0
    for yy in range(roi_size):
        for xx in range(roi_size):
            if neutral_bright[yy, xx] and labeled[yy, xx] == 0:
                cur += 1
                q = deque([(yy, xx)])
                labeled[yy, xx] = cur
                cnt = 0
                while q:
                    cy, cx = q.popleft()
                    cnt += 1
                    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < roi_size and 0 <= nx < roi_size and neutral_bright[ny, nx] and labeled[ny, nx] == 0:
                            labeled[ny, nx] = cur
                            q.append((ny, nx))
                if cnt > best_count:
                    best_count = cnt
                    best_label = cur

    if best_label == 0 or best_count < 300:
        return band_rgb, False

    star_core = labeled == best_label
    ys_s, xs_s = np.where(star_core)
    sy0 = max(0, int(ys_s.min()) - 10)
    sy1 = min(roi_size, int(ys_s.max()) + 11)
    sx0 = max(0, int(xs_s.min()) - 10)
    sx1 = min(roi_size, int(xs_s.max()) + 11)

    dilated = dilate_bool(star_core, 6)
    # Clamp strictly to star local bbox + 10px
    clamped = np.zeros_like(star_core)
    clamped[sy0:sy1, sx0:sx1] = dilated[sy0:sy1, sx0:sx1]

    # Align Frame 0 onto Frame 7 using upper body (above watermark region)
    f0_w = min(360, bw // 7)
    f7_x0 = bw - f0_w
    upper_h = max(60, bh - 190)

    f0_up = band_rgb[:upper_h, :f0_w]
    f7_up = band_rgb[:upper_h, f7_x0:bw]
    m0 = f0_up.max(axis=2) > 25
    m7 = f7_up.max(axis=2) > 25

    out = band_rgb.copy()
    patch_roi = np.zeros((roi_size, roi_size, 3), dtype=np.float32)
    used_clone = False

    if m0.sum() > 500 and m7.sum() > 500:
        y0s, x0s = np.where(m0)
        y7s, x7s = np.where(m7)
        dx_init = int(round(np.median(x7s) - np.median(x0s))) + f7_x0
        dy_init = int(round(np.median(y7s) - np.median(y0s)))

        # Refine shift ±12px for best upper-body RGB agreement
        best_mae = 1e9
        best_dx, best_dy = dx_init, dy_init
        # Use 2x downsampled upper-body for fast refinement
        for ddy in range(-10, 11, 2):
            for ddx in range(-10, 11, 2):
                sx_shift = dx_init + ddx
                sy_shift = dy_init + ddy
                # Overlap between Frame 0 [0..f0_w] shifted by sx_shift and Frame 7 [f7_x0..bw]
                dst_x0 = max(f7_x0, sx_shift)
                dst_x1 = min(bw, sx_shift + f0_w)
                dst_y0 = max(0, sy_shift)
                dst_y1 = min(upper_h, sy_shift + upper_h)
                if dst_x1 - dst_x0 < 80 or dst_y1 - dst_y0 < 80:
                    continue
                src_x0 = dst_x0 - sx_shift
                src_x1 = dst_x1 - sx_shift
                src_y0 = dst_y0 - sy_shift
                src_y1 = dst_y1 - sy_shift
                a_blk = band_rgb[dst_y0:dst_y1:2, dst_x0:dst_x1:2].astype(np.float32)
                b_blk = band_rgb[src_y0:src_y1:2, src_x0:src_x1:2].astype(np.float32)
                mae = float(np.mean(np.abs(a_blk - b_blk)))
                if mae < best_mae:
                    best_mae = mae
                    best_dx, best_dy = sx_shift, sy_shift

        # Fine 1px polish around best_dx, best_dy
        for ddy in (-1, 0, 1):
            for ddx in (-1, 0, 1):
                sx_shift = best_dx + ddx
                sy_shift = best_dy + ddy
                dst_x0 = max(f7_x0, sx_shift)
                dst_x1 = min(bw, sx_shift + f0_w)
                dst_y0 = max(0, sy_shift)
                dst_y1 = min(upper_h, sy_shift + upper_h)
                if dst_x1 - dst_x0 < 80 or dst_y1 - dst_y0 < 80:
                    continue
                src_x0 = dst_x0 - sx_shift
                src_x1 = dst_x1 - sx_shift
                src_y0 = dst_y0 - sy_shift
                src_y1 = dst_y1 - sy_shift
                a_blk = band_rgb[dst_y0:dst_y1:2, dst_x0:dst_x1:2].astype(np.float32)
                b_blk = band_rgb[src_y0:src_y1:2, src_x0:src_x1:2].astype(np.float32)
                mae = float(np.mean(np.abs(a_blk - b_blk)))
                if mae < best_mae:
                    best_mae = mae
                    best_dx, best_dy = sx_shift, sy_shift

        if best_mae < 28.0:
            used_clone = True
            for ry in range(roi_size):
                abs_y = y0 + ry
                sy = abs_y - best_dy
                if 0 <= sy < bh:
                    dst_rx0 = max(0, best_dx - x0)
                    dst_rx1 = min(roi_size, best_dx + f0_w - x0)
                    if dst_rx1 > dst_rx0:
                        src_x_start = (x0 + dst_rx0) - best_dx
                        src_x_end = (x0 + dst_rx1) - best_dx
                        patch_roi[ry, dst_rx0:dst_rx1] = band_rgb[sy, src_x_start:src_x_end].astype(np.float32)

        print(f"  [WM] {row_name}: detected star ({best_count}px at abs x={x0+int(xs_s.min())}..{x0+int(xs_s.max())}), align shift=({best_dx},{best_dy}), upper MAE={best_mae:.2f}, clone={used_clone}")
    else:
        print(f"  [WM] {row_name}: detected star ({best_count}px), insufficient upper-body overlap -> fill black")

    # Apply feathered blend inside clamped star mask
    inner = clamped.astype(np.float32)
    alpha_blend = np.maximum(inner * 0.0, blur_mask_float(inner, 1.3))
    # Ensure core of star is 100% replaced
    alpha_blend[dilate_bool(star_core, 2)] = 1.0
    alpha_blend[~clamped] = 0.0

    orig_roi = out[y0:bh, x0:bw].astype(np.float32)
    blended = orig_roi * (1.0 - alpha_blend[:, :, None]) + patch_roi * alpha_blend[:, :, None]
    out[y0:bh, x0:bw] = np.clip(np.round(blended), 0, 255).astype(np.uint8)
    return out, True


def label_connected_components_2d(mask: np.ndarray) -> tuple[np.ndarray, list[dict]]:
    """4-connected BFS labeling returning label map and component metadata."""
    h, w = mask.shape
    labels = np.zeros((h, w), dtype=np.int32)
    comps: list[dict] = []
    cur = 0
    for y in range(h):
        row = mask[y]
        lrow = labels[y]
        for x in range(w):
            if row[x] and lrow[x] == 0:
                cur += 1
                q = deque([(y, x)])
                labels[y, x] = cur
                x0 = x1 = x
                y0 = y1 = y
                sum_x = 0
                cnt = 0
                while q:
                    cy, cx = q.popleft()
                    cnt += 1
                    sum_x += cx
                    if cx < x0:
                        x0 = cx
                    elif cx > x1:
                        x1 = cx
                    if cy < y0:
                        y0 = cy
                    elif cy > y1:
                        y1 = cy
                    if cy > 0 and mask[cy - 1, cx] and labels[cy - 1, cx] == 0:
                        labels[cy - 1, cx] = cur
                        q.append((cy - 1, cx))
                    if cy + 1 < h and mask[cy + 1, cx] and labels[cy + 1, cx] == 0:
                        labels[cy + 1, cx] = cur
                        q.append((cy + 1, cx))
                    if cx > 0 and mask[cy, cx - 1] and labels[cy, cx - 1] == 0:
                        labels[cy, cx - 1] = cur
                        q.append((cy, cx - 1))
                    if cx + 1 < w and mask[cy, cx + 1] and labels[cy, cx + 1] == 0:
                        labels[cy, cx + 1] = cur
                        q.append((cy, cx + 1))
                comps.append({
                    "id": cur,
                    "area": cnt,
                    "x0": x0,
                    "x1": x1,
                    "y0": y0,
                    "y1": y1,
                    "cx": sum_x / cnt,
                })
    return labels, comps


def split_wide_component(labels_ds: np.ndarray, comp: dict, rgb_ds: np.ndarray, next_id: int, row_name: str = "") -> tuple[list[dict], int]:
    """Split a merged group of k adjacent poses along grid-aligned minimum-foreground vertical seams."""
    cid = comp["id"]
    x0, x1 = comp["x0"], comp["x1"]
    width_full = (x1 - x0) * 2
    k = max(2, int(round(width_full / 336.0)))
    comp_mask = labels_ds == cid
    grid_step = labels_ds.shape[1] / float(FRAMES)

    # Pick interior grid boundaries falling cleanly inside [x0 + 60, x1 - 60] (at 2x downscale)
    grid_targets = [
        int(round(m * grid_step))
        for m in range(1, FRAMES)
        if x0 + 60 <= m * grid_step <= x1 - 60
    ]
    if len(grid_targets) != k - 1:
        grid_targets = [int(round(x0 + j * (x1 - x0) / k)) for j in range(1, k)]

    seams: list[int] = []
    for target in grid_targets:
        win_lo = max(x0 + 20, target - 24)
        win_hi = min(x1 - 20, target + 24)
        best_score = 1e9
        best_x = target
        for x in range(win_lo, win_hi + 1):
            col_mask = comp_mask[:, x]
            fg_cnt = float(col_mask.sum())
            left_px = rgb_ds[:, max(x0, x - 3):x]
            right_px = rgb_ds[:, x:min(x1, x + 3)]
            lm = comp_mask[:, max(x0, x - 3):x]
            rm = comp_mask[:, x:min(x1, x + 3)]
            crimson_on_left = float(((left_px[:, :, 0] > 70) & (left_px[:, :, 1] < 60) & lm).sum())
            gold_on_right = float(((right_px[:, :, 0] > 150) & (right_px[:, :, 1] > 100) & rm).sum())
            score = fg_cnt + 0.15 * (crimson_on_left + gold_on_right)
            if score < best_score:
                best_score = score
                best_x = x
        seams.append(best_x)

    seams.sort()
    boundaries = [x0] + seams + [x1 + 1]
    part_ids: list[int] = []
    cur_next = next_id
    for p_idx in range(len(boundaries) - 1):
        bx0, bx1 = boundaries[p_idx], boundaries[p_idx + 1]
        part_id = cid if p_idx == 0 else cur_next
        if p_idx > 0:
            cur_next += 1
            part_region = comp_mask.copy()
            part_region[:, :bx0] = False
            part_region[:, bx1:] = False
            labels_ds[part_region] = part_id
        part_ids.append(part_id)

    # Special exact seam fix for knight row (Frames 3, 4, 5 overlap in X: crimson cape sticks over sword/slash)
    if row_name == "knight" and len(part_ids) == 3 and x0 * 2 < 1050 and x1 * 2 > 1900:
        # Reset all 3 back to cid first, then apply clean y-aware color-safe boundaries
        labels_ds[comp_mask] = cid
        yy, xx = np.indices(labels_ds.shape)
        # F3 -> F4: x = 1346 full-res (673 at 2x) keeps gold slash left, crimson cape right
        seam_34 = 673
        # F4 -> F5: crimson cape sticks left above sword (y < 365 full-res -> 182 at 2x)
        seam_45 = np.where(yy < 182, 839, 863)
        f4_mask = comp_mask & (xx >= seam_34) & (xx < seam_45)
        f5_mask = comp_mask & (xx >= seam_45)
        labels_ds[f4_mask] = part_ids[1]
        labels_ds[f5_mask] = part_ids[2]
        print("  [SPLIT] Applied knight y-aware cape/slash seam (F3|F4 at x=1346, F4|F5 at x=1678/1726)")

    sub_parts: list[dict] = []
    for part_id in part_ids:
        ys, xs = np.where(labels_ds == part_id)
        if xs.size == 0:
            continue
        sub_parts.append({
            "id": part_id,
            "area": int(xs.size),
            "x0": int(xs.min()),
            "x1": int(xs.max()),
            "y0": int(ys.min()),
            "y1": int(ys.max()),
            "cx": float(xs.mean()),
        })
    print(
        f"  [SPLIT] Wide component full-res w={width_full}px ({len(sub_parts)} poses) "
        f"split at full-res x={[s*2 for s in seams]} -> widths {[(p['x1']-p['x0'])*2 for p in sub_parts]}"
    )
    return sub_parts, cur_next


def extract_8_frames(band_rgb: np.ndarray, row_name: str) -> list[np.ndarray]:
    """Extract 8 cleanly separated frames from a row using 2D connected components + halo ownership."""
    bh, bw, _ = band_rgb.shape
    rgb_ds = band_rgb[::2, ::2]
    fg_ds = rgb_ds.max(axis=2) > 22

    labels_ds, comps = label_connected_components_2d(fg_ds)
    main_comps = [c for c in comps if c["area"] >= 2000]
    next_id = max((c["id"] for c in comps), default=0) + 1

    # Pass row_name into split_wide_component
    split_comps: list[dict] = []
    for c in main_comps:
        if (c["x1"] - c["x0"]) * 2 > 520:
            parts, next_id = split_wide_component(labels_ds, c, rgb_ds, next_id, row_name=row_name)
            split_comps.extend(parts)
        else:
            split_comps.append(c)

    split_comps.sort(key=lambda c: c["cx"])
    if len(split_comps) != FRAMES:
        raise RuntimeError(
            f"[{row_name}] Expected {FRAMES} main pose components, found {len(split_comps)}: "
            + str([(c["area"], c["x0"] * 2, c["x1"] * 2) for c in split_comps])
        )

    # Map each main component (including newly split IDs) to frame index 1..8
    pose_map = np.zeros_like(labels_ds, dtype=np.uint8)
    main_centers = np.array([c["cx"] for c in split_comps], dtype=np.float32)
    main_ids = {c["id"]: idx + 1 for idx, c in enumerate(split_comps)}

    for cid, frame_no in main_ids.items():
        pose_map[labels_ds == cid] = frame_no

    for c in comps:
        if c["id"] in main_ids:
            continue
        if c["area"] >= 4:
            cw = c["x1"] - c["x0"] + 1
            ch = c["y1"] - c["y0"] + 1
            # Horizontal flying projectile in upper half (e.g. Archer F5 golden arrow):
            # attach to the shooter pose on its left whose body bbox overlaps or sits closest to arrow tail
            if cw / max(1, ch) > 2.2 and c["y1"] < (bh // 2) * 0.50:
                best_idx = None
                best_dist = 1e9
                for idx_m, mc in enumerate(split_comps):
                    if mc["cx"] < c["cx"]:
                        gap = abs(c["x0"] - mc["x1"])
                        if mc["x0"] <= c["x0"] <= mc["x1"]:
                            gap = 0
                        if gap < best_dist:
                            best_dist = gap
                            best_idx = idx_m + 1
                if best_idx is not None:
                    pose_map[labels_ds == c["id"]] = best_idx
                    continue
            # Assign detached particles/tips to nearest main pose by X center
            nearest_idx = int(np.argmin(np.abs(main_centers - c["cx"]))) + 1
            pose_map[labels_ds == c["id"]] = nearest_idx

    # Upsample pose label map to full resolution using nearest neighbor
    full_labels = np.array(
        Image.fromarray(pose_map, mode="L").resize((bw, bh), resample=Image.Resampling.NEAREST),
        dtype=np.uint8,
    )

    # Also ensure every active full-res pixel (fg > 12) within 12px belongs to closest label
    owner = full_labels.copy()
    for _ in range(12):
        unowned = owner == 0
        if not np.any(unowned):
            break
        # Propagate 4-neighbors from owned labels into unowned space
        candidate = np.zeros_like(owner)
        # Check shifts: down, up, right, left
        up = np.zeros_like(owner)
        up[1:, :] = owner[:-1, :]
        dn = np.zeros_like(owner)
        dn[:-1, :] = owner[1:, :]
        lt = np.zeros_like(owner)
        lt[:, 1:] = owner[:, :-1]
        rt = np.zeros_like(owner)
        rt[:, :-1] = owner[:, 1:]

        # Fill unowned pixels with first nonzero neighbor
        for nbr in (lt, rt, up, dn):
            fill_here = unowned & (candidate == 0) & (nbr > 0)
            candidate[fill_here] = nbr[fill_here]
        newly = candidate > 0
        if not np.any(newly):
            break
        owner[newly] = candidate[newly]

    # Slice tight bounding box per frame + 16px margin to speed up flood-fill
    frames: list[np.ndarray] = []
    for i in range(1, FRAMES + 1):
        core_mask = full_labels == i
        ys, xs = np.where(core_mask)
        pad = 24
        fx0 = max(0, int(xs.min()) - pad)
        fx1 = min(bw, int(xs.max()) + pad + 1)
        fy0 = max(0, int(ys.min()) - pad)
        fy1 = min(bh, int(ys.max()) + pad + 1)

        crop_rgb = band_rgb[fy0:fy1, fx0:fx1].copy()
        crop_owner = owner[fy0:fy1, fx0:fx1]
        # Zero pixels owned by other frames so adjacent beams/capes never bleed in
        other_mask = (crop_owner != i)
        crop_rgb[other_mask] = 0
        frames.append(crop_rgb)

    return frames


def flood_fill_remove_black(frame_rgb: np.ndarray) -> np.ndarray:
    """Exterior flood-fill black bg removal + safe pure-black interior pocket removal + glow unmixing."""
    # Pad 2px pure black on all 4 sides
    padded = np.pad(frame_rgb, ((2, 2), (2, 2), (0, 0)), mode="constant", constant_values=0)
    h, w, _ = padded.shape

    rgb_i = padded.astype(np.int16)
    v = rgb_i.max(axis=2)
    c = v - rgb_i.min(axis=2)

    bg_cand = (v <= 15) | ((v <= 22) & (c <= 10))
    bg_mask = np.zeros((h, w), dtype=bool)

    # Exterior 4-connected BFS starting from (0, 0)
    if bg_cand[0, 0]:
        q = deque([(0, 0)])
        bg_mask[0, 0] = True
        while q:
            cy, cx = q.popleft()
            if cy > 0 and bg_cand[cy - 1, cx] and not bg_mask[cy - 1, cx]:
                bg_mask[cy - 1, cx] = True
                q.append((cy - 1, cx))
            if cy + 1 < h and bg_cand[cy + 1, cx] and not bg_mask[cy + 1, cx]:
                bg_mask[cy + 1, cx] = True
                q.append((cy + 1, cx))
            if cx > 0 and bg_cand[cy, cx - 1] and not bg_mask[cy, cx - 1]:
                bg_mask[cy, cx - 1] = True
                q.append((cy, cx - 1))
            if cx + 1 < w and bg_cand[cy, cx + 1] and not bg_mask[cy, cx + 1]:
                bg_mask[cy, cx + 1] = True
                q.append((cy, cx + 1))

    # Enclosed interior pure-black pockets (e.g., bow loop, staff-arm gap)
    # Strict safety: every pixel must satisfy (V <= 11) & (C <= 5) AND area >= 120px
    # Also allow slightly larger dark-warm enclosed voids inside bright glow bursts (area >= 220, V<=16, C<=10)
    interior_cand = (~bg_mask) & (((v <= 11) & (c <= 5)) | ((v <= 16) & (c <= 10)))
    visited = np.zeros((h, w), dtype=bool)
    ys_c, xs_c = np.where(interior_cand)
    for y_start, x_start in zip(ys_c.tolist(), xs_c.tolist()):
        if visited[y_start, x_start]:
            continue
        q = deque([(y_start, x_start)])
        visited[y_start, x_start] = True
        comp_pts = [(y_start, x_start)]
        all_ultra_pure = bool(v[y_start, x_start] <= 11 and c[y_start, x_start] <= 5)
        while q:
            cy, cx = q.popleft()
            if cy > 0 and interior_cand[cy - 1, cx] and not visited[cy - 1, cx]:
                visited[cy - 1, cx] = True
                q.append((cy - 1, cx))
                comp_pts.append((cy - 1, cx))
                if not (v[cy - 1, cx] <= 11 and c[cy - 1, cx] <= 5):
                    all_ultra_pure = False
            if cy + 1 < h and interior_cand[cy + 1, cx] and not visited[cy + 1, cx]:
                visited[cy + 1, cx] = True
                q.append((cy + 1, cx))
                comp_pts.append((cy + 1, cx))
                if not (v[cy + 1, cx] <= 11 and c[cy + 1, cx] <= 5):
                    all_ultra_pure = False
            if cx > 0 and interior_cand[cy, cx - 1] and not visited[cy, cx - 1]:
                visited[cy, cx - 1] = True
                q.append((cy, cx - 1))
                comp_pts.append((cy, cx - 1))
                if not (v[cy, cx - 1] <= 11 and c[cy, cx - 1] <= 5):
                    all_ultra_pure = False
            if cx + 1 < w and interior_cand[cy, cx + 1] and not visited[cy, cx + 1]:
                visited[cy, cx + 1] = True
                q.append((cy, cx + 1))
                comp_pts.append((cy, cx + 1))
                if not (v[cy, cx + 1] <= 11 and c[cy, cx + 1] <= 5):
                    all_ultra_pure = False
        if (all_ultra_pure and len(comp_pts) >= 120) or len(comp_pts) >= 220:
            for py, px in comp_pts:
                bg_mask[py, px] = True

    # Distance bands outside bg_mask
    near_2 = dilate_bool(bg_mask, 2) & (~bg_mask)
    near_10 = dilate_bool(bg_mask, 10) & (~bg_mask)
    near_18 = dilate_bool(bg_mask, 18) & (~bg_mask)

    rgb_f = padded.astype(np.float32)
    v_f = v.astype(np.float32)
    alpha = np.ones((h, w), dtype=np.float32)

    # Background -> transparent
    alpha[bg_mask] = 0.0

    # Soft luminous glow zone (cyan magic, golden slash/arrow glow, purple/green shaman fire)
    glow_zone = (near_10 & (v_f < 88.0) & (c >= 14)) | (near_18 & (v_f < 72.0) & (c >= 18))
    if np.any(glow_zone):
        g_a = np.clip((v_f - 10.0) / 68.0, 0.0, 1.0)
        alpha[glow_zone] = np.minimum(alpha[glow_zone], g_a[glow_zone])
        denom = np.maximum(g_a[glow_zone], 0.18)[:, None]
        rgb_f[glow_zone] = np.clip(rgb_f[glow_zone] / denom, 0.0, 255.0)

    # Anti-aliased silhouette edge despill
    edge_zone = near_2 & (v_f < 45.0) & (~glow_zone)
    if np.any(edge_zone):
        e_a = np.clip((v_f - 12.0) / 28.0, 0.0, 1.0)
        alpha[edge_zone] = np.minimum(alpha[edge_zone], e_a[edge_zone])
        denom = np.maximum(e_a[edge_zone], 0.45)[:, None]
        rgb_f[edge_zone] = np.clip(rgb_f[edge_zone] / denom, 0.0, 255.0)

    # Remove padding & zero RGB on fully transparent pixels
    alpha = alpha[2:-2, 2:-2]
    rgb_f = rgb_f[2:-2, 2:-2]
    a_u8 = np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8)
    rgb_u8 = np.clip(np.round(rgb_f), 0, 255).astype(np.uint8)
    dead = a_u8 <= 2
    a_u8[dead] = 0
    rgb_u8[dead] = 0
    return np.dstack([rgb_u8, a_u8])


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
    final_u8 = np.clip(np.round(np.concatenate([orgb, oa], axis=-1) * 255.0), 0, 255).astype(np.uint8)
    final_u8[final_u8[:, :, 3] == 0] = 0
    return Image.fromarray(final_u8, mode="RGBA")


def align_and_pack(frames_rgba: list[np.ndarray], row_name: str) -> tuple[Image.Image, dict]:
    """Align all 8 frames to a common baseline and planted-foot center in 384x384 cells."""
    metrics = []
    for idx, fr in enumerate(frames_rgba):
        a = fr[:, :, 3]
        ys_s, xs_s = np.where(a >= 180)
        ys_v, xs_v = np.where(a > 12)
        if ys_s.size == 0:
            ys_s, xs_s = ys_v, xs_v
        foot_y = int(np.percentile(ys_s, 99.5))
        top_s = int(ys_s.min())
        body_h = max(1, foot_y - top_s)
        lower_mask = ys_s >= (foot_y - 0.30 * body_h)
        body_cx = int(np.median(xs_s[lower_mask])) if np.any(lower_mask) else int(np.median(xs_s))
        x0, x1 = int(xs_v.min()), int(xs_v.max()) + 1
        y0, y1 = int(ys_v.min()), int(ys_v.max()) + 1
        metrics.append({
            "idx": idx,
            "foot_y": foot_y,
            "body_h": body_h,
            "body_cx": body_cx,
            "x0": x0,
            "x1": x1,
            "y0": y0,
            "y1": y1,
        })

    max_left = max(m["body_cx"] - m["x0"] for m in metrics)
    max_right = max(m["x1"] - m["body_cx"] for m in metrics)
    max_above = max(m["foot_y"] - m["y0"] for m in metrics)
    max_below = max(0, max(m["y1"] - m["foot_y"] for m in metrics))

    usable_w = CELL - 16
    usable_top = BASELINE_Y - 10
    usable_bot = CELL - BASELINE_Y - 4
    scale = min(
        usable_w / max(1, max_left + max_right),
        usable_top / max(1, max_above),
        usable_bot / max(1, max_below) if max_below > 0 else 10.0,
    )

    if max_left * scale <= (CELL / 2 - 8) and max_right * scale <= (CELL / 2 - 8):
        anchor_x_px = CELL // 2
    else:
        anchor_x_px = int(round(8 + max_left * scale + (usable_w - (max_left + max_right) * scale) * 0.5))

    anchor_x = round(anchor_x_px / float(CELL), 3)
    sheet = Image.new("RGBA", (CELL * FRAMES, CELL), (0, 0, 0, 0))

    f0_scaled_h = 0.0
    for m, fr in zip(metrics, frames_rgba):
        crop = fr[m["y0"]:m["y1"], m["x0"]:m["x1"]]
        ch, cw = crop.shape[:2]
        tw = max(1, int(round(cw * scale)))
        th = max(1, int(round(ch * scale)))
        resized = resize_premultiplied_rgba(crop, tw, th)

        # Place crop so original (body_cx, foot_y) lands strictly at (anchor_x_px, BASELINE_Y)
        rel_cx = (m["body_cx"] - m["x0"]) * scale
        rel_fy = (m["foot_y"] - m["y0"]) * scale
        dst_x = int(round(anchor_x_px - rel_cx))
        dst_y = int(round(BASELINE_Y - rel_fy))

        # Clamp safely inside cell bounds
        dst_x = max(0, min(CELL - tw, dst_x))
        dst_y = max(0, min(CELL - th, dst_y))

        sheet.paste(resized, (m["idx"] * CELL + dst_x, dst_y), resized)
        if m["idx"] == 0:
            f0_scaled_h = m["body_h"] * scale

    info = {
        "row": row_name,
        "scale": round(scale, 4),
        "anchorX": anchor_x,
        "anchorXPx": anchor_x_px,
        "anchorY": ANCHOR_Y,
        "baselineY": BASELINE_Y,
        "f0HeightFrac": round(f0_scaled_h / CELL, 4),
        "frameBodyHeights": [m["body_h"] for m in metrics],
    }
    return sheet, info


def measure_idle_height_frac(idle_path: str) -> float:
    im = Image.open(idle_path).convert("RGBA")
    arr = np.asarray(im)
    ys, _ = np.where(arr[:, :, 3] > 20)
    return float(ys.max() - ys.min()) / float(arr.shape[0])


def make_checkerboard(w: int, h: int, sq: int = 16) -> Image.Image:
    yy, xx = np.indices((h, w))
    grid = (((yy // sq) + (xx // sq)) % 2).astype(np.uint8)
    c1 = np.array([78, 82, 90, 255], dtype=np.uint8)
    c2 = np.array([112, 116, 126, 255], dtype=np.uint8)
    arr = np.where(grid[:, :, None] == 0, c1, c2)
    return Image.fromarray(arr, mode="RGBA")


def build_qa_contact_sheet(results: list[dict], qa_path: Path) -> None:
    thumb_cell = 200
    scale = thumb_cell / float(CELL)
    sheet_w = thumb_cell * FRAMES
    header_h = 26
    row_h = thumb_cell + header_h
    zoom_h = 260
    total_h = row_h * len(results) + zoom_h + 24

    canvas = make_checkerboard(sheet_w, total_h, sq=16)
    draw = ImageDraw.Draw(canvas)

    sheet_map = {}
    for idx, res in enumerate(results):
        y0 = idx * row_h
        draw.rectangle([0, y0, sheet_w, y0 + header_h], fill=(28, 24, 34, 255))
        draw.text(
            (8, y0 + 6),
            f"{res['name']} | 3072x384 | anchorX={res['anchorX']} ({res['anchorXPx']}px) | hitFrame={res['hitFrame']} | recRenderH={res['recommendedRenderHeight']}",
            fill=(255, 224, 130, 255),
        )
        sheet_img: Image.Image = res["sheet"]
        sheet_map[res["name"]] = sheet_img
        thumb = sheet_img.resize((sheet_w, thumb_cell), resample=Image.Resampling.LANCZOS)
        canvas.alpha_composite(thumb, (0, y0 + header_h))

        # Red horizontal foot baseline & cyan anchorX line
        by = y0 + header_h + int(round(res["baselineY"] * scale))
        draw.line([(0, by), (sheet_w, by)], fill=(255, 60, 60, 220), width=1)
        ax_off = int(round(res["anchorXPx"] * scale))
        for f in range(FRAMES):
            fx = f * thumb_cell
            draw.line([(fx, y0 + header_h), (fx, y0 + row_h)], fill=(200, 200, 200, 90), width=1)
            draw.line([(fx + ax_off, y0 + header_h), (fx + ax_off, y0 + row_h)], fill=(60, 235, 255, 160), width=1)

    # Bottom row: zoomed 1:1-ish crops of tricky frames
    zy0 = row_h * len(results)
    draw.rectangle([0, zy0, sheet_w, zy0 + 24], fill=(28, 24, 34, 255))
    draw.text((8, zy0 + 5), "ZOOMED QA CROPS: mage F7 (WM), skeleton_knight F7 (WM), knight F3 & F4 (seam), archer F5 (arrow)", fill=(140, 240, 255, 255))

    crops_spec = [
        ("mage", 7, "mage F7 (WM)"),
        ("skeleton_knight", 7, "skel F7 (WM)"),
        ("knight", 3, "knight F3"),
        ("knight", 4, "knight F4"),
        ("archer", 4, "archer F4"),
        ("archer", 5, "archer F5"),
        ("archer", 6, "archer F6"),
    ]
    cw = sheet_w // len(crops_spec)
    fit_s = min(zoom_h, cw - 6)
    for k, (name, fi, label) in enumerate(crops_spec):
        sh = sheet_map[name]
        cell = sh.crop((fi * CELL, 0, (fi + 1) * CELL, CELL))
        fit = cell.resize((fit_s, fit_s), resample=Image.Resampling.LANCZOS)
        dx = k * cw + (cw - fit_s) // 2
        dy = zy0 + 24 + (zoom_h - fit_s) // 2
        canvas.alpha_composite(fit, (dx, dy))
        draw.text((k * cw + 6, zy0 + 28), label, fill=(255, 240, 120, 255))

    qa_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.convert("RGB").save(qa_path, format="PNG")
    print(f"[QA  ] Saved contact sheet: {qa_path}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--qa-out",
        type=str,
        default=r"C:\Users\admin\.gemini\antigravity\brain\b6916c87-a188-48e4-b4f4-0666c8b16a7a\scratch\attack_sheets_qa.png",
    )
    args = parser.parse_args()

    results = []
    manifest_summary = {}

    for job in JOBS:
        raw_path = Path(job["raw"])
        print(f"\n[LOAD] {raw_path}")
        raw_rgb = np.asarray(Image.open(raw_path).convert("RGB"), dtype=np.uint8)
        bands = find_row_bands(raw_rgb)
        print(f"  [ROWS] Detected 3 row bands: {bands}")

        for row_idx, ((y0, y1), (name, out_rel, idle_rel, idle_render_h, hit_frame, facing)) in enumerate(zip(bands, job["rows"])):
            print(f"\n[PROC] {name} (y={y0}..{y1})")
            band = raw_rgb[y0:y1].copy()
            if row_idx == len(bands) - 1:
                band, wm_removed = remove_gemini_watermark(band, name)
            else:
                wm_removed = False
            raw_frames = extract_8_frames(band, name)
            clean_frames = [flood_fill_remove_black(fr) for fr in raw_frames]
            sheet, info = align_and_pack(clean_frames, name)

            idle_frac = measure_idle_height_frac(idle_rel)
            rec_render_h = int(round(idle_render_h * idle_frac / max(0.05, info["f0HeightFrac"])))

            out_path = Path(out_rel)
            out_path.parent.mkdir(parents=True, exist_ok=True)
            sheet.save(out_path, format="PNG", optimize=True)
            kb = out_path.stat().st_size / 1024.0
            print(
                f"  [DONE] {out_path} ({sheet.width}x{sheet.height}, {sheet.mode}, {kb:.1f} KB) | "
                f"anchorX={info['anchorX']} ({info['anchorXPx']}px), f0H={info['f0HeightFrac']:.3f}, "
                f"idleFrac={idle_frac:.3f}, recRenderH={rec_render_h} (idle={idle_render_h}), wm={wm_removed}"
            )

            entry = {
                "src": out_rel,
                "frameWidth": CELL,
                "frameHeight": CELL,
                "frameCount": FRAMES,
                "fps": 12,
                "loop": False,
                "hitFrame": hit_frame,
                "anchorX": info["anchorX"],
                "anchorY": 0.9,
                "renderHeight": rec_render_h,
            }
            if facing == "left":
                entry["defaultFacing"] = "left"
            manifest_summary[name] = entry

            results.append({
                "name": name,
                "sheet": sheet,
                "anchorX": info["anchorX"],
                "anchorXPx": info["anchorXPx"],
                "baselineY": info["baselineY"],
                "hitFrame": hit_frame,
                "recommendedRenderHeight": rec_render_h,
            })

    if args.qa_out:
        build_qa_contact_sheet(results, Path(args.qa_out))

    print("\n=== MANIFEST SNIPPET ===")
    print(json.dumps(manifest_summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
