"use client";

import React from "react";
import {
  Database,
  Layers,
  RefreshCw,
  ScanSearch,
  Sparkles,
  WifiOff,
} from "lucide-react";
import type { IndexStatusResponse } from "@/lib/api";

interface HeaderProps {
  status: IndexStatusResponse | null;
  backendOffline: boolean;
  onOpenIndexModal: () => void;
  onRefreshStatus: () => void;
  isRefreshing: boolean;
}

export function Header({
  status,
  backendOffline,
  onOpenIndexModal,
  onRefreshStatus,
  isRefreshing,
}: HeaderProps) {
  const isIndexing = Boolean(status?.indexing_progress?.is_running);
  const totalImages = status?.total_images ?? 0;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#07090f]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 shadow-lg shadow-indigo-500/25">
            <ScanSearch className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-white sm:text-lg">
                VisionSearch <span className="text-indigo-400">CBIR</span>
              </h1>
              <span className="hidden rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-300 sm:inline-flex">
                HSV + LBP/GLCM
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Recherche d&apos;images par similarité visuelle &amp; descripteurs classiques
            </p>
          </div>
        </div>

        {/* Status & Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          {backendOffline ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-3.5 py-1.5 text-xs font-medium text-rose-300">
              <WifiOff className="h-3.5 w-3.5" />
              <span>Backend hors ligne</span>
            </div>
          ) : isIndexing ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-xs font-medium text-amber-200">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>
                Indexation : {status?.indexing_progress.percentage.toFixed(0)}% (
                {status?.indexing_progress.processed}/
                {status?.indexing_progress.total})
              </span>
            </div>
          ) : status?.indexed ? (
            <div className="inline-flex items-center gap-2.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-medium text-emerald-300">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              <span>
                {totalImages.toLocaleString("fr-FR")} images indexées
              </span>
              {status.active_dataset && (
                <span className="hidden border-l border-emerald-500/30 pl-2 text-emerald-200/80 md:inline">
                  {status.active_dataset}
                </span>
              )}
              {status.feature_dimensions && (
                <span className="hidden items-center gap-1 border-l border-emerald-500/30 pl-2 font-mono text-[11px] text-emerald-200/75 lg:inline-flex">
                  <Layers className="h-3 w-3" />
                  {status.feature_dimensions.total}D
                </span>
              )}
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-xs font-medium text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Index vide — prêt à indexer</span>
            </div>
          )}

          <button
            type="button"
            onClick={onRefreshStatus}
            disabled={isRefreshing}
            title="Rafraîchir l'état de l'index"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/80 text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
            />
          </button>

          <button
            type="button"
            onClick={onOpenIndexModal}
            className="inline-flex items-center gap-2 rounded-lg border border-indigo-500/40 bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-500/20 transition hover:bg-indigo-500 active:scale-[0.98]"
          >
            <Database className="h-3.5 w-3.5" />
            <span>Gérer l&apos;index</span>
          </button>
        </div>
      </div>
    </header>
  );
}
