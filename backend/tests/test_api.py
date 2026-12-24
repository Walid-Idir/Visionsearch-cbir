"""End-to-end verification tests for the CBIR pipeline and FastAPI endpoints."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.features import FeatureConfig, extract_features
from app.core.preprocessing import load_image_from_path, preprocess_image
from app.main import app


def run_verification() -> None:
    print("1) Checking FastAPI lifespan & /api/status ...")
    with TestClient(app) as client:
        status_res = client.get("/api/status")
        assert status_res.status_code == 200, status_res.text
        status_data = status_res.json()
        assert status_data["indexed"] is True, "Index should be loaded"
        assert status_data["total_images"] >= 60, f"Unexpected count: {status_data}"
        assert status_data["feature_dimensions"]["color"] == 288
        assert status_data["feature_dimensions"]["texture"] == 28
        assert status_data["feature_dimensions"]["total"] == 316
        print(
            f"   OK: {status_data['total_images']} images indexed "
            f"({status_data['categories_count']} categories, "
            f"{status_data['feature_dimensions']['total']}D vectors)"
        )

        print("2) Checking /api/random-image and static file serving ...")
        rand_res = client.get("/api/random-image")
        assert rand_res.status_code == 200, rand_res.text
        rand_img = rand_res.json()
        static_res = client.get(rand_img["static_url"])
        assert static_res.status_code == 200, f"Static URL failed: {rand_img['static_url']}"
        img_bytes = static_res.content
        assert len(img_bytes) > 100
        print(f"   OK: Random image '{rand_img['filename']}' ({rand_img['category']}) served ({len(img_bytes)} bytes)")

        print("3) Checking /api/search with Bhattacharyya & Euclidean metrics ...")
        for metric in ("bhattacharyya", "euclidean"):
            search_res = client.post(
                "/api/search",
                files={"file": (rand_img["filename"], img_bytes, "image/jpeg")},
                data={
                    "metric": metric,
                    "top_n": "8",
                    "color_weight": "0.7",
                    "texture_weight": "0.3",
                },
            )
            assert search_res.status_code == 200, search_res.text
            payload = search_res.json()
            assert len(payload["results"]) == 8
            top1 = payload["results"][0]
            assert top1["id"] == rand_img["id"], (
                f"Expected exact query image at rank #1 for {metric}, got {top1}"
            )
            assert top1["similarity"] >= 99.5, f"Expected ~100% self-similarity, got {top1}"
            assert top1["distance"] <= 1e-3, f"Expected ~0 self-distance, got {top1}"

            # Verify distances are strictly non-decreasing
            distances = [r["distance"] for r in payload["results"]]
            assert distances == sorted(distances), f"Unsorted distances: {distances}"

            # Verify category coherence in top-5
            same_cat = sum(
                1 for r in payload["results"][:5] if r["category"] == rand_img["category"]
            )
            assert same_cat >= 4, (
                f"Low category precision for {metric}: {same_cat}/5 in {rand_img['category']}"
            )

            # Verify HSV histogram payload for Recharts
            hist = payload["hsv_histogram"]
            assert len(hist["hue"]) == 18
            assert len(hist["saturation"]) == 12
            assert len(hist["value"]) == 12
            assert len(hist["combined"]) == 12

            print(
                f"   OK [{metric}]: top-1={top1['filename']} ({top1['similarity']}%), "
                f"top-5 precision={same_cat}/5, inference={payload['inference_time_ms']}ms "
                f"(NumPy={payload['vector_search_ms']}ms)"
            )

        print("4) Checking dynamic weights (color-only vs texture-only) ...")
        for cw, tw in ((1.0, 0.0), (0.0, 1.0)):
            res = client.post(
                "/api/search",
                files={"file": (rand_img["filename"], img_bytes, "image/jpeg")},
                data={
                    "metric": "bhattacharyya",
                    "top_n": "4",
                    "color_weight": str(cw),
                    "texture_weight": str(tw),
                },
            )
            assert res.status_code == 200, res.text
            data = res.json()
            assert data["weights"]["color"] == cw
            assert data["weights"]["texture"] == tw
            assert data["results"][0]["id"] == rand_img["id"]
        print("   OK: Dynamic weight normalization verified.")

        print("5) Checking feature L1 normalization invariants directly ...")
        sample_path = BACKEND_DIR / "data" / rand_img["relative_path"]
        bgr = load_image_from_path(sample_path)
        prep = preprocess_image(bgr)
        feats = extract_features(prep, FeatureConfig(), include_analytics=True)
        assert np.isclose(feats.color_vector.sum(), 1.0, atol=1e-5)
        assert np.isclose(feats.texture_vector.sum(), 1.0, atol=1e-5)
        assert np.all(feats.color_vector >= 0.0)
        assert np.all(feats.texture_vector >= 0.0)
        print("   OK: Feature vectors are non-negative and L1-normalized.")

    print("\nALL BACKEND VERIFICATION CHECKS PASSED!")


if __name__ == "__main__":
    run_verification()
