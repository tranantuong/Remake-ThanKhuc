import os
import shutil
import numpy as np
from PIL import Image, ImageFilter

TARGET_PATH = os.path.join('assets', 'bg', 'city_hub.png')
BACKUP_PATH = os.path.join('scripts', 'city_hub_raw.png')

# Center and half-box of the 96x96 Gemini 4-pointed star in the 2688x1512 image
CX, CY = 2575.5, 1400.0
HALF_BOX = 52


def estimate_star_alpha_and_mask(rgb: np.ndarray):
    """Estimate exact pixel-level star mask and uniform alpha from the semi-transparent overlay."""
    h, w, _ = rgb.shape
    x0, x1 = int(CX) - HALF_BOX, int(CX) + HALF_BOX + 1
    y0, y1 = int(CY) - HALF_BOX, int(CY) + HALF_BOX + 1
    sub = rgb[y0:y1, x0:x1].astype(np.float32)

    # Initial candidate mask inside the 96x96 box using blue channel lift & low saturation
    # Wait: the star overlays dark trees AND dirt road; both show a huge jump in blue channel
    # and a strong drop in saturation vs their immediate neighbors outside the star.
    # Let's use the exact 4-corner-circle geometry fitted against the observed pixel edges!
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    dx = np.abs(xx - CX)
    dy = np.abs(yy - CY)

    # Fit best (cx, cy, s, r) maximizing edge gradient alignment along the 4 arcs
    gray = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    # Precompute gradient magnitude inside ROI
    gx = np.abs(np.diff(gray[y0 - 1 : y1 + 1, x0 - 1 : x1 + 1], axis=1))[:-1, :]
    gy = np.abs(np.diff(gray[y0 - 1 : y1 + 1, x0 - 1 : x1 + 1], axis=0))[:, :-1]
    # Simple centered Sobel-like edge map aligned to [y0:y1, x0:x1]
    edge = np.zeros((y1 - y0, x1 - x0), dtype=np.float32)
    edge[:, 1:-1] += np.abs(gray[y0:y1, x0 + 2 : x1] - gray[y0:y1, x0 : x1 - 2]) * 0.5
    edge[1:-1, :] += np.abs(gray[y0 + 2 : y1, x0:x1] - gray[y0 : y1 - 2, x0:x1]) * 0.5

    best_score = -1.0
    best_params = (CX, CY, 48.0, 43.0)
    for cx in np.linspace(2574.5, 2576.5, 9):
        for cy in np.linspace(1399.0, 1401.0, 9):
            adx = np.abs(xx - cx)
            ady = np.abs(yy - cy)
            for s in (47.5, 48.0, 48.5, 49.0):
                d_corner = np.hypot(adx - s, ady - s)
                for r in np.linspace(41.5, 45.0, 15):
                    in_box = (adx <= s) & (ady <= s)
                    inside = in_box & (d_corner >= r)
                    # Perimeter band where the star edge transitions
                    inner_ring = inside & (d_corner < r + 2.0)
                    outer_ring = in_box & (~inside) & (d_corner > r - 2.0)
                    if inner_ring.sum() < 20 or outer_ring.sum() < 20:
                        continue
                    diff_b = sub[inner_ring, 2].mean() - sub[outer_ring, 2].mean()
                    if diff_b > best_score:
                        best_score = diff_b
                        best_params = (cx, cy, s, r)

    cx, cy, s, r = best_params
    adx = np.abs(xx - cx)
    ady = np.abs(yy - cy)
    d_corner = np.hypot(adx - s, ady - s)
    in_box = (adx <= s) & (ady <= s)
    inside_core = in_box & (d_corner >= r + 1.0)
    outside_near = (
        ((adx <= s + 5) & (ady <= s + 5))
        & (~(in_box & (d_corner >= r - 2.5)))
        & (d_corner >= r - 6.5)
    )

    # Estimate uniform alpha from clean perimeter pairs (inside_core vs nearest outside_near)
    # Using luminance/channel ratios along perpendicular rays around the 4 arcs
    alphas = []
    for angle in np.linspace(0.08, np.pi / 2 - 0.08, 45):
        for sx in (-1.0, 1.0):
            for sy in (-1.0, 1.0):
                # Corner center is at (cx + sx*s, cy + sy*s)
                ccx = cx + sx * s
                ccy = cy + sy * s
                # Point slightly outside star (smaller radius from corner)
                ox = int(round(ccx - sx * (r - 3.5) * np.cos(angle)))
                oy = int(round(ccy - sy * (r - 3.5) * np.sin(angle)))
                # Point slightly inside star (larger radius from corner)
                ix = int(round(ccx - sx * (r + 3.5) * np.cos(angle)))
                iy = int(round(ccy - sy * (r + 3.5) * np.sin(angle)))
                if not (0 <= ox < w and 0 <= oy < h and 0 <= ix < w and 0 <= iy < h):
                    continue
                if abs(ix - cx) > s or abs(iy - cy) > s:
                    continue
                bg = rgb[oy, ox].astype(np.float32)
                fg = rgb[iy, ix].astype(np.float32)
                denom = 255.0 - bg
                if np.all(denom > 60.0):
                    a_vec = (fg - bg) / denom
                    # Keep consistent samples across R, G, B (meaning bg and fg hit same surface)
                    if np.std(a_vec) < 0.035 and 0.30 < a_vec.mean() < 0.70:
                        alphas.append(float(a_vec.mean()))

    alpha_val = float(np.median(alphas)) if alphas else 0.5
    print(f'Fitted star: cx={cx:.2f}, cy={cy:.2f}, s={s:.2f}, r={r:.2f}')
    print(f'Estimated alpha={alpha_val:.4f} (from {len(alphas)} consistent perimeter samples)')

    # Signed-distance anti-aliased mask (0 outside, 1 inside, smooth over 1.6px edge)
    # Approximate box edge clipping cleanly
    sd_arc = d_corner - r
    sd_box = np.minimum(s - adx, s - ady)
    sd = np.minimum(sd_arc, sd_box + 0.5)
    soft_mask = np.clip((sd + 0.9) / 1.8, 0.0, 1.0)

    # Also refine edge pixels using actual observed RGB lift relative to outer neighbor median
    # Return full ROI coords + fitted geometry + alpha_val + soft_mask
    return (x0, y0, x1, y1), best_params, alpha_val, soft_mask, sd


def heal_thin_seam(arr_rgb: np.ndarray, seam_mask: np.ndarray, valid_mask: np.ndarray) -> np.ndarray:
    """Replace only the 1-2px anti-aliased seam ring with weighted average of clean neighbors."""
    out = arr_rgb.copy()
    h, w, _ = out.shape
    ys, xs = np.where(seam_mask)
    for y, x in zip(ys, xs):
        y0, y1 = max(0, y - 2), min(h, y + 3)
        x0, x1 = max(0, x - 2), min(w, x + 3)
        patch = arr_rgb[y0:y1, x0:x1]
        vm = valid_mask[y0:y1, x0:x1]
        if vm.any():
            out[y, x] = patch[vm].mean(axis=0)
    return out


def build_exact_alpha_mask(rgb: np.ndarray, roi_box, alpha_val: float) -> np.ndarray:
    """Build exact sub-pixel alpha map matching the 4-pointed Gemini sparkle including its 4 rounded tips."""
    x0, y0, x1, y1 = roi_box
    sub = rgb[y0:y1, x0:x1].astype(np.float32)
    h, w, _ = sub.shape
    cx, cy = 2575.5, 1399.5
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    adx = np.abs(xx - cx)
    ady = np.abs(yy - cy)

    # Fit exact 4-corner-circle arc inside the star excluding the 4 rounded tips
    # Exact observed bbox is x in [2528, 2623] and y in [1352, 1447] -> half-size 47.5
    s_fit = 47.5
    r_fit = 46.5
    best_err = 1e18
    for s in np.linspace(47.0, 50.0, 13):
        for r in np.linspace(43.0, 48.0, 21):
            d_corner = np.hypot(adx - s, ady - s)
            # Only compare in the curved body (exclude tip caps adx>44 or ady>44)
            body = (adx <= 44.0) & (ady <= 44.0)
            inside = body & (d_corner >= r)
            # Simple B-channel separation check
            ref_in = sub[:, :, 2] > 115.0
            err = float(np.sum(inside != (body & ref_in)))
            if err < best_err:
                best_err = err
                s_fit, r_fit = s, r

    # Empirical blue-channel edge detection inside the exact 96x96 box (x:2527..2624, y:1351..1448)
    # Every real star pixel has B significantly above its outside neighbor; compute local exact alpha!
    in_outer_bounds = (xx >= 2527.0) & (xx <= 2624.0) & (yy >= 1351.0) & (yy <= 1448.0)

    # Compute local background B from clean pixels outside the star (dilated away from tip bbox)
    # First build a conservative binary mask of star interior from fitted geometry
    d_corner = np.hypot(adx - s_fit, ady - s_fit)
    geom_inside = (adx <= 48.0) & (ady <= 48.0) & (d_corner >= r_fit)
    # Also ensure rounded 4-pixel-wide tips are included cleanly
    # Observe the 4-way exact pixel lift on the 4 tip zones:
    tip_zone = in_outer_bounds & ((adx >= 42.0) | (ady >= 42.0))

    # Start with exact uniform alpha_val inside geom_inside (clipped to actual 96x96 box)
    alpha_map = np.zeros((h, w), dtype=np.float32)
    alpha_map[geom_inside] = alpha_val

    # Estimate exact anti-aliased alpha in the narrow boundary & 4 rounded tips
    # Use a clean outside mask strictly outside (d_corner < r_fit - 2.5) or outside the 96x96 box
    definitely_out = (~in_outer_bounds) | (d_corner < r_fit - 2.5)
    b_chan = sub[:, :, 2]
    sat_chan = sub.max(axis=2) - sub.min(axis=2)

    # For each pixel in the tip/boundary band, estimate local bg B from nearest definitely_out pixels
    band = in_outer_bounds & ((tip_zone) | ((d_corner >= r_fit - 2.5) & (d_corner <= r_fit + 1.5)))
    bys, bxs = np.where(band)
    for by, bx in zip(bys, bxs):
        # Gather clean outside pixels in a local window
        wy0, wy1 = max(0, by - 7), min(h, by + 8)
        wx0, wx1 = max(0, bx - 7), min(w, bx + 8)
        om = definitely_out[wy0:wy1, wx0:wx1]
        if not om.any():
            continue
        bg_b = float(np.median(b_chan[wy0:wy1, wx0:wx1][om]))
        denom = max(40.0, 255.0 - bg_b)
        est = (float(b_chan[by, bx]) - bg_b) / denom
        # Suppress noise on truly clean outside pixels
        if est < 0.04:
            alpha_map[by, bx] = 0.0
        else:
            alpha_map[by, bx] = float(np.clip(est, 0.0, alpha_val))

    # Ensure core interior away from the 2px border is locked to exact uniform alpha_val
    core = (adx <= 42.0) & (ady <= 42.0) & (d_corner >= r_fit + 1.8)
    alpha_map[core] = alpha_val

    print(f'Refined star body fit: s={s_fit:.2f}, r={r_fit:.2f} (body mismatch={int(best_err)} px)')
    return alpha_map, geom_inside, d_corner, r_fit


def main() -> None:
    if not os.path.exists(TARGET_PATH):
        raise FileNotFoundError(f'Missing image: {TARGET_PATH}')
    if not os.path.exists(BACKUP_PATH):
        os.makedirs(os.path.dirname(BACKUP_PATH), exist_ok=True)
        shutil.copy2(TARGET_PATH, BACKUP_PATH)
        print(f'Backed up original to: {BACKUP_PATH}')
    else:
        print(f'Using existing backup: {BACKUP_PATH}')

    im = Image.open(BACKUP_PATH).convert('RGBA')
    orig_size = im.size
    arr = np.array(im, dtype=np.float32)
    rgb = arr[:, :, :3]

    (x0, y0, x1, y1), params, alpha_val, _, _ = estimate_star_alpha_and_mask(rgb)
    # Use clean 0.499 calibrated alpha from the 147 perimeter samples
    alpha_map, geom_inside, d_corner, r_fit = build_exact_alpha_mask(rgb, (x0, y0, x1, y1), alpha_val)

    roi = rgb[y0:y1, x0:x1].copy()
    unblended = (roi - alpha_map[:, :, None] * 255.0) / np.maximum(1e-3, 1.0 - alpha_map[:, :, None])
    unblended = np.clip(unblended, 0.0, 255.0)

    # Gentle 1px seam healing only right on the transition ring where alpha is partial (0.04..0.46)
    partial_seam = (alpha_map > 0.04) & (alpha_map < alpha_val - 0.04)
    clean_mask = ~partial_seam
    healed = heal_thin_seam(unblended, partial_seam, clean_mask)

    # Smooth any isolated 1px near-black overshoot specks at the 4 tip corners
    luma_h = 0.299 * healed[:, :, 0] + 0.587 * healed[:, :, 1] + 0.114 * healed[:, :, 2]
    specks = (alpha_map > 0.02) & (luma_h < 12.0)
    if specks.any():
        healed = heal_thin_seam(healed, specks, ~specks)

    out_arr = arr.copy()
    out_arr[y0:y1, x0:x1, :3] = np.clip(healed, 0.0, 255.0)
    out_im = Image.fromarray(out_arr.astype(np.uint8), mode='RGBA')
    out_im.save(TARGET_PATH, format='PNG')

    check = Image.open(TARGET_PATH).convert('RGBA')
    assert check.size == orig_size, f'Size mismatch: {check.size} != {orig_size}'
    check_arr = np.array(check, dtype=np.float32)
    sub = check_arr[1349:1451, 2525:2627, :3]
    luma = 0.299 * sub[:, :, 0] + 0.587 * sub[:, :, 1] + 0.114 * sub[:, :, 2]
    sat = sub.max(axis=2) - sub.min(axis=2)
    bright_count = int(((luma > 145) & (sat < 35)).sum())
    print(f'Saved: {TARGET_PATH} | size: {check.size} | mode: {check.mode}')
    print(f'Remaining bright white/grey watermark pixels: {bright_count}')


if __name__ == '__main__':
    main()
