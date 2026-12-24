"""Phase 3: Dataset traversal, signature extraction, and persistent index creation."""

from __future__ import annotations

import csv
import json
import logging
import os
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable
from urllib.parse import quote

import numpy as np
from tqdm import tqdm

from app.core.features import FeatureConfig, extract_features
from app.core.preprocessing import (
    is_supported_image,
    load_image_from_path,
    preprocess_image,
)

logger = logging.getLogger(__name__)

BACKEND_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATA_DIR = BACKEND_ROOT / "data"
DEFAULT_INDEX_DIR = BACKEND_ROOT / "index"
FEATURES_FILENAME = "features.npz"
METADATA_FILENAME = "metadata.json"


@dataclass
class IndexingResult:
    """Summary returned after building an image index."""

    dataset_name: str
    dataset_path: str
    total_found: int
    indexed_count: int
    failed_count: int
    categories_count: int
    color_dim: int
    texture_dim: int
    total_dim: int
    elapsed_seconds: float
    index_dir: str
    failed_files: list[str] = field(default_factory=list)


def _load_kaggle_clothing_labels(dataset_dir: Path) -> dict[str, str]:
    """
    Support Kaggle Clothing Dataset metadata (images.csv with columns `image` and `label`).
    Returns a stem/filename -> label mapping if images.csv is present.
    """
    candidates = [dataset_dir / "images.csv", dataset_dir.parent / "images.csv"]
    label_map: dict[str, str] = {}

    for csv_path in candidates:
        if not csv_path.is_file():
            continue
        try:
            with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
                reader = csv.DictReader(f)
                if not reader.fieldnames:
                    continue
                lower_fields = {name.lower(): name for name in reader.fieldnames}
                img_col = lower_fields.get("image") or lower_fields.get("filename")
                lbl_col = lower_fields.get("label") or lower_fields.get("category")
                if not img_col or not lbl_col:
                    continue
                for row in reader:
                    img_key = (row.get(img_col) or "").strip()
                    lbl_val = (row.get(lbl_col) or "").strip()
                    if img_key and lbl_val:
                        label_map[img_key] = lbl_val
                        label_map[Path(img_key).stem] = lbl_val
            if label_map:
                break
        except Exception as exc:
            logger.warning("Impossible de lire %s : %s", csv_path, exc)

    return label_map


def _infer_category(
    image_path: Path,
    dataset_dir: Path,
    csv_labels: dict[str, str],
) -> str:
    """
    Infer class/category label for Caltech 101, Kaggle Clothing Dataset, or custom folders.
    """
    if csv_labels:
        if image_path.name in csv_labels:
            return csv_labels[image_path.name]
        if image_path.stem in csv_labels:
            return csv_labels[image_path.stem]

    try:
        rel = image_path.relative_to(dataset_dir)
        if len(rel.parts) >= 2:
            return rel.parts[-2]
    except ValueError:
        pass

    return image_path.parent.name or "uncategorized"


def _process_single_image(
    args: tuple[str, FeatureConfig],
) -> tuple[str, np.ndarray | None, np.ndarray | None, np.ndarray | None, int, int, str | None]:
    """Top-level worker function for multi-process feature extraction."""
    img_path_str, cfg = args
    try:
        bgr = load_image_from_path(img_path_str)
        preprocessed = preprocess_image(bgr, target_size=cfg.image_size)
        feats = extract_features(preprocessed, config=cfg, include_analytics=False)
        return (
            img_path_str,
            feats.color_vector,
            feats.texture_vector,
            feats.combined_vector,
            preprocessed.original_width,
            preprocessed.original_height,
            None,
        )
    except Exception as exc:
        return (img_path_str, None, None, None, 0, 0, str(exc))


def discover_images(dataset_dir: Path) -> list[Path]:
    """Recursively discover all supported image files in deterministic sorted order."""
    if not dataset_dir.exists() or not dataset_dir.is_dir():
        raise FileNotFoundError(
            f"Le dossier de dataset n'existe pas ou n'est pas un répertoire : {dataset_dir}"
        )
    images = [p for p in dataset_dir.rglob("*") if is_supported_image(p)]
    images.sort(key=lambda p: p.as_posix().lower())
    return images


def list_available_datasets(data_dir: Path = DEFAULT_DATA_DIR) -> list[dict[str, Any]]:
    """List top-level subdirectories under data/ along with their image counts."""
    datasets: list[dict[str, Any]] = []
    if not data_dir.exists():
        return datasets

    all_images = discover_images(data_dir)
    if all_images:
        datasets.append(
            {
                "name": "Tous les datasets (data/)",
                "path": str(data_dir),
                "relative_path": ".",
                "image_count": len(all_images),
            }
        )

    for child in sorted(data_dir.iterdir(), key=lambda p: p.name.lower()):
        if child.is_dir() and not child.name.startswith("."):
            count = len(discover_images(child))
            datasets.append(
                {
                    "name": child.name,
                    "path": str(child),
                    "relative_path": child.name,
                    "image_count": count,
                }
            )

    return datasets


def build_index(
    dataset_dir: Path | str = DEFAULT_DATA_DIR,
    index_dir: Path | str = DEFAULT_INDEX_DIR,
    data_root: Path | str = DEFAULT_DATA_DIR,
    config: FeatureConfig | None = None,
    show_progress: bool = False,
    progress_callback: Callable[[int, int, str], None] | None = None,
    workers: int | None = None,
) -> IndexingResult:
    """
    Scan a dataset directory, extract color & texture signatures for every image,
    and persist `features.npz` + `metadata.json` into `index_dir`.
    """
    import time

    start_time = time.perf_counter()
    cfg = config or FeatureConfig()

    dataset_path = Path(dataset_dir).resolve()
    index_path = Path(index_dir).resolve()
    data_root_path = Path(data_root).resolve()

    image_paths = discover_images(dataset_path)
    total_found = len(image_paths)
    if total_found == 0:
        raise ValueError(
            f"Aucune image supportée (.jpg, .jpeg, .png, .webp) trouvée dans : {dataset_path}"
        )

    csv_labels = _load_kaggle_clothing_labels(dataset_path)

    color_vectors: list[np.ndarray] = []
    texture_vectors: list[np.ndarray] = []
    combined_vectors: list[np.ndarray] = []
    metadata_items: list[dict[str, Any]] = []
    failed_files: list[str] = []

    if workers is None:
        cpu_count = os.cpu_count() or 1
        effective_workers = min(cpu_count, 8) if total_found >= 100 else 1
    else:
        effective_workers = max(1, workers)

    def _consume_result(
        img_path_str: str,
        color_vec: np.ndarray | None,
        texture_vec: np.ndarray | None,
        combined_vec: np.ndarray | None,
        orig_w: int,
        orig_h: int,
        error: str | None,
        processed_idx: int,
    ) -> None:
        img_path = Path(img_path_str)
        if error is not None or color_vec is None or texture_vec is None or combined_vec is None:
            logger.warning("Image ignorée (%s) : %s", img_path, error)
            failed_files.append(str(img_path))
        else:
            try:
                rel_to_data = img_path.relative_to(data_root_path).as_posix()
                encoded_rel = "/".join(quote(part) for part in rel_to_data.split("/"))
                static_url = f"/static/images/{encoded_rel}"
                stored_rel = rel_to_data
            except ValueError:
                stored_rel = img_path.relative_to(dataset_path).as_posix()
                static_url = f"/api/images/{len(metadata_items)}"

            category = _infer_category(img_path, dataset_path, csv_labels)
            item_id = len(metadata_items)

            color_vectors.append(color_vec)
            texture_vectors.append(texture_vec)
            combined_vectors.append(combined_vec)

            metadata_items.append(
                {
                    "id": item_id,
                    "filename": img_path.name,
                    "relative_path": stored_rel,
                    "absolute_path": str(img_path),
                    "static_url": static_url,
                    "category": category,
                    "width": orig_w,
                    "height": orig_h,
                }
            )

        if progress_callback is not None:
            progress_callback(processed_idx, total_found, img_path.name)

    tasks = [(str(p), cfg) for p in image_paths]

    if effective_workers > 1:
        chunksize = max(1, min(32, total_found // (effective_workers * 8)))
        with ProcessPoolExecutor(max_workers=effective_workers) as pool:
            results_iter = pool.map(_process_single_image, tasks, chunksize=chunksize)
            wrapped = (
                tqdm(results_iter, total=total_found, desc=f"Indexation CBIR ({effective_workers} CPU)", unit="img")
                if show_progress
                else results_iter
            )
            for idx, res in enumerate(wrapped, start=1):
                _consume_result(*res, idx)
    else:
        wrapped = (
            tqdm(tasks, total=total_found, desc="Indexation CBIR", unit="img")
            if show_progress
            else tasks
        )
        for idx, task in enumerate(wrapped, start=1):
            res = _process_single_image(task)
            _consume_result(*res, idx)

    if not metadata_items:
        raise RuntimeError(
            "Aucune image n'a pu être indexée avec succès. Vérifiez l'intégrité des fichiers."
        )

    index_path.mkdir(parents=True, exist_ok=True)

    color_matrix = np.vstack(color_vectors).astype(np.float32)
    texture_matrix = np.vstack(texture_vectors).astype(np.float32)
    combined_matrix = np.vstack(combined_vectors).astype(np.float32)

    features_file = index_path / FEATURES_FILENAME
    np.savez_compressed(
        features_file,
        color_features=color_matrix,
        texture_features=texture_matrix,
        combined_features=combined_matrix,
    )

    categories = sorted({item["category"] for item in metadata_items})
    dataset_name = (
        dataset_path.name
        if dataset_path != data_root_path
        else "data (global)"
    )

    metadata_payload = {
        "version": "1.0",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "dataset_name": dataset_name,
        "dataset_path": str(dataset_path),
        "total_images": len(metadata_items),
        "failed_count": len(failed_files),
        "categories_count": len(categories),
        "categories": categories,
        "feature_config": cfg.to_dict(),
        "images": metadata_items,
    }

    metadata_file = index_path / METADATA_FILENAME
    with metadata_file.open("w", encoding="utf-8") as f:
        json.dump(metadata_payload, f, ensure_ascii=False, indent=2)

    elapsed = round(time.perf_counter() - start_time, 3)

    return IndexingResult(
        dataset_name=dataset_name,
        dataset_path=str(dataset_path),
        total_found=total_found,
        indexed_count=len(metadata_items),
        failed_count=len(failed_files),
        categories_count=len(categories),
        color_dim=cfg.color_dim,
        texture_dim=cfg.texture_dim,
        total_dim=cfg.total_dim,
        elapsed_seconds=elapsed,
        index_dir=str(index_path),
        failed_files=failed_files[:20],
    )
