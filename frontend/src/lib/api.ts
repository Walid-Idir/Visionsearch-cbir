export type DistanceMetric = "bhattacharyya" | "euclidean";

export interface FeatureDimensions {
  color: number;
  texture: number;
  total: number;
}

export interface AvailableDataset {
  name: string;
  path: string;
  relative_path: string;
  image_count: number;
}

export interface IndexingProgress {
  is_running: boolean;
  status: "idle" | "running" | "completed" | "failed";
  dataset_path: string | null;
  processed: number;
  total: number;
  percentage: number;
  current_file: string | null;
  error: string | null;
  last_result: {
    dataset_name: string;
    indexed_count: number;
    total_found: number;
    categories_count: number;
    elapsed_seconds: number;
  } | null;
}

export interface IndexStatusResponse {
  indexed: boolean;
  total_images: number;
  active_dataset: string | null;
  dataset_path: string | null;
  categories_count: number;
  categories: string[];
  created_at: string | null;
  feature_dimensions: FeatureDimensions;
  available_datasets: AvailableDataset[];
  data_directory: string;
  indexing_progress: IndexingProgress;
}

export interface HueBin {
  bin: string;
  range: string;
  value: number;
  color: string;
}

export interface ScalarBin {
  bin: string;
  range: string;
  value: number;
}

export interface CombinedHsvBin {
  bin: string;
  hue: number;
  saturation: number;
  value: number;
}

export interface HsvHistogramData {
  hue: HueBin[];
  saturation: ScalarBin[];
  value: ScalarBin[];
  combined: CombinedHsvBin[];
}

export interface TextureSummary {
  contrast: number;
  dissimilarity: number;
  homogeneity: number;
  energy: number;
  correlation: number;
}

export interface SearchResultItem {
  rank: number;
  id: number;
  filename: string;
  relative_path: string;
  static_url: string;
  category: string;
  width: number;
  height: number;
  distance: number;
  similarity: number;
}

export interface SearchResponse {
  metric: DistanceMetric;
  top_n: number;
  weights: {
    color: number;
    texture: number;
  };
  inference_time_ms: number;
  vector_search_ms: number;
  total_indexed: number;
  query_info: {
    filename: string;
    width: number;
    height: number;
    texture_summary: TextureSummary | null;
  };
  hsv_histogram: HsvHistogramData;
  results: SearchResultItem[];
}

export interface RandomImageResponse {
  id: number;
  filename: string;
  relative_path: string;
  static_url: string;
  category: string;
  width: number;
  height: number;
}

export interface TriggerIndexResponse {
  message: string;
  status: string;
  dataset_path?: string;
  indexing_progress: IndexingProgress;
}

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/$/, "");

export function getImageUrl(staticUrl: string): string {
  if (staticUrl.startsWith("http://") || staticUrl.startsWith("https://")) {
    return staticUrl;
  }
  const normalized = staticUrl.startsWith("/") ? staticUrl : `/${staticUrl}`;
  return `${API_BASE_URL}${normalized}`;
}

export class ApiError extends Error {
  status: number;
  isOffline: boolean;

  constructor(message: string, status = 0, isOffline = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.isOffline = isOffline;
  }
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let detail = `Erreur serveur (${response.status})`;
    try {
      const data = await response.json();
      if (typeof data?.detail === "string") {
        detail = data.detail;
      }
    } catch {
      // Ignore JSON parsing error
    }
    throw new ApiError(detail, response.status, false);
  }
  return response.json() as Promise<T>;
}

async function safeFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new ApiError(
      `Impossible de joindre le backend FastAPI (${API_BASE_URL}). Vérifiez que le serveur Uvicorn est démarré.`,
      0,
      true
    );
  }
}

export async function fetchStatus(): Promise<IndexStatusResponse> {
  const res = await safeFetch(`${API_BASE_URL}/api/status`, {
    cache: "no-store",
  });
  return handleResponse<IndexStatusResponse>(res);
}

export async function triggerIndexing(params: {
  dataset_path?: string;
  image_size?: number;
  sync?: boolean;
}): Promise<TriggerIndexResponse> {
  const res = await safeFetch(`${API_BASE_URL}/api/index`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      dataset_path: params.dataset_path ?? null,
      image_size: params.image_size ?? 256,
      sync: params.sync ?? false,
    }),
  });
  return handleResponse<TriggerIndexResponse>(res);
}

export async function searchImages(params: {
  file: File;
  metric: DistanceMetric;
  topN: number;
  colorWeight: number;
  textureWeight: number;
}): Promise<SearchResponse> {
  const formData = new FormData();
  formData.append("file", params.file);
  formData.append("metric", params.metric);
  formData.append("top_n", String(params.topN));
  formData.append("color_weight", String(params.colorWeight));
  formData.append("texture_weight", String(params.textureWeight));

  const res = await safeFetch(`${API_BASE_URL}/api/search`, {
    method: "POST",
    body: formData,
  });
  return handleResponse<SearchResponse>(res);
}

export async function fetchRandomImage(): Promise<RandomImageResponse> {
  const res = await safeFetch(`${API_BASE_URL}/api/random-image`, {
    cache: "no-store",
  });
  return handleResponse<RandomImageResponse>(res);
}

export async function fetchImageAsFile(
  staticUrl: string,
  filename: string
): Promise<File> {
  const url = getImageUrl(staticUrl);
  const res = await safeFetch(url);
  if (!res.ok) {
    throw new ApiError(
      `Impossible de charger l'image source (${res.status}).`,
      res.status
    );
  }
  const blob = await res.blob();
  const mimeType = blob.type || "image/jpeg";
  return new File([blob], filename, { type: mimeType });
}
