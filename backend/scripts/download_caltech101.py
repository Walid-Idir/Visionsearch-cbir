"""Download and extract the official Caltech 101 dataset into backend/data/caltech-101."""

from __future__ import annotations

import argparse
import shutil
import tarfile
import urllib.request
import zipfile
from pathlib import Path

from tqdm import tqdm

BACKEND_DIR = Path(__file__).resolve().parents[1]
DEFAULT_TARGET_DIR = BACKEND_DIR / "data" / "caltech-101"

CALTECH101_URLS = [
    "https://data.caltech.edu/records/mzrjq-6wc02/files/caltech-101.zip?download=1",
]


def download_file(url: str, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0 (VisionSearch-CBIR/1.0)"},
    )
    with urllib.request.urlopen(req, timeout=60) as response:
        total_size = int(response.headers.get("Content-Length", 0))
        with (
            destination.open("wb") as out_file,
            tqdm(
                total=total_size if total_size > 0 else None,
                unit="B",
                unit_scale=True,
                unit_divisor=1024,
                desc="Téléchargement Caltech 101",
            ) as pbar,
        ):
            while True:
                chunk = response.read(1024 * 256)
                if not chunk:
                    break
                out_file.write(chunk)
                pbar.update(len(chunk))


def download_and_extract_caltech101(target_dir: Path = DEFAULT_TARGET_DIR) -> int:
    target_dir = target_dir.resolve()
    tmp_dir = target_dir.parent / "_tmp_caltech101"
    zip_path = tmp_dir / "caltech-101.zip"

    if target_dir.exists() and any(target_dir.rglob("*.jpg")):
        existing = sum(1 for _ in target_dir.rglob("*.jpg"))
        print(f"Caltech 101 déjà présent dans {target_dir} ({existing} images).")
        return existing

    tmp_dir.mkdir(parents=True, exist_ok=True)
    try:
        print(f"Téléchargement depuis {CALTECH101_URLS[0]} ...")
        download_file(CALTECH101_URLS[0], zip_path)

        print("Extraction de caltech-101.zip ...")
        with zipfile.ZipFile(zip_path, "r") as zf:
            tar_member = next(
                (m for m in zf.namelist() if m.endswith("101_ObjectCategories.tar.gz")),
                None,
            )
            if tar_member is None:
                raise RuntimeError("101_ObjectCategories.tar.gz introuvable dans l'archive.")
            extracted_tar = Path(zf.extract(tar_member, path=tmp_dir))

        print("Extraction de 101_ObjectCategories.tar.gz ...")
        target_dir.mkdir(parents=True, exist_ok=True)
        with tarfile.open(extracted_tar, "r:gz") as tf:
            members = tf.getmembers()
            for member in tqdm(members, desc="Extraction images", unit="file"):
                if not member.isfile():
                    continue
                parts = Path(member.name).parts
                # Strip leading "101_ObjectCategories/" folder so categories sit directly under caltech-101/
                if len(parts) >= 2 and parts[0] == "101_ObjectCategories":
                    rel_parts = parts[1:]
                else:
                    rel_parts = parts
                if not rel_parts or any(p in {"..", ""} for p in rel_parts):
                    continue
                if rel_parts[-1].startswith("."):
                    continue
                dest = target_dir.joinpath(*rel_parts)
                dest.parent.mkdir(parents=True, exist_ok=True)
                src_f = tf.extractfile(member)
                if src_f is not None:
                    with src_f, dest.open("wb") as dst_f:
                        shutil.copyfileobj(src_f, dst_f)

        count = sum(1 for p in target_dir.rglob("*") if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"})
        print(f"Extraction terminée : {count} images dans {target_dir}")
        return count
    finally:
        if tmp_dir.exists():
            shutil.rmtree(tmp_dir, ignore_errors=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Télécharge et extrait Caltech 101.")
    parser.add_argument("--target", type=Path, default=DEFAULT_TARGET_DIR)
    args = parser.parse_args()
    download_and_extract_caltech101(args.target)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
