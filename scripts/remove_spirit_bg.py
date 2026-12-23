"""Remove black backgrounds and Gemini corner watermarks from spirit companion images.

Processes:
  - assets/spirits/fire_dragon.png
  - assets/spirits/water_shark.png
  - assets/spirits/thunder_bird.png

Backs up originals to scratch before overwriting with clean 512x512 RGBA PNGs,
and generates a side-by-side visual QA preview over checkerboard + dark stage tint.
"""

from __future__ import annotations

import shutil
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SPIRITS = [
    ("fire_dragon", "assets/spirits/fire_dragon.png"),
    ("water_serpent", "assets/spirits/water_shark.png"),
    ("thunder_bird", "assets/spirits/thunder_bird.png"),
]

BACKUP_DIR = Path(
    r"C:\Users\admin\.gemini\antigravity\brain\b6916c87-a188-48e4-b4f4-0666c8b16a7a\scratch\spirits_raw_backup"
)
QA_OUT = Path(
    r"C:\Users\admin\.gemini\antigravity\brain\b6916c87-a188-48e4-b4f4-0666c8b16a7a\scratch\spirits_qa.png"
)

WORK_SIZE = 1024
OUT_SIZE = 512
PADDING_FRAC = 0.06


def dilate_bool(mask: np.ndarray, radius: int) -> np.ndarray:
    if radius <= 0:
        return mask
    img = Image.fromarray((mask.astype(np.uint8)) * 255, mode="L")
    img = img.filter(ImageFilter.MaxFilter(size=radius * 2 + 1))
    return np.asarray(img) > 127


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
    final_u8[final_u8[:, :, 3] == 0] = 0
    return Image.fromarray(final_u8, mode="RGBA")


def process_spirit(src_path: Path, name: str) -> Image.Image:
    img = Image.open(src_path).convert("RGB")
    if img.size != (WORK_SIZE, WORK_SIZE):
        img = img.resize((WORK_SIZE, WORK_SIZE), resample=Image.Resampling.LANCZOS)

    rgb = np.asarray(img, dtype=np.uint8).copy()

    # Check bottom-right corner before clearing Gemini star watermark (115x115 at 1024px)
    wm_sz = 115
    br = rgb[WORK_SIZE - wm_sz :, WORK_SIZE - wm_sz :].astype(np.int16)
    br_mx = br.max(axis=2)
    br_mn = br.min(axis=2)
    non_neutral_colored = int(((br_mx > 40) & ((br_mx - br_mn) > 25)).sum())
    if non_neutral_colored > 30:
        print(f"  [WARN] {name}: {non_neutral_colored} colored px inside BR {wm_sz}x{wm_sz} corner — shrinking clear zone.")
        wm_sz = 95
    rgb[WORK_SIZE - wm_sz :, WORK_SIZE - wm_sz :] = 0

    # Pad 2px pure black border for guaranteed exterior flood-fill connectivity
    padded = np.pad(rgb, ((2, 2), (2, 2), (0, 0)), mode="constant", constant_values=0)
    h, w, _ = padded.shape

    rgb_i = padded.astype(np.int16)
    v = rgb_i.max(axis=2)
    c = v - rgb_i.min(axis=2)

    bg_cand = (v <= 22) | ((v <= 36) & (c <= 10))
    bg_mask = np.zeros((h, w), dtype=bool)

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

    # Remove enclosed dark background pockets trapped inside water rings, wing/tail loops, lightning arcs
    # Strict safety: every pixel must be very dark (V<=28, C<=18) with area >= 120px
    interior_cand = (~bg_mask) & (v <= 28) & (c <= 18)
    visited = np.zeros((h, w), dtype=bool)
    ys_c, xs_c = np.where(interior_cand)
    pockets_cleared = 0
    for y_start, x_start in zip(ys_c.tolist(), xs_c.tolist()):
        if visited[y_start, x_start]:
            continue
        q = deque([(y_start, x_start)])
        visited[y_start, x_start] = True
        pts = [(y_start, x_start)]
        while q:
            cy, cx = q.popleft()
            if cy > 0 and interior_cand[cy - 1, cx] and not visited[cy - 1, cx]:
                visited[cy - 1, cx] = True
                q.append((cy - 1, cx))
                pts.append((cy - 1, cx))
            if cy + 1 < h and interior_cand[cy + 1, cx] and not visited[cy + 1, cx]:
                visited[cy + 1, cx] = True
                q.append((cy + 1, cx))
                pts.append((cy + 1, cx))
            if cx > 0 and interior_cand[cy, cx - 1] and not visited[cy, cx - 1]:
                visited[cy, cx - 1] = True
                q.append((cy, cx - 1))
                pts.append((cy, cx - 1))
            if cx + 1 < w and interior_cand[cy, cx + 1] and not visited[cy, cx + 1]:
                visited[cy, cx + 1] = True
                q.append((cy, cx + 1))
                pts.append((cy, cx + 1))
        if len(pts) >= 120:
            pockets_cleared += 1
            for py, px in pts:
                bg_mask[py, px] = True

    near_3 = dilate_bool(bg_mask, 3) & (~bg_mask)
    near_28 = dilate_bool(bg_mask, 28) & (~bg_mask)

    rgb_f = padded.astype(np.float32)
    v_f = v.astype(np.float32)
    alpha = np.ones((h, w), dtype=np.float32)

    alpha[bg_mask] = 0.0

    # Soft luminous glow unmixing for fire aura, water spray, and lightning arcs
    # Melts dark matte haze around sparks/water/flames cleanly to transparent while keeping glows vivid
    glow_zone = near_28 & (v_f < 112.0) & (c >= 8)
    if np.any(glow_zone):
        g_a = np.clip((v_f - 14.0) / 86.0, 0.0, 1.0)
        alpha[glow_zone] = np.minimum(alpha[glow_zone], g_a[glow_zone])
        denom = np.maximum(g_a[glow_zone], 0.14)[:, None]
        rgb_f[glow_zone] = np.clip(rgb_f[glow_zone] / denom, 0.0, 255.0)

    # Anti-aliased dark silhouette edge despill
    edge_zone = near_3 & (v_f < 52.0) & (~glow_zone)
    if np.any(edge_zone):
        e_a = np.clip((v_f - 16.0) / 34.0, 0.0, 1.0)
        alpha[edge_zone] = np.minimum(alpha[edge_zone], e_a[edge_zone])
        denom = np.maximum(e_a[edge_zone], 0.42)[:, None]
        rgb_f[edge_zone] = np.clip(rgb_f[edge_zone] / denom, 0.0, 255.0)

    # Strip padding and zero dead RGB
    alpha = alpha[2:-2, 2:-2]
    rgb_f = rgb_f[2:-2, 2:-2]
    a_u8 = np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8)
    rgb_u8 = np.clip(np.round(rgb_f), 0, 255).astype(np.uint8)
    dead = a_u8 <= 2
    a_u8[dead] = 0
    rgb_u8[dead] = 0
    rgba = np.dstack([rgb_u8, a_u8])

    # Trim to visible bbox (alpha > 8) and center in 512x512 RGBA with 6% padding
    ys, xs = np.where(a_u8 > 8)
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    crop = rgba[y0:y1, x0:x1]
    ch, cw = crop.shape[:2]

    usable = OUT_SIZE * (1.0 - 2.0 * PADDING_FRAC)
    scale = min(usable / max(1, cw), usable / max(1, ch))
    tw = max(1, int(round(cw * scale)))
    th = max(1, int(round(ch * scale)))
    resized = resize_premultiplied_rgba(crop, tw, th)

    canvas = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
    px = (OUT_SIZE - tw) // 2
    py = (OUT_SIZE - th) // 2
    canvas.paste(resized, (px, py), resized)

    print(
        f"  [DONE] {name}: bbox=({x0},{y0})-({x1},{y1}) -> fit {tw}x{th} in {OUT_SIZE}x{OUT_SIZE}, "
        f"wm_clear={wm_sz}px, pockets={pockets_cleared}, opaque_pct={float((a_u8>=240).mean()*100):.1f}%"
    )
    return canvas


def make_checkerboard(w: int, h: int, sq: int = 16) -> Image.Image:
    yy, xx = np.indices((h, w))
    grid = (((yy // sq) + (xx // sq)) % 2).astype(np.uint8)
    c1 = np.array([78, 82, 92, 255], dtype=np.uint8)
    c2 = np.array([118, 122, 134, 255], dtype=np.uint8)
    arr = np.where(grid[:, :, None] == 0, c1, c2)
    return Image.fromarray(arr, mode="RGBA")


def build_qa_sheet(rendered: list[tuple[str, Image.Image]]) -> None:
    cell = 384
    header = 30
    w = cell * len(rendered)
    h = header + cell * 2

    qa = Image.new("RGBA", (w, h), (24, 20, 32, 255))
    draw = ImageDraw.Draw(qa)

    # Row 0: medium-gray checkerboard
    checker = make_checkerboard(w, cell, sq=16)
    qa.paste(checker, (0, header))
    # Row 1: dark stage tint (#1c1826)
    dark_bg = Image.new("RGBA", (w, cell), (28, 24, 38, 255))
    qa.paste(dark_bg, (0, header + cell))

    for i, (label, img) in enumerate(rendered):
        thumb = img.resize((cell - 16, cell - 16), resample=Image.Resampling.LANCZOS)
        draw.text((i * cell + 12, 8), f"{label} (512x512 RGBA)", fill=(255, 224, 130, 255))
        qa.alpha_composite(thumb, (i * cell + 8, header + 8))
        qa.alpha_composite(thumb, (i * cell + 8, header + cell + 8))
        draw.line([(i * cell, 0), (i * cell, h)], fill=(200, 200, 200, 70), width=1)

    QA_OUT.parent.mkdir(parents=True, exist_ok=True)
    qa.convert("RGB").save(QA_OUT, format="PNG")
    print(f"[QA  ] Saved preview: {QA_OUT}")


def main() -> int:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    rendered = []

    for name, rel_path in SPIRITS:
        out_path = Path(rel_path)
        backup_path = BACKUP_DIR / out_path.name
        if not backup_path.exists():
            shutil.copy2(out_path, backup_path)
            print(f"[BKP ] Backed up {out_path} -> {backup_path}")
        else:
            print(f"[LOAD] Reading untouched raw backup: {backup_path}")

        processed = process_spirit(backup_path, name)
        processed.save(out_path, format="PNG", optimize=True)
        kb = out_path.stat().st_size / 1024.0
        print(f"  [SAVE] {out_path} ({kb:.1f} KB)")
        rendered.append((name, processed))

    build_qa_sheet(rendered)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
