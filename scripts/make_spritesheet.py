"""Build horizontal multi-frame sprite sheets from green-screen video (.mp4) or PNG folders.

Uses opencv-python (cv2), numpy, and Pillow (PIL):
  - Evenly extracts N frames from a video (.mp4/.mov/.webm/.avi) or image folder.
  - Removes neon green screen (#00FF00) background with edge feathering and green spill
    suppression (despill) tuned to preserve dark forest-green clothing and bright glows.
  - Computes a unified subject bounding box across all N frames so the character stays
    aligned with zero frame-to-frame jitter.
  - Scales frames proportionally with premultiplied-alpha LANCZOS resampling and packs them
    horizontally into a single transparent RGBA PNG sprite sheet.
  - Prints a ready-to-paste snippet for assets/manifest.json.

Examples:
  python scripts/make_spritesheet.py raw/archer_attack.mp4 --frames 8 --size 512 --out assets/characters/archer_attack_sheet.png
  python scripts/make_spritesheet.py raw/archer_frames/ --frames 8 --size 512 --out assets/characters/archer_attack_sheet.png
  python scripts/make_spritesheet.py raw/slash_vfx.mp4 --frames 8 --size 320 --bg black --out assets/vfx/slash_fire.png
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

try:
    import cv2  # type: ignore
except ImportError:
    cv2 = None

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}
VIDEO_EXTS = {".mp4", ".mov", ".webm", ".avi", ".mkv"}


def parse_size(size_str: str) -> tuple[int, int]:
    text = size_str.strip().lower()
    if "x" in text:
        parts = text.split("x", 1)
        w, h = int(parts[0]), int(parts[1])
    else:
        w = h = int(text)
    if w <= 0 or h <= 0:
        raise ValueError(f"Invalid frame size: {size_str}")
    return w, h


def natural_sort_key(path: Path) -> list[object]:
    parts = re.split(r"(\d+)", path.name)
    return [int(p) if p.isdigit() else p.lower() for p in parts]


def load_frames_from_video(
    video_path: Path, count: int, start_frac: float, end_frac: float
) -> list[np.ndarray]:
    if cv2 is None:
        raise RuntimeError(
            "opencv-python (cv2) is required to read video files.\n"
            "Install it with: pip install opencv-python numpy Pillow"
        )

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise RuntimeError(f"Cannot open video file: {video_path}")

    try:
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        if total <= 0:
            # Fallback for codecs that report 0 frame count
            raw_frames: list[np.ndarray] = []
            while True:
                ok, bgr = cap.read()
                if not ok:
                    break
                rgba = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGBA)
                raw_frames.append(rgba)
            if not raw_frames:
                raise RuntimeError(f"No readable frames found in video: {video_path}")
            total = len(raw_frames)
            s_idx = int(np.clip(round(start_frac * (total - 1)), 0, total - 1))
            e_idx = int(np.clip(round(end_frac * (total - 1)), s_idx, total - 1))
            indices = np.linspace(s_idx, e_idx, count).round().astype(int)
            return [raw_frames[int(i)] for i in indices]

        s_idx = int(np.clip(round(start_frac * (total - 1)), 0, total - 1))
        e_idx = int(np.clip(round(end_frac * (total - 1)), s_idx, total - 1))
        indices = np.linspace(s_idx, e_idx, count).round().astype(int)

        frames: list[np.ndarray] = []
        for idx in indices:
            cap.set(cv2.CAP_PROP_POS_FRAMES, int(idx))
            ok, bgr = cap.read()
            if not ok:
                # Re-try previous valid frame if container seeks slightly past EOF
                if frames:
                    frames.append(frames[-1].copy())
                    continue
                raise RuntimeError(f"Failed to read frame {idx} from {video_path}")
            rgba = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGBA)
            frames.append(rgba)
        return frames
    finally:
        cap.release()


def load_frames_from_folder(
    folder_path: Path, count: int, start_frac: float, end_frac: float
) -> list[np.ndarray]:
    files = sorted(
        (p for p in folder_path.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS),
        key=natural_sort_key,
    )
    if not files:
        raise RuntimeError(f"No image files found in folder: {folder_path}")

    total = len(files)
    s_idx = int(np.clip(round(start_frac * (total - 1)), 0, total - 1))
    e_idx = int(np.clip(round(end_frac * (total - 1)), s_idx, total - 1))
    indices = np.linspace(s_idx, e_idx, count).round().astype(int)

    frames: list[np.ndarray] = []
    for idx in indices:
        with Image.open(files[int(idx)]) as img:
            rgba = np.asarray(img.convert("RGBA"), dtype=np.uint8)
            frames.append(rgba)
    return frames


def has_green_screen_border(arr: np.ndarray) -> bool:
    h, w, _ = arr.shape
    strip = max(2, min(6, min(h, w) // 40))
    wm_y0 = int(h * 0.89)
    wm_x0 = int(w * 0.89)

    mask = np.zeros((h, w), dtype=bool)
    mask[:strip, :] = True
    mask[-strip:, :] = True
    mask[:, :strip] = True
    mask[:, -strip:] = True
    mask[wm_y0:, wm_x0:] = False

    pixels = arr[mask]
    if pixels.size == 0:
        return False

    r, g, b, a = pixels[:, 0], pixels[:, 1], pixels[:, 2], pixels[:, 3]
    excess = g - np.maximum(r, b)
    is_vivid_green = (a >= 0.8) & (g >= 0.58) & (excess >= 0.32) & (r <= 0.48) & (b <= 0.48)
    return float(np.mean(is_vivid_green)) >= 0.35


def dilate_mask(mask: np.ndarray, radius_px: int) -> np.ndarray:
    if radius_px <= 0:
        return mask
    if cv2 is not None:
        k = radius_px * 2 + 1
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
        return cv2.dilate(mask.astype(np.uint8), kernel, iterations=1) > 0
    img = Image.fromarray((mask.astype(np.uint8)) * 255, mode="L")
    img = img.filter(ImageFilter.MaxFilter(size=radius_px * 2 + 1))
    return np.asarray(img) > 127


def rgb_to_hsv_np(r: np.ndarray, g: np.ndarray, b: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Vectorized HSV conversion with H in [0, 360), S in [0, 1], V in [0, 1]."""
    maxc = np.maximum(np.maximum(r, g), b)
    minc = np.minimum(np.minimum(r, g), b)
    delta = maxc - minc

    h = np.zeros_like(maxc)
    nz = delta > 1e-6

    rm = nz & (maxc == r)
    gm = nz & (maxc == g)
    bm = nz & (maxc == b)
    h[rm] = 60.0 * (((g[rm] - b[rm]) / delta[rm]) % 6.0)
    h[gm] = 60.0 * (((b[gm] - r[gm]) / delta[gm]) + 2.0)
    h[bm] = 60.0 * (((r[bm] - g[bm]) / delta[bm]) + 4.0)

    s = np.where(maxc > 1e-6, delta / np.maximum(maxc, 1e-6), 0.0)
    v = maxc
    return h, s, v


def remove_green_screen(
    frame_rgba: np.ndarray,
    tolerance: float = 1.0,
    despill: float = 1.0,
) -> np.ndarray:
    """Remove #00FF00 green screen with soft feathering and green spill suppression."""
    arr = frame_rgba.astype(np.float32) / 255.0
    if not has_green_screen_border(arr):
        return frame_rgba.copy()

    r = arr[:, :, 0].copy()
    g = arr[:, :, 1].copy()
    b = arr[:, :, 2].copy()
    a = arr[:, :, 3].copy()

    max_rb = np.maximum(r, b)
    excess = g - max_rb
    hue, sat, val = rgb_to_hsv_np(r, g, b)

    # Tolerance scales the vivid-green detection slightly without eating dark forest greens
    tol = float(np.clip(tolerance, 0.5, 1.8))
    min_g = max(0.38, 0.58 - (tol - 1.0) * 0.14)
    min_excess = max(0.18, 0.36 - (tol - 1.0) * 0.14)
    max_rb_bg = min(0.62, 0.44 + (tol - 1.0) * 0.12)

    # Core chroma-key mask: vivid neon green in RGB + HSV band [80°, 160°]
    in_green_hue = (hue >= 76.0) & (hue <= 164.0) & (sat >= 0.42) & (val >= min_g)
    bg_core = in_green_hue & (g >= min_g) & (excess >= min_excess) & (r <= max_rb_bg) & (b <= max_rb_bg)

    # Edge band & wider glow halo band for anti-aliased silhouettes and luminous effects
    edge_band = dilate_mask(bg_core, 3) & (~bg_core)
    halo_band = dilate_mask(bg_core, 7) & (~bg_core)

    new_alpha = a.copy()
    new_alpha[bg_core] = 0.0

    # Soft alpha feathering on silhouette edges
    soft_lo = 0.10 / tol
    soft_hi = 0.34 / tol
    soft_edge = edge_band & (g > 0.36) & (excess > soft_lo)
    edge_a = np.clip((soft_hi - excess) / max(1e-4, soft_hi - soft_lo), 0.0, 1.0)
    new_alpha[soft_edge] = np.minimum(new_alpha[soft_edge], edge_a[soft_edge])

    # Unmix bright green-contaminated glow halos while preserving dark forest-green cloth
    glow_mask = halo_band & (g >= 0.66) & (excess >= 0.14 / tol)
    glow_a = np.clip((0.36 / tol - excess) / max(1e-4, 0.24 / tol), 0.0, 1.0)
    strong_glow = glow_mask & (g >= 0.78) & (excess >= 0.22 / tol)
    glow_a = np.where(strong_glow, glow_a * 0.65, glow_a)
    new_alpha[glow_mask] = np.minimum(new_alpha[glow_mask], glow_a[glow_mask])

    # Green spill suppression (despill) weighted by --despill
    despill_amt = float(np.clip(despill, 0.0, 1.5))
    if despill_amt > 0:
        avg_rb = (r + b) * 0.5
        # Clamp excess green toward max(r, b) and subtly balance luminance on edge/halo pixels
        spill_target = np.minimum(g, np.maximum(avg_rb, max_rb) + 0.01)
        spill_zone = halo_band & (new_alpha > 0.0) & (excess > 0.02)
        blend_w = np.clip((excess - 0.02) * 3.2 * despill_amt, 0.0, 1.0)
        g = np.where(spill_zone, g * (1.0 - blend_w) + spill_target * blend_w, g)

        # Also remove slight neon tint inside bright semi-transparent edges
        global_spill = (new_alpha > 0.0) & (new_alpha < 0.96) & (excess > 0.04)
        g = np.where(global_spill, np.minimum(g, max_rb + 0.02), g)

    # Zero RGB on fully transparent pixels to eliminate green fringe bleeding on resize
    fully_trans = new_alpha <= 0.008
    new_alpha[fully_trans] = 0.0
    r[fully_trans] = 0.0
    g[fully_trans] = 0.0
    b[fully_trans] = 0.0

    out = np.stack([r, g, b, new_alpha], axis=-1)
    return np.clip(np.round(out * 255.0), 0, 255).astype(np.uint8)


def compute_unified_bbox(
    frames_rgba: list[np.ndarray], alpha_threshold: int = 16
) -> tuple[int, int, int, int] | None:
    """Compute one union bounding box across all frames to prevent animation jitter."""
    min_x, min_y = None, None
    max_x, max_y = None, None

    for frame in frames_rgba:
        ys, xs = np.where(frame[:, :, 3] > alpha_threshold)
        if xs.size == 0 or ys.size == 0:
            continue
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        y0, y1 = int(ys.min()), int(ys.max()) + 1
        min_x = x0 if min_x is None else min(min_x, x0)
        min_y = y0 if min_y is None else min(min_y, y0)
        max_x = x1 if max_x is None else max(max_x, x1)
        max_y = y1 if max_y is None else max(max_y, y1)

    if min_x is None or min_y is None or max_x is None or max_y is None:
        return None
    return min_x, min_y, max_x, max_y


def resize_premultiplied_rgba(img_rgba: np.ndarray, target_w: int, target_h: int) -> Image.Image:
    """Resize RGBA image using premultiplied alpha to avoid dark or green halo artifacts."""
    arr = img_rgba.astype(np.float32) / 255.0
    alpha = arr[:, :, 3:4]
    rgb_pre = arr[:, :, :3] * alpha
    pre_u8 = np.clip(np.round(np.concatenate([rgb_pre, alpha], axis=-1) * 255.0), 0, 255).astype(
        np.uint8
    )

    pil_resized = Image.fromarray(pre_u8, mode="RGBA").resize(
        (target_w, target_h), resample=Image.Resampling.LANCZOS
    )
    out = np.asarray(pil_resized, dtype=np.float32) / 255.0
    out_a = out[:, :, 3:4]
    out_rgb = np.where(out_a > 1e-4, out[:, :, :3] / np.maximum(out_a, 1e-4), 0.0)
    final = np.concatenate([out_rgb, out_a], axis=-1)
    final_u8 = np.clip(np.round(final * 255.0), 0, 255).astype(np.uint8)
    final_u8[final_u8[:, :, 3] == 0] = 0
    return Image.fromarray(final_u8, mode="RGBA")


def pack_spritesheet(
    frames_rgba: list[np.ndarray],
    frame_w: int,
    frame_h: int,
    bg_mode: str = "green",
    padding: float = 0.06,
    anchor_y: float = 0.90,
) -> Image.Image:
    count = len(frames_rgba)
    if bg_mode == "black":
        # Preserve black background for additive VFX sheets ('globalCompositeOperation = lighter')
        sheet = Image.new("RGB", (frame_w * count, frame_h), (0, 0, 0))
        for i, frame in enumerate(frames_rgba):
            rgb = Image.fromarray(frame[:, :, :3], mode="RGB")
            sw, sh = rgb.size
            scale = min(frame_w / sw, frame_h / sh)
            nw = max(1, int(round(sw * scale)))
            nh = max(1, int(round(sh * scale)))
            resized = rgb.resize((nw, nh), resample=Image.Resampling.LANCZOS)
            px = i * frame_w + (frame_w - nw) // 2
            py = (frame_h - nh) // 2
            sheet.paste(resized, (px, py))
        return sheet

    sheet = Image.new("RGBA", (frame_w * count, frame_h), (0, 0, 0, 0))
    bbox = compute_unified_bbox(frames_rgba)

    if bbox is None:
        # Fallback if all frames were fully transparent
        return sheet

    x0, y0, x1, y1 = bbox
    crop_w = max(1, x1 - x0)
    crop_h = max(1, y1 - y0)

    usable_w = max(1.0, frame_w * (1.0 - 2.0 * padding))
    usable_h = max(1.0, frame_h * min(anchor_y - padding, 1.0 - 2.0 * padding))
    scale = min(usable_w / crop_w, usable_h / crop_h)
    target_w = max(1, int(round(crop_w * scale)))
    target_h = max(1, int(round(crop_h * scale)))

    dst_x_in_cell = (frame_w - target_w) // 2
    anchor_px = int(round(frame_h * anchor_y))
    dst_y_in_cell = max(0, min(frame_h - target_h, anchor_px - target_h))

    for i, frame in enumerate(frames_rgba):
        cropped = frame[y0:y1, x0:x1]
        resized = resize_premultiplied_rgba(cropped, target_w, target_h)
        sheet.paste(resized, (i * frame_w + dst_x_in_cell, dst_y_in_cell), resized)

    return sheet


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Convert a green-screen (.mp4) video or PNG folder into a horizontal sprite sheet."
    )
    parser.add_argument(
        "input",
        type=str,
        help="Path to input green-screen video (.mp4) or folder of PNG images.",
    )
    parser.add_argument(
        "--frames",
        "-n",
        type=int,
        default=8,
        help="Number of evenly-spaced frames to extract (default: 8).",
    )
    parser.add_argument(
        "--size",
        "-s",
        type=str,
        default="512",
        help="Frame dimensions: integer like 512 (square) or WxH like 320x400 (default: 512).",
    )
    parser.add_argument(
        "--out",
        "-o",
        type=str,
        required=True,
        help="Output sprite sheet PNG path (e.g. assets/characters/archer_attack_sheet.png).",
    )
    parser.add_argument(
        "--bg",
        choices=("green", "none", "black"),
        default="green",
        help="Background mode: 'green' removes #00FF00 chroma key, 'none' keeps alpha, 'black' keeps black bg for additive VFX (default: green).",
    )
    parser.add_argument(
        "--despill",
        type=float,
        default=1.0,
        help="Green spill suppression strength 0.0-1.5 (default: 1.0).",
    )
    parser.add_argument(
        "--tolerance",
        type=float,
        default=1.0,
        help="Green chroma-key sensitivity multiplier 0.5-1.8 (default: 1.0).",
    )
    parser.add_argument(
        "--padding",
        type=float,
        default=0.06,
        help="Outer padding fraction around subject bbox (default: 0.06).",
    )
    parser.add_argument(
        "--anchor-y",
        type=float,
        default=0.90,
        help="Vertical foot-alignment anchor inside each frame cell (default: 0.90).",
    )
    parser.add_argument(
        "--start",
        type=float,
        default=0.0,
        help="Normalized start trim fraction 0.0-1.0 (default: 0.0).",
    )
    parser.add_argument(
        "--end",
        type=float,
        default=1.0,
        help="Normalized end trim fraction 0.0-1.0 (default: 1.0).",
    )
    parser.add_argument(
        "--fps",
        type=int,
        default=14,
        help="FPS value for the printed manifest.json snippet (default: 14).",
    )
    parser.add_argument(
        "--hit-frame",
        type=int,
        default=None,
        help="hitFrame index for the printed manifest.json snippet (default: frames // 2).",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    if args.frames < 1:
        print("[ERROR] --frames must be >= 1", file=sys.stderr)
        return 1

    try:
        frame_w, frame_h = parse_size(args.size)
    except ValueError as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1

    input_path = Path(args.input)
    if not input_path.exists():
        print(f"[ERROR] Input not found: {input_path}", file=sys.stderr)
        return 1

    start_frac = float(np.clip(args.start, 0.0, 1.0))
    end_frac = float(np.clip(args.end, start_frac, 1.0))

    try:
        if input_path.is_dir():
            print(f"[LOAD] Extracting {args.frames} frame(s) from image folder: {input_path}")
            raw_frames = load_frames_from_folder(input_path, args.frames, start_frac, end_frac)
        elif input_path.suffix.lower() in VIDEO_EXTS:
            print(f"[LOAD] Extracting {args.frames} frame(s) from video: {input_path}")
            raw_frames = load_frames_from_video(input_path, args.frames, start_frac, end_frac)
        else:
            print(
                f"[ERROR] Unsupported input type: {input_path}. Provide a video ({', '.join(sorted(VIDEO_EXTS))}) or image folder.",
                file=sys.stderr,
            )
            return 1
    except RuntimeError as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1

    if args.bg == "green":
        print(f"[KEY ] Removing #00FF00 green screen (tolerance={args.tolerance:.2f}, despill={args.despill:.2f})...")
        processed_frames = [
            remove_green_screen(frame, tolerance=args.tolerance, despill=args.despill)
            for frame in raw_frames
        ]
    else:
        print(f"[KEY ] Skipping green-screen removal (bg mode: {args.bg}).")
        processed_frames = raw_frames

    print(f"[PACK] Aligning & packing {len(processed_frames)} frame(s) into {frame_w * len(processed_frames)}x{frame_h}...")
    sheet = pack_spritesheet(
        processed_frames,
        frame_w=frame_w,
        frame_h=frame_h,
        bg_mode=args.bg,
        padding=float(np.clip(args.padding, 0.0, 0.35)),
        anchor_y=float(np.clip(args.anchor_y, 0.5, 1.0)),
    )

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, format="PNG", optimize=True)
    size_kb = out_path.stat().st_size / 1024.0

    hit_frame = args.hit_frame if args.hit_frame is not None else len(processed_frames) // 2
    manifest_src = out_path.as_posix()
    snippet = {
        "src": manifest_src,
        "frameWidth": frame_w,
        "frameHeight": frame_h,
        "frameCount": len(processed_frames),
        "fps": args.fps,
        "loop": False,
        "hitFrame": hit_frame,
        "anchorX": 0.5,
        "anchorY": round(args.anchor_y, 2),
    }
    if args.bg == "black":
        snippet["blend"] = "lighter"
        snippet["anchorY"] = 0.72
        snippet.pop("hitFrame", None)

    print(f"[DONE] Saved {out_path} ({sheet.width}x{sheet.height}, {sheet.mode}, {size_kb:.1f} KB)")
    if cv2 is None and input_path.is_dir():
        print("[NOTE] opencv-python not installed; used numpy + Pillow fallback (install opencv-python for .mp4 videos).")
    print("\n--- assets/manifest.json snippet ---")
    print(json.dumps(snippet, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
