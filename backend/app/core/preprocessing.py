"""Phase 1: Robust image loading, resizing, and color space conversion."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

SUPPORTED_EXTENSIONS: frozenset[str] = frozenset(
    {".jpg", ".jpeg", ".png", ".webp"}
)
DEFAULT_IMAGE_SIZE: tuple[int, int] = (256, 256)


@dataclass(frozen=True)
class PreprocessedImage:
    """Container for standardized image representations."""

    bgr: np.ndarray
    hsv: np.ndarray
    gray: np.ndarray
    original_width: int
    original_height: int
    target_size: tuple[int, int]


def is_supported_image(path: Path) -> bool:
    """Return True if the file path has a supported image extension."""
    return path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS


def _ensure_bgr(image: np.ndarray | None, source: str) -> np.ndarray:
    """Validate decoded OpenCV image and normalize channel count to 3-channel BGR."""
    if image is None or image.size == 0:
        raise ValueError(f"Impossible de décoder l'image : {source}")

    if image.ndim == 2:
        return cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)

    if image.ndim == 3:
        channels = image.shape[2]
        if channels == 3:
            return image
        if channels == 4:
            # Composite alpha channel onto a neutral dark/white background?
            # Standard BGRA -> BGR conversion preserves RGB content cleanly.
            return cv2.cvtColor(image, cv2.COLOR_BGRA2BGR)

    raise ValueError(f"Format d'image non supporté (shape={image.shape}) : {source}")


def load_image_from_path(path: Path | str) -> np.ndarray:
    """
    Robustly load an image from disk as 3-channel BGR uint8.

    Uses np.fromfile + cv2.imdecode to handle Unicode file paths cleanly on Windows.
    """
    file_path = Path(path)
    if not file_path.exists():
        raise FileNotFoundError(f"Fichier image introuvable : {file_path}")

    raw_bytes = np.fromfile(str(file_path), dtype=np.uint8)
    if raw_bytes.size == 0:
        raise ValueError(f"Fichier image vide : {file_path}")

    decoded = cv2.imdecode(raw_bytes, cv2.IMREAD_UNCHANGED)
    return _ensure_bgr(decoded, str(file_path))


def load_image_from_bytes(data: bytes, filename: str = "upload") -> np.ndarray:
    """Decode raw uploaded bytes into a 3-channel BGR uint8 image."""
    if not data:
        raise ValueError("Les données de l'image sont vides.")

    buffer = np.frombuffer(data, dtype=np.uint8)
    decoded = cv2.imdecode(buffer, cv2.IMREAD_UNCHANGED)
    return _ensure_bgr(decoded, filename)


def preprocess_image(
    image_bgr: np.ndarray,
    target_size: tuple[int, int] = DEFAULT_IMAGE_SIZE,
) -> PreprocessedImage:
    """
    Resize an image uniformly and convert it to HSV and Grayscale color spaces.

    Parameters
    ----------
    image_bgr:
        Input 3-channel BGR image (uint8).
    target_size:
        Target (width, height) dimensions, default (256, 256).
    """
    if image_bgr.dtype != np.uint8:
        image_bgr = np.clip(image_bgr, 0, 255).astype(np.uint8)

    orig_h, orig_w = image_bgr.shape[:2]
    target_w, target_h = target_size

    interpolation = (
        cv2.INTER_AREA
        if (orig_w > target_w or orig_h > target_h)
        else cv2.INTER_LINEAR
    )
    resized_bgr = cv2.resize(
        image_bgr,
        (target_w, target_h),
        interpolation=interpolation,
    )

    hsv = cv2.cvtColor(resized_bgr, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(resized_bgr, cv2.COLOR_BGR2GRAY)

    return PreprocessedImage(
        bgr=resized_bgr,
        hsv=hsv,
        gray=gray,
        original_width=int(orig_w),
        original_height=int(orig_h),
        target_size=(int(target_w), int(target_h)),
    )
