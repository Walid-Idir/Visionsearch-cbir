"""FastAPI backend for Content-Based Image Retrieval (CBIR)."""

from __future__ import annotations

import logging
import threading
from contextlib import asynccontextmanager
from dataclasses import asdict
from pathlib import Path
from typing import Any, Literal

from fastapi import (
    BackgroundTasks,
    FastAPI,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from app.core.features import FeatureConfig
from app.core.indexer import (
    DEFAULT_DATA_DIR,
    DEFAULT_INDEX_DIR,
    build_index,
    list_available_datasets,
)
from app.core.search import DistanceMetric, VisualSearchEngine

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("cbir.api")

# Ensure base directories exist before mounting StaticFiles
DEFAULT_DATA_DIR.mkdir(parents=True, exist_ok=True)
DEFAULT_INDEX_DIR.mkdir(parents=True, exist_ok=True)

search_engine = VisualSearchEngine(index_dir=DEFAULT_INDEX_DIR)


class IndexingJobTracker:
    """Thread-safe tracker for background dataset indexing jobs."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.state: dict[str, Any] = {
            "is_running": False,
            "status": "idle",  # idle | running | completed | failed
            "dataset_path": None,
            "processed": 0,
            "total": 0,
            "percentage": 0.0,
            "current_file": None,
            "error": None,
            "last_result": None,
        }

    def try_start(self, dataset_path: str) -> bool:
        with self._lock:
            if self.state["is_running"]:
                return False
            self.state.update(
                {
                    "is_running": True,
                    "status": "running",
                    "dataset_path": dataset_path,
                    "processed": 0,
                    "total": 0,
                    "percentage": 0.0,
                    "current_file": None,
                    "error": None,
                }
            )
            return True

    def update_progress(self, processed: int, total: int, filename: str) -> None:
        pct = round((processed / total) * 100.0, 1) if total > 0 else 0.0
        with self._lock:
            self.state["processed"] = processed
            self.state["total"] = total
            self.state["percentage"] = pct
            self.state["current_file"] = filename

    def mark_completed(self, result_dict: dict[str, Any]) -> None:
        with self._lock:
            self.state.update(
                {
                    "is_running": False,
                    "status": "completed",
                    "percentage": 100.0,
                    "current_file": None,
                    "error": None,
                    "last_result": result_dict,
                }
            )

    def mark_failed(self, error_msg: str) -> None:
        with self._lock:
            self.state.update(
                {
                    "is_running": False,
                    "status": "failed",
                    "current_file": None,
                    "error": error_msg,
                }
            )

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            return dict(self.state)


indexing_tracker = IndexingJobTracker()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    loaded = search_engine.load()
    if loaded:
        logger.info(
            "Index CBIR chargé : %d images (%s)",
            len(search_engine.images),
            search_engine.metadata.get("dataset_name"),
        )
    else:
        logger.info("Aucun index existant trouvé dans %s.", DEFAULT_INDEX_DIR)
    yield


app = FastAPI(
    title="VisionSearch CBIR API",
    description=(
        "API de recherche d'images par similarité visuelle (CBIR) basée sur "
        "l'histogramme couleur HSV et les descripteurs de texture LBP + GLCM."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_origin_regex=r"^http://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve dataset images statically from backend/data
app.mount(
    "/static/images",
    StaticFiles(directory=str(DEFAULT_DATA_DIR)),
    name="static_images",
)


class IndexRequest(BaseModel):
    dataset_path: str | None = Field(
        default=None,
        description=(
            "Chemin absolu ou relatif (par rapport à backend/data/) du dossier "
            "à indexer. Vide pour indexer tout backend/data/."
        ),
    )
    image_size: int = Field(default=256, ge=64, le=1024)
    sync: bool = Field(
        default=False,
        description="Si True, attend la fin de l'indexation avant de répondre.",
    )


def _resolve_dataset_path(raw_path: str | None) -> Path:
    if not raw_path or raw_path.strip() in {"", "."}:
        return DEFAULT_DATA_DIR.resolve()

    candidate = Path(raw_path.strip())
    if candidate.is_absolute():
        return candidate.resolve()

    # Check relative to backend/data first, then relative to backend/
    in_data = (DEFAULT_DATA_DIR / candidate).resolve()
    if in_data.exists():
        return in_data

    in_backend = (DEFAULT_DATA_DIR.parent / candidate).resolve()
    if in_backend.exists():
        return in_backend

    return in_data


def _run_indexing_job(dataset_path: Path, image_size: int) -> None:
    try:
        config = FeatureConfig(image_size=(image_size, image_size))
        result = build_index(
            dataset_dir=dataset_path,
            index_dir=DEFAULT_INDEX_DIR,
            data_root=DEFAULT_DATA_DIR,
            config=config,
            show_progress=False,
            progress_callback=indexing_tracker.update_progress,
        )
        search_engine.load()
        indexing_tracker.mark_completed(asdict(result))
        logger.info(
            "Indexation terminée : %d images en %.2fs",
            result.indexed_count,
            result.elapsed_seconds,
        )
    except Exception as exc:
        logger.exception("Échec de l'indexation pour %s", dataset_path)
        indexing_tracker.mark_failed(str(exc))


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    return {"status": "ok", "indexed": search_engine.is_loaded}


@app.post("/api/reload")
def reload_index() -> dict[str, Any]:
    """Hot-reload persisted features.npz & metadata.json from disk into memory."""
    loaded = search_engine.load()
    return {
        "reloaded": loaded,
        "index_status": search_engine.get_status(),
    }


@app.get("/api/status")
def get_status() -> dict[str, Any]:
    """Return index status, feature vector dimensions, datasets, and indexing progress."""
    status_info = search_engine.get_status()
    status_info["available_datasets"] = list_available_datasets(DEFAULT_DATA_DIR)
    status_info["data_directory"] = str(DEFAULT_DATA_DIR.resolve())
    status_info["indexing_progress"] = indexing_tracker.snapshot()
    return status_info


@app.post("/api/index", status_code=status.HTTP_202_ACCEPTED)
def trigger_indexing(
    payload: IndexRequest,
    background_tasks: BackgroundTasks,
) -> dict[str, Any]:
    """Start or rebuild the visual index for a dataset directory."""
    dataset_path = _resolve_dataset_path(payload.dataset_path)
    if not dataset_path.exists() or not dataset_path.is_dir():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dossier de dataset introuvable : {dataset_path}",
        )

    if not indexing_tracker.try_start(str(dataset_path)):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Une indexation est déjà en cours. Veuillez patienter.",
        )

    if payload.sync:
        _run_indexing_job(dataset_path, payload.image_size)
        snapshot = indexing_tracker.snapshot()
        if snapshot["status"] == "failed":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=snapshot["error"] or "Erreur pendant l'indexation.",
            )
        return {
            "message": "Indexation terminée avec succès.",
            "status": "completed",
            "indexing_progress": snapshot,
            "index_status": search_engine.get_status(),
        }

    background_tasks.add_task(_run_indexing_job, dataset_path, payload.image_size)
    return {
        "message": f"Indexation lancée en arrière-plan pour {dataset_path.name}.",
        "status": "running",
        "dataset_path": str(dataset_path),
        "indexing_progress": indexing_tracker.snapshot(),
    }


@app.post("/api/search")
async def search_similar_images(
    file: UploadFile = File(..., description="Image requête (.jpg, .jpeg, .png, .webp)"),
    metric: DistanceMetric = Form("bhattacharyya"),
    top_n: int = Form(12, ge=1, le=50),
    color_weight: float = Form(0.7, ge=0.0, le=1.0),
    texture_weight: float = Form(0.3, ge=0.0, le=1.0),
) -> dict[str, Any]:
    """Search for the top-N visually similar images from an uploaded image."""
    if not search_engine.is_loaded:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="L'index est vide. Veuillez d'abord indexer un dataset.",
        )

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Le fichier uploadé est vide.",
        )

    try:
        return search_engine.search_from_bytes(
            image_bytes=raw_bytes,
            filename=file.filename or "query.jpg",
            metric=metric,
            top_n=top_n,
            color_weight=color_weight,
            texture_weight=texture_weight,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@app.get("/api/random-image")
def get_random_image() -> dict[str, Any]:
    """Return a random indexed image to quickly test similarity search."""
    try:
        return search_engine.get_random_image()
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@app.get("/api/images/{image_id}")
def get_indexed_image_file(image_id: int) -> FileResponse:
    """Fallback image serving endpoint for datasets indexed outside backend/data/."""
    meta = search_engine.get_image_metadata(image_id)
    if meta is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Image #{image_id} introuvable dans l'index.",
        )

    abs_path = Path(meta["absolute_path"])
    if not abs_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Le fichier image original est introuvable sur le disque.",
        )

    return FileResponse(path=str(abs_path))
