# VisionSearch CBIR — Recherche d'Images par Similarité Visuelle

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?style=flat-square&logo=fastapi&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=next.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![OpenCV](https://img.shields.io/badge/OpenCV-Computer%20Vision-5C3EE8?style=flat-square&logo=opencv&logoColor=white)

Application web full-stack de **recherche d'images par contenu visuel (CBIR — Content-Based Image Retrieval)** basée sur des descripteurs classiques de **couleur (Histogramme HSV 3D)** et de **texture (LBP uniforme + GLCM)**, propulsée par un moteur vectorisé **NumPy / FastAPI** et une interface d'analyse interactive **Next.js 15 + Recharts**.

> **Réalisateurs :** Walid Idir & Iliass Mouhtad — *École Marocaine des Sciences de l'Ingénieur (EMSI)*

---

## Fonctionnalités Clés

- **Pipeline Computer Vision complet (4 phases)** : prétraitement `256×256`, extraction couleur/texture `316D`, indexation parallèle multi-cœurs (`ProcessPoolExecutor`) et recherche vectorisée en mémoire.
- **Pondération dynamique Couleur / Texture** : matrices `color_features` (`288D`) et `texture_features` (`28D`) stockées séparément dans `features.npz`, permettant d'ajuster $w_c + w_t = 1$ en temps réel **sans réindexer**.
- **Deux métriques de distance vectorisées** : **Distance de Bhattacharyya** et **Distance Euclidienne (L2)** avec sélection Top-N en $O(N)$ (`np.argpartition`).
- **Interface Pro Next.js 15** : Drag & Drop, test sur image aléatoire, graphique interactif **Recharts** de l'histogramme HSV (`Teinte H`, `H/S/V`, `Sat & Val`), métriques GLCM, Lightbox plein écran avec navigation clavier, recherche rebouclée (*« Similaires »*) et modal d'indexation avec barre de progression.
- **Compatible multi-datasets** : **Caltech 101** (`9 144` images), **Clothing Dataset Kaggle** (`images.csv` ou sous-dossiers) et jeu de démonstration inclus (`60` images).

---

## Architecture du Projet

```text
image-similarity-search/
├── backend/
│   ├── data/
│   │   └── demo_collection/       # Jeu de démonstration (60 images, 6 classes)
│   ├── index/                     # features.npz + metadata.json (générés à l'indexation)
│   ├── app/
│   │   ├── main.py                # API FastAPI, CORS & montage statique /static/images
│   │   └── core/
│   │       ├── preprocessing.py   # Décodage robuste, resize 256×256, BGR → HSV & Gray
│   │       ├── features.py        # Histogramme HSV 3D (288D) + LBP (18D) + GLCM (10D)
│   │       ├── indexer.py         # Parcours récursif multi-cœurs & persistance .npz/.json
│   │       └── search.py          # Recherche vectorisée NumPy (Bhattacharyya & Euclidienne)
│   ├── scripts/
│   │   ├── index_dataset.py       # Script CLI d'indexation avec progression tqdm
│   │   ├── download_caltech101.py # Téléchargement et extraction automatiques de Caltech 101
│   │   └── generate_demo_dataset.py
│   ├── tests/
│   │   └── test_api.py            # Tests automatisés du pipeline et des endpoints FastAPI
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/                   # layout.tsx, globals.css, page.tsx
│   │   ├── components/            # Header, ControlPanel, Dropzone, HsvChart, ResultGrid, Lightbox, IndexModal
│   │   └── lib/api.ts             # Client API TypeScript typé
│   ├── next.config.ts
│   └── package.json
└── README.md
```

---

## Descripteurs & Performances mesurées (Caltech 101)

| Composant | Paramètres | Dimensions |
| :--- | :--- | :---: |
| **Couleur — HSV 3D** | `8 × 12 × 3` bins, normalisation L1 | `288D` |
| **Texture — LBP uniforme** | `P = 16`, `R = 2`, normalisation L1 | `18D` |
| **Texture — GLCM** | `d ∈ {1, 2}`, 4 angles, 32 niveaux (5 propriétés) | `10D` |
| **Signature globale** | Stockage séparé (`float32` compressé) | **`316D`** |

### Benchmark sur Caltech 101 (`9 144` images, `102` classes, CPU uniquement)

| Métrique (poids 70/30) | Indexation (8 CPU) | Latence médiane NumPy | Précision@1 | Précision@5 | Gain vs hasard (~1 %) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Bhattacharyya** | `3 min 21 s` (~47 img/s) | **`0,64 ms`** | `28,0 %` | **`29,3 %`** | `×29` |
| **Euclidienne (L2)** | `3 min 21 s` (~47 img/s) | **`0,70 ms`** | `28,7 %` | `25,0 %` | `×25` |

---

## Installation & Lancement Rapide

### Prérequis
- **Python 3.10+**
- **Node.js 18.18+ / 20+** et **npm**

### 1. Backend (FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1    # Linux/macOS : source .venv/bin/activate
pip install -r requirements.txt
```

#### Indexer un dataset
- **Option A — Dataset de démonstration inclus (rapide, ~4 s) :**
```bash
python scripts/index_dataset.py --dataset data/demo_collection
```
- **Option B — Télécharger et indexer Caltech 101 (`9 144` images) :**
```bash
python scripts/download_caltech101.py
python scripts/index_dataset.py --dataset data/caltech-101
```
- **Option C — Clothing Dataset (Kaggle)** : placez le dossier extrait dans `backend/data/clothing-dataset/` puis lancez `python scripts/index_dataset.py --dataset data/clothing-dataset` (ou via le bouton **« Gérer l'index »** dans l'interface).

#### Démarrer l'API FastAPI
```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
- Swagger UI : `http://localhost:8000/docs`

### 2. Frontend (Next.js 15)

Dans un second terminal :
```bash
cd frontend
npm install
npm run dev
```
Ouvrez **[http://localhost:3000](http://localhost:3000)** dans votre navigateur.

---

## Endpoints API

| Méthode | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/status` | Nombre d'images indexées, dataset actif, dimensions des vecteurs, datasets détectés et avancement |
| `POST` | `/api/index` | Lance la (re)construction d'un index en tâche de fond (`dataset_path`, `image_size`) |
| `POST` | `/api/search` | Recherche Top-N (`file`, `metric`, `top_n`, `color_weight`, `texture_weight`) + histogramme HSV + temps en ms |
| `GET` | `/api/random-image` | Retourne une image aléatoire de l'index pour tester en un clic |
| `POST` | `/api/reload` | Recharge l'index `.npz` / `.json` en mémoire sans redémarrer le serveur |
| `GET` | `/static/images/...` | Sert les fichiers images depuis `backend/data/` |
