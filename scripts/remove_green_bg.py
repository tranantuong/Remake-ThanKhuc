"""Batch chroma-key green screen removal for sprite PNG assets.

Scans assets/characters/, assets/enemies/, and assets/wings/ recursively for *.png
(never touches assets/bg/). Performs:
  1. Idempotent border check for vivid green screen (#00FF00).
  2. Core neon-green chroma-keying tuned to preserve Archer's dark forest-green cloth
     and bright warm/cyan glows.
  3. Soft-edge alpha feathering and edge-band green spill suppression (despill).
  4. Safe bottom-right watermark corner cleanup when isolated by transparent borders.
  5. Zeroing RGB on fully transparent pixels to prevent fringe bleeding on resize.
"""

from __future__ import annotations

import os
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT_DIR = Path(__file__).resolve().parent.parent
TARGET_DIRS = [
    ROOT_DIR / "assets" / "characters",
    ROOT_DIR / "assets" / "enemies",
    ROOT_DIR / "assets" / "wings",
]


def has_green_screen_border(arr: np.ndarray) -> tuple[bool, float]:
    """Check 4px outer border (excluding bottom-right 11%x11% watermark corner)."""
    h, w, _ = arr.shape
    strip = 4
    wm_y0 = int(h * 0.89)
    wm_x0 = int(w * 0.89)

    mask_border = np.zeros((h, w), dtype=bool)
    mask_border[:strip, :] = True
    mask_border[-strip:, :] = True
    mask_border[:, :strip] = True
    mask_border[:, -strip:] = True
    # Exclude bottom-right corner where small watermark may sit
    mask_border[wm_y0:, wm_x0:] = False

    pixels = arr[mask_border]
    if pixels.size == 0:
        return False, 0.0

    r = pixels[:, 0]
    g = pixels[:, 1]
    b = pixels[:, 2]
    a = pixels[:, 3]
    excess = g - np.maximum(r, b)

    is_vivid_green = (a >= 0.8) & (g >= 0.65) & (excess >= 0.38) & (r <= 0.45) & (b <= 0.45)
    ratio = float(np.mean(is_vivid_green))
    return ratio >= 0.40, ratio


def dilate_bool_mask(mask: np.ndarray, filter_size: int = 9, passes: int = 1) -> np.ndarray:
    """Dilate a boolean 2D mask using PIL MaxFilter."""
    img = Image.fromarray((mask.astype(np.uint8)) * 255, mode="L")
    for _ in range(passes):
        img = img.filter(ImageFilter.MaxFilter(size=filter_size))
    return np.asarray(img) > 127


def process_png(path: Path) -> dict[str, object]:
    old_kb = path.stat().st_size / 1024.0
    with Image.open(path) as img:
        rgba = img.convert("RGBA")
        w, h = rgba.size
        arr = np.asarray(rgba, dtype=np.float32) / 255.0

    is_green, border_ratio = has_green_screen_border(arr)
    if not is_green:
        trans_pct = float(np.mean(arr[:, :, 3] <= 0.004) * 100.0)
        return {
            "path": path,
            "size": f"{w}x{h}",
            "status": "SKIPPED",
            "border_pct": border_ratio * 100.0,
            "trans_pct": trans_pct,
            "old_kb": old_kb,
            "new_kb": old_kb,
        }

    r = arr[:, :, 0].copy()
    g = arr[:, :, 1].copy()
    b = arr[:, :, 2].copy()
    a = arr[:, :, 3].copy()

    max_rb = np.maximum(r, b)
    excess = g - max_rb

    # Core vivid neon-green background mask (preserves olive-green skin, dark forest green cloth & bright palm magic)
    bg_core = (g >= 0.60) & (excess >= 0.40) & (r <= 0.40) & (b <= 0.40)

    # Edge band (anti-aliased silhouettes) & wider halo band (soft glows blended over #00FF00)
    dilated_edge = dilate_bool_mask(bg_core, filter_size=9, passes=2)
    edge_band = dilated_edge & (~bg_core)
    dilated_halo = dilate_bool_mask(dilated_edge, filter_size=13, passes=3)
    halo_band = dilated_halo & (~bg_core)

    new_alpha = a.copy()
    new_alpha[bg_core] = 0.0

    # Soft alpha ramp on tight silhouette edges
    soft_edge = edge_band & (g > 0.42) & (excess > 0.12)
    edge_a = np.clip((0.34 - excess) / (0.34 - 0.12), 0.0, 1.0)
    new_alpha[soft_edge] = np.minimum(new_alpha[soft_edge], edge_a[soft_edge])

    # Unmix bright green-screen-contaminated glows (sword halo, wing feather gaps, staff aura, bow glow)
    # Archer's forest-green hood/tunic stays untouched because its green stays below G=0.66 with low excess.
    glow_mask = halo_band & (g >= 0.68) & (excess >= 0.14)
    glow_a = np.clip((0.36 - excess) / (0.36 - 0.12), 0.0, 1.0)
    # Slight feathering on very bright lime glow regions (r or b high with g near 0.9)
    strong_glow = glow_mask & (g >= 0.80) & (excess >= 0.22)
    glow_a = np.where(strong_glow, glow_a * 0.65, glow_a)
    new_alpha[glow_mask] = np.minimum(new_alpha[glow_mask], glow_a[glow_mask])

    # Green spill suppression on all edge & glow pixels (restores warm gold or pure cyan glow)
    despill_mask = halo_band & (new_alpha > 0.0) & (excess > 0.03) & (g >= 0.55)
    g = np.where(despill_mask, np.minimum(g, max_rb + 0.01), g)
    # Also suppress faint green rim on darker tight edges
    dark_despill = edge_band & (new_alpha > 0.0) & (excess > 0.04)
    g = np.where(dark_despill, np.minimum(g, max_rb + 0.02), g)

    # Safe bottom-right Gemini watermark cleanup using first isolated corner box
    for x_frac, y_frac in ((0.89, 0.89), (0.90, 0.91), (0.905, 0.91)):
        wm_y0 = int(h * y_frac)
        wm_x0 = int(w * x_frac)
        top_edge_clear = bool(np.all(new_alpha[wm_y0, wm_x0:] <= 0.05))
        left_edge_clear = bool(np.all(new_alpha[wm_y0:, wm_x0] <= 0.05))
        if top_edge_clear and left_edge_clear:
            new_alpha[wm_y0:, wm_x0:] = 0.0
            break

    # Zero RGB on fully transparent pixels to prevent green fringe bleeding on Canvas resize
    fully_trans = new_alpha <= 0.004
    new_alpha[fully_trans] = 0.0
    r[fully_trans] = 0.0
    g[fully_trans] = 0.0
    b[fully_trans] = 0.0

    out = np.stack([r, g, b, new_alpha], axis=-1)
    out_u8 = np.clip(np.round(out * 255.0), 0, 255).astype(np.uint8)
    out_img = Image.fromarray(out_u8, mode="RGBA")
    out_img.save(path, format="PNG", optimize=True)

    new_kb = path.stat().st_size / 1024.0
    trans_pct = float(np.mean(fully_trans) * 100.0)

    return {
        "path": path,
        "size": f"{w}x{h}",
        "status": "PROCESSED",
        "border_pct": border_ratio * 100.0,
        "trans_pct": trans_pct,
        "old_kb": old_kb,
        "new_kb": new_kb,
    }


def main() -> None:
    png_files: list[Path] = []
    for target_dir in TARGET_DIRS:
        if not target_dir.exists():
            print(f"[INFO] Directory not found: {target_dir.relative_to(ROOT_DIR)}")
            continue
        found = sorted(p for p in target_dir.rglob("*") if p.is_file() and p.suffix.lower() == ".png")
        print(f"[SCAN] {target_dir.relative_to(ROOT_DIR).as_posix()}: {len(found)} PNG file(s)")
        png_files.extend(found)

    if not png_files:
        print("No PNG files found to process.")
        return

    print()
    print(f"{'File':<42} {'Size':<11} {'Status':<10} {'Trans%':>7} {'Size Change':>20}")
    print("-" * 96)
    for path in png_files:
        info = process_png(path)
        rel = path.relative_to(ROOT_DIR).as_posix()
        size_change = f"{info['old_kb']:.0f}KB -> {info['new_kb']:.0f}KB"
        print(
            f"{rel:<42} {info['size']:<11} {info['status']:<10} "
            f"{info['trans_pct']:>6.1f}% {size_change:>20}"
        )


if __name__ == "__main__":
    main()
