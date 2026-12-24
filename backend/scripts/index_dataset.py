"""CLI script to index an image dataset (Caltech 101, Kaggle Clothing, or custom)."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

# Allow running directly via `python scripts/index_dataset.py` from backend/
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.features import FeatureConfig
from app.core.indexer import DEFAULT_DATA_DIR, DEFAULT_INDEX_DIR, build_index


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Indexe un dossier d'images pour le moteur CBIR "
            "(HSV 3D + LBP + GLCM) et génère features.npz + metadata.json."
        )
    )
    parser.add_argument(
        "--dataset",
        type=Path,
        default=DEFAULT_DATA_DIR,
        help="Chemin du dossier contenant les images (défaut: backend/data).",
    )
    parser.add_argument(
        "--index-dir",
        type=Path,
        default=DEFAULT_INDEX_DIR,
        help="Dossier de sortie pour l'index (défaut: backend/index).",
    )
    parser.add_argument(
        "--size",
        type=int,
        default=256,
        help="Taille de redimensionnement carré N x N (défaut: 256).",
    )
    parser.add_argument(
        "--hsv-bins",
        type=int,
        nargs=3,
        default=[8, 12, 3],
        metavar=("H", "S", "V"),
        help="Nombre de bins de l'histogramme HSV 3D (défaut: 8 12 3).",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    config = FeatureConfig(
        image_size=(args.size, args.size),
        hsv_bins=(args.hsv_bins[0], args.hsv_bins[1], args.hsv_bins[2]),
    )

    print(f"Dataset source : {args.dataset.resolve()}")
    print(f"Sortie index   : {args.index_dir.resolve()}")
    print(
        f"Configuration  : {args.size}x{args.size} | "
        f"HSV {config.hsv_bins} ({config.color_dim}D) + "
        f"LBP/GLCM ({config.texture_dim}D) = {config.total_dim}D"
    )

    try:
        result = build_index(
            dataset_dir=args.dataset,
            index_dir=args.index_dir,
            data_root=DEFAULT_DATA_DIR,
            config=config,
            show_progress=True,
        )
    except Exception as exc:
        print(f"\n[ERREUR] {exc}", file=sys.stderr)
        return 1

    print("\n=== Indexation terminée ===")
    print(f"Dataset         : {result.dataset_name}")
    print(f"Images indexées : {result.indexed_count} / {result.total_found}")
    print(f"Catégories      : {result.categories_count}")
    print(f"Vecteur total   : {result.total_dim}D (Couleur {result.color_dim}D + Texture {result.texture_dim}D)")
    print(f"Temps écoulé    : {result.elapsed_seconds:.2f}s")
    if result.failed_count > 0:
        print(f"Fichiers ignorés: {result.failed_count}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
