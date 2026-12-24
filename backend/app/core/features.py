"""Phase 2: Global visual feature extraction (HSV Color Histogram + LBP & GLCM Texture)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import cv2
import numpy as np
from skimage.feature import graycomatrix, graycoprops, local_binary_pattern

from app.core.preprocessing import DEFAULT_IMAGE_SIZE, PreprocessedImage

EPS = 1e-8


@dataclass(frozen=True)
class FeatureConfig:
    """Configuration for classical color and texture descriptors."""

    image_size: tuple[int, int] = DEFAULT_IMAGE_SIZE
    hsv_bins: tuple[int, int, int] = (8, 12, 3)  # 288 bins
    lbp_radius: int = 2
    lbp_points: int = 16  # uniform LBP -> 18 bins
    glcm_distances: tuple[int, ...] = (1, 2)
    glcm_angles: tuple[float, ...] = (
        0.0,
        np.pi / 4.0,
        np.pi / 2.0,
        3.0 * np.pi / 4.0,
    )
    glcm_levels: int = 32
    lbp_subweight: float = 0.65
    glcm_subweight: float = 0.35
    default_color_weight: float = 0.70
    default_texture_weight: float = 0.30

    @property
    def color_dim(self) -> int:
        h, s, v = self.hsv_bins
        return h * s * v

    @property
    def lbp_dim(self) -> int:
        return self.lbp_points + 2

    @property
    def glcm_dim(self) -> int:
        # 5 properties (contrast, dissimilarity, homogeneity, energy, correlation) per distance
        return len(self.glcm_distances) * 5

    @property
    def texture_dim(self) -> int:
        return self.lbp_dim + self.glcm_dim

    @property
    def total_dim(self) -> int:
        return self.color_dim + self.texture_dim

    def to_dict(self) -> dict[str, Any]:
        return {
            "image_size": list(self.image_size),
            "hsv_bins": list(self.hsv_bins),
            "lbp_radius": self.lbp_radius,
            "lbp_points": self.lbp_points,
            "glcm_distances": list(self.glcm_distances),
            "glcm_levels": self.glcm_levels,
            "color_dim": self.color_dim,
            "lbp_dim": self.lbp_dim,
            "glcm_dim": self.glcm_dim,
            "texture_dim": self.texture_dim,
            "total_dim": self.total_dim,
        }


@dataclass(frozen=True)
class ExtractedFeatures:
    """Separately normalized color and texture descriptors plus frontend analytics."""

    color_vector: np.ndarray  # shape (color_dim,), float32, >= 0, sum == 1
    texture_vector: np.ndarray  # shape (texture_dim,), float32, >= 0, sum == 1
    combined_vector: np.ndarray  # shape (total_dim,), float32, weighted L1-normalized
    hsv_chart_data: dict[str, list[dict[str, Any]]] | None = None
    texture_summary: dict[str, float] | None = None


def _l1_normalize(vector: np.ndarray) -> np.ndarray:
    """Normalize a non-negative 1D vector so its elements sum to 1."""
    vec = np.maximum(vector.astype(np.float32, copy=False), 0.0)
    total = float(vec.sum())
    if total > EPS:
        return (vec / total).astype(np.float32)
    return np.full_like(vec, 1.0 / max(len(vec), 1), dtype=np.float32)


def extract_hsv_histogram(
    hsv_image: np.ndarray,
    bins: tuple[int, int, int] = (8, 12, 3),
) -> np.ndarray:
    """
    Compute a 3D HSV color histogram with L1 normalization.

    OpenCV HSV ranges: H in [0, 180), S in [0, 256), V in [0, 256).
    """
    hist = cv2.calcHist(
        [hsv_image],
        channels=[0, 1, 2],
        mask=None,
        histSize=list(bins),
        ranges=[0, 180, 0, 256, 0, 256],
    )
    return _l1_normalize(hist.flatten())


def extract_hsv_chart_distributions(hsv_image: np.ndarray) -> dict[str, Any]:
    """
    Compute simplified 1D H, S, V distributions for interactive frontend charts,
    plus hue color hex metadata for visual styling.
    """
    h_bins = 18  # 20-degree hue intervals across 0-360°
    s_bins = 12
    v_bins = 12

    h_hist = cv2.calcHist([hsv_image], [0], None, [h_bins], [0, 180]).flatten()
    s_hist = cv2.calcHist([hsv_image], [1], None, [s_bins], [0, 256]).flatten()
    v_hist = cv2.calcHist([hsv_image], [2], None, [v_bins], [0, 256]).flatten()

    h_norm = _l1_normalize(h_hist)
    s_norm = _l1_normalize(s_hist)
    v_norm = _l1_normalize(v_hist)

    hue_series: list[dict[str, Any]] = []
    for idx in range(h_bins):
        deg_start = int(idx * (360 / h_bins))
        deg_mid = int(deg_start + (180 / h_bins))
        # Convert representative hue (full saturation/value) to hex for charting
        swatch_hsv = np.uint8([[[int(deg_mid / 2) % 180, 220, 235]]])
        swatch_bgr = cv2.cvtColor(swatch_hsv, cv2.COLOR_HSV2BGR)[0, 0]
        hex_color = f"#{int(swatch_bgr[2]):02x}{int(swatch_bgr[1]):02x}{int(swatch_bgr[0]):02x}"
        hue_series.append(
            {
                "bin": f"{deg_start}°",
                "range": f"{deg_start}°-{deg_start + int(360 / h_bins)}°",
                "value": round(float(h_norm[idx] * 100.0), 2),
                "color": hex_color,
            }
        )

    sat_series = [
        {
            "bin": f"{int(i * (100 / s_bins))}%",
            "range": f"{int(i * (100 / s_bins))}%-{int((i + 1) * (100 / s_bins))}%",
            "value": round(float(s_norm[i] * 100.0), 2),
        }
        for i in range(s_bins)
    ]

    val_series = [
        {
            "bin": f"{int(i * (100 / v_bins))}%",
            "range": f"{int(i * (100 / v_bins))}%-{int((i + 1) * (100 / v_bins))}%",
            "value": round(float(v_norm[i] * 100.0), 2),
        }
        for i in range(v_bins)
    ]

    # Combined 12-bin overview for simultaneous H/S/V multi-line chart
    h_12 = _l1_normalize(cv2.calcHist([hsv_image], [0], None, [12], [0, 180]).flatten())
    combined_series = [
        {
            "bin": f"B{i + 1}",
            "hue": round(float(h_12[i] * 100.0), 2),
            "saturation": round(float(s_norm[i] * 100.0), 2),
            "value": round(float(v_norm[i] * 100.0), 2),
        }
        for i in range(12)
    ]

    return {
        "hue": hue_series,
        "saturation": sat_series,
        "value": val_series,
        "combined": combined_series,
    }


def extract_lbp_histogram(
    gray_image: np.ndarray,
    points: int = 16,
    radius: int = 2,
) -> np.ndarray:
    """Compute uniform Local Binary Pattern (LBP) normalized histogram."""
    lbp = local_binary_pattern(gray_image, P=points, R=radius, method="uniform")
    n_bins = points + 2
    hist, _ = np.histogram(
        lbp.ravel(),
        bins=np.arange(0, n_bins + 1),
        range=(0, n_bins),
    )
    return _l1_normalize(hist)


def extract_glcm_features(
    gray_image: np.ndarray,
    distances: tuple[int, ...] = (1, 2),
    angles: tuple[float, ...] = (
        0.0,
        np.pi / 4.0,
        np.pi / 2.0,
        3.0 * np.pi / 4.0,
    ),
    levels: int = 32,
) -> tuple[np.ndarray, dict[str, float]]:
    """
    Compute rotation-averaged GLCM texture descriptors (contrast, dissimilarity,
    homogeneity, energy, correlation) scaled to [0, 1] and L1-normalized.
    """
    quantized = np.floor(
        gray_image.astype(np.float32) * (levels / 256.0)
    ).astype(np.uint8)
    quantized = np.clip(quantized, 0, levels - 1)

    glcm = graycomatrix(
        quantized,
        distances=list(distances),
        angles=list(angles),
        levels=levels,
        symmetric=True,
        normed=True,
    )

    max_diff = float(levels - 1)
    contrast = graycoprops(glcm, "contrast").mean(axis=1) / (max_diff**2)
    dissimilarity = graycoprops(glcm, "dissimilarity").mean(axis=1) / max_diff
    homogeneity = graycoprops(glcm, "homogeneity").mean(axis=1)
    energy = graycoprops(glcm, "energy").mean(axis=1)
    correlation = (graycoprops(glcm, "correlation").mean(axis=1) + 1.0) / 2.0

    raw_features = np.concatenate(
        [
            np.clip(contrast, 0.0, 1.0),
            np.clip(dissimilarity, 0.0, 1.0),
            np.clip(homogeneity, 0.0, 1.0),
            np.clip(energy, 0.0, 1.0),
            np.clip(correlation, 0.0, 1.0),
        ]
    ).astype(np.float32)

    summary = {
        "contrast": round(float(contrast.mean()), 4),
        "dissimilarity": round(float(dissimilarity.mean()), 4),
        "homogeneity": round(float(homogeneity.mean()), 4),
        "energy": round(float(energy.mean()), 4),
        "correlation": round(float(graycoprops(glcm, "correlation").mean()), 4),
    }

    return _l1_normalize(raw_features), summary


def extract_features(
    preprocessed: PreprocessedImage,
    config: FeatureConfig | None = None,
    include_analytics: bool = False,
) -> ExtractedFeatures:
    """
    Extract global color (HSV 3D histogram) and texture (LBP + GLCM) signatures.

    Both color_vector and texture_vector are non-negative and L1-normalized
    independently, allowing exact dynamic weighting at query time for both
    Bhattacharyya and Euclidean (L2) distances.
    """
    cfg = config or FeatureConfig()

    color_vec = extract_hsv_histogram(preprocessed.hsv, bins=cfg.hsv_bins)
    lbp_vec = extract_lbp_histogram(
        preprocessed.gray,
        points=cfg.lbp_points,
        radius=cfg.lbp_radius,
    )
    glcm_vec, texture_summary = extract_glcm_features(
        preprocessed.gray,
        distances=cfg.glcm_distances,
        angles=cfg.glcm_angles,
        levels=cfg.glcm_levels,
    )

    texture_vec = _l1_normalize(
        np.concatenate(
            [
                cfg.lbp_subweight * lbp_vec,
                cfg.glcm_subweight * glcm_vec,
            ]
        )
    )

    combined_vec = _l1_normalize(
        np.concatenate(
            [
                cfg.default_color_weight * color_vec,
                cfg.default_texture_weight * texture_vec,
            ]
        )
    )

    hsv_chart = (
        extract_hsv_chart_distributions(preprocessed.hsv)
        if include_analytics
        else None
    )

    return ExtractedFeatures(
        color_vector=color_vec,
        texture_vector=texture_vec,
        combined_vector=combined_vec,
        hsv_chart_data=hsv_chart,
        texture_summary=texture_summary if include_analytics else None,
    )
