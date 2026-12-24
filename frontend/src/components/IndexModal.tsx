"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FolderSearch,
  Loader2,
  Play,
  X,
} from "lucide-react";
import {
  triggerIndexing,
  type IndexStatusResponse,
  ApiError,
} from "@/lib/api";

interface IndexModalProps {
  isOpen: boolean;
  status: IndexStatusResponse | null;
  onClose: () => void;
  onIndexingStarted: () => void;
}

export function IndexModal({
  isOpen,
  status,
  onClose,
  onIndexingStarted,
}: IndexModalProps) {
  const [selectedPath, setSelectedPath] = useState<string>("");
  const [imageSize, setImageSize] = useState<number>(256);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const progress = status?.indexing_progress;
  const isRunning = Boolean(progress?.is_running);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      if (!selectedPath && status?.available_datasets?.length) {
        setSelectedPath(status.available_datasets[0].relative_path);
      }
    }
  }, [isOpen, selectedPath, status?.available_datasets]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      await triggerIndexing({
        dataset_path: selectedPath.trim() || undefined,
        image_size: imageSize,
        sync: false,
      });
      onIndexingStarted();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : "Impossible de lancer l'indexation."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-800 bg-[#0c101b] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Indexation du dataset CBIR
              </h2>
              <p className="text-xs text-slate-400">
                Caltech 101, Clothing Dataset Kaggle ou dossier personnalisé
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-400 transition hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-5">
          {/* Detected datasets in backend/data */}
          {status?.available_datasets && status.available_datasets.length > 0 && (
            <div>
              <label className="mb-2 block text-xs font-medium text-slate-300">
                Datasets détectés dans <code className="text-indigo-300">backend/data/</code>
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {status.available_datasets.map((ds) => {
                  const active = selectedPath === ds.relative_path;
                  return (
                    <button
                      key={ds.path}
                      type="button"
                      disabled={isRunning}
                      onClick={() => setSelectedPath(ds.relative_path)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                        active
                          ? "border-indigo-500/70 bg-indigo-500/15 text-white"
                          : "border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate text-xs font-medium">
                          {ds.name}
                        </div>
                        <div className="truncate font-mono text-[10px] text-slate-400">
                          {ds.relative_path}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-slate-950/80 px-2 py-0.5 font-mono text-[11px] text-indigo-300">
                        {ds.image_count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom path input */}
          <div>
            <label
              htmlFor="dataset-path-input"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
            >
              <FolderSearch className="h-3.5 w-3.5 text-indigo-400" />
              Chemin du dossier (relatif à <code>backend/data/</code> ou absolu)
            </label>
            <input
              id="dataset-path-input"
              type="text"
              value={selectedPath}
              disabled={isRunning}
              onChange={(e) => setSelectedPath(e.target.value)}
              placeholder="ex: caltech-101 ou clothing-dataset (vide = tout data/)"
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Image resize setting */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-300">
                Résolution de prétraitement
              </label>
              <span className="font-mono text-xs text-indigo-300">
                {imageSize} × {imageSize} px
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[128, 256, 384].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  disabled={isRunning}
                  onClick={() => setImageSize(sz)}
                  className={`rounded-lg border py-2 font-mono text-xs transition ${
                    imageSize === sz
                      ? "border-indigo-500/70 bg-indigo-500/15 text-indigo-200"
                      : "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700"
                  }`}
                >
                  {sz}×{sz}
                </button>
              ))}
            </div>
          </div>

          {/* Live progress bar */}
          {isRunning && progress && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium text-indigo-200">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Indexation en cours…
                </span>
                <span className="font-mono text-indigo-200">
                  {progress.processed} / {progress.total} ({progress.percentage.toFixed(1)}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-300"
                  style={{ width: `${Math.min(100, progress.percentage)}%` }}
                />
              </div>
              {progress.current_file && (
                <p className="mt-1.5 truncate font-mono text-[10px] text-indigo-200/70">
                  Fichier : {progress.current_file}
                </p>
              )}
            </div>
          )}

          {/* Completed status */}
          {!isRunning && progress?.status === "completed" && progress.last_result && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <p className="font-medium">
                  Dernière indexation réussie :{" "}
                  {progress.last_result.indexed_count} images (
                  {progress.last_result.categories_count} catégories) en{" "}
                  {progress.last_result.elapsed_seconds}s.
                </p>
              </div>
            </div>
          )}

          {/* Error alert */}
          {(errorMsg || (!isRunning && progress?.status === "failed" && progress.error)) && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg || progress?.error}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
            >
              Fermer
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isRunning}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-50"
            >
              {isSubmitting || isRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>
                {isRunning ? "Indexation en cours…" : "Lancer l'indexation"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
