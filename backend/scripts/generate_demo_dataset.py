"""Generate a visually rich procedural sample dataset for instant out-of-the-box testing."""

from __future__ import annotations

import argparse
from pathlib import Path

import cv2
import numpy as np

BACKEND_DIR = Path(__file__).resolve().parents[1]
DEFAULT_DEMO_DIR = BACKEND_DIR / "data" / "demo_collection"


def _make_ocean_wave(rng: np.random.Generator, size: int = 320) -> np.ndarray:
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    freq = rng.uniform(0.03, 0.06)
    phase = rng.uniform(0, 2 * np.pi)
    wave = np.sin(y * freq + np.sin(x * freq * 0.7 + phase) * 3.0)
    foam = np.clip((wave + 1.0) * 0.5, 0.0, 1.0)

    h = np.full((size, size), rng.uniform(96, 114), dtype=np.float32) + foam * 8.0
    s = np.clip(175 + (1.0 - foam) * 70 - foam * 40, 40, 255)
    v = np.clip(110 + foam * 130 + rng.normal(0, 8, (size, size)), 30, 255)
    hsv = np.stack([h % 180, s, v], axis=-1).astype(np.uint8)
    return cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)


def _make_sunset_horizon(rng: np.random.Generator, size: int = 320) -> np.ndarray:
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    yn = y / size
    xn = x / size

    h = np.clip(rng.uniform(4, 18) + (1.0 - yn) * 18.0, 0, 35)
    s = np.clip(210 + np.sin(yn * np.pi) * 40, 140, 255)
    v = np.clip(245 - (yn**1.5) * 155, 45, 255)

    # Sun glow
    sun_x = rng.uniform(0.25, 0.75)
    sun_y = rng.uniform(0.28, 0.52)
    dist = np.sqrt((xn - sun_x) ** 2 + (yn - sun_y) ** 2)
    glow = np.exp(-dist * rng.uniform(5.5, 8.5))
    v = np.clip(v + glow * 95, 0, 255)
    s = np.clip(s - glow * 90, 20, 255)

    hsv = np.stack([h, s, v], axis=-1).astype(np.uint8)
    img = cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)

    # Dark horizon silhouette
    horizon_y = int(size * rng.uniform(0.62, 0.75))
    ridge = (
        horizon_y
        + np.sin(np.linspace(0, rng.uniform(4, 9), size)) * rng.uniform(6, 18)
    ).astype(int)
    for col in range(size):
        img[ridge[col] :, col] = (img[ridge[col] :, col] * 0.25).astype(np.uint8)
    return img


def _make_forest_foliage(rng: np.random.Generator, size: int = 320) -> np.ndarray:
    base_h = rng.uniform(42, 68)
    hsv = np.zeros((size, size, 3), dtype=np.uint8)
    hsv[:, :, 0] = int(base_h)
    hsv[:, :, 1] = int(rng.uniform(130, 190))
    hsv[:, :, 2] = int(rng.uniform(75, 115))
    img = cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)

    for _ in range(rng.integers(140, 220)):
        cx = int(rng.integers(0, size))
        cy = int(rng.integers(0, size))
        ax = int(rng.integers(8, 26))
        ay = int(rng.integers(4, 14))
        angle = float(rng.uniform(0, 180))
        leaf_hsv = np.uint8(
            [
                [
                    [
                        int(np.clip(base_h + rng.uniform(-12, 14), 32, 85)),
                        int(rng.uniform(135, 240)),
                        int(rng.uniform(95, 225)),
                    ]
                ]
            ]
        )
        color = tuple(int(c) for c in cv2.cvtColor(leaf_hsv, cv2.COLOR_HSV2BGR)[0, 0])
        cv2.ellipse(img, (cx, cy), (ax, ay), angle, 0, 360, color, -1, cv2.LINE_AA)
    return cv2.GaussianBlur(img, (3, 3), 0.6)


def _make_fabric_denim(rng: np.random.Generator, size: int = 320) -> np.ndarray:
    y, x = np.mgrid[0:size, 0:size]
    twill = ((x + y) % rng.integers(5, 9) < 2).astype(np.float32)
    warp = ((x % 3) == 0).astype(np.float32) * 0.35
    weft = ((y % 4) == 0).astype(np.float32) * 0.25
    noise = rng.normal(0, 0.08, (size, size)).astype(np.float32)
    pattern = np.clip(0.55 * twill + warp + weft + noise, 0.0, 1.0)

    h = np.full((size, size), rng.uniform(106, 122), dtype=np.float32)
    s = np.clip(145 - pattern * 65 + rng.uniform(-15, 15), 40, 210)
    v = np.clip(75 + pattern * 115 + rng.uniform(-10, 15), 35, 220)
    hsv = np.stack([h, s, v], axis=-1).astype(np.uint8)
    return cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)


def _make_crimson_stripes(rng: np.random.Generator, size: int = 320) -> np.ndarray:
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    angle = rng.uniform(-0.35, 0.35)
    coord = x * np.cos(angle) + y * np.sin(angle)
    period = rng.uniform(18, 38)
    stripe = (np.sin(coord * 2 * np.pi / period) > 0).astype(np.float32)
    fine_weave = np.sin(x * 1.4) * np.sin(y * 1.4) * 14.0

    h = np.where(stripe > 0.5, rng.uniform(168, 179), rng.uniform(0, 8))
    s = np.where(stripe > 0.5, rng.uniform(190, 240), rng.uniform(35, 75))
    v = np.where(stripe > 0.5, rng.uniform(165, 225), rng.uniform(210, 245)) + fine_weave
    hsv = np.stack([h % 180, np.clip(s, 0, 255), np.clip(v, 0, 255)], axis=-1).astype(np.uint8)
    return cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)


def _make_geometric_tiles(rng: np.random.Generator, size: int = 320) -> np.ndarray:
    img = np.full((size, size, 3), 235, dtype=np.uint8)
    step = int(rng.choice([32, 40, 64]))
    palette_hues = [rng.uniform(128, 150), rng.uniform(18, 32), rng.uniform(88, 102)]

    for gy in range(0, size, step):
        for gx in range(0, size, step):
            hue = float(palette_hues[(gx // step + gy // step) % len(palette_hues)])
            hsv_c = np.uint8([[[int(hue % 180), int(rng.uniform(160, 230)), int(rng.uniform(155, 235))]]])
            bgr_c = tuple(int(c) for c in cv2.cvtColor(hsv_c, cv2.COLOR_HSV2BGR)[0, 0])
            cv2.rectangle(img, (gx + 2, gy + 2), (gx + step - 2, gy + step - 2), bgr_c, -1)
            pts = np.array(
                [
                    [gx + step // 2, gy + 5],
                    [gx + step - 5, gy + step // 2],
                    [gx + step // 2, gy + step - 5],
                    [gx + 5, gy + step // 2],
                ],
                dtype=np.int32,
            )
            cv2.polylines(img, [pts], isClosed=True, color=(35, 35, 45), thickness=2, lineType=cv2.LINE_AA)
    return img


GENERATORS = {
    "ocean_waves": _make_ocean_wave,
    "sunset_horizons": _make_sunset_horizon,
    "forest_foliage": _make_forest_foliage,
    "fabric_denim": _make_fabric_denim,
    "crimson_stripes": _make_crimson_stripes,
    "geometric_tiles": _make_geometric_tiles,
}


def generate_demo_dataset(output_dir: Path = DEFAULT_DEMO_DIR, per_class: int = 10) -> int:
    rng = np.random.default_rng(42)
    total = 0
    for category, fn in GENERATORS.items():
        cat_dir = output_dir / category
        cat_dir.mkdir(parents=True, exist_ok=True)
        for i in range(1, per_class + 1):
            img = fn(rng)
            out_path = cat_dir / f"{category}_{i:02d}.jpg"
            cv2.imwrite(str(out_path), img, [cv2.IMWRITE_JPEG_QUALITY, 92])
            total += 1
    return total


def main() -> int:
    parser = argparse.ArgumentParser(description="Génère un dataset visuel de démonstration.")
    parser.add_argument("--output", type=Path, default=DEFAULT_DEMO_DIR)
    parser.add_argument("--per-class", type=int, default=10)
    args = parser.parse_args()

    count = generate_demo_dataset(args.output, per_class=args.per_class)
    print(f"Dataset de démonstration généré : {count} images dans {args.output.resolve()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
