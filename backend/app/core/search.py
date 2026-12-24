"""Phase 4: Vectorized in-memory visual similarity search engine."""

from __future__ import annotations

import json
import random
import threading
import time
from pathlib import Path
from typing import Any, Literal

import numpy as np

from app.core.features import EPS, FeatureConfig, extract_features
from app.core.indexer import (
    DEFAULT_INDEX_DIR,
    FEATURES_FILENAME,
    METADATA_FILENAME,
)
from app.core.preprocessing import load_image_from_bytes, preprocess_image

DistanceMetric = Literal["bhattacharyya", "euclidean"]


def _l2_normalize_rows(matrix: np.ndarray) -> np.ndarray:
    """L2-normalize each row of a 2D array safely."""
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    norms = np.where(norms > EPS, norms, 1.0)
    return (matrix / norms).astype(np.float32)


def _l2_normalize_vec(vector: np.ndarray) -> np.ndarray:
    """L2-normalize a 1D vector safely."""
    norm = float(np.linalg.norm(vector))
    if norm > EPS:
        return (vector / norm).astype(np.float32)
    return vector.astype(np.float32)


class VisualSearchEngine:
    """
    In-memory CBIR search engine supporting vectorized Bhattacharyya and
    Euclidean (L2) distances with dynamic color/texture weighting.
    """

    def __init__(self, index_dir: Path | str = DEFAULT_INDEX_DIR) -> None:
        self.index_dir = Path(index_dir).resolve()
        self._lock = threading.RLock()

        self.is_loaded: bool = False
        self.config: FeatureConfig = FeatureConfig()
        self.metadata: dict[str, Any] = {}
        self.images: list[dict[str, Any]] = []

        # Raw normalized feature matrices (N, D)
        self._color_matrix: np.ndarray | None = None
        self._texture_matrix: np.ndarray | None = None

        # Precomputed projections for ultra-fast vectorized queries
        self._sqrt_color: np.ndarray | None = None
        self._sqrt_texture: np.ndarray | None = None
        self._l2_color: np.ndarray | None = None
        self._l2_texture: np.ndarray | None = None

    def load(self) -> bool:
        """Load persisted features (.npz) and metadata (.json) into memory."""
        features_path = self.index_dir / FEATURES_FILENAME
        metadata_path = self.index_dir / METADATA_FILENAME

        with self._lock:
            if not features_path.is_file() or not metadata_path.is_file():
                self.is_loaded = False
                self.images = []
                self.metadata = {}
                self._color_matrix = None
                self._texture_matrix = None
                self._sqrt_color = None
                self._sqrt_texture = None
                self._l2_color = None
                self._l2_texture = None
                return False

            with metadata_path.open("r", encoding="utf-8") as f:
                metadata = json.load(f)

            with np.load(features_path) as data:
                color_mat = np.asarray(data["color_features"], dtype=np.float32)
                texture_mat = np.asarray(data["texture_features"], dtype=np.float32)

            if color_mat.ndim == 1:
                color_mat = color_mat.reshape(1, -1)
            if texture_mat.ndim == 1:
                texture_mat = texture_mat.reshape(1, -1)

            cfg_dict = metadata.get("feature_config", {})
            img_size = tuple(cfg_dict.get("image_size", [256, 256]))
            hsv_bins = tuple(cfg_dict.get("hsv_bins", [8, 12, 3]))
            glcm_dist = tuple(cfg_dict.get("glcm_distances", [1, 2]))

            self.config = FeatureConfig(
                image_size=(int(img_size[0]), int(img_size[1])),
                hsv_bins=(int(hsv_bins[0]), int(hsv_bins[1]), int(hsv_bins[2])),
                lbp_radius=int(cfg_dict.get("lbp_radius", 2)),
                lbp_points=int(cfg_dict.get("lbp_points", 16)),
                glcm_distances=tuple(int(d) for d in glcm_dist),
                glcm_levels=int(cfg_dict.get("glcm_levels", 32)),
            )

            self.metadata = metadata
            self.images = metadata.get("images", [])
            self._color_matrix = color_mat
            self._texture_matrix = texture_mat

            # Precompute square-roots (for Bhattacharyya) and L2-normalized rows (for Euclidean)
            self._sqrt_color = np.sqrt(np.maximum(color_mat, 0.0)).astype(np.float32)
            self._sqrt_texture = np.sqrt(np.maximum(texture_mat, 0.0)).astype(np.float32)
            self._l2_color = _l2_normalize_rows(color_mat)
            self._l2_texture = _l2_normalize_rows(texture_mat)
            self.is_loaded = len(self.images) > 0
            return self.is_loaded

    def get_status(self) -> dict[str, Any]:
        """Return index status summary for GET /api/status."""
        with self._lock:
            if not self.is_loaded:
                return {
                    "indexed": False,
                    "total_images": 0,
                    "active_dataset": None,
                    "dataset_path": None,
                    "categories_count": 0,
                    "categories": [],
                    "created_at": None,
                    "feature_dimensions": {
                        "color": self.config.color_dim,
                        "texture": self.config.texture_dim,
                        "total": self.config.total_dim,
                    },
                }

            return {
                "indexed": True,
                "total_images": len(self.images),
                "active_dataset": self.metadata.get("dataset_name"),
                "dataset_path": self.metadata.get("dataset_path"),
                "categories_count": self.metadata.get("categories_count", 0),
                "categories": self.metadata.get("categories", []),
                "created_at": self.metadata.get("created_at"),
                "feature_dimensions": {
                    "color": int(self._color_matrix.shape[1]) if self._color_matrix is not None else 0,
                    "texture": int(self._texture_matrix.shape[1]) if self._texture_matrix is not None else 0,
                    "total": int(
                        (self._color_matrix.shape[1] if self._color_matrix is not None else 0)
                        + (self._texture_matrix.shape[1] if self._texture_matrix is not None else 0)
                    ),
                },
            }

    def get_image_metadata(self, image_id: int) -> dict[str, Any] | None:
        """Retrieve a single indexed image's metadata by integer ID."""
        with self._lock:
            if not self.is_loaded or image_id < 0 or image_id >= len(self.images):
                return None
            return dict(self.images[image_id])

    def get_random_image(self) -> dict[str, Any]:
        """Return metadata for a random indexed image."""
        with self._lock:
            if not self.is_loaded or not self.images:
                raise RuntimeError("L'index est vide. Veuillez d'abord indexer un dataset.")
            item = random.choice(self.images)
            return {
                "id": item["id"],
                "filename": item["filename"],
                "relative_path": item["relative_path"],
                "static_url": item["static_url"],
                "category": item["category"],
                "width": item["width"],
                "height": item["height"],
            }

    @staticmethod
    def _normalize_weights(color_weight: float, texture_weight: float) -> tuple[float, float]:
        cw = max(0.0, float(color_weight))
        tw = max(0.0, float(texture_weight))
        total = cw + tw
        if total <= EPS:
            return 0.7, 0.3
        return cw / total, tw / total

    def search_from_bytes(
        self,
        image_bytes: bytes,
        filename: str = "query",
        metric: DistanceMetric = "bhattacharyya",
        top_n: int = 12,
        color_weight: float = 0.7,
        texture_weight: float = 0.3,
    ) -> dict[str, Any]:
        """
        Run full query pipeline: decode -> preprocess -> extract -> vectorized search.
        """
        t0 = time.perf_counter()

        with self._lock:
            if not self.is_loaded or self._sqrt_color is None or self._sqrt_texture is None:
                raise RuntimeError(
                    "Aucun index chargé. Veuillez indexer un dataset avant de lancer une recherche."
                )

            cfg = self.config
            sqrt_color = self._sqrt_color
            sqrt_texture = self._sqrt_texture
            l2_color = self._l2_color
            l2_texture = self._l2_texture
            images = self.images

        bgr = load_image_from_bytes(image_bytes, filename=filename)
        preprocessed = preprocess_image(bgr, target_size=cfg.image_size)
        extracted = extract_features(preprocessed, config=cfg, include_analytics=True)

        w_c, w_t = self._normalize_weights(color_weight, texture_weight)

        t_search_start = time.perf_counter()
        if metric == "bhattacharyya":
            q_sqrt_c = np.sqrt(np.maximum(extracted.color_vector, 0.0)).astype(np.float32)
            q_sqrt_t = np.sqrt(np.maximum(extracted.texture_vector, 0.0)).astype(np.float32)

            bc_color = sqrt_color @ q_sqrt_c
            bc_texture = sqrt_texture @ q_sqrt_t
            bc_total = np.clip(w_c * bc_color + w_t * bc_texture, 0.0, 1.0)

            distances = np.sqrt(np.maximum(0.0, 1.0 - bc_total))
            similarities = np.clip((1.0 - distances) * 100.0, 0.0, 100.0)
        elif metric == "euclidean":
            assert l2_color is not None and l2_texture is not None
            q_l2_c = _l2_normalize_vec(extracted.color_vector)
            q_l2_t = _l2_normalize_vec(extracted.texture_vector)

            # ||u - v||^2 = ||u||^2 + ||v||^2 - 2 u.v = 2 - 2 (u.v) for unit vectors
            # Using explicit dot product avoids allocating (N, D) temporary diff matrices
            dot_c = np.clip(l2_color @ q_l2_c, -1.0, 1.0)
            dot_t = np.clip(l2_texture @ q_l2_t, -1.0, 1.0)
            dist_c_sq = np.maximum(0.0, 2.0 - 2.0 * dot_c)
            dist_t_sq = np.maximum(0.0, 2.0 - 2.0 * dot_t)

            distances = np.sqrt(np.maximum(0.0, w_c * dist_c_sq + w_t * dist_t_sq))
            # Non-negative unit vectors have maximum Euclidean distance sqrt(2)
            similarities = np.clip((1.0 - distances / np.sqrt(2.0)) * 100.0, 0.0, 100.0)
        else:
            raise ValueError(f"Métrique inconnue : {metric}")

        n_available = len(images)
        k = max(1, min(int(top_n), n_available))

        if k < n_available:
            candidate_idx = np.argpartition(distances, k - 1)[:k]
            top_indices = candidate_idx[np.argsort(distances[candidate_idx])]
        else:
            top_indices = np.argsort(distances)

        search_only_ms = (time.perf_counter() - t_search_start) * 1000.0
        total_inference_ms = (time.perf_counter() - t0) * 1000.0

        results: list[dict[str, Any]] = []
        for rank, idx in enumerate(top_indices, start=1):
            meta = images[int(idx)]
            results.append(
                {
                    "rank": rank,
                    "id": meta["id"],
                    "filename": meta["filename"],
                    "relative_path": meta["relative_path"],
                    "static_url": meta["static_url"],
                    "category": meta["category"],
                    "width": meta["width"],
                    "height": meta["height"],
                    "distance": round(float(distances[idx]), 6),
                    "similarity": round(float(similarities[idx]), 2),
                }
            )

        return {
            "metric": metric,
            "top_n": k,
            "weights": {
                "color": round(w_c, 3),
                "texture": round(w_t, 3),
            },
            "inference_time_ms": round(total_inference_ms, 2),
            "vector_search_ms": round(search_only_ms, 2),
            "total_indexed": n_available,
            "query_info": {
                "filename": filename,
                "width": preprocessed.original_width,
                "height": preprocessed.original_height,
                "texture_summary": extracted.texture_summary,
            },
            "hsv_histogram": extracted.hsv_chart_data,
            "results": results,
        }
