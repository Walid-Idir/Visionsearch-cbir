"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { ControlPanel } from "@/components/ControlPanel";
import { Dropzone } from "@/components/Dropzone";
import { Header } from "@/components/Header";
import { HsvChart } from "@/components/HsvChart";
import { IndexModal } from "@/components/IndexModal";
import { Lightbox } from "@/components/Lightbox";
import { ResultGrid } from "@/components/ResultGrid";
import {
  ApiError,
  fetchImageAsFile,
  fetchRandomImage,
  fetchStatus,
  searchImages,
  type DistanceMetric,
  type IndexStatusResponse,
  type SearchResponse,
  type SearchResultItem,
} from "@/lib/api";

interface ToastMessage {
  id: number;
  type: "error" | "success" | "info";
  text: string;
}

export default function HomePage() {
  // Backend & index state
  const [status, setStatus] = useState<IndexStatusResponse | null>(null);
  const [backendOffline, setBackendOffline] = useState(false);
  const [isRefreshingStatus, setIsRefreshingStatus] = useState(false);
  const [isIndexModalOpen, setIsIndexModalOpen] = useState(false);

  // Search controls
  const [metric, setMetric] = useState<DistanceMetric>("bhattacharyya");
  const [topN, setTopN] = useState<number>(12);
  const [colorWeight, setColorWeight] = useState<number>(0.7);

  // Query image state
  const [queryFile, setQueryFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [queryCategory, setQueryCategory] = useState<string | null>(null);

  // Search results & telemetry
  const [searchData, setSearchData] = useState<SearchResponse | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingRandom, setIsLoadingRandom] = useState(false);

  // Lightbox
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Toast notifications
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const prevRunningRef = useRef<boolean>(false);

  const showToast = useCallback(
    (type: ToastMessage["type"], text: string) => {
      setToast({ id: Date.now(), type, text });
    },
    []
  );

  // Auto-dismiss non-error toasts
  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(
      () => setToast(null),
      toast.type === "error" ? 7000 : 4000
    );
    return () => clearTimeout(timeout);
  }, [toast]);

  // Cleanup object URLs
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const loadStatus = useCallback(async (silent = false) => {
    if (!silent) setIsRefreshingStatus(true);
    try {
      const data = await fetchStatus();
      setStatus(data);
      setBackendOffline(false);

      const currentlyRunning = Boolean(data.indexing_progress?.is_running);
      if (prevRunningRef.current && !currentlyRunning) {
        if (data.indexing_progress?.status === "completed") {
          showToast(
            "success",
            `Index reconstruit : ${data.total_images.toLocaleString("fr-FR")} images prêtes.`
          );
        } else if (data.indexing_progress?.status === "failed") {
          showToast(
            "error",
            data.indexing_progress.error || "Échec de l'indexation."
          );
        }
      }
      prevRunningRef.current = currentlyRunning;
    } catch (err) {
      if (err instanceof ApiError && err.isOffline) {
        setBackendOffline(true);
      }
    } finally {
      if (!silent) setIsRefreshingStatus(false);
    }
  }, [showToast]);

  // Initial load
  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // Poll while indexing is running
  useEffect(() => {
    if (!status?.indexing_progress?.is_running) return;
    const interval = setInterval(() => {
      loadStatus(true);
    }, 900);
    return () => clearInterval(interval);
  }, [status?.indexing_progress?.is_running, loadStatus]);

  const executeSearch = useCallback(
    async (
      file: File,
      overrideParams?: {
        metric?: DistanceMetric;
        topN?: number;
        colorWeight?: number;
      }
    ) => {
      const activeMetric = overrideParams?.metric ?? metric;
      const activeTopN = overrideParams?.topN ?? topN;
      const activeColorWeight = overrideParams?.colorWeight ?? colorWeight;
      const activeTextureWeight = Number((1 - activeColorWeight).toFixed(3));

      setIsSearching(true);
      try {
        const res = await searchImages({
          file,
          metric: activeMetric,
          topN: activeTopN,
          colorWeight: activeColorWeight,
          textureWeight: activeTextureWeight,
        });
        setSearchData(res);
        setBackendOffline(false);
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.isOffline) setBackendOffline(true);
          showToast("error", err.message);
        } else {
          showToast("error", "Une erreur inattendue est survenue lors de la recherche.");
        }
      } finally {
        setIsSearching(false);
      }
    },
    [metric, topN, colorWeight, showToast]
  );

  // Re-run search automatically (debounced) when controls change while a query image is loaded
  const isFirstParamRender = useRef(true);
  useEffect(() => {
    if (isFirstParamRender.current) {
      isFirstParamRender.current = false;
      return;
    }
    if (!queryFile || !status?.indexed) return;
    const timer = setTimeout(() => {
      executeSearch(queryFile, { metric, topN, colorWeight });
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metric, topN, colorWeight]);

  const handleFileSelected = useCallback(
    (file: File, category: string | null = null) => {
      const objectUrl = URL.createObjectURL(file);
      setPreviewUrl(objectUrl);
      setQueryFile(file);
      setQueryCategory(category);
      if (status?.indexed) {
        executeSearch(file);
      } else {
        showToast(
          "info",
          "Image chargée. Indexez un dataset pour lancer la recherche."
        );
      }
    },
    [executeSearch, showToast, status?.indexed]
  );

  const handleRandomImage = useCallback(async () => {
    setIsLoadingRandom(true);
    try {
      const randomMeta = await fetchRandomImage();
      const file = await fetchImageAsFile(
        randomMeta.static_url,
        randomMeta.filename
      );
      handleFileSelected(file, randomMeta.category);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.isOffline) setBackendOffline(true);
        showToast("error", err.message);
      } else {
        showToast("error", "Impossible de récupérer une image aléatoire.");
      }
    } finally {
      setIsLoadingRandom(false);
    }
  }, [handleFileSelected, showToast]);

  const handleSearchSimilarFromResult = useCallback(
    async (item: SearchResultItem) => {
      setIsSearching(true);
      try {
        const file = await fetchImageAsFile(item.static_url, item.filename);
        const objectUrl = URL.createObjectURL(file);
        setPreviewUrl(objectUrl);
        setQueryFile(file);
        setQueryCategory(item.category);
        await executeSearch(file);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        setIsSearching(false);
        showToast(
          "error",
          err instanceof ApiError
            ? err.message
            : "Impossible de charger cette image comme requête."
        );
      }
    },
    [executeSearch, showToast]
  );

  const handleClearQuery = useCallback(() => {
    setQueryFile(null);
    setPreviewUrl(null);
    setQueryCategory(null);
    setSearchData(null);
    setLightboxIndex(null);
  }, []);

  const canSearch = Boolean(status?.indexed) && !backendOffline;

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        status={status}
        backendOffline={backendOffline}
        onOpenIndexModal={() => setIsIndexModalOpen(true)}
        onRefreshStatus={() => loadStatus(false)}
        isRefreshing={isRefreshingStatus}
      />

      {/* Alert Banners for Offline / Empty Index */}
      <div className="mx-auto w-full max-w-[1440px] px-4 pt-4 sm:px-6 lg:px-8">
        {backendOffline && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>
                Le backend FastAPI est inaccessible sur{" "}
                <code className="rounded bg-rose-950/70 px-1.5 py-0.5 font-mono">
                  http://localhost:8000
                </code>
                . Démarrez Uvicorn pour activer la recherche visuelle.
              </span>
            </div>
            <button
              type="button"
              onClick={() => loadStatus(false)}
              className="rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1 font-medium text-rose-100 transition hover:bg-rose-500/30"
            >
              Réessayer
            </button>
          </div>
        )}

        {!backendOffline && status && !status.indexed && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                L&apos;index visuel est actuellement vide. Placez un dataset
                (Caltech 101 ou Clothing Dataset) dans{" "}
                <code className="rounded bg-amber-950/60 px-1.5 py-0.5 font-mono">
                  backend/data/
                </code>{" "}
                puis lancez l&apos;indexation.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsIndexModalOpen(true)}
              className="rounded-lg bg-amber-500 px-3 py-1 font-semibold text-slate-950 transition hover:bg-amber-400"
            >
              Indexer maintenant
            </button>
          </div>
        )}
      </div>

      {/* Main Dashboard Grid */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-12 pt-2 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Sidebar: Control Panel */}
          <div className="lg:col-span-3">
            <div className="lg:sticky lg:top-[84px]">
              <ControlPanel
                metric={metric}
                onMetricChange={setMetric}
                topN={topN}
                onTopNChange={setTopN}
                colorWeight={colorWeight}
                onColorWeightChange={setColorWeight}
                disabled={backendOffline}
              />
            </div>
          </div>

          {/* Right Workspace: Query + Analytics + Results */}
          <div className="space-y-6 lg:col-span-9">
            {/* Top row: Dropzone + HSV Analytics */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div className="xl:col-span-5">
                <Dropzone
                  previewUrl={previewUrl}
                  queryLabel={queryFile?.name ?? null}
                  queryCategory={queryCategory}
                  queryDimensions={
                    searchData?.query_info
                      ? {
                          width: searchData.query_info.width,
                          height: searchData.query_info.height,
                        }
                      : null
                  }
                  isSearching={isSearching}
                  isLoadingRandom={isLoadingRandom}
                  canSearch={canSearch}
                  onFileSelected={(file) => handleFileSelected(file, null)}
                  onRandomImage={handleRandomImage}
                  onClear={handleClearQuery}
                  onTriggerSearch={() => queryFile && executeSearch(queryFile)}
                />
              </div>

              <div className="xl:col-span-7">
                <HsvChart
                  histogram={searchData?.hsv_histogram ?? null}
                  textureSummary={searchData?.query_info?.texture_summary ?? null}
                  inferenceTimeMs={searchData?.inference_time_ms ?? null}
                  vectorSearchMs={searchData?.vector_search_ms ?? null}
                  isLoading={isSearching}
                />
              </div>
            </div>

            {/* Bottom row: Results Grid */}
            <ResultGrid
              results={searchData?.results ?? []}
              isLoading={isSearching}
              expectedCount={topN}
              metric={metric}
              onSelectResult={(item) => {
                const idx =
                  searchData?.results.findIndex(
                    (r) => r.id === item.id && r.rank === item.rank
                  ) ?? -1;
                if (idx >= 0) setLightboxIndex(idx);
              }}
              onSearchSimilar={handleSearchSimilarFromResult}
            />
          </div>
        </div>
      </main>

      {/* Modals */}
      <Lightbox
        items={searchData?.results ?? []}
        activeIndex={lightboxIndex}
        metric={metric}
        onClose={() => setLightboxIndex(null)}
        onNavigate={(idx) => setLightboxIndex(idx)}
        onSearchSimilar={handleSearchSimilarFromResult}
      />

      <IndexModal
        isOpen={isIndexModalOpen}
        status={status}
        onClose={() => setIsIndexModalOpen(false)}
        onIndexingStarted={() => {
          showToast("info", "Indexation lancée en arrière-plan…");
          loadStatus(true);
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md transition-all duration-200">
          <div
            className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-xs shadow-2xl backdrop-blur-xl ${
              toast.type === "error"
                ? "border-rose-500/40 bg-rose-950/90 text-rose-100"
                : toast.type === "success"
                  ? "border-emerald-500/40 bg-emerald-950/90 text-emerald-100"
                  : "border-indigo-500/40 bg-slate-900/95 text-slate-100"
            }`}
          >
            {toast.type === "error" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            ) : toast.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
            )}
            <span className="leading-relaxed">{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-1 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
